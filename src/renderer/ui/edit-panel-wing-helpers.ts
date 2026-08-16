/**
 * @file WebVSP edit panel wing helpers module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { AppState } from '../state.js';
import type { Geometry } from '../geometry/geometry.js';

export const updateActiveWingMesh = (state: AppState, geometry: Geometry) => {
  if(!state.activeGeometryId) {
    return;
  }
  const plan = geometry.getGeometryEntry(state.activeGeometryId)?.wing?.plan;
  if(!plan) {
    return;
  }
  geometry.updateGeometryMesh(state.activeGeometryId);
};
