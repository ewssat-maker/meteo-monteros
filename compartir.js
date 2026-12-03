/* Compartir / descargar / enviar un resumen desde cualquier módulo de MetricPoint.
   Uso: MPCompartir.abrir({ titulo: '...', texto: 'resumen en texto plano', html: '<h2>…</h2>…' (opcional, para el PDF) }) */
(function () {
  'use strict';
  var css = document.createElement('style');
  css.textContent =
    '.mpc-velo{position:fixed;inset:0;z-index:5000;background:rgba(2,6,12,.72);backdrop-filter:blur(4px);display:flex;align-items:flex-end;justify-content:center;padding:12px}' +
    '@media(min-width:700px){.mpc-velo{align-items:center}}' +
    '.mpc-cj{width:100%;max-width:520px;background:#0b1420;border:1px solid rgba(148,163,184,.25);border-radius:20px;padding:16px;color:#e2e8f0;font:14px/1.45 Inter,system-ui,sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.6);animation:mpcSube .3s cubic-bezier(.2,.8,.2,1)}' +
    '@keyframes mpcSube{from{transform:translateY(30px);opacity:0}to{transform:none;opacity:1}}' +
    '.mpc-cj h3{margin:0 0 4px;font:800 16px Inter,sans-serif}.mpc-cj p{margin:0 0 10px;color:#94a3b8;font-size:12.5px}' +
    '.mpc-txt{width:100%;min-height:150px;max-height:40vh;border-radius:12px;border:1px solid #334155;background:#060d16;color:#e2e8f0;padding:10px;font:12.5px/1.45 ui-monospace,monospace;resize:vertical}' +
    '.mpc-bs{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px}' +
    '.mpc-b{display:flex;flex-direction:column;align-items:center;gap:5px;padding:10px 6px;border-radius:12px;border:1px solid rgba(148,163,184,.22);background:rgba(15,23,42,.8);color:#e2e8f0;font:700 11.5px Inter,sans-serif;cursor:pointer;text-decoration:none}' +
    '.mpc-b i{font-size:20px}.mpc-b:hover{border-color:#34d399}' +
    '.mpc-cerrar{float:right;background:none;border:0;color:#94a3b8;font-size:18px;cursor:pointer}' +
    '.mpc-ok{color:#34d399;font-size:12px;min-height:16px;margin-top:6px;text-align:center}' +
    '.mpc-boton{display:inline-flex;align-items:center;gap:7px;padding:8px 14px;border-radius:11px;border:1px solid rgba(52,211,153,.45);background:rgba(16,185,129,.12);color:#6ee7b7;font:800 12.5px Inter,sans-serif;cursor:pointer}' +
    '.mpc-boton:hover{background:rgba(16,185,129,.22);color:#fff}';
  document.head.appendChild(css);

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function pdf(o) {
    var w = window.open('', '_blank');
    if (!w) { alert('El navegador bloqueó la ventana. Permití ventanas emergentes para descargar el PDF.'); return; }
    var cuerpo = o.html || ('<pre style="white-space:pre-wrap;font:13px/1.5 Arial,sans-serif">' + esc(o.texto) + '</pre>');
    w.document.write('<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>' + esc(o.titulo) + '</title>' +
      '<style>body{font:13px/1.5 Arial,Helvetica,sans-serif;color:#111;margin:28px;max-width:780px}h1{font-size:20px;margin:0 0 2px}h2{font-size:15px;margin:18px 0 6px;border-bottom:2px solid #16a34a;padding-bottom:3px}' +
      '.cab{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #0f766e;padding-bottom:8px;margin-bottom:12px}.cab small{color:#555}' +
      'table{border-collapse:collapse;width:100%;margin:6px 0}td,th{border:1px solid #ccc;padding:5px 7px;text-align:left;font-size:12px}th{background:#f1f5f9}' +
      '.pie{margin-top:24px;color:#666;font-size:11px;border-top:1px solid #ddd;padding-top:8px}.dest{padding:10px 12px;border-radius:8px;background:#ecfdf5;border:1px solid #10b981;font-weight:bold}' +
      '@media print{.noimp{display:none}}</style></head><body>' +
      '<div class="cab"><div><h1>' + esc(o.titulo) + '</h1><small>MetricPoint · Clivanta360 — generado el ' + new Date().toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' }) + '</small></div><b style="color:#0f766e">MetricPoint live</b></div>' +
      cuerpo + '<div class="pie">Informe generado con MetricPoint live (https://ewssat-maker.github.io/meteo-monteros/). Herramienta de apoyo a la decisión; las recomendaciones deben validarse con el asesor técnico.</div>' +
      '<p class="noimp" style="margin-top:16px"><button onclick="print()">Guardar como PDF / imprimir</button></p>' +
      '<script>setTimeout(function(){print()},400)<\/script></body></html>');
    w.document.close();
  }

  function abrir(o) {
    var texto = (o.texto || '').trim() + '\n\n— Enviado desde MetricPoint live · https://ewssat-maker.github.io/meteo-monteros/';
    var v = document.createElement('div');
    v.className = 'mpc-velo';
    var puedeNativo = !!navigator.share;
    v.innerHTML = '<div class="mpc-cj" role="dialog" aria-label="Compartir"><button class="mpc-cerrar" aria-label="Cerrar">✕</button>' +
      '<h3><i class="fa-solid fa-share-nodes" style="color:#34d399"></i> Compartir informe</h3><p>' + esc(o.titulo) + ' · podés editar el texto antes de enviarlo.</p>' +
      '<textarea class="mpc-txt">' + esc(texto) + '</textarea>' +
      '<div class="mpc-bs">' +
        '<a class="mpc-b" data-a="wa" href="#"><i class="fa-brands fa-whatsapp" style="color:#25d366"></i>WhatsApp</a>' +
        '<a class="mpc-b" data-a="mail" href="#"><i class="fa-solid fa-envelope" style="color:#60a5fa"></i>Correo</a>' +
        '<a class="mpc-b" data-a="pdf" href="#"><i class="fa-solid fa-file-pdf" style="color:#f87171"></i>Descargar PDF</a>' +
        '<a class="mpc-b" data-a="copiar" href="#"><i class="fa-solid fa-copy" style="color:#e2e8f0"></i>Copiar texto</a>' +
        '<a class="mpc-b" data-a="txt" href="#"><i class="fa-solid fa-download" style="color:#fbbf24"></i>Descargar texto</a>' +
        (puedeNativo ? '<a class="mpc-b" data-a="nativo" href="#"><i class="fa-solid fa-share-from-square" style="color:#a78bfa"></i>Otras apps</a>' : '<a class="mpc-b" data-a="sms" href="#"><i class="fa-solid fa-comment-sms" style="color:#a78bfa"></i>SMS</a>') +
      '</div><div class="mpc-ok"></div></div>';
    document.body.appendChild(v);
    var ta = v.querySelector('textarea'), ok = v.querySelector('.mpc-ok');
    var cerrar = function () { v.remove(); };
    v.addEventListener('click', function (e) { if (e.target === v || e.target.closest('.mpc-cerrar')) cerrar(); });
    v.querySelector('.mpc-bs').addEventListener('click', async function (e) {
      var b = e.target.closest('.mpc-b'); if (!b) return;
      e.preventDefault();
      var t = ta.value, a = b.dataset.a;
      if (a === 'wa') window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank');
      else if (a === 'mail') location.href = 'mailto:?subject=' + encodeURIComponent(o.titulo) + '&body=' + encodeURIComponent(t);
      else if (a === 'sms') location.href = 'sms:?&body=' + encodeURIComponent(t);
      else if (a === 'pdf') pdf({ titulo: o.titulo, texto: t, html: o.html });
      else if (a === 'copiar') {
        try { await navigator.clipboard.writeText(t); ok.textContent = 'Texto copiado. Pegalo donde quieras.'; }
        catch (er) { ta.select(); document.execCommand('copy'); ok.textContent = 'Texto copiado.'; }
      } else if (a === 'txt') {
        var url = URL.createObjectURL(new Blob([t], { type: 'text/plain;charset=utf-8' }));
        var l = document.createElement('a'); l.href = url; l.download = (o.archivo || o.titulo || 'informe').replace(/[^\w\-áéíóúñÁÉÍÓÚÑ ]+/g, '').trim().replace(/\s+/g, '_') + '.txt';
        document.body.appendChild(l); l.click(); l.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
        ok.textContent = 'Archivo descargado.';
      } else if (a === 'nativo') {
        try { await navigator.share({ title: o.titulo, text: t }); } catch (er) { }
      }
    });
  }
  window.MPCompartir = { abrir: abrir, pdf: pdf };
})();
