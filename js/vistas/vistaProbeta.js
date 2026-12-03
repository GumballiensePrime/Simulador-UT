/* =====================================================================
   VISTA DE LA PROBETA (sección transversal)
   - Dibuja probeta, cordón, reflectores, palpador, haz y la animación
     de la propagación de las ondas.
   - Interacción: arrastrar palpador y defectos, rueda = zoom,
     arrastrar fondo = desplazar, doble clic = encuadrar.
   ===================================================================== */
(function () {
  'use strict';
  const UT = window.UT,
    G = UT.geo,
    U = UT.util,
    F = UT.fisica;
  const app = UT.app;

  const vista = {
    escala: 3,
    ox: 40,
    oy: 100,
    X(x) {
      return this.ox + x * this.escala;
    },
    Y(y) {
      return this.oy + y * this.escala;
    },
    mm(px, py) {
      return { x: (px - this.ox) / this.escala, y: (py - this.oy) / this.escala };
    },
  };
  let cv, ctx, W = 0, H = 0;
  let arrastre = null;
  let haces = null,
    claveHaces = '';
  let pausa = 0;
  let estadoEl;

  const V = (UT.vistaProbeta = { vista });

  V.iniciar = function (canvas, elEstado) {
    cv = canvas;
    ctx = cv.getContext('2d');
    estadoEl = elEstado;
    new ResizeObserver(() => redimensionar()).observe(cv);
    redimensionar();
    cv.addEventListener('pointerdown', abajo);
    cv.addEventListener('pointermove', mover);
    cv.addEventListener('pointerup', arriba);
    cv.addEventListener('pointercancel', arriba);
    cv.addEventListener('wheel', rueda, { passive: false });
    cv.addEventListener('dblclick', () => V.encuadrar());
    UT.bus.on('fotograma', dibujar);
    UT.bus.on('probeta', () => V.encuadrar());
  };

  function redimensionar() {
    const r = cv.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    W = Math.max(50, r.width);
    H = Math.max(50, r.height);
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!vista.encuadrada) V.encuadrar();
  }

  V.encuadrar = function () {
    if (!app.probeta || !W) return;
    const L = app.probeta.limites;
    const altoPalp = 34;
    const anchoMM = L.x1 - L.x0 + 20;
    const altoMM = L.y1 - Math.min(L.y0, 0) + altoPalp + 16;
    vista.escala = Math.max(0.3, Math.min((W - 30) / anchoMM, (H - 30) / altoMM));
    vista.ox = (W - (L.x1 - L.x0) * vista.escala) / 2 - L.x0 * vista.escala;
    const altoTotal = altoMM * vista.escala;
    vista.oy = (H - altoTotal) / 2 + (altoPalp + 4 - Math.min(L.y0, 0)) * vista.escala;
    vista.encuadrada = true;
  };

  /* ---------------- Interacción ---------------- */
  function posMM(ev) {
    const r = cv.getBoundingClientRect();
    return vista.mm(ev.clientX - r.left, ev.clientY - r.top);
  }
  function huellaPalpador() {
    const e = app.estado,
      def = app.palpadorDef;
    const frente = e.pos.x + e.pos.dir * def.indice;
    const tras = frente - e.pos.dir * def.cuerpo.largo;
    return { x0: Math.min(frente, tras), x1: Math.max(frente, tras), alto: def.cuerpo.alto, frente };
  }
  function defectoEn(p) {
    const tol = 6 / vista.escala;
    let mejor = null;
    for (const d of app.defectos()) {
      const tipo = UT.registros.defectos.obtener(d.tipo);
      const dist = tipo.distancia(d.p, p, app.probeta);
      if (dist <= tol && (!mejor || dist < mejor.dist)) mejor = { d, dist };
    }
    return mejor && mejor.d;
  }
  function abajo(ev) {
    cv.setPointerCapture(ev.pointerId);
    const p = posMM(ev);
    if (app.colocando) {
      if (UT.probetas.dentro(app.probeta, p)) {
        app.anadirDefecto(app.colocando, p);
        if (!ev.shiftKey) app.colocando = null;
        UT.bus.emit('colocando');
      } else UT.ui.aviso('Coloca el defecto dentro de la probeta', 'error');
      return;
    }
    const h = huellaPalpador();
    if (p.x >= h.x0 - 1 && p.x <= h.x1 + 1 && p.y >= -h.alto - 1 && p.y <= 1.5) {
      arrastre = { tipo: 'palpador', dx: p.x - app.estado.pos.x };
      cv.style.cursor = 'grabbing';
      return;
    }
    const d = defectoEn(p);
    if (d) {
      app.seleccion = d.uid;
      arrastre = { tipo: 'defecto', d, ult: p };
      UT.bus.emit('seleccion');
      return;
    }
    if (app.seleccion) {
      app.seleccion = null;
      UT.bus.emit('seleccion');
    }
    arrastre = { tipo: 'pan', px: ev.clientX, py: ev.clientY, ox: vista.ox, oy: vista.oy };
  }
  function mover(ev) {
    const p = posMM(ev);
    if (!arrastre) {
      const h = huellaPalpador();
      const sobrePalp = p.x >= h.x0 && p.x <= h.x1 && p.y >= -h.alto && p.y <= 1.5;
      cv.style.cursor = app.colocando ? 'crosshair' : sobrePalp ? 'grab' : defectoEn(p) ? 'move' : 'default';
      return;
    }
    if (arrastre.tipo === 'palpador') {
      let x = p.x - arrastre.dx;
      if (ev.altKey) x = Math.round(x * 2) / 2;
      app.moverPalpador(x);
    } else if (arrastre.tipo === 'defecto') {
      const dx = p.x - arrastre.ult.x,
        dy = p.y - arrastre.ult.y;
      arrastre.ult = p;
      UT.defectos.mover(arrastre.d, dx, dy);
      app.recalcular();
      UT.bus.emit('defectoEditado');
    } else if (arrastre.tipo === 'pan') {
      vista.ox = arrastre.ox + (ev.clientX - arrastre.px);
      vista.oy = arrastre.oy + (ev.clientY - arrastre.py);
    }
  }
  function arriba() {
    if (arrastre && arrastre.tipo === 'defecto') UT.bus.emit('defectos');
    arrastre = null;
    cv.style.cursor = 'default';
  }
  function rueda(ev) {
    ev.preventDefault();
    const r = cv.getBoundingClientRect();
    const px = ev.clientX - r.left,
      py = ev.clientY - r.top;
    const antes = vista.mm(px, py);
    const k = Math.exp(-ev.deltaY * 0.0015);
    vista.escala = U.clamp(vista.escala * k, 0.3, 60);
    vista.ox = px - antes.x * vista.escala;
    vista.oy = py - antes.y * vista.escala;
  }

  /* ---------------- Dibujo ---------------- */
  function trazarPoligono(pol) {
    ctx.beginPath();
    pol.forEach((q, i) => (i ? ctx.lineTo(vista.X(q.x), vista.Y(q.y)) : ctx.moveTo(vista.X(q.x), vista.Y(q.y))));
    ctx.closePath();
  }

  function dibujarProbeta() {
    const pb = app.probeta;
    const L = pb.limites;
    const grad = ctx.createLinearGradient(0, vista.Y(L.y0), 0, vista.Y(L.y1));
    grad.addColorStop(0, '#5d6874');
    grad.addColorStop(1, '#434c56');
    trazarPoligono(pb.poligono);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#aeb9c4';
    ctx.stroke();

    // Regla inferior
    ctx.save();
    ctx.strokeStyle = 'rgba(200,210,220,0.45)';
    ctx.fillStyle = 'rgba(200,210,220,0.65)';
    ctx.font = '10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const yR = vista.Y(L.y1) + 6;
    const paso = vista.escala > 4 ? 5 : 10;
    for (let x = Math.ceil(L.x0 / paso) * paso; x <= L.x1; x += paso) {
      const mayor = x % 50 === 0;
      ctx.beginPath();
      ctx.moveTo(vista.X(x), yR);
      ctx.lineTo(vista.X(x), yR + (mayor ? 7 : 3.5));
      ctx.stroke();
      if (mayor) ctx.fillText(String(x), vista.X(x), yR + 17);
    }
    ctx.restore();

    if (pb.dibujarExtra) pb.dibujarExtra(ctx, vista);

    // Reflectores propios de la probeta (taladros)
    pb.fijos.forEach((f) => {
      if (f.tipo !== 'cilindro') return;
      ctx.beginPath();
      ctx.arc(vista.X(f.c.x), vista.Y(f.c.y), Math.max(2, (f.d / 2) * vista.escala), 0, 2 * Math.PI);
      ctx.fillStyle = '#12171d';
      ctx.fill();
      ctx.strokeStyle = '#aeb9c4';
      ctx.lineWidth = 1;
      ctx.stroke();
    });
  }

  function dibujarDefectos() {
    app.defectos().forEach((d) => {
      const tipo = UT.registros.defectos.obtener(d.tipo);
      tipo.dibujar(ctx, d.p, vista, d.uid === app.seleccion, app.probeta);
    });
  }

  function polilineaTramos(legs, sMax) {
    ctx.beginPath();
    let primero = true;
    for (const l of legs) {
      const len = Math.min(l.len, sMax - l.s0);
      if (len <= 0) break;
      const a = l.p0,
        b = G.suma(l.p0, G.esc(l.d, len));
      if (primero) ctx.moveTo(vista.X(a.x), vista.Y(a.y));
      ctx.lineTo(vista.X(b.x), vista.Y(b.y));
      primero = false;
    }
  }

  function dibujarHaz() {
    const res = app.res,
      pr = app.pr;
    if (!res || !res.acoplado) return;
    const sMax = app.recorridoMaximoVisible();
    const e = app.estado;
    const p0 = { x: res.idx, y: 0 };
    ctx.save();
    // Bordes a -6 dB
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(235, 240, 255, 0.35)';
    ctx.lineWidth = 1;
    [-1, 1].forEach((sg) => {
      const ang = pr.theta + sg * pr.g6;
      const d = { x: e.pos.dir * Math.sin(ang), y: Math.cos(ang) };
      const tr = F.trazar(app.probeta, p0, d, sMax, false);
      polilineaTramos(tr.legs, sMax);
      ctx.stroke();
    });
    ctx.setLineDash([]);
    // Eje del haz
    ctx.strokeStyle = 'rgba(235, 240, 255, 0.8)';
    ctx.lineWidth = 1.4;
    polilineaTramos(res.legs, sMax);
    ctx.stroke();
    ctx.restore();
  }

  /* ---- Animación de la propagación ---- */
  function prepararHaces() {
    const res = app.res,
      pr = app.pr,
      e = app.estado;
    const clave = [app.version].join('|');
    if (clave === claveHaces && haces) return haces;
    claveHaces = clave;
    if (!res || !res.acoplado) return (haces = null);
    const sMax = app.recorridoMaximoVisible();
    const abertura = Math.min(pr.g0 * 1.1, U.rad(35));
    const n = 31;
    const rayos = [];
    for (let i = 0; i < n; i++) {
      const u = -1 + (2 * i) / (n - 1);
      const ang = pr.theta + u * abertura;
      if (Math.abs(ang) > U.rad(88)) continue;
      const d = { x: e.pos.dir * Math.sin(ang), y: Math.cos(ang) };
      const tr = F.trazar(app.probeta, { x: res.idx, y: 0 }, d, sMax, true);
      const w = Math.pow(2, -Math.pow((ang - pr.theta) / Math.max(pr.g6, 0.01), 2));
      rayos.push({ legs: tr.legs, w });
    }
    haces = { rayos, sMax, paso: (2 * abertura) / (n - 1) };
    return haces;
  }
  function puntoEn(legs, L) {
    for (const l of legs) {
      if (L <= l.s0 + l.len) return G.suma(l.p0, G.esc(l.d, Math.max(0, L - l.s0)));
    }
    return null;
  }

  function avanzarAnimacion(dt) {
    const e = app.estado;
    const A = app.anim;
    A.activa = !!(e.vista.ondas && app.res && app.res.acoplado);
    if (!A.activa) return;
    const sMax = app.recorridoMaximoVisible();
    if (pausa > 0) {
      pausa -= dt;
      if (pausa <= 0) A.L = 0;
      return;
    }
    A.L += e.vista.velOndas * dt;
    if (A.L > 2 * sMax) {
      A.L = 2 * sMax;
      pausa = 0.5;
    }
  }

  function dibujarOndas() {
    const A = app.anim;
    if (!A.activa) return;
    const hz = prepararHaces();
    if (!hz) return;
    const L = A.L;
    ctx.save();
    trazarPoligono(app.probeta.poligono);
    ctx.clip();
    // Frente de onda emitido
    if (L <= hz.sMax) {
      // Tren de impulsos: frente principal y dos réplicas detrás (≈ ciclos del impulso)
      const lambda = app.pr.lambda || 1;
      const sep = Math.max(lambda, 1.5 / vista.escala);
      [0, 1, 2].forEach((k) => {
        const Lk = L - k * sep;
        if (Lk <= 0) return;
        const pts = hz.rayos.map((r) => ({ p: puntoEn(r.legs, Lk), w: r.w }));
        const umbral = Math.max(3, Lk * hz.paso * 3);
        const atenK = [1, 0.55, 0.28][k];
        ctx.lineCap = 'round';
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i],
            b = pts[i + 1];
          if (!a.p || !b.p || G.dist(a.p, b.p) > umbral) continue;
          const w = (a.w + b.w) / 2;
          ctx.strokeStyle = 'rgba(120, 225, 255,' + ((0.15 + 0.85 * w) * atenK).toFixed(3) + ')';
          ctx.lineWidth = 2 + 3.5 * w;
          ctx.beginPath();
          ctx.moveTo(vista.X(a.p.x), vista.Y(a.p.y));
          ctx.lineTo(vista.X(b.p.x), vista.Y(b.p.y));
          ctx.stroke();
        }
      });
    }
    // Ondas reflejadas / difractadas por los reflectores
    const ecos = (app.res.ecos || []).filter((e) => e.punto && e.tipo !== 'cesped' && !/^fondo/.test(e.tipo));
    const aMax = ecos.reduce((m, e) => Math.max(m, e.a), 1e-9);
    ecos
      .filter((e) => e.a > aMax * 0.002)
      .sort((a, b) => b.a - a.a)
      .slice(0, 14)
      .forEach((e) => {
        const rho = L - e.s;
        if (rho <= 0 || rho > e.s + 2) return;
        const fuerza = U.clamp((U.dB(e.a) + 75) / 55, 0.12, 1);
        const alfa = fuerza * (1 - rho / (e.s + 2)) * 0.95;
        ctx.strokeStyle = 'rgba(255, 170, 90,' + alfa.toFixed(3) + ')';
        ctx.lineWidth = 1 + 2 * fuerza;
        ctx.beginPath();
        ctx.arc(vista.X(e.punto.x), vista.Y(e.punto.y), Math.max(0.5, rho * vista.escala), 0, 2 * Math.PI);
        ctx.stroke();
        if (rho < 3) {
          ctx.fillStyle = 'rgba(255, 220, 150,' + (fuerza * (1 - rho / 3)).toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(vista.X(e.punto.x), vista.Y(e.punto.y), 4 + 4 * fuerza, 0, 2 * Math.PI);
          ctx.fill();
        }
      });
    ctx.restore();
  }

  function dibujarPalpador() {
    const e = app.estado,
      def = app.palpadorDef,
      pr = app.pr,
      dir = e.pos.dir;
    const h = huellaPalpador();
    const alto = h.alto;
    const X = (x) => vista.X(x),
      Y = (y) => vista.Y(y);
    ctx.save();
    // Carcasa
    const acop = app.res && app.res.acoplado;
    ctx.fillStyle = '#26303b';
    ctx.strokeStyle = acop ? '#b8c4d0' : '#ff6b6b';
    ctx.lineWidth = 1.5;
    const r = Math.min(4, 1.5 * vista.escala);
    ctx.beginPath();
    ctx.roundRect(X(h.x0), Y(-alto), (h.x1 - h.x0) * vista.escala, alto * vista.escala, [r, r, 1, 1]);
    ctx.fill();
    ctx.stroke();

    const idxReal = h.frente - dir * (pr && pr.indice !== undefined ? pr.indice : def.indice);
    if (def.tipo === 'angular') {
      // Zapata de perspex
      ctx.fillStyle = 'rgba(160, 210, 255, 0.18)';
      ctx.fillRect(X(h.x0) + 1, Y(-alto * 0.62), (h.x1 - h.x0) * vista.escala - 2, alto * 0.62 * vista.escala - 1);
      if (pr && pr.transmite !== false) {
        const inc = pr.incid;
        const cc = { x: idxReal - dir * def.zapata * Math.sin(inc), y: -def.zapata * Math.cos(inc) };
        const w = { x: dir * Math.sin(inc), y: Math.cos(inc) };
        const pp = G.perp(w);
        const a = G.suma(cc, G.esc(pp, def.cristal / 2)),
          b = G.suma(cc, G.esc(pp, -def.cristal / 2));
        ctx.strokeStyle = 'rgba(160, 210, 255, 0.6)';
        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(X(cc.x), Y(cc.y));
        ctx.lineTo(X(idxReal), Y(0));
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = '#f2c14e';
        ctx.lineWidth = Math.max(2, 1.2 * vista.escala);
        ctx.beginPath();
        ctx.moveTo(X(a.x), Y(a.y));
        ctx.lineTo(X(b.x), Y(b.y));
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = '#f2c14e';
      ctx.lineWidth = Math.max(2, 1.2 * vista.escala);
      const cx = e.pos.x;
      if (def.tipo === 'TR') {
        ctx.beginPath();
        ctx.moveTo(X(cx - def.cristal / 2), Y(-2));
        ctx.lineTo(X(cx - 0.6), Y(-2.6));
        ctx.moveTo(X(cx + 0.6), Y(-2.6));
        ctx.lineTo(X(cx + def.cristal / 2), Y(-2));
        ctx.stroke();
        ctx.strokeStyle = '#9aa7b5';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(X(cx), Y(-alto * 0.7));
        ctx.lineTo(X(cx), Y(0));
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(X(cx - def.cristal / 2), Y(-1.5));
        ctx.lineTo(X(cx + def.cristal / 2), Y(-1.5));
        ctx.stroke();
      }
    }

    // Escala grabada en la suela (mm desde el frente) – para leer el punto de salida
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1;
    ctx.font = '9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const pasoMarca = vista.escala >= 4 ? 1 : vista.escala >= 1.6 ? 5 : 10;
    for (let k = 0; k <= def.cuerpo.largo + 1e-6; k += pasoMarca) {
      const x = h.frente - dir * k;
      const largo = k % 10 === 0 ? 3 : k % 5 === 0 ? 2 : 1.1;
      ctx.beginPath();
      ctx.moveTo(X(x), Y(0));
      ctx.lineTo(X(x), Y(-largo));
      ctx.stroke();
      const etiquetaCada = vista.escala >= 5 ? 5 : 10;
      if (k % etiquetaCada === 0 && vista.escala >= 2) ctx.fillText(String(k), X(x), Y(-largo) - 2);
    }

    // Marca nominal del punto de salida (la del fabricante)
    ctx.fillStyle = '#7ce0ff';
    ctx.beginPath();
    ctx.moveTo(X(e.pos.x), Y(-alto) - 1);
    ctx.lineTo(X(e.pos.x) - 5, Y(-alto) - 9);
    ctx.lineTo(X(e.pos.x) + 5, Y(-alto) - 9);
    ctx.closePath();
    ctx.fill();

    // Rótulo
    ctx.fillStyle = '#e8eef4';
    ctx.font = '600 11px system-ui, sans-serif';
    const rot = def.tipo === 'TR' ? 'TR' : def.angulo + '°' + (def.onda === 'L' && def.tipo === 'angular' ? ' L' : '');
    ctx.fillText(rot, X((h.x0 + h.x1) / 2), Y(-alto * 0.78) + 4);
    // Flecha de dirección
    const xf = X(h.frente) + dir * 6,
      yf = Y(-alto * 0.3);
    ctx.strokeStyle = '#e8eef4';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(xf, yf);
    ctx.lineTo(xf + dir * 10, yf);
    ctx.lineTo(xf + dir * 6, yf - 3);
    ctx.moveTo(xf + dir * 10, yf);
    ctx.lineTo(xf + dir * 6, yf + 3);
    ctx.stroke();

    // Modo instructor: punto de salida real
    if (e.vista.instructor && pr && pr.transmite !== false) {
      ctx.fillStyle = '#ff4d6d';
      ctx.beginPath();
      ctx.arc(X(idxReal), Y(0), 4, 0, 2 * Math.PI);
      ctx.fill();
      ctx.font = '10px system-ui, sans-serif';
      ctx.fillText('salida real', X(idxReal), Y(0) + 15);
    }
    ctx.restore();
  }

  // Posición estimada del reflector según la calibración del equipo (puerta A)
  function dibujarIndicacion() {
    const e = app.estado;
    const lec = UT.pantalla && UT.pantalla.lecturas && UT.pantalla.lecturas.A;
    if (!e.vista.indicacion || !lec || !app.res || !app.res.acoplado) return;
    const h = huellaPalpador();
    const x = h.frente - e.pos.dir * e.equipo.xValor + e.pos.dir * lec.pa;
    const y = lec.da;
    const X = vista.X(x),
      Y = vista.Y(y);
    ctx.save();
    ctx.strokeStyle = '#ff5c5c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(X, Y, 7, 0, 2 * Math.PI);
    ctx.moveTo(X - 11, Y);
    ctx.lineTo(X + 11, Y);
    ctx.moveTo(X, Y - 11);
    ctx.lineTo(X, Y + 11);
    ctx.stroke();
    ctx.fillStyle = '#ff5c5c';
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.fillText('A', X + 10, Y - 8);
    ctx.restore();
  }

  function actualizarEstado() {
    if (!estadoEl) return;
    const e = app.estado,
      pr = app.pr,
      res = app.res;
    let t = 'Marca de salida: x = ' + U.fmt(e.pos.x, 1) + ' mm · ' + (e.pos.dir > 0 ? 'haz →' : '← haz');
    if (!res || !res.acoplado) t += ' · ⚠ ' + ((res && res.motivo) || 'sin acoplamiento');
    else t += ' · acoplado';
    if (e.vista.instructor && pr && pr.transmite) {
      t +=
        ' · REAL: β = ' +
        U.fmt(U.deg(pr.theta), 1) +
        '°, X = ' +
        U.fmt(pr.indice, 1) +
        ' mm, N = ' +
        U.fmt(pr.N, 1) +
        ' mm, λ = ' +
        U.fmt(pr.lambda, 2) +
        ' mm';
    }
    if (app.colocando) t = '✚ Haz clic dentro de la probeta para colocar: ' + UT.registros.defectos.obtener(app.colocando).nombre + ' (Mayús = varios)';
    if (estadoEl.textContent !== t) estadoEl.textContent = t;
  }

  function dibujar(dt) {
    if (!ctx || !app.probeta) return;
    avanzarAnimacion(dt);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#151b22';
    ctx.fillRect(0, 0, W, H);
    dibujarProbeta();
    dibujarDefectos();
    if (app.estado.vista.haz) dibujarHaz();
    dibujarOndas();
    // Capas añadidas por otros módulos (p. ej. ecodinámica)
    (UT.capasProbeta || []).forEach((fn) => {
      try {
        ctx.save();
        fn(ctx, vista);
      } catch (e) {
        console.error(e);
      } finally {
        ctx.restore();
      }
    });
    dibujarIndicacion();
    dibujarPalpador();
    actualizarEstado();
  }
})();
