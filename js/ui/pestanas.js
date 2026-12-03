/* Pestañas del panel inferior. Cada pestaña es un módulo registrado:
   UT.registros.pestanas.registrar({id, titulo, orden, crear(cont)}) */
(function () {
  'use strict';
  const UT = window.UT,
    ui = UT.ui,
    U = UT.util,
    R = UT.registros;
  const app = UT.app;

  /* ================= PALPADOR ================= */
  R.pestanas.registrar({
    id: 'palpador',
    titulo: 'Palpador',
    orden: 1,
    crear(cont) {
      const lista = ui.el('div', { class: 'tarjetas' });
      const grupos = [
        ['normal', 'Incidencia normal'],
        ['TR', 'Doble cristal'],
        ['angular', 'Angulares'],
      ];
      const pintar = () => {
        lista.innerHTML = '';
        grupos.forEach(([tipo, titulo]) => {
          const ps = R.palpadores.lista().filter((p) => p.tipo === tipo);
          if (!ps.length) return;
          lista.appendChild(ui.el('div', { class: 'subtitulo', text: titulo }));
          ps.forEach((p) =>
            lista.appendChild(
              ui.el(
                'button',
                {
                  class: 'tarjeta' + (p.id === app.estado.palpador.id ? ' activa' : ''),
                  on: {
                    click: () => {
                      app.cambiarPalpador(p.id);
                      ui.refrescarTodo();
                    },
                  },
                },
                ui.el('b', { text: p.tipo === 'TR' ? 'TR' : p.angulo + '°' }),
                ui.el('span', { text: p.nombre })
              )
            )
          );
        });
      };
      pintar();
      UT.bus.on('palpador', pintar);

      const info = ui.el('div', { class: 'info' });
      ui.registrarRefresco(info, () => {
        const def = app.palpadorDef,
          pr = app.pr,
          ins = app.estado.vista.instructor;
        const filas = [
          ['Tipo de onda', def.onda === 'T' ? 'Transversal' : 'Longitudinal'],
          ['Frecuencia', def.frecuencia + ' MHz'],
          ['Cristal', def.cristal + ' mm'],
          ['Valor X nominal', U.fmt(def.indice, 1) + ' mm'],
          ['Ángulo nominal (acero)', def.angulo + '°'],
        ];
        if (pr && pr.transmite) {
          filas.push(['λ en el material', U.fmt(pr.lambda, 2) + ' mm']);
          filas.push(['Campo próximo N', U.fmt(pr.N, 1) + ' mm']);
          filas.push(['Divergencia −6 dB / borde', U.fmt(U.deg(pr.g6), 1) + '° / ' + U.fmt(U.deg(pr.g0), 1) + '°']);
          if (ins) {
            filas.push(['REAL · ángulo', U.fmt(U.deg(pr.theta), 1) + '°']);
            filas.push(['REAL · valor X', U.fmt(pr.indice, 1) + ' mm']);
            filas.push(['REAL · cero (2×retardo)', U.fmt(2 * pr.retardo_us, 2) + ' µs']);
            filas.push(['REAL · velocidad', Math.round(pr.c) + ' m/s']);
          }
        } else if (pr) filas.push(['Aviso', pr.motivo]);
        info.innerHTML = filas.map(([a, b]) => '<div><span>' + a + '</span><b>' + b + '</b></div>').join('');
      });

      const pos = ui.numero({
        etiqueta: 'Posición de la marca de salida',
        unidad: 'mm',
        paso: 0.5,
        decimales: 1,
        pasos: [-5, -0.5, 0.5, 5],
        get: () => app.estado.pos.x,
        set: (v) => app.moverPalpador(v),
      });
      const acciones = ui.el(
        'div',
        { class: 'fila' },
        ui.boton('⇄ Girar palpador', () => app.invertirDireccion(), '', 'Tecla D'),
        ui.casilla({
          etiqueta: 'Palpador ideal (sin desviaciones)',
          get: () => app.estado.palpador.ideal,
          set: (v) => {
            app.estado.palpador.ideal = v;
            app.reconstruir();
            ui.refrescarTodo();
          },
        }),
        ui.boton('Nuevo palpador “usado”', () => {
          app.estado.palpador.desv = null;
          app.estado.palpador.ideal = false;
          app.reconstruir();
          ui.refrescarTodo();
          UT.ui.aviso('Desviaciones regeneradas: el ángulo y el punto de salida reales han cambiado', 'info');
        })
      );
      cont.appendChild(
        ui.el(
          'div',
          { class: 'dos-col' },
          ui.el('div', null, lista),
          ui.el(
            'div',
            null,
            ui.grupo('Posición y orientación', pos, acciones, ui.el('div', { class: 'nota', text: 'Arrastra el palpador en la vista. Teclado: ← → (0,5 mm), Mayús + ← → (5 mm), Alt (0,1 mm), D gira el palpador.' })),
            ui.grupo('Características', info)
          )
        )
      );
      ui.refrescarTodo();
    },
  });

  /* ================= DEFECTOS ================= */
  R.pestanas.registrar({
    id: 'defectos',
    titulo: 'Defectos',
    orden: 2,
    crear(cont) {
      const paleta = ui.el('div', { class: 'paleta' });
      R.defectos.lista().forEach((t) => {
        const b = ui.el(
          'button',
          {
            class: 'tipo-defecto',
            title: t.descripcion || '',
            on: {
              click: () => {
                app.colocando = app.colocando === t.id ? null : t.id;
                UT.bus.emit('colocando');
              },
            },
          },
          ui.el('i', { style: { background: t.color } }),
          t.nombre
        );
        b.dataset.tipo = t.id;
        paleta.appendChild(b);
      });
      const marcarPaleta = () =>
        paleta.querySelectorAll('button').forEach((b) => b.classList.toggle('activa', b.dataset.tipo === app.colocando));
      UT.bus.on('colocando', marcarPaleta);

      const lista = ui.el('div', { class: 'lista-defectos' });
      const editor = ui.el('div', { class: 'editor' });

      function pintarLista() {
        lista.innerHTML = '';
        const ds = app.defectos();
        if (!ds.length) lista.appendChild(ui.el('div', { class: 'nota', text: 'Sin defectos en esta probeta. Elige un tipo y haz clic en la probeta.' }));
        ds.forEach((d) => {
          const t = R.defectos.obtener(d.tipo);
          lista.appendChild(
            ui.el(
              'button',
              {
                class: 'item' + (d.uid === app.seleccion ? ' activa' : ''),
                on: {
                  click: () => {
                    app.seleccion = d.uid;
                    UT.bus.emit('seleccion');
                  },
                },
              },
              ui.el('i', { style: { background: t.color } }),
              ui.el('span', { text: t.nombre }),
              ui.el('small', { text: d.p.x !== undefined ? 'x ' + U.fmt(d.p.x, 1) + (d.p.y !== undefined ? ' · y ' + U.fmt(d.p.y, 1) : '') : '' })
            )
          );
        });
      }
      function pintarEditor() {
        editor.innerHTML = '';
        const d = app.defectoSeleccionado();
        if (!d) {
          editor.appendChild(ui.el('div', { class: 'nota', text: 'Selecciona un defecto (en la lista o en la probeta) para editarlo. Se arrastran con el ratón.' }));
          return;
        }
        const t = R.defectos.obtener(d.tipo);
        editor.appendChild(ui.el('div', { class: 'subtitulo', text: t.nombre }));
        if (t.descripcion) editor.appendChild(ui.el('p', { class: 'nota', text: t.descripcion }));
        t.parametros.forEach((p) =>
          editor.appendChild(
            ui.numero({
              etiqueta: p.etiqueta,
              unidad: p.unidad,
              min: p.min,
              max: p.max,
              paso: p.paso,
              decimales: p.paso >= 1 ? 0 : p.paso >= 0.5 ? 1 : 2,
              get: () => d.p[p.clave],
              set: (v) => {
                d.p[p.clave] = v;
                app.recalcular();
                pintarLista();
              },
            })
          )
        );
        const acc = ui.el('div', { class: 'fila' });
        if (d.tipo === 'faltaFusion' && UT.probetas.puntoBisel(app.probeta, { x: d.p.x, y: d.p.y })) {
          acc.appendChild(
            ui.boton('Alinear con el bisel', () => {
              const b = UT.probetas.puntoBisel(app.probeta, { x: d.p.x, y: d.p.y });
              Object.assign(d.p, { x: b.x, y: b.y, inclinacion: b.inclinacion });
              app.recalcular();
              pintarEditor();
              pintarLista();
            })
          );
        }
        acc.appendChild(
          ui.boton('Duplicar', () => {
            const c = { uid: U.uid('d'), tipo: d.tipo, p: U.copia(d.p) };
            if (c.p.x !== undefined) c.p.x += 5;
            app.defectos().push(c);
            app.seleccion = c.uid;
            app.recalcular();
            UT.bus.emit('defectos');
          })
        );
        acc.appendChild(ui.boton('Eliminar', () => app.eliminarDefecto(d.uid), 'peligro'));
        editor.appendChild(acc);
        ui.refrescarTodo();
      }
      UT.bus.on('defectos', () => {
        pintarLista();
        pintarEditor();
      });
      UT.bus.on('seleccion', () => {
        pintarLista();
        pintarEditor();
      });
      UT.bus.on('probeta', () => {
        pintarLista();
        pintarEditor();
      });
      UT.bus.on('defectoEditado', () => ui.refrescarTodo());

      const borrarTodo = ui.boton('Eliminar todos', () => {
        if (!app.defectos().length) return;
        if (!confirm('¿Eliminar todos los defectos de esta probeta?')) return;
        app.defectos().length = 0;
        app.seleccion = null;
        app.recalcular();
        UT.bus.emit('defectos');
      }, 'peligro peq');

      cont.appendChild(
        ui.el(
          'div',
          { class: 'tres-col' },
          ui.el('div', null, ui.el('div', { class: 'subtitulo', text: 'Añadir (clic en la probeta)' }), paleta),
          ui.el('div', null, ui.el('div', { class: 'subtitulo fila-sep', text: 'Defectos en la probeta' }, borrarTodo), lista),
          editor
        )
      );
      pintarLista();
      pintarEditor();
      marcarPaleta();
    },
  });

  /* ================= PROBETA ================= */
  R.pestanas.registrar({
    id: 'probeta',
    titulo: 'Probeta',
    orden: 3,
    crear(cont) {
      const caja = ui.el('div');
      function pintar() {
        caja.innerHTML = '';
        const def = app.probeta.def;
        caja.appendChild(ui.el('div', { class: 'subtitulo', text: def.nombre }));
        if (def.descripcion) caja.appendChild(ui.el('p', { class: 'nota', text: def.descripcion }));
        const params = ui.el('div', { class: 'rejilla-campos' });
        (def.parametros || []).forEach((p) =>
          params.appendChild(
            ui.numero({
              etiqueta: p.etiqueta,
              unidad: p.unidad,
              min: p.min,
              max: p.max,
              paso: p.paso,
              decimales: p.paso >= 1 ? 0 : 1,
              get: () => app.estado.probeta.params[p.clave],
              set: (v) => {
                app.estado.probeta.params[p.clave] = v;
                app.reconstruir();
                app.estado.equipo.espesor = app.probeta.espesor;
                ui.refrescarTodo();
              },
            })
          )
        );
        if (!(def.parametros || []).length) params.appendChild(ui.el('div', { class: 'nota', text: 'Este bloque tiene dimensiones fijas.' }));
        caja.appendChild(params);
        caja.appendChild(
          ui.el(
            'div',
            { class: 'fila' },
            ui.boton('Encuadrar vista', () => UT.vistaProbeta.encuadrar()),
            ui.casilla({ etiqueta: 'Mostrar haz (eje y bordes −6 dB)', get: () => app.estado.vista.haz, set: (v) => (app.estado.vista.haz = v) }),
            ui.casilla({ etiqueta: 'Marcar posición calculada del eco (puerta A)', get: () => app.estado.vista.indicacion, set: (v) => (app.estado.vista.indicacion = v) })
          )
        );
        ui.refrescarTodo();
      }
      UT.bus.on('probeta', pintar);
      pintar();
      cont.appendChild(caja);
    },
  });

  /* ================= AYUDA ================= */
  R.pestanas.registrar({
    id: 'ayuda',
    titulo: 'Ayuda',
    orden: 9,
    crear(cont) {
      cont.appendChild(
        ui.el('div', {
          class: 'ayuda',
          html: `
<div class="dos-col">
<div>
<h3>Manejo</h3>
<ul>
<li><b>Palpador</b>: arrástralo sobre la superficie. ← → lo mueven 0,5 mm (Mayús 5 mm, Alt 0,1 mm); <b>D</b> lo gira. Si no apoya entero sobre la superficie (p. ej. encima del sobreespesor) se pierde el acoplamiento.</li>
<li><b>Vista</b>: rueda = zoom, arrastrar el fondo = desplazar, doble clic = encuadrar.</li>
<li><b>Defectos</b>: pestaña Defectos → elige tipo → clic en la probeta (Mayús para poner varios). Se arrastran y se editan numéricamente.</li>
<li><b>Pantalla</b>: las puertas A y B se arrastran (barra = mover y umbral, extremo derecho = anchura). La cruz roja en la probeta marca dónde estaría el reflector según la calibración actual del equipo: si la calibración es mala, la cruz no coincide con el defecto.</li>
<li><b>Ondas</b>: el frente azul es el impulso emitido (se refleja en las superficies); los círculos naranjas son las ondas que devuelve cada reflector. La línea discontinua de la pantalla avanza a la vez.</li>
<li><b>Modo instructor</b>: muestra los valores reales del palpador (ángulo, punto de salida) para comprobar la calibración.</li>
</ul>
</div>
<div>
<h3>Recordatorio teórico (Tema 4.8.5)</h3>
<ul>
<li>C = f·λ. En acero C<sub>L</sub> ≈ 5920 m/s y C<sub>T</sub> ≈ 3250 m/s.</li>
<li>Ley de Snell: sen α / sen β = C<sub>1</sub>/C<sub>2</sub>. El ángulo nominal de un palpador angular es para acero; en aluminio u otros materiales cambia.</li>
<li>Campo próximo N ≈ D²/(4λ); divergencia sen γ<sub>0</sub> = 1,22 λ/D.</li>
<li>Reflector plano: eco máximo con incidencia perpendicular. Uno de los ángulos de exploración debe ser próximo al del bisel para detectar faltas de fusión.</li>
<li>Efecto esquina: los defectos que llegan a la superficie opuesta dan eco fuerte con 45°; con 70° baja por conversión de modo.</li>
<li>Explorar entre medio salto y salto completo cubre todo el cordón. Profundidad: d = S·cos β (corregida por saltos); distancia proyectada: S·sen β.</li>
<li>El césped en los rebotes confirma el acoplamiento: por eso se prohíbe la supresión.</li>
</ul>
<p class="nota">Modelo didáctico: reproduce las tendencias físicas (ley de la distancia, directividad, esquina, sombra, difracción, ruido de grano) pero no sustituye a un cálculo acústico ni a un equipo real.</p>
</div>
</div>`,
        })
      );
    },
  });
})();
