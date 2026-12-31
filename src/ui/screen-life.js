// Work, and the obituary.
import { html, money, plural, picture, topbar, years } from './dom.js';

export function work({ engine, s }) {
  return html`${topbar('Work')}<main class="work">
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
  const peakName = (id) => data.mountains.find((m) => m.id === id).name;
  const last = own[own.length - 1];
  return html`<main class="obit">
    <article class="paper">
      <p class="masthead">The Evening Cairn</p>
      <h1 tabindex="-1">${o.headline}</h1>
      ${last ? html`<figure>${picture(last, '', { eager: true })}<figcaption>${peakName(last)}, their last tick</figcaption></figure>` : ''}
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
