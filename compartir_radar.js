/* MetricPoint · Compartir la imagen del radar tal como la está viendo el usuario.
 * Arma una captura del mapa con TODO lo que tenga encendido (radares, rayos, satélite, lluvia acumulada, seguimiento
 * de la celda, zona gris...) + un pie con fecha, capas activas y escala, y la comparte (WhatsApp, Instagram, X,
 * Facebook, etc. desde el menú del celular) o la descarga.
 *   MPCompartirRadar.abrir(mapRadar)
 */
(function () {
  'use strict';
  var BACK = 'https://metricmoisture-backend.onrender.com';
  var SITIO = 'https://ewssat-maker.github.io/meteo-monteros/';
  var H2C = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
  var cacheImg = {};

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function horaAR(d) { return (d || new Date()).toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }

  // ---------- imágenes legibles por el canvas (CORS) ----------
  function cargar(src, cors) {
    return new Promise(function (ok) {
      var im = new Image();
      if (cors) im.crossOrigin = 'anonymous';
      im.onload = function () { ok(im); };
      im.onerror = function () { ok(null); };
      im.src = src;
    });
  }
  // Sitios que no permiten leer sus imágenes desde otra página (CORS): van directo por el servidor propio.
  // WebMet NO va acá: sus teselas se leen bien desde el navegador, y a nuestro servidor WebMet le responde 403.
  var SIN_CORS = /(^|\.)hidricosargentina\.gob\.ar$/i;
  function pausa(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  async function porServidor(url) {
    for (var i = 0; i < 3; i++) {                       // 3 intentos: el servidor gratuito a veces tarda o se reinicia
      try {
        var r = await fetch(BACK + '/api/img_proxy?u=' + encodeURIComponent(url), { cache: 'no-store' });
        if (r.ok) {
          var b = await r.blob();
          if (b.size) { var im = await cargar(URL.createObjectURL(b), false); if (im) return im; }
        }
      } catch (e) { }
      await pausa(1500 * (i + 1));
    }
    return null;
  }
  async function imagenSegura(url) {
    if (cacheImg[url]) return cacheImg[url];
    var im = null;
    if (/^(data|blob):/.test(url)) im = await cargar(url, false);
    else {
      var a = document.createElement('a'); a.href = url;
      if (a.origin === location.origin) im = await cargar(url, false);
      else if (SIN_CORS.test(a.hostname)) im = await porServidor(url);
      else im = (await cargar(url + (url.indexOf('?') < 0 ? '?' : '&') + '_mpc=1', true)) || (await porServidor(url));
    }
    if (im) cacheImg[url] = im;                         // los fallos no quedan guardados: se reintenta la próxima vez
    return im;
  }
  function cargarH2C() {
    if (window.html2canvas) return Promise.resolve(window.html2canvas);
    return new Promise(function (ok, mal) {
      var s = document.createElement('script'); s.src = H2C; s.onload = function () { ok(window.html2canvas); }; s.onerror = mal;
      document.head.appendChild(s);
    });
  }

  // ---------- captura del mapa ----------
  function opacidad(el, tope) {
    var o = 1;
    for (var e = el; e && e !== tope; e = e.parentElement) {
      var cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden') return 0;
      o *= parseFloat(cs.opacity);
    }
    return o;
  }
  function zPanel(el, tope) {
    var z = 0;
    for (var e = el; e && e !== tope; e = e.parentElement) {
      if (e.classList && e.classList.contains('leaflet-pane')) { var v = parseInt(getComputedStyle(e).zIndex, 10); if (!isNaN(v)) z = Math.max(z, v); }
    }
    return z;
  }
  function svgImagen(svg) {
    var c = svg.cloneNode(true);
    c.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    var r = svg.getBoundingClientRect();
    if (!c.getAttribute('width')) c.setAttribute('width', r.width);
    if (!c.getAttribute('height')) c.setAttribute('height', r.height);
    c.style.transform = ''; c.style.position = '';
    var xml = new XMLSerializer().serializeToString(c);
    return cargar('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml), false);
  }

  async function capturarMapa(map, escala) {
    var cont = map.getContainer(), R = cont.getBoundingClientRect();
    var W = Math.round(R.width), H = Math.round(R.height);
    var cv = document.createElement('canvas');
    cv.width = W * escala; cv.height = H * escala;
    var ctx = cv.getContext('2d');
    ctx.scale(escala, escala);
    ctx.fillStyle = getComputedStyle(cont).backgroundColor || '#0a0a0a';
    ctx.fillRect(0, 0, W, H);
    var mapPane = cont.querySelector('.leaflet-map-pane');
    var elems = [], i = 0, faltan = 0;
    mapPane.querySelectorAll('img, canvas, svg').forEach(function (el) {
      if (el.tagName.toLowerCase() === 'svg' && el.parentElement.closest('svg')) return;          // svg dentro de otro svg
      if (el.closest('.leaflet-marker-icon') && el.tagName !== 'IMG') return;                     // dibujos dentro de íconos HTML: van con html2canvas
      if (el.tagName === 'IMG' && (!el.complete || !el.naturalWidth)) return;                    // imagen que no se ve en pantalla (no cargó)
      var r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1 || r.right < R.left || r.left > R.right || r.bottom < R.top || r.top > R.bottom) return;
      var o = opacidad(el, cont);
      if (o <= 0.01) return;
      elems.push({ el: el, r: r, o: o, z: zPanel(el, cont), i: i++ });
    });
    elems.sort(function (a, b) { return a.z - b.z || a.i - b.i; });
    var fuentes = await Promise.all(elems.map(function (e) {
      var t = e.el.tagName.toLowerCase();
      if (t === 'img') return imagenSegura(e.el.currentSrc || e.el.src);
      if (t === 'svg') return svgImagen(e.el);
      return Promise.resolve(e.el);
    }));
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    elems.forEach(function (e, k) {
      var f = fuentes[k];
      if (!f) { faltan++; return; }
      ctx.globalAlpha = e.o;
      try { ctx.drawImage(f, e.r.left - R.left, e.r.top - R.top, e.r.width, e.r.height); } catch (x) { faltan++; }
    });
    ctx.restore();
    ctx.globalAlpha = 1;
    // Íconos y etiquetas HTML (celda seguida, pronóstico +10′, giros, estaciones...): se dibujan con html2canvas
    var html = Array.prototype.filter.call(cont.querySelectorAll('.leaflet-marker-pane > div, .leaflet-tooltip-pane .leaflet-tooltip-permanent'), function (d) {
      return opacidad(d, cont) > 0.01;
    });
    if (html.length) {
      try {
        var h2c = await cargarH2C();
        var capa = await h2c(cont, {
          backgroundColor: null, scale: escala, logging: false, useCORS: false,
          ignoreElements: function (el) {
            if (el === cont) return false;
            if (el.classList && el.classList.contains('leaflet-control-container')) return true;
            var t = el.tagName;
            if (t === 'IMG' || t === 'CANVAS') return true;
            if ((t === 'svg' || t === 'SVG') && !el.closest('.leaflet-marker-icon')) return true;
            if (el.classList && el.classList.contains('leaflet-tile-container')) return true;
            if (el.classList && el.classList.contains('leaflet-tooltip') && !el.classList.contains('leaflet-tooltip-permanent')) return true;
            return false;
          }
        });
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(capa, 0, 0, cv.width, cv.height);
      } catch (x) { console.warn('Compartir radar: íconos', x); }
    }
    return { canvas: cv, faltan: faltan, W: W, H: H };
  }

  // ---------- qué tiene encendido ----------
  function capasActivas(map) {
    var L = [], cont = map.getContainer();
    var visible = function (pane) { var p = map.getPane(pane); if (!p) return false;
      return Array.prototype.some.call(p.querySelectorAll('img, path, canvas'), function (e) { return opacidad(e, cont) > 0.01; }); };
    try {
      var campo = document.querySelector('#vista-radar select');
      var nomCampo = campo && campo.options[campo.selectedIndex] ? campo.options[campo.selectedIndex].text : '';
      Object.keys(RADARES).forEach(function (c) {
        var r = RADARES[c]; if (!r.activo) return;
        var nombre = (typeof RADAR_NOMBRE !== 'undefined' && RADAR_NOMBRE[c]) || c, fuente;
        if (typeof reemplazado === 'function' && reemplazado(c) && REEMP[c] && REEMP[c].info) {
          fuente = 'imagen SINARAME ' + new Date(REEMP[c].info.hora).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' });
        } else if (typeof radarCaido === 'function' && radarCaido(c)) {
          fuente = 'sin imagen (fuera de servicio)';
        } else if (r.registro && r.registro.observation_time) {
          fuente = nomCampo + ' ' + new Date(r.registro.observation_time).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' });
        } else fuente = nomCampo;
        L.push('Radar ' + c + ' ' + nombre + ' · ' + fuente);
      });
    } catch (e) { /* sin estado de radares */ }
    var rayosOn = true; try { rayosOn = localStorage.getItem('mp_rayos_radar') !== '0'; } catch (e) { }
    if (rayosOn && map.getPane('rayosPane')) {
      var d = window.MP_rayos && MP_rayos.datos && MP_rayos.datos();
      L.push('Rayos GOES-19 GLM' + (d ? ' · ' + (d.total_15 || 0) + ' en 15 min, ' + (d.total_60 || 0) + ' en 1 h' : ''));
    }
    if (visible('goesPane')) {
      var b = document.querySelector('#goes-btns button[style*="#0ea5e9"]');
      L.push('Satélite GOES-19' + (b ? ' · ' + b.textContent.trim() : ''));
    }
    if (visible('lluviaPane')) L.push('Lluvia acumulada por radar');
    if (visible('satLluviaPane')) L.push('Lluvia estimada por satélite (zona sin radar)');
    try {
      var E = RA && RA.estado && RA.estado();
      if (E && E.seguir && Object.keys(E.seg || {}).some(function (k) { return E.seg[k] && E.seg[k].celda; })) L.push('Seguimiento de la celda más intensa');
    } catch (e) { }
    return L;
  }

  // ---------- imagen final (mapa + pie) ----------
  async function armar(map) {
    var esc_ = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    var m = await capturarMapa(map, esc_);
    var capas = capasActivas(map);
    var W = m.W, pad = 14, lin = 15;
    var leyenda = document.getElementById('rad-leyenda'), leyCv = null;
    if (leyenda && !leyenda.classList.contains('hidden') && leyenda.offsetHeight) {
      try { var h2c = await cargarH2C(); leyCv = await h2c(leyenda, { backgroundColor: '#0b1220', scale: esc_, logging: false }); } catch (e) { }
    }
    var leyH = leyCv ? leyCv.height / esc_ : 0;
    var fuenteTxt = 'Fuentes: SMN/SINARAME (WebMet-OHMC, visor SSRH), NOAA GOES-19. Orientativo, no reemplaza avisos oficiales.';
    var medir = document.createElement('canvas').getContext('2d'); medir.font = '500 10px Inter,system-ui,sans-serif';
    var renglones = [], act = '';
    fuenteTxt.split(' ').forEach(function (p) { var t = act ? act + ' ' + p : p; if (medir.measureText(t).width > W - 2 * pad && act) { renglones.push(act); act = p; } else act = t; });
    if (act) renglones.push(act);
    var pieH = 46 + capas.length * lin + (leyH ? leyH + 6 : 0) + 14 + renglones.length * 12;
    var cv = document.createElement('canvas');
    cv.width = W * esc_; cv.height = (m.H + pieH) * esc_;
    var c = cv.getContext('2d');
    c.scale(esc_, esc_);
    c.drawImage(m.canvas, 0, 0, W, m.H);
    // marca de agua arriba a la izquierda
    c.font = '800 13px Inter,system-ui,sans-serif';
    var marca = 'MetricPoint live · Radar NOA';
    var mw = c.measureText(marca).width;
    c.fillStyle = 'rgba(11,18,32,.78)'; c.beginPath(); (c.roundRect ? c.roundRect(10, 10, mw + 20, 26, 8) : c.rect(10, 10, mw + 20, 26)); c.fill();
    c.fillStyle = '#34d399'; c.fillText(marca, 20, 28);
    // pie
    var y0 = m.H;
    c.fillStyle = '#0b1220'; c.fillRect(0, y0, W, pieH);
    c.fillStyle = '#0ea5e9'; c.fillRect(0, y0, W, 3);
    c.fillStyle = '#e2e8f0'; c.font = '800 14px Inter,system-ui,sans-serif';
    c.fillText(horaAR() + ' (hora de Argentina)', pad, y0 + 24);
    c.font = '600 11.5px Inter,system-ui,sans-serif'; c.fillStyle = '#94a3b8';
    c.fillText(capas.length ? 'Capas activas:' : 'Sin capas activas', pad, y0 + 42);
    c.fillStyle = '#cbd5e1';
    capas.forEach(function (t, k) { c.fillText('• ' + t, pad + 4, y0 + 42 + lin * (k + 1)); });
    var y = y0 + 46 + capas.length * lin;
    if (leyCv) { c.drawImage(leyCv, pad, y, Math.min(W - 2 * pad, leyCv.width / esc_), leyH); y += leyH + 6; }
    c.font = '500 10px Inter,system-ui,sans-serif'; c.fillStyle = '#64748b';
    renglones.forEach(function (r, k) { c.fillText(r, pad, y + 12 + k * 12); });
    c.fillStyle = '#34d399'; c.fillText(SITIO.replace('https://', ''), pad, y + 12 + renglones.length * 12);
    return { canvas: cv, capas: capas, faltan: m.faltan };
  }

  // ---------- ventana de compartir ----------
  var css = document.createElement('style');
  css.textContent =
    '.mpr-velo{position:fixed;inset:0;z-index:6000;background:rgba(2,6,12,.78);backdrop-filter:blur(4px);display:flex;align-items:flex-end;justify-content:center;padding:10px}' +
    '@media(min-width:700px){.mpr-velo{align-items:center}}' +
    '.mpr-cj{width:100%;max-width:560px;max-height:94vh;overflow:auto;background:#0b1420;border:1px solid rgba(148,163,184,.25);border-radius:20px;padding:14px;color:#e2e8f0;font:14px/1.45 Inter,system-ui,sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.6)}' +
    '.mpr-cj h3{margin:0 0 8px;font:800 16px Inter,sans-serif}.mpr-cerrar{float:right;background:none;border:0;color:#94a3b8;font-size:18px;cursor:pointer}' +
    '.mpr-img{width:100%;border-radius:12px;border:1px solid #334155;display:block;background:#000}' +
    '.mpr-bs{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px}' +
    '.mpr-b{display:flex;flex-direction:column;align-items:center;gap:5px;padding:10px 6px;border-radius:12px;border:1px solid rgba(148,163,184,.22);background:rgba(15,23,42,.8);color:#e2e8f0;font:700 11.5px Inter,sans-serif;cursor:pointer;text-decoration:none}' +
    '.mpr-b i{font-size:20px}.mpr-b:hover{border-color:#34d399}.mpr-b.pri{grid-column:1/-1;flex-direction:row;justify-content:center;background:#10b981;color:#04140d;border-color:#10b981;font-size:14px}' +
    '.mpr-ok{color:#34d399;font-size:12px;min-height:16px;margin-top:8px;text-align:center}.mpr-nota{color:#94a3b8;font-size:11px;margin-top:6px}' +
    '.mpr-cargando{padding:40px 0;text-align:center;color:#94a3b8}';
  document.head.appendChild(css);

  var ocupado = false;
  async function abrir(map) {
    if (!map || ocupado) return;
    ocupado = true;
    var v = document.createElement('div');
    v.className = 'mpr-velo';
    v.innerHTML = '<div class="mpr-cj" role="dialog" aria-label="Compartir imagen del radar"><button class="mpr-cerrar" aria-label="Cerrar">✕</button>' +
      '<h3><i class="fa-solid fa-share-nodes" style="color:#34d399"></i> Compartir imagen del radar</h3>' +
      '<div class="mpr-cargando"><i class="fa-solid fa-circle-notch fa-spin"></i> Armando la imagen…</div></div>';
    document.body.appendChild(v);
    var cj = v.querySelector('.mpr-cj');
    v.addEventListener('click', function (e) { if (e.target === v || e.target.closest('.mpr-cerrar')) v.remove(); });
    try {
      var res = await armar(map);
      var blob = await new Promise(function (ok) { res.canvas.toBlob(ok, 'image/png'); });
      if (!blob) throw new Error('no se pudo generar la imagen');
      var d = new Date(), pad = function (n) { return String(n).padStart(2, '0'); };
      var nombre = 'metricpoint-radar-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '.png';
      var archivo = new File([blob], nombre, { type: 'image/png' });
      var url = URL.createObjectURL(blob);
      var texto = 'Radar NOA · ' + horaAR() + (res.capas.length ? '\n' + res.capas.join('\n') : '') + '\nMetricPoint live · ' + SITIO;
      var nativo = !!(navigator.canShare && navigator.canShare({ files: [archivo] }));
      var copiar = !!(navigator.clipboard && window.ClipboardItem);
      cj.querySelector('.mpr-cargando').outerHTML =
        '<img class="mpr-img" alt="Captura del radar" src="' + url + '">' +
        (res.faltan ? '<p class="mpr-nota" style="color:#fbbf24">No se pudo incluir ' + res.faltan + ' parte(s) del mapa (probablemente la imagen del radar). Cerrá y volvé a tocar Compartir en unos segundos.</p>' : '') +
        '<div class="mpr-bs">' +
        (nativo ? '<a class="mpr-b pri" data-a="nativo" href="#"><i class="fa-solid fa-share-from-square"></i> Compartir imagen (WhatsApp, Instagram, X…)</a>' : '') +
        '<a class="mpr-b" data-a="wa" href="#"><i class="fa-brands fa-whatsapp" style="color:#25d366"></i>WhatsApp</a>' +
        '<a class="mpr-b" data-a="x" href="#"><b style="font-size:20px;line-height:1">𝕏</b>X (Twitter)</a>' +
        '<a class="mpr-b" data-a="fb" href="#"><i class="fa-brands fa-facebook" style="color:#3b82f6"></i>Facebook</a>' +
        '<a class="mpr-b" data-a="bajar" href="#"><i class="fa-solid fa-download" style="color:#fbbf24"></i>Descargar</a>' +
        (copiar ? '<a class="mpr-b" data-a="copiar" href="#"><i class="fa-solid fa-copy"></i>Copiar imagen</a>' : '') +
        '<a class="mpr-b" data-a="texto" href="#"><i class="fa-solid fa-align-left" style="color:#a78bfa"></i>Copiar texto</a>' +
        '</div><div class="mpr-ok"></div>' +
        (nativo ? '' : '<p class="mpr-nota">En la computadora: WhatsApp, X y Facebook se abren con el texto y el enlace; para mandar la imagen, descargala o copiala y pegala en el chat.</p>');
      var ok = cj.querySelector('.mpr-ok');
      var bajar = function () { var a = document.createElement('a'); a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove(); ok.textContent = 'Imagen descargada.'; };
      cj.addEventListener('click', async function (e) {
        var b = e.target.closest('[data-a]'); if (!b) return;
        e.preventDefault();
        var a = b.getAttribute('data-a');
        try {
          if (a === 'nativo') { await navigator.share({ files: [archivo], title: 'Radar NOA · MetricPoint', text: texto }); ok.textContent = 'Listo.'; }
          else if (a === 'wa') {
            if (nativo) { await navigator.share({ files: [archivo], text: texto }); }
            else { bajar(); window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank'); ok.textContent = 'Se descargó la imagen: adjuntala en el chat de WhatsApp.'; }
          }
          else if (a === 'x') window.open('https://twitter.com/intent/tweet?text=' + encodeURIComponent(texto.slice(0, 250)), '_blank');
          else if (a === 'fb') window.open('https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(SITIO), '_blank');
          else if (a === 'bajar') bajar();
          else if (a === 'copiar') { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); ok.textContent = 'Imagen copiada: pegala en el chat o la publicación.'; }
          else if (a === 'texto') { await navigator.clipboard.writeText(texto); ok.textContent = 'Texto copiado.'; }
        } catch (x) { if (x && x.name !== 'AbortError') ok.textContent = 'No se pudo: ' + (x.message || x); }
      });
    } catch (e) {
      console.warn('Compartir radar', e);
      var c = cj.querySelector('.mpr-cargando');
      if (c) c.innerHTML = 'No se pudo armar la imagen: ' + esc(e.message || e);
    } finally { ocupado = false; }
  }

  window.MPCompartirRadar = { abrir: abrir, armar: armar };
})();
