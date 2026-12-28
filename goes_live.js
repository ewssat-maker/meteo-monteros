/* MetricPoint Live · satélite GOES-19 (infrarrojo, visible, vapor de agua y tope nuboso) sobre Salta, Jujuy, Tucumán y Catamarca.
   Se agrega al módulo Radar: elegís la banda, se dibuja debajo del radar y se anima con los últimos cuadros.
   Si el backend no responde, el radar queda como estaba. Requiere que index.html tenga el mapa del radar (mapRadar) y #radar-anim. */
(function () {
  "use strict";
  var BACK = (window.METRIC_BACKEND || "https://metricmoisture-backend.onrender.com");
  var BANDAS = { ir: "Infrarrojo", vis: "Visible", va: "Vapor de agua", tope: "Tope nuboso", radar: "Vigía 360", lluvia: "Lluvia mm/h" };
  var DESC = {
    ir: "Temperatura del tope de las nubes: cuanto más frío (blanco, rojo, violeta), más alto el tope. Sirve de día y de noche.",
    vis: "Imagen como la vería el ojo desde el espacio. Solo hay de día; el brillo muestra el espesor de las nubes. Imagen propia a partir del GOES-19: 1 km en todo el país y 500 m en el NOA.",
    va: "Humedad en la media y alta troposfera (6,2 µm): zonas claras = aire húmedo o nubes altas; zonas oscuras = aire seco.",
    radar: "Imagen tipo radar (dBZ, misma escala que el radar) calculada con el GOES-19 para el NOA y entrenada contra los radares de Las Lajitas y Termas: tope de las nubes, vapor de agua, rayos GLM y corrección de paralaje; además se bajan los ecos donde las estaciones no midieron lluvia en los últimos 30 min. Orientativa: el satélite ve el tope, no la lluvia; útil cuando el radar no está.",
    lluvia: "Lluvia estimada en mm por hora a partir del Vigía 360 (GOES-19, cada 10 min), calibrada con los pluviómetros de la tormenta del 24 al 25 de diciembre. Sirve aunque se caigan los radares y las estaciones. Orientativa: los picos muy fuertes salen por debajo de lo real y puede marcar lluvia donde solo hay nube alta.",
    tope: "Altura del tope de las nubes en km sobre el nivel del mar (producto de NOAA, cada 10 min, ~10 km de detalle). Más de 12 km (naranja, rojo, violeta): tormentas profundas. Sin nube: transparente. Sirve de día y de noche."
  };
  var S = { banda: null, cuadros: [], i: 0, capa: null, meta: null, play: false, timer: null, refresco: null, opac: 0.8, cache: {} };
  var $ = function (id) { return document.getElementById(id); };
  function hora(epoch) { return new Date(epoch * 1000).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Argentina/Buenos_Aires" }); }
  function mapa() { try { return (typeof mapRadar !== "undefined") ? mapRadar : null; } catch (e) { return null; } }

  function deVigia() { return S.banda === "radar" || S.banda === "lluvia"; }        // la lluvia se calcula sobre los mismos cuadros
  function panel() {
    var d = document.createElement("div");
    d.id = "goes-panel"; d.className = "mt-1 border-t border-slate-700/50 pt-2";
    d.innerHTML =
      '<span class="text-[10px] text-slate-400 uppercase tracking-wider block mb-1"><i class="fa-solid fa-satellite mr-1"></i> Satélite GOES-19</span>' +
      '<div id="goes-btns" style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px"></div>' +
      '<p id="goes-desc" class="text-[10px] leading-snug text-slate-400 mt-1.5"></p>' +
      '<div id="goes-ctl" style="display:none">' +
        '<div style="display:flex;align-items:center;gap:8px;margin-top:6px">' +
          '<button id="goes-play" type="button" style="width:30px;height:30px;border-radius:8px;background:#0f172a;border:1px solid #475569;color:#e2e8f0;font-size:12px">▶</button>' +
          '<input id="goes-sl" type="range" min="0" max="0" value="0" style="flex:1;accent-color:#38bdf8">' +
          '<span id="goes-hora" style="font:700 11px monospace;color:#e2e8f0;min-width:42px;text-align:right">--:--</span>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:8px;margin-top:6px"><span class="text-[10px] text-slate-400">Opacidad</span>' +
          '<input id="goes-op" type="range" min="20" max="100" value="80" style="flex:1;accent-color:#38bdf8"></div>' +
        '<label id="goes-ahora-l" style="display:none;align-items:center;gap:6px;margin-top:6px;font-size:10px;color:#cbd5e1;cursor:pointer">' +
          '<input id="goes-ahora" type="checkbox" checked style="accent-color:#38bdf8"> Último cuadro corrido a la hora actual (según el movimiento de las tormentas)</label>' +
        '<div id="goes-leg" style="margin-top:8px"></div>' +
      '</div>' +
      '<p id="goes-msg" class="text-[10px] leading-snug mt-1.5" style="color:#fbbf24"></p>';
    return d;
  }
  function botones() {
    var h = '', k, act;
    [["", "Apagar"]].concat(Object.keys(BANDAS).map(function (b) { return [b, BANDAS[b]]; })).forEach(function (p) {
      act = (S.banda || "") === p[0];
      h += '<button type="button" data-b="' + p[0] + '" style="padding:7px 2px;font-size:10px;line-height:1.1;border-radius:6px;font-weight:' + (act ? 800 : 700) + ';' +
        'background:' + (act ? '#0ea5e9' : 'transparent') + ';color:' + (act ? '#0f172a' : '#94a3b8') + ';border:1px solid ' + (act ? '#0ea5e9' : '#334155') + '">' + p[1] + '</button>';
    });
    $("goes-btns").innerHTML = h;
    Array.prototype.forEach.call($("goes-btns").querySelectorAll("button"), function (b) { b.onclick = function () { elegir(b.getAttribute("data-b") || null); }; });
  }

  function detener() { S.play = false; if (S.timer) { clearInterval(S.timer); S.timer = null; } var p = $("goes-play"); if (p) p.textContent = "▶"; }
  function quitarCapa() { var m = mapa(); [S.capa, S.capaNoa].forEach(function (c) { if (c && m) { try { m.removeLayer(c); } catch (e) {} } }); S.capa = S.capaNoa = null; }

  /* Visible nítido propio: país a 1 km (vishd) y, encima, el NOA a 500 m (visnoa) del mismo barrido. La opacidad va en el
     panel del mapa y no en cada capa, para que el NOA no se vea más fuerte que el resto. Si no hay cuadros, sigue el visible común. */
  function base() { return S.hd && !S.sinCdn ? (window.MP_API_CDN || BACK) : BACK; }
  function opacidad() {
    var m = mapa(), pn = m && m.getPane("goesPane");
    if (pn) pn.style.opacity = S.hd ? S.opac : "";
    if (S.capa) S.capa.setOpacity(S.hd ? 1 : S.opac);
  }
  function conRespaldo(capa) {                    // si Cloudflare no entrega la imagen, se pide al servidor
    capa.on("error", function () { var u = capa._url || "", c = window.MP_API_CDN; if (c && u.indexOf(c) === 0) { S.sinCdn = true; capa.setUrl(BACK + u.slice(c.length)); } });
    return capa;
  }
  function detalleNoa(m, c) {
    var n = S.hd && S.hd[c.epoch];
    if (!n) { if (S.capaNoa) { m.removeLayer(S.capaNoa); S.capaNoa = null; } return; }
    if (S.capaNoa) { S.capaNoa.setBounds(L.latLngBounds(n.bounds)); S.capaNoa.setUrl(base() + n.url); return; }
    S.capaNoa = conRespaldo(L.imagenSuave(base() + n.url, n.bounds, { pane: "goesPane", opacity: 1 })).addTo(m);
  }
  async function listaVisible() {                 // {cuadros, meta} del nítido, o null si no está al día
    if (!L.imagenSuave) return null;
    try {
      var q = await Promise.all(["vishd", "visnoa", "vis"].map(function (b) { return fetch(BACK + "/api/goes/" + b + "/lista").then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }); }));
      var hd = q[0].cuadros || [], comun = q[2].cuadros || [];
      if (!hd.length || !(q[0].meta || {}).bounds) return comun.length ? { j: q[2], noa: null } : null;
      if (comun.length && comun[comun.length - 1].epoch - hd[hd.length - 1].epoch > 1800) return { j: q[2], noa: null };
      var noa = {}; (q[1].cuadros || []).forEach(function (c) { if (c.bounds) noa[c.epoch] = c; });
      var chico = Math.min(screen.width, screen.height) < 700;
      return { j: { cuadros: hd.slice(chico ? -6 : -12), meta: q[0].meta }, noa: noa };      // cada cuadro pesa ~2 MB
    } catch (e) { return null; }
  }
  function mensaje(t) { var e = $("goes-msg"); if (e) e.textContent = t || ""; }

  function leyenda() {
    var m = S.meta, e = $("goes-leg"); if (!m || !e) return;
    if (S.banda === "lluvia") { e.innerHTML = barraLluvia(10); return; }
    var st = m.leyenda || []; if (!st.length) { e.innerHTML = ""; return; }
    var lo = st[0][0], hi = st[st.length - 1][0], g = st.map(function (s) { return s[1] + " " + ((s[0] - lo) / (hi - lo) * 100).toFixed(1) + "%"; }).join(",");
    var marcas = "";
    if (S.banda === "vis") marcas = '<span>oscuro</span><span>brillante</span>';
    else if (S.banda === "tope") for (var k = lo; k <= hi; k += 3) marcas += '<span>' + k + '</span>';
    else if (S.banda === "radar") for (var q = 10; q <= 60; q += 10) marcas += '<span>' + q + '</span>';
    else for (var v = Math.ceil(lo / 20) * 20; v <= hi; v += 20) marcas += '<span>' + v + '</span>';
    e.innerHTML = '<div style="height:10px;border-radius:5px;background:linear-gradient(to right,' + g + ')"></div>' +
      '<div style="display:flex;justify-content:space-between;font:10px monospace;color:#94a3b8;margin-top:2px">' + marcas + '</div>' +
      '<div style="font-size:10px;color:#94a3b8;margin-top:2px">' + (m.nombre || BANDAS[S.banda]) + (m.unidad ? " · " + m.unidad : "") + '</div>';
  }

  function barraLluvia(px) {
    var t = L.imagenSuave.lluvia.mmh;
    return '<div style="display:flex;gap:1px;border-radius:4px;overflow:hidden">' + t.map(function (q) { return '<span style="flex:1;height:' + (px - 1) + 'px;background:' + q[1] + '"></span>'; }).join("") + '</div>' +
      '<div style="display:flex;font:700 9px monospace;color:#cbd5e1;margin-top:2px">' + t.map(function (q, i) { return '<span style="flex:1">' + String(q[0]).replace(".", ",") + (i === t.length - 1 ? "+" : "") + "</span>"; }).join("") + "</div>";
  }

  /* Escala sobre el mapa (arriba a la izquierda) cuando está el radar satelital: misma presentación que la del radar */
  function escalaMapa() {
    var m = mapa(); if (!m) return;
    if (S.ctlEsc && (!deVigia() || !S.meta || !(S.meta.leyenda || []).length)) { try { m.removeControl(S.ctlEsc); } catch (e) {} S.ctlEsc = null; }
    if (!deVigia() || !S.meta || !(S.meta.leyenda || []).length) return;
    var st = S.meta.leyenda, lo = st[0][0], hi = st[st.length - 1][0];
    var g = st.map(function (s) { return s[1] + " " + ((s[0] - lo) / (hi - lo) * 100).toFixed(1) + "%"; }).join(",");
    var html = '<div style="background:rgba(2,6,23,.82);border:1px solid rgba(148,163,184,.35);border-radius:8px;padding:5px 8px;min-width:170px;font-family:system-ui">' +
      '<div style="font:800 9px system-ui;letter-spacing:.06em;color:#38bdf8;text-transform:uppercase;margin-bottom:3px">Radar satelital · dBZ</div>' +
      '<div style="height:8px;border-radius:4px;background:linear-gradient(to right,' + g + ')"></div>' +
      '<div style="display:flex;justify-content:space-between;font:700 8px monospace;color:#cbd5e1;margin-top:2px">' +
      [10, 20, 30, 40, 50, 60].map(function (v) { return "<span>" + v + "</span>"; }).join("") + '</div>' +
      '<div style="font-size:8px;color:#94a3b8;margin-top:2px">GOES-19 · orientativo</div></div>';
    if (S.banda === "lluvia") html = '<div style="background:rgba(2,6,23,.82);border:1px solid rgba(148,163,184,.35);border-radius:8px;padding:5px 8px;min-width:170px;font-family:system-ui">' +
      '<div style="font:800 9px system-ui;letter-spacing:.06em;color:#38bdf8;text-transform:uppercase;margin-bottom:3px">Lluvia estimada · mm/h</div>' + barraLluvia(9) +
      '<div style="font-size:8px;color:#94a3b8;margin-top:2px">Vigía 360 · GOES-19 · orientativo</div></div>';
    if (!S.ctlEsc) {
      S.ctlEsc = L.control({ position: "topleft" });
      S.ctlEsc.onAdd = function () { var d = L.DomUtil.create("div"); d.id = "goes-escala"; L.DomEvent.disableClickPropagation(d); return d; };
      S.ctlEsc.addTo(m);
    }
    var el = document.getElementById("goes-escala"); if (el) el.innerHTML = html;
  }

  function mostrar(i) {
    var m = mapa(), c = S.cuadros[i]; if (!m || !c) return;
    S.i = i; var url = base() + c.url, b = c.bounds || S.meta.bounds;      // cada cuadro con sus propios límites
    // radar satelital: el último cuadro se corre según el movimiento medido de las tormentas hasta la hora actual
    // (la imagen llega con ~15 min de demora). Probado: a +20 min el acierto en ≥40 dBZ pasa de 0,58 a 0,63.
    var corrido = 0, mv = S.meta && S.meta.mov, chk = $("goes-ahora");
    if (deVigia() && i === S.cuadros.length - 1 && mv && chk && chk.checked) {
      corrido = Math.max(0, Math.min(40, (Date.now() / 1000 - c.epoch) / 60));
      var h = corrido / 60, dy = (mv.dlat_h || 0) * h, dx = (mv.dlon_h || 0) * h;
      b = [[b[0][0] + dy, b[0][1] + dx], [b[1][0] + dy, b[1][1] + dx]];
    }
    if (!S.capa) {
      if (!m.getPane("goesPane")) { m.createPane("goesPane").style.zIndex = 240; m.getPane("goesPane").style.pointerEvents = "none"; }
      // imagen_suave.js: cada fila en su latitud y, en el Vigía 360, bordes redondeados al acercar el zoom (misma intensidad)
      S.capa = L.imagenSuave ? L.imagenSuave(url, b, { pane: "goesPane", opacity: S.hd ? 1 : S.opac, escala: deVigia() ? S.meta.leyenda : null, pinta: S.banda === "lluvia" ? L.imagenSuave.lluvia.pinta : null }).addTo(m)
        : L.imageOverlay(url, b, { pane: "goesPane", opacity: S.opac, interactive: false }).addTo(m);
      if (S.hd) conRespaldo(S.capa);
    } else { S.capa.setBounds(L.latLngBounds(b)); S.capa.setUrl(url); }
    detalleNoa(m, c); opacidad();
    $("goes-sl").value = i; $("goes-hora").textContent = corrido >= 1 ? hora(c.epoch + corrido * 60) + "*" : hora(c.epoch);
    var min = Math.round((Date.now() / 1000 - c.epoch) / 60);
    mensaje(i === S.cuadros.length - 1 && min > 45 ? "El último cuadro tiene " + min + " min de antigüedad." :
      corrido >= 1 ? "* Imagen de las " + hora(c.epoch) + " corrida " + Math.round(corrido) + " min según el movimiento de las tormentas (" +
        Math.round(Math.hypot(mv.este_kmh || 0, mv.norte_kmh || 0)) + " km/h)." : "");
  }
  function precargar(todo) {
    if (S.hd && !todo) return;                     // el nítido se baja completo recién al animar
    S.cuadros.concat(S.hd ? S.cuadros.map(function (c) { return S.hd[c.epoch]; }).filter(Boolean) : []).forEach(function (c) { if (!S.cache[c.url]) { S.cache[c.url] = 1; if (L.imagenSuave) L.imagenSuave.precargar(base() + c.url); else new Image().src = BACK + c.url; } }); }

  async function cargar(banda, conservar) {
    try {
      var j, v = banda === "vis" ? await listaVisible() : null;
      if (v) j = v.j; else { var r = await fetch(BACK + "/api/goes/" + (banda === "lluvia" ? "radar" : banda) + "/lista"); j = await r.json(); }
      if (S.banda !== banda) return;
      var hd = (v && v.noa) || null; if (!!hd !== !!S.hd) quitarCapa();
      S.hd = hd;
      S.cuadros = j.cuadros || []; S.meta = j.meta || {};
      if (!S.cuadros.length || !S.meta.bounds) {
        quitarCapa(); $("goes-ctl").style.display = "none";
        mensaje(banda === "vis" ? "Todavía no hay cuadros del visible (solo se generan de día)." : "Todavía no hay cuadros de esta banda.");
        return;
      }
      $("goes-ahora-l").style.display = (deVigia() && S.meta.mov) ? "flex" : "none";
      $("goes-ctl").style.display = "block"; $("goes-sl").max = S.cuadros.length - 1; leyenda(); escalaMapa(); precargar();
      if (banda === "radar") try { window.dispatchEvent(new CustomEvent("mp-goes", { detail: { banda: banda } })); } catch (e) {}   // refresca el seguimiento
      var ult = S.cuadros[S.cuadros.length - 1].epoch;
      if (banda === "vis" && (Date.now() / 1000 - ult) > 3 * 3600) mensaje("El visible solo hay de día. Último cuadro: " + hora(ult) + ".");
      mostrar(conservar && S.i < S.cuadros.length ? S.i : S.cuadros.length - 1);
    } catch (e) {
      if (S.banda === banda) { quitarCapa(); $("goes-ctl").style.display = "none"; mensaje("No se pudo cargar el satélite ahora. Probá de nuevo en un momento."); }
    }
  }
  function elegir(b) {
    detener(); if (S.refresco) { clearInterval(S.refresco); S.refresco = null; }
    S.banda = b; botones(); quitarCapa(); S.hd = null; opacidad(); mensaje(""); $("goes-ctl").style.display = "none"; escalaMapa();
    try { window.MP_GOES_BANDA = b; window.dispatchEvent(new CustomEvent("mp-goes", { detail: { banda: b } })); } catch (e) {}
    $("goes-desc").textContent = b ? DESC[b] : "Imagen del satélite debajo del radar. Elegí una banda.";
    if (!b) return;
    mensaje("Cargando…"); cargar(b, false);
    S.refresco = setInterval(function () { if (S.banda && !S.play) cargar(S.banda, false); }, 60000);          // cada minuto: el cuadro nuevo aparece apenas llega
  }

  function iniciar() {
    var cont = $("radar-anim"), m = mapa();
    if (typeof L !== "undefined" && !L.imagenSuave) delete BANDAS.lluvia;
    if (!cont || !m || $("goes-panel") || typeof L === "undefined") return false;
    var host = cont.parentNode, p = panel(); host.parentNode.insertBefore(p, host.nextSibling);
    botones(); $("goes-desc").textContent = "Imagen del satélite debajo del radar. Elegí una banda.";
    $("goes-sl").oninput = function () { detener(); mostrar(+this.value); };
    $("goes-ahora").onchange = function () { mostrar(S.i); };
    $("goes-op").oninput = function () { S.opac = this.value / 100; opacidad(); };
    $("goes-play").onclick = function () {
      if (S.play) { detener(); return; }
      if (S.cuadros.length < 2) return;
      S.play = true; this.textContent = "❚❚"; precargar(true);
      S.timer = setInterval(function () { var n = S.i + 1; if (n >= S.cuadros.length) n = 0; mostrar(n); }, 500);
    };
    return true;
  }
  var t = setInterval(function () { if (iniciar()) clearInterval(t); }, 700);
})();
