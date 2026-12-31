/**
 * @file Center-of-gravity inspector for the viewport toolbar.
 * @license LGPL-3.0-or-later
 */

import { t } from '../i18n.js';
import { WEBVSP_MASS_PANEL } from './mass-panel.js';
import { WEBVSP_MASS_CSV } from '../geometry/mass-csv.js';
import { downloadBlob } from './io-panel.js';
import { getGeometryNodes } from './geometry-browser-panel.js';

/**
 * @typedef {object} CogResult
 * @property {string} [label] Component name, omitted for combined results.
 * @property {number} mass Mass in project units.
 * @property {boolean} complete Whether all physical inputs are available.
 * @property {number[] | null} centerOfMass World XYZ in model length units when mass is positive.
 * @property {string} [construction] Resolved component construction.
 * @property {{size: number[]}} bounds Mesh extents in model length units.
 */

/**
 * Keeps the transient analysis selection independent of the saved geometry tree.
 */
export class WEBVSP_COG_PANEL {

  /**
   * Modeless editor for model and component mass properties.
   * @type {HTMLDialogElement}
   */
  panel = document.getElementById('cog-panel');

  /**
   * Toolbar toggle.
   * @type {HTMLButtonElement}
   */
  toggle = document.getElementById('cog-toggle');

  /**
   * Model, selected, or individual analysis.
   * @type {HTMLSelectElement}
   */
  scope = document.getElementById('cog-scope');

  /**
   * Individual component to isolate. Null shows a separate center for each part.
   * @type {string | null}
   */
  individualId = null;

  /**
   * Shared model and viewport picker for individual and combined centers.
   * @type {HTMLInputElement}
   */
  selection = document.getElementById('cog-selection');

  /**
   * Numeric readouts or an empty-state message.
   * @type {HTMLElement}
   */
  results = document.getElementById('cog-results');

  /**
   * Owning application.
   * @type {import('../win-app.js').WEBVSP_APP}
   */
  app;

  /**
   * Shared scene and analysis engine.
   * @type {import('../scene/scene.js').Scene}
   */
  scene;

  /**
   * Indicates when viewport and tree picks belong to the mass inspector.
   * @type {boolean}
   */
  picking = false;

  /**
   * Picked IDs, or null to follow the editor selection.
   * @type {Set<string> | null}
   */
  pickedIds = null;

  /**
   * Components in the current scope, including hidden ones.
   * @type {object[]}
   */
  rows = [];

  /**
   * Binds the controls for the live mass inspector.
   * @param {import('../win-app.js').WEBVSP_APP} app Owning application.
   * @param {import('../scene/scene.js').Scene} scene Viewport scene.
   */
  constructor(app, scene) {
    this.app = app;
    this.scene = scene;
    this.toggle.addEventListener('click', () => this.setOpen(!this.panel.open));
    document.getElementById('cog-close').addEventListener('click', () => this.setOpen(false));
    document.getElementById('cog-export').addEventListener('click', () => this.exportReport());
    document.getElementById('cog-apply').addEventListener('click', () => {
      const thickness = Number(document.getElementById('cog-thickness').value);
      if(!(thickness > 0)) return;
      app.history.commitNow();
      for(const row of this.rows) {
        if(row.construction === 'shell') {
          const props = app.state.geometryById.get(row.id).massProps;
          Object.assign(props, { shellThickness: thickness, taperAxis: 'none', usePreset: false });
          app.geometry.refreshMass(row.id);
        }
      }
      app.history.commitNow();
    });
    this.scope.addEventListener('change', () => {
      this.setPicking(false);
      this.refresh();
    });
    this.selection.addEventListener('click', () => this.setPicking(!this.picking));
    this.selection.addEventListener('keydown', (event) => {
      if(event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        this.selection.click();
      }
    });
    this.panel.addEventListener('pointerdown', (event) => {
      if(!event.target.closest('.field:has(#cog-selection)')) this.setPicking(false);
    });
    document.getElementById('geom-tree').addEventListener('click', (event) => {
      const row = event.target.closest('.tree-item');
      if(row && !event.target.closest('.tree-visibility') && this.pick(row.dataset.id)) {
        event.stopPropagation();
      }
    }, true);
    window.addEventListener('webvsp:language-change', () => {
      if(this.panel.open) {
        this.refresh();
      }
    });
  }

  /**
   * Opens the component editor for the missing design or mass input.
   * @param {string} id Geometry identifier.
   * @param {string} [tab='mass'] Component editor tab.
   * @returns {void}
   */
  edit(id, tab = 'mass') {
    this.app.commands.selectGeometry(id);
    this.app.edit_panel.layoutUi.tabController.activateTab(tab);
  }

  /**
   * Routes tree and viewport clicks to the current scope while the field is active.
   * @param {boolean} active Capture tree and viewport component picks.
   * @returns {void}
   */
  setPicking(active) {
    if(this.picking === active) return;
    this.picking = active;
    this.panel.toggleAttribute('data-picking', active);
    this.selection.classList.toggle('active', active);
    this.highlight();
  }

  /**
   * Updates temporary highlights without changing model visibility or selection.
   * @returns {void}
   */
  highlight() {
    // The unfiltered individual report includes every part but has no active pick.
    const individual = this.scope.value === 'individual';
    const ids = new Set(this.picking && (!individual || this.individualId) ? this.rows.map((row) => row.id) : []);
    for(const row of document.querySelectorAll('#geom-tree .tree-item')) {
      if(ids.has(row.dataset.id)) row.dataset.operand = 'selection';
      else if(row.dataset.operand === 'selection') delete row.dataset.operand;
    }
    if(document.getElementById('boolean-dialog').open) return;
    const color = getComputedStyle(this.selection).getPropertyValue('--operand-color').trim();
    this.scene.setOperandHighlights(this.picking ? [...ids].map((id) => ({ id, color })) : null);
  }

  /**
   * Toggles one physical component, including a hidden one picked in the tree.
   * @param {string} id Picked geometry ID.
   * @returns {boolean} Whether the inspector consumed this pick.
   */
  pick(id) {
    if(!this.picking || !this.panel.open) return false;
    const entry = this.app.state.geometryById.get(id);
    if(!entry || entry.type === 'image' || this.app.geometry.booleans.owners.has(id)) return true;
    if(this.scope.value === 'individual') {
      this.individualId = this.individualId === id ? null : id;
      this.setPicking(false);
    } else {
      this.pickedIds ??= new Set(this.rows.map((row) => row.id));
      if(!this.pickedIds.delete(id)) this.pickedIds.add(id);
    }
    this.refresh();
    return true;
  }

  /**
   * Asks for the filename before download in browsers without a native save picker.
   * @param {string} suggestedName Initial filename.
   * @returns {Promise<string|null>} CSV or JSON destination, or null after cancel.
   */
  static downloadName(suggestedName) {
    const dialog = document.getElementById('mass-save');
    const input = document.getElementById('mass-filename');
    const form = dialog.querySelector('form');
    form.querySelector('[data-help="mass-save-cancel"]').onclick = () => dialog.close();
    input.value = suggestedName;
    input.removeAttribute('aria-invalid');
    input.oninput = () => input.removeAttribute('aria-invalid');
    form.onsubmit = (event) => {
      const name = input.value.trim();
      if(!name || /[\\/]/.test(name) || (name.includes('.') && !/^.+\.(csv|json)$/i.test(name))) {
        event.preventDefault();
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        return;
      }
      input.value = name.includes('.') ? name : name + '.csv';
    };
    dialog.returnValue = '';
    dialog.showModal();
    input.setSelectionRange(0, suggestedName.lastIndexOf('.'));
    return new Promise((resolve) => {
      dialog.addEventListener('close', () => resolve(dialog.returnValue === 'save' ? input.value : null), { once: true });
    });
  }

  /**
   * Exports the displayed scope at model scale, including any hidden components.
   * @returns {Promise<void>}
   */
  async exportReport() {
    if(!this.rows.length) return;
    const subset = this.scope.value === 'selected' || (this.scope.value === 'individual' && !!this.individualId);
    const suggestedName = subset ? 'selection.csv' : 'model.csv';
    try {
      const report = this.app.commands.analyzeMassProperties({
        scale: 1, includeHidden: true, componentIds: subset ? this.rows.map((row) => row.id) : null
      });
      if(this.app.bridge.file) {
        const result = await this.app.bridge.file.exportMass(report);
        if(result?.error) throw new Error(result.error);
        return;
      }
      if(window.showSaveFilePicker) {
        const handle = await window.showSaveFilePicker({
          suggestedName, excludeAcceptAllOption: true,
          types: [
            { description: 'CSV', accept: { 'text/csv': ['.csv'] } },
            { description: 'JSON', accept: { 'application/json': ['.json'] } }
          ]
        });
        const data = WEBVSP_MASS_CSV.serialize(report, handle.name);
        const stream = await handle.createWritable();
        await stream.write(data);
        await stream.close();
      } else {
        const name = await WEBVSP_COG_PANEL.downloadName(suggestedName);
        if(name) downloadBlob(WEBVSP_MASS_CSV.serialize(report, name), name,
          /\.json$/i.test(name) ? 'application/json' : 'text/csv;charset=utf-8');
      }
    } catch(error) {
      if(error.name === 'AbortError') return;
      console.warn('Mass export failed', error);
      this.app.ui.notifications.add('mass.title', 'mass.failed', 'error');
    }
  }

  /**
   * Starts live updates or releases all transient markers.
   * @param {boolean} open Whether to display the inspector.
   * @returns {void}
   */
  setOpen(open) {
    if(open === this.panel.open) return;
    this.toggle.setAttribute('aria-pressed', String(open));
    const cog = this.scene.modules.cog;
    if(open) {
      this.panel.show();
      cog.onChange = () => this.refresh();
      this.refresh();
    } else {
      this.setPicking(false);
      cog.onChange = null;
      cog.setCenters([]);
      this.pickedIds = null;
      this.rows = [];
      this.individualId = null;
      this.results.replaceChildren();
      this.results.removeAttribute('title');
      document.getElementById('cog-tensors').replaceChildren();
      this.panel.close();
    }
  }

  /**
   * Computes in model units, independent of export scale and drawing visibility.
   * An empty selection must not fall back to the analysis engine's whole-model default.
   * @returns {void}
   */
  refresh() {
    const nodes = getGeometryNodes().filter((node) => node.type !== 'image' && !this.app.geometry.booleans.owners.has(node.id));
    const individual = this.scope.value === 'individual';
    const selection = this.scope.value === 'selected';
    const ids = new Set(nodes.map((node) => node.id));
    if(!ids.has(this.individualId)) this.individualId = null;
    if(this.pickedIds) {
      for(const id of this.pickedIds) {
        if(!ids.has(id)) this.pickedIds.delete(id);
      }
    }
    const selected = nodes.filter(({ id }) => {
      if(selection) return this.pickedIds ? this.pickedIds.has(id) : id === this.app.state.activeGeometryId;
      return !individual || !this.individualId || id === this.individualId;
    });
    this.selection.closest('.field').hidden = !(individual || selection) || !nodes.length;
    this.selection.labels[0].textContent = t(individual ? 'solver.component' : 'mass.components');
    this.selection.placeholder = t(individual ? 'cog.all' : 'mass.pick');
    const names = selection || (individual && this.individualId)
      ? selected.map((node) => node.visible ? node.label : node.label + ' (' + t('cog.hidden') + ')').join(', ') : '';
    this.selection.value = names;
    this.selection.title = (names ? names + '\n' : '') + t(individual ? 'mass.pickOneHint' : 'mass.pickHint');
    const cog = this.scene.modules.cog;
    this.rows = [];
    const tensors = document.getElementById('cog-tensors');
    this.results.replaceChildren();
    this.results.removeAttribute('title');
    tensors.replaceChildren();
    document.getElementById('cog-export').disabled = !selected.length;
    document.getElementById('cog-bulk').hidden = true;
    const inertia = document.getElementById('cog-inertia');
    inertia.hidden = true;
    if(!selected.length) {
      if(this.picking) this.highlight();
      this.results.title = t(nodes.length ? 'cog.choose' : 'cog.empty');
      cog.setCenters([]);
      return;
    }
    const components = selected.map(({ id, type, label }) => ({
      id, type, label, entry: this.app.state.geometryById.get(id)
    }));
    try {
      const report = this.scene.analyzeMassProperties({ components, includeHidden: true, project: this.app.state.massSettings });
      this.rows = report.components;
      if(this.picking) this.highlight();
      document.getElementById('cog-bulk').hidden = !selection || !this.rows.some((row) => row.construction === 'shell');
      const results = individual ? report.components : [report.total];
      const centers = [];
      for(const result of results) {
        const valid = result.mass > 0 && Number.isFinite(result.mass) && result.centerOfMass.every(Number.isFinite);
        if(valid) {
          centers.push(result.centerOfMass);
          tensors.append(WEBVSP_MASS_PANEL.tensor(result, false));
        }
        if(valid || result.complete) this.showResult(result, valid);
      }
      for(const row of this.rows.filter((item) => !item.complete)) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'geom-button';
        button.dataset.help = 'mass-issue';
        button.textContent = row.label;
        button.title = row.issues.map((issue) => t('mass.issue.' + issue)).join(' ');
        const design = row.issues.some((issue) => ['wall', 'thickness', 'closure', 'taper', 'normals'].includes(issue));
        button.addEventListener('click', () => this.edit(row.id, design ? 'design' : 'mass'));
        this.results.append(button);
      }
      inertia.hidden = !centers.length;
      cog.setCenters(centers);
    } catch(error) {
      console.warn('CoG analysis failed', error);
      this.results.textContent = '—';
      this.results.title = t('cog.unavailable');
      cog.setCenters([]);
    }
  }

  /**
   * Displays mass and world coordinates with extra precision available on hover.
   * @param {CogResult} result Component or combined measurement.
   * @param {boolean} valid Whether a finite center exists at positive mass.
   * @returns {void}
   */
  showResult(result, valid) {
    const row = document.createElement('div');
    row.className = 'cog-result';
    if(result.label) {
      const name = document.createElement('strong');
      name.textContent = result.label;
      row.append(name);
    }
    if(valid) {
      row.append(WEBVSP_MASS_PANEL.reading(t('field.mass'), result.mass, 0, !result.complete),
        ...WEBVSP_MASS_PANEL.coordinates(result));
    } else {
      row.append(result.construction === 'excluded' ? t('mass.excluded') : '0');
      row.title = t('cog.noMass');
    }
    this.results.append(row);
  }
}
