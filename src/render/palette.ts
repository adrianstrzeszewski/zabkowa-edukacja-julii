/**
 * Paleta, typografia i wspólne prymitywy rysowania.
 *
 * KIERUNEK WIZUALNY: miękka bajka dla przedszkolaka.
 *
 * Trzy zasady, które trzymają całość razem:
 *  1. Żadnej czerni i żadnego granatu. Kontury są ciepłym brązem (`ink`),
 *     bo czarna kreska na pastelu wygląda technicznie i twardo.
 *  2. Wszystko ma gruby, zaokrąglony kontur — tak rysuje się bajki dla dzieci
 *     i tak elementy czytają się na małym ekranie tabletu.
 *  3. Kolory pastelowe o wysokiej jasności; nasycenie zostawiamy dla akcentów,
 *     żeby wzrok szedł tam, gdzie trzeba działać.
 *
 * Wydzielone z kodu rysującego, bo to jedyna warstwa, którą fundacja będzie
 * chciała dopasować do własnej identyfikacji wizualnej.
 */
export const PALETTE = {
  // --- tło -----------------------------------------------------------------
  skyTop: '#bfeaf7',
  skyMid: '#dff3f7',
  skyBottom: '#fdf1e0',
  bubble: 'rgba(255, 255, 255, 0.45)',
  sun: '#ffe8a3',

  // --- kontur --------------------------------------------------------------
  /** Ciepły brąz zamiast czerni — miękka kreska rysunkowa. */
  ink: '#7a5340',
  inkSoft: 'rgba(122, 83, 64, 0.35)',

  // --- buzia ---------------------------------------------------------------
  lip: '#ff9fb0',
  lipLight: '#ffc3ce',
  lipDark: '#f07f95',
  mouthInterior: '#c2596d',
  throat: '#a8455c',

  gum: '#ff9aae',
  gumShadow: '#f5849b',
  gumHighlight: '#ffc0cd',

  toothBase: '#fffdf8',
  toothShadow: '#f2e9dc',
  toothEdge: '#e6d8c6',

  tongue: '#ff9aa8',
  tongueLight: '#ffb5be',
  tongueCoat: '#e0d3a8',

  // --- rekwizyty i efekty --------------------------------------------------
  paste: '#7fd8ef',
  pasteAlt: '#ffffff',
  foam: '#f6fdff',
  water: '#9fdff7',
  // Jasny fiolet, a nie róż: różowy wywoływacz zlewał się z dziąsłem
  // (`gum` = #ff9aae) i dziecko nie widziało, gdzie faktycznie została płytka.
  disclose: '#a97ae8',

  // --- interfejs -----------------------------------------------------------
  panel: 'rgba(255, 255, 255, 0.94)',
  panelShadow: 'rgba(122, 83, 64, 0.22)',
  text: '#6a4634',
  textMuted: '#a1826f',
  accent: '#ffd166',
  accentDark: '#e8ab2e',
  success: '#8fe3a4',
  successDark: '#5cc178',
  danger: '#ffa48c',

  julia: {
    fur: '#e8964a',
    furLight: '#f8b972',
    furDark: '#cf7a33',
    belly: '#fff0d9',
    ear: '#f8b972',
    earInner: '#ffc9b0',
    nose: '#8a5a3c',
    eye: '#4b3226',
  },
} as const;

export const FONTS = {
  display: '800 {size}px "Nunito", "Baloo 2", "Segoe UI", system-ui, sans-serif',
  body: '700 {size}px "Nunito", "Baloo 2", "Segoe UI", system-ui, sans-serif',
} as const;

export const font = (size: number, weight: keyof typeof FONTS = 'body'): string =>
  FONTS[weight].replace('{size}', String(size));

/** Zaokrąglony prostokąt — używany w całym interfejsie, więc jedna implementacja. */
export function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Ustawia gruby, zaokrąglony kontur w kolorze tuszu.
 * Wywoływane przed każdym `stroke()` w scenie — dzięki temu kreska jest
 * spójna w całej grze, a jej grubość zmienia się w jednym miejscu.
 */
export function inkStroke(ctx: CanvasRenderingContext2D, width = 5): void {
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
}

/** Miękki cień pod elementem interfejsu. Zawsze zdejmowany przez `clearShadow`. */
export function softShadow(ctx: CanvasRenderingContext2D, blur = 16, offsetY = 6): void {
  ctx.shadowColor = PALETTE.panelShadow;
  ctx.shadowBlur = blur;
  ctx.shadowOffsetY = offsetY;
}

export function clearShadow(ctx: CanvasRenderingContext2D): void {
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
}
