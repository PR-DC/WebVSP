/**
 * @file WebVSP prop metrics module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { Curve, PropCurves, PropDesignParams, PropSectionState, WasmApi } from '../types.js';
import { createCurveEvaluator } from './curve-utils.js';

const EPS = 1.0e-6;
const DEFAULT_INTEGRATION_STEPS = 240;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const integrateSimpson = (fn: (r: number) => number, r0: number, r1: number, steps = DEFAULT_INTEGRATION_STEPS) => {
  if(!Number.isFinite(r0) || !Number.isFinite(r1) || r1 <= r0) {
    return 0;
  }
  let n = Math.max(2, Math.floor(steps));
  if(n % 2 !== 0) {
    n += 1;
  }
  const h = (r1 - r0) / n;
  let sum = fn(r0) + fn(r1);
  for(let i = 1; i < n; i += 1) {
    const x = r0 + h * i;
    sum += fn(x) * (i % 2 === 0 ? 2 : 4);
  }
  return (sum * h) / 3;
};

const integrateCurve = (
  curve: Curve,
  r0: number,
  power: number,
  wasmApi: WasmApi,
  steps = DEFAULT_INTEGRATION_STEPS
) => {
  const evaluator = createCurveEvaluator(curve, wasmApi);
  const lower = clamp(r0, evaluator.rMin, evaluator.rMax);
  const upper = evaluator.rMax;
  const pow = Math.max(0, power);
  const fn = (r: number) => evaluator.eval(r) * Math.pow(r, pow);
  return integrateSimpson(fn, lower, upper, steps);
};

const computeChordMetrics = (curve: Curve, rFirst: number, wasmApi: WasmApi) => {
  const r0 = clamp(rFirst, 0, 1);
  const denom = 1 - r0;
  const denomT = 1 - Math.pow(r0, 3);
  const denomP = 1 - Math.pow(r0, 4);
  const chord = denom > EPS ? integrateCurve(curve, r0, 0, wasmApi) / denom : 0;
  const tChord = denomT > EPS ? (3 * integrateCurve(curve, r0, 2, wasmApi)) / denomT : 0;
  const pChord = denomP > EPS ? (4 * integrateCurve(curve, r0, 3, wasmApi)) / denomP : 0;
  return { chord, tChord, pChord };
};

export const computePropMetrics = (
  design: PropDesignParams,
  curves: PropCurves,
  sections: PropSectionState,
  wasmApi: WasmApi
) => {
  const rFirst = sections.sections.reduce(
    (min, section) => Math.min(min, section.radiusFrac),
    sections.sections[0]?.radiusFrac ?? 0
  );
  const r0 = clamp(design.afLimit, rFirst, 1);
  const af = 3125 * integrateCurve(curves.chord, r0, 3, wasmApi);
  const cli = 4 * integrateCurve(curves.cli, r0, 3, wasmApi);
  const { chord, tChord, pChord } = computeChordMetrics(curves.chord, rFirst, wasmApi);
  const bladeCount = Math.max(1, Math.round(design.numBlades));
  const solidity = bladeCount > 0 ? (chord * bladeCount) / Math.PI : 0;
  const tSolidity = bladeCount > 0 ? (tChord * bladeCount) / Math.PI : 0;
  const pSolidity = bladeCount > 0 ? (pChord * bladeCount) / Math.PI : 0;
  const twist75 = rFirst <= 0.75 ? createCurveEvaluator(curves.twist, wasmApi).eval(0.75) : 0;
  return {
    rFirst,
    r0,
    activityFactor: af,
    cli,
    chord,
    tChord,
    pChord,
    solidity,
    tSolidity,
    pSolidity,
    twist75
  };
};

export const syncBetaFeather = (design: PropDesignParams, curves: PropCurves, rFirst: number, wasmApi: WasmApi) => {
  const useBeta34 = !!design.useBeta34;
  const twist = rFirst <= 0.75 ? createCurveEvaluator(curves.twist, wasmApi).eval(0.75) : 0;
  if(useBeta34) {
    design.feather = rFirst <= 0.75 ? design.beta34 - twist : design.beta34;
  } else {
    design.beta34 = rFirst <= 0.75 ? design.feather + twist : design.feather;
  }
  return twist;
};
