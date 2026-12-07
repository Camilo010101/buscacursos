// BuscaCursos · lógica del catálogo
(() => {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const POR_PAGINA = 30;
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

  const GRUPOS = [
    { clave: '', nombre: 'Todo', tipos: null },
    { clave: 'cursos', nombre: 'Cursos', tipos: ['curso', 'diplomado'] },
    { clave: 'charlas', nombre: 'Charlas y seminarios', tipos: ['webinar', 'seminario', 'charla', 'evento'] },
    { clave: 'concursos', nombre: 'Concursos y hackathons', tipos: ['concurso', 'hackathon'] },
    { clave: 'fondos', nombre: 'Becas y fondos', tipos: ['fondo', 'beca'] },
    { clave: 'cultura', nombre: 'Cultura', tipos: ['cultura'] },
  ];
  const NOMBRE_TIPO = {
    curso: 'Curso', diplomado: 'Diplomado', webinar: 'Webinar', seminario: 'Seminario', charla: 'Charla',
    evento: 'Actividad', concurso: 'Concurso', hackathon: 'Hackathon', fondo: 'Fondo', beca: 'Beca', cultura: 'Cultura',
  };
  const NOMBRE_PRECIO = { gratis: 'Gratis', pago: 'De pago', mixto: 'Gratis · certificado de pago' };
  const CON_PLAZO = new Set(['concurso', 'hackathon', 'fondo', 'beca']);

  const estado = { q: '', tipo: '', precio: '', modalidad: '', chile: '', fecha: '', area: '', institucion: '', orden: 'pronto', guardados: false, pagina: 1 };
  let items = [];
  let hoy = '';
  let primerDia = '';
  let guardados = new Set();

  try { guardados = new Set(JSON.parse(localStorage.getItem('bc-guardados') || '[]')); } catch { /* sin almacenamiento */ }

  const plano = (s = '') => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const urlSegura = (u = '') => (/^https?:\/\//i.test(u) ? u : '#');
  const fecha = (iso) => new Date(`${iso}T12:00:00`);
  const diasHasta = (iso) => Math.round((fecha(iso) - fecha(hoy)) / 864e5);

  /* ---------- Fechas de cada ficha ---------- */

  // Actividades que duran semanas (una exposición, por ejemplo): importa hasta cuándo, no cuándo parten.
  const esLargo = (f) => !!(f.inicio && f.cierre) && (fecha(f.cierre) - fecha(f.inicio)) / 864e5 > 10;

  function cuando(f) {
    // Devuelve { rotulo, dia, mes, urgente, libre, frase }
    const plazo = CON_PLAZO.has(f.tipo) || (!f.inicio && !!f.cierre);
    if (!f.inicio && !f.cierre) {
      if (f.publicado) return { libre: true, dia: 'Ver fecha', frase: 'Fecha en el sitio oficial' };
      return { libre: true, dia: 'A tu ritmo', frase: 'Empiezas cuando quieras' };
    }
    const empezo = f.inicio && f.inicio < hoy;
    const usaCierre = plazo || empezo || !f.inicio || esLargo(f);
    const iso = usaCierre ? (f.cierre || f.inicio) : f.inicio;
    const d = fecha(iso);
    const faltan = diasHasta(iso);
    const rotulo = usaCierre ? (plazo ? 'Cierra' : 'Hasta') : DIAS[d.getDay()];
    let frase;
    if (plazo) frase = faltan === 0 ? 'Cierra hoy' : faltan === 1 ? 'Cierra mañana' : `Cierra en ${faltan} días`;
    else if (usaCierre) frase = faltan === 0 ? 'Termina hoy' : `Hasta el ${d.getDate()} de ${MESES[d.getMonth()]}`;
    else frase = faltan === 0 ? 'Es hoy' : faltan === 1 ? 'Es mañana' : `En ${faltan} días`;
    return { rotulo, dia: d.getDate(), mes: `${MESES[d.getMonth()]}${d.getFullYear() !== fecha(hoy).getFullYear() ? ` ${d.getFullYear()}` : ''}`, urgente: faltan <= 7 && (plazo || !usaCierre), faltan, frase };
  }

  // Fecha que manda para ordenar: lo que el estudiante no se puede perder.
  function fechaClave(f) {
    if (!f.inicio && !f.cierre) return null;
    if (CON_PLAZO.has(f.tipo)) return f.cierre || f.inicio;
    return f.inicio && f.inicio >= hoy && !esLargo(f) ? f.inicio : (f.cierre || f.inicio);
  }

  /* ---------- Filtrado ---------- */

  function pasa(f, omitir) {
    if (estado.guardados && !guardados.has(f.id)) return false;
    if (omitir !== 'tipo' && estado.tipo) {
      const g = GRUPOS.find((x) => x.clave === estado.tipo);
      if (g?.tipos && !g.tipos.includes(f.tipo)) return false;
    }
    if (estado.precio === 'gratis' && !(f.precio === 'gratis' || f.precio === 'mixto')) return false;
    if (estado.precio === 'pago' && !(f.precio === 'pago' || f.precio === 'mixto')) return false;
    if (estado.modalidad && f.modalidad !== estado.modalidad && f.modalidad !== 'mixta') return false;
    if (estado.chile && !f.chile) return false;
    if (estado.fecha && !f.inicio && !f.cierre) return false;
    if (estado.area && f.area !== estado.area) return false;
    if (estado.institucion && f.institucion !== estado.institucion) return false;
    if (estado.q) {
      const palabras = plano(estado.q).split(/\s+/).filter(Boolean);
      if (!palabras.every((p) => f._texto.includes(p))) return false;
    }
    return true;
  }

  function ordenar(lista) {
    const copia = [...lista];
    if (estado.orden === 'az') return copia.sort((a, b) => a.titulo.localeCompare(b.titulo, 'es'));
    if (estado.orden === 'nuevo') return copia.sort((a, b) => (b.visto || '').localeCompare(a.visto || '') || a._orden - b._orden);
    return copia.sort((a, b) => a._orden - b._orden);
  }

  /* ---------- Pintado ---------- */

  const ICONO_FLECHA = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ICONO_GUARDAR = '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
  const ICONO_CALENDARIO = '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

  function enlaceCalendario(f) {
    const ini = fechaClave(f);
    if (!ini) return '';
    const fin = fecha(ini); fin.setDate(fin.getDate() + 1);
    const compacta = (s) => s.replaceAll('-', '');
    const p = new URLSearchParams({
      action: 'TEMPLATE',
      text: `${CON_PLAZO.has(f.tipo) ? 'Cierra: ' : ''}${f.titulo}`,
      dates: `${compacta(ini)}/${compacta(fin.toISOString().slice(0, 10))}`,
      details: `${f.institucion}\n${f.url}`,
      location: f.lugar || '',
    });
    return `https://calendar.google.com/calendar/render?${p}`;
  }

  function htmlFicha(f) {
    const c = cuando(f);
    const precio = NOMBRE_PRECIO[f.precio];
    const lugar = f.modalidad === 'online' ? 'Online' : f.lugar || (f.modalidad === 'presencial' ? 'Presencial' : '');
    const datos = [];
    if (f.visto && f.visto > primerDia && diasHasta(f.visto) >= -3) datos.push('<li class="dato nuevo">Nuevo</li>');
    if (c.urgente) datos.push(`<li class="dato urgente">${esc(c.frase)}</li>`);
    datos.push(`<li class="dato">${esc(NOMBRE_TIPO[f.tipo] || 'Actividad')}</li>`);
    if (precio) datos.push(`<li class="dato ${f.precio === 'pago' ? '' : 'gratis'}">${esc(precio)}</li>`);
    if (f.area && f.area !== 'General') datos.push(`<li class="dato">${esc(f.area)}</li>`);
    if (f.extra) datos.push(`<li class="dato">${esc(f.extra)}</li>`);
    const cal = enlaceCalendario(f);
    const guardado = guardados.has(f.id);
    return `<li class="ficha">
      <div class="fecha${c.libre ? ' libre' : ''}${c.urgente ? ' urgente' : ''}">
        ${c.rotulo ? `<span class="rotulo">${esc(c.rotulo)}</span>` : ''}
        <span class="dia">${esc(c.dia)}</span>
        ${c.mes ? `<span class="mes">${esc(c.mes)}</span>` : ''}
      </div>
      <div class="cuerpo">
        <h3><a href="${esc(urlSegura(f.url))}" target="_blank" rel="noopener">${esc(f.titulo)}</a></h3>
        <p class="quien"><b>${esc(f.institucion)}</b>${lugar ? ` · ${esc(lugar)}` : ''}</p>
        ${f.descripcion ? `<p class="descripcion">${esc(f.descripcion)}</p>` : ''}
        <ul class="datos">${datos.join('')}</ul>
      </div>
      <div class="acciones">
        <a class="ir" href="${esc(urlSegura(f.url))}" target="_blank" rel="noopener">Ir al sitio ${ICONO_FLECHA}</a>
        <div class="secundarias">
          ${cal ? `<a class="icono" href="${esc(cal)}" target="_blank" rel="noopener" title="Agregar a Google Calendar" aria-label="Agregar a Google Calendar">${ICONO_CALENDARIO}</a>` : ''}
          <button type="button" class="icono" data-guardar="${esc(f.id)}" aria-pressed="${guardado}" title="${guardado ? 'Quitar de guardados' : 'Guardar'}" aria-label="${guardado ? 'Quitar de guardados' : 'Guardar'}: ${esc(f.titulo)}">${ICONO_GUARDAR}</button>
        </div>
      </div>
    </li>`;
  }

  function pintarPestanas() {
    $('#pestanas').innerHTML = GRUPOS.map((g) => {
      const n = items.filter((f) => pasa(f, 'tipo') && (!g.tipos || g.tipos.includes(f.tipo))).length;
      return `<button type="button" class="pestana" role="tab" aria-selected="${estado.tipo === g.clave}" data-tipo="${g.clave}">${g.nombre}<small>${n}</small></button>`;
    }).join('');
  }

  function pintar() {
    const lista = ordenar(items.filter((f) => pasa(f)));
    const visibles = lista.slice(0, estado.pagina * POR_PAGINA);
    $('#lista').innerHTML = visibles.map(htmlFicha).join('');
    $('#vacio').hidden = lista.length > 0;
    $('#mas').hidden = visibles.length >= lista.length;
    $('#mas').textContent = `Ver más (quedan ${lista.length - visibles.length})`;

    const hayFiltros = ['q', 'tipo', 'precio', 'modalidad', 'chile', 'fecha', 'area', 'institucion'].some((k) => estado[k]) || estado.guardados;
    $('#limpiar').hidden = !hayFiltros;
    $('#conteo').textContent = estado.guardados
      ? `${lista.length} ${lista.length === 1 ? 'guardado' : 'guardados'}`
      : `${lista.length.toLocaleString('es-CL')} ${lista.length === 1 ? 'resultado' : 'resultados'}`;
    if (estado.guardados && !lista.length) {
      $('#vacio h3').textContent = 'Todavía no guardas nada';
      $('#vacio p').textContent = 'Usa el marcador de cada ficha para armar tu lista. Queda guardada en este navegador.';
    } else {
      $('#vacio h3').textContent = 'No encontramos nada con esa búsqueda';
      $('#vacio p').textContent = 'Prueba con otra palabra o quita algún filtro.';
    }

    pintarPestanas();
    document.querySelectorAll('.chip').forEach((b) => b.setAttribute('aria-pressed', String(estado[b.dataset.filtro] === b.dataset.valor)));
    $('#area').value = estado.area; $('#area').parentElement.classList.toggle('activo', !!estado.area);
    $('#institucion').value = estado.institucion; $('#institucion').parentElement.classList.toggle('activo', !!estado.institucion);
    $('#orden').value = estado.orden;
    $('#ver-guardados').setAttribute('aria-pressed', String(estado.guardados));
    $('#cuenta-guardados').textContent = items.filter((f) => guardados.has(f.id)).length;
    $('#pronto').hidden = hayFiltros || !$('#pronto-carril').children.length;
    escribirUrl();
  }

  function pintarPronto() {
    const proximos = items
      .map((f) => ({ f, c: cuando(f) }))
      .filter(({ f, c }) => !c.libre && c.urgente && f.tipo !== 'cultura')
      .sort((a, b) => Number(b.f.chile) - Number(a.f.chile) || a.c.faltan - b.c.faltan)
      .slice(0, 14);
    $('#pronto-carril').innerHTML = proximos.map(({ f, c }) => `<a class="boleto" href="${esc(urlSegura(f.url))}" target="_blank" rel="noopener">
      <span class="cuando">${esc(c.frase)} · ${esc(NOMBRE_TIPO[f.tipo] || '')}</span>
      <span class="titulo">${esc(f.titulo)}</span>
      <span class="quien">${esc(f.institucion)}</span>
    </a>`).join('');
  }

  function llenarSelectores() {
    const contar = (campo) => {
      const m = new Map();
      for (const f of items) if (f[campo]) m.set(f[campo], (m.get(f[campo]) || 0) + 1);
      return m;
    };
    const areas = [...contar('area')].filter(([a]) => a !== 'General').sort((a, b) => a[0].localeCompare(b[0], 'es'));
    $('#area').insertAdjacentHTML('beforeend', areas.map(([a, n]) => `<option value="${esc(a)}">${esc(a)} (${n})</option>`).join(''));
    const inst = [...contar('institucion')].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'));
    $('#institucion').insertAdjacentHTML('beforeend', inst.map(([a, n]) => `<option value="${esc(a)}">${esc(a)} (${n})</option>`).join(''));
  }

  function pintarPie(datos) {
    $('#fuentes').innerHTML = (datos.fuentes || []).filter((f) => f.total > 0).map((f) =>
      `<li><a href="${esc(urlSegura(f.sitio))}" target="_blank" rel="noopener">${esc(f.nombre)}</a><span>${f.total}</span></li>`).join('');
    const d = new Date(datos.actualizado);
    const texto = d.toLocaleString('es-CL', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    $('#actualizado').textContent = `Última actualización: ${texto}. El catálogo se revisa solo todos los días y lo vencido se retira automáticamente.`;
    const horas = (Date.now() - d.getTime()) / 36e5;
    const hace = horas < 1 ? 'hace menos de una hora' : horas < 24 ? `hace ${Math.round(horas)} h` : `hace ${Math.round(horas / 24)} días`;
    const nInst = new Set(items.map((f) => f.institucion)).size;
    $('#estado').innerHTML = `<span class="punto"></span><b>${items.length.toLocaleString('es-CL')}</b> oportunidades vigentes de <b>${nInst}</b> instituciones · actualizado ${hace}`;
  }

  /* ---------- Dirección compartible ---------- */

  function leerUrl() {
    const p = new URLSearchParams(location.search);
    for (const k of ['q', 'tipo', 'precio', 'modalidad', 'chile', 'fecha', 'area', 'institucion', 'orden']) if (p.has(k)) estado[k] = p.get(k);
    if (!GRUPOS.some((g) => g.clave === estado.tipo)) estado.tipo = '';
    if (!['pronto', 'nuevo', 'az'].includes(estado.orden)) estado.orden = 'pronto';
    $('#q').value = estado.q;
  }
  function escribirUrl() {
    const p = new URLSearchParams();
    for (const k of ['q', 'tipo', 'precio', 'modalidad', 'chile', 'fecha', 'area', 'institucion']) if (estado[k]) p.set(k, estado[k]);
    if (estado.orden !== 'pronto') p.set('orden', estado.orden);
    const s = p.toString();
    history.replaceState(null, '', s ? `?${s}` : location.pathname);
  }

  /* ---------- Eventos ---------- */

  let relojAviso;
  function avisar(texto) {
    const a = $('#aviso');
    a.textContent = texto; a.classList.add('visible');
    clearTimeout(relojAviso); relojAviso = setTimeout(() => a.classList.remove('visible'), 1800);
  }
  const cambiar = (cambios) => { Object.assign(estado, cambios, { pagina: 1 }); pintar(); };
  const limpiar = () => { $('#q').value = ''; cambiar({ q: '', tipo: '', precio: '', modalidad: '', chile: '', fecha: '', area: '', institucion: '', guardados: false }); };

  function conectar() {
    let reloj;
    $('#q').addEventListener('input', (e) => { clearTimeout(reloj); reloj = setTimeout(() => cambiar({ q: e.target.value.trim() }), 140); });
    document.addEventListener('keydown', (e) => {
      if (e.key === '/' && !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) { e.preventDefault(); $('#q').focus(); }
      if (e.key === 'Escape' && document.activeElement === $('#q')) { $('#q').value = ''; cambiar({ q: '' }); }
    });
    $('#pestanas').addEventListener('click', (e) => { const b = e.target.closest('[data-tipo]'); if (b) cambiar({ tipo: b.dataset.tipo }); });
    document.querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.filtro; cambiar({ [k]: estado[k] === b.dataset.valor ? '' : b.dataset.valor });
    }));
    $('#area').addEventListener('change', (e) => cambiar({ area: e.target.value }));
    $('#institucion').addEventListener('change', (e) => cambiar({ institucion: e.target.value }));
    $('#orden').addEventListener('change', (e) => cambiar({ orden: e.target.value }));
    $('#limpiar').addEventListener('click', limpiar);
    $('#limpiar-2').addEventListener('click', limpiar);
    $('#mas').addEventListener('click', () => { estado.pagina++; pintar(); });
    $('#ver-guardados').addEventListener('click', () => { cambiar({ guardados: !estado.guardados }); if (estado.guardados) $('#resultados').scrollIntoView(); });
    $('#lista').addEventListener('click', (e) => {
      const b = e.target.closest('[data-guardar]');
      if (!b) return;
      const id = b.dataset.guardar;
      if (guardados.has(id)) { guardados.delete(id); avisar('Quitado de guardados'); } else { guardados.add(id); avisar('Guardado en este navegador'); }
      try { localStorage.setItem('bc-guardados', JSON.stringify([...guardados])); } catch { /* sin almacenamiento */ }
      pintar();
    });
    $('#cambiar-tema').addEventListener('click', () => {
      const t = document.documentElement.dataset.tema === 'oscuro' ? 'claro' : 'oscuro';
      document.documentElement.dataset.tema = t;
      try { localStorage.setItem('bc-tema', t); } catch { /* sin almacenamiento */ }
    });
  }

  /* ---------- Arranque ---------- */

  async function iniciar() {
    $('#lista').innerHTML = '<li class="fantasma"></li>'.repeat(5);
    conectar();
    let datos;
    try {
      const r = await fetch('datos/catalogo.json', { cache: 'no-cache' });
      if (!r.ok) throw new Error(r.status);
      datos = await r.json();
    } catch {
      $('#lista').innerHTML = '';
      $('#estado').textContent = 'No pudimos cargar el catálogo. Recarga la página en un momento.';
      return;
    }
    // «Hoy» es el día del visitante; lo que venció desde la última recolección no se muestra.
    const ahora = new Date();
    hoy = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}-${String(ahora.getDate()).padStart(2, '0')}`;
    items = (datos.items || []).filter((f) => {
      const fin = f.cierre || f.inicio;
      return !fin || fin >= hoy;
    });
    primerDia = items.reduce((m, f) => (f.visto && f.visto < m ? f.visto : m), '9999');
    for (const f of items) {
      f._texto = plano(`${f.titulo} ${f.institucion} ${f.descripcion} ${f.area} ${NOMBRE_TIPO[f.tipo] || ''} ${f.lugar} ${f.extra} ${f.modalidad} ${f.precio === 'pago' ? 'pagado' : 'gratis gratuito'}`);
      const clave = fechaClave(f);
      // Orden por defecto: con fecha (lo más próximo primero), luego sin fecha de Chile, luego el resto.
      f._orden = clave ? diasHasta(clave) : (f.publicado ? 5000 : f.chile ? 6000 : 7000);
    }
    items.forEach((f, i) => { f._orden += i / 1e5; });
    leerUrl();
    llenarSelectores();
    pintarPronto();
    pintarPie(datos);
    pintar();
  }

  iniciar();
})();
