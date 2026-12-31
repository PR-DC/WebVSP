/**
 * @file Regression tests for GUI error notification checks.
 * @license LGPL-3.0-or-later
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { WEBVSP_NOTIFICATION_CHECKS } from '../gui/notification-checks.js';

test('Clearing the bell cannot hide startup or workflow errors', () => {
  const card = {
    classList: { contains: (kind) => kind === 'error' },
    querySelector: (selector) => ({ textContent: selector === 'strong' ? 'Save' : 'Could not save' })
  };
  const entry = { titleKey: 'io.save', messageKey: 'notice.save', card };
  const history = { entries: [entry], add: () => entry };
  const checks = new WEBVSP_NOTIFICATION_CHECKS(history);
  history.entries.length = 0;
  assert.throws(() => checks.verify(), /io.save.*notice.save.*Could not save/);
  checks.reset();
  assert.equal(history.add('io.save', 'notice.save', 'error'), entry);
  assert.throws(() => checks.verify(), /Unexpected error notification/);
});

test('An expected error must occur exactly once and match both translation keys', () => {
  const history = {
    entries: [],
    add: (titleKey, messageKey, kind) => ({
      titleKey, messageKey,
      card: { classList: { contains: (name) => name === kind }, querySelector: () => ({ textContent: messageKey }) }
    })
  };
  const checks = new WEBVSP_NOTIFICATION_CHECKS(history);
  const expect = () => checks.expect('boolean.failed', 'boolean.open');
  history.add('boolean.failed', 'boolean.open', 'warning');
  assert.throws(expect, /received none/);
  for(const [title, detail] of [['io.save', 'boolean.open'], ['boolean.failed', 'boolean.inputs']]) {
    history.add(title, detail, 'error');
    assert.throws(expect, /Expected one error notification/);
    checks.reset();
  }
  history.add('boolean.failed', 'boolean.open', 'error');
  expect();
  assert.deepEqual(checks.verify(), { expectedErrors: [{ titleKey: 'boolean.failed', messageKey: 'boolean.open' }] });
  assert.deepEqual(checks.verify(), {});
  history.add('boolean.failed', 'boolean.open', 'error');
  history.add('boolean.failed', 'boolean.open', 'error');
  assert.throws(expect, /Expected one error notification/);
});
