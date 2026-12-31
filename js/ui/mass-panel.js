/**
 * @file Component construction, physical inputs and shared inertia readouts.
 * @license LGPL-3.0-or-later
 */

import { bindNumberInputCommit, bindRangePair, setRangePairValue } from '../helpers.js';
import { emitHistoryCommit, emitHistorySchedule } from '../history.js';
import { t } from '../i18n.js';

const inputs = {
  source: 'massSource', assigned: 'assignedMass', area: 'massArea', density: 'density', priority: 'priority'
};
const projectInputs = {
  'project-thickness': 'shellThickness', 'project-density': 'density', material: 'material'
};
const pairs = {
  point: 'pointMass', 'cg-x': 'cgX', 'cg-y': 'cgY', 'cg-z': 'cgZ',
  ixx: 'ixx', iyy: 'iyy', izz: 'izz', ixy: 'ixy', ixz: 'ixz', iyz: 'iyz'
};

/**
 * Owns the Mass tab and formats shared model-axis measurements.
 */
export class WEBVSP_MASS_PANEL {

  /**
   * Project and active component.
   * @type {import('../state.js').WEBVSP_APP_STATE}
   */
  state;

  /**
   * Model access and cached analysis.
   * @type {import('../geometry/geometry.js').Geometry}
   */
  geometry;

  /**
   * Binds component settings, optional project defaults and station edits.
   * @param {import('../state.js').WEBVSP_APP_STATE} state Editor state.
   * @param {import('../geometry/geometry.js').Geometry} geometry Shared geometry service.
   */
  constructor(state, geometry) {
    this.state = state;
    this.geometry = geometry;
    document.addEventListener('webvsp:mass-change', ({ detail }) => this.render(detail));
    window.addEventListener('webvsp:language-change', () => this.refresh());
    for(const group of [inputs, projectInputs]) {
      for(const [id, key] of Object.entries(group)) {
        const field = document.getElementById('mass-' + id);
        const update = (value) => {
          if(group === projectInputs) {
            state.massSettings[key] = value;
            for(const nodeId of state.geometryById.keys()) {
              geometry.refreshMass(nodeId);
            }
          } else {
            this.change(key, value);
          }
          emitHistorySchedule();
        };
        if(field.type === 'number') {
          bindNumberInputCommit(field, (number) => update(Math.max(0, number)));
        } else {
          field.addEventListener(field.type === 'text' ? 'input' : 'change', () =>
            update(field.type === 'checkbox' ? field.checked : field.value));
        }
      }
    }
    bindNumberInputCommit(document.getElementById('boolean-density'), (number) => {
      const id = state.activeGeometryId;
      if(!geometry.booleans.settings(id)) return;
      geometry.booleans.setDensity(id, Math.max(0, number));
      this.refresh();
      emitHistoryCommit();
    });
    for(const [id, key] of Object.entries(pairs)) {
      const field = document.getElementById('mass-' + id);
      bindRangePair('mass-' + id + '-range', field.id, (number) => {
        this.change(key, field.min === '0' ? Math.max(0, number) : number);
      });
    }
  }

  /**
   * Edits exactly one input, preserving inactive values for mode switches.
   * @param {string} key Saved field.
   * @param {string|number|boolean} value New input in local units.
   * @returns {void}
   */
  change(key, value) {
    const entry = this.state.geometryById.get(this.state.activeGeometryId);
    if(!entry) return;
    const props = { ...entry.massProps };
    if(key === 'massSource') {
      if(value === 'specified' || value === 'excluded') {
        props.construction = value;
      } else {
        props.construction = 'auto';
        props.massSource = value === 'human' ? 'density' : value;
        if(entry.human?.anthropometric) {
          entry.human.anthropometric.autoDensity = value === 'human';
          document.getElementById('anthro-auto-density').checked = value === 'human';
        }
      }
    } else {
      props[key] = value;
    }
    entry.massProps = this.geometry.normalizeMassProps(props);
    this.refresh();
  }

  /**
   * Synchronizes measurements after selection, edits and project restoration.
   * @returns {void}
   */
  refresh() {
    if(this.state.activeGeometryId) {
      this.geometry.refreshMass(this.state.activeGeometryId);
    } else {
      document.getElementById('mass-tensor').replaceChildren();
      document.getElementById('mass-output').removeAttribute('title');
    }
  }

  /**
   * Creates the same label and read-only value row for component and model results.
   * @param {string} caption Localized field name.
   * @param {number|null} value Full precision value, or null if no center exists.
   * @param {number} [tolerance=0] Display smaller residuals as zero without changing the report.
   * @param {boolean} [partial=false] Mark an incomplete subtotal.
   * @param {string} [topic] Help topic for the calculated property.
   * @returns {HTMLLabelElement} Labeled output with full precision on hover.
   */
  static reading(caption, value, tolerance = 0, partial = false, topic = 'mass-total') {
    const label = document.createElement('label');
    label.className = 'field';
    const output = document.createElement('output');
    output.className = 'field-output';
    output.dataset.help = topic;
    output.value = Number.isFinite(value) ? Math.abs(value) < tolerance ? '0' : String(Number(value.toPrecision(9))) : '—';
    output.title = String(value ?? '');
    if(partial) {
      output.value += ' *';
      output.title = t('mass.partial') + ' · ' + output.title;
    }
    label.append(caption, output);
    return label;
  }

  /**
   * Displays the center in model axes. Mesh coordinates have Float32 precision.
   * @param {object} row Component or combined analysis.
   * @returns {HTMLLabelElement[]} Coordinate fields in X, Y, Z order.
   */
  static coordinates(row) {
    const tolerance = Math.max(...row.bounds.size) * 1e-8;
    return ['X', 'Y', 'Z'].map((axis, i) => WEBVSP_MASS_PANEL.reading(
      t('field.cg' + axis), row.centerOfMass?.[i], tolerance, !row.complete && row.mass > 0, 'mass-center'));
  }

  /**
   * Formats inertia about the row's center in model X, Y, Z axes.
   * @param {object} row Component or combined report.
   * @param {boolean} [component=true] Include the center and section heading in the Mass tab.
   * @returns {HTMLElement} Result fields with full precision available on hover.
   */
  static tensor(row, component = true) {
    const element = document.createElement('div');
    const { reading, coordinates } = WEBVSP_MASS_PANEL;
    const heading = (title) => {
      const section = document.createElement('div');
      section.className = 'panel-title';
      section.textContent = title;
      element.append(section);
    };
    if(component) {
      element.append(...coordinates(row));
      heading(t('mass.inertia'));
    } else if(row.label) {
      const name = document.createElement('strong');
      name.textContent = row.label;
      element.append(name);
    }
    const tensor = row.inertiaAtCenterOfMass;
    // Round numerical noise from symmetric surfaces only in the displayed products.
    const tolerance = Math.max(tensor.ixx, tensor.iyy, tensor.izz) * 1e-10;
    for(const key of ['ixx', 'iyy', 'izz', 'ixy', 'ixz', 'iyz']) {
      const diagonal = key[1] === key[2];
      element.append(reading(t('field.' + key), tensor[key], diagonal ? 0 : tolerance, false, diagonal ? 'moment' : 'product'));
    }
    heading(t('mass.radii'));
    for(const [i, key] of ['kx', 'ky', 'kz'].entries()) {
      element.append(reading(key, row.radiiOfGyration?.[i], 0, false, 'gyration'));
    }
    heading(t('mass.principal'));
    const principal = document.createElement('div');
    principal.className = 'principal-axes';
    row.principalAxes.forEach((axis, i) => {
      const direction = document.createElement('label');
      direction.className = 'field';
      const output = document.createElement('output');
      output.className = 'field-output';
      output.dataset.help = 'principal-axis';
      output.value = axis.map((v) => Math.abs(v) < 1e-10 ? '0' : Number(v.toPrecision(5))).join(', ');
      output.title = axis.join(', ');
      direction.append(t('mass.axis') + ' ' + (i + 1), output);
      principal.append(reading('I' + (i + 1), row.principalMoments[i], 0, false, 'principal-moment'), direction);
    });
    element.append(principal);
    return element;
  }

  /**
   * Displays inputs and effective properties while keeping generated station
   * walls separate from analytical shells.
   * @param {object} row Current component report.
   * @returns {void}
   */
  render(row) {
    const entry = this.state.geometryById.get(row.id);
    const props = entry.massProps;
    const project = this.state.massSettings;
    const formatMassValue = (value) => Number.isFinite(value) ? String(Number(value.toPrecision(9))) : '—';
    const el = (name) => document.getElementById('mass-' + name);
    const show = (name, visible) => {
      el(name).closest('.field').hidden = !visible;
    };
    for(const group of [inputs, projectInputs]) {
      for(const [name, key] of Object.entries(group)) {
        const field = el(name);
        const value = (group === inputs ? props : project)[key];
        if(field.type === 'checkbox') {
          field.checked = !!value;
        } else {
          field.value = value ?? (field.type === 'number' ? 0 : '');
        }
      }
    }
    for(const [id, key] of Object.entries(pairs)) {
      setRangePairValue('mass-' + id + '-range', 'mass-' + id, props[key]);
    }
    const shell = row.construction === 'shell';
    const specified = row.construction === 'specified';
    const excluded = row.construction === 'excluded';
    const automaticBody = row.massModel === 'anthropometric';
    if(entry.boolean) {
      const override = document.getElementById('boolean-density');
      override.disabled = specified || excluded;
      override.value = props.massSource === 'density' ? (shell && props.usePreset ? project.density ?? 0 : props.density) : '';
      override.dataset.i18nPlaceholder = props.massSource === 'assigned' ? 'mass.assigned' : 'field.massArea';
      override.placeholder = t(override.dataset.i18nPlaceholder);
    }
    el('distribution').hidden = specified || excluded;
    el('point-fields').hidden = excluded;
    el('source').querySelector('[value="human"]').hidden = !entry.human;
    el('source').value = specified || excluded ? row.construction : automaticBody ? 'human' : props.massSource;
    el('source').disabled = row.recommended === 'excluded';
    el('point-title').dataset.i18n = specified ? 'mass.specified' : 'mass.point';
    el('point-title').textContent = t(el('point-title').dataset.i18n);
    el('tensor-fields').hidden = !specified;
    const area = el('source').querySelector('[value="area"]');
    area.hidden = area.disabled = row.recommended !== 'shell';
    show('density', props.massSource === 'density' && !automaticBody && !(shell && props.usePreset));
    show('area', props.massSource === 'area');
    show('assigned', props.massSource === 'assigned');
    el('preview').value = formatMassValue((project.density ?? 0) * (project.shellThickness ?? 0));
    el('material-volume').value = formatMassValue(row.materialVolume);
    show('rate', shell && !specified && !excluded && props.massSource !== 'area');
    el('rate').value = formatMassValue(row.surfaceDensity);
    el('output').title = row.issues.map((issue) => t('mass.issue.' + issue)).join(' ');
    el('output').value = row.complete || row.mass > 0 ? formatMassValue(row.mass) : '—';
    el('volume').value = formatMassValue(row.enclosedVolume);
    el('area-output').value = formatMassValue(row.surfaceArea);
    el('tensor').replaceChildren(WEBVSP_MASS_PANEL.tensor(row));
  }
}
