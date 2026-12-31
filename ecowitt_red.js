/* Tiempo Real · Estaciones privadas (red Ecowitt de Salvita).
   Las ven solo el administrador y las cuentas con "Estaciones Salvita" marcado en el panel de administración: el servidor
   (/api/ecowitt/estaciones) exige la sesión. Sin sesión autorizada no se dibuja nada; en la leyenda queda un acceso para
   ingresar. Mismo comportamiento en el mapa que las demás redes (basado en inta_red.js). */
(function () {
  'use strict';
  var BACK = (window.METRIC_BACKEND || 'https://metricmoisture-backend.onrender.com');
  var REFRESCO_MS = 5 * 60 * 1000, COLOR = '#e879f9';
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var capa = null, timer = null, estaciones = [], items = [], cargadoEn = 0, pedido = 0;

  function mapa() { return (typeof mapTelemetria !== 'undefined') ? mapTelemetria : null; }

  var ls = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { } } };
  function token() { return ls.get('metric_token'); }

  function leyenda(con) {                                  // con: true = autorizado · false = sin acceso (queda el enlace para ingresar)
    var caja = $('tel-leyenda'); if (!caja) return;
    var d = caja.querySelector('.mp-ecow');
    if (!d) { d = document.createElement('div'); caja.appendChild(d); }
    d.className = 'flex items-center gap-1.5 mp-ecow';
    if (con) d.innerHTML = '<span class="w-2.5 h-2.5 rounded-full border border-white" style="background:' + COLOR + '"></span><span class="text-[9px] text-slate-300 font-bold">Salvita (privada)</span>';
    else {
      d.innerHTML = '<button type="button" class="text-[9px] text-slate-400 font-bold underline" style="pointer-events:auto;padding:3px 0"><i class="fa-solid fa-lock mr-1"></i>Estaciones privadas</button>';
      d.querySelector('button').onclick = function () { ingreso(); };
    }
  }

  function ingreso(msj) {
    var v = document.createElement('div'); v.setAttribute('role', 'dialog'); v.setAttribute('aria-modal', 'true');
    v.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(2,6,23,.88);display:flex;align-items:center;justify-content:center;padding:16px';
    var ci = 'width:100%;box-sizing:border-box;margin:0 0 10px;padding:10px;border-radius:10px;border:1px solid #475569;background:#1e293b;color:#fff;font-size:16px';
    v.innerHTML = '<form style="width:100%;max-width:360px;background:#0f172a;border:1px solid #334155;border-radius:16px;padding:20px;color:#e2e8f0">' +
      '<h2 style="margin:0 0 6px;font-size:17px;font-weight:800;color:#fff">Estaciones privadas</h2>' +
      '<p style="margin:0 0 12px;font-size:13px;color:#94a3b8">' + esc(msj || 'Ingresá con tu usuario de MetricPoint. El acceso lo habilita el administrador.') + '</p>' +
      '<input type="email" placeholder="Correo" aria-label="Correo" autocomplete="username" required style="' + ci + '">' +
      '<input type="password" placeholder="Contraseña" aria-label="Contraseña" autocomplete="current-password" required style="' + ci + '">' +
      '<p role="alert" style="min-height:16px;margin:0 0 8px;font-size:12px;color:#fca5a5"></p>' +
      '<button type="submit" style="width:100%;padding:11px;border:0;border-radius:10px;background:#0284c7;color:#fff;font-weight:800;font-size:14px">Ingresar</button>' +
      '<button type="button" style="width:100%;margin-top:8px;padding:8px;border:0;background:none;color:#94a3b8;font-size:12px;text-decoration:underline">Cancelar</button></form>';
    document.body.appendChild(v);
    var f = v.querySelector('form'), em = f.querySelector('[type=email]'), pw = f.querySelector('[type=password]'), er = f.querySelector('[role=alert]'), b = f.querySelectorAll('button');
    em.value = ls.get('metric_email') || ''; (em.value ? pw : em).focus();
    b[1].onclick = function () { v.remove(); };
    f.onsubmit = async function (ev) {
      ev.preventDefault(); er.textContent = ''; b[0].disabled = true; b[0].textContent = 'Ingresando…';
      try {
        var r = await fetch(BACK + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: em.value.trim(), password: pw.value }) });
        var j = await r.json().catch(function () { return {}; });
        if (!r.ok || !j.token) throw new Error(j.error || 'No se pudo ingresar');
        ls.set('metric_token', j.token); ls.set('metric_email', em.value.trim());
        var c = await cargar();
        if (c !== true) throw new Error(c === 403 ? 'Tu cuenta no tiene habilitadas estas estaciones. Pedile el acceso al administrador.' : 'No se pudieron leer las estaciones. Probá de nuevo.');
        v.remove(); programar();
      } catch (e) { er.textContent = e.message; b[0].disabled = false; b[0].textContent = 'Ingresar'; }
    };
  }

  // ---------- al tocar una estación: mismos datos en el panel de abajo que con WU, SNIH y EEAOC ----------
  function valDe(e) { return [e.id, e.lat, e.lon, String(e.nombre || e.id).replace(/\|/g, ' ') + ' (Salvita)', 'EW'].join('|'); }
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
    if (e.estado === 'enlinea') estado('fuchsia', '<i class="fa-solid fa-lock mr-1"></i> <b>' + esc(e.nombre) + '</b> • Salvita (privada) • ' + h);
    else estado('amber', '<i class="fa-solid fa-clock-rotate-left mr-1"></i> <b>' + esc(e.nombre) + '</b> • Salvita: último dato (' + edadTxt(e.edad_min) + ') • ' + h);
  }
  function buscar(id) { return estaciones.filter(function (e) { return String(e.id) === String(id); })[0]; }
  var datosOrig = window.cargarDatosActuales, selOrig = window.seleccionarEstacion;
  if (typeof datosOrig === 'function') window.cargarDatosActuales = async function (id, fuente, nombre) {
    var yo = ++pedido;
    if (fuente !== 'EW') return datosOrig.apply(this, arguments);
    var e = buscar(id);
    if (e) panel(e, nombre); else estado('sky', '<i class="fa-solid fa-spinner animate-spin mr-1"></i> Sincronizando...');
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
    return '<b>' + esc(e.nombre) + '</b> <span style="color:#e879f9">(Salvita, privada)</span><br>' +
      'Temperatura: ' + (e.temp != null ? Number(e.temp).toFixed(1) + ' °C' : '--') + ' · Humedad: ' + (e.hum != null ? Math.round(e.hum) + ' %' : '--') + '<br>' +
      'Lluvia del día: ' + (e.lluvia_dia != null ? Number(e.lluvia_dia).toFixed(1) + ' mm' : '--') +
      (e.viento_kmh != null ? '<br>Viento: ' + Math.round(e.viento_kmh) + ' km/h' + (e.direccion ? ' ' + esc(e.direccion) : '') + (e.rafaga_kmh != null ? ' · ráfaga ' + Math.round(e.rafaga_kmh) : '') : '') + '<br>' +
      '<span style="color:#94a3b8">' + h + (e.estado === 'enlinea' ? '' : ' · <span style="color:#fbbf24">dato atrasado' + (e.edad_min != null ? ' (' + edadTxt(e.edad_min) + ')' : '') + '</span>') + '</span><br>' +
      '<span style="color:#64748b;font-size:10px">Red Ecowitt' + ((e.en_wu || []).length ? ' · también pública en WU: ' + esc(e.en_wu.join(', ')) : '') + '</span>';
  }

  function dibujar() {
    var m = mapa(); if (!m) return;
    if (!m.getPane('ecowPane')) m.createPane('ecowPane').style.zIndex = 646;
    if (capa) capa.clearLayers(); else capa = L.layerGroup().addTo(m);
    items = estaciones.filter(function (e) { return e.lat != null && e.lon != null && e.estado !== 'fuera'; }).map(function (e) {
      var it = { e: e,
        punto: L.circleMarker([e.lat, e.lon], { pane: 'ecowPane', radius: 6, color: '#ffffff', weight: 2, fillColor: COLOR, fillOpacity: 1 })
          .bindTooltip(detalle(e), { direction: 'top', offset: [0, -8] }),
        etq: L.marker([e.lat, e.lon], { pane: 'ecowPane', keyboard: false, icon: L.divIcon({ className: '', html: etiqueta(e), iconSize: [0, 0] }) }) };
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

  function borrar() { estaciones = []; items = []; if (capa) capa.clearLayers(); clearInterval(timer); timer = null; }

  // true = cargado · 401/403 = sin acceso · otro error se lanza
  async function cargar() {
    var tk = token(); if (!tk) { borrar(); leyenda(false); return 401; }
    var r = await fetch(BACK + '/api/ecowitt/estaciones', { headers: { Authorization: 'Bearer ' + tk }, cache: 'no-store' });
    if (r.status === 401 || r.status === 403) { borrar(); leyenda(false); return r.status; }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    var j = await r.json();
    estaciones = j.estaciones || []; cargadoEn = Date.now();
    leyenda(true); dibujar();
    return true;
  }
  function programar() {
    clearInterval(timer);
    timer = setInterval(function () { cargar().catch(function () { }); }, REFRESCO_MS);
  }
  async function encender() {
    try { if (await cargar() === true) programar(); } catch (e) { setTimeout(encender, 30000); }
  }
  function iniciar() { leyenda(false); setTimeout(encender, 2500); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  window.MP_ecowitt = { recargar: cargar, ingresar: ingreso };
})();
