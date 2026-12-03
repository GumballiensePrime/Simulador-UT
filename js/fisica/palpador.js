/* =====================================================================
   PARÁMETROS FÍSICOS REALES DEL PALPADOR EN EL MATERIAL
   - Ley de Snell en la zapata (Ec. 14 del Tema 4.8.5): el ángulo nominal
     se refiere al acero; en otro material el ángulo real cambia.
   - Longitud de campo próximo N = D²/(4λ) (Ec. 19), descontando la parte
     recorrida en la zapata.
   - Divergencia: sen γ0 = 1,22 λ/D (Ec. 20, borde del haz) y
     sen γ6 = 0,51 λ/D (caída de 6 dB, valor habitual).
   - "desv" introduce las desviaciones de fabricación/desgaste que el
     operario debe descubrir al calibrar (ángulo real, punto de salida,
     retardo de la zapata).
   ===================================================================== */
(function () {
  'use strict';
  const UT = window.UT,
    U = UT.util;
  const F = (UT.fisica = UT.fisica || {});

  F.palpadorReal = function (def, material, desv) {
    desv = desv || {};
    const f = def.frecuencia;
    const cMat = def.onda === 'T' ? material.cT : material.cL;
    const cRef = def.onda === 'T' ? 3250 : 5920; // acero de diseño
    const cz = UT.ZAPATA.c;
    let theta = 0,
      incid = 0;
    let retardo = def.retardo_us || 0;

    if (def.tipo === 'angular') {
      incid = Math.asin(U.clamp((cz / cRef) * Math.sin(U.rad(def.angulo)), -1, 1)) + U.rad(desv.dAng || 0);
      const s = (cMat / cz) * Math.sin(incid);
      if (s >= 0.999) {
        return { def, transmite: false, motivo: 'Ángulo de incidencia por encima del ángulo crítico en este material' };
      }
      theta = Math.asin(s);
      retardo = (def.zapata / cz) * 1000;
    }
    retardo *= 1 + (desv.dRet || 0);

    const lambda = cMat / (f * 1000); // mm
    const Deff = def.tipo === 'angular' ? (def.cristal * Math.cos(theta)) / Math.cos(incid) : def.cristal;
    // Campo próximo total (desde el cristal) y recorrido equivalente de la zapata
    const Ntot = (Deff * Deff) / (4 * lambda);
    const sZap = def.tipo === 'angular' ? (def.zapata * cz) / cMat : 0;
    const N = Math.max(Ntot - sZap, 1); // final del campo próximo dentro de la pieza
    const g6 = Math.asin(U.clamp((0.51 * lambda) / Deff, 0, 0.99));
    const g0 = Math.asin(U.clamp((1.22 * lambda) / Deff, 0, 0.99));
    const aten = (def.onda === 'T' ? material.atenT : material.atenL) * (f / 4);

    return {
      def,
      transmite: true,
      onda: def.onda,
      theta, // ángulo real de refracción (rad)
      incid, // ángulo de incidencia en la zapata (rad)
      c: cMat, // velocidad real (m/s)
      lambda,
      Deff,
      N,
      Ntot,
      sZap,
      g6,
      g0,
      retardo_us: retardo, // una vía
      indice: def.indice + (desv.dIdx || 0), // X real (mm desde el frente)
      aten, // dB/mm una vía
      f,
      ruido: material.ruido,
    };
  };

  // Desviaciones aleatorias realistas de un palpador "usado"
  F.desviacionesAleatorias = function (def) {
    if (def.tipo !== 'angular') {
      return { dAng: 0, dIdx: 0, dRet: (Math.random() - 0.5) * 0.4 };
    }
    return {
      dAng: (Math.random() - 0.5) * 1.6, // ° en la zapata (≈ ±1,5° en acero)
      dIdx: (Math.random() - 0.5) * 3, // ± 1,5 mm
      dRet: (Math.random() - 0.5) * 0.2, // ± 10 %
    };
  };
})();
