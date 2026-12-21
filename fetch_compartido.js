/* MetricPoint - live · Pedidos compartidos al backend
   Varios módulos (menú, cauces, alertas, rayos, ranking, telemetría…) piden los mismos datos
   al mismo tiempo. Este archivo hace que, si dos o más piden la misma dirección a la vez
   o con pocos segundos de diferencia, se haga UN solo pedido al servidor y todos reciban
   la misma respuesta. Los datos se siguen refrescando: la copia dura solo CACHE_MS.
   Solo afecta a lecturas (GET) de datos públicos del backend; logins, avisos push,
   administración y cualquier POST pasan sin tocar. Debe cargarse antes que los demás scripts. */
(function () {
  if (window.__mpFetchCompartido) return;
  window.__mpFetchCompartido = true;

  var BACKEND = 'https://metricmoisture-backend.onrender.com';
  var CACHE_MS = 15000;              // los refrescos de los módulos son de 1 minuto o más
  var RUTAS = [                      // lecturas que se pueden compartir entre módulos
    /^\/api\/alertas_rio(\?|$)/,
    /^\/api\/rayos\//,
    /^\/api\/satceldas(\/|\?|$)/,
    /^\/api\/satlluvia(\?|$)/,
    /^\/api\/lluvia\//,
    /^\/api\/drh\/estaciones(\?|$)/,
    /^\/api\/wu\//,
    /^\/api\/snih\//,
    /^\/api\/cuencas\/semaforo(\?|$)/,
    /^\/api\/radar_sinarame\//,
    /^\/api\/tiempo_real\/resumen(\?|$)/,
    /^\/api\/ina\//
  ];

  var original = window.fetch.bind(window);
  var pedidos = {};                  // clave -> { p: Promise<Response>, t: hora de llegada }

  function claveDe(input, init) {
    if (typeof input !== 'string' && !(input instanceof URL)) return null;   // Request u otros: sin tocar
    init = init || {};
    if ((init.method || 'GET').toUpperCase() !== 'GET' || init.body || init.signal) return null;
    var url;
    try { url = new URL(String(input), location.href); } catch (e) { return null; }
    if (url.origin !== BACKEND) return null;
    var ruta = url.pathname + url.search;
    if (!RUTAS.some(function (r) { return r.test(ruta); })) return null;
    var auth = '';
    var h = init.headers;
    if (h) {
      if (typeof Headers !== 'undefined' && h instanceof Headers) auth = h.get('Authorization') || '';
      else if (Array.isArray(h)) h.forEach(function (x) { if (/^authorization$/i.test(x[0])) auth = x[1]; });
      else Object.keys(h).forEach(function (k) { if (/^authorization$/i.test(k)) auth = h[k]; });
    }
    // Las fechas de consulta (timeStart/timeEnd) cambian por milisegundos entre módulos:
    // para comparar pedidos se redondean al minuto (el pedido real sale igual que antes).
    var clave = url.href.replace(/(\d{4}-\d\d-\d\dT\d\d(?:%3A|:)\d\d)(?:%3A|:)\d\d(?:\.\d+)?Z/g, '$1');
    return clave + '|' + auth;
  }

  window.fetch = function (input, init) {
    var clave = claveDe(input, init);
    if (!clave) return original(input, init);

    var ahora = Date.now(), e = pedidos[clave];
    if (e && (e.t === 0 || ahora - e.t < CACHE_MS)) {
      return e.p.then(function (r) { return r.clone(); });
    }

    var entrada = { t: 0, p: null };
    entrada.p = original(input, init).then(function (r) {
      if (r.ok) entrada.t = Date.now();
      else if (pedidos[clave] === entrada) delete pedidos[clave];      // los errores no se guardan
      return r;
    }, function (err) {
      if (pedidos[clave] === entrada) delete pedidos[clave];
      throw err;
    });
    pedidos[clave] = entrada;
    return entrada.p.then(function (r) { return r.clone(); });
  };

  // Limpieza de copias viejas para no acumular memoria en sesiones largas.
  setInterval(function () {
    var ahora = Date.now();
    Object.keys(pedidos).forEach(function (k) {
      var e = pedidos[k];
      if (e.t && ahora - e.t > CACHE_MS) delete pedidos[k];
    });
  }, 60000);
})();
