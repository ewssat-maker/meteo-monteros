/* Rayos en vivo para Tucumán, Salta y Catamarca (GOES-19 GLM) en los mapas de Imagen Radar y Tiempo Real.
   Botón ⚡ en cada mapa, puntos coloreados por antigüedad y panel con las localidades con actividad eléctrica. */
(function () {
  'use strict';
  var BACK = 'https://metricmoisture-backend.onrender.com';
  var REFRESCO = 60000;
  var COL = { amarillo: '#facc15', naranja: '#f97316', rojo: '#ef4444' };
  var NIVTXT = ['', 'Precaución', 'Alerta', 'Peligro'];
  var datos = null, timer = null;
  var mapas = {};   // nombre -> { mapa, capa, panel, boton, on }
  var ls = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
             set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { } } };
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  function css() {
    if (document.getElementById('rayos-live-css')) return;
    var st = document.createElement('style'); st.id = 'rayos-live-css';
    st.textContent =
      '.ry-btn{display:flex;align-items:center;gap:5px;background:rgba(7,12,22,.88);color:#e2e8f0;border:1px solid #1e3350;border-radius:9px;padding:3px 8px;font:700 10.5px Inter,system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.4)}' +
      '.ry-btn.on{border-color:#facc15;color:#fde047;box-shadow:0 0 0 1px rgba(250,204,21,.35),0 4px 14px rgba(0,0,0,.4)}' +
      '.ry-btn b{font-family:ui-monospace,monospace}' +
      '.ry-pan{background:rgba(7,12,22,.92);border:1px solid #1e3350;border-radius:12px;padding:5px 8px;color:#e2e8f0;font:500 10px Inter,system-ui,sans-serif;max-width:210px;box-shadow:0 6px 20px rgba(0,0,0,.45)}' +
      '.ry-pan h4{margin:0 0 3px;font:800 9.5px Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#fde047;display:flex;gap:6px;align-items:center}' +
      '.ry-pan .l{display:flex;align-items:center;gap:6px;padding:3px 0;border-top:1px solid rgba(148,163,184,.12)}' +
      '.ry-pan .l i{width:9px;height:9px;border-radius:50%;flex-shrink:0}' +
      '.ry-pan .l span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.ry-pan .l small{color:#94a3b8;font-family:ui-monospace,monospace}' +
      '.ry-pan .nota{display:none}' + '.ry-pan .lista{max-height:110px;overflow:auto}' +
      '@media (max-width:640px){.ry-pan{max-width:200px;font-size:10.5px}.ry-pan .lista{max-height:96px;overflow:auto}}';
    document.head.appendChild(st);
  }

  function colorEdad(a) { return a < 5 ? '#ffffff' : a < 15 ? '#facc15' : a < 30 ? '#f97316' : '#991b1b'; }

  function dibujar(nombre) {
    var M = mapas[nombre]; if (!M) return;
    M.capa.clearLayers();
    if (!M.on || !datos) { M.panel.style.display = 'none'; return; }
    (datos.rayos || []).forEach(function (r) {
      L.circleMarker([r[1], r[2]], { pane: 'rayosPane', radius: r[0] < 5 ? 3.5 : 2.5, stroke: false, fillColor: colorEdad(r[0]), fillOpacity: r[0] < 30 ? .95 : .6, interactive: false }).addTo(M.capa);
    });
    var locs = datos.localidades || [];
    (locs.slice(0, 12)).forEach(function (l) {
      L.circleMarker([l.lat, l.lon], { pane: 'rayosPane', radius: 9, color: COL[l.color], weight: 2.5, fill: false })
        .bindTooltip('<b>' + esc(l.localidad) + '</b> · ' + NIVTXT[l.nivel] + '<br>rayo más cercano a ' + l.km + ' km, hace ' + Math.round(l.hace_min) + ' min<br>' +
          l.n10 + ' a ≤10 km · ' + l.n20 + ' a ≤20 km · ' + l.n40 + ' a ≤40 km (30 min)').addTo(M.capa);
    });
    var g = datos.glm || {};
    M.boton.title = 'Rayos GOES-19 GLM · ' + (datos.total_15 || 0) + ' en 15 min, ' + (datos.total_60 || 0) + ' en 1 h · ' +
      (g.atraso_min != null ? 'dato de hace ' + Math.round(g.atraso_min) + ' min' : 'iniciando') + ' · puntos: blanco <5, amarillo <15, naranja <30, rojo <60 min';
    if (!locs.length) { M.panel.style.display = 'none'; M.boton.innerHTML = '⚡ Rayos <b>' + (datos.total_15 || 0) + '</b>'; return; }   // sin localidades afectadas: solo el botón
    M.panel.style.display = '';
    M.panel.innerHTML = '<h4>⚡ Rayos NOA <small style="margin-left:auto;color:#94a3b8;font-weight:600;letter-spacing:0">' + (datos.total_15 || 0) + ' en 15 min · ' + (datos.total_60 || 0) + ' en 1 h</small></h4>' +
      (locs.length ? '<div class="lista">' + locs.slice(0, 8).map(function (l) {
        return '<div class="l"><i style="background:' + COL[l.color] + '"></i><span title="' + esc(l.provincia) + '">' + esc(l.localidad) + '</span><small>' + l.km + ' km · ' + Math.round(l.hace_min) + "'</small></div>";
      }).join('') + '</div>' : '<div style="color:#94a3b8">Sin rayos cerca de localidades de Tucumán, Salta y Catamarca en los últimos 30 min.</div>') +
      '<div class="nota">GOES-19 GLM · ' + (g.atraso_min != null ? 'dato de hace ' + Math.round(g.atraso_min) + ' min' : 'iniciando') + ' · puntos: blanco &lt;5, amarillo &lt;15, naranja &lt;30, rojo &lt;60 min</div>';
    M.boton.innerHTML = '⚡ Rayos <b>' + (datos.total_15 || 0) + '</b>';
  }

  async function cargar() {
    if (!Object.keys(mapas).some(function (k) { return mapas[k].on; })) return;
    try {
      var r = await fetch(BACK + '/api/rayos/noa', { cache: 'no-store' });
      if (!r.ok) return;
      datos = await r.json();
      Object.keys(mapas).forEach(dibujar);
    } catch (e) { }
  }

  function preparar(nombre, m) {
    if (mapas[nombre] || !m || !window.L) return;
    css();
    if (!m.getPane('rayosPane')) m.createPane('rayosPane').style.zIndex = 630;
    var M = { mapa: m, capa: L.layerGroup().addTo(m), on: ls.get('mp_rayos_' + nombre) !== '0' };
    var Ctl = L.Control.extend({ options: { position: 'bottomleft' }, onAdd: function () {
      var d = L.DomUtil.create('div'); d.style.display = 'flex'; d.style.flexDirection = 'column'; d.style.gap = '6px'; d.style.alignItems = 'flex-start';
      M.panel = L.DomUtil.create('div', 'ry-pan', d); M.panel.style.display = 'none';
      M.boton = L.DomUtil.create('button', 'ry-btn' + (M.on ? ' on' : ''), d); M.boton.type = 'button'; M.boton.innerHTML = '⚡ Rayos';
      M.boton.title = 'Rayos en vivo (satélite GOES-19) en Tucumán, Salta y Catamarca';
      L.DomEvent.disableClickPropagation(d); L.DomEvent.disableScrollPropagation(d);
      M.boton.onclick = function () { M.on = !M.on; ls.set('mp_rayos_' + nombre, M.on ? '1' : '0'); M.boton.classList.toggle('on', M.on); if (M.on && !datos) cargar(); dibujar(nombre); };
      return d;
    } });
    m.addControl(new Ctl());
    mapas[nombre] = M;
    if (datos) dibujar(nombre); else cargar();
  }

  function buscar() {
    if (typeof mapRadar !== 'undefined' && mapRadar) preparar('radar', mapRadar);
    if (typeof mapTelemetria !== 'undefined' && mapTelemetria) preparar('telemetria', mapTelemetria);
  }
  function iniciar() {
    buscar();
    var n = 0, t = setInterval(function () { buscar(); if (mapas.radar && mapas.telemetria || ++n > 120) clearInterval(t); }, 1000);
    timer = setInterval(cargar, REFRESCO);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) cargar(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  window.MP_rayos = { cargar: cargar, datos: function () { return datos; } };
})();
