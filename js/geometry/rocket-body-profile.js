/**
 * @file Rocket body nose profile helpers.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../types.js').RocketBodyDesignParams} RocketBodyDesignParams */

/** @typedef {import('../types.js').WasmApi} WasmApi */
import { evaluateCurve, evaluatePchip } from './curve-utils.js';

/**
 * Evaluates rocket nose radii in normalized axial coordinates.
 */
class WEBVSP_ROCKET_BODY_PROFILE {

  /**
   * Restricts a normalized coordinate to the interval from zero to one.
   * @param {unknown} value
   * @returns {number}
   */
  static clamp01(value) {
    return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  }

  /**
   * Evaluates a normalized standard or custom nose profile.
   * @param {RocketBodyDesignParams} design Rocket nose settings.
   * @param {number} x Normalized axial position from tip to shoulder.
   * @param {number} [lengthRatio=1] Nose length divided by shoulder radius, used by tangent ogive.
   * @param {WasmApi | null} [wasmApi] Optional evaluator for cubic Bezier curve modes.
   * @returns {number} Normalized radius.
   */
  static evaluateRocketNoseProfile(design, x, lengthRatio = 1, wasmApi = null) {
    const t = clamp01(x);
    if(design.noseProfile === 'none') {
      return 1;
    }
    if(design.noseProfile === 'custom') {
      if(t <= 0) {
        return 0;
      }
      if(t >= 1) {
        return 1;
      }
      const points = [...(design.customNosePoints ?? [])]
        .map((point) => ({ x: clamp01(point.x), radius: clamp01(point.radius) }))
        .sort((a, b) => a.x - b.x);
      if(points.length >= 2) {
        const curveType = design.customNoseCurveType ?? 'pchip';
        if((curveType === 'cedit' || curveType === 'approx_cedit') && wasmApi) {
          return clamp01(evaluateCurve({
            type: curveType,
            points: points.map((point) => ({ r: point.x, value: point.radius }))
          }, t, wasmApi));
        }
        if(curveType === 'linear') {
          const rightIndex = points.findIndex((point) => point.x >= t);
          const index = rightIndex <= 0 ? 0 : rightIndex - 1;
          const left = points[index];
          const right = points[Math.min(index + 1, points.length - 1)];
          const span = right.x - left.x;
          const ratio = span > Number.EPSILON ? (t - left.x) / span : 0;
          return clamp01(left.radius + (right.radius - left.radius) * ratio);
        }
        return clamp01(evaluatePchip(points.map((point) => ({
          r: point.x,
          value: point.radius
        })), t));
      }
    }
    if(design.noseProfile === 'ogive') {
      // A tangent ogive is pointed only when its length is at least its base
      // radius. Use the limiting pointed profile for shorter noses instead of
      // silently producing a blunt tip.
      const length = Math.max(Number(lengthRatio) || 1, 1);
      const rho = (1 + length * length) / 2;
      const axial = length * (1 - t);
      return Math.sqrt(Math.max(0, rho * rho - axial * axial)) + 1 - rho;
    }
    if(design.noseProfile === 'elliptical') {
      return Math.sqrt(Math.max(0, 1 - (1 - t) ** 2));
    }
    if(design.noseProfile === 'parabolic') {
      const k = Math.max(0, Math.min(1, Number(design.parabolicK ?? 1)));
      return (2 * t - k * t * t) / (2 - k);
    }
    if(design.noseProfile === 'power') {
      return t ** Math.max(0.05, design.powerExponent ?? 0.7);
    }
    if(design.noseProfile === 'haack') {
      const theta = Math.acos(1 - 2 * t);
      const c = Number(design.haackC ?? 0);
      return Math.sqrt(Math.max(0, (theta - Math.sin(2 * theta) / 2 + c * Math.sin(theta) ** 3) / Math.PI));
    }
    return t;
  }
}

const { clamp01 } = WEBVSP_ROCKET_BODY_PROFILE;

export const { evaluateRocketNoseProfile } = WEBVSP_ROCKET_BODY_PROFILE;
