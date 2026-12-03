/* Arranque: conecta cabecera, vistas, mandos, pestañas y teclado */
(function () {
  'use strict';
  const UT = window.UT,
    ui = UT.ui,
    R = UT.registros;
  const app = UT.app;
  const $ = (id) => document.getElementById(id);

  function cabecera() {
    const selP = $('selProbeta'),
      selM = $('selMaterial');
    R.probetas.lista().forEach((p) => selP.appendChild(ui.el('option', { text: p.nombre, attrs: { value: p.id } })));
    R.materiales.lista().forEach((m) => selM.appendChild(ui.el('option', { text: m.nombre, attrs: { value: m.id } })));
    selP.addEventListener('change', () => {
      app.cambiarProbeta(selP.value);
      ui.refrescarTodo();
    });
    selM.addEventListener('change', () => {
      app.cambiarMaterial(selM.value);
      ui.refrescarTodo();
      UT.ui.aviso('Material cambiado: el ángulo real y la velocidad cambian. Recalibra o usa “Valores de catálogo”.', 'info');
    });
    ui.registrarRefresco(selP, () => (selP.value = app.estado.probeta.id));
    ui.registrarRefresco(selM, () => (selM.value = app.estado.materialId));

    $('btnGuardar').addEventListener('click', () => app.exportar());
    $('btnCargar').addEventListener('click', () => $('fichero').click());
    $('fichero').addEventListener('change', (ev) => {
      const f = ev.target.files[0];
      if (!f) return;
      f.text().then((t) => {
        app.importar(t);
        ui.refrescarTodo();
      });
      ev.target.value = '';
    });
    $('btnReiniciar').addEventListener('click', () => {
      if (!confirm('¿Volver al escenario de ejemplo? Se perderán los cambios no guardados.')) return;
      app.escenarioEjemplo();
      UT.bus.emit('probeta');
      UT.bus.emit('defectos');
      ui.refrescarTodo();
    });
    const chk = $('chkInstructor');
    chk.addEventListener('change', () => {
      app.estado.vista.instructor = chk.checked;
      ui.refrescarTodo();
    });
    ui.registrarRefresco(chk, () => (chk.checked = !!app.estado.vista.instructor));

    // Herramientas de la vista
    const ondas = $('chkOndas'),
      haz = $('chkHaz'),
      vel = $('rngVel');
    ondas.addEventListener('change', () => (app.estado.vista.ondas = ondas.checked));
    haz.addEventListener('change', () => (app.estado.vista.haz = haz.checked));
    vel.addEventListener('input', () => (app.estado.vista.velOndas = Number(vel.value)));
    ui.registrarRefresco(ondas, () => (ondas.checked = !!app.estado.vista.ondas));
    ui.registrarRefresco(haz, () => (haz.checked = !!app.estado.vista.haz));
    ui.registrarRefresco(vel, () => (vel.value = app.estado.vista.velOndas));
    $('btnGirar').addEventListener('click', () => app.invertirDireccion());
    $('btnEncuadrar').addEventListener('click', () => UT.vistaProbeta.encuadrar());
  }

  function pestanas() {
    const nav = $('pestanas'),
      cont = $('contenidoPestana');
    const lista = R.pestanas.lista().sort((a, b) => a.orden - b.orden);
    const paneles = {};
    lista.forEach((p, i) => {
      const panel = ui.el('div', { class: 'pestana-panel' });
      panel.hidden = i !== 0;
      p.crear(panel);
      cont.appendChild(panel);
      paneles[p.id] = panel;
      const b = ui.el('button', {
        class: i === 0 ? 'activa' : '',
        text: p.titulo,
        on: {
          click: () => {
            nav.querySelectorAll('button').forEach((x) => x.classList.remove('activa'));
            b.classList.add('activa');
            Object.values(paneles).forEach((x) => (x.hidden = true));
            panel.hidden = false;
            ui.refrescarTodo();
          },
        },
      });
      nav.appendChild(b);
    });
    UT.bus.on('colocando', () => {
      if (app.colocando) nav.querySelectorAll('button')[lista.findIndex((p) => p.id === 'defectos')].click();
    });
  }

  function teclado() {
    document.addEventListener('keydown', (ev) => {
      const t = ev.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
      const eq = app.estado.equipo;
      let paso = ev.shiftKey ? 5 : ev.altKey ? 0.1 : 0.5;
      switch (ev.key) {
        case 'ArrowLeft':
          app.moverPalpador(app.estado.pos.x - paso);
          break;
        case 'ArrowRight':
          app.moverPalpador(app.estado.pos.x + paso);
          break;
        case 'd':
        case 'D':
          app.invertirDireccion();
          break;
        case '+':
          eq.ganancia = Math.min(110, eq.ganancia + 1);
          break;
        case '-':
          eq.ganancia = Math.max(0, eq.ganancia - 1);
          break;
        case 'Escape':
          app.colocando = null;
          UT.bus.emit('colocando');
          break;
        case 'Delete':
          if (app.seleccion) app.eliminarDefecto(app.seleccion);
          break;
        default:
          return;
      }
      ev.preventDefault();
      ui.refrescarTodo();
    });
  }

  window.addEventListener('DOMContentLoaded', () => {
    try {
      app.iniciar();
      cabecera();
      UT.panelEquipo.crear($('mandos'));
      pestanas();
      UT.vistaProbeta.iniciar($('cvProbeta'), $('estadoProbeta'));
      UT.pantalla.iniciar($('cvAscan'), $('lecturas'));
      teclado();
      UT.bus.on('calculado', () => ui.refrescarTodo());
      ui.refrescarTodo();
    } catch (e) {
      console.error(e);
      document.body.insertAdjacentHTML('afterbegin', '<div class="error-arranque">Error al iniciar el simulador: ' + e.message + '</div>');
    }
  });
})();
