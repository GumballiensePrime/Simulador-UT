/* =====================================================================
   ECODINÁMICA (Tema 4.8.5, apartado 5.2)
   Curva de la altura del eco en la puerta A frente a la posición del
   palpador. Permite dimensionar por desplazamiento del palpador:
   técnica de la caída de 6 dB respecto al máximo ("valor mitad") o
   niveles de 12 / 20 dB.
   - Registro manual: al mover el palpador se van guardando puntos.
   - Barrido automático: el palpador recorre un tramo a paso constante.
   - Los bordes se sitúan a lo largo del eje del haz con el recorrido
     medido (posición calculada con la calibración del equipo).
   ===================================================================== */
(function () {
  'use strict';
  const UT = window.UT,
    ui = UT.ui,
    U = UT.util;
  const app = UT.app;

  const E = (UT.ecodinamica = {
    muestras: [], // {x, amp, sat, xr, yr}
    grabando: false,
    caida: 6,
    barrido: null,
    resultado: null,
  });

  /* ---------- Toma de muestras ---------- */
  function puntoReflector(x, lec) {
    const e = app.estado,
      dir = e.pos.dir;
    const frente = x + dir * app.palpadorDef.indice;
    const salida = frente - dir * e.equipo.xValor;
    return { xr: salida + dir * lec.pa, yr: lec.da };
  }
  function registrar(x, lec) {
    const m = { x, amp: lec ? Math.min(lec.amp, 110) : 0, sat: !!(lec && lec.sat) };
    if (lec) Object.assign(m, puntoReflector(x, lec));
    E.muestras = E.muestras.filter((q) => Math.abs(q.x - x) > 0.05);
    E.muestras.push(m);
    E.muestras.sort((a, b) => a.x - b.x);
    analizar();
  }
  E.borrar = function () {
    E.muestras = [];
    E.resultado = null;
  };

  /* ---------- Análisis: máximo y caída de N dB ---------- */
  function cruce(a, b, nivel) {
    const u = (nivel - a.amp) / (b.amp - a.amp || 1e-9);
    // Si una muestra no tiene lectura (eco bajo el umbral) se usa la otra
    const lerp = (p, q) => (p === undefined ? q : q === undefined ? p : p + u * (q - p));
    return { x: lerp(a.x, b.x), xr: lerp(a.xr, b.xr), yr: lerp(a.yr, b.yr) };
  }
  function analizar() {
    const M = E.muestras;
    E.resultado = null;
    if (M.length < 3) return;
    let im = 0;
    M.forEach((m, i) => {
      if (m.amp > M[im].amp) im = i;
    });
    const max = M[im];
    if (max.amp <= 0) return;
    const nivel = max.amp * U.lin(-E.caida);
    let izq = null,
      der = null;
    for (let i = im; i > 0; i--)
      if (M[i - 1].amp < nivel) {
        izq = cruce(M[i - 1], M[i], nivel);
        break;
      }
    for (let i = im; i < M.length - 1; i++)
      if (M[i + 1].amp < nivel) {
        der = cruce(M[i + 1], M[i], nivel);
        break;
      }
    const r = { max, nivel, izq, der, saturado: M.some((m) => m.sat) };
    if (izq && der && izq.xr !== undefined && der.xr !== undefined) {
      r.recorrido = Math.abs(der.x - izq.x);
      r.tamano = Math.hypot(der.xr - izq.xr, der.yr - izq.yr);
    }
    E.resultado = r;
  }

  /* ---------- Registro manual al mover el palpador ---------- */
  let ultimaX = null;
  UT.bus.on('fotograma', () => {
    if (E.barrido) return pasoBarrido();
    if (!E.grabando || !app.res) return;
    const x = app.estado.pos.x;
    if (ultimaX !== null && Math.abs(x - ultimaX) < 0.1) return;
    ultimaX = x;
    registrar(x, UT.pantalla.medir().A);
  });

  /* ---------- Barrido automático ---------- */
  E.iniciarBarrido = function (desde, hasta, paso) {
    if (!(paso > 0) || hasta <= desde) return UT.ui.aviso('Revisa los límites y el paso del barrido', 'error');
    E.borrar();
    E.barrido = { x: desde, hasta, paso, original: app.estado.pos.x };
  };
  function pasoBarrido() {
    const b = E.barrido;
    for (let k = 0; k < 4 && b.x <= b.hasta + 1e-9; k++) {
      app.estado.pos.x = b.x;
      app.recalcular();
      registrar(b.x, UT.pantalla.medir().A);
      b.x += b.paso;
    }
    if (b.x > b.hasta + 1e-9) {
      E.barrido = null;
      const r = E.resultado;
      if (r) {
        app.estado.pos.x = r.max.x; // deja el palpador en el máximo
        app.recalcular();
      }
      if (r && r.saturado) UT.ui.aviso('Hay puntos saturados (>100 %): baja la ganancia y repite el barrido', 'error');
      ui.refrescarTodo();
    }
  }

  /* ---------- Capa sobre la probeta: bordes estimados ---------- */
  UT.capasProbeta = UT.capasProbeta || [];
  UT.capasProbeta.push(function (ctx, vista) {
    const r = E.resultado;
    if (!E.visible || !r || !r.izq || !r.der || r.izq.xr === undefined) return;
    const a = r.izq,
      b = r.der;
    ctx.strokeStyle = '#ffe14d';
    ctx.fillStyle = '#ffe14d';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    ctx.moveTo(vista.X(a.xr), vista.Y(a.yr));
    ctx.lineTo(vista.X(b.xr), vista.Y(b.yr));
    ctx.stroke();
    ctx.setLineDash([]);
    [a, b].forEach((p) => {
      ctx.beginPath();
      ctx.arc(vista.X(p.xr), vista.Y(p.yr), 4, 0, 2 * Math.PI);
      ctx.fill();
    });
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillText('−' + E.caida + ' dB: ' + U.fmt(r.tamano, 1) + ' mm', vista.X(Math.max(a.xr, b.xr)) + 8, vista.Y((a.yr + b.yr) / 2));
  });

  /* ---------- Pestaña ---------- */
  UT.registros.pestanas.registrar({
    id: 'ecodinamica',
    titulo: 'Ecodinámica',
    orden: 5,
    crear(cont) {
      E.visible = true;
      const lienzo = ui.el('canvas', { class: 'grafica-eco' });
      const marco = ui.el('div', { class: 'marco-grafica' }, lienzo);
      const res = ui.el('div', { class: 'info' });
      let desde = null,
        hasta = null,
        paso = 0.5;
      const iniciarLimites = () => {
        if (desde === null) {
          desde = Math.round(app.estado.pos.x - 20);
          hasta = Math.round(app.estado.pos.x + 20);
        }
      };
      iniciarLimites();

      const btnGrabar = ui.boton('', () => {
        E.grabando = !E.grabando;
        ultimaX = null;
        pintarBoton();
      }, 'primario');
      const pintarBoton = () => (btnGrabar.textContent = E.grabando ? '■ Parar registro' : '● Registrar al mover el palpador');
      pintarBoton();

      const controles = ui.el(
        'div',
        null,
        ui.el(
          'p',
          { class: 'nota', text: 'Pon la puerta A sobre el eco del defecto (anchura suficiente para seguirlo al mover el palpador) y una ganancia que no sature en el máximo.' }
        ),
        ui.grupo(
          'Registro',
          ui.el('div', { class: 'fila' }, btnGrabar, ui.boton('Borrar curva', () => E.borrar(), 'peligro')),
          ui.el('div', { class: 'nota', text: 'Mueve el palpador (ratón o ← →) a uno y otro lado del máximo.' })
        ),
        ui.grupo(
          'Barrido automático',
          ui.numero({ etiqueta: 'Desde (marca de salida)', unidad: 'mm', paso: 1, decimales: 1, get: () => desde, set: (v) => (desde = v) }),
          ui.numero({ etiqueta: 'Hasta', unidad: 'mm', paso: 1, decimales: 1, get: () => hasta, set: (v) => (hasta = v) }),
          ui.numero({ etiqueta: 'Paso', unidad: 'mm', min: 0.1, max: 5, paso: 0.1, decimales: 1, get: () => paso, set: (v) => (paso = v) }),
          ui.el(
            'div',
            { class: 'fila' },
            ui.boton('Centrar en el palpador', () => {
              desde = Math.round(app.estado.pos.x - 20);
              hasta = Math.round(app.estado.pos.x + 20);
              ui.refrescarTodo();
            }),
            ui.boton('▶ Barrer', () => E.iniciarBarrido(desde, hasta, paso), 'primario')
          )
        ),
        ui.grupo(
          'Dimensionamiento',
          ui.seleccion({
            etiqueta: 'Nivel de evaluación',
            opciones: [
              { valor: '6', texto: 'Caída de 6 dB (valor mitad)' },
              { valor: '12', texto: 'Caída de 12 dB' },
              { valor: '20', texto: 'Caída de 20 dB' },
            ],
            get: () => String(E.caida),
            set: (v) => {
              E.caida = Number(v);
              analizar();
            },
          }),
          ui.casilla({ etiqueta: 'Marcar bordes en la probeta', get: () => E.visible, set: (v) => (E.visible = v) }),
          res
        )
      );
      cont.appendChild(ui.el('div', { class: 'dos-col eco-col' }, marco, controles));

      // Clic en la gráfica: lleva el palpador a esa posición
      lienzo.addEventListener('click', (ev) => {
        const g = geom();
        if (!g) return;
        const r = lienzo.getBoundingClientRect();
        const x = g.x0 + ((ev.clientX - r.left - g.ml) / g.aw) * (g.x1 - g.x0);
        app.moverPalpador(Math.round(x * 10) / 10);
        ui.refrescarTodo();
      });

      let W = 0,
        H = 0,
        ultimoTexto = '';
      const ctx = lienzo.getContext('2d');
      new ResizeObserver(() => {
        const r = lienzo.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        W = r.width;
        H = r.height;
        lienzo.width = Math.round(W * dpr);
        lienzo.height = Math.round(H * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }).observe(lienzo);

      function geom() {
        const M = E.muestras;
        if (!W) return null;
        let x0, x1;
        if (M.length >= 2) {
          x0 = M[0].x;
          x1 = M[M.length - 1].x;
        } else {
          x0 = desde;
          x1 = hasta;
        }
        if (x1 - x0 < 2) {
          x0 -= 1;
          x1 += 1;
        }
        const ml = 38,
          mr = 12,
          mt = 12,
          mb = 26;
        return { x0, x1, ml, mt, aw: W - ml - mr, ah: H - mt - mb };
      }

      UT.bus.on('fotograma', () => {
        if (!lienzo.isConnected || lienzo.offsetParent === null) return;
        const g = geom();
        if (!g) return;
        const X = (x) => g.ml + ((x - g.x0) / (g.x1 - g.x0)) * g.aw;
        const Y = (a) => g.mt + g.ah * (1 - Math.min(a, 110) / 110);
        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = '#0d1318';
        ctx.fillRect(0, 0, W, H);
        // Retícula
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.fillStyle = 'rgba(200,210,220,0.7)';
        ctx.font = '10px ui-monospace, Consolas, monospace';
        ctx.lineWidth = 1;
        ctx.textAlign = 'right';
        for (let a = 0; a <= 100; a += 20) {
          ctx.beginPath();
          ctx.moveTo(g.ml, Y(a));
          ctx.lineTo(g.ml + g.aw, Y(a));
          ctx.stroke();
          ctx.fillText(a + '%', g.ml - 4, Y(a) + 3);
        }
        ctx.textAlign = 'center';
        for (let i = 0; i <= 8; i++) {
          const x = g.x0 + ((g.x1 - g.x0) * i) / 8;
          ctx.beginPath();
          ctx.moveTo(X(x), g.mt);
          ctx.lineTo(X(x), g.mt + g.ah);
          ctx.stroke();
          ctx.fillText(U.fmt(x, 0), X(x), H - 8);
        }
        ctx.textAlign = 'left';
        ctx.fillText('posición de la marca de salida (mm)', g.ml + 4, g.mt + 12);

        const M = E.muestras,
          r = E.resultado;
        if (r) {
          // Nivel de evaluación y bordes
          ctx.strokeStyle = '#ffe14d';
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(g.ml, Y(r.nivel));
          ctx.lineTo(g.ml + g.aw, Y(r.nivel));
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#ffe14d';
          ctx.fillText('−' + E.caida + ' dB', g.ml + g.aw - 40, Y(r.nivel) - 4);
          [r.izq, r.der].forEach((p) => {
            if (!p) return;
            ctx.beginPath();
            ctx.moveTo(X(p.x), g.mt);
            ctx.lineTo(X(p.x), g.mt + g.ah);
            ctx.stroke();
          });
        }
        // Curva
        if (M.length) {
          ctx.strokeStyle = '#7dffb3';
          ctx.lineWidth = 2;
          ctx.beginPath();
          M.forEach((m, i) => (i ? ctx.lineTo(X(m.x), Y(m.amp)) : ctx.moveTo(X(m.x), Y(m.amp))));
          ctx.stroke();
          ctx.fillStyle = '#7dffb3';
          M.forEach((m) => {
            if (M.length < 120) ctx.fillRect(X(m.x) - 1.5, Y(m.amp) - 1.5, 3, 3);
            if (m.sat) {
              ctx.fillStyle = '#ff6b6b';
              ctx.fillRect(X(m.x) - 2, Y(m.amp) - 2, 4, 4);
              ctx.fillStyle = '#7dffb3';
            }
          });
        }
        if (r) {
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.arc(X(r.max.x), Y(r.max.amp), 4, 0, 2 * Math.PI);
          ctx.fill();
        }
        // Posición actual del palpador
        const xa = app.estado.pos.x;
        if (xa >= g.x0 && xa <= g.x1) {
          ctx.strokeStyle = 'rgba(124, 224, 255, 0.8)';
          ctx.beginPath();
          ctx.moveTo(X(xa), g.mt);
          ctx.lineTo(X(xa), g.mt + g.ah);
          ctx.stroke();
        }
        if (E.barrido) {
          ctx.fillStyle = '#7ce0ff';
          ctx.fillText('Barriendo…', g.ml + 4, g.mt + 26);
        }

        // Resultados
        let filas;
        if (!r) filas = [['Estado', M.length ? 'Registra a ambos lados del máximo' : 'Sin curva']];
        else {
          filas = [
            ['Máximo', U.fmt(r.max.amp, 0) + ' % en x = ' + U.fmt(r.max.x, 1) + ' mm'],
            ['Nivel de evaluación', U.fmt(r.nivel, 0) + ' % (−' + E.caida + ' dB)'],
            ['Bordes (posición palpador)', (r.izq ? U.fmt(r.izq.x, 1) : '¿?') + ' → ' + (r.der ? U.fmt(r.der.x, 1) : '¿?') + ' mm'],
          ];
          if (r.tamano !== undefined) {
            filas.push(['Recorrido del palpador', U.fmt(r.recorrido, 1) + ' mm']);
            filas.push(['Borde 1 (x, prof.)', U.fmt(r.izq.xr, 1) + ' · ' + U.fmt(r.izq.yr, 1) + ' mm']);
            filas.push(['Borde 2 (x, prof.)', U.fmt(r.der.xr, 1) + ' · ' + U.fmt(r.der.yr, 1) + ' mm']);
            filas.push(['Dimensión estimada', U.fmt(r.tamano, 1) + ' mm']);
          } else filas.push(['Aviso', 'La curva no baja del nivel por ambos lados: amplía el barrido']);
          if (r.saturado) filas.push(['Aviso', 'Hay puntos saturados: baja la ganancia']);
        }
        const texto = filas.map(([a, b]) => '<div><span>' + a + '</span><b>' + b + '</b></div>').join('');
        if (texto !== ultimoTexto) {
          res.innerHTML = texto;
          ultimoTexto = texto;
        }
      });
    },
  });
})();
