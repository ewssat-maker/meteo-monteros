/* Tiempo Real · Máximas y mínimas del día: las 20 estaciones más cálidas y las 20 más frías desde las 00:00,
   para la provincia elegida (Tucumán, Salta o Catamarca). Mismo control de calidad que los extremos del panel.
   Archivo independiente: se ubica debajo del ranking de lluvia. */
(function () {
  'use strict';
  var BACK = (window.METRIC_BACKEND || 'https://metricmoisture-backend.onrender.com');
  var REFRESCO_MS = 5 * 60 * 1000;
  var NOMBRE = { tucuman: 'Tucumán', salta: 'Salta', catamarca: 'Catamarca' };
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var prov = 'tucuman', tipo = 'max', datos = null, timer = null, pidiendo = 0;

  function crear() {
    if ($('tk-panel')) return true;
    var ref = $('rk-panel');
    if (!ref) {
      var btn = [].slice.call(document.querySelectorAll('button')).filter(function (b) { return /sincronizarTelemetria/.test(b.getAttribute('onclick') || ''); })[0];
      if (!btn) return false;
      ref = btn;
    }
    var p = document.createElement('div');
    p.id = 'tk-panel'; p.className = 'glass-panel p-3 rounded-2xl'; p.style.marginTop = '12px';
    p.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px">' +
        '<div><div class="text-[10px] uppercase" style="font-family:\'JetBrains Mono\',ui-monospace,monospace;letter-spacing:.14em;color:#fb923c">Temperaturas del día</div>' +
        '<div id="tk-sub" class="text-[10px] text-slate-400">Las 20 más altas y las 20 más bajas</div></div>' +
        '<div id="tk-t" style="display:flex;gap:4px">' +
          '<button type="button" data-t="max" class="text-[11px] font-bold rounded-md px-2 py-1 border"><i class="fa-solid fa-temperature-arrow-up"></i> Máximas</button>' +
          '<button type="button" data-t="min" class="text-[11px] font-bold rounded-md px-2 py-1 border"><i class="fa-solid fa-temperature-arrow-down"></i> Mínimas</button>' +
        '</div></div>' +
      '<div id="tk-lista" class="text-xs"></div>';
    ref.parentNode.insertBefore(p, ref.nextSibling);
    $('tk-t').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-t]'); if (!b) return;
      tipo = b.dataset.t; pintar();
    });
    return true;
  }

  function redes() {
    var f = window.__mpRedVisible;
    if (typeof f !== 'function') return '';
    return ['WU', 'SNIH', 'EEAOC'].filter(function (r) { return f(r); }).concat(['DRH']).join(',');
  }

  async function cargar() {
    var yo = ++pidiendo, l = $('tk-lista'); if (!l) return;
    if (!datos || datos.provincia !== prov) l.innerHTML = '<div class="text-slate-400 py-2"><i class="fa-solid fa-spinner animate-spin mr-1"></i> Cargando…</div>';
    try {
      var r = await fetch(BACK + '/api/lluvia/temperaturas?provincia=' + prov + '&redes=' + redes(), { cache: 'no-store' });
      var j = await r.json();
      if (yo !== pidiendo) return;
      if (!r.ok || j.error) throw new Error(j.error || ('HTTP ' + r.status));
      datos = j; pintar();
    } catch (e) {
      if (yo === pidiendo) l.innerHTML = '<div class="text-rose-300 py-2">No se pudo cargar el listado: ' + esc(e.message) + '</div>';
    }
  }

  // Aviso si la estación no manda datos hace más de 90 min (el valor puede haber cambiado)
  function viejo(iso) {
    if (!iso) return '';
    var t = new Date(iso); if (isNaN(t)) return '';
    var min = Math.round((Date.now() - t.getTime()) / 60000);
    return min > 90 ? ' <span style="color:#fbbf24">(sin datos hace ' + Math.floor(min / 60) + ' h)</span>' : '';
  }
  function color(t) {
    return t >= 38 ? '#e11d48' : t >= 34 ? '#f97316' : t >= 30 ? '#f59e0b' : t >= 25 ? '#eab308' : t >= 18 ? '#84cc16' :
           t >= 10 ? '#22d3ee' : t >= 3 ? '#38bdf8' : t >= 0 ? '#818cf8' : '#a855f7';
  }

  function pintar() {
    [].slice.call(document.querySelectorAll('#tk-t button')).forEach(function (b) {
      var on = b.dataset.t === tipo, c = b.dataset.t === 'max' ? '#fb923c' : '#38bdf8';
      b.style.background = on ? c : 'transparent'; b.style.color = on ? '#0b1220' : '#cbd5e1';
      b.style.borderColor = on ? c : 'rgba(148,163,184,.35)';
    });
    var l = $('tk-lista'); if (!l || !datos) return;
    $('tk-sub').textContent = (tipo === 'max' ? 'Máximas' : 'Mínimas') + ' de hoy desde las 00:00 · ' + NOMBRE[datos.provincia] + ' · ' + datos.actualizado + ' h';
    var fil = (tipo === 'max' ? datos.maximas : datos.minimas) || [];
    if (!fil.length) { l.innerHTML = '<div class="text-slate-400 py-2">Todavía no hay temperaturas registradas hoy en ' + esc(NOMBRE[datos.provincia]) + '.</div>'; return; }
    var vs = fil.map(function (e) { return e.valor; }), lo = Math.min.apply(null, vs), hi = Math.max.apply(null, vs), rango = Math.max(1, hi - lo);
    l.innerHTML = fil.map(function (e, k) {
      var c = color(e.valor), w = tipo === 'max' ? 20 + Math.round(80 * (e.valor - lo) / rango) : 20 + Math.round(80 * (hi - e.valor) / rango);
      return '<button type="button" data-k="' + k + '" style="display:flex;align-items:center;gap:8px;width:100%;text-align:left;padding:4px 2px;border-bottom:1px solid rgba(148,163,184,.12);background:transparent">' +
        '<span style="width:16px;color:#64748b;font:700 10px ui-monospace,monospace;text-align:right">' + (k + 1) + '</span>' +
        '<span style="flex:1;min-width:0"><span style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#e2e8f0;font-weight:600">' + esc(e.estacion) +
          ' <span style="color:#64748b;font-size:9px;font-weight:500">' + esc(e.fuente) + (e.hora ? ' · a las ' + esc(e.hora) : '') + viejo(e.ultimo_dato) + '</span></span>' +
          '<span style="display:block;height:4px;border-radius:3px;margin-top:3px;background:' + c + ';width:' + w + '%"></span></span>' +
        '<span style="font:800 12px ui-monospace,monospace;color:' + c + ';min-width:54px;text-align:right">' + e.valor.toFixed(1) + ' °C</span></button>';
    }).join('') + (datos.descartadas ? '<div class="text-[10px] text-slate-500 pt-2">' + datos.descartadas + ' estación(es) quedaron afuera por el control de calidad.</div>' : '');
    [].slice.call(l.querySelectorAll('button[data-k]')).forEach(function (b) {
      b.addEventListener('click', function () { irA(fil[+b.dataset.k]); });
    });
  }

  // Al tocar una estación se la selecciona en el mapa (la marca más cercana a menos de 3 km)
  function irA(e) {
    if (!e || typeof telemetriaMarkers === 'undefined') return;
    var mejor = null, dmin = 3;
    telemetriaMarkers.forEach(function (it) {
      var ll = it.marker && it.marker.getLatLng && it.marker.getLatLng(); if (!ll) return;
      var d = Math.hypot((ll.lat - e.lat) * 111, (ll.lng - e.lon) * 111 * Math.cos(e.lat * Math.PI / 180));
      if (d < dmin) { dmin = d; mejor = it; }
    });
    if (typeof mapTelemetria !== 'undefined') mapTelemetria.setView([e.lat, e.lon], Math.max(mapTelemetria.getZoom(), 10));
    if (mejor && typeof seleccionarEstacion === 'function') seleccionarEstacion(mejor.val, mejor.marker, false);
  }

  function iniciar(intento) {
    if (!crear()) { if ((intento || 0) < 20) setTimeout(function () { iniciar((intento || 0) + 1); }, 500); return; }
    var sel = $('sel-prov-tel'); if (sel) prov = sel.value || prov;
    var orig = window.cambiarProvincia;
    if (typeof orig === 'function' && !orig.__tk) {
      window.cambiarProvincia = function (p) { var r = orig.apply(this, arguments); if (p && p !== prov) { prov = p; cargar(); } return r; };
      window.cambiarProvincia.__tk = true;
    }
    cargar();
    clearInterval(timer); timer = setInterval(cargar, REFRESCO_MS);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(iniciar, 50); }); else setTimeout(iniciar, 50);
  window.MP_rankingTemp = { cargar: cargar };
})();
