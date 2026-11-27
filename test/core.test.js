import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseISO,
  toISO,
  addDays,
  parseRatio,
  formatRatio,
  sessionsFor,
  summarize,
  validateTerm,
  validateCourse,
  nextMark,
  planTrip,
} from '../src/core.js';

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

test('parseRatio reads fractions and percents', () => {
  assert.deepEqual(parseRatio('2/3'), { num: 2, den: 3 });
  assert.deepEqual(parseRatio('20%'), { num: 1, den: 5 });
  assert.deepEqual(parseRatio('12.5%'), { num: 1, den: 8 });
});

test('parseRatio treats a plain number above 1 as a percent', () => {
  assert.deepEqual(parseRatio('75'), { num: 3, den: 4 });
  assert.deepEqual(parseRatio('0.75'), { num: 3, den: 4 });
  assert.deepEqual(parseRatio('.2'), { num: 1, den: 5 });
  assert.deepEqual(parseRatio('1/5'), { num: 1, den: 5 });
  assert.deepEqual(parseRatio(' 4 / 6 '), { num: 2, den: 3 });
});

test('parseRatio rejects bad input', () => {
  for (const bad of ['abc', '3/2', '', '1/0', '-20%', '150%', '20%%', '2/3/4', null]) {
    assert.equal(parseRatio(bad), null, String(bad));
  }
});

test('formatRatio', () => {
  assert.equal(formatRatio({ num: 2, den: 3 }), '2/3');
  assert.equal(formatRatio({ num: 1, den: 5 }), '20%');
  assert.equal(formatRatio({ num: 1, den: 8 }), '1/8');
});

const term = { start: '2026-08-30', end: '2026-12-10' };

test('sessionsFor lists lecture days in the term', () => {
  const sessions = sessionsFor(term, { lectureDays: ['U', 'T', 'R'] });
  assert.equal(sessions.length, 45);
  assert.deepEqual(sessions[0], { date: '2026-08-30', kind: 'lecture', key: '2026-08-30:lecture' });
  assert.deepEqual(sessions.slice(1, 3).map((s) => s.date), ['2026-09-01', '2026-09-03']);
  assert.equal(sessions.at(-1).key, '2026-12-10:lecture');
});

test('sessionsFor with no lecture days is empty', () => {
  assert.deepEqual(sessionsFor(term, { lectureDays: [] }), []);
  assert.deepEqual(sessionsFor(term, {}), []);
});

test('sessionsFor ignores weekend days', () => {
  const sessions = sessionsFor({ start: '2026-09-04', end: '2026-09-06' }, { lectureDays: ['U', 'M', 'T', 'W', 'R'] });
  assert.deepEqual(sessions.map((s) => s.date), ['2026-09-06']);
});

test('sessionsFor skips breaks, both ends included', () => {
  const course = { lectureDays: ['U', 'T', 'R'] };
  const withBreak = { ...term, breaks: [{ from: '2026-10-04', to: '2026-10-08' }] };
  assert.equal(sessionsFor(withBreak, course).length, 42);

  const edges = { ...term, breaks: [{ from: '2026-09-01', to: '2026-09-03' }] };
  const dates = sessionsFor(edges, course).map((s) => s.date);
  assert.deepEqual(dates.slice(0, 2), ['2026-08-30', '2026-09-06']);
});

test('sessionsFor handles several breaks', () => {
  const t = {
    ...term,
    breaks: [
      { from: '2026-10-04', to: '2026-10-08' },
      { from: '2026-11-22', to: '2026-11-26' },
    ],
  };
  assert.equal(sessionsFor(t, { lectureDays: ['U', 'T', 'R'] }).length, 39);
});

test('a break without an end date covers one day', () => {
  const course = { lectureDays: ['U', 'T', 'R'] };
  const dates = sessionsFor({ ...term, breaks: [{ from: '2026-09-01' }] }, course).map((s) => s.date);
  assert.equal(dates.length, 44);
  assert.deepEqual(dates.slice(0, 2), ['2026-08-30', '2026-09-03']);
  assert.equal(sessionsFor({ ...term, breaks: [{ from: '2026-09-01', to: '' }] }, course).length, 44);
});

test('lab days give separate lab sessions', () => {
  const sessions = sessionsFor(term, { lectureDays: ['U', 'T'], labDays: ['W'] });
  const labs = sessions.filter((s) => s.kind === 'lab');
  assert.equal(labs.length, 15);
  assert.equal(sessions.length, 45);
  assert.deepEqual(labs[0], { date: '2026-09-02', kind: 'lab', key: '2026-09-02:lab' });
});

test('a lecture and a lab on the same day are two sessions', () => {
  const sessions = sessionsFor({ start: '2026-08-30', end: '2026-08-30' }, { lectureDays: ['U'], labDays: ['U'] });
  assert.deepEqual(sessions.map((s) => s.key), ['2026-08-30:lecture', '2026-08-30:lab']);
});

test('breaks skip labs too', () => {
  const t = { ...term, breaks: [{ from: '2026-09-02' }] };
  const labs = sessionsFor(t, { labDays: ['W'] });
  assert.equal(labs.length, 14);
  assert.equal(labs[0].date, '2026-09-09');
});

test('labs can start later than lectures', () => {
  const course = { lectureDays: ['U', 'T'], labDays: ['W'], labStart: '2026-09-13' };
  const sessions = sessionsFor(term, course);
  const labs = sessions.filter((s) => s.kind === 'lab');
  assert.equal(labs.length, 13);
  assert.equal(labs[0].date, '2026-09-16');
  assert.equal(sessions.filter((s) => s.kind === 'lecture').length, 30);
});

test('a lab start on a lab day counts that day', () => {
  const labs = sessionsFor(term, { labDays: ['W'], labStart: '2026-09-09' });
  assert.equal(labs[0].date, '2026-09-09');
});

test('an empty or bad lab start is ignored', () => {
  assert.equal(sessionsFor(term, { labDays: ['W'], labStart: '' }).length, 15);
  assert.equal(sessionsFor(term, { labDays: ['W'], labStart: '2026-09-31' }).length, 15);
});

test('sessionsFor returns nothing for missing or bad term dates', () => {
  const course = { lectureDays: ['U', 'T', 'R'] };
  assert.deepEqual(sessionsFor({}, course), []);
  assert.deepEqual(sessionsFor({ start: '2026-08-30' }, course), []);
  assert.deepEqual(sessionsFor({ start: '', end: '2026-12-10' }, course), []);
  assert.deepEqual(sessionsFor({ start: '2026-08-30', end: '2026-02-31' }, course), []);
  assert.deepEqual(sessionsFor(undefined, course), []);
});

test('sessionsFor returns nothing when the term ends before it starts', () => {
  assert.deepEqual(sessionsFor({ start: '2026-12-10', end: '2026-08-30' }, { lectureDays: ['U', 'T', 'R'] }), []);
});

test('a one-day term works', () => {
  const sessions = sessionsFor({ start: '2026-09-01', end: '2026-09-01' }, { lectureDays: ['T'] });
  assert.deepEqual(sessions.map((s) => s.key), ['2026-09-01:lecture']);
});

function absent(sessions, n, mark = 'absent') {
  return Object.fromEntries(sessions.slice(0, n).map((s) => [s.key, mark]));
}

test('summarize with the default rules', () => {
  const sessions = sessionsFor(term, { lectureDays: ['U', 'T', 'R'] });
  const s = summarize(sessions);
  assert.equal(s.total, 45);
  assert.equal(s.maxUnexcused, 9);
  assert.equal(s.minAttended, 30);
  assert.equal(s.maxAbsences, 15);
  assert.equal(s.unexcused, 0);
  assert.equal(s.remaining, 9);
});

test('summarize counts unexcused absences', () => {
  const sessions = sessionsFor(term, { lectureDays: ['U', 'T', 'R'] });
  assert.equal(summarize(sessions, absent(sessions, 3)).remaining, 6);
  assert.equal(summarize(sessions, absent(sessions, 9)).remaining, 0);

  const over = summarize(sessions, absent(sessions, 10));
  assert.equal(over.unexcused, 10);
  assert.equal(over.remaining, 0);
  assert.ok(over.unexcused > over.maxUnexcused);
});

test('summarize ignores marks for other sessions', () => {
  const sessions = sessionsFor(term, { lectureDays: ['U', 'T', 'R'] });
  const s = summarize(sessions, { '2026-08-31:lecture': 'absent', '2026-08-30:lab': 'absent' });
  assert.equal(s.unexcused, 0);
});

test('limits are rounded to whole sessions', () => {
  // 20% of 12 is 2.4 and 2/3 of 12 is exactly 8
  const sessions = sessionsFor({ start: '2026-08-30', end: '2026-09-24' }, { lectureDays: ['U', 'T', 'R'] });
  const s = summarize(sessions);
  assert.equal(s.total, 12);
  assert.equal(s.maxUnexcused, 2);
  assert.equal(s.minAttended, 8);
  assert.equal(s.maxAbsences, 4);
});

test('summarize with no sessions', () => {
  assert.deepEqual(summarize([]), {
    total: 0,
    held: 0,
    upcoming: 0,
    cancelled: 0,
    unexcused: 0,
    excused: 0,
    absences: 0,
    maxUnexcused: 0,
    minAttended: 0,
    maxAbsences: 0,
    remaining: 0,
    status: 'empty',
  });
});

test('status follows the remaining absences', () => {
  const sessions = sessionsFor(term, { lectureDays: ['U', 'T', 'R'] });
  const status = (n) => summarize(sessions, absent(sessions, n)).status;
  assert.equal(status(0), 'ok');
  assert.equal(status(6), 'ok');
  assert.equal(status(7), 'warning');
  assert.equal(status(8), 'warning');
  assert.equal(status(9), 'limit');
  assert.equal(status(10), 'dn');
  assert.equal(status(20), 'dn');
});

test('excused absences only count for attendance', () => {
  const sessions = sessionsFor(term, { lectureDays: ['U', 'T', 'R'] });
  const s = summarize(sessions, absent(sessions, 14, 'excused'));
  assert.equal(s.excused, 14);
  assert.equal(s.unexcused, 0);
  assert.equal(s.absences, 14);
  assert.equal(s.remaining, 1);
  assert.equal(s.status, 'warning');

  assert.equal(summarize(sessions, absent(sessions, 15, 'excused')).status, 'limit');
  assert.equal(summarize(sessions, absent(sessions, 16, 'excused')).status, 'dn');
});

test('unexcused and excused absences together', () => {
  const sessions = sessionsFor(term, { lectureDays: ['U', 'T', 'R'] });
  const marks = { ...absent(sessions.slice(0, 10), 10, 'excused'), ...absent(sessions.slice(10), 4) };
  const s = summarize(sessions, marks);
  assert.equal(s.unexcused, 4);
  assert.equal(s.excused, 10);
  // the 20% rule would allow 5 more, attendance only 1
  assert.equal(s.remaining, 1);

  const more = summarize(sessions, { ...marks, ...absent(sessions.slice(14), 2) });
  assert.equal(more.absences, 16);
  assert.equal(more.status, 'dn');
});

test('cancelled sessions are left out of the total', () => {
  const sessions = sessionsFor(term, { lectureDays: ['U', 'T', 'R'] });
  const s = summarize(sessions, absent(sessions, 5, 'cancelled'));
  assert.equal(s.total, 40);
  assert.equal(s.cancelled, 5);
  assert.equal(s.maxUnexcused, 8);
  assert.equal(s.minAttended, 27);
  assert.equal(s.maxAbsences, 13);
  assert.equal(s.remaining, 8);
});

test('cancelling sessions can lower the limit', () => {
  const sessions = sessionsFor(term, { lectureDays: ['U', 'T', 'R'] });
  const marks = { ...absent(sessions, 9), ...absent(sessions.slice(40), 5, 'cancelled') };
  assert.equal(summarize(sessions, absent(sessions, 9)).status, 'limit');
  assert.equal(summarize(sessions, marks).status, 'dn');
});

test('all sessions cancelled', () => {
  const sessions = sessionsFor({ start: '2026-08-30', end: '2026-09-03' }, { lectureDays: ['U', 'T', 'R'] });
  const s = summarize(sessions, absent(sessions, 3, 'cancelled'));
  assert.equal(s.total, 0);
  assert.equal(s.status, 'empty');
});

test('custom rules change the limits', () => {
  const sessions = sessionsFor(term, { lectureDays: ['U', 'T', 'R'] });
  const s = summarize(sessions, {}, { limit: '10%', minAttendance: '3/4' });
  assert.equal(s.maxUnexcused, 4);
  assert.equal(s.minAttended, 34);
  assert.equal(s.maxAbsences, 11);
  assert.equal(s.remaining, 4);
  assert.equal(summarize(sessions, absent(sessions, 5), { limit: '10%' }).status, 'dn');
});

test('rules can be given one at a time', () => {
  const sessions = sessionsFor(term, { lectureDays: ['U', 'T', 'R'] });
  const s = summarize(sessions, {}, { limit: '25' });
  assert.equal(s.maxUnexcused, 11);
  assert.equal(s.maxAbsences, 15);
  assert.equal(s.remaining, 11);
});

test('bad rules fall back to the defaults', () => {
  const sessions = sessionsFor(term, { lectureDays: ['U', 'T', 'R'] });
  for (const rules of [{ limit: 'abc', minAttendance: '3/2' }, { limit: '', minAttendance: '1/0' }, null, undefined]) {
    const s = summarize(sessions, {}, rules);
    assert.equal(s.maxUnexcused, 9, JSON.stringify(rules));
    assert.equal(s.maxAbsences, 15, JSON.stringify(rules));
  }
});

test('a zero limit allows no unexcused absences', () => {
  const sessions = sessionsFor(term, { lectureDays: ['U', 'T', 'R'] });
  const s = summarize(sessions, absent(sessions, 3, 'excused'), { limit: '0' });
  assert.equal(s.maxUnexcused, 0);
  assert.equal(s.remaining, 0);
  assert.equal(s.status, 'limit');
  assert.equal(summarize(sessions, absent(sessions, 1), { limit: '0%' }).status, 'dn');
});

test('today splits sessions into held and upcoming', () => {
  const sessions = sessionsFor(term, { lectureDays: ['U', 'T', 'R'] });
  const s = summarize(sessions, {}, {}, '2026-09-10');
  assert.equal(s.held, 6);
  assert.equal(s.upcoming, 39);

  // a session today counts as held
  assert.equal(summarize(sessions, {}, {}, '2026-09-08').held, 5);
  assert.equal(summarize(sessions, {}, {}, '2026-09-07').held, 4);
});

test('held before and after the term', () => {
  const sessions = sessionsFor(term, { lectureDays: ['U', 'T', 'R'] });
  assert.equal(summarize(sessions, {}, {}, '2026-08-01').held, 0);
  assert.equal(summarize(sessions, {}, {}, '2027-01-01').held, 45);
  assert.equal(summarize(sessions, {}, {}, '2027-01-01').upcoming, 0);
});

test('held leaves out cancelled sessions', () => {
  const sessions = sessionsFor(term, { lectureDays: ['U', 'T', 'R'] });
  const s = summarize(sessions, absent(sessions, 2, 'cancelled'), {}, '2026-09-10');
  assert.equal(s.held, 4);
  assert.equal(s.upcoming, 39);
});

test('without a valid today nothing is held yet', () => {
  const sessions = sessionsFor(term, { lectureDays: ['U', 'T', 'R'] });
  for (const today of [undefined, '', '2026-09-31', 'today']) {
    const s = summarize(sessions, {}, {}, today);
    assert.equal(s.held, 0, String(today));
    assert.equal(s.upcoming, 45, String(today));
  }
});

test('validateTerm accepts a good term', () => {
  assert.deepEqual(validateTerm(term), []);
  assert.deepEqual(validateTerm({ ...term, breaks: [{ from: '2026-10-04', to: '2026-10-08' }, { from: '2026-11-01' }] }), []);
});

test('validateTerm reports missing and bad dates', () => {
  assert.deepEqual(validateTerm({}), ['Start date is missing.', 'End date is missing.']);
  assert.deepEqual(validateTerm(undefined), ['Start date is missing.', 'End date is missing.']);
  assert.deepEqual(validateTerm({ start: '2026-02-31', end: ' ' }), [
    'Start date is not a valid date.',
    'End date is missing.',
  ]);
  assert.deepEqual(validateTerm({ start: '2026-12-10', end: '2026-08-30' }), ['The term ends before it starts.']);
});

test('validateTerm checks breaks', () => {
  const breaks = [
    { from: '' },
    { from: '2026-10-08', to: '2026-10-04' },
    { from: '2026-10-04', to: '2026-10-32' },
    { from: '2027-01-03', to: '2027-01-05' },
    { from: '2026-08-20', to: '2026-08-30' },
  ];
  assert.deepEqual(validateTerm({ ...term, breaks }), [
    'Break 1 has no valid start date.',
    'Break 2 ends before it starts.',
    'Break 3 has an invalid end date.',
    'Break 4 is outside the term.',
  ]);
});

test('validateCourse checks the labs start date', () => {
  const lab = { lectureDays: ['M', 'W'], labDays: ['T'] };
  assert.deepEqual(validateCourse(term, lab), []);
  assert.deepEqual(validateCourse(term, { ...lab, labStart: '2026-09-08' }), []);
  assert.deepEqual(validateCourse(term, { ...lab, labStart: '2026-08-30' }), []);
  assert.deepEqual(validateCourse(term, { ...lab, labStart: '2026-12-10' }), []);
  assert.deepEqual(validateCourse(term, { ...lab, labStart: '2026-08-29' }), [
    'Labs start date is outside the term.',
  ]);
  assert.deepEqual(validateCourse(term, { ...lab, labStart: '2027-01-10' }), [
    'Labs start date is outside the term.',
  ]);
  assert.deepEqual(validateCourse(term, { ...lab, labStart: '2026-09-31' }), ['Labs start date is not valid.']);
});

test('validateCourse ignores the labs start without labs or a term', () => {
  assert.deepEqual(validateCourse(term, { lectureDays: ['U'], labDays: [], labStart: '2027-01-10' }), []);
  assert.deepEqual(validateCourse({}, { labDays: ['T'], labStart: '2027-01-10' }), []);
});

test('nextMark cycles through the marks', () => {
  assert.equal(nextMark(undefined), 'absent');
  assert.equal(nextMark(null), 'absent');
  assert.equal(nextMark('absent'), 'excused');
  assert.equal(nextMark('excused'), 'cancelled');
  assert.equal(nextMark('cancelled'), null);
});

test('nextMark starts over on an unknown mark', () => {
  assert.equal(nextMark('late'), 'absent');
  assert.equal(nextMark(''), 'absent');
});

const courses = [
  { code: 'MATH 101', lectureDays: ['U', 'T', 'R'], marks: {} },
  { code: 'PHYS 101', lectureDays: ['M', 'W'], labDays: ['T'], marks: {} },
];

test('planTrip counts the sessions in the trip as missed', () => {
  const rows = planTrip(term, courses, { from: '2026-08-30', to: '2026-09-03' });
  assert.deepEqual(rows.map((r) => [r.code, r.missed]), [
    ['MATH 101', 3],
    ['PHYS 101', 3],
  ]);
  assert.equal(rows[0].before.remaining, 9);
  assert.equal(rows[0].after.remaining, 6);
  assert.equal(rows[0].after.unexcused, 3);
});

test('planTrip only counts unmarked sessions', () => {
  const marked = [
    {
      code: 'MATH 101',
      lectureDays: ['U', 'T', 'R'],
      marks: { '2026-08-30:lecture': 'absent', '2026-09-01:lecture': 'excused', '2026-09-03:lecture': 'cancelled' },
    },
  ];
  const [row] = planTrip(term, marked, { from: '2026-08-30', to: '2026-09-06' });
  assert.equal(row.missed, 1);
  assert.equal(row.before.unexcused, 1);
  assert.equal(row.after.unexcused, 2);
  assert.equal(row.after.excused, 1);
  assert.equal(row.after.total, 44);
});

test('planTrip includes both ends of the range', () => {
  const [row] = planTrip(term, courses, { from: '2026-09-01', to: '2026-09-01' });
  assert.equal(row.missed, 1);
  assert.equal(planTrip(term, courses, { from: '2026-09-04', to: '2026-09-05' })[0].missed, 0);
});

test('planTrip shows when a trip leads to a DN', () => {
  const sessions = sessionsFor(term, courses[0]);
  const marks = absent(sessions, 8);
  const [row] = planTrip(term, [{ ...courses[0], marks }], { from: '2026-12-01', to: '2026-12-10' });
  assert.equal(row.missed, 5);
  assert.equal(row.before.status, 'warning');
  assert.equal(row.after.status, 'dn');
  assert.equal(row.after.remaining, 0);
});

test('planTrip can count the trip as excused', () => {
  const [row] = planTrip(term, courses, { from: '2026-08-30', to: '2026-09-03', excused: true });
  assert.equal(row.missed, 3);
  assert.equal(row.after.unexcused, 0);
  assert.equal(row.after.excused, 3);
  assert.equal(row.after.remaining, 9);
});

test('an excused trip only counts for attendance', () => {
  const marks = absent(sessionsFor(term, courses[0]), 8);
  const course = { ...courses[0], marks };
  const range = { from: '2026-12-01', to: '2026-12-10' };
  assert.equal(planTrip(term, [course], range)[0].after.status, 'dn');
  const [row] = planTrip(term, [course], { ...range, excused: true });
  assert.equal(row.after.absences, 13);
  assert.equal(row.after.remaining, 1);
  assert.equal(row.after.status, 'warning');
});

test('planTrip uses the rules', () => {
  const [row] = planTrip(term, courses, { from: '2026-08-30', to: '2026-09-03' }, { limit: '10%' });
  assert.equal(row.before.remaining, 4);
  assert.equal(row.after.remaining, 1);
});

test('planTrip returns nothing for a reversed or bad range', () => {
  assert.deepEqual(planTrip(term, courses, { from: '2026-09-03', to: '2026-08-30' }), []);
  assert.deepEqual(planTrip(term, courses, { from: '2026-09-03', to: '' }), []);
  assert.deepEqual(planTrip(term, courses, { from: '2026-02-31', to: '2026-03-02' }), []);
  assert.deepEqual(planTrip(term, courses, undefined), []);
});

test('planTrip outside the term misses nothing', () => {
  const rows = planTrip(term, courses, { from: '2027-01-01', to: '2027-01-10' });
  assert.deepEqual(rows.map((r) => r.missed), [0, 0]);
  assert.deepEqual(rows[0].after, rows[0].before);
});

test('planTrip does not change the saved marks', () => {
  const course = { code: 'MATH 101', lectureDays: ['U', 'T', 'R'], marks: { '2026-08-30:lecture': 'excused' } };
  planTrip(term, [course], { from: '2026-08-30', to: '2026-09-10' });
  assert.deepEqual(course.marks, { '2026-08-30:lecture': 'excused' });
});
