// The list of peaks and the peak sheet.
import { CONFIG } from '../engine/index.js';
import { html, money, plural, picture, oddsBadge, gradePips, stamp, topbar, kitName, SEASONS } from './dom.js';

const regionName = (data, id) => data.regions.find((r) => r.id === id)?.name ?? id;

const needsGuide = (s, peak) => peak.grade >= CONFIG.climb.guideRequiredGrade && s.experience < CONFIG.climb.guideWaivedExperience;

export const defaultOptions = (s, peak) => ({ season: 'summer', route: 'standard', guide: needsGuide(s, peak) });

function entries({ engine, data, s }) {
  return data.mountains.map((peak) => ({
    peak,
    ticked: s.ticked.includes(peak.id),
    quote: engine.peakQuote(s, peak.id, defaultOptions(s, peak)),
  }));
}

const canAfford = (s, e) => e.quote.cost <= Math.max(0, s.cash);
const byName = (a, b) => a.peak.name.localeCompare(b.peak.name, 'en-GB');

// The best thing to do next: affordable, possible now and likeliest to work.
export function suggestPeak(ctx) {
  return entries(ctx)
    .filter((e) => !e.ticked && !e.quote.blockers.length && canAfford(ctx.s, e) && e.quote.odds >= 40)
    .sort((a, b) => b.quote.odds - a.quote.odds || a.quote.cost - b.quote.cost)[0];
}

const SORTS = {
  odds: ['Best chance', (a, b) => b.quote.odds - a.quote.odds || a.quote.cost - b.quote.cost],
  cost: ['Cheapest', (a, b) => a.quote.cost - b.quote.cost || byName(a, b)],
  grade: ['Easiest grade', (a, b) => a.peak.grade - b.peak.grade || byName(a, b)],
  height: ['Highest', (a, b) => b.peak.height - a.peak.height],
  name: ['Name', byName],
};

export const defaultFilters = () => ({ sort: 'odds', region: '', grade: '', unticked: false, affordable: false });

export function peakRows(ctx) {
  const { data, s, filters: f } = ctx;
  const list = entries(ctx)
    .filter((e) => (!f.region || e.peak.region === f.region)
      && (!f.grade || String(e.peak.grade) === f.grade)
      && (!f.unticked || !e.ticked)
      && (!f.affordable || canAfford(s, e)))
    // Ticked peaks sink when sorting by what to do next.
    .sort((a, b) => (f.sort === 'odds' ? a.ticked - b.ticked : 0) || (SORTS[f.sort] ?? SORTS.odds)[1](a, b));
  return {
    count: `${list.length} of ${plural(data.mountains.length, 'mountain')}`,
    rows: list.length ? html`<ul class="peaklist">${list.map(({ peak, ticked, quote }) => html`<li>
      <button class="row ${ticked ? 'ticked' : ''}" data-act="peak" data-arg="${peak.id}">
        <span class="thumb">${picture(peak.id)}${ticked ? stamp('TICK', 'mini') : ''}</span>
        <span class="rowtext"><b>${peak.name}</b>
          <span>${regionName(data, peak.region)} · ${peak.height} m</span>
          <span>${gradePips(peak.grade)} ${ticked ? html`<em>Ticked</em>` : html`${money(quote.cost)} ${oddsBadge(quote.word)}`}</span>
        </span></button></li>`)}</ul>`
      : html`<div class="empty"><p>No mountain matches. The mountains regret nothing.</p>
          <button class="btn" data-act="clear-filters">Clear the filters</button></div>`,
  };
}

export function peaks(ctx) {
  const { data, s, filters: f } = ctx;
  const regions = data.regions.filter((r) => data.mountains.some((m) => m.region === r.id));
  const { count, rows } = peakRows(ctx);
  const opt = (value, label, current) => html`<option value="${value}" ${value === current ? html`selected` : ''}>${label}</option>`;
  return html`${topbar('The list')}<main class="peaks">
    <p class="purse">${money(s.cash)} · ${plural(s.weeks, 'week')} free · ${s.ticked.length} ticked</p>
    <div class="filters">
      <label class="wide">Region<select data-filter="region">${opt('', 'All regions', f.region)}${regions.map((r) => opt(r.id, r.name, f.region))}</select></label>
      <label>Grade<select data-filter="grade">${opt('', 'All grades', f.grade)}${[1, 2, 3, 4, 5].map((g) => opt(String(g), `Grade ${g}`, f.grade))}</select></label>
      <label>Sort by<select data-filter="sort">${Object.entries(SORTS).map(([k, [label]]) => opt(k, label, f.sort))}</select></label>
      <button class="chip" data-act="toggle" data-arg="unticked" aria-pressed="${f.unticked}">Unticked only</button>
      <button class="chip" data-act="toggle" data-arg="affordable" aria-pressed="${f.affordable}">I can afford</button>
    </div>
    <p class="count" id="count" role="status">${count}</p>
    <div id="rows">${rows}</div>
    <p class="fine">Prices and chances shown for a summer trip by the standard route.</p>
  </main>`;
}

// The parts of the sheet that change as the options change.
export function quoteParts({ engine, s }, peak, options) {
  const q = engine.peakQuote(s, peak.id, options);
  const debt = q.cost - s.cash;
  const short = q.suggestedKit - s.kit;
  return {
    quote: html`
      <dl class="stats">
        <div><dt>Cost</dt><dd>${money(q.cost)}</dd></div>
        <div><dt>Weeks</dt><dd>${q.weeks}</dd></div>
        <div><dt>Chances</dt><dd>${oddsBadge(q.word)}</dd></div>
      </dl>
      <p class="fine">Travel ${money(q.travel)} · days out ${money(q.daily)}${q.guideFee ? ` · guide ${money(q.guideFee)}` : ''}</p>
      <p class="note ${short > 0 ? 'warn' : ''}">${short > 0
        ? `This calls for ${kitName(q.suggestedKit).toLowerCase()}. You have ${kitName(s.kit).toLowerCase()}. It counts against you.`
        : `Your ${kitName(s.kit).toLowerCase()} will do for this.`}</p>
      ${!q.blockers.length && debt > 0 ? html`<p class="note warn">You cannot pay for all of this. You would be ${money(debt)} in debt, at ${CONFIG.money.debtInterest * 100}% a year.</p>` : ''}
      ${!q.blockers.length && q.word === 'Daft' && peak.grade >= CONFIG.outcome.deathMinGrade
        ? html`<p class="note warn">Attempting this is daft. If you press on past a warning, you can die there.</p>` : ''}`,
    bar: html`
      ${q.blockers.length
        ? html`<ul class="blockers" id="blockers">${q.blockers.map((b) => html`<li>${b}</li>`)}</ul>`
        : html`<p class="summary">${money(q.cost)} · ${plural(q.weeks, 'week')} · ${q.word}</p>`}
      <button class="btn primary" data-act="set-off" ${q.blockers.length ? html`disabled` : ''}>${q.blockers.length ? 'Not this year, or not like this' : 'Set off'}</button>`,
  };
}

function segmented(label, key, choices, current) {
  return html`<fieldset class="seg"><legend>${label}</legend><div>${choices.map(([value, text]) => [String(value), text]).map(([value, text]) => html`
    <button data-act="option" data-arg="${key}:${value}" data-key="${key}:${value}" aria-pressed="${String(current) === String(value)}">${text}</button>`)}</div></fieldset>`;
}

export function peak(ctx) {
  const { data, s, view, options } = ctx;
  const p = data.mountains.find((m) => m.id === view.arg);
  const ticked = s.ticked.includes(p.id);
  const { quote, bar } = quoteParts(ctx, p, options);
  const fails = s.failures[p.id];
  return html`${topbar(p.name)}<main class="sheet">
    <div class="hero">${picture(p.id, `${p.name} seen from the valley`, { eager: true })}${ticked ? stamp('TICKED', 'corner') : ''}</div>
    <p class="facts">${regionName(data, p.region)}, ${p.nation}<br>${p.height} m · grade ${p.grade} ${gradePips(p.grade)}</p>
    <p class="lead">${p.blurb}</p>
    <ul class="tags">
      <li>${p.days > 1 ? `${p.days} days` : 'A day out'}</li>
      <li>${['By the road', 'A fair walk in', 'Remote', 'Very remote'][p.remoteness]}</li>
      <li>${['No drops of note', 'Some steep ground', 'Exposed', 'Very exposed'][p.exposure]}</li>
      ${fails ? html`<li class="bad">Beaten you ${plural(fails, 'time')}</li>` : ''}
    </ul>
    ${ticked ? html`<p class="note">This one is ticked. It stays on the list, smugly.</p>` : html`
      ${segmented('Season', 'season', Object.entries(SEASONS), options.season)}
      ${segmented('Route', 'route', [['standard', 'Standard'], ['safe', 'Safe (+1 week)']], options.route)}
      ${segmented('Guide', 'guide', [[false, 'On your own'], [true, `Hire (${money(CONFIG.climb.guideFee[p.grade])})`]], options.guide)}
      <div id="quote" aria-live="polite">${quote}</div>
      <div class="actions dock" id="bar">${bar}</div>`}
  </main>`;
}
