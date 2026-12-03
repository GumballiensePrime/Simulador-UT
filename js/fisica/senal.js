/* =====================================================================
   SÍNTESIS DE LA SEÑAL (pantalla A)
   Convierte los ecos (recorridos en mm) en tiempos reales:
       t = 2·retardo_zapata + 2·s / c       (µs)
   y genera la señal de radiofrecuencia como suma de impulsos de
   envolvente gaussiana a la frecuencia del palpador, más:
     - impulso inicial (zona muerta) en palpadores de un solo cristal,
     - diafonía en palpadores TR,
     - ruido de grano ("hierba") ligado a la posición del palpador.
   ===================================================================== */
(function () {
  'use strict';
  const UT = window.UT,
    U = UT.util;
  const F = (UT.fisica = UT.fisica || {});

  F.tiempoDeRecorrido = (pr, s) => 2 * pr.retardo_us + ((2 * s) / pr.c) * 1000;
  F.recorridoDeTiempo = (pr, t) => ((t - 2 * pr.retardo_us) * pr.c) / 2000;

  // Lista de impulsos en el dominio del tiempo
  F.impulsos = function (res, pr, tMax, claveRuido) {
    const lista = [];
    if (!pr || !pr.def) return lista;
    const f = pr.f || pr.def.frecuencia;
    const sg = 0.32 / f; // sigma de la envolvente (µs): palpador amortiguado de banda ancha
    // Impulso inicial: bloque vertical saturado (línea recta) mientras el
    // cristal oscila y atraviesa la capa protectora, seguido de una cola que
    // decae (zona muerta). En los angulares queda dentro de la zapata, a la
    // izquierda del cero calibrado.
    if (pr.def.tipo !== 'TR') {
      const k4 = 4 / f;
      const ancho = 0.15 * k4 + (pr.def.tipo === 'normal' ? 2 * (pr.retardo_us || 0) : 0);
      lista.push({ t: 0, a: 6, plano: true, ancho, sg: 0.01, tau: 0.06 * k4, tau2: 0.35 * k4, tipo: 'inicial' });
    } else lista.push({ t: 2 * (pr.retardo_us || 0) * 0.97, a: 0.006, sg, tipo: 'diafonia' });
    if (!res || !res.acoplado || !pr.transmite) return lista;

    for (const e of res.ecos) {
      lista.push({ t: F.tiempoDeRecorrido(pr, e.s), a: e.a, sg, tipo: e.tipo, eco: e });
    }
    // Ruido de grano: dispersores pseudoaleatorios fijos para cada posición
    const rnd = U.semilla(claveRuido >>> 0);
    const sMax = F.recorridoDeTiempo(pr, tMax);
    const k = pr.ruido * Math.pow(f / 4, 1.5);
    for (let s = 0.6; s < sMax; s += 0.45) {
      const g = (rnd() + rnd() + rnd() - 1.5) * 1.4;
      const a = g * k * F.leyDistancia(pr, s) * F.atenuacion(pr, s);
      lista.push({ t: F.tiempoDeRecorrido(pr, s + rnd() * 0.4), a, sg, tipo: 'grano' });
    }
    return lista;
  };

  // Muestrea RF y envolvente entre t0 y t1 (µs) en n puntos
  F.muestrear = function (lista, t0, t1, n, f) {
    const rf = new Float32Array(n);
    const env = new Float32Array(n);
    const dt = (t1 - t0) / (n - 1);
    const w = 2 * Math.PI * f;
    for (const p of lista) {
      if (p.plano) {
        // Impulso inicial: subida brusca, meseta y cola doble exponencial,
        // sin portadora → se ve como una línea recta saturada
        const fin = p.t + p.ancho + 14 * p.tau2;
        if (fin < t0 || p.t - 4 * p.sg > t1) continue;
        const i0 = Math.max(0, Math.floor((p.t - 4 * p.sg - t0) / dt));
        const i1 = Math.min(n - 1, Math.ceil((fin - t0) / dt));
        for (let i = i0; i <= i1; i++) {
          const x = t0 + i * dt - p.t;
          let g;
          if (x < 0) g = Math.exp(-0.5 * (x / p.sg) * (x / p.sg));
          else if (x <= p.ancho) g = 1;
          else {
            const y = x - p.ancho;
            g = 0.97 * Math.exp(-y / p.tau) + 0.03 * Math.exp(-y / p.tau2) * (0.8 + 0.2 * Math.cos(w * y));
          }
          rf[i] += p.a * g;
          env[i] += p.a * g;
        }
        continue;
      }
      const izq = p.t - 4 * p.sg;
      const der = p.t + (p.tau ? 9 * p.tau : 4 * p.sg);
      if (der < t0 || izq > t1) continue;
      const i0 = Math.max(0, Math.floor((izq - t0) / dt));
      const i1 = Math.min(n - 1, Math.ceil((der - t0) / dt));
      for (let i = i0; i <= i1; i++) {
        const t = t0 + i * dt;
        const x = t - p.t;
        let g;
        if (p.tau && x > 0) g = Math.exp(-x / p.tau);
        else g = Math.exp(-0.5 * (x / p.sg) * (x / p.sg));
        rf[i] += p.a * g * Math.cos(w * x);
        env[i] += Math.abs(p.a) * g;
      }
    }
    return { rf, env, dt };
  };
})();
