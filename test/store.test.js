import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, normalize, load, save, exportText, importText } from '../src/store.js';

function fakeStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
  };
}

test('normalize returns an empty state for non-objects', () => {
  for (const bad of [null, undefined, 'text', 42, [], true]) {
    assert.deepEqual(normalize(bad), emptyState(), String(bad));
  }
});

test('emptyState does not share objects between calls', () => {
  const a = emptyState();
  a.term.breaks.push({ from: '2026-10-01', to: '' });
  a.rules.limit = '10%';
  const b = emptyState();
  assert.deepEqual(b.term.breaks, []);
  assert.equal(b.rules.limit, '20%');
});

test('normalize keeps valid term dates and drops bad ones', () => {
  const state = normalize({
    term: {
      start: ' 2026-08-30 ',
      end: '2026-02-31',
      breaks: [
        { from: '2026-10-04', to: '2026-10-08' },
        { from: '2026-11-15' },
        { from: '2026-11-20', to: 'soon' },
        { to: '2026-12-01' },
        null,
        'break',
      ],
    },
  });
  assert.equal(state.term.start, '2026-08-30');
  assert.equal(state.term.end, '');
  assert.deepEqual(state.term.breaks, [
    { from: '2026-10-04', to: '2026-10-08' },
    { from: '2026-11-15', to: '' },
    { from: '2026-11-20', to: '' },
  ]);
});

test('normalize falls back to default rules on bad ratios', () => {
  const state = normalize({ rules: { limit: ' 25% ', minAttendance: '3/2', extra: '1/2' } });
  assert.deepEqual(state.rules, { limit: '25%', minAttendance: '2/3' });
  assert.deepEqual(normalize({ rules: 'strict' }).rules, { limit: '20%', minAttendance: '2/3' });
});

test('normalize cleans courses', () => {
  const state = normalize({
    courses: [
      {
        code: ' MATH101 ',
        lectureDays: ['R', 'U', 'X', 'T'],
        labDays: 'W',
        labStart: '2026-09-06',
        color: 'red',
        marks: {
          '2026-08-30:lecture': 'absent',
          '2026-09-01:lecture': 'excused',
          '2026-09-03:lab': 'cancelled',
          '2026-09-08:lecture': 'late',
          '2026-02-30:lecture': 'absent',
          '2026-09-10:tutorial': 'absent',
        },
      },
      { code: '', lectureDays: ['U'] },
      { lectureDays: ['U'] },
      null,
    ],
  });
  assert.deepEqual(state.courses, [
    {
      code: 'MATH101',
      lectureDays: ['U', 'T', 'R'],
      labDays: [],
      labStart: '2026-09-06',
      marks: {
        '2026-08-30:lecture': 'absent',
        '2026-09-01:lecture': 'excused',
        '2026-09-03:lab': 'cancelled',
      },
    },
  ]);
});

test('normalize drops duplicate course codes ignoring case', () => {
  const state = normalize({
    courses: [
      { code: 'PHYS101', lectureDays: ['M'] },
      { code: 'phys101', lectureDays: ['W'] },
      { code: 'CHEM101', lectureDays: ['U'], marks: [] },
    ],
  });
  assert.deepEqual(
    state.courses.map((c) => [c.code, c.lectureDays, c.marks]),
    [
      ['PHYS101', ['M'], {}],
      ['CHEM101', ['U'], {}],
    ],
  );
});

test('load and save go through storage', () => {
  const storage = fakeStorage();
  assert.deepEqual(load(storage), emptyState());

  const state = normalize({
    term: { start: '2026-08-30', end: '2026-12-10', breaks: [] },
    courses: [{ code: 'ICS104', lectureDays: ['U', 'T'], marks: { '2026-08-30:lecture': 'absent' } }],
  });
  assert.equal(save(state, storage), true);
  assert.deepEqual(load(storage), state);
});

test('load ignores broken data and save reports failures', () => {
  assert.deepEqual(load(fakeStorage({ 'dn-watch': '{not json' })), emptyState());
  const blocked = {
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('quota'); },
  };
  assert.deepEqual(load(blocked), emptyState());
  assert.equal(save(emptyState(), blocked), false);
});

test('export and import round trip', () => {
  const state = normalize({
    term: { start: '2026-08-30', end: '2026-12-10', breaks: [{ from: '2026-10-04', to: '2026-10-08' }] },
    rules: { limit: '25%', minAttendance: '3/4' },
    courses: [
      { code: 'ICS104', lectureDays: ['U', 'T'], labDays: ['W'], labStart: '2026-09-09', marks: { '2026-09-01:lecture': 'excused' } },
    ],
  });
  const text = exportText(state);
  assert.equal(typeof text, 'string');
  assert.deepEqual(importText(text), state);
});

test('importText cleans what it reads', () => {
  const state = importText('{"term":{"start":"2026-08-30","end":"nope"},"courses":[{"code":" ee200 ","lectureDays":["M","Z"]}]}');
  assert.equal(state.term.end, '');
  assert.equal(state.courses[0].code, 'ee200');
  assert.deepEqual(state.courses[0].lectureDays, ['M']);
});

test('importText throws on invalid input', () => {
  assert.throws(() => importText('{"term":'), /not valid JSON/);
  assert.throws(() => importText(''), /not valid JSON/);
  assert.throws(() => importText('[1, 2]'), /DN Watch data/);
  assert.throws(() => importText('"text"'), /DN Watch data/);
  assert.throws(() => importText('null'), /DN Watch data/);
});
