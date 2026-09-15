/**
 * Test dymny rozgrywki w prawdziwej przeglądarce.
 *
 * Sprawdza to, czego nie wychwyci kompilator: czy scena się rysuje, czy
 * szczotkowanie faktycznie usuwa osad, czy nie leci wyjątek w konsoli i czy
 * klatki mieszczą się w budżecie na słabszym sprzęcie.
 *
 * Uruchomienie: node scripts/smoke-test.mjs
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = normalize(join(fileURLToPath(new URL('.', import.meta.url)), '..', 'dist'));
const PORT = 4173;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.mp3': 'audio/mpeg',
};

const server = createServer(async (req, res) => {
  try {
    const url = (req.url ?? '/').split('?')[0];
    const path = join(ROOT, url === '/' ? 'index.html' : url);
    if (!path.startsWith(ROOT)) {
      res.writeHead(403).end();
      return;
    }
    const body = await readFile(path);
    res.writeHead(200, { 'Content-Type': MIME[extname(path)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
});

await new Promise((resolve) => server.listen(PORT, resolve));

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium_headless_shell-1194/chrome-linux/headless_shell', args: ['--use-gl=swiftshader'] });
const results = [];
const fail = (message) => {
  results.push(`FAIL  ${message}`);
};
const pass = (message) => {
  results.push(`ok    ${message}`);
};

for (const viewport of [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 1024, height: 768 },
  { name: 'phone', width: 844, height: 390 },
]) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 2 });
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (error) => errors.push(String(error)));

  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `/home/claude/shots/menu-${viewport.name}.png` });


  // Przeliczenie przestrzeni projektowej na piksele ekranu — bez tego
  // kliknięcia rozjeżdżają się przy letterboxie na innych proporcjach.
  const toScreen = await page.evaluate(() => {
    const vp = window.__wiewiorkaJulia.renderer.viewport;
    return { scale: vp.scale, offsetX: vp.offsetX, offsetY: vp.offsetY };
  });
  const px = (x) => toScreen.offsetX + x * toScreen.scale;
  const py = (y) => toScreen.offsetY + y * toScreen.scale;

  // Start gry — przycisk "GRAMY!" ma środek w (640, 346).
  await page.mouse.click(px(640), py(346));
  await page.waitForTimeout(400);

  const phaseAfterStart = await page.evaluate(() => window.__wiewiorkaJulia.session?.phase ?? null);
  if (phaseAfterStart !== 'paste') fail(`${viewport.name}: po kliknięciu START faza = ${phaseAfterStart}`);
  else pass(`${viewport.name}: start rundy`);

  // Runda musi zaczynać się od realnie brudnych zębów — inaczej nie ma zadania.
  const startClean = await page.evaluate(() => window.__wiewiorkaJulia.session.sim.cleanliness);
  if (startClean > 0.65) fail(`${viewport.name}: zęby na starcie zbyt czyste (${startClean.toFixed(2)})`);
  else pass(`${viewport.name}: zabrudzenie startowe (czystość ${startClean.toFixed(2)})`);

  await page.mouse.move(px(1061), py(500));
  await page.mouse.down();
  await page.waitForTimeout(1200);
  await page.mouse.up();

  const paste = await page.evaluate(() => window.__wiewiorkaJulia.session.sim.brush.pasteCharge);
  if (paste < 0.5) fail(`${viewport.name}: pasta nie nałożyła się (${paste.toFixed(2)})`);
  else pass(`${viewport.name}: nałożenie pasty (${paste.toFixed(2)})`);

  // Szczotkowanie kółkami po górnych zębach.
  const before = await page.evaluate(() => window.__wiewiorkaJulia.session.sim.cleanliness);
  // Mierzymy zawsze powierzchnię zewnętrzną — gra sama przełącza widok
  // co kilkanaście sekund, więc "aktywna" powierzchnia to ruchomy cel.
  const surfaceBefore = await page.evaluate(() =>
    window.__wiewiorkaJulia.session.sim.surfaceCleanliness('outer'),
  );
  await page.evaluate(() => {
    window.__wiewiorkaJulia.session.sim.activeSurface = 'outer';
  });

  await page.mouse.move(px(400), py(300));
  await page.mouse.down();
  for (let i = 0; i < 150; i += 1) {
    const angle = i * 0.55;
    const cx = 380 + ((i * 7) % 520);
    const cy = i % 2 === 0 ? 300 : 450;
    await page.mouse.move(px(cx + Math.cos(angle) * 24), py(cy + Math.sin(angle) * 24));
  }
  // Technikę odczytujemy JESZCZE W TRAKCIE ruchu — po puszczeniu przycisku
  // analizator słusznie raportuje bezczynność.
  const technique = await page.evaluate(() => window.__wiewiorkaJulia.session.sim.technique.technique);
  await page.mouse.up();
  await page.waitForTimeout(400);

  const after = await page.evaluate(() => window.__wiewiorkaJulia.session.sim.cleanliness);
  // Mierzymy czystość SAMEJ szczotkowanej powierzchni: średnia po wszystkich
  // trzech rośnie wolno, bo pozostałe dwie w tym czasie się brudzą.
  const surfaceAfter = await page.evaluate(() =>
    window.__wiewiorkaJulia.session.sim.surfaceCleanliness('outer'),
  );
  if (surfaceAfter <= surfaceBefore) fail(`${viewport.name}: szczotkowanie nie poprawiło czystości ${surfaceBefore.toFixed(3)} -> ${surfaceAfter.toFixed(3)}`);
  else pass(`${viewport.name}: czystość powierzchni ${surfaceBefore.toFixed(3)} -> ${surfaceAfter.toFixed(3)} (ogólna ${before.toFixed(3)} -> ${after.toFixed(3)})`);

  if (technique !== 'circular') fail(`${viewport.name}: ruchy okrężne rozpoznane jako "${technique}"`);
  else pass(`${viewport.name}: rozpoznano ruchy okrężne`);

  await page.screenshot({ path: `/home/claude/shots/brush-${viewport.name}.png` });

  // Pomiar klatek.
  const fps = await page.evaluate(
    () =>
      new Promise((resolve) => {
        let frames = 0;
        const start = performance.now();
        const tick = () => {
          frames += 1;
          if (performance.now() - start < 2000) requestAnimationFrame(tick);
          else resolve(Math.round((frames * 1000) / (performance.now() - start)));
        };
        requestAnimationFrame(tick);
      }),
  );
  // UWAGA O PROGU: test biegnie na programowym rasteryzatorze (swiftshader)
  // w kontenerze bez GPU, więc liczby są kilkukrotnie niższe niż na prawdziwym
  // urządzeniu. Próg pilnuje regresji rzędu wielkości, a nie płynności docelowej.
  if (fps < 12) fail(`${viewport.name}: ${fps} kl./s (rasteryzacja programowa)`);
  else pass(`${viewport.name}: ${fps} kl./s (rasteryzacja programowa)`);

  if (errors.length > 0) fail(`${viewport.name}: błędy konsoli: ${errors.slice(0, 3).join(' | ')}`);
  else pass(`${viewport.name}: brak błędów konsoli`);

  await page.close();
}

// --- Wyjście z gry na ekranie wyniku -------------------------------------
// Rytuał musi dawać się DOMKNĄĆ. Bez tego jedynym wyjściem było rozpoczęcie
// kolejnej rundy albo zamknięcie karty przez dorosłego.
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);

  const toScreen = await page.evaluate(() => {
    const vp = window.__wiewiorkaJulia.renderer.viewport;
    return { scale: vp.scale, offsetX: vp.offsetX, offsetY: vp.offsetY };
  });
  const sx = (x) => toScreen.offsetX + x * toScreen.scale;
  const sy = (y) => toScreen.offsetY + y * toScreen.scale;

  await page.mouse.click(sx(640), sy(346));
  await page.evaluate(() => {
    const session = window.__wiewiorkaJulia.session;
    while (session.phase !== 'result') session.skip();
  });
  await page.waitForTimeout(400);

  // Środek przycisku „ZAKOŃCZ" (x 660, szerokość 290; y 544, wysokość 82).
  await page.mouse.click(sx(805), sy(585));
  await page.waitForTimeout(400);

  const phase = await page.evaluate(() => window.__wiewiorkaJulia.session.phase);
  if (phase !== 'menu') fail(`przycisk ZAKOŃCZ nie wraca do menu (etap: ${phase})`);
  else pass('przycisk ZAKOŃCZ wraca na ekran tytułowy');

  // Z menu musi dać się zagrać ponownie.
  await page.mouse.click(sx(640), sy(346));
  await page.waitForTimeout(400);
  const restarted = await page.evaluate(() => window.__wiewiorkaJulia.session.phase);
  if (restarted !== 'paste') fail(`po ZAKOŃCZ nowa runda nie startuje (etap: ${restarted})`);
  else pass('po ZAKOŃCZ da się zacząć od nowa');

  await page.close();
}

// --- Telefon trzymany pionowo -------------------------------------------
// Scena ma proporcje 16:9; pionowo mieści się jako pasek na jednej trzeciej
// ekranu i gra jest nie do zagrania. Zamiast tego prosimy o obrót telefonu.
{
  const portrait = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 3,
  });
  await portrait.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
  await portrait.waitForTimeout(400);

  const hintVisible = await portrait.isVisible('#rotate-hint');
  if (!hintVisible) fail('telefon pionowo: brak prośby o obrót ekranu');
  else pass('telefon pionowo: prośba o obrót ekranu');
  await portrait.screenshot({ path: '/home/claude/shots/telefon-pionowo.png' });

  // Po obróceniu prośba musi zniknąć, a gra zająć cały ekran.
  await portrait.setViewportSize({ width: 844, height: 390 });
  await portrait.waitForTimeout(300);
  const hintHidden = !(await portrait.isVisible('#rotate-hint'));
  if (!hintHidden) fail('telefon poziomo: prośba o obrót nadal zasłania grę');
  else pass('telefon poziomo: prośba o obrót znika');

  await portrait.close();
}

await browser.close();
server.close();

console.log(results.join('\n'));
const failed = results.filter((line) => line.startsWith('FAIL'));
process.exit(failed.length > 0 ? 1 : 0);
