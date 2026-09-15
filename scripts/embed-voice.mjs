/**
 * Wkleja nagrania Julii do buildu jednoplikowego (`dist-single/index.html`).
 *
 * PO CO
 * -----
 * Plik z `dist-single/` ma działać sam: wrzucony do CMS-a, do `<iframe>` albo
 * otwarty z dysku (`file://`). W żadnym z tych przypadków nie ma obok katalogu
 * `assets/voice/`, a przy `file://` odpada nawet pobranie manifestu. Nagrania
 * muszą więc być w samym dokumencie — jako data URI w `window.__JULIA_VOICE__`.
 *
 * DLACZEGO PRZEKODOWUJEMY
 * -----------------------
 * Nagrania źródłowe to 192 kb/s mono, czyli ok. 1,8 MB na komplet — po base64
 * rosną o kolejną jedną trzecią. Dla mowy 64 kb/s jest nieodróżnialne słuchowo,
 * a plik wynikowy schodzi poniżej megabajta. Katalog `public/` zostaje
 * nietknięty: build standardowy serwuje oryginały i pobiera je na żądanie.
 *
 * Brak `ffmpeg` nie jest błędem — wtedy wklejamy oryginały i mówimy o tym
 * wprost, bo cichy powrót do wersji cięższej byłby niespodzianką przy deployu.
 *
 * Uruchomienie: node scripts/embed-voice.mjs
 */
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const VOICE_DIR = join(ROOT, 'public', 'assets', 'voice');
const TARGET = join(ROOT, 'dist-single', 'index.html');

/** Przepustowość docelowa dla mowy. Wyżej nie słychać różnicy, niżej słychać. */
const BITRATE = '64k';

const hasFfmpeg = await run('ffmpeg', ['-version']).then(
  () => true,
  () => false,
);

const names = (await readdir(VOICE_DIR))
  .filter((name) => name.toLowerCase().endsWith('.mp3'))
  .sort((a, b) => a.localeCompare(b, 'pl'));

if (names.length === 0) {
  console.log('embed-voice: brak nagrań, pomijam');
  process.exit(0);
}

const workDir = hasFfmpeg ? await mkdtemp(join(tmpdir(), 'julia-voice-')) : null;
const pack = {};
let bytes = 0;

for (const name of names) {
  const source = join(VOICE_DIR, name);
  let buffer;

  if (workDir) {
    const compressed = join(workDir, name);
    await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', source, '-codec:a', 'libmp3lame', '-b:a', BITRATE, '-ac', '1', compressed]);
    buffer = await readFile(compressed);
  } else {
    buffer = await readFile(source);
  }

  bytes += buffer.byteLength;
  pack[basename(name, '.mp3')] = `data:audio/mpeg;base64,${buffer.toString('base64')}`;
}

if (workDir) await rm(workDir, { recursive: true, force: true });

const html = await readFile(TARGET, 'utf8');
if (!html.includes('</head>')) throw new Error('dist-single/index.html bez sekcji <head> — build się zmienił');

// JSON.stringify na całym obiekcie: gwarantuje poprawne cudzysłowy i ucieczki.
// `</script` rozbijamy, bo parser HTML zamknąłby na nim znacznik.
const payload = JSON.stringify(pack).replace(/<\/script/gi, '<\\/script');
const tag = `<script>window.__JULIA_VOICE__=${payload};</script>`;

await writeFile(TARGET, html.replace('</head>', `${tag}\n</head>`), 'utf8');

const mb = (n) => `${(n / 1024 / 1024).toFixed(2)} MB`;
console.log(
  `embed-voice: ${names.length} nagrań, ${mb(bytes)} audio` +
    `${hasFfmpeg ? ` (przekodowane do ${BITRATE})` : ' (BEZ ffmpeg — oryginalna jakość i rozmiar)'}`,
);
