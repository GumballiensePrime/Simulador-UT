/* =====================================================================
   PANTALLA DEL EQUIPO (representación A)
   - Base de tiempos calibrada con la velocidad y el cero del equipo
     (si están mal ajustados, los ecos aparecen en distancias erróneas).
   - Ganancia en dB, rectificación, rechazo, memoria de picos (envolvente).
   - Puertas A y B arrastrables: amplitud, recorrido (SA), distancia
     proyectada (PA), distancia reducida (RA, desde el frente), profundidad
     (DA, corregida por saltos con el espesor introducido) y dB frente a DAC.
   ===================================================================== */
(function () {
  'use strict';
  const UT = window.UT,
    U = UT.util,
    F = UT.fisica;
  const app = UT.app;
  const S = (UT.pantalla = { lecturas: { A: null, B: null } });
  const M = { l: 34, r: 12, t: 12, b: 24 };
  const REF_DB = 30; // ganancia a la que un eco de amplitud relativa 1 llega al 100 %

  let cv, ctx, W = 0, H = 0;
  let cache = { clave: '', lista: null };
  let envolvente = null,
    claveEnv = '';
  let congelado = null;
  let arrastre = null;
  let ultimoDOM = 0;
  let elLecturas = null;

  S.iniciar = function (canvas, lecturasEl) {
    cv = canvas;
    ctx = cv.getContext('2d');
    elLecturas = lecturasEl;
    new ResizeObserver(redimensionar).observe(cv);
    redimensionar();
    cv.addEventListener('pointerdown', abajo);
    cv.addEventListener('pointermove', mover);
    cv.addEventListener('pointerup', () => (arrastre = null));
    UT.bus.on('fotograma', dibujar);
  };
  S.borrarEnvolvente = () => (envolvente = null);

  function redimensionar() {
    const r = cv.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    W = Math.max(50, r.width);
    H = Math.max(50, r.height);
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    envolvente = null;
  }

  const anchoUtil = () => W - M.l - M.r;
  const altoUtil = () => H - M.t - M.b;
  const pxX = (xmm, eq) => M.l + ((xmm - eq.retardo) / eq.rango) * anchoUtil();
  const pxY = (pct) => M.t + altoUtil() * (1 - pct / 100);
  const mmDePx = (px, eq) => eq.retardo + ((px - M.l) / anchoUtil()) * eq.rango;
  const pctDePy = (py) => (1 - (py - M.t) / altoUtil()) * 100;

  /* ---------- Cálculo de la señal ---------- */
  function senal() {
    const eq = app.estado.equipo,
      pr = app.pr,
      res = app.res;
    const t0 = eq.cero + (eq.retardo * 2000) / eq.velocidad;
    const t1 = eq.cero + ((eq.retardo + eq.rango) * 2000) / eq.velocidad;
    const f = (pr && pr.f) || app.palpadorDef.frecuencia;
    const clave = app.version + '|' + t1.toFixed(2);
    if (cache.clave !== clave) {
      const idx = res && res.idx !== null ? res.idx : app.estado.pos.x;
      const semilla =
        U.hashTexto(app.estado.probeta.id + app.estado.materialId + app.palpadorDef.id + app.estado.pos.dir) ^
        Math.round(idx * 4) * 2654435761;
      cache = { clave, lista: F.impulsos(res, pr, t1, semilla) };
    }
    const n = U.clamp(Math.ceil((t1 - t0) * f * 9), 1200, 18000);
    const m = F.muestrear(cache.lista, t0, t1, n, f);
    const g = 100 * U.lin(eq.ganancia - REF_DB);
    const ruidoE = 2.5e-5;
    const y = new Float32Array(n);
    const env = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const v = (m.rf[i] + (Math.random() - 0.5) * 2 * ruidoE) * g;
      env[i] = (m.env[i] + Math.random() * ruidoE * 0.6) * g;
      let r;
      switch (eq.rectificacion) {
        case 'rf':
          r = v;
          break;
        case 'positiva':
          r = Math.max(0, v);
          break;
        case 'negativa':
          r = Math.max(0, -v);
          break;
        default:
          // Onda completa con detección de vídeo (como los equipos digitales):
          // se dibuja la envolvente, cada eco es un único pico limpio
          r = env[i];
      }
      if (eq.rectificacion !== 'rf' && r < eq.rechazo) r = 0;
      y[i] = r;
    }
    return { y, env, n, t0, t1 };
  }

  /* ---------- Lecturas de puertas ---------- */
  function evaluarPuerta(p, s, eq) {
    if (!p.activa) return null;
    const n = s.n;
    const i0 = Math.max(0, Math.floor(((p.inicio - eq.retardo) / eq.rango) * (n - 1)));
    const i1 = Math.min(n - 1, Math.ceil(((p.inicio + p.ancho - eq.retardo) / eq.rango) * (n - 1)));
    let max = -1,
      im = -1;
    for (let i = i0; i <= i1; i++)
      if (s.env[i] > max) {
        max = s.env[i];
        im = i;
      }
    if (im < 0 || max < p.umbral) return null;
    const sa = eq.retardo + (im / (n - 1)) * eq.rango;
    const th = U.rad(eq.angulo);
    let pa = 0,
      da = sa,
      pierna = 1;
    if (eq.angulo > 0.5) {
      pa = sa * Math.sin(th);
      const dTot = sa * Math.cos(th);
      const T = Math.max(eq.espesor, 0.1);
      const k = Math.floor(dTot / T);
      da = k % 2 === 0 ? dTot - k * T : (k + 1) * T - dTot;
      pierna = k + 1;
    }
    return { amp: max, sat: max > 100, sa, pa, ra: pa - eq.xValor, da, pierna, t: s.t0 + (im / (n - 1)) * (s.t1 - s.t0) };
  }

  // Medición inmediata de las puertas para el estado actual (sin dibujar):
  // la usan módulos como la ecodinámica en barridos automáticos.
  S.medir = function () {
    const eq = app.estado.equipo;
    const s = senal();
    return { A: evaluarPuerta(eq.puertaA, s, eq), B: evaluarPuerta(eq.puertaB, s, eq) };
  };

  /* ---------- DAC ---------- */
  function puntosDAC() {
    return (app.estado.dac.puntos || []).slice().sort((a, b) => a.x - b.x);
  }
  // Altura (%) de la curva DAC de referencia (0 dB) en x a la ganancia actual
  S.dacEn = function (x) {
    const pts = puntosDAC();
    if (!pts.length) return null;
    const eq = app.estado.equipo,
      dac = app.estado.dac;
    const alt = (p) => p.a * U.lin(eq.ganancia - p.g - (dac.correccion || 0));
    if (pts.length === 1) return { v: alt(pts[0]), extrap: Math.abs(x - pts[0].x) > 1 };
    let i = pts.findIndex((p) => p.x >= x);
    let extrap = false;
    if (i <= 0) {
      extrap = i < 0 || x < pts[0].x;
      i = i < 0 ? pts.length - 1 : 1;
    }
    const a = pts[i - 1],
      b = pts[i];
    // interpolación lineal en dB
    const u = (x - a.x) / (b.x - a.x || 1);
    const dbv = U.dB(alt(a)) + u * (U.dB(alt(b)) - U.dB(alt(a)));
    return { v: U.lin(dbv), extrap };
  };
  S.niveles = function () {
    return String(app.estado.dac.niveles || '0')
      .split(/[;,\s]+/)
      .map((t) => parseFloat(t.replace(',', '.')))
      .filter((v) => Number.isFinite(v));
  };

  /* ---------- Dibujo ---------- */
  function dibujar() {
    if (!ctx || !app.estado) return;
    const eq = app.estado.equipo;
    let s;
    if (eq.congelar && congelado) s = congelado;
    else {
      s = senal();
      congelado = s;
    }
    const lecA = evaluarPuerta(eq.puertaA, s, eq);
    const lecB = evaluarPuerta(eq.puertaB, s, eq);
    S.lecturas = { A: lecA, B: lecB };

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#07110d';
    ctx.fillRect(0, 0, W, H);
    const aw = anchoUtil(),
      ah = altoUtil();
    // Retícula
    ctx.strokeStyle = 'rgba(110, 255, 180, 0.11)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= 10; i++) {
      const x = M.l + (aw * i) / 10;
      ctx.moveTo(x, M.t);
      ctx.lineTo(x, M.t + ah);
      const y = M.t + (ah * i) / 10;
      ctx.moveTo(M.l, y);
      ctx.lineTo(M.l + aw, y);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(110, 255, 180, 0.35)';
    ctx.strokeRect(M.l, M.t, aw, ah);
    // Escalas
    ctx.fillStyle = 'rgba(160, 255, 200, 0.7)';
    ctx.font = '10px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'right';
    for (let i = 0; i <= 10; i += 2) ctx.fillText(String(i * 10), M.l - 4, pxY(i * 10) + 3);
    ctx.textAlign = 'center';
    for (let i = 0; i <= 10; i += 2) {
      const xmm = eq.retardo + (eq.rango * i) / 10;
      ctx.fillText(U.fmt(xmm, eq.rango < 50 ? 1 : 0), M.l + (aw * i) / 10, H - 8);
    }

    // Columnas min/max
    const cols = Math.floor(aw);
    const rf = eq.rectificacion === 'rf';
    const base = rf ? 50 : 0;
    const escY = rf ? 0.5 : 1;
    const minC = new Float32Array(cols),
      maxC = new Float32Array(cols);
    for (let c = 0; c < cols; c++) {
      minC[c] = Infinity;
      maxC[c] = -Infinity;
    }
    for (let i = 0; i < s.n; i++) {
      const c = Math.min(cols - 1, Math.floor((i / (s.n - 1)) * cols));
      const v = s.y[i];
      if (v < minC[c]) minC[c] = v;
      if (v > maxC[c]) maxC[c] = v;
    }
    // Memoria de picos
    const clave = [eq.retardo, eq.rango, eq.rectificacion, cols].join('|');
    if (eq.envolvente) {
      if (!envolvente || claveEnv !== clave) {
        envolvente = new Float32Array(cols);
        claveEnv = clave;
      }
      for (let c = 0; c < cols; c++) envolvente[c] = Math.max(envolvente[c], Math.min(110, maxC[c]));
      ctx.fillStyle = 'rgba(80, 200, 140, 0.18)';
      ctx.beginPath();
      ctx.moveTo(M.l, pxY(base));
      for (let c = 0; c < cols; c++) ctx.lineTo(M.l + c + 0.5, pxY(base + Math.min(105, envolvente[c] * escY)));
      ctx.lineTo(M.l + cols, pxY(base));
      ctx.closePath();
      ctx.fill();
    }
    // Traza
    ctx.save();
    ctx.beginPath();
    ctx.rect(M.l, M.t - 4, aw, ah + 4);
    ctx.clip();
    ctx.strokeStyle = '#7dffb3';
    ctx.lineWidth = 1.2;
    ctx.shadowColor = 'rgba(125,255,179,0.6)';
    ctx.shadowBlur = 4;
    ctx.beginPath();
    for (let c = 0; c < cols; c++) {
      const x = M.l + c + 0.5;
      const lo = Math.max(-110, minC[c]) * escY + base;
      const hi = Math.min(110, maxC[c]) * escY + base;
      if (c === 0) ctx.moveTo(x, pxY(lo));
      else ctx.lineTo(x, pxY(lo));
      ctx.lineTo(x, pxY(hi));
    }
    ctx.stroke();
    ctx.restore();

    dibujarDAC(eq);
    dibujarPuerta(eq.puertaA, '#ff5c5c', 'A', eq);
    dibujarPuerta(eq.puertaB, '#5cc8ff', 'B', eq);

    // Cursor sincronizado con la animación de ondas
    if (app.anim.activa && app.pr && app.pr.transmite) {
      const t = 2 * app.pr.retardo_us + (app.anim.L / app.pr.c) * 1000;
      const xmm = ((t - eq.cero) * eq.velocidad) / 2000;
      if (xmm >= eq.retardo && xmm <= eq.retardo + eq.rango) {
        ctx.strokeStyle = 'rgba(120, 225, 255, 0.45)';
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.moveTo(pxX(xmm, eq), M.t);
        ctx.lineTo(pxX(xmm, eq), M.t + ah);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    // Cabecera
    ctx.fillStyle = 'rgba(160, 255, 200, 0.85)';
    ctx.font = '600 11px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(U.fmt(eq.ganancia, 1) + ' dB', M.l + 6, M.t + 14);
    ctx.textAlign = 'right';
    ctx.fillText('mm ' + (eq.angulo > 0.5 ? '(recorrido)' : ''), M.l + aw - 6, M.t + 14);
    if (eq.congelar) {
      ctx.fillStyle = '#ffd166';
      ctx.fillText('CONGELADO', M.l + aw - 6, M.t + 28);
    }
    if (eq.rechazo > 0) {
      ctx.fillStyle = '#ffb86b';
      ctx.textAlign = 'left';
      ctx.fillText('RECHAZO ' + U.fmt(eq.rechazo, 0) + ' %', M.l + 6, M.t + 28);
    }

    actualizarLecturas(lecA, lecB);
  }

  function dibujarPuerta(p, color, nombre, eq) {
    if (!p.activa) return;
    const x0 = pxX(p.inicio, eq),
      x1 = pxX(p.inicio + p.ancho, eq),
      y = pxY(p.umbral);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
    ctx.moveTo(x0, y - 4);
    ctx.lineTo(x0, y + 4);
    ctx.moveTo(x1, y - 4);
    ctx.lineTo(x1, y + 4);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(nombre, x0 + 2, y - 4);
    ctx.restore();
  }

  function dibujarDAC(eq) {
    const dac = app.estado.dac;
    const pts = puntosDAC();
    if (!dac.visible || !pts.length) return;
    const niveles = S.niveles();
    ctx.save();
    ctx.beginPath();
    ctx.rect(M.l, M.t, anchoUtil(), altoUtil());
    ctx.clip();
    niveles.forEach((nv, k) => {
      ctx.strokeStyle = k === 0 ? '#ffd166' : 'rgba(255, 209, 102, 0.75)';
      ctx.setLineDash(k === 0 ? [] : [6, 4]);
      ctx.lineWidth = k === 0 ? 1.6 : 1.1;
      ctx.beginPath();
      const xa = Math.max(eq.retardo, pts[0].x),
        xb = Math.min(eq.retardo + eq.rango, pts[pts.length - 1].x);
      const nPts = 60;
      for (let i = 0; i <= nPts; i++) {
        const x = xa + ((xb - xa) * i) / nPts;
        const d = S.dacEn(x);
        const yv = d.v * U.lin(nv);
        if (i === 0) ctx.moveTo(pxX(x, eq), pxY(yv));
        else ctx.lineTo(pxX(x, eq), pxY(yv));
      }
      ctx.stroke();
      ctx.setLineDash([]);
      const dfin = S.dacEn(xb);
      ctx.fillStyle = '#ffd166';
      ctx.font = '10px system-ui, sans-serif';
      ctx.fillText((nv > 0 ? '+' : '') + nv + ' dB', Math.min(pxX(xb, eq) + 3, M.l + anchoUtil() - 34), pxY(dfin.v * U.lin(nv)) - 2);
    });
    // Puntos registrados
    ctx.fillStyle = '#ffd166';
    pts.forEach((p) => {
      const v = p.a * U.lin(eq.ganancia - p.g - (dac.correccion || 0));
      ctx.beginPath();
      ctx.arc(pxX(p.x, eq), pxY(v), 3, 0, 2 * Math.PI);
      ctx.fill();
    });
    ctx.restore();
  }

  function actualizarLecturas(A, B) {
    const ahora = performance.now();
    if (!elLecturas || ahora - ultimoDOM < 120) return;
    ultimoDOM = ahora;
    const f = U.fmt;
    const celda = (etq, val, cls) => '<div class="lec ' + (cls || '') + '"><span>' + etq + '</span><b>' + val + '</b></div>';
    let dbDac = '—';
    if (A && app.estado.dac.puntos.length) {
      const d = S.dacEn(A.sa);
      if (d) dbDac = (A.sat ? '≥ ' : '') + f(U.dB(A.amp / d.v), 1) + ' dB' + (d.extrap ? '*' : '');
    }
    const eq = app.estado.equipo;
    const html =
      celda('A amplitud', A ? (A.sat ? '>100 %' : f(A.amp, 0) + ' %') : '—', 'a') +
      celda('SA recorrido', A ? f(A.sa, 1) + ' mm' : '—', 'a') +
      celda('PA proyección', A && eq.angulo > 0.5 ? f(A.pa, 1) + ' mm' : '—', 'a') +
      celda('RA desde frente', A && eq.angulo > 0.5 ? f(A.ra, 1) + ' mm' : '—', 'a') +
      celda('DA profundidad', A ? f(A.da, 1) + ' mm' + (eq.angulo > 0.5 ? ' (' + A.pierna + 'ª pierna)' : '') : '—', 'a') +
      celda('A frente a DAC', dbDac, 'a') +
      celda('B amplitud', B ? (B.sat ? '>100 %' : f(B.amp, 0) + ' %') : '—', 'b') +
      celda('SB recorrido', B ? f(B.sa, 1) + ' mm' : '—', 'b') +
      celda('SB − SA', A && B ? f(B.sa - A.sa, 1) + ' mm' : '—', 'b');
    if (elLecturas._html !== html) {
      elLecturas.innerHTML = html;
      elLecturas._html = html;
    }
  }

  /* ---------- Arrastre de puertas ---------- */
  function abajo(ev) {
    const r = cv.getBoundingClientRect();
    const px = ev.clientX - r.left,
      py = ev.clientY - r.top;
    const eq = app.estado.equipo;
    for (const [p, nombre] of [
      [eq.puertaA, 'A'],
      [eq.puertaB, 'B'],
    ]) {
      if (!p.activa) continue;
      const x0 = pxX(p.inicio, eq),
        x1 = pxX(p.inicio + p.ancho, eq),
        y = pxY(p.umbral);
      if (Math.abs(py - y) > 8) continue;
      if (Math.abs(px - x1) < 8) {
        arrastre = { p, modo: 'ancho', nombre };
      } else if (px >= x0 - 6 && px <= x1) {
        arrastre = { p, modo: 'mover', dx: mmDePx(px, eq) - p.inicio, nombre };
      } else continue;
      cv.setPointerCapture(ev.pointerId);
      return;
    }
  }
  function mover(ev) {
    const r = cv.getBoundingClientRect();
    const px = ev.clientX - r.left,
      py = ev.clientY - r.top;
    const eq = app.estado.equipo;
    if (!arrastre) {
      let cursor = 'default';
      for (const p of [eq.puertaA, eq.puertaB]) {
        if (!p.activa) continue;
        const x0 = pxX(p.inicio, eq),
          x1 = pxX(p.inicio + p.ancho, eq),
          y = pxY(p.umbral);
        if (Math.abs(py - y) <= 8 && Math.abs(px - x1) < 8) cursor = 'ew-resize';
        else if (Math.abs(py - y) <= 8 && px >= x0 - 6 && px <= x1) cursor = 'move';
      }
      cv.style.cursor = cursor;
      return;
    }
    const p = arrastre.p;
    if (arrastre.modo === 'ancho') {
      p.ancho = Math.max(0.5, Number((mmDePx(px, eq) - p.inicio).toFixed(1)));
    } else {
      p.inicio = Number((mmDePx(px, eq) - arrastre.dx).toFixed(1));
      p.umbral = Math.round(U.clamp(pctDePy(py), 1, 99));
    }
    UT.ui.refrescarTodo();
  }
})();
