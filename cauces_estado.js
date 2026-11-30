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
  var RIO_KM = 6, rios = {}, riosCapa = null, pidiendo = false, CLAVE = 'mp_rios_v1';
  try { rios = JSON.parse(localStorage.getItem(CLAVE) || '{}') || {}; } catch (e) { rios = {}; }
  function sinTildes(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^rio\s+|^a(rroyo)?\.?\s+/, '').trim(); }
  function nombreRio(txt) { return sinTildes(String(txt || '').split(' - ')[0]); }
  function km(a, b) { var R = 6371, d = Math.PI / 180, x = (b[1] - a[1]) * d * Math.cos((a[0] + b[0]) / 2 * d), y = (b[0] - a[0]) * d; return R * Math.sqrt(x * x + y * y); }
  function pedirRios() {
    if (pidiendo || typeof caucesMarkers === 'undefined' || !caucesMarkers.length) return;
    var falta = caucesMarkers.filter(function (it) { return !rios[it.id]; });
    if (!falta.length) return;
    pidiendo = true;
    var q = '[out:json][timeout:40];(' + falta.map(function (it) { var p = it.marker.getLatLng();
      return 'way(around:3000,' + p.lat.toFixed(4) + ',' + p.lng.toFixed(4) + ')[waterway~"^(river|stream|canal)$"];'; }).join('') + ');out geom;';
    fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: 'data=' + encodeURIComponent(q) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var ways = (j.elements || []).filter(function (w) { return w.geometry; });
        falta.forEach(function (it) {
          var p = it.marker.getLatLng(), c = [p.lat, p.lng], nom = nombreRio(it.txt);
          var cerca = ways.map(function (w) {
            var pts = w.geometry.map(function (g) { return [g.lat, g.lon]; });
            return { w: w, pts: pts, d: Math.min.apply(null, pts.map(function (q2) { return km(c, q2); })) };
          }).filter(function (x) { return x.d <= 3; });
          var mismos = cerca.filter(function (x) { var n = sinTildes((x.w.tags || {}).name); return nom && n && (n.indexOf(nom) >= 0 || nom.indexOf(n) >= 0); });
          var elegidos = mismos.length ? mismos : cerca.filter(function (x) { return (x.w.tags || {}).waterway === 'river'; }).sort(function (a, b) { return a.d - b.d; }).slice(0, 1);
          // tramos dentro de RIO_KM km de la estación
          var tramos = [];
          elegidos.forEach(function (x) {
            var t = [];
            x.pts.forEach(function (q2) { if (km(c, q2) <= RIO_KM) t.push([+q2[0].toFixed(5), +q2[1].toFixed(5)]); else if (t.length) { if (t.length > 1) tramos.push(t); t = []; } });
            if (t.length > 1) tramos.push(t);
          });
          rios[it.id] = { t: tramos, ts: Date.now() };
        });
        try { localStorage.setItem(CLAVE, JSON.stringify(rios)); } catch (e) { }
        dibujarRios();
      })
      .catch(function () { })
      .then(function () { pidiendo = false; });
  }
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
        L.circle(it.marker.getLatLng(), { pane: 'riosPane', radius: 2500, color: col, weight: 2, fillColor: col, fillOpacity: 0.12, interactive: false }).addTo(riosCapa);
      }
    });
    if (caucesMarkers.some(function (it) { return !rios[it.id]; })) pedirRios();
  }

  // chip de la cabecera: cuántas estaciones están en cada estado
  function chip() {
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
    dibujarRios(); chip();
  }

  function leyenda() {
    var box = $('cauces-leyenda');
    if (!box) return;
    box.innerHTML = ['verde', 'amarillo', 'naranja', 'rojo', 'bordo'].map(function (e) {
      return '<div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full border border-white" style="background:' + COLOR[e] + '"></span>' +
             '<span class="text-[9px] text-slate-300 font-bold">' + NOMBRE[e] + '</span></div>';
    }).join('') + '<div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full border border-white" style="background:' + SIN_UMBRALES + '"></span>' +
      '<span class="text-[9px] text-slate-300 font-bold">Sin umbrales</span></div>';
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
      var destacada = mismaEstacion(f, id);
      return '<div class="flex items-start gap-2 py-2 border-b border-slate-700/60 last:border-0' + (destacada && !soloEsta ? ' bg-sky-500/10 -mx-2 px-2 rounded' : '') + '">' +
        '<span class="w-2.5 h-2.5 mt-1 rounded-full shrink-0" style="background:' + (COLOR[f.estado] || '#475569') + '"></span>' +
        '<div class="min-w-0 flex-1">' +
          '<p class="text-[12px] font-bold text-white leading-tight truncate">' + esc(f.nombre || f.estacion) + (f.provincia ? ' <span class="text-slate-400 font-normal">· ' + esc(f.provincia) + '</span>' : '') + '</p>' +
          '<p class="text-[11px] text-slate-300 mt-0.5">' + chip(f.previo) + ' <i class="fa-solid fa-arrow-right text-[9px] text-slate-500 mx-0.5"></i> ' + chip(f.estado) +
          (f.valor != null ? ' <span class="font-mono text-slate-400 ml-1">' + Number(f.valor).toFixed(2) + ' m</span>' : '') + '</p>' +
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
      pintar();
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
