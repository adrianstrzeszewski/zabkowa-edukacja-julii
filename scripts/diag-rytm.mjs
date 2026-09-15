/**
 * Rytm etapu mycia: co ile sekund obraca się buzia i zmienia ćwiartka.
 *
 * Zgłoszenie brzmiało: „mycie i obracanie stron dzieje się za szybko".
 * Odpowiedzi nie da się zgadnąć — trzeba zagrać SKUTECZNIE, czyli szorować
 * dokładnie tam, gdzie jest brud (skrypt bierze pole ćwiartki z gry), i
 * zmierzyć, ile trwa każda strona i każda ćwiartka.
 *
 * Uruchomienie: node scripts/diag-rytm.mjs
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = normalize(join(fileURLToPath(new URL('.', import.meta.url)), '..', 'dist-single'));
const PORT = 4181;

const server = createServer(async (req, res) => {
  try {
    const url = (req.url ?? '/').split('?')[0];
    const path = join(ROOT, url === '/' ? 'index.html' : url);
    const body = await readFile(path);
    res.writeHead(200, {
      'Content-Type': extname(path) === '.html' ? 'text/html; charset=utf-8' : 'application/octet-stream',
    });
    res.end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
});
await new Promise((resolve) => server.listen(PORT, resolve));

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium_headless_shell-1194/chrome-linux/headless_shell',
  args: ['--use-gl=swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(300);

await page.evaluate(() => {
  window.__marks = [];
  const app = window.__wiewiorkaJulia;
  app.session.events.on('surface:changed', ({ surface }) => {
    window.__marks.push({ what: `strona: ${surface}`, at: performance.now() });
  });
  app.session.events.on('phase:changed', ({ phase }) => {
    window.__marks.push({ what: `ETAP: ${phase}`, at: performance.now() });
  });
});

const toScreen = await page.evaluate(() => {
  const vp = window.__wiewiorkaJulia.renderer.viewport;
  return { scale: vp.scale, offsetX: vp.offsetX, offsetY: vp.offsetY };
});
const px = (x) => toScreen.offsetX + x * toScreen.scale;
const py = (y) => toScreen.offsetY + y * toScreen.scale;

await page.mouse.click(px(640), py(346));
await page.waitForTimeout(300);
await page.mouse.move(px(1061), py(500));
await page.mouse.down();
await page.waitForTimeout(1500);
await page.mouse.up();

const start = await page.evaluate(() => performance.now());
let i = 0;
await page.mouse.down();

// Szorujemy zawsze w bieżącej ćwiartce — jak dziecko, które słucha Julii.
while (i < 20000) {
  i += 1;
  const state = await page.evaluate(() => {
    const session = window.__wiewiorkaJulia.session;
    if (session.phase !== 'brush') return null;
    const quadrant = session.currentQuadrant;
    return quadrant ? { box: session.sim.quadrantBounds(quadrant) } : null;
  });
  if (!state) break;

  const { box } = state;
  const angle = i * 0.5;
  const cx = box.x + ((i * 7) % box.width);
  const cy = box.y + Math.sin(i * 0.2) * (box.height / 2.4);
  await page.mouse.move(px(cx + Math.cos(angle) * 16), py(cy + Math.sin(angle) * 16));
  await page.waitForTimeout(16);
}
await page.mouse.up();

const marks = await page.evaluate(() => window.__marks);
console.log('Rytm etapu mycia (skuteczne szorowanie w bieżącej ćwiartce):\n');
let previous = start;
for (const mark of marks) {
  const delta = (mark.at - previous) / 1000;
  previous = mark.at;
  console.log(`  +${delta.toFixed(1).padStart(5)} s   ${mark.what}`);
}
console.log(`\nŁącznie do końca mycia: ${((previous - start) / 1000).toFixed(1)} s`);

await browser.close();
server.close();
