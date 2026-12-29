/* Modo "monitor" para Nowcasting: index.html?embed=1&vista=radar|telemetria|cauces&...
   Abre la vista pedida a pantalla completa (solo el mapa), sin menú, sin carteles de alerta y sin sonido.
   Parámetros:
     vista=radar      radar=NOA|RMA11|RMA20|RMA15 (o "no")   campo=COLMAX|DBZH|ZDR|KDP|VRAD|RHOHV   goes=ir|vis|va|tope|radar
     vista=telemetria prov=tucuman|salta|catamarca|jujuy
     vista=cauces     prov=tucuman|salta
   Sin ?embed=1 este archivo no hace nada. */
(function () {
  'use strict';
  var q = new URLSearchParams(location.search);
  if (q.get('embed') !== '1') return;
  window.__mpEmbed = true;
  var vista = (q.get('vista') || 'radar').toLowerCase();
  var CAJA = { radar: 'rad-mapa-caja', telemetria: 'tel-mapa-caja', cauces: 'cau-mapa-caja' }[vista] || 'rad-mapa-caja';

  var css = document.createElement('style');
  css.textContent =
    'html,body{overflow:hidden!important;background:#05080f!important}' +
    '#splash-screen,header,#alerta-global,[role="alert"],footer,.cau-col,.cau-cabecera,#vista-menu{display:none!important}' +
    '#' + CAJA + '{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-height:none!important;' +
    'min-height:0!important;z-index:9000!important;border-radius:0!important;margin:0!important;top:0!important}' +
    'body>*:not(main){visibility:visible}';
  document.head.appendChild(css);

  function esperar(cond, ms) {
    return new Promise(function (ok) {
      var t0 = Date.now(), iv = setInterval(function () {
        var r = false; try { r = cond(); } catch (e) { }
        if (r || Date.now() - t0 > (ms || 20000)) { clearInterval(iv); ok(r); }
      }, 250);
    });
  }
  function avisar(txt) {
    var d = document.createElement('div');
    d.style.cssText = 'position:fixed;left:10px;top:10px;z-index:9500;background:rgba(5,8,15,.85);border:1px solid #1e3a5f;color:#94a3b8;font:600 11px Inter,system-ui,sans-serif;padding:4px 8px;border-radius:8px;pointer-events:none';
    d.textContent = txt; document.body.appendChild(d);
  }

  async function iniciar() {
    await esperar(function () { return typeof cambiarVista === 'function'; });
    var map = { radar: 'vista-radar', telemetria: 'vista-telemetria', cauces: 'vista-cauces' }[vista] || 'vista-radar';
    try { cambiarVista(map); } catch (e) { }
    // El mapa se saca de su columna y pasa a ocupar toda la ventana; el resto de la página queda oculto
    var caja = document.getElementById(CAJA);
    if (caja && caja.parentNode !== document.body) document.body.appendChild(caja);
    var ocultar = document.createElement('style');
    ocultar.textContent = 'main{display:none!important}';
    document.head.appendChild(ocultar);
    var refrescar = function (m) { setTimeout(function () { try { m && m.invalidateSize(); } catch (e) { } }, 400); };

    if (vista === 'radar') {
      await esperar(function () { return typeof mapRadar !== 'undefined' && mapRadar && typeof toggleRadar === 'function'; });
      refrescar(mapRadar);
      var campo = (q.get('campo') || 'COLMAX').toUpperCase();
      if (campo !== 'COLMAX' && typeof cambiarCampoRadar === 'function') { try { await cambiarCampoRadar(campo); } catch (e) { } }
      var rad = (q.get('radar') || 'NOA').toUpperCase();
      if (rad !== 'NO' && typeof RADARES !== 'undefined') {
        if (RADARES[rad]) {
          if (!RADARES[rad].activo) { try { await toggleRadar(rad, true, false); } catch (e) { } }
          var ck = document.getElementById('chk-' + rad); if (ck) ck.checked = true;
        } else {                                             // Radar NOA, con su respaldo
          try { VIGIA.abrir(true); } catch (e) { }
          await esperar(function () { return VIGIA.encendido(); }, 20000);
        }
        var CENTRO = { RMA11: [-27.50, -64.91], RMA20: [-24.74, -64.25], RMA15: [-29.95, -66.98] };
        if (!CENTRO[rad]) CENTRO[rad] = [-25.6, -65.2];
        setTimeout(function () { try { mapRadar.setView(CENTRO[rad], 7); } catch (e) { } }, 1500);
      }
      var g = (q.get('goes') || '').toLowerCase();
      if (g) {
        await esperar(function () { return document.querySelector('#goes-btns button[data-b="' + g + '"]'); }, 20000);
        var b = document.querySelector('#goes-btns button[data-b="' + g + '"]'); if (b) b.click();
      }
    } else if (vista === 'telemetria') {
      await esperar(function () { return typeof mapTelemetria !== 'undefined' && mapTelemetria; });
      var p = (q.get('prov') || 'tucuman').toLowerCase();
      if (typeof cambiarProvincia === 'function') { try { cambiarProvincia(p); } catch (e) { } }
      refrescar(mapTelemetria);
    } else if (vista === 'cauces') {
      await esperar(function () { return typeof mapCauces !== 'undefined' && mapCauces; });
      var pc = (q.get('prov') || 'tucuman').toLowerCase();
      if (typeof cambiarProvinciaCauces === 'function') { try { cambiarProvinciaCauces(pc); } catch (e) { } }
      refrescar(mapCauces);
    }
    window.addEventListener('resize', function () {
      [typeof mapRadar !== 'undefined' && mapRadar, typeof mapTelemetria !== 'undefined' && mapTelemetria, typeof mapCauces !== 'undefined' && mapCauces]
        .forEach(function (m) { try { m && m.invalidateSize(); } catch (e) { } });
    });
    if (q.get('etiqueta')) avisar(q.get('etiqueta'));
    if (q.get('menu') === '1') instalarApi();
    // botones flotantes del panel (Pronóstico/Riego, sonido, instalar): fuera del monitor
    var limpiar = function () {
      var caja = document.getElementById(CAJA);
      [].forEach.call(document.body.querySelectorAll('body > *'), function (el) {
        if (el === caja || el.contains(caja) || el.tagName === 'SCRIPT' || el.tagName === 'STYLE') return;
        if (getComputedStyle(el).position === 'fixed') el.style.setProperty('display', 'none', 'important');
      });
    };
    limpiar(); [1500, 4000, 10000].forEach(function (t) { setTimeout(limpiar, t); });
  }
  /* ---------- Control desde Nowcasting (?menu=1) ----------
     Los botones que el mapa tiene arriba a la derecha (fondo, seguir celdas) y el zoom pasan al menú del monitor,
     así el mapa queda limpio. Nowcasting los maneja con window.__mpMon (misma página, mismo origen). */
  function instalarApi() {
    var st = document.createElement('style');
    st.textContent =
      '#' + CAJA + ' .leaflet-top.leaflet-right, #' + CAJA + ' .leaflet-control-zoom{display:none!important}' +
      '#rad-leyenda{transform:scale(.86);transform-origin:top left}' +
      '#mp-anim-flot{position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:9600;width:min(560px,calc(100vw - 24px));' +
      'background:rgba(5,8,15,.88);border:1px solid rgba(56,189,248,.3);border-radius:14px;padding:8px 10px;backdrop-filter:blur(8px)}' +
      '#mp-anim-flot #radar-anim{font-size:11px}';
    document.head.appendChild(st);
    var anim = { flot: null, origen: null };
    function radarOn(code) { try { return !!(RADARES[code] && RADARES[code].activo); } catch (e) { return false; } }
    function esNoa() { return (q.get('radar') || 'NOA').toUpperCase() === 'NOA'; }
    function goesActual() { return (window.MP_GOES && MP_GOES.activas().filter(function (b) { return !(esNoa() && b === 'radar'); })[0]) || ''; }
    function opGoes() { return window.MP_GOES ? MP_GOES.opacidad() : 80; }
    // Botón Alertas al lado de Rayos (abajo a la izquierda). El foquito del módulo Radar no se usa acá.
    var btnAl = null;
    function pintarAlertas() { if (btnAl) btnAl.classList.toggle('on', !!(window.MPAvisos && MPAvisos.activas())); }
    if (vista === 'radar') esperar(function () { return window.MPAvisos && document.querySelector('#' + CAJA + ' .ry-btn'); }, 60000).then(function (ry) {
      if (!ry) return;
      ry = document.querySelector('#' + CAJA + ' .ry-btn');
      var fila = document.createElement('div'); fila.style.cssText = 'display:flex;gap:6px';
      ry.parentNode.insertBefore(fila, ry); fila.appendChild(ry);
      btnAl = document.createElement('button'); btnAl.type = 'button'; btnAl.className = 'ry-btn'; btnAl.id = 'mon-alertas'; btnAl.textContent = '📍 Alertas';
      btnAl.title = 'Localidades que podría alcanzar la tormenta en los próximos 60 min';
      btnAl.onclick = function () {
        var on = !MPAvisos.activas(); window.__mpMon.alertas(on);
        try { parent.postMessage({ mpMon: 'opc', mon: q.get('mon'), k: 'alertas', v: on }, location.origin); } catch (e) { }
      };
      fila.appendChild(btnAl); pintarAlertas(); setInterval(pintarAlertas, 2000);
    });
    window.__mpMon = {
      vista: vista,
      estado: function () {
        var o = { vista: vista, fondo: (function () { try { return localStorage.getItem('mp_mapa_modo') || 'oscuro'; } catch (e) { return 'oscuro'; } })() };
        if (vista === 'radar') {
          o.campo = (typeof RADAR_CAMPO !== 'undefined') ? RADAR_CAMPO : 'COLMAX';
          o.opacidad = (typeof radarOpacidad !== 'undefined') ? Math.round(radarOpacidad * 100) : 70;
          o.radares = { RMA11: radarOn('RMA11'), RMA20: radarOn('RMA20'), RMA15: radarOn('RMA15') };
          o.goes = goesActual(); o.goesOp = opGoes();
          o.anim = !!anim.flot;
          o.leyenda = !(document.getElementById('rad-leyenda') || { style: {} }).dataset.oculta;
          try { o.seguirRadar = localStorage.getItem('mp_seguir_radar') !== '0'; } catch (e) { o.seguirRadar = true; }
          o.limpio = !!(window.MPRadarLimpio && MPRadarLimpio.activo());
          o.alertas = !!(window.MPAvisos && MPAvisos.activas());
          var cs = document.getElementById('chk-sat-celdas'); o.seguirSat = cs ? cs.checked : false;
        }
        return o;
      },
      campo: function (v) { var s = document.getElementById('sel-campo'); if (s) s.value = v; return cambiarCampoRadar(v); },
      opacidad: function (v) { cambiarOpacidadRadar(v); },
      radar: async function (code, on) { var ck = document.getElementById('chk-' + code); if (ck) ck.checked = on; await toggleRadar(code, on, esNoa()); },
      goes: function (b) {
        if (!window.MP_GOES) return;
        if (!esNoa()) return MP_GOES.solo(b || '');
        MP_GOES.activas().forEach(function (x) { if (x !== 'radar' && x !== b) MP_GOES.prender(x, false); });      // el Radar NOA queda siempre
        if (b) MP_GOES.prender(b, true);
      },
      goesOp: function (v) { if (window.MP_GOES) MP_GOES.opacidad(+v); },
      seguirRadar: function (on) { try { localStorage.setItem('mp_seguir_radar', on ? '1' : '0'); } catch (e) { } window.dispatchEvent(new CustomEvent('mp-seguir-radar', { detail: { on: on, desde: 'mapa' } })); },
      seguirSat: function (on) { window.dispatchEvent(new CustomEvent('mp-seguir-sat', { detail: { on: on } })); },
      alertas: function (on) { if (window.MPAvisos) MPAvisos.activar(on, true); pintarAlertas(); },
      limpio: function (on) { var c = document.getElementById('chk-radar-limpio'); if (c) c.checked = on; return cambiarRadarLimpio(on); },
      leyenda: function (on) { var l = document.getElementById('rad-leyenda'); if (!l) return; if (on) { delete l.dataset.oculta; l.style.removeProperty('display'); } else { l.dataset.oculta = '1'; l.style.setProperty('display', 'none', 'important'); } },
      fondo: function (m) {
        if (vista === 'radar' && typeof cambiarModoMapaRadar === 'function') return cambiarModoMapaRadar(m);
        var b = document.querySelector('#' + CAJA + ' [data-modo="' + m + '"]'); if (b) b.click();
      },
      animacion: function (on) {
        var w = document.getElementById('radar-anim'); if (!w) return;
        if (on && !anim.flot) {
          anim.origen = w.parentNode; anim.flot = document.createElement('div'); anim.flot.id = 'mp-anim-flot';
          anim.flot.appendChild(w); document.body.appendChild(anim.flot);
          var n = 0, iv = setInterval(function () {      // arranca apenas estén cargadas las imágenes
            var p = w.querySelector('[data-ra="play"]');
            if (!anim.flot || ++n > 40) return clearInterval(iv);
            if (p && !p.disabled) { clearInterval(iv); if (p.textContent !== '⏸') p.click(); }
          }, 500);
        } else if (!on && anim.flot) {
          var pp = w.querySelector('[data-ra="play"]'); if (pp && /❚|⏸|Pausa/.test(pp.textContent + pp.getAttribute('aria-label'))) pp.click();
          anim.origen.appendChild(w); anim.flot.remove(); anim.flot = null;
        }
      },
      centrar: function (code) {
        var C = { RMA11: [-27.50, -64.91], RMA20: [-24.74, -64.25], RMA15: [-29.95, -66.98] };
        try { if (C[code]) mapRadar.setView(C[code], 7); } catch (e) { }
      },
      zoom: function (d) { var m = vista === 'radar' ? mapRadar : vista === 'telemetria' ? mapTelemetria : mapCauces; try { d > 0 ? m.zoomIn() : m.zoomOut(); } catch (e) { } }
    };
    try { parent.postMessage({ mpMon: 'listo', mon: q.get('mon') }, location.origin); } catch (e) { }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
