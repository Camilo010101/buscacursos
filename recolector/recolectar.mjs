#!/usr/bin/env node
// Recolector de BuscaCursos.
// Lee todas las fuentes, descarta lo vencido y escribe public/datos/catalogo.json.
// Uso: node recolector/recolectar.mjs
//
// Si una fuente falla, se conservan sus fichas de la corrida anterior (las no vencidas),
// de modo que una caída puntual no vacía el sitio.

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FUENTES } from './fuentes.mjs';
import { isoDia } from './util.mjs';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const destino = join(raiz, 'public', 'datos', 'catalogo.json');
const manuales = join(raiz, 'recolector', 'manuales.json');

const hoy = isoDia(new Date(Date.now() - 4 * 3600e3)); // día en Chile (aprox. UTC-4)
const DIAS_SIN_FECHA = 30; // las publicaciones sin fecha de evento duran esto

const leerJson = async (ruta, respaldo) => {
  try { return JSON.parse(await readFile(ruta, 'utf8')); } catch { return respaldo; }
};

const vigente = (f) => {
  if (f.cierre) return f.cierre >= hoy;
  if (f.inicio) return f.inicio >= hoy;
  if (f.publicado) return (Date.now() - new Date(f.publicado).getTime()) / 864e5 <= DIAS_SIN_FECHA;
  return true; // cursos a tu ritmo: siempre disponibles
};

const anterior = await leerJson(destino, { items: [], fuentes: [] });
const previasPorFuente = new Map();
for (const f of anterior.items || []) {
  const clave = f.grupo || f.fuente;
  if (!previasPorFuente.has(clave)) previasPorFuente.set(clave, []);
  previasPorFuente.get(clave).push(f);
}

const todas = [];
const estado = [];
console.log(`BuscaCursos · recolección del ${hoy}`);

const resultados = await Promise.allSettled(FUENTES.map((f) => f.leer()));
FUENTES.forEach((fuente, i) => {
  const r = resultados[i];
  let fichas;
  let ok = r.status === 'fulfilled' && r.value.length > 0;
  if (ok) {
    fichas = r.value;
  } else {
    fichas = previasPorFuente.get(fuente.clave) || [];
    const motivo = r.status === 'rejected' ? r.reason?.message : 'sin resultados';
    console.warn(`  ✗ ${fuente.nombre}: ${motivo} → se conservan ${fichas.length} fichas previas`);
  }
  fichas = fichas.map((f) => ({ ...f, grupo: fuente.clave })).filter(vigente);
  if (ok) console.log(`  ✓ ${fuente.nombre}: ${fichas.length}`);
  estado.push({ clave: fuente.clave, nombre: fuente.nombre, sitio: fuente.sitio, ok, total: fichas.length });
  todas.push(...fichas);
});

// Fichas agregadas a mano (recolector/manuales.json), con el mismo formato.
for (const f of await leerJson(manuales, [])) {
  if (f.titulo && f.url && vigente(f)) todas.push({ grupo: 'manual', fuente: 'manual', chile: true, ...f, id: f.id || `manual-${todas.length}` });
}

// Sin duplicados por enlace.
const porUrl = new Map();
for (const f of todas) if (!porUrl.has(f.url)) porUrl.set(f.url, f);
const items = [...porUrl.values()];

// Conserva la fecha en que cada ficha apareció por primera vez («nuevo»).
const vistoAntes = new Map((anterior.items || []).map((f) => [f.id, f.visto]));
for (const f of items) f.visto = vistoAntes.get(f.id) || hoy;

await mkdir(dirname(destino), { recursive: true });
await writeFile(destino, JSON.stringify({ actualizado: new Date().toISOString(), hoy, total: items.length, fuentes: estado, items }));
console.log(`Listo: ${items.length} fichas vigentes en public/datos/catalogo.json`);

if (!items.length) process.exit(1);
