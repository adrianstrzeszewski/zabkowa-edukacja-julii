/**
 * Generuje `public/assets/voice/manifest.json` na podstawie zawartości katalogu.
 *
 * DLACZEGO MANIFEST W OGÓLE ISTNIEJE
 * ----------------------------------
 * Gra odtwarza wyłącznie nagrania wymienione w manifeście. Wcześniej próbowała
 * pobrać plik dla każdej kwestii i czekała na błąd — konsola zapełniała się
 * czterysetkami, przez co prawdziwe błędy ginęły w szumie.
 *
 * Ręcznie utrzymywana lista rozjeżdżała się z katalogiem przy każdym wgraniu
 * nagrań, więc powstaje automatycznie: źródłem prawdy są pliki na dysku.
 *
 * Uruchomienie: node scripts/build-voice-manifest.mjs
 */
import { readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const VOICE_DIR = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'public', 'assets', 'voice');

const files = (await readdir(VOICE_DIR))
  .filter((name) => name.toLowerCase().endsWith('.mp3'))
  .sort((a, b) => a.localeCompare(b, 'pl'));

await writeFile(join(VOICE_DIR, 'manifest.json'), `${JSON.stringify({ files }, null, 2)}\n`, 'utf8');

console.log(`manifest.json: ${files.length} nagrań`);
