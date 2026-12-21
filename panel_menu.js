/* Terminal central: 4 categorías (Tiempo y Clima, Agro, Minería, Nowcasting) que despliegan sus módulos, monitor con la estación más cercana, encabezado animado MetricPoint ⇄ Clivanta360,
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
    '.mp-anim .mp-cat,.mp-anim .mp-tile,.mp-anim .mp-grupo,.mp-anim .mp-now{animation:mpEntra .7s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--k,0) * 70ms)}',
    '@keyframes mpEntra{from{opacity:0;transform:perspective(800px) rotateY(-70deg) translateX(-30px)}to{opacity:1;transform:none}}',
    '.mp-tile.off .ic::after{animation:none}',
    /* Nowcasting: los 4 monitores laten en secuencia */
    '.mp-now .mini i{animation:mpMon 2.4s infinite}',
    '.mp-now .mini i:nth-child(2){animation-delay:.6s}.mp-now .mini i:nth-child(3){animation-delay:1.8s}.mp-now .mini i:nth-child(4){animation-delay:1.2s}',
    '@keyframes mpMon{0%,100%{background:rgba(34,211,238,.18)}50%{background:rgba(34,211,238,.65)}}',
    '.mp-now .ir{animation:mpFlecha 1.6s ease-in-out infinite}',
    '@keyframes mpFlecha{50%{transform:translateX(5px)}}',
    /* ===== Terminal central: 4 categorías que despliegan sus módulos ===== */
    '.mp-cats{display:grid;gap:12px;grid-template-columns:repeat(2,1fr)}',
    '@media(min-width:900px){.mp-cats{grid-template-columns:repeat(4,1fr);gap:14px}}',
    '.mp-cat{position:relative;isolation:isolate;overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;text-align:center;padding:18px 12px 16px;min-height:168px;border-radius:22px;cursor:pointer;color:inherit;font:inherit;',
    'background:radial-gradient(120% 90% at 50% 0%,color-mix(in srgb,var(--c) 16%,transparent),rgba(10,17,30,.82) 70%);border:1px solid rgba(148,163,184,.16);backdrop-filter:blur(10px);transition:transform .2s,border-color .2s,box-shadow .2s}',
    '.mp-cat::before{content:"";position:absolute;inset:0 0 auto 0;height:3px;background:var(--c)}',
    '.mp-cat::after{content:"";position:absolute;inset:0;border-radius:inherit;padding:1.5px;pointer-events:none;z-index:-1;background:conic-gradient(from var(--ang),transparent 0deg,var(--c) 40deg,transparent 90deg,transparent 360deg);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;animation:mpOrbita 6s linear infinite}',
    '.mp-cat:hover{transform:translateY(-3px);border-color:var(--c)}',
    '.mp-cat.abierta{border-color:var(--c);box-shadow:0 0 0 1px var(--c) inset,0 14px 40px -16px var(--c)}',
    '.mp-cat .ci{position:relative;width:58px;height:58px;border-radius:18px;display:flex;align-items:center;justify-content:center;font-size:26px;color:var(--c);background:color-mix(in srgb,var(--c) 18%,transparent);border:1px solid color-mix(in srgb,var(--c) 40%,transparent)}',
    '.mp-cat .ci::after{content:"";position:absolute;inset:-6px;border-radius:22px;border:1.5px dashed color-mix(in srgb,var(--c) 70%,transparent);animation:mpGiraAnillo 9s linear infinite}',
    '.mp-cat:hover .ci::after,.mp-cat.abierta .ci::after{animation-duration:2.5s}',
    '.mp-cat .ct{font:900 16px/1.15 Inter,system-ui,sans-serif;color:#fff;text-transform:uppercase;letter-spacing:.05em}',
    '.mp-cat .cs{font:500 12px/1.35 Inter,system-ui,sans-serif;color:#94a3b8;max-width:26ch}',
    '.mp-cat .cn{display:inline-flex;align-items:center;gap:6px;font:700 10.5px Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--c)}',
    '.mp-cat .cn i{transition:transform .3s}.mp-cat.abierta .cn i{transform:rotate(180deg)}',
    '.mp-cat .cb{position:absolute;top:10px;right:10px}',
    '@media(max-width:520px){.mp-cat{min-height:150px;padding:14px 8px}.mp-cat .ct{font-size:13.5px}.mp-cat .cs{font-size:11px}.mp-cat .ci{width:48px;height:48px;font-size:21px}}',
    '.mp-det{margin-top:14px;border-radius:22px;padding:14px;background:rgba(10,17,30,.78);border:1px solid color-mix(in srgb,var(--c) 45%,transparent);position:relative;overflow:hidden;backdrop-filter:blur(10px);animation:mpAbre .45s cubic-bezier(.2,.8,.2,1) both}',
    '.mp-det::before{content:"";position:absolute;inset:0 0 auto 0;height:3px;background:var(--c)}',
    '@keyframes mpAbre{from{opacity:0;transform:perspective(900px) rotateX(-14deg) translateY(-10px)}to{opacity:1;transform:none}}',
    '.mp-det .mp-tiles{grid-template-columns:repeat(2,1fr)}',
    '@media(min-width:900px){.mp-det .mp-tiles{grid-template-columns:repeat(3,1fr)}}',
    '.mp-det .mp-tile{animation:mpEntra .6s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--k,0) * 70ms)}',
    '.mp-det .mp-tiles>.mp-tile:last-child:nth-child(odd){grid-column:auto}',
    '@media(max-width:899px){.mp-det .mp-tiles>.mp-tile:last-child:nth-child(odd){grid-column:1/-1}}',
    '.mp-cerrar{margin-left:auto;background:transparent;border:1px solid rgba(148,163,184,.25);color:#94a3b8;border-radius:10px;padding:5px 9px;cursor:pointer;font:600 11px Inter,sans-serif}',
    '.mp-cerrar:hover{color:#fff;border-color:var(--c)}',
    /* monitor central: estación más cercana */
    '.mp-mon{display:grid;gap:10px;grid-template-columns:1fr;margin-bottom:14px}',
    '@media(min-width:700px){.mp-mon{grid-template-columns:1.4fr 1fr}}',
    '.mp-est{border-radius:20px;padding:12px 14px;background:linear-gradient(120deg,rgba(6,78,59,.55),rgba(10,17,30,.85) 65%);border:1px solid rgba(52,211,153,.3);display:flex;gap:14px;align-items:center;flex-wrap:wrap}',
    '.mp-est .tv{font:900 40px/1 Inter,system-ui,sans-serif;color:#fff;letter-spacing:-.03em}',
    '.mp-est .tv small{font-size:18px;color:#94a3b8;font-weight:700}',
    '.mp-est .en{font:800 12px Inter,sans-serif;color:#6ee7b7;text-transform:uppercase;letter-spacing:.06em}',
    '.mp-est .ed{font:500 11px Inter,sans-serif;color:#94a3b8}',
    '.mp-est .vs{display:grid;grid-template-columns:repeat(3,auto);gap:4px 14px;margin-left:auto;font:600 12px Inter,sans-serif;color:#cbd5e1}',
    '.mp-est .vs b{font-family:"JetBrains Mono",ui-monospace,monospace;color:#fff;font-size:13px}',
    '.mp-est .vs span{display:flex;flex-direction:column;align-items:flex-start}',
    '.mp-est .vs em{font-style:normal;font-size:10px;color:#94a3b8;text-transform:uppercase;letter-spacing:.06em}',
    '.mp-est .ub{background:transparent;border:1px solid rgba(110,231,183,.4);color:#6ee7b7;border-radius:9px;padding:3px 8px;font:700 10.5px Inter,sans-serif;cursor:pointer}',
    '.mp-chips{display:flex;flex-direction:column;gap:8px;justify-content:center}',
    '.mp-chips .mp-chip{justify-content:flex-start}',
    /* ===== Menú en rectángulos apilados + submenú que reemplaza la pantalla ===== */
    '.mp-cats{display:flex!important;flex-direction:column;gap:10px;max-width:820px;margin:0 auto}',
    '.mp-cat{flex-direction:row!important;justify-content:flex-start!important;text-align:left!important;gap:14px!important;min-height:0!important;padding:14px 16px!important;border-radius:18px!important;',
    'background:linear-gradient(90deg,color-mix(in srgb,var(--c) 14%,rgba(10,17,30,.85)),rgba(10,17,30,.82) 55%)!important}',
    '.mp-cat::before{inset:0 auto 0 0!important;width:4px!important;height:auto!important}',
    '.mp-cat .ci{width:48px!important;height:48px!important;font-size:21px!important;flex-shrink:0;border-radius:15px!important}',
    '.mp-cat .ci::after{inset:-5px!important;border-radius:19px!important}',
    '.mp-cat .cx{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1}',
    '.mp-cat .ct{font-size:15px!important;display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
    '.mp-cat .cs{font-size:12px!important;max-width:none!important}',
    '.mp-cat .cn{flex-direction:column;gap:2px!important;flex-shrink:0;font-size:10px!important;text-align:center}',
    '.mp-cat .cn i{font-size:15px}',
    '.mp-cat:hover .cn i{transform:translateX(3px)}',
    /* Nowcasting destacado: pantalla de vigilancia con barrido de radar */
    '.mp-hero{position:relative;isolation:isolate;overflow:hidden;display:flex;align-items:center;gap:16px;width:100%;max-width:820px;margin:0 auto 4px;padding:18px 18px;border-radius:24px;cursor:pointer;color:inherit;font:inherit;text-align:left;',
    'background:radial-gradient(140% 120% at 0% 0%,rgba(14,165,233,.35),transparent 55%),linear-gradient(120deg,#062236,#0b1730 60%,#111a3a);border:1px solid rgba(56,189,248,.55);',
    'box-shadow:0 0 0 1px rgba(56,189,248,.15) inset,0 18px 50px -18px rgba(56,189,248,.65);transition:transform .2s,box-shadow .2s}',
    '.mp-hero:hover{transform:translateY(-2px);box-shadow:0 0 0 1px rgba(56,189,248,.35) inset,0 22px 60px -16px rgba(56,189,248,.85)}',
    '.mp-hero::before{content:"";position:absolute;inset:0;z-index:-1;opacity:.18;background-image:linear-gradient(rgba(56,189,248,.5) 1px,transparent 1px),linear-gradient(90deg,rgba(56,189,248,.5) 1px,transparent 1px);background-size:22px 22px}',
    '.mp-hero .rd{position:relative;flex-shrink:0;width:74px;height:74px;border-radius:50%;border:1.5px solid rgba(56,189,248,.7);',
    'background:radial-gradient(circle,transparent 30%,rgba(56,189,248,.25) 31%,transparent 33%,transparent 62%,rgba(56,189,248,.25) 63%,transparent 65%),#04131f;overflow:hidden}',
    '.mp-hero .rd::before{content:"";position:absolute;inset:0;border-radius:50%;background:conic-gradient(from 0deg,rgba(56,189,248,.75),rgba(56,189,248,0) 70deg,transparent 360deg);animation:mpBarre 3s linear infinite}',
    '.mp-hero .rd i{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:24px;color:#e0f2fe;text-shadow:0 0 10px #38bdf8}',
    '.mp-hero .rd b{position:absolute;width:7px;height:7px;border-radius:50%;background:#facc15;box-shadow:0 0 8px #facc15;animation:mpEco 3s infinite}',
    '.mp-hero .rd b:nth-of-type(1){top:18px;left:46px}.mp-hero .rd b:nth-of-type(2){top:48px;left:20px;animation-delay:1.4s;background:#f97316;box-shadow:0 0 8px #f97316}',
    '@keyframes mpBarre{to{transform:rotate(360deg)}}',
    '@keyframes mpEco{0%,100%{opacity:.15}20%{opacity:1}}',
    '.mp-hero .hx{display:flex;flex-direction:column;gap:5px;min-width:0;flex:1}',
    '.mp-hero .hk{display:inline-flex;align-items:center;gap:6px;align-self:flex-start;padding:2px 9px;border-radius:999px;font:800 9.5px Inter,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#fecaca;background:rgba(239,68,68,.18);border:1px solid rgba(239,68,68,.45)}',
    '.mp-hero .hk::before{content:"";width:7px;height:7px;border-radius:50%;background:#ef4444;animation:mpLatR 1.4s infinite}',
    '@keyframes mpLatR{0%{box-shadow:0 0 0 0 rgba(239,68,68,.8)}70%{box-shadow:0 0 0 7px rgba(239,68,68,0)}100%{box-shadow:0 0 0 0 rgba(239,68,68,0)}}',
    '.mp-hero .ht{font:900 21px/1.05 Inter,system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;background:linear-gradient(90deg,#e0f2fe,#38bdf8);-webkit-background-clip:text;background-clip:text;color:transparent}',
    '.mp-hero .hs{font:500 12.5px/1.35 Inter,sans-serif;color:#bae6fd}',
    '.mp-hero .ha{flex-shrink:0;width:38px;height:38px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#38bdf8;color:#04131f;font-size:16px;animation:mpFlecha 1.6s ease-in-out infinite}',
    '@media(max-width:420px){.mp-hero{gap:12px;padding:15px 14px}.mp-hero .rd{width:60px;height:60px}.mp-hero .ht{font-size:18px}.mp-hero .ha{width:32px;height:32px;font-size:14px}}',
    '.mp-sep{max-width:820px;margin:6px auto 0;font:800 10.5px Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#64748b}',
    /* submenú (reemplaza las categorías; arriba sigue el monitor) */
    '#mp-panel.en-sub .mp-inicio{display:none}',
    '.mp-volver{display:inline-flex;align-items:center;gap:8px;margin:0 0 12px;padding:8px 14px;border-radius:12px;cursor:pointer;background:rgba(15,23,42,.8);border:1px solid color-mix(in srgb,var(--c) 50%,transparent);color:#e2e8f0;font:700 12.5px Inter,sans-serif}',
    '.mp-volver:hover{border-color:var(--c);color:#fff}.mp-volver i{color:var(--c)}',
    '.mp-det{margin-top:0!important;animation:mpEntraSub .4s cubic-bezier(.2,.8,.2,1) both!important}',
    '@keyframes mpEntraSub{from{opacity:0;transform:translateX(40px)}to{opacity:1;transform:none}}',
    '.mp-inicio{animation:mpVuelve .35s cubic-bezier(.2,.8,.2,1) both}',
    '@keyframes mpVuelve{from{opacity:0;transform:translateX(-30px)}to{opacity:1;transform:none}}',
    /* ---------- Submenú en carrusel deslizable (tarjetas altas, arrastrables, con avance automático) ---------- */
    '.mp-carr{position:relative;margin:4px -14px 0}',
    '.mp-pista{display:flex;gap:16px;overflow-x:auto;scroll-snap-type:x mandatory;scroll-behavior:smooth;padding:14px calc(50% - 140px) 18px;scrollbar-width:none;cursor:grab;-webkit-overflow-scrolling:touch}',
    '.mp-pista::-webkit-scrollbar{display:none}.mp-pista.arrastra{cursor:grabbing;scroll-snap-type:none;scroll-behavior:auto}',
    '.mp-card{--t:#22d3ee;position:relative;isolation:isolate;flex:0 0 280px;height:250px;scroll-snap-align:center;border-radius:24px;overflow:hidden;cursor:pointer;text-align:left;color:#fff;border:0;padding:0;font:inherit;',
    'background:radial-gradient(120% 90% at 100% 0%,color-mix(in srgb,var(--t) 55%,transparent),transparent 60%),linear-gradient(160deg,color-mix(in srgb,var(--t) 22%,#0b1220),#070b14 75%);',
    'box-shadow:0 30px 60px -34px color-mix(in srgb,var(--t) 80%,#000),0 0 0 1px rgba(255,255,255,.06) inset;transform:scale(.88);opacity:.55;transition:transform .5s cubic-bezier(.2,.8,.2,1),opacity .5s,box-shadow .5s}',
    '.mp-card.act{transform:scale(1);opacity:1;box-shadow:0 40px 80px -30px color-mix(in srgb,var(--t) 90%,#000),0 0 0 1px color-mix(in srgb,var(--t) 55%,transparent) inset}',
    '.mp-card .marca{position:absolute;right:-20px;bottom:-24px;font-size:140px;line-height:1;color:var(--t);opacity:.13;z-index:-1;transition:transform .8s cubic-bezier(.2,.8,.2,1)}',
    '.mp-card.act .marca{transform:rotate(-10deg) scale(1.08);opacity:.2}',
    '.mp-card .in{position:absolute;inset:0;display:flex;flex-direction:column;padding:18px 20px 16px}',
    '.mp-card .ico{width:42px;height:42px;border-radius:14px;display:flex;align-items:center;justify-content:center;font-size:19px;color:var(--t);background:color-mix(in srgb,var(--t) 18%,rgba(0,0,0,.3));border:1px solid color-mix(in srgb,var(--t) 45%,transparent);backdrop-filter:blur(6px)}',
    '.mp-card .num{position:absolute;top:18px;right:20px;font:700 11px "JetBrains Mono",monospace;color:rgba(255,255,255,.45)}',
    '.mp-card .bd{display:flex;gap:5px;margin-top:10px;min-height:18px}.mp-card .bd .mp-badge{margin:0}',
    '.mp-card .nm{font:900 22px/1.05 Inter,system-ui,sans-serif;letter-spacing:-.02em;margin-top:6px}',
    '.mp-card .ds{font:500 12.5px/1.4 Inter,sans-serif;color:#cbd5e1;margin-top:6px;max-width:26ch}',
    '.mp-card .ideal{margin-top:auto;padding-right:52px;font:600 10.5px Inter,sans-serif;color:#94a3b8;letter-spacing:.04em}',
    '.mp-card .ideal b{display:block;font:800 9.5px Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:var(--t);margin-bottom:3px}',
    '.mp-card .ir{position:absolute;right:16px;bottom:16px;width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--t);color:#05080f;font-size:16px;transform:scale(.7);opacity:0;transition:all .4s cubic-bezier(.2,.8,.2,1)}',
    '.mp-card.act .ir{transform:scale(1);opacity:1}.mp-card.act:hover .ir{transform:translateX(4px)}',
    '.mp-card.off{filter:grayscale(.8);cursor:default}',
    '.mp-nav{display:contents}',
    '.mp-nav button.fl{position:absolute;top:calc(50% - 8px);transform:translateY(-50%);z-index:3;width:36px;height:64px;border-radius:14px;border:0;cursor:pointer;font-size:15px;color:#e2e8f0;',
    'background:linear-gradient(90deg,rgba(5,8,15,.55),rgba(5,8,15,0));opacity:.28;transition:opacity .3s,color .3s,transform .3s}',
    '.mp-nav button.fl[data-d="-1"]{left:6px}.mp-nav button.fl[data-d="1"]{right:6px;background:linear-gradient(270deg,rgba(5,8,15,.55),rgba(5,8,15,0))}',
    '.mp-carr:hover .mp-nav button.fl{opacity:.75}.mp-nav button.fl:hover{opacity:1!important;color:var(--c)}',
    '.mp-nav button.fl[data-d="-1"]:hover{transform:translate(-3px,-50%)}.mp-nav button.fl[data-d="1"]:hover{transform:translate(3px,-50%)}',
    '.mp-puntos{display:none!important}',
    '@media(max-width:520px){.mp-puntos{display:flex!important;justify-content:center;gap:6px;align-items:center;margin-top:2px}}',
    '.mp-puntos button{width:8px;height:8px;border-radius:999px;border:0;padding:0;background:rgba(148,163,184,.35);cursor:pointer;transition:all .35s;position:relative;overflow:hidden}',
    '.mp-puntos button.on{width:34px;background:rgba(148,163,184,.25)}',
    '.mp-puntos button.on::after{content:"";position:absolute;inset:0;background:var(--c);transform-origin:left;animation:mpAvance var(--dur,5s) linear forwards}',
    '.mp-carr.pausa .mp-puntos button.on::after{animation-play-state:paused}',
    '@keyframes mpAvance{from{transform:scaleX(0)}to{transform:scaleX(1)}}',
    '@media(max-width:520px){.mp-carr{margin:4px -8px 0}.mp-pista{padding:12px 12% 16px;gap:10px}.mp-card{flex-basis:76%;height:232px}.mp-card .in{padding:16px 18px 14px}.mp-card .nm{font-size:20px}.mp-nav button.fl{display:none}}',
    '@media (prefers-reduced-motion:reduce){.mp-card,.mp-card .marca,.mp-puntos button.on::after{transition:none!important;animation:none!important}}',
    '@media (prefers-reduced-motion:reduce){.mp-cat::after,.mp-cat .ci::after,.mp-det,.mp-det .mp-tile,.mp-grupo::after,.mp-tile::before,.mp-tile .ic::after,.mp-gico::after,.mp-now .mini i,.mp-now .ir,.mp-hero .rd::before,.mp-hero .rd b,.mp-hero .ha,.mp-hero .hk::before,.mp-inicio{animation:none!important}.mp-anim *{animation:none!important}}'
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
    { id: 'clima', c: '#22d3ee', ico: 'fa-cloud-bolt', tit: 'Tiempo y Clima Inteligente', sub: 'Monitoreo, radar, ríos y pronóstico en tiempo real',
      tiles: [
        { nm: 'Tiempo Real', ideal: 'Productores, municipios y escuelas', ds: 'Estaciones, máx/mín, lluvia y ranking', ico: 'fa-satellite-dish', t: '#34d399', live: true, ir: tocar("#vista-menu [onclick*=\"vista-telemetria\"]") },
        { nm: 'Imagen Radar', ideal: 'Seguir tormentas en curso', ds: 'Radares, satélite, rayos y celdas de tormenta', ico: 'fa-satellite', t: '#38bdf8', live: true, ir: tocar("#vista-menu [onclick*=\"vista-radar\"]") },
        { nm: 'Cauces de Ríos', ideal: 'Defensa civil y crecidas', ds: 'Niveles, umbrales y alertas', ico: 'fa-water', t: '#60a5fa', live: true, ir: tocar("#vista-menu [onclick*=\"vista-cauces\"]") },
        { nm: 'Radar 3D', ideal: 'Analizar granizo y topes', ds: 'Estructura de tormentas sobre el relieve', ico: 'fa-mountain-sun', t: '#a78bfa', ir: function () { location.href = 'radar3d.html'; } },
        { nm: 'Pronóstico Inteligente', ideal: 'Planificar la semana en tu campo', ds: 'Alertas y monitor con tus estaciones', ico: 'fa-cloud-sun-rain', t: '#fbbf24',
          ir: tocar(function () { return document.getElementById('pronLiveCard') || document.getElementById('pronLiveFlot'); }) },
        { nm: 'Informes Técnicos', ideal: 'Seguros, siniestros y respaldo oficial', ds: 'Informe agrometeorológico diario 6 h, verificable y firmado', ico: 'fa-file-signature', t: '#22d3ee', lock: true, ir: function () { location.href = 'informes.html'; } }
      ] },
    { id: 'agro', c: '#84cc16', ico: 'fa-seedling', tit: 'Agro Inteligente', sub: 'Decisiones de campo con datos',
      tiles: [
        { nm: 'Riego Inteligente', ideal: 'Decidir cuándo y cuánto regar', ds: 'Balance hídrico y decisión de riego', ico: 'fa-droplet', t: '#0ea5e9',
          ir: tocar(function () { return document.getElementById('riegoLiveCard') || document.getElementById('riegoLiveFlot'); }) },
        { nm: 'Aplicación Precisa', ideal: 'Pulverizar en la ventana justa', ds: 'Ventanas para pre-emergentes según clima y malezas', ico: 'fa-spray-can-sparkles', t: '#a3e635', lock: true, ir: function () { location.href = 'aplicacion.html'; } },
        { nm: 'Meteorología Aérea', ideal: 'Aeroaplicadores y drones', ds: 'Meteorología para aplicación aérea · Meteorología para drones', ico: 'fa-plane', t: '#84cc16', lock: true, nuevo: true, ir: function () { location.href = 'aereo.html'; } }
      ] },
    { id: 'mineria', c: '#f59e0b', ico: 'fa-helmet-safety', tit: 'Minería Inteligente', sub: 'Rayos, semáforos y satélite para operaciones mineras',
      tiles: [
        { nm: 'Tablero Minero', ideal: 'Jefes de turno y seguridad', ds: 'Semáforos, ventanas operativas y pronóstico por sitio', ico: 'fa-traffic-light', t: '#f59e0b', lock: true, ir: function () { location.href = 'mineria.html'; } },
        { nm: 'Rayos en Vivo', ideal: 'Suspender tareas a cielo abierto', ds: 'Satélite GOES-19: alerta por distancia y regla de 30 min', ico: 'fa-bolt', t: '#facc15', lock: true, ir: function () { location.href = 'mineria.html#rayos'; } },
        { nm: 'Satélite y Ambiente', ideal: 'Monitoreo ambiental del sitio', ds: 'Nieve, salmuera, vegas, turbidez y SO₂', ico: 'fa-earth-americas', t: '#fb923c', lock: true, ir: function () { location.href = 'mineria.html#satelite'; } }
      ] },
    { id: 'now', c: '#38bdf8', ico: 'fa-display', tit: 'Nowcasting', sub: 'Vigilancia de tormentas minuto a minuto',
      tiles: [
        { nm: 'Cuatro Monitores', ideal: 'Salas de situación', ds: 'Radar, satélite, estaciones y ríos a la vez · pantallas grandes', ico: 'fa-table-cells-large', t: '#22d3ee', lock: true, ir: function () { location.href = 'nowcasting.html'; } },
        { nm: 'Cuencas Alta y Media', ideal: 'Anticipar crecidas aguas abajo', ds: 'Sensores simulados de ríos de Tucumán · en prueba', ico: 'fa-water', t: '#38bdf8', lock: true, nuevo: true, ir: function () { location.href = 'cuencas.html'; } },
        { nm: 'Rayos NOA', ideal: 'Ver la actividad eléctrica regional', ds: 'Tucumán, Salta y Catamarca en vivo sobre el radar', ico: 'fa-bolt-lightning', t: '#facc15', live: true, ir: tocar("#vista-menu [onclick*=\"vista-radar\"]") }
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

  function cardHtml(t, i, g, n) {
    var bd = (t.live ? '<span class="mp-badge live">en vivo</span>' : '') + (t.off ? '<span class="mp-badge">pronto</span>' : '') +
      (t.lock ? '<span class="mp-badge lock"><i class="fa-solid fa-lock"></i> acceso</span>' : '') + (t.nuevo ? '<span class="mp-badge live">nuevo</span>' : '');
    return '<button type="button" class="mp-card' + (t.off ? ' off' : '') + '" style="--t:' + t.t + '" data-g="' + g + '" data-i="' + i + '">' +
      '<i class="marca fa-solid ' + t.ico + '"></i><span class="in">' +
      '<span class="ico"><i class="fa-solid ' + t.ico + '"></i></span><span class="num">' + String(i + 1).padStart(2, '0') + ' / ' + String(n).padStart(2, '0') + '</span>' +
      '<span class="bd">' + bd + '</span><span class="nm">' + t.nm + '</span><span class="ds">' + t.ds + '</span>' +
      (t.ideal ? '<span class="ideal"><b>Ideal para</b>' + t.ideal + '</span>' : '') +
      '</span><span class="ir"><i class="fa-solid fa-arrow-right"></i></span></button>';
  }

  // Carrusel: avanza solo cada 5 s. Arrastre, dedo, flechas, puntos o teclado lo mueven a mano y pausan el avance unos segundos.
  function carrusel(raiz) {
    var pista = raiz.querySelector('.mp-pista'), cards = [].slice.call(pista.children), puntos = [].slice.call(raiz.querySelectorAll('.mp-puntos button'));
    var act = 0, timer = null, DUR = 1000, pausado = false;   // cambia de tarjeta cada 1 s
    function centro(i) { var c = cards[i]; pista.scrollTo({ left: c.offsetLeft - (pista.clientWidth - c.offsetWidth) / 2, behavior: 'smooth' }); }
    function marcar(i) {
      if (i === act && cards[i].classList.contains('act')) return;
      act = i; cards.forEach(function (c, k) { c.classList.toggle('act', k === i); });
      puntos.forEach(function (p, k) { p.classList.remove('on'); if (k === i) { void p.offsetWidth; p.classList.add('on'); } });
    }
    function ir(i) { i = (i + cards.length) % cards.length; marcar(i); centro(i); reiniciar(); }
    function reiniciar() { clearTimeout(timer); if (!pausado && cards.length > 1) timer = setTimeout(function () { ir(act + 1); }, DUR); }
    raiz.style.setProperty('--dur', DUR + 'ms');
    var t0 = null;
    pista.addEventListener('scroll', function () {
      clearTimeout(t0); t0 = setTimeout(function () {
        var m = pista.scrollLeft + pista.clientWidth / 2, mejor = 0, d = 1e9;
        cards.forEach(function (c, k) { var x = Math.abs(c.offsetLeft + c.offsetWidth / 2 - m); if (x < d) { d = x; mejor = k; } });
        if (mejor !== act) { marcar(mejor); reiniciar(); }
      }, 80);
    }, { passive: true });
    // arrastre con mouse
    var arr = null;
    pista.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse') return; arr = { x: e.clientX, s: pista.scrollLeft, mov: false }; });
    window.addEventListener('pointermove', function (e) {
      if (!arr) return; var dx = e.clientX - arr.x;
      if (Math.abs(dx) > 5) { arr.mov = true; pista.classList.add('arrastra'); }
      if (arr.mov) pista.scrollLeft = arr.s - dx;
    });
    window.addEventListener('pointerup', function () {
      if (!arr) return; var mov = arr.mov; arr = null; pista.classList.remove('arrastra');
      if (mov) { pista.dataset.recien = '1'; setTimeout(function () { delete pista.dataset.recien; }, 60); setTimeout(function () { centro(act); }, 120); }
    });
    pista.addEventListener('click', function (e) {
      var c = e.target.closest('.mp-card'); if (!c) return;
      if (pista.dataset.recien) { e.stopPropagation(); return; }
      var k = cards.indexOf(c);
      if (k !== act) { e.stopPropagation(); ir(k); }        // la primera vez centra la tarjeta; la segunda la abre
    }, true);
    raiz.querySelector('[data-d="-1"]').onclick = function () { ir(act - 1); };
    raiz.querySelector('[data-d="1"]').onclick = function () { ir(act + 1); };
    puntos.forEach(function (p, k) { p.onclick = function () { ir(k); }; });
    raiz.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') { ir(act + 1); e.preventDefault(); } if (e.key === 'ArrowLeft') { ir(act - 1); e.preventDefault(); } });
    // Cuando el usuario toca, arrastra, usa flechas o puntos: pausa 7 s y después sigue solo desde donde quedó.
    var tPausa = null, ESPERA = 7000;
    function pausaBreve() {
      pausado = true; raiz.classList.add('pausa'); clearTimeout(timer); clearTimeout(tPausa);
      tPausa = setTimeout(function () { pausado = false; raiz.classList.remove('pausa'); marcarDeNuevo(); reiniciar(); }, ESPERA);
    }
    function marcarDeNuevo() { var p = puntos[act]; if (p) { p.classList.remove('on'); void p.offsetWidth; p.classList.add('on'); } }
    ['pointerdown', 'wheel', 'keydown'].forEach(function (ev) { raiz.addEventListener(ev, pausaBreve, { passive: true }); });
    pista.addEventListener('touchstart', pausaBreve, { passive: true });
    // Si la pestaña queda en segundo plano, no avanza; al volver sigue.
    document.addEventListener('visibilitychange', function () { if (document.hidden) clearTimeout(timer); else if (!pausado) reiniciar(); });
    marcar(0); requestAnimationFrame(function () { pista.scrollLeft = cards[0].offsetLeft - (pista.clientWidth - cards[0].offsetWidth) / 2; });
    reiniciar();
    var obs = new MutationObserver(function () { if (!document.body.contains(raiz)) { clearTimeout(timer); clearTimeout(tPausa); obs.disconnect(); } });
    obs.observe(document.body, { childList: true, subtree: true });
  }

  function armar() {
    var menu = document.getElementById('vista-menu');
    if (!menu || document.getElementById('mp-panel')) return;
    var p = document.createElement('div');
    p.id = 'mp-panel';
    p.innerHTML =
      '<div class="mp-mon">' +
        '<div class="mp-est" id="mp-est"><div><div class="en"><i class="fa-solid fa-location-crosshairs"></i> Estación más cercana</div><div class="ed">buscando tu ubicación…</div></div></div>' +
        '<div class="mp-chips">' +
          '<span class="mp-chip"><span class="mp-punto"></span>Sistema en línea · <b id="mp-reloj">--:--</b></span>' +
          '<span class="mp-chip" id="mp-alertas"><i class="fa-solid fa-water" style="color:#60a5fa"></i>Ríos: <b>…</b></span>' +
          '<span class="mp-chip" id="mp-rayos" style="cursor:pointer"><i class="fa-solid fa-bolt" style="color:#facc15"></i>Rayos NOA: <b>…</b></span>' +
        '</div>' +
      '</div>' +
      '<div class="mp-inicio">' + GRUPOS.map(function (g, gi) {
        if (g.id !== 'now') return '';
        return '<button type="button" class="mp-hero mp-cat-now" data-g="' + gi + '" aria-label="' + g.tit + '">' +
          '<span class="rd"><i class="fa-solid ' + g.ico + '"></i><b></b><b></b></span>' +
          '<span class="hx"><span class="hk">vigilancia en vivo</span><span class="ht">' + g.tit + '</span><span class="hs">' + g.sub + '</span></span>' +
          '<span class="ha"><i class="fa-solid fa-arrow-right"></i></span></button>';
      }).join('') +
      '<div class="mp-sep">Módulos</div>' +
      '<div class="mp-cats">' + GRUPOS.map(function (g, gi) {
        if (g.id === 'now') return '';
        var n = g.tiles.filter(function (t) { return !t.off; }).length;
        return '<button type="button" class="mp-cat" data-g="' + gi + '" style="--c:' + g.c + ';--k:' + gi + '">' +
          '<span class="ci"><i class="fa-solid ' + g.ico + '"></i></span>' +
          '<span class="cx"><span class="ct">' + g.tit + (g.id === 'agro' ? ' <span class="mp-badge live" style="margin:0">nuevo</span>' : '') + '</span><span class="cs">' + g.sub + '</span></span>' +
          '<span class="cn"><i class="fa-solid fa-chevron-right"></i>' + n + ' módulo' + (n > 1 ? 's' : '') + '</span></button>';
      }).join('') + '</div></div>' +
      '<div id="mp-det-wrap"></div>';
    p.classList.add('mp-anim');
    menu.appendChild(p);
    setTimeout(function () { p.classList.remove('mp-anim'); }, 2500);
    inclinacion(p);
    p.addEventListener('click', function (e) {
      var c = e.target.closest('.mp-cat,.mp-cat-now');
      if (c) { abrir(+c.dataset.g); return; }
      if (e.target.closest('.mp-volver')) { volver(); return; }
      var b = e.target.closest('.mp-tile,.mp-card');
      if (b && !b.classList.contains('off')) { var t = GRUPOS[+b.dataset.g].tiles[+b.dataset.i]; if (t.ir) t.ir(); }
    });
    try { localStorage.removeItem('mp_cat'); } catch (e) { }
    window.addEventListener('popstate', function () { if (abierta >= 0) abrir(-1); });   // botón "atrás" del celular vuelve al menú
    reloj(); setInterval(reloj, 15000);
    alertas(); setInterval(alertas, 5 * 60000);
    rayosChip(); setInterval(rayosChip, 2 * 60000);
    estacionCercana(); setInterval(function () { estacionCercana(posGuardada()); }, 5 * 60000);
  }

  var abierta = -1;
  function volver() {
    if (history.state && history.state.mpCat != null) history.back(); else abrir(-1);
  }
  function abrir(gi) {
    var w = document.getElementById('mp-det-wrap'), p = document.getElementById('mp-panel'); if (!w || !p) return;
    if (gi < 0 || !GRUPOS[gi]) {
      abierta = -1; w.innerHTML = ''; p.classList.remove('en-sub');
      var ini = p.querySelector('.mp-inicio'); if (ini) { ini.style.animation = 'none'; void ini.offsetWidth; ini.style.animation = ''; }
      return;
    }
    if (abierta < 0) { try { history.pushState({ mpCat: gi }, ''); } catch (e) { } }
    abierta = gi;
    var g = GRUPOS[gi]; kTile = 0;
    p.classList.add('en-sub');
    w.innerHTML = '<button type="button" class="mp-volver" style="--c:' + g.c + '"><i class="fa-solid fa-arrow-left"></i> Volver al menú</button>' +
      '<section class="mp-det" style="--c:' + g.c + '">' +
      '<div class="mp-gcab"><span class="mp-gico"><i class="fa-solid ' + g.ico + '"></i></span><div>' +
      '<div class="mp-gtit">' + g.tit + '</div><div class="mp-gsub">' + g.sub + '</div></div></div>' +
      '<div class="mp-carr" tabindex="0" aria-roledescription="carrusel" aria-label="' + g.tit + '">' +
        '<div class="mp-pista">' + g.tiles.map(function (t, i) { return cardHtml(t, i, gi, g.tiles.length); }).join('') + '</div>' +
        '<div class="mp-nav"><button type="button" class="fl" data-d="-1" aria-label="Anterior"><i class="fa-solid fa-arrow-left"></i></button>' +
        '<div class="mp-puntos">' + g.tiles.map(function (t, i) { return '<button type="button" aria-label="' + t.nm + '"></button>'; }).join('') + '</div>' +
        '<button type="button" class="fl" data-d="1" aria-label="Siguiente"><i class="fa-solid fa-arrow-right"></i></button></div></div></section>';
    carrusel(w.querySelector('.mp-carr'));
    var mon = p.querySelector('.mp-mon');
    if (mon && mon.getBoundingClientRect().top < 0) setTimeout(function () { mon.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30);
  }

  // ---------- monitor central: estación más cercana al usuario ----------
  function todasLasEstaciones() {
    var out = [];
    try {
      if (typeof estacionesData === 'undefined') return out;
      Object.keys(estacionesData).forEach(function (prov) {
        (estacionesData[prov] || []).forEach(function (e) {
          var d = String(e.val).split('|');
          if (d.length >= 4 && isFinite(+d[1]) && isFinite(+d[2])) out.push({ id: d[0], lat: +d[1], lon: +d[2], nombre: d[3].replace(/\s*\((SNIH|RMET|INTA)\)/, ''), fuente: d[4] || 'WU' });
        });
      });
    } catch (e) { }
    return out;
  }
  function km(a, b, c, d) { var r = Math.PI / 180, x = Math.sin((c - a) * r / 2), y = Math.sin((d - b) * r / 2); return 12742 * Math.asin(Math.sqrt(x * x + Math.cos(a * r) * Math.cos(c * r) * y * y)); }
  // Ubicación en dos pasos: primero una rápida (o la última guardada) y enseguida se afina con GPS.
  function guardarPos(p) {
    var v = { lat: p.coords.latitude, lon: p.coords.longitude, prec: Math.round(p.coords.accuracy || 0), t: Date.now() };
    try { localStorage.setItem('mp_pos', JSON.stringify(v)); } catch (e) { }
    return v;
  }
  function posGuardada() { try { return JSON.parse(localStorage.getItem('mp_pos') || 'null'); } catch (e) { return null; } }
  var vigilando = false;
  function afinarUbicacion() {
    if (vigilando || !navigator.geolocation) return;
    vigilando = true;
    var mejor = posGuardada(), fin = Date.now() + 25000;
    var id = navigator.geolocation.watchPosition(function (p) {
      var prec = p.coords.accuracy || 99999;
      if (!mejor || !mejor.prec || prec < mejor.prec * 0.6 || Date.now() - (mejor.t || 0) > 10 * 60000) {
        var antes = mejor; mejor = guardarPos(p);
        if (!antes || km(antes.lat, antes.lon, mejor.lat, mejor.lon) > 0.3 || (antes.prec || 9e9) > mejor.prec * 1.6) estacionCercana(mejor);
      }
      if (prec <= 60 || Date.now() > fin) { navigator.geolocation.clearWatch(id); vigilando = false; }
    }, function () { navigator.geolocation.clearWatch(id); vigilando = false; }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
    setTimeout(function () { try { navigator.geolocation.clearWatch(id); } catch (e) { } vigilando = false; }, 26000);
  }
  function posicionRapida() {
    return new Promise(function (res) {
      var g = posGuardada();
      if (g && Date.now() - (g.t || 0) < 6 * 3600000) return res(g);      // la última conocida sirve para mostrar algo al instante
      if (!navigator.geolocation) return res(g);
      navigator.geolocation.getCurrentPosition(function (p) { res(guardarPos(p)); }, function () { res(g); },
        { enableHighAccuracy: false, timeout: 6000, maximumAge: 5 * 60000 });
    });
  }
  var drhCache = { t: 0, lista: [] };
  async function estacionesDRH() {
    if (Date.now() - drhCache.t < 10 * 60000) return drhCache.lista;
    try {
      var j = await conTiempo(fetch(BACK + '/api/drh/estaciones', { cache: 'no-store' }).then(function (r) { return r.json(); }), 7000);
      drhCache = { t: Date.now(), lista: (j.estaciones || []).filter(function (e) { return e.estado === 'enlinea' && e.lat && e.lon; }).map(function (e) {
        return { id: 'DRH' + e.id, lat: e.lat, lon: e.lon, nombre: e.nombre + ' (DRH)', fuente: 'DRH',
                 datos: { temp: e.temp, hr: null, viento: null, lluvia: e.lluvia_dia, hora: (e.hora || '').slice(11, 16) } };
      }) };
    } catch (e) { }
    return drhCache.lista;
  }
  function conTiempo(prom, ms) { return Promise.race([prom, new Promise(function (_, rej) { setTimeout(function () { rej(new Error('tiempo')); }, ms); })]); }
  async function leerEstacion(e) {
    if (e.datos) { if (e.datos.temp == null) throw new Error('sin datos'); return e.datos; }
    if (e.fuente === 'SNIH') {
      var j = await (await fetch(BACK + '/api/snih/' + e.id, { cache: 'no-store' })).json();
      if (!j || j.status === 'offline' || j.temp === '--' || j.temp == null) throw new Error('sin datos');
      return { temp: +j.temp, hr: j.humedad !== '--' ? +j.humedad : null, viento: j.viento !== '--' ? +j.viento : null, lluvia: j.lluvia !== '--' ? +j.lluvia : null, hora: j.hora };
    }
    if (e.fuente === 'EEAOC') {                              // estaciones de la Obispo Colombres: tienen su propio dato, no están en WU
      var ee = await (await fetch(BACK + '/api/lluvia/eeaoc/actual/' + encodeURIComponent(e.id), { cache: 'no-store' })).json();
      if (!ee || ee.status !== 'online' || ee.temp == null) throw new Error('sin datos');
      var nn = function (v) { return v == null || v === '' || isNaN(v) ? null : +v; };
      return { temp: +ee.temp, hr: nn(ee.humedad), viento: nn(ee.viento), lluvia: nn(ee.lluvia), hora: String(ee.hora || '').slice(-5) };
    }
    if (e.fuente !== 'WU') throw new Error('fuente sin lectura');
    var w = await (await fetch(BACK + '/api/wu/' + encodeURIComponent(e.id), { cache: 'no-store' })).json();
    if (!w || !w.observation) throw new Error('sin datos');
    var o = w.observation, im = o.imperial || {};
    return { temp: (im.temp - 32) * 5 / 9, hr: o.humidity, viento: im.windSpeed != null ? im.windSpeed * 1.60934 : null, lluvia: im.precipTotal != null ? im.precipTotal * 25.4 : null,
             hora: (o.obsTimeLocal || '').slice(11, 16), viejo: w.stale };
  }
  // "hace N min" a partir de la hora local HH:MM de la última lectura
  function hace(hhmm) {
    var m = /^(\d{1,2}):(\d{2})/.exec(hhmm || ''); if (!m) return '';
    var ar = new Date(Date.now() - 3 * 3600 * 1000), ahora = ar.getUTCHours() * 60 + ar.getUTCMinutes();
    var min = ahora - (+m[1] * 60 + +m[2]); if (min < 0) min += 1440;
    return min < 1 ? ' (recién)' : min < 60 ? ' (hace ' + min + ' min)' : ' (hace ' + Math.floor(min / 60) + ' h ' + (min % 60) + ' min)';
  }
  function pintarEstacion(e, d, pos) {
    var box = document.getElementById('mp-est'); if (!box) return;
    var f = function (v, n) { return v == null || isNaN(v) ? '--' : (+v).toFixed(n || 0); };
    var prec = pos && pos.prec ? (pos.prec >= 1000 ? ' (ubicación aprox. ±' + Math.round(pos.prec / 1000) + ' km)' : '') : '';
    box.innerHTML =
      '<div><div class="en"><i class="fa-solid fa-location-crosshairs"></i> ' + (pos ? 'Estación más cercana' : 'Estación de referencia') + '</div>' +
      '<div class="tv">' + f(d.temp, 1) + '<small>°C</small></div>' +
      '<div class="ed"><b style="color:#e2e8f0">' + e.nombre + '</b> · ' + (pos ? (e.km < 1 ? Math.round(e.km * 1000) + ' m' : f(e.km, e.km < 10 ? 1 : 0) + ' km') + ' de vos' + prec : 'sin tu ubicación') +
      (d.hora ? ' · act. ' + d.hora + hace(d.hora) : '') + (d.viejo ? ' · último dato guardado' : '') + '</div></div>' +
      '<div class="vs"><span><em>Humedad</em><b>' + f(d.hr) + ' %</b></span><span><em>Viento</em><b>' + f(d.viento) + ' km/h</b></span><span><em>Lluvia hoy</em><b>' + f(d.lluvia, 1) + ' mm</b></span>' +
      (pos ? '' : '<span style="grid-column:1/-1"><button type="button" class="ub" id="mp-ub"><i class="fa-solid fa-location-arrow"></i> Usar mi ubicación</button></span>') + '</div>';
    var ub = document.getElementById('mp-ub');
    if (ub) ub.onclick = function () {
      if (!navigator.geolocation) return;
      navigator.geolocation.getCurrentPosition(function (p) { estacionCercana(guardarPos(p)); afinarUbicacion(); },
        function () { alert('Para ver la estación más cercana, permití el acceso a la ubicación en el navegador.'); }, { enableHighAccuracy: true, timeout: 15000 });
    };
    box.style.cursor = 'pointer';
    box.onclick = function (ev) { if (ev.target.closest('#mp-ub')) return; tocar("#vista-menu [onclick*=\"vista-telemetria\"]")(); };
    try { localStorage.setItem('mp_est_ult', JSON.stringify({ e: { nombre: e.nombre, km: e.km }, d: d, pos: pos, t: Date.now() })); } catch (x) { }
  }
  var turno = 0;
  async function estacionCercana(posForzada) {
    var box = document.getElementById('mp-est'); if (!box) return;
    var mio = ++turno;
    if (!posForzada) {                                       // al instante: lo último que se mostró
      try { var u = JSON.parse(localStorage.getItem('mp_est_ult') || 'null'); if (u && Date.now() - u.t < 3600000 && !box.dataset.ok) pintarEstacion(u.e, u.d, u.pos); } catch (e) { }
    }
    var pos = posForzada || await posicionRapida();
    if (!posForzada) afinarUbicacion();
    var ref = pos || { lat: -27.17, lon: -65.50 };
    var lista = todasLasEstaciones().concat(await estacionesDRH())
      .map(function (e) { e.km = km(ref.lat, ref.lon, e.lat, e.lon); return e; }).sort(function (a, b) { return a.km - b.km; });
    var cand = lista.slice(0, 6);                             // se consultan juntas; gana la más cercana que responda
    var res = await Promise.all(cand.map(function (e) { return conTiempo(leerEstacion(e), 12000).then(function (d) { return d; }, function () { return null; }); }));
    if (mio !== turno) return;                                // llegó una ubicación más precisa mientras tanto
    // gana la más cercana; una estación con datos completos (humedad y viento) se prefiere si está a menos de 3 km más
    var mejor = -1, pm = 1e9;
    for (var i = 0; i < cand.length; i++) {
      if (!res[i]) continue;
      var p = cand[i].km + (res[i].hr == null ? 3 : 0);
      if (p < pm) { pm = p; mejor = i; }
    }
    if (mejor >= 0) { box.dataset.ok = '1'; pintarEstacion(cand[mejor], res[mejor], pos); return; }
    if (!box.dataset.ok) box.innerHTML = '<div><div class="en"><i class="fa-solid fa-location-crosshairs"></i> Estación más cercana</div><div class="ed">Sin datos de estaciones cercanas en este momento.</div></div>';
  }
  async function rayosChip() {
    var c = document.getElementById('mp-rayos'); if (!c) return;
    try {
      var j = await (await fetch(BACK + '/api/rayos/noa', { cache: 'no-store' })).json();
      var l = (j.localidades || [])[0];
      var col = l ? ({ amarillo: '#facc15', naranja: '#f97316', rojo: '#ef4444' })[l.color] : '#facc15';
      c.innerHTML = '<i class="fa-solid fa-bolt" style="color:' + col + '"></i>Rayos NOA: <b>' + (l ? l.localidad + ' a ' + l.km + ' km' : (j.total_15 ? j.total_15 + ' en 15 min, lejos de localidades' : 'sin actividad')) + '</b>';
      c.onclick = tocar("#vista-menu [onclick*=\"vista-radar\"]");
    } catch (e) { c.innerHTML = '<i class="fa-solid fa-bolt" style="color:#64748b"></i>Rayos NOA: <b>sin conexión</b>'; }
  }

  // Computadora: la tarjeta se inclina en 3D siguiendo el mouse
  function inclinacion(p) {
    if (!window.matchMedia('(hover:hover) and (pointer:fine)').matches) return;
    [].forEach.call(p.querySelectorAll('.mp-tile:not(.off),.mp-cat'), function (t) {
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
