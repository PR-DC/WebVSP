/**
 * @file WebVSP curve utils module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../types.js').Curve} Curve */
/** @typedef {import('../types.js').CurvePoint} CurvePoint */
/** @typedef {import('../types.js').WasmApi} WasmApi */
import { CURVE_TYPE_IDS } from './curve-constants.js';

const EPS = 1.0e-6;

/**
 * @typedef {object} CurveEvaluator
 * @property {CurvePoint[]} points
 * @property {(r: number) => number} eval
 * @property {(r: number) => number} deriv
 * @property {number} rMin
 * @property {number} rMax
 */

/**
 * @param {Curve['type']} type
 */
export const isCeditCurveType = (type) => type === 'cedit' || type === 'approx_cedit';

/**
 * @param {CurvePoint[]} points
 */
const sortPoints = (points) =>
  points
    .filter((point) => Number.isFinite(point.r) && Number.isFinite(point.value))
    .map((point) => ({ r: point.r, value: point.value }))
    .sort((a, b) => a.r - b.r);

/**
 * @param {CurvePoint[]} points
 */
const toFlatPoints = (points) => {
  const data = new Float32Array(points.length * 2);
  points.forEach((point, index) => {
    const base = index * 2;
    data[base] = point.r;
    data[base + 1] = point.value;
  });
  return data;
};

/**
 * @param {CurvePoint[]} points
 */
const computePchipSlopes = (points) => {
  const n = points.length;
  const slopes = new Array(n).fill(0);
  if(n < 2) {
    return slopes;
  }
  /**
   * @type {number[]}
   */
  const h = [];
  /**
   * @type {number[]}
   */
  const delta = [];
  for(let i = 0; i < n - 1; i += 1) {
    const span = points[i + 1].r - points[i].r;
    h.push(span);
    delta.push(Math.abs(span) > EPS ? (points[i + 1].value - points[i].value) / span : 0);
  }
  if(n === 2) {
    slopes[0] = delta[0];
    slopes[1] = delta[0];
    return slopes;
  }
  /**
   * @param {number} h0
   * @param {number} h1
   * @param {number} d0
   * @param {number} d1
   */
  const endpointSlope = (h0, h1, d0, d1) => {
    let slope = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1);
    if(Math.sign(slope) !== Math.sign(d0)) {
      slope = 0;
    } else if(Math.sign(d0) !== Math.sign(d1) && Math.abs(slope) > Math.abs(3 * d0)) {
      slope = 3 * d0;
    }
    return slope;
  };
  slopes[0] = endpointSlope(h[0], h[1], delta[0], delta[1]);
  for(let i = 1; i < n - 1; i += 1) {
    if(delta[i - 1] === 0 || delta[i] === 0 || Math.sign(delta[i - 1]) !== Math.sign(delta[i])) {
      slopes[i] = 0;
    } else {
      const w1 = 2 * h[i] + h[i - 1];
      const w2 = h[i] + 2 * h[i - 1];
      slopes[i] = (w1 + w2) / (w1 / delta[i - 1] + w2 / delta[i]);
    }
  }
  slopes[n - 1] = endpointSlope(h[n - 2], h[n - 3], delta[n - 2], delta[n - 3]);
  return slopes;
};

/**
 * @param {CurvePoint[]} anchors
 */
export const buildCeditFromAnchors = (anchors) => {
  const sorted = sortPoints(anchors);
  if(sorted.length < 2) {
    return sorted;
  }
  const slopes = computePchipSlopes(sorted);
  /**
   * @type {CurvePoint[]}
   */
  const out = [];
  for(let i = 0; i < sorted.length - 1; i += 1) {
    const a = sorted[i];
    const b = sorted[i + 1];
    const h = b.r - a.r;
    if(Math.abs(h) < EPS) {
      continue;
    }
    const m0 = slopes[i];
    const m1 = slopes[i + 1];
    const p0 = { r: a.r, value: a.value };
    const p1 = { r: a.r + h / 3, value: a.value + (m0 * h) / 3 };
    const p2 = { r: b.r - h / 3, value: b.value - (m1 * h) / 3 };
    const p3 = { r: b.r, value: b.value };
    if(i === 0) {
      out.push(p0, p1, p2, p3);
    } else {
      out.push(p1, p2, p3);
    }
  }
  return out;
};

/**
 * @param {number} value
 * @param {number} min
 * @param {number} max
 */
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/**
 * @param {CurvePoint[]} points
 */
const clampCeditHandlePositions = (points) => {
  const next = points.map((point) => ({ r: point.r, value: point.value }));
  for(let i = 0; i + 3 < next.length; i += 3) {
    const r0 = next[i].r;
    const r3 = next[i + 3].r;
    const min = r0 + EPS;
    const max = r3 - EPS;
    if(max <= min) {
      continue;
    }
    let r1 = clamp(next[i + 1].r, min, max);
    let r2 = clamp(next[i + 2].r, min, max);
    if(r1 > r2 - EPS) {
      const mid = (min + max) * 0.5;
      r1 = Math.min(mid - EPS * 0.5, max - EPS);
      r2 = Math.max(mid + EPS * 0.5, min + EPS);
    }
    if(r1 > r2 - EPS) {
      r1 = min;
      r2 = max;
    }
    next[i + 1].r = r1;
    next[i + 2].r = r2;
  }
  return next;
};

/**
 * @param {CurvePoint[]} points
 */
export const ensureCeditPoints = (points) => {
  const filtered = sortPoints(points);
  if(filtered.length < 4 || (filtered.length - 1) % 3 !== 0) {
    return buildCeditFromAnchors(filtered);
  }
  return clampCeditHandlePositions(filtered);
};

/**
 * @param {Curve} curve
 * @param {WasmApi} wasmApi
 * @returns {CurveEvaluator}
 */
const buildCurveEvaluator = (curve, wasmApi) => {
  const isCedit = isCeditCurveType(curve.type);
  const points = isCedit ? ensureCeditPoints(curve.points) : sortPoints(curve.points);
  const rMin = points[0]?.r ?? 0;
  const rMax = points.length > 0 ? points[points.length - 1].r : rMin;
  const curveTypeId = CURVE_TYPE_IDS[curve.type];
  const flatPoints = toFlatPoints(points);
  /**
   * @param {number} r
   */
  const evalValue = (r) => wasmApi.evaluate_curve_value(curveTypeId, flatPoints, r);
  /**
   * @param {number} r
   */
  const evalDeriv = (r) => wasmApi.evaluate_curve_deriv(curveTypeId, flatPoints, r);
  return { points, eval: evalValue, deriv: evalDeriv, rMin, rMax };
};

/**
 * @param {CurvePoint[]} points
 */
export const extractCeditAnchors = (points) => {
  if(points.length < 4 || (points.length - 1) % 3 !== 0) {
    return points.map((point) => ({ r: point.r, value: point.value }));
  }
  /**
   * @type {CurvePoint[]}
   */
  const anchors = [];
  for(let i = 0; i < points.length; i += 3) {
    const point = points[i];
    if(point) {
      anchors.push({ r: point.r, value: point.value });
    }
  }
  if(anchors.length === 0 && points[0]) {
    anchors.push({ r: points[0].r, value: points[0].value });
  }
  return anchors;
};

/**
 * @param {Curve} curve
 */
export const approximateCurveAsCedit = (curve) => {
  const anchors = isCeditCurveType(curve.type) ? extractCeditAnchors(curve.points) : curve.points;
  return {
    type: 'cedit',
    points: buildCeditFromAnchors(anchors)
  };
};

/**
 * @param {Curve} curve
 * @param {number} r
 * @param {WasmApi} wasmApi
 */
export const evaluateCurve = (curve, r, wasmApi) => buildCurveEvaluator(curve, wasmApi).eval(r);

/**
 * @param {Curve} curve
 * @param {WasmApi} wasmApi
 */
export const createCurveEvaluator = (curve, wasmApi) => buildCurveEvaluator(curve, wasmApi);
