/* =====================================================================
   NÚCLEO DEL SIMULADOR UT
   - Espacio de nombres global UT (funciona abriendo index.html con doble
     clic, sin servidor ni compilación).
   - Registros: cada palpador, defecto, probeta, material, procedimiento de
     calibración o pestaña se añade llamando a UT.registros.X.registrar().
     Para ampliar el simulador basta con crear un fichero nuevo y añadir
     su <script> en index.html.
   - Bus de eventos, utilidades numéricas y geometría 2D.
   Coordenadas: milímetros, x horizontal, y = profundidad (hacia abajo).
   ===================================================================== */
(function () {
  'use strict';
  const UT = (window.UT = window.UT || {});

  /* ---------------- Registros ---------------- */
  class Registro {
    constructor(nombre) {
      this.nombre = nombre;
      this._mapa = new Map();
    }
    registrar(def) {
      if (!def || !def.id) throw new Error('[' + this.nombre + '] elemento sin id');
      this._mapa.set(def.id, def);
      return def;
    }
    obtener(id) {
      const d = this._mapa.get(id);
      if (!d) throw new Error('[' + this.nombre + '] no existe "' + id + '"');
      return d;
    }
    existe(id) {
      return this._mapa.has(id);
    }
    lista() {
      return Array.from(this._mapa.values());
    }
  }
  UT.Registro = Registro;
  UT.registros = {
    materiales: new Registro('materiales'),
    palpadores: new Registro('palpadores'),
    defectos: new Registro('defectos'),
    probetas: new Registro('probetas'),
    calibraciones: new Registro('calibraciones'),
    pestanas: new Registro('pestanas'),
  };

  /* ---------------- Bus de eventos ---------------- */
  const oyentes = {};
  UT.bus = {
    on(ev, fn) {
      (oyentes[ev] = oyentes[ev] || []).push(fn);
    },
    emit(ev, datos) {
      (oyentes[ev] || []).forEach((fn) => {
        try {
          fn(datos);
        } catch (e) {
          console.error('Error en oyente de', ev, e);
        }
      });
    },
  };

  /* ---------------- Utilidades ---------------- */
  const U = (UT.util = {});
  U.clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  U.rad = (g) => (g * Math.PI) / 180;
  U.deg = (r) => (r * 180) / Math.PI;
  U.dB = (r) => 20 * Math.log10(Math.max(r, 1e-12));
  U.lin = (db) => Math.pow(10, db / 20);
  // Función error (Abramowitz-Stegun 7.1.26, error < 1,5e-7)
  U.erf = function (x) {
    const s = x < 0 ? -1 : 1;
    x = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * x);
    const y =
      1 -
      ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
        t *
        Math.exp(-x * x);
    return s * y;
  };
  // Generador pseudoaleatorio con semilla (mulberry32)
  U.semilla = function (a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  U.hashTexto = function (txt) {
    let h = 2166136261;
    for (let i = 0; i < txt.length; i++) {
      h ^= txt.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };
  let contador = 0;
  U.uid = (p) => (p || 'id') + Date.now().toString(36) + (contador++).toString(36);
  U.fmt = (v, d) => (Number.isFinite(v) ? v.toFixed(d === undefined ? 1 : d).replace('.', ',') : '—');
  U.copia = (o) => JSON.parse(JSON.stringify(o));

  /* ---------------- Geometría 2D ---------------- */
  const G = (UT.geo = {});
  G.v = (x, y) => ({ x, y });
  G.suma = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
  G.resta = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
  G.esc = (a, k) => ({ x: a.x * k, y: a.y * k });
  G.punto = (a, b) => a.x * b.x + a.y * b.y;
  G.cruz = (a, b) => a.x * b.y - a.y * b.x;
  G.long = (a) => Math.hypot(a.x, a.y);
  G.dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  G.unit = (a) => {
    const l = Math.hypot(a.x, a.y) || 1;
    return { x: a.x / l, y: a.y / l };
  };
  G.perp = (a) => ({ x: -a.y, y: a.x });
  G.reflejar = (d, n) => {
    const k = 2 * G.punto(d, n);
    return { x: d.x - k * n.x, y: d.y - k * n.y };
  };
  G.rotar = (a, ang) => {
    const c = Math.cos(ang),
      s = Math.sin(ang);
    return { x: a.x * c - a.y * s, y: a.x * s + a.y * c };
  };

  // Intersección rayo (p + t·d) con segmento a-b. Devuelve {t, n} o null.
  G.rayoSegmento = function (p, d, a, b) {
    const e = G.resta(b, a);
    const den = G.cruz(d, e);
    if (Math.abs(den) < 1e-12) return null;
    const ap = G.resta(a, p);
    const t = G.cruz(ap, e) / den;
    const u = G.cruz(ap, d) / den;
    if (t <= 1e-6 || u < -1e-9 || u > 1 + 1e-9) return null;
    return { t, n: G.unit(G.perp(e)) };
  };

  G.anguloEnArco = function (a, arco) {
    const dos = 2 * Math.PI;
    const norm = (x) => ((x % dos) + dos) % dos;
    const span = norm(arco.a1 - arco.a0);
    return norm(a - arco.a0) <= span + 1e-9;
  };

  // Intersección rayo con arco {c, r, a0, a1} (ángulos en rad, sentido creciente)
  G.rayoArco = function (p, d, arco) {
    const f = G.resta(p, arco.c);
    const b = G.punto(f, d);
    const c = G.punto(f, f) - arco.r * arco.r;
    const disc = b * b - c;
    if (disc < 0) return null;
    const sq = Math.sqrt(disc);
    let mejor = null;
    for (const t of [-b - sq, -b + sq]) {
      if (t <= 1e-6) continue;
      const q = G.suma(p, G.esc(d, t));
      if (!G.anguloEnArco(Math.atan2(q.y - arco.c.y, q.x - arco.c.x), arco)) continue;
      if (!mejor || t < mejor.t) mejor = { t, n: G.unit(G.resta(q, arco.c)) };
    }
    return mejor;
  };

  G.puntoEnPoligono = function (p, pol) {
    let dentro = false;
    for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
      const a = pol[i],
        b = pol[j];
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) dentro = !dentro;
    }
    return dentro;
  };

  G.distPuntoSegmento = function (p, a, b) {
    const e = G.resta(b, a);
    const l2 = G.punto(e, e) || 1e-12;
    const t = U.clamp(G.punto(G.resta(p, a), e) / l2, 0, 1);
    return G.dist(p, G.suma(a, G.esc(e, t)));
  };

  G.areaFirmada = function (pol) {
    let s = 0;
    for (let i = 0; i < pol.length; i++) {
      const a = pol[i],
        b = pol[(i + 1) % pol.length];
      s += a.x * b.y - b.x * a.y;
    }
    return s / 2;
  };
})();
