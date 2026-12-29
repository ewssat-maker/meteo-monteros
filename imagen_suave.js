/* Imágenes del satélite sobre el mapa, en su lugar exacto y sin "cuadraditos" al acercar el zoom.
 *
 *   L.imagenSuave(url, limites, { pane, opacity, escala })     mismos métodos que L.imageOverlay: setUrl, setBounds, setOpacity
 *
 * 1) Lugar: las imágenes vienen con las filas equiespaciadas en LATITUD y el mapa es Mercator. Estirarlas entre dos esquinas
 *    (L.imageOverlay) las corre hacia el sur: ~9 km en Tucumán con la caja del NOA y más de 100 km con la de toda la
 *    Argentina. Acá cada fila se dibuja en su latitud.
 * 2) Zoom (solo con `escala`, la leyenda [[valor, color], ...] del Vigía 360): se dibuja a la resolución de la pantalla.
 *    Cada píxel original CONSERVA su clase de color (el valor suavizado no puede salir de su escalón; solo el borde exterior,
 *    el eco más débil, se puede correr menos de un píxel) y entre píxeles el valor
 *    nunca supera al de los vecinos: se redondean los bordes, la intensidad no baja ni sube.
 *    `pinta` ([[valor, color], ...], mismas unidades que `escala`) dibuja ese campo con otros colores: lluvia en mm/h.
 */
(function () {
  'use strict';
  if (typeof L === 'undefined') return;
  var MARGEN = 0.15, MAX_PX = 2.2e6, PASADAS = 14, MAX_CAMPOS = 30;
  var imagenes = {}, campos = {}, orden = [];

  function pedir(url, cors) {
    return new Promise(function (ok, mal) {
      var im = new Image(); if (cors) im.crossOrigin = 'anonymous';
      im.onload = function () { ok(im); }; im.onerror = mal; im.src = url;
    });
  }
  /* Con CORS para poder leer los píxeles. Si el navegador tenía guardada una copia sin permiso, se pide otra. */
  function traer(url) {
    if (!imagenes[url]) {
      imagenes[url] = pedir(url, true)
        .catch(function () { return pedir(url + (url.indexOf('?') < 0 ? '?' : '&') + '_mpc=1', true); })
        .catch(function () { return pedir(url, false); });
      imagenes[url].catch(function () { delete imagenes[url]; });
    }
    return imagenes[url];
  }

  /* Colores → valores, solo en el recuadro con eco. */
  function campoDe(im, escala, pasadas) {
    var w = im.naturalWidth, h = im.naturalHeight, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(im, 0, 0);
    var d = cx.getImageData(0, 0, w, h).data;
    var pal = escala.map(function (p) { var c = parseInt(p[1].slice(1), 16); return [p[0], c >> 16, (c >> 8) & 255, c & 255]; });
    var memo = {}, x, y, i, k, x0 = w, x1 = -1, y0 = h, y1 = -1, alfa = 0;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      k = d[(y * w + x) * 4 + 3];
      if (k >= 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (k > alfa) alfa = k; }
    }
    if (x1 < 0) return { vacio: true };
    x0 = Math.max(0, x0 - 3); y0 = Math.max(0, y0 - 3); x1 = Math.min(w - 1, x1 + 3); y1 = Math.min(h - 1, y1 + 3);
    var W = x1 - x0 + 1, H = y1 - y0 + 1, n = W * H, cl = new Int8Array(n), piso = 99;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      i = ((y + y0) * w + x + x0) * 4;
      if (d[i + 3] < 40) { cl[y * W + x] = -1; continue; }
      k = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
      if (memo[k] === undefined) {
        var mejor = 0, md = 1e9;
        for (var q = 0; q < pal.length; q++) { var e = Math.pow(d[i] - pal[q][1], 2) + Math.pow(d[i + 1] - pal[q][2], 2) + Math.pow(d[i + 2] - pal[q][3], 2); if (e < md) { md = e; mejor = q; } }
        memo[k] = mejor;
      }
      cl[y * W + x] = memo[k]; if (memo[k] < piso) piso = memo[k];
    }
    // holgura solo en el borde exterior (eco más débil / sin eco), para que tampoco quede escalonado
    var min = pal[piso][0], holg = piso + 1 < pal.length ? (pal[piso + 1][0] - min) * 0.4 : 0, lo = new Float32Array(n), hi = new Float32Array(n), v = new Float32Array(n), u = new Float32Array(n);
    for (i = 0; i < n; i++) {
      k = cl[i];
      if (k < 0) { lo[i] = min - 12; hi[i] = min + holg; v[i] = min - 11; }
      else { lo[i] = pal[k][0] + 0.02; hi[i] = (k + 1 < pal.length ? pal[k + 1][0] : pal[k][0] + 5) - 0.02; v[i] = (lo[i] + hi[i]) / 2; if (k === piso) lo[i] = min - holg; }
    }
    // promedio con los vecinos, sin salir nunca del escalón de cada píxel
    for (var t = 0; t < pasadas; t++) {
      for (y = 0; y < H; y++) {
        var a = (y ? y - 1 : 0) * W, b = y * W, c = (y < H - 1 ? y + 1 : y) * W;
        for (x = 0; x < W; x++) {
          var xa = x ? x - 1 : 0, xb = x < W - 1 ? x + 1 : x;
          var m = (4 * v[b + x] + 2 * (v[a + x] + v[c + x] + v[b + xa] + v[b + xb]) + v[a + xa] + v[a + xb] + v[c + xa] + v[c + xb]) / 16;
          i = b + x; u[i] = m < lo[i] ? lo[i] : m > hi[i] ? hi[i] : m;
        }
      }
      var z = v; v = u; u = z;
    }
    return { v: v, W: W, H: H, x0: x0, y0: y0, w: w, h: h, min: min, pal: pal, alfa: alfa };
  }
  function campo(url0, im, escala, pasadas) {
    if (pasadas == null) pasadas = PASADAS;
    var url = url0 + '#' + pasadas;
    if (campos[url]) return campos[url];
    var c; try { c = campoDe(im, escala, pasadas); } catch (e) { c = { ilegible: true }; }      // sin permiso de lectura: se dibuja la imagen común
    campos[url] = c; orden.push(url); if (orden.length > MAX_CAMPOS) delete campos[orden.shift()];
    return c;
  }
  function pesos(f) { var g = f * f, h = g * f; return [-0.5 * h + g - 0.5 * f, 1.5 * h - 2.5 * g + 1, -1.5 * h + 2 * g + 0.5 * f, 0.5 * h - 0.5 * g]; }

  /* A cuántos píxeles (hasta w) está el borde con un escalón más bajo; 0 si está más lejos */
  function distBorde(cl, A, B, x, y, c, w) {
    var q = y * A + x;
    for (var h = 1; h <= w; h++) if ((x >= h && cl[q - h] < c) || (x + h < A && cl[q + h] < c) || (y >= h && cl[q - h * A] < c) || (y + h < B && cl[q + h * A] < c)) return h;
    return 0;
  }
  /* fx: columna de la imagen original para cada columna del canvas; fy: ídem filas */
  function pintar(ctx, C, fx, fy, P, min, linea) {
    var A = fx.length, B = fy.length, im = ctx.createImageData(A, B), o = im.data, W = C.W, H = C.H, v = C.v, x, y;
    var px = [], ix = new Int32Array(A);
    for (x = 0; x < A; x++) { var s = fx[x] - C.x0; ix[x] = Math.floor(s); px.push(pesos(s - ix[x])); }
    var np = P.length, cl = linea ? new Uint8Array(A * B) : null;
    for (y = 0; y < B; y++) {
      var r = fy[y] - C.y0, j = Math.floor(r); if (j < 0 || j >= H - 1) continue;
      var py = pesos(r - j), f0 = (j ? j - 1 : 0) * W, f1 = j * W, f2 = f1 + W, f3 = (j + 2 < H ? j + 2 : H - 1) * W;
      for (x = 0; x < A; x++) {
        var i = ix[x]; if (i < 0 || i >= W - 1) continue;
        var a = v[f1 + i], b = v[f1 + i + 1], c = v[f2 + i], d = v[f2 + i + 1];
        var mx = Math.max(a, b, c, d); if (mx < min) continue;
        var mn = Math.min(a, b, c, d), q = px[x], l = i ? i - 1 : 0, g = i + 2 < W ? i + 2 : W - 1;
        var z = py[0] * (q[0] * v[f0 + l] + q[1] * v[f0 + i] + q[2] * v[f0 + i + 1] + q[3] * v[f0 + g]) +
                py[1] * (q[0] * v[f1 + l] + q[1] * a + q[2] * b + q[3] * v[f1 + g]) +
                py[2] * (q[0] * v[f2 + l] + q[1] * c + q[2] * d + q[3] * v[f2 + g]) +
                py[3] * (q[0] * v[f3 + l] + q[1] * v[f3 + i] + q[2] * v[f3 + i + 1] + q[3] * v[f3 + g]);
        z = z < mn ? mn : z > mx ? mx : z;
        if (z < min) continue;
        var k = 0; while (k + 1 < np && z >= P[k + 1][0]) k++;
        if (cl) { cl[y * A + x] = k + 1; continue; }
        var e = (y * A + x) * 4; o[e] = P[k][1]; o[e + 1] = P[k][2]; o[e + 2] = P[k][3]; o[e + 3] = C.alfa;
      }
    }
    // `lineas`: solo el borde de cada escalón (del color del escalón, con un filo oscuro para que se lea sobre cualquier fondo)
    if (cl) for (y = 0; y < B; y++) for (x = 0; x < A; x++) {
      var q0 = y * A + x, c0 = cl[q0]; if (!c0) continue;
      var d0 = distBorde(cl, A, B, x, y, c0, linea + Math.max(1, linea >> 1)), e0 = q0 * 4; if (!d0) continue;
      if (d0 <= linea) { o[e0] = P[c0 - 1][1]; o[e0 + 1] = P[c0 - 1][2]; o[e0 + 2] = P[c0 - 1][3]; o[e0 + 3] = 255; }
      else { o[e0] = 2; o[e0 + 1] = 6; o[e0 + 2] = 23; o[e0 + 3] = 200; }
    }
    ctx.putImageData(im, 0, 0);
  }

  L.ImagenSuave = L.Layer.extend({
    options: { opacity: 1, escala: null, recorte: null },      // recorte: [{lat, lon, km}] -> se ve solo dentro de esos círculos; con quitar:true, se borra adentro
    initialize: function (url, b, opc) { this._url = url; this._b = L.latLngBounds(b); L.setOptions(this, opc); },
    onAdd: function () {
      var c = this._cv = L.DomUtil.create('canvas', 'leaflet-zoom-animated mp-imagen-suave');
      c.style.pointerEvents = 'none'; c.style.opacity = this.options.opacity; c.width = c.height = 0;
      this.getPane().appendChild(c); this._cargar();
    },
    onRemove: function () { L.DomUtil.remove(this._cv); this._cv = this._area = null; this._pedido = null; },
    getEvents: function () {
      var e = { moveend: this._dibujar, resize: this._dibujar, viewreset: this._dibujar };
      if (this._zoomAnimated) e.zoomanim = this._animar;
      return e;
    },
    setUrl: function (u) { if (u !== this._url || !this._im) { this._url = u; if (this._cv) this._cargar(); } return this; },
    // el cuadro nuevo se dibuja recién cuando llegó: imagen y límites cambian juntos
    setBounds: function (b) { this._b = L.latLngBounds(b); if (this._cv && this._im && this._imUrl === this._url) this._pronto(); return this; },
    setOpacity: function (o) { this.options.opacity = o; if (this._cv) this._cv.style.opacity = o; return this; },
    setLineas: function (si) { if (!!si !== !!this.options.lineas) { this.options.lineas = !!si; if (this._cv && this._im) this._dibujar(); } return this; },
    setRecorte: function (z) { var a = JSON.stringify(z || null); if (a !== JSON.stringify(this.options.recorte || null)) { this.options.recorte = z; if (this._cv && this._im) this._dibujar(); } return this; },
    getElement: function () { return this._cv; },
    getBounds: function () { return this._b; },
    _pronto: function () { var t = this; if (t._cola) return; t._cola = true; Promise.resolve().then(function () { t._cola = false; if (t._cv && t._imUrl === t._url) t._dibujar(); }); },
    _cargar: function () {
      var t = this, u = this._pedido = this._url;
      traer(u).then(function (im) { if (t._cv && t._pedido === u) { t._im = im; t._imUrl = u; t._dibujar(); } })
        .catch(function () { if (t._cv && t._pedido === u) t.fire('error'); });
    },
    _animar: function (e) {
      if (!this._area) return;
      var s = this._map.getZoomScale(e.zoom), p = this._map._latLngBoundsToNewLayerBounds(this._area, e.zoom, e.center).min;
      L.DomUtil.setTransform(this._cv, p, s);
    },
    _dibujar: function () {
      var z = this.options.recorte, m = this._map, cv = this._cv;
      this._pintarTodo();
      if (!z || !m || !cv || !this._area || !cv.width || m._animatingZoom) return;
      var c = cv.getContext('2d'), p0 = m.latLngToLayerPoint(this._area.getNorthWest()), p1 = m.latLngToLayerPoint(this._area.getSouthEast());
      var kx = cv.width / (p1.x - p0.x), ky = cv.height / (p1.y - p0.y);
      c.save();
      var circ = function (q) {
        var o = m.latLngToLayerPoint([q.lat, q.lon]), n = m.latLngToLayerPoint([q.lat + q.km / 111.2, q.lon]), R = Math.abs(o.y - n.y);
        var x = (o.x - p0.x) * kx, y = (o.y - p0.y) * ky; c.moveTo(x + R * kx, y); c.ellipse(x, y, R * kx, R * ky, 0, 0, Math.PI * 2);
      };
      c.globalCompositeOperation = 'destination-in'; c.beginPath(); z.filter(function (q) { return !q.quitar; }).forEach(circ); c.fill();
      c.globalCompositeOperation = 'destination-out'; c.beginPath(); z.filter(function (q) { return q.quitar; }).forEach(circ); c.fill();      // donde hay un radar real, manda el radar
      c.restore();
    },
    _pintarTodo: function () {
      var m = this._map, im = this._im, cv = this._cv; if (!m || !im || !cv || (m._animatingZoom)) return;
      var tam = m.getSize(), mar = tam.multiplyBy(MARGEN), o = m.containerPointToLayerPoint([0, 0]);
      var nw = m.latLngToLayerPoint(this._b.getNorthWest()), se = m.latLngToLayerPoint(this._b.getSouthEast());
      var p0 = L.point(Math.floor(Math.max(nw.x, o.x - mar.x)), Math.floor(Math.max(nw.y, o.y - mar.y)));
      var p1 = L.point(Math.ceil(Math.min(se.x, o.x + tam.x + mar.x)), Math.ceil(Math.min(se.y, o.y + tam.y + mar.y)));
      var w = p1.x - p0.x, h = p1.y - p0.y;
      if (w <= 0 || h <= 0) { cv.width = cv.height = 0; this._area = null; return; }
      var r = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MAX_PX / (w * h)));
      var A = Math.max(1, Math.round(w * r)), B = Math.max(1, Math.round(h * r)), x, y;
      this._area = L.latLngBounds(m.layerPointToLatLng(p0), m.layerPointToLatLng(p1));
      cv.width = A; cv.height = B; cv.style.width = w + 'px'; cv.style.height = h + 'px';
      L.DomUtil.setTransform(cv, p0, 1);
      var ctx = cv.getContext('2d'), iw = im.naturalWidth, ih = im.naturalHeight, N = this._b.getNorth(), S = this._b.getSouth();
      // fila de la imagen (borde superior = 0) que corresponde a cada altura del canvas, según la latitud real
      var fila = function (yc) { return (N - m.layerPointToLatLng([p0.x, p0.y + yc / B * h]).lat) / (N - S) * ih; };
      var col = function (xc) { return (p0.x + xc / A * w - nw.x) / (se.x - nw.x) * iw; };
      var C = this.options.escala && this.options.escala.length ? campo(this._imUrl, im, this.options.escala, this.options.pasadas) : { ilegible: true };
      if (C.vacio) return;
      if (!C.ilegible) {
        var fx = new Float64Array(A), fy = new Float64Array(B);
        for (x = 0; x < A; x++) fx[x] = col(x + 0.5) - 0.5;
        for (y = 0; y < B; y++) fy[y] = fila(y + 0.5) - 0.5;
        var t = this.options.pinta;
        if (t) pintar(ctx, C, fx, fy, t.map(function (q) { var c = parseInt(q[1].slice(1), 16); return [q[0], c >> 16, (c >> 8) & 255, c & 255]; }), t[0][0], this.options.lineas ? Math.max(2, Math.round(2.2 * A / w)) : 0);
        else pintar(ctx, C, fx, fy, C.pal, C.min);
        return;
      }
      // imagen común: por franjas, cada una en su latitud
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      var c0 = Math.max(0, col(0)), c1 = Math.min(iw, col(A)), alto = Math.max(8, Math.round(B / 160));
      var d0 = (c0 / iw * (se.x - nw.x) + nw.x - p0.x) / w * A, d1 = (c1 / iw * (se.x - nw.x) + nw.x - p0.x) / w * A;
      for (y = 0; y < B; y += alto) {
        var yb = Math.min(B, y + alto), s0 = Math.max(0, fila(y)), s1 = Math.min(ih, fila(yb));
        if (s1 > s0) ctx.drawImage(im, c0, s0, c1 - c0, s1 - s0, d0, y, d1 - d0, yb - y);
      }
    }
  });
  L.imagenSuave = function (u, b, o) { return new L.ImagenSuave(u, b, o); };
  L.imagenSuave.precargar = function (u) { traer(u).catch(function () { }); };
  /* Lluvia estimada (mm/h) a partir del Vigía 360: R = 0,225 · (Z/300)^(1/1,4), con tope en 53 dBZ (granizo) ≈ 23 mm/h.
   * El 0,225 sale de 929 pares hora-pluviómetro de la tormenta del 24 al 25/12/2026. Probado con las horas que no se usaron
   * para calibrar: acierto (CSI) en ≥1 mm/h de 0,42 a 0,55, contra 0,26 a 0,28 de la estimación anterior por infrarrojo.
   * Con una sola tormenta: conviene revisarlo. Los picos muy fuertes quedan por debajo de lo medido. */
  var MMH = [[0.5, '#78c8ff'], [2, '#2878ff'], [5, '#1ec85a'], [10, '#fae628'], [20, '#ff961e']];
  L.imagenSuave.lluvia = { mmh: MMH, pinta: MMH.map(function (q) { return [10 * Math.log10(300 * Math.pow(q[0] / 0.225, 1.4)), q[1]]; }) };
  L.imagenSuave._campo = campo;                                 // para las pruebas
})();
