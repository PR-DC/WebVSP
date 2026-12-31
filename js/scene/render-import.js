/**
 * @file Validate a panorama before storing it in project history.
 * @license LGPL-3.0-or-later
 */

import { decodeEnvironment } from './render-hdr.js';

self.addEventListener('message', ({ data }) => {
  try {
    decodeEnvironment(data);
    self.postMessage(true);
  } catch {
    self.postMessage(false);
  }
});
