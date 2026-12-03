/* =====================================================================
   PROBETAS – utilidades comunes
   Una probeta construida (instancia) tiene:
     poligono      contorno cerrado (arcos discretizados) para dibujar
     contorno      elementos para trazar rayos: {tipo:'seg',a,b,n} o
                   {tipo:'arco',c,r,a0,a1,n:'centro'|'fuera'}
                   (n = normal hacia el interior del material)
     vertices      reflectores de esquina/arista generados por la geometría
     fijos         reflectores propios de la probeta (taladros de bloques)
     superficies   tramos [x0,x1] de la cara superior (y=0) donde se puede
                   apoyar el palpador
     espesor       espesor de referencia (cálculo de profundidad)
     dibujarExtra  función opcional (cordón, escalas, ranuras…)
   ===================================================================== */
(function () {
  'use strict';
  const UT = window.UT,
    G = UT.geo,
    U = UT.util;
  const P = (UT.probetas = {});

  // Ángulo interior en un vértice → factor reflector
  function factorVertice(interior) {
    const dif90 = Math.abs(interior - Math.PI / 2);
    if (dif90 < U.rad(12)) return { esquina: true, k: 1 };
    if (interior < Math.PI) return { esquina: false, k: 0.25 * Math.sin(Math.PI - interior) };
    return { esquina: false, k: 0.06 * Math.min(1, (interior - Math.PI) / (Math.PI / 4)) };
  }

  P.contornoDePoligono = function (pts) {
    const signo = Math.sign(G.areaFirmada(pts)) || 1;
    const c = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i],
        b = pts[(i + 1) % pts.length];
      if (G.dist(a, b) < 1e-9) continue;
      const n = G.esc(G.unit(G.perp(G.resta(b, a))), signo);
      c.push({ tipo: 'seg', a, b, n });
    }
    return c;
  };

  P.verticesDePoligono = function (pts, fuente) {
    const signo = Math.sign(G.areaFirmada(pts)) || 1;
    const out = [];
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const prev = pts[(i - 1 + n) % n],
        p = pts[i],
        next = pts[(i + 1) % n];
      const e1 = G.unit(G.resta(p, prev)),
        e2 = G.unit(G.resta(next, p));
      const giro = Math.atan2(G.cruz(e1, e2), G.punto(e1, e2));
      const interior = Math.PI - giro * signo;
      if (Math.abs(interior - Math.PI) < U.rad(8)) continue;
      const f = factorVertice(interior);
      out.push({
        tipo: 'vertice',
        p,
        n1: G.esc(G.unit(G.perp(e1)), signo),
        n2: G.esc(G.unit(G.perp(e2)), signo),
        esquina: f.esquina,
        k: f.k,
        fuente: fuente || 'geometria',
      });
    }
    return out;
  };

  // Construcción estándar a partir de un polígono de lados rectos
  P.desdePoligono = function (pol, opciones) {
    const o = opciones || {};
    return {
      poligono: pol,
      contorno: P.contornoDePoligono(pol),
      vertices: o.vertices || P.verticesDePoligono(pol),
      fijos: o.fijos || [],
      superficies: o.superficies || [[0, 100]],
      espesor: o.espesor || 20,
      limites: P.limites(pol),
      dibujarExtra: o.dibujarExtra || null,
      datos: o.datos || {},
    };
  };

  P.limites = function (pol) {
    const xs = pol.map((p) => p.x),
      ys = pol.map((p) => p.y);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  };

  // Pared más cercana a un punto (para defectos que tocan una superficie)
  P.paredCercana = function (probeta, p, tol) {
    let mejor = null;
    for (const el of probeta.contorno) {
      if (el.tipo !== 'seg') continue;
      const d = G.distPuntoSegmento(p, el.a, el.b);
      if (d <= tol && (!mejor || d < mejor.d)) mejor = { d, n: el.n, el };
    }
    return mejor;
  };

  P.dentro = function (probeta, p) {
    return G.puntoEnPoligono(p, probeta.poligono);
  };

  // Valores por defecto de los parámetros declarados por una probeta
  P.parametrosPorDefecto = function (def) {
    const o = {};
    (def.parametros || []).forEach((p) => (o[p.clave] = p.defecto));
    return o;
  };

  P.construir = function (id, params) {
    const def = UT.registros.probetas.obtener(id);
    const p = Object.assign(P.parametrosPorDefecto(def), params || {});
    const inst = def.construir(p);
    inst.id = id;
    inst.def = def;
    inst.params = p;
    return inst;
  };
})();
