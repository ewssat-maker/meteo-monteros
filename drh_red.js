/* Tiempo Real · Red Meteorológica DRH Tucumán (estaciones de Recursos Hídricos, vía SchLab).
   Solo para usuarios registrados: antes de mostrar la red se pide usuario y contraseña (misma cuenta de MetricPoint).
   Es una capa aparte: no modifica las estaciones, etiquetas ni filtros existentes del mapa. */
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

  // ---------- panel ----------
  function crearPanel() {
    var sel = $('sel-prov-tel'); if (!sel || $('drh-panel')) return;
    var p = document.createElement('div');
    p.id = 'drh-panel'; p.className = 'glass-panel p-3 rounded-2xl';
    p.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px">' +
        '<div><div class="text-[10px] uppercase" style="font-family:\'JetBrains Mono\',ui-monospace,monospace;letter-spacing:.14em;color:#38bdf8">Red DRH Tucumán</div>' +
        '<div class="text-[10px] text-slate-400 leading-snug">Recursos Hídricos · Recursos Hídricos de Tucumán · temperatura y lluvia</div></div>' +
        '<button id="drh-btn" type="button" class="text-[11px] font-bold rounded-lg px-3 py-2 border border-sky-500/50 text-sky-200 bg-slate-900" style="white-space:nowrap">' +
        '<i class="fa-solid fa-lock mr-1"></i>Mostrar</button></div>' +
      '<div id="drh-info" class="text-[10px] text-slate-400 mt-1.5" style="display:none"></div>';
    sel.parentNode.parentNode.insertBefore(p, sel.parentNode.nextSibling);
    $('drh-btn').addEventListener('click', function () { activa ? apagar() : encender(false); });
  }
  function pintarBoton() {
    var b = $('drh-btn'); if (!b) return;
    b.innerHTML = activa ? '<i class="fa-solid fa-eye-slash mr-1"></i>Ocultar' : '<i class="fa-solid fa-eye mr-1"></i>Mostrar';
    b.style.borderColor = activa ? '#38bdf8' : '';
  }
  function info(html) { var i = $('drh-info'); if (!i) return; i.style.display = html ? 'block' : 'none'; i.innerHTML = html || ''; }

  // ---------- ingreso ----------
  function pedirIngreso() {
    return new Promise(function (ok) {
      var fondo = document.createElement('div');
      fondo.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(2,6,23,.75);display:flex;align-items:center;justify-content:center;padding:16px';
      fondo.innerHTML =
        '<form style="width:100%;max-width:340px;background:#0b1220;border:1px solid #1e3a5f;border-radius:16px;padding:18px;color:#e2e8f0;font:14px Inter,system-ui,sans-serif;box-shadow:0 20px 50px rgba(0,0,0,.6)">' +
        '<div style="font-weight:800;font-size:15px;margin-bottom:2px"><i class="fa-solid fa-lock" style="color:#38bdf8;margin-right:6px"></i>Red DRH Tucumán</div>' +
        '<div style="font-size:11px;color:#94a3b8;margin-bottom:12px">Ingresá con tu usuario de MetricPoint para ver esta red.</div>' +
        '<input id="drh-em" type="email" autocomplete="username" placeholder="Correo" required style="width:100%;margin-bottom:8px;padding:9px 10px;border-radius:9px;border:1px solid #334155;background:#0f172a;color:#e2e8f0">' +
        '<input id="drh-pw" type="password" autocomplete="current-password" placeholder="Contraseña" required style="width:100%;margin-bottom:8px;padding:9px 10px;border-radius:9px;border:1px solid #334155;background:#0f172a;color:#e2e8f0">' +
        '<div id="drh-err" style="color:#fca5a5;font-size:12px;min-height:16px;margin-bottom:6px"></div>' +
        '<div style="display:flex;gap:8px"><button type="button" id="drh-can" style="flex:1;padding:9px;border-radius:9px;border:1px solid #334155;background:transparent;color:#cbd5e1">Cancelar</button>' +
        '<button type="submit" id="drh-ok" style="flex:1;padding:9px;border-radius:9px;border:0;background:#0ea5e9;color:#0b1220;font-weight:800">Ingresar</button></div></form>';
      document.body.appendChild(fondo);
      var em = fondo.querySelector('#drh-em'); em.value = ls.get('metric_email') || ''; (em.value ? fondo.querySelector('#drh-pw') : em).focus();
      var cerrar = function (v) { fondo.remove(); ok(v); };
      fondo.querySelector('#drh-can').onclick = function () { cerrar(false); };
      fondo.querySelector('form').onsubmit = async function (ev) {
        ev.preventDefault();
        var err = fondo.querySelector('#drh-err'), bt = fondo.querySelector('#drh-ok');
        err.textContent = ''; bt.disabled = true; bt.textContent = 'Ingresando…';
        try {
          var r = await fetch(BACK + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: em.value.trim(), password: fondo.querySelector('#drh-pw').value }) });
          var j = await r.json().catch(function () { return {}; });
          if (!r.ok || !j.token) throw new Error(j.error || 'No se pudo ingresar');
          if (j.debe_cambiar_clave) throw new Error('Tenés que cambiar la clave temporal antes de ingresar (desde Pronóstico o Riego inteligente).');
          ls.set('metric_token', j.token); ls.set('metric_email', em.value.trim());
          cerrar(true);
        } catch (e) { err.textContent = e.message; bt.disabled = false; bt.textContent = 'Ingresar'; }
      };
    });
  }

  // ---------- datos y mapa ----------
  async function cargar() {
    var tk = token();
    // Mientras la red sea pública el servidor responde sin sesión; si se vuelve a restringir, pide ingresar.
    var r = await fetch(BACK + '/api/drh/estaciones', { headers: tk ? { Authorization: 'Bearer ' + tk } : {}, cache: 'no-store' });
    if (r.status === 401 && !tk) return false;
    if (r.status === 403) throw new Error('tu cuenta no tiene habilitada la red DRH. Pedile el acceso al administrador de MetricPoint.');
    if (r.status === 401) { ls.del('metric_token'); return false; }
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
    var viejo = e.estado !== 'enlinea';
    var t = e.temp != null ? '<b style="color:#fca5a5">' + e.temp.toFixed(1) + '°</b>' : '<span style="color:#64748b">--</span>';
    var ll = e.lluvia_dia != null ? '<span style="color:' + (e.lluvia_dia > 0 ? '#22d3ee' : '#64748b') + ';margin-left:6px">' + e.lluvia_dia.toFixed(1) + ' mm</span>' : '';
    return '<div style="position:absolute;left:0;top:0;width:max-content;transform:translate(-50%,calc(-100% - 10px));white-space:nowrap;font:600 11px ui-monospace,SFMono-Regular,monospace;' +
      'background:rgba(7,12,22,.92);border:1px solid ' + (viejo ? '#78350f' : '#0369a1') + ';border-radius:8px;padding:3px 7px;color:#e2e8f0;box-shadow:0 4px 14px rgba(0,0,0,.4);line-height:1.25;opacity:' + (viejo ? '.7' : '1') + '">' +
      '<div style="font:700 9px Inter,system-ui,sans-serif;color:#7dd3fc;letter-spacing:.03em">DRH · ' + esc(e.nombre) + '</div>' + t + ll + '</div>';
  }
  function detalle(e) {
    var h = e.hora ? new Date(e.hora).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'sin hora';
    return '<b>' + esc(e.nombre) + '</b> (DRH, ' + (e.altura_m != null ? Math.round(e.altura_m) + ' m' : '') + ')<br>' +
      'Temperatura: ' + (e.temp != null ? e.temp.toFixed(1) + ' °C' : '--') + '<br>' +
      'Lluvia del día: ' + (e.lluvia_dia != null ? e.lluvia_dia.toFixed(1) + ' mm' : '--') + ' · último intervalo: ' + (e.lluvia_parcial != null ? e.lluvia_parcial.toFixed(1) + ' mm' : '--') + '<br>' +
      '<span style="color:#94a3b8">' + h + (e.estado === 'enlinea' ? '' : ' · <span style="color:#fbbf24">' + (e.estado === 'desactualizado' ? 'desactualizada' : 'fuera de línea') + '</span>') + '</span>';
  }
  // Cada estación: punto + etiqueta. Se muestran solo las que entran sin pisar a otras (más al acercar el mapa),
  // primero las que tienen más lluvia del día.
  var items = [];
  function dibujar() {
    var m = mapa(); if (!m) return;
    if (!m.getPane('drhPane')) m.createPane('drhPane').style.zIndex = 645;
    if (capa) capa.clearLayers(); else capa = L.layerGroup().addTo(m);
    items = estaciones.map(function (e) {
      var col = e.estado === 'enlinea' ? '#38bdf8' : '#f59e0b';
      return { e: e,
        punto: L.circleMarker([e.lat, e.lon], { pane: 'drhPane', radius: 6, color: '#0b1220', weight: 2, fillColor: col, fillOpacity: 1 })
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

  async function encender(silencioso) {
    info('<i class="fa-solid fa-spinner animate-spin mr-1"></i> Cargando la red DRH…');
    try {
      var ok = await cargar();
      if (!ok) {                                           // sesión vencida: se pide ingresar de nuevo
        info('');
        if (silencioso) return;                            // al abrir la página no se pide ingresar
        if (!(await pedirIngreso())) return;
        if (!(await cargar())) { info('<span style="color:#fca5a5">No se pudo validar la sesión.</span>'); return; }
      }
    } catch (e) { if (silencioso) { info(''); return; } info('<span style="color:#fca5a5">' + (/habilitada/.test(e.message) ? 'Sin acceso: ' : 'Red DRH no disponible: ') + esc(e.message) + '</span>'); return; }
    activa = true; pintarBoton();
    clearInterval(timer);
    timer = setInterval(function () { cargar().catch(function () { }); }, REFRESCO_MS);
  }
  function apagar() {
    activa = false; clearInterval(timer);
    var m = mapa(); if (capa && m) { m.removeLayer(capa); } capa = null;
    info(''); pintarBoton();
  }

  function iniciar() { crearPanel(); pintarBoton(); setTimeout(function () { if (!activa) encender(true); }, 2500); }   // se muestra sola, como el resto de las redes
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  window.MP_drh = { encender: encender, apagar: apagar };
})();
