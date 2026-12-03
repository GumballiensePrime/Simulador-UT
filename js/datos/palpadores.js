/* =====================================================================
   CATÁLOGO DE PALPADORES
   Campos:
     tipo       'normal' | 'TR' (doble cristal) | 'angular'
     onda       'L' longitudinal | 'T' transversal
     angulo     ángulo nominal de refracción EN ACERO (°)
     frecuencia MHz
     cristal    dimensión del cristal en el plano de la sección (mm)
     zapata     recorrido medio del haz dentro de la zapata (mm) – angulares
     retardo_us retardo de la capa protectora / línea de retardo (µs, una vía)
     indice     distancia nominal del frente del palpador al punto de salida
                (valor X marcado por el fabricante, mm)
     foco       profundidad de foco (TR)
     cuerpo     {largo, alto} de la carcasa (mm)
   Los valores son típicos de palpadores comerciales de contacto y sirven
   para la simulación. Para añadir un palpador basta con otro registrar().
   ===================================================================== */
(function () {
  'use strict';
  const R = window.UT.registros.palpadores;

  /* ---- Incidencia normal ---- */
  R.registrar({
    id: 'N4-10',
    nombre: 'Normal 0° · 4 MHz · Ø10',
    tipo: 'normal',
    onda: 'L',
    angulo: 0,
    frecuencia: 4,
    cristal: 10,
    retardo_us: 0.4,
    indice: 9,
    cuerpo: { largo: 18, alto: 26 },
  });
  R.registrar({
    id: 'N2-24',
    nombre: 'Normal 0° · 2 MHz · Ø24',
    tipo: 'normal',
    onda: 'L',
    angulo: 0,
    frecuencia: 2,
    cristal: 24,
    retardo_us: 0.5,
    indice: 16,
    cuerpo: { largo: 32, alto: 30 },
  });
  R.registrar({
    id: 'TR5-10',
    nombre: 'Doble cristal (TR) 0° · 5 MHz · Ø10',
    tipo: 'TR',
    onda: 'L',
    angulo: 0,
    frecuencia: 5,
    cristal: 10,
    retardo_us: 5,
    foco: 12,
    indice: 9,
    cuerpo: { largo: 18, alto: 26 },
  });

  /* ---- Angulares de ondas transversales (35°, 45°, 60°, 70°) ---- */
  const angular = (ang, f, cristal, zapata, indice, largo, alto) => ({
    id: 'A' + ang + '-' + f + (cristal > 10 ? 'G' : ''),
    nombre: 'Angular ' + ang + '° · ' + f + ' MHz · ' + (cristal > 10 ? '20×22' : '8×9') + ' (T)',
    tipo: 'angular',
    onda: 'T',
    angulo: ang,
    frecuencia: f,
    cristal,
    zapata,
    indice,
    cuerpo: { largo, alto },
  });
  R.registrar(angular(35, 4, 8, 11, 8, 22, 16));
  R.registrar(angular(45, 4, 8, 12, 9, 24, 16));
  R.registrar(angular(60, 4, 8, 12, 10, 25, 16));
  R.registrar(angular(70, 4, 8, 13, 11, 26, 16));
  R.registrar(angular(45, 2, 20, 20, 15, 40, 28));
  R.registrar(angular(60, 2, 20, 20, 17, 42, 28));

  /* ---- Angular de ondas longitudinales (soldaduras austeníticas) ---- */
  R.registrar({
    id: 'AL45-2',
    nombre: 'Angular 45° · 2 MHz · ondas longitudinales (L)',
    tipo: 'angular',
    onda: 'L',
    angulo: 45,
    frecuencia: 2,
    cristal: 14,
    zapata: 16,
    indice: 13,
    cuerpo: { largo: 34, alto: 24 },
  });
})();
