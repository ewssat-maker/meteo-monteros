/* Marca de agua discreta en todos los mapas: "MetricPoint · Clivanta360" abajo al centro.
   Así una captura de pantalla (celular o computadora) conserva el origen del producto.
   Se engancha a cada mapa Leaflet al crearse; en páginas sin Leaflet se puede llamar MP_marcaAgua(elemento). */
(function () {
  'use strict';
  var TXT = 'MetricPoint · Clivanta360';

  function css() {
    if (document.getElementById('mp-marca-css')) return;
    var s = document.createElement('style'); s.id = 'mp-marca-css';
    s.textContent =
      '.mp-marca{position:absolute;left:50%;bottom:5px;transform:translateX(-50%);z-index:650;pointer-events:none;user-select:none;' +
      'font:600 9.5px/1 Inter,system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:rgba(255,255,255,.62);white-space:nowrap;' +
      'text-shadow:0 0 2px rgba(0,0,0,.85),0 1px 3px rgba(0,0,0,.6);padding:2px 8px;border-radius:999px;background:rgba(2,6,23,.22)}' +
      '.mp-marca b{font-weight:800;color:rgba(255,255,255,.78)}' +
      '.mp-marca i{font-style:normal;color:rgba(56,189,248,.85)}' +
      '@media (max-width:640px){.mp-marca{font-size:8.5px;letter-spacing:.1em;bottom:4px}}' +
      '@media print{.mp-marca{color:rgba(0,0,0,.55);text-shadow:none;background:transparent}}';
    document.head.appendChild(s);
  }

  function poner(el) {
    if (!el || el.querySelector(':scope > .mp-marca')) return;
    css();
    var d = document.createElement('div');
    d.className = 'mp-marca';
    d.setAttribute('aria-hidden', 'true');
    d.innerHTML = '<b>MetricPoint</b> · Clivanta<i>360</i>';
    d.title = TXT;
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    el.appendChild(d);
  }

  window.MP_marcaAgua = poner;
  if (window.L && L.Map && L.Map.addInitHook) {
    L.Map.addInitHook(function () { poner(this.getContainer()); });
  }
})();
