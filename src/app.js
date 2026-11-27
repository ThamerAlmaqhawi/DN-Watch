import {
  DEFAULT_RULES,
  nextMark,
  parseISO,
  parseRatio,
  planTrip,
  sessionsFor,
  summarize,
  toISO,
  validateCourse,
  validateTerm,
} from './core.js';
import { emptyState, exportText, importText, load, save } from './store.js';

let state = load();
// the trip is only a what-if, so it is not saved
const trip = { from: '', to: '', excused: false };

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
  const warnings = validateCourse(state.term, course).map((text) => `<p class="errors">${text}</p>`);
  return `
    <div class="course ${s.status}">
      <h3>${escapeHTML(course.code)} <span class="status">${STATUS_LABELS[s.status]}</span></h3>
      <p>Absences left: <b>${s.remaining}</b></p>
      <p class="stats">
        <span>Unexcused ${s.unexcused}/${s.maxUnexcused}</span>
        <span>All absences ${s.absences}/${s.maxAbsences}</span>
        <span>Held ${s.held}/${s.total}</span>
      </p>
      ${warnings.join('')}
      <div class="sessions">${buttons.join('')}</div>
      <button type="button" class="remove" data-remove="${index}">Remove course</button>
    </div>`;
}

function emptyNote() {
  if (!state.term.start || !state.term.end) {
    return '<p class="note">Set the term start and end dates to see sessions.</p>';
  }
  if (state.courses.length === 0) return '<p class="note">No courses yet. Add one below.</p>';
  return '';
}

function renderCourses() {
  const today = todayISO();
  const cards = state.courses.map((c, i) => courseCard(c, i, today));
  $('course-list').innerHTML = emptyNote() + cards.join('');
}

function tripRow(row) {
  return `<tr>
    <td>${escapeHTML(row.code)}</td>
    <td>${row.missed}</td>
    <td>${row.before.remaining}</td>
    <td>${row.after.remaining}</td>
    <td class="status ${row.after.status}">${STATUS_LABELS[row.after.status]}</td>
  </tr>`;
}

function renderTrip() {
  // leaving "to" empty means a one-day trip
  const range = { ...trip, to: trip.to || trip.from };
  const reversed = range.from && range.to < range.from;
  const rows = planTrip(state.term, state.courses, range, state.rules);
  $('trip-error').textContent = reversed ? 'The trip ends before it starts.' : '';
  $('trip-error').hidden = !reversed;
  $('trip-table').tBodies[0].innerHTML = rows.map(tripRow).join('');
  $('trip-table').hidden = rows.length === 0;
  $('trip-empty').hidden = state.courses.length > 0;
}

function render() {
  renderTerm();
  renderBreaks();
  renderRules();
  renderErrors();
  renderCourses();
  renderTrip();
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

$('trip-form').addEventListener('change', (e) => {
  const form = e.currentTarget;
  trip.from = form.from.value;
  trip.to = form.to.value;
  trip.excused = form.excused.checked;
  renderTrip();
});

$('trip-form').addEventListener('submit', (e) => e.preventDefault());

$('export').addEventListener('click', () => {
  const blob = new Blob([exportText(state)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'dn-watch.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

function showDataMessage(text, isError) {
  const message = $('data-message');
  message.textContent = text;
  message.className = isError ? 'errors' : 'note';
  message.hidden = false;
}

$('import').addEventListener('click', () => $('import-file').click());

$('import-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    state = importText(await file.text());
  } catch (err) {
    showDataMessage(err.message, true);
    return;
  }
  update();
  const n = state.courses.length;
  showDataMessage(`Imported ${n} ${n === 1 ? 'course' : 'courses'}.`, false);
});

$('clear').addEventListener('click', () => {
  if (!confirm('Delete the term, all courses and all marks?')) return;
  state = emptyState();
  update();
  showDataMessage('All data cleared.', false);
});

render();
