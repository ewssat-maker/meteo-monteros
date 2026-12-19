/* Celdas convectivas por satélite (GOES-19 + rayos GLM), procesadas por MetricPoint.
   No depende de ningún radar: sirve siempre y es el respaldo cuando un radar no entrega datos.
   Rojo: la más intensa · naranja: otras convectivas · amarillo: nubes en desarrollo.
   ★ tope que sobresale (corriente ascendente muy fuerte) · ⚡ salto de rayos (suele anticipar granizo y viento). */
(function () {
    const API = 'https://metricmoisture-backend.onrender.com/api/satceldas';
    const CADA_MS = 60000;                    // cada 1 min (antes 3): la imagen nueva aparece apenas el servidor la procesa
    const COL = { principal: '#ef4444', otra: '#f97316', marcada: '#94a3b8', desarrollo: '#facc15' };
    const S = { capa: null, timer: null, datos: null, activo: true };
    try { S.activo = localStorage.getItem('mp_sat_celdas') !== '0'; } catch (e) { }

    const esc = s => String(s == null ? '' : s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
    const hora = iso => new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' });
    const gradC = k => Math.round(k - 273.15);
    const mapa = () => (typeof mapRadar !== 'undefined' && mapRadar) ? mapRadar : null;

    function color(c) { return c.clase === 'en desarrollo' ? COL.desarrollo : (c.seguida === false ? COL.marcada : (c.principal ? COL.principal : COL.otra)); }

    function detalle(c) {
        const l = [];
        l.push(`<b style="color:${color(c)}">Celda satelital ${c.principal ? '(la más intensa)' : ''}</b> · ${esc(c.clase)}`);
        if (c.seguida === false) l.push(`<span style="color:#cbd5e1">Marcada, sin seguimiento: ${esc(c.motivo_sin_seguimiento)}.</span>`);
        if (c.yunque_tmed_k != null) l.push(`Yunque: ${Math.round(c.yunque_km2)} km², tope medio ${gradC(c.yunque_tmed_k)} °C`);
        l.push(`Tope de la nube: <b>${gradC(c.tmin_k)} °C</b> · núcleo ${Math.round(c.area_km2)} km²`);
        if (c.por_rayos) l.push('⚡ Celda marcada por rayos: el tope todavía no llega a −52 °C o el yunque la tapa, pero los rayos muestran una corriente ascendente activa');
        if (c.en_sistema) l.push('Núcleo dentro de una línea o complejo de tormentas (sistema convectivo): se sigue cada núcleo por separado');
        if (c.overshooting) l.push(`★ Tope que sobresale (${esc(c.ot_dif_k)} °C más frío que el yunque): corriente ascendente muy fuerte`);
        l.push(`Rayos: ${c.rayos_min} por minuto` + (c.salto_rayos ? ` · <b style="color:#fde047">⚡ salto de rayos</b>: ${esc(c.salto_motivo)}` : ''));
        if (c.rayos_30min === 0 && c.clase !== 'en desarrollo') l.push('<i>Sin rayos en los últimos 30 min: puede ser solo un yunque o cirros fríos, no necesariamente tormenta activa.</i>');
        if (c.tendencia) l.push(`Tendencia: ${esc(c.tendencia)}` + (c.enfriamiento_k10 != null ? ` (el tope ${c.enfriamiento_k10 >= 0 ? 'se enfrió' : 'se calentó'} ${Math.abs(c.enfriamiento_k10)} °C en 10 min)` : ''));
        if (c.velocidad_kmh != null) l.push(`Movimiento: ${esc(c.rumbo_texto)}${c.rumbo_grados != null ? ` a ${c.velocidad_kmh} km/h` : ''} · confianza ${esc(c.confianza)}`);
        if (c.podria_alcanzar && c.podria_alcanzar.length) l.push('Podría alcanzar: ' + c.podria_alcanzar.map(x => `${esc(x.localidad)} (~${x.en_min} min)`).join(', '));
        return l.join('<br>');
    }

    function dibujar() {
        const m = mapa(); if (!m) return;
        if (S.capa) { m.removeLayer(S.capa); S.capa = null; }
        const d = S.datos;
        if (!S.activo || !d || !d.celdas) return;
        if (!m.getPane('satCeldasPane')) { const p = m.createPane('satCeldasPane'); p.style.zIndex = 430; }
        const g = L.layerGroup();
        const pane = 'satCeldasPane';
        d.celdas.slice().reverse().forEach(c => {          // la principal se dibuja al final (arriba)
            if (c.seguida === false && c.clase !== 'en desarrollo') {
                // Sin seguimiento: solo las que tienen rayos, con una línea fina naranja y una aclaración (sin trayectoria ni pronóstico)
                if (!(c.rayos_30min > 0)) return;
                L.polygon(c.contorno, { pane, color: '#fb923c', weight: 1, opacity: 0.75, fill: false })
                    .bindPopup('<i style="color:#fdba74">Aclaración: celda con rayos, sin importancia para hacer seguimiento.</i><br>' + detalle(c), { maxWidth: 300 }).addTo(g);
                return;
            }
            const col = color(c), des = c.clase === 'en desarrollo' || c.seguida === false;
            if (c.trayectoria && c.trayectoria.length > 1)
                L.polyline(c.trayectoria.map(p => [p.lat, p.lon]), { pane, color: col, weight: 1.5, opacity: 0.55, dashArray: '2 4', interactive: false }).addTo(g);
            L.polygon(c.contorno, { pane, color: col, weight: c.principal ? 3 : (des ? 1.2 : 2), dashArray: des ? '4 4' : null, fill: false })
                .bindPopup(detalle(c), { maxWidth: 300 }).addTo(g);
            if (c.pronostico && c.pronostico.length && !des) {
                const f = c.pronostico[c.pronostico.length - 1];
                L.polyline([[c.lat, c.lon], [f.lat, f.lon]], { pane, color: col, weight: 2, opacity: 0.9, interactive: false }).addTo(g);
                L.circle([f.lat, f.lon], { pane, radius: f.incertidumbre_km * 1000, color: col, weight: 1, dashArray: '3 5', fill: false, interactive: false }).addTo(g);
            }
            if (c.clase !== 'en desarrollo' && c.seguida !== false) {   // solo las seguidas llevan etiqueta: el mapa queda limpio
                const marcas = (c.overshooting ? '★' : '') + (c.salto_rayos ? '⚡' : '');
                const html = `<div style="transform:translate(-50%,-50%);white-space:nowrap;font:700 9px system-ui;color:#fff;background:${col};` +
                    `border-radius:7px;padding:0 4px;box-shadow:0 0 0 1px rgba(0,0,0,.5)">🛰 ${gradC(c.tmin_k)}°${marcas ? ' ' + marcas : ''}</div>`;
                L.marker([c.lat, c.lon], { pane, icon: L.divIcon({ className: '', html, iconSize: [0, 0] }) }).bindPopup(detalle(c), { maxWidth: 300 }).addTo(g);
            }
        });
        const P = S.pron;                                      // inicio de convección: nubes que se enfrían rápido (posible tormenta en 30-60 min)
        if (P && P.inicio_conveccion) P.inicio_conveccion.forEach(ci => {
            L.circleMarker([ci.lat, ci.lon], { pane, radius: 5, color: '#a3e635', weight: 1.5, dashArray: '2 2', fill: false })
                .bindPopup(`<b style="color:#a3e635">Posible inicio de tormenta</b><br>El tope se enfrió ${ci.enfriamiento_C_20min} °C en 20 min (ahora ${ci.tope_C} °C).<br>Puede convertirse en tormenta en 30 a 60 min. Orientativo.`)
                .addTo(g);
        });
        S.capa = g.addTo(m);
    }

    function panel() {
        const el = document.getElementById('sat-celdas-info'); if (!el) return;
        const d = S.datos;
        if (!S.activo) { el.textContent = 'Desactivadas.'; return; }
        if (!d) { el.textContent = 'Esperando la primera imagen procesada…'; return; }
        if (d.error) { el.textContent = d.error; return; }
        const conv = d.celdas.filter(c => c.seguida !== false && c.clase !== 'en desarrollo');
        const desa = d.celdas.length - conv.length;
        let t = `Imagen GOES-19 de las ${hora(d.hora)} (hace ${Math.round(d.edad_min)} min). `;
        if (!conv.length) t += 'Ninguna celda en seguimiento (con rayos y yunque definido)' + (desa ? `; ${desa} marcada(s) sin seguimiento.` : '.');
        else {
            const p = conv[0];
            t += `${conv.length} celda(s) en seguimiento` + (desa ? ` y ${desa} marcada(s) sin seguimiento` : '') + '. ';
            t += `La más intensa: tope ${gradC(p.tmin_k)} °C, ${p.clase}` + (p.overshooting ? ', ★ tope que sobresale' : '') +
                (p.salto_rayos ? ', ⚡ salto de rayos' : '') + (p.rayos_min ? `, ${p.rayos_min} rayos/min` : '') +
                (p.velocidad_kmh != null && p.rumbo_grados != null ? `, ${p.rumbo_texto} a ${p.velocidad_kmh} km/h` : '') + '.';
            if (p.podria_alcanzar && p.podria_alcanzar.length) t += ' Podría alcanzar ' + p.podria_alcanzar.slice(0, 3).map(x => `${x.localidad} (~${x.en_min} min)`).join(', ') + '.';
        }
        const P = S.pron;
        if (P && !P.error) {
            if (P.movimiento_medio) t += ` Nubes ${P.movimiento_medio.rumbo_texto}${P.movimiento_medio.vel_kmh ? ' a ' + P.movimiento_medio.vel_kmh + ' km/h' : ''}.`;
            if (P.localidades_en_riesgo && P.localidades_en_riesgo.length)
                t += ' Podría llegar tormenta a ' + P.localidades_en_riesgo.slice(0, 4).map(x => `${x.localidad} (~${x.en_min} min)`).join(', ') + '.';
            if (P.inicio_conveccion && P.inicio_conveccion.length) t += ` ${P.inicio_conveccion.length} zona(s) con posible inicio de tormenta (círculo verde).`;
        }
        el.textContent = t;
    }

    async function cargar() {
        if (!S.activo) return;
        try {
            const rp = await fetch(API + '/pronostico', { cache: 'no-store' });
            S.pron = rp.ok ? await rp.json() : null;
        } catch (e) { S.pron = null; }
        try {
            const r = await fetch(API, { cache: 'no-store' });
            const d = await r.json();
            S.datos = r.ok ? d : { error: d.error || ('sin datos (HTTP ' + r.status + ')') };
        } catch (e) { S.datos = S.datos || { error: 'no se pudo consultar el servidor' }; }
        if (S.datos && !S.datos.error) dibujar();
        panel();
    }

    function activar(v) {
        S.activo = !!v;
        try { localStorage.setItem('mp_sat_celdas', v ? '1' : '0'); } catch (e) { }
        if (S.timer) { clearInterval(S.timer); S.timer = null; }
        if (S.activo) { cargar(); S.timer = setInterval(cargar, CADA_MS); } else { dibujar(); panel(); }
    }

    function avisar() { window.dispatchEvent(new CustomEvent('mp-seguir-sat-estado', { detail: { on: S.activo } })); }

    /* Interruptor en el propio mapa: seguimiento de celdas del radar y del satélite, cada uno se prende o apaga aparte. */
    function controlMapa(m) {
        const leer = (k) => { try { return localStorage.getItem(k) !== '0'; } catch (e) { return true; } };
        const Ctl = L.Control.extend({ options: { position: 'topright' }, onAdd: function () {
            const d = L.DomUtil.create('div');
            d.setAttribute('role', 'group'); d.setAttribute('aria-label', 'Seguimiento de celdas');
            d.style.cssText = 'display:flex;align-items:center;gap:3px;padding:3px 4px;border-radius:9px;background:rgba(15,23,42,.85);' +
                'border:1px solid rgba(56,189,248,.35);font:700 9.5px Inter,system-ui,sans-serif;color:#cbd5e1;backdrop-filter:blur(6px)';
            d.innerHTML = '<span style="padding:0 3px;letter-spacing:.04em">Seguir celdas</span>' +
                '<button type="button" data-k="radar" title="Seguimiento de celdas del radar">📡 Radar</button>' +
                '<button type="button" data-k="sat" title="Celdas por satélite (GOES-19)">🛰 Satélite</button>';
            const pintar = (b, on) => { b.setAttribute('aria-pressed', on ? 'true' : 'false');
                b.style.cssText = 'font:700 9.5px Inter,system-ui,sans-serif;padding:3px 7px;border-radius:6px;cursor:pointer;border:1px solid ' +
                    (on ? '#ef4444' : '#334155') + ';background:' + (on ? 'rgba(239,68,68,.18)' : 'transparent') + ';color:' + (on ? '#fecaca' : '#64748b'); };
            const bR = d.querySelector('[data-k=radar]'), bS = d.querySelector('[data-k=sat]');
            pintar(bR, leer('mp_seguir_radar')); pintar(bS, S.activo);
            bR.onclick = () => { const on = bR.getAttribute('aria-pressed') !== 'true';
                try { localStorage.setItem('mp_seguir_radar', on ? '1' : '0'); } catch (e) { }
                pintar(bR, on); window.dispatchEvent(new CustomEvent('mp-seguir-radar', { detail: { on, desde: 'mapa' } })); };
            bS.onclick = () => { const on = !S.activo; pintar(bS, on); window.dispatchEvent(new CustomEvent('mp-seguir-sat', { detail: { on } })); };
            window.addEventListener('mp-seguir-radar', ev => pintar(bR, !!(ev.detail && ev.detail.on)));
            window.addEventListener('mp-seguir-sat-estado', ev => pintar(bS, !!(ev.detail && ev.detail.on)));
            L.DomEvent.disableClickPropagation(d); L.DomEvent.disableScrollPropagation(d);
            return d;
        } });
        new Ctl().addTo(m);
    }

    function iniciar() {
        if (!mapa()) { setTimeout(iniciar, 1500); return; }
        controlMapa(mapa());
        const chk = document.getElementById('chk-sat-celdas');
        if (chk) { chk.checked = S.activo; chk.addEventListener('change', () => { activar(chk.checked); avisar(); }); }
        window.addEventListener('mp-seguir-sat', ev => {         // interruptor del mapa
            const on = !!(ev.detail && ev.detail.on);
            if (on === S.activo) return;
            if (chk) chk.checked = on;
            activar(on); avisar();
        });
        activar(S.activo);
    }
    window.SatCeldas = { recargar: cargar, activar, activo: () => S.activo };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
