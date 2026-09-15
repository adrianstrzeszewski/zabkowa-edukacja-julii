/**
 * Audyt przebiegu rundy: co Julia mówi, kiedy, i czy ma do tego nagranie.
 *
 * Pytanie, na które odpowiada ten skrypt, brzmi: „skąd dziecko, które nie
 * czyta, ma wiedzieć, co się właśnie zmieniło?". Każda zmiana zadania musi
 * mieć kwestię, a każda kwestia — nagranie. Skrypt przechodzi przez wszystkie
 * etapy i wypisuje kwestie w kolejności, oznaczając te bez pliku MP3.
 *
 * Uruchomienie: node scripts/audit-przebieg.mjs
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = normalize(join(fileURLToPath(new URL('.', import.meta.url)), '..', 'dist-single'));
const PORT = 4178;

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
page.on('pageerror', (error) => console.log(`  [wyjątek] ${String(error).slice(0, 200)}`));

await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(300);

await page.evaluate(() => {
  const app = window.__wiewiorkaJulia;
  window.__lines = [];
  app.session.events.on('julia:say', ({ key }) => {
    window.__lines.push({ key, phase: app.session.phase, recorded: app.narrator.hasRecording(key) });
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

// Pasta, potem mycie przyspieszone przez podkręcenie zegara etapu.
await page.mouse.move(px(1061), py(500));
await page.mouse.down();
await page.waitForTimeout(1500);
await page.mouse.up();

// Przewijamy fazę mycia skokami czasu, żeby wywołać wszystkie zapowiedzi
// ćwiartek i przełączenia stron bez czekania pełnych dwóch minut.
await page.evaluate(async () => {
  const session = window.__wiewiorkaJulia.session;
  for (let i = 0; i < 130; i += 1) {
    session.update(1);
    await new Promise((resolve) => setTimeout(resolve, 4));
  }
});

// Reszta rytuału.
await page.evaluate(() => {
  const session = window.__wiewiorkaJulia.session;
  while (session.phase !== 'result') session.skip();
});
await page.waitForTimeout(200);

const lines = await page.evaluate(() => window.__lines);

console.log('Kolejność kwestii w rundzie:\n');
let previousPhase = null;
for (const line of lines) {
  if (line.phase !== previousPhase) {
    console.log(`  [etap: ${line.phase}]`);
    previousPhase = line.phase;
  }
  console.log(`    ${line.recorded ? '  ' : 'BRAK NAGRANIA'}  ${line.key}`);
}

const missing = [...new Set(lines.filter((line) => !line.recorded).map((line) => line.key))];
console.log(`\nKwestie bez nagrania: ${missing.length ? missing.join(', ') : 'brak'}`);

const all = await page.evaluate(() => Object.keys(window.__JULIA_VOICE__ ?? {}));
const used = new Set(lines.map((line) => line.key));
const unused = all.filter((key) => !used.has(key));
console.log(`Nagrania nieużyte w tej rundzie: ${unused.length ? unused.join(', ') : 'brak'}`);

await browser.close();
server.close();
