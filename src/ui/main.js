// Loads the data, holds the one game, routes between screens and runs actions.
import { createEngine, GameError } from '../engine/index.js';
import { html, plural } from './dom.js';
import { clearGame, loadBest, loadGame, recordLife, saveGame } from './store.js';
import * as home from './screen-home.js';
import * as list from './screen-peaks.js';
import * as hill from './screen-climb.js';
import * as admin from './screen-life.js';

const app = document.getElementById('app');
const toastBox = document.getElementById('toast');
const dialog = document.getElementById('confirm');
const SCREENS = { title: home.title, credits: home.credits, birth: home.birth, opening: home.opening, year: home.year, peaks: list.peaks, peak: list.peak, climb: hill.climb, outcome: hill.outcome, life: admin.life, obituary: admin.obituary };

let engine;
let data;
let s = null; // engine state
let ui = {}; // saved alongside it: which interstitial is showing
let view = { name: 'title', arg: null };
let depth = 0;
let filters = list.defaultFilters();
let options = null;
let optionsFor = null;
let tab = 'job';
let shown = '';
let shownAt = 0;
let listScroll = 0;

const seed = () => crypto.getRandomValues(new Int32Array(1))[0];
const context = () => ({ engine, data, s, ui, view, filters, options, tab, best: loadBest() });

// Some states of the game override whatever page was asked for.
function screenName() {
  if (view.name === 'title' || view.name === 'credits') return view.name;
  if (!s) return 'title';
  if (ui.outcome && s.lastClimb) return 'outcome';
  if (s.phase === 'dead') return 'obituary';
  if (s.phase === 'climb') return 'climb';
  if (s.phase === 'birth') return 'birth';
  if (s.phase === 'event' || ui.opening) return 'opening';
  if (view.name === 'peak' && !data.mountains.some((m) => m.id === view.arg)) return 'peaks';
  return ['year', 'peaks', 'peak', 'life'].includes(view.name) ? view.name : 'year';
}

function render() {
  const name = screenName();
  if (name === 'peak' && optionsFor !== view.arg) {
    optionsFor = view.arg;
    options = list.defaultOptions(s, data.mountains.find((m) => m.id === view.arg));
  }
  const key = `${name}:${name === 'peak' ? view.arg : name === 'climb' ? s.climb.used.length : ''}`;
  const same = key === shown;
  const focused = document.activeElement?.dataset;
  const refocus = focused && { key: focused.key, act: focused.act, arg: focused.arg };
  const scroll = window.scrollY;
  app.innerHTML = String(SCREENS[name](context()));
  app.dataset.screen = name;
  if (same) {
    window.scrollTo(0, scroll);
    const again = [...app.querySelectorAll('[data-act]')].find((el) => (refocus?.key
      ? el.dataset.key === refocus.key
      : el.dataset.act === refocus?.act && el.dataset.arg === refocus?.arg) && !el.disabled);
    (again ?? app.querySelector('h1'))?.focus({ preventScroll: true });
  } else {
    window.scrollTo(0, name === 'peaks' ? listScroll : 0);
    if (shown) app.querySelector('h1')?.focus({ preventScroll: true });
    shownAt = performance.now();
  }
  shown = key;
}

function toast(message) {
  toastBox.textContent = message;
  toastBox.classList.add('on');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => toastBox.classList.remove('on'), 3500);
}

function ask(message, yes) {
  return new Promise((resolve) => {
    dialog.innerHTML = String(html`<form method="dialog"><p>${message}</p>
      <button class="btn primary" value="yes">${yes}</button><button class="btn" value="no" autofocus>Not yet</button></form>`);
    dialog.returnValue = 'no';
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'yes'), { once: true });
    dialog.showModal();
  });
}

function save() {
  if (s && !saveGame(s, ui)) toast('This browser will not save the game. It lasts until you close the page.');
}

// Records a finished life once, whichever way it ended.
function settle() {
  if (s?.phase === 'dead' && !ui.recorded) {
    recordLife(engine.obituary(s));
    ui.recorded = true;
  }
}

function commit(next) {
  s = next;
  settle();
  save();
  render();
}

// History: title is at depth 0, the year at 1, pages opened from it deeper.
function go(name, arg = null) {
  if (view.name === 'peaks') listScroll = window.scrollY;
  depth += 1;
  view = { name, arg };
  history.pushState({ ...view, depth }, '');
  render();
}

// Return to the year, keeping the title one step behind it.
function goHome() {
  listScroll = 0;
  if (depth > 1) history.go(1 - depth);
  else if (depth === 0) go('year');
  else {
    view = { name: 'year', arg: null };
    history.replaceState({ ...view, depth }, '');
    render();
  }
}

function beginLife(state) {
  s = state;
  ui = {};
  optionsFor = null;
  filters = list.defaultFilters();
  tab = 'job';
  save();
  shown = '';
  goHome();
}

function startYear(from, first) {
  const next = engine.beginYear(from);
  ui = { opening: { fitness: s.fitness, first } };
  commit(next);
}

const actions = {
  back: () => (depth > 0 ? history.back() : goHome()),
  go: (arg) => go(arg),
  title: () => (depth > 0 ? history.go(-depth) : render()),
  continue: () => go('year'),
  async 'new-life'() {
    if (s && s.phase !== 'dead' && !(await ask(`${s.name} is still alive. Abandon them for a new life?`, 'Abandon them'))) return;
    beginLife(engine.newLife({ seed: seed() }));
  },
  reborn: () => beginLife(engine.newLife({ seed: seed() })),
  heir: () => beginLife(engine.newHeir(s, { seed: seed() })),
  'start-life': () => startYear(s, true),
  event(i) { commit(engine.chooseEvent(s, Number(i))); },
  'into-year'() {
    ui = {};
    save();
    goHome();
  },
  train: () => commit(engine.train(s)),
  overtime: () => commit(engine.overtime(s)),
  async 'end-year'() {
    if (s.weeks > 0 && !(await ask(`You have ${plural(s.weeks, 'free week')} unused. They do not carry over. End the year anyway?`, 'End the year'))) return;
    const ended = engine.endYear(s);
    if (ended.phase === 'dead') {
      ui = {};
      commit(ended);
    } else startYear(ended, false);
  },
  peak(id) {
    optionsFor = null;
    go('peak', id);
  },
  option(arg) {
    const [key, value] = arg.split(':');
    options = { ...options, [key]: key === 'guide' ? value === 'true' : value };
    for (const button of app.querySelectorAll(`[data-act="option"][data-arg^="${key}:"]`)) {
      button.setAttribute('aria-pressed', String(button.dataset.arg === arg));
    }
    const parts = list.quoteParts(context(), data.mountains.find((m) => m.id === view.arg), options);
    app.querySelector('#quote').innerHTML = String(parts.quote);
    app.querySelector('#bar').innerHTML = String(parts.bar);
  },
  'set-off'() {
    const next = engine.startClimb(s, view.arg, options);
    ui = next.phase === 'climb' ? {} : { outcome: true };
    commit(next);
  },
  card(i) {
    const next = engine.chooseClimbCard(s, Number(i));
    if (next.phase !== 'climb') ui = { outcome: true };
    commit(next);
  },
  'close-outcome'() {
    delete ui.outcome;
    save();
    if (s.phase === 'dead') render();
    else goHome();
  },
  toggle(key) {
    filters[key] = !filters[key];
    app.querySelector(`[data-act="toggle"][data-arg="${key}"]`).setAttribute('aria-pressed', String(filters[key]));
    refreshList();
  },
  'clear-filters'() {
    filters = { ...list.defaultFilters(), sort: filters.sort };
    render();
  },
  tab(id) {
    tab = id;
    render();
  },
  career(id) { adminAction(engine.changeCareer(s, id)); },
  course(id) { adminAction(engine.startCourse(s, id)); },
  move(id) { adminAction(engine.move(s, id)); },
  kit(level) { adminAction(engine.buyKit(s, Number(level))); },
};

function adminAction(next) {
  commit(next);
  toast(next.lastResult);
}

function refreshList() {
  const { count, rows } = list.peakRows(context());
  app.querySelector('#count').textContent = count;
  app.querySelector('#rows').innerHTML = String(rows);
}

function fail(error) {
  if (error instanceof GameError) {
    toast(error.message);
    return;
  }
  console.error(error);
  app.innerHTML = String(html`<main class="broken"><h1>Something has gone wrong</h1>
    <p>This is our fault, though a form may be required.</p>
    <button class="btn primary" data-act="reset">Clear the save and start again</button></main>`);
}

actions.reset = () => {
  clearGame();
  location.reload();
};

app.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-act]');
  if (!button || button.disabled || dialog.open) return;
  const { act, arg } = button.dataset;
  // A double tap must not answer the next card as well.
  if ((act === 'card' || act === 'event') && performance.now() - shownAt < 300) return;
  try {
    await actions[act]?.(arg);
  } catch (error) {
    fail(error);
  }
});

app.addEventListener('change', (event) => {
  const { filter } = event.target.dataset;
  if (!filter) return;
  filters[filter] = event.target.value;
  refreshList();
});

// A missing picture leaves the drawn placeholder behind it.
app.addEventListener('error', (event) => {
  if (event.target.tagName === 'IMG') event.target.hidden = true;
}, true);

window.addEventListener('popstate', (event) => {
  if (dialog.open) dialog.close('no');
  depth = event.state?.depth ?? 0;
  view = { name: event.state?.name ?? 'title', arg: event.state?.arg ?? null };
  try { render(); } catch (error) { fail(error); }
});

async function boot() {
  const json = async (name) => {
    const res = await fetch(new URL(`../../data/${name}.json`, import.meta.url));
    if (!res.ok) throw new Error(`${name}.json: ${res.status}`);
    return res.json();
  };
  const names = ['regions', 'mountains', 'locations', 'births', 'careers', 'events'];
  const loaded = await Promise.all(names.map(json));
  data = Object.fromEntries(names.map((n, i) => [n, loaded[i]]));
  engine = createEngine(data);

  const { game, corrupt } = loadGame(data);
  if (game) ({ state: s, ui } = game);
  // A reload keeps your place; a fresh visit starts at the title.
  depth = history.state?.depth ?? 0;
  view = { name: history.state?.name ?? 'title', arg: history.state?.arg ?? null };
  history.replaceState({ ...view, depth }, '');
  history.scrollRestoration = 'manual';
  try {
    if (s) {
      // A save caught between two years is simply dealt the next one.
      if (s.phase === 'year' && !s.yearOpen) s = engine.beginYear(s);
      settle();
    }
    render();
  } catch (error) {
    console.warn('Save discarded:', error);
    s = null;
    ui = {};
    clearGame();
    view = { name: 'title', arg: null };
    render();
    toast('Your saved life could not be read. It has been filed.');
  }
  if (corrupt) toast('Your saved life could not be read. It has been filed.');
}

boot().catch((error) => {
  console.error(error);
  app.innerHTML = '<main class="broken"><h1>The mountains have not arrived</h1><p>Check your connection and reload the page.</p></main>';
});
