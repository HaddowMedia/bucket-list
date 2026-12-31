// Job, study, home and kit; and the obituary.
import { CONFIG } from '../engine/index.js';
import { html, money, plural, picture, stamp, topbar } from './dom.js';

const TABS = [['job', 'Job'], ['study', 'Study'], ['home', 'Home'], ['kit', 'Kit']];

const actButton = (act, arg, label, disabled = false, name = '') => html`
  <button class="btn" data-act="${act}" data-arg="${arg}" ${name ? html`aria-label="${name}"` : ''} ${disabled ? html`disabled` : ''}>${label}</button>`;

// One line of a long list: tap the text for the blurb.
const row = (name, lines, blurb, button = '', current = false) => html`<li class="place ${current ? 'current' : ''}">
  <details><summary><b>${name}</b><span>${lines}</span></summary><p>${blurb}</p></details>${button}</li>`;

const exercise = (n) => (n > 0 ? `fitness +${n}` : n < 0 ? `fitness ${n}` : 'no exercise');

function jobs({ engine, data, s }) {
  if (s.study) return html`<p class="note">You are studying. Jobs wait until you finish.</p>`;
  const current = data.careers.careers.find((c) => c.id === s.career);
  const open = engine.availableCareers(s).filter((c) => c.id !== s.career);
  const pay = (c) => c.salary ?? c.pay[0];
  open.sort((a, b) => pay(b) - pay(a) || a.name.localeCompare(b.name, 'en-GB'));
  const facts = (c) => `from ${money(pay(c))} · ${plural(c.freeWeeks, 'free week')} · ${exercise(c.fitnessPerYear)}`;
  const locked = data.careers.careers.filter((c) => c.id !== s.career && !open.some((o) => o.id === c.id));
  return html`
    <ul class="places">${row(`Now: ${current.name}`, `${plural(current.freeWeeks, 'free week')} · ${exercise(current.fitnessPerYear)}`, current.blurb, '', true)}
    ${open.map((c) => row(c.name, facts(c), c.blurb, actButton('career', c.id, 'Take', false, `Take this job: ${c.name}`)))}</ul>
    ${locked.length ? html`<h2>Not yet</h2><ul class="locked">${locked.map((c) => {
      const course = data.careers.courses.find((x) => x.grants === c.needs);
      return html`<li><b>${c.name}</b><span>${course && !s.qualifications.includes(c.needs) ? `Needs: ${course.name}` : `Needs fitness ${c.minFitness}`}</span></li>`;
    })}</ul>` : ''}`;
}

function study({ engine, data, s }) {
  if (s.study) {
    const c = data.careers.courses.find((x) => x.id === s.study.courseId);
    return html`<ul class="places">${row(c.name, `Year ${s.study.yearsDone} of ${c.years}`, c.blurb, '', true)}</ul>`;
  }
  const open = engine.availableCourses(s);
  return html`<p class="note">A course replaces your job until you finish: less money now, better jobs later.</p>
    ${open.length ? html`<ul class="places">${open.map((c) => row(c.name,
      `${plural(c.years, 'year')} · fees ${money(c.cost)} · income ${money(c.income)}`,
      c.blurb, actButton('course', c.id, 'Enrol')))}</ul>` : html`<p>No course will have you, or you have had them all.</p>`}`;
}

function homes({ data, s }) {
  const places = [...data.locations].sort((a, b) => (b.id === s.location) - (a.id === s.location) || b.hills - a.hills || a.rent - b.rent);
  const hills = ['flat', 'a few hills', 'hilly', 'mountains outside'];
  return html`<p class="note">Living near hills keeps you fit. Rent decides how fast you save.</p>
    <ul class="places">${places.map((l) => {
      const here = l.id === s.location;
      return row(here ? `Home: ${l.name}` : l.name, `${hills[l.hills ?? 0]} · rent ${money(l.rent)} · pay ${Math.round(l.payFactor * 100)}%`,
        l.blurb, here ? '' : actButton('move', l.id, 'Move', false, `Move to ${l.name}`), here);
    })}</ul>`;
}

function kit({ s }) {
  return html`<ul class="places">${CONFIG.kit.names.map((name, level) => row(name,
    level === s.kit ? 'You have this' : level < s.kit ? 'Outgrown' : money(CONFIG.kit.prices[level]),
    level === 0 ? 'Fine for a shop.' : 'Harder mountains and winter expect better kit.',
    level > s.kit ? actButton('kit', level, 'Buy', s.cash < CONFIG.kit.prices[level], `Buy ${name}`) : '', level === s.kit))}</ul>`;
}

export function life(ctx) {
  const { s, tab, note } = ctx;
  const body = { job: jobs, study, home: homes, kit }[tab](ctx);
  return html`${topbar('Life')}<main class="admin">
    <p class="purse">${money(s.cash)} · age ${s.age}</p>
    <div class="tabs">${TABS.map(([id, label]) => html`<button data-act="tab" data-arg="${id}" data-key="tab:${id}" aria-pressed="${id === tab}">${label}</button>`)}</div>
    ${note ? html`<p class="result" role="status">${note}</p>` : ''}
    ${body}
  </main>`;
}

export function obituary({ engine, data, s }) {
  const o = engine.obituary(s);
  const own = s.ticked.filter((id) => !s.inherited.includes(id));
  const peakName = (id) => data.mountains.find((m) => m.id === id).name;
  const shown = o.peakId ?? own[own.length - 1];
  return html`<main class="obit">
    <article class="paper">
      <p class="masthead">The Evening Cairn</p>
      <p class="kicker">Deaths · Price: one lifetime</p>
      <h1 tabindex="-1">${o.headline}</h1>
      ${shown ? html`<figure>${picture(shown, '', { eager: true })}
        <figcaption>${peakName(shown)}, ${o.peakId ? 'where it ended' : 'their last tick'}</figcaption></figure>` : ''}
      ${o.lines.map((line) => html`<p>${line}</p>`)}
      ${own.length ? html`<h2>Ticked</h2><ul class="ticks">${own.map((id) => html`<li>${picture(id)}<span>${peakName(id)}</span></li>`)}</ul>` : ''}
    </article>
    <section class="next">
      <button class="btn primary big" data-act="heir"><b>Carry on the family list</b>
        <small>Play an heir. Some money, hand-me-down kit and ${plural(s.ticked.length, 'stamp')} already in the passport.</small></button>
      <button class="btn big" data-act="reborn"><b>A new life</b><small>Born somewhere else, to someone else. Empty passport.</small></button>
      <button class="btn quiet" data-act="title">Title screen</button>
    </section>
  </main>`;
}
