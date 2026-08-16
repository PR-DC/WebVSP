/**
 * @file WebVSP curve constants module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { CurveType } from '../types.js';

export const CURVE_TYPE_IDS: Record<CurveType, number> = {
  linear: 0,
  pchip: 1,
  cedit: 2,
  approx_cedit: 3
};
