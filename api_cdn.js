/* Escudo de Cloudflare para la API (22/12/2026).
 * Si MP_API_CDN tiene una dirección, todos los pedidos de las páginas al servidor pasan por el Worker de Cloudflare
 * (que reparte lo público desde su red y deja pasar directo lo que lleva clave). Si el Worker fallara, el pedido
 * se repite solo contra el servidor original: nunca queda peor que sin escudo. Vacío = apagado.
 * Se carga antes que cualquier otro script de la página.
 */
/* Consultas a WebMet en pausa (28/12/2026, pedido del administrador): WebMet ahora exige iniciar sesión y rechaza los pedidos
 * automáticos, así que ninguna página le pide nada. Para reactivarlas cuando el observatorio lo autorice: false. */
window.MP_WEBMET_PAUSADO = true;
(function () {
  if (!window.fetch) return;
  var original = window.fetch.bind(window);
  window.fetch = function (entrada, opciones) {
    var url = typeof entrada === 'string' ? entrada : (entrada && (entrada.url || entrada.href)) || '';
    if (window.MP_WEBMET_PAUSADO && url.indexOf('https://webmet.ohmc.ar/') === 0) return Promise.reject(new Error('consultas a WebMet en pausa'));
    return original(entrada, opciones);
  };
})();
(function () {
  'use strict';
  var CDN = 'https://metricpoint-api.clivanta.workers.dev';   // Worker de Cloudflare (cloudflare/worker_api.js del backend)
  var ORIGEN = 'https://metricmoisture-backend.onrender.com';
  try { if (localStorage.getItem('mp_sin_cdn') === '1') CDN = ''; } catch (e) { }
  window.MP_API_CDN = CDN;
  if (!CDN || !window.fetch) return;
  var original = window.fetch.bind(window);
  window.fetch = function (entrada, opciones) {
    var url = typeof entrada === 'string' ? entrada : (entrada && entrada.url) || '';
    if (url.indexOf(ORIGEN + '/api/') !== 0 || (typeof entrada !== 'string' && !(entrada instanceof URL))) return original(entrada, opciones);
    var nueva = CDN + url.slice(ORIGEN.length);
    return original(nueva, opciones).catch(function () { return original(url, opciones); });
  };
})();
