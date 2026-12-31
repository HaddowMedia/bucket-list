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
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const KEY = 'bucketlist.save.v1';

const server = http.createServer((req, res) => {
  let file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(root)) return res.writeHead(403).end();
  if (file.endsWith(path.sep)) file += 'index.html';
  fs.readFile(file, (err, body) => {
    if (err) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  });
});

async function play(browser, url, size) {
  const tag = `${size.width}x${size.height}`;
  const context = await browser.newContext({ viewport: size, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  const taken = new Set();

  const screen = () => page.getAttribute('#app', 'data-screen');
  const state = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k))?.state, KEY);
  const click = async (selector) => {
    await page.click(selector);
    await check();
  };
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
  async function shot(name, full = true) {
    if (taken.has(name)) return;
    taken.add(name);
    await page.waitForTimeout(900);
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
  async function answer(selector) {
    await page.waitForTimeout(320);
    await click(selector);
  }
  async function confirmIfAsked() {
    if (await page.locator('dialog[open]').count()) {
      await shot('confirm', false);
      await click('dialog button[value=yes]');
    }
  }
  // Gets through cards and interstitials until the year hub or an obituary.
  async function settle() {
    for (let i = 0; i < 20; i++) {
      const now = await screen();
      if (now === 'opening') {
        if (await page.locator('[data-act=event]').count()) {
          await shot('year-event');
          await answer('[data-act=event] >> nth=0');
        } else {
          await shot('year-opening');
          await click('[data-act=into-year]');
          await page.waitForSelector('#app[data-screen=year]');
        }
      } else if (now === 'climb') {
        await shot('climb-card');
        const safe = await page.locator('[data-act=card]:not(.turnback)').count();
        await answer(safe ? '[data-act=card]:not(.turnback) >> nth=0' : '[data-act=card] >> nth=0');
      } else if (now === 'outcome') {
        await shot(`outcome-${(await state()).lastClimb.outcome}`);
        await click('[data-act=close-outcome]');
        await page.waitForTimeout(100);
      } else return now;
    }
    throw new Error('stuck');
  }
  async function liveUntilDead() {
    for (let i = 0; i < 100; i++) {
      if (await settle() === 'obituary') return;
      await click('[data-act=end-year]');
      await confirmIfAsked();
      await page.waitForFunction(() => ['opening', 'obituary'].includes(document.querySelector('#app').dataset.screen));
    }
    throw new Error('immortal');
  }

  await page.goto(url);
  await page.waitForSelector('#app[data-screen=title]');
  await shot('title');
  await click('[data-act=go][data-arg=credits]');
  await shot('credits');
  assert.match(await page.textContent('#app'), /Mapzen\/Tilezen Terrain Tiles on AWS Open Data and their source providers/);
  await click('[data-act=back]');
  await page.waitForSelector('#app[data-screen=title]');
  await click('[data-act=new-life]');
  await shot('birth');
  await click('[data-act=start-life]');
  assert.strictEqual(await settle(), 'year');
  await shot('year');

  // The list, its filters and the back button.
  await click('[data-act=go][data-arg=peaks]');
  await shot('peaks');
  await page.selectOption('[data-filter=region]', 'snowdonia');
  await check();
  assert.match(await page.textContent('#count'), /^2 of /);
  await page.selectOption('[data-filter=grade]', '5');
  await shot('peaks-empty');
  await click('[data-act=clear-filters]');
  await click('[data-arg=unticked]');
  await click('[data-arg=affordable]');
  await click('[data-arg=affordable]');
  await page.selectOption('[data-filter=sort]', 'height');
  assert.match(await page.locator('.row b').first().textContent(), /Ben Nevis/);
  await page.locator('[data-act=peak][data-arg=ben-nevis]').click();
  await shot('peak-sheet');
  await click('[data-arg="season:winter"]');
  await click('[data-arg="route:safe"]');
  await click('[data-arg="guide:true"]');
  assert.match(await page.textContent('#quote'), /guide £/);
  await shot('peak-sheet-winter');
  await page.goBack();
  await page.waitForSelector('#app[data-screen=peaks]');
  await page.goBack();
  await page.waitForSelector('#app[data-screen=year]');

  // Life admin.
  await click('[data-act=go][data-arg=life]');
  await shot('admin-job');
  for (const tab of ['study', 'home', 'kit']) {
    await click(`[data-arg=${tab}][data-act=tab]`);
    await shot(`admin-${tab}`);
  }
  await click('[data-act=back]');
  await page.waitForSelector('#app[data-screen=year]');
  const before = await state();
  await click('[data-act=train]');
  assert.strictEqual((await state()).weeks, before.weeks - 1);
  await click('[data-act=overtime]');
  assert((await state()).cash > before.cash);

  // A blocked sheet, then a reload in the middle of a climb.
  await tamper('s.cash = 50000; s.weeks = 8; s.kit = 1; s.fitness = 80; s.experience = 0');
  await click('[data-act=go][data-arg=peaks]');
  await page.locator('[data-act=peak][data-arg=inaccessible-pinnacle]').click();
  await click('[data-arg="guide:false"]');
  assert.match(await page.textContent('#blockers'), /need a guide/);
  assert(await page.locator('[data-act=set-off]').isDisabled());
  await shot('peak-sheet-blocked');
  await click('[data-arg="guide:true"]');
  await click('[data-act=set-off]');
  assert.strictEqual(await screen(), 'climb');
  const card = await page.textContent('.cardtext');
  await page.reload();
  await page.waitForSelector('#app[data-screen=climb]');
  assert.strictEqual(await page.textContent('.cardtext'), card, 'reload kept the card');
  assert.strictEqual(await settle(), 'year');

  // A summit, for certain enough: easiest peak at top form, retried across seeds.
  for (let i = 0; i < 6 && !(await state()).ticked.includes('pen-y-fan'); i++) {
    await tamper(`s.cash = 50000; s.weeks = 8; s.kit = 4; s.fitness = 90; s.experience = 90; s.rng = ${i * 977}`);
    await click('[data-act=go][data-arg=peaks]');
    await page.locator('[data-act=peak][data-arg=pen-y-fan]').click();
    await click('[data-act=set-off]');
    await settle();
  }
  assert((await state()).ticked.includes('pen-y-fan'));
  await click('[data-act=go][data-arg=peaks]');
  await shot('peaks-ticked');
  await page.locator('[data-act=peak][data-arg=pen-y-fan]').click();
  await shot('peak-sheet-ticked');
  await page.goBack();
  await page.goBack();
  await page.waitForSelector('#app[data-screen=year]');

  // Old age, then an heir.
  await liveUntilDead();
  await shot('obituary');
  const dead = await state();
  await click('[data-act=heir]');
  await page.waitForSelector('#app[data-screen=birth]');
  const heir = await state();
  assert.strictEqual(heir.generation, 2);
  assert.deepStrictEqual(heir.ticked, dead.ticked);
  await shot('birth-heir');
  await click('[data-act=start-life]');
  await settle();
  await tamper('s.age = 99');
  await liveUntilDead();
  await shot('obituary-family');
  await click('[data-act=reborn]');
  await page.waitForSelector('#app[data-screen=birth]');
  const fresh = await state();
  assert.deepStrictEqual([fresh.generation, fresh.ticked.length], [1, 0]);

  // Back from the game reaches the title, which can resume or ask before abandoning.
  await page.goBack();
  await page.waitForSelector('#app[data-screen=title]');
  await shot('title-continue');
  await click('[data-act=new-life]');
  await shot('confirm-abandon', false);
  await click('dialog button[value=no]');

  // Death on the mountain: find a seed that obliges.
  await click('[data-act=continue]');
  await click('[data-act=start-life]');
  await settle();
  await tamper(`s.cash = 50000; s.weeks = 8; s.kit = 0; s.fitness = 1; s.experience = 0`);
  await click('[data-act=go][data-arg=peaks]');
  await page.locator('[data-act=peak][data-arg=ben-nevis]').click();
  await click('[data-arg="season:winter"]');
  await click('[data-act=set-off]');
  await tamper(`s.climb.pressedOn = true; s.climb.cardsLeft = 0; s.climb.card.choices[0] = { label: 'Press on', result: 'You press on.', pressOn: true }; window.x = 0`);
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
  await shot('outcome-dead');
  await click('[data-act=close-outcome]');
  await shot('obituary-mountain');

  // Corrupt saves never stop the game loading.
  for (const junk of ['{not json', 'null', '{"state":{"version":1,"phase":"year"}}', '{"state":{"version":99}}', '[1,2]']) {
    await page.evaluate(([k, v]) => { localStorage.setItem(k, v); localStorage.setItem('bucketlist.best.v1', v); history.replaceState(null, ''); }, [KEY, junk]);
    await page.reload();
    await page.waitForSelector('#app[data-screen=title]');
    await check();
    await click('[data-act=new-life]');
    await page.waitForSelector('#app[data-screen=birth]');
  }

  // Saved text is shown as text.
  await tamper(`s.name = '<img src=x onerror=alert(1)>'`);
  assert.strictEqual(await page.locator('h1 img').count(), 0);
  assert.match(await page.textContent('h1'), /<img/);

  await context.close();
  console.log(`${tag}: passed`);
}

(async () => {
  fs.mkdirSync(shots, { recursive: true });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${server.address().port}/${encodeURIComponent(path.basename(repo))}/`;
  const browser = await chromium.launch();
  try {
    for (const size of [{ width: 390, height: 844 }, { width: 360, height: 640 }]) await play(browser, url, size);
    console.log(`Screenshots: ${shots}`);
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
