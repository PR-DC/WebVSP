/**
 * @file WebVSP check translations script
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const translationsDir = path.join(__dirname, '..', 'js', 'i18n');
const baseLanguage = 'en';

/**
 * Reads translation modules for the dictionary consistency check.
 */
class WEBVSP_CHECK_TRANSLATIONS {

  /**
   * Loads the dictionary.
   * @param {string} filePath
   * @returns {Promise<unknown>}
   */
  static async loadDictionary(filePath) {
    const module = await import(pathToFileURL(filePath).href);
    const dictionary = Object.values(module).find((value) => value && typeof value === 'object');
    if(!dictionary) {
      throw new Error(`No dictionary exported from ${filePath}`);
    }
    return dictionary;
  }
}

const { loadDictionary } = WEBVSP_CHECK_TRANSLATIONS;

const files = fs.readdirSync(translationsDir).filter((file) => file.endsWith('.js'));

if(!files.includes(`${baseLanguage}.js`)) {
  console.error(`Missing base language file ${baseLanguage}.js in ${translationsDir}`);
  process.exit(1);
}

const dictionaries = await Promise.all(files.map(async (file) => {
  const lang = path.parse(file).name;
  const dict = await loadDictionary(path.join(translationsDir, file));
  return { lang, keys: new Set(Object.keys(dict)) };
}));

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
