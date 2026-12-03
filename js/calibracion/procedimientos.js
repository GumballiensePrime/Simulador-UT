/* =====================================================================
   PROCEDIMIENTOS DE CALIBRACIÓN (Tema 4.8.5, apartado 4.2)
   Cada procedimiento es un módulo registrado:
     {id, titulo, orden, resumen, pasos:[texto], preparar(), crear(cont)}
   preparar() deja montado el ensayo (bloque, palpador, posición
   aproximada, puertas) pero el operario debe maximizar el eco y leer.
   ===================================================================== */
(function () {
  'use strict';
  const UT = window.UT,
    ui = UT.ui,
    U = UT.util,
    R = UT.registros;
  const app = UT.app;

  function asegurarPalpador(tipo, preferido) {
    if (app.palpadorDef.tipo !== tipo) app.cambiarPalpador(preferido);
  }
  function montar(probetaId, x, dir, eqParcial) {
    if (app.estado.probeta.id !== probetaId) app.cambiarProbeta(probetaId);
    app.estado.pos.dir = dir;
    app.estado.pos.x = x;
    const eq = app.estado.equipo;
    const parcial = Object.assign({}, eqParcial || {});
    ['puertaA', 'puertaB'].forEach((k) => {
      if (parcial[k]) Object.assign(eq[k], parcial[k]);
      delete parcial[k];
    });
    Object.assign(eq, parcial);
    app.recalcular();
    ui.refrescarTodo();
  }
  // Si la velocidad del equipo no corresponde al tipo de onda, parte de los
  // valores de catálogo (si no, los ecos caen fuera de las puertas)
  function velocidadAproximada() {
    const eq = app.estado.equipo,
      def = app.palpadorDef;
    const nominal = def.onda === 'T' ? app.material.cT : app.material.cL;
    if (Math.abs(eq.velocidad - nominal) / nominal > 0.1) {
      const xv = eq.xValor,
        an = eq.angulo;
      app.ajusteNominal();
      eq.xValor = xv;
      eq.angulo = an;
      UT.ui.aviso('Velocidad y cero ajustados a valores de catálogo (' + nominal + ' m/s) como punto de partida.', 'info');
    }
  }
  function lecturas() {
    return UT.pantalla.lecturas || {};
  }
  function resultado(caja, html, tipo) {
    caja.className = 'resultado ' + (tipo || '');
    caja.innerHTML = html;
  }
  const real = () => app.pr;
  const instructor = () => app.estado.vista.instructor;

  // Base de tiempos con dos ecos de recorrido conocido
  function calcularBase(S1, S2, caja) {
    const { A, B } = lecturas();
    if (!A || !B) {
      resultado(caja, 'Necesito un eco en la puerta A y otro en la puerta B por encima del umbral.', 'error');
      return;
    }
    if (B.t <= A.t) {
      resultado(caja, 'El eco de la puerta B debe estar a la derecha del de la puerta A.', 'error');
      return;
    }
    const c = (2000 * (S2 - S1)) / (B.t - A.t);
    const cero = A.t - (2000 * S1) / c;
    const eq = app.estado.equipo;
    eq.velocidad = Math.round(c);
    eq.cero = Number(cero.toFixed(3));
    app.recalcular();
    ui.refrescarTodo();
    let html = 'Aplicado: velocidad <b>' + eq.velocidad + ' m/s</b>, cero <b>' + U.fmt(eq.cero, 2) + ' µs</b>.';
    if (instructor() && real().transmite)
      html +=
        '<br>Real: ' + Math.round(real().c) + ' m/s · ' + U.fmt(2 * real().retardo_us, 2) + ' µs (error ' +
        U.fmt(eq.velocidad - real().c, 0) + ' m/s · ' + U.fmt(eq.cero - 2 * real().retardo_us, 2) + ' µs).';
    resultado(caja, html, 'ok');
  }

  function bloqueBase(cont, S1def, S2def) {
    let S1 = S1def,
      S2 = S2def;
    const caja = ui.el('div', { class: 'resultado' });
    cont.appendChild(
      ui.el(
        'div',
        { class: 'fila' },
        ui.numero({ etiqueta: 'Recorrido eco A', unidad: 'mm', paso: 0.1, decimales: 1, get: () => S1, set: (v) => (S1 = v) }),
        ui.numero({ etiqueta: 'Recorrido eco B', unidad: 'mm', paso: 0.1, decimales: 1, get: () => S2, set: (v) => (S2 = v) }),
        ui.boton('Calcular y aplicar', () => calcularBase(S1, S2, caja), 'primario')
      )
    );
    cont.appendChild(caja);
  }

  /* 1 ---- Base de tiempos con palpador normal ---- */
  R.calibraciones.registrar({
    id: 'base-normal',
    orden: 1,
    titulo: 'Base de tiempos · palpador normal (V1, 100 mm)',
    pasos: [
      'Pulsa “Preparar”: palpador normal sobre el bloque V1 (altura 100 mm).',
      'Ajusta la ganancia para que el 1.er eco de fondo quede ≈ 80 %.',
      'Coloca la puerta A sobre el eco de 100 mm y la B sobre el de 200 mm (arrástralas en la pantalla).',
      'Pulsa “Calcular y aplicar”: el equipo obtiene velocidad y cero a partir de los dos ecos.',
      'Comprueba que los ecos de fondo caen en 100, 200, 300… mm.',
    ],
    preparar() {
      asegurarPalpador('normal', 'N4-10');
      velocidadAproximada();
      montar('V1', 150, 1, {
        rango: 250,
        retardo: 0,
        ganancia: 40,
        puertaA: { activa: true, inicio: 85, ancho: 30, umbral: 20 },
        puertaB: { activa: true, inicio: 185, ancho: 30, umbral: 15 },
      });
    },
    crear(cont) {
      bloqueBase(cont, 100, 200);
    },
  });

  /* 2 ---- Punto de salida ---- */
  R.calibraciones.registrar({
    id: 'indice',
    orden: 2,
    titulo: 'Punto de salida del palpador angular (V1, R100)',
    pasos: [
      'Pulsa “Preparar”: palpador angular sobre el V1 mirando hacia el cuadrante R100.',
      'Activa la memoria de picos y desplaza el palpador adelante y atrás hasta obtener la máxima altura del eco del cuadrante.',
      'En esa posición, el punto de la suela que coincide con la ranura (centro del R100) es el punto de salida. Lee en la escala del palpador su distancia al frente (valor X) — con zoom se ve la escala grabada.',
      'Introduce el valor X leído y pulsa “Aplicar”.',
    ],
    preparar() {
      asegurarPalpador('angular', 'A45-4');
      velocidadAproximada();
      const def = app.palpadorDef;
      montar('V1', 100 + 3, -1, {
        rango: 250,
        retardo: 0,
        ganancia: 40,
        envolvente: true,
        puertaA: { activa: true, inicio: 80, ancho: 40, umbral: 15 },
        puertaB: { activa: false, inicio: 180, ancho: 40, umbral: 15 },
      });
      UT.pantalla.borrarEnvolvente();
      void def;
    },
    crear(cont) {
      let X = app.estado.equipo.xValor;
      const caja = ui.el('div', { class: 'resultado' });
      cont.appendChild(
        ui.el(
          'div',
          { class: 'fila' },
          ui.boton('Leer escala en la ranura', () => {
            const frente = app.estado.pos.x + app.estado.pos.dir * app.palpadorDef.indice;
            X = Number(Math.abs(frente - 100).toFixed(1));
            ui.refrescarTodo();
            resultado(caja, 'Lectura de la escala del palpador sobre la ranura: <b>' + U.fmt(X, 1) + ' mm</b> desde el frente.', '');
          }, '', 'Equivale a mirar la escala grabada en el palpador justo encima de la ranura del bloque'),
          ui.numero({ etiqueta: 'Valor X medido', unidad: 'mm', paso: 0.1, decimales: 1, get: () => X, set: (v) => (X = v) }),
          ui.boton('Aplicar', () => {
            app.estado.equipo.xValor = X;
            ui.refrescarTodo();
            let html = 'Valor X del equipo = <b>' + U.fmt(X, 1) + ' mm</b>.';
            if (instructor()) html += ' Real: ' + U.fmt(real().indice, 1) + ' mm (error ' + U.fmt(X - real().indice, 1) + ' mm).';
            resultado(caja, html, 'ok');
          }, 'primario')
        )
      );
      cont.appendChild(caja);
    },
  });

  /* 3 ---- Base de tiempos angular ---- */
  R.calibraciones.registrar({
    id: 'base-angular',
    orden: 3,
    titulo: 'Base de tiempos · palpador angular (R100: ecos 100 y 200 mm)',
    pasos: [
      'Con el palpador en la posición de máximo eco del cuadrante R100 (paso anterior).',
      'Coloca la puerta A sobre el eco de 100 mm y la B sobre el de 200 mm.',
      'Pulsa “Calcular y aplicar”: se obtienen la velocidad transversal y el cero (incluye el retardo de la zapata).',
    ],
    preparar() {
      asegurarPalpador('angular', 'A45-4');
      velocidadAproximada();
      montar('V1', app.estado.probeta.id === 'V1' && app.estado.pos.dir < 0 ? app.estado.pos.x : 103, -1, {
        rango: 250,
        retardo: 0,
        ganancia: 44,
        puertaA: { activa: true, inicio: 85, ancho: 30, umbral: 15 },
        puertaB: { activa: true, inicio: 185, ancho: 30, umbral: 8 },
      });
    },
    crear(cont) {
      bloqueBase(cont, 100, 200);
    },
  });

  /* 4 ---- Ángulo real ---- */
  R.calibraciones.registrar({
    id: 'angulo',
    orden: 4,
    titulo: 'Ángulo real de refracción (V1, taladro Ø50)',
    pasos: [
      'Pulsa “Preparar”: palpador angular mirando hacia el taladro Ø50.',
      'Busca la máxima altura del eco del taladro (memoria de picos).',
      'Lee el ángulo de la escala grabada en el bloque que cae bajo el punto de salida (usa el valor X ya calibrado).',
      'Introduce el ángulo y pulsa “Aplicar”.',
    ],
    preparar() {
      asegurarPalpador('angular', 'A45-4');
      const hueco = app.probeta && app.probeta.datos && app.probeta.datos.hueco50 ? app.probeta.datos.hueco50 : { x: 200, y: 65 };
      const xi = hueco.x - hueco.y * Math.tan(U.rad(app.palpadorDef.angulo)) - 4;
      montar('V1', xi, 1, {
        rango: 150,
        retardo: 0,
        ganancia: 38,
        envolvente: true,
        puertaA: { activa: true, inicio: 40, ancho: 80, umbral: 15 },
      });
      UT.pantalla.borrarEnvolvente();
    },
    crear(cont) {
      let ang = app.estado.equipo.angulo;
      const caja = ui.el('div', { class: 'resultado' });
      cont.appendChild(
        ui.el(
          'div',
          { class: 'fila' },
          ui.boton('Leer escala del bloque', () => {
            const e = app.estado;
            const hueco = app.probeta.datos.hueco50;
            if (!hueco || e.pos.dir < 0) {
              resultado(caja, 'Coloca el palpador en el V1 mirando hacia el taladro Ø50 (haz →).', 'error');
              return;
            }
            const frente = e.pos.x + e.pos.dir * app.palpadorDef.indice;
            const idx = frente - e.pos.dir * e.equipo.xValor;
            ang = Number(U.deg(Math.atan2(hueco.x - idx, hueco.y)).toFixed(1));
            ui.refrescarTodo();
            resultado(caja, 'La escala del bloque marca <b>' + U.fmt(ang, 1) + '°</b> bajo tu punto de salida (X = ' + U.fmt(e.equipo.xValor, 1) + ' mm).', '');
          }, '', 'Equivale a leer la escala grabada en el bloque en el punto de salida'),
          ui.numero({ etiqueta: 'Ángulo medido', unidad: '°', paso: 0.1, decimales: 1, get: () => ang, set: (v) => (ang = v) }),
          ui.boton('Aplicar', () => {
            app.estado.equipo.angulo = ang;
            ui.refrescarTodo();
            let html = 'Ángulo del equipo = <b>' + U.fmt(ang, 1) + '°</b>.';
            if (instructor()) html += ' Real: ' + U.fmt(U.deg(real().theta), 1) + '° (error ' + U.fmt(ang - U.deg(real().theta), 1) + '°).';
            resultado(caja, html, 'ok');
          }, 'primario')
        )
      );
      cont.appendChild(caja);
    },
  });

  /* 5 ---- Curva DAC ---- */
  R.calibraciones.registrar({
    id: 'dac',
    orden: 5,
    titulo: 'Sensibilidad · curva DAC (bloque de referencia)',
    pasos: [
      'Pulsa “Preparar”: bloque con taladros a T/4, T/2 y 3T/4 (mismo material que la pieza).',
      'Para cada taladro: maximiza su eco, ajusta la ganancia para que no sature (≈ 80 %), pon la puerta A sobre él y pulsa “Registrar punto”. Puedes usar también ecos en segunda pierna.',
      'La curva une los puntos y se mueve con la ganancia. Ajusta los niveles de evaluación (p. ej. 0, −6, −14 dB) y la corrección de transferencia.',
      'En el ensayo, la lectura “A frente a DAC” da los dB del eco respecto a la curva de referencia.',
    ],
    preparar() {
      asegurarPalpador('angular', 'A45-4');
      montar('bloqueDAC', 55, 1, {
        rango: 150,
        retardo: 0,
        ganancia: 42,
        puertaA: { activa: true, inicio: 10, ancho: 20, umbral: 15 },
        puertaB: { activa: false },
      });
      app.estado.equipo.espesor = app.probeta.espesor;
    },
    crear(cont) {
      const lista = ui.el('div', { class: 'lista-dac' });
      const caja = ui.el('div', { class: 'resultado' });
      function pintar() {
        lista.innerHTML = '';
        const pts = app.estado.dac.puntos;
        if (!pts.length) lista.appendChild(ui.el('div', { class: 'nota', text: 'Sin puntos registrados.' }));
        pts
          .slice()
          .sort((a, b) => a.x - b.x)
          .forEach((p) =>
            lista.appendChild(
              ui.el(
                'div',
                { class: 'item' },
                ui.el('span', { text: 'S = ' + U.fmt(p.x, 1) + ' mm · ' + U.fmt(p.a, 0) + ' % · ' + U.fmt(p.g, 1) + ' dB' }),
                ui.boton('✕', () => {
                  app.estado.dac.puntos.splice(app.estado.dac.puntos.indexOf(p), 1);
                  pintar();
                }, 'peq')
              )
            )
          );
      }
      cont.appendChild(
        ui.el(
          'div',
          { class: 'fila' },
          ui.boton('Registrar punto (pico en puerta A)', () => {
            const { A } = lecturas();
            if (!A) return resultado(caja, 'No hay eco en la puerta A por encima del umbral.', 'error');
            if (A.sat) return resultado(caja, 'El eco satura la pantalla: baja la ganancia antes de registrar.', 'error');
            app.estado.dac.puntos.push({ x: Number(A.sa.toFixed(1)), a: Number(A.amp.toFixed(1)), g: app.estado.equipo.ganancia });
            app.estado.dac.visible = true;
            resultado(caja, 'Punto registrado a ' + U.fmt(A.sa, 1) + ' mm.', 'ok');
            pintar();
            ui.refrescarTodo();
          }, 'primario'),
          ui.boton('Borrar curva', () => {
            app.estado.dac.puntos = [];
            pintar();
          }, 'peligro')
        )
      );
      const niveles = ui.el('input', { attrs: { type: 'text', value: app.estado.dac.niveles } });
      niveles.addEventListener('change', () => (app.estado.dac.niveles = niveles.value));
      niveles.addEventListener('keydown', (e) => e.stopPropagation());
      cont.appendChild(
        ui.el(
          'div',
          { class: 'fila' },
          ui.el('label', { class: 'campo' }, ui.el('span', { class: 'etq', text: 'Niveles (dB)' }), niveles),
          ui.numero({ etiqueta: 'Corrección de transferencia', unidad: 'dB', paso: 0.5, decimales: 1, get: () => app.estado.dac.correccion, set: (v) => (app.estado.dac.correccion = v) })
        )
      );
      cont.appendChild(lista);
      cont.appendChild(caja);
      pintar();
    },
  });

  /* ================= Pestaña ================= */
  R.pestanas.registrar({
    id: 'calibracion',
    titulo: 'Calibración',
    orden: 4,
    crear(cont) {
      const rapidos = ui.grupo(
        'Ajustes rápidos y comprobación',
        ui.el(
          'div',
          { class: 'fila' },
          ui.boton('Valores de catálogo', () => {
            app.ajusteNominal();
            app.recalcular();
            ui.refrescarTodo();
          }, '', 'Velocidad del material, cero, ángulo y X nominales del palpador'),
          ui.boton('Descalibrar (práctica)', () => {
            app.descalibrar();
            app.recalcular();
            ui.refrescarTodo();
            UT.ui.aviso('Equipo descalibrado: velocidad 5920 m/s y cero 0 µs', 'info');
          }),
          ui.boton('Calibración ideal', () => {
            app.calibracionIdeal();
            app.recalcular();
            ui.refrescarTodo();
          }, '', 'Ajusta el equipo con los valores reales del palpador (como si la calibración fuese perfecta)'),
          ui.boton('Comprobar calibración', () => {
            const eq = app.estado.equipo,
              pr = app.pr;
            if (!pr.transmite) return;
            const filas = [
              ['Velocidad', eq.velocidad + ' m/s', Math.round(pr.c) + ' m/s', U.fmt(eq.velocidad - pr.c, 0)],
              ['Cero', U.fmt(eq.cero, 2) + ' µs', U.fmt(2 * pr.retardo_us, 2) + ' µs', U.fmt(eq.cero - 2 * pr.retardo_us, 2)],
            ];
            if (app.palpadorDef.tipo === 'angular') {
              filas.push(['Ángulo', U.fmt(eq.angulo, 1) + '°', U.fmt(U.deg(pr.theta), 1) + '°', U.fmt(eq.angulo - U.deg(pr.theta), 1)]);
              filas.push(['Valor X', U.fmt(eq.xValor, 1) + ' mm', U.fmt(pr.indice, 1) + ' mm', U.fmt(eq.xValor - pr.indice, 1)]);
            }
            filas.push(['Espesor', U.fmt(eq.espesor, 1) + ' mm', U.fmt(app.probeta.espesor, 1) + ' mm', U.fmt(eq.espesor - app.probeta.espesor, 1)]);
            comp.innerHTML =
              '<table><tr><th></th><th>Equipo</th><th>Real</th><th>Error</th></tr>' +
              filas.map((f) => '<tr><td>' + f.join('</td><td>') + '</td></tr>').join('') +
              '</table>';
          })
        )
      );
      const comp = ui.el('div', { class: 'comprobacion' });
      rapidos.appendChild(comp);

      const acordeon = ui.el('div', { class: 'acordeon' });
      R.calibraciones
        .lista()
        .sort((a, b) => a.orden - b.orden)
        .forEach((proc) => {
          const cuerpo = ui.el('div', { class: 'cuerpo' });
          cuerpo.appendChild(ui.el('ol', null, proc.pasos.map((p) => ui.el('li', { text: p }))));
          cuerpo.appendChild(
            ui.el(
              'div',
              { class: 'fila' },
              ui.boton('Preparar', () => {
                proc.preparar();
                UT.vistaProbeta.encuadrar();
              }, 'primario')
            )
          );
          proc.crear(cuerpo);
          const det = ui.el('details', null, ui.el('summary', { text: proc.orden + '. ' + proc.titulo }), cuerpo);
          acordeon.appendChild(det);
        });
      cont.appendChild(ui.el('div', { class: 'dos-col' }, acordeon, rapidos));
      ui.refrescarTodo();
    },
  });
})();
