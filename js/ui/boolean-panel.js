/**
 * @file Construction dialog and live result controls for the geometry browser.
 * @license LGPL-3.0-or-later
 */

import { t } from '../i18n.js';
import { WEBVSP_BOOLEANS } from '../geometry/geometry-booleans.js';

/**
 * Reviews the inputs in evaluation order and applies validated edits atomically.
 */
export class WEBVSP_BOOLEAN_PANEL {

  /**
   * Closes a pending operation without changing the model.
   * @type {() => void}
   */
  close;

  /**
   * Routes an armed field's tree or viewport pick without changing the active component.
   * @type {(id: string) => boolean} True when the Boolean editor handled the click.
   */
  pick;

  /**
   * Binds the model command, result editor and keyboard-accessible dialog.
   * @param {import('../state.js').AppState} state Active project.
   * @param {WEBVSP_BOOLEANS} operations Live construction links.
   * @param {import('./geometry-browser-panel.js').GeometryBrowser} browser Project tree controller.
   * @param {import('../scene/scene.js').Scene} scene Viewport selection and highlights.
   * @param {import('./notifications.js').WEBVSP_NOTIFICATIONS} notifications Shared error display.
   */
  constructor(state, operations, browser, scene, notifications) {
    const el = (name) => document.getElementById('boolean-' + name);
    const dialog = el('dialog');
    const kind = el('kind');
    const tree = document.getElementById('geom-tree');
    const toggle = el('open');
    const target = el('target');
    const tool = el('tool');
    const thickness = el('thickness');
    const reportFailure = (source, operation, reason, name) => {
      if(reason === 'empty' && operation === 'intersect') reason = 'noOverlap';
      if(reason === 'empty' && operation === 'subtract') reason = 'removedAll';
      notifications.add('boolean.failed', 'boolean.' + reason, 'error', {
        source, name, nameKey: name ? undefined : 'boolean.' + operation
      });
    };
    const invalid = (input, reason) => {
      input.setAttribute('aria-invalid', 'true');
      input.dataset.i18nTitle = 'boolean.' + reason;
      input.title = t(input.dataset.i18nTitle);
      input.focus();
      reportFailure(dialog.id, kind.value, reason);
    };
    const clearFailure = () => {
      notifications.dismiss(dialog.id);
      thickness.removeAttribute('aria-invalid');
      delete thickness.dataset.i18nTitle;
      thickness.removeAttribute('title');
      kind.removeAttribute('aria-invalid');
      kind.dataset.i18nTitle = 'boolean.' + kind.value + 'Hint';
      kind.title = t(kind.dataset.i18nTitle);
    };
    const fields = [target, tool];
    let armed = null;
    let editing = null;

    const refresh = () => {
      const id = state.activeGeometryId;
      const recipe = operations.settings(id);
      if(!recipe) {
        el('summary').textContent = '';
        el('summary').removeAttribute('title');
        return;
      }
      const issue = operations.errors.get(id);
      const labels = operations.inputs.get(id).map((input) => browser.getGeometry(input)?.label);
      el('summary').textContent = t('boolean.' + recipe.operation) +
        (recipe.operation === 'thicken' ? ' · ' + recipe.thickness : '');
      el('target-name').value = labels[0];
      el('tool-name').value = labels[1] ?? '';
      el('tool-name').closest('.field').hidden = labels.length < 2;
      el('summary').title = issue ? t('boolean.' + issue) : '';
      el('remove').disabled = operations.owners.has(id);
    };
    const choicesFor = (id) => {
      const roots = browser.getState().root.children;
      const own = operations.inputs.get(id) ?? [];
      const excluded = new Set();
      for(let ancestor = id; ancestor; ancestor = operations.owners.get(ancestor)) {
        excluded.add(ancestor);
      }
      return [...own.map((input) => browser.getGeometry(input)), ...roots]
        .filter((node) => node && node.type !== 'image' && !excluded.has(node.id));
    };
    const arm = (field) => {
      armed = field;
      dialog.toggleAttribute('data-picking', !!field);
      for(const input of fields) {
        input.classList.toggle('active', input === field);
      }
    };
    const highlight = () => {
      const inputs = fields.filter((input) => !input.closest('.field').hidden && input.dataset.id);
      for(const row of tree.querySelectorAll('.tree-item')) {
        const field = inputs.find((input) => input.dataset.id === row.dataset.id);
        if(field) row.dataset.operand = field.dataset.operand;
        else delete row.dataset.operand;
      }
      scene.setOperandHighlights(inputs.map((input) => ({
        id: input.dataset.id, color: getComputedStyle(input).getPropertyValue('--operand-color').trim()
      })), editing);
    };
    const configure = () => {
      const unary = ['cap', 'thicken'].includes(kind.value);
      tool.closest('.field').hidden = unary;
      thickness.disabled = kind.value !== 'thicken';
      thickness.closest('.field').hidden = thickness.disabled;
      for(const input of fields) {
        input.value = browser.getGeometry(input.dataset.id)?.label ?? '';
        input.removeAttribute('aria-invalid');
        if(input.value) delete input.dataset.i18nTitle;
        else input.dataset.i18nTitle = 'boolean.pickHint';
        input.title = input.value || t('boolean.pickHint');
      }
      el('apply').disabled = !target.dataset.id || (!unary && !tool.dataset.id);
      clearFailure();
      highlight();
    };
    const updateTarget = () => {
      thickness.value = state.geometryById.get(target.dataset.id)?.massProps?.shellThickness || '';
    };
    // The viewport stays interactive. Rebind highlights to rebuilt tree rows
    // and cancel if a referenced component no longer belongs to this operation.
    const observer = new MutationObserver(() => {
      if(!dialog.open) return;
      const choices = choicesFor(editing);
      if((editing && !operations.settings(editing)) || fields.some(({ dataset }) =>
        dataset.id && !choices.some((node) => node.id === dataset.id))) {
        this.close();
        return;
      }
      configure();
    });
    const open = (id) => {
      editing = id;
      if(id) notifications.dismiss(id);
      const recipe = operations.settings(id);
      const choices = choicesFor(id);
      const own = operations.inputs.get(id) ?? [];
      const current = choices.find((node) => node.id === state.activeGeometryId);
      target.dataset.id = own[0] ?? current?.id ?? (choices.length === 1 ? choices[0].id : '');
      tool.dataset.id = own[1] ?? '';
      kind.value = recipe?.operation ?? (choices.length === 1 ? 'thicken' : 'subtract');
      thickness.value = recipe?.thickness || state.geometryById.get(target.dataset.id)?.massProps?.shellThickness || '';
      observer.observe(tree, { childList: true });
      dialog.show();
      configure();
      kind.focus({ preventScroll: true });
      toggle.setAttribute('aria-expanded', 'true');
    };
    this.close = () => {
      if(!dialog.open) return;
      notifications.dismiss(dialog.id);
      observer.disconnect();
      arm(null);
      // A closed picker must not retain titles from an earlier model.
      for(const input of fields) {
        delete input.dataset.id;
        input.value = '';
        input.removeAttribute('aria-invalid');
        input.dataset.i18nTitle = 'boolean.pickHint';
        input.title = t(input.dataset.i18nTitle);
      }
      for(const row of tree.querySelectorAll('[data-operand]')) delete row.dataset.operand;
      scene.setOperandHighlights(null);
      dialog.close();
      toggle.setAttribute('aria-expanded', 'false');
    };
    this.pick = (id) => {
      if(!armed || !dialog.open) return false;
      const other = armed === target ? tool : target;
      if(!choicesFor(editing).some((node) => node.id === id) ||
        (other.dataset.id === id && !armed.dataset.id)) {
        invalid(armed, 'inputs');
        return true;
      }
      const previous = target.dataset.id;
      // Picking the opposite field's component reverses a populated pair.
      if(other.dataset.id === id) other.dataset.id = armed.dataset.id;
      armed.dataset.id = id;
      if(previous !== target.dataset.id) updateTarget();
      arm(null);
      configure();
      tree.querySelector('[data-id="' + CSS.escape(id) + '"]')?.scrollIntoView({ block: 'nearest' });
      return true;
    };
    tree.addEventListener('click', (event) => {
      const row = event.target.closest('.tree-item');
      if(row && !event.target.closest('.tree-visibility') && this.pick(row.dataset.id)) {
        event.stopPropagation();
      }
    }, true);
    for(const input of fields) {
      input.addEventListener('click', () => arm(armed === input ? null : input));
      input.addEventListener('keydown', (event) => {
        if(event.key === ' ' || event.key === 'Enter') {
          event.preventDefault();
          input.click();
        }
      });
    }
    kind.addEventListener('change', () => {
      arm(null);
      configure();
    });
    thickness.addEventListener('input', clearFailure);
    toggle.addEventListener('click', () => dialog.open ? this.close() : open(null));
    el('edit').addEventListener('click', () => open(state.activeGeometryId));
    el('close').addEventListener('click', () => this.close());
    el('cancel').addEventListener('click', () => this.close());
    dialog.querySelector('form').addEventListener('submit', (event) => {
      event.preventDefault();
      const ids = tool.closest('.field').hidden ? [target.dataset.id] : [target.dataset.id, tool.dataset.id];
      try {
        browser.setBoolean(ids, {
          operation: kind.value, thickness: thickness.disabled ? 0 : thickness.valueAsNumber,
          suppressed: false
        }, editing);
        this.close();
      } catch(err) {
        const reason = WEBVSP_BOOLEANS.reason(err);
        invalid(reason === 'thickness' ? thickness : kind, reason);
      }
    });
    el('remove').addEventListener('click', () => {
      notifications.dismiss(state.activeGeometryId);
      browser.removeGeometry(state.activeGeometryId);
    });
    document.addEventListener('webvsp:boolean-select', refresh);
    document.addEventListener('webvsp:boolean-status', ({ detail: id }) => {
      refresh();
      const reason = operations.errors.get(id);
      if(!reason) {
        notifications.dismiss(id);
        return;
      }
      // A failed input also invalidates every enclosing operation. Report
      // only the operation that can be fixed, once per change of diagnosis.
      if(operations.inputs.get(id).some((child) => operations.errors.has(child))) return;
      reportFailure(id, operations.settings(id).operation, reason, browser.getGeometry(id)?.label);
    });
    window.addEventListener('webvsp:language-change', () => {
      refresh();
      if(dialog.open) configure();
    });
  }
}
