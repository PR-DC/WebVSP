import type { CurveType } from "../types.js";

export const CURVE_TYPE_IDS: Record<CurveType, number> = {
  linear: 0,
  pchip: 1,
  cedit: 2,
  approx_cedit: 3
};
