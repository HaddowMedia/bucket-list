// The life between mountains: the cutaway, work, and the obituary.
import { html, money, signed, plural, picture, face, topbar, years, jobDeal } from './dom.js';

const find = (list, id) => list.find((x) => x.id === id);

// A quiet page from a memoir. Lines arrive one at a time.
export function cutaway({ data, s }) {
  const c = s.cutaway;
  const peak = c.peakId && find(data.mountains, c.peakId);
  const heading = c.kind === 'training' ? `Training: ${find(data.careers.careers, c.jobId).name}`
    : c.kind === 'after' ? `Since ${peak.name}` : `Getting ready for ${peak.name}`;
  const change = c.cashTo - c.cashFrom;
  const at = (i) => `animation-delay:${(0.5 + i * 0.7).toFixed(1)}s`;
  return html`<main class="cutaway">
    <header>
      ${face(s.look, c.to)}
      <div><h1 tabindex="-1">${heading}</h1><p class="ages">Age ${c.from} to <span id="age">${c.from}</span></p></div>
    </header>
    <ul class="memoir">${c.lines.map((line, i) => html`<li style="${at(i)}">
      <p>${line.text}</p>${line.cash ? html`<b class="${line.cash < 0 ? 'out' : ''}">${signed(line.cash)}</b>` : ''}</li>`)}</ul>
    <p class="saved" style="${at(c.lines.length)}">${change === 0 ? '' : change > 0 ? `Saved ${money(change)}.` : `Down ${money(-change)}.`}
      <span>${money(c.cashTo)} in the bank.</span></p>
    <div class="actions dock"><button class="btn primary" data-act="carry-on">Carry on</button></div>
  </main>`;
}

export function work({ engine, s }) {
  const jobs = engine.jobs(s);
  const now = jobs.find((j) => j.current);
  return html`${topbar('All jobs')}<main class="work">
    <p>Now: ${now.name}. You save ${money(now.saves)} a year.</p>
    <ul class="jobs">${jobs.map((j) => html`<li><button class="offer ${j.current ? 'current' : ''}" data-act="jobpage" data-arg="${j.id}">
      <b>${j.name}</b><span>${j.current ? 'Your job.' : jobDeal(j, j.saves - now.saves)}</span></button></li>`)}</ul>
  </main>`;
}

// One job, and the one button that spends the years.
export function job({ data, engine, s, view }) {
  const jobs = engine.jobs(s);
  const now = jobs.find((j) => j.current);
  const j = jobs.find((x) => x.id === view.arg);
  const gain = j.saves - now.saves;
  return html`${topbar(j.name)}<main class="sheet jobpage">
    <p class="lead">${find(data.careers.careers, j.id).blurb}</p>
    <dl>
      <div><dt>Training</dt><dd>${j.status === 'train' ? `${years(j.years)}, ${j.cost ? money(j.cost) : 'free'}` : 'None'}</dd></div>
      <div><dt>You would save</dt><dd>${money(j.saves)} a year</dd></div>
      ${j.current ? '' : html`<div><dt>Difference</dt><dd class="${gain < 0 ? 'out' : ''}">${gain ? `${money(Math.abs(gain))} ${gain > 0 ? 'more' : 'less'} a year` : 'The same'}</dd></div>`}
    </dl>
    ${j.status === 'train' ? html`<p class="fine">You do not climb or save while you train.</p>` : ''}
    <div class="actions dock">${j.current ? html`<p class="closed">This is your job.</p>`
      : !j.affordable ? html`<p class="closed">The training costs ${money(j.cost)}. You have ${money(s.cash)}.</p>`
      : html`<button class="btn primary" data-act="take">${j.status === 'train' ? `Train · ${j.cost ? money(j.cost) : 'free'} · ${years(j.years)}` : 'Take the job'}</button>`}</div>
  </main>`;
}

export function obituary({ engine, data, s }) {
  const o = engine.obituary(s);
  const own = s.ticked.filter((id) => !s.inherited.includes(id));
  const peakName = (id) => find(data.mountains, id).name;
  const kept = s.promise && s.ticked.includes(s.promise);
  return html`<main class="obit">
    <article class="paper">
      <p class="masthead">The Evening Cairn</p>
      ${face(s.look, o.age, 'big mono')}
      <h1 tabindex="-1">${o.headline}</h1>
      ${o.lines.map((line) => html`<p>${line}</p>`)}
      ${s.promise ? html`<p class="vowed">${kept ? `The promise was kept: ${peakName(s.promise)}.` : `The promise was not kept. ${peakName(s.promise)} is still there.`}</p>` : ''}
      ${own.length ? html`<ul class="ticks">${own.map((id) => html`<li>${picture(id)}<span>${peakName(id)}</span></li>`)}</ul>` : ''}
    </article>
    <section class="actions">
      <button class="btn primary big" data-act="heir"><b>Carry on as their child</b>
        <small>Some money, ${plural(s.ticked.length, 'stamp')}${s.gear ? ', the gear' : ''}${s.promise && !kept ? ' and the promise' : ''}.</small></button>
      <button class="btn big" data-act="reborn"><b>A new family</b><small>Someone else. Empty passport.</small></button>
      <button class="btn quiet" data-act="title">Title screen</button>
    </section>
  </main>`;
}
