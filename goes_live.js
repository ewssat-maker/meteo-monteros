/* MetricPoint Live · satélite GOES-19 (infrarrojo, visible, vapor de agua y tope nuboso) sobre Salta, Jujuy, Tucumán y Catamarca.
   Se agrega al módulo Radar: elegís una o varias bandas (hasta 3 a la vez), se dibujan debajo del radar y se animan juntas con los últimos cuadros.
   Si el backend no responde, el radar queda como estaba. Requiere que index.html tenga el mapa del radar (mapRadar) y #radar-anim. */
(function () {
  "use strict";
  var BACK = (window.METRIC_BACKEND || "https://metricmoisture-backend.onrender.com");
  var BANDAS = { ir: "Infrarrojo", vis: "Visible", va: "Vapor de agua", tope: "Tope nuboso", radar: "Radar NOA", lluvia: "Lluvia mm/h" };
  var DESC = {
    ir: "Temperatura del tope de las nubes: cuanto más frío (blanco, rojo, violeta), más alto el tope. Sirve de día y de noche.",
    vis: "Imagen como la vería el ojo desde el espacio. Solo hay de día; el brillo muestra el espesor de las nubes. Imagen propia a partir del GOES-19: 1 km en todo el país y 500 m en el NOA.",
    va: "Humedad en la media y alta troposfera (6,2 µm): zonas claras = aire húmedo o nubes altas; zonas oscuras = aire seco.",
    radar: "Imagen tipo radar (dBZ, misma escala que el radar) calculada con el GOES-19 para el NOA y entrenada contra los radares de Las Lajitas y Termas: tope de las nubes, vapor de agua, rayos GLM y corrección de paralaje; además se bajan los ecos donde las estaciones no midieron lluvia en los últimos 30 min. Orientativa: el satélite ve el tope, no la lluvia; útil cuando el radar no está.",
    lluvia: "Lluvia estimada en mm por hora a partir del Radar NOA (GOES-19, cada 10 min), calibrada con los pluviómetros de la tormenta del 24 al 25 de diciembre. Sirve aunque se caigan los radares y las estaciones. Orientativa: los picos muy fuertes salen por debajo de lo real y puede marcar lluvia donde solo hay nube alta.",
    tope: "Altura del tope de las nubes en km sobre el nivel del mar (producto de NOAA, cada 10 min, ~10 km de detalle). Más de 12 km (naranja, rojo, violeta): tormentas profundas. Sin nube: transparente. Sirve de día y de noche."
  };
  /* Se pueden encender hasta MAX_CAPAS a la vez. Cada una va en su propio panel del mapa, siempre en este orden de abajo hacia
     arriba: así el visible queda de fondo y nunca tapa al Vigía 360 ni a la lluvia. */
  var ORDEN = ["vis", "va", "ir", "tope", "radar", "lluvia"], MAX_CAPAS = 3;
  var S = { sel: [], eje: [], i: 0, play: false, timer: null, refresco: null, pedido: 0, cache: {}, sinCdn: false };
  var K = {};                                      // banda -> { cuadros, meta, hd, capa, noa, opac, error }
  ORDEN.forEach(function (b) { K[b] = { cuadros: [], meta: null, hd: null, capa: null, noa: null, opac: 0.8, error: "" }; });
  var $ = function (id) { return document.getElementById(id); };
  function hora(epoch) { return new Date(epoch * 1000).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Argentina/Buenos_Aires" }); }
  function mapa() { try { return (typeof mapRadar !== "undefined") ? mapRadar : null; } catch (e) { return null; } }
  function esta(b) { return S.sel.indexOf(b) > -1; }
  function deVigia(b) { return b === "radar" || b === "lluvia"; }        // la lluvia se calcula sobre los mismos cuadros
  function lineas() { return esta("radar") && esta("lluvia"); }          // juntas: el Vigía 360 pinta el fondo y la lluvia va en líneas

  function panel() {
    var d = document.createElement("div");
    d.id = "goes-panel"; d.className = "mt-1 border-t border-slate-700/50 pt-2";
    d.innerHTML =
      '<span class="text-[10px] text-slate-400 uppercase tracking-wider block mb-1"><i class="fa-solid fa-satellite mr-1"></i> Satélite GOES-19</span>' +
      '<div id="goes-btns" style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px"></div>' +
      '<p id="goes-desc" class="text-[10px] leading-snug text-slate-400 mt-1.5"></p>' +
      '<div id="goes-ctl" style="display:none">' +
        '<div style="display:flex;align-items:center;gap:8px;margin-top:6px">' +
          '<button id="goes-play" type="button" aria-label="Animar" style="width:30px;height:30px;border-radius:8px;background:#0f172a;border:1px solid #475569;color:#e2e8f0;font-size:12px">▶</button>' +
          '<input id="goes-sl" type="range" min="0" max="0" value="0" aria-label="Hora de la imagen" style="flex:1;min-width:0;accent-color:#38bdf8">' +
          '<span id="goes-hora" style="font:700 11px monospace;color:#e2e8f0;min-width:42px;text-align:right">--:--</span>' +
        '</div>' +
        '<label id="goes-ahora-l" style="display:none;align-items:center;gap:6px;margin-top:6px;font-size:10px;color:#cbd5e1;cursor:pointer">' +
          '<input id="goes-ahora" type="checkbox" checked style="accent-color:#38bdf8"> Último cuadro corrido a la hora actual (según el movimiento de las tormentas)</label>' +
        '<div id="goes-capas"></div>' +
      '</div>' +
      '<p id="goes-msg" class="text-[10px] leading-snug mt-1.5" style="color:#fbbf24"></p>';
    return d;
  }
  function botones() {
    var h = '', act;
    [["", "Apagar"]].concat(Object.keys(BANDAS).map(function (b) { return [b, BANDAS[b]]; })).forEach(function (p) {
      act = p[0] ? esta(p[0]) : !S.sel.length;
      h += '<button type="button" data-b="' + p[0] + '" aria-pressed="' + act + '" style="padding:7px 2px;font-size:10px;line-height:1.1;border-radius:6px;font-weight:' + (act ? 800 : 700) + ';' +
        'background:' + (act ? '#0ea5e9' : 'transparent') + ';color:' + (act ? '#0f172a' : '#94a3b8') + ';border:1px solid ' + (act ? '#0ea5e9' : '#334155') + '">' + p[1] + '</button>';
    });
    $("goes-btns").innerHTML = h;
    Array.prototype.forEach.call($("goes-btns").querySelectorAll("button"), function (b) { b.onclick = function () { alternar(b.getAttribute("data-b") || null); }; });
    $("goes-desc").textContent = !S.sel.length ? "Imagen del satélite debajo del radar. Podés encender hasta " + MAX_CAPAS + " a la vez."
      : S.sel.length === 1 ? DESC[S.sel[0]]
      : lineas() ? "Radar NOA de fondo y la lluvia en líneas: cada línea encierra la zona que llega a esos mm por hora." : "";
  }

  // ---------- dibujo ----------
  function panelMapa(m, b) {                       // un panel por banda, adentro de goesPane (debajo del radar)
    if (!m.getPane("goesPane")) {
      var g = m.createPane("goesPane"); g.style.zIndex = 240; g.style.pointerEvents = "none";
      ORDEN.forEach(function (x, n) { var p = m.createPane("goes-" + x, g); p.style.zIndex = n + 1; p.style.pointerEvents = "none"; });
    }
    return "goes-" + b;
  }
  function detener() { S.play = false; if (S.timer) { clearInterval(S.timer); S.timer = null; } var p = $("goes-play"); if (p) p.textContent = "▶"; }
  function quitarCapa(b) {
    var m = mapa(), k = K[b];
    [k.capa, k.noa].forEach(function (c) { if (c && m) { try { m.removeLayer(c); } catch (e) {} } }); k.capa = k.noa = null;
  }
  function base(b) { return K[b].hd && !S.sinCdn ? (window.MP_API_CDN || BACK) : BACK; }
  function opacidad(b) { var m = mapa(), p = m && m.getPane("goes-" + b); if (p) p.style.opacity = K[b].oculta ? 0 : K[b].opac; }      // en el panel: así las dos partes del visible quedan parejas
  function conRespaldo(capa) {                    // si Cloudflare no entrega la imagen, se pide al servidor
    capa.on("error", function () { var u = capa._url || "", c = window.MP_API_CDN; if (c && u.indexOf(c) === 0) { S.sinCdn = true; capa.setUrl(BACK + u.slice(c.length)); } });
    return capa;
  }
  function poner(m, b, campo, url, lim) {
    var k = K[b], opc;
    if (k[campo]) { k[campo].setBounds(L.latLngBounds(lim)); k[campo].setUrl(url); return; }
    opc = { pane: panelMapa(m, b), opacity: 1, interactive: false };
    // imagen_suave.js: cada fila en su latitud y, en el Vigía 360, bordes redondeados al acercar el zoom (misma intensidad)
    if (L.imagenSuave) { opc.escala = deVigia(b) ? k.meta.leyenda : null; if (b === "radar") opc.pasadas = 2; opc.pinta = b === "lluvia" ? L.imagenSuave.lluvia.pinta : null; opc.lineas = b === "lluvia" && lineas(); }
    k[campo] = L.imagenSuave ? L.imagenSuave(url, lim, opc) : L.imageOverlay(url, lim, opc);
    if (k.hd) conRespaldo(k[campo]);
    k[campo].addTo(m); opacidad(b);
  }
  // cuadro de una banda para una hora: el último que ya existía, si no tiene más de 25 min (las bandas no llegan todas juntas)
  function cuadroDe(b, epoch) {
    var l = K[b].cuadros, c = null;
    for (var n = 0; n < l.length; n++) if (l[n].epoch <= epoch + 60) c = l[n];
    return c && epoch - c.epoch <= 25 * 60 ? c : null;
  }
  function armarEje() {                            // horas de la animación: las de todas las bandas encendidas
    var v = {}, desde = 0, fin = 0;
    S.sel.forEach(function (b) { K[b].cuadros.forEach(function (c) { v[c.epoch] = 1; fin = Math.max(fin, c.epoch); }); });
    var kv = K.vis; if (esta("vis") && kv.hd && kv.cuadros.length && fin - kv.cuadros[kv.cuadros.length - 1].epoch < 1800) desde = kv.cuadros[0].epoch;
    S.eje = Object.keys(v).map(Number).filter(function (e) { return e >= desde; }).sort(function (a, c) { return a - c; }).slice(-24);
  }
  function mostrar(i) {
    var m = mapa(), epoch = S.eje[i]; if (!m || !epoch) return;
    S.i = i;
    var ultimo = i === S.eje.length - 1, faltan = [], corrido = 0, chk = $("goes-ahora");
    // radar satelital: el último cuadro se corre según el movimiento medido de las tormentas hasta la hora actual
    // (la imagen llega con ~15 min de demora). Probado: a +20 min el acierto en ≥40 dBZ pasa de 0,58 a 0,63.
    // Junto a otras bandas no se corre: quedaría desplazado respecto de sus nubes.
    var solo = S.sel.every(deVigia), mv = solo && S.sel.length && K[S.sel[0]].meta && K[S.sel[0]].meta.mov;
    if (solo && ultimo && mv && chk && chk.checked) corrido = Math.max(0, Math.min(40, (Date.now() / 1000 - epoch) / 60));
    S.sel.forEach(function (b) {
      var k = K[b], c = k.meta && cuadroDe(b, epoch); if (!c) { quitarCapa(b); if (k.cuadros.length) faltan.push(BANDAS[b]); return; }
      var lim = c.bounds || k.meta.bounds, h = corrido / 60;                          // cada cuadro con sus propios límites
      if (corrido) lim = [[lim[0][0] + (mv.dlat_h || 0) * h, lim[0][1] + (mv.dlon_h || 0) * h], [lim[1][0] + (mv.dlat_h || 0) * h, lim[1][1] + (mv.dlon_h || 0) * h]];
      poner(m, b, "capa", base(b) + ((b === "radar" && k.vista && k.vista[c.epoch]) || c.url), lim);      // "vista": mismo cuadro con aspecto de radar, solo para dibujar
      var n = k.hd && k.hd[c.epoch];                                                  // visible nítido: el NOA a 500 m encima del país a 1 km
      if (n) poner(m, b, "noa", base(b) + n.url, n.bounds); else if (k.noa) { m.removeLayer(k.noa); k.noa = null; }
    });
    $("goes-sl").value = i; $("goes-hora").textContent = corrido >= 1 ? hora(epoch + corrido * 60) + "*" : hora(epoch);
    var min = Math.round((Date.now() / 1000 - epoch) / 60), t = S.sel.map(function (b) { return K[b].error; }).filter(Boolean);
    if (faltan.length) t.push("Sin imagen a esta hora: " + faltan.join(", ") + (faltan.indexOf(BANDAS.vis) > -1 ? " (el visible solo hay de día)" : "") + ".");
    if (ultimo && S.sel.length === 1 && S.sel[0] === "vis" && min > 180) t.push("El visible solo hay de día. Último cuadro: " + hora(epoch) + ".");
    else if (ultimo && min > 45) t.push("El último cuadro tiene " + min + " min de antigüedad.");
    else if (corrido >= 1) t.push("* Imagen de las " + hora(epoch) + " corrida " + Math.round(corrido) + " min según el movimiento de las tormentas (" + Math.round(Math.hypot(mv.este_kmh || 0, mv.norte_kmh || 0)) + " km/h).");
    mensaje(t.join(" "));
  }
  function mensaje(t) { var e = $("goes-msg"); if (e) e.textContent = t || ""; }
  function precargar(todo) {
    S.sel.forEach(function (b) {
      var k = K[b]; if (k.hd && !todo) return;      // el nítido se baja completo recién al animar
      (b === "radar" && k.vista ? k.cuadros.map(function (c) { return { url: k.vista[c.epoch] || c.url }; }) : k.cuadros).concat(k.hd ? k.cuadros.map(function (c) { return k.hd[c.epoch]; }).filter(Boolean) : []).forEach(function (c) {
        if (S.cache[c.url]) return; S.cache[c.url] = 1;
        if (L.imagenSuave) L.imagenSuave.precargar(base(b) + c.url); else new Image().src = base(b) + c.url;
      });
    });
  }

  // ---------- escalas ----------
  function grad(st) { var lo = st[0][0], hi = st[st.length - 1][0]; return st.map(function (s) { return s[1] + " " + ((s[0] - lo) / (hi - lo) * 100).toFixed(1) + "%"; }).join(","); }
  function escala(b) {
    if (b === "lluvia") return barraLluvia(10);
    var st = (K[b].meta && K[b].meta.leyenda) || []; if (!st.length) return "";
    var lo = st[0][0], hi = st[st.length - 1][0], marcas = "";
    if (b === "vis") marcas = '<span>oscuro</span><span>brillante</span>';
    else if (b === "tope") for (var k = lo; k <= hi; k += 3) marcas += '<span>' + k + '</span>';
    else if (b === "radar") for (var q = 10; q <= 60; q += 10) marcas += '<span>' + q + '</span>';
    else for (var v = Math.ceil(lo / 20) * 20; v <= hi; v += 20) marcas += '<span>' + v + '</span>';
    return '<div style="height:10px;border-radius:5px;background:linear-gradient(to right,' + grad(st) + ')"></div>' +
      '<div style="display:flex;justify-content:space-between;font:10px monospace;color:#94a3b8;margin-top:2px">' + marcas + '</div>';
  }
  /* Una ficha por capa encendida: nombre, su propia transparencia, quitar y escala */
  function fichas() {
    var e = $("goes-capas"); if (!e) return;
    e.innerHTML = S.sel.map(function (b) {
      var u = b === "lluvia" ? "" : (K[b].meta && K[b].meta.unidad) || "";
      return '<div style="margin-top:9px"><div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">' +
        '<span style="font-size:10px;font-weight:700;color:#e2e8f0;white-space:nowrap">' + BANDAS[b] + (u ? ' <span style="color:#94a3b8;font-weight:500">' + u + '</span>' : '') + '</span>' +
        '<input type="range" min="20" max="100" value="' + Math.round(K[b].opac * 100) + '" data-op="' + b + '" title="Transparencia" aria-label="Transparencia de ' + BANDAS[b] + '" style="flex:1;min-width:0;accent-color:#38bdf8">' +
        (S.sel.length > 1 ? '<button type="button" data-x="' + b + '" aria-label="Quitar ' + BANDAS[b] + '" style="width:24px;height:24px;border-radius:6px;border:1px solid #334155;background:transparent;color:#94a3b8;font-size:12px;line-height:1">✕</button>' : '') +
        '</div>' + escala(b) + '</div>';
    }).join("");
    Array.prototype.forEach.call(e.querySelectorAll("[data-op]"), function (x) { x.oninput = function () { var b = x.getAttribute("data-op"); K[b].opac = x.value / 100; opacidad(b); }; });
    Array.prototype.forEach.call(e.querySelectorAll("[data-x]"), function (x) { x.onclick = function () { alternar(x.getAttribute("data-x")); }; });
  }

  function barraLluvia(px) {
    var t = L.imagenSuave.lluvia.mmh;
    return '<div style="display:flex;gap:1px;border-radius:4px;overflow:hidden">' + t.map(function (q) { return '<span style="flex:1;height:' + (px - 1) + 'px;background:' + q[1] + '"></span>'; }).join("") + '</div>' +
      '<div style="display:flex;font:700 9px monospace;color:#cbd5e1;margin-top:2px">' + t.map(function (q, i) { return '<span style="flex:1">' + String(q[0]).replace(".", ",") + (i === t.length - 1 ? "+" : "") + "</span>"; }).join("") + "</div>";
  }

  /* Escala sobre el mapa (arriba a la izquierda) con el Vigía 360 y la lluvia: misma presentación que la del radar */
  function escalaMapa() {
    var m = mapa(); if (!m) return;
    var l = S.sel.filter(function (b) { return deVigia(b) && !K[b].oculta && K[b].meta && (K[b].meta.leyenda || []).length; });
    if (!l.length) { if (S.ctlEsc) { try { m.removeControl(S.ctlEsc); } catch (e) {} S.ctlEsc = null; } return; }
    var tit = function (t) { return '<div style="font:800 9px system-ui;letter-spacing:.06em;color:#38bdf8;text-transform:uppercase;margin-bottom:3px">' + t + '</div>'; };
    var html = '<div style="background:rgba(2,6,23,.82);border:1px solid rgba(148,163,184,.35);border-radius:8px;padding:5px 8px;min-width:170px;font-family:system-ui">' +
      l.map(function (b) {
        return b === "lluvia" ? tit("Lluvia estimada · mm/h" + (lineas() ? " (líneas)" : "")) + barraLluvia(9)
          : tit("Radar NOA · dBZ") + '<div style="height:8px;border-radius:4px;background:linear-gradient(to right,' + grad(K[b].meta.leyenda) + ')"></div>' +
            '<div style="display:flex;justify-content:space-between;font:700 8px monospace;color:#cbd5e1;margin-top:2px">' + [10, 20, 30, 40, 50, 60].map(function (v) { return "<span>" + v + "</span>"; }).join("") + '</div>';
      }).join('<div style="height:6px"></div>') + '<div style="font-size:8px;color:#94a3b8;margin-top:2px">Radar MetricPoint</div></div>';
    if (!S.ctlEsc) {
      S.ctlEsc = L.control({ position: "topleft" });
      S.ctlEsc.onAdd = function () { var d = L.DomUtil.create("div"); d.id = "goes-escala"; L.DomEvent.disableClickPropagation(d); return d; };
      S.ctlEsc.addTo(m);
    }
    var el = document.getElementById("goes-escala"); if (el) el.innerHTML = html;
  }

  // ---------- datos ----------
  async function pedirLista(b) { var r = await fetch(BACK + "/api/goes/" + b + "/lista"); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }
  /* Visible nítido propio: país a 1 km (vishd) y, encima, el NOA a 500 m (visnoa) del mismo barrido. Si no está al día, sigue el visible común. */
  async function listaVisible() {
    var q = await Promise.all(["vishd", "visnoa", "vis"].map(function (b) { return pedirLista(b).catch(function () { return {}; }); }));
    var hd = q[0].cuadros || [], comun = q[2].cuadros || [];
    if (!q.some(function (x) { return x.cuadros; })) throw new Error("sin respuesta");
    if (!L.imagenSuave || !hd.length || !(q[0].meta || {}).bounds || (comun.length && comun[comun.length - 1].epoch - hd[hd.length - 1].epoch > 1800)) return { j: q[2], hd: null };
    var noa = {}; (q[1].cuadros || []).forEach(function (c) { if (c.bounds) noa[c.epoch] = c; });
    var chico = Math.min(screen.width, screen.height) < 700;
    return { j: { cuadros: hd.slice(chico ? -6 : -12), meta: q[0].meta }, hd: noa };      // cada cuadro pesa ~2 MB
  }
  async function cargarBanda(b) {
    var k = K[b];
    try {
      var v = b === "vis" ? await listaVisible() : { j: await pedirLista(b === "lluvia" ? "radar" : b), hd: null };
      if (b === "radar") { var q = await pedirLista("radarvista").catch(function () { return {}; }); k.vista = {}; (q.cuadros || []).forEach(function (c) { k.vista[c.epoch] = c.url; }); }
      if (!esta(b)) return;
      if (!!v.hd !== !!k.hd) quitarCapa(b);
      k.hd = v.hd; k.cuadros = v.j.cuadros || []; k.meta = v.j.meta || null; k.error = "";
      if (!k.cuadros.length || !k.meta || !k.meta.bounds) { k.cuadros = []; k.error = b === "vis" ? "Todavía no hay cuadros del visible (solo se generan de día)." : "Todavía no hay cuadros de " + BANDAS[b] + "."; }
    } catch (e) { if (!k.cuadros.length) k.error = "No se pudo cargar " + BANDAS[b] + ". Se reintenta solo."; }      // si ya había cuadros, siguen a la vista
  }
  async function cargar(bandas) {
    var yo = ++S.pedido, alFinal = !S.eje.length || S.i >= S.eje.length - 1, antes = S.eje[S.i];
    await Promise.all(bandas.map(cargarBanda));
    if (yo !== S.pedido || !S.sel.length) return;
    armarEje(); fichas(); escalaMapa();
    var n = S.eje.length; $("goes-ctl").style.display = n ? "block" : "none";
    $("goes-ahora-l").style.display = S.sel.every(deVigia) && K[S.sel[0]].meta && K[S.sel[0]].meta.mov ? "flex" : "none";
    if (!n) { S.sel.forEach(quitarCapa); mensaje(S.sel.map(function (b) { return K[b].error; }).filter(Boolean).join(" ")); return; }
    $("goes-sl").max = n - 1;
    if (S.play) precargar(true); else precargar();
    var i = alFinal ? n - 1 : S.eje.indexOf(antes); mostrar(i < 0 ? n - 1 : i);
    if (esta("radar") && bandas.indexOf("radar") > -1) avisar();                      // refresca el seguimiento
  }
  // Para el resto de la página: MP_GOES_BANDA sigue siendo una sola (Vigía 360 si está encendido)
  function avisar() {
    var b = esta("radar") ? "radar" : esta("lluvia") ? "lluvia" : (S.sel[0] || null);
    try { window.MP_GOES_BANDA = b; window.dispatchEvent(new CustomEvent("mp-goes", { detail: { banda: b, bandas: S.sel.slice() } })); } catch (e) {}
  }

  function fijar(lista) {
    var antes = S.sel; detener();
    S.sel = ORDEN.filter(function (b) { return lista.indexOf(b) > -1 && BANDAS[b]; });
    antes.forEach(function (b) { if (!esta(b)) { quitarCapa(b); K[b].cuadros = []; K[b].meta = K[b].hd = null; K[b].error = ""; } });
    if (K.lluvia.capa && K.lluvia.capa.setLineas) K.lluvia.capa.setLineas(lineas());
    botones(); avisar();
    if (S.refresco) { clearInterval(S.refresco); S.refresco = null; }
    if (!S.sel.length) { S.pedido++; S.eje = []; S.i = 0; mensaje(""); $("goes-ctl").style.display = "none"; fichas(); escalaMapa(); return; }
    var nuevas = S.sel.filter(function (b) { return antes.indexOf(b) < 0 || !K[b].cuadros.length; });
    if (nuevas.length) mensaje("Cargando…");
    cargar(nuevas);
    S.refresco = setInterval(function () { if (S.sel.length && !S.play) cargar(S.sel.slice()); }, 60000);          // cada minuto: el cuadro nuevo aparece apenas llega
  }
  function alternar(b) {
    if (!b) return fijar([]);
    if (esta(b)) return fijar(S.sel.filter(function (x) { return x !== b; }));
    if (S.sel.length >= MAX_CAPAS) { mensaje("Hasta " + MAX_CAPAS + " capas a la vez: apagá una para sumar " + BANDAS[b] + "."); return; }
    fijar(S.sel.concat(b));
  }

  function iniciar() {
    var cont = $("radar-anim"), m = mapa();
    if (typeof L !== "undefined" && !L.imagenSuave) delete BANDAS.lluvia;
    if (!cont || !m || $("goes-panel") || typeof L === "undefined") return false;
    var host = cont.parentNode, p = panel(); host.parentNode.insertBefore(p, host.nextSibling);
    botones();
    $("goes-sl").oninput = function () { detener(); mostrar(+this.value); };
    $("goes-ahora").onchange = function () { mostrar(S.i); };
    $("goes-play").onclick = function () {
      if (S.play) { detener(); return; }
      if (S.eje.length < 2) return;
      S.play = true; this.textContent = "❚❚"; precargar(true);
      S.timer = setInterval(function () { var n = S.i + 1; if (n >= S.eje.length) n = 0; mostrar(n); }, 500);
    };
    return true;
  }
  window.MP_GOES = {
    activas: function () { return S.sel.slice(); },
    lista: function () { return !!$("goes-panel"); },
    prender: function (b, si) { if (si !== esta(b)) alternar(b); return esta(b); },     // suma o quita una banda sin tocar las otras
    ultimo: function (b) { var l = K[b].cuadros; return l.length ? l[l.length - 1].epoch * 1000 : null; },   // hora del último cuadro (ms)
    ocultar: function (b, si) { if (!!K[b].oculta !== !!si) { K[b].oculta = !!si; opacidad(b); escalaMapa(); } },      // imagen vencida: no se muestra mientras está el respaldo
    nombres: function () { return S.sel.map(function (b) { return BANDAS[b]; }); },
    solo: function (b) { fijar(b ? [b] : []); },                                      // pantalla de monitores: una sola banda
    opacidad: function (v) { if (v == null) return Math.round(K[S.sel[0] || "ir"].opac * 100); ORDEN.forEach(function (b) { K[b].opac = v / 100; opacidad(b); }); fichas(); return v; }
  };
  var t = setInterval(function () { if (iniciar()) clearInterval(t); }, 700);
})();
