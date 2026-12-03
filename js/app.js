/* =====================================================================
   APLICACIÓN: estado, recálculo, persistencia y bucle de animación
   Todo el estado editable vive en UT.app.estado (serializable a JSON).
   Tras modificarlo se llama a UT.app.recalcular() (o reconstruir() si
   cambia la probeta, el material o el palpador).
   ===================================================================== */
(function () {
  'use strict';
  const UT = window.UT,
    U = UT.util,
    F = UT.fisica,
    R = UT.registros;
  const CLAVE = 'simuladorUT.v1';

  const app = (UT.app = {
    estado: null,
    probeta: null,
    material: null,
    palpadorDef: null,
    pr: null,
    res: null,
    primitivas: [],
    version: 0,
    seleccion: null, // uid del defecto seleccionado
    colocando: null, // id de tipo de defecto pendiente de colocar
    anim: { L: 0, activa: false },
  });

  function equipoInicial() {
    return {
      ganancia: 50,
      rango: 100,
      retardo: 0,
      velocidad: 3250,
      cero: 0,
      angulo: 60,
      xValor: 10,
      espesor: 20,
      rectificacion: 'completa',
      rechazo: 0,
      envolvente: false,
      congelar: false,
      puertaA: { activa: true, inicio: 20, ancho: 30, umbral: 20 },
      puertaB: { activa: false, inicio: 60, ancho: 20, umbral: 20 },
    };
  }

  app.estadoInicial = function () {
    return {
      version: 1,
      probeta: { id: 'soldaduraV', params: {} },
      materialId: 'acero',
      palpador: { id: 'A60-4', ideal: false, desv: null },
      pos: { x: 88, dir: 1 },
      defectosPor: {},
      equipo: equipoInicial(),
      dac: { puntos: [], niveles: '0, -6, -14', correccion: 0, visible: true },
      vista: { haz: true, ondas: true, velOndas: 60, instructor: false, indicacion: true },
    };
  };

  /* ---------------- Accesos ---------------- */
  app.defectos = function () {
    const e = app.estado;
    const id = e.probeta.id;
    if (!e.defectosPor[id]) e.defectosPor[id] = [];
    return e.defectosPor[id];
  };
  app.defectoSeleccionado = () => app.defectos().find((d) => d.uid === app.seleccion) || null;

  /* ---------------- Reconstrucción ---------------- */
  app.reconstruir = function () {
    const e = app.estado;
    app.probeta = UT.probetas.construir(e.probeta.id, e.probeta.params);
    e.probeta.params = app.probeta.params;
    app.material = R.materiales.obtener(e.materialId);
    app.palpadorDef = R.palpadores.obtener(e.palpador.id);
    if (!e.palpador.desv) e.palpador.desv = F.desviacionesAleatorias(app.palpadorDef);
    app.pr = F.palpadorReal(app.palpadorDef, app.material, e.palpador.ideal ? {} : e.palpador.desv);
    app.recalcular();
  };

  app.construirPrimitivas = function () {
    const prims = [];
    app.probeta.fijos.forEach((f) => prims.push(Object.assign({}, f)));
    app.probeta.vertices.forEach((v) => prims.push(v));
    app.defectos().forEach((d) => {
      const tipo = R.defectos.obtener(d.tipo);
      tipo.primitivas(d.p, app.probeta).forEach((q) => {
        if (!q.fuente) q.fuente = d.uid;
        prims.push(q);
      });
    });
    return prims;
  };

  // Recorrido máximo (mm reales) que puede mostrar la pantalla
  app.recorridoMaximoVisible = function () {
    const eq = app.estado.equipo;
    if (!app.pr || !app.pr.transmite) return 100;
    const t1 = eq.cero + ((eq.retardo + eq.rango) * 2000) / eq.velocidad;
    return U.clamp(F.recorridoDeTiempo(app.pr, t1) + 10, 20, 4000);
  };

  app.recalcular = function () {
    const e = app.estado;
    app.primitivas = app.construirPrimitivas();
    app.res = F.calcular({
      probeta: app.probeta,
      pr: app.pr,
      x: e.pos.x,
      dir: e.pos.dir,
      primitivas: app.primitivas,
      sMax: app.recorridoMaximoVisible(),
    });
    app.version++;
    UT.bus.emit('calculado');
    programarGuardado();
  };

  /* ---------------- Ajustes del equipo ---------------- */
  // Valores de catálogo (lo que haría un operario antes de calibrar)
  app.ajusteNominal = function () {
    const eq = app.estado.equipo,
      def = app.palpadorDef;
    eq.velocidad = def.onda === 'T' ? app.material.cT : app.material.cL;
    eq.cero = def.tipo === 'angular' ? 2 * ((def.zapata / UT.ZAPATA.c) * 1000) : 2 * (def.retardo_us || 0);
    eq.angulo = def.angulo;
    eq.xValor = def.indice;
    eq.espesor = app.probeta.espesor;
  };
  // Valores exactos del palpador real (equivale a una calibración perfecta)
  app.calibracionIdeal = function () {
    const eq = app.estado.equipo,
      pr = app.pr;
    if (!pr || !pr.transmite) return;
    eq.velocidad = Math.round(pr.c);
    eq.cero = 2 * pr.retardo_us;
    eq.angulo = Number(U.deg(pr.theta).toFixed(1));
    eq.xValor = Number(pr.indice.toFixed(1));
    eq.espesor = app.probeta.espesor;
  };
  app.descalibrar = function () {
    const eq = app.estado.equipo;
    eq.velocidad = 5920;
    eq.cero = 0;
    eq.angulo = app.palpadorDef.angulo;
    eq.xValor = app.palpadorDef.indice;
  };

  /* ---------------- Acciones ---------------- */
  app.cambiarPalpador = function (id) {
    const e = app.estado;
    e.palpador.id = id;
    e.palpador.desv = null;
    app.palpadorDef = R.palpadores.obtener(id);
    app.reconstruir();
    app.ajusteNominal();
    app.recalcular();
    UT.bus.emit('palpador');
    UT.ui.aviso('Palpador cambiado: el equipo se ha ajustado a los valores de catálogo. Recuerda calibrar.', 'info');
  };
  app.cambiarProbeta = function (id) {
    const e = app.estado;
    e.probeta = { id, params: {} };
    app.seleccion = null;
    app.reconstruir();
    const L = app.probeta.limites;
    e.pos.x = U.clamp(e.pos.x, L.x0 + 20, L.x1 - 20);
    e.equipo.espesor = app.probeta.espesor;
    app.recalcular();
    UT.bus.emit('probeta');
  };
  app.cambiarMaterial = function (id) {
    app.estado.materialId = id;
    app.reconstruir();
  };
  app.moverPalpador = function (x) {
    const L = app.probeta.limites;
    app.estado.pos.x = U.clamp(x, L.x0 - 60, L.x1 + 60);
    app.recalcular();
  };
  app.invertirDireccion = function () {
    const e = app.estado,
      def = app.palpadorDef;
    // Gira el palpador alrededor de su centro geométrico
    const frente = e.pos.x + e.pos.dir * def.indice;
    const centro = frente - (e.pos.dir * def.cuerpo.largo) / 2;
    e.pos.dir *= -1;
    const nuevoFrente = centro + (e.pos.dir * def.cuerpo.largo) / 2;
    e.pos.x = nuevoFrente - e.pos.dir * def.indice;
    app.recalcular();
  };
  app.anadirDefecto = function (tipoId, punto) {
    const d = UT.defectos.nuevo(tipoId, punto, app.probeta);
    app.defectos().push(d);
    app.seleccion = d.uid;
    app.recalcular();
    UT.bus.emit('defectos');
    return d;
  };
  app.eliminarDefecto = function (uid) {
    const lista = app.defectos();
    const i = lista.findIndex((d) => d.uid === uid);
    if (i >= 0) lista.splice(i, 1);
    if (app.seleccion === uid) app.seleccion = null;
    app.recalcular();
    UT.bus.emit('defectos');
  };

  /* ---------------- Persistencia ---------------- */
  let temporizador = null;
  function programarGuardado() {
    clearTimeout(temporizador);
    temporizador = setTimeout(() => {
      try {
        localStorage.setItem(CLAVE, JSON.stringify(app.estado));
      } catch (e) {
        /* almacenamiento no disponible: se ignora */
      }
    }, 600);
  }
  function validar(e) {
    return (
      e &&
      e.version === 1 &&
      R.probetas.existe(e.probeta && e.probeta.id) &&
      R.materiales.existe(e.materialId) &&
      R.palpadores.existe(e.palpador && e.palpador.id)
    );
  }
  function completar(e) {
    const base = app.estadoInicial();
    e.equipo = Object.assign(base.equipo, e.equipo || {});
    e.equipo.puertaA = Object.assign(equipoInicial().puertaA, e.equipo.puertaA || {});
    e.equipo.puertaB = Object.assign(equipoInicial().puertaB, e.equipo.puertaB || {});
    e.dac = Object.assign(base.dac, e.dac || {});
    e.vista = Object.assign(base.vista, e.vista || {});
    e.defectosPor = e.defectosPor || {};
    Object.keys(e.defectosPor).forEach((k) => {
      e.defectosPor[k] = (e.defectosPor[k] || []).filter((d) => R.defectos.existe(d.tipo));
    });
    return e;
  }
  app.exportar = function () {
    const blob = new Blob([JSON.stringify(app.estado, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'escenario_UT.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  app.importar = function (texto) {
    let e;
    try {
      e = JSON.parse(texto);
    } catch (err) {
      UT.ui.aviso('El fichero no es un escenario válido', 'error');
      return;
    }
    if (!validar(e)) {
      UT.ui.aviso('El escenario no es compatible con esta versión', 'error');
      return;
    }
    app.estado = completar(e);
    app.seleccion = null;
    app.reconstruir();
    UT.bus.emit('probeta');
    UT.bus.emit('defectos');
    UT.ui.aviso('Escenario cargado', 'ok');
  };

  // Escenario de ejemplo: soldadura en V con varios defectos
  app.escenarioEjemplo = function () {
    app.estado = app.estadoInicial();
    app.estado.probeta.params = { penetracion: 0 }; // raíz sin penetración: hay falta de penetración
    app.seleccion = null;
    app.reconstruir();
    const pb = app.probeta;
    const lista = app.defectos();
    const add = (tipo, punto, extra) => {
      const d = UT.defectos.nuevo(tipo, punto, pb);
      Object.assign(d.p, extra || {});
      lista.push(d);
    };
    const xc = pb.datos.xc;
    add('faltaFusion', { x: xc - 10, y: 8 }, { altura: 5 });
    add('poro', { x: xc + 1, y: 11 }, { d: 2 });
    add('escoria', { x: xc + 3, y: 5 }, { largo: 4, alto: 1.2, rot: 10 });
    add('faltaPenetracion', { x: xc + 2, y: 20 }, { altura: 2 });
    app.estado.pos.x = xc - 62;
    app.calibracionIdeal();
    app.estado.equipo.ganancia = 46;
    app.estado.equipo.rango = 100;
    Object.assign(app.estado.equipo.puertaA, { activa: true, inicio: 55, ancho: 25, umbral: 20 });
    app.recalcular();
  };

  /* ---------------- Arranque ---------------- */
  app.iniciar = function () {
    let guardado = null;
    try {
      guardado = JSON.parse(localStorage.getItem(CLAVE) || 'null');
    } catch (e) {
      guardado = null;
    }
    if (validar(guardado)) {
      app.estado = completar(guardado);
      try {
        app.reconstruir();
      } catch (err) {
        console.warn('Escenario guardado no válido, se usa el de ejemplo', err);
        app.escenarioEjemplo();
      }
    } else app.escenarioEjemplo();

    UT.bus.emit('iniciado');
    let tPrev = performance.now();
    function bucle(t) {
      const dt = Math.min(0.1, (t - tPrev) / 1000);
      tPrev = t;
      UT.bus.emit('fotograma', dt);
      requestAnimationFrame(bucle);
    }
    requestAnimationFrame(bucle);
  };
})();
