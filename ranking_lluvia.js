/* Tiempo Real · Ranking: tres pestañas (lluvia acumulada, temperatura máxima y temperatura mínima) en las últimas
   3, 6, 12 y 24 h, las 20 estaciones de la provincia elegida (Tucumán, Salta, Catamarca o Jujuy). Archivo independiente. */
(function () {
  'use strict';
  var BACK = (window.METRIC_BACKEND || 'https://metricmoisture-backend.onrender.com');
  var REFRESCO_MS = 2 * 60 * 1000;      // el servidor arma el listado con lo último guardado de cada red
  var NOMBRE = { tucuman: 'Tucumán', salta: 'Salta', catamarca: 'Catamarca', jujuy: 'Jujuy' };
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var prov = 'tucuman', horas = '24', modo = 'lluvia', datos = null, timer = null, pidiendo = 0;
  var MODOS = { lluvia: { t: 'Ranking de lluvia', c: '#22d3ee', b: '#0891b2', i: 'fa-cloud-rain', n: 'Lluvia' },
                tmax: { t: 'Temperatura máxima', c: '#fb923c', b: '#f97316', i: 'fa-temperature-arrow-up', n: 'Máximas' },
                tmin: { t: 'Temperatura mínima', c: '#38bdf8', b: '#0ea5e9', i: 'fa-temperature-arrow-down', n: 'Mínimas' } };

  function crear() {
    var btn = [].slice.call(document.querySelectorAll('button')).filter(function (b) { return /sincronizarTelemetria/.test(b.getAttribute('onclick') || ''); })[0];
    if (!btn || $('rk-panel')) return;
    var p = document.createElement('div');
    p.id = 'rk-panel'; p.className = 'glass-panel p-3 rounded-2xl';
    p.innerHTML =
      '<div id="rk-m" style="display:flex;gap:4px;margin-bottom:8px">' + Object.keys(MODOS).map(function (m) {
          return '<button type="button" data-m="' + m + '" class="text-[11px] font-bold rounded-md px-2 py-1 border" style="flex:1"><i class="fa-solid ' + MODOS[m].i + '"></i> ' + MODOS[m].n + '</button>';
        }).join('') + '</div>' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px">' +
        '<div><div id="rk-tit" class="text-[10px] uppercase" style="font-family:\'JetBrains Mono\',ui-monospace,monospace;letter-spacing:.14em;color:#22d3ee">Ranking de lluvia</div>' +
        '<div id="rk-sub" class="text-[10px] text-slate-400">Las 20 estaciones con más lluvia</div></div>' +
        '<div id="rk-h" style="display:flex;gap:4px;flex:none">' + ['3', '6', '12', '24'].map(function (h) {
          return '<button type="button" data-h="' + h + '" class="text-[11px] font-bold rounded-md px-2 py-1 border" style="min-width:34px;white-space:nowrap">' + h + ' h</button>';
        }).join('') + '</div></div>' +
      '<div id="rk-lista" class="text-xs"></div>';
    btn.parentNode.insertBefore(p, btn.nextSibling);
    $('rk-h').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-h]'); if (!b) return;
      horas = b.dataset.h; pintar();
    });
    $('rk-m').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-m]'); if (!b) return;
      modo = b.dataset.m; pintar();
    });
  }

  function redes() {
    var f = window.__mpRedVisible;
    if (typeof f !== 'function') return '';
    return ['WU', 'SNIH', 'EEAOC'].filter(function (r) { return f(r); }).concat(['DRH']).join(',');
  }

  async function cargar() {
    var yo = ++pidiendo, l = $('rk-lista'); if (!l) return;
    if (!datos || datos.provincia !== prov) l.innerHTML = '<div class="text-slate-400 py-2"><i class="fa-solid fa-spinner animate-spin mr-1"></i> Cargando…</div>';
    try {
      var r = await fetch(BACK + '/api/lluvia/ranking?provincia=' + prov + '&redes=' + redes(), { cache: 'no-store' });
      var j = await r.json();
      if (yo !== pidiendo) return;
      if (!r.ok || j.error) throw new Error(j.error || ('HTTP ' + r.status));
      datos = j; pintar();
    } catch (e) {
      if (yo === pidiendo) l.innerHTML = '<div class="text-rose-300 py-2">No se pudo cargar el ranking: ' + esc(e.message) + '</div>';
    }
  }

  // hora (Argentina) del último dato guardado de la estación, y aviso si tiene más de 90 min
  function horaDato(iso) {
    if (!iso) return '';
    var t = new Date(iso); if (isNaN(t)) return '';
    var ar = new Date(t.getTime() - 3 * 3600 * 1000), min = Math.round((Date.now() - t.getTime()) / 60000);
    var hh = ('0' + ar.getUTCHours()).slice(-2) + ':' + ('0' + ar.getUTCMinutes()).slice(-2);
    return ' · ' + hh + (min > 90 ? ' <span style="color:#fbbf24">(hace ' + Math.floor(min / 60) + ' h)</span>' : '');
  }
  function color(mm) {
    return mm >= 50 ? '#a855f7' : mm >= 30 ? '#ef4444' : mm >= 15 ? '#f97316' : mm >= 5 ? '#eab308' : '#22d3ee';
  }

  function colorT(t) {
    return t >= 38 ? '#e11d48' : t >= 34 ? '#f97316' : t >= 30 ? '#f59e0b' : t >= 25 ? '#eab308' : t >= 18 ? '#84cc16' :
           t >= 10 ? '#22d3ee' : t >= 3 ? '#38bdf8' : t >= 0 ? '#818cf8' : '#a855f7';
  }

  function pintar() {
    var M = MODOS[modo];
    [].slice.call(document.querySelectorAll('#rk-h button')).forEach(function (b) {
      var on = b.dataset.h === horas;
      b.style.background = on ? M.b : 'transparent'; b.style.color = on ? '#0b1220' : '#cbd5e1';
      b.style.borderColor = on ? M.c : 'rgba(148,163,184,.35)';
    });
    [].slice.call(document.querySelectorAll('#rk-m button')).forEach(function (b) {
      var on = b.dataset.m === modo, c = MODOS[b.dataset.m];
      b.style.background = on ? c.b : 'transparent'; b.style.color = on ? '#0b1220' : '#cbd5e1';
      b.style.borderColor = on ? c.c : 'rgba(148,163,184,.35)';
    });
    if ($('rk-tit')) { $('rk-tit').textContent = M.t; $('rk-tit').style.color = M.c; }
    var l = $('rk-lista'); if (!l || !datos) return;
    if (modo !== 'lluvia') return pintarTemp(l);
    $('rk-sub').textContent = 'Últimas ' + horas + ' h · ' + NOMBRE[datos.provincia] + ' · ' + datos.actualizado + ' h';
    var fil = (datos.ventanas && datos.ventanas[horas]) || [];
    if (!fil.length) { l.innerHTML = '<div class="text-slate-400 py-2"><i class="fa-solid fa-sun mr-1 text-amber-300"></i> Sin lluvia registrada en las últimas ' + horas + ' h.</div>'; return; }
    var max = fil[0].mm || 1;
    l.innerHTML = fil.map(function (e, k) {
      var c = color(e.mm), w = Math.max(4, Math.round(100 * e.mm / max));
      return '<button type="button" data-k="' + k + '" style="display:flex;align-items:center;gap:8px;width:100%;text-align:left;padding:4px 2px;border-bottom:1px solid rgba(148,163,184,.12);background:transparent">' +
        '<span style="width:16px;color:#64748b;font:700 10px ui-monospace,monospace;text-align:right">' + (k + 1) + '</span>' +
        '<span style="flex:1;min-width:0"><span style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#e2e8f0;font-weight:600">' + esc(e.nombre) +
          ' <span style="color:#64748b;font-size:9px;font-weight:500">' + esc(e.fuente) + horaDato(e.ultimo_dato) + '</span></span>' +
          '<span style="display:block;height:4px;border-radius:3px;margin-top:3px;background:' + c + ';width:' + w + '%"></span></span>' +
        '<span style="font:800 12px ui-monospace,monospace;color:' + c + ';min-width:54px;text-align:right">' + e.mm.toFixed(1) + ' mm</span></button>';
    }).join('');
    [].slice.call(l.querySelectorAll('button[data-k]')).forEach(function (b) {
      b.addEventListener('click', function () { irA(fil[+b.dataset.k]); });
    });
  }

  function pintarTemp(l) {
    var max = modo === 'tmax';
    $('rk-sub').textContent = (max ? 'Las más altas' : 'Las más bajas') + ' · últimas ' + horas + ' h · ' + NOMBRE[datos.provincia] + ' · ' + datos.actualizado + ' h';
    var fil = ((max ? datos.tmax : datos.tmin) || {})[horas] || [];
    if (!fil.length) { l.innerHTML = '<div class="text-slate-400 py-2">Sin temperaturas registradas en las últimas ' + horas + ' h.</div>'; return; }
    var vs = fil.map(function (e) { return e.valor; }), lo = Math.min.apply(null, vs), hi = Math.max.apply(null, vs), r = Math.max(1, hi - lo);
    l.innerHTML = fil.map(function (e, k) {
      var c = colorT(e.valor), w = 20 + Math.round(80 * (max ? e.valor - lo : hi - e.valor) / r);
      return '<button type="button" data-k="' + k + '" style="display:flex;align-items:center;gap:8px;width:100%;text-align:left;padding:4px 2px;border-bottom:1px solid rgba(148,163,184,.12);background:transparent">' +
        '<span style="width:16px;color:#64748b;font:700 10px ui-monospace,monospace;text-align:right">' + (k + 1) + '</span>' +
        '<span style="flex:1;min-width:0"><span style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#e2e8f0;font-weight:600">' + esc(e.nombre) +
          ' <span style="color:#64748b;font-size:9px;font-weight:500">' + esc(e.fuente) + (e.hora ? ' · a las ' + esc(e.hora) : '') + horaDatoViejo(e.ultimo_dato) + '</span></span>' +
          '<span style="display:block;height:4px;border-radius:3px;margin-top:3px;background:' + c + ';width:' + w + '%"></span></span>' +
        '<span style="font:800 12px ui-monospace,monospace;color:' + c + ';min-width:54px;text-align:right">' + e.valor.toFixed(1) + ' °C</span></button>';
    }).join('');
    [].slice.call(l.querySelectorAll('button[data-k]')).forEach(function (b) {
      b.addEventListener('click', function () { irA(fil[+b.dataset.k]); });
    });
  }
  function horaDatoViejo(iso) {
    if (!iso) return '';
    var t = new Date(iso); if (isNaN(t)) return '';
    var min = Math.round((Date.now() - t.getTime()) / 60000);
    return min > 90 ? ' <span style="color:#fbbf24">(sin datos hace ' + Math.floor(min / 60) + ' h)</span>' : '';
  }

  // Al tocar una estación del ranking se la selecciona en el mapa (la marca más cercana a menos de 3 km)
  function irA(e) {
    if (!e || typeof telemetriaMarkers === 'undefined') return;
    var mejor = null, dmin = 3;
    telemetriaMarkers.forEach(function (it) {
      var ll = it.marker && it.marker.getLatLng && it.marker.getLatLng(); if (!ll) return;
      var d = Math.hypot((ll.lat - e.lat) * 111, (ll.lng - e.lon) * 111 * Math.cos(e.lat * Math.PI / 180));
      if (d < dmin) { dmin = d; mejor = it; }
    });
    if (typeof mapTelemetria !== 'undefined') mapTelemetria.setView([e.lat, e.lon], Math.max(mapTelemetria.getZoom(), 10));
    if (e.fuente === 'INTA' && window.MP_inta && window.MP_inta.elegirId(e.id)) return;
    if (mejor && typeof seleccionarEstacion === 'function') seleccionarEstacion(mejor.val, mejor.marker, false);
  }

  function iniciar() {
    crear();
    var sel = $('sel-prov-tel'); if (sel) prov = sel.value || prov;
    var orig = window.cambiarProvincia;
    if (typeof orig === 'function' && !orig.__rk) {
      window.cambiarProvincia = function (p) { var r = orig.apply(this, arguments); if (p && p !== prov) { prov = p; cargar(); } return r; };
      window.cambiarProvincia.__rk = true;
    }
    cargar();
    clearInterval(timer); timer = setInterval(cargar, REFRESCO_MS);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else setTimeout(iniciar, 0);
  window.MP_ranking = { cargar: cargar };
})();
