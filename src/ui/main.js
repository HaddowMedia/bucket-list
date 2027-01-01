// Loads the data, holds the one game, routes between screens and runs actions.
import { createEngine, GameError } from '../engine/index.js';
import { html, setGraves, setPortrait } from './dom.js';
import { clearGame, loadBest, loadGame, recordLife, saveGame } from './store.js';
import * as home from './screen-home.js';
import * as list from './screen-peaks.js';
import * as hill from './screen-climb.js';
import * as admin from './screen-life.js';

const app = document.getElementById('app');
const toastBox = document.getElementById('toast');
const dialog = document.getElementById('confirm');
const SCREENS = {
  title: home.title, credits: home.credits, graveside: home.graveside, vow: home.vow, hub: home.hub, cutaway: admin.cutaway,
  challenge: hill.challenge, summit: hill.summit, peaks: list.peaks, peak: list.peak, passport: list.passport,
  work: admin.work, job: admin.job, obituary: admin.obituary,
};
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

let engine;
let data;
let s = null; // engine state
let ui = {}; // saved alongside it: whether the graveside is showing
let view = { name: 'title', arg: null };
let stopChallenge = null; // ends the test of timing in progress; its progress is never saved
let note = ''; // said once, on the next screen
let depth = 0;
const noFilters = () => ({ area: '', now: false });
let filters = noFilters();
let shown = '';
let turnedAt = 0;
let listScroll = 0;
let rewinding = false;
const summits = new Map();

const seed = () => crypto.getRandomValues(new Int32Array(1))[0];
const context = () => ({ engine, data, s, ui, view, note, filters, best: loadBest() });
const peakById = (id) => data.mountains.find((m) => m.id === id);

// Some states of the game override whatever page was asked for.
function screenName() {
  if (view.name === 'title' || view.name === 'credits') return view.name;
  if (!s) return 'title';
  if (s.phase === 'dead') return 'obituary';
  if (s.phase !== 'hub') return s.phase; // cutaway, challenge, summit
  if (ui.graves) return 'graveside';
  if (ui.vow) return 'vow';
  if (view.name === 'job' && !data.careers.careers.some((c) => c.id === view.arg)) return 'hub';
  if (view.name === 'peak' && !peakById(view.arg)) return 'hub';
  return ['peaks', 'peak', 'passport', 'work', 'job'].includes(view.name) ? view.name : 'hub';
}

// The picture says where its own summit is, when it knows.
function summitOf(id) {
  if (!summits.has(id)) {
    summits.set(id, fetch(new URL(`../../assets/peaks/${encodeURIComponent(id)}.svg`, import.meta.url))
      .then((res) => (res.ok ? res.text() : ''))
      .then((svg) => {
        const ridge = svg.match(/data-peak="([^"]+)"/)?.[1].trim().split(/\s+/).map(Number);
        if (!ridge?.every(Number.isFinite)) return [200, 100];
        const top = Math.min(...ridge);
        const x = (ridge.indexOf(top) + ridge.lastIndexOf(top)) / 2 / (ridge.length - 1) * 400;
        return [Math.max(70, Math.min(330, x)), Math.max(45, top)];
      })
      .catch(() => [200, 100]));
  }
  return summits.get(id);
}

// The age on a cutaway counts up while the lines arrive.
function countAge() {
  const { from, to } = s.cutaway;
  const out = app.querySelector('#age');
  const length = calm.matches ? 0 : Math.min(1400, 350 * (to - from));
  const began = performance.now();
  const count = (now) => {
    if (!out.isConnected) return;
    const t = length ? Math.max(0, Math.min(1, (now - began) / length)) : 1;
    out.textContent = Math.round(from + (to - from) * t);
    if (t < 1) requestAnimationFrame(count);
  };
  requestAnimationFrame(count);
}

function render() {
  const name = screenName();
  const key = `${name}:${name === 'peak' || name === 'job' ? view.arg : ''}`;
  const same = key === shown;
  // A challenge in progress is left alone.
  if (same && name === 'challenge') return;
  stopChallenge?.();
  stopChallenge = null;
  const focused = document.activeElement?.dataset;
  const refocus = focused && { act: focused.act, arg: focused.arg };
  const scroll = window.scrollY;
  app.innerHTML = String(SCREENS[name](context()));
  app.dataset.screen = name;
  if (same) {
    window.scrollTo(0, scroll);
    const again = [...app.querySelectorAll('[data-act]')].find((el) => el.dataset.act === refocus?.act && el.dataset.arg === refocus?.arg && !el.disabled);
    (again ?? app.querySelector('h1'))?.focus({ preventScroll: true });
  } else {
    window.scrollTo(0, name === 'peaks' ? listScroll : 0);
    if (shown) app.querySelector('h1')?.focus({ preventScroll: true });
  }
  if (!same) turnedAt = performance.now();
  shown = key;
  if (name === 'cutaway' && !same) countAge();
  if (name === 'challenge') {
    const { peakId, kind, moves } = s.challenge;
    stopChallenge = hill.play(app.firstElementChild, {
      kind, moves, grade: peakById(peakId).grade, age: s.age, calm: calm.matches, summit: summitOf(peakId),
      done: (slips) => {
        try { advance(engine.finishChallenge(s, slips)); } catch (error) { fail(error); }
      },
    });
  }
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
}

// History: title is at depth 0, the hub at 1, pages opened from it deeper.
function go(name, arg = null) {
  if (view.name === 'peaks') listScroll = window.scrollY;
  depth += 1;
  view = { name, arg };
  history.pushState({ ...view, depth }, '');
  render();
}

// Return to the hub, keeping the title one step behind it.
function goHome() {
  listScroll = 0;
  if (depth > 1) history.go(1 - depth);
  else if (depth === 0) go('hub');
  else {
    view = { name: 'hub', arg: null };
    history.replaceState({ ...view, depth }, '');
    render();
  }
}

// Back to the hub's place in history, before drawing what happens next.
function rewind() {
  view = { name: 'hub', arg: null };
  listScroll = 0;
  if (depth > 1) {
    rewinding = true;
    history.go(1 - depth);
    depth = 1;
  } else {
    depth = 1;
    history.replaceState({ ...view, depth }, '');
  }
}

// Show a page in place of this one, without leaving a trail.
function swap(name, arg = null) {
  view = { name, arg };
  if (depth === 0) depth = 1;
  history.replaceState({ ...view, depth }, '');
  render();
}

function beginLife(state) {
  s = state;
  ui = { graves: true };
  note = '';
  shown = '';
  filters = noFilters();
  save();
  goHome();
}

// Takes a new state from the engine and shows whatever it leads to.
function advance(next) {
  ui = {};
  note = '';
  commit(next);
  shown = '-'; // always a fresh page
  rewind();
  render();
}

const jobName = (id) => data.careers.careers.find((c) => c.id === id).name;

const actions = {
  back: () => (depth > 0 ? history.back() : goHome()),
  go(arg) {
    note = '';
    go(arg);
  },
  title: () => (depth > 0 ? history.go(-depth) : render()),
  continue: () => go('hub'),
  async 'new-life'() {
    if (s && s.phase !== 'dead' && !(await ask(`${s.name} is still alive. Abandon them for a new life?`, 'Abandon them'))) return;
    beginLife(engine.newLife({ seed: seed() }));
  },
  reborn: () => beginLife(engine.newLife({ seed: seed() })),
  heir: () => beginLife(engine.newHeir(s, { seed: seed() })),
  begin() {
    ui = ui.graves && s.promise ? { vow: true } : {};
    save();
    swap(ui.vow ? 'vow' : 'hub');
  },
  peak(id) {
    note = '';
    go('peak', id);
  },
  'set-off': () => advance(engine.go(s, view.arg)),
  'carry-on': () => {
    // The job is named when training ends.
    const next = engine.continue(s);
    const trained = s.cutaway?.kind === 'training' && next.phase === 'hub';
    advance(next);
    if (trained) {
      note = `You are now a ${jobName(next.career).toLowerCase()}.`;
      render();
    }
  },
  jobpage(id) {
    note = '';
    go('job', id);
  },
  take() {
    const next = engine.takeJob(s, view.arg);
    advance(next);
    if (next.phase === 'hub') {
      note = `You are now a ${jobName(next.career).toLowerCase()}.`;
      render();
    }
  },
  rest() {
    const next = engine.restYear(s);
    advance(next);
    if (next.phase === 'hub') {
      note = `A year goes by. You are ${next.age}.`;
      render();
    }
  },
  toggle(key) {
    filters[key] = !filters[key];
    app.querySelector(`[data-act="toggle"][data-arg="${key}"]`).setAttribute('aria-pressed', String(filters[key]));
    refreshList();
  },
  'clear-filters'() {
    filters = noFilters();
    render();
  },
};

function refreshList() {
  app.querySelector('#rows').innerHTML = String(html`${list.peakRows(context())}`);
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
  // A tap on a cutaway shows every line at once.
  app.querySelector('.cutaway')?.classList.add('all');
  const button = event.target.closest('[data-act]');
  if (!button || button.disabled || dialog.open) return;
  const { act, arg } = button.dataset;
  // A double tap on one page must not also press the button on the next.
  if (['carry-on', 'begin', 'take'].includes(act) && performance.now() - turnedAt < 350) return;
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
  if (rewinding) {
    rewinding = false; // the page is already drawn
    return;
  }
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
  const names = ['areas', 'mountains', 'locations', 'births', 'careers', 'events', 'promises'];
  const loaded = await Promise.all(names.map(json));
  data = Object.fromEntries(names.map((n, i) => [n, loaded[i]]));
  engine = createEngine(data);
  // The game is playable without faces.
  await Promise.all([
    import('./portrait.js').then((m) => setPortrait(m.portrait)),
    import('./graves.js').then((m) => setGraves(m.graves)),
  ].map((p) => p.catch(() => {})));

  const { game, corrupt } = loadGame(data);
  if (game) ({ state: s, ui } = game);
  // A reload keeps your place; a fresh visit starts at the title.
  depth = history.state?.depth ?? 0;
  view = { name: history.state?.name ?? 'title', arg: history.state?.arg ?? null };
  history.replaceState({ ...view, depth }, '');
  history.scrollRestoration = 'manual';
  try {
    settle();
    render();
  } catch (error) {
    console.warn('Save discarded:', error);
    s = null;
    ui = {};
    shown = '';
    clearGame();
    view = { name: 'title', arg: null };
    render();
    toast('Your saved life could not be read. It has been filed.');
  }
  if (corrupt) toast('Your saved life could not be read. It has been filed.');
}

// Offline play. Where there are no service workers (plain HTTP) the game simply needs a connection.
function goOffline() {
  if (!window.isSecureContext || !navigator.serviceWorker) return;
  const warm = data.mountains.map((m) => new URL(`../../assets/peaks/${encodeURIComponent(m.id)}.svg`, import.meta.url).href);
  navigator.serviceWorker.register(new URL('../../sw.js', import.meta.url), { updateViaCache: 'none' })
    .then(() => navigator.serviceWorker.ready)
    .then((registration) => registration.active.postMessage({ warm }))
    .catch(() => {});
}

boot().then(goOffline).catch((error) => {
  console.error(error);
  app.innerHTML = '<main class="broken"><h1>The mountains have not arrived</h1><p>Check your connection and reload the page.</p></main>';
});
