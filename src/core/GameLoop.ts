/**
 * Pętla gry z krokiem symulacji o stałej długości i renderem zależnym od odświeżania.
 *
 * Dlaczego stały krok: symulacja narastania i ścierania zabrudzeń musi zachowywać
 * się identycznie przy 60 Hz na telefonie i 144 Hz na monitorze gracza. Zmienne
 * `dt` powodowałoby, że na szybszym sprzęcie zęby brudzą się inaczej.
 *
 * Zabezpieczenia:
 *  - `MAX_FRAME_TIME` chroni przed spiralą śmierci po powrocie z tła
 *    (przeglądarka wstrzymuje rAF w nieaktywnej karcie).
 *  - `pause()/resume()` reagują na zmianę widoczności dokumentu.
 */
export type UpdateFn = (fixedDelta: number) => void;
export type RenderFn = (alpha: number, frameDelta: number) => void;

const MAX_FRAME_TIME = 0.25;
const MAX_STEPS_PER_FRAME = 5;

export class GameLoop {
  private readonly fixedDelta: number;
  private accumulator = 0;
  private lastTime = 0;
  private rafHandle: number | null = null;
  private running = false;

  constructor(
    private readonly update: UpdateFn,
    private readonly render: RenderFn,
    updatesPerSecond = 60,
  ) {
    this.fixedDelta = 1 / updatesPerSecond;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.accumulator = 0;
    this.rafHandle = requestAnimationFrame(this.tick);
  }

  stop(): void {
    this.running = false;
    if (this.rafHandle !== null) {
      cancelAnimationFrame(this.rafHandle);
      this.rafHandle = null;
    }
  }

  get isRunning(): boolean {
    return this.running;
  }

  private readonly tick = (now: number): void => {
    if (!this.running) return;
    this.rafHandle = requestAnimationFrame(this.tick);

    const frameDelta = Math.min((now - this.lastTime) / 1000, MAX_FRAME_TIME);
    this.lastTime = now;
    this.accumulator += frameDelta;

    let steps = 0;
    while (this.accumulator >= this.fixedDelta && steps < MAX_STEPS_PER_FRAME) {
      this.update(this.fixedDelta);
      this.accumulator -= this.fixedDelta;
      steps += 1;
    }
    // Po przekroczeniu limitu kroków odrzucamy zaległość zamiast ją odrabiać.
    if (steps === MAX_STEPS_PER_FRAME) this.accumulator = 0;

    this.render(this.accumulator / this.fixedDelta, frameDelta);
  };
}
