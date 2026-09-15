/**
 * Deterministyczny generator liczb pseudolosowych (mulberry32).
 *
 * Powód użycia zamiast `Math.random()`: rozmieszczenie zabrudzeń musi być
 * odtwarzalne. Dzięki temu da się zreprodukować zgłoszony błąd, napisać
 * powtarzalne testy i — docelowo — przygotować identyczne poziomy dla
 * wszystkich dzieci w tej samej lekcji.
 */
export class Random {
  private state: number;

  constructor(seed: number = 0x9e3779b9) {
    this.state = seed >>> 0;
  }

  /** Liczba z przedziału [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Liczba zmiennoprzecinkowa z przedziału [min, max). */
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  /** Liczba całkowita z przedziału [min, max). */
  int(min: number, max: number): number {
    return Math.floor(this.range(min, max));
  }

  /** Losowy element tablicy; `undefined` dla tablicy pustej. */
  pick<T>(items: readonly T[]): T | undefined {
    if (items.length === 0) return undefined;
    return items[this.int(0, items.length)];
  }

  /** Przywraca generator do znanego stanu (np. na start nowej rundy). */
  reseed(seed: number): void {
    this.state = seed >>> 0;
  }
}
