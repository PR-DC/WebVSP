/**
 * @file WebVSP check translations script
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const translationsDir = path.join(__dirname, '..', 'src', 'renderer', 'i18n');
const baseLanguage = 'en';

const loadDictionary = (filePath) => {
  const source = fs.readFileSync(filePath, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 }
  });
  const mod = { exports: {} };
  const fn = new Function('exports', 'require', 'module', '__filename', '__dirname', outputText);
  fn(mod.exports, require, mod, filePath, path.dirname(filePath));
  const dictionary = Object.values(mod.exports).find((value) => value && typeof value === 'object');
  if(!dictionary) {
    throw new Error(`No dictionary exported from ${filePath}`);
  }
  return dictionary;
};

const files = fs.readdirSync(translationsDir).filter((file) => file.endsWith('.ts'));

if(!files.includes(`${baseLanguage}.ts`)) {
  console.error(`Missing base language file ${baseLanguage}.ts in ${translationsDir}`);
  process.exit(1);
}

const dictionaries = files.map((file) => {
  const lang = path.parse(file).name;
  const dict = loadDictionary(path.join(translationsDir, file));
  return { lang, keys: new Set(Object.keys(dict)) };
});

const base = dictionaries.find((entry) => entry.lang === baseLanguage);
const baseKeys = base.keys;
let hasIssues = false;

dictionaries
  .filter((entry) => entry.lang !== baseLanguage)
  .forEach(({ lang, keys }) => {
    const missing = [...baseKeys].filter((key) => !keys.has(key));
    const extra = [...keys].filter((key) => !baseKeys.has(key));

    if(!missing.length && !extra.length) {
      console.log(`${lang}: OK`);
      return;
    }
    hasIssues = true;
    console.log(`${lang}:`);
    if(missing.length) {
      console.log(`  Missing (${missing.length}): ${missing.join(', ')}`);
    }
    if(extra.length) {
      console.log(`  Extra   (${extra.length}): ${extra.join(', ')}`);
    }
  });

if(!hasIssues) {
  console.log('All translation keys are aligned.');
} else {
  process.exit(1);
}
