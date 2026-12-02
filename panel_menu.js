/* Panel central rediseñado: módulos agrupados por actividad, encabezado animado MetricPoint ⇄ Clivanta360,
   barra de estado en vivo. Las tarjetas originales quedan ocultas dentro de #vista-menu y cada tile nuevo
   las "toca" al hacer clic, así todo sigue funcionando igual que antes (Pronóstico y Riego inteligente incluidos). */
(function () {
  'use strict';
  if (new URLSearchParams(location.search).get('embed') === '1') return;
  var BACK = (window.METRIC_BACKEND || 'https://metricmoisture-backend.onrender.com');

  var css = document.createElement('style');
  css.textContent = [
    '#vista-menu>:not(#mp-panel){display:none!important}',
    'main:has(>#vista-menu:not(.hidden)){max-width:1180px!important}',
    '#vista-menu{margin-top:6px!important}',
    /* encabezado animado */
    'header h1:has(.mp-flip){line-height:1;margin:0}.mp-flip{perspective:700px;height:32px;display:block;width:260px;margin:0 auto}',
    '.mp-flip-in{display:block;position:relative;width:100%;height:100%;transform-style:preserve-3d;animation:mpGiro 42s infinite cubic-bezier(.65,0,.35,1)}',
    '.mp-cara{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;backface-visibility:hidden;-webkit-backface-visibility:hidden;',
    'font:900 26px/1 Inter,system-ui,sans-serif;letter-spacing:-.02em;white-space:nowrap}',
    '.mp-cara.a{color:#fff}.mp-cara.a small{font-weight:700;color:#34d399;font-size:13px;margin-left:8px;letter-spacing:.12em;text-transform:uppercase}',
    '.mp-cara.b{transform:rotateX(180deg);background:linear-gradient(90deg,#22d3ee,#34d399 55%,#a3e635);-webkit-background-clip:text;background-clip:text;color:transparent}',
    '.mp-cara.b span{font-weight:800;opacity:.9}',
    '@keyframes mpGiro{0%,45.2%{transform:rotateX(0)}47.6%,97.6%{transform:rotateX(180deg)}100%{transform:rotateX(360deg)}}',
    '@media (prefers-reduced-motion:reduce){.mp-flip-in{animation-duration:42s;animation-timing-function:steps(1)}}',
    /* barra de estado */
    '.mp-barra{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:14px}',
    '.mp-chip{display:inline-flex;align-items:center;gap:7px;padding:6px 11px;border-radius:999px;background:rgba(15,23,42,.72);border:1px solid rgba(148,163,184,.18);',
    'font:600 12px Inter,system-ui,sans-serif;color:#cbd5e1;backdrop-filter:blur(8px)}',
    '.mp-chip b{font-family:"JetBrains Mono",ui-monospace,monospace;color:#fff}',
    '.mp-punto{width:8px;height:8px;border-radius:50%;background:#34d399;box-shadow:0 0 0 0 rgba(52,211,153,.7);animation:mpLat 2s infinite}',
    '@keyframes mpLat{70%{box-shadow:0 0 0 8px rgba(52,211,153,0)}100%{box-shadow:0 0 0 0 rgba(52,211,153,0)}}',
    /* grilla de grupos */
    '.mp-grilla{display:grid;gap:14px;grid-template-columns:1fr}',
    '@media(min-width:900px){.mp-grilla{grid-template-columns:2fr 1fr;align-items:start}.mp-col{display:flex;flex-direction:column;gap:14px}}',
    '.mp-grupo{border-radius:22px;padding:14px;background:rgba(10,17,30,.72);border:1px solid rgba(148,163,184,.14);backdrop-filter:blur(10px);position:relative;overflow:hidden}',
    '.mp-grupo::before{content:"";position:absolute;inset:0 0 auto 0;height:3px;background:var(--c)}',
    '.mp-gcab{display:flex;align-items:center;gap:10px;margin:2px 2px 12px}',
    '.mp-gico{width:34px;height:34px;border-radius:11px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--c) 18%,transparent);color:var(--c);font-size:16px}',
    '.mp-gtit{font:900 14px Inter,system-ui,sans-serif;color:#fff;text-transform:uppercase;letter-spacing:.06em;line-height:1.1}',
    '.mp-gsub{font:500 11px Inter,system-ui,sans-serif;color:#94a3b8}',
    '.mp-tiles{display:grid;gap:10px;grid-template-columns:1fr 1fr}',
    '@media(min-width:900px){.mp-g-clima .mp-tiles{grid-template-columns:1fr 1fr 1fr}}',
    '@media(max-width:380px){.mp-tiles{grid-template-columns:1fr}}',
    '@media(max-width:899px){.mp-tiles>.mp-tile:last-child:nth-child(odd){grid-column:1/-1;min-height:0}}',
    '.mp-tile{display:flex;flex-direction:column;align-items:flex-start;gap:8px;text-align:left;padding:13px;border-radius:16px;cursor:pointer;',
    'background:linear-gradient(160deg,rgba(30,41,59,.65),rgba(15,23,42,.65));border:1px solid rgba(148,163,184,.14);transition:transform .15s,border-color .15s,background .15s;min-height:104px;color:inherit;font:inherit}',
    '.mp-tile:hover{transform:translateY(-2px);border-color:var(--t);background:linear-gradient(160deg,rgba(30,41,59,.9),rgba(15,23,42,.9))}',
    '.mp-tile:active{transform:scale(.98)}',
    '.mp-tile .ic{width:38px;height:38px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:18px;color:var(--t);background:color-mix(in srgb,var(--t) 16%,transparent);border:1px solid color-mix(in srgb,var(--t) 35%,transparent)}',
    '.mp-tile .nm{font:800 13.5px Inter,system-ui,sans-serif;color:#fff;line-height:1.15}',
    '.mp-tile .ds{font:500 11px Inter,system-ui,sans-serif;color:#94a3b8;line-height:1.3}',
    '.mp-tile.off{cursor:default;opacity:.55}.mp-tile.off:hover{transform:none;border-color:rgba(148,163,184,.14)}',
    '.mp-badge{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:999px;font:700 9px Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;vertical-align:middle;background:rgba(251,191,36,.15);color:#fbbf24;border:1px solid rgba(251,191,36,.35)}',
    '.mp-badge.live{background:rgba(52,211,153,.12);color:#34d399;border-color:rgba(52,211,153,.35)}',
    /* Nowcasting */
    '.mp-now{grid-column:1/-1;display:flex;align-items:center;gap:14px;padding:16px 18px;border-radius:22px;cursor:pointer;text-align:left;color:inherit;font:inherit;',
    'background:linear-gradient(110deg,rgba(8,47,73,.85),rgba(15,23,42,.85) 60%);border:1px solid rgba(34,211,238,.35);transition:border-color .15s,transform .15s}',
    '.mp-now:hover{border-color:#22d3ee;transform:translateY(-1px)}',
    '.mp-now .mini{display:grid;grid-template-columns:1fr 1fr;gap:3px;width:52px;height:40px;flex-shrink:0}',
    '.mp-now .mini i{border-radius:4px;background:rgba(34,211,238,.25);border:1px solid rgba(34,211,238,.5)}',
    '.mp-now .nm{font:900 15px Inter,sans-serif;color:#fff;text-transform:uppercase;letter-spacing:.05em}',
    '.mp-now .ds{font:500 12px Inter,sans-serif;color:#94a3b8}',
    '.mp-now .ir{margin-left:auto;color:#22d3ee;font-size:18px}'
  ].join('');
  document.head.appendChild(css);

  // ---------- encabezado ----------
  function encabezado() {
    var h = document.querySelector('header h1');
    if (!h || h.querySelector('.mp-flip')) return;
    h.innerHTML = '<span class="mp-flip" aria-label="MetricPoint · Clivanta360"><span class="mp-flip-in">' +
      '<span class="mp-cara a">MetricPoint<small>live</small></span>' +
      '<span class="mp-cara b">Clivanta<span>360</span></span></span></span>';
  }

  // ---------- módulos ----------
  // Cada tile "toca" la tarjeta original (que conserva toda su lógica).
  function tocar(sel) {
    return function () {
      var el = typeof sel === 'function' ? sel() : document.querySelector(sel);
      if (el) el.click();
    };
  }
  var GRUPOS = [
    { id: 'clima', clase: 'mp-g-clima', c: '#22d3ee', ico: 'fa-cloud-bolt', tit: 'Tiempo y Clima Inteligente', sub: 'Monitoreo, radar, ríos y pronóstico en tiempo real',
      tiles: [
        { nm: 'Tiempo Real', ds: 'Estaciones, máx/mín, lluvia y ranking', ico: 'fa-satellite-dish', t: '#34d399', live: true, ir: tocar("#vista-menu [onclick*=\"vista-telemetria\"]") },
        { nm: 'Imagen Radar', ds: 'Radares, satélite y celdas de tormenta', ico: 'fa-satellite', t: '#38bdf8', live: true, ir: tocar("#vista-menu [onclick*=\"vista-radar\"]") },
        { nm: 'Cauces de Ríos', ds: 'Niveles, umbrales y alertas', ico: 'fa-water', t: '#60a5fa', live: true, ir: tocar("#vista-menu [onclick*=\"vista-cauces\"]") },
        { nm: 'Radar 3D', ds: 'Estructura de tormentas sobre el relieve', ico: 'fa-mountain-sun', t: '#a78bfa', ir: function () { location.href = 'radar3d.html'; } },
        { nm: 'Pronóstico Inteligente', ds: 'Alertas y monitor con tus estaciones', ico: 'fa-cloud-sun-rain', t: '#fbbf24',
          ir: tocar(function () { return document.getElementById('pronLiveCard') || document.getElementById('pronLiveFlot'); }) }
      ] },
    { id: 'agro', c: '#84cc16', ico: 'fa-seedling', tit: 'Agro Inteligente', sub: 'Decisiones de campo con datos',
      tiles: [
        { nm: 'Riego Inteligente', ds: 'Balance hídrico y decisión de riego', ico: 'fa-droplet', t: '#0ea5e9',
          ir: tocar(function () { return document.getElementById('riegoLiveCard') || document.getElementById('riegoLiveFlot'); }) },
        { nm: 'Próximamente', ds: 'Nuevos módulos para el productor', ico: 'fa-wheat-awn', t: '#84cc16', off: true }
      ] },
    { id: 'mineria', c: '#f59e0b', ico: 'fa-helmet-safety', tit: 'Minería Inteligente', sub: 'Clima y riesgo para operaciones mineras', badge: 'En desarrollo',
      tiles: [
        { nm: 'Monitoreo de sitio', ds: 'Tormentas eléctricas, viento y lluvia', ico: 'fa-bolt', t: '#f59e0b', off: true },
        { nm: 'Riesgo hídrico', ds: 'Crecidas y caminos de acceso', ico: 'fa-road', t: '#fb923c', off: true }
      ] }
  ];

  function tileHtml(t, i, g) {
    return '<button type="button" class="mp-tile' + (t.off ? ' off' : '') + '" style="--t:' + t.t + '" data-g="' + g + '" data-i="' + i + '"' + (t.off ? ' aria-disabled="true"' : '') + '>' +
      '<span class="ic"><i class="fa-solid ' + t.ico + '"></i></span>' +
      '<span><span class="nm">' + t.nm + (t.live ? '<span class="mp-badge live">en vivo</span>' : '') + (t.off ? '<span class="mp-badge">pronto</span>' : '') + '</span><br>' +
      '<span class="ds">' + t.ds + '</span></span></button>';
  }

  function armar() {
    var menu = document.getElementById('vista-menu');
    if (!menu || document.getElementById('mp-panel')) return;
    var p = document.createElement('div');
    p.id = 'mp-panel';
    p.innerHTML =
      '<div class="mp-barra">' +
        '<span class="mp-chip"><span class="mp-punto"></span>Sistema en línea · <b id="mp-reloj">--:--</b></span>' +
        '<span class="mp-chip" id="mp-alertas"><i class="fa-solid fa-water" style="color:#60a5fa"></i>Ríos: <b>…</b></span>' +
      '</div>' +
      '<div class="mp-grilla">' + GRUPOS.map(function (g, gi) {
        return (gi === 1 ? '<div class="mp-col">' : '') + '<section class="mp-grupo ' + (g.clase || '') + '" style="--c:' + g.c + '">' +
          '<div class="mp-gcab"><span class="mp-gico"><i class="fa-solid ' + g.ico + '"></i></span><div>' +
          '<div class="mp-gtit">' + g.tit + (g.badge ? '<span class="mp-badge">' + g.badge + '</span>' : '') + '</div>' +
          '<div class="mp-gsub">' + g.sub + '</div></div></div>' +
          '<div class="mp-tiles">' + g.tiles.map(function (t, i) { return tileHtml(t, i, gi); }).join('') + '</div></section>' +
          (gi === GRUPOS.length - 1 ? '</div>' : '');
      }).join('') +
      '<button type="button" class="mp-now" id="mp-now"><span class="mini"><i></i><i></i><i></i><i></i></span>' +
        '<span><span class="nm">Nowcasting <i class="fa-solid fa-lock" style="font-size:11px;color:#94a3b8"></i></span><br>' +
        '<span class="ds">Cuatro monitores en tiempo real · computadoras y pantallas grandes · acceso restringido</span></span>' +
        '<i class="fa-solid fa-arrow-right ir"></i></button>' +
      '</div>';
    menu.appendChild(p);
    p.addEventListener('click', function (e) {
      var b = e.target.closest('.mp-tile');
      if (b && !b.classList.contains('off')) { var t = GRUPOS[+b.dataset.g].tiles[+b.dataset.i]; if (t.ir) t.ir(); }
    });
    document.getElementById('mp-now').addEventListener('click', function () { location.href = 'nowcasting.html'; });
    reloj(); setInterval(reloj, 15000);
    alertas(); setInterval(alertas, 5 * 60000);
  }

  function reloj() {
    var r = document.getElementById('mp-reloj'); if (!r) return;
    r.textContent = new Date().toLocaleString('es-AR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' });
  }
  async function alertas() {
    var c = document.getElementById('mp-alertas'); if (!c) return;
    try {
      var j = await (await fetch(BACK + '/api/alertas_rio', { cache: 'no-store' })).json();
      var a = Object.values(j.alertas || {}).filter(function (x) { return x && ['amarillo', 'naranja', 'rojo', 'bordo'].indexOf(x.estado) >= 0; });
      var peor = a.sort(function (x, y) { return ['amarillo', 'naranja', 'rojo', 'bordo'].indexOf(y.estado) - ['amarillo', 'naranja', 'rojo', 'bordo'].indexOf(x.estado); })[0];
      c.innerHTML = '<i class="fa-solid fa-water" style="color:' + (peor ? peor.color : '#34d399') + '"></i>Ríos: <b>' +
        (a.length ? a.length + ' en alerta' : 'todos normales') + '</b>';
      c.style.cursor = 'pointer';
      c.onclick = tocar("#vista-menu [onclick*=\"vista-cauces\"]");
    } catch (e) { c.innerHTML = '<i class="fa-solid fa-water" style="color:#64748b"></i>Ríos: <b>sin conexión</b>'; }
  }

  function iniciar() { encabezado(); armar(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
