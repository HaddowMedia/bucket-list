// The top of the mountain: the test of timing on serious ones, and the summit itself.
import { html, picture, stamp } from './dom.js';

const find = (list, id) => list.find((x) => x.id === id);

// A wandering line from the valley to the summit, in the picture's own 400x300 units.
export function route([sx, sy]) {
  const points = 5;
  const start = [sx > 200 ? sx - 110 : sx + 110, 288];
  return Array.from({ length: points }, (_, i) => {
    const t = i / (points - 1);
    const bend = i === 0 || i === points - 1 ? 0 : (i % 2 ? 22 : -18) * (1 - t / 2);
    return [start[0] + (sx - start[0]) * t + bend, start[1] + (sy - start[1]) * (t ** .8)];
  });
}

function along(points, f) {
  const x = Math.max(0, Math.min(1, f)) * (points.length - 1);
  const i = Math.min(points.length - 2, Math.floor(x));
  return [0, 1].map((k) => points[i][k] + (points[i + 1][k] - points[i][k]) * (x - i));
}

const HOW = { timing: 'Tap when the marker is in the green', breath: 'Hold to breathe in. Let go in the green' };

export function challenge({ data, s }) {
  const c = s.challenge;
  const peak = find(data.mountains, c.peakId);
  return html`<main class="challenge">
    <div class="mountain">
      ${picture(peak.id, peak.name, { eager: true })}
      <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <polyline></polyline><path class="flag"></path>
        <g id="climber"><circle r="9"/><circle class="head" r="3.5"/></g>
      </svg>
    </div>
    <div class="story"><h1 tabindex="-1">${peak.name}</h1><p>${c.text}</p></div>
    <div class="play">
      <p class="how">${HOW[c.kind]}</p>
      <div class="gauge ${c.kind}" hidden><i class="band"></i><i class="mark"></i></div>
      <p class="say" role="status"></p>
      <button class="btn primary" id="ready">Ready</button>
    </div>
  </main>`;
}

// How hard each grade is. `sweep` is one crossing of the bar, or one full breath; `band` its share of that.
// Set so a careful first-time player makes about 85 moves in 100 at grade 4, and fewer above it.
export const LEVELS = {
  timing: { 4: { sweep: 1200, band: .17 }, 5: { sweep: 1100, band: .15 }, 6: { sweep: 1000, band: .13 } },
  breath: { 4: { sweep: 2200, band: .13 }, 5: { sweep: 2000, band: .11 }, 6: { sweep: 1800, band: .10 } },
};
const CENTRES = { timing: [.68, .34, .72, .42], breath: [.72, .66, .76, .7] };
const QUICKER = .95; // each move, a little
const GRACE = 35; // ms of screen and touch delay forgiven on a tap

export function moveOf(kind, grade, i, calm = false) {
  const { sweep, band } = LEVELS[kind][grade] ?? LEVELS[kind][6];
  const centre = CENTRES[kind][i % 4];
  // Without motion elsewhere the marker still has to move, so it moves more gently.
  return { sweep: sweep * QUICKER ** i * (calm ? 1.25 : 1), lo: centre - band / 2, hi: centre + band / 2 };
}

// Where a timing marker is `t` ms after it set off: across and back.
export const sweepAt = (t, sweep) => {
  const p = (t / sweep) % 2;
  return p <= 1 ? p : 2 - p;
};

// Runs the moves on a drawn challenge screen. `done(slips)` is called once, at the top.
export function play(root, { kind, moves, grade, age, calm, summit, done }) {
  const el = (sel) => root.querySelector(sel);
  const gauge = el('.gauge');
  const mark = el('.mark');
  const say = el('.say');
  const area = el('.play');
  let points = route([200, 100]);
  let move = 0;
  let slips = 0;
  let state = 'waiting'; // ready to press, holding, pausing between, or finished
  let began = 0;
  let frame = 0;
  let timer = 0;
  let cfg = moveOf(kind, grade, 0, calm);

  const place = () => {
    const [x, y] = along(points, move / moves);
    el('#climber').style.transform = `translate(${x}px,${y}px)`;
  };
  function drawRoute(top) {
    points = route(top);
    const [x, y] = points[points.length - 1];
    el('polyline').setAttribute('points', points.map((p) => p.join(',')).join(' '));
    el('.flag').setAttribute('d', `M${x} ${y}v-20l15 5-15 6`);
    place();
  }
  drawRoute([200, 100]);
  summit.then(drawRoute);

  const set = (f) => { mark.style.transform = kind === 'timing' ? `translateX(${f * 100}%)` : `scaleX(${f})`; };

  function tick(now) {
    if (state === 'waiting' && kind === 'timing') set(sweepAt(now - began, cfg.sweep));
    else if (state === 'holding') {
      const f = (now - began) / cfg.sweep;
      set(Math.min(1, f));
      if (f >= 1) { judge(false); return; }
    }
    frame = requestAnimationFrame(tick);
  }

  function arm() {
    cfg = moveOf(kind, grade, move, calm);
    const band = el('.band');
    band.style.left = `${cfg.lo * 100}%`;
    band.style.width = `${(cfg.hi - cfg.lo) * 100}%`;
    // For tests and the curious: where the band is and how fast the move goes.
    Object.assign(gauge.dataset, { sweep: cfg.sweep, lo: cfg.lo, hi: cfg.hi });
    state = 'waiting';
    began = performance.now();
    gauge.dataset.began = began;
    gauge.className = `gauge ${kind}`;
    say.textContent = `Move ${move + 1} of ${moves}`;
    set(0);
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(tick);
  }

  function judge(good) {
    cancelAnimationFrame(frame);
    state = 'pausing';
    gauge.className = `gauge ${kind} ${good ? 'hit' : 'slip'}`;
    navigator.vibrate?.(good ? 30 : [70, 50, 70]);
    // Either way the move is behind you: slips can never outnumber moves.
    move += 1;
    place();
    if (good) {
      say.textContent = move < moves ? 'Good.' : 'The top.';
    } else {
      slips += 1;
      say.innerHTML = '';
      say.append(`${kind === 'breath' ? 'You run out of breath.' : 'You slip.'} That cost a year.`, document.createElement('br'), `Age ${age + slips}`);
    }
    timer = setTimeout(() => {
      if (move < moves) arm();
      else { state = 'finished'; done(slips); }
    }, good ? (move < moves ? 550 : 1000) : 1600);
  }

  // `at` is the event's own timestamp, on the same clock as the animation.
  function press(at) {
    // A double tap on "Ready" must not spend the first move.
    if (state !== 'waiting' || at - began < 300) return;
    if (kind === 'timing') {
      const now = sweepAt(at - began, cfg.sweep);
      const before = sweepAt(at - began - GRACE, cfg.sweep);
      set(now);
      judge([now, before].some((p) => p >= cfg.lo && p <= cfg.hi));
    } else {
      state = 'holding';
      began = at;
      gauge.dataset.began = at;
      say.textContent = 'Breathe in';
    }
  }

  function release(at) {
    if (state !== 'holding') return;
    const f = (at - began) / cfg.sweep;
    set(Math.min(1, f));
    judge(f >= cfg.lo && f <= cfg.hi);
  }

  // A hold that is interrupted is not a slip.
  const cancel = () => { if (state === 'holding') arm(); };

  function start() {
    el('#ready').remove();
    gauge.hidden = false;
    area.classList.add('on');
    area.tabIndex = 0;
    area.focus({ preventScroll: true });
    arm();
  }

  const down = (e) => {
    if (e.target.closest('#ready') || !e.isPrimary || !area.classList.contains('on')) return;
    e.preventDefault();
    area.setPointerCapture?.(e.pointerId);
    press(e.timeStamp);
  };
  const up = (e) => { if (e.isPrimary) release(e.timeStamp); };
  const key = (e) => {
    if (e.code !== 'Space' || !area.classList.contains('on')) return;
    e.preventDefault();
    if (e.type === 'keyup') release(e.timeStamp);
    else if (!e.repeat) press(e.timeStamp);
  };
  const hidden = () => { if (document.hidden) cancel(); };
  const menu = (e) => e.preventDefault();

  el('#ready').addEventListener('click', start);
  area.addEventListener('pointerdown', down);
  area.addEventListener('pointerup', up);
  area.addEventListener('pointercancel', cancel);
  area.addEventListener('contextmenu', menu);
  document.addEventListener('keydown', key);
  document.addEventListener('keyup', key);
  document.addEventListener('visibilitychange', hidden);

  return function stop() {
    state = 'finished';
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    document.removeEventListener('keydown', key);
    document.removeEventListener('keyup', key);
    document.removeEventListener('visibilitychange', hidden);
  };
}

// Its own page. Nothing to choose.
export function summit({ data, s }) {
  const { peakId, result, firstInArea, slips, age } = s.summit;
  const peak = find(data.mountains, peakId);
  const area = find(data.areas, peak.area);
  return html`<main class="summit">
    <div class="hero">${picture(peakId, peak.name, { eager: true })}${stamp('SUMMIT', 'slam')}</div>
    <h1 tabindex="-1">${peak.name}</h1>
    ${peakId === s.promise ? html`<p class="kept">You kept the promise.</p>` : ''}
    ${firstInArea ? html`<p class="moment">First in ${peak.area === 'uk' ? 'the ' : ''}${area.name}</p>` : ''}
    <p class="lead">${result}</p>
    <p class="fine">Age ${age}${slips ? `. Slips cost ${slips === 1 ? 'a year' : `${slips} years`}.` : ''}</p>
    <div class="actions dock"><button class="btn primary" data-act="carry-on">Carry on</button></div>
  </main>`;
}
