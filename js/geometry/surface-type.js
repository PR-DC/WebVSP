/**
 * @file Shared surface construction rules for geometry, analysis and the editor.
 * @license LGPL-3.0-or-later
 */

/** @typedef {import('../types.js').WvspGeometryData} GeometryData */

/**
 * Keeps native end caps, analytical skins and modeled walls distinct.
 */
export class WEBVSP_SURFACE_TYPE {

  /**
   * Resolves the design independently of point loads and mass exclusions.
   * @param {GeometryData} entry Saved component including native surface parameters.
   * @param {boolean} open True when the generated mesh has boundary edges.
   * @returns {'solid'|'shell'|'thin'|'excluded'} Thin means an explicit wall mesh.
   */
  static resolve(entry, open) {
    const { type } = entry;
    if(type === 'rocket-body' || entry.fuselage?.design?.surfaceType === 'thin') return 'thin';
    if(type === 'prop' && entry.prop?.design?.propMode === 'disk') return 'excluded';
    if(['disk', 'plane', 'prop'].includes(type)) return 'shell';
    if(type === 'wing' && !entry.wing?.plan?.solid) return 'shell';
    if(entry.fuselage?.design?.surfaceType === 'open') return 'shell';
    if(open && ['external', 'bor', 'boolean'].includes(type)) return 'shell';
    return entry.surfaceType ?? 'solid';
  }

  /**
   * Changes the native cap settings where available. Other closed components
   * retain their mesh when treated as an analytical skin.
   * @param {GeometryData} entry Component to update in place.
   * @param {'solid'|'shell'|'thin'} surface Requested design.
   * @returns {void}
   */
  static set(entry, surface) {
    delete entry.surfaceType;
    if(entry.wing) {
      entry.wing.plan.solid = surface === 'solid';
    } else if(entry.fuselage) {
      entry.fuselage.design.surfaceType = surface === 'shell' ? 'open' : surface;
    } else if(!['rocket-body', 'prop', 'plane', 'disk'].includes(entry.type)) {
      entry.surfaceType = surface;
    }
    const props = entry.massProps;
    if(props && surface !== 'shell' && props.massSource === 'area') props.massSource = 'density';
  }

  /**
   * Moves historical mass overrides to the design without reopening an
   * already capped skin or adding faces to an old open model on load.
   * @param {GeometryData} entry Loaded geometry with normalized mass settings.
   * @param {'solid'|'shell'} [surface] Explicit design saved by newer projects.
   * @returns {void}
   */
  static restore(entry, surface) {
    const props = entry.massProps;
    const legacy = props?.construction;
    if(legacy === 'solid' || legacy === 'shell') {
      surface ??= legacy;
      props.construction = 'auto';
      props.shell = false;
      if(entry.human?.anthropometric && legacy === 'solid') entry.human.anthropometric.autoDensity = false;
    }
    if(surface === 'shell' || surface === 'solid') entry.surfaceType = surface;
  }
}
