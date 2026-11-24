import { load, save } from './store.js';

let state = load();

const $ = (id) => document.getElementById(id);

function update() {
  save(state);
  render();
}

function renderTerm() {
  $('term-start').value = state.term.start;
  $('term-end').value = state.term.end;
}

function render() {
  renderTerm();
}

$('term-start').addEventListener('change', (e) => {
  state.term.start = e.target.value;
  update();
});

$('term-end').addEventListener('change', (e) => {
  state.term.end = e.target.value;
  update();
});

render();
