/* Alertas OFICIALES del Servicio Meteorológico Nacional (SMN) en el mapa de Imagen Radar.
   Se prenden con el botón triangular al lado del de las localidades (avisos_localidades.js). Apagado por defecto: el puntito
   de color avisa si hay algo para las ciudades del NOA (lleno = vigente, hueco = empieza más tarde hoy, gris = sin datos).
   Zona pintada = vigente ahora. Borde punteado = empieza más tarde hoy. Las de otros días no se dibujan: van en la lista con su
   fecha, y se ven en el mapa solo si se tocan ahí. El texto es el del SMN, sin cambios.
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
  var CIUDADES = [['S. M. de Tucumán', -26.83, -65.20], ['Salta', -24.79, -65.41], ['Jujuy', -24.19, -65.30], ['Santiago', -27.79, -64.26], ['Catamarca', -28.47, -65.78],
    ['Puna de Jujuy', -22.72, -65.70], ['Orán', -23.14, -64.32], ['Valles Calchaquíes', -25.12, -66.17]];
  var TRI = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5 1.5 21h21L12 2.500zm-1.100 7h2.200v6h-2.200v-6zm0 7.300h2.200V19h-2.200v-2.200z"/></svg>';
  function hora(v) {
    if (!v) return '';
    var d = new Date(v), f = function (x, o) { o.timeZone = TZ; return x.toLocaleString('es-AR', o); }, dia = { day: '2-digit', month: '2-digit' };
    var h = f(d, { hour: '2-digit', minute: '2-digit', hour12: false }), a = f(d, dia), m = f(new Date(Date.now() + 864e5), dia);
    return a === f(new Date(), dia) ? 'hoy ' + h : a === m ? 'mañana ' + h : a + ' ' + h;
  }
  function diaDe(v) { return new Date(v).toLocaleDateString('es-AR', { timeZone: TZ }); }
  function esHoy(a) { return vigente(a) || diaDe(a.desde) === diaDe(Date.now()); }
  function fecha(v) { return new Date(v).toLocaleDateString('es-AR', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'numeric' }); }
  function vigente(a) { return !a.desde || new Date(a.desde) <= new Date(); }
  function lista() { return ((datos && datos.alertas) || []).filter(function (a) { return new Date(a.vence) > new Date(); }); }
  function sinDatos() { return !datos || !datos.ok || Date.now() - leido > VIEJO; }

  function css() {
    if (document.getElementById('smn-css')) return;
    var s = document.createElement('style'); s.id = 'smn-css';
    s.textContent = '.smn-btn{position:relative;width:30px;height:30px;padding:0;border-radius:9px;cursor:pointer;display:flex;align-items:center;justify-content:center;background:rgba(15,23,42,.6);border:1px solid rgba(100,116,139,.4);color:#94a3b8;opacity:.75}' +
      '.smn-btn.on{border-color:rgba(125,211,252,.8);color:#7dd3fc;opacity:.95}.smn-btn i{position:absolute;top:-4px;right:-4px;width:10px;height:10px;box-sizing:border-box;border-radius:50%}' +
      // los dos botones van últimos en la esquina: debajo de "Seguir celdas", sin importar qué script cargue primero
      '#mapaRadar .leaflet-top.leaflet-right{display:flex;flex-direction:column;align-items:flex-end}#mapaRadar .smn-caja,#mapaRadar #btn-avisos-loc{order:9}' +
      '.smn-caja{position:relative;display:flex;gap:6px}.smn-txt{position:absolute;top:36px;right:0;width:max-content;max-width:230px;background:rgba(7,12,22,.93);border:1px solid #1e3350;border-radius:9px;padding:6px 9px;color:#e2e8f0;font:500 11px/1.4 Inter,system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.4);z-index:5}' +
      '.smn-txt b{display:block;color:#fff}.smn-txt .smn-sep{margin-top:6px;color:#94a3b8}.smn-falta{margin:4px 0;padding:4px 6px;border-left:3px solid #38bdf8;background:rgba(56,189,248,.1)}.smn-falta a{color:#7dd3fc}.smn-otros{margin:4px 0;padding:3px 8px;border:1px solid #334155;border-radius:6px;background:#0f172a;color:#7dd3fc;font:600 11px Inter,sans-serif;cursor:pointer}.smn-txt u{text-decoration:none;color:var(--c);font-weight:700}.smn-txt small{color:#94a3b8;font-size:9.5px}' +
      // los colores van acá: el globo general de la página es oscuro y con letra de otro color
      '.smn-globo .leaflet-popup-content-wrapper{background:#0b1220;color:#e2e8f0;border:1px solid #334155;border-radius:10px;text-align:left;font-family:Inter,system-ui,sans-serif;font-weight:500}.smn-globo .leaflet-popup-tip{background:#0b1220}.smn-globo .leaflet-popup-content{margin:12px 14px;overflow-wrap:break-word}.smn-globo .leaflet-popup-scrolled{border:0;-webkit-overflow-scrolling:touch}' +
      '.smn-leyendo .leaflet-top{visibility:hidden}.smn-leyendo .leaflet-top *{visibility:hidden!important}.smn-globo a.leaflet-popup-close-button{width:32px;height:32px;font:22px/32px sans-serif;color:#e2e8f0}' +
      '.smn-pop{font:500 13px/1.5 Inter,system-ui,sans-serif;color:#e2e8f0;text-align:left}.smn-pop h5{margin:0 22px 5px 0;font:800 14px/1.3 Inter,sans-serif;color:#fff}.smn-pop h6{margin:8px 0 3px;font:800 12px Inter,sans-serif;color:#fff}.smn-pop em{font-style:normal;font-weight:700;color:#fff}.smn-pop p{margin:0 0 7px}' +
      '.smn-pop .niv{display:inline-block;padding:1px 8px;border-radius:4px;font-weight:800;color:#0f172a;background:var(--c)}.smn-pop .rec div{margin:0 0 4px}.smn-pop small{color:#94a3b8;font-size:11px}.smn-pop hr{margin:10px 0;border:0;border-top:1px solid #334155}.smn-fila{cursor:pointer;text-decoration:underline dotted #475569;text-underline-offset:3px}';
    document.head.appendChild(s);
  }
  // las recomendaciones del SMN vienen numeradas y corridas ("1- ... 2- ..."): mismo texto, un renglón por punto
  function renglones(t) { return String(t).split(/\s+(?=\d{1,2}- )/).map(function (x) { return '<div>' + esc(x) + '</div>'; }).join(''); }
  function abrir(M, la, lo, si) {
    var t = lista().filter(function (b) { return b.poligonos.some(function (p) { return adentro(la, lo, p); }); }).sort(function (a, b) { return vigente(b) - vigente(a) || new Date(a.desde) - new Date(b.desde) || b.orden - a.orden; });
    if (!t.length) t = si ? [si] : []; if (!t.length) return;
    var z = M.mapa.getSize(); L.popup({ className: 'smn-globo', maxWidth: Math.min(330, z.x - 50), minWidth: Math.min(240, z.x - 60), maxHeight: Math.max(160, Math.min(380, z.y - 110)) }).setLatLng([la, lo]).setContent(globo(t)).on('remove', function () { M.mapa.getContainer().classList.remove('smn-leyendo'); }).openOn(M.mapa);
    if (z.x < 640) M.mapa.getContainer().classList.add('smn-leyendo');        // en el celular los botones tapaban la cruz de cerrar
  }
  function globo(as) {
    return '<div class="smn-pop">' + as.map(function (a) {
      return '<h5>' + esc(a.titular || a.evento) + '</h5><p><span class="niv" style="--c:' + COL[a.nivel] + '">' + esc(a.tipo === 'corto_plazo' ? 'Aviso a corto plazo' : 'Alerta') + ' · ' + esc(a.nivel) + '</span></p>' +
        '<p><em>' + (vigente(a) ? 'Vigente ahora' : 'Empieza ' + hora(a.desde)) + '</em>, hasta ' + hora(a.vence) + '</p>' + (a.descripcion ? '<p>' + esc(a.descripcion) + '</p>' : '') +
        (a.departamentos ? '<p>' + esc(a.departamentos) + '</p>' : '') + (a.instrucciones ? '<h6>Recomendaciones del SMN</h6><div class="rec">' + renglones(a.instrucciones) + '</div>' : '') +
        '<small>Emitido ' + hora(a.emitido) + '</small>';
    }).join('<hr>') + '<br><small>Fuente oficial: Servicio Meteorológico Nacional · CC BY 4.0</small></div>';
  }
  function adentro(la, lo, p) {
    var d = false;
    for (var i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > lo) !== (p[j][1] > lo) && la < (p[j][0] - p[i][0]) * (lo - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) d = !d;
    return d;
  }
  function dibujar(n) {
    var M = mapas[n]; if (!M) return;
    M.capa.clearLayers();
    var L0 = sinDatos() ? [] : lista(), ahora = L0.filter(vigente), luego = L0.filter(function (a) { return !vigente(a) && (M.otros || esHoy(a)); });
    if (M.on) luego.concat(ahora).sort(function (a, b) { return a.orden - b.orden; }).forEach(function (a) {
      var v = vigente(a), corto = a.tipo === 'corto_plazo';
      L.polygon(a.poligonos.map(function (p) { return [p]; }), { pane: 'smnPane', color: COL[a.nivel], weight: corto ? 3 : v ? 1.6 : 1.4, dashArray: v ? null : '5 5', opacity: .95, fill: true, fillColor: COL[a.nivel], fillOpacity: v ? (corto ? .26 : .16) : .03 })
        .on('click', function (e) {
          abrir(M, e.latlng.lat, e.latlng.lng, a); L.DomEvent.stop(e);
        }).addTo(M.capa);
    });
    // qué hay para las ciudades del NOA (el índice trae también zonas vecinas de Córdoba, Santa Fe y Chaco)
    var ciu = CIUDADES.map(function (c) {
      var t = L0.filter(function (a) { return a.poligonos.some(function (p) { return adentro(c[1], c[2], p); }); })
        .sort(function (a, b) { return vigente(b) - vigente(a) || b.orden - a.orden || (a.desde < b.desde ? -1 : 1); });
      return { n: c[0], a: t.filter(esHoy)[0], d: t.filter(function (a) { return !esHoy(a); }).sort(function (a, b) { return new Date(a.desde) - new Date(b.desde) || b.orden - a.orden; })[0] };
    });
    var otros = ciu.filter(function (c) { return c.d; }); ciu = ciu.filter(function (c) { return c.a; });
    var top = ciu.map(function (c) { return c.a; }).sort(function (a, b) { return vigente(b) - vigente(a) || b.orden - a.orden; })[0];
    M.boton.innerHTML = TRI + (sinDatos() ? '<i style="background:#64748b"></i>' : top ? '<i style="' + (vigente(top) ? 'background:' : 'background:#0f172a;border:2px solid ') + COL[top.nivel] + '"></i>' : '');
    M.boton.classList.toggle('on', M.on); M.boton.setAttribute('aria-pressed', M.on ? 'true' : 'false');
    M.boton.title = (M.on ? 'Ocultar' : 'Mostrar') + ' alertas oficiales del SMN' + (sinDatos() ? ' (sin datos ahora)' : '');
    var ver = M.on && (sinDatos() ? leido || M.pedido : Date.now() < M.hasta); M.txt.style.display = ver ? '' : 'none';
    if (!ver) return;
    var fila = function (n, a, t) { return '<div class="smn-fila" role="button" tabindex="0" data-n="' + esc(n) + '">' + esc(n) + ': <u style="--c:' + COL[a.nivel] + '">' + esc(a.evento.toLowerCase()) + ', ' + a.nivel + '</u> ' + t + '</div>'; };
    M.txt.innerHTML = '<b>Alertas oficiales del SMN · hoy</b>' + (sinDatos() ? 'No se pudieron leer. Esto no significa que no haya: consultá smn.gob.ar/alertas.' :
      (ciu.map(function (c) { return fila(c.n, c.a, vigente(c.a) ? 'hasta ' + hora(c.a.vence) : 'desde ' + hora(c.a.desde)); }).join('') || '<div>Ninguna para hoy en los avisos recibidos.</div>') +
      (datos.sin_puna ? '<div class="smn-falta">El canal abierto del SMN no trae ahora avisos de la Puna y la cordillera (Jujuy, oeste de Salta y Catamarca). Puede haber alerta ahí: <a href="https://www.smn.gob.ar/alertas" target="_blank" rel="noopener">ver en el SMN</a></div>' : '') +
      (otros.length ? '<b class="smn-sep">Próximos días</b>' + otros.map(function (c) { return fila(c.n, c.d, 'desde el ' + fecha(c.d.desde) + ', ' + new Date(c.d.desde).toLocaleTimeString('es-AR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false })); }).join('') +
        '<button type="button" class="smn-otros">' + (M.otros ? 'Quitarlas del mapa' : 'Verlas en el mapa') + '</button>' : '') +
      (datos.sin_leer ? '<small>Puede faltar algún aviso.</small><br>' : '') + '<small>Pintada: vigente ahora. Punteada: empieza más tarde.<br>Tocá una zona o un renglón para leer el texto del SMN. Fuente: SMN, CC BY 4.0</small>');
    [].forEach.call(M.txt.querySelectorAll('.smn-fila'), function (f) { f.onclick = function () { var c = CIUDADES.filter(function (x) { return x[0] === f.dataset.n; })[0]; M.hasta = 0; dibujar(n); abrir(M, c[1], c[2]); }; });
    var bo = M.txt.querySelector('.smn-otros'); if (bo) bo.onclick = function () { M.otros = !M.otros; M.hasta = Date.now() + 20000; dibujar(n); };
  }
  function cargar() {
    return fetch(BACK + '/api/smn/alertas', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (j) { datos = j; leido = Date.parse(j.consultado) || Date.now(); }).catch(function () { }).then(function () { Object.keys(mapas).forEach(function (n) { mapas[n].pedido = true; }); Object.keys(mapas).forEach(dibujar); });
  }
  function preparar(n, m) {
    if (mapas[n] || !m || !window.L) return;
    css(); if (!m.getPane('smnPane')) m.createPane('smnPane').style.zIndex = 390;      // sobre el radar, debajo de rayos y localidades con aviso
    var M = mapas[n] = { mapa: m, capa: L.layerGroup().addTo(m), on: ls.get('mp_smn_' + n) === '1', hasta: 0, pedido: false };
    var C = L.Control.extend({ options: { position: 'topright' }, onAdd: function () {
      var d = M.caja = L.DomUtil.create('div', 'smn-caja');
      M.boton = L.DomUtil.create('button', 'smn-btn', d); M.boton.type = 'button'; M.boton.id = 'btn-smn'; M.boton.setAttribute('aria-label', 'Alertas oficiales del Servicio Meteorológico Nacional');
      M.txt = L.DomUtil.create('div', 'smn-txt', d); M.txt.style.display = 'none';
      L.DomEvent.disableClickPropagation(d); L.DomEvent.disableScrollPropagation(d);
      M.boton.onclick = function () {
        M.on = !M.on; ls.set('mp_smn_' + n, M.on ? '1' : '0'); M.hasta = M.on ? Date.now() + 20000 : 0; dibujar(n);
        if (M.on) { setTimeout(function () { dibujar(n); }, 20100); if (sinDatos()) cargar(); } else M.mapa.closePopup();
      };
      return d;
    } });
    m.addControl(new C()); dibujar(n); if (!datos) cargar();
  }
  function buscar() {
    if (typeof mapRadar !== 'undefined' && mapRadar) preparar('radar', mapRadar);
    // a la par del botón de localidades: los dos comparten la misma fila
    var M = mapas.radar, v = document.getElementById('btn-avisos-loc');
    if (M && v && v.parentNode !== M.caja) { M.caja.appendChild(v); v.style.margin = '0'; M.junto = true; }
  }
  function iniciar() {
    buscar(); var k = 0, t = setInterval(function () { buscar(); if (mapas.radar && mapas.radar.junto || ++k > 600) clearInterval(t); }, 1000);
    setInterval(cargar, REFRESCO); setInterval(function () { Object.keys(mapas).forEach(dibujar); }, 60000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) cargar(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  window.MP_smn = { cargar: cargar, datos: function () { return datos; } };
})();
