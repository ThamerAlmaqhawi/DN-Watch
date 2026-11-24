import { DEFAULT_RULES } from './core.js';

const KEY = 'dn-watch';

export function emptyState() {
  return {
    term: { start: '', end: '', breaks: [] },
    rules: { ...DEFAULT_RULES },
    courses: [],
  };
}

export function load(storage = globalThis.localStorage) {
  try {
    const text = storage.getItem(KEY);
    if (!text) return emptyState();
    const data = JSON.parse(text);
    return data && typeof data === 'object' && !Array.isArray(data) ? { ...emptyState(), ...data } : emptyState();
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
