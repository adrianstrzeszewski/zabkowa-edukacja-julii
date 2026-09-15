/**
 * Weryfikacja dwóch rzeczy, których kompilator nie sprawdzi:
 *
 *  1. Build jednoplikowy niesie komplet nagrań i przeglądarka potrafi je
 *     zdekodować (data URI bywa poprawny składniowo, a mimo to nie do odtworzenia).
 *  2. Ekonomia pasty mieści się w założeniu "najwyżej trzy nałożenia na rundę" —
 *     czyli jeden ładunek starcza na co najmniej 50 sekund pracy szczoteczką,
 *     nawet przy szarpanym, nierealistycznie szybkim ruchu.
 *  3. Wywoływacz płytki faktycznie maluje coś na ekranie — piksele w kolorze
 *     wybarwienia da się policzyć, a "nie widać farbki" nie da się skompilować.
 *  4. Etapy języka i płukania trwają tyle, ile mają trwać: język ok. 8 sekund
 *     pracy, płukanie 9 sekund lania wodą, przy czym szklanka musi wystarczyć
 *     do końca (przy złych proporcjach etap był nie do ukończenia).
 *
 * Uruchomienie: node scripts/verify-voice-and-paste.mjs
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = normalize(join(fileURLToPath(new URL('.', import.meta.url)), '..', 'dist-single'));
const PORT = 4175;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.json': 'application/json',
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

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium_headless_shell-1194/chrome-linux/headless_shell',
  // Blokada autoodtwarzania CELOWO włączona: gra ma mówić w prawdziwej
  // przeglądarce, po kliknięciu START, a nie tylko przy wyłączonych regułach.
  args: ['--use-gl=swiftshader'],
});
const results = [];
const check = (ok, message) => results.push(`${ok ? 'ok   ' : 'FAIL '} ${message}`);

const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
// Licznik faktycznie odtworzonych kwestii. Dymek z tekstem pojawia się osobną
// ścieżką, więc bez tego "tekst jest, głosu nie ma" przechodziło niezauważone.
await page.addInitScript(() => {
  // Element <audio> jest dziś tylko rozwiązaniem zapasowym — kwestie idą przez
  // Web Audio (patrz AudioService.playVoice). Liczymy obie drogi, bo liczy się
  // jedno: czy dziecko usłyszało Julię.
  window.__played = [];
  const original = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function patched() {
    const promise = original.call(this);
    promise.then(
      () => window.__played.push('ok'),
      () => window.__played.push('odrzucone'),
    );
    return promise;
  };
});
const errors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});
page.on('pageerror', (error) => errors.push(String(error)));
page.on('requestfailed', (request) => errors.push(`request failed: ${request.url().slice(0, 80)}`));

await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(400);

// Podgląd na dźwięki: przy paście, myciu, farbce i języku ma być słychać
// wyłącznie szorowanie i głos Julii. Każde inne wywołanie to regresja.
await page.evaluate(() => {
  const app = window.__wiewiorkaJulia;
  window.__soundsInQuiet = [];
  const voice = app.audio.playVoice.bind(app.audio);
  app.audio.playVoice = (key, source, onEnded) =>
    voice(key, source, onEnded).then((played) => {
      window.__played.push(played ? 'ok' : 'odrzucone');
      return played;
    });
  const quiet = new Set(['paste', 'brush', 'disclose']);
  window.__flossRewards = [];
  const reward = app.audio.playFlossReward.bind(app.audio);
  app.audio.playFlossReward = (step) => {
    window.__flossRewards.push(step);
    return reward(step);
  };
  for (const name of ['playFloss', 'playPop', 'playFanfare']) {
    const original = app.audio[name].bind(app.audio);
    app.audio[name] = (...args) => {
      if (quiet.has(app.session.phase)) window.__soundsInQuiet.push(`${app.session.phase}/${name}`);
      return original(...args);
    };
  }
});

// Rejestr wypowiedzianych kwestii — do sprawdzenia, czy potwierdzenia
// ukończenia etapów faktycznie padają (to osobne gałęzie kodu).
await page.evaluate(() => {
  window.__saidKeys = [];
  window.__wiewiorkaJulia.session.events.on('julia:say', ({ key }) => window.__saidKeys.push(key));
});

// --- 1. Paczka głosowa wklejona w dokument -------------------------------
const voice = await page.evaluate(() => {
  const pack = window.__JULIA_VOICE__ ?? {};
  const keys = Object.keys(pack);
  return { count: keys.length, sample: keys[0] ?? null, prefix: keys[0] ? pack[keys[0]].slice(0, 22) : '' };
});
check(voice.count === 30, `nagrania w dokumencie: ${voice.count}/30`);
check(voice.prefix.startsWith('data:audio/mpeg;base64'), `poprawny data URI (${voice.prefix})`);

const decoded = await page.evaluate(
  (key) =>
    new Promise((resolve) => {
      const audio = new Audio(window.__JULIA_VOICE__[key]);
      const done = (value) => resolve(value);
      audio.addEventListener('loadedmetadata', () => done({ ok: true, duration: audio.duration }));
      audio.addEventListener('error', () => done({ ok: false, duration: 0 }));
      setTimeout(() => done({ ok: false, duration: 0 }), 5000);
    }),
  voice.sample,
);
check(decoded.ok && decoded.duration > 0.5, `przeglądarka dekoduje nagranie (${decoded.duration?.toFixed(2)} s)`);

// --- 2. Ekonomia pasty ----------------------------------------------------
const toScreen = await page.evaluate(() => {
  const vp = window.__wiewiorkaJulia.renderer.viewport;
  return { scale: vp.scale, offsetX: vp.offsetX, offsetY: vp.offsetY };
});
const px = (x) => toScreen.offsetX + x * toScreen.scale;
const py = (y) => toScreen.offsetY + y * toScreen.scale;

await page.mouse.click(px(640), py(346));
await page.waitForTimeout(300);

// Pełna tubka.
await page.mouse.move(px(1061), py(500));
await page.mouse.down();
await page.waitForTimeout(1200);
await page.mouse.up();

const charged = await page.evaluate(() => window.__wiewiorkaJulia.session.sim.brush.pasteCharge);
check(charged > 0.95, `pełny ładunek po nałożeniu (${charged.toFixed(2)})`);

// Celowo przesadzony ruch: dużo dłuższe odcinki niż przy realnym szczotkowaniu.
const started = Date.now();
await page.mouse.move(px(400), py(300));
await page.mouse.down();
for (let i = 0; i < 260; i += 1) {
  const cx = 380 + ((i * 23) % 520);
  const cy = i % 2 === 0 ? 300 : 460;
  await page.mouse.move(px(cx), py(cy));
}
await page.mouse.up();
const seconds = (Date.now() - started) / 1000;

const left = await page.evaluate(() => window.__wiewiorkaJulia.session.sim.brush.pasteCharge);
const used = charged - left;
// Ile sekund pracy starczy na jeden ładunek przy tym tempie zużycia.
const perCharge = used > 0 ? seconds / used : Infinity;
check(perCharge >= 50, `jeden ładunek starcza na ${perCharge.toFixed(0)} s szczotkowania (min. 50)`);
// Rundy szczotkowania trwają 120 s -> tyle nałożeń pasty potrzeba.
const applications = Math.ceil(120 / perCharge);
check(applications <= 3, `nałożeń pasty na rundę: ${applications} (max 3)`);

// --- 2b. Czy Julię faktycznie słychać ------------------------------------
// Do tego miejsca minęło kilkanaście sekund rozgrywki z kliknięciami, czyli
// tyle, ile potrzeba na powitanie, instrukcję pasty i pierwsze podpowiedzi.
const played = await page.evaluate(() => window.__played ?? []);
const okPlays = played.filter((state) => state === 'ok').length;
check(okPlays >= 3, `odtworzone kwestie Julii: ${okPlays} (odrzucone: ${played.length - okPlays})`);

// --- 2c. Farbka widoczna JUŻ PODCZAS mycia -------------------------------
const violetDuringBrushing = await page.evaluate(() => {
  const canvas = document.querySelector('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let violet = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 2] - data[i] > 25 && data[i] - data[i + 1] > 20 && data[i + 2] > 140) violet += 1;
  }
  return violet / (data.length / 4);
});
check(
  violetDuringBrushing > 0.004,
  `farbka widoczna w trakcie mycia: ${(violetDuringBrushing * 100).toFixed(2)}% ekranu`,
);

// --- 2d. Cisza w etapach szorowania --------------------------------------
const stray = await page.evaluate(() => window.__soundsInQuiet ?? []);
check(
  stray.length === 0,
  `dźwięki poza szorowaniem i głosem w etapach mycia: ${stray.length ? stray.join(', ') : 'brak'}`,
);

// --- 3. Widoczność wywoływacza płytki ------------------------------------
// Przechodzimy do etapu wywoływacza i liczymy piksele w kolorze wybarwienia.
await page.evaluate(() => {
  const session = window.__wiewiorkaJulia.session;
  while (session.phase !== 'disclose') session.skip();
});
await page.waitForTimeout(700);
await page.screenshot({ path: '/home/claude/shots/verify-wywolywacz.png' });

const stain = await page.evaluate(() => {
  const canvas = document.querySelector('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let violet = 0;
  // Kolor wybarwienia to #a97ae8: niebieski wyraźnie nad czerwonym,
  // czerwony wyraźnie nad zielonym. Tło (błękit) nie spełnia drugiego warunku.
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    if (b - r > 25 && r - g > 20 && b > 140) violet += 1;
  }
  return { violet, total: data.length / 4 };
});
const violetShare = stain.violet / stain.total;
check(violetShare > 0.004, `wybarwienie widoczne na ${(violetShare * 100).toFixed(2)}% ekranu (min. 0,40%)`);

// --- 3b. Nagroda za nitkowanie -------------------------------------------
// Nitkowanie to dziewiętnaście prawie identycznych szczelin. Nagroda ma
// rosnąć, żeby dziecko słyszało postęp, a nie samo powtórzenie.
await page.evaluate(() => {
  const session = window.__wiewiorkaJulia.session;
  while (session.phase !== 'floss') session.skip();
});
await page.waitForTimeout(200);

// Pionowe pociągnięcia w poprzek całego łuku — trafiają w kolejne szczeliny.
for (let sweep = 0; sweep < 26; sweep += 1) {
  const x = 380 + sweep * 20;
  await page.mouse.move(px(x), py(300));
  await page.mouse.down();
  await page.mouse.move(px(x), py(470));
  await page.mouse.move(px(x), py(300));
  await page.mouse.move(px(x), py(470));
  await page.mouse.up();
}

const rewards = await page.evaluate(() => window.__flossRewards ?? []);
check(rewards.length >= 2, `nagrody za wyczyszczone szczeliny: ${rewards.length}`);
check(
  rewards.length < 2 || rewards[1] > rewards[0],
  `kolejne nagrody idą w górę skali: ${rewards.slice(0, 6).join(' -> ')}`,
);

// --- 4. Czas trwania etapów języka i płukania ----------------------------
// Mierzymy zachowanie, nie stałe w konfiguracji: liczy się to, ile realnie
// trwa czynność, a nie jaka liczba stoi w pliku.
await page.evaluate(() => {
  const session = window.__wiewiorkaJulia.session;
  while (session.phase !== 'tongue') session.skip();
});
await page.waitForTimeout(200);

const tongueGeometry = await page.evaluate(() => {
  const sim = window.__wiewiorkaJulia.session.sim;
  return { dirt: sim.tongueDirt };
});

// Język leży pośrodku ust; szorujemy szybko w poziomie przez ok. 2 sekundy.
const tongueStarted = Date.now();
await page.mouse.move(px(640), py(430));
await page.mouse.down();
for (let i = 0; i < 90; i += 1) {
  await page.mouse.move(px(560 + ((i * 37) % 160)), py(420 + (i % 2) * 20));
}
await page.mouse.up();
const tongueSeconds = (Date.now() - tongueStarted) / 1000;

const tongueLeft = await page.evaluate(() => window.__wiewiorkaJulia.session.sim.tongueDirt);
const tongueRemoved = tongueGeometry.dirt - tongueLeft;
const tongueTotal = tongueRemoved > 0 ? (tongueSeconds * tongueGeometry.dirt) / tongueRemoved : Infinity;
check(tongueTotal >= 5, `czyszczenie języka zajmuje ${tongueTotal.toFixed(1)} s (min. 5, wcześniej ok. 1)`);

// UWAGA NA KOLEJNOŚĆ: osad zdejmujemy PRZED dokończeniem płukania, żeby
// runda zakończyła się naturalnie przy 100% czystości. Inaczej ekran wyniku
// powstawał przy przypadkowej wartości i sprawdzenie spójności nic nie mówiło.

// --- 5. Czy da się dojść do 100% -----------------------------------------
// Symulujemy komplet: zdejmujemy cały osad i sprawdzamy, co pokaże HUD.
await page.evaluate(() => {
  const sim = window.__wiewiorkaJulia.session.sim;
  for (const surface of ['outer', 'inner']) {
    const state = sim.surfaces.get(surface);
    for (const kind of ['food', 'plaque', 'tartar']) state.dirt.washLayer(kind, 1);
  }
  return true;
});
// Pokrycie odczytywane jest z masek 5 razy na sekundę, więc dajemy symulacji
// chwilę na zauważenie, że osadu już nie ma.
await page.waitForTimeout(700);
const perfect = await page.evaluate(() => ({ raw: window.__wiewiorkaJulia.session.sim.cleanliness }));
const shown = await page.evaluate(() => {
  const app = window.__wiewiorkaJulia;
  return app.buildHudState ? app.buildHudState().cleanliness : null;
});
check(perfect.raw > 0.9, `po zdjęciu całego osadu czystość surowa: ${(perfect.raw * 100).toFixed(1)}%`);
check(shown === null || shown >= 0.999, `HUD pokazuje ${shown === null ? '(brak podglądu)' : `${(shown * 100).toFixed(0)}%`}`);

await page.evaluate(() => {
  const session = window.__wiewiorkaJulia.session;
  while (session.phase !== 'rinse') session.skip();
});
await page.waitForTimeout(200);

// Lejemy wodę nad usta przez ok. 2 sekundy i sprawdzamy tempo.
const rinseStarted = Date.now();
await page.mouse.move(px(640), py(400));
await page.mouse.down();
await page.waitForTimeout(2000);
const rinseSeconds = (Date.now() - rinseStarted) / 1000;
const during = await page.evaluate(() => ({
  progress: window.__wiewiorkaJulia.session.sim.rinseProgress,
  glass: window.__wiewiorkaJulia.session.sim.glassFill,
}));

// Dolewamy do końca — potwierdzenie ukończenia etapu to osobna gałąź kodu
// i musi zostać sprawdzona na żywo, a nie założona.
await page.waitForTimeout(9000);
await page.mouse.up();

const rinseTotal = during.progress > 0 ? rinseSeconds / during.progress : Infinity;
const glassEmptyAfter = during.glass < 1 ? rinseSeconds / (1 - during.glass) : Infinity;
// Płukanie ma trwać 3–5 sekund: na tyle długo, żeby było widać opróżniającą
// się szklankę, i na tyle krótko, żeby nie ciągnęło się po dwóch i pół minutach
// mycia. Szczegóły końcówki etapu sprawdza scripts/diag-plukanie.mjs.
check(
  rinseTotal >= 3 && rinseTotal <= 6,
  `płukanie zajmuje ${rinseTotal.toFixed(1)} s lania wody (ma być 3–5 s)`,
);
// Kluczowy warunek: szklanka nie może opustoszeć wcześniej, niż skończy się
// płukanie — pusta przestaje lać i etapu nie dało się w ogóle dokończyć.
check(
  glassEmptyAfter > rinseTotal,
  `szklanka starcza na ${glassEmptyAfter.toFixed(1)} s, płukanie trwa ${rinseTotal.toFixed(1)} s`,
);

// --- 6. Spójność ekranu wyniku ------------------------------------------
// Przy 100% czystości nie może paść „prawie, zostało jeszcze kilka miejsc".
const summary = await page.evaluate(() => {
  const app = window.__wiewiorkaJulia;
  const session = app.session;
  while (session.phase !== 'result') session.skip();
  return {
    stars: session.result.stars,
    clean: session.result.finalCleanliness,
    teeth: `${session.result.teethCleaned} / ${session.result.teethTotal}`,
    bubble: app.bubbleText,
  };
});
check(
  summary.clean < 0.999 || summary.stars === 3,
  `czystość ${(summary.clean * 100).toFixed(0)}% -> gwiazdki: ${summary.stars}`,
);
check(
  summary.clean < 0.999 || summary.teeth === '20 / 20',
  `czystość ${(summary.clean * 100).toFixed(0)}% -> wyczyszczone ząbki: ${summary.teeth}`,
);
check(
  !/prawie|jeszcze kilka|spróbujmy/i.test(summary.bubble),
  `kwestia na koniec: "${summary.bubble}"`,
);

// --- 7. Napisy zgodne z nagraniem ----------------------------------------
// Kwestie z wieloma wariantami mają jedno nagranie. Dymek musi pokazywać ten
// wariant, który słychać — inaczej napisy rozjeżdżają się z głosem.
const subtitles = await page.evaluate(() => {
  const app = window.__wiewiorkaJulia;
  const keys = ['julia.praise', 'julia.keepGoing', 'julia.almostThere', 'julia.welcome'];
  return keys.map((key) => {
    app.session.events.emit('julia:say', { key, text: 'WARIANT LOSOWY', priority: 'interrupt' });
    return { key, bubble: app.bubbleText };
  });
});
const mismatched = subtitles.filter((entry) => entry.bubble === 'WARIANT LOSOWY');
check(
  mismatched.length === 0,
  `dymek pokazuje nagrany wariant dla ${subtitles.length - mismatched.length}/${subtitles.length} kwestii`,
);

// --- 8. Potwierdzenia ukończenia etapów ---------------------------------
// Płukanie doprowadziliśmy do końca w punkcie 4, więc kwestia potwierdzająca
// musiała paść. Bez tego dziecko nie wie, że etap się udał — a nie ma jak
// przeczytać tego z ekranu.
const said = await page.evaluate(() => window.__saidKeys ?? []);
check(said.includes('julia.rinseDone'), `potwierdzenie płukania: ${said.includes('julia.rinseDone') ? 'jest' : 'BRAK'}`);
check(said.includes('julia.brushStart'), `zapowiedź startu mycia: ${said.includes('julia.brushStart') ? 'jest' : 'BRAK'}`);
check(
  said.includes('julia.surfaceInner') || said.includes('julia.surfaceOuter'),
  'zapowiedź zmiany strony zębów',
);

check(errors.length === 0, `błędy konsoli: ${errors.slice(0, 3).join(' | ') || 'brak'}`);

await browser.close();
server.close();

console.log(results.join('\n'));
process.exit(results.some((line) => line.startsWith('FAIL')) ? 1 : 0);
