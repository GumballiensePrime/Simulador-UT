/* Probeta: chapa plana de caras paralelas */
(function () {
  'use strict';
  const UT = window.UT,
    v = UT.geo.v;

  UT.registros.probetas.registrar({
    id: 'chapa',
    nombre: 'Chapa plana',
    descripcion: 'Chapa de caras paralelas. Útil para ver ecos de fondo, ecos múltiples y saltos.',
    parametros: [
      { clave: 'ancho', etiqueta: 'Longitud', unidad: 'mm', min: 60, max: 1000, paso: 5, defecto: 300 },
      { clave: 'espesor', etiqueta: 'Espesor', unidad: 'mm', min: 3, max: 200, paso: 1, defecto: 25 },
    ],
    construir(p) {
      const W = p.ancho,
        T = p.espesor;
      const pol = [v(0, 0), v(W, 0), v(W, T), v(0, T)];
      return UT.probetas.desdePoligono(pol, { superficies: [[0, W]], espesor: T });
    },
  });
})();
