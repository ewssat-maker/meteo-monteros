/* Tiempo Real · Red de Estaciones Meteorológicas Automáticas del INTA Salta-Jujuy.
   Fuente: INTA – EEA Salta (https://intasalta.github.io/emas/). Los datos los carga la función "inta" de Neon y el
   servidor los entrega en /api/lluvia/inta (solo las estaciones activadas). Se muestra sola en el mapa, como DRH,
   con la misma regla de zoom que el resto de las redes. */
(function () {
  'use strict';
  var BACK = (window.METRIC_BACKEND || 'https://metricmoisture-backend.onrender.com');
  var REFRESCO_MS = 5 * 60 * 1000, COLOR = '#84cc16';
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var capa = null, timer = null, estaciones = [], items = [], cargadoEn = 0, pedido = 0;

  function mapa() { return (typeof mapTelemetria !== 'undefined') ? mapTelemetria : null; }

  function leyenda() {
    var caja = $('tel-leyenda'); if (!caja || caja.querySelector('.mp-inta')) return;
    var d = document.createElement('div'); d.className = 'flex items-center gap-1.5 mp-inta';
    d.innerHTML = '<span class="w-2.5 h-2.5 rounded-full border border-white" style="background:' + COLOR + '"></span><span class="text-[9px] text-slate-300 font-bold">INTA Salta-Jujuy</span>';
    caja.appendChild(d);
  }

  // ---------- al tocar una estación: mismos datos en el panel de abajo que con WU, SNIH y EEAOC ----------
  function valDe(e) { return [e.id, e.lat, e.lon, String(e.nombre || e.id).replace(/\|/g, ' ') + ' (INTA)', 'INTA'].join('|'); }
  function elegida(e) { return typeof estacionActualVal === 'string' && estacionActualVal.split('|')[0] === String(e.id); }
  function elegir(e) { if (typeof window.seleccionarEstacion === 'function') { window.seleccionarEstacion(valDe(e), null, false); resaltar(); } }
  function resaltar() {
    items.forEach(function (it) {
      var si = elegida(it.e);
      it.punto.setStyle({ fillColor: si ? '#10b981' : COLOR, weight: si ? 3 : 2 }); it.punto.setRadius(si ? 10 : 6);
    });
  }
  function num(v, d) { return (v === null || v === undefined || isNaN(v)) ? '--' : Number(v).toFixed(d); }
  function poner(id, v) { var x = $(id); if (x) x.innerText = v; }
  function estado(color, html) {
    var sb = $('status-box'); if (!sb) return;
    sb.className = 'text-xs text-center text-' + color + '-300 bg-' + color + '-950/80 border border-' + color + '-500/30 py-2 px-3 rounded-xl shadow-lg transition';
    sb.innerHTML = html;
  }
  function panel(e, nombre) {
    var hay = e && e.hora && e.estado !== 'fuera';
    poner('val-temp', hay ? num(e.temp, 1) : '--'); poner('val-hum', hay ? num(e.hum, 0) : '--');
    poner('val-pres', hay ? num(e.presion, 1) : '--'); poner('val-wind', hay ? num(e.viento_kmh, 1) : '--');
    poner('val-winddir', 'Dir: ' + (hay && e.direccion ? e.direccion : '--')); poner('val-precip', hay ? num(e.lluvia_dia, 1) : '--');
    if (!hay) { estado('red', '<i class="fa-solid fa-triangle-exclamation mr-1"></i> <b>' + esc(nombre) + '</b> • Sin datos recientes'); return; }
    var h = new Date(e.hora).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
    if (e.estado === 'enlinea') estado('lime', '<i class="fa-solid fa-seedling mr-1"></i> <b>' + esc(e.nombre) + '</b> • INTA – EEA Salta • ' + h);
    else estado('amber', '<i class="fa-solid fa-clock-rotate-left mr-1"></i> <b>' + esc(e.nombre) + '</b> • INTA: último dato (' + edadTxt(e.edad_min) + ') • ' + h);
  }
  function buscar(id) { return estaciones.filter(function (e) { return String(e.id) === String(id); })[0]; }
  var datosOrig = window.cargarDatosActuales, selOrig = window.seleccionarEstacion;
  if (typeof datosOrig === 'function') window.cargarDatosActuales = async function (id, fuente, nombre) {
    var yo = ++pedido;
    if (fuente !== 'INTA') return datosOrig.apply(this, arguments);
    var e = buscar(id);
    if (e) panel(e, nombre); else estado('lime', '<i class="fa-solid fa-spinner animate-spin mr-1"></i> Sincronizando...');
    if (e && Date.now() - cargadoEn < 60000) return;
    try { await cargar(); } catch (er) { }                 // si falla la red queda el último dato, con su hora
    if (yo === pedido) panel(buscar(id), nombre);
  };
  if (typeof selOrig === 'function') window.seleccionarEstacion = function () { var r = selOrig.apply(this, arguments); resaltar(); return r; };

  function edadTxt(m) { return m < 60 ? 'hace ' + m + ' min' : (m < 2880 ? 'hace ' + Math.round(m / 60) + ' h' : 'hace ' + Math.round(m / 1440) + ' días'); }
  function etiqueta(e) {
    var atras = e.estado !== 'enlinea';
    var t = e.temp != null ? '<b style="color:#fca5a5">' + Math.round(e.temp) + '°</b>' : '<span style="color:#64748b">--</span>';
    var ll = '<span style="color:' + ((e.lluvia_dia || 0) > 0 ? '#22d3ee' : '#64748b') + ';margin-left:6px">' + (e.lluvia_dia != null ? Number(e.lluvia_dia).toFixed(1) + ' mm' : '-- mm') + '</span>';
    return '<div style="position:absolute;left:0;top:0;width:max-content;transform:translate(-50%,calc(-100% - 12px));white-space:nowrap;font:600 11px ui-monospace,SFMono-Regular,monospace;' +
      (atras ? 'opacity:.75;' : '') + 'background:rgba(7,12,22,.9);border:1px ' + (atras ? 'dashed #f59e0b' : 'solid #1e3350') + ';border-radius:8px;padding:3px 7px;color:#e2e8f0;box-shadow:0 4px 14px rgba(0,0,0,.4);line-height:1.25;pointer-events:auto;cursor:pointer">' +
      '<div style="font:700 9px Inter,system-ui,sans-serif;color:#94a3b8;letter-spacing:.03em;max-width:120px;overflow:hidden;text-overflow:ellipsis">' + esc(e.nombre) + '</div>' + t + ll + '</div>';
  }
  function detalle(e) {
    var h = e.hora ? new Date(e.hora).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'sin hora';
    return '<b>' + esc(e.nombre) + '</b> <span style="color:#84cc16">(INTA)</span><br>' +
      'Temperatura: ' + (e.temp != null ? Number(e.temp).toFixed(1) + ' °C' : '--') + ' · Humedad: ' + (e.hum != null ? Math.round(e.hum) + ' %' : '--') + '<br>' +
      'Lluvia del día: ' + (e.lluvia_dia != null ? Number(e.lluvia_dia).toFixed(1) + ' mm' : '--') +
      (e.viento_kmh != null ? '<br>Viento: ' + Math.round(e.viento_kmh) + ' km/h' + (e.direccion ? ' ' + esc(e.direccion) : '') + (e.rafaga_kmh != null ? ' · ráfaga ' + Math.round(e.rafaga_kmh) : '') : '') + '<br>' +
      '<span style="color:#94a3b8">' + h + (e.estado === 'enlinea' ? '' : ' · <span style="color:#fbbf24">dato atrasado' + (e.edad_min != null ? ' (' + edadTxt(e.edad_min) + ')' : '') + '</span>') + '</span><br>' +
      '<span style="color:#64748b;font-size:10px">Fuente: INTA – EEA Salta</span>';
  }

  function dibujar() {
    var m = mapa(); if (!m) return;
    if (!m.getPane('intaPane')) m.createPane('intaPane').style.zIndex = 644;
    if (capa) capa.clearLayers(); else capa = L.layerGroup().addTo(m);
    items = estaciones.filter(function (e) { return e.lat != null && e.lon != null && e.estado !== 'fuera'; }).map(function (e) {
      var it = { e: e,
        punto: L.circleMarker([e.lat, e.lon], { pane: 'intaPane', radius: 6, color: '#ffffff', weight: 2, fillColor: COLOR, fillOpacity: 1 })
          .bindTooltip(detalle(e), { direction: 'top', offset: [0, -8] }),
        etq: L.marker([e.lat, e.lon], { pane: 'intaPane', keyboard: false, icon: L.divIcon({ className: '', html: etiqueta(e), iconSize: [0, 0] }) }) };
      it.punto.on('click', function () { elegir(e); }); it.etq.on('click', function () { elegir(e); });
      return it;
    });
    resaltar();
    if (window.MP_tel && window.MP_tel.ordenar) window.MP_tel.ordenar(); else acomodar([], 74);
  }
  function mostrar(it, ver) { [it.punto, it.etq].forEach(function (l) { if (ver) { if (!capa.hasLayer(l)) capa.addLayer(l); } else if (capa.hasLayer(l)) capa.removeLayer(l); }); }
  function acomodar(puestos, sep) {
    var m = mapa(); if (!m || !capa) return;
    var b = m.getBounds().pad(0.1), usados = (puestos || []).slice();
    items.forEach(function (it) {
      var ll = it.punto.getLatLng(), pt = m.latLngToContainerPoint(ll);
      var ver = it.e.estado === 'enlinea' && b.contains(ll) && (elegida(it.e) || usados.every(function (q) { return Math.abs(q.x - pt.x) > sep * 1.25 || Math.abs(q.y - pt.y) > sep * 0.55; }));
      if (ver) usados.push(pt);
      mostrar(it, ver);
    });
  }

  // El mapa de Tiempo Real ordena las redes extra con dos ganchos globales que ya usa DRH: se encadenan, no se pisan.
  var prevExtra = window.__mpTelExtra, prevItems = window.__mpTelExtraItems;
  window.__mpTelExtra = function (puestos, sep) { if (prevExtra) try { prevExtra(puestos, sep); } catch (e) { } if (capa) acomodar(puestos, sep || 74); };
  window.__mpTelExtraItems = function () {
    var a = null; if (prevItems) try { a = prevItems(); } catch (e) { }
    if (!capa) return a;
    var mios = items.map(function (it) { return { ll: it.punto.getLatLng(), lluvia: it.e.lluvia_dia, apta: it.e.estado === 'enlinea', elegida: elegida(it.e), mostrar: function (ver) { mostrar(it, ver); } }; });
    return (a || []).concat(mios);
  };

  // ---------- provincia sin otras redes (Jujuy): al elegirla se encuadran sus estaciones y se selecciona la primera al día ----------
  var pendiente = null, NOMPROV = { jujuy: 'Jujuy' };
  function deProvincia(p) { return NOMPROV[p] ? estaciones.filter(function (e) { return e.provincia === NOMPROV[p] && e.lat != null && e.lon != null; }) : []; }
  function encuadrar(p) {
    var l = deProvincia(p), m = mapa(); if (!l.length || !m) return false;
    try { m.fitBounds(L.latLngBounds(l.map(function (e) { return [e.lat, e.lon]; })), { padding: [45, 45], maxZoom: 9 }); } catch (e) { }
    var uno = l.filter(function (e) { return e.estado === 'enlinea'; })[0] || l[0];
    if (typeof window.seleccionarEstacion === 'function') { window.seleccionarEstacion(valDe(uno), null, true); resaltar(); }
    return true;
  }
  var provOrig = window.cambiarProvincia;
  if (typeof provOrig === 'function') window.cambiarProvincia = function (p) {
    var r = provOrig.apply(this, arguments);
    pendiente = NOMPROV[p] && !encuadrar(p) ? p : null;      // si la red todavía no llegó, se encuadra apenas cargue
    return r;
  };

  async function cargar() {
    var r = await fetch(BACK + '/api/lluvia/inta', { cache: 'no-store' });
    if (!r.ok) return false;
    var j = await r.json();
    estaciones = j.estaciones || []; cargadoEn = Date.now();
    if (!estaciones.length) return true;              // red todavía sin estaciones activadas: no se dibuja nada
    leyenda(); dibujar();
    if (pendiente && encuadrar(pendiente)) pendiente = null;
    return true;
  }
  async function encender() {
    try { await cargar(); } catch (e) { setTimeout(encender, 30000); return; }
    clearInterval(timer);
    timer = setInterval(function () { cargar().catch(function () { }); }, REFRESCO_MS);
  }
  function iniciar() { setTimeout(encender, 2000); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  window.MP_inta = {
    recargar: cargar,
    elegirId: function (id) { var e = buscar(id); if (e) elegir(e); return !!e; },
    resumen: function (p) {
      var l = deProvincia(p), v = l.filter(function (e) { return e.estado === 'enlinea'; }), t = v.filter(function (e) { return e.temp != null; }).map(function (e) { return +e.temp; });
      return { total: l.length, enlinea: v.length, max: t.length ? Math.max.apply(null, t) : null, lluvia: v.reduce(function (s, e) { return Math.max(s, +e.lluvia_dia || 0); }, 0) };
    }
  };
})();
