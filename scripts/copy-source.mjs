/**
 * @file Copies the executable JavaScript source into the desktop or browser distribution.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * @license LGPL-3.0-or-later
 */

import { copyFile, mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';

/** Stages the application modules in the appropriate distribution directory. */
class WEBVSP_SOURCE_BUILD {

  /**
   * Copies the requested application's JavaScript sources.
   * @param {string} target Distribution target.
   */
  async run(target) {
    if(target === 'main') {
      const destination = path.join('dist', 'main');
      await mkdir(destination, { recursive: true });
      const entries = await readdir('src', { withFileTypes: true });
      await Promise.all(entries.filter((entry) => entry.isFile() && (/\.[cm]?js$/.test(entry.name) || entry.name === 'model.schema.json'))
        .map((entry) => copyFile(path.join('src', entry.name), path.join(destination, entry.name))));
    } else if(target === 'renderer' || target === 'web') {
      await this.copyModules(path.join('src', 'renderer'), path.join('dist', target));
    } else {
      throw new Error('Expected a build target of main, renderer, or web.');
    }
  }

  /**
   * Copies JavaScript modules recursively, preserving module-relative imports.
   * @param {string} source Source directory.
   * @param {string} destination Distribution directory.
   */
  async copyModules(source, destination) {
    const entries = await readdir(source, { withFileTypes: true });
    await mkdir(destination, { recursive: true });
    await Promise.all(entries.map(async (entry) => {
      const from = path.join(source, entry.name);
      const to = path.join(destination, entry.name);
      if(entry.isDirectory()) {
        await this.copyModules(from, to);
      } else if(entry.isFile() && entry.name.endsWith('.js')) {
        await copyFile(from, to);
      }
    }));
  }
}

await new WEBVSP_SOURCE_BUILD().run(process.argv[2]);
