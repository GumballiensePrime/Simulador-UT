/* Utilidades de interfaz: creación de controles enlazados al estado */
(function () {
  'use strict';
  const UT = window.UT,
    U = UT.util;
  const refrescables = new Set();

  const ui = (UT.ui = {});

  ui.el = function (tag, props, ...hijos) {
    const e = document.createElement(tag);
    const p = props || {};
    if (p.class) e.className = p.class;
    if (p.text !== undefined) e.textContent = p.text;
    if (p.html !== undefined) e.innerHTML = p.html;
    if (p.title) e.title = p.title;
    if (p.attrs) Object.entries(p.attrs).forEach(([k, v]) => e.setAttribute(k, v));
    if (p.on) Object.entries(p.on).forEach(([k, fn]) => e.addEventListener(k, fn));
    if (p.style) Object.assign(e.style, p.style);
    hijos.flat().forEach((h) => {
      if (h === null || h === undefined || h === false) return;
      e.appendChild(typeof h === 'string' ? document.createTextNode(h) : h);
    });
    return e;
  };

  ui.registrarRefresco = function (el, fn) {
    el._refrescar = fn;
    refrescables.add(el);
    return el;
  };
  ui.refrescarTodo = function () {
    refrescables.forEach((el) => {
      if (!el.isConnected) {
        // Se olvida solo si ya estuvo en la página y se ha retirado
        if (el._visto) refrescables.delete(el);
        return;
      }
      el._visto = true;
      try {
        el._refrescar();
      } catch (e) {
        console.error('Error al refrescar control', e);
      }
    });
  };

  // Campo numérico con botones de paso
  ui.numero = function (o) {
    const dec = o.decimales === undefined ? 1 : o.decimales;
    const input = ui.el('input', { attrs: { type: 'number', step: o.paso || 1, inputmode: 'decimal' } });
    if (o.min !== undefined) input.min = o.min;
    if (o.max !== undefined) input.max = o.max;
    const aplicar = (v) => {
      if (!Number.isFinite(v)) return;
      if (o.min !== undefined) v = Math.max(o.min, v);
      if (o.max !== undefined) v = Math.min(o.max, v);
      o.set(Number(v.toFixed(Math.max(dec, 3))));
      input.value = Number(o.get()).toFixed(dec);
    };
    input.addEventListener('change', () => aplicar(parseFloat(input.value)));
    input.addEventListener('keydown', (ev) => ev.stopPropagation());
    const botones = (o.pasos || []).map((p) =>
      ui.el('button', {
        class: 'paso',
        text: (p > 0 ? '+' : '−') + String(Math.abs(p)).replace('.', ','),
        on: { click: () => aplicar(o.get() + p) },
      })
    );
    const caja = ui.el(
      'label',
      { class: 'campo' + (o.clase ? ' ' + o.clase : ''), title: o.ayuda || '' },
      ui.el('span', { class: 'etq', text: o.etiqueta }),
      ui.el('span', { class: 'entrada' }, input, o.unidad ? ui.el('span', { class: 'ud', text: o.unidad }) : null),
      botones.length ? ui.el('span', { class: 'pasos' }, botones) : null
    );
    return ui.registrarRefresco(caja, () => {
      if (document.activeElement !== input) input.value = Number(o.get()).toFixed(dec);
    });
  };

  ui.seleccion = function (o) {
    const sel = ui.el('select');
    const rellenar = () => {
      sel.innerHTML = '';
      (typeof o.opciones === 'function' ? o.opciones() : o.opciones).forEach((op) =>
        sel.appendChild(ui.el('option', { text: op.texto, attrs: { value: op.valor } }))
      );
    };
    rellenar();
    sel.addEventListener('change', () => o.set(sel.value));
    const caja = ui.el('label', { class: 'campo' }, ui.el('span', { class: 'etq', text: o.etiqueta }), sel);
    return ui.registrarRefresco(caja, () => {
      if (document.activeElement !== sel) sel.value = o.get();
    });
  };

  ui.casilla = function (o) {
    const c = ui.el('input', { attrs: { type: 'checkbox' } });
    c.addEventListener('change', () => o.set(c.checked));
    const caja = ui.el('label', { class: 'casilla', title: o.ayuda || '' }, c, ui.el('span', { text: o.etiqueta }));
    return ui.registrarRefresco(caja, () => (c.checked = !!o.get()));
  };

  ui.boton = (texto, fn, clase, titulo) => ui.el('button', { class: clase || '', text: texto, title: titulo || '', on: { click: fn } });

  ui.grupo = (titulo, ...hijos) =>
    ui.el('fieldset', { class: 'grupo' }, titulo ? ui.el('legend', { text: titulo }) : null, ...hijos);

  ui.aviso = function (texto, tipo) {
    const cont = document.getElementById('avisos');
    if (!cont) return;
    const a = ui.el('div', { class: 'aviso ' + (tipo || ''), text: texto });
    cont.appendChild(a);
    setTimeout(() => a.classList.add('fuera'), 3800);
    setTimeout(() => a.remove(), 4400);
  };

  // Formateo con coma decimal
  ui.f = U.fmt;
})();
