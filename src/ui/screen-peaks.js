// One mountain, the list of them all, and the passport.
import { html, money, picture, located, facts, metres, stamp, topbar, years, kind } from './dom.js';

export function peak({ data, s, engine, view }) {
  const p = data.mountains.find((m) => m.id === view.arg);
  const q = engine.quote(s, p.id);
  return html`${topbar(p.name)}<main class="sheet">
    <div class="hero">${located(p, `${p.name}, drawn as a travel poster`)}${s.ticked.includes(p.id) ? stamp('TICKED', 'corner') : ''}</div>
    <p class="kicker">${kind(p)}${s.goal?.peakId === p.id ? (s.goal.from === 'parents' ? ' · The promise' : ' · Your goal') : ''}</p>
    ${facts(p)}
    <p class="lead">${p.why}</p>
    <p class="aside">${p.blurb}</p>
    <div class="actions dock">${q.status === 'ok' ? html`
      <button class="btn primary" data-act="set-off">Go · ${money(q.cost)} · ${years(q.years)}</button>
      ${q.gear ? html`<p class="fine">Includes climbing gear, ${money(q.gear)}. Yours for life.</p>` : ''}`
      : html`<p class="closed">${q.reason}</p>`}</div>
  </main>`;
}

export function peakRows({ data, s, engine, filters: f }) {
  const all = data.mountains
    .filter((p) => !f.area || p.area === f.area)
    .map((peak) => ({ peak, q: engine.quote(s, peak.id) }))
    .filter((e) => !f.now || e.q.status === 'ok');
  if (!all.length) {
    return html`<div class="empty"><p>Nothing can be started here today.</p>
      <button class="btn" data-act="clear-filters">Show them all</button></div>`;
  }
  return data.areas.map((a) => [a, all.filter((e) => e.peak.area === a.id).sort((x, y) => x.q.cost - y.q.cost)])
    .filter(([, list]) => list.length)
    .map(([area, list]) => html`<h2>${area.name}</h2><ul class="peaklist">${list.map(({ peak, q }) => html`<li>
      <button class="row" data-act="peak" data-arg="${peak.id}">
        <span class="thumb">${picture(peak.id)}${q.status === 'ticked' ? stamp('TICK', 'mini') : ''}</span>
        <span class="rowtext"><b>${peak.name}</b><span class="kind">${kind(peak)}</span><span class="kind">${peak.country} · ${metres(peak)}</span>
          ${q.status === 'ok' ? html`<span>${money(q.cost)} · ${years(q.years)}</span>`
          : q.status === 'ticked' ? html`<em>Ticked</em>` : html`<span class="closed">${q.reason}</span>`}
        </span></button></li>`)}</ul>`);
}

export function peaks(ctx) {
  const { data, filters: f } = ctx;
  return html`${topbar('All mountains')}<main class="peaks">
    <div class="filters">
      <select data-filter="area" aria-label="Area"><option value="">The whole world</option>${data.areas.map((a) => html`
        <option value="${a.id}" ${a.id === f.area ? html`selected` : ''}>${a.name}</option>`)}</select>
      <button class="chip" data-act="toggle" data-arg="now" aria-pressed="${f.now}">Can do now</button>
    </div>
    <div id="rows">${peakRows(ctx)}</div>
  </main>`;
}

export function passport({ data, s }) {
  const got = (p) => s.ticked.includes(p.id);
  return html`${topbar('Passport')}<main class="passport">
    ${data.areas.map((a) => {
      const list = data.mountains.filter((p) => p.area === a.id);
      return html`<section class="page ${list.every(got) ? 'full' : ''}"><h2>${a.name}</h2>
        <ul>${list.map((p) => html`<li><button class="visa ${got(p) ? 'on' : ''}" data-act="peak" data-arg="${p.id}">
          <span class="ring">${got(p) ? picture(p.id) : ''}</span><span>${p.name}</span></button></li>`)}</ul></section>`;
    })}
  </main>`;
}
