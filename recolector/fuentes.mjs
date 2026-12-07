// Fuentes de BuscaCursos. Cada función devuelve una lista de fichas normalizadas.
// Para sumar una fuente nueva: escribir una función aquí y agregarla a FUENTES al final.
//
// Ficha: { id, titulo, tipo, institucion, fuente, url, descripcion, modalidad,
//          precio, area, inicio, cierre, lugar, chile, extra }
//   tipo:      curso | diplomado | webinar | seminario | charla | concurso | hackathon | fondo | beca | cultura | evento
//   modalidad: online | presencial | mixta | ''
//   precio:    gratis | pago | mixto | ''   (mixto = se cursa gratis, el certificado se paga)
//   inicio / cierre: aaaa-mm-dd o null

import { traer, limpiar, recortar, fechaCL, fechaLarga, isoDia, areaDe, tipoDe, idDe, sinTildes } from './util.mjs';

const ficha = (fuente, f) => ({
  id: idDe(fuente, f.url),
  fuente,
  descripcion: '',
  modalidad: '',
  precio: '',
  inicio: null,
  cierre: null,
  lugar: '',
  chile: true,
  extra: '',
  ...f,
  titulo: limpiar(f.titulo).replace(/\s*\|\s*Universidad[^|]*$/i, ''),
  area: f.area || areaDe(`${f.titulo} ${f.descripcion || ''}`),
});

/* ---------- Coursera: cursos de universidades chilenas y en español ---------- */

const SOCIOS_COURSERA = [
  ['uchile', true], ['ucchile', true],
  ['unam', false], ['uniandes', false], ['tecdemonterrey', false], ['uab', false], ['upv', false],
];
const AREA_COURSERA = {
  'computer-science': 'Tecnología', 'data-science': 'Tecnología', 'information-technology': 'Tecnología',
  business: 'Negocios', 'life-sciences': 'Salud', health: 'Salud',
  'physical-science-and-engineering': 'Ingeniería', 'math-and-logic': 'Ciencias',
  'social-sciences': 'Derecho y sociedad', 'arts-and-humanities': 'Artes y cultura',
  'language-learning': 'Idiomas', 'personal-development': 'General',
};

async function coursera() {
  const salida = [];
  for (const [socio, chile] of SOCIOS_COURSERA) {
    const p = await traer(`https://api.coursera.org/api/partners.v1?q=shortName&shortName=${socio}&fields=name,courseIds`, { json: true });
    const el = p.elements?.[0];
    if (!el) continue;
    const ids = el.courseIds || [];
    for (let i = 0; i < ids.length; i += 40) {
      const lote = ids.slice(i, i + 40).join(',');
      const c = await traer(`https://api.coursera.org/api/courses.v1?ids=${lote}&fields=name,slug,primaryLanguages,workload,description,domainTypes`, { json: true });
      for (const x of c.elements || []) {
        const idiomas = x.primaryLanguages || [];
        if (!idiomas.includes('es')) continue;
        salida.push(ficha('coursera', {
          titulo: x.name,
          tipo: 'curso',
          institucion: el.name,
          url: `https://www.coursera.org/learn/${x.slug}`,
          descripcion: recortar(x.description),
          modalidad: 'online',
          precio: 'mixto',
          area: AREA_COURSERA[x.domainTypes?.[0]?.domainId],
          chile,
          extra: x.workload ? recortar(x.workload, 60) : 'A tu ritmo',
        }));
      }
    }
  }
  return salida;
}

/* ---------- UAbierta (U. de Chile): cursos abiertos gratuitos ---------- */

async function uabierta() {
  const html = await traer('https://www.uabierta.uchile.cl/courses/');
  const trozos = html.split('data-elementor-type="loop-item"').slice(1);
  const vistos = new Set();
  const salida = [];
  for (const t of trozos) {
    const url = t.match(/href="(https:\/\/www\.uabierta\.uchile\.cl\/course\/[^"]+)"/)?.[1];
    const titulo = t.match(/<h\d[^>]*elementor-heading-title[^>]*>([\s\S]*?)<\/h\d>/)?.[1];
    if (!url || !titulo || vistos.has(url)) continue;
    vistos.add(url);
    const resumen = t.match(/theme-post-excerpt\.default">([\s\S]*?)<\/div>/)?.[1] || '';
    salida.push(ficha('uabierta', {
      titulo, url,
      tipo: 'curso',
      institucion: 'Universidad de Chile',
      descripcion: recortar(resumen),
      modalidad: 'online',
      precio: 'gratis',
      extra: 'UAbierta',
    }));
  }
  return salida;
}

/* ---------- Agenda de la Universidad de Chile ---------- */

async function agendaUchile() {
  const porUrl = new Map();
  for (let pag = 1; pag <= 12; pag++) {
    const html = await traer(`https://uchile.cl/agenda${pag > 1 ? `/${pag}` : ''}`);
    const cuerpo = html.split('mod-cal-result">')[1];
    if (!cuerpo) break;
    const partes = cuerpo.split(/<h3 class="mod-cal-result__date-title">/).slice(1);
    let nuevos = 0;
    for (const parte of partes) {
      const dia = fechaLarga(parte.slice(0, 80));
      for (const art of parte.split('<article class="mod-cal-result__item">').slice(1)) {
        const m = art.match(/<a href="(\/agenda\/\d+\/[^"]+)">([\s\S]*?)<\/a>/);
        if (!m) continue;
        const url = `https://uchile.cl${m[1]}`;
        if (porUrl.has(url)) continue;
        const dias = limpiar(art.match(/item-days">([\s\S]*?)<\/p>/)?.[1] || '');
        const lugar = limpiar(art.match(/item-placer">([\s\S]*?)<\/p>/)?.[1] || '');
        const hora = limpiar(art.match(/item-hour[^>]*>([\s\S]*?)<\/span>/)?.[1] || '');
        const hasta = fechaCL(dias.split(/\bal\b/)[1] || '');
        const online = /online|zoom|virtual|youtube|streaming/i.test(`${lugar} ${m[2]}`);
        porUrl.set(url, ficha('uchile', {
          titulo: m[2], url,
          tipo: tipoDe(m[2], 'evento'),
          institucion: 'Universidad de Chile',
          descripcion: dias,
          modalidad: online ? 'online' : 'presencial',
          inicio: dia,
          cierre: hasta || dia,
          lugar: recortar(lugar, 90),
          extra: hora && hora !== '00:00' ? `${hora} h` : '',
        }));
        nuevos++;
      }
    }
    if (!nuevos) break;
  }
  return [...porUrl.values()];
}

/* ---------- Sitios con el calendario «The Events Calendar» (WordPress) ---------- */

const CALENDARIOS = [
  ['uah', 'Universidad Alberto Hurtado', 'https://www.uahurtado.cl'],
];

async function calendariosWp() {
  const salida = [];
  for (const [clave, institucion, base] of CALENDARIOS) {
    try {
      const d = await traer(`${base}/wp-json/tribe/events/v1/events?per_page=50`, { json: true });
      for (const e of d.events || []) {
        const lugar = limpiar([e.venue?.venue, e.venue?.city].filter(Boolean).join(', '));
        const texto = `${e.title} ${lugar}`;
        const costo = limpiar(e.cost || '');
        salida.push(ficha(clave, {
          titulo: e.title,
          url: e.url,
          tipo: tipoDe(e.title, 'evento'),
          institucion,
          descripcion: recortar(e.excerpt || e.description),
          modalidad: /online|zoom|virtual|streaming/i.test(texto) ? 'online' : 'presencial',
          precio: /gratis|gratuit|liberad/i.test(costo) ? 'gratis' : costo && /\d/.test(costo) ? 'pago' : '',
          inicio: isoDia(e.start_date?.replace(' ', 'T')),
          cierre: isoDia(e.end_date?.replace(' ', 'T')),
          lugar: recortar(lugar, 90),
        }));
      }
    } catch (err) {
      console.warn(`  · calendario ${clave}: ${err.message}`);
    }
  }
  return salida;
}

/* ---------- Universidad del Desarrollo: seminarios, charlas y cursos publicados ---------- */

async function udd() {
  const d = await traer('https://www.udd.cl/wp-json/wp/v2/training_course?per_page=40&_fields=link,title,date,class_list', { json: true });
  const limite = Date.now() - 30 * 864e5;
  return d
    .filter((p) => new Date(p.date).getTime() > limite)
    .map((p) => ficha('udd', {
      titulo: p.title?.rendered,
      url: p.link,
      tipo: tipoDe(p.title?.rendered, 'seminario'),
      institucion: 'Universidad del Desarrollo',
      publicado: isoDia(p.date),
      extra: 'Fecha en el sitio oficial',
    }));
}

/* ---------- Educación Continua UC: cursos y diplomados (de pago) ---------- */

async function ucEducacionContinua() {
  const porUrl = new Map();
  for (const filtro of ['', '?tipo-prog=1320', '?tipo-prog=1321']) {
    let html;
    try { html = await traer(`https://educacioncontinua.uc.cl/programas/${filtro}`); } catch { continue; }
    for (const c of html.split('<article class="uc-card').slice(1)) {
      const m = c.match(/<a class="black"\s+href="([^"]+)"[^>]*>\s*<h3[^>]*>([\s\S]*?)<\/h3>/);
      if (!m) continue;
      const url = m[1].split('?')[0];
      if (porUrl.has(url)) continue;
      const tipoTexto = limpiar(c.match(/tag-tipo-prog"[^>]*>([\s\S]*?)<\/a>/)?.[1] || '');
      const area = limpiar(c.match(/tag-area"[^>]*>([\s\S]*?)<\/a>/)?.[1] || '');
      const modalidad = sinTildes(limpiar(c.match(/tag-modalidad[^>]*>([\s\S]*?)<\/a>/)?.[1] || ''));
      const inicio = fechaCL(c.match(/Inicio:\s*([\d/]+)/)?.[1] || '');
      porUrl.set(url, ficha('uc-ec', {
        titulo: m[2], url,
        tipo: /diplomado/i.test(tipoTexto) ? 'diplomado' : /seminario/i.test(tipoTexto) ? 'seminario' : 'curso',
        institucion: 'Pontificia Universidad Católica de Chile',
        descripcion: area ? `Área: ${area}.` : '',
        modalidad: modalidad.includes('online') ? 'online' : modalidad.includes('presencial') ? 'presencial' : modalidad ? 'mixta' : '',
        precio: 'pago',
        area: areaDe(`${m[2]} ${area}`),
        inicio,
        cierre: inicio,
        extra: /agotad/i.test(c) ? 'Cupos agotados' : 'Educación Continua UC',
      }));
    }
  }
  return [...porUrl.values()].filter((f) => f.extra !== 'Cupos agotados');
}

/* ---------- Devpost: hackathons abiertos en línea ---------- */

const MESES_EN = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
// "Oct 27 - Dec 22, 2026" | "Dec 01 - 15, 2026" | "Dec 10, 2026 - Jan 15, 2027"
function rangoDevpost(s = '') {
  const [a, b] = s.split(' - ').map((x) => x.trim());
  if (!b) return [null, null];
  const fin = b.match(/(?:([A-Za-z]{3})\s+)?(\d{1,2}),\s*(\d{4})/);
  const ini = a.match(/([A-Za-z]{3})\s+(\d{1,2})(?:,\s*(\d{4}))?/);
  if (!fin || !ini) return [null, null];
  const mesFin = MESES_EN[(fin[1] || ini[1]).toLowerCase()];
  const mesIni = MESES_EN[ini[1].toLowerCase()];
  const f = new Date(Date.UTC(+fin[3], mesFin, +fin[2]));
  const i = new Date(Date.UTC(+(ini[3] || fin[3]), mesIni, +ini[2]));
  return [isoDia(i), isoDia(f)];
}

async function devpost() {
  const salida = [];
  for (let pag = 1; pag <= 8; pag++) {
    const d = await traer(`https://devpost.com/api/hackathons?status[]=open&status[]=upcoming&page=${pag}`, { json: true });
    if (!d.hackathons?.length) break;
    for (const h of d.hackathons) {
      if (h.invite_only) continue;
      const lugar = h.displayed_location?.location || '';
      if (!/online/i.test(lugar) && !/chile/i.test(lugar)) continue;
      const [inicio, cierre] = rangoDevpost(h.submission_period_dates);
      const premio = limpiar(h.prize_amount || '').replace(/\$\s+/, '$');
      const temas = (h.themes || []).map((t) => t.name).join(', ');
      salida.push(ficha('devpost', {
        titulo: h.title,
        url: h.url,
        tipo: 'hackathon',
        institucion: h.organization_name || 'Devpost',
        descripcion: [temas && `Temas: ${temas}.`, premio && !/^\$0$/.test(premio) && `Premios por ${premio}.`].filter(Boolean).join(' '),
        modalidad: /online/i.test(lugar) ? 'online' : 'presencial',
        precio: 'gratis',
        area: 'Tecnología',
        inicio, cierre,
        lugar: /online/i.test(lugar) ? '' : lugar,
        chile: /chile/i.test(lugar),
        extra: 'En inglés',
      }));
    }
  }
  return salida;
}

/* ---------- Codeforces: competencias de programación ---------- */

async function codeforces() {
  const d = await traer('https://codeforces.com/api/contest.list', { json: true });
  return (d.result || []).filter((c) => c.phase === 'BEFORE').map((c) => {
    const dia = isoDia(new Date(c.startTimeSeconds * 1000));
    return ficha('codeforces', {
      titulo: c.name,
      url: `https://codeforces.com/contests/${c.id}`,
      tipo: 'concurso',
      institucion: 'Codeforces',
      descripcion: `Competencia de programación en línea de ${Math.round(c.durationSeconds / 360) / 10} horas.`,
      modalidad: 'online',
      precio: 'gratis',
      area: 'Tecnología',
      inicio: dia, cierre: dia,
      chile: false,
      extra: 'En inglés',
    });
  });
}

/* ---------- CTFtime: competencias de ciberseguridad ---------- */

async function ctftime() {
  const ahora = Math.floor(Date.now() / 1000);
  const d = await traer(`https://ctftime.org/api/v1/events/?limit=40&start=${ahora}&finish=${ahora + 75 * 86400}`, { json: true });
  return d.filter((e) => !e.onsite && e.restrictions === 'Open').map((e) => ficha('ctftime', {
    titulo: e.title,
    url: e.ctftime_url,
    tipo: 'concurso',
    institucion: e.organizers?.[0]?.name || 'CTFtime',
    descripcion: `Competencia de ciberseguridad (CTF) en formato ${e.format || 'Jeopardy'}.`,
    modalidad: 'online',
    precio: 'gratis',
    area: 'Tecnología',
    inicio: isoDia(e.start), cierre: isoDia(e.finish),
    chile: false,
    extra: 'En inglés',
  }));
}

/* ---------- fondos.gob.cl: fondos concursables del Estado abiertos a personas ---------- */

async function fondosGob() {
  const inicio = await traer('https://www.fondos.gob.cl/');
  const categorias = [...new Set([...inicio.matchAll(/href="(\/searchernew\/[^"]+)"/g)].map((m) => m[1]))];
  const porUrl = new Map();
  const leer = (html) => {
    for (const c of html.split('<a href="/ficha/').slice(1)) {
      const ruta = c.match(/^([^"]+)"/)?.[1];
      if (!ruta || !/ABIERTO/.test(c.slice(0, 600))) continue;
      const url = `https://www.fondos.gob.cl/ficha/${ruta}`;
      if (porUrl.has(url)) continue;
      const titulo = c.match(/<h6[^>]*>([\s\S]*?)<\/h6>/)?.[1];
      const organismo = limpiar(c.match(/<small[^>]*>([\s\S]*?)<\/small>/)?.[1] || 'Gobierno de Chile');
      const beneficiarios = limpiar(c.match(/Beneficiarios\/as:[\s\S]*?<p>([\s\S]*?)<\/p>/)?.[1] || '');
      const monto = limpiar(c.match(/Montos:[\s\S]*?<p>([\s\S]*?)<\/p>/)?.[1] || '');
      if (!titulo || !/natural|estudiante|joven|juvent|persona(?!\s+jur)/i.test(beneficiarios)) continue;
      porUrl.set(url, ficha('fondos', {
        titulo, url,
        tipo: 'fondo',
        institucion: organismo,
        descripcion: [`Para: ${beneficiarios}.`, monto && `Monto total: ${monto}.`].filter(Boolean).join(' '),
        precio: 'gratis',
        inicio: fechaCL(c.match(/Inicio:\s*([\d-]+)/)?.[1] || ''),
        cierre: fechaCL(c.match(/Fin:\s*([\d-]+)/)?.[1] || ''),
        extra: 'Fondo concursable',
      }));
    }
  };
  leer(inicio);
  for (const cat of categorias) {
    try { leer(await traer(`https://www.fondos.gob.cl${cat}`)); } catch { /* categoría caída: se omite */ }
  }
  return [...porUrl.values()];
}

/* ---------- Rankia: webinars, cursos y eventos de finanzas e inversión ---------- */

async function rankia() {
  const porUrl = new Map();
  for (const seccion of ['webinars', 'eventos', 'cursos']) {
    let html;
    try { html = await traer(`https://www.rankia.cl/${seccion}`); } catch { continue; }
    for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
      let d;
      try { d = JSON.parse(m[1]); } catch { continue; }
      if (!['Course', 'Event'].includes(d['@type'])) continue;
      const inst = d.hasCourseInstance || d;
      const url = d.url || inst.url || d.provider?.url;
      if (!url || porUrl.has(url)) continue;
      const oferta = [].concat(d.offers || [])[0] || {};
      const presencial = /Offline/.test(inst.eventAttendanceMode || '');
      const inicio = isoDia(inst.startDate);
      const ponente = [].concat(inst.performer || [])[0]?.name;
      porUrl.set(url, ficha('rankia', {
        titulo: d.name, url,
        tipo: seccion === 'webinars' ? 'webinar' : seccion === 'cursos' ? 'curso' : presencial ? 'charla' : 'webinar',
        institucion: 'Rankia',
        descripcion: recortar(d.description),
        modalidad: presencial ? 'presencial' : 'online',
        precio: Number(oferta.price) > 0 ? 'pago' : 'gratis',
        area: 'Negocios',
        inicio,
        cierre: isoDia(inst.endDate) || inicio,
        lugar: presencial ? recortar(inst.location?.name || '', 90) : '',
        extra: ponente ? `Con ${ponente}` : 'Finanzas e inversión',
      }));
    }
  }
  return [...porUrl.values()];
}

/* ---------- Santander Open Academy: becas y cursos abiertos a cualquier universidad ---------- */

async function santander() {
  const salida = [];
  const hoy = isoDia(new Date());
  for (const [recurso, tipo] of [['SOA_GRANT', 'beca'], ['SOA_COURSE', 'curso']]) {
    for (let desde = 0; desde < 1200; desde += 100) {
      const r = await fetch(`https://api-manager.universia.net/soa-content-discovery/api/contents?resourceType=${recurso}&limit=100&offset=${desde}`, {
        headers: { Accept: 'application/json', 'Accept-Language': 'es', 'User-Agent': 'Mozilla/5.0 (compatible; BuscaCursosBot/1.0)' },
      });
      if (!r.ok) throw new Error(`HTTP ${r.status} en Santander Open Academy`);
      const d = await r.json();
      for (const x of d.results || []) {
        const paises = x.countries || [];
        const abierta = !(x.exclusiveUniversities || []).length;
        const paraChile = paises.some((p) => /^(CL|CHL|chile)$/i.test(p));
        // Solo lo que un estudiante en Chile puede postular: sin universidad exclusiva y sin restricción a otro país.
        if (!paraChile && !(abierta && !paises.length)) continue;
        if (x.status && x.status !== 'OPEN') continue;
        if (!(x.languages || ['es']).some((l) => /^(es|en)/.test(l))) continue;
        const cierre = isoDia(x.applicationDeadlineDate);
        if (cierre && cierre < hoy) continue;
        const modo = x.mode || '';
        salida.push(ficha('santander', {
          titulo: x.name || x.marketingTitle,
          url: x.detailUrl,
          tipo,
          institucion: x.provider && !/santander/i.test(x.provider) ? `${x.provider} · Santander` : 'Santander Open Academy',
          descripcion: recortar(x.shortDescription || x.description),
          modalidad: modo === 'ONLINE' ? 'online' : modo === 'FACE_TO_FACE' ? 'presencial' : modo ? 'mixta' : '',
          precio: 'gratis',
          inicio: null,
          cierre,
          chile: paraChile,
          extra: tipo === 'beca' ? 'Beca Santander' : 'Curso con postulación',
        }));
      }
      if (desde + 100 >= (d.total || 0)) break;
    }
  }
  return salida;
}

/* ---------- Sence: cursos gratuitos del Estado (buscador «Elige tu curso») ---------- */

async function sence() {
  const base = 'https://app-em-apibuscador-prod-brazilsout.azurewebsites.net/';
  const hoy = isoDia(new Date());
  const salida = [];
  for (let pag = 1; pag <= 6; pag++) {
    const r = await fetch(`${base}api/Course/search?query=&page=${pag}&pageSize=50&sortBy=1&sortDirection=1`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'User-Agent': 'Mozilla/5.0 (compatible; BuscaCursosBot/1.0)' },
      body: JSON.stringify({ programFilter: [], modalityFilter: [], areaFilter: [], regionFilter: [], communeFilter: [] }),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status} en Sence`);
    const d = await r.json();
    const lista = d.results || [];
    for (const c of lista) {
      if (!c.codigoCurso || !c.nombreCurso) continue;
      const online = /learning|línea|linea|distancia/i.test(c.modalidad || '');
      const parte = isoDia(c.fechaInicio);
      const futuro = parte && parte >= hoy;
      if (!online && !futuro) continue; // presencial ya iniciado: no sirve
      const nombre = c.nombreCurso.trim();
      const donde = [c.comuna, c.region].filter(Boolean).map((x) => x.charAt(0) + x.slice(1).toLowerCase()).join(', ');
      salida.push(ficha('sence', {
        titulo: nombre.charAt(0).toUpperCase() + nombre.slice(1),
        url: `https://eligemejor.sence.cl/BuscarCursoNuevo/DetalleCursoDcp?curso=${encodeURIComponent(c.codigoCurso)}`,
        tipo: 'curso',
        institucion: 'Sence',
        descripcion: [c.ejecutor && `Lo imparte ${c.ejecutor}.`, c.horasTotales > 0 && `${c.horasTotales} horas.`, c.esCertifica && 'Con certificación.'].filter(Boolean).join(' '),
        modalidad: online ? 'online' : 'presencial',
        precio: 'gratis',
        inicio: futuro ? parte : null,
        cierre: futuro ? parte : null,
        lugar: online ? '' : donde,
        extra: 'Curso gratuito del Estado',
      }));
    }
    if (lista.length < 50) break;
  }
  return salida;
}

/* ---------- Inacap: diplomados destacados de Educación Continua (de pago) ---------- */

async function inacap() {
  const html = await traer('https://portal.inacap.cl/educacion-continua');
  const porUrl = new Map();
  const re = /<a href="(https:\/\/portal\.inacap\.cl\/educacion-continua\/resultado-de-busqueda\/detalle-cursos\?[^"]+)"[^>]*>[\s\S]*?perc-slide-image-caption [^>]*>([^<]+)</g;
  for (const m of html.matchAll(re)) {
    const titulo = limpiar(m[2]).replace(/\s*-\s*STEM$/i, '');
    if (porUrl.has(m[1])) continue;
    porUrl.set(m[1], ficha('inacap', {
      titulo, url: m[1],
      tipo: /diplomado/i.test(titulo) ? 'diplomado' : 'curso',
      institucion: 'Inacap',
      precio: 'pago',
      extra: 'Educación Continua Inacap',
    }));
  }
  return [...porUrl.values()];
}

export const FUENTES = [
  { clave: 'coursera', nombre: 'Coursera', sitio: 'https://www.coursera.org', leer: coursera },
  { clave: 'uabierta', nombre: 'UAbierta · U. de Chile', sitio: 'https://www.uabierta.uchile.cl', leer: uabierta },
  { clave: 'uchile', nombre: 'Agenda U. de Chile', sitio: 'https://uchile.cl/agenda', leer: agendaUchile },
  { clave: 'calendarios', nombre: 'Agenda U. Alberto Hurtado', sitio: 'https://www.uahurtado.cl', leer: calendariosWp },
  { clave: 'udd', nombre: 'U. del Desarrollo', sitio: 'https://www.udd.cl', leer: udd },
  { clave: 'uc-ec', nombre: 'Educación Continua UC', sitio: 'https://educacioncontinua.uc.cl', leer: ucEducacionContinua },
  { clave: 'devpost', nombre: 'Devpost', sitio: 'https://devpost.com/hackathons', leer: devpost },
  { clave: 'codeforces', nombre: 'Codeforces', sitio: 'https://codeforces.com', leer: codeforces },
  { clave: 'ctftime', nombre: 'CTFtime', sitio: 'https://ctftime.org', leer: ctftime },
  { clave: 'rankia', nombre: 'Rankia', sitio: 'https://www.rankia.cl/webinars', leer: rankia },
  { clave: 'santander', nombre: 'Santander Open Academy', sitio: 'https://www.santanderopenacademy.com/es/index.html', leer: santander },
  { clave: 'sence', nombre: 'Sence', sitio: 'https://eligetucurso.sence.cl/', leer: sence },
  { clave: 'inacap', nombre: 'Inacap · Educación Continua', sitio: 'https://portal.inacap.cl/educacion-continua', leer: inacap },
  { clave: 'fondos', nombre: 'fondos.gob.cl', sitio: 'https://www.fondos.gob.cl', leer: fondosGob },
];
