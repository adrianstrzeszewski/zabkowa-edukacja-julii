/**
 * Zrzuty ekranu wszystkich etapów rundy — do przeglądu wizualnego
 * i do rozmowy z fundacją bez konieczności uruchamiania gry.
 *
 * Uruchomienie: node scripts/capture-phases.mjs
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = normalize(join(fileURLToPath(new URL('.', import.meta.url)), '..', 'dist'));
const OUT = process.env.SHOTS_DIR ?? '/home/claude/shots';
const PORT = 4174;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

const server = createServer(async (req, res) => {
  try {
    const url = (req.url ?? '/').split('?')[0];
    const path = join(ROOT, url === '/' ? 'index.html' : url);
    const body = await readFile(path);
    // Typ MIME wyznaczamy ze ŚCIEŻKI, nie z URL-a: dla "/" rozszerzenie
    // jest puste, a przeglądarka odrzuca dokument podany jako strumień bajtów.
    res.writeHead(200, { 'Content-Type': `${MIME[extname(path)] ?? 'application/octet-stream'}; charset=utf-8` });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(PORT, resolve));

const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium_headless_shell-1194/chrome-linux/headless_shell',
});
const page = await browser.newPage({
  viewport: { width: 1280, height: 720 },
  deviceScaleFactor: 1.5,
});
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(500);

const geometry = await page.evaluate(() => {
  const vp = window.__wiewiorkaJulia.renderer.viewport;
  return { scale: vp.scale, offsetX: vp.offsetX, offsetY: vp.offsetY };
});
const px = (x) => geometry.offsetX + x * geometry.scale;
const py = (y) => geometry.offsetY + y * geometry.scale;

const shot = async (name) => {
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${OUT}/phase-${name}.png` });
};

await shot('01-menu');

await page.mouse.click(px(640), py(346));
await page.waitForTimeout(300);
await shot('02-pasta');

// Nakładanie pasty
await page.mouse.move(px(1061), py(500));
await page.mouse.down();
await page.waitForTimeout(1000);
await page.mouse.up();
await page.waitForTimeout(300);

// Szczotkowanie kółkami po zewnętrznej stronie
await page.evaluate(() => {
  window.__wiewiorkaJulia.session.sim.activeSurface = 'outer';
});
await page.mouse.move(px(420), py(300));
await page.mouse.down();
for (let i = 0; i < 120; i += 1) {
  const angle = i * 0.5;
  const cx = 380 + ((i * 6) % 520);
  const cy = i % 2 === 0 ? 300 : 450;
  await page.mouse.move(px(cx + Math.cos(angle) * 22), py(cy + Math.sin(angle) * 22));
}
await page.mouse.up();
await shot('03-szczotkowanie');

// Widok od strony języka
await page.evaluate(() => {
  window.__wiewiorkaJulia.session.selectSurface('inner');
});
await page.waitForTimeout(700);
await shot('03b-od-srodka');

// Wywoływacz płytki
await page.evaluate(() => {
  const session = window.__wiewiorkaJulia.session;
  while (session.phase !== 'disclose') session.skip();
});
await shot('04-wywolywacz');

await page.evaluate(() => window.__wiewiorkaJulia.session.skip());
await shot('05-nitkowanie');

await page.evaluate(() => window.__wiewiorkaJulia.session.skip());
await shot('06-jezyk');

await page.evaluate(() => window.__wiewiorkaJulia.session.skip());
await page.mouse.move(px(700), py(250));
await page.mouse.down();
await page.waitForTimeout(1400);
await shot('07-plukanie');
await page.mouse.up();

await page.evaluate(() => window.__wiewiorkaJulia.session.skip());
await page.waitForTimeout(600);
await shot('08-wynik');

await browser.close();
server.close();
console.log(`Zrzuty zapisane w ${OUT}`);
