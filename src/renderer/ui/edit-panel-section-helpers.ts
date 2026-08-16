/**
 * @file WebVSP edit panel section helpers module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { AppState } from '../state.js';

type SectionState = { activeIndex: number };

export const updateActiveSectionHighlight = (
  state: AppState,
  getState: (geomId: string) => SectionState | null,
  setHighlight: (geomId: string, activeIndex: number, enabled: boolean) => void,
  enabled: boolean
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
