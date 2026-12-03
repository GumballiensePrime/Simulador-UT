/* Bloques de calibración
   - Bloque tipo V1 (IIW / EN ISO 2400) en vista lateral. GEOMETRÍA
     SIMPLIFICADA: se conservan las referencias que usa el Tema 4.8.5
     (cuadrante R100 con ranura en el centro, altura 100 mm, taladro Ø50 con
     escala de ángulos y taladro Ø1,5). Las posiciones exactas de los
     taladros deben contrastarse con la norma si se quiere un modelo fiel.
   - Bloque de referencia para curva DAC (tipo ASME) con taladros laterales
     a T/4, T/2 y 3T/4. */
(function () {
  'use strict';
  const UT = window.UT,
    U = UT.util,
    v = UT.geo.v;

  /* ---------------- Bloque V1 ---------------- */
  UT.registros.probetas.registrar({
    id: 'V1',
    nombre: 'Bloque de calibración V1 (IIW)',
    descripcion:
      'Cuadrante R100 (punto de salida y base de tiempos angular), altura 100 mm (base de tiempos con palpador normal) y taladro Ø50 con escala de ángulos (ángulo real). Geometría simplificada.',
    parametros: [],
    construir() {
      const C = v(100, 0),
        R = 100;
      const HUECO = v(200, 65); // centro del taladro Ø50 (simplificado)
      const pol = [v(0, 0), v(300, 0), v(300, 100), v(100, 100)];
      for (let i = 1; i < 40; i++) {
        const a = Math.PI / 2 + ((Math.PI / 2) * i) / 40;
        pol.push(v(C.x + R * Math.cos(a), C.y + R * Math.sin(a)));
      }
      const contorno = [
        { tipo: 'seg', a: v(0, 0), b: v(300, 0), n: v(0, 1) },
        { tipo: 'seg', a: v(300, 0), b: v(300, 100), n: v(-1, 0) },
        { tipo: 'seg', a: v(300, 100), b: v(100, 100), n: v(0, -1) },
        { tipo: 'arco', c: C, r: R, a0: Math.PI / 2, a1: Math.PI },
      ];
      const vertices = [
        { tipo: 'vertice', p: v(0, 0), n1: v(0, 1), n2: v(1, 0), esquina: true, k: 1, fuente: 'geometria' },
        { tipo: 'vertice', p: v(300, 0), n1: v(0, 1), n2: v(-1, 0), esquina: true, k: 1, fuente: 'geometria' },
        { tipo: 'vertice', p: v(300, 100), n1: v(-1, 0), n2: v(0, -1), esquina: true, k: 1, fuente: 'geometria' },
      ];
      const fijos = [
        { tipo: 'cilindro', c: HUECO, d: 50, fuente: 'fijo:Ø50', hueco: true, nombre: 'Taladro Ø50' },
        { tipo: 'cilindro', c: v(265, 15), d: 1.5, fuente: 'fijo:Ø1,5', hueco: true, nombre: 'Taladro Ø1,5' },
      ];

      function dibujarExtra(ctx, vista) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.lineWidth = 1;
        ctx.font = '11px system-ui, sans-serif';
        // Ranura del centro del cuadrante
        const xr = vista.X(C.x),
          y0 = vista.Y(0);
        ctx.beginPath();
        ctx.moveTo(xr, y0);
        ctx.lineTo(xr, y0 + Math.max(6, 2.5 * vista.escala));
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.lineWidth = 1;
        ctx.textAlign = 'center';
        // Rótulo por debajo de la escala de ángulos para no solaparse con ella
        ctx.fillText('ranura (centro R100)', xr, y0 + Math.max(38, 2.5 * vista.escala + 30));
        ctx.fillText('R100', vista.X(C.x - 62), vista.Y(55));
        // Escala de ángulos para el taladro Ø50 (palpador mirando a +x)
        ctx.textAlign = 'center';
        for (let b = 40; b <= 70; b += 5) {
          const x = HUECO.x - HUECO.y * Math.tan(U.rad(b));
          const X = vista.X(x);
          const largo = b % 10 === 0 ? 10 : 6;
          ctx.beginPath();
          ctx.moveTo(X, y0);
          ctx.lineTo(X, y0 + largo);
          ctx.stroke();
          if (b % 10 === 0 || vista.escala > 3) ctx.fillText(b + '°', X, y0 + largo + 11);
        }
        ctx.restore();
      }

      const inst = UT.probetas.desdePoligono(pol, {
        superficies: [[0, 300]],
        espesor: 100,
        vertices,
        fijos,
        dibujarExtra,
        datos: { centroR100: C, hueco50: HUECO },
      });
      // El cuadrante es un arco verdadero para el trazado de rayos
      inst.contorno = contorno;
      return inst;
    },
  });

  /* ---------------- Bloque DAC ---------------- */
  UT.registros.probetas.registrar({
    id: 'bloqueDAC',
    nombre: 'Bloque de referencia DAC (taladros laterales)',
    descripcion:
      'Bloque del mismo material que la pieza con taladros laterales a T/4, T/2 y 3T/4 para trazar la curva de corrección amplitud-distancia.',
    parametros: [
      { clave: 'ancho', etiqueta: 'Longitud', unidad: 'mm', min: 120, max: 600, paso: 5, defecto: 220 },
      { clave: 'espesor', etiqueta: 'Espesor', unidad: 'mm', min: 10, max: 150, paso: 1, defecto: 40 },
      { clave: 'diametro', etiqueta: 'Diámetro taladros', unidad: 'mm', min: 1, max: 6, paso: 0.5, defecto: 3 },
    ],
    construir(p) {
      const W = p.ancho,
        T = p.espesor;
      const pol = [v(0, 0), v(W, 0), v(W, T), v(0, T)];
      const xs = [W * 0.4, W * 0.5, W * 0.6];
      const fijos = [0.25, 0.5, 0.75].map((f, i) => ({
        tipo: 'cilindro',
        c: v(xs[i], T * f),
        d: p.diametro,
        fuente: 'fijo:T' + ['/4', '/2', '3/4'][i],
        hueco: true,
        nombre: 'Taladro ' + ['T/4', 'T/2', '3T/4'][i],
      }));
      function dibujarExtra(ctx, vista) {
        ctx.save();
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.font = '11px system-ui, sans-serif';
        ctx.textAlign = 'left';
        fijos.forEach((f) => ctx.fillText(f.nombre.replace('Taladro ', ''), vista.X(f.c.x) + 8, vista.Y(f.c.y) + 4));
        ctx.restore();
      }
      return UT.probetas.desdePoligono(pol, { superficies: [[0, W]], espesor: T, fijos, dibujarExtra });
    },
  });
})();
