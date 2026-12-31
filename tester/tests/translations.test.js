/**
 * @file Regression tests for the translation audit itself.
 * @license LGPL-3.0-or-later
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { WEBVSP_CHECK_TRANSLATIONS as audit } from '../checks/check-translations.js';

test('The audit rejects missing, extra, blank, copied and incomplete translations', () => {
  const english = { label: 'Next', 'tip.next': 'Go to step {step}.' };
  const translated = { label: 'Weiter', 'tip.next': 'Weiter zu Schritt {step}.' };
  assert.deepEqual(audit.dictionary('de', translated, english), []);
  for(const [change, reason] of [
    [{ label: '  ' }, 'empty'],
    [{ extra: 'Mehr' }, 'extra'],
    [{ label: ' next ' }, 'copied'],
    [{ 'tip.next': english['tip.next'] }, 'copied'],
    [{ 'tip.next': 'Weiter zu Schritt {index}.' }, 'placeholders']
  ]) {
    const errors = audit.dictionary('de', { ...translated, ...change }, english);
    assert.ok(errors.some((message) => message.includes(reason)), reason);
  }
  assert.match(audit.dictionary('de', { label: 'Weiter' }, english)[0], /missing/);
  assert.match(audit.dictionary('en', { label: '' }, english)[0], /empty/);
  assert.deepEqual(audit.dictionary('fr', { name: 'Notifications' }, { name: 'Notifications' }), []);
  assert.match(audit.dictionary('de', { name: 'Notifications' }, { name: 'Notifications' })[0], /copied/);
  assert.match(audit.dictionary('sr-Cyrl', { label: 'Dalje' }, { label: 'Next' })[0], /Cyrillic/);
});

test('Captions and accessible attributes need their own valid keys', () => {
  const markup = (source) => audit.markup(source, 'test.html');
  assert.deepEqual(markup('<button data-i18n="dialog.close">Close</button>'), []);
  for(const sample of [
    '<button>New button</button>',
    '<label><input type="checkbox">Show details</label>',
    '<button data-i18n="button.missing">Go</button>',
    '<template><option>Manual</option></template>',
    '<input aria-label="Select">',
    '<input type="button" value="Click">',
    '<input placeholder="Type here">',
    '<div title="Details"></div>'
  ]) assert.ok(markup(sample).length, sample);
});

test('Generated text, tooltips and markup cannot bypass the audit', () => {
  const check = (source) => audit.javascript(source, 'ui/test.js');
  assert.deepEqual(check("button.title = t('button.fitView')"), []);
  for(const sample of [
    "button.textContent = 'Start here'",
    "const caption = 'Start here'; button.textContent = caption",
    "element.insertAdjacentText('beforeend', 'Untranslated')",
    "el.dataset.i18nValue = 'not.a.translation'",
    "button.setAttribute('aria-label', 'Rotate')",
    "button.title = ready ? 'Continue' : 'Wait'",
    "input.setCustomValidity('Too large')",
    "new Option('Show all', 'all')",
    "output.textContent = t('test.missing')",
    "panel.innerHTML = '<label>Direction</label>'",
    'button.textContent = `Remove ${name}`'
  ]) assert.ok(check(sample).length, sample);
});

test('C++ identifiers and registered messages cross the WebAssembly boundary', () => {
  const sample = [
    '#include "geometry.h"',
    '# include <string>',
    '// return "comment only";',
    '/* "ignored" */ extern "C" {',
    "  const char quote = '\"';",
    '  if(name == "four_series" || name == "circle") return "notice.import";',
    '  emscripten::function("generate_box_mesh", &generate);',
    '  result.set("loftVertexCount", count);',
    '  result.set("positions", view.template call<val>("slice"));',
    '  result.set("errorKey", "boolean." /* reason */ "topology");',
    '}'
  ];
  assert.deepEqual(audit.cpp(sample.join('\n'), 'cpp/wasm-bindings.cpp'), []);
});

test('Native messages need a dictionary key even in macros, headers and binding values', () => {
  for(const sample of [
    'return "Failed";',
    'result.set("message", "Failed to build mesh");',
    'result.set("label", "point");',
    'view.template call<val>("alert", "Failed");',
    'message.set("Failed");',
    'throw std::runtime_error("Invalid \\"profile\\"");',
    'const auto label = u8"Select a wing";',
    'const auto hint = LR"tip(Click "Add" to start)tip";',
    '#define FAILURE "Invalid" /* join */ " shape"',
    'auto size = 1\'000; const char* label = "Width";',
    'const char* text = "/* not a comment */";'
  ]) {
    const errors = audit.cpp('// first line\r\n' + sample, 'cpp/new.hpp');
    assert.equal(errors.length, 1, sample);
    assert.match(errors[0], /^cpp\/new\.hpp:2 hardcoded C\+\+ text/);
  }
  const missing = audit.cpp('result.set("errorKey", "notice.unknown");', 'cpp/wasm-bindings.cpp');
  assert.match(missing[0], /unknown translation key "notice\.unknown"/);
});
