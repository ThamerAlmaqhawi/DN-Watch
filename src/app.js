import { DEFAULT_RULES, parseISO } from './core.js';
import { load, save } from './store.js';

let state = load();

const $ = (id) => document.getElementById(id);

const RULE_INPUTS = { limit: 'rule-limit', minAttendance: 'rule-min' };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function shortDate(iso) {
  const d = parseISO(iso);
  return d ? `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}` : iso;
}

function breakText(b) {
  if (!b.to || b.to === b.from) return shortDate(b.from);
  return `${shortDate(b.from)} - ${shortDate(b.to)}`;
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
  for (const [name, id] of Object.entries(RULE_INPUTS)) {
    $(id).value = state.rules[name];
  }
}

function render() {
  renderTerm();
  renderBreaks();
  renderRules();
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

for (const [name, id] of Object.entries(RULE_INPUTS)) {
  $(id).addEventListener('change', (e) => {
    state.rules[name] = e.target.value.trim() || DEFAULT_RULES[name];
    update();
  });
}

render();
