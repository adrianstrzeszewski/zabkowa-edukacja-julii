import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/**
 * Dwa tryby builda:
 *  - domyślny        -> `dist/` z osobnymi plikami (standardowy deploy na hosting)
 *  - `--mode singlefile` -> jeden samowystarczalny `index.html`
 *                           (wygodne do wrzucenia na dowolny CMS albo do <iframe>)
 */
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'singlefile' ? [viteSingleFile()] : [],
  /**
   * W trybie jednoplikowym nie kopiujemy `public/` — nagrania trafiają do
   * dokumentu jako data URI (`scripts/embed-voice.mjs`), a katalog obok HTML-a
   * przeczyłby idei "jeden plik do wrzucenia gdziekolwiek".
   */
  publicDir: mode === 'singlefile' ? false : 'public',
  build: {
    target: 'es2020',
    outDir: mode === 'singlefile' ? 'dist-single' : 'dist',
    emptyOutDir: true,
    cssCodeSplit: false,
    assetsInlineLimit: mode === 'singlefile' ? 100_000_000 : 4096,
  },
}));
