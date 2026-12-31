// Job, study, home and kit; and the obituary.
import { CONFIG } from '../engine/index.js';
import { regionDistance } from '../engine/climb.js';
import { salary } from '../engine/year.js';
import { html, money, plural, picture, stamp, topbar } from './dom.js';

const TABS = [['job', 'Job'], ['study', 'Study'], ['home', 'Home'], ['kit', 'Kit']];

const option = (name, lines, blurb, button) => html`<li class="option">
  <h3>${name}</h3><p class="meta">${lines}</p><p>${blurb}</p>${button}</li>`;

const actButton = (act, arg, label, disabled = false) => html`
  <button class="btn" data-act="${act}" data-arg="${arg}" ${disabled ? html`disabled` : ''}>${label}</button>`;

function jobs({ engine, data, s }) {
  const home = data.locations.find((l) => l.id === s.location);
  const current = data.careers.careers.find((c) => c.id === s.career);
  const open = engine.availableCareers(s);
  const facts = (c, pay) => `${money(pay)} a year before tax · ${plural(c.freeWeeks, 'free week')} · ${
    c.fitnessPerYear > 0 ? `fitness +${c.fitnessPerYear}` : c.fitnessPerYear < 0 ? `fitness ${c.fitnessPerYear}` : 'no exercise'} a year`;
  if (s.study) return html`<p class="note">You are studying. Jobs wait until you finish.</p>`;
  const locked = data.careers.careers.filter((c) => c.id !== s.career && !open.some((o) => o.id === c.id));
  return html`
    <ul class="options">${option(`Now: ${current.name}`, facts(current, salary(current, s.careerYears, home)), current.blurb, '')}
    ${open.map((c) => option(c.name, facts(c, c.salary), c.blurb, actButton('career', c.id, 'Take this job')))}</ul>
    ${locked.length ? html`<h2>Not yet</h2><ul class="locked">${locked.map((c) => {
      const course = data.careers.courses.find((x) => x.grants === c.needs);
      return html`<li><b>${c.name}</b><span>${course && !s.qualifications.includes(c.needs) ? `Needs: ${course.name}` : `Needs fitness ${c.minFitness}`}</span></li>`;
    })}</ul>` : ''}`;
}

function study({ engine, data, s }) {
  if (s.study) {
    const c = data.careers.courses.find((x) => x.id === s.study.courseId);
    return html`<ul class="options">${option(c.name, s.study.yearsDone ? `Year ${s.study.yearsDone} of ${c.years}` : 'Starts next year', c.blurb, '')}</ul>`;
  }
  const open = engine.availableCourses(s);
  return html`<p class="note">While you study, the course replaces your job: less money, different holidays.</p>
    ${open.length ? html`<ul class="options">${open.map((c) => option(c.name,
      `${plural(c.years, 'year')} · fees ${money(c.cost)} · income ${money(c.income)} a year · ${plural(c.freeWeeks, 'free week')}`,
      c.blurb, actButton('course', c.id, 'Enrol')))}</ul>` : html`<p>No course will have you, or you have had them all.</p>`}`;
}

function homes({ data, s }) {
  const full = s.moves >= CONFIG.money.movesPerYear;
  const near = (place) => data.mountains.filter((m) => regionDistance(data.regions, place.region, m.region) <= 1).length;
  return html`<p class="note">Moving costs ${money(CONFIG.money.moveCost)}, once a year. Nearer mountains cost less to reach.${full ? ' You have moved this year.' : ''}</p>
    <ul class="options">${data.locations.map((l) => option(l.id === s.location ? `Home: ${l.name}` : l.name,
      `Rent ${money(l.rent)} a year · pay ${Math.round(l.payFactor * 100)}% · ${plural(near(l), 'mountain')} nearby`,
      l.blurb, l.id === s.location ? '' : actButton('move', l.id, 'Move here', full)))}</ul>`;
}

function kit({ s }) {
  return html`<p class="note">Better kit suits harder grades and winter.</p>
    <ul class="options">${CONFIG.kit.names.map((name, level) => option(name,
      level === s.kit ? 'You have this' : level < s.kit ? 'Outgrown' : money(CONFIG.kit.prices[level]),
      level === 0 ? 'Fine for a shop.' : `Right for grade ${level + 1}${level < 4 ? `, or grade ${level} in winter` : ', or grade 4 in winter'}.`,
      level > s.kit ? actButton('kit', level, s.cash < CONFIG.kit.prices[level] ? 'Cannot afford' : 'Buy', s.cash < CONFIG.kit.prices[level]) : ''))}</ul>`;
}

export function life(ctx) {
  const { s, tab } = ctx;
  const body = { job: jobs, study, home: homes, kit }[tab](ctx);
  return html`${topbar('Life admin')}<main class="admin">
    <p class="purse">${money(s.cash)} in the bank. None of this takes a week.</p>
    <div class="tabs">${TABS.map(([id, label]) => html`<button data-act="tab" data-arg="${id}" data-key="tab:${id}" aria-pressed="${id === tab}">${label}</button>`)}</div>
    ${s.lastResult ? html`<p class="result" role="status">${s.lastResult}</p>` : ''}
    ${body}
  </main>`;
}

export function obituary({ engine, data, s }) {
  const o = engine.obituary(s);
  const own = s.ticked.filter((id) => !s.inherited.includes(id));
  const peakName = (id) => data.mountains.find((m) => m.id === id).name;
  return html`<main class="obit">
    <article class="paper">
      <p class="masthead">The Evening Cairn</p>
      <p class="kicker">Deaths · Price: one lifetime</p>
      <h1 tabindex="-1">${o.headline}</h1>
      ${own.length ? html`<figure>${picture(o.peakId ?? own[own.length - 1], '', { eager: true })}
        <figcaption>${o.peakId ? `${peakName(o.peakId)}, where it ended` : `${peakName(own[own.length - 1])}, their last tick`}</figcaption></figure>`
        : o.peakId ? html`<figure>${picture(o.peakId, '', { eager: true })}<figcaption>${peakName(o.peakId)}, where it ended</figcaption></figure>` : ''}
      ${o.lines.map((line) => html`<p>${line}</p>`)}
      ${own.length ? html`<h2>Ticked</h2><ul class="ticks">${own.map((id) => html`<li>${picture(id)}<span>${peakName(id)}</span></li>`)}</ul>` : ''}
      ${s.ancestors.length ? html`<h2>Family record</h2><ul>${s.ancestors.map((a) => html`
        <li>${a.name}, ${a.age}: ${plural(a.ticks, 'tick')}${a.cause === 'mountain' ? ', lost on the hill' : ''}</li>`)}</ul>` : ''}
    </article>
    <section class="next">
      <h2>What now</h2>
      <button class="btn primary big" data-act="heir"><b>Carry on the family list</b>
        <small>Play an heir. Some money after tax, hand-me-down kit and ${s.ticked.length ? `the list with ${plural(s.ticked.length, 'tick')} on it` : 'a list with nothing on it yet'}.</small></button>
      <button class="btn big" data-act="reborn"><b>A new life</b><small>Born somewhere else, to someone else. Empty list.</small></button>
      <button class="btn quiet" data-act="title">Title screen</button>
    </section>
    ${stamp('FILED', 'small')}
  </main>`;
}
