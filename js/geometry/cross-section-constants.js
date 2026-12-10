/**
 * @file WebVSP cross section constants module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../types.js').CrossSectionType} CrossSectionType */

export const CROSS_SECTION_PARAM_INDEX = {
  camber: 0,
  camberLoc: 1,
  thickness: 2,
  sharpTE: 3,
  superEllipseN: 4,
  roundedRectRadius: 5,
  thickLoc: 6,
  leRadiusIndex: 7,
  sixSeries: 8,
  sixSeriesA: 9,
  wedgeZCamber: 10,
  wedgeSymmetric: 11,
  wedgeThickLocLow: 12,
  wedgeFlatUp: 13,
  wedgeFlatLow: 14,
  wedgeUForeUp: 15,
  wedgeUForeLow: 16,
  wedgeDuUp: 17,
  wedgeDuLow: 18,
  generalFuseMaxWidthLoc: 19,
  generalFuseCornerRadius: 20,
  generalFuseTopTanAngle: 21,
  generalFuseBottomTanAngle: 22,
  generalFuseTopStrength: 23,
  generalFuseBottomStrength: 24,
  generalFuseUpperStrength: 25,
  generalFuseLowerStrength: 26,
  vktEpsilon: 27,
  vktKappa: 28,
  vktTau: 29,
  editCurveType: 30,
  ac25CockpitSide: 31
};

export const CROSS_SECTION_SHAPE_PARAM_STRIDE = 32;

/**
 * @type {Record<CrossSectionType, number>}
 */
export const CROSS_SECTION_TYPE_IDS = {
  point: 0,
  circle: 1,
  ellipse: 2,
  super_ellipse: 3,
  rectangle: 20,
  rounded_rectangle: 4,
  general_fuse: 5,
  file_fuse: 6,
  four_series: 7,
  six_series: 8,
  biconvex: 9,
  wedge: 10,
  edit_curve: 11,
  af_file: 12,
  cst_airfoil: 13,
  vkt_airfoil: 14,
  four_digit_mod: 15,
  five_digit: 16,
  five_digit_mod: 17,
  one_six_series: 18,
  sixteen_series: 18,
  ac25_773: 19
};
