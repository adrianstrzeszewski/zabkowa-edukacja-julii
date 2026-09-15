/**
 * Który dźwięk odzywa się w którym etapie.
 *
 * Zgłoszenie brzmiało: "przed nitkowaniem słychać dźwięk używany przy
 * nitkowaniu". Zamiast zgadywać, podpinamy się pod wszystkie metody
 * {@link AudioService} i zapisujemy każde wywołanie razem z bieżącym etapem.
 * Jeśli `playFloss` odzywa się poza etapem nitkowania, zobaczymy to wprost;
 * jeśli nie — winna jest inna barwa, zbyt podobna do nitki.
 *
 * Uruchomienie: node scripts/diag-sounds.mjs
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = normalize(join(fileURLToPath(new URL('.', import.meta.url)), '..', 'dist-single'));
const PORT = 4177;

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
await page.waitForTimeout(400);

await page.evaluate(() => {
  const app = window.__wiewiorkaJulia;
  const audio = app.audio;
  window.__sounds = [];
  for (const name of ['playFloss', 'playPop', 'playFanfare']) {
    const original = audio[name].bind(audio);
    audio[name] = (...args) => {
      window.__sounds.push({ name, phase: app.session.phase, args: args.map(Number) });
      return original(...args);
    };
  }
});

const toScreen = await page.evaluate(() => {
  const vp = window.__wiewiorkaJulia.renderer.viewport;
  return { scale: vp.scale, offsetX: vp.offsetX, offsetY: vp.offsetY };
});
const px = (x) => toScreen.offsetX + x * toScreen.scale;
const py = (y) => toScreen.offsetY + y * toScreen.scale;

await page.mouse.click(px(640), py(346));
await page.waitForTimeout(300);

// Pasta.
await page.mouse.move(px(1061), py(500));
await page.mouse.down();
await page.waitForTimeout(1200);
await page.mouse.up();

// Mycie: pełne przejście po obu łukach, żeby wywołać czyszczenie wielu zębów.
await page.mouse.move(px(420), py(320));
await page.mouse.down();
for (let pass = 0; pass < 6; pass += 1) {
  for (let i = 0; i < 60; i += 1) {
    const angle = i * 0.6;
    const cx = 380 + ((i * 9) % 520);
    const cy = pass % 2 === 0 ? 330 : 470;
    await page.mouse.move(px(cx + Math.cos(angle) * 20), py(cy + Math.sin(angle) * 20));
  }
}
await page.mouse.up();
await page.waitForTimeout(300);

const sounds = await page.evaluate(() => window.__sounds);
const byPhase = new Map();
for (const entry of sounds) {
  const key = `${entry.phase} / ${entry.name}`;
  byPhase.set(key, (byPhase.get(key) ?? 0) + 1);
}

console.log('Wywołania dźwięków (etap / metoda -> ile razy):');
for (const [key, count] of [...byPhase.entries()].sort()) console.log(`  ${key} -> ${count}`);

const QUIET = new Set(['paste', 'brush', 'disclose']);
const noise = sounds.filter((entry) => QUIET.has(entry.phase));
console.log(`\nDźwięki w etapach, które mają być ciche (pasta/mycie/farbka/język): ${noise.length}`);
for (const entry of noise) console.log(`  ${entry.phase} / ${entry.name}`);

await browser.close();
server.close();
