import { GAME_CONFIG } from '../config/gameConfig';
import { clamp01 } from '../core/math';
import type { Random } from '../core/random';

/**
 * Warstwa piany z pasty.
 *
 * Technicznie działa tak samo jak {@link DirtField}: maska w połowie
 * rozdzielczości, malowana miękkimi plamami. Różnica jest w cyklu życia —
 * piana nie narasta sama, tylko powstaje pod pracującym włosiem i stale opada.
 *
 * Rola w projekcie gry: to jedyna natychmiastowa, wizualna nagroda za
 * prawidłowy ruch szczoteczką, a jednocześnie powód, dla którego na końcu
 * trzeba wypłukać usta. Bez niej etap płukania byłby sztuczny.
 */
export class FoamField {
  readonly maskWidth: number;
  readonly maskHeight: number;
  readonly maskScale: number;

  private readonly ctx: CanvasRenderingContext2D;

  /** Zgrubna miara ilości piany 0..1, aktualizowana bez odczytu pikseli. */
  private amountEstimate = 0;

  constructor() {
    this.maskScale = GAME_CONFIG.dirtMaskScale;
    this.maskWidth = Math.round(1280 * this.maskScale);
    this.maskHeight = Math.round(720 * this.maskScale);

    const canvas = document.createElement('canvas');
    canvas.width = this.maskWidth;
    canvas.height = this.maskHeight;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) throw new Error('Brak kontekstu 2D dla warstwy piany.');
    this.ctx = ctx;
  }

  get canvas(): HTMLCanvasElement {
    return this.ctx.canvas;
  }

  /** Szacunkowa ilość piany 0..1 — steruje podpowiedzią o płukaniu. */
  get amount(): number {
    return this.amountEstimate;
  }

  reset(): void {
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.globalCompositeOperation = 'source-over';
    this.ctx.clearRect(0, 0, this.maskWidth, this.maskHeight);
    this.amountEstimate = 0;
  }

  /**
   * Dokłada pianę wzdłuż odcinka ruchu szczoteczki.
   * @param strength 0..1 — zwykle ładunek pasty przemnożony przez energię ruchu
   */
  addAlongSegment(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    radius: number,
    strength: number,
    rng: Random,
  ): void {
    if (strength <= 0.001) return;

    const s = this.maskScale;
    const spacing = GAME_CONFIG.brush.maxStampSpacing * 2 * s;
    const x0 = fromX * s;
    const y0 = fromY * s;
    const length = Math.hypot(toX * s - x0, toY * s - y0);
    const steps = Math.min(24, Math.max(1, Math.ceil(length / spacing)));

    const [minR, maxR] = GAME_CONFIG.foam.blobRadius;
    const alpha = clamp01(GAME_CONFIG.foam.buildPerStamp * strength);

    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.globalCompositeOperation = 'source-over';

    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const px = x0 + (toX * s - x0) * t + rng.range(-radius * s * 0.3, radius * s * 0.3);
      const py = y0 + (toY * s - y0) * t + rng.range(-radius * s * 0.3, radius * s * 0.3);
      const r = rng.range(minR, maxR) * s;

      const gradient = this.ctx.createRadialGradient(px, py, 0, px, py, r);
      gradient.addColorStop(0, `rgba(255,255,255,${alpha})`);
      gradient.addColorStop(0.55, `rgba(248,252,255,${alpha * 0.68})`);
      gradient.addColorStop(1, 'rgba(240,248,255,0)');

      this.ctx.fillStyle = gradient;
      this.ctx.beginPath();
      this.ctx.arc(px, py, r, 0, Math.PI * 2);
      this.ctx.fill();
    }

    this.amountEstimate = clamp01(this.amountEstimate + alpha * (steps + 1) * 0.06);
  }

  /** Opadanie piany. `rinsing` włącza przyspieszone zmywanie wodą. */
  update(dt: number, rinsing: boolean): void {
    const rate = rinsing
      ? GAME_CONFIG.foam.rinseDecayPerSecond
      : GAME_CONFIG.foam.decayPerSecond;
    const fade = clamp01(rate * dt);
    if (fade <= 0.0001) return;

    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.globalCompositeOperation = 'destination-out';
    this.ctx.fillStyle = `rgba(0,0,0,${fade})`;
    this.ctx.fillRect(0, 0, this.maskWidth, this.maskHeight);
    this.ctx.globalCompositeOperation = 'source-over';

    this.amountEstimate = Math.max(0, this.amountEstimate - rate * dt * 0.9);
  }
}
