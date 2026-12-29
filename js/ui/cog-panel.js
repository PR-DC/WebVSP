/**
 * @file Center-of-gravity inspector for the viewport toolbar.
 * @license LGPL-3.0-or-later
 */

import { t } from '../i18n.js';
import { WEBVSP_MASS_PANEL } from './mass-panel.js';
import { WEBVSP_MASS_CSV } from '../geometry/mass-csv.js';
import { downloadBlob } from './io-panel.js';
import { addExternalGeometry, getGeometryNodes } from './geometry-browser-panel.js';

/**
 * @typedef {object} CogResult
 * @property {string} [label] Component name, omitted for combined results.
 * @property {number} mass Mass in project units.
 * @property {number[] | null} centerOfMass World XYZ in model length units when mass is positive.
 * @property {string} [construction] Resolved component construction.
 * @property {{size: number[]}} bounds Mesh extents in model length units.
 */

/**
 * Keeps the transient analysis selection independent of the saved geometry tree.
 */
export class WEBVSP_COG_PANEL {

  /**
   * Floating inspector above the navigation controls.
   * @type {HTMLElement}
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
   * Empty value shows all individual centers.
   * @type {HTMLSelectElement}
   */
  component = document.getElementById('cog-component');

  /**
   * Component checklist for a combined center.
   * @type {HTMLElement}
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
   * Last editor selection.
   * @type {string | null}
   */
  activeId = null;

  /**
   * Checked IDs, or null to follow the editor selection.
   * @type {Set<string> | null}
   */
  checked = null;

  /**
   * Components in the current scope, including hidden ones.
   * @type {object[]}
   */
  rows = [];

  /**
   * Binds the inspector and reserves space below an open component editor.
   * @param {import('../win-app.js').WEBVSP_APP} app Owning application.
   * @param {import('../scene/scene.js').Scene} scene Viewport scene.
   */
  constructor(app, scene) {
    this.app = app;
    this.scene = scene;
    this.toggle.addEventListener('click', () => this.setOpen(this.panel.classList.contains('hidden')));
    document.getElementById('cog-close').addEventListener('click', () => this.setOpen(false));
    document.getElementById('cog-export').addEventListener('click', () => this.exportCsv(false));
    document.getElementById('cog-export-selection').addEventListener('click', () => this.exportCsv(true));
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
    document.getElementById('cog-load').addEventListener('click', () => {
      const node = addExternalGeometry(t('mass.specified'));
      if(!node) return;
      app.geometry.setExternalGeometry(node.id, { format: 'stl', fileName: null, positions: [], indices: [] });
      app.commands.setComponentMassSettings(node.id, { construction: 'specified' });
      this.edit(node.id);
      app.history.commitNow();
    });
    this.scope.addEventListener('change', () => this.refresh());
    this.component.addEventListener('change', () => this.refresh());
    this.selection.addEventListener('change', () => {
      this.checked = new Set([...this.selection.querySelectorAll('input:checked')].map((input) => input.value));
      this.refresh();
    });
    window.addEventListener('webvsp:language-change', () => {
      if(!this.panel.classList.contains('hidden')) {
        this.refresh();
      }
    });
    new ResizeObserver(() => {
      this.panel.parentElement.style.setProperty('--cog-height', this.panel.offsetHeight + 'px');
    }).observe(this.panel);
  }

  /**
   * Opens the component's Mass tab from an unresolved row.
   * @param {string} id Geometry identifier.
   * @returns {void}
   */
  edit(id) {
    this.app.commands.selectGeometry(id);
    this.app.edit_panel.layoutUi.tabController.activateTab('mass');
  }

  /**
   * Recalculates the requested scope in project units at save time.
   * @param {boolean} selection Use only the checked components.
   * @returns {Promise<void>}
   */
  async exportCsv(selection) {
    if(selection && !this.rows.length) return;
    try {
      const report = this.app.commands.analyzeMassProperties({
        scale: 1, includeHidden: true, componentIds: selection ? this.rows.map((row) => row.id) : null
      });
      const text = WEBVSP_MASS_CSV.format(report, document.getElementById('cog-comma').checked);
      if(this.app.bridge.file) {
        const result = await this.app.bridge.file.exportCsv(new TextEncoder().encode(text).buffer);
        if(result?.error) throw new Error(result.error);
      } else {
        downloadBlob(text, selection ? 'selection.csv' : 'model.csv', 'text/csv;charset=utf-8');
      }
    } catch(error) {
      console.warn('Mass CSV export failed', error);
      document.getElementById('cog-issues').textContent = t('mass.failed');
    }
  }

  /**
   * Starts live updates or releases all transient markers.
   * @param {boolean} open Whether to display the inspector.
   * @returns {void}
   */
  setOpen(open) {
    this.toggle.setAttribute('aria-pressed', String(open));
    this.panel.classList.toggle('hidden', !open);
    const cog = this.scene.modules.cog;
    if(open) {
      this.activeId = this.app.state.activeGeometryId;
      cog.onChange = () => this.refresh();
      this.refresh();
    } else {
      cog.onChange = null;
      cog.setCenters([]);
      this.checked = null;
      this.rows = [];
      this.component.value = '';
      this.toggle.focus();
    }
  }

  /**
   * Updates choices after component or language changes without stealing focus on edits.
   * @param {import('./geometry-browser-panel.js').GeometryNode[]} nodes Current components.
   * @returns {void}
   */
  syncChoices(nodes) {
    const activeId = this.app.state.activeGeometryId;
    const individual = this.scope.value === 'individual';
    this.component.hidden = !individual || !nodes.length;
    this.selection.hidden = this.scope.value !== 'selected' || !nodes.length;
    const labels = nodes.map((node) => node.visible ? node.label : node.label + ' (' + t('cog.hidden') + ')');
    const options = this.component.options;
    if(options.length !== nodes.length + 1 || nodes.some(({ id }, i) =>
      options[i + 1].value !== id || options[i + 1].text !== labels[i])) {
      const current = this.component.value;
      this.component.replaceChildren(options[0]);
      this.selection.replaceChildren();
      nodes.forEach(({ id }, index) => {
        this.component.add(new Option(labels[index], id));
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.value = id;
        const label = document.createElement('label');
        label.append(input, labels[index]);
        this.selection.append(label);
      });
      this.component.value = nodes.some(({ id }) => id === current) ? current : '';
      if(this.checked) {
        this.checked = new Set(nodes.filter(({ id }) => this.checked.has(id)).map(({ id }) => id));
      }
    }
    if(individual && this.activeId !== activeId) {
      this.component.value = activeId ?? '';
    }
    this.activeId = activeId;
    for(const input of this.selection.querySelectorAll('input')) {
      input.checked = this.checked ? this.checked.has(input.value) : input.value === activeId;
    }
  }

  /**
   * Computes in model units, independent of export scale and drawing visibility.
   * An empty checklist must not fall back to the analysis engine's whole-model default.
   * @returns {void}
   */
  refresh() {
    const nodes = getGeometryNodes().filter((node) => node.type !== 'image');
    this.syncChoices(nodes);
    const individual = this.scope.value === 'individual';
    const selected = nodes.filter(({ id }) => {
      if(this.scope.value === 'selected') {
        return this.checked ? this.checked.has(id) : id === this.activeId;
      }
      return !individual || !this.component.value || id === this.component.value;
    });
    const cog = this.scene.modules.cog;
    this.rows = [];
    const issues = document.getElementById('cog-issues');
    const tensors = document.getElementById('cog-tensors');
    issues.replaceChildren();
    tensors.replaceChildren();
    const selection = this.scope.value === 'selected';
    document.getElementById('cog-export').disabled = !nodes.length;
    document.getElementById('cog-export-selection').hidden = !selection || !selected.length;
    document.getElementById('cog-bulk').hidden = true;
    document.getElementById('cog-inertia').hidden = !selected.length;
    if(!selected.length) {
      this.results.textContent = t(nodes.length ? 'cog.choose' : 'cog.empty');
      cog.setCenters([]);
      return;
    }
    const components = selected.map(({ id, type, label }) => ({
      id, type, label, entry: this.app.state.geometryById.get(id)
    }));
    try {
      const report = this.scene.analyzeMassProperties({ components, includeHidden: true, project: this.app.state.massSettings });
      this.rows = report.components;
      document.getElementById('cog-bulk').hidden = !selection || !this.rows.some((row) => row.construction === 'shell');
      if(!report.total.complete) {
        issues.append(t('mass.partial') + ' (' + report.total.unresolved.length + ')');
        for(const row of this.rows.filter((row) => !row.complete)) {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = row.label + ' · ' + row.issues.map((issue) => t('mass.issue.' + issue)).join(' ');
          button.addEventListener('click', () => this.edit(row.id));
          issues.append(button);
        }
      }
      const results = individual ? report.components : [report.total];
      const centers = [];
      this.results.replaceChildren();
      for(const result of results) {
        const valid = result.mass > 0 && Number.isFinite(result.mass) && result.centerOfMass.every(Number.isFinite);
        if(valid) {
          centers.push(result.centerOfMass);
        }
        this.showResult(result, valid);
        tensors.append(WEBVSP_MASS_PANEL.tensor(result, this.app.state.massSettings));
      }
      cog.setCenters(centers);
    } catch(error) {
      console.warn('CoG analysis failed', error);
      this.results.textContent = t('cog.unavailable');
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
      const values = document.createElement('div');
      values.className = 'cog-values';
      const numbers = [result.mass, ...result.centerOfMass];
      // Float32 mesh coordinates leave small residuals on symmetry planes.
      // Scale the display tolerance with the mesh so tiny models retain detail.
      const tolerance = Math.max(...result.bounds.size) * 1e-8;
      const { massUnit, lengthUnit } = this.app.state.massSettings;
      const mass = massUnit && massUnit !== 'model' ? ' (' + massUnit + ')' : '';
      const length = lengthUnit && lengthUnit !== 'model' ? ' (' + lengthUnit + ')' : '';
      [t('field.mass') + mass, 'X' + length, 'Y' + length, 'Z' + length].forEach((label, index) => {
        const cell = document.createElement('span');
        const output = document.createElement('output');
        const value = numbers[index];
        output.value = index > 0 && Math.abs(value) < tolerance ? '0' : String(Number(value.toPrecision(7)));
        output.title = String(numbers[index]);
        cell.append(label, output);
        values.append(cell);
      });
      row.append(values);
    } else {
      row.append(t(result.construction === 'excluded' ? 'mass.excluded' : 'cog.noMass'));
    }
    this.results.append(row);
  }
}
