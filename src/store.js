import { DAYS, DEFAULT_RULES, MARKS, parseISO, parseRatio } from './core.js';

const KEY = 'dn-watch';
const SESSION_KEY = /^(\d{4}-\d{2}-\d{2}):(lecture|lab)$/;

export function emptyState() {
  return {
    term: { start: '', end: '', breaks: [] },
    rules: { ...DEFAULT_RULES },
    courses: [],
  };
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isoOrEmpty(value) {
  return typeof value === 'string' && parseISO(value) ? value.trim() : '';
}

function normalizeBreak(b) {
  const from = isoOrEmpty(b?.from);
  return from ? { from, to: isoOrEmpty(b.to) } : null;
}

function normalizeDays(list) {
  if (!Array.isArray(list)) return [];
  return DAYS.map((d) => d.code).filter((code) => list.includes(code));
}

function normalizeMarks(marks) {
  const out = {};
  if (!isObject(marks)) return out;
  for (const [key, mark] of Object.entries(marks)) {
    const m = SESSION_KEY.exec(key);
    if (m && parseISO(m[1]) && MARKS.includes(mark)) out[key] = mark;
  }
  return out;
}

function normalizeCourse(c) {
  const code = typeof c?.code === 'string' ? c.code.trim() : '';
  if (!code) return null;
  return {
    code,
    lectureDays: normalizeDays(c.lectureDays),
    labDays: normalizeDays(c.labDays),
    labStart: isoOrEmpty(c.labStart),
    marks: normalizeMarks(c.marks),
  };
}

export function normalize(data) {
  const state = emptyState();
  if (!isObject(data)) return state;

  const term = isObject(data.term) ? data.term : {};
  state.term.start = isoOrEmpty(term.start);
  state.term.end = isoOrEmpty(term.end);
  if (Array.isArray(term.breaks)) {
    state.term.breaks = term.breaks.map(normalizeBreak).filter(Boolean);
  }

  const rules = isObject(data.rules) ? data.rules : {};
  for (const name of Object.keys(DEFAULT_RULES)) {
    if (parseRatio(rules[name])) state.rules[name] = String(rules[name]).trim();
  }

  const seen = new Set();
  for (const course of Array.isArray(data.courses) ? data.courses : []) {
    const c = normalizeCourse(course);
    if (!c || seen.has(c.code.toUpperCase())) continue;
    seen.add(c.code.toUpperCase());
    state.courses.push(c);
  }
  return state;
}

export function load(storage = globalThis.localStorage) {
  try {
    const text = storage.getItem(KEY);
    return text ? normalize(JSON.parse(text)) : emptyState();
  } catch {
    return emptyState();
  }
}

export function save(state, storage = globalThis.localStorage) {
  try {
    storage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function exportText(state) {
  return JSON.stringify(state, null, 2) + '\n';
}

export function importText(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('The file is not valid JSON.');
  }
  if (!isObject(data)) throw new Error('The file does not contain DN Watch data.');
  return normalize(data);
}
