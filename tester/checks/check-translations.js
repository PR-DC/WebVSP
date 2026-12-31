/**
 * @file Checks localization coverage in the dictionaries and editor source.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'acorn';
import { parseFragment } from 'parse5';
import { cppToken } from './cpp-tokens.js';
import { WEBVSP_PROJECT_SOURCES } from './project-sources.js';
import { CROSS_SECTION_TYPE_IDS } from '../../js/geometry/cross-section-constants.js';
import { en } from '../../js/i18n/en.js';
import { getLanguageOptions, translatedAttributes } from '../../js/i18n.js';

const source = fileURLToPath(new URL('../../js/', import.meta.url));
const technical = new Set([
  'WebVSP', 'BMI', 'BMI %', 'X CG', 'Y CG', 'Z CG', 'Ixx', 'Iyy', 'Izz', 'Ixy', 'Ixz', 'Iyz',
  'Alpha', 'Beta 3/4', 'r0', 'CLi', 'C/R', 'C_T/R', 'C_P/R', 'Delta X/C', 'Delta Y/C', 'Theta', 'AR',
  'AC25.773', 'VKT Epsilon', 'VKT Kappa', 'VKT Tau', 'X', 'Y', 'Radial/R', 'T/C', 'Haack / Von Kármán',
  'Pos', 'Rot', 'X Rot', 'Y Rot', 'Z Rot'
]);

// Reviewed cognates and shared engineering terms. No exception applies to an explanation.
const shared = {
  de: ['Jade', 'Obsidian', 'Bronze', 'Gold', 'Linear', 'Station', 'Radius', 'Ellipsoid', 'Propeller', 'Operation',
    'Version', 'Pose', 'Plan', 'Arm', 'Name', 'Material', 'Planar', 'Axial', 'Axial N', 'Ellipse', 'Tangential',
    'Exponent', 'Ogive', 'Spoiler'],
  es: ['Jade', 'Material', 'Axial', 'Axial N', 'General', 'Color', 'Flap'],
  fr: ['Jade', 'Bronze', 'Station', 'Version', 'Pose', 'Plan', 'Axial', 'Axial N', 'Ellipse', 'Ogive', 'Turquoise',
    'Chrome', 'Notifications', 'Construction', 'Fuselage', 'Primitive', 'Image', 'Union', 'Projection', 'Perspective',
    'Triangles', 'Volume', 'Mode', 'Tessellation', 'Angle', 'Sections', 'Section', 'Type', 'Point', 'Super-Ellipse',
    'Rectangle', 'Texture', 'Aileron'],
  it: ['Spoiler', 'Flap', 'Volume', 'Texture', 'Area'],
  pt: ['Jade', 'Bronze', 'Linear', 'Pose', 'Material', 'Axial', 'Axial N', 'Spoiler', 'Flap', 'Volume', 'Aileron', 'Cone'],
  'sr-Latn': ['Plan', 'Model', 'Info', 'Disk', 'Gen']
};
const symbols = new Set(['WebVSP', 'X', 'Y', 'Z', 'XY', 'XZ', 'YZ', '63A', '64A', '65A', 'PID',
  'C0', 'C1', 'C2', 'Nastran / MYSTRAN · DAT, BDF, PCH', 'PostNastran / PostMystran',
  'GRID', 'EID', 'MID', 'MAT', 'ms', 'S', 'R', 'I', 'k', 'CSV', 'JSON']);
const languageNames = new Set(getLanguageOptions().map(({ label }) => label));

/**
 * Validates source text without the runtime's intentional English fallback.
 */
export class WEBVSP_CHECK_TRANSLATIONS {

  /**
   * Checks source and translated dictionaries, including interpolation tokens.
   * @param {string} lang Locale code.
   * @param {Record<string,string>} dictionary Actual locale, without fallback.
   * @param {Record<string,string>} [base=en] Reference keys and messages.
   * @returns {string[]} Errors identified by locale and key.
   */
  static dictionary(lang, dictionary, base = en) {
    const errors = [];
    const normalize = (s) => s.trim().replace(/\s+/g, ' ').replace(/[.!?…]+$/u, '').toLowerCase();
    const slots = (s) => (s.match(/\{[\w.]+\}/g) ?? []).sort().join();
    for(const key of new Set([...Object.keys(base), ...Object.keys(dictionary)])) {
      const original = base[key];
      const value = dictionary[key];
      const where = lang + ' ' + key;
      if(!Object.hasOwn(base, key)) errors.push(where + ' extra key');
      else if(!Object.hasOwn(dictionary, key)) errors.push(where + ' missing key');
      else if(typeof value !== 'string' || !value.trim() || value.trim() === key ||
        /^(?:TODO|TBD|FIXME|placeholder)$/i.test(value.trim())) errors.push(where + ' empty or placeholder');
      else if(/\uFFFD|⁇/.test(value)) errors.push(where + ' damaged text');
      else if(lang === 'sr-Cyrl' && /[a-z]/i.test(value) && !/\p{Script=Cyrillic}/u.test(value) && !technical.has(value)) {
        errors.push(where + ' expected Serbian Cyrillic');
      } else if(slots(original) !== slots(value)) errors.push(where + ' inconsistent placeholders');
      else if(lang !== 'en' && normalize(value) === normalize(original) &&
        (key.startsWith('tip.') || !(technical.has(original) || shared[lang]?.includes(original)))) {
        errors.push(where + ' copied English text ' + value);
      }
    }
    return errors;
  }

  /**
   * Checks literal captions, translated attributes and nested text in DOM templates.
   * @param {string} html Source markup or a generated HTML fragment.
   * @param {string} file Diagnostic location.
   * @returns {string[]} Unknown keys and untranslated interface text.
   */
  static markup(html, file) {
    const errors = [];
    const visit = (node) => {
      if(['script', 'style'].includes(node.tagName)) return;
      const attrs = Object.fromEntries((node.attrs ?? []).map(({ name, value }) => [name, value]));
      const location = file + ':' + (node.sourceCodeLocation?.startLine ?? 1);
      const check = (text, attr) => {
        const value = text.trim();
        if(Object.hasOwn(attrs, attr)) {
          const key = attrs[attr];
          if(!Object.hasOwn(en, key) && key !== '@') errors.push(location + ' unknown ' + attr + ' ' + key);
        } else if(/\p{L}/u.test(value) && !symbols.has(value) && !/^#[\da-f]{6}$/i.test(value) &&
          !(node.tagName === 'option' && languageNames.has(value))) {
          errors.push(location + ' untranslated ' + attr + ' ' + value);
        }
      };
      for(const name of translatedAttributes) {
        // Option values and editable field values are model data, not captions.
        if(name === 'value' && !(node.tagName === 'input' && /^(button|submit|reset)$/.test(attrs.type))) continue;
        check(attrs[name] ?? '', 'data-i18n-' + name);
      }
      const children = node.childNodes ?? [];
      check(children.filter((n) => n.nodeName === '#text').map((n) => n.value).join('').trim(), 'data-i18n');
      children.forEach(visit);
      if(node.content) visit(node.content);
    };
    visit(parseFragment(html, { sourceCodeLocationInfo: true }));
    return errors;
  }

  /**
   * Checks JavaScript string literals at UI output sites without treating model
   * values, selector strings, CSS or diagnostic logs as interface labels.
   * @param {string} code Source module.
   * @param {string} file Diagnostic location.
   * @returns {string[]} Missing literal keys, duplicate entries and untranslated text.
   */
  static javascript(code, file) {
    const tree = parse(code, { ecmaVersion: 'latest', sourceType: 'module', locations: true });
    const errors = [];
    // Follow local string constants into labels, respecting nested blocks and function parameters.
    const blocks = [];
    const literal = (node) => {
      if(node?.type === 'Identifier') {
        for(let i = blocks.length - 1; i >= 0; i--) {
          if(blocks[i].has(node.name)) return blocks[i].get(node.name);
        }
      }
      if(node?.type === 'TemplateLiteral' && !node.expressions.length) return node.quasis[0].value.cooked ?? '';
      return node?.type === 'Literal' && typeof node.value === 'string' ? node.value : '';
    };
    const name = (node) => node?.computed ? literal(node.property) : node?.property?.name;
    const pieces = (node) => {
      if(!node) return [];
      if(node.type === 'TemplateLiteral') return node.quasis.map((p) => p.value.cooked ?? '');
      if(node.type === 'ConditionalExpression') return [...pieces(node.consequent), ...pieces(node.alternate)];
      if(['LogicalExpression', 'BinaryExpression'].includes(node.type)) return [...pieces(node.left), ...pieces(node.right)];
      return [literal(node)];
    };
    const visit = (node) => {
      const where = file + ':' + node.loc.start.line;
      const scoped = node.type === 'Program' || node.type === 'BlockStatement' || Array.isArray(node.params);
      if(scoped) {
        blocks.push(new Map((node.params ?? []).map((param) => [param.name ?? param.left?.name, ''])));
      }
      if(node.type === 'VariableDeclaration') {
        for(const { id, init } of node.declarations) {
          if(id.type === 'Identifier') blocks.at(-1).set(id.name, node.kind === 'const' ? literal(init) : '');
        }
      }
      const check = (expression) => {
        for(const part of pieces(expression)) {
          const value = part.replace(/[·:]/g, '').trim();
          if(/\p{L}/u.test(value) && !symbols.has(value) && !value.includes('<')) errors.push(where + ' untranslated ' + part);
        }
      };
      const key = (id) => {
        if(id && !Object.hasOwn(en, id)) errors.push(where + ' unknown translation ' + id);
      };
      if(node.type === 'ObjectExpression' && file.startsWith('i18n/')) {
        const keys = new Set();
        for(const prop of node.properties) {
          const id = literal(prop.key);
          if(id && keys.has(id)) errors.push(where + ' duplicate key ' + id);
          keys.add(id);
        }
      }
      if(node.type === 'CallExpression' || node.type === 'NewExpression') {
        const method = name(node.callee) || node.callee.name;
        const [first, second] = node.arguments;
        if(method === 't' || (method === 'setAttribute' && literal(first).startsWith('data-i18n'))) {
          const arg = method === 't' ? first : second;
          if(arg?.type === 'ConditionalExpression') {
            key(literal(arg.consequent));
            key(literal(arg.alternate));
          } else key(literal(arg));
        }
        if(method === 'setAttribute' && translatedAttributes.includes(literal(first)) && literal(first) !== 'value') check(second);
        if(['Option', 'createTextNode', 'setCustomValidity', 'alert', 'confirm', 'prompt', 'fillText', 'strokeText'].includes(method)) check(first);
        if(['append', 'prepend', 'replaceChildren', 'before', 'after', 'replaceWith'].includes(method)) node.arguments.forEach(check);
        if(method === 'insertAdjacentText') check(second);
      }
      if(node.type === 'AssignmentExpression') {
        const property = name(node.left);
        if(['textContent', 'innerText', 'title', 'ariaLabel', 'ariaDescription', 'placeholder', 'alt', 'innerHTML', 'outerHTML'].includes(property)) check(node.right);
        if(/^i18n(?:Title|Placeholder|AriaLabel|AriaDescription|Value|Alt)?$/.test(property)) key(literal(node.right));
      }
      if(node.type === 'Property' && ['title', 'description', 'placeholder', 'ariaLabel'].includes(node.key.name)) check(node.value);
      if(!file.startsWith('i18n/') && ['Literal', 'TemplateLiteral'].includes(node.type)) {
        const html = pieces(node).join('@');
        if(/<\/[a-z]|<(?:input|img|br|hr)\b/i.test(html)) errors.push(...this.markup(html, where));
      }
      for(const item of Object.values(node)) {
        if(Array.isArray(item)) item.forEach((entry) => { if(entry?.type) visit(entry); });
        else if(item?.type) visit(item);
      }
      if(scoped) blocks.pop();
    };
    visit(tree);
    return errors;
  }

  /**
   * Native kernels return data and registered message keys. The renderer
   * translates those keys so a language switch never requires a new mesh.
   * @param {string} code C++ source or header, including preprocessor macros.
   * @param {string} file Project-relative path for diagnostics.
   * @returns {string[]} Hardcoded messages and unknown translation keys.
   */
  static cpp(code, file) {
    const errors = [];
    const tokens = [...code.matchAll(cppToken)].filter(([word]) => !word.startsWith('//') && !word.startsWith('/*'));
    const quoted = /^(?:u8|[uUL])?R?"/;
    let sectionTable = false;
    for(let i = 0; i < tokens.length; i++) {
      if(tokens[i][0] === '}') sectionTable = false;
      if(!quoted.test(tokens[i][0])) continue;
      const start = tokens[i].index;
      // The longest binding prefix is ". template call < val > (".
      const prefix = tokens.slice(Math.max(0, i - 7), i).map(([word]) => word).join(' ');
      // Adjacent literals concatenate even across comments and line breaks.
      let value = '';
      for(;;) {
        const [text, delimiter] = tokens[i];
        value += delimiter === undefined
          ? text.slice(text.indexOf('"') + 1, -1).replace(/\\\r?\n/g, '')
          : text.slice(text.indexOf('(') + 1, -delimiter.length - 2);
        if(!quoted.test(tokens[i + 1]?.[0])) break;
        i++;
      }
      if(/# (?:include|include_next|import)$/.test(prefix) || (/\bextern$/.test(prefix) && /^(?:C|C\+\+)$/.test(value))) continue;
      // Only the first argument is an API name. In result.set("error", ...),
      // the second argument still has to be a registered key.
      if(/^[A-Za-z_]\w*$/.test(value)) {
        if(tokens[i + 1]?.[0] === ',' && /(?:emscripten :: function|\. set) \($/.test(prefix)) continue;
        if(/\. (?:template )?call < val > \($/.test(prefix)) continue;
      }
      // A geometry ID like "point" is still untranslated when used as a label.
      if(prefix.endsWith('section_names [ ] = {')) sectionTable = true;
      if(Object.hasOwn(CROSS_SECTION_TYPE_IDS, value) &&
        (sectionTable || /\bname (?:=|[!=] =)$|\bsection_names \[ \w+ \] :$/.test(prefix))) continue;
      if(Object.hasOwn(en, value)) continue;
      if(!/\p{L}/u.test(value.replace(/\\[abfnrtv]/g, ''))) continue;
      const line = code.slice(0, start).split('\n').length;
      const reason = /^[\w-]+(?:\.[\w-]+)+$/.test(value) ? 'unknown translation key' : 'hardcoded C++ text';
      errors.push(file + ':' + line + ' ' + reason + ' ' + JSON.stringify(value) +
        ' — return a registered translation key and resolve it in JavaScript');
    }
    return errors;
  }

  /**
   * Audits all configured languages and source modules without building the app.
   * @returns {Promise<void>} Sets a failing exit status on any violation.
   */
  static async run() {
    const errors = [];
    const languages = getLanguageOptions();
    for(const name of fs.readdirSync(path.join(source, 'i18n'))) {
      if(name.endsWith('.js') && !languages.some(({ value }) => name === value + '.js')) errors.push('Unregistered locale ' + name);
    }
    for(const { value: lang } of languages) {
      const module = await import('../../js/i18n/' + lang + '.js');
      const dictionary = module[lang.replace('-', '')];
      errors.push(...this.dictionary(lang, dictionary));
    }
    for(const file of fs.readdirSync(source, { recursive: true })) {
      const relative = file.replaceAll('\\', '/');
      if(!/\.(js|html)$/.test(file)) continue;
      const code = fs.readFileSync(path.join(source, file), 'utf8');
      if(file.endsWith('.html')) errors.push(...this.markup(code, relative));
      else errors.push(...this.javascript(code, relative));
    }
    const native = WEBVSP_PROJECT_SOURCES.sources([], false).filter((file) => !/\.(?:[cm]?js|html)$/i.test(file));
    for(const file of native) {
      errors.push(...this.cpp(fs.readFileSync(path.join(WEBVSP_PROJECT_SOURCES.root, file), 'utf8'), file));
    }
    for(const error of errors) console.error(error);
    console.log('Checked', languages.length, 'languages,', Object.keys(en).length, 'keys and',
      native.length, 'C++ files. Issues found', errors.length);
    if(errors.length) process.exitCode = 1;
  }
}

if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await WEBVSP_CHECK_TRANSLATIONS.run();
}
