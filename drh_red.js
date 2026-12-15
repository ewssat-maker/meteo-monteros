/* Tiempo Real · Red Meteorológica DRH Tucumán (estaciones de Recursos Hídricos, vía SchLab).
   Se muestra sola en el mapa, como las demás redes, con la misma regla de zoom (MP_tel.ordenar: aparecen más estaciones al
   acercar, sin pisarse). Si el servidor vuelve a restringir la red (DRH_PUBLICO=0), solo la ven las cuentas habilitadas. */
(function () {
  'use strict';
  var BACK = (window.METRIC_BACKEND || 'https://metricmoisture-backend.onrender.com');
  var REFRESCO_MS = 5 * 60 * 1000;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var ls = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
             set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { } },
             del: function (k) { try { localStorage.removeItem(k); } catch (e) { } } };
  var activa = false, capa = null, timer = null, estaciones = [];

  function mapa() { return (typeof mapTelemetria !== 'undefined') ? mapTelemetria : null; }
  function token() { return ls.get('metric_token'); }

  // ---------- leyenda (la red se muestra sola en el mapa, como WU, SNIH y EEAOC: sin panel ni botón) ----------
  var COLOR = '#14b8a6';
  function leyenda() {
    var caja = $('tel-leyenda'); if (!caja || caja.querySelector('.mp-drh')) return;
    var d = document.createElement('div'); d.className = 'flex items-center gap-1.5 mp-drh';
    d.innerHTML = '<span class="w-2.5 h-2.5 rounded-full border border-white" style="background:' + COLOR + '"></span><span class="text-[9px] text-slate-300 font-bold">Recursos Hídricos (DRH)</span>';
    caja.appendChild(d);
  }
  function info() { }
  function pintarBoton() { }

  // ---------- datos y mapa ----------
  async function cargar() {
    var tk = token();
    // Mientras la red sea pública el servidor responde sin sesión; si se vuelve a restringir, pide ingresar.
    var r = await fetch(BACK + '/api/drh/estaciones', { headers: tk ? { Authorization: 'Bearer ' + tk } : {}, cache: 'no-store' });
    if (r.status === 401 && !tk) return false;
    if (r.status === 403 || r.status === 401) return false;          // cuenta sin acceso (si la red se vuelve a restringir)
    var j = await r.json();
    if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status));
    estaciones = j.estaciones || [];
    dibujar();
    var con = estaciones.filter(function (e) { return e.estado === 'enlinea'; }).length;
    info('<i class="fa-solid fa-circle" style="color:#38bdf8;font-size:7px;vertical-align:middle;margin-right:4px"></i>' +
      con + ' de ' + estaciones.length + ' estaciones en línea · temperatura y lluvia del día · ' +
      new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) + (j.status === 'atrasado' ? ' · <span style="color:#fbbf24">datos atrasados</span>' : ''));
    return true;
  }

  function etiqueta(e) {
    var t = e.temp != null ? '<b style="color:#fca5a5">' + Math.round(e.temp) + '°</b><span style="color:#64748b;font-size:9px"> ahora</span>' : '<span style="color:#64748b">--</span>';
    var ll = '<span style="color:' + ((e.lluvia_dia || 0) > 0 ? '#22d3ee' : '#64748b') + ';margin-left:6px">' + (e.lluvia_dia != null ? e.lluvia_dia.toFixed(1) + ' mm' : '-- mm') + '</span>';
    return '<div style="position:absolute;left:0;top:0;width:max-content;transform:translate(-50%,calc(-100% - 12px));white-space:nowrap;font:600 11px ui-monospace,SFMono-Regular,monospace;' +
      (e.atrasado ? 'opacity:.75;' : '') + 'background:rgba(7,12,22,.9);border:1px ' + (e.atrasado ? 'dashed #f59e0b' : 'solid #1e3350') + ';border-radius:8px;padding:3px 7px;color:#e2e8f0;box-shadow:0 4px 14px rgba(0,0,0,.4);line-height:1.25">' +
      '<div style="font:700 9px Inter,system-ui,sans-serif;color:#94a3b8;letter-spacing:.03em;max-width:120px;overflow:hidden;text-overflow:ellipsis">' + esc(e.nombre) + '</div>' + t + ll +
      (e.atrasado ? '<div style="font:700 8.5px Inter,system-ui,sans-serif;color:#fbbf24">dato atrasado' + (e.edad_min != null ? ' · ' + edadTxt(e.edad_min) : '') + '</div>' : '') + '</div>';
  }
  function edadTxt(m) { return m < 60 ? 'hace ' + m + ' min' : (m < 2880 ? 'hace ' + Math.round(m / 60) + ' h' : 'hace ' + Math.round(m / 1440) + ' días'); }
  function detalle(e) {
    var h = e.hora ? new Date(e.hora).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'sin hora';
    return '<b>' + esc(e.nombre) + '</b> (DRH, ' + (e.altura_m != null ? Math.round(e.altura_m) + ' m' : '') + ')<br>' +
      'Temperatura: ' + (e.temp != null ? e.temp.toFixed(1) + ' °C' : '--') + '<br>' +
      'Lluvia del día: ' + (e.lluvia_dia != null ? e.lluvia_dia.toFixed(1) + ' mm' : '--') + ' · último intervalo: ' + (e.lluvia_parcial != null ? e.lluvia_parcial.toFixed(1) + ' mm' : '--') + '<br>' +
      '<span style="color:#94a3b8">' + h + (e.estado === 'enlinea' ? '' : ' · <span style="color:#fbbf24">' + (e.estado === 'desactualizado' ? 'desactualizada' : 'fuera de línea') + '</span>') + '</span>' +
      (e.atrasado ? '<br><span style="color:#fbbf24">⚠ Dato atrasado: DRH no responde ahora; es el último valor recibido.</span>' : '');
  }
  // Cada estación: punto + etiqueta. Se muestran solo las que entran sin pisar a otras (más al acercar el mapa),
  // primero las que tienen más lluvia del día.
  var items = [];
  function dibujar() {
    var m = mapa(); if (!m) return;
    if (!m.getPane('drhPane')) m.createPane('drhPane').style.zIndex = 645;
    if (capa) capa.clearLayers(); else capa = L.layerGroup().addTo(m);
    items = estaciones.map(function (e) {
      return { e: e,
        punto: L.circleMarker([e.lat, e.lon], { pane: 'drhPane', radius: 6, color: '#ffffff', weight: 2, fillColor: COLOR, fillOpacity: 1 })
          .bindTooltip(detalle(e), { direction: 'top', offset: [0, -8] }),
        etq: L.marker([e.lat, e.lon], { pane: 'drhPane', interactive: false, keyboard: false, icon: L.divIcon({ className: '', html: etiqueta(e), iconSize: [0, 0] }) }) };
    }).sort(function (a, b) {
      var va = (a.e.estado === 'enlinea' ? 0 : 1000) - (a.e.lluvia_dia || 0), vb = (b.e.estado === 'enlinea' ? 0 : 1000) - (b.e.lluvia_dia || 0);
      return va - vb;
    });
    if (window.MP_tel && window.MP_tel.ordenar) window.MP_tel.ordenar(); else acomodar([], 74);
  }
  function acomodar(puestos, sep) {
    var m = mapa(); if (!m || !capa || !activa && !items.length) return;
    var b = m.getBounds().pad(0.1), usados = (puestos || []).slice();
    items.forEach(function (it) {
      var ll = it.punto.getLatLng(), pt = m.latLngToContainerPoint(ll);
      var ver = it.e.estado === 'enlinea' && b.contains(ll) && usados.every(function (q) { return Math.abs(q.x - pt.x) > sep * 1.25 || Math.abs(q.y - pt.y) > sep * 0.55; });
      if (ver) usados.push(pt);
      [it.punto, it.etq].forEach(function (l) { if (ver) { if (!capa.hasLayer(l)) capa.addLayer(l); } else if (capa.hasLayer(l)) capa.removeLayer(l); });
    });
  }
  window.__mpTelExtra = function (puestos, sep) { if (capa) acomodar(puestos, sep || 74); };
  // Candidatos DRH para que el mapa de Tiempo Real los ordene junto con WU/SNIH (por lluvia del día, sin prioridad de red)
  window.__mpTelExtraItems = function () {
    if (!capa) return null;
    return items.map(function (it) {
      return { ll: it.punto.getLatLng(), lluvia: it.e.lluvia_dia, apta: it.e.estado === 'enlinea',
        mostrar: function (ver) { [it.punto, it.etq].forEach(function (l) { if (ver) { if (!capa.hasLayer(l)) capa.addLayer(l); } else if (capa.hasLayer(l)) capa.removeLayer(l); }); } };
    });
  };

  var reintento = null;
  async function encender() {
    clearTimeout(reintento);
    try {
      var ok = await cargar();
      if (!ok) return;                                     // red restringida y sin sesión habilitada: no se muestra
    } catch (e) {                                          // servidor ocupado o sin conexión: se reintenta solo, sin avisos
      console.warn('Red DRH:', e.message);
      reintento = setTimeout(encender, 30000);
      return;
    }
    activa = true;
    clearInterval(timer);
    timer = setInterval(function () { cargar().catch(function () { }); }, REFRESCO_MS);
  }
  function apagar() {
    activa = false; clearInterval(timer);
    var m = mapa(); if (capa && m) { m.removeLayer(capa); } capa = null;
    info(''); pintarBoton();
  }

  function iniciar() { leyenda(); setTimeout(function () { if (!activa) encender(); }, 1500); }   // se muestra sola, como el resto de las redes
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  window.MP_drh = { encender: encender, apagar: apagar };
})();
