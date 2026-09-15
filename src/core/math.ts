/** Podstawowe funkcje matematyczne używane w symulacji i renderze. */

export interface Vec2 {
  x: number;
  y: number;
}

export const clamp = (value: number, min: number, max: number): number =>
  value < min ? min : value > max ? max : value;

export const clamp01 = (value: number): number => clamp(value, 0, 1);

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Odwzorowuje wartość z zakresu [inMin, inMax] na [0, 1] z obcięciem. */
export const normalize = (value: number, inMin: number, inMax: number): number =>
  inMax === inMin ? 0 : clamp01((value - inMin) / (inMax - inMin));

export const distance = (ax: number, ay: number, bx: number, by: number): number =>
  Math.hypot(bx - ax, by - ay);

/** Wygładzenie Hermite'a — miękkie przejścia bez skoków pochodnej. */
export const smoothstep = (edge0: number, edge1: number, x: number): number => {
  const t = normalize(x, edge0, edge1);
  return t * t * (3 - 2 * t);
};

export const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);

export const easeInOutSine = (t: number): number => -(Math.cos(Math.PI * t) - 1) / 2;

/**
 * Wykładnicze wygładzanie niezależne od liczby klatek na sekundę.
 * `halfLife` to czas (w sekundach), po którym różnica maleje o połowę.
 */
export const damp = (current: number, target: number, halfLife: number, dt: number): number => {
  if (halfLife <= 0) return target;
  return target + (current - target) * Math.pow(2, -dt / halfLife);
};
