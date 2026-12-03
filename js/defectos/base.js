/* =====================================================================
   DEFECTOS – utilidades comunes
   Un tipo de defecto se registra con:
     id, nombre, color, descripcion
     parametros  [{clave, etiqueta, unidad, min, max, paso, defecto}]
                 (el panel de edición se genera solo a partir de esta lista)
     crear(punto, probeta)      → objeto de parámetros inicial
     primitivas(p, probeta)     → reflectores elementales para el motor:
        {tipo:'punto', c, d}            esfera (poro)
        {tipo:'cilindro', c, d}         taladro lateral
        {tipo:'elipse', c, rx, ry, rot} inclusión volumétrica
        {tipo:'plano', a, b, rug}       reflector plano (grieta, falta de fusión…)
        {tipo:'vertice', p, n1, n2}     efecto esquina
     dibujar(ctx, p, vista, seleccionado)
     distancia(p, punto)  → distancia en mm (para seleccionar con el ratón)
   ===================================================================== */
(function () {
  'use strict';
  const UT = window.UT,
    G = UT.geo,
    U = UT.util,
    v = G.v;
  const D = (UT.defectos = {});

  D.extremosPlano = function (x, y, h, incl) {
    const s = Math.sin(U.rad(incl)),
      c = Math.cos(U.rad(incl));
    return [v(x + (s * h) / 2, y - (c * h) / 2), v(x - (s * h) / 2, y + (c * h) / 2)];
  };

  // Reflector plano + esquinas si alguno de sus extremos toca una superficie
  D.primitivasPlano = function (a, b, rug, fuente, probeta) {
    const tol = 0.6;
    const wa = UT.probetas.paredCercana(probeta, a, tol);
    const wb = UT.probetas.paredCercana(probeta, b, tol);
    const prims = [{ tipo: 'plano', a, b, rug, fuente, puntaA: !wa, puntaB: !wb }];
    const u = G.unit(G.resta(b, a));
    const L = G.dist(a, b);
    [
      [a, wa],
      [b, wb],
    ].forEach(([pt, w]) => {
      if (!w) return;
      const inclinacion = Math.acos(U.clamp(Math.abs(G.punto(u, w.n)), 0, 1)); // 0 = perpendicular a la pared
      const sigma = Math.max(U.rad(3), 0.8 / Math.max(L, 0.5));
      const k = Math.exp(-0.5 * Math.pow((2 * inclinacion) / sigma, 2));
      prims.push({
        tipo: 'vertice',
        p: pt,
        n1: w.n,
        n2: G.unit(G.perp(u)),
        bidireccional: true,
        esquina: true,
        k: Math.max(k, 0.03),
        fuente,
      });
    });
    return prims;
  };

  /* ---------- Ayudas de dibujo ---------- */
  D.trazoPlano = function (ctx, a, b, vista, color, sel, grosor) {
    ctx.save();
    ctx.lineCap = 'round';
    if (sel) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = (grosor || 3) + 4;
      ctx.beginPath();
      ctx.moveTo(vista.X(a.x), vista.Y(a.y));
      ctx.lineTo(vista.X(b.x), vista.Y(b.y));
      ctx.stroke();
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = grosor || 3;
    ctx.beginPath();
    ctx.moveTo(vista.X(a.x), vista.Y(a.y));
    ctx.lineTo(vista.X(b.x), vista.Y(b.y));
    ctx.stroke();
    ctx.restore();
  };

  D.circulo = function (ctx, c, r, vista, color, sel) {
    ctx.save();
    const R = Math.max(2.5, r * vista.escala);
    ctx.beginPath();
    ctx.arc(vista.X(c.x), vista.Y(c.y), R, 0, 2 * Math.PI);
    ctx.fillStyle = color;
    ctx.fill();
    if (sel) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#fff';
      ctx.stroke();
    }
    ctx.restore();
  };

  D.parametrosPorDefecto = function (tipo) {
    const o = {};
    (tipo.parametros || []).forEach((p) => {
      if (p.defecto !== undefined) o[p.clave] = p.defecto;
    });
    return o;
  };

  D.nuevo = function (tipoId, punto, probeta) {
    const tipo = UT.registros.defectos.obtener(tipoId);
    const p = Object.assign(D.parametrosPorDefecto(tipo), tipo.crear ? tipo.crear(punto, probeta) : { x: punto.x, y: punto.y });
    return { uid: U.uid('d'), tipo: tipoId, p };
  };

  D.mover = function (defecto, dx, dy) {
    const tipo = UT.registros.defectos.obtener(defecto.tipo);
    if (tipo.mover) tipo.mover(defecto.p, dx, dy);
    else {
      defecto.p.x += dx;
      defecto.p.y += dy;
    }
  };

  // Parámetros comunes de posición
  D.PX = { clave: 'x', etiqueta: 'Posición x', unidad: 'mm', paso: 0.5 };
  D.PY = { clave: 'y', etiqueta: 'Profundidad', unidad: 'mm', paso: 0.5 };
})();
