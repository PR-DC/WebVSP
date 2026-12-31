/**
 * @file Supplies deterministic Electron file-picker responses and reads the resulting test files.
 * @license LGPL-3.0-or-later
 */

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const titles = {
  'Save WebVSP File': 'wvsp',
  'Export STL': 'stl',
  'Save PNG': 'png',
  'Render cameras (ZIP)': 'zip',
  'Render turntable (APNG)': 'apng',
  'Export GLB': 'glb'
};

/**
 * Supplies deterministic file selections at the native dialog boundary.
 */
export class WEBVSP_TEST_DIALOGS {

  /**
   * Keeps saved projects and exported meshes inside the test's temporary Electron profile.
   * @param {string} directory
   */
  constructor(directory) {
    this.directory = directory;
    this.fixture = null;
    this.externalLinks = [];
    this.completedArtifacts = new Set();
  }

  /**
   * Captures shell launch requests without opening browsers during the GUI run.
   * @param {string} url
   * @returns {Promise<void>}
   */
  async openExternal(url) {
    this.externalLinks.push(url);
  }

  /**
   * Queues a checked-in fixture for the next Open action.
   * @param {string} name
   * @returns {void}
   */
  selectProjectFixture(name) {
    if(name !== 'human-baselines') {
      throw new Error('Unknown GUI project fixture');
    }
    this.fixture = fileURLToPath(new URL('../fixtures/human-baselines.wvsp', import.meta.url));
  }

  /**
   * Selects the appropriate destination without appending the extension Electron suggests.
   * @param {object} _window
   * @param {object} options
   * @returns {Promise<object>}
   */
  async showSaveDialog(_window, options) {
    if(options.title === 'Export mass properties' && options.filters[0].extensions.join() === 'csv,json') {
      const name = options.defaultPath === 'selection.csv' ? 'gui-json.JSON' : 'gui-csv';
      return { canceled: false, filePath: path.join(this.directory, name) };
    }
    const kind = Object.hasOwn(titles, options.title) && titles[options.title];
    if(!kind || !options.filters?.[0].extensions.includes(kind)) {
      throw new Error('Unexpected save dialog: ' + options.title);
    }
    return { canceled: false, filePath: path.join(this.directory, 'gui-' + kind) };
  }

  /**
   * Selects the project persisted by the Save button.
   * @param {object} _window
   * @param {object} options
   * @returns {Promise<object>}
   */
  async showOpenDialog(_window, options) {
    if(options.title !== 'Open WebVSP File' || !options.filters?.[0].extensions.includes('wvsp')) {
      throw new Error('Unexpected open dialog: ' + options.title);
    }
    const filename = this.fixture ?? path.join(this.directory, 'gui-wvsp.wvsp');
    this.fixture = null;
    return { canceled: false, filePaths: [filename] };
  }

  /**
   * Records completion only after Electron's file write has finished.
   * @param {string} filename
   * @param {unknown} data
   * @param {object} options
   * @returns {Promise<void>}
   */
  async writeArtifact(filename, data, options) {
    this.completedArtifacts.delete(filename);
    await writeFile(filename, data, options);
    this.completedArtifacts.add(filename);
  }

  /**
   * Returns only the requested GUI output, once the real Electron file operation writes it.
   * @param {string} kind
   * @returns {Promise<Uint8Array<ArrayBuffer> | null>}
   */
  async readArtifact(kind) {
    if(![...Object.values(titles), 'csv', 'json'].includes(kind)) {
      throw new Error('Unknown GUI test artifact');
    }
    const filename = path.join(this.directory, 'gui-' + kind + '.' + (kind === 'json' ? 'JSON' : kind));
    if(!this.completedArtifacts.has(filename)) {
      return null;
    }
    this.completedArtifacts.delete(filename);
    return Uint8Array.from(await readFile(filename));
  }
}
