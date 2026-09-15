/**
 * Ile realnie trwa doczyszczenie jednej ćwiartki.
 *
 * Zgłoszenie: „mycie i obracanie stron dzieje się za szybko". Zanim ruszę
 * progi, muszę wiedzieć, ile sekund zajmuje zejście z zabrudzeniem do
 * kolejnych wartości — inaczej dobieranie liczb jest zgadywaniem.
 *
 * Skrypt szoruje jedną ćwiartkę bez przerwy i wypisuje, po ilu sekundach
 * zabrudzenie spada poniżej kolejnych progów.
 *
 * Uruchomienie: node scripts/diag-tempo.mjs
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = normalize(join(fileURLToPath(new URL('.', import.meta.url)), '..', 'dist-single'));
const PORT = 4180;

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

// Zamrażamy widok i ćwiartkę: mierzymy samą prędkość czyszczenia, bez
// wpływu automatycznych przełączeń.
const geometry = await page.evaluate(() => {
  const session = window.__wiewiorkaJulia.session;
  session.sim.activeSurface = 'outer';
  const quadrant = session.currentQuadrant;
  return { quadrant, soil: session.sim.quadrantSoil(quadrant) };
});

console.log(`Ćwiartka ${geometry.quadrant}, zabrudzenie startowe ${geometry.soil.toFixed(3)}`);

// Prostokąt ćwiartki liczony z pozycji jej zębów.
const area = await page.evaluate((quadrant) => {
  const app = window.__wiewiorkaJulia;
  const teeth = app.session.sim.quadrantBounds(quadrant);
  return teeth;
}, geometry.quadrant);
console.log(`Pole ćwiartki: x ${area.x.toFixed(0)}, y ${area.y.toFixed(0)}, ${area.width.toFixed(0)}x${area.height.toFixed(0)}`);

// Pole ćwiartki bierzemy z gry, a nie z oka — poprzednia wersja tego skryptu
// szorowała po drugiej stronie ekranu, bo „prawa strona pacjenta" to lewa
// strona obrazu, i wynik był bezwartościowy.
const thresholds = [0.2, 0.15, 0.1, 0.07, 0.05, 0.03];
const reached = new Map();

const started = Date.now();
let i = 0;

await page.mouse.move(px(area.x), py(area.y));
await page.mouse.down();
while (Date.now() - started < 60_000 && reached.size < thresholds.length) {
  i += 1;
  const angle = i * 0.5;
  // Wolne, systematyczne kółka po zębach ćwiartki — tak myje uważne dziecko.
  const cx = area.x + ((i * 6) % area.width);
  const cy = area.y + Math.sin(i * 0.18) * (area.height / 2);
  await page.mouse.move(px(cx + Math.cos(angle) * 18), py(cy + Math.sin(angle) * 18));
  await page.waitForTimeout(16);

  if (i % 12 !== 0) continue;
  const soil = await page.evaluate(() => {
    const session = window.__wiewiorkaJulia.session;
    session.sim.activeSurface = 'outer';
    return session.sim.quadrantSoil(session.currentQuadrant);
  });
  const seconds = (Date.now() - started) / 1000;
  for (const threshold of thresholds) {
    if (!reached.has(threshold) && soil <= threshold) reached.set(threshold, seconds);
  }
}
await page.mouse.up();

console.log('\nCzas dojścia do progu (sekundy szorowania jednej strony ćwiartki):');
for (const threshold of thresholds) {
  const seconds = reached.get(threshold);
  console.log(`  <= ${threshold.toFixed(2)}  ->  ${seconds ? `${seconds.toFixed(1)} s` : 'nie osiągnięto w 60 s'}`);
}

await browser.close();
server.close();
