/**
 * @file Package completed camera PNGs or lossless turntable animations off the editor thread.
 * @license LGPL-3.0-or-later
 */

import { zipSync } from '../vendor/fflate.module.js';

const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let crc = index;
  for(let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  return crc;
});

/**
 * Encodes a sequence of rendered frames.
 */
class WEBVSP_RENDER_ARCHIVE {

  /**
   * Creates a PNG chunk with its big-endian length and CRC-32.
   * @param {string} type Four ASCII characters.
   * @param {Uint8Array} data Payload.
   * @returns {Uint8Array} Serialized chunk.
   */
  static chunk(type, data) {
    const bytes = new Uint8Array(data.length + 12);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, data.length);
    bytes.set(new TextEncoder().encode(type), 4);
    bytes.set(data, 8);
    let crc = 0xffffffff;
    for(let i = 4; i < bytes.length - 4; i++) crc = crcTable[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
    view.setUint32(bytes.length - 4, crc ^ 0xffffffff);
    return bytes;
  }

  /**
   * Retains the browser's compressed PNG scanlines. Every full frame replaces
   * the preceding frame, including any transparent pixels. Zero plays loops.
   * @param {Blob[]} frames Equal-sized RGBA PNG images.
   * @param {number} fps Frames per second.
   * @returns {Promise<Blob>} Animated PNG, with the first frame as fallback.
   */
  static async animation(frames, fps) {
    const parts = [];
    let sequence = 0;
    let header;
    for(const frame of frames) {
      const bytes = new Uint8Array(await frame.arrayBuffer());
      const view = new DataView(bytes.buffer);
      const first = !header;
      if(first) {
        header = bytes.slice(16, 29);
        const control = new DataView(new ArrayBuffer(8));
        control.setUint32(0, frames.length);
        parts.push(bytes.slice(0, 33), WEBVSP_RENDER_ARCHIVE.chunk('acTL', new Uint8Array(control.buffer)));
      } else if(header.some((value, index) => bytes[index + 16] !== value)) {
        throw new Error('PNG');
      }
      const info = new DataView(new ArrayBuffer(26));
      info.setUint32(0, sequence++);
      info.setUint32(4, view.getUint32(16));
      info.setUint32(8, view.getUint32(20));
      info.setUint16(20, 1);
      info.setUint16(22, fps);
      parts.push(WEBVSP_RENDER_ARCHIVE.chunk('fcTL', new Uint8Array(info.buffer)));
      for(let offset = 33; offset + 12 <= bytes.length;) {
        const length = view.getUint32(offset);
        const end = offset + length + 12;
        if(view.getUint32(offset + 4) === 0x49444154) {
          if(first) parts.push(bytes.subarray(offset, end));
          else {
            const data = new Uint8Array(length + 4);
            new DataView(data.buffer).setUint32(0, sequence++);
            data.set(bytes.subarray(offset + 8, end - 4), 4);
            parts.push(WEBVSP_RENDER_ARCHIVE.chunk('fdAT', data));
          }
        }
        offset = end;
      }
    }
    parts.push(WEBVSP_RENDER_ARCHIVE.chunk('IEND', new Uint8Array()));
    return new Blob(parts, { type: 'image/apng' });
  }
}

self.addEventListener('message', async ({ data: { frames, names, fps } }) => {
  try {
    if(fps) self.postMessage(await WEBVSP_RENDER_ARCHIVE.animation(frames, fps));
    else {
      const files = {};
      for(const [i, frame] of frames.entries()) {
        const name = names[i].replace(/[^\p{L}\p{N} _.-]/gu, '_');
        files[String(i + 1).padStart(3, '0') + '-' + name + '.png'] = new Uint8Array(await frame.arrayBuffer());
      }
      self.postMessage(new Blob([zipSync(files, { level: 0 })], { type: 'application/zip' }));
    }
  } catch {
    self.postMessage(null);
  }
});
