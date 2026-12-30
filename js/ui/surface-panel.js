/**
 * @file Component surface and thickness controls shared by Design editors.
 * @license LGPL-3.0-or-later
 */

import { t } from '../i18n.js';
import { bindNumberInputCommit } from '../helpers.js';
import { emitHistorySchedule } from '../history.js';

const skinFields = {
  thickness: 'shellThickness', reference: 'shellReference', flip: 'flipNormal',
  taper: 'taperAxis', end: 'endThickness', preset: 'usePreset'
};

/**
 * Shows thickness in local model units only for designs that use it.
 */
export class WEBVSP_SURFACE_PANEL {

  /**
   * Looks up a surface control in the shared Design tab.
   * @param {string} name Design control suffix.
   * @returns {HTMLElement} Existing control in the Design tab.
   */
  static field(name) {
    return document.getElementById('design-' + name);
  }

  /**
   * Binds the component's native construction and analytical skin settings.
   * @param {import('../state.js').AppState} state Active project.
   * @param {import('../geometry/geometry.js').Geometry} geometry Model controller.
   * @param {() => void} syncStations Refresh the active cross-section controls.
   */
  constructor(state, geometry, syncStations) {
    const current = () => state.geometryById.get(state.activeGeometryId);
    const type = field('surface-type');
    type.addEventListener('change', () => {
      const entry = current();
      if(!entry || type.selectedOptions[0]?.disabled) return;
      geometry.setSurfaceType(state.activeGeometryId, type.value);
      if(entry.fuselage) syncStations();
      emitHistorySchedule();
    });
    bindNumberInputCommit(field('wall-thickness'), (number) => {
      const entry = current();
      const value = Math.max(0, number);
      if(entry?.rocketBody) {
        for(const station of entry.rocketBody.profile.stations) {
          station.thickness = Math.min(value, station.radius);
        }
      } else if(entry?.fuselage?.design.surfaceType === 'thin') {
        for(const section of entry.fuselage.xsecs.sections) section.wallThickness = value;
      } else {
        return;
      }
      geometry.updateGeometryMesh(state.activeGeometryId);
      syncStations();
      emitHistorySchedule();
    });
    for(const [name, key] of Object.entries(skinFields)) {
      const input = field(name);
      const update = (value) => {
        const entry = current();
        if(!entry?.massProps) return;
        entry.massProps[key] = value;
        geometry.refreshMass(state.activeGeometryId);
        emitHistorySchedule();
      };
      if(input.type === 'number') {
        bindNumberInputCommit(input, (number) => update(Math.max(0, number)));
      } else {
        input.addEventListener('change', () => update(input.type === 'checkbox' ? input.checked : input.value));
      }
    }
    document.addEventListener('webvsp:mass-change', ({ detail }) => {
      const entry = current();
      if(entry && detail.id === state.activeGeometryId) this.render(entry, detail, state.massSettings);
    });
  }

  /**
   * Syncs Design after selection, mesh changes, unit changes, and undo.
   * @param {import('../types.js').WvspGeometryData} entry Active component.
   * @param {object} row Component analysis in unscaled model coordinates.
   * @param {import('../types.js').MassSettings} settings Optional project skin preset.
   * @returns {void}
   */
  render(entry, row, settings) {
    const props = entry.massProps;
    const type = field('surface-type');
    const fuselage = entry.type === 'fuselage';
    const skin = row.recommended === 'shell';
    const wall = field('wall-thickness');
    const disk = row.recommended === 'excluded';
    const sheet = ['plane', 'disk', 'prop'].includes(entry.type);
    const open = ['external', 'bor', 'boolean'].includes(entry.type) && row.mesh.boundaryEdges > 0;
    field('surface').hidden = disk || (entry.type === 'external' && !entry.external?.positions?.length);
    type.closest('.field').hidden = sheet || entry.type === 'rocket-body' || open;
    type.querySelector('[value="thin"]').hidden = !fuselage;
    type.querySelector('[value="thin"]').disabled = !fuselage;
    type.value = row.wall ? 'thin' : row.recommended;
    field('skin').hidden = !skin;
    document.getElementById('control-thickness').closest('.field').hidden = !skin;
    wall.closest('.field').hidden = !row.wall;
    if(fuselage) {
      for(const id of ['xsec-wall-thickness', 'xsec-wall-thickness-range']) {
        document.getElementById(id).disabled = !row.wall;
      }
    }
    if(row.wall) {
      const stations = entry.rocketBody?.profile.stations ?? entry.fuselage.xsecs.sections;
      const values = new Set(stations.map((station) => station.wallThickness ?? station.thickness ?? 0));
      wall.value = values.size === 1 ? [...values][0] : '';
      wall.placeholder = values.size > 1 ? t('surface.varies') : '';
      wall.setAttribute('aria-invalid', String(row.issues.includes('wall')));
    }
    if(!skin) return;
    for(const [name, key] of Object.entries(skinFields)) {
      const input = field(name);
      if(input.type === 'checkbox') input.checked = !!props[key];
      else input.value = props[key];
    }
    const thickness = field('thickness');
    field('project-skin').hidden = !props.usePreset;
    thickness.disabled = props.usePreset;
    if(props.usePreset) thickness.value = settings.shellThickness ?? 0;
    thickness.setAttribute('aria-invalid', String(row.issues.includes('thickness')));
    thickness.title = props.usePreset ? t('surface.project') : row.issues.includes('thickness') ? t('mass.issue.thickness') : '';
    field('flip').closest('.field').hidden = props.shellReference === 'mid';
    field('end').closest('.field').hidden = props.taperAxis === 'none';
  }
}

const { field } = WEBVSP_SURFACE_PANEL;
