/* =====================================================================
   MOTOR DE ECOS (modelo de eje del haz con perfil gaussiano)
   1. Se traza el eje del haz desde el punto de salida real con el ángulo
      real; en cada superficie se refleja (saltos / zig-zag).
   2. Cada reflector elemental se evalúa respecto a cada tramo del eje:
      distancia lateral al eje → factor de perfil del haz (ida y vuelta),
      recorrido → ley de distancia y atenuación, orientación → reflexión
      especular, difracción en puntas o efecto esquina.
   3. Incidencia normal sobre una superficie → eco de fondo y ecos
      múltiples, debilitados por la sombra de los defectos interpuestos.
   El resultado son ecos {s (recorrido en mm, una vía), a (amplitud
   relativa), punto, fuente, tipo}. La conversión a tiempo y la señal la
   hace senal.js.
   MODELO DIDÁCTICO: reproduce las tendencias del Tema 4.8.5 (ley de la
   distancia, campo próximo, directividad, esquina, sombra, difracción),
   no pretende valores absolutos de dB de un equipo real.
   ===================================================================== */
(function () {
  'use strict';
  const UT = window.UT,
    G = UT.geo,
    U = UT.util;
  const F = (UT.fisica = UT.fisica || {});

  /* -------- Haz -------- */
  // Semianchura a -6 dB (una vía) del haz a una distancia s
  F.anchoHaz = function (pr, s) {
    const D = pr.Deff,
      N = pr.N;
    if (s < N) return (D / 2) * (1 - (0.5 * s) / N);
    return Math.hypot(D / 4, (s - N) * Math.tan(pr.g6));
  };
  // Ley de distancia de un reflector grande (eco de fondo). ≈1 en campo
  // próximo, πN/(2s) en campo lejano. La distancia se cuenta desde el
  // cristal (recorrido equivalente en la zapata incluido).
  F.leyDistancia = function (pr, s) {
    const sc = s + (pr.sZap || 0);
    let b = 1 / Math.sqrt(1 + Math.pow((2 * sc) / (Math.PI * Math.max(pr.Ntot || pr.N, 1)), 2));
    if (pr.def.tipo === 'TR') {
      const Fo = pr.def.foco || 10;
      b *= 0.35 + 0.65 * Math.exp(-0.5 * Math.pow((s - Fo) / Fo, 2));
    }
    return b;
  };
  F.atenuacion = (pr, s) => U.lin(-2 * pr.aten * s);
  F.perfil = function (pr, r, s) {
    const h = F.anchoHaz(pr, s);
    return Math.pow(2, -2 * (r / h) * (r / h));
  };
  function sigmaHaz(pr, s) {
    return F.anchoHaz(pr, s) / (2 * Math.sqrt(Math.LN2));
  }
  // Fracción del haz interceptada por un reflector entre las cotas laterales l1 y l2
  function cobertura(pr, l1, l2, s) {
    const k = sigmaHaz(pr, s) * Math.SQRT2;
    return Math.max(0, 0.5 * (U.erf(Math.max(l1, l2) / k) - U.erf(Math.min(l1, l2) / k)));
  }
  // Reflexión de ondas transversales en una superficie libre: total por
  // encima del 3er ángulo crítico (≈33° en acero); por debajo hay
  // conversión de modo y pérdidas (aproximación).
  function reflexionT(b) {
    const crit = U.rad(33.2);
    if (b >= crit) return 1;
    const x = b / crit;
    return 0.15 + 0.85 * x * x * x * x;
  }

  /* -------- Trazado del eje del haz -------- */
  F.trazar = function (probeta, p0, d, sMax, rebotarSiempre) {
    const legs = [],
      eventos = [];
    let p = p0,
      dir = d,
      s = 0;
    for (let i = 0; i < 80 && s < sMax; i++) {
      let hit = null;
      for (const el of probeta.contorno) {
        const h = el.tipo === 'seg' ? G.rayoSegmento(p, dir, el.a, el.b) : G.rayoArco(p, dir, el);
        if (h && (!hit || h.t < hit.t)) hit = Object.assign(h, { el });
      }
      if (!hit) {
        legs.push({ p0: p, d: dir, s0: s, len: sMax - s });
        break;
      }
      let n = hit.n;
      if (G.punto(n, dir) > 0) n = G.esc(n, -1);
      const q = G.suma(p, G.esc(dir, hit.t));
      legs.push({ p0: p, d: dir, s0: s, len: hit.t });
      s += hit.t;
      const delta = Math.acos(U.clamp(-G.punto(dir, n), -1, 1)); // 0 = incidencia normal
      eventos.push({ punto: q, s, delta, n, el: hit.el, iLeg: legs.length - 1 });
      if (!rebotarSiempre && delta < U.rad(1.5)) break; // vuelve sobre sí mismo
      dir = G.reflejar(dir, n);
      p = G.suma(q, G.esc(n, 1e-7));
    }
    return { legs, eventos };
  };

  /* -------- Respuesta de cada reflector elemental -------- */
  function marco(leg, p) {
    const rel = G.resta(p, leg.p0);
    return { t: G.punto(rel, leg.d), l: G.cruz(leg.d, rel) };
  }
  const TOL = 0.5;

  const RESP = {
    punto(pr, leg, q, out) {
      const m = marco(leg, q.c);
      if (m.t < -q.d || m.t > leg.len + TOL) return;
      const s = leg.s0 + Math.max(0.05, Math.hypot(m.t, m.l) - q.d / 2);
      const refl = Math.min(0.6, q.d / (4 * Math.max(s, pr.N)));
      const a = F.leyDistancia(pr, s) * F.atenuacion(pr, s) * F.perfil(pr, Math.abs(m.l), s) * refl;
      out.push({ s, a, punto: q.c, fuente: q.fuente, tipo: 'volumetrico' });
    },
    cilindro(pr, leg, q, out) {
      const m = marco(leg, q.c);
      if (m.t < -q.d || m.t > leg.len + q.d / 2 + TOL) return;
      const dc = Math.hypot(m.t, m.l);
      if (dc < q.d / 2) return; // el origen del tramo está dentro del hueco
      const s = leg.s0 + Math.max(0.05, dc - q.d / 2);
      const refl = Math.min(0.7, Math.sqrt(q.d / (4 * Math.max(s, pr.N))));
      const a = F.leyDistancia(pr, s) * F.atenuacion(pr, s) * F.perfil(pr, Math.abs(m.l), s) * refl;
      const punto = G.suma(q.c, G.esc(G.unit(G.resta(leg.p0, q.c)), q.d / 2));
      out.push({ s, a, punto, fuente: q.fuente, tipo: 'cilindro' });
    },
    elipse(pr, leg, q, out) {
      const m = marco(leg, q.c);
      const rmax = Math.max(q.rx, q.ry);
      if (m.t < -rmax || m.t > leg.len + rmax + TOL) return;
      // semieje "visto" en la dirección del haz y anchura proyectada
      const ang = Math.atan2(leg.d.y, leg.d.x) - q.rot;
      const proy = Math.hypot(q.rx * Math.sin(ang), q.ry * Math.cos(ang)); // semianchura lateral
      const prof = Math.hypot(q.rx * Math.cos(ang), q.ry * Math.sin(ang)); // semiprofundidad
      const s = leg.s0 + Math.max(0.05, Math.hypot(m.t, m.l) - prof);
      const C = cobertura(pr, m.l - proy, m.l + proy, s);
      const refl = Math.min(0.5, Math.sqrt((2 * proy) / (4 * Math.max(s, pr.N))) * 0.8 + C * 0.25);
      const a = F.leyDistancia(pr, s) * F.atenuacion(pr, s) * F.perfil(pr, Math.max(0, Math.abs(m.l) - proy * 0.5), s) * refl;
      out.push({ s, a, punto: q.c, fuente: q.fuente, tipo: 'volumetrico' });
    },
    plano(pr, leg, q, out) {
      const A = marco(leg, q.a),
        B = marco(leg, q.b);
      if (Math.max(A.t, B.t) < 0 || Math.min(A.t, B.t) > leg.len + TOL) return;
      let tEje,
        punto;
      if (A.l * B.l <= 0 && A.l !== B.l) {
        const u = A.l / (A.l - B.l);
        tEje = A.t + u * (B.t - A.t);
        punto = G.suma(q.a, G.esc(G.resta(q.b, q.a), u));
      } else if (Math.abs(A.l) < Math.abs(B.l)) {
        tEje = A.t;
        punto = q.a;
      } else {
        tEje = B.t;
        punto = q.b;
      }
      if (tEje >= -TOL && tEje <= leg.len + TOL) {
        const s = leg.s0 + Math.max(0.05, tEje);
        const C = cobertura(pr, A.l, B.l, s);
        const L = G.dist(q.a, q.b);
        const nP = G.unit(G.perp(G.resta(q.b, q.a)));
        const delta = Math.acos(U.clamp(Math.abs(G.punto(leg.d, nP)), 0, 1));
        const sd = Math.max(U.rad(1.5), (0.5 * pr.lambda) / Math.max(L, 0.1));
        const espec = Math.max(0.02 + 0.12 * (q.rug || 0), Math.exp(-0.5 * Math.pow(delta / sd, 2)));
        const a = F.leyDistancia(pr, s) * F.atenuacion(pr, s) * C * espec;
        out.push({ s, a, punto, fuente: q.fuente, tipo: 'plano' });
      }
      // Difracción en las puntas libres
      [
        [q.a, A, q.puntaA],
        [q.b, B, q.puntaB],
      ].forEach(([pt, m, libre]) => {
        if (!libre || m.t < 0 || m.t > leg.len + TOL) return;
        const st = leg.s0 + Math.hypot(m.t, m.l);
        const at = F.leyDistancia(pr, st) * F.atenuacion(pr, st) * F.perfil(pr, Math.abs(m.l), st) * 0.05;
        out.push({ s: st, a: at, punto: pt, fuente: q.fuente, tipo: 'punta' });
      });
    },
    vertice(pr, leg, q, out) {
      const m = marco(leg, q.p);
      // Una esquina situada un poco más allá del punto donde el eje toca la
      // pared sigue iluminada por el haz (anchura finita): se admite un margen.
      const margen = 2 * F.anchoHaz(pr, leg.s0 + leg.len);
      if (m.t < 0 || m.t > leg.len + margen) return;
      if (G.punto(leg.d, q.n1) >= 0) return; // el haz no va hacia esa pared
      let n2 = q.n2;
      if (q.bidireccional && G.punto(leg.d, n2) > 0) n2 = G.esc(n2, -1);
      if (G.punto(leg.d, n2) >= 0) return;
      const s = leg.s0 + Math.hypot(m.t, m.l);
      let coef = q.k === undefined ? 1 : q.k;
      if (q.esquina) {
        if (pr.onda === 'T') {
          const b1 = Math.acos(U.clamp(Math.abs(G.punto(leg.d, q.n1)), 0, 1));
          const b2 = Math.acos(U.clamp(Math.abs(G.punto(leg.d, n2)), 0, 1));
          coef *= reflexionT(b1) * reflexionT(b2);
        } else coef *= 0.5;
      }
      const a = F.leyDistancia(pr, s) * F.atenuacion(pr, s) * F.perfil(pr, Math.abs(m.l), s) * coef;
      out.push({ s, a, punto: q.p, fuente: q.fuente, tipo: q.fuente === 'geometria' ? 'geometria' : 'esquina' });
    },
  };

  // Sombra que proyectan los reflectores sobre el haz antes de un evento
  function sombra(pr, legs, hastaLeg, prims) {
    let f = 1;
    for (let i = 0; i <= hastaLeg; i++) {
      const leg = legs[i];
      for (const q of prims) {
        let C = 0;
        if (q.tipo === 'plano') {
          const A = marco(leg, q.a),
            B = marco(leg, q.b);
          const tm = (A.t + B.t) / 2;
          if (tm <= 0 || tm >= leg.len) continue;
          C = cobertura(pr, A.l, B.l, leg.s0 + tm);
        } else if (q.tipo === 'cilindro' || q.tipo === 'punto') {
          const m = marco(leg, q.c);
          if (m.t <= 0 || m.t >= leg.len) continue;
          C = cobertura(pr, m.l - q.d / 2, m.l + q.d / 2, leg.s0 + m.t) * (q.tipo === 'punto' ? 0.6 : 0.9);
        } else if (q.tipo === 'elipse') {
          const m = marco(leg, q.c);
          if (m.t <= 0 || m.t >= leg.len) continue;
          const r = Math.max(q.rx, q.ry);
          C = cobertura(pr, m.l - r, m.l + r, leg.s0 + m.t) * 0.8;
        }
        f *= 1 - Math.min(0.98, C);
      }
    }
    return f;
  }

  // Agrupa ecos de la misma fuente y tipo muy próximos (mismo reflector visto desde dos tramos)
  function fusionar(ecos) {
    ecos.sort((a, b) => a.s - b.s);
    const out = [];
    for (const e of ecos) {
      if (e.a < 1e-6) continue;
      const prev = out.find((o) => o.fuente === e.fuente && o.tipo === e.tipo && Math.abs(o.s - e.s) < 0.8);
      if (prev) {
        if (e.a > prev.a) Object.assign(prev, e);
      } else out.push(Object.assign({}, e));
    }
    return out;
  }

  /* -------- Cálculo principal -------- */
  // esc = {probeta, pr, x (marca nominal del punto de salida), dir (±1), primitivas, sMax}
  F.calcular = function (esc) {
    const { probeta, pr } = esc;
    const res = { ecos: [], legs: [], eventos: [], acoplado: false, idx: null, pr, motivo: '' };
    if (!pr) return res;
    const def = pr.def;
    const frente = esc.x + esc.dir * def.indice;
    const trasera = frente - esc.dir * def.cuerpo.largo;
    res.frente = frente;
    res.huella = [Math.min(frente, trasera), Math.max(frente, trasera)];
    if (!pr.transmite) {
      res.motivo = pr.motivo;
      return res;
    }
    res.acoplado = probeta.superficies.some(([a, b]) => res.huella[0] >= a - 0.01 && res.huella[1] <= b + 0.01);
    if (!res.acoplado) {
      res.motivo = 'Sin acoplamiento: el palpador no apoya completamente sobre una superficie de exploración';
      return res;
    }
    const idx = frente - esc.dir * pr.indice; // punto de salida real
    const d = { x: esc.dir * Math.sin(pr.theta), y: Math.cos(pr.theta) };
    const sMax = esc.sMax || 1200;
    const tr = F.trazar(probeta, { x: idx, y: 0 }, d, sMax, false);
    res.legs = tr.legs;
    res.eventos = tr.eventos;
    res.idx = idx;
    res.d = d;

    const prims = esc.primitivas || [];
    const brutos = [];
    for (const leg of tr.legs) for (const q of prims) if (RESP[q.tipo]) RESP[q.tipo](pr, leg, q, brutos);

    // Superficies: eco de fondo (incidencia normal) o césped en los rebotes
    const sigma = Math.max(U.rad(1), pr.g6);
    for (const ev of tr.eventos) {
      // El eco vuelve al palpador solo si el rayo reflejado regresa hacia
      // la apertura del cristal (desviación angular y desplazamiento lateral).
      const leg = tr.legs[ev.iLeg];
      const r = G.reflejar(leg.d, ev.n);
      const dAng = Math.acos(U.clamp(-G.punto(r, leg.d), -1, 1));
      const fallo = Math.abs(G.cruz(G.resta(leg.p0, ev.punto), r));
      const apertura = Math.max(pr.Deff / 2, 1);
      const espec = Math.exp(-0.5 * Math.pow(dAng / (2 * sigma), 2)) * Math.pow(2, -Math.pow(fallo / apertura, 2));
      if (espec > 0.01) {
        const sb = sombra(pr, tr.legs, ev.iLeg, prims);
        for (let k = 1; k <= 30; k++) {
          const s = k * ev.s;
          if (s > sMax) break;
          const a =
            F.leyDistancia(pr, s) * F.atenuacion(pr, s) * Math.pow(espec * sb, k) * Math.pow(0.93, k - 1);
          if (a < 1e-5) break;
          brutos.push({ s, a, punto: ev.punto, fuente: 'fondo', tipo: k === 1 ? 'fondo' : 'fondo' + k, orden: k });
        }
      } else if (def.tipo === 'angular') {
        const a = F.leyDistancia(pr, ev.s) * F.atenuacion(pr, ev.s) * 0.003;
        brutos.push({ s: ev.s, a, punto: ev.punto, fuente: 'rebote' + ev.iLeg, tipo: 'cesped' });
      }
    }
    res.ecos = fusionar(brutos);
    return res;
  };
})();
