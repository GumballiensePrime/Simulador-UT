/* Defectos planos: grieta, falta de fusión, falta de penetración, laminación */
(function () {
  'use strict';
  const UT = window.UT,
    G = UT.geo,
    U = UT.util,
    D = UT.defectos,
    v = G.v;
  const R = UT.registros.defectos;

  const P_ALTURA = { clave: 'altura', etiqueta: 'Altura', unidad: 'mm', min: 0.5, max: 60, paso: 0.5, defecto: 4 };
  const P_INCL = { clave: 'inclinacion', etiqueta: 'Inclinación respecto a la vertical', unidad: '°', min: -90, max: 90, paso: 1, defecto: 0 };

  function tipoPlano(base) {
    return Object.assign(
      {
        parametros: [D.PX, D.PY, P_ALTURA, P_INCL],
        crear: (pt) => ({ x: pt.x, y: pt.y }),
        extremos: (p) => D.extremosPlano(p.x, p.y, p.altura, p.inclinacion),
        primitivas(p, probeta) {
          const [a, b] = this.extremos(p);
          return D.primitivasPlano(a, b, this.rugosidad, null, probeta);
        },
        dibujar(ctx, p, vista, sel) {
          const [a, b] = this.extremos(p);
          D.trazoPlano(ctx, a, b, vista, this.color, sel, this.grosor || 3.5);
        },
        distancia(p, pt) {
          const [a, b] = this.extremos(p);
          return G.distPuntoSegmento(pt, a, b);
        },
      },
      base
    );
  }

  R.registrar(
    tipoPlano({
      id: 'grieta',
      nombre: 'Grieta',
      color: '#ff5d73',
      rugosidad: 0.35,
      descripcion:
        'Reflector plano y rugoso. Eco alto solo si el haz incide casi perpendicular; si llega a una superficie da eco de esquina. Las puntas dan ecos de difracción débiles.',
    })
  );

  R.registrar(
    tipoPlano({
      id: 'faltaFusion',
      nombre: 'Falta de fusión en bisel',
      color: '#ff8c42',
      rugosidad: 0.1,
      descripcion:
        'Reflector plano y liso sobre el bisel. Máxima detección con el haz perpendicular al bisel (en V a 60°: palpador de 60° en segundo recorrido). Al colocarlo en una soldadura se alinea solo con el bisel más próximo.',
      parametros: [D.PX, D.PY, Object.assign({}, P_ALTURA, { defecto: 5 }), P_INCL],
      crear(pt, probeta) {
        const b = UT.probetas.puntoBisel(probeta, pt);
        if (b) return { x: b.x, y: b.y, inclinacion: b.inclinacion };
        return { x: pt.x, y: pt.y, inclinacion: 30 };
      },
    })
  );

  // Profundidad de la cara inferior en una abscisa (rayo vertical hacia abajo)
  function fondoEn(probeta, x, yDesde) {
    let mejor = null;
    for (const el of probeta.contorno) {
      const h = el.tipo === 'seg' ? G.rayoSegmento(v(x, yDesde), v(0, 1), el.a, el.b) : G.rayoArco(v(x, yDesde), v(0, 1), el);
      if (h && (!mejor || h.t < mejor)) mejor = h.t;
    }
    return mejor === null ? probeta.espesor : yDesde + mejor;
  }

  R.registrar({
    id: 'faltaPenetracion',
    nombre: 'Falta de penetración / grieta de raíz',
    color: '#ff4fd8',
    rugosidad: 0.15,
    descripcion:
      'Reflector vertical que nace en la cara opuesta (raíz). Da un eco de esquina muy marcado con 45°; con 70° el eco de esquina baja por conversión de modo.',
    parametros: [D.PX, Object.assign({}, P_ALTURA, { defecto: 2 })],
    crear(pt, probeta) {
      const d = probeta.datos;
      let x = pt.x;
      if (d && d.xc !== undefined) x = d.xc + (pt.x < d.xc ? -1 : 1) * (d.g / 2);
      return { x };
    },
    extremos(p, probeta) {
      const yb = fondoEn(probeta, p.x, Math.max(0.5, probeta.espesor * 0.5));
      return [v(p.x, yb - p.altura), v(p.x, yb)];
    },
    primitivas(p, probeta) {
      const [a, b] = this.extremos(p, probeta);
      return D.primitivasPlano(a, b, this.rugosidad, null, probeta);
    },
    dibujar(ctx, p, vista, sel, probeta) {
      const [a, b] = this.extremos(p, probeta);
      D.trazoPlano(ctx, a, b, vista, this.color, sel, 3);
    },
    distancia(p, pt, probeta) {
      const [a, b] = this.extremos(p, probeta);
      return G.distPuntoSegmento(pt, a, b);
    },
    mover(p, dx) {
      p.x += dx;
    },
  });

  R.registrar({
    id: 'laminacion',
    nombre: 'Laminación',
    color: '#5de0a6',
    rugosidad: 0.2,
    descripcion:
      'Discontinuidad plana paralela a la superficie de la chapa. Muy clara con palpador normal (puede ocultar el eco de fondo); casi invisible con palpadores angulares.',
    parametros: [D.PX, D.PY, { clave: 'longitud', etiqueta: 'Longitud', unidad: 'mm', min: 1, max: 200, paso: 1, defecto: 20 }],
    crear: (pt) => ({ x: pt.x, y: pt.y }),
    extremos: (p) => [v(p.x - p.longitud / 2, p.y), v(p.x + p.longitud / 2, p.y)],
    primitivas(p, probeta) {
      const [a, b] = this.extremos(p);
      return D.primitivasPlano(a, b, this.rugosidad, null, probeta);
    },
    dibujar(ctx, p, vista, sel) {
      const [a, b] = this.extremos(p);
      D.trazoPlano(ctx, a, b, vista, this.color, sel, 2.5);
    },
    distancia(p, pt) {
      const [a, b] = this.extremos(p);
      return G.distPuntoSegmento(pt, a, b);
    },
  });
})();
