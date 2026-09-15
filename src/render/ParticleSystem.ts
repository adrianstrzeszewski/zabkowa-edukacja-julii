import { clamp01 } from '../core/math';
import type { Random } from '../core/random';
import { PALETTE } from './palette';

/**
 * Lekki system cząsteczek: iskierki czystości, bąbelki piany i krople wody.
 *
 * Implementacja świadomie oparta na tablicach typowanych i puli obiektów
 * o stałym rozmiarze. Nie tworzymy obiektów w pętli klatki, bo na tanim
 * tablecie odśmiecanie pamięci objawia się dokładnie tym, czego tu nie chcemy —
 * szarpaniem w momencie, gdy dziecko szoruje najintensywniej.
 */

export type ParticleKind = 0 | 1 | 2;
export const PARTICLE_SPARKLE: ParticleKind = 0;
export const PARTICLE_FOAM: ParticleKind = 1;
export const PARTICLE_WATER: ParticleKind = 2;

const MAX_PARTICLES = 220;

export class ParticleSystem {
  private readonly x = new Float32Array(MAX_PARTICLES);
  private readonly y = new Float32Array(MAX_PARTICLES);
  private readonly vx = new Float32Array(MAX_PARTICLES);
  private readonly vy = new Float32Array(MAX_PARTICLES);
  private readonly life = new Float32Array(MAX_PARTICLES);
  private readonly maxLife = new Float32Array(MAX_PARTICLES);
  private readonly size = new Float32Array(MAX_PARTICLES);
  private readonly kind = new Uint8Array(MAX_PARTICLES);

  /** Wskaźnik pierścieniowy — najstarsza cząsteczka jest nadpisywana. */
  private cursor = 0;

  spawn(
    kind: ParticleKind,
    x: number,
    y: number,
    rng: Random,
    count = 1,
    speedScale = 1,
  ): void {
    for (let i = 0; i < count; i += 1) {
      const index = this.cursor;
      this.cursor = (this.cursor + 1) % MAX_PARTICLES;

      const angle = rng.next() * Math.PI * 2;
      const speed = rng.range(20, 120) * speedScale;

      this.x[index] = x + rng.range(-8, 8);
      this.y[index] = y + rng.range(-8, 8);
      this.vx[index] = Math.cos(angle) * speed;
      this.vy[index] = Math.sin(angle) * speed - (kind === PARTICLE_WATER ? -140 : 40);
      this.kind[index] = kind;

      const life = kind === PARTICLE_SPARKLE ? rng.range(0.4, 0.8) : rng.range(0.6, 1.4);
      this.life[index] = life;
      this.maxLife[index] = life;
      this.size[index] = kind === PARTICLE_SPARKLE ? rng.range(4, 9) : rng.range(6, 16);
    }
  }

  update(dt: number): void {
    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      if (this.life[i]! <= 0) continue;

      this.life[i] -= dt;
      this.x[i] += this.vx[i]! * dt;
      this.y[i] += this.vy[i]! * dt;

      // Bąbelki wypływają do góry, krople wody opadają, iskierki zwalniają.
      const gravity = this.kind[i] === PARTICLE_WATER ? 900 : -60;
      this.vy[i] += gravity * dt;
      this.vx[i] *= 1 - Math.min(1, dt * 2.2);
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      const life = this.life[i]!;
      if (life <= 0) continue;

      const t = clamp01(life / this.maxLife[i]!);
      const px = this.x[i]!;
      const py = this.y[i]!;
      const radius = this.size[i]! * (this.kind[i] === PARTICLE_SPARKLE ? t : 1);

      switch (this.kind[i]) {
        case PARTICLE_SPARKLE:
          this.drawSparkle(ctx, px, py, radius, t);
          break;
        case PARTICLE_FOAM:
          ctx.globalAlpha = t * 0.75;
          ctx.fillStyle = PALETTE.foam;
          ctx.beginPath();
          ctx.arc(px, py, radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = t * 0.5;
          ctx.strokeStyle = 'rgba(255,255,255,0.9)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          break;
        default:
          ctx.globalAlpha = t * 0.8;
          ctx.fillStyle = PALETTE.water;
          ctx.beginPath();
          ctx.ellipse(px, py, radius * 0.5, radius, 0, 0, Math.PI * 2);
          ctx.fill();
          break;
      }
    }
    ctx.restore();
  }

  clear(): void {
    this.life.fill(0);
  }

  /** Czterokrotna gwiazdka — czytelniejsza niż kropka przy małym rozmiarze. */
  private drawSparkle(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    alpha: number,
  ): void {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (let i = 0; i < 4; i += 1) {
      const angle = (Math.PI / 2) * i;
      const nextAngle = angle + Math.PI / 4;
      ctx.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
      ctx.lineTo(x + Math.cos(nextAngle) * radius * 0.32, y + Math.sin(nextAngle) * radius * 0.32);
    }
    ctx.closePath();
    ctx.fill();
  }
}
