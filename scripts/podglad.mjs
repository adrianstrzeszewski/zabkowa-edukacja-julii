/**
 * Karta podglądu linku (`public/podglad.png`).
 *
 * Gra będzie krążyć wśród rodziców i przedszkoli przez komunikatory, a link
 * bez podglądu wygląda w wiadomości jak spam. Zrzut robimy z prawdziwej gry,
 * nie z grafiki rysowanej osobno — inaczej podgląd zacząłby kłamać przy
 * pierwszej zmianie wyglądu ekranu tytułowego.
 *
 * Rozmiar 1200×630 to format, którego oczekują WhatsApp, Messenger i Facebook.
 *
 * Uruchomienie: node scripts/podglad.mjs   (wymaga wcześniejszego `npm run build`)
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = normalize(join(fileURLToPath(new URL('.', import.meta.url)), '..', 'dist'));
const OUT = normalize(join(fileURLToPath(new URL('.', import.meta.url)), '..', 'public', 'podglad.png'));
const PORT = 4190;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
};

const server = createServer(async (req, res) => {
  try {
    const url = (req.url ?? '/').split('?')[0];
    const path = join(ROOT, url === '/' ? 'index.html' : url);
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
  args: ['--use-gl=swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(900);
await page.screenshot({ path: OUT });

await browser.close();
server.close();
console.log(`Podgląd zapisany: ${OUT}`);
