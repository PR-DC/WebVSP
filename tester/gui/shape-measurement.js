/**
 * @file Measures geometry buffers produced by the editor and regression fixtures.
 * @license LGPL-3.0-or-later
 */

/**
 * Computes reproducible coordinate and connectivity measurements for mesh tests.
 */
class WEBVSP_SHAPE_MEASUREMENT {

  /**
   * Measures bounds, moments, and evenly spaced samples in the original vertex order.
   * @param {object[]} points
   * @param {number} stride
   * @returns {object}
   */
  static measureCoordinates(points, stride) {
    if(!(points instanceof Float32Array) || points.length % stride !== 0) {
      throw new Error('Incomplete coordinate buffer');
    }
    const count = points.length / stride;
    const min = Array(stride).fill(count > 0 ? Infinity : 0);
    const max = Array(stride).fill(count > 0 ? -Infinity : 0);
    const mean = Array(stride).fill(0);
    const rms = Array(stride).fill(0);
    points.forEach((value, index) => {
      if(!Number.isFinite(value)) {
        throw new Error('Nonfinite coordinate at ' + index);
      }
      const axis = index % stride;
      min[axis] = Math.min(min[axis], value);
      max[axis] = Math.max(max[axis], value);
      mean[axis] += value;
      rms[axis] += value * value;
    });
    const sampleCount = Math.min(64, count);
    const samples = [];
    for(let index = 0; index < sampleCount; index += 1) {
      const point = Math.round(index * (count - 1) / Math.max(sampleCount - 1, 1));
      samples.push(...points.subarray(point * stride, (point + 1) * stride));
    }
    const n = Math.max(1, count);
    return { count, min, max, mean: mean.map((sum) => sum / n), rms: rms.map((sum) => Math.sqrt(sum / n)), samples };
  }

  /**
   * Encodes triangle and line indices in the baseline's platform-independent byte order.
   * @param {ArrayLike<number>} indices
   * @returns {Uint8Array<ArrayBuffer>}
   */
  static topologyBytes(indices) {
    const buffer = new Uint8Array(indices.length * 4);
    const view = new DataView(buffer.buffer);
    indices.forEach((value, index) => view.setUint32(index * 4, value, true));
    return buffer;
  }
}

export const { measureCoordinates, topologyBytes } = WEBVSP_SHAPE_MEASUREMENT;
