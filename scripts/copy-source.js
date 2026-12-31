/**
 * @file Copies the executable JavaScript source into the desktop or browser distribution.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * @license LGPL-3.0-or-later
 */

import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Stages the application modules in the appropriate distribution directory.
 */
class WEBVSP_SOURCE_BUILD {

  /**
   * Copies the requested application's JavaScript sources.
   * @param {string} target Distribution target.
   * @returns {Promise<void>}
   */
  async run(target) {
    const mainFiles = ['cli.js', 'json-ipc.js', 'main.js', 'preload.js', 'preview.js', 'project-validation.js'];
    if(!['main', 'renderer', 'web'].includes(target)) throw new Error('Expected a build target of main, renderer, or web.');
    const dir = path.join('dist', target);
    await mkdir(dir, { recursive: true });
    // Each distribution is self-contained. Keep the public catalog URL at
    // the web root and resolve the same local file in both desktop processes.
    await copyFile('docs/documentation.json', path.join(dir, 'documentation.json'));
    const reference = await readFile('js/documentation.js', 'utf8');
    await writeFile(path.join(dir, 'documentation.js'), reference.replace('../docs/documentation.json', './documentation.json'));
    if(target === 'web') {
      // The static site serves each document and both JSON files at its root.
      await copyFile('model.schema.json', path.join(dir, 'model.schema.json'));
      for(const file of ['tools.md', 'model-properties.md', 'model-format.md', 'buildability-policy.md', 'mass-properties.md']) {
        const markdown = await readFile(path.join('docs', file), 'utf8');
        await writeFile(path.join(dir, file), markdown.replaceAll('(../model.schema.json)', '(model.schema.json)'));
      }
    }
    if(target === 'main') {
      const destination = path.join('dist', 'main');
      const schemaDestination = path.join('dist', 'model.schema.json');
      // Project migration and report serialization also run in the browser.
      const shared = ['geometry/legacy-mass-settings.js', 'geometry/mass-csv.js'];
      await mkdir(path.join(destination, 'geometry'), { recursive: true });
      await Promise.all([...mainFiles, ...shared].map((name) => copyFile(path.join('js', name), path.join(destination, name))));
      await copyFile('model.schema.json', schemaDestination);
    } else {
      await this.copyModules('js', dir, new Set([...mainFiles, 'documentation.js']));
    }
  }

  /**
   * Copies JavaScript modules recursively, preserving module-relative imports.
   * @param {string} source Source directory.
   * @param {string} destination Distribution directory.
   * @param {Set<string>} [excludedFiles=new Set()]
   * @returns {Promise<void>}
   */
  async copyModules(source, destination, excludedFiles = new Set()) {
    const entries = await readdir(source, { withFileTypes: true });
    await mkdir(destination, { recursive: true });
    await Promise.all(entries.map(async (entry) => {
      const from = path.join(source, entry.name);
      const to = path.join(destination, entry.name);
      if(entry.isDirectory()) {
        await this.copyModules(from, to);
      } else if(entry.isFile() && entry.name.endsWith('.js') && !excludedFiles.has(entry.name)) {
        await copyFile(from, to);
      }
    }));
  }
}

await new WEBVSP_SOURCE_BUILD().run(process.argv[2]);
