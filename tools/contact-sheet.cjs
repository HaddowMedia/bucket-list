// Contact sheets of 20 named posters per PNG, for checking by eye. Needs Playwright (dev machines only).
// Usage: node tools/contact-sheet.cjs <outDir> [--data file.json] [--images dir] [id ...]
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(name);
  return i < 0 ? fallback : path.resolve(args.splice(i, 2)[1]);
};
const dataFile = option('--data', path.join(root, 'data', 'mountains.json'));
const imageDir = option('--images', path.join(root, 'assets', 'peaks'));
const [outDir, ...ids] = args;
if (!outDir) { console.error('usage: node tools/contact-sheet.cjs <outDir> [--data file] [--images dir] [id ...]'); process.exit(1); }

const escape = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const peaks = JSON.parse(fs.readFileSync(dataFile, 'utf8')).filter(p => !ids.length || ids.includes(p.id));

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1630, height: 100 } });
  for (let i = 0; i * 20 < peaks.length; i++) {
    const cards = peaks.slice(i * 20, i * 20 + 20).map(p => {
      const file = path.join(imageDir, `${p.id}.svg`);
      const img = fs.existsSync(file) ? `<img width=400 height=300 src="data:image/svg+xml;base64,${fs.readFileSync(file).toString('base64')}">` : '<div style="width:400px;height:300px">missing</div>';
      return `<div>${img}<div>${escape(p.name)}</div></div>`;
    });
    await page.setContent(`<body style="margin:0;padding:6px;background:#f3ead7;font:16px sans-serif;display:flex;flex-wrap:wrap;gap:6px">${cards.join('')}</body>`);
    const out = path.join(outDir, `sheet-${String(i + 1).padStart(2, '0')}.png`);
    await page.screenshot({ path: out, fullPage: true });
    console.log(out);
  }
  await browser.close();
})();
