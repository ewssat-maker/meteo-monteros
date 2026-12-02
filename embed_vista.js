/* Modo "monitor" para Nowcasting: index.html?embed=1&vista=radar|telemetria|cauces&...
   Abre la vista pedida a pantalla completa (solo el mapa), sin menú, sin carteles de alerta y sin sonido.
   Parámetros:
     vista=radar      radar=RMA11|RMA20|RMA15 (o "no")   campo=COLMAX|DBZH|ZDR|KDP|VRAD|RHOHV   goes=ir|vis|va
     vista=telemetria prov=tucuman|salta|catamarca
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
      var rad = (q.get('radar') || 'RMA11').toUpperCase();
      if (rad !== 'NO' && typeof RADARES !== 'undefined') {
        Object.keys(RADARES).forEach(function (c) { if (c !== rad && RADARES[c].activo) { try { toggleRadar(c, false); } catch (e) { } } });
        if (RADARES[rad] && !RADARES[rad].activo) { try { await toggleRadar(rad, true); } catch (e) { } }
        var ck = document.querySelector('input[type=checkbox][onchange*="' + rad + '"]'); if (ck) ck.checked = true;
        var CENTRO = { RMA11: [-27.50, -64.91], RMA20: [-24.74, -64.25], RMA15: [-29.95, -66.98] };
        if (CENTRO[rad]) setTimeout(function () { try { mapRadar.setView(CENTRO[rad], 7); } catch (e) { } }, 1500);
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
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
