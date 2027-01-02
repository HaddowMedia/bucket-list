// Title, the opening pages, the hub and credits.
import { CONFIG } from '../engine/index.js';
import { html, money, plural, picture, located, facts, face, graveside as scene, stamp, topbar, years, kind, jobDeal } from './dom.js';

const find = (list, id) => list.find((x) => x.id === id);

export function title({ data, s, best }) {
  const hero = find(data.mountains, 'matterhorn') ?? data.mountains[0];
  const alive = s && s.phase !== 'dead';
  return html`<main class="title">
    <div class="poster">
      <h1 tabindex="-1">Bucket<br>List</h1>
      ${picture(hero.id, `${hero.name}, drawn as a travel poster`, { eager: true })}
      <p class="strap">One life. ${data.mountains.length} famous mountains.</p>
    </div>
    <div class="actions">
      ${s ? html`<button class="btn primary" data-act="continue">${alive ? `Continue: ${s.name}, ${s.age}` : `Read ${s.name}’s obituary`}</button>` : ''}
      <button class="btn ${s ? '' : 'primary'}" data-act="new-life">${s ? 'Start a new life' : 'Be born'}</button>
      <button class="btn quiet" data-act="go" data-arg="credits">Credits</button>
    </div>
    ${best.lives ? html`<p class="best">Best life: ${plural(best.ticks, 'mountain')}, by ${best.name}.</p>` : ''}
    <p class="version">Version 6.1</p>
  </main>`;
}

// Every life starts here.
export function graveside({ s }) {
  const { stones, text } = s.origin;
  let seed = 0;
  for (const ch of s.name) seed = (seed * 31 + ch.charCodeAt(0)) | 0;
  return html`<main class="graveside">
    <div class="open">${scene(s.look, stones, Math.abs(seed))}</div>
    <div class="who">${face(s.look, s.age, 'small')}<h1 tabindex="-1">${s.name}<small>Age ${s.age}</small></h1></div>
    <p class="parents">${text}</p>
    <p class="left"><b>${money(s.cash)}</b> ${stones.length > 1 ? 'and all the money they had' : 'after tax'}</p>
    <div class="actions dock"><button class="btn primary" data-act="begin">Carry on</button></div>
  </main>`;
}

// The second page of the opening: the one they never got to.
export function vow({ data, s }) {
  const promise = find(data.mountains, s.promise);
  return html`<main class="graveside vow">
    <div class="open">${located(promise, promise.name)}</div>
    <p class="kicker">The mountain they never climbed</p>
    <h1 tabindex="-1">${promise.name}</h1>
    ${facts(promise)}
    <p class="why">${promise.why}</p>
    <p class="parents">${s.origin.promiseText}</p>
    <div class="actions dock"><button class="btn primary" data-act="begin">Carry on</button></div>
  </main>`;
}

// The first decision: which parent to follow, for life.
export function choose({ data, s, ui }) {
  const promise = s.promise && find(data.mountains, s.promise);
  const cost = promise && promise.price + (!s.gear && promise.grade >= CONFIG.climb.gearFrom ? CONFIG.climb.gearPrice : 0);
  const picked = s.choices.find((c) => c.professionId === ui.pick);
  const training = (c) => (c.years ? `${c.years === 1 ? '1 year’s' : `${c.years} years’`} training in all, ${c.cost ? money(c.cost) : 'free'}` : 'No training');
  return html`<main class="choose">
    <h1 tabindex="-1">Whose footsteps?</h1>
    ${promise ? html`<p class="forwhat">${promise.name} costs <b>${money(cost)}</b>. Your work pays for it.</p>` : ''}
    <div class="paths">${s.choices.map((c) => html`<button class="path" data-act="pick" data-arg="${c.professionId}" aria-pressed="${c === picked}">
      <span class="whose"><b>${c.parent ? `Follow ${c.parent}` : 'Your own way'}</b><span class="trade">${c.name}</span></span>
      <span class="rung"><span>${c.first}</span><span>saves <b>${money(c.savesNow)}</b> a year</span></span>
      <span class="upto">up to</span>
      <span class="rung"><span>${c.top}</span><span>saves <b>${money(c.savesTop)}</b> a year</span></span>
      <span class="training">${training(c)}</span>
      <span class="tag ${c.shape}">${c.shape === 'steady' ? 'Steady: money now' : 'Slow: more later'}</span>
    </button>`)}</div>
    <div class="actions dock">
      <p class="fine">It is for life. There is no changing later.</p>
      <button class="btn primary" data-act="follow" ${picked ? '' : html`disabled`}>${!picked ? 'Tap one to choose'
        : `${picked.parent ? `Follow ${picked.parent}` : 'Go your own way'} into ${picked.name.toLowerCase()}`}</button>
    </div>
  </main>`;
}

const kinds = (n, name) => `${n} ${name}${n === 1 ? '' : 's'}`;

// Where the life is heading, and the next thing to do about it.
function promise({ data, s, engine }) {
  if (!s.goal) return '';
  const path = engine.path(s);
  const peak = find(data.mountains, path.peakId);
  const now = path.steps.find((step) => step.done < step.need);
  return html`<section class="promise">
    <button class="goalname" data-act="peak" data-arg="${peak.id}">
      <span>${path.from !== 'parents' ? 'Your goal' : s.origin.stones.length > 1 ? 'Your parents’ mountain' : 'Your parent’s mountain'}</span><b>${peak.name}</b></button>
    <ol class="ladder">${path.steps.map((step) => html`<li class="${step.done >= step.need ? 'done' : step === now ? 'now' : ''}"><span>${kinds(step.need, step.kind)}${
      step.done >= step.need ? ' ✓' : step === now ? ` (${step.done} of ${step.need})` : ''}</span></li>`)}
      <li class="top ${now || path.status === 'none' ? '' : 'now'}"><span>${peak.name} ${money(path.cost)}${path.closes ? `, before ${path.closes}` : ''}</span></li></ol>
    <p class="next">${path.next}</p>
  </section>`;
}

const when = (q, cash) => (q.years === 0 ? 'Ready now' : `${q.cost > cash ? 'Save' : 'Prepare'} for ${years(q.years)}`);

function climbRow({ data, s }, { peakId, quote: q, step }) {
  const peak = find(data.mountains, peakId);
  const goal = s.goal && find(data.mountains, s.goal.peakId);
  return html`<li><button class="row goal" data-act="peak" data-arg="${peakId}">
    <span class="thumb">${picture(peakId, '', { eager: true })}</span>
    <span class="rowtext"><b>${peak.name}</b>
      <span>${kind(peak)} · ${peak.country}</span>
      ${q.status === 'ok' ? html`<span class="${q.years ? 'wait' : 'ready'}"><strong>${money(q.cost)}</strong> · ${when(q, s.cash)}</span>` : html`<span class="closed">${q.reason}</span>`}
      ${!step || !goal ? '' : html`<em>${goal.id === peakId ? (s.goal.from === 'parents' ? 'This is the promise' : 'This is your goal') : `A step towards ${goal.name}`}</em>`}
    </span></button></li>`;
}

function earn({ s, engine }) {
  const job = engine.job(s);
  if (s.age >= CONFIG.money.retireAge) return html`<p class="retired">Retired. The pension saves you ${money(job.saves)} a year.</p>`;
  const next = engine.promotion(s);
  return html`<section class="earn">
    <h2>Earn more</h2>
    <p>Now: ${job.name}. You save ${money(job.saves)} a year.</p>
    ${next ? html`<button class="offer" data-act="stepup"><b>Next step: ${next.name}</b><span>${jobDeal(next)}</span></button>`
    : html`<p class="fine">${s.rung >= 2 ? 'This is the top of your trade.' : 'Too late to train for the next step.'}</p>`}
  </section>`;
}

export function hub(ctx) {
  const { data, s, engine, note } = ctx;
  const goals = engine.suggestGoals(s);
  const done = s.ticked.length === data.mountains.length;
  const stuck = !done && !data.mountains.some((m) => engine.quote(s, m.id).status === 'ok');
  return html`<main class="hub">
    <header class="hubhead">
      <h1 tabindex="-1">What next?</h1>
      <p><span>Age <b>${s.age}</b></span> <span><b>${money(s.cash)}</b></span> <span><b>${s.ticked.length}</b> ticked</span></p>
    </header>
    ${note ? html`<p class="result" role="status">${note}</p>` : ''}
    ${promise(ctx)}
    <section class="climb">
      <h2>Climb</h2>
      ${done ? html`<p class="lead">Every mountain is ticked. You may now live as other people do.</p>`
        : html`<ul>${goals.map((g) => climbRow(ctx, g))}</ul>`}
      ${stuck ? html`<button class="btn primary" data-act="rest">Nothing is open. Wait a year</button>` : ''}
    </section>
    ${earn(ctx)}
    <nav class="nav">
      <button data-act="go" data-arg="peaks">All mountains</button>
      <button data-act="go" data-arg="passport">Passport</button>
    </nav>
  </main>`;
}

export function credits() {
  return html`${topbar('Credits')}<main class="credits">
    <h2>Mountain shapes</h2>
    <p>Drawn from Mapzen/Tilezen Terrain Tiles on AWS Open Data and their source providers, including SRTM, GMTED2010, NED, EU-DEM, ArcticDEM and ETOPO1.</p>
    <p>Small maps made with Natural Earth.</p>
    <p class="fine">EU-DEM was produced using Copernicus data funded by the European Union. UK terrain includes Environment Agency data © Crown copyright.</p>
    <h2>Not advice</h2>
    <p>This is a game. Its prices and remarks are not mountaineering advice. Real mountains require a map, a forecast and someone who knows where you are.</p>
    <p class="fine">All people in this game are invented. Your progress is stored on this device only.</p>
    ${stamp('THE END?', 'small')}
  </main>`;
}
