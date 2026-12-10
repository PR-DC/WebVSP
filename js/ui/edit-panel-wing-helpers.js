/**
 * @file WebVSP edit panel wing helpers module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../state.js').AppState} AppState */
/** @typedef {import('../geometry/geometry.js').Geometry} Geometry */

/**
 * @param {AppState} state
 * @param {Geometry} geometry
 */
export const updateActiveWingMesh = (state, geometry) => {
  if(!state.activeGeometryId) {
    return;
  }
  const plan = geometry.getGeometryEntry(state.activeGeometryId)?.wing?.plan;
  if(!plan) {
    return;
  }
  geometry.updateGeometryMesh(state.activeGeometryId);
};
