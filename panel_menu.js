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
    '.mp-gtit{font:900 17px Inter,system-ui,sans-serif;color:#fff;text-transform:uppercase;letter-spacing:.06em;line-height:1.1}',
    '.mp-gsub{font:500 12.5px Inter,system-ui,sans-serif;color:#94a3b8}',
    '.mp-tiles{display:grid;gap:10px;grid-template-columns:1fr 1fr}',
    '@media(min-width:900px){.mp-g-clima .mp-tiles{grid-template-columns:1fr 1fr 1fr}}',
    '@media(max-width:380px){.mp-tiles{grid-template-columns:1fr}}',
    '@media(max-width:899px){.mp-tiles>.mp-tile:last-child:nth-child(odd){grid-column:1/-1;min-height:0}}',
    '@media(min-width:900px){.mp-col .mp-tiles>.mp-tile:last-child:nth-child(odd){grid-column:1/-1}}',
    '.mp-tile{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;text-align:center;padding:14px 12px;border-radius:16px;cursor:pointer;',
    'background:linear-gradient(160deg,rgba(30,41,59,.65),rgba(15,23,42,.65));border:1px solid rgba(148,163,184,.14);transition:transform .15s,border-color .15s,background .15s;min-height:118px;color:inherit;font:inherit;position:relative;overflow:hidden;transform-style:preserve-3d;will-change:transform}',
    '.mp-tile:hover{transform:translateY(-2px);border-color:var(--t);background:linear-gradient(160deg,rgba(30,41,59,.9),rgba(15,23,42,.9))}',
    '.mp-tile:active{transform:scale(.98)}',
    '.mp-tile .ic{position:relative;width:44px;height:44px;border-radius:14px;display:flex;align-items:center;justify-content:center;font-size:20px;color:var(--t);background:color-mix(in srgb,var(--t) 16%,transparent);border:1px solid color-mix(in srgb,var(--t) 35%,transparent)}',
    '.mp-tile .nm{display:block;font:800 18.5px Inter,system-ui,sans-serif;color:#fff;line-height:1.15;letter-spacing:-.01em}',
    '.mp-tile .tx{display:flex;flex-direction:column;align-items:center;gap:4px;width:100%}',
    '.mp-tile .bd{display:flex;justify-content:center;gap:4px;min-height:0}.mp-tile .bd:empty{display:none}.mp-tile .bd .mp-badge{margin-left:0}',
    '.mp-tile .ds{display:block;font:500 12px Inter,system-ui,sans-serif;color:#94a3b8;line-height:1.35;max-width:24ch}',
    '.mp-tile.off{cursor:default;opacity:.55}.mp-tile.off:hover{transform:none;border-color:rgba(148,163,184,.14)}',
    '.mp-badge{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:999px;font:700 9px Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;vertical-align:middle;background:rgba(251,191,36,.15);color:#fbbf24;border:1px solid rgba(251,191,36,.35)}',
    '.mp-badge.live{background:rgba(52,211,153,.12);color:#34d399;border-color:rgba(52,211,153,.35)}',
    '.mp-badge.lock{background:rgba(148,163,184,.12);color:#cbd5e1;border-color:rgba(148,163,184,.35)}.mp-badge.lock i{font-size:8px}',
    /* Nowcasting */
    '.mp-now{grid-column:1/-1;display:flex;align-items:center;gap:14px;padding:16px 18px;border-radius:22px;cursor:pointer;text-align:left;color:inherit;font:inherit;',
    'background:linear-gradient(110deg,rgba(8,47,73,.85),rgba(15,23,42,.85) 60%);border:1px solid rgba(34,211,238,.35);transition:border-color .15s,transform .15s}',
    '.mp-now:hover{border-color:#22d3ee;transform:translateY(-1px)}',
    '.mp-now .mini{display:grid;grid-template-columns:1fr 1fr;gap:3px;width:52px;height:40px;flex-shrink:0}',
    '.mp-now .mini i{border-radius:4px;background:rgba(34,211,238,.25);border:1px solid rgba(34,211,238,.5)}',
    '.mp-now .nm{font:900 17px Inter,sans-serif;color:#fff;text-transform:uppercase;letter-spacing:.05em}',
    '.mp-now .ds{font:500 13.5px Inter,sans-serif;color:#94a3b8}',
    '.mp-now .ir{margin-left:auto;color:#22d3ee;font-size:18px}',
/* ===== Movimiento 360 ===== */
    '@property --ang{syntax:"<angle>";initial-value:0deg;inherits:false}',
    /* borde orbital: un haz de luz recorre los 360° del contorno de cada grupo */
    '.mp-grupo{isolation:isolate}',
    '.mp-grupo::after{content:"";position:absolute;inset:0;border-radius:inherit;padding:1.5px;pointer-events:none;z-index:-1;',
    'background:conic-gradient(from var(--ang),transparent 0deg,var(--c) 40deg,transparent 90deg,transparent 360deg);',
    '-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;animation:mpOrbita 6s linear infinite}',
    '@keyframes mpOrbita{to{--ang:360deg}}',
    /* anillo que gira 360° alrededor de cada ícono */
    '.mp-tile .ic::after,.mp-gico::after{content:"";position:absolute;inset:-4px;border-radius:inherit;border:1.5px dashed color-mix(in srgb,var(--t,var(--c)) 70%,transparent);animation:mpGiraAnillo 9s linear infinite}',
    '.mp-gico{position:relative}',
    '.mp-tile:hover .ic::after{animation-duration:2.5s}',
    '@keyframes mpGiraAnillo{to{transform:rotate(360deg)}}',
    /* brillo que barre la tarjeta */
    '.mp-tile::before{content:"";position:absolute;top:0;bottom:0;left:-60%;width:45%;pointer-events:none;',
    'background:linear-gradient(100deg,transparent,rgba(255,255,255,.07),transparent);transform:skewX(-18deg);animation:mpBarrido 7s ease-in-out infinite;animation-delay:calc(var(--k,0) * .7s)}',
    '@keyframes mpBarrido{0%,70%{left:-60%}100%{left:130%}}',
    /* entrada: cada tarjeta llega girando sobre su eje */
    '.mp-anim .mp-tile,.mp-anim .mp-grupo,.mp-anim .mp-now{animation:mpEntra .7s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--k,0) * 70ms)}',
    '@keyframes mpEntra{from{opacity:0;transform:perspective(800px) rotateY(-70deg) translateX(-30px)}to{opacity:1;transform:none}}',
    '.mp-tile.off .ic::after{animation:none}',
    /* Nowcasting: los 4 monitores laten en secuencia */
    '.mp-now .mini i{animation:mpMon 2.4s infinite}',
    '.mp-now .mini i:nth-child(2){animation-delay:.6s}.mp-now .mini i:nth-child(3){animation-delay:1.8s}.mp-now .mini i:nth-child(4){animation-delay:1.2s}',
    '@keyframes mpMon{0%,100%{background:rgba(34,211,238,.18)}50%{background:rgba(34,211,238,.65)}}',
    '.mp-now .ir{animation:mpFlecha 1.6s ease-in-out infinite}',
    '@keyframes mpFlecha{50%{transform:translateX(5px)}}',
    /* Celular: cada grupo es un carrusel que se desliza solo (deslizable con el dedo) */
    '@media(max-width:899px){',
    '.mp-tiles{display:flex!important;overflow-x:auto;scroll-snap-type:x mandatory;gap:10px;padding:4px 2px 12px;margin:0 -2px;scrollbar-width:none;-webkit-overflow-scrolling:touch}',
    '.mp-tiles::-webkit-scrollbar{display:none}',
    '.mp-tiles>.mp-tile{flex:0 0 72%;scroll-snap-align:center;min-height:132px;grid-column:auto!important}',
    '.mp-puntos{display:flex;justify-content:center;gap:6px;margin-top:2px}',
    '.mp-puntos i{width:6px;height:6px;border-radius:99px;background:rgba(148,163,184,.35);transition:all .3s}',
    '.mp-puntos i.on{width:18px;background:var(--c)}',
    '}',
    '@media(min-width:900px){.mp-puntos{display:none}}',
    '@media (prefers-reduced-motion:reduce){.mp-grupo::after,.mp-tile::before,.mp-tile .ic::after,.mp-gico::after,.mp-now .mini i,.mp-now .ir{animation:none!important}.mp-anim *{animation:none!important}}'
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
    { id: 'mineria', c: '#f59e0b', ico: 'fa-helmet-safety', tit: 'Minería Inteligente', sub: 'Rayos, semáforos y satélite para operaciones mineras', badge: 'Nuevo',
      tiles: [
        { nm: 'Tablero Minero', ds: 'Semáforos, ventanas operativas y pronóstico por sitio', ico: 'fa-traffic-light', t: '#f59e0b', lock: true, ir: function () { location.href = 'mineria.html'; } },
        { nm: 'Rayos en Vivo', ds: 'Satélite GOES-19: alerta por distancia y regla de 30 min', ico: 'fa-bolt', t: '#facc15', lock: true, ir: function () { location.href = 'mineria.html#rayos'; } },
        { nm: 'Satélite y Ambiente', ds: 'Nieve, salmuera, vegas y cambios del terreno', ico: 'fa-earth-americas', t: '#fb923c', lock: true, ir: function () { location.href = 'mineria.html#satelite'; } }
      ] }
  ];

  var kTile = 0;
  function tileHtml(t, i, g) {
    return '<button type="button" class="mp-tile' + (t.off ? ' off' : '') + '" style="--k:' + (kTile++) + ';--t:' + t.t + '" data-g="' + g + '" data-i="' + i + '"' + (t.off ? ' aria-disabled="true"' : '') + '>' +
      '<span class="ic"><i class="fa-solid ' + t.ico + '"></i></span>' +
      '<span class="tx"><span class="nm">' + t.nm + '</span>' +
      '<span class="bd">' + (t.live ? '<span class="mp-badge live">en vivo</span>' : '') + (t.off ? '<span class="mp-badge">pronto</span>' : '') +
      (t.lock ? '<span class="mp-badge lock"><i class="fa-solid fa-lock"></i> acceso</span>' : '') + (t.nuevo ? '<span class="mp-badge live">nuevo</span>' : '') + '</span>' +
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
          '<div class="mp-tiles">' + g.tiles.map(function (t, i) { return tileHtml(t, i, gi); }).join('') + '</div>' +
          '<div class="mp-puntos">' + g.tiles.map(function (t, i) { return '<i' + (i ? '' : ' class="on"') + '></i>'; }).join('') + '</div></section>' +
          (gi === GRUPOS.length - 1 ? '</div>' : '');
      }).join('') +
      '<button type="button" class="mp-now" id="mp-now"><span class="mini"><i></i><i></i><i></i><i></i></span>' +
        '<span><span class="nm">Nowcasting <i class="fa-solid fa-lock" style="font-size:11px;color:#94a3b8"></i></span><br>' +
        '<span class="ds">Cuatro monitores en tiempo real · computadoras y pantallas grandes · acceso restringido</span></span>' +
        '<i class="fa-solid fa-arrow-right ir"></i></button>' +
      '</div>';
    p.classList.add('mp-anim');
    [].forEach.call(p.querySelectorAll('.mp-grupo,.mp-now'), function (el, i) { el.style.setProperty('--k', i); });
    menu.appendChild(p);
    setTimeout(function () { p.classList.remove('mp-anim'); }, 2500);
    carruseles(p); inclinacion(p);
    p.addEventListener('click', function (e) {
      var b = e.target.closest('.mp-tile');
      if (b && !b.classList.contains('off')) { var t = GRUPOS[+b.dataset.g].tiles[+b.dataset.i]; if (t.ir) t.ir(); }
    });
    document.getElementById('mp-now').addEventListener('click', function () { location.href = 'nowcasting.html'; });
    reloj(); setInterval(reloj, 15000);
    alertas(); setInterval(alertas, 5 * 60000);
  }

  // Celular: carrusel que avanza solo cada 3,5 s; se detiene unos segundos si el usuario lo toca.
  function carruseles(p) {
    var cel = window.matchMedia('(max-width:899px)'), quieto = window.matchMedia('(prefers-reduced-motion:reduce)').matches;
    [].forEach.call(p.querySelectorAll('.mp-grupo'), function (g, gi) {
      var fila = g.querySelector('.mp-tiles'), puntos = g.querySelectorAll('.mp-puntos i'), pausa = 0;
      var actual = function () {
        var c = fila.scrollLeft + fila.clientWidth / 2, mejor = 0, d = 1e9;
        [].forEach.call(fila.children, function (t, i) { var x = t.offsetLeft + t.offsetWidth / 2 - fila.offsetLeft; if (Math.abs(x - c) < d) { d = Math.abs(x - c); mejor = i; } });
        return mejor;
      };
      fila.addEventListener('scroll', function () { var k = actual(); [].forEach.call(puntos, function (pt, i) { pt.classList.toggle('on', i === k); }); }, { passive: true });
      ['touchstart', 'pointerdown', 'wheel'].forEach(function (ev) { fila.addEventListener(ev, function () { pausa = Date.now() + 8000; }, { passive: true }); });
      if (quieto) return;
      setTimeout(function () {
        setInterval(function () {
          if (!cel.matches || Date.now() < pausa || document.hidden || !g.offsetParent) return;
          var n = fila.children.length, k = (actual() + 1) % n, t = fila.children[k];
          fila.scrollTo({ left: t.offsetLeft - fila.offsetLeft - (fila.clientWidth - t.offsetWidth) / 2, behavior: 'smooth' });
        }, 3500);
      }, 1200 + gi * 900);
    });
  }
  // Computadora: la tarjeta se inclina en 3D siguiendo el mouse
  function inclinacion(p) {
    if (!window.matchMedia('(hover:hover) and (pointer:fine)').matches) return;
    [].forEach.call(p.querySelectorAll('.mp-tile:not(.off),.mp-now'), function (t) {
      t.addEventListener('mousemove', function (e) {
        var r = t.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
        t.style.transform = 'perspective(700px) rotateY(' + (x * 14) + 'deg) rotateX(' + (-y * 14) + 'deg) translateY(-3px)';
      });
      t.addEventListener('mouseleave', function () { t.style.transform = ''; });
    });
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
