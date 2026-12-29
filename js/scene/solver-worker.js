/** @file Decode selected local files away from the editor event loop. */
import { WEBVSP_SOLVER_DATA } from './solver-data.js';

self.addEventListener('message', async ({ data: { file, results } }) => {
  try {
    if(results) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const tables = WEBVSP_SOLVER_DATA.index(bytes);
      // Transfer compact tables instead of structured-cloning hundreds of thousands
      // of Map entries. Retain sparse maps for decks with widely spaced IDs.
      const transfer = [bytes.buffer];
      const packed = new Map();
      for(const table of tables) {
        const offsets = table.offsets;
        if(!packed.has(offsets)) {
          let max = 0;
          for(const id of offsets.keys()) {
            max = Math.max(max, id);
          }
          if(max < offsets.size * 4 && bytes.length <= 0xffffffff) {
            const entries = new Uint32Array(max + 1);
            for(const [id, offset] of offsets) {
              entries[id] = offset;
            }
            transfer.push(entries.buffer);
            packed.set(offsets, entries);
          } else {
            packed.set(offsets, offsets);
          }
        }
        table.offsets = packed.get(offsets);
      }
      self.postMessage({ bytes, tables }, transfer);
    } else {
      self.postMessage(WEBVSP_SOLVER_DATA.geometry(await file.text()));
    }
  } catch(error) {
    self.postMessage({ error: error.message });
  }
});
