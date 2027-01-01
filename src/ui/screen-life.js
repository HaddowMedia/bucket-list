// The life between mountains: the cutaway, work, and the obituary.
import { html, money, signed, plural, picture, face, topbar, years } from './dom.js';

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

export function work({ engine, s, note }) {
  return html`${topbar('Work')}<main class="work">
    ${note ? html`<p class="result" role="status">${note}</p>` : ''}
    <ul class="jobs">${engine.jobs(s).map((j) => {
      const takes = j.current ? 'Your job' : j.status === 'now' ? 'Now' : `${years(j.years)}, ${j.cost ? money(j.cost) : 'free'}`;
      return html`<li><button class="job ${j.current ? 'current' : ''}" data-act="job" data-arg="${j.id}" ${j.current || !j.affordable ? html`disabled` : ''}>
        <span><b>${j.name}</b><span>saves ${money(j.saves)} a year</span></span><em>${takes}</em></button></li>`;
    })}</ul>
  </main>`;
}

export function obituary({ engine, data, s }) {
  const o = engine.obituary(s);
  const own = s.ticked.filter((id) => !s.inherited.includes(id));
  const peakName = (id) => find(data.mountains, id).name;
  return html`<main class="obit">
    <article class="paper">
      <p class="masthead">The Evening Cairn</p>
      ${face(s.look, o.age, 'big mono')}
      <h1 tabindex="-1">${o.headline}</h1>
      ${o.lines.map((line) => html`<p>${line}</p>`)}
      ${own.length ? html`<ul class="ticks">${own.map((id) => html`<li>${picture(id)}<span>${peakName(id)}</span></li>`)}</ul>` : ''}
    </article>
    <section class="actions">
      <button class="btn primary big" data-act="heir"><b>Carry on the family list</b>
        <small>An heir, with some money and ${plural(s.ticked.length, 'stamp')}${s.gear ? ' and the gear' : ''}.</small></button>
      <button class="btn big" data-act="reborn"><b>A new life</b><small>Someone else. Empty passport.</small></button>
      <button class="btn quiet" data-act="title">Title screen</button>
    </section>
  </main>`;
}
