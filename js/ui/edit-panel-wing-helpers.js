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
 * Routes active wing changes through the mesh update path.
 */
class WEBVSP_EDIT_PANEL_WING_HELPERS {

  /**
   * Updates the active wing mesh.
   * @param {AppState} state
   * @param {Geometry} geometry
   * @returns {void}
   */
  static updateActiveWingMesh(state, geometry) {
    if(!state.activeGeometryId) {
      return;
    }
    const plan = geometry.getGeometryEntry(state.activeGeometryId)?.wing?.plan;
    if(!plan) {
      return;
    }
    geometry.updateGeometryMesh(state.activeGeometryId);
  }
}

export const { updateActiveWingMesh } = WEBVSP_EDIT_PANEL_WING_HELPERS;
