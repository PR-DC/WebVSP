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

const readJson = (filePath) => JSON.parse(fs.readFileSync(filePath, 'utf8'));

const readCargoDependencies = (cargoToml) => {
  const content = fs.readFileSync(cargoToml, 'utf8');
  const lines = content.split(/\r?\n/);
  const deps = [];
  let inDeps = false;
  for(const raw of lines) {
    const line = raw.trim();
    if(!line || line.startsWith('#')) {
      continue;
    }
    if(line.startsWith('[')) {
      inDeps = line === '[dependencies]';
      continue;
    }
    if(!inDeps) {
      continue;
    }
    const match = /^([A-Za-z0-9_-]+)\s*=/.exec(line);
    if(match) {
      deps.push(match[1]);
    }
  }
  return deps;
};

const uniqueByName = (items) => {
  const seen = new Set();
  return items.filter((item) => {
    const key = item.name.toLowerCase();
    if(seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
};

const packageJson = readJson(path.join(repoRoot, 'package.json'));
const cargoToml = path.join(repoRoot, 'rust', 'Cargo.toml');
const rustDeps = fs.existsSync(cargoToml) ? readCargoDependencies(cargoToml) : [];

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
  })),
  ...rustDeps.map((name) => ({
    name,
    url: `https://crates.io/crates/${name}`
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
    { name: 'TypeScript', url: 'https://www.typescriptlang.org' },
    { name: 'Rust', url: 'https://www.rust-lang.org' },
    { name: 'WebAssembly', url: 'https://webassembly.org' }
  ],
  usedProjects
};

const outPath = path.join(repoRoot, 'src', 'renderer', 'ui', 'info-data.ts');
const output =
  `/**\n` +
  ` * @file WebVSP generated application information module\n` +
  ` * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>\n` +
  ` * PR-DC, Republic of Serbia\n` +
  ` * info@pr-dc.com\n` +
  ` * @version 0.1.0\n` +
  ` */\n\n` +
  `export type InfoData = {\n` +
  `  app: { name: string; version: string; inspiredBy: { name: string; url: string } };\n` +
  `  repository: { name: string; url: string };\n` +
  `  stack: Array<{ name: string; url: string }>;\n` +
  `  usedProjects: Array<{ name: string; url: string }>;\n` +
  `};\n\n` +
  `export const infoData: InfoData = ${JSON.stringify(infoData, null, 2)};\n`;

fs.writeFileSync(outPath, output, 'utf8');
console.log(`Generated ${path.relative(repoRoot, outPath)}`);
