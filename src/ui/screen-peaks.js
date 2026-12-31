// The list of peaks, the sheet for one, and the passport.
import { html, money, plural, picture, oddsBadge, gradePips, stamp, topbar, kitName, SEASONS, years } from './dom.js';

export const areaName = (data, id) => data.areas.find((a) => a.id === id)?.name ?? id;

// Summer unless another season is plainly better; a guide only where one is required.
export function defaultOptions({ engine, s }, peak) {
  let best = { season: 'summer', guide: false };
  let q = engine.peakQuote(s, peak.id, best);
  for (const season of q.seasonMatters ? Object.keys(SEASONS) : []) {
    const other = engine.peakQuote(s, peak.id, { season, guide: false });
    if (other.odds > q.odds) [best, q] = [{ season, guide: false }, other];
  }
  return best;
}

export const quoteFor = (ctx, peak) => ctx.engine.peakQuote(ctx.s, peak.id, defaultOptions(ctx, peak));

export const defaultFilters = () => ({ area: '', grade: '', affordable: false });

export function peakRows(ctx) {
  const { data, s, engine, filters: f } = ctx;
  const all = data.mountains
    .filter((p) => (!f.area || p.area === f.area) && (!f.grade || String(p.grade) === f.grade))
    .map((peak) => ({ peak, ticked: s.ticked.includes(peak.id), q: engine.peakQuote(s, peak.id, { season: 'summer', guide: false }) }))
    .filter((e) => !f.affordable || (e.q.affordable && !e.ticked));
  const groups = data.areas.map((a) => [a, all.filter((e) => e.peak.area === a.id).sort((x, y) => x.q.cost - y.q.cost)])
    .filter(([, list]) => list.length);
  return {
    count: `${all.length} of ${plural(data.mountains.length, 'mountain')}`,
    rows: all.length ? groups.map(([area, list]) => html`<h2>${area.name}</h2><ul class="peaklist">${list.map(({ peak, ticked, q }) => html`<li>
      <button class="row ${ticked ? 'ticked' : ''}" data-act="peak" data-arg="${peak.id}">
        <span class="thumb">${picture(peak.id)}${ticked ? stamp('TICK', 'mini') : ''}</span>
        <span class="rowtext"><b>${peak.name}</b>
          <span>${peak.country} · ${peak.height} m</span>
          <span>${gradePips(peak.grade)} ${ticked ? html`<em>Ticked</em>` : html`${money(q.cost)} ${oddsBadge(q.word)}`}</span>
        </span></button></li>`)}</ul>`)
      : html`<div class="empty"><p>Nothing you can pay for. The mountains regret nothing.</p>
          <button class="btn" data-act="clear-filters">Show them all</button></div>`,
  };
}

export function peaks(ctx) {
  const { data, s, filters: f } = ctx;
  const { count, rows } = peakRows(ctx);
  const opt = (value, label, current) => html`<option value="${value}" ${value === current ? html`selected` : ''}>${label}</option>`;
  return html`${topbar('All peaks')}<main class="peaks">
    <p class="purse">${money(s.cash)} · age ${s.age} · ${s.ticked.length} ticked</p>
    <div class="filters">
      <label class="wide">Area<select data-filter="area">${opt('', 'The whole world', f.area)}${data.areas.map((a) => opt(a.id, a.name, f.area))}</select></label>
      <label>Grade<select data-filter="grade">${opt('', 'All grades', f.grade)}${[1, 2, 3, 4, 5, 6].map((g) => opt(String(g), `Grade ${g}`, f.grade))}</select></label>
      <button class="chip" data-act="toggle" data-arg="affordable" aria-pressed="${f.affordable}">I can afford</button>
    </div>
    <p class="count" id="count" role="status">${count}</p>
    <div id="rows">${rows}</div>
  </main>`;
}

function segmented(label, key, choices, current) {
  return html`<fieldset class="seg"><legend>${label}</legend><div>${choices.map(([value, text]) => html`
    <button data-act="option" data-arg="${key}:${value}" data-key="${key}:${value}" aria-pressed="${String(current) === String(value)}">${text}</button>`)}</div></fieldset>`;
}

export function peak(ctx) {
  const { data, s, engine, view, options, note } = ctx;
  const p = data.mountains.find((m) => m.id === view.arg);
  const ticked = s.ticked.includes(p.id);
  const q = engine.peakQuote(s, p.id, options);
  const [alone, guided] = [false, true].map((guide) => engine.peakQuote(s, p.id, { ...options, guide }));
  const guideMatters = !q.guideIncluded && (alone.odds !== guided.odds || alone.cost !== guided.cost);
  const short = q.suggestedKit > s.kit;

  let action;
  const saving = !q.affordable && q.yearsToAfford !== null;
  // The money is there; the leave is not.
  const booked = saving && s.cash >= q.cost;
  if (q.affordable && !q.blockers.length) action = html`<button class="btn primary" data-act="set-off">Set off · ${money(q.cost)}</button>`;
  else if (saving) action = html`<button class="btn primary" data-act="save-up">${booked ? (q.yearsToAfford <= 1 ? 'Next year' : `Wait for leave: ${years(q.yearsToAfford)}`) : `Save for it: ${years(Math.max(1, q.yearsToAfford))}`}</button>`;
  else action = html`<ul class="blockers" id="blockers">${(q.blockers.length ? q.blockers : ['You will not afford this on your current wage. Try Life.']).map((b) => html`<li>${b}</li>`)}</ul>
    <button class="btn" data-act="go" data-arg="life">Change your life</button>`;

  return html`${topbar(p.name)}<main class="sheet">
    <div class="hero">${picture(p.id, `${p.name}, drawn as a travel poster`, { eager: true })}${ticked ? stamp('TICKED', 'corner') : ''}</div>
    ${note ? html`<p class="result" role="status">${note}</p>` : ''}
    <p class="facts">${p.country} · ${p.height} m · grade ${p.grade} ${gradePips(p.grade)}</p>
    ${ticked ? html`<p class="note">This one is ticked. It stays in the passport, smugly.</p><p class="lead">${p.blurb}</p>` : html`
      <dl class="stats">
        <div><dt>Cost</dt><dd>${money(q.cost)}</dd></div>
        <div><dt>Away</dt><dd>${q.weeks} wk</dd></div>
        <div><dt>Chances</dt><dd>${oddsBadge(q.word)}</dd></div>
      </dl>
      <p class="fine">Trip ${money(q.price)}${q.guideIncluded ? ' · guide included' : ''}${q.unpaid ? ` · unpaid leave ${money(q.unpaid)}` : ''}${q.guideFee ? ` · guide ${money(q.guideFee)}` : ''}</p>
      ${booked ? html`<p class="fine">You have the money. Work and family want you back for ${years(Math.max(1, q.yearsToAfford))} first.</p>` : ''}
      ${q.seasonMatters ? segmented('Season', 'season', Object.entries(SEASONS), options.season) : ''}
      ${guideMatters ? segmented('Guide', 'guide', [['false', 'On your own'], ['true', guided.guideFee ? `Hire (${money(guided.guideFee)})` : 'Hire']], options.guide) : ''}
      ${short ? html`<div class="kit"><p>Calls for ${kitName(q.suggestedKit).toLowerCase()}. You have ${kitName(s.kit).toLowerCase()}.</p>
        <button class="btn" data-act="kit" data-arg="${q.suggestedKit}" ${q.kitCost > s.cash ? html`disabled` : ''}>Buy ${money(q.kitCost)}</button></div>` : ''}
      <p class="blurb">${p.blurb}</p>
      <div class="actions dock">${action}</div>`}
  </main>`;
}

export function passport(ctx) {
  const { data, s } = ctx;
  const got = (p) => s.ticked.includes(p.id);
  return html`${topbar('Passport')}<main class="passport">
    <p class="purse">${s.ticked.length} of ${data.mountains.length} stamps</p>
    ${data.areas.map((a) => {
      const list = data.mountains.filter((p) => p.area === a.id);
      const n = list.filter(got).length;
      return html`<section class="page ${n === list.length ? 'full' : ''}"><h2><span>${a.name}</span><span>${n}/${list.length}</span></h2>
        <ul>${list.map((p) => html`<li><button class="visa ${got(p) ? 'on' : ''}" data-act="peak" data-arg="${p.id}">
          <span class="ring">${got(p) ? picture(p.id) : ''}</span><span>${p.name}</span></button></li>`)}</ul></section>`;
    })}
  </main>`;
}
