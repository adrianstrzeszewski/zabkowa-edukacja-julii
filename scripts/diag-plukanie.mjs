/**
 * Zakończenie płukania: długość, cisza po nim i moment wyciszenia wody.
 *
 * Trzy rzeczy naraz, bo są ze sobą splecione:
 *  1. samo płukanie ma trwać 3–5 sekund,
 *  2. po nim ma zapaść 2–3 sekundy ciszy, bez dymka i bez głosu,
 *  3. szum wody ma zamilknąć od razu, a nie ciągnąć się na ekran wyniku.
 *
 * Uruchomienie: node scripts/diag-plukanie.mjs
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = normalize(join(fileURLToPath(new URL('.', import.meta.url)), '..', 'dist-single'));
const PORT = 4182;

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
const results = [];
const check = (ok, message) => results.push(`${ok ? 'ok   ' : 'FAIL '} ${message}`);

await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(300);

await page.evaluate(() => {
  const app = window.__wiewiorkaJulia;
  window.__log = [];
  const water = app.audio.setWaterFlow.bind(app.audio);
  app.audio.setWaterFlow = (active) => {
    const last = window.__log.filter((e) => e.what.startsWith('woda')).slice(-1)[0];
    const label = active ? 'woda: leci' : 'woda: cisza';
    if (!last || last.what !== label) window.__log.push({ what: label, at: performance.now() });
    return water(active);
  };
  app.session.events.on('julia:say', ({ key }) => {
    window.__log.push({ what: `kwestia: ${key}`, at: performance.now() });
  });
  app.session.events.on('phase:changed', ({ phase }) => {
    window.__log.push({ what: `ETAP: ${phase}`, at: performance.now() });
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

// Prosto do płukania.
await page.evaluate(() => {
  const session = window.__wiewiorkaJulia.session;
  while (session.phase !== 'rinse') session.skip();
});
await page.waitForTimeout(300);

const pourStart = await page.evaluate(() => performance.now());
await page.mouse.move(px(640), py(400));
await page.mouse.down();

// Trzymamy szklankę do końca etapu, a potem jeszcze chwilę — sprawdzamy,
// czy trzymanie przycisku nie podtrzymuje szumu wody po zakończeniu.
for (let i = 0; i < 120; i += 1) {
  await page.waitForTimeout(100);
  const phase = await page.evaluate(() => window.__wiewiorkaJulia.session.phase);
  if (phase === 'result') break;
}
await page.waitForTimeout(1500);
await page.mouse.up();

const log = await page.evaluate(() => window.__log);
console.log('Przebieg końcówki płukania:\n');
for (const entry of log) {
  console.log(`  ${((entry.at - pourStart) / 1000).toFixed(2).padStart(6)} s   ${entry.what}`);
}

const at = (predicate) => log.find(predicate)?.at ?? null;
const waterOff = at((e) => e.what === 'woda: cisza' && e.at > pourStart + 500);
const done = at((e) => e.what === 'kwestia: julia.rinseDone');
const result = at((e) => e.what === 'ETAP: result');
const rinseSeconds = waterOff ? (waterOff - pourStart) / 1000 : null;

check(
  rinseSeconds !== null && rinseSeconds <= 5.5,
  `samo płukanie: ${rinseSeconds === null ? 'nie wykryto' : `${rinseSeconds.toFixed(1)} s`} (ma być 3–5 s)`,
);
check(
  done !== null && waterOff !== null && (done - waterOff) / 1000 >= 2,
  `cisza przed kwestią końcową: ${done && waterOff ? `${((done - waterOff) / 1000).toFixed(1)} s` : 'brak'} (ma być 2–3 s)`,
);
check(
  result !== null && waterOff !== null && result > waterOff,
  'woda milknie PRZED wejściem na ekran wyniku',
);
const waterAfterResult = log.some((e) => e.what === 'woda: leci' && result !== null && e.at > result);
check(!waterAfterResult, 'szum wody nie wraca na ekranie wyniku');

await browser.close();
server.close();

console.log(`\n${results.join('\n')}`);
process.exit(results.some((line) => line.startsWith('FAIL')) ? 1 : 0);
