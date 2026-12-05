/**
 * @file WebVSP edit panel section helpers module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../state.js').AppState} AppState */

/**
 * @typedef {object} SectionState
 * @property {number} activeIndex
 */

/**
 * @param {AppState} state
 * @param {(geomId: string) => SectionState | null} getState
 * @param {(geomId: string, activeIndex: number, enabled: boolean) => void} setHighlight
 * @param {boolean} enabled
 */
export const updateActiveSectionHighlight = (
  state,
  getState,
  setHighlight,
  enabled
) => {
  if(!state.activeGeometryId) {
    return;
  }
  const sectionState = getState(state.activeGeometryId);
  if(!sectionState) {
    return;
  }
  setHighlight(state.activeGeometryId, sectionState.activeIndex, enabled);
};
