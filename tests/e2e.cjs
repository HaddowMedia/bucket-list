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
const KEY = 'bucketlist.save.v2';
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
const PAUSE = { birth: 8, hub: 5, peak: 4, card: 5, event: 5, outcome: 3, obituary: 20 };

async function open(browser, url, size, options = {}) {
  // Offline play has its own tests; without it, reloads here stay quick and predictable.
  const context = await browser.newContext({ ...phone(size), serviceWorkers: 'block', ...options });
  const page = await context.newPage();
  const errors = watch(page);
  const tag = `${size.width}x${size.height}`;
  const taken = new Set();
  const counts = { taps: 0, climbs: 0, cards: 0, events: 0, passes: 0, anim: 0, human: 0 };

  const screen = () => page.getAttribute('#app', 'data-screen');
  const state = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k))?.state, KEY);
  const idle = () => page.waitForSelector('#app[data-busy=false]');
  async function check() {
    const bad = await page.evaluate(() => {
      const w = document.documentElement.clientWidth;
      const out = [];
      if (document.documentElement.scrollWidth > w) out.push(`page is ${document.documentElement.scrollWidth}px wide`);
      for (const el of document.querySelectorAll('#app *, dialog[open] *')) {
        if (el.closest('svg') && el.tagName !== 'svg') continue;
        if (el.closest('.stamp') || el.matches('.pic img')) continue; // art cropped by its frame
        const r = el.getBoundingClientRect();
        if (r.width && (r.right > w + 1 || r.left < -1) && !el.closest('.card')) out.push(`${el.tagName}.${el.className} off screen`);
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
  async function shot(name, full = true) {
    if (taken.has(name)) return;
    taken.add(name);
    await page.waitForTimeout(700);
    await page.evaluate(() => Promise.all([...document.images].filter((i) => i.getBoundingClientRect().top < innerHeight).map((i) => i.decode().catch(() => {}))));
    await check();
    await page.screenshot({ path: path.join(shots, `${tag}-${name}.png`) });
    if (full && await page.evaluate(() => document.documentElement.scrollHeight > innerHeight + 4)) {
      await page.screenshot({ path: path.join(shots, `${tag}-${name}-full.png`), fullPage: true });
    }
  }
  // Rewrites the saved life, to reach situations that would take decades.
  async function tamper(change) {
    await page.evaluate(([k, code]) => {
      const game = JSON.parse(localStorage.getItem(k));
      new Function('s', 'ui', code)(game.state, game.ui);
      localStorage.setItem(k, JSON.stringify(game));
    }, [KEY, change]);
    await page.reload();
    await page.waitForSelector('#app[data-screen]');
  }
  // Cards ignore taps in their first moments, so that a double tap cannot answer two.
  async function answer(selector) {
    await page.waitForTimeout(320);
    await click(selector);
  }
  // From the hub, opens a peak by way of the full list.
  async function visit(id) {
    await click('[data-act=go][data-arg=peaks]');
    await page.locator(`[data-act=peak][data-arg=${id}]`).click();
    await page.waitForSelector('#app[data-screen=peak]');
  }
  // Answers whatever is in the way until the hub or an obituary.
  async function settle() {
    for (let i = 0; i < 40; i++) {
      await idle();
      const now = await screen();
      if (now === 'passing') {
        await answer('[data-act=event] >> nth=0');
      } else if (now === 'climb') {
        const safe = await page.locator('[data-act=card]:not(.turnback)').count();
        await answer(safe ? '[data-act=card]:not(.turnback) >> nth=0' : '[data-act=card] >> nth=0');
      } else return now;
    }
    throw new Error('stuck');
  }

  // Plays on until death, as an ordinary player might: usually the near goal, sometimes a bigger one.
  async function live() {
    let turn = 0;
    let stuck = 0;
    for (let i = 0; i < 600; i++) {
      await idle();
      const now = await screen();
      if (now === 'obituary') { counts.human += PAUSE.obituary; return; }
      if (now === 'hub') {
        if ((await state()).phase === 'dead') { await click('[data-act=close-outcome]'); continue; }
        counts.human += PAUSE.hub + (await page.locator('.result-head').count() ? PAUSE.outcome : 0);
        if (stuck) { stuck = 0; counts.passes += 1; await tap('[data-act=a-year]'); continue; }
        turn += 1;
        const want = turn % 5 === 0 ? '.goal.stretch' : '.goal.reach';
        await tap(await page.locator(want).count() ? want : '.goal >> nth=0');
      } else if (now === 'peak') {
        counts.human += PAUSE.peak;
        const kit = page.locator('.kit .btn:not([disabled])');
        const go = page.locator('[data-act=set-off], [data-act=save-up]');
        const s = await state();
        if (await kit.count() && s.cash > 12000) await tap('.kit .btn');
        else if (await go.count()) {
          if (await go.getAttribute('data-act') === 'save-up') counts.passes += 1;
          else counts.climbs += 1;
          await go.click();
          counts.taps += 1;
        } else { stuck = 1; await tap('[data-act=back]'); await page.waitForSelector('#app:not([data-screen=peak])'); }
      } else if (now === 'passing' || now === 'climb') {
        const card = page.locator('[data-act=event], [data-act=card]:not(.turnback)');
        if (now === 'passing') counts.events += 1;
        else counts.cards += 1;
        counts.human += now === 'passing' ? PAUSE.event : PAUSE.card;
        await page.waitForTimeout(320);
        if (await card.count()) await card.first().click();
        else await page.click('[data-act=card] >> nth=0');
        counts.taps += 1;
        if (turn % 3 === 0) await check();
      }
      if (i % 7 === 0) await check();
    }
    throw new Error('immortal');
  }

  return { context, page, tag, counts, errors, screen, state, idle, check, tap, click, shot, tamper, answer, visit, settle, live };
}

async function play(browser, url, size, motion) {
  const t = await open(browser, url, size, { reducedMotion: motion });
  const { page, tag, counts, screen, state, idle, check, tap, click, shot, tamper, answer, visit, settle } = t;

  await page.goto(url);
  await page.waitForSelector('#app[data-screen=title]');
  await shot('title');
  await click('[data-act=go][data-arg=credits]');
  await shot('credits');
  assert.match(await page.textContent('#app'), /Mapzen\/Tilezen Terrain Tiles on AWS Open Data and their source providers/);
  await click('[data-act=back]');
  await page.waitForSelector('#app[data-screen=title]');

  // Start to first summit attempt.
  counts.taps = 0;
  await click('[data-act=new-life]');
  await shot('birth');
  await click('[data-act=begin]');
  await shot('hub');
  assert(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight), `${tag} the hub fits one screen`);
  await click('.goal.reach');
  await shot('peak-sheet');
  await tap('[data-act=set-off]');
  const firstTaps = counts.taps;
  assert(firstTaps <= 5, `${firstTaps} taps to the first climb`);
  await idle();
  if (await screen() === 'climb') {
    await shot('climb');
    // A reload in the middle of a climb keeps the card.
    const card = await page.textContent('.cardtext');
    await page.reload();
    await page.waitForSelector('#app[data-screen=climb]');
    assert.strictEqual(await page.textContent('.cardtext'), card);
    await settle();
  }
  assert.strictEqual(await screen(), 'hub');
  await shot('outcome');

  // Every screen off the hub, and the back button.
  await click('[data-act=go][data-arg=peaks]');
  await shot('peaks');
  assert.match(await page.textContent('#count'), new RegExp(`^${mountains.length} of ${mountains.length}`));
  await page.selectOption('[data-filter=area]', 'uk');
  await check();
  assert.match(await page.textContent('#count'), new RegExp(`^${mountains.filter((m) => m.area === 'uk').length} of`));
  await click('[data-arg=affordable]');
  await page.selectOption('[data-filter=grade]', '6');
  await shot('peaks-empty');
  await click('[data-act=clear-filters]');
  await page.locator('[data-act=peak][data-arg=everest]').click();
  await shot('peak-sheet-everest');
  await page.goBack();
  await page.waitForSelector('#app[data-screen=peaks]');
  await page.goBack();
  await page.waitForSelector('#app[data-screen=hub]');
  await click('[data-act=go][data-arg=passport]');
  await shot('passport');
  await click('[data-act=back]');
  await click('[data-act=go][data-arg=life]');
  await shot('life-job');
  for (const tab of ['study', 'home', 'kit']) {
    await click(`[data-arg=${tab}][data-act=tab]`);
    await shot(`life-${tab}`);
  }
  await click('[data-act=back]');
  await click('[data-arg=train][data-act=lifestyle]');
  assert.strictEqual((await state()).lifestyle, 'train');

  // Saving up: the years go by and end at the mountain.
  await tamper("s.cash = 0; s.trips = 0; s.lastEventAge = 200; s.goal = null; ui.outcome = false");
  await visit('kilimanjaro');
  const from = (await state()).age;
  await tap('[data-act=save-up]');
  await shot('years', false);
  await idle();
  assert.strictEqual(await screen(), 'peak');
  assert((await state()).age > from);
  await shot('years-arrived');
  await page.goBack(); // to the list it was chosen from
  await page.goBack();
  await page.waitForSelector('#app[data-screen=hub]');

  // One expedition a year.
  await tamper('s.cash = 30000; s.trips = 1');
  await visit('scafell-pike');
  if (!(await state()).ticked.includes('scafell-pike')) assert.strictEqual((await page.textContent('.dock .primary')).trim(), 'Next year');
  await page.goBack();
  await page.goBack();
  await page.waitForSelector('#app[data-screen=hub]');

  // Silent sums are said out loud.
  await tamper('s.cash = 200000; s.goal = null; s.age = 55; s.lastEventAge = 200; s.rng = 12345');
  await tap('[data-act=a-year]');
  await idle();
  if (await screen() === 'hub') {
    assert.match(await page.textContent('.result'), /roofs, cars and relatives.*knees have started/);
    await shot('hub-notes');
  }

  // An event, reloaded before it is answered, then answered.
  await tamper(`s.phase = 'event'; s.goal = null; s.pendingEvent = { id: 't', text: 'A form has arrived.', choices: [{ label: 'Fill it in', result: 'It was the wrong form.', effects: {} }, { label: 'Ignore it', result: 'It returns.', effects: {} }] }; ui.wait = true`);
  await page.waitForSelector('#app[data-screen=passing]');
  await shot('event');
  await page.reload();
  await page.waitForSelector('#app[data-screen=passing] .card');
  await answer('[data-act=event] >> nth=0');
  await page.waitForSelector('#app[data-screen=hub]');
  assert.match(await page.textContent('.result'), /wrong form/);

  // A summit, made near certain, and the first stamp from that area.
  for (let i = 0; i < 8 && !(await state()).ticked.includes('table-mountain'); i++) {
    await tamper(`s.cash = 40000; s.trips = 0; s.unpaidUsed = 0; s.age = 25; s.kit = 4; s.fitness = 95; s.experience = 100; s.rng = ${i * 977}; ui.outcome = false`);
    await visit('table-mountain');
    await tap('[data-act=set-off]');
    await settle();
  }
  assert((await state()).ticked.includes('table-mountain'));
  assert.match(await page.textContent('.moment'), /First in Africa/);
  await shot('outcome-summit');

  // A whole life, then an heir, then somebody new. Animations have been seen by now.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await t.live();
  await shot('obituary');
  const dead = await state();
  await click('[data-act=heir]');
  await page.waitForSelector('#app[data-screen=birth]');
  const heir = await state();
  assert.strictEqual(heir.generation, 2);
  assert.deepStrictEqual(heir.ticked, dead.ticked);
  await shot('birth-heir');
  await click('[data-act=begin]');
  await tamper('s.age = 99; ui.outcome = false');
  await tap('[data-act=a-year]');
  await idle();
  await page.waitForSelector('#app[data-screen=obituary]');
  await click('[data-act=reborn]');
  await page.waitForSelector('#app[data-screen=birth]');
  assert.deepStrictEqual([(await state()).generation, (await state()).ticked.length], [1, 0]);

  // Back reaches the title, which can resume or ask before abandoning.
  await click('[data-act=begin]');
  await page.goBack();
  await page.waitForSelector('#app[data-screen=title]');
  await shot('title-continue');
  await click('[data-act=new-life]');
  await shot('confirm-abandon', false);
  await click('dialog button[value=no]');
  await click('[data-act=continue]');

  // Death on the mountain: find a seed that obliges.
  await tamper('s.cash = 100000; s.trips = 0; s.kit = 0; s.fitness = 1; s.experience = 0; ui.outcome = false');
  await visit('matterhorn');
  await tap('[data-act=set-off]');
  await idle();
  await tamper(`s.climb.pressedOn = true; s.climb.stage = s.climb.stages; s.climb.card.choices[0] = { label: 'Press on', result: 'You press on.', pressOn: true }`);
  const climbing = await page.evaluate((k) => localStorage.getItem(k), KEY);
  for (let seed = 1; seed < 80; seed++) {
    await page.evaluate(([k, raw, n]) => {
      const game = JSON.parse(raw);
      game.state.rng = n * 7919;
      localStorage.setItem(k, JSON.stringify(game));
    }, [KEY, climbing, seed]);
    await page.reload();
    await page.waitForSelector('#app[data-screen=climb]');
    await answer('[data-act=card] >> nth=0');
    if ((await state()).phase === 'dead') break;
  }
  assert.strictEqual((await state()).phase, 'dead', 'found a fatal seed');
  await idle();
  await shot('outcome-dead');
  await click('[data-act=close-outcome]');
  await shot('obituary-mountain');

  // Corrupt saves never stop the game loading, and version 1 is left alone.
  for (const junk of ['{not json', 'null', '{"state":{"version":2,"phase":"hub"}}', '{"state":{"version":1,"phase":"year"}}', '[1,2]']) {
    await page.evaluate(([k, v]) => { localStorage.setItem(k, v); localStorage.setItem('bucketlist.best.v2', v); history.replaceState(null, ''); }, [KEY, junk]);
    await page.reload();
    await page.waitForSelector('#app[data-screen=title]');
    await check();
    await click('[data-act=new-life]');
    await page.waitForSelector('#app[data-screen=birth]');
  }
  await page.evaluate((k) => { localStorage.clear(); localStorage.setItem('bucketlist.save.v1', '{"state":{"version":1}}'); history.replaceState(null, ''); }, KEY);
  await page.reload();
  await page.waitForSelector('#app[data-screen=title]');
  assert.strictEqual(await page.locator('[data-act=continue], #toast.on').count(), 0, 'a v1 save is ignored quietly');
  await click('[data-act=new-life]');
  assert.strictEqual(await page.evaluate(() => localStorage.getItem('bucketlist.save.v1')), '{"state":{"version":1}}');

  // Saved text is shown as text.
  await tamper(`s.name = '<img src=x onerror=alert(1)>'`);
  assert.strictEqual(await page.locator('h1 img').count(), 0);
  assert.match(await page.textContent('h1'), /<img/);

  await t.context.close();
  console.log(`${tag}: passed (${firstTaps} taps to the first climb)`);
}

// One life from birth to obituary, counting what it asks of a player.
async function wholeLife(browser, url) {
  const t = await open(browser, url, { width: 390, height: 844 }, { reducedMotion: 'reduce' });
  const { page, counts } = t;
  // Fixed seed, so the printed figures can be compared between runs.
  await page.addInitScript(() => { crypto.getRandomValues = (a) => { a[0] = 20261231; return a; }; });
  await page.goto(url);
  await page.waitForSelector('#app[data-screen=title]');
  await t.tap('[data-act=new-life]');
  await t.tap('[data-act=begin]');
  counts.human = PAUSE.birth;
  await t.live();
  const s = await t.state();
  // What the animations would add with motion on: the held breath, the walk between cards, the years.
  const animation = counts.climbs * 1.5 + counts.cards * 0.8 + counts.passes * 2;
  await t.context.close();
  console.log(`whole life: ${counts.taps} taps, ${counts.climbs} climbs, ${counts.events} events, ${s.ticked.length} ticks, died at ${s.death.age}; `
    + `about ${Math.round((counts.human + animation) / 60)} minutes (${Math.round(counts.human)} s reading and choosing, ${Math.round(animation)} s of animation)`);
}

const kicker = (page) => page.textContent('.title .kicker');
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
    site.overrides.set('src/ui/screen-home.js', source.replace('See the world while your knees last', label));
    site.overrides.set('data/mountains.json', JSON.stringify(mountains.slice(0, count)));
  };
  const load = async () => {
    await page.reload();
    await page.waitForSelector('#app[data-screen=title]');
    return [await kicker(page), Number((await page.textContent('.strap')).match(/(\d+) famous/)[1])];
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
