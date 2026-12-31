/**
 * @file Decode project Radiance panoramas off the UI thread.
 * @license LGPL-3.0-or-later
 */

import { HDRLoader } from '../vendor/HDRLoader.js';

/**
 * Validates and decodes a Radiance environment.
 */
class WEBVSP_RENDER_HDR {

  /**
   * Checks dimensions before HDRLoader allocates its floating point output.
   * @param {string} data Embedded base64 RGBE data.
   * @returns {object} Three.js HDRLoader pixels in half-float format.
   */
  static decodeEnvironment(data) {
    if(!data || data.length > 22369624) throw new RangeError('HDR');
    const bytes = Uint8Array.from(atob(data), (ch) => ch.charCodeAt(0));
    const header = new TextDecoder().decode(bytes.subarray(0, 4096));
    const size = /^-Y\s+(\d+)\s+\+X\s+(\d+)\r?\n/m.exec(header);
    if(!size || +size[1] < 1 || +size[2] < 1 || +size[1] > 2048 || +size[2] > 4096) throw new RangeError('HDR');
    const image = new HDRLoader().parse(bytes.buffer);
    if(image.data.length !== image.width * image.height * 4) throw new RangeError('HDR');
    return image;
  }
}

export const { decodeEnvironment } = WEBVSP_RENDER_HDR;
