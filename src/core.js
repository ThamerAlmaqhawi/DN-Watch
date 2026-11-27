const DAY_MS = 24 * 60 * 60 * 1000;

// index matches getUTCDay(), Sunday is 0
export const DAYS = [
  { code: 'U', name: 'Sun' },
  { code: 'M', name: 'Mon' },
  { code: 'T', name: 'Tue' },
  { code: 'W', name: 'Wed' },
  { code: 'R', name: 'Thu' },
];

export function parseISO(text) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text ?? '').trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const date = new Date(Date.UTC(y, mo, d));
  // Date.UTC rolls 2026-02-31 over to March, so check it came back the same
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo || date.getUTCDate() !== d) {
    return null;
  }
  return date;
}

export function toISO(date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(date, days) {
  return new Date(date.getTime() + days * DAY_MS);
}

function dayCode(date) {
  return DAYS[date.getUTCDay()]?.code;
}

function breakRanges(breaks) {
  return (breaks ?? [])
    .map((b) => {
      const from = parseISO(b.from);
      return { from, to: b.to ? parseISO(b.to) : from };
    })
    .filter((r) => r.from && r.to);
}

export function sessionsFor(term, course) {
  const start = parseISO(term?.start);
  const end = parseISO(term?.end);
  if (!start || !end || end < start) return [];

  const breaks = breakRanges(term.breaks);
  const lectures = new Set(course.lectureDays ?? []);
  const labs = new Set(course.labDays ?? []);
  const labStart = parseISO(course.labStart) ?? start;
  const sessions = [];

  for (let d = start; d <= end; d = addDays(d, 1)) {
    if (breaks.some((r) => d >= r.from && d <= r.to)) continue;
    const code = dayCode(d);
    const date = toISO(d);
    if (lectures.has(code)) sessions.push({ date, kind: 'lecture', key: `${date}:lecture` });
    if (labs.has(code) && d >= labStart) sessions.push({ date, kind: 'lab', key: `${date}:lab` });
  }
  return sessions;
}

function checkDate(value, label, errors) {
  if (!String(value ?? '').trim()) errors.push(`${label} is missing.`);
  else if (!parseISO(value)) errors.push(`${label} is not a valid date.`);
}

export function validateTerm(term) {
  const errors = [];
  checkDate(term?.start, 'Start date', errors);
  checkDate(term?.end, 'End date', errors);
  const start = parseISO(term?.start);
  const end = parseISO(term?.end);
  if (start && end && end < start) errors.push('The term ends before it starts.');

  (term?.breaks ?? []).forEach((b, i) => {
    const name = `Break ${i + 1}`;
    const from = parseISO(b?.from);
    const to = b?.to ? parseISO(b.to) : from;
    if (!from) errors.push(`${name} has no valid start date.`);
    else if (!to) errors.push(`${name} has an invalid end date.`);
    else if (to < from) errors.push(`${name} ends before it starts.`);
    else if (start && end && (to < start || from > end)) errors.push(`${name} is outside the term.`);
  });
  return errors;
}

export function validateCourse(term, course) {
  if (!course?.labStart || !course.labDays?.length) return [];
  const labStart = parseISO(course.labStart);
  if (!labStart) return ['Labs start date is not valid.'];
  const start = parseISO(term?.start);
  const end = parseISO(term?.end);
  if (start && end && (labStart < start || labStart > end)) {
    return ['Labs start date is outside the term.'];
  }
  return [];
}

function gcd(a, b) {
  while (b) [a, b] = [b, a % b];
  return a;
}

function fraction(num, den) {
  if (den <= 0 || num > den) return null;
  const g = gcd(num, den) || 1;
  return { num: num / g, den: den / g };
}

// "2/3", "20%", "75" (percent) or "0.75"
export function parseRatio(text) {
  const s = String(text ?? '').trim();

  let m = /^(\d+)\s*\/\s*(\d+)$/.exec(s);
  if (m) return fraction(Number(m[1]), Number(m[2]));

  m = /^(\d*)(?:\.(\d{1,6}))?\s*(%?)$/.exec(s);
  if (!m || (m[1] === '' && m[2] === undefined)) return null;
  const decimals = m[2] ?? '';
  const num = Number(m[1] + decimals);
  let den = 10 ** decimals.length;
  if (m[3] === '%' || num > den) den *= 100;
  return fraction(num, den);
}

export function formatRatio({ num, den }) {
  if (100 % den === 0) return `${(num * 100) / den}%`;
  return `${num}/${den}`;
}

export const DEFAULT_RULES = { limit: '20%', minAttendance: '2/3' };

export const MARKS = ['absent', 'excused', 'cancelled'];

// no mark -> absent -> excused -> cancelled -> no mark (null)
export function nextMark(mark) {
  return MARKS[MARKS.indexOf(mark) + 1] ?? null;
}

function ratioOr(text, fallback) {
  return parseRatio(text) ?? parseRatio(fallback);
}

export function summarize(sessions, marks = {}, rules = {}, today = null) {
  const limit = ratioOr(rules?.limit, DEFAULT_RULES.limit);
  const minAttendance = ratioOr(rules?.minAttendance, DEFAULT_RULES.minAttendance);
  const day = parseISO(today);
  const todayISO = day ? toISO(day) : '';

  let total = 0;
  let held = 0;
  let unexcused = 0;
  let excused = 0;
  let cancelled = 0;
  for (const s of sessions) {
    const mark = marks[s.key];
    if (mark === 'cancelled') {
      cancelled++;
      continue;
    }
    total++;
    if (todayISO && s.date <= todayISO) held++;
    if (mark === 'absent') unexcused++;
    else if (mark === 'excused') excused++;
  }
  // excused absences still count against the attendance rule
  const absences = unexcused + excused;

  const maxUnexcused = Math.floor((total * limit.num) / limit.den);
  const minAttended = Math.ceil((total * minAttendance.num) / minAttendance.den);
  const maxAbsences = total - minAttended;
  const remaining = Math.max(0, Math.min(maxUnexcused - unexcused, maxAbsences - absences));

  let status = 'ok';
  if (total === 0) status = 'empty';
  else if (unexcused > maxUnexcused || absences > maxAbsences) status = 'dn';
  else if (remaining === 0) status = 'limit';
  else if (remaining <= 2) status = 'warning';

  return {
    total,
    held,
    upcoming: total - held,
    cancelled,
    unexcused,
    excused,
    absences,
    maxUnexcused,
    minAttended,
    maxAbsences,
    remaining,
    status,
  };
}

// sessions in the trip that are not marked yet count as missed
export function planTrip(term, courses, trip, rules = {}) {
  const from = parseISO(trip?.from);
  const to = parseISO(trip?.to);
  if (!from || !to || to < from) return [];
  const first = toISO(from);
  const last = toISO(to);
  const mark = trip.excused ? 'excused' : 'absent';

  return (courses ?? []).map((course) => {
    const sessions = sessionsFor(term, course);
    const marks = course.marks ?? {};
    const after = { ...marks };
    let missed = 0;
    for (const s of sessions) {
      if (s.date < first || s.date > last || marks[s.key]) continue;
      after[s.key] = mark;
      missed++;
    }
    return {
      code: course.code,
      missed,
      before: summarize(sessions, marks, rules),
      after: summarize(sessions, after, rules),
    };
  });
}
