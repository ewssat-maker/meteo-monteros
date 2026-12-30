/* Alertas OFICIALES del Servicio Meteorológico Nacional (SMN) en los mapas de Imagen Radar y Tiempo Real.
   Zona pintada = vigente ahora. Zona solo con borde punteado = empieza más tarde. El texto es el del SMN, sin cambios.
   No se mezcla con lo que calcula MetricPoint. Fuente: SMN, licencia CC BY 4.0. */
(function () {
  'use strict';
  if (window.MP_smn) return;
  var BACK = window.METRIC_BACKEND || 'https://metricmoisture-backend.onrender.com', REFRESCO = 180000, VIEJO = 45 * 60000;
  var COL = { amarilla: '#fde047', naranja: '#fb923c', roja: '#ef4444', 'sin nivel': '#cbd5e1' };
  var datos = null, leido = 0, mapas = {};
  var ls = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { } } };
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var TZ = 'America/Argentina/Tucuman';
  function hora(v) {
    if (!v) return '';
    var d = new Date(v), f = function (x, o) { o.timeZone = TZ; return x.toLocaleString('es-AR', o); }, dia = { day: '2-digit', month: '2-digit' };
    var h = f(d, { hour: '2-digit', minute: '2-digit', hour12: false }), a = f(d, dia), m = f(new Date(Date.now() + 864e5), dia);
    return a === f(new Date(), dia) ? 'hoy ' + h : a === m ? 'mañana ' + h : a + ' ' + h;
  }
  function vigente(a) { return !a.desde || new Date(a.desde) <= new Date(); }
  function lista() { return ((datos && datos.alertas) || []).filter(function (a) { return new Date(a.vence) > new Date(); }); }
  function sinDatos() { return !datos || !datos.ok || Date.now() - leido > VIEJO; }

  function css() {
    if (document.getElementById('smn-css')) return;
    var s = document.createElement('style'); s.id = 'smn-css';
    s.textContent = '.smn-btn{display:flex;align-items:center;gap:5px;background:rgba(7,12,22,.88);color:#e2e8f0;border:1px solid #1e3350;border-radius:9px;padding:3px 8px;font:700 10.5px Inter,system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.4)}' +
      '.smn-btn.on{border-color:#7dd3fc}.smn-btn i{width:9px;height:9px;border-radius:2px;display:inline-block}' +
      '.smn-pan{background:rgba(7,12,22,.93);border:1px solid #1e3350;border-radius:9px;padding:7px 9px;color:#e2e8f0;font:500 11px/1.35 Inter,system-ui,sans-serif;width:236px;box-shadow:0 4px 14px rgba(0,0,0,.4)}' +
      '.smn-pan h4{margin:0 0 4px;font:800 11px Inter,sans-serif;color:#fff}.smn-pan .f{display:flex;gap:6px;align-items:center;padding:3px 0;border-top:1px solid rgba(148,163,184,.14)}' +
      '.smn-pan .f i{flex:none;width:12px;height:12px;border-radius:3px;border:2px solid var(--c);background:var(--c)}.smn-pan .f.p i{background:transparent;border-style:dashed}' +
      '.smn-pan .f span{flex:1}.smn-pan label{display:flex;gap:5px;align-items:center;margin-top:5px;cursor:pointer}.smn-pan .n{color:#94a3b8;font-size:9.5px;margin-top:4px}.smn-pan .n a{color:#7dd3fc}' +
      '.smn-pop{font:500 12px/1.45 Inter,system-ui,sans-serif;color:#0f172a}.smn-pop h5{margin:0 0 4px;font:800 13px Inter,sans-serif}.smn-pop em{font-style:normal;font-weight:700}.smn-pop p{margin:0 0 6px}' +
      '.smn-pop .niv{display:inline-block;padding:1px 7px;border-radius:4px;font-weight:800;color:#0f172a;background:var(--c)}.smn-pop summary{cursor:pointer;font-weight:700}.smn-pop small{color:#475569}';
    document.head.appendChild(s);
  }
  function globo(as) {
    return '<div class="smn-pop">' + as.map(function (a) {
      return '<h5>' + esc(a.titular || a.evento) + '</h5><p><span class="niv" style="--c:' + COL[a.nivel] + '">' + esc(a.tipo === 'corto_plazo' ? 'Aviso a corto plazo' : 'Alerta') + ' · ' + esc(a.nivel) + '</span></p>' +
        '<p><em>' + (vigente(a) ? 'Vigente ahora' : 'Empieza ' + hora(a.desde)) + '</em>, hasta ' + hora(a.vence) + '</p><p>' + esc(a.descripcion) + '</p>' +
        (a.departamentos ? '<p>' + esc(a.departamentos) + '</p>' : '') + (a.instrucciones ? '<details><summary>Recomendaciones del SMN</summary>' + esc(a.instrucciones) + '</details>' : '') +
        '<small>Emitido ' + hora(a.emitido) + '</small>';
    }).join('<hr style="margin:8px 0;border:0;border-top:1px solid #cbd5e1">') + '<br><small>Fuente oficial: Servicio Meteorológico Nacional · CC BY 4.0</small></div>';
  }
  function adentro(la, lo, p) {
    var d = false;
    for (var i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > lo) !== (p[j][1] > lo) && la < (p[j][0] - p[i][0]) * (lo - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) d = !d;
    return d;
  }
  function dibujar(n) {
    var M = mapas[n]; if (!M) return;
    M.capa.clearLayers();
    var L0 = sinDatos() ? [] : lista(), ahora = L0.filter(vigente), luego = L0.filter(function (a) { return !vigente(a); });
    if (M.on) luego.concat(ahora).sort(function (a, b) { return a.orden - b.orden; }).forEach(function (a) {
      var v = vigente(a), corto = a.tipo === 'corto_plazo';
      L.polygon(a.poligonos.map(function (p) { return [p]; }), { pane: 'smnPane', color: COL[a.nivel], weight: corto ? 3 : v ? 1.6 : 1.4, dashArray: v ? null : '5 5', opacity: .95, fill: true, fillColor: COL[a.nivel], fillOpacity: v ? (corto ? .26 : .16) : .03 })
        .on('click', function (e) {
          var t = lista().filter(function (b) { return b.poligonos.some(function (p) { return adentro(e.latlng.lat, e.latlng.lng, p); }); });
          L.popup({ maxWidth: 290, maxHeight: 300 }).setLatLng(e.latlng).setContent(globo(t.length ? t : [a])).openOn(M.mapa); L.DomEvent.stop(e);
        }).addTo(M.capa);
    });
    var max = ahora.reduce(function (m, a) { return !m || a.orden > m.orden ? a : m; }, null);
    M.boton.innerHTML = '<i style="background:' + (sinDatos() ? '#64748b' : max ? COL[max.nivel] : luego.length ? 'transparent;border:1.5px dashed #fde047' : '#22c55e') + '"></i>Alertas SMN' + (sinDatos() ? ' · sin datos' : '') + (M.abierto ? ' ▾' : ' ▸');
    M.boton.classList.toggle('on', M.on); M.panel.style.display = M.abierto ? '' : 'none';
    if (!M.abierto) return;
    var fila = function (v, as) {
      var g = {}; as.forEach(function (a) { var k = a.nivel + '|' + (a.tipo === 'corto_plazo' ? 'Corto plazo: ' : '') + a.evento.toLowerCase(); (g[k] = g[k] || []).push(a); });
      return Object.keys(g).sort(function (x, y) { return g[y][0].orden - g[x][0].orden; }).map(function (k) {
        var t = k.split('|'), f = g[k].map(function (a) { return a.desde; }).sort()[0];
        return '<div class="f' + (v ? '' : ' p') + '" style="--c:' + COL[t[0]] + '"><i></i><span>' + esc(t[1].charAt(0).toUpperCase() + t[1].slice(1)) + ', ' + t[0] + (v ? '' : ' · desde ' + hora(f)) + '</span></div>';
      }).join('');
    };
    M.panel.innerHTML = '<h4>Alertas oficiales del SMN</h4>' + (sinDatos() ? '<div>No se pudieron leer las alertas. Esto <b>no</b> significa que no haya: consultá la página del SMN.</div>' :
      '<div class="n">En el NOA y alrededores, vigentes ahora</div>' + (fila(true, ahora) || '<div>Ninguna.</div>') + (luego.length ? '<div class="n">Empiezan más tarde</div>' + fila(false, luego) : '') +
      (datos.sin_leer ? '<div class="n">Puede faltar algún aviso (' + datos.sin_leer + ' sin leer).</div>' : '')) +
      '<label><input type="checkbox"' + (M.on ? ' checked' : '') + '> Mostrar zonas en el mapa</label><div class="n">Tocá una zona para leer el texto del SMN.<br>Fuente: <a href="https://www.smn.gob.ar/alertas" target="_blank" rel="noopener">Servicio Meteorológico Nacional</a> · CC BY 4.0</div>';
    M.panel.querySelector('input').onchange = function () { M.on = this.checked; ls.set('mp_smn_' + n, M.on ? '1' : '0'); dibujar(n); };
  }
  function cargar() {
    return fetch(BACK + '/api/smn/alertas', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (j) { datos = j; leido = Date.parse(j.consultado) || Date.now(); }).catch(function () { }).then(function () { Object.keys(mapas).forEach(dibujar); });
  }
  function preparar(n, m) {
    if (mapas[n] || !m || !window.L) return;
    css(); if (!m.getPane('smnPane')) m.createPane('smnPane').style.zIndex = 390;      // sobre el radar, debajo de rayos y localidades con aviso
    var M = mapas[n] = { mapa: m, capa: L.layerGroup().addTo(m), on: ls.get('mp_smn_' + n) !== '0', abierto: false };
    var C = L.Control.extend({ options: { position: 'bottomleft' }, onAdd: function () {
      var d = L.DomUtil.create('div'); d.style.cssText = 'display:flex;flex-direction:column;gap:6px;align-items:flex-start';
      M.panel = L.DomUtil.create('div', 'smn-pan', d); M.panel.style.display = 'none';
      M.boton = L.DomUtil.create('button', 'smn-btn', d); M.boton.type = 'button'; M.boton.title = 'Alertas oficiales del Servicio Meteorológico Nacional';
      L.DomEvent.disableClickPropagation(d); L.DomEvent.disableScrollPropagation(d);
      M.boton.onclick = function () { M.abierto = !M.abierto; dibujar(n); }; return d;
    } });
    m.addControl(new C()); dibujar(n); if (!datos) cargar();
  }
  function buscar() {
    if (typeof mapRadar !== 'undefined' && mapRadar) preparar('radar', mapRadar);
    if (typeof mapTelemetria !== 'undefined' && mapTelemetria) preparar('telemetria', mapTelemetria);
  }
  function iniciar() {
    buscar(); var k = 0, t = setInterval(function () { buscar(); if (mapas.radar && mapas.telemetria || ++k > 120) clearInterval(t); }, 1000);
    setInterval(cargar, REFRESCO); setInterval(function () { Object.keys(mapas).forEach(dibujar); }, 60000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) cargar(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  window.MP_smn = { cargar: cargar, datos: function () { return datos; } };
})();
