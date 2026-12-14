/* Cauces de Ríos · Sensores simulados (modelo hidrológico de MetricPoint) y semáforo por cuenca.
   Solo AGREGA: no modifica los sensores reales ni su lógica (cauces_estado.js). Lee /api/cuencas/semaforo
   (simulados) y /api/alertas_rio (estado oficial de los reales, solo lectura). */
(function () {
  'use strict';
  var BACK = 'https://metricmoisture-backend.onrender.com';
  var COLOR = { verde: '#10b981', amarillo: '#eab308', naranja: '#f97316', rojo: '#ef4444', bordo: '#9f1239', sin_datos: '#64748b' };
  var NOMBRE = { verde: 'Normal', amarillo: 'Vigilancia', naranja: 'Alerta', rojo: 'Alerta severa', bordo: 'Emergencia', sin_datos: 'Sin datos' };
  var DE_MODELO = { normal: 'verde', vigilancia: 'amarillo', alerta: 'naranja' };
  var ORDEN_EST = { bordo: 0, rojo: 1, naranja: 2, amarillo: 3, verde: 4, sin_datos: 5 };
  // sensor SNIH del modelo -> estación del módulo Cauces (mismo sensor real)
  var REAL_A_CAUCE = { '10473': '33882', '10472': '32292', '10471': '32679', '10474': '10474' };
  var RIOS = ['Marapa', 'Chico', 'Gastona', 'Chirimayo', 'Seco'];
  var NIVEL = { embalse: 0, alta: 1, media: 2, desembocadura: 3, rp157: 4 };
  var datos = null, oficiales = {}, alias = {}, capa = null, ultima = 0;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var ls = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { } } };
  var verEnMapa = ls.get('mp_cauces_simulados') !== '0';

  function hora(iso) { try { return new Date(iso).toLocaleString('es-AR', { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Tucuman' }); } catch (e) { return ''; } }
  function oficial(idSnih) {
    var id = REAL_A_CAUCE[idSnih] || idSnih;
    return oficiales[id] || oficiales[alias[id]] || oficiales[idSnih] || null;
  }
  function estadoDe(p) {
    if (p.tipo === 'real') { var o = oficial(String(p.id)); return o ? (o.estado || 'sin_datos') : 'sin_datos'; }
    return DE_MODELO[p.estado] || 'sin_datos';
  }

  function panel() {
    var el = document.getElementById('cauce-semaforo');
    if (el) return el;
    var hist = document.getElementById('cauce-historial-lista');
    var ancla = hist && hist.closest('.glass-panel');
    if (!ancla) return null;
    el = document.createElement('div');
    el.id = 'cauce-semaforo';
    el.className = 'glass-panel p-4 rounded-3xl border-l-4 border-l-cyan-400 shadow-lg mb-4';
    el.innerHTML = '<div class="flex justify-between items-center mb-1 gap-2">' +
      '<span class="text-[10px] font-bold text-cyan-300 tracking-wider uppercase"><i class="fa-solid fa-traffic-light mr-1"></i>Semáforo por cuenca · reales y simulados</span>' +
      '<label class="flex items-center gap-1 text-[10px] font-bold text-slate-300 cursor-pointer"><input type="checkbox" id="cauce-sim-mapa" class="accent-cyan-400"> en el mapa</label></div>' +
      '<div id="cauce-semaforo-lista"><p class="text-[11px] text-slate-400 py-2">Cargando…</p></div>' +
      '<p class="text-[9px] leading-snug text-slate-500 mt-1.5">■ sensor real (estado oficial del módulo) · ◌ sensor simulado: caudal estimado por el modelo hidrológico de MetricPoint con lluvia de pluviómetros, radar y pronóstico; ' +
      'umbral simulado = crecida de 2 años (vigilancia) y 5 años (alerta). Es una estimación que se ajusta con cada crecida medida, no una medición. Herramienta orientativa: no reemplaza a Defensa Civil ni a los organismos oficiales.</p>';
    ancla.parentNode.insertBefore(el, ancla);
    var chk = el.querySelector('#cauce-sim-mapa');
    chk.checked = verEnMapa;
    chk.addEventListener('change', function () { verEnMapa = chk.checked; ls.set('mp_cauces_simulados', verEnMapa ? '1' : '0'); dibujarMapa(); });
    return el;
  }

  function fila(p) {
    var e = estadoDe(p), col = COLOR[e] || COLOR.sin_datos, real = p.tipo === 'real';
    var valor, detalle = '', resp = '', o = null;
    if (real) {
      o = oficial(String(p.id));
      valor = (o && o.valor != null) ? Number(o.valor).toFixed(2) + ' m' : (p.obs_ultima ? p.obs_ultima.nivel_m + ' m' : '—');
      if (p.subida_max48_m != null) detalle = 'modelo: subida máx. 48 h ' + p.subida_max48_m + ' m';
      if (e === 'sin_datos') resp = respaldo(p, o);
    } else {
      valor = (p.q_ahora_m3s != null ? p.q_ahora_m3s : '—') + ' m³/s';
      detalle = 'máx. 48 h ' + p.q_max48_m3s + ' m³/s' + (p.estado !== 'normal' && p.hora_max ? ' · ' + hora(p.hora_max) : '');
      if (p.lluvia_24h_mm != null) detalle += ' · lluvia 24 h ' + p.lluvia_24h_mm + ' / +48 h ' + p.lluvia_48h_pron_mm + ' mm';
    }
    return '<div class="flex items-start gap-2 py-1.5 border-b border-slate-700/60 last:border-0">' +
      '<span class="w-2.5 h-2.5 mt-1 shrink-0 ' + (real ? 'rounded-sm' : 'rounded-full') + '" style="background:' + (real ? col : 'transparent') + ';border:2px ' + (real ? 'solid' : 'dashed') + ' ' + col + '"></span>' +
      '<div class="min-w-0 flex-1"><p class="text-[12px] font-bold text-white leading-tight">' + esc(p.nombre) +
      ' <span class="text-[9px] font-bold px-1 rounded ' + (real ? 'bg-slate-700 text-slate-200' : 'bg-cyan-900/70 text-cyan-200') + '">' + (real ? 'REAL' : 'SIMULADO') + '</span></p>' +
      '<p class="text-[10px] text-slate-400 mt-0.5">' + esc(detalle) + '</p>' + resp + '</div>' +
      '<div class="text-right shrink-0"><p class="text-[11px] font-mono text-slate-200">' + esc(valor) + '</p>' +
      '<p class="text-[10px] font-bold" style="color:' + col + '">' + esc((real && o && o.etiqueta) || NOMBRE[e] || e) + '</p></div></div>';
  }

  // Sensor real caído o atrasado: respaldo simulado en el mismo lugar (solo estimación, con la lógica del modelo)
  function respaldo(p, o) {
    var me = DE_MODELO[p.estado] || 'verde', c = COLOR[me];
    var txt = (p.nivel_estimado_m != null ? 'nivel estimado ' + Number(p.nivel_estimado_m).toFixed(2) + ' m' : 'subida estimada ' + (p.subida_ahora_m != null ? p.subida_ahora_m + ' m sobre el nivel base' : '—')) +
      (p.subida_max48_m != null ? ' · máx. 48 h +' + p.subida_max48_m + ' m' + (p.estado !== 'normal' && p.hora_max ? ' (' + hora(p.hora_max) + ')' : '') : '');
    var por = o && o.dato_atrasado ? 'dato atrasado con lluvia o crecida en la cuenca' : 'sensor sin transmitir';
    return '<p class="text-[10px] mt-1 px-1.5 py-1 rounded border border-dashed" style="border-color:' + c + ';color:#cbd5e1">' +
      '<b style="color:' + c + '">◌ RESPALDO SIMULADO · ' + (NOMBRE[me] || me) + '</b> — ' + esc(txt) +
      '<br><span class="text-slate-500">' + esc(por) + '. Estimación del modelo corregida con el último dato del sensor; no es una medición.</span></p>';
  }

  function pintarLista() {
    var el = panel(); if (!el || !datos) return;
    var lista = el.querySelector('#cauce-semaforo-lista');
    var html = '';
    RIOS.forEach(function (rio) {
      var ps = datos.puntos.filter(function (p) { return p.rio === rio && p.tipo !== 'embalse'; })
        .sort(function (a, b) { return (NIVEL[a.nivel] || 9) - (NIVEL[b.nivel] || 9); });
      if (!ps.length) return;
      var peor = ps.map(estadoDe).sort(function (a, b) { return ORDEN_EST[a] - ORDEN_EST[b]; })[0];
      html += '<div class="mt-2 first:mt-0"><p class="text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5" style="color:' + (COLOR[peor] || '#94a3b8') + '">' +
        '<span class="w-2 h-2 rounded-full" style="background:' + (COLOR[peor] || '#64748b') + '"></span>Río ' + rio +
        '<span class="text-[9px] font-bold text-slate-500 normal-case tracking-normal">· de la montaña a la RP 157</span></p>' + ps.map(fila).join('') + '</div>';
    });
    lista.innerHTML = html + '<p class="text-[9px] text-slate-500 mt-1">Modelo emitido ' + esc(hora(datos.emitido)) + ' · se actualiza cada hora.</p>';
  }

  function dibujarMapa() {
    if (typeof mapCauces === 'undefined' || !mapCauces || !datos) return;
    if (!mapCauces.getPane('simPane')) { mapCauces.createPane('simPane').style.zIndex = 640; }
    if (capa) { capa.clearLayers(); } else { capa = L.layerGroup().addTo(mapCauces); }
    if (!verEnMapa) return;
    datos.puntos.forEach(function (p) {
      if (p.tipo === 'real' && estadoDe(p) === 'sin_datos') {
        var cr = COLOR[DE_MODELO[p.estado] || 'verde'];
        L.circleMarker([p.lat, p.lon], { pane: 'simPane', radius: 11, color: cr, weight: 2, dashArray: '2,3', fill: false })
          .bindPopup('<b>' + esc(p.nombre) + '</b><br><span style="color:#0891b2;font-weight:700">RESPALDO SIMULADO</span> (el sensor real no transmite) · ' + (NOMBRE[DE_MODELO[p.estado]] || '') +
            (p.nivel_estimado_m != null ? '<br>Nivel estimado: <b>' + Number(p.nivel_estimado_m).toFixed(2) + ' m</b>' : '') +
            (p.subida_max48_m != null ? '<br>Subida máxima próximas 48 h: ' + p.subida_max48_m + ' m' : '') +
            '<br><span style="color:#64748b;font-size:10px">Estimación del modelo corregida con el último dato del sensor; no es una medición.</span>')
          .addTo(capa);
        return;
      }
      if (p.tipo !== 'simulado') return;
      var col = COLOR[estadoDe(p)] || COLOR.sin_datos;
      L.circleMarker([p.lat, p.lon], { pane: 'simPane', radius: 7, color: col, weight: 3, dashArray: '3,2', fillColor: '#05080f', fillOpacity: 0.85 })
        .bindPopup('<b>' + esc(p.nombre) + '</b><br><span style="color:#0891b2;font-weight:700">SENSOR SIMULADO</span> · ' + (NOMBRE[estadoDe(p)] || '') +
          '<br>Caudal estimado: <b>' + p.q_ahora_m3s + ' m³/s</b><br>Máximo próximas 48 h: ' + p.q_max48_m3s + ' m³/s (' + esc(hora(p.hora_max)) + ')' +
          (p.umbrales ? '<br>Umbrales: vigilancia ' + p.umbrales.vigilancia_m3s + ' · alerta ' + p.umbrales.alerta_m3s + ' m³/s' : '') +
          (p.lluvia_24h_mm != null ? '<br>Lluvia en su cuenca: 24 h ' + p.lluvia_24h_mm + ' mm · próximas 48 h ' + p.lluvia_48h_pron_mm + ' mm' : '') +
          '<br><span style="color:#64748b;font-size:10px">Estimación del modelo hidrológico, no medición.</span>')
        .addTo(capa);
    });
  }

  async function cargar() {
    try {
      var r = await Promise.all([fetch(BACK + '/api/cuencas/semaforo', { cache: 'no-store' }), fetch(BACK + '/api/alertas_rio', { cache: 'no-store' })]);
      var j = await r[0].json(), a = await r[1].json().catch(function () { return {}; });
      oficiales = (a && a.alertas) || {}; alias = (a && a.alias) || {};
      if (!j.listo) { var el = panel(); if (el) el.querySelector('#cauce-semaforo-lista').innerHTML = '<p class="text-[11px] text-slate-400 py-2">El modelo todavía no emitió su primera corrida.</p>'; return; }
      datos = j; pintarLista(); dibujarMapa();
    } catch (e) { /* backend reiniciando: se reintenta */ }
  }
  function visible() { var v = document.getElementById('vista-cauces'); return v && !v.classList.contains('hidden'); }
  setInterval(function () {
    if (!visible()) return;
    panel();
    if (Date.now() - ultima > 10 * 60000) { ultima = Date.now(); cargar(); }
    else if (datos && capa === null) dibujarMapa();
  }, 2000);
  // los marcadores reales se recrean al cambiar de provincia: los simulados se vuelven a dibujar encima
  ['cargarCauces'].forEach(function (n) {
    var orig = window[n]; if (typeof orig !== 'function') return;
    window[n] = function () { var r = orig.apply(this, arguments); setTimeout(dibujarMapa, 300); return r; };
  });
})();
