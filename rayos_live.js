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
      '.ry-pan{background:rgba(7,12,22,.90);border:1px solid #1e3350;border-radius:9px;padding:4px 7px 5px;color:#e2e8f0;font:500 9.5px/1.3 Inter,system-ui,sans-serif;width:214px;box-shadow:0 4px 14px rgba(0,0,0,.4)}' +
      '.ry-pan h4{margin:0 0 2px;font:800 9px Inter,sans-serif;letter-spacing:.05em;text-transform:uppercase;color:#fde047;display:flex;gap:4px;align-items:baseline}' +
      '.ry-pan h4 small{margin-left:auto;color:#94a3b8;font-weight:600;letter-spacing:0;text-transform:none;font-size:8.5px}' +
      '.ry-pan .sub{margin-top:3px;color:#64748b;font-size:8px;text-transform:uppercase;letter-spacing:.06em;display:flex}' +
      '.ry-pan .sub em{margin-left:auto;font-style:normal;text-transform:none}' +
      '.ry-pan .l{display:flex;align-items:center;gap:5px;padding:2px 0;border-top:1px solid rgba(148,163,184,.10)}' +
      '.ry-pan .l i{width:6px;height:6px;border-radius:50%;flex-shrink:0}' +
      '.ry-pan .l span{flex:1;min-width:0;white-space:normal;line-height:1.2}' +
      '.ry-pan .l small{color:#94a3b8;font:600 8.5px ui-monospace,monospace;white-space:nowrap}' +
      '.ry-pan .lista{max-height:118px;overflow:auto;scrollbar-width:thin;scrollbar-color:#334155 transparent}' + '.ry-pan .vacio{color:#94a3b8;margin-top:3px}' +
      '.ry-pan .pts{display:flex;align-items:center;gap:4px;margin-top:4px;color:#cbd5e1;font-size:8.5px;cursor:pointer}' +
      '.ry-pan .pts input{width:10px;height:10px;margin:0;accent-color:#facc15}' +
      '.ry-pan .nota{color:#64748b;font-size:8px;margin-top:2px}' +
      '@media (max-width:640px){.ry-pan{width:190px}.ry-pan .lista{max-height:92px}}';
    document.head.appendChild(st);
  }

  function colorEdad(a) { return a < 5 ? '#ffffff' : a < 15 ? '#facc15' : a < 30 ? '#f97316' : '#991b1b'; }

  function dibujar(nombre) {
    var M = mapas[nombre]; if (!M) return;
    M.capa.clearLayers();
    if (!datos) { M.panel.style.display = 'none'; return; }
    if (M.on) (datos.rayos || []).forEach(function (r) {
      L.circleMarker([r[1], r[2]], { pane: 'rayosPane', radius: r[0] < 5 ? 3.5 : 2.5, stroke: false, fillColor: colorEdad(r[0]), fillOpacity: r[0] < 30 ? .95 : .6, interactive: false }).addTo(M.capa);
    });
    var locs = datos.localidades || [];
    if (M.on) (locs.slice(0, 12)).forEach(function (l) {
      L.circleMarker([l.lat, l.lon], { pane: 'rayosPane', radius: 9, color: COL[l.color], weight: 2.5, fill: false })
        .bindTooltip('<b>' + esc(l.localidad) + '</b> · ' + NIVTXT[l.nivel] + '<br>rayo más cercano a ' + l.km + ' km, hace ' + Math.round(l.hace_min) + ' min<br>' +
          l.n10 + ' a ≤10 km · ' + l.n20 + ' a ≤20 km · ' + l.n40 + ' a ≤40 km (30 min)').addTo(M.capa);
    });
    var g = datos.glm || {};
    M.boton.innerHTML = '⚡ Rayos <b>' + (datos.total_15 || 0) + '</b>' + (M.abierto ? ' ▾' : ' ▸');
    M.boton.title = 'Tocá para ver dónde están los rayos · GOES-19 GLM' + (g.atraso_min != null ? ', dato de hace ' + Math.round(g.atraso_min) + ' min' : '');
    if (!M.abierto) { M.panel.style.display = 'none'; return; }
    M.panel.style.display = '';
    var zonas = datos.zonas || [];
    var filaLoc = function (l) {
      return '<div class="l"><i style="background:' + COL[l.color] + '"></i><span title="' + esc(l.provincia) + '">' + esc(l.localidad) +
        '</span><small>' + l.km + ' km · ' + Math.round(l.hace_min) + "'</small></div>";
    };
    var filaZona = function (z) {
      return '<div class="l"><i style="background:' + (z.n15 ? '#fde047' : '#64748b') + '"></i><span title="' + esc(z.provincia) + '">' + esc(z.lugar) +
        '</span><small>' + z.n15 + ' · ' + z.n60 + '</small></div>';
    };
    M.panel.innerHTML = '<h4>⚡ Rayos NOA <small>' + (datos.total_15 || 0) + ' en 15 min · ' + (datos.total_60 || 0) + ' en 1 h</small></h4>' +
      (locs.length ? '<div class="sub">Cerca de localidades (30 min)</div><div class="lista">' + locs.slice(0, 6).map(filaLoc).join('') + '</div>' : '') +
      (zonas.length ? '<div class="sub">Dónde están <em>15 min · 1 h</em></div><div class="lista">' + zonas.slice(0, 8).map(filaZona).join('') + '</div>'
                    : '<div class="vacio">Sin rayos en la última hora.</div>') +
      '<label class="pts"><input type="checkbox"' + (M.on ? ' checked' : '') + '> puntos en el mapa</label>' +
      '<div class="nota">blanco &lt;5 · amarillo &lt;15 · naranja &lt;30 · rojo &lt;60 min' + (g.atraso_min != null ? ' · dato de hace ' + Math.round(g.atraso_min) + ' min' : '') + '</div>';
    var chk = M.panel.querySelector('.pts input');
    chk.onchange = function () { M.on = chk.checked; ls.set('mp_rayos_' + nombre, M.on ? '1' : '0'); M.boton.classList.toggle('on', M.on); dibujar(nombre); };
  }

  async function cargar() {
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
      M.boton.onclick = function () { M.abierto = !M.abierto; if (!datos) cargar(); dibujar(nombre); };   // abre/cierra el listado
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
