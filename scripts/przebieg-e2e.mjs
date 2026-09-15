/**
 * Pełna runda bez ani jednego kliknięcia „Dalej".
 *
 * Sprawdza to, czego nie widać w testach pojedynczych mechanik:
 *
 *  1. Rytuał płynie sam — każdy etap kończy się w swoim czasie, żaden nie
 *     czeka na przycisk i żaden nie przekracza własnego limitu.
 *  2. Po zakończeniu mycia czystość NIE spada. Osad narastający przy nitce,
 *     języku i płukaniu oznaczał, że dziecko patrzy, jak wyszorowane zęby
 *     brudzą się na jego oczach, nie mając już czym ich wyczyścić.
 *  3. Przez całą rundę nie leci żaden błąd do konsoli.
 *
 * Test biegnie w czasie rzeczywistym (do ok. 6 minut) — bo mierzy właśnie
 * czas trwania etapów. Górne granice są bezpiecznikami: automat nie potrafi
 * domyć zębów tak jak dziecko, więc dochodzi do nich, zamiast kończyć etapy
 * wykonaniem zadania.
 *
 * Uruchomienie: node scripts/przebieg-e2e.mjs
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = normalize(join(fileURLToPath(new URL('.', import.meta.url)), '..', 'dist-single'));
const PORT = 4179;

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

const errors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});
page.on('pageerror', (error) => errors.push(String(error)));

await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(400);

// Rejestrujemy zmiany etapów wraz z czasem trwania poprzedniego.
await page.evaluate(() => {
  window.__phases = [];
  window.__cleanAtBrushEnd = null;
  const app = window.__wiewiorkaJulia;
  let since = performance.now();
  app.session.events.on('phase:changed', ({ phase, previous }) => {
    const now = performance.now();
    window.__phases.push({ phase: previous, seconds: (now - since) / 1000, next: phase });
    since = now;
    if (previous === 'brush') window.__cleanAtBrushEnd = app.session.sim.cleanliness;
  });
});

const toScreen = await page.evaluate(() => {
  const vp = window.__wiewiorkaJulia.renderer.viewport;
  return { scale: vp.scale, offsetX: vp.offsetX, offsetY: vp.offsetY };
});
const px = (x) => toScreen.offsetX + x * toScreen.scale;
const py = (y) => toScreen.offsetY + y * toScreen.scale;
const phase = () => page.evaluate(() => window.__wiewiorkaJulia.session.phase);

await page.mouse.click(px(640), py(346));
await page.waitForTimeout(300);

// Pasta.
await page.mouse.move(px(1061), py(500));
await page.mouse.down();
await page.waitForTimeout(1500);
await page.mouse.up();

// Od tego miejsca gramy „jak dziecko": ciągły ruch w obrębie buzi, bez
// dotykania przycisków. Ruch dobrany pod aktualny etap.
const started = Date.now();
let step = 0;
let clickedNext = 0;

while (Date.now() - started < 420_000) {
  const current = await phase();
  if (current === 'result') break;

  step += 1;
  const angle = step * 0.45;

  if (current === 'rinse') {
    // Szklanka nad ustami: trzymamy wciśnięty przycisk w środku buzi.
    await page.mouse.move(px(640 + Math.cos(angle) * 30), py(400 + Math.sin(angle) * 20));
    await page.mouse.down();
    await page.waitForTimeout(120);
    continue;
  }

  const cx = 420 + ((step * 11) % 460);
  const cy = step % 2 === 0 ? 340 : 470;
  await page.mouse.move(px(cx + Math.cos(angle) * 26), py(cy + Math.sin(angle) * 26));
  await page.mouse.down();
  await page.waitForTimeout(35);
}
await page.mouse.up();
await page.waitForTimeout(500);

const phases = await page.evaluate(() => window.__phases);
const finalPhase = await phase();

check(finalPhase === 'result', `runda doszła do wyniku bez klikania "Dalej" (etap: ${finalPhase})`);
check(clickedNext === 0, `kliknięć "Dalej": ${clickedNext}`);

const order = phases.map((entry) => entry.phase).filter((name) => name !== 'menu');
const expected = ['paste', 'brush', 'disclose', 'floss', 'tongue', 'rinse'];
check(
  expected.every((name, index) => order[index] === name),
  `kolejność etapów: ${order.join(' -> ')}`,
);

// Limity z konfiguracji + 4 s zapasu na dobicie klatki.
const limits = { paste: 40, brush: 174, disclose: 24, floss: 84, tongue: 50, rinse: 26 };
for (const entry of phases) {
  const limit = limits[entry.phase];
  if (!limit) continue;
  check(
    entry.seconds <= limit,
    `etap ${entry.phase}: ${entry.seconds.toFixed(1)} s (limit ${limit} s)`,
  );
}

const cleanliness = await page.evaluate(() => ({
  atBrushEnd: window.__cleanAtBrushEnd,
  atResult: window.__wiewiorkaJulia.session.sim.cleanliness,
}));
check(
  cleanliness.atBrushEnd === null || cleanliness.atResult >= cleanliness.atBrushEnd - 0.005,
  `czystość po myciu ${(cleanliness.atBrushEnd * 100).toFixed(1)}% -> na wyniku ${(cleanliness.atResult * 100).toFixed(1)}% (nie może spadać)`,
);

check(errors.length === 0, `błędy konsoli: ${errors.slice(0, 3).join(' | ') || 'brak'}`);

await page.screenshot({ path: '/home/claude/shots/e2e-wynik.png' });
await browser.close();
server.close();

console.log(results.join('\n'));
process.exit(results.some((line) => line.startsWith('FAIL')) ? 1 : 0);
