/* MetricPoint · animación de las últimas 6 imágenes del radar + clasificación + seguimiento de la celda más convectiva.
 * Se usa igual en index.html y weather_forecast.html:
 *
 *   const RA = RadarAnim.crear({
 *     map, pane: 'radarPane', contenedor: document.getElementById('radar-anim'),
 *     backend: 'https://metricmoisture-backend.onrender.com/api/radar', webmet: 'https://webmet.ohmc.ar',
 *     activos: () => ['RMA11'],            // radares encendidos
 *     campo: () => 'COLMAX',               // campo elegido
 *     opacidad: () => 0.7,
 *     ocultarSimple: (code, ocultar) => {}  // para esconder la capa de "última imagen" cuando la animación la reemplaza
 *   });
 *   RA.sincronizar();                       // llamar al encender/apagar radares, cambiar de campo o refrescar
 */
(function () {
  const PALETA = [[10,'#439cb3'],[12.5,'#3be580'],[15,'#37dd70'],[17.5,'#2ccc64'],[20,'#22bd5a'],[22.5,'#16ae50'],[25,'#10a144'],[27.5,'#54bc2e'],[30,'#93d61b'],[32.5,'#cbdf0b'],[35,'#f4b701'],[37.5,'#e66003'],[40,'#c72503'],[42.5,'#960701'],[45,'#5d0313'],[47.5,'#650056'],[50,'#9f0089'],[52.5,'#68005b'],[55,'#18586e'],[57.5,'#00c4c4'],[60,'#086a6a'],[62.5,'#7a9e9e'],[65,'#a0a4a4'],[67.5,'#545454'],[70,'#636369']];
  const PAL_RGB = PALETA.map(([v, c]) => [v, parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]);
  const CLASES = {                      // color con que se pinta cada clase en el modo "Clasificar"
    debil:   { txt: 'Eco débil',        rgb: [148, 163, 184], a: 70 },
    lluvia:  { txt: 'Lluvia',           rgb: [34, 197, 94],   a: 200 },
    tormenta:{ txt: 'Tormenta',         rgb: [245, 158, 11],  a: 225 },
    severa:  { txt: 'Tormenta severa',  rgb: [239, 68, 68],   a: 240 },
    granizo: { txt: 'Granizo posible',  rgb: [217, 70, 239],  a: 250 }
  };
  const COLOR_CLASE = { debil: '#94a3b8', lluvia: '#22c55e', tormenta: '#f59e0b', tormenta_severa: '#ef4444' };
  const COL_PRINCIPAL = '#ef4444', COL_OTRA = '#f97316';     // seguimiento: roja la más intensa, naranja el resto

  function hora(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return '--:--';
    return d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' });
  }
  // Geometría simple en km (sirve para decenas/cientos de km): rumbo entre dos puntos y desplazamiento de un punto en un rumbo.
  function rumbo(a, b) {
    const dy = b[0] - a[0], dx = (b[1] - a[1]) * Math.cos((a[0] + b[0]) / 2 * Math.PI / 180);
    return (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360;
  }
  function desplazar(p, grados, km) {
    const r = grados * Math.PI / 180;
    return [p[0] + km * Math.cos(r) / 111.32, p[1] + km * Math.sin(r) / (111.32 * Math.cos(p[0] * Math.PI / 180))];
  }
  const NOMBRES = { RMA11: 'Termas de Río Hondo', RMA20: 'Las Lajitas', RMA15: 'Patquía', SATR: 'Radar NOA' };
  const nom = code => NOMBRES[String(code).toUpperCase()] || code;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function crear(cfg) {
    const map = cfg.map;
    const E = {
      hist: {},          // code -> {campo, obs[]}
      capas: {},         // code -> [tileLayer por observación]
      seg: {},           // code -> resultado de /seguimiento
      nuevas: [],        // núcleos que ve el Radar NOA y el radar todavía no
      back: 0,           // 0 = última imagen; 5 = la más vieja
      playing: false, timer: null,
      clasificar: false, filtro: 'todo', seguir: (function () { try { return localStorage.getItem('mp_seguir_radar') !== '0'; } catch (e) { return true; } })(), claseCapa: null,
      umbrales: { lluvia: 20, tormenta: 40, severa: 50, granizo: 55 },
      overlay: L.layerGroup().addTo(map), ver: 0, ultimaClave: ''
    };

    // ---------- interfaz ----------
    const raiz = cfg.contenedor;
    raiz.innerHTML = `
      <div style="border-top:1px solid rgba(100,116,139,.35);padding-top:8px;margin-top:4px">
        <div style="display:flex;align-items:center;gap:8px">
          <button data-ra="play" aria-label="Reproducir" style="width:34px;height:34px;border-radius:9px;background:#0ea5e9;color:#0f172a;font-weight:900;border:0;cursor:pointer">▶</button>
          <input data-ra="slider" type="range" min="0" max="5" value="5" style="flex:1;accent-color:#0ea5e9" aria-label="Imagen del radar">
          <span data-ra="hora" style="font:700 11px ui-monospace,monospace;color:#e2e8f0;min-width:84px;text-align:right">--:--</span>
        </div>
        <div data-ra="estado" style="font-size:10px;color:#94a3b8;margin-top:3px"></div>
        <div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:6px;font-size:11px;color:#e2e8f0">
          <label data-ra="clasw" style="display:flex;align-items:center;gap:5px">Mostrar
            <select data-ra="clas" style="background:#0f172a;color:#e2e8f0;border:1px solid #0ea5e9;border-radius:6px;padding:2px 4px;font-size:11px">
              <option value="todo">Todo</option><option value="lluvia">Solo lluvia</option><option value="tormenta">Solo tormenta</option><option value="severa">Solo tormenta severa</option>
            </select></label>
          <label data-ra="segw" style="display:flex;align-items:center;gap:5px;cursor:pointer"><input data-ra="seg" type="checkbox" checked style="accent-color:#0ea5e9"> Seguir celdas <span style="color:#ef4444">●</span> más intensa <span style="color:#f97316">●</span> otras</label>
        </div>
        <div data-ra="leyenda" style="display:none;gap:10px;flex-wrap:wrap;margin-top:6px;font-size:10px;color:#cbd5e1"></div>
        <div data-ra="panel" style="display:none;margin-top:8px;padding:8px 10px;border-radius:10px;background:rgba(15,23,42,.75);border:1px solid rgba(245,158,11,.4);font-size:11px;line-height:1.45;color:#e2e8f0"></div>
      </div>`;
    const q = k => raiz.querySelector(`[data-ra="${k}"]`);
    const ui = { clasw: q('clasw'), segw: q('segw'), play: q('play'), slider: q('slider'), hora: q('hora'), estado: q('estado'), clas: q('clas'), seg: q('seg'), leyenda: q('leyenda'), panel: q('panel') };

    // ---------- utilidades ----------
    const activos = () => (cfg.activos() || []).filter(c => E.hist[c] && E.hist[c].obs.length);
    const obsActual = code => { const o = E.hist[code] && E.hist[code].obs; return o && o.length ? o[Math.max(0, o.length - 1 - E.back)] : null; };
    const maxBack = () => Math.max(0, ...activos().map(c => E.hist[c].obs.length - 1));
    const absUrl = (u, id) => (window.MP_WEBMET_PAUSADO && id ? `${cfg.backend}/tile/${id}/{z}/{x}/{y}.png` : u.startsWith('http') ? u : cfg.webmet + u);
    const urlProxy = (id, z, x, y) => `${cfg.backend}/tile/${id}/${z}/${x}/${y}.png`;

    async function json(url) {
      const r = await fetch(url, (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) ? { signal: AbortSignal.timeout(45000) } : undefined);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }

    // Historial directo desde WebMet (lo pide el navegador del usuario, igual que el visor de WebMet). Se usa cuando el
    // servidor propio no tiene imágenes recientes (p. ej. WebMet no le responde al servidor): así la animación nunca
    // queda con imágenes de horas o días atrás mientras la "última imagen" es de hace minutos.
    async function historialDirecto(code, campo) {
      if (campo !== 'COLMAX' && campo !== 'DBZH') return null;
      const d = await json(`${cfg.webmet}/api/v1/cogs?radar_code=${code}&product_key=${campo}&vol_nr=01&vol_nr=02&strategy=0315&page_size=10`);
      let l = (d.cogs || []).filter(o => o.radar_code === code && o.product_key === campo && o.tile_url && o.bbox)
        .map(o => ({ id: o.id, observation_time: o.observation_time, bbox: o.bbox, tile_url: o.tile_url, radar_coverage_m: o.radar_coverage_m, vol_nr: o.vol_nr }))
        .sort((a, b) => new Date(a.observation_time) - new Date(b.observation_time));
      if (!l.length) return null;
      const tope = new Date(l[l.length - 1].observation_time).getTime() - 90 * 60000;
      l = l.filter(o => new Date(o.observation_time).getTime() >= tope).slice(-6);
      return { observaciones: l, completo: l.length >= 6, fuente: 'webmet-directo' };
    }
    // ---------- celdas detectadas en el navegador (cuando WebMet no le responde al servidor) ----------
    // Misma regla que el servidor: zoom 7 (~1,1 km por píxel), 40 dBZ o más, zonas conexas de 4 píxeles o más, centro
    // ponderado por intensidad. Al servidor solo se mandan posiciones e intensidades; el seguimiento se calcula allá.
    const SEG_Z = 7, UMB_T = 40, MIN_PX = 4;
    const memoCeldas = new Map();
    function tileXY(lat, lon, z) {
      const n = 2 ** z;
      const x = Math.floor((lon + 180) / 360 * n);
      const y = Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n);
      return [Math.max(0, Math.min(n - 1, x)), Math.max(0, Math.min(n - 1, y))];
    }
    function cargarImg(url) {
      return new Promise(res => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => res(null); im.src = url; });
    }
    async function celdasDe(o) {
      if (memoCeldas.has(o.id)) return memoCeldas.get(o.id);
      const bb = o.bbox;
      const [x0, y1] = tileXY(bb.min_lat, bb.min_lon, SEG_Z), [x1, y0] = tileXY(bb.max_lat, bb.max_lon, SEG_Z);
      const nx = x1 - x0 + 1, ny = y1 - y0 + 1;
      if (nx * ny > 36) { E.diagNav = 'área grande'; return null; }
      const W = nx * 256, H = ny * 256, dbz = new Float32Array(W * H).fill(NaN);
      const cv = document.createElement('canvas'); cv.width = cv.height = 256;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      const plantilla = absUrl(o.tile_url, o.id);
      const pedidos = [];
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
        pedidos.push(cargarImg(plantilla.replace('{z}', SEG_Z).replace('{x}', x0 + i).replace('{y}', y0 + j)).then(im => [i, j, im]));
      let fallas = 0;
      for (const [i, j, im] of await Promise.all(pedidos)) {
        if (!im) { fallas++; continue; }
        ctx.clearRect(0, 0, 256, 256); ctx.drawImage(im, 0, 0);
        let d;
        try { d = ctx.getImageData(0, 0, 256, 256).data; } catch (e) { E.diagNav = 'WebMet no permite leer la imagen'; return null; }
        for (let py = 0; py < 256; py++) for (let px = 0; px < 256; px++) {
          const k = (py * 256 + px) * 4;
          if (d[k + 3] < 40) continue;
          const v = dbzDeColor(d[k], d[k + 1], d[k + 2]);
          if (v !== null) dbz[(j * 256 + py) * W + i * 256 + px] = v;
        }
      }
      if (fallas > nx * ny / 2) { E.diagNav = `no cargaron ${fallas} de ${nx * ny} teselas (${plantilla.slice(0, 60)})`; return null; }
      const visto = new Uint8Array(W * H), celdas = [];
      for (let p0 = 0; p0 < W * H; p0++) {
        if (visto[p0] || !(dbz[p0] >= UMB_T)) continue;
        const pila = [p0], comp = []; visto[p0] = 1;
        while (pila.length) {
          const p = pila.pop(); comp.push(p);
          const r = (p / W) | 0, c = p % W;
          for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
            const rr = r + dr, cc = c + dc;
            if (rr < 0 || cc < 0 || rr >= H || cc >= W) continue;
            const q = rr * W + cc;
            if (!visto[q] && dbz[q] >= UMB_T) { visto[q] = 1; pila.push(q); }
          }
        }
        if (comp.length < MIN_PX) continue;
        let sw = 0, sx = 0, sy = 0, mx = 0;
        for (const p of comp) { const v = dbz[p], w = Math.max(v - (UMB_T - 5), 1); sw += w; sx += (p % W) * w; sy += ((p / W) | 0) * w; if (v > mx) mx = v; }
        const n = 256 * 2 ** SEG_Z, gx = x0 * 256 + sx / sw + .5, gy = y0 * 256 + sy / sw + .5;
        const lon = gx / n * 360 - 180, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * gy / n))) * 180 / Math.PI;
        const kmPx = 40075.017 * Math.cos(lat * Math.PI / 180) / n;
        celdas.push({ lat: +lat.toFixed(4), lon: +lon.toFixed(4), max_dbz: +mx.toFixed(1), area_km2: +(comp.length * kmPx * kmPx).toFixed(1) });
      }
      celdas.sort((a, b) => b.max_dbz - a.max_dbz || b.area_km2 - a.area_km2);
      const res = celdas.slice(0, 30);
      memoCeldas.set(o.id, res);
      if (memoCeldas.size > 60) memoCeldas.delete(memoCeldas.keys().next().value);
      return res;
    }
    async function seguimientoNavegador(code) {
      const h = E.hist[code];
      if (!h || (h.campo !== 'COLMAX' && h.campo !== 'DBZH') || h.obs.length < 2) return null;
      const celdas = {};
      for (const o of h.obs) { const c = await celdasDe(o); if (c === null) return null; celdas[o.id] = c; }
      const r = await fetch(`${cfg.backend}/${code}/seguimiento_cliente`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ obs: h.obs.map(o => ({ id: o.id, observation_time: o.observation_time, bbox: o.bbox })), celdas }) });
      if (!r.ok) { E.diagNav = 'servidor ' + r.status; return null; }
      return r.json();
    }
    const nuevo = h => { const o = h && h.observaciones; return o && o.length ? new Date(o[o.length - 1].observation_time).getTime() : 0; };

    // ---------- capas de animación ----------
    function limpiarCapas(code) {
      (E.capas[code] || []).forEach(l => map.removeLayer(l));
      E.capas[code] = [];
    }
    function armarCapas(code) {
      limpiarCapas(code);
      const h = E.hist[code];
      E.capas[code] = h.obs.map(o => {
        const bb = o.bbox;
        const opc = { pane: cfg.pane, opacity: 0, minZoom: 4, maxNativeZoom: 10, maxZoom: 18,
          bounds: L.latLngBounds([bb.min_lat, bb.min_lon], [bb.max_lat, bb.max_lon]) };
        const campo = h.campo || (cfg.campo && cfg.campo());
        const limpia = (campo === 'COLMAX' || campo === 'DBZH') && L.tileLayer.limpia && window.MPRadarLimpio && MPRadarLimpio.activo();
        const capa = limpia ? L.tileLayer.limpia(absUrl(o.tile_url, o.id), opc, (z, x, y) => urlProxy(o.id, z, x, y))
          : (window.MPRadarLimpio && MPRadarLimpio.conMascara && MPRadarLimpio.conMascara(campo)) ? L.tileLayer.limpiaMascara(absUrl(o.tile_url, o.id), opc, (z, x, y) => urlProxy(o.id, z, x, y), MPRadarLimpio.mascara(code, o.observation_time, cfg.backend, cfg.webmet))
          : L.tileLayer(absUrl(o.tile_url, o.id), opc);
        // si WebMet ya no entrega una imagen vieja, se pide a través del servidor propio
        capa.on('tileerror', e => {
          if (e.tile && !e.tile.dataset.fb) { e.tile.dataset.fb = '1'; e.tile.src = urlProxy(o.id, e.coords.z, e.coords.x, e.coords.y); }
        });
        return capa.addTo(map);
      });
    }
    function mostrar() {
      const op = (cfg.respaldoActivo && cfg.respaldoActivo()) ? 0 : cfg.opacidad();   // con el respaldo del SMN activo, las imágenes viejas de WebMet no se dibujan
      const hay = activos();
      Object.keys(E.capas).forEach(code => {
        const lista = E.capas[code] || [];
        const idxVisible = lista.length ? lista.length - 1 - Math.min(E.back, lista.length - 1) : -1;
        lista.forEach((l, i) => l.setOpacity(!E.clasificar && i === idxVisible && hay.includes(code) ? op : 0));
      });
      if (E.clasificar) pintarClases();
      const refs = hay.map(obsActual).filter(Boolean);
      if (refs.length) {
        const ult = refs[0];
        const dif = Math.round((Date.now() - new Date(ult.observation_time)) / 60000);
        ui.hora.textContent = hora(ult.observation_time);
        ui.estado.textContent = E.back === 0 ? `Última imagen · hace ${dif} min` : `Imagen ${hay.length ? E.hist[hay[0]].obs.length - E.back : ''} de ${E.hist[hay[0]].obs.length} · hace ${dif} min`;
        const comb = refs.find(o => o.corto_hora);      // imagen combinada: la zona que tapan los cerros es de un barrido anterior
        if (comb) ui.estado.textContent += ` · Las Lajitas, oeste y Salta capital: ${hora(comb.corto_hora)}`;
      }
    }

    // ---------- clasificación (se repinta cada tesela por clase) ----------
    const memoClase = new Map();
    function dbzDeColor(r, g, b) {
      const k = (r << 16) | (g << 8) | b;
      if (memoClase.has(k)) return memoClase.get(k);
      let mejor = null, md = 1e9;
      for (const [v, pr, pg, pb] of PAL_RGB) {
        const d = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2;
        if (d < md) { md = d; mejor = v; }
      }
      const res = md <= 48 * 48 ? mejor : null;
      memoClase.set(k, res);
      return res;
    }
    function enBanda(v, f) {
      const u = E.umbrales;
      if (f === 'lluvia') return v >= u.lluvia && v < u.tormenta;
      if (f === 'tormenta') return v >= u.tormenta && v < u.severa;
      if (f === 'severa') return v >= u.severa;
      return true;
    }
    function claseDe(dbz) {
      const u = E.umbrales;
      if (dbz >= u.granizo) return CLASES.granizo;
      if (dbz >= u.severa) return CLASES.severa;
      if (dbz >= u.tormenta) return CLASES.tormenta;
      if (dbz >= u.lluvia) return CLASES.lluvia;
      return CLASES.debil;
    }
    const CapaClases = L.GridLayer.extend({
      initialize: function (obsId, opts, filtro) { this._obsId = obsId; this._filtro = filtro; L.GridLayer.prototype.initialize.call(this, opts); },
      createTile: function (c, done) {
        const filtro = this._filtro;
        const cv = document.createElement('canvas'); cv.width = cv.height = 256;
        const img = new Image(); img.crossOrigin = 'anonymous';
        img.onload = () => {
          try {
            const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0);
            const im = ctx.getImageData(0, 0, 256, 256), d = im.data;
            for (let i = 0; i < d.length; i += 4) {
              if (d[i + 3] < 40) { d[i + 3] = 0; continue; }
              const v = dbzDeColor(d[i], d[i + 1], d[i + 2]);
              if (v === null) { d[i + 3] = 0; continue; }
              if (!enBanda(v, filtro)) d[i + 3] = 0;          // se conserva el color original de WebMet
            }
            ctx.putImageData(im, 0, 0);
          } catch (e) { /* sin permiso de lectura: tesela vacía */ }
          done(null, cv);
        };
        img.onerror = () => done(null, cv);
        img.src = urlProxy(this._obsId, c.z, c.x, c.y);
        return cv;
      }
    });
    function pintarClases() {
      const claves = E.filtro + ':' + activos().map(code => { const o = obsActual(code); return o ? o.id : ''; }).join('|');
      if (E.claseCapa && E.claseCapa.clave === claves) return;
      quitarClases();
      E.claseCapa = { clave: claves, capas: [] };
      activos().forEach(code => {
        const o = obsActual(code); if (!o) return;
        const bb = o.bbox;
        const l = new CapaClases(o.id, { pane: cfg.pane, opacity: cfg.opacidad(), maxNativeZoom: 10, minZoom: 4, maxZoom: 18,
          bounds: L.latLngBounds([bb.min_lat, bb.min_lon], [bb.max_lat, bb.max_lon]) }, E.filtro);
        l.addTo(map); E.claseCapa.capas.push(l);
      });
    }
    function quitarClases() {
      if (E.claseCapa) E.claseCapa.capas.forEach(l => map.removeLayer(l));
      E.claseCapa = null;
    }

    function leyendaClases() {
      const u = E.umbrales;
      const txt = { lluvia: `Solo lluvia: ${u.lluvia}–${u.tormenta} dBZ`, tormenta: `Solo tormenta: ${u.tormenta}–${u.severa} dBZ`, severa: `Solo tormenta severa: ${u.severa} dBZ o más (≥ ${u.granizo}: granizo posible)` }[E.filtro];
      ui.leyenda.style.display = E.clasificar ? 'flex' : 'none';
      ui.leyenda.textContent = txt ? txt : '';
    }

    // ---------- dibujo de una celda seguida (roja la más intensa, naranja el resto) ----------
    function dibujarCelda(c, col, principal, code) {
        // ---- trayectoria recorrida (con borde oscuro para que se lea sobre cualquier fondo) ----
        const pts = c.trayectoria.map(p => [p.lat, p.lon]);
        if (pts.length > 1) {
          L.polyline(pts, { color: '#0f172a', weight: 8, opacity: .55, interactive: false }).addTo(E.overlay);
          L.polyline(pts, { color: '#ffffff', weight: 4, opacity: 1, interactive: false }).addTo(E.overlay);
        }
        c.trayectoria.forEach((p, i) => L.circleMarker([p.lat, p.lon], { radius: i === c.trayectoria.length - 1 ? 0 : 4, color: '#0f172a', weight: 2, fillColor: '#fff', fillOpacity: 1 })
          .bindTooltip(`${hora(p.hora)} · ${p.max_dbz} dBZ`).addTo(E.overlay));
        // ---- zona de influencia: el núcleo de la tormenta hoy y una franja que se ensancha con la incertidumbre del pronóstico ----
        const r0 = Math.max(4, Math.sqrt((c.area_km2 || 30) / Math.PI));            // radio equivalente del núcleo (km)
        const fut = [[c.lat, c.lon]].concat((c.pronostico || []).map(p => [p.lat, p.lon]));
        const anchos = [r0].concat((c.pronostico || []).map(p => r0 + (p.incertidumbre_km || 0)));
        if (fut.length > 1) {
          const izq = [], der = [];
          fut.forEach((p, i) => {
            const a = fut[Math.max(0, i - 1)], b = fut[Math.min(fut.length - 1, i + 1)];
            const rb = rumbo(a, b);
            izq.push(desplazar(p, rb - 90, anchos[i])); der.push(desplazar(p, rb + 90, anchos[i]));
          });
          L.polygon(izq.concat(der.reverse()), { color: col, weight: 2, opacity: .85, dashArray: '8 6', fillColor: col, fillOpacity: .22, interactive: false }).addTo(E.overlay);
          const fin = fut[fut.length - 1];
          L.circle(fin, { radius: anchos[anchos.length - 1] * 1000, color: col, weight: 2, opacity: .85, dashArray: '8 6', fillColor: col, fillOpacity: .12, interactive: false }).addTo(E.overlay);
          // ---- trayectoria prevista, con flecha en la punta ----
          L.polyline(fut, { color: '#0f172a', weight: 9, opacity: .6, interactive: false }).addTo(E.overlay);
          L.polyline(fut, { color: col, weight: 5, dashArray: '10 7', opacity: 1, interactive: false }).addTo(E.overlay);
          const rf = rumbo(fut[fut.length - 2], fin);
          L.marker(fin, { interactive: false, icon: L.divIcon({ className: '', iconSize: [0, 0],
            html: `<svg width="22" height="22" viewBox="-17 -17 34 34" style="position:absolute;left:-11px;top:-11px;transform:rotate(${rf}deg);filter:drop-shadow(0 1px 3px #000a)"><path d="M0,-15 L11,11 L0,5 L-11,11 Z" fill="${col}" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/></svg>` }) }).addTo(E.overlay);
        }
        // núcleo actual: área aproximada de la celda
        L.circle([c.lat, c.lon], { radius: r0 * 1000, color: col, weight: 3, opacity: 1, fillColor: col, fillOpacity: .30, interactive: false }).addTo(E.overlay);
        (c.pronostico || []).filter(p => principal ? (p.min === 30 || p.min === 60) : p.min === 60).forEach(p => {   // menos etiquetas: mapa más limpio
          L.marker([p.lat, p.lon], { icon: L.divIcon({ className: '', iconSize: [0, 0],
            html: `<span style="position:absolute;transform:translate(-50%,-50%);white-space:nowrap;font:800 9px system-ui;color:#fff;background:${col};padding:0 4px;border-radius:7px;border:1px solid #fff;box-shadow:0 1px 3px #000a">+${p.min}′</span>` }),
            interactive: false }).addTo(E.overlay);
        });
        L.marker([c.lat, c.lon], { icon: L.divIcon({ className: '', iconSize: [0, 0],
          html: `<span style="position:absolute;transform:translate(-50%,-50%);width:15px;height:15px;border-radius:50%;border:2px solid #fff;background:${col};box-shadow:0 0 0 3px ${col}66,0 0 8px #000b;display:block"></span>` }) })
          .bindTooltip(`${principal ? 'Celda más intensa' : 'Celda'} · ${esc(nom(code))}<br>${CLASES[c.clase === 'tormenta_severa' ? 'severa' : c.clase].txt} · ${c.max_dbz} dBZ · núcleo ≈ ${Math.round(c.area_km2 || 0)} km²${c.velocidad_kmh != null ? `<br>${c.velocidad_kmh} km/h ${esc(c.rumbo_texto || '')}` : ''}`).addTo(E.overlay);
    }

    // ---------- seguimiento de la celda ----------
    function dibujarSeguimiento() {
      E.overlay.clearLayers();
      ui.panel.style.display = 'none';
      if (!E.seguir) return;
      E.nuevas.forEach(c => L.circleMarker([c.lat, c.lon], { radius: 11, color: '#22d3ee', weight: 2.5, dashArray: '4 4', fillOpacity: 0 })
        .bindTooltip(`<b>Posible celda nueva</b> · ${esc(c.max_dbz)} dBZ estimados<br>La ve el satélite (Radar NOA, ${hora(c.hora)}) y el radar todavía no.<br><span style="color:#94a3b8">Orientativo: puede no convertirse en tormenta</span>`).addTo(E.overlay));
      let mejor = null;
      const todas = [], otrasSueltas = [];
      const sinC = ((cfg.sinarame && cfg.sinarame()) || []).concat((cfg.satRadar && cfg.satRadar()) || []);
      [...new Set(activos().concat(sinC))].forEach(code => {
        const s = E.seg[code]; if (!s) return;
        (s.ecos_nuevos_sin_confirmar || []).forEach(e => L.circleMarker([e.lat, e.lon], { radius: 8, color: '#ffffff', weight: 2, dashArray: '3 4', fillOpacity: 0 })
          .bindTooltip(`Eco nuevo · ${e.max_dbz} dBZ<br>Se toma como tormenta si se repite en la próxima imagen`).addTo(E.overlay));
        (s.ecos_fijos || []).forEach(e => L.circleMarker([e.lat, e.lon], { radius: 6, color: '#94a3b8', weight: 2, dashArray: '2 3', fillOpacity: 0, pane: 'markerPane' })
          .bindTooltip(`${e.actividad_electrica === false ? 'Eco sin rayos' : 'Eco fijo'} · ${e.max_dbz} dBZ<br>${esc(e.nota)}`).addTo(E.overlay));
        (s.actividad_electrica || []).forEach(e => L.marker([e.lat, e.lon], { pane: 'markerPane', icon: L.divIcon({ className: '', iconSize: [0, 0],
            html: '<span style="position:absolute;transform:translate(-50%,-50%);font:900 15px system-ui;color:#fde047;text-shadow:0 0 3px #000,0 0 6px #000">⚡</span>' }) })
          .bindTooltip(`Actividad eléctrica · ${e.max_dbz} dBZ · ${e.rayos} rayo(s)<br>${esc(e.nota)}`).addTo(E.overlay));
        (s.otras_celdas || []).forEach(c => otrasSueltas.push(c));
        ((s.rotacion && s.rotacion.firmas) || []).forEach(f => {
          const col = { fuerte: '#e879f9', moderada: '#fb923c', 'débil': '#facc15' }[f.intensidad] || '#fb923c';
          L.polyline([[f.acerca.lat, f.acerca.lon], [f.aleja.lat, f.aleja.lon]], { color: '#60a5fa', weight: 3, opacity: .9, interactive: false }).addTo(E.overlay);
          L.marker([f.lat, f.lon], { icon: L.divIcon({ className: '', iconSize: [0, 0],
            html: `<span style="position:absolute;transform:translate(-50%,-50%);width:30px;height:30px;border-radius:50%;border:3px dashed ${col};display:flex;align-items:center;justify-content:center;font:900 16px system-ui;color:${col};text-shadow:0 0 4px #000;background:#0f172a99">${f.ciclonica ? '↻' : '↺'}</span>` }) })
            .bindTooltip(`Giro ${esc(f.intensidad)} · Vrot ${f.vrot_ms} m/s · ${esc(f.sentido)}<br>Ø ${f.diametro_km} km · celda ${f.max_dbz_celda} dBZ<br><span style="color:#94a3b8">Velocidad Doppler 0,5°: firma orientativa</span>`).addTo(E.overlay);
        });
        [s.celda].concat(s.celdas_seguidas || []).forEach(c => { if (c) todas.push({ code, celda: c, s }); });
      });
      todas.sort((a, b) => b.celda.max_dbz - a.celda.max_dbz || (b.celda.area_km2 || 0) - (a.celda.area_km2 || 0));
      mejor = todas[0] || null;
      const cerca = (a, b) => Math.hypot((a.lat - b.lat) * 111, (a.lon - b.lon) * 95) < 4;
      otrasSueltas.forEach(o => { if (!todas.some(t => cerca(t.celda, o))) L.circleMarker([o.lat, o.lon], { radius: 5, color: COL_OTRA, weight: 2, fillOpacity: .2 })
        .bindTooltip(`Otra celda · ${o.max_dbz} dBZ (sin movimiento estimado)`).addTo(E.overlay); });
      todas.slice().reverse().forEach(t => dibujarCelda(t.celda, t === mejor ? COL_PRINCIPAL : COL_OTRA, t === mejor, t.code));
      if (!mejor) {
        const msg = [...new Set(activos().concat(sinC))].map(c => E.seg[c] && E.seg[c].mensaje && ((E.seg[c].fuente === 'SINARAME' ? nom(c) + ' (SINARAME): ' : '') + E.seg[c].mensaje)).filter(Boolean)[0];
        if (msg) { ui.panel.style.display = 'block'; ui.panel.style.borderColor = 'rgba(148,163,184,.4)'; ui.panel.textContent = msg + (E.diagNav ? ` [detección local: ${E.diagNav}]` : ''); }
        return;
      }
      const c = mejor.celda, col = COL_PRINCIPAL;
      const filas = [];
      if (mejor.s.fuente === 'SINARAME') filas.push('<span style="color:#fde68a;font-size:10px">Imagen del visor del SINARAME · ecos de antes filtrados · confirmada con 2 imágenes seguidas</span>');
      filas.push(`<b style="color:${col}">${esc(nom(mejor.code))} · ${esc(CLASES[c.clase === 'tormenta_severa' ? 'severa' : c.clase].txt)} · ${c.max_dbz} dBZ</b>${c.granizo_posible ? ' <span style="color:#e879f9">· granizo posible</span>' : ''}`);
      if (c.velocidad_kmh === null || c.velocidad_kmh === undefined) {
        filas.push('Movimiento: todavía no se puede estimar (hacen falta al menos 2 imágenes seguidas).');
      } else {
        filas.push(`Desplazamiento: <b>${c.velocidad_kmh} km/h</b>, ${esc(c.rumbo_texto)}${c.tendencia ? ' · ' + esc(c.tendencia) : ''}`);
        filas.push(`<span style="color:#94a3b8">Calculado con ${c.puntos_usados} imágenes · confianza ${esc(c.confianza)}</span>`);
      }
      if (c.rotacion) filas.push(`<b style="color:#e879f9">↻ Giro ${esc(c.rotacion.intensidad)} en la celda</b> · Vrot ${c.rotacion.vrot_ms} m/s, ${esc(c.rotacion.sentido)} (velocidad Doppler)`);
      else { const fr = activos().flatMap(k => (E.seg[k] && E.seg[k].rotacion && E.seg[k].rotacion.firmas) || []); if (fr.length) filas.push(`<span style="color:#fb923c">↻ ${fr.length} firma${fr.length > 1 ? 's' : ''} de giro en otras celdas</span>`); }
      if (c.area_km2) filas.push(`Núcleo de la celda: ≈ <b>${Math.round(c.area_km2)} km²</b>. La franja punteada marca por dónde podría pasar (se ensancha con la incertidumbre).`);
      if ((c.podria_alcanzar || []).length) filas.push('Podría alcanzar: ' + c.podria_alcanzar.map(l => `<b>${esc(l.localidad)}</b> (~${l.en_min} min)`).join(', '));
      else if ((c.pronostico || []).length) filas.push('En la próxima hora no se prevé que alcance una localidad de la lista.');
      const resto = todas.filter(t => t !== mejor);
      if (resto.length) filas.push(`<span style="color:${COL_OTRA}"><b>Otras ${resto.length} celda${resto.length > 1 ? 's' : ''} seguida${resto.length > 1 ? 's' : ''} (naranja):</b></span> ` +
        resto.slice(0, 5).map(t => `${esc(nom(t.code))} ${t.celda.max_dbz} dBZ${t.celda.velocidad_kmh != null ? ` → ${esc((t.celda.rumbo_texto || '').replace('hacia el ', ''))} ${t.celda.velocidad_kmh} km/h` : ''}` +
          ((t.celda.podria_alcanzar || []).length ? ` (podría alcanzar ${esc(t.celda.podria_alcanzar[0].localidad)} ~${t.celda.podria_alcanzar[0].en_min} min)` : '')).join(' · '));
      if (mejor.s.fuente === 'navegador') filas.push('<span style="color:#94a3b8;font-size:10px">Celdas detectadas en tu dispositivo con las imágenes del radar.</span>');
      filas.push(`<span style="color:#94a3b8;font-size:10px">${esc(mejor.s.aviso || '')}</span>`);
      ui.panel.style.display = 'block';
      ui.panel.style.borderColor = col + '99';
      ui.panel.innerHTML = filas.join('<br>');
    }

    // ---------- carga de datos ----------
    async function cargarUmbrales() {
      try {
        const u = await json(`${cfg.backend}/umbrales`);
        E.umbrales = { lluvia: u.lluvia.desde_dbz, tormenta: u.tormenta.desde_dbz, severa: u.tormenta_severa.desde_dbz, granizo: u.granizo_posible_desde_dbz };
        leyendaClases();
      } catch (e) { /* se usan los valores por defecto */ }
    }
    async function sincronizar() {
      const ver = ++E.ver;
      const lista = cfg.activos() || [], campo = cfg.campo();
      const sinC = (cfg.sinarame && cfg.sinarameBackend && cfg.sinarame()) || [];
      const satC = (cfg.satRadar && cfg.satRadarUrl && cfg.satRadar()) || [];   // seguimiento sobre el radar satelital (GOES-19)
      // Clasificación por dBZ y seguimiento de celdas solo valen para los campos de reflectividad (COLMAX, Z@0.5);
      // con ZDR/KDP se muestra la animación con los colores originales de WebMet.
      const esDbz = campo === 'COLMAX' || campo === 'DBZH';
      ui.clasw.style.display = esDbz ? 'flex' : 'none';
      ui.segw.style.display = esDbz ? 'flex' : 'none';
      if (!esDbz) {
        if (E.clasificar) { E.filtro = 'todo'; E.clasificar = false; ui.clas.value = 'todo'; quitarClases(); leyendaClases(); }
        E.seg = {}; E.nuevas = [];
      }
      // apaga lo de radares que ya no están activos
      Object.keys(E.capas).forEach(code => { if (!lista.includes(code)) { limpiarCapas(code); delete E.hist[code]; delete E.seg[code]; cfg.ocultarSimple(code, false); } });
      await Promise.all(lista.map(async code => {
        try {
          const [hs, hd] = await Promise.all([
            json(`${cfg.backend}/${code}/historial?campo=${campo}`).catch(() => null),
            historialDirecto(code, campo).catch(() => null)]);
          if (ver !== E.ver) return;
          const h = nuevo(hd) > nuevo(hs) + 5 * 60000 ? hd : hs;      // la serie más nueva (el servidor puede haber quedado atrasado)
          if (!h) throw new Error('sin historial');
          E.servidorAtrasado = E.servidorAtrasado || {};
          E.servidorAtrasado[code] = !!(hd && h === hd && Date.now() - nuevo(hs) > 40 * 60000);
          const previo = E.hist[code];
          const clave = h.observaciones.map(o => o.id).join(',');
          if (!previo || previo.campo !== campo || previo.clave !== clave) {
            E.hist[code] = { campo, clave, obs: h.observaciones, completo: h.completo };
            if (h.observaciones.length >= 2) armarCapas(code); else limpiarCapas(code);
          }
          cfg.ocultarSimple(code, h.observaciones.length >= 2);
        } catch (e) { console.warn('Radar animación', code, e.message); cfg.ocultarSimple(code, false); }
      }));
      if (ver !== E.ver) return;
      const n = maxBack();
      ui.slider.max = n; ui.slider.disabled = n < 1; ui.play.disabled = n < 1;
      ui.play.style.opacity = n < 1 ? .4 : 1;
      if (E.back > n) E.back = n;
      if (!E.playing) { E.back = Math.min(E.back, n); }
      ui.slider.value = n - E.back;
      const h0 = activos()[0];
      ui.slider.parentNode.style.display = ui.estado.style.display = lista.length ? '' : 'none';   // sin radares sueltos no hay nada que animar acá
      if (!h0) ui.estado.textContent = lista.length ? 'Cargando imágenes…' : 'La animación del Radar NOA está abajo, en Satélite GOES-19.';
      else if (n < 1) ui.estado.textContent = 'El servidor recién empieza a guardar imágenes: la animación estará lista en unos minutos.';
      else if (E.hist[h0].obs.length < 6) ui.estado.textContent = `Hay ${E.hist[h0].obs.length} de 6 imágenes guardadas (se suma una apenas WebMet la publica).`;
      mostrar();
      if (n >= 1 && E.hist[h0] && E.hist[h0].obs.length >= 2 && E.back === 0 && !E.playing) { /* queda en la última */ }
      dibujarSeguimiento();
      // El seguimiento se pide DESPUÉS de mostrar la animación (el del SINARAME puede tardar en calcularse)
      if (esDbz) {
        await Promise.all(lista.map(async code => {
        if (esDbz && !sinC.includes(code)) try {
          let s = await json(`${cfg.backend}/${code}/seguimiento`).catch(() => null);
          const fr = (s && s.frames) || [];
          const viejo = (E.servidorAtrasado && E.servidorAtrasado[code]) || !fr.length || Date.now() - new Date(fr[fr.length - 1].hora) > 40 * 60000;
          if (viejo) {                                  // WebMet no le responde al servidor: las celdas las detecta este navegador
            const sn = await seguimientoNavegador(code).catch(e => { E.diagNav = String(e && e.message || e); return null; });
            if (sn && (sn.frames || []).length) s = sn;
          }
          const fr2 = (s && s.frames) || [];
          if ((!fr2.length || Date.now() - new Date(fr2[fr2.length - 1].hora) > 40 * 60000) && cfg.sinarameBackend) {   // último recurso: SINARAME
            try { s = await json(`${cfg.sinarameBackend}/${code}/seguimiento`); } catch (e) { s = null; }
          }
          if (ver === E.ver) { if (s) E.seg[code] = s; else delete E.seg[code]; }
        } catch (e) { /* sin seguimiento */ }
        }).concat(sinC.map(async code => {      // radares que se ven con la imagen del SINARAME
          try { const s = await json(`${cfg.sinarameBackend}/${code}/seguimiento`); if (ver === E.ver) E.seg[code] = s; } catch (e) { delete E.seg[code]; }
        })).concat(satC.map(async code => {     // radar satelital: mismo método de seguimiento, celdas del GOES-19
          try { const s = await json(cfg.satRadarUrl); if (ver === E.ver) E.seg[code] = s; } catch (e) { delete E.seg[code]; }
        })).concat(cfg.nuevasUrl && (lista.length || sinC.length || satC.length) ? [json(cfg.nuevasUrl)
          .then(d => { if (ver === E.ver) E.nuevas = (d.nuevas || []).map(c => ({ ...c, hora: d.hora })); }).catch(() => { E.nuevas = []; })] : [(E.nuevas = [])]));
        Object.keys(E.seg).forEach(c => { if (!lista.includes(c) && !sinC.includes(c) && !satC.includes(c)) delete E.seg[c]; });
        if (ver === E.ver) dibujarSeguimiento();
      }
    }

    // ---------- controles ----------
    function irA(back) { E.back = Math.max(0, Math.min(maxBack(), back)); ui.slider.value = maxBack() - E.back; mostrar(); }
    function parar() { E.playing = false; clearTimeout(E.timer); E.timer = null; ui.play.textContent = '▶'; }
    function reproducir() {
      if (maxBack() < 1) return;
      E.playing = true; ui.play.textContent = '⏸';
      if (E.back === 0) irA(maxBack());
      clearTimeout(E.timer);
      const paso = () => {
        if (!E.playing) return;
        if (E.back <= 0) { E.timer = setTimeout(() => { if (E.playing) { irA(maxBack()); E.timer = setTimeout(paso, 700); } }, 1500); return; }
        irA(E.back - 1);
        E.timer = setTimeout(paso, 700);
      };
      E.timer = setTimeout(paso, 700);
    }
    ui.play.onclick = () => (E.playing ? parar() : reproducir());
    ui.slider.oninput = () => { parar(); irA(maxBack() - Number(ui.slider.value)); };
    ui.clas.onchange = () => {
      E.filtro = ui.clas.value; E.clasificar = E.filtro !== 'todo'; leyendaClases();
      if (!E.clasificar) quitarClases();
      mostrar();
    };
    ui.seg.checked = E.seguir;
    ui.seg.onchange = () => {
      E.seguir = ui.seg.checked; dibujarSeguimiento();
      try { localStorage.setItem('mp_seguir_radar', E.seguir ? '1' : '0'); } catch (e) { }
      window.dispatchEvent(new CustomEvent('mp-seguir-radar', { detail: { on: E.seguir, desde: 'panel' } }));
    };
    window.addEventListener('mp-seguir-radar', ev => {       // interruptor del mapa (o de otro radar)
      const on = !!(ev.detail && ev.detail.on);
      if (E.seguir === on) return;
      E.seguir = on; ui.seg.checked = on; dibujarSeguimiento();
    });

    cargarUmbrales();
    function redibujar() { activos().forEach(code => { if (E.hist[code].obs.length >= 2) armarCapas(code); }); mostrar(); }
    return { sincronizar, setOpacidad: mostrar, parar, redibujar, estado: () => E };
  }

  window.RadarAnim = { crear };
})();
