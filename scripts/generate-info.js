/**
 * @file WebVSP generate info script
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');

/**
 * Collects application and dependency metadata for the information panel.
 */
class WEBVSP_GENERATE_INFO {

  /**
   * Reads and decodes a UTF-8 project metadata file.
   * @param {string} filePath
   * @returns {object}
   */
  static readJson(filePath) {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  }

  /**
   * Keeps the first project for each case-insensitive dependency name.
   * @param {object[]} items
   * @returns {object[]}
   */
  static uniqueByName(items) {
    const seen = new Set();
    return items.filter((item) => {
      const key = item.name.toLowerCase();
      if(seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
  }
}

const { readJson, uniqueByName } = WEBVSP_GENERATE_INFO;

const packageJson = readJson(path.join(repoRoot, 'package.json'));

const npmDeps = Object.keys(packageJson.dependencies ?? {});
const npmDevDeps = Object.keys(packageJson.devDependencies ?? {});

const usedProjects = uniqueByName([
  ...npmDeps.map((name) => ({
    name,
    url: `https://www.npmjs.com/package/${name}`
  })),
  ...npmDevDeps.map((name) => ({
    name,
    url: `https://www.npmjs.com/package/${name}`
  }))
]).sort((a, b) => a.name.localeCompare(b.name));

const productName = packageJson.build?.productName ?? packageJson.productName ?? packageJson.name ?? 'WebVSP';
const appVersion = packageJson.version ?? '0.0.0';

const infoData = {
  app: {
    name: productName,
    version: appVersion,
    inspiredBy: {
      name: 'OpenVSP',
      url: 'https://openvsp.org'
    }
  },
  repository: {
    name: 'PR-DC/WebVSP',
    url: 'https://github.com/PR-DC/WebVSP'
  },
  stack: [
    { name: 'JavaScript', url: 'https://developer.mozilla.org/docs/Web/JavaScript' },
    { name: 'C++', url: 'https://isocpp.org' },
    { name: 'Emscripten', url: 'https://emscripten.org' },
    { name: 'WebAssembly', url: 'https://webassembly.org' }
  ],
  usedProjects
};

const outPath = path.join(repoRoot, 'js', 'ui', 'info-data.js');
const output =
  `/**\n` +
  ` * @file WebVSP generated application information module\n` +
  ` * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>\n` +
  ` * PR-DC, Republic of Serbia\n` +
  ` * info@pr-dc.com\n` +
  ` * @version 0.1.0\n` +
  ` */\n\n` +
  `export const infoData = ${JSON.stringify(infoData, null, 2)};\n`;

fs.writeFileSync(outPath, output, 'utf8');
console.log(`Generated ${path.relative(repoRoot, outPath)}`);
