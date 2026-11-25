import {
  DEFAULT_RULES,
  nextMark,
  parseISO,
  parseRatio,
  sessionsFor,
  summarize,
  toISO,
  validateTerm,
} from './core.js';
import { load, save } from './store.js';

let state = load();

const $ = (id) => document.getElementById(id);

const RULES = [
  { name: 'limit', id: 'rule-limit', label: 'Unexcused limit' },
  { name: 'minAttendance', id: 'rule-min', label: 'Min attendance' },
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const MARK_LETTERS = { absent: 'A', excused: 'E', cancelled: 'C' };

const STATUS_LABELS = {
  ok: 'Safe',
  warning: 'Careful',
  limit: 'No more absences',
  dn: 'Over the limit (DN)',
  empty: 'No sessions',
};

function escapeHTML(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function shortDate(iso) {
  const d = parseISO(iso);
  return d ? `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}` : iso;
}

function breakText(b) {
  if (!b.to || b.to === b.from) return shortDate(b.from);
  return `${shortDate(b.from)} - ${shortDate(b.to)}`;
}

// local date, so "today" matches the student's calendar
function todayISO() {
  const now = new Date();
  return toISO(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

function update() {
  save(state);
  render();
}

function renderTerm() {
  $('term-start').value = state.term.start;
  $('term-end').value = state.term.end;
}

function renderBreaks() {
  const items = state.term.breaks.map((b, i) => {
    const li = document.createElement('li');
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Remove';
    remove.dataset.index = i;
    li.append(breakText(b), remove);
    return li;
  });
  $('break-list').replaceChildren(...items);
}

function renderRules() {
  for (const rule of RULES) {
    $(rule.id).value = state.rules[rule.name];
  }
}

function ruleErrors() {
  return RULES.filter((rule) => !parseRatio(state.rules[rule.name])).map(
    (rule) => `${rule.label} "${state.rules[rule.name]}" is not valid, using ${DEFAULT_RULES[rule.name]}.`,
  );
}

function renderErrors() {
  const errors = [...validateTerm(state.term), ...ruleErrors()];
  const items = errors.map((text) => {
    const li = document.createElement('li');
    li.textContent = text;
    return li;
  });
  $('term-errors').replaceChildren(...items);
  $('term-errors').hidden = errors.length === 0;
}

function sessionButton(session, mark, index, today) {
  let label = shortDate(session.date);
  if (session.kind === 'lab') label += ' lab';
  if (mark) label += ` ${MARK_LETTERS[mark]}`;
  const classes = ['session'];
  if (mark) classes.push(mark);
  if (session.date < today) classes.push('past');
  if (session.date === today) classes.push('today');
  const title = `${session.date} ${session.kind}${mark ? `: ${mark}` : ''}`;
  return `<button type="button" class="${classes.join(' ')}" data-course="${index}"
    data-key="${session.key}" title="${title}">${label}</button>`;
}

function courseCard(course, index, today) {
  const sessions = sessionsFor(state.term, course);
  const s = summarize(sessions, course.marks, state.rules, today);
  const buttons = sessions.map((session) =>
    sessionButton(session, course.marks[session.key], index, today),
  );
  return `
    <div class="course">
      <h3>${escapeHTML(course.code)} <span class="status">${STATUS_LABELS[s.status]}</span></h3>
      <p>Absences left: <b>${s.remaining}</b></p>
      <p class="stats">
        <span>Unexcused ${s.unexcused}/${s.maxUnexcused}</span>
        <span>All absences ${s.absences}/${s.maxAbsences}</span>
        <span>Held ${s.held}/${s.total}</span>
      </p>
      <div class="sessions">${buttons.join('')}</div>
      <button type="button" class="remove" data-remove="${index}">Remove course</button>
    </div>`;
}

function renderCourses() {
  const today = todayISO();
  $('course-list').innerHTML = state.courses.map((c, i) => courseCard(c, i, today)).join('');
}

function render() {
  renderTerm();
  renderBreaks();
  renderRules();
  renderErrors();
  renderCourses();
}

$('term-start').addEventListener('change', (e) => {
  state.term.start = e.target.value;
  update();
});

$('term-end').addEventListener('change', (e) => {
  state.term.end = e.target.value;
  update();
});

$('break-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  if (!form.from.value) return;
  state.term.breaks.push({ from: form.from.value, to: form.to.value });
  state.term.breaks.sort((a, b) => a.from.localeCompare(b.from));
  form.reset();
  update();
});

$('break-list').addEventListener('click', (e) => {
  const index = e.target.dataset.index;
  if (index === undefined) return;
  state.term.breaks.splice(Number(index), 1);
  update();
});

for (const rule of RULES) {
  $(rule.id).addEventListener('change', (e) => {
    state.rules[rule.name] = e.target.value.trim() || DEFAULT_RULES[rule.name];
    update();
  });
}

$('course-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  const data = new FormData(form);
  const code = data.get('code').trim().replace(/\s+/g, ' ').toUpperCase();
  const error = $('course-error');
  if (!code) return;
  if (state.courses.some((c) => c.code.toUpperCase() === code)) {
    error.textContent = `${code} is already in the list.`;
    error.hidden = false;
    return;
  }
  error.hidden = true;
  state.courses.push({
    code,
    lectureDays: data.getAll('lecture'),
    labDays: data.getAll('lab'),
    labStart: data.get('labStart'),
    marks: {},
  });
  form.reset();
  update();
});

$('course-list').addEventListener('click', (e) => {
  const remove = e.target.closest('button[data-remove]');
  if (remove) {
    const index = Number(remove.dataset.remove);
    if (confirm(`Remove ${state.courses[index].code} and its marks?`)) {
      state.courses.splice(index, 1);
      update();
    }
    return;
  }

  const button = e.target.closest('button[data-key]');
  if (!button) return;
  const course = state.courses[Number(button.dataset.course)];
  const key = button.dataset.key;
  const mark = nextMark(course.marks[key]);
  if (mark) course.marks[key] = mark;
  else delete course.marks[key];
  update();
});

render();
