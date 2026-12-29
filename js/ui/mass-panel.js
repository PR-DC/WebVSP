/**
 * @file Component construction, physical inputs and shared inertia readouts.
 * @license LGPL-3.0-or-later
 */

import { bindNumberInputCommit, bindRangePair, setRangePairValue } from '../helpers.js';
import { emitHistorySchedule } from '../history.js';
import { t } from '../i18n.js';
import { WEBVSP_MASS_PROPERTIES } from '../geometry/mass-properties.js';

const inputs = {
  construction: 'construction', source: 'massSource', assigned: 'assignedMass', area: 'massArea',
  density: 'density', priority: 'priority', preset: 'usePreset', thickness: 'shellThickness',
  reference: 'shellReference', flip: 'flipNormal', taper: 'taperAxis', end: 'endThickness'
};
const projectInputs = {
  'length-unit': 'lengthUnit', 'mass-unit': 'massUnit', 'project-thickness': 'shellThickness',
  'project-density': 'density', material: 'material'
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
    for(const [id, key] of Object.entries(pairs)) {
      const field = document.getElementById('mass-' + id);
      bindRangePair('mass-' + id + '-range', field.id, (number) => {
        this.change(key, field.min === '0' ? Math.max(0, number) : number);
      });
    }
    document.getElementById('mass-apply-stations').addEventListener('click', () => {
      const id = state.activeGeometryId;
      const entry = state.geometryById.get(id);
      const value = Math.max(0, Number(document.getElementById('mass-stations').value));
      if(entry?.rocketBody) {
        for(const station of entry.rocketBody.profile.stations) {
          station.thickness = Math.min(value, station.radius);
        }
      } else if(entry?.fuselage?.design.surfaceType === 'thin') {
        for(const section of entry.fuselage.xsecs.sections) {
          section.wallThickness = value;
        }
      } else {
        return;
      }
      geometry.updateGeometryMesh(id);
      emitHistorySchedule();
    });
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
    const props = { ...entry.massProps, [key]: value };
    if(key === 'massSource' && value === 'density' && entry.human?.anthropometric.autoDensity) {
      props.construction = 'solid';
    }
    if(key === 'construction' && value === 'solid' && props.massSource === 'area') {
      props.massSource = 'density';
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
    }
  }

  /**
   * Formats the tensor about the row's own center, in model X, Y, Z axes.
   * @param {object} row Component or combined report.
   * @param {object} settings Project units.
   * @returns {HTMLElement} Readout with principal moments and axes.
   */
  static tensor(row, settings) {
    const element = document.createElement('div');
    element.className = 'mass-values';
    const length = settings.lengthUnit && settings.lengthUnit !== 'model' ? settings.lengthUnit : 'L';
    const mass = settings.massUnit && settings.massUnit !== 'model' ? settings.massUnit : 'M';
    const format = (v) => Number.isFinite(v) ? String(Number(v.toPrecision(6))) : '—';
    const grid = (labels, values, tolerance = 0) => {
      const line = document.createElement('div');
      line.className = 'mass-line';
      labels.forEach((label, i) => {
        const cell = document.createElement('span');
        const number = document.createElement('b');
        const value = values?.[i];
        number.textContent = Math.abs(value) < tolerance ? '0' : format(value);
        number.title = String(value ?? '');
        cell.append(label, number);
        line.append(cell);
      });
      element.append(line);
    };
    if(row.label) element.append(row.label);
    if(row.id && !row.label) {
      grid(['X', 'Y', 'Z'].map((axis) => 'CoG ' + axis + ' (' + length + ')'),
        row.centerOfMass, Math.max(...row.bounds.size) * 1e-8);
    }
    element.append(t('mass.inertia') + ' (' + mass + '·' + length + '²)');
    const { ixx, iyy, izz, ixy, ixz, iyz } = row.inertiaAtCenterOfMass;
    grid(['Ixx', 'Iyy', 'Izz'], [ixx, iyy, izz]);
    grid(['Ixy', 'Ixz', 'Iyz'], [ixy, ixz, iyz], Math.max(ixx, iyy, izz) * 1e-12);
    grid(['kx', 'ky', 'kz'].map((axis) => axis + ' (' + length + ')'), row.radiiOfGyration);
    const principal = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = t('mass.principal');
    principal.append(summary, ...row.principalAxes.map((axis, i) =>
      format(row.principalMoments[i]) + '   [' + axis.map(format).join(', ') + ']\n'));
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
          field.value = value ?? (field.type === 'number' ? 0 : key === 'material' ? '' : 'model');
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
    const unit = project.lengthUnit && project.lengthUnit !== 'model' ? project.lengthUnit : 'L';
    const mass = project.massUnit && project.massUnit !== 'model' ? project.massUnit : 'M';
    el('distribution').hidden = specified || excluded;
    el('point-fields').hidden = excluded;
    el('source').querySelector('[value="human"]').hidden = !automaticBody;
    el('source').value = automaticBody ? 'human' : props.massSource;
    el('point-title').textContent = t(specified ? 'mass.specified' : 'mass.point');
    el('tensor-fields').hidden = !specified;
    el('wall').hidden = !row.wall;
    el('skin').hidden = !shell;
    el('construction').querySelector('[value="shell"]').disabled = row.wall;
    el('source').querySelector('[value="area"]').disabled = !shell;
    show('density', props.massSource === 'density' && !automaticBody && !(shell && props.usePreset));
    show('area', props.massSource === 'area');
    show('assigned', props.massSource === 'assigned');
    show('thickness', !props.usePreset);
    show('flip', props.shellReference !== 'mid');
    show('end', props.taperAxis !== 'none');
    if(el('stations').dataset.component !== row.id) {
      el('stations').dataset.component = row.id;
      el('stations').value = 0;
    }
    const presetDensity = WEBVSP_MASS_PROPERTIES.presetDensity(project);
    const si = project.massUnit && project.massUnit !== 'model' && project.lengthUnit && project.lengthUnit !== 'model';
    el('project-density').previousElementSibling.textContent = t('field.density') + (si ? ' (kg/m³)' : ' (' + mass + '/' + unit + '³)');
    el('density').previousElementSibling.textContent = t('field.density') + ' (' + mass + '/' + unit + '³)';
    el('preview').textContent = t('field.massArea') + '  ' + formatMassValue(presetDensity * (project.shellThickness ?? 0))
      + ' ' + mass + '/' + unit + '²';
    const mode = row.wall && !excluded && !specified ? 'field.wallThickness'
      : automaticBody ? 'geom.type.human' : row.construction === 'solid' ? 'surface.solid' : 'mass.' + row.construction;
    el('thickness').previousElementSibling.textContent = t('field.thickness') + ' (' + unit + ')';
    el('summary').textContent = [
      t(mode) + ' · ' + t('field.mass') + '  ' + formatMassValue(row.mass) + ' ' + mass,
      (row.wall || props.usePreset || (shell && row.thickness === null)) && row.thicknessRange && t('field.thickness') + '  ' + [...new Set(row.thicknessRange)].map(formatMassValue).join(' – ') + ' ' + unit,
      row.material
    ].filter(Boolean).join(' · ');
    el('material-volume').value = formatMassValue(row.materialVolume);
    el('rate').textContent = shell ? t('field.massArea') + '  ' + formatMassValue(row.surfaceDensity)
      + ' ' + mass + '/' + unit + '²' : '';
    el('issues').textContent = row.complete ? '' : t('mass.partial') + ' · ' + row.issues.map((issue) => t('mass.issue.' + issue)).join(' ');
    el('output').value = formatMassValue(row.mass);
    el('volume').value = formatMassValue(row.enclosedVolume);
    el('area-output').value = formatMassValue(row.surfaceArea);
    el('tensor').replaceChildren(WEBVSP_MASS_PANEL.tensor(row, project));
  }
}
