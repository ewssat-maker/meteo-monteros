/* MetricPoint · Advertencias por localidad a medida que avanzan las tormentas.
 * Junta las celdas que siguen los radares (Termas RMA11, Las Lajitas RMA20) y el radar satelital, toma las localidades
 * que cada celda "podría alcanzar" en los próximos 60 min y les pone un color según la intensidad de la celda.
 *
 * Umbrales (Organización Meteorológica Mundial, intensidad de la lluvia, Guía OMM-N° 8; Z = 200·R^1,6):
 *   Amarillo  ≥ 40 dBZ   lluvia fuerte     (≥ 10 mm/h)
 *   Naranja   ≥ 50 dBZ   lluvia violenta   (≥ 50 mm/h), o ≥ 45 dBZ intensificándose
 *   Rojo      ≥ 55 dBZ con posible granizo, o ≥ 60 dBZ: tormenta severa, granizo de 2 cm o más (criterio OMM de severidad)
 * Se pinta la ZONA de la localidad (8 km) con un color suave, debajo del radar y del Vigía: no hay puntos ni carteles fijos.
 * Tocando la zona se abre el detalle. Se prende y apaga con el botón chico del mapa o desde el panel; queda guardado.
 * Es orientativo: lo calcula el sistema con la trayectoria de cada celda; no reemplaza los avisos oficiales.
 */
window.MPAvisos = (function () {
  const BACK = 'https://metricmoisture-backend.onrender.com';
  const FUENTES = [
    { nombre: 'Radar Termas', url: '/api/radar/RMA11/seguimiento' },
    { nombre: 'Radar Las Lajitas', url: '/api/radar/RMA20/seguimiento' },
    { nombre: 'Radar satelital', url: '/api/goes/radar/seguimiento' },
  ];
  const NIVELES = {
    amarillo: { n: 1, color: '#facc15', titulo: 'Lluvia fuerte', texto: 'lluvia fuerte (10 mm/h o más, OMM)' },
    naranja: { n: 2, color: '#f97316', titulo: 'Lluvia muy intensa', texto: 'lluvia violenta (50 mm/h o más, OMM) y ráfagas' },
    rojo: { n: 3, color: '#ef4444', titulo: 'Tormenta severa', texto: 'tormenta severa con posible granizo de 2 cm o más (OMM)' },
  };
  const MAX_MIN = 60, CADA_MS = 60000, RADIO_M = 8000, SUAVE = 0.34, CLAVE = 'mp_avisos_loc';
  let mapa = null, capa = null, lista = null, activo = false, timer = null, LOC = null, boton = null;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  function nivelCelda(c) {
    const z = Number(c.max_dbz) || 0;
    if ((c.granizo_posible && z >= 55) || z >= 60) return 'rojo';
    if (z >= 50 || (z >= 45 && c.tendencia === 'intensificándose')) return 'naranja';
    if (z >= 40) return 'amarillo';
    return null;
  }

  async function localidades() {
    if (LOC) return LOC;
    try { LOC = await (await fetch('localidades_noa.json?v=1')).json(); } catch (e) { LOC = {}; }
    return LOC;
  }

  async function leer(f) {
    try {
      const r = await fetch(BACK + f.url, { cache: 'no-store' });
      if (!r.ok) return [];
      const j = await r.json();
      return [j.celda].concat(j.otras_celdas || []).filter(Boolean).map(c => Object.assign({ fuente: f.nombre }, c));
    } catch (e) { return []; }
  }

  async function calcular() {
    const loc = await localidades();
    const celdas = (await Promise.all(FUENTES.map(leer))).flat();
    const porLoc = {};
    celdas.forEach(c => {
      const nv = nivelCelda(c);
      if (!nv) return;
      (c.podria_alcanzar || []).forEach(l => {
        if (l.en_min > MAX_MIN || !loc[l.localidad]) return;
        const a = porLoc[l.localidad];
        const mejor = !a || NIVELES[nv].n > NIVELES[a.nivel].n || (NIVELES[nv].n === NIVELES[a.nivel].n && l.en_min < a.en_min);
        if (mejor) porLoc[l.localidad] = { nivel: nv, en_min: l.en_min, dbz: c.max_dbz, fuente: c.fuente, rumbo: c.rumbo_texto, vel: c.velocidad_kmh };
      });
    });
    return Object.keys(porLoc).map(k => Object.assign({ localidad: k, lat: loc[k][0], lon: loc[k][1] }, porLoc[k]))
      .sort((a, b) => NIVELES[b.nivel].n - NIVELES[a.nivel].n || a.en_min - b.en_min);
  }

  function cuando(m) { return m <= 5 ? 'ahora o en minutos' : 'en ~' + m + ' min'; }

  function dibujar(av) {
    if (!capa) return;
    capa.clearLayers();
    // los más graves se dibujan al final (quedan arriba). La transparencia es de toda la capa: donde se superponen dos
    // localidades vecinas el color no se suma ni se oscurece
    av.slice().reverse().forEach(a => {
      const N = NIVELES[a.nivel];
      const m = L.circle([a.lat, a.lon], { radius: RADIO_M, stroke: false, fillColor: N.color, fillOpacity: 1, pane: 'avisosPane' })
        .bindTooltip('<b>' + esc(a.localidad) + '</b> · ' + N.titulo + ' ' + cuando(a.en_min), { direction: 'top', className: 'text-[10px] font-bold' })
        .bindPopup('<div style="font:12px system-ui;max-width:240px"><b>' + esc(a.localidad) + '</b><br>' +
          '<span style="display:inline-block;margin:3px 0;padding:1px 6px;border-radius:4px;background:' + N.color + ';color:#0f172a;font-weight:800;font-size:10px">' + N.titulo.toUpperCase() + '</span><br>' +
          'Podría tener ' + N.texto + ' ' + cuando(a.en_min) + '.<br>' +
          '<span style="color:#64748b;font-size:11px">Celda de ' + Math.round(a.dbz) + ' dBZ · ' + esc(a.fuente) + (a.rumbo ? ' · ' + esc(a.rumbo) : '') + (a.vel ? ' a ' + a.vel + ' km/h' : '') +
          '<br>Orientativo, calculado con la trayectoria de la celda. No reemplaza los avisos oficiales.</span></div>');
      m.addTo(capa);
    });
    if (lista) {
      lista.innerHTML = av.length ? av.slice(0, 12).map(a => '<div style="display:flex;align-items:center;gap:6px;margin-top:3px">' +
        '<span style="width:9px;height:9px;border-radius:50%;background:' + NIVELES[a.nivel].color + ';flex:none"></span>' +
        '<span style="color:#e2e8f0;font-weight:700">' + esc(a.localidad) + '</span>' +
        '<span style="color:#94a3b8">' + NIVELES[a.nivel].titulo.toLowerCase() + ' ' + cuando(a.en_min) + '</span></div>').join('') +
        (av.length > 12 ? '<div style="color:#64748b;margin-top:3px">y ' + (av.length - 12) + ' más en el mapa</div>' : '')
        : '<div style="color:#64748b;margin-top:3px">Sin localidades amenazadas en los próximos 60 min.</div>';
    }
  }

  async function ciclo() { if (!activo) return; const av = await calcular(); if (activo) dibujar(av); }

  function guardado() { try { return localStorage.getItem(CLAVE) !== '0'; } catch (e) { return true; } }

  function pintarBoton() {
    if (!boton) return;
    boton.setAttribute('aria-pressed', activo ? 'true' : 'false');
    boton.title = (activo ? 'Ocultar' : 'Mostrar') + ' localidades que podría alcanzar la tormenta';
    boton.style.cssText = 'width:30px;height:30px;padding:0;border-radius:9px;cursor:pointer;display:flex;align-items:center;justify-content:center;' +
      'background:rgba(15,23,42,.6);border:1px solid ' + (activo ? 'rgba(250,204,21,.7)' : 'rgba(100,116,139,.4)') + ';color:' + (activo ? '#facc15' : '#94a3b8') + ';opacity:' + (activo ? 0.9 : 0.6);
  }

  function iniciar(map, contLista) {
    mapa = map; lista = contLista;
    if (!mapa.getPane('avisosPane')) { const p = mapa.createPane('avisosPane'); p.style.zIndex = 235; p.style.opacity = SUAVE; p.style.filter = 'blur(4px)'; }
    capa = L.layerGroup().addTo(mapa);
    const Ctl = L.Control.extend({ options: { position: 'topright' }, onAdd: function () {
      boton = L.DomUtil.create('button'); boton.type = 'button'; boton.id = 'btn-avisos-loc';
      boton.setAttribute('aria-label', 'Localidades en el camino de la tormenta');
      boton.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.500a2.500 2.500 0 0 1 0 5z"/></svg>';
      boton.onclick = () => activar(!activo);
      L.DomEvent.disableClickPropagation(boton);
      pintarBoton();
      return boton;
    } });
    new Ctl().addTo(mapa);
  }

  // sinGuardar: lo usan los monitores de Nowcasting (cada uno recuerda lo suyo), para no cambiar la preferencia del módulo Radar
  function activar(si, sinGuardar) {
    activo = !!si;
    if (!sinGuardar) try { localStorage.setItem(CLAVE, activo ? '1' : '0'); } catch (e) { }
    pintarBoton();
    const ch = document.getElementById('chk-avisos-loc'); if (ch) ch.checked = activo;
    if (timer) { clearInterval(timer); timer = null; }
    if (!activo) { if (capa) capa.clearLayers(); if (lista) lista.innerHTML = ''; return; }
    ciclo(); timer = setInterval(ciclo, CADA_MS);
  }

  return { iniciar, activar, activas: () => activo, guardado, calcular, nivelCelda };
})();
