/* Tiempo Real: valores del día sobre el mapa (máxima / mínima y lluvia desde las 00 h) y estaciones que aparecen
   o se ocultan según el zoom para no saturar el mapa. Datos: /api/tiempo_real/resumen (backend). */
(function () {
  var BACK = 'https://metricmoisture-backend.onrender.com';
  var SEP_PX = 74;                 // distancia mínima en pantalla entre dos estaciones visibles
  var datos = {}, etiquetas = {}, timer = null, intentos = 0, ultimaProv = null;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  function partes(val) { var d = String(val).split('|'); return { id: d[0].toUpperCase(), lat: +d[1], lon: +d[2], nombre: d[3], fuente: d[4] || 'WU' }; }
  function lista() { return (typeof telemetriaMarkers !== 'undefined') ? telemetriaMarkers : []; }
  function mapa() { return (typeof mapTelemetria !== 'undefined') ? mapTelemetria : null; }
  function seleccionada() { return (typeof estacionActualVal !== 'undefined' && estacionActualVal) ? partes(estacionActualVal).id : null; }
  function nombreCorto(it) { var t = (it.marker.getTooltip && it.marker.getTooltip()) ? it.marker.getTooltip().getContent() : partes(it.val).nombre; return String(t).replace(/\s*\((Oficial|WU)\)\s*/i, ''); }

  // prioridad: la elegida, después las oficiales (SNIH) y luego las que tienen datos de hoy, en el orden de la lista
  function ordenar(items) {
    var sel = seleccionada();
    return items.map(function (it, i) { var p = partes(it.val);
      var pr = (p.id === sel ? 0 : 10) + (tieneDatos(p.id) ? 0 : 6) + (p.fuente === 'SNIH' ? 0 : 2);
      return { it: it, p: p, pr: pr, i: i }; })
      .sort(function (a, b) { return a.pr - b.pr || a.i - b.i; });
  }

  function tieneDatos(id) { var d = datos[id]; return !!(d && (d.max != null || d.lluvia != null)); }
  function etiquetaHtml(p, d, nombre, elegida) {
    var v = d && (d.max != null || d.lluvia != null)
      ? '<b style="color:#fca5a5">' + (d.max != null ? Math.round(d.max) + '°' : '--') + '</b><span style="color:#64748b"> / </span>' +
        '<b style="color:#93c5fd">' + (d.min != null ? Math.round(d.min) + '°' : '--') + '</b>' +
        '<span style="color:' + (d.lluvia > 0 ? '#22d3ee' : '#64748b') + ';margin-left:6px">' + (d.lluvia != null ? (+d.lluvia).toFixed(1) + ' mm' : '-- mm') + '</span>'
      : '<span style="color:#64748b">sin datos de hoy</span>';
    return '<div style="position:absolute;left:0;top:0;width:max-content;transform:translate(-50%,calc(-100% - 12px));white-space:nowrap;font:600 11px ui-monospace,SFMono-Regular,monospace;' +
      'background:rgba(7,12,22,.9);border:1px solid ' + (elegida ? '#34d399' : '#1e3350') + ';border-radius:8px;padding:3px 7px;color:#e2e8f0;' +
      'box-shadow:0 4px 14px rgba(0,0,0,.4);line-height:1.25;pointer-events:auto;cursor:pointer">' +
      '<div style="font:700 9px Inter,system-ui,sans-serif;color:#94a3b8;letter-spacing:.03em;max-width:120px;overflow:hidden;text-overflow:ellipsis">' + esc(nombre) + '</div>' + v + '</div>';
  }

  function ordenarVisibles() {
    var m = mapa(); if (!m) return;
    if (!m.getPane('telEtqPane')) { m.createPane('telEtqPane').style.zIndex = 640; }
    var b = m.getBounds().pad(0.1), puestos = [], sel = seleccionada();
    var redOk = typeof window.__mpRedVisible === 'function' ? window.__mpRedVisible : function () { return true; };
    var cabe = function (pt) { return puestos.every(function (q) { return Math.abs(q.x - pt.x) > SEP_PX * 1.25 || Math.abs(q.y - pt.y) > SEP_PX * 0.55; }); };
    // Todas las redes (SNIH, WU, DRH…) compiten en igualdad: primero la elegida y después por lluvia del día
    var extra = typeof window.__mpTelExtraItems === 'function' ? (window.__mpTelExtraItems() || []) : [];
    var cola = ordenar(lista()).map(function (o) {
      var d = datos[o.p.id], ll = (d && d.lluvia) || 0;
      var nivel = o.p.id === sel ? 0 : !tieneDatos(o.p.id) ? 3 : 2;
      return { tel: o, nivel: nivel, lluvia: ll, i: o.i };
    }).concat(extra.map(function (x, k) { return { drh: x, nivel: !x.apta ? 9 : x.elegida ? 0 : 2, lluvia: x.lluvia || 0, i: 1000 + k }; }));
    cola.sort(function (a, c) { return a.nivel - c.nivel || (a.nivel === 2 ? c.lluvia - a.lluvia : 0) || a.i - c.i; });
    cola.forEach(function (q) {
      if (q.drh) {
        var pd = m.latLngToContainerPoint(q.drh.ll), vd = q.drh.apta && b.contains(q.drh.ll) && cabe(pd);
        if (vd) puestos.push(pd);
        q.drh.mostrar(vd);
        return;
      }
      var o = q.tel;
      var ll = o.it.marker.getLatLng(), pt = m.latLngToContainerPoint(ll);
      var libre = redOk(o.p.fuente) && b.contains(ll) && puestos.every(function (q) { return Math.abs(q.x - pt.x) > SEP_PX * 1.25 || Math.abs(q.y - pt.y) > SEP_PX * 0.55; });
      var ver = o.p.id === sel || libre;
      if (ver) puestos.push(pt);
      // punto: visible si cabe; etiqueta: igual
      if (ver) { if (!m.hasLayer(o.it.marker)) o.it.marker.addTo(m); }
      else if (m.hasLayer(o.it.marker)) m.removeLayer(o.it.marker);
      var e = etiquetas[o.p.id];
      if (ver && (tieneDatos(o.p.id) || o.p.id === sel)) {
        var html = etiquetaHtml(o.p, datos[o.p.id], nombreCorto(o.it), o.p.id === sel);
        if (!e) {
          e = L.marker(ll, { pane: 'telEtqPane', icon: L.divIcon({ className: '', html: html, iconSize: [0, 0] }), keyboard: false });
          (function (it) { e.on('click', function () { if (typeof seleccionarEstacion === 'function') seleccionarEstacion(it.val, it.marker, false); }); })(o.it);
          etiquetas[o.p.id] = e;
        } else if (e._html !== html) { e.setIcon(L.divIcon({ className: '', html: html, iconSize: [0, 0] })); }
        e._html = html; e.setLatLng(ll);
        if (!m.hasLayer(e)) e.addTo(m);
      } else if (e && m.hasLayer(e)) m.removeLayer(e);
    });
    // compatibilidad: si una capa extra no ofrece candidatos, se acomoda en los lugares libres que quedan
    if (!extra.length && typeof window.__mpTelExtra === 'function') { try { window.__mpTelExtra(puestos, SEP_PX); } catch (er) { } }
    chip();
  }

  function chip() {
    var c = $('tel-live'), t = $('tel-live-txt'); if (!c || !t) return;
    var ids = lista().map(function (it) { return partes(it.val).id; });
    var con = ids.filter(function (id) { return datos[id] && datos[id].max != null; });
    if (!ids.length) {                          // Jujuy: solo estaciones del INTA
      var j = window.MP_inta && window.MP_inta.resumen ? window.MP_inta.resumen(ultimaProv) : null;
      c.className = 'rad-chip ' + (j && j.enlinea ? 'rad-chip-ok' : 'rad-chip-off');
      t.textContent = j && j.total ? 'AHORA · ' + (j.max != null ? 'más alta ' + Math.round(j.max) + '° · ' : '') + 'lluvia máx ' + j.lluvia.toFixed(1) + ' mm · ' + j.enlinea + '/' + j.total + ' estaciones' : 'Sin estaciones';
      return;
    }
    if (!con.length) { c.className = 'rad-chip rad-chip-off'; t.textContent = 'Buscando datos del día…'; return; }
    var mx = con.reduce(function (a, id) { return datos[id].max > datos[a].max ? id : a; }, con[0]);
    var ll = con.reduce(function (s, id) { return Math.max(s, datos[id].lluvia || 0); }, 0);
    try { (typeof window.__mpTelExtraItems === 'function' ? (window.__mpTelExtraItems() || []) : []).forEach(function (x) { if (x.apta) ll = Math.max(ll, x.lluvia || 0); }); } catch (e) { }   // DRH
    c.className = 'rad-chip rad-chip-ok';
    t.textContent = 'HOY · máx ' + Math.round(datos[mx].max) + '° · lluvia máx ' + ll.toFixed(1) + ' mm · ' + con.length + '/' + ids.length + ' estaciones';
  }

  function limpiarEtiquetas() {
    var m = mapa(); Object.keys(etiquetas).forEach(function (k) { if (m && m.hasLayer(etiquetas[k])) m.removeLayer(etiquetas[k]); });
    etiquetas = {};
  }

  // Las estaciones se van agregando de a varias al abrir el mapa: se espera un momento
  // a que la lista quede completa y se hace un solo pedido en lugar de uno por cada tanda.
  function cargar() {
    clearTimeout(timer);
    timer = setTimeout(cargarYa, 600);
  }

  function cargarYa() {
    clearTimeout(timer);
    var ids = lista().map(function (it) { return partes(it.val); })
      .filter(function (p) { return p.fuente === 'WU' || p.fuente === 'SNIH' || p.fuente === 'EEAOC'; })
      .map(function (p) { return p.id + ':' + p.fuente; });
    if (!ids.length) return;
    fetch(BACK + '/api/tiempo_real/resumen?ids=' + encodeURIComponent(ids.join(',')), { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        Object.assign(datos, (j && j.estaciones) || {});
        ordenarVisibles();
        // mientras el servidor junta los datos, se vuelve a pedir; después, cada 5 minutos
        var espera = (j && j.pendientes && intentos < 8) ? 15000 : 180000;
        intentos = (j && j.pendientes) ? intentos + 1 : 0;
        timer = setTimeout(function () { if (visible()) cargar(); }, espera);
      })
      .catch(function () { timer = setTimeout(function () { if (visible()) cargar(); }, 30000); });
  }
  function visible() { var v = $('vista-telemetria'); return v && !v.classList.contains('hidden'); }

  // engancha la lógica existente sin cambiarla
  var origProv = window.cambiarProvincia;
  if (typeof origProv === 'function') {
    window.cambiarProvincia = function (prov) {
      limpiarEtiquetas();
      var r = origProv.apply(this, arguments);
      ultimaProv = prov; intentos = 0;
      setTimeout(function () { ordenarVisibles(); cargar(); }, 50);
      return r;
    };
  }
  var origSel = window.seleccionarEstacion;
  if (typeof origSel === 'function') {
    window.seleccionarEstacion = function () { var r = origSel.apply(this, arguments); setTimeout(ordenarVisibles, 0); return r; };
  }

  function enganchar() {
    var m = mapa();
    if (!m) { setTimeout(enganchar, 500); return; }
    m.on('zoomend moveend', ordenarVisibles);
    m.on('resize', ordenarVisibles);
    var ley = $('tel-leyenda');
    if (ley && !$('tel-leyenda-dia')) {
      var d = document.createElement('div'); d.id = 'tel-leyenda-dia';
      d.style.cssText = 'font:600 9px ui-monospace,monospace;color:#cbd5e1;border-top:1px solid #334155;padding-top:3px;margin-top:2px';
      d.innerHTML = '<span style="color:#fca5a5">máx</span> / <span style="color:#93c5fd">mín</span> · <span style="color:#22d3ee">lluvia 00 h</span>';
      ley.appendChild(d);
    }
    if (lista().length) { ordenarVisibles(); cargar(); }
  }
  enganchar();
  var v = $('vista-telemetria');
  if (v && typeof MutationObserver === 'function') {
    new MutationObserver(function () { if (visible()) { var m = mapa(); if (m) setTimeout(function () { m.invalidateSize(); ordenarVisibles(); }, 350); cargar(); } })
      .observe(v, { attributes: true, attributeFilter: ['class'] });
  }
  window.MP_tel = { cargar: cargar, ordenar: ordenarVisibles, datos: datos };
})();
