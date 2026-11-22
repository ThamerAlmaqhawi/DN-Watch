import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseISO, toISO, addDays } from '../src/core.js';

test('parseISO reads valid dates as UTC midnight', () => {
  const d = parseISO('2026-08-30');
  assert.equal(d.getTime(), Date.UTC(2026, 7, 30));
  assert.equal(toISO(d), '2026-08-30');
  assert.equal(toISO(parseISO(' 2028-02-29 ')), '2028-02-29');
});

test('parseISO rejects impossible dates', () => {
  assert.equal(parseISO('2026-02-31'), null);
  assert.equal(parseISO('2026-02-29'), null);
  assert.equal(parseISO('2026-04-31'), null);
  assert.equal(parseISO('2026-13-01'), null);
  assert.equal(parseISO('2026-00-10'), null);
  assert.equal(parseISO('2026-01-00'), null);
});

test('parseISO rejects other formats', () => {
  for (const bad of ['', 'abc', '2026-8-30', '30/08/2026', '2026-08-30T10:00', null, undefined]) {
    assert.equal(parseISO(bad), null, String(bad));
  }
});

test('addDays crosses months and years', () => {
  assert.equal(toISO(addDays(parseISO('2026-08-30'), 7)), '2026-09-06');
  assert.equal(toISO(addDays(parseISO('2026-12-31'), 1)), '2027-01-01');
  assert.equal(toISO(addDays(parseISO('2028-03-01'), -1)), '2028-02-29');
});
