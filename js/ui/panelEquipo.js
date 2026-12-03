/* Mandos del equipo de ultrasonidos (controlador de pantalla) */
(function () {
  'use strict';
  const UT = window.UT,
    ui = UT.ui;
  const app = UT.app;

  UT.panelEquipo = {
    crear(cont) {
      const eq = () => app.estado.equipo;
      const cambiar = (fn, recalc) => (v) => {
        fn(v);
        if (recalc) app.recalcular();
        ui.refrescarTodo();
      };

      // Ganancia
      const valorG = ui.el('div', { class: 'ganancia-valor' });
      ui.registrarRefresco(valorG, () => (valorG.textContent = UT.util.fmt(eq().ganancia, 1) + ' dB'));
      const pasoG = (d) => ui.boton((d > 0 ? '+' : '−') + String(Math.abs(d)).replace('.', ','), () => {
        eq().ganancia = UT.util.clamp(Number((eq().ganancia + d).toFixed(1)), 0, 110);
        ui.refrescarTodo();
      }, 'paso');
      const ganancia = ui.grupo(
        'Ganancia',
        ui.el('div', { class: 'ganancia' }, valorG, ui.el('div', { class: 'pasos' }, [-6, -1, -0.5, 0.5, 1, 6].map(pasoG))),
        ui.el('div', { class: 'nota', text: 'Teclas + / − : ±1 dB' })
      );

      const base = ui.grupo(
        'Base de tiempos',
        ui.numero({ etiqueta: 'Rango', unidad: 'mm', min: 5, max: 2000, paso: 1, decimales: 0, pasos: [-10, 10], get: () => eq().rango, set: cambiar((v) => (eq().rango = v), true) }),
        ui.numero({ etiqueta: 'Retardo de pantalla', unidad: 'mm', min: -50, max: 2000, paso: 1, decimales: 1, pasos: [-5, 5], get: () => eq().retardo, set: cambiar((v) => (eq().retardo = v), true) }),
        ui.numero({ etiqueta: 'Velocidad', unidad: 'm/s', min: 500, max: 9000, paso: 1, decimales: 0, pasos: [-10, 10], get: () => eq().velocidad, set: cambiar((v) => (eq().velocidad = v), true) }),
        ui.numero({ etiqueta: 'Cero del palpador', unidad: 'µs', min: 0, max: 60, paso: 0.01, decimales: 2, pasos: [-0.05, 0.05], get: () => eq().cero, set: cambiar((v) => (eq().cero = v), true) })
      );

      const palp = ui.grupo(
        'Datos de palpador y pieza',
        ui.numero({ etiqueta: 'Ángulo', unidad: '°', min: 0, max: 85, paso: 0.1, decimales: 1, pasos: [-0.5, 0.5], get: () => eq().angulo, set: cambiar((v) => (eq().angulo = v)) }),
        ui.numero({ etiqueta: 'Valor X (frente–salida)', unidad: 'mm', min: 0, max: 60, paso: 0.1, decimales: 1, pasos: [-0.5, 0.5], get: () => eq().xValor, set: cambiar((v) => (eq().xValor = v)) }),
        ui.numero({ etiqueta: 'Espesor de la pieza', unidad: 'mm', min: 1, max: 500, paso: 0.5, decimales: 1, get: () => eq().espesor, set: cambiar((v) => (eq().espesor = v)) })
      );

      const pantalla = ui.grupo(
        'Pantalla',
        ui.seleccion({
          etiqueta: 'Rectificación',
          opciones: [
            { valor: 'completa', texto: 'Onda completa' },
            { valor: 'positiva', texto: 'Semionda +' },
            { valor: 'negativa', texto: 'Semionda −' },
            { valor: 'rf', texto: 'RF (sin rectificar)' },
          ],
          get: () => eq().rectificacion,
          set: cambiar((v) => (eq().rectificacion = v)),
        }),
        ui.numero({ etiqueta: 'Rechazo (supresión)', unidad: '%', min: 0, max: 80, paso: 1, decimales: 0, get: () => eq().rechazo, set: cambiar((v) => (eq().rechazo = v)), ayuda: 'Los procedimientos suelen prohibir la supresión: oculta el césped que confirma el acoplamiento.' }),
        ui.el(
          'div',
          { class: 'fila' },
          ui.casilla({ etiqueta: 'Memoria de picos', get: () => eq().envolvente, set: cambiar((v) => (eq().envolvente = v)) }),
          ui.boton('Borrar', () => UT.pantalla.borrarEnvolvente(), 'peq'),
          ui.casilla({ etiqueta: 'Congelar', get: () => eq().congelar, set: cambiar((v) => (eq().congelar = v)) }),
          ui.casilla({ etiqueta: 'Curva DAC', get: () => app.estado.dac.visible, set: cambiar((v) => (app.estado.dac.visible = v)) })
        )
      );

      const puerta = (clave, nombre) =>
        ui.grupo(
          'Puerta ' + nombre,
          ui.casilla({ etiqueta: 'Activa', get: () => eq()[clave].activa, set: cambiar((v) => (eq()[clave].activa = v)) }),
          ui.numero({ etiqueta: 'Inicio', unidad: 'mm', paso: 0.5, decimales: 1, get: () => eq()[clave].inicio, set: cambiar((v) => (eq()[clave].inicio = v)) }),
          ui.numero({ etiqueta: 'Anchura', unidad: 'mm', min: 0.5, paso: 0.5, decimales: 1, get: () => eq()[clave].ancho, set: cambiar((v) => (eq()[clave].ancho = v)) }),
          ui.numero({ etiqueta: 'Umbral', unidad: '%', min: 1, max: 99, paso: 1, decimales: 0, get: () => eq()[clave].umbral, set: cambiar((v) => (eq()[clave].umbral = v)) })
        );

      cont.appendChild(ui.el('div', { class: 'mandos-rejilla' }, ganancia, base, palp, pantalla, puerta('puertaA', 'A'), puerta('puertaB', 'B')));
      ui.refrescarTodo();
    },
  };
})();
