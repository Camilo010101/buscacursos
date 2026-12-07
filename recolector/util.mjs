// Utilidades compartidas por las fuentes del recolector de BuscaCursos.

const AGENTE = 'Mozilla/5.0 (compatible; BuscaCursosBot/1.0)';

export async function traer(url, { json = false, espera = 25000 } = {}) {
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), espera);
  try {
    const r = await fetch(url, {
      headers: { 'User-Agent': AGENTE, Accept: json ? 'application/json' : 'text/html,*/*' },
      signal: control.signal,
      redirect: 'follow',
    });
    if (!r.ok) throw new Error(`HTTP ${r.status} en ${url}`);
    return json ? await r.json() : await r.text();
  } finally {
    clearTimeout(reloj);
  }
}

const ENTIDADES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ',
  iquest: '¿', iexcl: '¡', laquo: '«', raquo: '»', ndash: '–', mdash: '—', hellip: '…',
  ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', deg: '°', ordm: 'º', ordf: 'ª',
};

export function limpiar(html = '') {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-zA-Z]+);/g, (m, n) => ENTIDADES[n] ?? m)
    .replace(/\s+/g, ' ')
    .trim();
}

export function recortar(texto = '', largo = 210) {
  const t = limpiar(texto);
  if (t.length <= largo) return t;
  const corte = t.slice(0, largo);
  return corte.slice(0, Math.max(corte.lastIndexOf(' '), largo - 40)).replace(/[\s,;:.]+$/, '') + '…';
}

export function sinTildes(s = '') {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

// dd/mm/aaaa o dd-mm-aaaa -> aaaa-mm-dd
export function fechaCL(s = '') {
  const m = s.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
}

const MESES_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
// "Domingo 06 de diciembre de 2026" -> 2026-12-06
export function fechaLarga(s = '') {
  const m = sinTildes(s).match(/(\d{1,2}) de ([a-z]+) de (\d{4})/);
  if (!m) return null;
  const mes = MESES_ES.indexOf(m[2] === 'setiembre' ? 'septiembre' : m[2]);
  return mes < 0 ? null : `${m[3]}-${String(mes + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

export function isoDia(d) {
  if (!d) return null;
  const f = d instanceof Date ? d : new Date(d);
  return Number.isNaN(f.getTime()) ? null : f.toISOString().slice(0, 10);
}

// Área temática a partir del texto (título + descripción).
const AREAS = [
  ['Tecnología', /\b(program|software|python|javascript|datos|data|inteligencia artificial|\bia\b|\bai\b|machine learning|ciberseguridad|cyber|\bctf\b|hack|web|cloud|nube|computaci|informatic|digital|blockchain|robot|algoritm|codeforces|developer|\bapi\b|\bapp)/],
  ['Negocios', /\b(negocio|emprend|marketing|finanz|contab|gestion|liderazgo|administraci|econom|innovaci|startup|pyme|empresa|venta|rrhh|recursos humanos|proyectos|comerci|export|turismo)/],
  ['Salud', /\b(salud|medic|enfermer|hospital|nutrici|psicolog|paciente|farmac|odontolog|kinesi|neonat|epidemi|bienestar|terapi)/],
  ['Ingeniería', /\b(ingenier|estructur|sismic|energia|mineria|electric|mecanic|construcci|hidraulic|industrial|materiales|geotecn|transporte)/],
  ['Ciencias', /\b(ciencia|fisica|quimica|biolog|matematic|astronom|ecolog|ambient|clima|geolog|estadistic|agro|oceano|sustentab|sostenib)/],
  ['Derecho y sociedad', /\b(derecho|juridic|legal|ley|politic|ciudadan|genero|feminis|migra|social|sociolog|historia|derechos humanos|territori|comunidad|public)/],
  ['Educación', /\b(educaci|docen|pedagog|aprendizaje|ensenanza|escuela|profesor|didactic|curricul)/],
  ['Artes y cultura', /\b(arte|music|cine|teatro|danza|literatur|poesia|diseno|fotograf|exposici|muestra|concierto|museo|patrimonio|cultura|filosof|libro|escenic|audiovisual)/],
  ['Idiomas', /\b(ingles|english|idioma|frances|aleman|chino|portugues|lengua)/],
];

export function areaDe(texto = '') {
  const t = sinTildes(texto);
  for (const [nombre, re] of AREAS) if (re.test(t)) return nombre;
  return 'General';
}

// Tipo de actividad a partir del título.
export function tipoDe(titulo = '', porDefecto = 'evento') {
  const t = sinTildes(titulo);
  if (/\b(webinar|webinario|seminario web)/.test(t)) return 'webinar';
  if (/\b(hackathon|hackaton|datathon|ideathon)/.test(t)) return 'hackathon';
  if (/\b(concurso|competencia|olimpiada|premio|desafio|torneo|convocatoria)/.test(t)) return 'concurso';
  if (/\b(fondo|beca|subsidio|financiamiento)/.test(t)) return 'fondo';
  if (/\b(diplomado|postitulo|magister)/.test(t)) return 'diplomado';
  if (/\b(seminario|congreso|simposio|jornada|coloquio|encuentro|foro|cumbre|workshop)/.test(t)) return 'seminario';
  if (/\b(charla|conversatorio|conferencia|clase magistral|catedra|lanzamiento|presentacion|panel|dialogo|defensa)/.test(t)) return 'charla';
  if (/\b(curso|taller|capacitacion|escuela de|bootcamp|clases|mooc)/.test(t)) return 'curso';
  if (/\b(exposicion|muestra|concierto|obra|funcion|festival|ciclo de cine|recital|exhibicion|feria|visita)/.test(t)) return 'cultura';
  return porDefecto;
}

export function idDe(fuente, clave) {
  let h = 0;
  for (const c of `${fuente}|${clave}`) h = (Math.imul(h, 31) + c.codePointAt(0)) | 0;
  return `${fuente}-${(h >>> 0).toString(36)}`;
}
