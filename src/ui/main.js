// Loads the data, holds the one game, routes between screens and runs actions.
import { createEngine, GameError } from '../engine/index.js';
import { html, money } from './dom.js';
import { clearGame, loadBest, loadGame, recordLife, saveGame } from './store.js';
import * as home from './screen-home.js';
import * as list from './screen-peaks.js';
import * as hill from './screen-climb.js';
import * as admin from './screen-life.js';

const app = document.getElementById('app');
const toastBox = document.getElementById('toast');
const dialog = document.getElementById('confirm');
const SCREENS = {
  title: home.title, credits: home.credits, birth: home.birth, hub: home.hub, passing: hill.passing,
  peaks: list.peaks, peak: list.peak, passport: list.passport, climb: hill.climb, work: admin.work, obituary: admin.obituary,
};
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

let engine;
let data;
let s = null; // engine state
let ui = {}; // saved alongside it: the birth card or a summit is showing
let view = { name: 'title', arg: null };
let scene = null; // a moment in progress (years passing, the walk up); never saved
let note = ''; // said once, on the next screen
let shownClimb = null; // where the climber was last drawn
let depth = 0;
const noFilters = () => ({ area: '', now: false });
let filters = noFilters();
let shown = '';
let shownAt = 0;
let listScroll = 0;
let rewinding = false;
const summits = new Map();

const seed = () => crypto.getRandomValues(new Int32Array(1))[0];
const context = () => ({ engine, data, s, ui, view, scene, note, filters, shown: shownClimb, best: loadBest() });
const peakById = (id) => data.mountains.find((m) => m.id === id);

// Some states of the game override whatever page was asked for.
function screenName() {
  if (view.name === 'title' || view.name === 'credits') return view.name;
  if (!s) return 'title';
  if (scene) return scene.type === 'years' ? 'passing' : 'climb';
  if (s.phase === 'event') return 'passing';
  if (s.phase === 'barrier') return 'climb';
  if (s.phase === 'dead') return 'obituary';
  if (ui.birth) return 'birth';
  if (view.name === 'peak' && !peakById(view.arg)) return 'hub';
  return ['peaks', 'peak', 'passport', 'work'].includes(view.name) ? view.name : 'hub';
}

// The picture says where its own summit is, when it knows.
function summitOf(id) {
  if (!summits.has(id)) {
    summits.set(id, [200, 100]);
    fetch(new URL(`../../assets/peaks/${encodeURIComponent(id)}.svg`, import.meta.url))
      .then((res) => (res.ok ? res.text() : ''))
      .then((svg) => {
        const ridge = svg.match(/data-peak="([^"]+)"/)?.[1].trim().split(/\s+/).map(Number);
        if (!ridge?.every(Number.isFinite)) return;
        const top = Math.min(...ridge);
        const x = (ridge.indexOf(top) + ridge.lastIndexOf(top)) / 2 / (ridge.length - 1) * 400;
        summits.set(id, [Math.max(70, Math.min(330, x)), Math.max(45, top)]);
        if (shown.startsWith('climb') && shownClimb?.peakId === id) render();
      })
      .catch(() => {});
  }
  return summits.get(id);
}

const HALFWAY = .55; // where a barrier stops the climber

// A summit reached is moved off the engine's books at once, and shown on the hub.
function collect() {
  if (scene || s?.phase !== 'summit') return;
  ui = { summit: s.summit };
  s = engine.continue(s);
  save();
}

function render() {
  collect();
  const name = screenName();
  let move = null;
  if (name === 'climb') {
    const peakId = scene?.peakId ?? s.trip.peakId;
    const to = scene ? 1 : HALFWAY;
    const at = shownClimb?.peakId === peakId ? shownClimb.at : 0;
    shownClimb = { peakId, at, summit: summitOf(peakId) };
    move = () => {
      const [x, y] = hill.along(hill.route(shownClimb.summit), to);
      const dot = app.querySelector('#climber');
      if (dot) dot.style.transform = `translate(${x}px,${y}px)`;
      shownClimb.at = to;
    };
  }
  const key = `${name}:${name === 'peak' ? view.arg : ''}`;
  const same = key === shown;
  const focused = document.activeElement?.dataset;
  const refocus = focused && { act: focused.act, arg: focused.arg };
  const scroll = window.scrollY;
  app.innerHTML = String(SCREENS[name](context()));
  app.dataset.screen = name;
  app.dataset.busy = scene ? 'true' : 'false';
  if (same) {
    window.scrollTo(0, scroll);
    const again = [...app.querySelectorAll('[data-act]')].find((el) => el.dataset.act === refocus?.act && el.dataset.arg === refocus?.arg && !el.disabled);
    (again ?? app.querySelector('h1'))?.focus({ preventScroll: true });
  } else {
    window.scrollTo(0, name === 'peaks' ? listScroll : 0);
    if (shown) app.querySelector('h1')?.focus({ preventScroll: true });
  }
  shownAt = performance.now();
  shown = key;
  if (move) {
    app.querySelector('#climber')?.getBoundingClientRect(); // settle the old position first
    requestAnimationFrame(move);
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

// Back to the hub without dropping a moment in progress.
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
  ui = { birth: true };
  scene = null;
  note = '';
  shownClimb = null;
  filters = noFilters();
  save();
  shown = '';
  goHome();
}

// Ends whatever moment is in progress and shows what came of it.
function finishScene() {
  if (!scene) return;
  const { then } = scene;
  clearTimeout(scene.timer);
  cancelAnimationFrame(scene.frame);
  scene = null;
  then();
}

// The climber walks to the top; then the stamp.
function walkUp(peakId, said = '') {
  note = said;
  scene = { type: 'walk', peakId, then: () => { note = ''; shownClimb = null; render(); } };
  render();
  scene.timer = setTimeout(finishScene, calm.matches ? 400 : said ? 1800 : 1300);
}

// Counts the years off on screen.
function countYears(from, passed, trip, said, then) {
  const steps = [from, ...passed.years];
  note = said;
  scene = { type: 'years', start: from, trip, then };
  render();
  const length = calm.matches ? 0 : Math.min(1500, 500 + 200 * passed.years.length);
  const began = performance.now();
  const count = (now) => {
    if (!scene) return;
    const t = length ? Math.min(1, (now - began) / length) : 1;
    const x = t * (steps.length - 1);
    const i = Math.min(steps.length - 2, Math.floor(x));
    app.querySelector('#p-age').textContent = steps[Math.round(x)].age;
    app.querySelector('#p-cash').textContent = money(steps[i].cash + (steps[i + 1].cash - steps[i].cash) * (x - i));
    if (t < 1) scene.frame = requestAnimationFrame(count);
  };
  scene.frame = requestAnimationFrame(count);
  scene.timer = setTimeout(finishScene, length + (said ? 900 : 350));
}

// Takes a new state from the engine and plays everything up to the next thing to decide.
function advance(next, said = '') {
  const from = { age: s.age, cash: s.cash };
  const trip = next.trip ?? s.trip ?? (next.summit && { kind: 'climb', peakId: next.summit.peakId });
  // Whether the years are for the money, or only for getting ready.
  if (trip?.kind === 'climb') trip.short = engine.quote(s.phase === 'hub' ? s : next, trip.peakId).cost > from.cash;
  const job = s.career;
  ui = {};
  note = '';
  shownClimb = null;
  commit(next);
  rewind();
  const arrive = () => {
    note = '';
    if (s.phase === 'summit') {
      walkUp(s.summit.peakId, said);
      return;
    }
    if (s.phase === 'hub') note = [said, s.career !== job ? `You are now a ${jobName(s.career).toLowerCase()}.` : ''].filter(Boolean).join(' ');
    else if (s.phase === 'barrier') note = said;
    render();
  };
  if (next.passed?.years.length) countYears(from, next.passed, trip, said, arrive);
  else arrive();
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
    ui = {};
    save();
    swap('hub');
  },
  peak(id) {
    note = '';
    if (ui.summit) {
      ui = {};
      save();
    }
    go('peak', id);
  },
  'set-off': () => advance(engine.go(s, view.arg)),
  event(i) {
    const said = s.pendingEvent.choices[Number(i)]?.result;
    advance(engine.answerEvent(s, Number(i)), said);
  },
  barrier(answer) {
    const { peakId } = s.trip;
    const said = s.barrier[answer].result;
    const next = engine.answerBarrier(s, answer);
    ui = {};
    note = '';
    commit(next);
    if (next.phase === 'summit') walkUp(peakId, answer === 'wait' ? `${said} You are ${next.age}.` : said);
    else render();
  },
  job(id) {
    const next = engine.takeJob(s, id);
    if (next.trip || next.career === s.career || next.passed) advance(next);
    else {
      commit(next);
      render();
    }
  },
  rest: () => advance(engine.restYear(s)),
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
  if (scene) {
    finishScene();
    return;
  }
  const button = event.target.closest('[data-act]');
  if (!button || button.disabled || dialog.open) return;
  const { act, arg } = button.dataset;
  // A double tap must not answer the next card as well.
  if ((act === 'barrier' || act === 'event') && performance.now() - shownAt < 300) return;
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
    rewinding = false;
    render();
    return;
  }
  if (dialog.open) dialog.close('no');
  if (scene) {
    clearTimeout(scene.timer);
    scene = null;
  }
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
  const names = ['areas', 'mountains', 'locations', 'births', 'careers', 'events'];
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
