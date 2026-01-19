import type { AppState } from "../state.js";
import type { Geometry } from "../geometry/geometry.js";

export const updateActiveWingMesh = (state: AppState, geometry: Geometry) => {
  if (!state.activeGeometryId) {
    return;
  }
  const plan = geometry.getGeometryEntry(state.activeGeometryId)?.wing?.plan;
  if (!plan) {
    return;
  }
  geometry.updateGeometryMesh(state.activeGeometryId);
};
