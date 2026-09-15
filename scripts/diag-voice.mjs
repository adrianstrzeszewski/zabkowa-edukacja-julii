/**
 * Diagnostyka odtwarzania głosu — w warunkach zbliżonych do prawdziwych.
 *
 * Poprzedni test uruchamiał przeglądarkę z `--autoplay-policy=no-user-gesture-required`,
 * czyli z wyłączoną blokadą autoodtwarzania. Sprawdzał więc, czy nagrania są w
 * dokumencie i czy dają się zdekodować — a nie to, czy w grze faktycznie słychać
 * Julię. Ten skrypt świadomie NIE wyłącza blokady i podgląda każde wywołanie
 * `HTMLAudioElement.play()`: co poszło, co zostało odrzucone i dlaczego.
 *
 * Uruchomienie: node scripts/diag-voice.mjs
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = normalize(join(fileURLToPath(new URL('.', import.meta.url)), '..', 'dist-single'));
const PORT = 4176;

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
page.on('console', (msg) => console.log(`  [konsola ${msg.type()}] ${msg.text().slice(0, 160)}`));
page.on('pageerror', (error) => console.log(`  [wyjątek] ${String(error).slice(0, 200)}`));

// Podgląd na play() zakładamy PRZED załadowaniem gry.
await page.addInitScript(() => {
  window.__playLog = [];
  const original = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function patched() {
    const entry = { src: String(this.src).slice(0, 40), state: 'pending' };
    window.__playLog.push(entry);
    return original.call(this).then(
      () => {
        entry.state = 'ok';
      },
      (error) => {
        entry.state = `ODRZUCONE: ${error?.name ?? error}`;
        throw error;
      },
    );
  };
});

await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(400);

const toScreen = await page.evaluate(() => {
  const vp = window.__wiewiorkaJulia.renderer.viewport;
  return { scale: vp.scale, offsetX: vp.offsetX, offsetY: vp.offsetY };
});
const px = (x) => toScreen.offsetX + x * toScreen.scale;
const py = (y) => toScreen.offsetY + y * toScreen.scale;

console.log('Klikam START (gest użytkownika)…');
await page.mouse.click(px(640), py(346));
await page.waitForTimeout(2500);

console.log('Nakładam pastę i szczotkuję 12 sekund…');
await page.mouse.move(px(1061), py(500));
await page.mouse.down();
await page.waitForTimeout(1200);
await page.mouse.up();

const until = Date.now() + 12_000;
await page.mouse.move(px(420), py(320));
await page.mouse.down();
let i = 0;
while (Date.now() < until) {
  i += 1;
  const angle = i * 0.5;
  await page.mouse.move(px(500 + Math.cos(angle) * 120), py(360 + Math.sin(angle) * 80));
  await page.waitForTimeout(30);
}
await page.mouse.up();

const log = await page.evaluate(() => window.__playLog);
console.log(`\nWywołania play(): ${log.length}`);
for (const entry of log) console.log(`  ${entry.state}  ${entry.src}`);

const spoken = await page.evaluate(() => window.__spokenKeys ?? null);
console.log(`\nKwestie zgłoszone do lektora: ${spoken ? spoken.join(', ') : '(brak podglądu)'}`);

await browser.close();
server.close();
