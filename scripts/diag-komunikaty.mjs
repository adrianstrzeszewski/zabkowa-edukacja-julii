/**
 * Czy KAŻDY komunikat Julii dochodzi do dziecka — na komputerze, tablecie
 * i telefonie.
 *
 * Zgłoszenie: „w wersji na telefon brakuje informacji, że język też jest do
 * umycia". Sam fakt wywołania kwestii nic nie znaczy — liczy się to, czy
 * nagranie zdążyło zabrzmieć, zanim zostało przerwane przez następne. Dlatego
 * mierzymy CZAS ŻYCIA każdej wypowiedzi: od startu do końca albo do przerwania.
 *
 * Kwestia ucięta poniżej progu to kwestia, której dziecko nie usłyszało.
 *
 * Uruchomienie: node scripts/diag-komunikaty.mjs
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = normalize(join(fileURLToPath(new URL('.', import.meta.url)), '..', 'dist-single'));
const PORT = 4183;

/** Poniżej tylu milisekund kwestia jest tylko mignięciem, nie komunikatem. */
const MIN_AUDIBLE_MS = 400;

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

const results = [];
const check = (ok, message) => results.push(`${ok ? 'ok   ' : 'FAIL '} ${message}`);

/** Kwestie, bez których dziecko nie wie, co ma robić. */
const REQUIRED = [
  'julia.welcome',
  'julia.needPaste',
  'julia.brushStart',
  'julia.disclose',
  'julia.floss',
  'julia.tongue',
  'julia.rinse',
];

for (const device of [
  { name: 'komputer', viewport: { width: 1440, height: 900 }, hasTouch: false },
  { name: 'tablet', viewport: { width: 1024, height: 768 }, hasTouch: true },
  { name: 'telefon', viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true },
]) {
  const page = await browser.newPage({
    viewport: device.viewport,
    hasTouch: device.hasTouch,
    ...(device.isMobile ? { isMobile: true, deviceScaleFactor: 3 } : {}),
  });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);

  // Podglądamy warstwę głosu: kiedy kwestia ruszyła i kiedy przestała grać.
  await page.evaluate(() => {
    const app = window.__wiewiorkaJulia;
    window.__lines = new Map();
    const play = app.audio.playVoice.bind(app.audio);
    const stop = app.audio.stopVoice.bind(app.audio);
    let active = null;

    const close = (at) => {
      if (!active) return;
      const entry = window.__lines.get(active.key);
      if (entry) entry.ms = Math.max(entry.ms, at - active.start);
      active = null;
    };

    app.audio.playVoice = (key, source, onEnded) =>
      play(key, source, () => {
        close(performance.now());
        onEnded();
      }).then((played) => {
        if (played) {
          close(performance.now());
          active = { key, start: performance.now() };
          const previous = window.__lines.get(key);
          window.__lines.set(key, { ms: previous?.ms ?? 0, started: true });
        }
        return played;
      });

    app.audio.stopVoice = () => {
      close(performance.now());
      return stop();
    };
  });

  const toScreen = await page.evaluate(() => {
    const vp = window.__wiewiorkaJulia.renderer.viewport;
    return { scale: vp.scale, offsetX: vp.offsetX, offsetY: vp.offsetY };
  });
  const px = (x) => toScreen.offsetX + x * toScreen.scale;
  const py = (y) => toScreen.offsetY + y * toScreen.scale;

  await page.mouse.click(px(640), py(346));
  // Czekamy, aż powitanie i instrukcja o paście wybrzmią — dziecko też nie
  // sięga po tubkę, zanim usłyszy, co ma zrobić.
  await page.waitForTimeout(9000);

  // Pasta, potem przez wszystkie etapy — z pauzą, żeby każda kwestia zdążyła
  // wybrzmieć tak, jak wybrzmiałaby u dziecka.
  await page.mouse.move(px(1061), py(500));
  await page.mouse.down();
  await page.waitForTimeout(1500);
  await page.mouse.up();
  await page.waitForTimeout(2600);

  for (const target of ['disclose', 'floss', 'tongue', 'rinse']) {
    await page.evaluate((phase) => {
      const session = window.__wiewiorkaJulia.session;
      while (session.phase !== phase) session.skip();
    }, target);
    await page.waitForTimeout(6500);
  }

  const lines = await page.evaluate(() =>
    Object.fromEntries([...window.__lines.entries()].map(([key, value]) => [key, value.ms])),
  );

  const missing = REQUIRED.filter((key) => !(key in lines));
  const cut = REQUIRED.filter((key) => key in lines && lines[key] < MIN_AUDIBLE_MS);

  check(missing.length === 0, `${device.name}: kwestie, które nie zagrały: ${missing.join(', ') || 'brak'}`);
  check(
    cut.length === 0,
    `${device.name}: kwestie ucięte poniżej ${MIN_AUDIBLE_MS} ms: ${
      cut.map((key) => `${key} (${Math.round(lines[key])} ms)`).join(', ') || 'brak'
    }`,
  );

  await page.close();
}

await browser.close();
server.close();

console.log(results.join('\n'));
process.exit(results.some((line) => line.startsWith('FAIL')) ? 1 : 0);
