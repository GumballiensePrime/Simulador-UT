/* Defectos volumétricos: poro, porosidad agrupada, taladro lateral, inclusión de escoria */
(function () {
  'use strict';
  const UT = window.UT,
    G = UT.geo,
    U = UT.util,
    D = UT.defectos,
    v = G.v;
  const R = UT.registros.defectos;

  R.registrar({
    id: 'poro',
    nombre: 'Poro',
    color: '#ffd166',
    descripcion: 'Cavidad esférica. Refleja poco y en todas direcciones: eco bajo y casi independiente del ángulo.',
    parametros: [D.PX, D.PY, { clave: 'd', etiqueta: 'Diámetro', unidad: 'mm', min: 0.3, max: 10, paso: 0.1, defecto: 2 }],
    crear: (pt) => ({ x: pt.x, y: pt.y }),
    primitivas: (p) => [{ tipo: 'punto', c: v(p.x, p.y), d: p.d }],
    dibujar(ctx, p, vista, sel) {
      D.circulo(ctx, v(p.x, p.y), p.d / 2, vista, this.color, sel);
    },
    distancia: (p, pt) => Math.max(0, G.dist(pt, v(p.x, p.y)) - p.d / 2),
  });

  function porosGrupo(p) {
    const rnd = U.semilla(p.semilla | 0);
    const out = [];
    for (let i = 0; i < p.n; i++) {
      out.push({
        c: v(p.x + (rnd() - 0.5) * p.ancho, p.y + (rnd() - 0.5) * p.alto),
        d: p.d * (0.4 + 0.6 * rnd()),
      });
    }
    return out;
  }
  R.registrar({
    id: 'porosidad',
    nombre: 'Porosidad agrupada',
    color: '#ffb347',
    descripcion: 'Nido de poros. Da un grupo de ecos pequeños y móviles (“bosque”).',
    parametros: [
      D.PX,
      D.PY,
      { clave: 'ancho', etiqueta: 'Anchura de la zona', unidad: 'mm', min: 1, max: 40, paso: 0.5, defecto: 8 },
      { clave: 'alto', etiqueta: 'Altura de la zona', unidad: 'mm', min: 1, max: 30, paso: 0.5, defecto: 4 },
      { clave: 'n', etiqueta: 'Número de poros', unidad: '', min: 2, max: 40, paso: 1, defecto: 10 },
      { clave: 'd', etiqueta: 'Diámetro máximo', unidad: 'mm', min: 0.3, max: 4, paso: 0.1, defecto: 1.2 },
      { clave: 'semilla', etiqueta: 'Distribución (semilla)', unidad: '', min: 1, max: 999, paso: 1, defecto: 7 },
    ],
    crear: (pt) => ({ x: pt.x, y: pt.y }),
    primitivas: (p) => porosGrupo(p).map((q) => ({ tipo: 'punto', c: q.c, d: q.d })),
    dibujar(ctx, p, vista, sel) {
      if (sel) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.setLineDash([3, 3]);
        ctx.strokeRect(vista.X(p.x - p.ancho / 2), vista.Y(p.y - p.alto / 2), p.ancho * vista.escala, p.alto * vista.escala);
        ctx.restore();
      }
      porosGrupo(p).forEach((q) => D.circulo(ctx, q.c, q.d / 2, vista, this.color, false));
    },
    distancia(p, pt) {
      const dx = Math.max(0, Math.abs(pt.x - p.x) - p.ancho / 2);
      const dy = Math.max(0, Math.abs(pt.y - p.y) - p.alto / 2);
      return Math.hypot(dx, dy);
    },
  });

  R.registrar({
    id: 'taladro',
    nombre: 'Taladro lateral (reflector de referencia)',
    color: '#9be7ff',
    descripcion: 'Cilindro perpendicular a la sección. Es el reflector de referencia típico de las curvas DAC.',
    parametros: [D.PX, D.PY, { clave: 'd', etiqueta: 'Diámetro', unidad: 'mm', min: 0.5, max: 10, paso: 0.5, defecto: 3 }],
    crear: (pt) => ({ x: pt.x, y: pt.y }),
    primitivas: (p) => [{ tipo: 'cilindro', c: v(p.x, p.y), d: p.d }],
    dibujar(ctx, p, vista, sel) {
      D.circulo(ctx, v(p.x, p.y), p.d / 2, vista, '#11161c', sel);
      ctx.save();
      ctx.strokeStyle = this.color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(vista.X(p.x), vista.Y(p.y), Math.max(2.5, (p.d / 2) * vista.escala), 0, 2 * Math.PI);
      ctx.stroke();
      ctx.restore();
    },
    distancia: (p, pt) => Math.max(0, G.dist(pt, v(p.x, p.y)) - p.d / 2),
  });

  R.registrar({
    id: 'escoria',
    nombre: 'Inclusión de escoria',
    color: '#c39bff',
    descripcion: 'Inclusión alargada e irregular. Eco de amplitud media, algo dentado, que varía poco con el ángulo.',
    parametros: [
      D.PX,
      D.PY,
      { clave: 'largo', etiqueta: 'Longitud (en la sección)', unidad: 'mm', min: 0.5, max: 30, paso: 0.5, defecto: 4 },
      { clave: 'alto', etiqueta: 'Espesor', unidad: 'mm', min: 0.3, max: 10, paso: 0.1, defecto: 1.2 },
      { clave: 'rot', etiqueta: 'Giro', unidad: '°', min: -90, max: 90, paso: 1, defecto: 0 },
    ],
    crear: (pt) => ({ x: pt.x, y: pt.y }),
    primitivas: (p) => [{ tipo: 'elipse', c: v(p.x, p.y), rx: p.largo / 2, ry: p.alto / 2, rot: U.rad(p.rot) }],
    dibujar(ctx, p, vista, sel) {
      ctx.save();
      ctx.translate(vista.X(p.x), vista.Y(p.y));
      ctx.rotate(U.rad(p.rot));
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(2, (p.largo / 2) * vista.escala), Math.max(1.5, (p.alto / 2) * vista.escala), 0, 0, 2 * Math.PI);
      ctx.fillStyle = this.color;
      ctx.fill();
      if (sel) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    },
    distancia: (p, pt) => Math.max(0, G.dist(pt, v(p.x, p.y)) - Math.max(p.largo, p.alto) / 2),
  });
})();
