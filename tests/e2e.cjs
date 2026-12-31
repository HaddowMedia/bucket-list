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
const KEY = 'bucketlist.save.v3';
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
const PAUSE = { birth: 8, hub: 4, peak: 3, event: 4, barrier: 4, summit: 3, obituary: 20 };
const byGrade = (grade, n) => mountains.filter((m) => m.grade === grade).slice(0, n).map((m) => m.id);

async function open(browser, url, size, options = {}) {
  // Offline play has its own tests; without it, reloads here stay quick and predictable.
  const context = await browser.newContext({ ...phone(size), serviceWorkers: 'block', ...options });
  const page = await context.newPage();
  const errors = watch(page);
  const tag = `${size.width}x${size.height}`;
  const taken = new Set();
  const counts = { taps: 0, climbs: 0, events: 0, barriers: 0, jobs: 0, human: 0 };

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
  async function shot(name, full = false) {
    if (taken.has(name)) return;
    taken.add(name);
    await page.waitForTimeout(600);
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
    }, [KEY, `delete ui.summit; delete ui.birth; s.phase = 'hub'; s.trip = s.barrier = s.pendingEvent = s.summit = null; s.deathAge = 100; ${change}`]);
    await page.reload();
    await page.waitForSelector('#app[data-screen]');
  }
  // Cards ignore taps in their first moments, so that a double tap cannot answer two.
  async function answer(selector) {
    await page.waitForTimeout(320);
    await click(selector);
  }
  // From the hub, opens a mountain by way of the full list.
  async function visit(id) {
    await click('[data-act=go][data-arg=peaks]');
    await page.locator(`[data-act=peak][data-arg=${id}]`).click();
    await page.waitForSelector('#app[data-screen=peak]');
  }
  // Answers whatever turns up until the hub or an obituary.
  async function settle() {
    for (let i = 0; i < 40; i++) {
      await idle();
      const now = await screen();
      if (now === 'passing') await answer('[data-act=event] >> nth=0');
      else if (now === 'climb') await answer('[data-act=barrier]:not([disabled]) >> nth=0');
      else return now;
    }
    throw new Error('stuck');
  }

  // Plays on until death, as an ordinary player might: the near goal, sometimes the bigger one, and one better job.
  async function live() {
    let turn = 0;
    for (let i = 0; i < 600; i++) {
      await idle();
      const now = await screen();
      if (now === 'obituary') { counts.human += PAUSE.obituary; return; }
      if (now === 'hub') {
        const s = await state();
        counts.human += PAUSE.hub + (await page.locator('.summit').count() ? PAUSE.summit : 0);
        turn += 1;
        if (turn === 3) {
          await tap('[data-act=go][data-arg=work]');
          const better = page.locator('.job:not([disabled])').first();
          if (await better.count()) { await better.click(); counts.taps += 1; counts.jobs += 1; }
          await idle();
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
          await tap('[data-act=set-off]');
          counts.climbs += 1;
          assert(s);
        }
      } else if (now === 'peak') {
        counts.human += PAUSE.peak;
        counts.climbs += 1;
        await tap('[data-act=set-off]');
      } else if (now === 'passing') {
        counts.events += 1;
        counts.human += PAUSE.event;
        await answer('[data-act=event] >> nth=0');
      } else if (now === 'climb') {
        counts.barriers += 1;
        counts.human += PAUSE.barrier;
        await answer('[data-act=barrier]:not([disabled]) >> nth=0');
      }
      if (i % 6 === 0) await check();
    }
    throw new Error('immortal');
  }

  return { context, page, tag, counts, errors, screen, state, idle, check, tap, click, shot, tamper, answer, visit, settle, live };
}

// One viewport has motion on, so the animations are exercised; the other has it off.
async function play(browser, url, size, reducedMotion) {
  const t = await open(browser, url, size, { reducedMotion });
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
  assert.strictEqual(await page.locator('.hubhead > *').count(), 3);
  assert.strictEqual(await page.locator('.goal').count(), 3);
  await click('.goal.reach');
  await shot('mountain');
  await tap('[data-act=set-off]');
  const firstTaps = counts.taps;
  assert(firstTaps <= 5, `${firstTaps} taps to the first summit`);
  await shot('years');
  assert.strictEqual(await settle(), 'hub');
  assert.strictEqual((await state()).ticked.length, 1);
  await shot('summit');
  await page.reload();
  await page.waitForSelector('.summit');

  // The list, the passport and the back button.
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

  // Gear: one line, only on a mountain that needs it, and in the price.
  await tamper(`s.cash = 100000; s.gear = false; s.ticked = ${JSON.stringify(byGrade(3, 2))}`);
  await visit('mont-blanc');
  const blanc = mountains.find((m) => m.id === 'mont-blanc');
  assert.match(await page.textContent('[data-act=set-off]'), new RegExp((blanc.price + 1500).toLocaleString('en-GB')));
  assert.match(await page.textContent('.dock .fine'), /gear, £1,500/);
  await shot('gear');

  // A barrier, reloaded before it is answered, then paid.
  await tamper(`s.cash = 100000; s.age = 25; s.seen = []; s.lastEventAge = 90; s.ticked = ${JSON.stringify(byGrade(2, 2))}`);
  await visit('kilimanjaro');
  await tap('[data-act=set-off]');
  await idle();
  assert.strictEqual(await screen(), 'climb');
  const story = await page.textContent('.cardtext');
  await page.reload();
  await page.waitForSelector('#app[data-screen=climb] .card');
  assert.strictEqual(await page.textContent('.cardtext'), story);
  assert.strictEqual(await page.locator('[data-act=barrier]').count(), 2);
  assert.match(await page.textContent('[data-arg=pay]'), /Pay £[\d,]+/);
  assert.match(await page.textContent('[data-arg=wait]'), /Lose a year/);
  await shot('barrier');
  await answer('[data-arg=pay]');
  await idle();
  await shot('summit-first-in-africa');
  assert.match(await page.textContent('.moment'), /First in Africa/);

  // Or waited out, which costs a year.
  await tamper(`s.cash = 100000; s.age = 25; s.lastEventAge = 90; s.ticked = ${JSON.stringify(byGrade(2, 2))}`);
  await visit('kilimanjaro');
  await tap('[data-act=set-off]');
  await idle();
  const age = (await state()).age;
  await answer('[data-arg=wait]');
  await shot('walk-up');
  await idle();
  assert.strictEqual((await state()).age, age + 1);

  // An event in the years, reloaded, answered; the years carry on to the top by themselves.
  await tamper(`s.cash = 9000; s.phase = 'event'; s.trip = { kind: 'climb', peakId: 'ben-nevis', from: s.age }; s.pendingEvent = { id: 't', text: 'Your landlord has increased the rent to reflect the new damp.', choices: [{ label: 'Pay it', result: 'The damp is included.', cash: -400 }] }`);
  await page.waitForSelector('#app[data-screen=passing] .card');
  await shot('event');
  await page.reload();
  await page.waitForSelector('#app[data-screen=passing] .card');
  await answer('[data-act=event] >> nth=0');
  assert.strictEqual(await settle(), 'hub');
  assert((await state()).ticked.includes('ben-nevis'));

  // Work: one tap takes a job; training runs its years at once.
  await tamper('s.cash = 100000; s.age = 20; s.lastEventAge = 90');
  await click('[data-act=go][data-arg=work]');
  await shot('work', true);
  const before = (await state()).career;
  await click('.job:not([disabled]):has(em:text-is("Now")) >> nth=0');
  assert.notStrictEqual((await state()).career, before);
  assert.strictEqual(await screen(), 'work');
  await tap('.job:not([disabled]):has-text("years,") >> nth=0');
  assert.strictEqual(await settle(), 'hub');
  assert.match(await page.textContent('.result'), /You are now a/);

  // Too late, said plainly; and when nothing at all is open, a year can be waited.
  await tamper(`s.age = 80; s.lastEventAge = 90; s.ticked = ${JSON.stringify(mountains.filter((m) => m.grade < 3).map((m) => m.id))}`);
  await visit('everest');
  assert.match(await page.textContent('.closed'), /^Too late/);
  await page.goBack();
  await page.goBack();
  await page.waitForSelector('#app[data-screen=hub]');
  await shot('nothing-open');
  await click('[data-act=rest]');
  await idle();
  assert.strictEqual((await state()).age, 81);

  // Death, an heir, then somebody new.
  await tamper('s.deathAge = 82');
  await click('[data-act=rest]');
  await idle();
  await page.waitForSelector('#app[data-screen=obituary]');
  await shot('obituary', true);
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
  for (const junk of ['{not json', 'null', '{"state":{"version":3,"phase":"hub"}}', '{"state":{"version":2,"phase":"hub"}}', '[1,2]']) {
    await page.evaluate(([k, v]) => { localStorage.setItem(k, v); localStorage.setItem('bucketlist.best.v3', v); history.replaceState(null, ''); }, [KEY, junk]);
    await page.reload();
    await page.waitForSelector('#app[data-screen=title]');
    await check();
    await click('[data-act=new-life]');
    await page.waitForSelector('#app[data-screen=birth]');
  }
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('bucketlist.save.v2', '{"state":{"version":2}}'); history.replaceState(null, ''); });
  await page.reload();
  await page.waitForSelector('#app[data-screen=title]');
  assert.strictEqual(await page.locator('[data-act=continue], #toast.on').count(), 0, 'an old save is ignored quietly');
  await click('[data-act=new-life]');
  assert.strictEqual(await page.evaluate(() => localStorage.getItem('bucketlist.save.v2')), '{"state":{"version":2}}');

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
    // With motion on, each climb adds about a second of years and a second and a half of walking.
    const minutes = (counts.human + counts.climbs * 2.5) / 60;
    return `  ${counts.taps} taps, ${s.ticked.length} ticks, died at ${s.death.age}; ${counts.events} events, ${counts.barriers} barriers, about ${Math.round(minutes)} minutes`;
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
