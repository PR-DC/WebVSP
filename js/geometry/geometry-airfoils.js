/**
 * @file WebVSP geometry airfoils module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { CST_DEFAULT_COEFFS } from './airfoil-constants.js';

/**
 * Samples analytic airfoils and parses imported section coordinates.
 */
class WEBVSP_GEOMETRY_AIRFOILS {

  /**
   * Packs airfoil coordinates in perimeter order for the native generator.
   * @param {Array<{ x: number; z: number }>} points
   * @returns {Float32Array<ArrayBuffer>}
   */
  static toAirfoilArray(points) {
    const array = new Float32Array(points.length * 2);
    for(let i = 0; i < points.length; i += 1) {
      const base = i * 2;
      array[base] = points[i].x;
      array[base + 1] = points[i].z;
    }
    return array;
  }

  /**
   * Computes the binomial weight for a Bernstein basis term.
   * @param {number} n
   * @param {number} k
   * @returns {number}
   */
  static binomialCoeff(n, k) {
    if(k > n) {
      return 0;
    }
    let result = 1;
    for(let i = 0; i < k; i += 1) {
      result *= (n - i) / (i + 1);
    }
    return result;
  }

  /**
   * Evaluates the CST class function at a normalized chord coordinate.
   * @param {number} x
   * @returns {number}
   */
  static cstClass(x) {
    if(x <= 0 || x >= 1) {
      return 0;
    }
    return Math.sqrt(x) * (1 - x);
  }

  /**
   * Evaluates the Bernstein expansion of a CST surface.
   * @param {number[]} coeffs
   * @param {number} x
   * @returns {number}
   */
  static cstShape(coeffs, x) {
    if(!coeffs.length) {
      return 0;
    }
    const n = coeffs.length - 1;
    let sum = 0;
    coeffs.forEach((coeff, i) => {
      const binom = binomialCoeff(n, i);
      sum += coeff * binom * Math.pow(x, i) * Math.pow(1 - x, n - i);
    });
    return sum;
  }

  /**
   * Normalizes the coefficient list used by the CST profile.
   * @param {number[] | null | undefined} coeffs
   * @param {number[]} fallback
   * @returns {number[]}
   */
  static sanitizeCstCoeffs(coeffs, fallback) {
    if(!Array.isArray(coeffs)) {
      return [...fallback];
    }
    const filtered = coeffs.filter((value) => Number.isFinite(value));
    return filtered.length >= 1 ? filtered : [...fallback];
  }

  /**
   * Builds the CST airfoil points.
   * @param {number[] | null | undefined} upperCoeffs
   * @param {number[] | null | undefined} lowerCoeffs
   * @param {number} chordDivs
   * @returns {object[]}
   */
  static buildCstAirfoilPoints(
    upperCoeffs,
    lowerCoeffs,
    chordDivs
  ) {
    const count = Math.max(8, Math.round(chordDivs));

    /**
     * @type {number[]}
     */
    const xVals = [];
    for(let i = 0; i <= count; i += 1) {
      const beta = Math.PI * (i / count);
      xVals.push(0.5 * (1 - Math.cos(beta)));
    }

    const upper = sanitizeCstCoeffs(upperCoeffs, CST_DEFAULT_COEFFS);
    const lowerFallback = upper.map((value) => -value);
    const lower = sanitizeCstCoeffs(lowerCoeffs, lowerFallback);

    /**
     * @type {Array<{ x: number; z: number }>}
     */
    const upperPts = [];

    /**
     * @type {Array<{ x: number; z: number }>}
     */
    const lowerPts = [];
    xVals.forEach((x) => {
      const classVal = cstClass(x);
      upperPts.push({ x, z: classVal * cstShape(upper, x) });
      lowerPts.push({ x, z: classVal * cstShape(lower, x) });
    });

    /**
     * @type {Array<{ x: number; z: number }>}
     */
    const loopPts = [];
    for(let i = upperPts.length - 1; i >= 0; i -= 1) {
      loopPts.push(upperPts[i]);
    }
    for(let i = 1; i < lowerPts.length; i += 1) {
      loopPts.push(lowerPts[i]);
    }
    return loopPts;
  }

  /**
   * Gets the thickness-to-chord ratio used by the propeller loft and thickness curve.
   * @param {import('../types.js').AirfoilParams} airfoil
   * @returns {number}
   */
  static getAirfoilThickness(airfoil) {
    if(airfoil.type === 'point') {
      return 0;
    }
    if(airfoil.type === 'circle') {
      return 1;
    }
    if(airfoil.type === 'af_file' && airfoil.filePoints && airfoil.filePoints.length >= 2) {
      let minX = airfoil.filePoints[0].x;
      let maxX = airfoil.filePoints[0].x;
      let minZ = airfoil.filePoints[0].z;
      let maxZ = airfoil.filePoints[0].z;
      for(const pt of airfoil.filePoints) {
        minX = Math.min(minX, pt.x);
        maxX = Math.max(maxX, pt.x);
        minZ = Math.min(minZ, pt.z);
        maxZ = Math.max(maxZ, pt.z);
      }
      const spanX = Math.max(1.0e-6, maxX - minX);
      const spanZ = Math.max(0, maxZ - minZ);
      return spanZ / spanX;
    }
    return Math.max(0, airfoil.thickness ?? 0.1);
  }

  /**
   * Reads airfoil perimeter coordinates from imported text.
   * @param {string} text
   * @returns {object[]}
   */
  static parseAirfoilFile(text) {
    const lines = text.split(/\r?\n/).map((line) => line.trim());

    /**
     * @type {Array<{ x: number; z: number; integers: boolean }>}
     */
    const rawPoints = [];
    const numberRegex = /[-+]?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?/g;
    for(const line of lines) {
      // Keep scientific notation in numeric rows while ignoring profile names and headers.
      if(!line || line.startsWith('#') || /[a-zA-Z]/.test(line.replace(numberRegex, ''))) {
        continue;
      }
      const matches = line.match(numberRegex);
      if(!matches || matches.length < 2) {
        continue;
      }
      const x = Number.parseFloat(matches[0]);
      const z = Number.parseFloat(matches[1]);
      if(Number.isNaN(x) || Number.isNaN(z)) {
        continue;
      }
      const integers = Number.isInteger(x) && Number.isInteger(z);
      rawPoints.push({ x, z, integers });
    }

    if(rawPoints.length < 4) {
      return [];
    }

    let points = rawPoints.map(({ x, z }) => ({ x, z }));
    const countHeader = rawPoints[0];
    if(countHeader.integers && rawPoints.length > 2) {
      const upperCount = Math.max(0, Math.floor(countHeader.x));
      const lowerCount = Math.max(0, Math.floor(countHeader.z));
      const total = upperCount + lowerCount;
      // Both counted surfaces need a leading and trailing point. A first coordinate of 1 0 is a trailing edge.
      if(upperCount >= 2 && lowerCount >= 2 && rawPoints.length - 1 >= total) {
        const body = rawPoints.slice(1, 1 + total).map(({ x, z }) => ({ x, z }));
        const upper = body.slice(0, upperCount);
        const lower = body.slice(upperCount);
        if(upper.length > 1) {
          const upperStart = upper[0].x;
          const upperEnd = upper[upper.length - 1].x;
          if(upperStart < upperEnd) {
            upper.reverse();
          }
        }
        if(lower.length > 1) {
          const lowerStart = lower[0].x;
          const lowerEnd = lower[lower.length - 1].x;
          if(lowerStart > lowerEnd) {
            lower.reverse();
          }
        }
        points = upper.concat(lower.slice(1));
      }
    }

    /**
     * @type {Array<{ x: number; z: number }>}
     */
    const deduped = [];
    for(const point of points) {
      const last = deduped[deduped.length - 1];
      if(!last || Math.abs(last.x - point.x) > 1e-6 || Math.abs(last.z - point.z) > 1e-6) {
        deduped.push(point);
      }
    }
    return deduped;
  }

  /**
   * Decodes a fuselage perimeter from the supplied profile text.
   * @param {string} text
   * @returns {object[]}
   */
  static parseFuseFile(text) {
    const lines = text.split(/\r?\n/);
    const trimmed = lines.map((line) => line.trim());
    const headerIndex = trimmed.findIndex((line) => line && !line.startsWith('#'));
    let startIndex = headerIndex >= 0 ? headerIndex : 0;
    if(headerIndex >= 0) {
      const header = trimmed[headerIndex];
      if(header.includes('FUSE XSEC FILE')) {
        startIndex = headerIndex + 3;
      } else if(header.includes('OPENVSP_XSEC_FILE_V1')) {
        startIndex = headerIndex + 1;
      }
    }

    const numberRegex = /[-+]?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?/g;

    /**
     * @type {Array<{ x: number; z: number }>}
     */
    const rawPoints = [];
    for(let i = startIndex; i < trimmed.length; i += 1) {
      const line = trimmed[i];
      if(!line || line.startsWith('#') || /[a-zA-Z]/.test(line)) {
        continue;
      }
      const matches = line.match(numberRegex);
      if(!matches || matches.length < 2) {
        continue;
      }
      const x = Number.parseFloat(matches[0]);
      const z = Number.parseFloat(matches[1]);
      if(!Number.isFinite(x) || !Number.isFinite(z)) {
        continue;
      }
      rawPoints.push({ x, z });
    }

    /**
     * @type {Array<{ x: number; z: number }>}
     */
    const deduped = [];
    for(const point of rawPoints) {
      const last = deduped[deduped.length - 1];
      if(!last || Math.abs(last.x - point.x) > 1e-6 || Math.abs(last.z - point.z) > 1e-6) {
        deduped.push(point);
      }
    }
    return deduped;
  }
}

const { binomialCoeff, cstClass, cstShape, sanitizeCstCoeffs } = WEBVSP_GEOMETRY_AIRFOILS;

export const {
  toAirfoilArray,
  buildCstAirfoilPoints,
  getAirfoilThickness,
  parseAirfoilFile,
  parseFuseFile
} = WEBVSP_GEOMETRY_AIRFOILS;
