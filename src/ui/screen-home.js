// Title, birth, the turn of the year, the year hub and credits.
import { CONFIG } from '../engine/index.js';
import { fitnessCeiling } from '../engine/body.js';
import { html, money, plural, picture, kitName, oddsBadge, stamp, topbar } from './dom.js';
import { suggestPeak } from './screen-peaks.js';

const find = (list, id) => list.find((x) => x.id === id);

export const jobName = (data, s) => (s.study
  ? find(data.careers.courses, s.study.courseId).name
  : find(data.careers.careers, s.career).name);

export function title({ data, s, best }) {
  const n = data.mountains.length;
  const alive = s && s.phase !== 'dead';
  const hero = data.mountains.find((m) => m.id === 'suilven') ?? data.mountains[0];
  return html`<main class="title">
    <div class="poster">
      <p class="kicker">See Britain while your knees last</p>
      <h1 tabindex="-1">Bucket<br>List</h1>
      ${picture(hero.id, `${hero.name}, drawn as a travel poster`, { eager: true })}
      <p class="strap">One life. ${n} mountains. Limited holiday.</p>
    </div>
    <ol class="howto">
      <li><b>Work</b> pays. It also takes most of the year.</li>
      <li><b>Spend your free weeks</b> climbing, training or earning.</li>
      <li><b>Tick the list</b> before old age, or a mountain, stops you.</li>
    </ol>
    <div class="actions">
      ${alive ? html`<button class="btn primary" data-act="continue">Continue: ${s.name}, ${s.age}</button>` : ''}
      ${s && !alive ? html`<button class="btn primary" data-act="continue">Read ${s.name}’s obituary</button>` : ''}
      <button class="btn ${s ? '' : 'primary'}" data-act="new-life">${s ? 'Start a new life' : 'Be born'}</button>
      <button class="btn quiet" data-act="go" data-arg="credits">Credits and small print</button>
    </div>
    ${best.lives ? html`<p class="best">Best so far: ${plural(best.ticks, 'tick')}, by ${best.name}. Lives concluded: ${best.lives}.</p>` : ''}
  </main>`;
}

export function birth({ data, s }) {
  const place = find(data.locations, s.birth.place);
  const job = find(data.careers.careers, s.career);
  return html`<main class="birth">
    <div class="postcard">
      <p class="kicker">${s.generation > 1 ? `Generation ${s.generation} of the family` : 'Arrival'}</p>
      <h1 tabindex="-1">${s.name}</h1>
      <p class="lead">${s.birth.text}</p>
      <p class="fine">${place.name}. ${place.blurb}</p>
    </div>
    <p class="note">Eighteen years pass without incident worth listing. You find work as a ${job.name.toLowerCase()}. ${job.blurb}</p>
    <dl class="stats">
      <div><dt>Cash</dt><dd>${money(s.cash)}</dd></div>
      <div><dt>Fitness</dt><dd>${Math.round(s.fitness)}</dd></div>
      <div><dt>Ticks</dt><dd>${s.ticked.length}</dd></div>
    </dl>
    <p class="note">Your aim: tick as many of the ${data.mountains.length} mountains as one life allows. Money buys the trip. Free weeks let you take it.</p>
    <div class="actions dock"><button class="btn primary" data-act="start-life">Turn eighteen</button></div>
  </main>`;
}

export function opening({ data, s, ui }) {
  const y = s.lastYear;
  const card = s.phase === 'event' ? s.pendingEvent : null;
  const rows = y ? [
    [s.study && s.study.yearsDone > 0 ? 'Student income' : 'Pay', y.pay],
    ['Tax', -y.tax], ['Rent', -y.rent], ['Food and bills', -y.living],
    ['Course fees', -y.fee], ['Interest on debt', -y.interest],
  ].filter(([, v]) => v) : [];
  const change = Math.round(s.fitness - (ui.opening?.fitness ?? s.fitness));
  return html`<main class="opening">
    <div class="yearcard">
      <p class="kicker">${ui.opening?.first ? 'Your first year of adulthood' : 'Another year'}</p>
      <h1 tabindex="-1"><span>Age</span> ${s.age}</h1>
    </div>
    ${y ? html`<table class="ledger">
      <caption>The year’s money</caption>
      <tbody>${rows.map(([label, v], i) => html`<tr style="--i:${i}"><th scope="row">${label}</th><td>${money(v)}</td></tr>`)}
      <tr class="total" style="--i:${rows.length}"><th scope="row">${y.net < 0 ? 'Short this year' : 'Left over'}</th><td>${money(y.net)}</td></tr>
      <tr style="--i:${rows.length + 1}"><th scope="row">Cash now</th><td>${money(s.cash)}</td></tr></tbody>
    </table>` : ''}
    ${change ? html`<p class="note">${change < 0
      ? `A year off your legs: fitness down ${-change}. Training a week stops this.`
      : `Your work kept you moving: fitness up ${change}.`}</p>` : ''}
    ${s.cash < 0 ? html`<p class="note warn">You are in debt. It grows by ${CONFIG.money.debtInterest * 100}% a year. Overtime helps.</p>` : ''}
    ${card ? html`<section class="card" aria-label="Something has happened">
        <p class="kicker">By the way</p><p class="cardtext">${card.text}</p>
        <div class="choices">${card.choices.map((c, i) => html`<button class="btn choice" data-act="event" data-arg="${i}">
          <span>${c.label}</span>${c.effects?.cash < 0 ? html`<small>${money(-c.effects.cash)}</small>` : ''}</button>`)}</div>
      </section>` : html`
      ${s.lastResult ? html`<p class="result">${s.lastResult}</p>` : ''}
      <div class="actions dock"><button class="btn primary" data-act="into-year">Spend the year: ${plural(s.weeks, 'free week')}</button></div>`}
  </main>`;
}

// The stretch of a life from 18 to 90 as a ridge, with a flag where you are.
function lifeline(age) {
  const at = Math.min(100, Math.max(0, ((age - 18) / 72) * 100));
  return html`<div class="lifeline" role="img" aria-label="You are ${age}. Knees decline from 30.">
    <svg viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">
      <path class="far" d="M0 20L0 15 9 9 17 4 26 7 38 6 52 10 70 14 85 17 100 19 100 20z"/>
      <clipPath id="past"><rect width="${at}" height="20"/></clipPath>
      <path class="past" clip-path="url(#past)" d="M0 20L0 15 9 9 17 4 26 7 38 6 52 10 70 14 85 17 100 19 100 20z"/>
    </svg>
    <i style="left:${at}%"></i>
    <p><span>18</span><span>${age < 30 ? 'Prime knees ahead' : age < 50 ? 'Knees under review' : age < 65 ? 'Borrowed cartilage' : 'Every year a bonus'}</span><span>90</span></p>
  </div>`;
}

export function year(ctx) {
  const { engine, data, s } = ctx;
  const next = suggestPeak(ctx);
  const overtimePay = s.weeks > 0 ? engine.overtime(s).cash - s.cash : 0;
  const trainGain = s.weeks > 0 ? Math.round(engine.train(s).fitness - s.fitness) : 0;
  const ceiling = Math.round(fitnessCeiling(s.age));
  const done = s.ticked.length === data.mountains.length;
  let advice;
  if (done) advice = 'Every mountain is ticked. You may now live as other people do.';
  else if (s.weeks === 0) advice = 'No free weeks left. End the year and get paid again.';
  else if (next) advice = s.ticked.length ? 'Pick a mountain, or spend a week getting ready.' : 'Start here. Tap the picture to see the price and your chances.';
  else advice = s.cash <= 0 ? 'No mountain is within your means. Work overtime, or end the year.' : 'Nothing fits this year. Earn, train, or end the year.';

  return html`<main class="hub">
    <header class="hubhead">
      <button class="iconbtn" data-act="title" aria-label="Title screen">☰</button>
      <div><h1 tabindex="-1">Age ${s.age}</h1><p>${s.name} · ${find(data.locations, s.location).name}</p></div>
    </header>
    ${lifeline(s.age)}
    <dl class="stats four">
      <div><dt>Cash</dt><dd class="${s.cash < 0 ? 'neg' : ''}">${money(s.cash)}</dd></div>
      <div><dt>Weeks left</dt><dd>${s.weeks}</dd></div>
      <div><dt>Fitness</dt><dd>${Math.round(s.fitness)}<small>/${ceiling}</small></dd></div>
      <div><dt>Ticks</dt><dd>${s.ticked.length}<small>/${data.mountains.length}</small></dd></div>
    </dl>
    <div class="weeks" aria-hidden="true">${Array.from({ length: s.weeks }, () => html`<i></i>`)}</div>
    ${s.lastResult ? html`<p class="result" role="status">${s.lastResult}</p>` : ''}
    <p class="advice">${advice}</p>
    ${next ? html`<button class="nextpeak" data-act="peak" data-arg="${next.peak.id}">
      ${picture(next.peak.id, '', { eager: true })}
      <span class="nextinfo"><small>Within reach</small><b>${next.peak.name}</b>
        <span>${money(next.quote.cost)} · ${plural(next.quote.weeks, 'week')} ${oddsBadge(next.quote.word)}</span></span>
    </button>` : ''}
    <div class="grid2">
      <button class="btn tile" data-act="train" ${s.weeks < 1 ? html`disabled` : ''}>
        <b>Train</b><small>1 week · fitness +${trainGain}</small></button>
      <button class="btn tile" data-act="overtime" ${s.weeks < 1 ? html`disabled` : ''}>
        <b>Overtime</b><small>1 week · ${overtimePay ? `+${money(overtimePay)}` : 'extra pay'}</small></button>
      <button class="btn tile wide" data-act="go" data-arg="life">
        <b>Life admin</b><small>${jobName(data, s)} · ${kitName(s.kit)}</small></button>
    </div>
    <div class="actions dock pair">
      <button class="btn ${s.weeks && !done ? 'primary' : ''}" data-act="go" data-arg="peaks">The list</button>
      <button class="btn ${s.weeks && !done ? '' : 'primary'}" data-act="end-year">End the year</button>
    </div>
  </main>`;
}

export function credits({ data }) {
  return html`${topbar('Credits')}<main class="credits">
    <h2>The mountains</h2>
    <p>${plural(data.mountains.length, 'peak')}, each drawn from the real shape of the ground.</p>
    <p>Terrain data: Mapzen/Tilezen Terrain Tiles on AWS Open Data and their source providers.</p>
    <h2>A serious note</h2>
    <p>Grades are for the game and are not climbing advice. Real mountains need a real map, a real forecast and the willingness to go home.</p>
    <h2>The people</h2>
    <p>Everyone in this game is invented. So are their landlords, though not by much.</p>
    ${stamp('FILED', 'small')}
  </main>`;
}
