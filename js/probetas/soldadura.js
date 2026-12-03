/* Probeta: unión soldada a tope con preparación en V
   Incluye sobreespesor y penetración (reflectores geométricos) y las
   líneas de fusión, que usan los defectos de falta de fusión para
   alinearse con el bisel. */
(function () {
  'use strict';
  const UT = window.UT,
    U = UT.util,
    v = UT.geo.v;

  UT.registros.probetas.registrar({
    id: 'soldaduraV',
    nombre: 'Soldadura a tope en V',
    descripcion:
      'Unión a tope en V. El sobreespesor impide apoyar el palpador sobre el cordón; se explora desde el metal base entre medio salto y salto completo.',
    parametros: [
      { clave: 'ancho', etiqueta: 'Longitud', unidad: 'mm', min: 120, max: 1000, paso: 5, defecto: 200 },
      { clave: 'espesor', etiqueta: 'Espesor', unidad: 'mm', min: 6, max: 60, paso: 1, defecto: 20 },
      { clave: 'bisel', etiqueta: 'Semiángulo de bisel', unidad: '°', min: 15, max: 45, paso: 1, defecto: 30 },
      { clave: 'separacion', etiqueta: 'Separación en raíz', unidad: 'mm', min: 0, max: 6, paso: 0.5, defecto: 2 },
      { clave: 'talon', etiqueta: 'Talón', unidad: 'mm', min: 0, max: 5, paso: 0.5, defecto: 1.5 },
      { clave: 'sobreespesor', etiqueta: 'Sobreespesor (0 = enrasado)', unidad: 'mm', min: 0, max: 5, paso: 0.5, defecto: 2 },
      { clave: 'penetracion', etiqueta: 'Penetración de raíz (0 = enrasada)', unidad: 'mm', min: 0, max: 4, paso: 0.5, defecto: 1.5 },
    ],
    construir(p) {
      const W = p.ancho,
        T = p.espesor,
        xc = W / 2;
      const a = U.rad(p.bisel),
        g = p.separacion,
        c = Math.min(p.talon, T - 1);
      const semiSup = g / 2 + (T - c) * Math.tan(a);
      const wc = 2 * semiSup + 4; // anchura del sobreespesor
      const wr = g + 3; // anchura de la penetración
      const hc = p.sobreespesor,
        hr = p.penetracion;

      const pol = [v(0, 0)];
      if (hc > 0) {
        pol.push(v(xc - wc / 2, 0));
        for (let i = 1; i < 12; i++) {
          const x = xc - wc / 2 + (wc * i) / 12;
          const u = (2 * (x - xc)) / wc;
          pol.push(v(x, -hc * (1 - u * u)));
        }
        pol.push(v(xc + wc / 2, 0));
      }
      pol.push(v(W, 0), v(W, T));
      if (hr > 0) {
        pol.push(v(xc + wr / 2, T));
        for (let i = 1; i < 8; i++) {
          const x = xc + wr / 2 - (wr * i) / 8;
          const u = (2 * (x - xc)) / wr;
          pol.push(v(x, T + hr * (1 - u * u)));
        }
        pol.push(v(xc - wr / 2, T));
      }
      pol.push(v(0, T));

      const izq = [v(xc - g / 2, T), v(xc - g / 2, T - c), v(xc - semiSup, 0)];
      const der = [v(xc + g / 2, T), v(xc + g / 2, T - c), v(xc + semiSup, 0)];
      const superficies = hc > 0 ? [[0, xc - wc / 2], [xc + wc / 2, W]] : [[0, W]];

      const datos = { xc, T, alfa: a, g, talon: c, semiSup, wc, wr, hc, hr, lineas: [izq, der] };

      function dibujarExtra(ctx, vista) {
        // Metal de aportación
        ctx.save();
        ctx.beginPath();
        const zona = [
          v(xc - semiSup - (hc > 0 ? 2 : 0), hc > 0 ? 0 : 0),
          ...(hc > 0 ? pol.filter((q) => q.y < 0) : []),
          v(xc + semiSup + (hc > 0 ? 2 : 0), 0),
          der[1],
          der[0],
          ...(hr > 0 ? pol.filter((q) => q.y > T) : []),
          izq[0],
          izq[1],
        ];
        zona.forEach((q, i) => (i ? ctx.lineTo(vista.X(q.x), vista.Y(q.y)) : ctx.moveTo(vista.X(q.x), vista.Y(q.y))));
        ctx.closePath();
        ctx.fillStyle = 'rgba(214, 160, 92, 0.16)';
        ctx.fill();
        // Líneas de fusión
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = 'rgba(240, 190, 120, 0.75)';
        ctx.lineWidth = 1;
        [izq, der].forEach((l) => {
          ctx.beginPath();
          l.forEach((q, i) => (i ? ctx.lineTo(vista.X(q.x), vista.Y(q.y)) : ctx.moveTo(vista.X(q.x), vista.Y(q.y))));
          ctx.stroke();
        });
        ctx.setLineDash([]);
        // Eje de soldadura
        ctx.strokeStyle = 'rgba(240, 190, 120, 0.35)';
        ctx.beginPath();
        ctx.moveTo(vista.X(xc), vista.Y(-hc - 4));
        ctx.lineTo(vista.X(xc), vista.Y(T + hr + 4));
        ctx.stroke();
        ctx.restore();
      }

      return UT.probetas.desdePoligono(pol, { superficies, espesor: T, datos, dibujarExtra });
    },
  });

  // Punto del bisel más próximo (para alinear faltas de fusión)
  UT.probetas.puntoBisel = function (probeta, pt) {
    const d = probeta.datos;
    if (!d || d.alfa === undefined) return null;
    const lado = pt.x < d.xc ? -1 : 1;
    const yMax = d.T - d.talon;
    const y = U.clamp(pt.y, 0.5, d.T - 0.5);
    if (y >= yMax) return { x: d.xc + (lado * d.g) / 2, y, inclinacion: 0, lado };
    const x = d.xc + lado * (d.g / 2 + (yMax - y) * Math.tan(d.alfa));
    return { x, y, inclinacion: lado * U.deg(d.alfa), lado };
  };
})();
