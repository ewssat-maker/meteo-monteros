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
  var REAL_A_CAUCE = { '10473': '33882', '10472': '32292', '10471': '32679', '10474': '10474', '10475': '10475' };
  var RIOS = ['Salí', 'Lules', 'Los Sosa', 'Pueblo Viejo', 'Marapa', 'Chico', 'Gastona', 'Chirimayo', 'Seco'];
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
      if (p.lluvia_24h_mm != null) detalle += ' · lluvia 24 h ' + p.lluvia_24h_mm + (p.lluvia_48h_pron_mm != null ? ' / +48 h ' + p.lluvia_48h_pron_mm : '') + ' mm';
      if (p.q_ahora_rango_m3s) detalle = 'ahora entre ' + p.q_ahora_rango_m3s[0] + ' y ' + p.q_ahora_rango_m3s[1] + ' m³/s · máximo entre ' + p.q_max48_rango_m3s[0] + ' y ' + p.q_max48_rango_m3s[1] + ' · ' + detalle;
      if (p.emitido) detalle += ' · calculado ' + hora(p.emitido);
      if (p.sensor_real_ultima) detalle += ' · última altura del sensor real ' + Number(p.sensor_real_ultima.nivel_m).toFixed(2) + ' m (' + hora(p.sensor_real_ultima.ts) + ')';
      if (p.desborde_informado) resp = '<p class="text-[10px] mt-1 font-bold" style="color:' + COLOR.naranja + '">Desborde informado (' + esc(hora(p.desborde_informado)) + '): manda el reporte, no el modelo.</p>';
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
        '<span class="text-[9px] font-bold text-slate-500 normal-case tracking-normal">· ' + (rio === 'Salí' ? 'Simoca, RP 157 · respaldo estimado con la lluvia de Famaillá, Monteros y la capital · ajustado con un mes de datos · no incluye El Cadillal' : rio === 'Lules' ? 'quebrada y ciudad de Lules · sin calibración propia, umbrales llevados de ríos vecinos' : rio === 'Los Sosa' ? 'RP 307 km 19 · umbrales llevados de ríos vecinos · no incluye el agua que largue el dique La Angostura' : rio === 'Pueblo Viejo' ? 'Monteros · umbrales llevados de ríos vecinos · no incluye el agua de lluvia que se junta en la ciudad' : 'de la montaña a la RP 157') + '</span></p>' + ps.map(fila).join('') + '</div>';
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
          (p.desborde_informado ? '<br><b style="color:#ea580c">Desborde informado: ' + esc(hora(p.desborde_informado)) + '</b>' : '') +
          '<br>Caudal estimado: <b>' + p.q_ahora_m3s + ' m³/s</b>' + (p.q_ahora_rango_m3s ? ' (entre ' + p.q_ahora_rango_m3s[0] + ' y ' + p.q_ahora_rango_m3s[1] + ')' : '') + '<br>Máximo próximas 48 h: ' + p.q_max48_m3s + ' m³/s (' + esc(hora(p.hora_max)) + ')' +
          (p.umbrales ? '<br>Umbrales: vigilancia ' + p.umbrales.vigilancia_m3s + ' · alerta ' + p.umbrales.alerta_m3s + ' m³/s' : '') +
          (p.lluvia_24h_mm != null ? '<br>Lluvia en su cuenca: 24 h ' + p.lluvia_24h_mm + ' mm' + (p.lluvia_48h_pron_mm != null ? ' · próximas 48 h ' + p.lluvia_48h_pron_mm + ' mm' : '') : '') +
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
  // ======================= Pestañas "Sensor real | Sensor simulado" en el panel de la estación =======================
  // Solo se AGREGA una vista: con "Sensor simulado" se muestran el mismo panel, la misma tarjeta de alerta y el mismo
  // gráfico, con los MISMOS umbrales oficiales, pero con el nivel que estima el modelo (anclado al último dato real).
  // Al volver a "Sensor real" se recarga la estación como siempre.
  var MODELO_DE = { '10474': '10474', '10473': '10473', '33882': '10473', '10472': '10472', '32292': '10472', '10471': '10471', '32679': '10471', '10475': '10475' };
  var ACCION = { verde: 'Seguimiento rutinario.', amarillo: 'Aumentar el monitoreo y verificar las lluvias en la cuenca.',
    naranja: 'Notificar a los responsables y preparar el protocolo preventivo.', rojo: 'Activar la coordinación operativa y evaluar evacuación preventiva.',
    bordo: 'Evaluación inmediata por la autoridad competente.' };
  var vista = 'real', serieReal = null, alertaReal = null, enSim = false, ultimoId = null;
  function el(id) { return document.getElementById(id); }
  function idActual() { return (typeof cauceActualVal !== 'undefined' && cauceActualVal) ? String(cauceActualVal.id) : null; }

  ['renderGraficoCauce', 'renderAlertaCauce'].forEach(function (n) {
    var orig = window[n]; if (typeof orig !== 'function') return;
    window[n] = function () {
      if (!enSim) { if (n === 'renderGraficoCauce') serieReal = arguments[0]; else alertaReal = arguments[0]; }
      return orig.apply(this, arguments);
    };
  });

  function barra() {
    var b = el('cauce-tabs');
    if (!b) {
      var st = el('status-cauces'); if (!st) return null;
      b = document.createElement('div');
      b.id = 'cauce-tabs';
      b.className = 'hidden flex bg-slate-800/80 p-1 rounded-xl border border-slate-700 gap-1';
      b.innerHTML = '<button data-v="real" class="flex-1 py-2 text-xs font-black uppercase tracking-wider rounded-lg transition-all">■ Sensor real</button>' +
        '<button data-v="sim" class="flex-1 py-2 text-xs font-black uppercase tracking-wider rounded-lg transition-all">◌ Sensor simulado</button>';
      st.parentNode.insertBefore(b, st.nextSibling);
      [].forEach.call(b.querySelectorAll('button'), function (x) { x.onclick = function () { cambiarVista(x.dataset.v); }; });
    }
    return b;
  }
  function pintarBarra() {
    var b = barra(); if (!b) return;
    var id = idActual(), ok = id && MODELO_DE[id];
    b.classList.toggle('hidden', !ok);
    [].forEach.call(b.querySelectorAll('button'), function (x) {
      var on = x.dataset.v === vista;
      x.className = 'flex-1 py-2 text-xs font-black uppercase tracking-wider rounded-lg transition-all ' +
        (on ? (x.dataset.v === 'sim' ? 'bg-cyan-400 text-slate-900 shadow' : 'bg-blue-500 text-slate-900 shadow') : 'text-slate-400 hover:text-white');
    });
  }
  var sincOrig = window.sincronizarCauce;
  if (typeof sincOrig === 'function') {
    window.sincronizarCauce = function () {
      if (idActual() !== ultimoId) { ultimoId = idActual(); vista = 'real'; }   // otra estación: primero su dato real (ancla)
      if (vista === 'sim' && idActual() && MODELO_DE[idActual()]) { pintarBarra(); return mostrarSimulado(); }
      vista = 'real'; enSim = false; pintarBarra();
      return sincOrig.apply(this, arguments);
    };
  }
  function cambiarVista(v) {
    vista = v; pintarBarra();
    if (v === 'real') { enSim = false; return sincOrig && sincOrig(); }
    mostrarSimulado();
  }

  function interp(serie, t) {           // serie: [[ms, valor]] horaria
    if (!serie.length) return null;
    if (t <= serie[0][0]) return serie[0][1];
    for (var i = 1; i < serie.length; i++) if (serie[i][0] >= t) {
      var a = serie[i - 1], b = serie[i], f = (t - a[0]) / (b[0] - a[0]); return a[1] + f * (b[1] - a[1]);
    }
    return serie[serie.length - 1][1];
  }
  function fh(ms) { return new Date(ms).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Argentina/Buenos_Aires' }); }

  async function mostrarSimulado() {
    var id = idActual(), pid = id && MODELO_DE[id];
    if (!pid) return;
    enSim = true;
    var sb = el('status-cauces');
    sb.className = 'text-xs text-center text-cyan-300 bg-cyan-950/80 border border-cyan-500/30 py-2 px-3 rounded-xl shadow-lg';
    sb.innerHTML = '<i class="fa-solid fa-spinner animate-spin mr-1"></i> Calculando el sensor simulado...';
    try {
      var r = await Promise.all([fetch(BACK + '/api/cuencas/sensor_simulado/' + pid, { cache: 'no-store' }), fetch(BACK + '/api/alertas_rio', { cache: 'no-store' })]);
      var S = await r[0].json(), A = await r[1].json().catch(function () { return {}; });
      if (vista !== 'sim' || idActual() !== id) return;
      if (!S.listo) throw new Error(S.error || 'el modelo todavía no emitió su corrida');
      var al = ((A && A.alertas) || {})[id] || ((A && A.alertas) || {})[(A.alias || {})[id]] || alertaReal || {};
      var umbrales = (al.umbrales || []).slice().sort(function (x, y) { return x.valor - y.valor; });
      // subida simulada (m sobre la base) por hora
      var t0 = new Date(S.t0).getTime(), sub = S.subida_m.map(function (v, k) { return [t0 + k * 3600000, v]; });
      var tAhora = t0 + S.k_ahora * 3600000;
      // ancla: último dato real (serie mostrada o última lectura de la alerta) -> nivel base
      var ancla = null;
      if (serieReal && serieReal.length) {
        for (var i = serieReal.length - 1; i >= 0; i--) { var q = serieReal[i]; if (q && q[1] != null && isFinite(q[1])) { ancla = [new Date(q[0]).getTime(), Number(q[1])]; break; } }
      }
      if (!ancla && al.ultimo_valor != null && al.fecha) ancla = [new Date(al.fecha).getTime(), Number(al.ultimo_valor)];
      var base = ancla ? ancla[1] - interp(sub, ancla[0]) : (al.nivel_base != null ? Number(al.nivel_base) : null);
      if (base == null) throw new Error('no hay ningún dato real para anclar la simulación');
      var nivel = sub.map(function (p) { return [p[0], base + p[1]]; });
      var nAhora = interp(nivel, tAhora), n24 = interp(nivel, tAhora - 24 * 3600000);
      var futuro = nivel.filter(function (p) { return p[0] > tAhora; });
      var maxF = futuro.reduce(function (m, p) { return p[1] > m[1] ? p : m; }, [tAhora, nAhora]);
      // estado con los MISMOS umbrales oficiales
      var est = 'verde';
      umbrales.forEach(function (u) { if (nAhora >= u.valor) est = u.id; });
      var estMax = 'verde';
      umbrales.forEach(function (u) { if (maxF[1] >= u.valor) estMax = u.id; });
      var prox = umbrales.find(function (u) { return u.valor > nAhora; });
      var aviso = ['SENSOR SIMULADO: nivel estimado por el modelo hidrológico de MetricPoint, anclado al último dato real' + (ancla ? ' (' + fh(ancla[0]) + ', ' + ancla[1].toFixed(2) + ' m)' : '') + '. No es una medición.'];
      if (estMax !== est || maxF[1] > nAhora + 0.05) aviso.push('Próximas 48 h: puede llegar a ' + maxF[1].toFixed(2) + ' m (' + (NOMBRE[estMax] || estMax) + ') hacia el ' + fh(maxF[0]) + '.');
      if (S.aporte_externo) aviso.push('Incluye el aporte del ' + S.aporte_externo.nombre + ': lluvia 24 h ' + S.aporte_externo.lluvia_24h_mm + ' mm (cuenca aproximada).');
      if (S.reportes_manuales) aviso.push('Incluye ' + S.reportes_manuales + ' reporte(s) de lluvia extraoficiales cargados por el administrador.');
      if (S.lluvia_24h_mm != null) aviso.push('Lluvia en la cuenca propia: 24 h ' + S.lluvia_24h_mm + ' mm · próximas 48 h ' + S.lluvia_48h_pron_mm + ' mm.');
      var col = COLOR[est] || '#10b981';
      // panel con el mismo formato
      el('val-cauce-nivel').innerText = nAhora.toFixed(2);
      el('cauce-fecha').innerText = 'simulado · ' + fh(tAhora);
      var d24 = nAhora - n24;
      el('val-cauce-tendencia').innerText = (d24 > 0.05 ? '▲ Creciente' : (d24 < -0.05 ? '▼ Descendente' : '■ Estable')) + ' (' + (d24 > 0 ? '+' : '') + d24.toFixed(2) + ' m/24 h)';
      el('val-cauce-precedente').innerText = n24.toFixed(2);
      window.renderAlertaCauce({
        estado: est, etiqueta: (NOMBRE[est] || est) + ' · simulado', color: col, accion: ACCION[est] || '',
        mensaje: 'Sensor simulado (respaldo mientras el sensor real no transmite)',
        valor_confirmado: nAhora, max_24h: Math.max.apply(null, nivel.filter(function (p) { return p[0] > tAhora - 86400000 && p[0] <= tAhora; }).map(function (p) { return p[1]; })),
        proximo: prox ? { nombre: prox.nombre, valor: prox.valor, falta_m: prox.valor - nAhora } : null,
        aviso: aviso, modo: 'nivel', umbrales: umbrales
      });
      window.renderGraficoCauce(nivel.map(function (p) { return [new Date(p[0]).toISOString(), p[1]]; }), null, umbrales);
      decorarGrafico(nivel, tAhora, ancla);
      var pie = el('cauce-grafico-pie');
      if (pie) pie.textContent = 'Sensor simulado (modelo MetricPoint) con los mismos umbrales del sensor real' + (umbrales.length ? ': ' + umbrales.map(function (u) { return u.nombre + ' ' + Number(u.valor).toFixed(2) + ' m'; }).join(' · ') : '') +
        '. Zona sombreada: pronóstico 48 h. Punto blanco: último dato real.';
      sb.className = 'text-xs text-center text-cyan-300 bg-cyan-950/80 border border-cyan-500/30 py-2 px-3 rounded-xl shadow-lg';
      sb.innerHTML = '<i class="fa-solid fa-wave-square mr-1"></i> <b>' + esc(cauceActualVal.txt) + '</b> • SENSOR SIMULADO • modelo ' + esc(fh(new Date(S.emitido).getTime())) + ' • no es una medición';
    } catch (e) {
      if (vista !== 'sim' || idActual() !== id) return;
      sb.className = 'text-xs text-center text-amber-300 bg-amber-950/80 border border-amber-500/30 py-2 px-3 rounded-xl shadow-lg';
      sb.innerHTML = '<i class="fa-solid fa-triangle-exclamation mr-1"></i> Sensor simulado no disponible: ' + esc(e.message);
    }
  }
  // sombrea el pronóstico y marca el último dato real sobre el mismo gráfico (mismas escalas que renderGraficoCauce)
  function decorarGrafico(nivel, tAhora, ancla) {
    var svg = el('cauce-svg'); if (!svg || nivel.length < 2) return;
    var W = 340, H = 230, m = { l: 40, r: 12, t: 12, b: 30 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
    var t0 = nivel[0][0], t1 = Math.max(nivel[nivel.length - 1][0], Date.now());
    var vs = nivel.map(function (p) { return p[1]; }), vmin = Math.min.apply(null, vs), vmax = Math.max.apply(null, vs);
    var aire = Math.max(0.05, (vmax - vmin) * 0.12), y0 = vmin - aire, y1 = vmax + aire;
    var X = function (t) { return m.l + (t - t0) / (t1 - t0) * iw; }, Y = function (v) { return m.t + (1 - (v - y0) / (y1 - y0)) * ih; };
    var ns = 'http://www.w3.org/2000/svg', g = document.createElementNS(ns, 'g');
    var xa = X(tAhora);
    g.innerHTML = '<rect x="' + xa + '" y="' + m.t + '" width="' + Math.max(0, W - m.r - xa) + '" height="' + ih + '" fill="#22d3ee" fill-opacity="0.07"/>' +
      '<text x="' + (xa + 4) + '" y="' + (m.t + ih - 4) + '" font-size="8" fill="#67e8f9">pronóstico</text>' +
      (ancla && ancla[0] >= t0 && ancla[0] <= t1 ? '<circle cx="' + X(ancla[0]) + '" cy="' + Y(ancla[1]) + '" r="3.5" fill="#fff" stroke="#0f172a" stroke-width="1.5"/>' : '');
    var capa = el('cauce-cursor'); svg.insertBefore(g, capa || null);
  }
  setInterval(function () { if (visible()) pintarBarra(); }, 1500);

  // los marcadores reales se recrean al cambiar de provincia: los simulados se vuelven a dibujar encima
  ['cargarCauces'].forEach(function (n) {
    var orig = window[n]; if (typeof orig !== 'function') return;
    window[n] = function () { var r = orig.apply(this, arguments); setTimeout(dibujarMapa, 300); return r; };
  });
})();
