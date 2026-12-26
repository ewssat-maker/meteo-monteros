/* Cauces de Ríos: estaciones pintadas según su estado de alerta + historial de cambios de estado.
   Se alimenta de /api/alertas_rio (estado actual) y /api/alertas_rio/historial (cambios de los últimos días). */
(function () {
  var BACK = 'https://metricmoisture-backend.onrender.com';
  var COLOR = { verde: '#10b981', amarillo: '#eab308', naranja: '#f97316', rojo: '#ef4444', bordo: '#9f1239', sin_datos: '#64748b' };
  var NOMBRE = { verde: 'Normal', amarillo: 'Vigilancia', naranja: 'Alerta', rojo: 'Alerta severa', bordo: 'Emergencia', sin_datos: 'Sin datos' };
  var SIN_UMBRALES = '#22d3ee';                       // estaciones sin niveles de alerta: celeste, como antes
  var estados = {}, alias = {}, historial = [], soloEsta = false;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  function alertaDe(id) { id = String(id); return estados[id] || estados[alias[id]] || null; }
  function colorDe(id) { var a = alertaDe(id); return a ? (COLOR[a.estado] || SIN_UMBRALES) : SIN_UMBRALES; }
  function actual() { return (typeof cauceActualVal !== 'undefined' && cauceActualVal) ? String(cauceActualVal.id) : null; }

  // ---------- ríos: trazado real de OpenStreetMap (Overpass) alrededor de cada estación, del color de su estado ----------
  // Trazados reales de los ríos (OpenStreetMap), 6 km alrededor de cada estación, precalculados en cauces_rios.json
  var rios = {}, riosCapa = null;
  fetch('cauces_rios.json?v=1').then(function (r) { return r.json(); }).then(function (j) { rios = j || {}; if (!rios['10471']) rios['10471'] = rios['32679']; dibujarRios(); }).catch(function () { });
  function dibujarRios() {
    if (typeof mapCauces === 'undefined' || !mapCauces || typeof caucesMarkers === 'undefined') return;
    if (riosCapa) riosCapa.clearLayers(); else riosCapa = L.layerGroup().addTo(mapCauces);
    var sel = actual();
    caucesMarkers.forEach(function (it) {
      var r = rios[it.id], col = colorDe(it.id), elegida = sel && String(it.id) === sel;
      if (r && r.t && r.t.length) {
        r.t.forEach(function (tr) {
          L.polyline(tr, { pane: 'riosPane', color: '#05080f', weight: elegida ? 11 : 8, opacity: 0.55, interactive: false }).addTo(riosCapa);
          L.polyline(tr, { pane: 'riosPane', color: col, weight: elegida ? 6 : 4, opacity: 0.95, lineCap: 'round', interactive: false }).addTo(riosCapa);
        });
      } else {
        // sin trazado: halo del color del estado alrededor de la estación
        L.circle(it.marker.getLatLng(), { pane: 'riosPane', radius: 4000, color: col, weight: 2, fillColor: col, fillOpacity: 0.12, interactive: false }).addTo(riosCapa);
      }
    });
  }

  // ---------- estaciones del SNIH con umbrales automáticos que no están en la lista fija del mapa ----------
  // Se dibujan si están fuera de Normal (o si son canales de riego), para saber dónde está la que avisa.
  var extraCapa = null, extraMarc = {};
  function enMapa(id) { return (caucesMarkers || []).some(function (it) { return String(it.id) === String(id) || alias[String(it.id)] === String(id); }); }
  function popupExtra(a) {
    var canal = a.tipo === 'canal';
    return '<div style="font:12px system-ui;max-width:260px">' +
      '<b>' + esc(a.nombre || a.estacion) + '</b>' + (a.provincia ? ' · ' + esc(a.provincia) : '') + '<br>' +
      (canal ? '<span style="display:inline-block;margin:3px 0;padding:1px 6px;border-radius:4px;background:#0e7490;color:#fff;font-weight:800;font-size:10px">CANAL DE RIEGO</span><br>' : '') +
      chip(a.estado) + (a.valor_confirmado != null ? ' <span style="font-family:monospace">' + Number(a.valor_confirmado).toFixed(2) + ' m</span>' : '') +
      (a.subida_rapida && a.subida_3h != null ? '<br>Subida de +' + Number(a.subida_3h).toFixed(2) + ' m en ' + (a.subida_horas || 3) + ' h' : '') +
      (a.proximo ? '<br>Próximo umbral: ' + esc(a.proximo.nombre) + ' ' + Number(a.proximo.valor).toFixed(2) + ' m' : '') +
      (canal ? '<p style="margin:6px 0 0;color:#475569;font-size:11px;line-height:1.35">' + esc(a.nota || '') + '</p>' : '') +
      '<p style="margin:4px 0 0;color:#64748b;font-size:10px">Estación SNIH ' + esc(a.estacion) + '</p></div>';
  }
  function dibujarExtras() {
    if (typeof mapCauces === 'undefined' || !mapCauces || typeof caucesMarkers === 'undefined') return;
    if (extraCapa) extraCapa.clearLayers(); else extraCapa = L.layerGroup().addTo(mapCauces);
    extraMarc = {};
    Object.keys(estados).forEach(function (k) {
      var a = estados[k];
      if (a.lat == null || a.lon == null || enMapa(k)) return;
      if (!(a.tipo === 'canal' || ['amarillo', 'naranja', 'rojo', 'bordo'].indexOf(a.estado) >= 0)) return;
      var col = COLOR[a.estado] || SIN_UMBRALES, canal = a.tipo === 'canal';
      var html = '<div style="width:16px;height:16px;background:' + col + ';border:2px solid #fff;box-shadow:0 0 0 2px rgba(0,0,0,.45);' +
        (canal ? 'transform:rotate(45deg);border-radius:3px' : 'border-radius:50%') + '"></div>';
      var m = L.marker([a.lat, a.lon], { icon: L.divIcon({ className: '', html: html, iconSize: [16, 16], iconAnchor: [8, 8] }), zIndexOffset: 500 })
        .bindTooltip(esc(a.nombre || k) + (canal ? ' · canal de riego' : '') + ' · ' + (NOMBRE[a.estado] || ''), { direction: 'top', offset: [0, -8], className: 'text-xs font-bold' })
        .bindPopup(popupExtra(a));
      m.addTo(extraCapa); extraMarc[k] = m;
    });
  }
  function irA(id) {
    var m = extraMarc[String(id)];
    if (!m || typeof mapCauces === 'undefined') return false;
    try { mapCauces.flyTo(m.getLatLng(), 10, { duration: 0.6 }); setTimeout(function () { m.openPopup(); }, 650); } catch (e) { }
    try { $('vista-cauces').scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { }
    return true;
  }

  // chip de la cabecera: cuántas estaciones están en cada estado
  function chipEstado() {
    var c = $('cau-live'), t = $('cau-live-txt');
    if (!c || !t) return;
    var ORD = ['bordo', 'rojo', 'naranja', 'amarillo'], cuenta = {};
    Object.keys(estados).forEach(function (k) { var e = estados[k].estado; cuenta[e] = (cuenta[e] || 0) + 1; });
    var peor = ORD.filter(function (e) { return cuenta[e]; })[0];
    if (!Object.keys(estados).length) { c.className = 'rad-chip rad-chip-off'; t.textContent = 'Sin datos de alertas'; return; }
    if (!peor) { c.className = 'rad-chip rad-chip-ok'; t.textContent = 'TODO NORMAL · ' + (cuenta.verde || 0) + ' estaciones'; return; }
    c.className = 'rad-chip rad-chip-atraso';
    c.style.borderColor = COLOR[peor]; c.style.color = '#fde68a';
    t.textContent = ORD.filter(function (e) { return cuenta[e]; }).map(function (e) { return cuenta[e] + ' en ' + NOMBRE[e]; }).join(' · ');
  }

  // ---------- mapa ----------
  function pintar() {
    if (typeof caucesMarkers === 'undefined') return;
    var sel = actual();
    caucesMarkers.forEach(function (it) {
      var elegida = sel && String(it.id) === sel;
      it.marker.setStyle({ fillColor: colorDe(it.id), color: '#ffffff', weight: elegida ? 4 : 2, fillOpacity: elegida ? 1 : 0.9 });
      it.marker.setRadius(elegida ? 11 : 7);
      var a = alertaDe(it.id);
      try { it.marker.setTooltipContent(esc(it.txt) + (a ? ' · ' + (NOMBRE[a.estado] || a.etiqueta || '') : '')); } catch (e) { }
      if (elegida) { try { it.marker.bringToFront(); } catch (e) { } }
    });
    dibujarRios(); dibujarExtras(); chipEstado();
  }

  function leyenda() {
    var box = $('cauces-leyenda');
    if (!box) return;
    box.innerHTML = ['verde', 'amarillo', 'naranja', 'rojo', 'bordo'].map(function (e) {
      return '<div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full border border-white" style="background:' + COLOR[e] + '"></span>' +
             '<span class="text-[9px] text-slate-300 font-bold">' + NOMBRE[e] + '</span></div>';
    }).join('') + '<div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full border border-white" style="background:' + SIN_UMBRALES + '"></span>' +
      '<span class="text-[9px] text-slate-300 font-bold">Sin umbrales</span></div>' +
      '<div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 border border-white" style="background:#94a3b8;transform:rotate(45deg);border-radius:2px"></span>' +
      '<span class="text-[9px] text-slate-300 font-bold">Canal de riego</span></div>';
  }

  // ---------- historial ----------
  function fecha(ts) {
    var d = new Date(ts);
    return d.toLocaleString('es-AR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' });
  }
  function chip(e) {
    return '<span class="inline-block rounded px-1.5 py-0.5 text-[10px] font-black text-white" style="background:' + (COLOR[e] || '#475569') + '">' + esc(NOMBRE[e] || e || '—') + '</span>';
  }
  function mismaEstacion(fila, id) {
    if (!id) return false;
    var f = String(fila.estacion);
    return f === id || alias[id] === f || alias[f] === id;
  }
  function pintarHistorial() {
    var lista = $('cauce-historial-lista');
    if (!lista) return;
    var id = actual();
    var filas = soloEsta ? historial.filter(function (f) { return mismaEstacion(f, id); }) : historial;
    var b1 = $('cauce-hist-todas'), b2 = $('cauce-hist-esta');
    var on = 'px-2 py-1 rounded-lg bg-sky-500 text-slate-900', off = 'px-2 py-1 rounded-lg text-slate-400';
    if (b1) b1.className = soloEsta ? off : on;
    if (b2) b2.className = soloEsta ? on : off;
    if (!filas.length) {
      lista.innerHTML = '<p class="text-[11px] text-slate-400 py-2">' + (soloEsta ? 'Esta estación no cambió de estado en los últimos 7 días.' : 'Sin cambios de estado en los últimos 7 días.') + '</p>';
      return;
    }
    lista.innerHTML = filas.map(function (f) {
      var destacada = mismaEstacion(f, id), a = estados[String(f.estacion)] || {}, canal = a.tipo === 'canal' || /^canal/i.test(f.nombre || '');
      return '<div class="flex items-start gap-2 py-2 border-b border-slate-700/60 last:border-0' + (destacada && !soloEsta ? ' bg-sky-500/10 -mx-2 px-2 rounded' : '') + '">' +
        '<span class="w-2.5 h-2.5 mt-1 rounded-full shrink-0" style="background:' + (COLOR[f.estado] || '#475569') + '"></span>' +
        '<div class="min-w-0 flex-1">' +
          '<p class="text-[12px] font-bold text-white leading-tight truncate">' + esc(f.nombre || f.estacion) + (f.provincia ? ' <span class="text-slate-400 font-normal">· ' + esc(f.provincia) + '</span>' : '') + '</p>' +
          (canal ? '<span class="inline-block mt-0.5 rounded px-1.5 py-0.5 text-[9px] font-black text-white" style="background:#0e7490">CANAL DE RIEGO</span>' : '') +
          '<p class="text-[11px] text-slate-300 mt-0.5">' + chip(f.previo) + ' <i class="fa-solid fa-arrow-right text-[9px] text-slate-500 mx-0.5"></i> ' + chip(f.estado) +
          (f.valor != null ? ' <span class="font-mono text-slate-400 ml-1">' + Number(f.valor).toFixed(2) + ' m</span>' : '') + '</p>' +
          (canal ? '<p class="text-[10px] text-slate-400 mt-1 leading-snug">' + esc(a.nota || 'Es un canal de riego, no un río: su nivel lo manejan las compuertas y puede subir sin que llueva.') + '</p>' : '') +
          (a.lat != null && !enMapa(f.estacion) ? '<button type="button" data-ubicar="' + esc(f.estacion) + '" class="mt-1 text-[10px] font-bold text-sky-400"><i class="fa-solid fa-location-dot mr-1"></i>Ver en el mapa</button>' : '') +
        '</div>' +
        '<span class="text-[10px] font-mono text-slate-400 shrink-0 text-right">' + esc(fecha(f.ts)) + '</span>' +
      '</div>';
    }).join('');
  }

  // ---------- datos ----------
  async function cargarEstados() {
    try {
      var r = await fetch(BACK + '/api/alertas_rio', { cache: 'no-store' });
      var j = await r.json();
      estados = (j && j.alertas) || {};
      alias = (j && j.alias) || {};
      pintar(); pintarHistorial();
    } catch (e) { /* backend dormido o reiniciando: se reintenta en el próximo ciclo */ }
  }
  async function cargarHistorial() {
    try {
      var r = await fetch(BACK + '/api/alertas_rio/historial?dias=7', { cache: 'no-store' });
      var j = await r.json();
      historial = (j && j.historial) || [];
      pintarHistorial();
    } catch (e) {
      var lista = $('cauce-historial-lista');
      if (lista && !historial.length) lista.innerHTML = '<p class="text-[11px] text-slate-400 py-2">No se pudo cargar el historial. Se reintenta en un minuto.</p>';
    }
  }
  function visible() { var v = $('vista-cauces'); return v && !v.classList.contains('hidden'); }
  var ultimaCarga = 0;
  function refrescar() {                               // como mucho una vez cada 10 s
    if (Date.now() - ultimaCarga < 10000) return;
    ultimaCarga = Date.now();
    cargarEstados(); cargarHistorial();
  }

  // Al elegir otra estación o cambiar de provincia se repinta (los marcadores se recrean en cargarCauces)
  ['seleccionarCauce', 'cargarCauces'].forEach(function (nombre) {
    var orig = window[nombre];
    if (typeof orig !== 'function') return;
    window[nombre] = function () { var res = orig.apply(this, arguments); pintar(); pintarHistorial(); return res; };
  });

  document.addEventListener('click', function (e) {
    var u = e.target.closest && e.target.closest('[data-ubicar]');
    if (u) { irA(u.getAttribute('data-ubicar')); return; }
    var t = e.target.closest && e.target.closest('#cauce-hist-todas, #cauce-hist-esta');
    if (!t) return;
    soloEsta = t.id === 'cauce-hist-esta';
    pintarHistorial();
  });

  window.MP_cauces = { pintar: pintar, cargarEstados: cargarEstados, cargarHistorial: cargarHistorial, colorDe: colorDe };
  leyenda();
  refrescar();
  setInterval(function () { if (visible()) { ultimaCarga = 0; refrescar(); } }, 60000);
  // al entrar a Cauces se actualiza enseguida
  var v = $('vista-cauces');
  if (v && typeof MutationObserver === 'function') {
    new MutationObserver(function () { if (visible()) refrescar(); }).observe(v, { attributes: true, attributeFilter: ['class'] });
  }
})();
