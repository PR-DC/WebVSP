/**
 * @file Public documentation contract, cross-references and CLI regression tests.
 * @license LGPL-3.0-or-later
 */

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { WEBVSP_APP_COMMANDS } from '../../js/app-commands.js';
import catalog from '../../docs/documentation.json' with { type: 'json' };
import { WEBVSP_JSON_IPC } from '../../js/renderer-json-ipc.js';
import { WEBVSP_CATALOG_CHECKER } from '../checks/check-catalog.js';
import { getLanguageOptions } from '../../js/i18n.js';

const { definitions } = JSON.parse(readFileSync(new URL('../../model.schema.json', import.meta.url), 'utf8'));
const commands = new WEBVSP_APP_COMMANDS(null);

test('Every schema property and public method is discoverable without opening a model', () => {
  WEBVSP_CATALOG_CHECKER.validate(catalog, definitions.GeometryType.enum);
  const properties = new Set(Object.entries(catalog.fields).map(([id, field]) => field.owner + '.' + id.split('.').at(-1)));
  for(const [owner, record] of Object.entries(definitions)) {
    for(const key of Object.keys(record.properties ?? {})) assert.ok(properties.has(owner + '.' + key), owner + '.' + key);
  }
  for(const name of Object.getOwnPropertyNames(WEBVSP_APP_COMMANDS.prototype)) {
    if(['constructor', 'requireReady', 'requireUi'].includes(name)) continue;
    assert.ok(commands.describeCommand(name)?.signature.startsWith(name + '('), name);
  }
  const span = commands.describeField('wing.plan.span');
  assert.equal(span.default, 9);
  assert.equal(span.exclusiveMinimum, 0);
  assert.equal(span.unit, 'model length');
  assert.equal(span.component, 'wing');
  assert.ok(span.controls.includes('plan-span'));
  assert.equal(commands.describeField('massProps.shellThickness').default, 0);
  assert.equal(commands.describeControl('mass-density').editor.minimum, 0);
  assert.equal(commands.describeControl('sect-index').editor.indexBase, 1);
  assert.ok(commands.describeControl('boolean-kind').editor.choices.includes('subtract'));
  assert.equal(commands.describeField('wing.airfoils.sections[0].filePoints').nullable, true);
  assert.equal(commands.describeField('wing.airfoils.sections[0].filePoints[3].x').type, 'number');
  assert.equal(commands.describeField('tree.root.children[0].children[1].label').owner, 'GeometryNode');
  assert.deepEqual(commands.describeField('geometries[main-wing].wing.plan.span'), span);
  assert.ok(commands.describeField('boolean.operation').enum.includes('subtract'));
});

test('Widget aliases keep component, axis, side and section bindings distinct', () => {
  for(const [id, path] of Object.entries({
    '#plan-span-range': 'wing.plan.span', 'sect-span': 'wing.sections.sections[].span',
    'propsec-airfoil-camber': 'prop.sections.sections[].airfoil.camber',
    'xsec-camber': 'rocketBody.profile.stations[].shape.camber',
    'duct-airfoil-camber': 'duct.design.airfoil.camber',
    'airfoil-cst-upper-2-range': 'wing.airfoils.sections[].cstUpper',
    'mass-cg-z': 'massProps.cgZ', 'pose-hip-fe-lt': 'human.pose.hipFeLt',
    'skin-bottom-slew-r-set': 'fuselage.xsecs.sections[].skinning.bottom.right.slewSet',
    'boolean-density': 'massProps.density', 'control-thickness': 'wing.controlSurfaces.surfaces[].shellThickness'
  })) {
    const control = commands.describeControl(id);
    assert.ok(control.fields.includes(path), id);
    assert.ok(commands.describeField(path).controls.includes(control.id), path);
  }
  for(const key of ['__proto__', 'constructor', 'unknown']) {
    assert.equal(commands.describeTool(key), null);
    assert.equal(commands.describeField(key), null);
    assert.equal(commands.describeControl(key), null);
    assert.equal(commands.describeCommand(key), null);
  }
  const result = commands.describeTool('boolean');
  result.commands.length = 0;
  assert.ok(commands.describeTool('boolean').commands.includes('setBoolean'));
});

test('All control explanations and workflow examples exist in each locale', async () => {
  for(const { value } of getLanguageOptions()) {
    const module = await import('../../js/i18n/' + value + '.js');
    const dictionary = module[value.replace('-', '')];
    for(const { key } of Object.values(catalog.controls)) assert.ok(dictionary[key]?.trim(), value + ' ' + key);
    for(const { id } of commands.listTools()) assert.ok(dictionary['help.example.' + id]?.trim(), value + ' ' + id);
  }
});

test('Broken mappings, undocumented controls and invalid command references fail the build', () => {
  for(const [change, error] of [
    [(data) => data.controls['plan-span'].fields.push('wing.plan.missing'), /Unknown field/],
    [(data) => delete data.controls['plan-span'], /Missing control binding/],
    [(data) => delete data.tools.boolean.example, /Incomplete tool/],
    [(data) => data.tools.wing.related.push('missing'), /Invalid related tool/],
    [(data) => data.tools.boolean.commands.push('invalid'), /Unknown command/]
  ]) {
    const data = structuredClone(catalog);
    change(data);
    assert.throws(() => WEBVSP_CATALOG_CHECKER.validate(data, definitions.GeometryType.enum), error);
  }
});

test('IPC preserves full tool records and paged search matches', async () => {
  const ipc = new WEBVSP_JSON_IPC({ commands });
  for(const { id } of commands.listTools()) {
    const response = await ipc.evaluate('app.commands.describeTool(' + JSON.stringify(id) + ')');
    assert.ok(response.ok, response.error);
    assert.deepEqual(response.value, commands.describeTool(id));
  }
  const search = commands.searchHelp('THICKNESS');
  assert.ok(search.results.some((item) => item.id === 'massProps.shellThickness'));
  assert.equal(commands.searchHelp('wing.plan.span').results[0].id, 'wing.plan.span');
  assert.throws(() => commands.searchHelp('', { limit: 101 }), RangeError);
  const count = commands.searchHelp('').total;
  const entries = new Set();
  for(let offset = 0; offset < count; offset += 100) {
    const { value } = await ipc.evaluate("app.commands.searchHelp('', { offset: " + offset + ', limit: 100 })');
    for(const item of value.results) entries.add(item.kind + ':' + item.id);
  }
  assert.equal(entries.size, count);
});

test('CLI matches renderer lookups and rejects invalid requests', () => {
  const cli = fileURLToPath(new URL('../../js/cli.js', import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [cli, 'docs', ...args], { encoding: 'utf8', windowsHide: true });
  for(const [args, expected] of [
    [['tools'], commands.listTools()], [['tool', 'boolean'], commands.describeTool('boolean')],
    [['field', 'wing.plan.span'], commands.describeField('wing.plan.span')],
    [['control', 'mass-density'], commands.describeControl('mass-density')],
    [['command', 'setBoolean'], commands.describeCommand('setBoolean')],
    [['search', 'blade', 'pitch', '--limit', '2'], commands.searchHelp('blade pitch', { limit: 2 })]
  ]) {
    const result = run(...args);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), expected);
  }
  assert.equal(run('tool', 'unknown').status, 1);
  assert.equal(run('field').status, 2);
  assert.equal(run('search', 'angle', '--limit', '0').status, 2);
});
