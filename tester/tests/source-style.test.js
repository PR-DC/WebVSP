/**
 * @file WebVSP source-style regressions using the public checker and Node command line.
 * @license LGPL-3.0-or-later
 */

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { WEBVSP_SOURCE_STYLE } from '../style/source-style.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const sample = [
  '/** @file Example. */',
  '',
  '/**',
  ' * Stores model coordinates.',
  ' */',
  'export class WEBVSP_SAMPLE {',
  '',
  '  /**',
  '   * Stores a sample.',
  '   * @param {number} [time=0] Sample time in seconds.',
  '   * @param {Array<{lat: number, lon: number}>} points Array of {lat, lon} pairs.',
  '   * @param {object} [style={}] Options such as {color: "red"}.',
  '   * @param {number[]} values Additional channels.',
  '   * @returns {void} Updates the active sample.',
  '   */',
  '  update(time = 0, { points }, style = {}, ...values) {}',
  '}'
].join('\n');

test('documentation supports nested types, defaults, destructuring and rest arguments', () => {
  const checker = new WEBVSP_SOURCE_STYLE('js/sample.js');
  assert.deepEqual(checker.check(sample), []);
  const bad = sample.replace('points Array', 'time Array').replace('@returns', '@missing');
  const messages = checker.check(bad).filter((item) => item.rule === 'jsdoc-tags').map((item) => item.message).join('\n');
  assert.match(messages, /duplicate @param/);
  assert.match(messages, /destructured argument/);
  assert.match(messages, /@returns/);
  assert.match(checker.check(sample.replace('values Additional', 'channels Additional'))[0].message, /unknown @param channels/);
});

test('class descriptions and fields require their own adjacent JSDoc', () => {
  const checker = new WEBVSP_SOURCE_STYLE('js/sample.js');
  const bad = sample.replace('Stores model coordinates.', 'TODO').replace('  update(', '  count;\n  update(');
  assert.deepEqual(checker.check(bad).filter((item) => item.rule === 'jsdoc-description')
    .map((item) => item.line), [6, 17]);
  const short = checker.check('class Other {\n  /** TODO */\n  Bad_name() {}\n  BadField;\n}\nexport { Other as Alias };');
  for(const rule of ['file-header', 'class-name', 'method-name', 'field-name', 'class-export', 'jsdoc-spacing']) {
    assert.ok(short.some((item) => item.rule === rule), rule);
  }
});

test('layout checks use syntax nodes and exclude comments and loop headers', () => {
  const checker = new WEBVSP_SOURCE_STYLE('js/sample.js');
  const source = [
    '/** @file Example. */',
    '// if (test) { "ignored" }',
    'for (const row of rows){',
    '    if (row) {',
    '      log("row")',
    '    }',
    '}'
  ].join('\r\n');
  assert.deepEqual(checker.check(source).map((item) => [item.line, item.rule]), [
    [3, 'for-spacing'], [3, 'brace-spacing'], [4, 'if-spacing'], [4, 'indent'], [5, 'semicolon'], [5, 'quotes']
  ]);
  assert.deepEqual(checker.check('broken {').map((item) => item.rule), ['syntax']);
});

test('module imports, the preload exception and function ownership follow WebVSP conventions', () => {
  const checker = new WEBVSP_SOURCE_STYLE('js/sample.js');
  const module = '/** @file Example. */\nexport const value = 1;';
  assert.deepEqual(checker.check(module), []);
  assert.equal(new WEBVSP_SOURCE_STYLE('tester/sample.mjs').check(module)[0].rule, 'file-name');
  const cjs = '/** @file Example. */\nconst api = require(\'electron\');';
  assert.deepEqual(new WEBVSP_SOURCE_STYLE('js/preload.js').check(cjs), []);
  assert.equal(checker.check(cjs)[0].rule, 'module');
  const code = [
    '/** @file Example. */',
    'import api from \'./api\';',
    'window.copy = function(value) { return value; };',
    'export function copy(value) { return value; }',
    'const helper = () => 1;',
    'api.listen(() => { const inside = () => 1; });',
    'export default () => 2;'
  ].join('\n');
  assert.deepEqual(checker.check(code).map((item) => item.line), [2, 3, 4, 5, 7]);
});

test('inline scripts preserve HTML locations and skip import maps, external scripts and comments', () => {
  const html = [
    '<script type="importmap">{"imports":{}}</script>',
    '<!-- <script>invalid {</script> -->',
    '<script src="./file.js">bad {</script>',
    '<script type="module">if (ready) run();</script>'
  ].join('\n');
  const items = new WEBVSP_SOURCE_STYLE('js/index.html').check(html);
  assert.deepEqual(items.map(({ line, column, rule }) => [line, column, rule]), [[4, 23, 'if-spacing']]);
});

test('generated application data must be a single formatted JSON export', () => {
  const checker = new WEBVSP_SOURCE_STYLE('js/ui/info-data.js');
  const data = JSON.stringify({ app: { name: 'WebVSP' }, usedProjects: [] }, null, 2);
  const source = '/** @file Generated metadata. */\nexport const infoData = ' + data + ';';
  assert.deepEqual(checker.check(source), []);
  assert.ok(checker.check(source + '\nrun();').some((item) => item.rule === 'generated-data'));
  assert.equal(checker.check(source + '{')[0].rule, 'syntax');
});

test('the full report covers every repository JavaScript and C++ source and header', () => {
  const result = JSON.parse(execFileSync(process.execPath, ['tester', '--json', '--no-report-file'],
    { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }));
  assert.equal(result.files, new Set(result.sources).size);
  for(const file of ['js/preload.js', 'js/ui/info-data.js', 'js/index.html', 'cpp/wasm-bindings.cpp',
    'cpp/geometry.h', 'tester/style/source-style.js', 'tester/checks/check-translations.js']) {
    assert.ok(result.sources.includes(file), file);
  }
  if(existsSync(path.join(root, '.git'))) {
    const paths = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: root, encoding: 'utf8' });
    for(const file of paths.split('\0')) {
      if(/\.(?:[cm]?js|html|cpp|cc|cxx|c\+\+|h|hh|hpp|hxx|inl|ipp|tpp)$/i.test(file) && existsSync(path.join(root, file))) {
        assert.ok(result.sources.includes(file), 'Missing from source checks: ' + file);
      }
    }
  }
});

test('C++ checks distinguish members, free functions and Emscripten registrations', () => {
  const source = [
    '/**',
    ' * @file Example.',
    ' * @author Example',
    ' */',
    'namespace view {',
    'struct Model { int load(int value); };',
    '/**',
    ' * Load a model.',
    ' */',
    'int Model::load(int value) { return value; }',
    'EMSCRIPTEN_BINDINGS(view) { function("load", &Model::load); }',
    'template<typename T> T helper(T value) { return value; }',
    'namespace detail { int load(int value); }',
    'int detail::load(int value) { return value; }',
    'extern "C" int exported(int value) { return value; }',
    '}'
  ].join('\n');
  const items = new WEBVSP_SOURCE_STYLE('cpp/view.cpp').check(source);
  assert.deepEqual(items.filter((item) => item.rule === 'standalone-function').map((item) => item.line), [12, 13, 14, 15]);
  assert.ok(items.some((item) => item.rule === 'native-spacing' && item.line === 7));
  for(const tag of ['@param', '@return', '@tparam']) {
    assert.ok(items.some((item) => item.rule === 'native-doc' && item.message.includes(tag)), tag);
  }
  assert.ok(!items.some((item) => item.rule === 'file-header'));
});

test('the style CLI filters files and rules, supports JSON and enforces strict exit codes', () => {
  const run = (...args) => spawnSync(process.execPath, ['tester', '--suite=style', '--no-report-file', ...args],
    { cwd: root, encoding: 'utf8' });
  const clean = run('--json', '--fail-on-any', 'tester/style/source-style.js', 'tester/style/index.js', 'tester/tests/source-style.test.js');
  assert.equal(clean.status, 0, clean.stderr + clean.stdout);
  assert.equal(JSON.parse(clean.stdout).files, 3);
  const invalid = run('--rule', 'unknown-rule');
  assert.equal(invalid.status, 2);
  assert.match(invalid.stderr, /Unknown style rule/);
});

test('strict mode, changed-file discovery and syntax errors have distinct exit codes', () => {
  const directory = mkdtempSync(path.join(root, 'tester', 'style-check-'));
  const file = path.join(directory, 'bad.js');
  const run = (...args) => spawnSync(process.execPath,
    ['tester', '--no-report-file', '--json', '--rule', 'quotes', ...args, directory], { cwd: root, encoding: 'utf8' });
  try {
    writeFileSync(file, 'log("invalid")');
    const normal = run();
    assert.equal(normal.status, 0);
    assert.deepEqual(JSON.parse(normal.stdout).counts, { quotes: 1 });
    if(existsSync(path.join(root, '.git'))) {
      assert.deepEqual(JSON.parse(run('--changed').stdout), JSON.parse(normal.stdout));
    }
    const strict = run('--fail-on-any');
    assert.equal(strict.status, 1);
    assert.deepEqual(JSON.parse(strict.stdout), JSON.parse(normal.stdout));
    writeFileSync(file, 'class {');
    const syntax = run();
    assert.equal(syntax.status, 2);
    assert.deepEqual(JSON.parse(syntax.stdout).counts, { syntax: 1 });
  } finally {
    unlinkSync(file);
    rmdirSync(directory);
  }
});
