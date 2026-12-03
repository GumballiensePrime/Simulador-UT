/* =====================================================================
   MATERIALES
   Velocidades: valores típicos de bibliografía (acero: CL 5920 m/s,
   CT 3250 m/s, relación CT/CL ≈ 0,55 como indica el Tema 4.8.5).
   Atenuación (dB/mm, una vía, referida a 4 MHz) y ruido de grano son
   valores ORIENTATIVOS para la simulación, no datos de ensayo.
   Para añadir un material: copiar un bloque y cambiar id y valores.
   ===================================================================== */
(function () {
  'use strict';
  const R = window.UT.registros.materiales;

  R.registrar({
    id: 'acero',
    nombre: 'Acero al carbono',
    cL: 5920,
    cT: 3250,
    atenL: 0.004,
    atenT: 0.01,
    ruido: 0.0025,
    color: '#7d8a99',
  });

  R.registrar({
    id: 'aluminio',
    nombre: 'Aluminio',
    cL: 6320,
    cT: 3130,
    atenL: 0.003,
    atenT: 0.007,
    ruido: 0.0015,
    color: '#a9b4be',
  });

  R.registrar({
    id: 'inox',
    nombre: 'Inoxidable austenítico (estructura de soldeo)',
    cL: 5740,
    cT: 3100,
    atenL: 0.025,
    atenT: 0.07,
    ruido: 0.03,
    color: '#8f9aa6',
  });

  // Material de la zapata de los palpadores angulares (metacrilato / perspex)
  window.UT.ZAPATA = { nombre: 'Perspex', c: 2730 };
})();
