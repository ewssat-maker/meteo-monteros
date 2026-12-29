/* Radar sin ruido (COLMAX y Z 0,5°).
 *
 * El campo de WebMet trae muchos píxeles sueltos de 10–25 dBZ en el llano (ruido, insectos, propagación anómala)
 * que no son nubes. Cada tesela se dibuja en un canvas y se borra el eco que está AISLADO: se mira una ventana de
 * unos 7 km alrededor de cada píxel y solo queda si alrededor hay suficiente eco. Lo débil tiene que estar más
 * acompañado que lo fuerte, así una lluvia continua o un núcleo de tormenta chico no se tocan.
 * Los colores que quedan son los originales de WebMet.
 *
 *   L.tileLayer.limpia(url, opciones, urlRespaldo)   urlRespaldo(z, x, y): tesela por el servidor propio (con CORS)
 *   L.tileLayer.limpiaMascara(url, opciones, urlRespaldo, mascara)   Doppler, RHOHV, ZDR y KDP en Nowcasting: queda solo lo
 *       que está a ~6 km o menos de eco ya limpio de la Máx. columna del mismo radar y hora (MPRadarLimpio.mascara)
 *   MPRadarLimpio.activo()  /  MPRadarLimpio.activar(true|false)   (se recuerda en este navegador)
 */
(function () {
  'use strict';
  // Escala de WebMet (dBZ → color), la misma que RADAR_PALETA de index.html
  var PAL = [[10, '#439cb3'], [12.5, '#3be580'], [15, '#37dd70'], [17.5, '#2ccc64'], [20, '#22bd5a'], [22.5, '#16ae50'], [25, '#10a144'], [27.5, '#54bc2e'], [30, '#93d61b'], [32.5, '#cbdf0b'], [35, '#f4b701'], [37.5, '#e66003'], [40, '#c72503'], [42.5, '#960701'], [45, '#5d0313'], [47.5, '#650056'], [50, '#9f0089'], [52.5, '#68005b'], [55, '#18586e'], [57.5, '#00c4c4'], [60, '#086a6a'], [62.5, '#7a9e9e'], [65, '#a0a4a4'], [67.5, '#545454'], [70, '#636369']]
    .map(function (p) { var h = parseInt(p[1].slice(1), 16); return [p[0], h >> 16, (h >> 8) & 255, h & 255]; });
  var memo = new Map();
  function dbz(r, g, b) {
    var k = (r << 16) | (g << 8) | b;
    var v = memo.get(k);
    if (v !== undefined) return v;
    var mejor = -1, md = 1e9;
    for (var i = 0; i < PAL.length; i++) {
      var d = (r - PAL[i][1]) * (r - PAL[i][1]) + (g - PAL[i][2]) * (g - PAL[i][2]) + (b - PAL[i][3]) * (b - PAL[i][3]);
      if (d < md) { md = d; mejor = PAL[i][0]; }
    }
    v = md <= 48 * 48 ? mejor : 0;               // 0 = color que no es de la escala (se deja como está)
    if (memo.size > 50000) memo.clear();
    memo.set(k, v);
    return v;
  }

  // Fracción mínima de eco alrededor para que un píxel quede, según su intensidad
  function umbral(v) { return v < 20 ? 0.45 : v < 30 ? 0.30 : v < 40 ? 0.15 : 0.0; }

  /* d: RGBA de la tesela (se modifica), w×h, z: zoom. Devuelve cuántos píxeles borró. */
  function limpiar(d, w, h, z) {
    var n = w * h, eco = new Uint8Array(n), val = new Float32Array(n), i, x, y;
    for (i = 0; i < n; i++) {
      var a = d[i * 4 + 3];
      if (a < 40) continue;
      eco[i] = 1; val[i] = dbz(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
    }
    // Ventana de ~7 km: a zoom 7 un píxel de tesela mide ~1 km en el NOA
    var r = Math.max(2, Math.min(28, Math.round(3 * Math.pow(2, z - 7))));
    // Imagen integral para contar eco en la ventana en tiempo constante
    var W = w + 1, S = new Uint32Array(W * (h + 1));
    for (y = 0; y < h; y++) {
      var fila = 0;
      for (x = 0; x < w; x++) { fila += eco[y * w + x]; S[(y + 1) * W + x + 1] = S[y * W + x + 1] + fila; }
    }
    var borrados = 0;
    for (y = 0; y < h; y++) {
      var y0 = Math.max(0, y - r), y1 = Math.min(h - 1, y + r);
      for (x = 0; x < w; x++) {
        i = y * w + x;
        if (!eco[i] || !val[i]) continue;
        var u = umbral(val[i]);
        if (u <= 0) continue;
        var x0 = Math.max(0, x - r), x1 = Math.min(w - 1, x + r);
        var c = S[(y1 + 1) * W + x1 + 1] - S[y0 * W + x1 + 1] - S[(y1 + 1) * W + x0] + S[y0 * W + x0];
        if (c / ((x1 - x0 + 1) * (y1 - y0 + 1)) < u) { d[i * 4 + 3] = 0; borrados++; }
      }
    }
    return borrados;
  }

  /* Doppler, RHOHV, ZDR, KDP: esos colores no dicen cuánto eco hay, así que el ruido se decide con la Máx. columna (m: RGBA de
     su tesela, se modifica). Margen de ~6 km porque los barridos no son simultáneos y la tormenta se mueve. */
  function enmascarar(d, m, w, h, z) {
    limpiar(m, w, h, z);
    var r = Math.max(2, Math.min(48, Math.round(6 * Math.pow(2, z - 7)))), W = w + 1, S = new Uint32Array(W * (h + 1)), x, y, borrados = 0;
    for (y = 0; y < h; y++) {
      var fila = 0;
      for (x = 0; x < w; x++) { if (m[(y * w + x) * 4 + 3] >= 40) fila++; S[(y + 1) * W + x + 1] = S[y * W + x + 1] + fila; }
    }
    for (y = 0; y < h; y++) {
      var y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
      for (x = 0; x < w; x++) {
        var i = (y * w + x) * 4 + 3;
        if (!d[i] || x < r || y < r || x >= w - r || y >= h - r) continue;     // margen de 48 px que agrega quien llama
        if (S[y1 * W + x + r + 1] - S[y0 * W + x + r + 1] - S[y1 * W + x - r] + S[y0 * W + x - r] === 0) { d[i] = 0; borrados++; }
      }
    }
    return borrados;
  }

  /* Imagen de Máx. columna del mismo radar más cercana en hora (hasta 12 min). Promesa de {directa(z,x,y), propia(z,x,y)} o null. */
  var historiales = {};
  function mascara(code, hora, proxy, webmet) {
    var c = historiales[code];
    if (!c || Date.now() - c.t > 90000) {
      c = historiales[code] = { t: Date.now(), p: fetch(proxy + '/' + code + '/historial?campo=COLMAX')
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (j) { return j.observaciones || []; }).catch(function () { delete historiales[code]; return []; }) };
    }
    return c.p.then(function (l) {
      var t = new Date(hora).getTime(), mejor = null, dm = 12 * 60000;
      l.forEach(function (o) { var d = Math.abs(new Date(o.observation_time).getTime() - t); if (d <= dm) { dm = d; mejor = o; } });
      if (!mejor || !mejor.tile_url) return null;
      var u = window.MP_WEBMET_PAUSADO ? proxy + '/tile/' + mejor.id + '/{z}/{x}/{y}.png' : mejor.tile_url.indexOf('http') === 0 ? mejor.tile_url : webmet + mejor.tile_url;
      return {
        directa: function (z, x, y) { return u.replace('{z}', z).replace('{x}', x).replace('{y}', y); },
        propia: function (z, x, y) { return proxy + '/tile/' + mejor.id + '/' + z + '/' + x + '/' + y + '.png'; }
      };
    });
  }
  function pedirImagen(urls) {                         // prueba las direcciones en orden; null si ninguna anda
    return new Promise(function (ok) {
      var i = 0, img = new Image(); img.crossOrigin = 'anonymous';
      img.onload = function () { ok(img); };
      img.onerror = function () { if (++i < urls.length) img.src = urls[i]; else ok(null); };
      img.src = urls[0];
    });
  }

  var CLAVE = 'mp_radar_limpio';
  var API = {
    limpiar: limpiar, enmascarar: enmascarar, mascara: mascara,
    // Los demás productos se limpian solo en los monitores de Nowcasting (el módulo Radar queda como estaba)
    conMascara: function (campo) { return !!window.__mpEmbed && campo !== 'COLMAX' && campo !== 'DBZH' && API.activo(); },
    activo: function () { try { return localStorage.getItem(CLAVE) !== '0'; } catch (e) { return true; } },
    activar: function (si) { try { localStorage.setItem(CLAVE, si ? '1' : '0'); } catch (e) { } }
  };
  window.MPRadarLimpio = API;
  if (typeof L === 'undefined') return;

  L.TileLayer.Limpia = L.TileLayer.extend({
    initialize: function (url, opciones, respaldo) {
      this._respaldo = respaldo || null;
      L.TileLayer.prototype.initialize.call(this, url, opciones);
    },
    createTile: function (coords, done) {
      var cv = document.createElement('canvas');
      cv.width = cv.height = 256;
      var capa = this, img = new Image(), url = this.getTileUrl(coords), z = coords.z, intento = 0;
      img.crossOrigin = 'anonymous';
      img.onload = function () {
        var ctx = cv.getContext('2d');
        ctx.drawImage(img, 0, 0, 256, 256);
        try {
          var im = ctx.getImageData(0, 0, 256, 256);
          limpiar(im.data, 256, 256, z);
          ctx.putImageData(im, 0, 0);
          done(null, cv);
        } catch (e) {                                   // sin permiso de lectura: se prueba por el servidor propio
          if (capa._respaldo && intento === 0) { intento = 1; ctx.clearRect(0, 0, 256, 256); img.src = capa._respaldo(z, coords.x, coords.y); }
          else done(null, cv);
        }
      };
      img.onerror = function () {
        if (capa._respaldo && intento === 0) { intento = 1; img.src = capa._respaldo(z, coords.x, coords.y); }
        else done(null, cv);
      };
      img.src = url;
      return cv;
    }
  });
  L.TileLayer.LimpiaMascara = L.TileLayer.extend({
    initialize: function (url, opciones, respaldo, masc) {
      this._respaldo = respaldo; this._masc = masc;
      L.TileLayer.prototype.initialize.call(this, url, opciones);
    },
    createTile: function (coords, done) {
      var cv = document.createElement('canvas'), z = coords.z, x = coords.x, y = coords.y, n = 256;
      cv.width = cv.height = n;
      Promise.all([pedirImagen([this.getTileUrl(coords), this._respaldo(z, x, y)]), this._masc.then(function (m) {
        // la tesela y sus 8 vecinas: el eco que está justo del otro lado del borde también cuenta
        if (!m) return null;
        var p = [];
        for (var j = -1; j <= 1; j++) for (var i = -1; i <= 1; i++) p.push(pedirImagen([m.directa(z, x + i, y + j), m.propia(z, x + i, y + j)]));
        return Promise.all(p);
      })]).then(function (r) {
        var ctx = cv.getContext('2d');
        if (r[0]) ctx.drawImage(r[0], 0, 0, n, n);
        if (r[0] && r[1] && r[1][4]) {                 // sin la Máx. columna de este lugar no se borra nada
          try {
            var b = 48, L2 = n + 2 * b, g = document.createElement('canvas'); g.width = g.height = L2;
            var gx = g.getContext('2d', { willReadFrequently: true });
            r[1].forEach(function (im, k) { if (im) gx.drawImage(im, b + (k % 3 - 1) * n, b + (Math.floor(k / 3) - 1) * n, n, n); });
            var m = gx.getImageData(0, 0, L2, L2);
            gx.clearRect(0, 0, L2, L2); gx.drawImage(cv, b, b);
            var d = gx.getImageData(0, 0, L2, L2);
            enmascarar(d.data, m.data, L2, L2, z);
            ctx.clearRect(0, 0, n, n); ctx.putImageData(d, -b, -b);
          } catch (e) { }                              // sin permiso de lectura: queda sin limpiar
        }
        done(null, cv);
      });
      return cv;
    }
  });
  L.tileLayer.limpiaMascara = function (url, opciones, respaldo, masc) { return new L.TileLayer.LimpiaMascara(url, opciones, respaldo, masc); };
  L.tileLayer.limpia = function (url, opciones, respaldo) { return new L.TileLayer.Limpia(url, opciones, respaldo); };
})();
