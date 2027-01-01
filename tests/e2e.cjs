// Plays the game in a real browser. Run by hand: node tests/e2e.cjs [screenshot dir]
// Serves the PARENT of the repository so the game sits at a subpath, as on GitHub Pages.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const { chromium } = require('playwright');

const repo = path.resolve(__dirname, '..');
const root = path.dirname(repo);
const shots = process.argv[2] ?? path.join(require('node:os').tmpdir(), 'bucketlist-shots');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const KEY = 'bucketlist.save.v4';
const base = `/${encodeURIComponent(path.basename(repo))}/`;
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(repo, 'data', `${name}.json`), 'utf8'));
const mountains = readJson('mountains');
const PICTURE = /\/assets\/peaks\/[^/]+\.svg$/;

// A static host like Pages (max-age and all). `site` lets a test change what it serves.
async function serve() {
  const site = { overrides: new Map(), broken: new Set(), down: false };
  const server = http.createServer((req, res) => {
    if (site.down) return req.socket.destroy();
    let file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!file.startsWith(root)) return res.writeHead(403).end();
    if (file.endsWith(path.sep)) file += 'index.html';
    const name = path.relative(repo, file);
    if (site.broken.has(name)) return res.writeHead(503).end();
    const send = (body) => {
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'max-age=600' });
      res.end(body);
    };
    if (site.overrides.has(name)) return send(site.overrides.get(name));
    fs.readFile(file, (err, body) => (err ? res.writeHead(404).end() : send(body)));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  site.port = server.address().port;
  site.url = `http://127.0.0.1:${site.port}${base}`;
  site.close = () => { server.closeAllConnections(); server.close(); };
  return site;
}

// Collects page errors. A peak picture that has not been drawn yet is not one.
function watch(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if ((m.type() === 'error' || m.type() === 'warning') && !/blocked by Playwright/.test(m.text()) && !PICTURE.test(m.location().url)) errors.push(m.text());
  });
  page.on('response', (r) => { if (r.status() >= 400 && !PICTURE.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
  return errors;
}

const phone = (size) => ({ viewport: size, hasTouch: true, isMobile: true });

// Seconds a person might spend on each kind of screen, for estimating the length of a life.
const PAUSE = { birth: 8, hub: 4, peak: 3, cutaway: 6, challenge: 12, summit: 3, obituary: 20 };
const engineReady = import(path.join(repo, 'src/engine/index.js'))
  .then((m) => m.createEngine(Object.fromEntries(['areas', 'mountains', 'locations', 'births', 'careers', 'events'].map((n) => [n, readJson(n)]))));
const byId = (id) => mountains.find((m) => m.id === id);
const byGrade = (grade, n) => mountains.filter((m) => m.grade === grade).slice(0, n).map((m) => m.id);

async function open(browser, url, size, options = {}) {
  // Offline play has its own tests; without it, reloads here stay quick and predictable.
  const context = await browser.newContext({ ...phone(size), serviceWorkers: 'block', ...options });
  const page = await context.newPage();
  const errors = watch(page);
  const tag = `${size.width}x${size.height}`;
  const taken = new Set();
  const counts = { taps: 0, climbs: 0, cutaways: 0, challenges: 0, jobs: 0, human: 0 };

  const screen = () => page.getAttribute('#app', 'data-screen');
  const state = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k))?.state, KEY);
  async function check() {
    const bad = await page.evaluate(() => {
      const w = document.documentElement.clientWidth;
      const out = [];
      if (document.documentElement.scrollWidth > w) out.push(`page is ${document.documentElement.scrollWidth}px wide`);
      for (const el of document.querySelectorAll('#app *, dialog[open] *')) {
        if (el.closest('svg') && el.tagName !== 'svg') continue;
        if (el.closest('.stamp, .face') || el.matches('.pic img, .mark')) continue; // art cropped by its frame
        const r = el.getBoundingClientRect();
        if (r.width && (r.right > w + 1 || r.left < -1) ) out.push(`${el.tagName}.${el.className} off screen`);
      }
      for (const el of document.querySelectorAll('#app button, #app select, dialog[open] button')) {
        const r = el.getBoundingClientRect();
        if (r.height && (r.height < 47.5 || r.width < 47.5)) out.push(`small control: ${el.textContent.trim().slice(0, 30)} ${r.width}x${r.height}`);
      }
      return out.slice(0, 5);
    });
    assert.deepStrictEqual(bad, [], `${tag} ${await screen()}`);
    assert.deepStrictEqual(errors, [], `${tag} console`);
  }
  async function tap(selector) {
    await page.click(selector);
    counts.taps += 1;
  }
  async function click(selector) {
    await tap(selector);
    await check();
  }
  async function shot(name, { full = false, wait = 600 } = {}) {
    if (taken.has(name)) return;
    taken.add(name);
    if (wait) await page.waitForTimeout(wait);
    await page.evaluate(() => Promise.all([...document.images].filter((i) => i.getBoundingClientRect().top < innerHeight).map((i) => i.decode().catch(() => {}))));
    await check();
    await page.screenshot({ path: path.join(shots, `${tag}-${name}.png`), fullPage: full });
  }
  // Rewrites the saved life, to reach situations that would take decades.
  async function tamper(change) {
    // Back out of any page first, so the reload lands on the hub.
    for (let i = 0; i < 3 && ['peak', 'peaks', 'passport', 'work'].includes(await screen()); i++) {
      const from = await screen();
      await page.goBack();
      await page.waitForFunction((was) => document.querySelector('#app').dataset.screen !== was, from);
    }
    await page.evaluate(([k, code]) => {
      const game = JSON.parse(localStorage.getItem(k));
      new Function('s', 'ui', code)(game.state, game.ui);
      localStorage.setItem(k, JSON.stringify(game));
    }, [KEY, `delete ui.birth; s.phase = 'hub'; s.trip = s.challenge = s.summit = s.cutaway = null; s.deathAge = 100; ${change}`]);
    await page.reload();
    await page.waitForSelector('#app[data-screen]');
  }
  // "Carry on" ignores the first moment of a page, so that a double tap cannot skip one.
  async function onward() {
    await page.waitForTimeout(370);
    await click('[data-act=carry-on]');
  }
  // From the hub, opens a mountain by way of the full list.
  async function visit(id) {
    await click('[data-act=go][data-arg=peaks]');
    await page.locator(`[data-act=peak][data-arg=${id}]`).click();
    await page.waitForSelector('#app[data-screen=peak]');
  }
  // Carries on through summits and cutaways to whatever needs the player.
  async function settle() {
    for (let i = 0; i < 12; i++) {
      const now = await screen();
      if (now !== 'summit' && now !== 'cutaway') return now;
      await onward();
    }
    throw new Error('stuck');
  }

  // Waits until the marker (or the breath) is at `f`, as measured by the page's own clock.
  const markerAt = (kind, lo, hi) => page.waitForFunction(([kind, lo, hi]) => {
    const g = document.querySelector('.gauge');
    const t = performance.now() - g.dataset.began;
    const x = (t / g.dataset.sweep) % 2;
    const at = kind === 'breath' ? t / g.dataset.sweep : x <= 1 ? x : 2 - x;
    return t > 320 && at >= lo && at <= hi;
  }, [kind, lo, hi], { polling: 'raf' });
  // One real move: a hit in the middle of the band, or a slip well outside it.
  async function move(good, input = 'keys', during) {
    await page.waitForFunction(() => !document.querySelector('.gauge.hit, .gauge.slip'));
    const { kind, lo, hi } = await page.evaluate(() => {
      const g = document.querySelector('.gauge');
      return { kind: g.classList.contains('breath') ? 'breath' : 'timing', lo: Number(g.dataset.lo), hi: Number(g.dataset.hi) };
    });
    const mid = (lo + hi) / 2;
    const box = await page.locator('.play').boundingBox();
    assert(box.height >= size.height * .42, `${tag} the target is the lower part of the screen: ${box.height}`);
    const down = input === 'keys' ? () => page.keyboard.down('Space') : async () => {
      await page.mouse.move(box.x + box.width / 2, box.y + box.height - 40);
      await page.mouse.down();
    };
    const up = () => (input === 'keys' ? page.keyboard.up('Space') : page.mouse.up());
    if (kind === 'timing') {
      if (during) await during();
      await markerAt(kind, ...(good ? [mid - .02, mid + .02] : [0, .05]));
      await down();
      await up();
    } else {
      await page.waitForTimeout(330);
      await down();
      if (during) await during();
      if (good) await markerAt(kind, mid - .02, mid + .02);
      else await page.waitForTimeout(150);
      await up();
    }
    counts.taps += 1;
    await page.waitForSelector(`.gauge.${good ? 'hit' : 'slip'}`);
  }

  // Plays on until death, as an ordinary player might: the near goal, sometimes the bigger one, and one better job.
  // The moves themselves are played in play(); here the engine is told they went well.
  async function live() {
    const engine = await engineReady;
    let turn = 0;
    for (let i = 0; i < 900; i++) {
      const now = await screen();
      counts.human += PAUSE[now] ?? 0;
      if (now === 'obituary') return;
      if (now === 'hub') {
        turn += 1;
        if (turn === 3) {
          await tap('[data-act=go][data-arg=work]');
          const better = page.locator('.job:not([disabled])').first();
          if (await better.count()) { await better.click(); counts.taps += 1; counts.jobs += 1; }
          if (await screen() === 'work') await tap('[data-act=back]');
          await page.waitForSelector('#app:not([data-screen=work])');
          continue;
        }
        const open = await page.evaluate(() => [...document.querySelectorAll('.goal')].filter((g) => !g.querySelector('small')).map((g) => g.dataset.arg));
        if (open.length) await tap(`.goal[data-arg=${open[turn % 4 === 0 && open[1] ? 1 : 0]}]`);
        else if (await page.locator('[data-act=rest]').count()) await tap('[data-act=rest]');
        else {
          // Nothing suggested is open: pick from the list.
          await tap('[data-act=go][data-arg=peaks]');
          await tap('[data-act=toggle][data-arg=now]');
          await tap('.row >> nth=0');
        }
      } else if (now === 'peak') {
        counts.climbs += 1;
        await tap('[data-act=set-off]');
      } else if (now === 'challenge') {
        counts.challenges += 1;
        counts.taps += 1 + (await state()).challenge.moves;
        const next = engine.finishChallenge(await state(), 0);
        await page.evaluate(([k, st]) => localStorage.setItem(k, JSON.stringify({ state: st, ui: {} })), [KEY, next]);
        await page.reload();
        await page.waitForSelector('#app[data-screen]');
        if (await screen() === 'title') await page.click('[data-act=continue]');
      } else {
        if (now === 'cutaway') counts.cutaways += 1;
        await onward();
      }
    }
    throw new Error('immortal');
  }

  return { context, page, tag, counts, errors, screen, state, check, tap, click, shot, tamper, onward, visit, settle, move, live };
}

// One viewport has motion on, so the animations are exercised; the other has it off.
async function play(browser, url, size, reducedMotion) {
  const t = await open(browser, url, size, { reducedMotion });
  const { page, tag, counts, screen, state, check, tap, click, shot, tamper, onward, visit, settle, move } = t;
  const calm = reducedMotion === 'reduce';

  await page.goto(url);
  await page.waitForSelector('#app[data-screen=title]');
  assert.strictEqual(await page.textContent('.version'), 'Version 4');
  await shot('title');
  await click('[data-act=go][data-arg=credits]');
  await shot('credits');
  assert.match(await page.textContent('#app'), /Mapzen\/Tilezen Terrain Tiles on AWS Open Data and their source providers/);
  await click('[data-act=back]');
  await page.waitForSelector('#app[data-screen=title]');

  // Start to first summit: its own page, one button, no cards.
  counts.taps = 0;
  await click('[data-act=new-life]');
  await page.waitForSelector('.birth .face svg');
  await shot('birth');
  await click('[data-act=begin]');
  await shot('hub');
  assert(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight), `${tag} the hub fits one screen`);
  assert.strictEqual(await page.locator('.hubhead > *').count(), 3);
  assert.strictEqual(await page.locator('.goal').count(), 3);
  await click('.goal.reach');
  assert.match(await page.textContent('[data-act=set-off]'), /^Go · £[\d,]+ · (now|Now|\d+ years?)$/);
  await shot('mountain');
  await tap('[data-act=set-off]');
  const firstTaps = counts.taps;
  assert(firstTaps <= 5, `${firstTaps} taps to the first summit`);
  if (await screen() === 'cutaway') await onward();
  assert.strictEqual(await screen(), 'summit');
  assert.strictEqual((await state()).ticked.length, 1);
  assert.deepStrictEqual(await page.locator('#app button').allTextContents(), ['Carry on']);
  assert.strictEqual(await page.locator('.goal, .hubhead').count(), 0);
  await shot('summit', { wait: 900 });
  await page.reload();
  await page.waitForSelector('#app[data-screen=summit]');

  // The cutaway: lines one at a time, all at once on a tap, money exact.
  await onward();
  assert.strictEqual(await screen(), 'cutaway');
  const cut = (await state()).cutaway;
  assert.match(await page.textContent('.cutaway h1'), /^Since /);
  assert.strictEqual(await page.locator('.memoir li').count(), cut.lines.length);
  assert.strictEqual(Math.round((await page.locator('.cutaway .face').boundingBox()).width), 110);
  const opacity = () => page.$eval('.saved', (e) => Number(getComputedStyle(e).opacity));
  if (!calm) assert((await opacity()) < .5, 'the last line comes last');
  await page.click('.cutaway h1');
  assert.strictEqual(await opacity(), 1);
  await page.waitForFunction((to) => document.querySelector('#age').textContent === String(to), cut.to);
  for (const line of cut.lines.filter((l) => l.cash)) {
    assert((await page.textContent('.memoir')).includes(`£${Math.abs(line.cash).toLocaleString('en-GB')}`));
  }
  await shot('cutaway', { full: true });
  await onward();
  assert.strictEqual(await screen(), 'hub');
  await page.goBack();
  await page.waitForSelector('#app[data-screen=title]');
  await page.goForward();

  // The list, the passport and the back button.
  await page.waitForSelector('#app[data-screen=hub]');
  await click('[data-act=go][data-arg=peaks]');
  await shot('list');
  assert.strictEqual(await page.locator('.row').count(), mountains.length);
  await page.selectOption('[data-filter=area]', 'uk');
  assert.strictEqual(await page.locator('.row').count(), mountains.filter((m) => m.area === 'uk').length);
  await click('[data-act=toggle][data-arg=now]');
  assert.strictEqual(await page.locator('.row .closed, .row em').count(), 0);
  await page.selectOption('[data-filter=area]', '');
  await click('[data-act=toggle][data-arg=now]');
  await page.locator('[data-arg=everest]').click();
  assert.match(await page.textContent('.closed'), /first\.$/);
  assert.strictEqual(await page.locator('[data-act=set-off]').count(), 0);
  await shot('locked');
  await page.goBack();
  await page.waitForSelector('#app[data-screen=peaks]');
  await page.goBack();
  await page.waitForSelector('#app[data-screen=hub]');
  await click('[data-act=go][data-arg=passport]');
  await shot('passport');
  await click('[data-act=back]');

  // Saving up first: a cutaway, then the trip. Gear is one line, and in the price.
  const ready = (grade, extra = '') => `s.cash = 100000; s.deathAge = 99; s.age = 25; s.gear = false; s.ticked = ${JSON.stringify(byGrade(grade - 1, 2))}; ${extra}`;
  const blanc = byId('mont-blanc');
  await tamper(ready(blanc.grade, 's.cash = 0;'));
  await visit('mont-blanc');
  assert.match(await page.textContent('[data-act=set-off]'), new RegExp(`${(blanc.price + 1500).toLocaleString('en-GB')} · \\d+ years?`));
  assert.match(await page.textContent('.dock .fine'), /gear, £1,500/);
  await shot('gear');
  await tap('[data-act=set-off]');
  assert.strictEqual(await screen(), 'cutaway');
  assert.match(await page.textContent('.cutaway h1'), /^Getting ready for Mont Blanc/);
  await shot('getting-ready', { full: true, wait: 4500 });
  await onward();
  assert.strictEqual(await screen(), 'challenge');

  // Both kinds of challenge, played for real: a hit, a slip, and a reload part way.
  for (const [id, kind, input] of [['mont-blanc', 'breath', 'pointer'], ['cima-grande', 'timing', 'keys']]) {
    await tamper(ready(byId(id).grade));
    await visit(id);
    assert.match(await page.textContent('[data-act=set-off]'), / · \d+ years?$/);
    await tap('[data-act=set-off]');
    if (await screen() === 'cutaway') await onward();
    const before = await state();
    assert.strictEqual(before.challenge.kind, kind);
    await shot(`${kind}-ready`);
    await tap('#ready');
    await move(true, input);
    await page.reload();
    await page.waitForSelector('#app[data-screen=challenge] #ready');
    assert.deepStrictEqual(await state(), before, 'a reload starts the challenge again and changes nothing');
    await tap('#ready');
    const y = () => page.$eval('#climber', (e) => e.style.transform);
    const foot = await y();
    await move(true, input, () => shot(`${kind}-mid-move`, { wait: 0 }));
    assert.notStrictEqual(await y(), foot, 'the climber moves up');
    await move(false, input === 'keys' ? 'pointer' : 'keys');
    assert.match(await page.textContent('.say'), new RegExp(`(You slip|You run out of breath)\\. That cost a year\\.Age ${before.age + 1}`));
    await shot(`${kind}-slip`, { wait: 0 });
    for (let i = 3; i <= before.challenge.moves; i++) await move(true, input);
    await page.waitForSelector('#app[data-screen=summit]');
    assert.strictEqual((await state()).age, before.age + 1);
    assert((await state()).ticked.includes(id));
    await check();
  }
  assert.match(await page.textContent('.summit .fine'), /a year/);
  await shot('summit-after-slip', { wait: 900 });
  assert.strictEqual(await settle(), 'hub');

  // The worst climber alive: a slip on every move still ends at the top, a year a move.
  await tamper(ready(6));
  await visit('everest');
  await tap('[data-act=set-off]');
  if (await screen() === 'cutaway') await onward();
  const worst = await state();
  await tap('#ready');
  for (let i = 0; i < worst.challenge.moves; i++) await move(false, 'pointer');
  await page.waitForSelector('#app[data-screen=summit]');
  assert.strictEqual((await state()).age, worst.age + worst.challenge.moves);
  assert.strictEqual(await settle(), 'hub');

  // Work: one tap takes a job; training is a cutaway of its own.
  await tamper('s.cash = 100000; s.age = 20');
  await click('[data-act=go][data-arg=work]');
  await shot('work', { full: true });
  const job = (await state()).career;
  await click('.job:not([disabled]):has(em:text-is("Now")) >> nth=0');
  assert.notStrictEqual((await state()).career, job);
  assert.strictEqual(await screen(), 'work');
  await tap('.job:not([disabled]):has(em:has-text(",")) >> nth=0');
  assert.strictEqual(await screen(), 'cutaway');
  assert.match(await page.textContent('.cutaway h1'), /^Training: /);
  await shot('training', { full: true, wait: 3000 });
  assert.strictEqual(await settle(), 'hub');
  assert.match(await page.textContent('.result'), /You are now a/);

  // Too late, said plainly; and when nothing at all is open, a year can be waited.
  await tamper(`s.age = 80; s.ticked = ${JSON.stringify(mountains.filter((m) => m.grade < 3).map((m) => m.id))}`);
  await visit('everest');
  assert.match(await page.textContent('.closed'), /^Too late/);
  await page.goBack();
  await page.goBack();
  await page.waitForSelector('#app[data-screen=hub]');
  await shot('nothing-open');
  await click('[data-act=rest]');
  assert.strictEqual((await state()).age, 81);

  // Death, an heir, then somebody new.
  await tamper('s.deathAge = 82');
  await click('[data-act=rest]');
  await page.waitForSelector('#app[data-screen=obituary]');
  await shot('obituary', { full: true });
  assert.strictEqual(await page.locator('.obit .face svg').count(), 1);
  const dead = await state();
  await click('[data-act=heir]');
  await page.waitForSelector('#app[data-screen=birth]');
  const heir = await state();
  assert.strictEqual(heir.generation, 2);
  assert.deepStrictEqual(heir.ticked, dead.ticked);
  await click('[data-act=begin]');
  await tamper('s.phase = "dead"; s.death = { age: s.age }');
  await click('[data-act=reborn]');
  await page.waitForSelector('#app[data-screen=birth]');
  assert.deepStrictEqual([(await state()).generation, (await state()).ticked.length], [1, 0]);

  // Back reaches the title, which can resume or ask before abandoning.
  await click('[data-act=begin]');
  await page.goBack();
  await page.waitForSelector('#app[data-screen=title]');
  await shot('title-continue');
  await click('[data-act=new-life]');
  await shot('confirm-abandon');
  await click('dialog button[value=no]');

  // Corrupt saves never stop the game loading, and older ones are left alone.
  for (const junk of ['{not json', 'null', '{"state":{"version":4,"phase":"cutaway"}}', '{"state":{"version":3,"phase":"hub"}}', '[1,2]']) {
    await page.evaluate(([k, v]) => { localStorage.setItem(k, v); localStorage.setItem('bucketlist.best.v4', v); history.replaceState(null, ''); }, [KEY, junk]);
    await page.reload();
    await page.waitForSelector('#app[data-screen=title]');
    await check();
    await click('[data-act=new-life]');
    await page.waitForSelector('#app[data-screen=birth]');
  }
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('bucketlist.save.v3', '{"state":{"version":3}}'); history.replaceState(null, ''); });
  await page.reload();
  await page.waitForSelector('#app[data-screen=title]');
  assert.strictEqual(await page.locator('[data-act=continue], #toast.on').count(), 0, 'an old save is ignored quietly');
  await click('[data-act=new-life]');
  assert.strictEqual(await page.evaluate(() => localStorage.getItem('bucketlist.save.v3')), '{"state":{"version":3}}');

  // Saved text is shown as text.
  await tamper(`ui.birth = true; s.name = '<img src=x onerror=alert(1)>'`);
  assert.strictEqual(await page.locator('h1 img').count(), 0);
  assert.match(await page.textContent('h1'), /<img/);

  await t.context.close();
  console.log(`${tag}: passed (${firstTaps} taps to the first summit)`);
}

// Whole lives from birth to obituary, counting what they ask of a player.
async function wholeLife(browser, url) {
  const results = await Promise.all([20261231, 7, 99].map(async (seed) => {
    const t = await open(browser, url, { width: 390, height: 844 }, { reducedMotion: 'reduce' });
    const { page, counts } = t;
    // Fixed seeds, so the printed figures can be compared between runs.
    await page.addInitScript((n) => { crypto.getRandomValues = (a) => { a[0] = n; return a; }; }, seed);
    await page.goto(url);
    await page.waitForSelector('#app[data-screen=title]');
    await t.tap('[data-act=new-life]');
    await t.tap('[data-act=begin]');
    counts.human = PAUSE.birth;
    await t.live();
    const s = await t.state();
    await t.context.close();
    const minutes = counts.human / 60;
    return `  ${counts.taps} taps, ${s.ticked.length} ticks, died at ${s.death.age}; ${counts.cutaways} cutaways, ${counts.challenges} challenges, about ${Math.round(minutes)} minutes`;
  }));
  console.log(`whole lives:\n${results.join('\n')}`);
}

const cacheNames = (page) => page.evaluate(() => caches.keys());
const installed = (page) => page.evaluate(() => navigator.serviceWorker.ready.then(() => true));

function coreIsComplete() {
  const listed = fs.readFileSync(path.join(repo, 'sw.js'), 'utf8').match(/const CORE = \[([\s\S]*?)\];/)[1];
  const files = ['src', 'data'].flatMap((dir) => fs.readdirSync(path.join(repo, dir), { recursive: true })
    .filter((f) => /\.(js|css|json)$/.test(f)).map((f) => `${dir}/${f}`));
  for (const file of files) assert(listed.includes(`'${file}'`), `${file} is missing from CORE in sw.js`);
  for (const [, file] of listed.matchAll(/'([^']+)'/g)) assert(fs.existsSync(path.join(repo, file)), `sw.js lists ${file}, which does not exist`);
}

// First visit, then no network at all.
async function offline(browser) {
  const site = await serve();
  const drawn = mountains.filter((m) => fs.existsSync(path.join(repo, 'assets/peaks', `${m.id}.svg`)));
  const lost = drawn.find((m) => m.id !== 'ben-nevis' && m.id !== 'matterhorn');
  site.broken.add(`assets/peaks/${lost.id}.svg`);
  const context = await browser.newContext(phone({ width: 390, height: 844 }));
  const page = await context.newPage();
  await page.goto(site.url);
  await page.waitForSelector('#app[data-screen=title]');
  // The neighbour on the same origin keeps its cache.
  await page.evaluate(async () => (await caches.open('othersite-v1')).put('/x', new Response('theirs')));
  await installed(page);
  const saved = () => page.evaluate(async () => (await (await caches.open('bucketlist-peaks')).keys()).length);
  for (let i = 0; i < 200 && await saved() < drawn.length - 1; i++) await page.waitForTimeout(100);
  assert.strictEqual(await saved(), drawn.length - 1, 'all pictures but the broken one are saved');

  site.down = true;
  await context.setOffline(true);
  await page.reload();
  await page.waitForSelector('#app[data-screen=title]');
  await page.click('[data-act=new-life]');
  await page.click('[data-act=begin]');
  await page.waitForSelector('#app[data-screen=hub]');
  await page.reload();
  await page.waitForSelector('#app[data-screen=hub]');
  const width = await page.evaluate(() => new Promise((done) => {
    const img = new Image();
    img.onload = () => done(img.naturalWidth);
    img.onerror = () => done(0);
    img.src = 'assets/peaks/ben-nevis.svg';
  }));
  assert(width > 0, 'saved picture shows offline');
  assert((await cacheNames(page)).includes('othersite-v1'));
  assert.strictEqual(await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => new URL(r.scope).pathname)), base);
  await context.close();
  site.close();
  console.log('offline play: passed');
}

// A release must arrive whole on the next load, or not at all.
async function updates(browser) {
  const site = await serve();
  const context = await browser.newContext(phone({ width: 390, height: 844 }));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const source = fs.readFileSync(path.join(repo, 'src/ui/screen-home.js'), 'utf8');
  // Each release changes one string in the code and the number of mountains in the data.
  const release = (label, count) => {
    site.overrides.set('src/ui/screen-home.js', source.replace('One life.', label));
    site.overrides.set('data/mountains.json', JSON.stringify(mountains.slice(0, count)));
  };
  const load = async () => {
    await page.reload();
    await page.waitForSelector('#app[data-screen=title]');
    const [, label, count] = (await page.textContent('.strap')).match(/^(.*?) (\d+) famous/);
    return [label, Number(count)];
  };
  release('First edition', 12);
  await page.goto(site.url);
  await page.waitForSelector('#app[data-screen=title]');
  await installed(page);
  assert.deepStrictEqual(await load(), ['First edition', 12]);

  release('Second edition', 11);
  assert.deepStrictEqual(await load(), ['Second edition', 11], 'new version on the very next load');

  release('Third edition', 10);
  site.broken.add('data/careers.json');
  assert.deepStrictEqual(await load(), ['Second edition', 11], 'a half-arrived release is not used');
  site.broken.clear();
  assert.deepStrictEqual(await load(), ['Third edition', 10]);

  // A changed worker takes over without disturbing anything, and old snapshots go.
  site.overrides.set('sw.js', `${fs.readFileSync(path.join(repo, 'sw.js'), 'utf8')}\n// next\n`);
  release('Fourth edition', 12);
  // Entries for pages opened in the last moments are spared, so age them.
  await page.evaluate(async () => {
    const meta = await caches.open('bucketlist-meta');
    for (const key of await meta.keys()) {
      if (key.url.includes('__client/')) await meta.put(key, new Response(JSON.stringify({ ...await (await meta.match(key)).json(), at: 0 })));
    }
  });
  assert.deepStrictEqual(await load(), ['Fourth edition', 12]);
  site.down = true;
  await context.setOffline(true);
  assert.deepStrictEqual(await load(), ['Fourth edition', 12], 'the latest version is the one kept');
  const snapshots = (await cacheNames(page)).filter((n) => n.startsWith('bucketlist-app-'));
  assert(snapshots.length <= 2, `old snapshots pile up: ${snapshots}`);
  assert.deepStrictEqual(errors, []);
  await context.close();
  site.close();
  console.log('updates: passed');
}

// Plain HTTP has no service workers. The game must not notice.
async function insecure() {
  const site = await serve();
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP plain.test 127.0.0.1'] });
  try {
    const page = await browser.newPage();
    const errors = watch(page);
    await page.goto(`http://plain.test:${site.port}${base}`);
    await page.waitForSelector('#app[data-screen=title]');
    assert.strictEqual(await page.evaluate(() => window.isSecureContext), false);
    await page.click('[data-act=new-life]');
    await page.waitForSelector('#app[data-screen=birth]');
    assert.deepStrictEqual(errors, []);
  } finally {
    await browser.close();
    site.close();
  }
  console.log('plain HTTP: passed');
}

(async () => {
  const started = Date.now();
  coreIsComplete();
  fs.mkdirSync(shots, { recursive: true });
  const site = await serve();
  const browser = await chromium.launch();
  try {
    const results = await Promise.allSettled([
      play(browser, site.url, { width: 390, height: 844 }, 'no-preference'),
      play(browser, site.url, { width: 360, height: 640 }, 'reduce'),
      wholeLife(browser, site.url), offline(browser), updates(browser), insecure(),
    ]);
    for (const r of results) if (r.status === 'rejected') { console.error(r.reason); process.exitCode = 1; }
    console.log(`Screenshots: ${shots} (${Math.round((Date.now() - started) / 1000)} s)`);
  } finally {
    await browser.close();
    site.close();
  }
  process.exit(); // a failed test may leave its server listening
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
