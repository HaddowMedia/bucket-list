// Loads the data, holds the one game, routes between screens and runs actions.
import { createEngine, CONFIG, GameError } from '../engine/index.js';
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
  title: home.title, credits: home.credits, birth: home.birth, hub: home.hub, passing: home.passing,
  peaks: list.peaks, peak: list.peak, passport: list.passport, climb: hill.climb, life: admin.life, obituary: admin.obituary,
};
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

let engine;
let data;
let s = null; // engine state
let ui = {}; // saved alongside it: the birth card or a climb's result is showing
let view = { name: 'title', arg: null };
let scene = null; // a moment in progress (years passing, the held breath); never saved
let note = ''; // said once, on the next screen
let shownClimb = null; // where the climber and odds were last drawn
let depth = 0;
let filters = list.defaultFilters();
let options = null;
let optionsFor = null;
let tab = 'job';
let shown = '';
let shownAt = 0;
let listScroll = 0;
let rewinding = false;
const summits = new Map();

const seed = () => crypto.getRandomValues(new Int32Array(1))[0];
const context = () => ({ engine, data, s, ui, view, scene, note, filters, options, tab, shown: shownClimb, best: loadBest() });
const peakById = (id) => data.mountains.find((m) => m.id === id);

// Some states of the game override whatever page was asked for.
function screenName() {
  if (view.name === 'title' || view.name === 'credits') return view.name;
  if (!s) return 'title';
  if (scene) return scene.type === 'years' ? 'passing' : 'climb';
  if (s.phase === 'climb') return 'climb';
  if (s.phase === 'event') return 'passing';
  if (ui.outcome && s.lastClimb && view.name === 'hub') return 'hub';
  if (s.phase === 'dead') return 'obituary';
  if (ui.birth) return 'birth';
  if (view.name === 'peak' && !peakById(view.arg)) return 'hub';
  return ['peaks', 'peak', 'passport', 'life'].includes(view.name) ? view.name : 'hub';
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
        if (shown.startsWith('climb') && (s.climb?.peakId ?? scene?.climb.peakId) === id) render();
      })
      .catch(() => {});
  }
  return summits.get(id);
}

const climbStep = (c) => c.stage / (c.stages + 1);

function render() {
  const name = screenName();
  if (name !== shown.split(':')[0] && shown.split(':')[0] === 'life') note = '';
  if (name === 'peak' && optionsFor !== view.arg) {
    optionsFor = view.arg;
    options = list.defaultOptions({ engine, s }, peakById(view.arg));
  }
  let move = null;
  if (name === 'climb') {
    const c = scene?.climb ?? s.climb;
    const target = { at: scene ? scene.to : climbStep(c), odds: c.odds, change: c.lastChange };
    const from = shownClimb?.peakId === c.peakId ? shownClimb : { peakId: c.peakId, at: 0, odds: c.odds };
    shownClimb = { peakId: c.peakId, at: from.at, odds: from.odds, change: target.change, summit: summitOf(c.peakId) };
    move = () => {
      const [x, y] = hill.along(hill.route(shownClimb.summit), target.at);
      const dot = app.querySelector('#climber');
      const bar = app.querySelector('#odds');
      if (dot) dot.style.transform = `translate(${x}px,${y}px)`;
      if (bar) bar.style.transform = `scaleX(${target.odds / 100})`;
      Object.assign(shownClimb, { at: target.at, odds: target.odds });
    };
  }
  const key = `${name}:${name === 'peak' ? view.arg : ''}`;
  const same = key === shown;
  const focused = document.activeElement?.dataset;
  const refocus = focused && { key: focused.key, act: focused.act, arg: focused.arg };
  const scroll = window.scrollY;
  app.innerHTML = String(SCREENS[name](context()));
  app.dataset.screen = name;
  app.dataset.busy = scene ? 'true' : 'false';
  if (same) {
    window.scrollTo(0, scroll);
    const again = [...app.querySelectorAll('[data-act]')].find((el) => (refocus?.key
      ? el.dataset.key === refocus.key
      : el.dataset.act === refocus?.act && el.dataset.arg === refocus?.arg) && !el.disabled);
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
  optionsFor = null;
  shownClimb = null;
  filters = list.defaultFilters();
  tab = 'job';
  save();
  shown = '';
  goHome();
}

// Ends whatever moment is in progress and shows what came of it.
function finishScene() {
  if (!scene) return;
  const { type, passed, wait } = scene;
  clearTimeout(scene.timer);
  cancelAnimationFrame(scene.frame);
  scene = null;
  if (type !== 'years') {
    shownClimb = null;
    render();
    return;
  }
  if (s.phase === 'event' || s.phase === 'dead') render();
  else if (passed.reason === 'ready' && s.goal && !wait) {
    note = [`${passed.to - passed.from > 1 ? `${passed.to - passed.from} years pass` : 'A year passes'}. You are ${s.age}.`, ...(passed.notes ?? [])].join(' ');
    optionsFor = null;
    swap('peak', s.goal);
  } else {
    note = [passed.reason === 'limit' && s.goal ? 'Ten years pass. Still not enough.' : `You are ${s.age}.`, ...(passed.notes ?? [])].join(' ');
    rewind();
    render();
  }
}

// Things that happen silently in the sums and should not.
function yearNotes(before, goal, passed) {
  const notes = [...passed.notes];
  const m = CONFIG.money;
  // The same sum the engine does, year by year: the data it returns only keeps the last one.
  const keep = goal ? Math.max(m.spillFrom, peakById(goal).price * m.earmarkMargin) : m.spillFrom;
  const lost = [before.cash, ...passed.years.map((y) => y.cash)].slice(0, -1)
    .reduce((sum, cash) => sum + Math.round(Math.max(0, cash - keep) * m.spillShare), 0);
  if (lost > 0) {
    notes.push(`${money(lost)} of savings went on roofs, cars and relatives. ${goal
      ? `Only what ${peakById(goal).name} needs is left alone.` : 'Save for a mountain and its price is left alone.'}`);
  }
  const knees = CONFIG.odds.kneesFrom + 1;
  if (passed.from < knees && passed.to >= knees) notes.push('The knees have started. Every birthday now costs you odds.');
  return notes;
}

// Lets years go by, counting them off on screen.
function pass(wait = false, said = '') {
  const start = { age: s.age, cash: s.cash, fitness: s.fitness };
  const next = engine.liveYears(s, wait ? { years: 1 } : undefined);
  next.passed.notes = yearNotes(s, s.goal, next.passed);
  const passed = next.passed;
  ui = wait ? { wait: true } : {};
  note = said;
  commit(next);
  const steps = [start, ...passed.years];
  scene = { type: 'years', passed, start, wait };
  const length = calm.matches ? 0 : Math.min(1500, 500 + 200 * (passed.to - passed.from));
  const began = performance.now();
  render();
  const count = (now) => {
    if (!scene) return;
    const t = length ? Math.min(1, (now - began) / length) : 1;
    const x = t * (steps.length - 1);
    const i = Math.min(steps.length - 2, Math.floor(x));
    const at = (key) => (steps.length > 1 ? steps[i][key] + (steps[i + 1][key] - steps[i][key]) * (x - i) : steps[0][key]);
    app.querySelector('#p-age').textContent = steps[Math.round(x)].age;
    app.querySelector('#p-cash').textContent = money(at('cash'));
    app.querySelector('#p-fit').textContent = Math.round(at('fitness'));
    app.querySelector('#p-bar').style.transform = `scaleX(${t})`;
    if (t < 1) scene.frame = requestAnimationFrame(count);
  };
  scene.frame = requestAnimationFrame(count);
  // Longer when there is something to read and nowhere later to read it.
  scene.timer = setTimeout(finishScene, length + (said || passed.notes.length ? 800 : 300));
}

// The climb is decided; walk the last of it and hold your breath.
function breathe(next, before, chose = false) {
  const outcome = next.lastClimb.outcome;
  ui = { outcome: true };
  note = '';
  commit(next);
  rewind();
  const odds = next.lastClimb.odds ?? before.odds;
  scene = {
    type: 'breath',
    climb: { ...before, odds, lastChange: odds - before.odds },
    // Up to the top, back down by choice, or stopped short of it.
    to: outcome === 'summit' ? 1 : chose ? .05 : .75,
  };
  render();
  scene.timer = setTimeout(finishScene, calm.matches ? 500 : 1500);
}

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
  'close-outcome'() {
    delete ui.outcome;
    save();
    render();
  },
  begin() {
    ui = {};
    save();
    swap('hub');
  },
  peak(id) {
    note = '';
    optionsFor = null;
    if (ui.outcome) {
      delete ui.outcome;
      save();
    }
    go('peak', id);
  },
  option(arg) {
    const [key, value] = arg.split(':');
    options = { ...options, [key]: key === 'guide' ? value === 'true' : value };
    render();
  },
  lifestyle(id) {
    commit(engine.setLifestyle(s, id));
    render();
  },
  'a-year': () => pass(true),
  'save-up'() {
    commit(engine.setGoal(s, view.arg));
    pass();
  },
  event(i) {
    const next = engine.chooseEvent(s, Number(i));
    commit(next);
    const said = next.lastResult ?? '';
    const waited = ui.wait;
    ui = {};
    save();
    // Carry straight on towards the goal if the money is still not there.
    if (!waited && next.phase === 'hub' && next.goal && !next.ticked.includes(next.goal)) {
      const q = list.quoteFor({ engine, s: next }, peakById(next.goal));
      if (!q.affordable && q.yearsToAfford !== null) return pass(false, said);
      note = said;
      optionsFor = null;
      return swap('peak', next.goal);
    }
    note = said;
    rewind();
    return render();
  },
  'set-off'() {
    const peak = peakById(view.arg);
    const next = engine.startClimb(s, peak.id, options);
    shownClimb = null;
    note = '';
    if (next.phase === 'climb') {
      ui = {};
      commit(next);
      render();
    } else breathe(next, { peakId: peak.id, stage: 1, stages: 1, odds: next.lastClimb.odds ?? 50, word: engine.peakQuote(s, peak.id, options).word });
  },
  card(i) {
    const before = s.climb;
    const next = engine.chooseClimbCard(s, Number(i));
    if (next.phase === 'climb') {
      commit(next);
      render();
    } else breathe(next, before, Boolean(before.card.choices[i].turnBack));
  },
  toggle(key) {
    filters[key] = !filters[key];
    app.querySelector(`[data-act="toggle"][data-arg="${key}"]`).setAttribute('aria-pressed', String(filters[key]));
    refreshList();
  },
  'clear-filters'() {
    filters = list.defaultFilters();
    render();
  },
  tab(id) {
    tab = id;
    note = '';
    render();
  },
  career(id) { adminAction(engine.changeCareer(s, id)); },
  course(id) { adminAction(engine.startCourse(s, id)); },
  move(id) { adminAction(engine.move(s, id)); },
  kit(level) { adminAction(engine.buyKit(s, Number(level))); },
};

function adminAction(next) {
  note = next.lastResult ?? '';
  commit(next);
  render();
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
  if (scene) {
    finishScene();
    return;
  }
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
