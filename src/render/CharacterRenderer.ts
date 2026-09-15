import { clamp01, damp } from '../core/math';
import { PALETTE, inkStroke } from './palette';

/**
 * Warstwa postaci — Wiewiórka Julia.
 *
 * KLUCZOWA DECYZJA ARCHITEKTONICZNA
 * ---------------------------------
 * Julia jest maskotką Fundacji Wiewiórki Julii, więc docelowo w grze ma
 * wystąpić OFICJALNA grafika fundacji, a nie rysunek wygenerowany kodem.
 * Dlatego postać schowana jest za interfejsem: podmiana wersji proceduralnej
 * na sprite'y albo animację nie dotyka ani logiki gry, ani reszty renderu.
 * Wystarczy podać inną implementację przy tworzeniu {@link Renderer}.
 *
 * Wersja proceduralna pełni funkcję zastępczą — pozwala testować grę
 * z dziećmi, zanim assety będą gotowe.
 */

export type JuliaMood = 'idle' | 'happy' | 'concerned' | 'cheer';

export interface CharacterRenderer {
  update(dt: number, mood: JuliaMood): void;
  /** Rysuje postać wyśrodkowaną w punkcie (x, y). */
  render(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number): void;
}

/** Rysowana kodem wersja zastępcza: wektorowa, ostra na każdym ekranie, ~0 KB. */
export class ProceduralJulia implements CharacterRenderer {
  private time = 0;
  private mood: JuliaMood = 'idle';
  private blinkTimer = 2.4;
  private blink = 0;
  private bob = 0;
  private cheer = 0;

  update(dt: number, mood: JuliaMood): void {
    this.time += dt;
    this.mood = mood;

    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkTimer = 2.2 + Math.random() * 2.8;
      this.blink = 1;
    }
    this.blink = Math.max(0, this.blink - dt * 7);

    this.bob = Math.sin(this.time * 2.1) * 4;
    this.cheer = damp(this.cheer, mood === 'cheer' ? 1 : 0, 0.15, dt);
  }

  render(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
    ctx.save();
    ctx.translate(x, y + this.bob - this.cheer * 14);
    ctx.scale(scale, scale);

    this.drawTail(ctx);
    this.drawBody(ctx);
    this.drawHead(ctx);

    ctx.restore();
  }

  // ---------------------------------------------------------------- części

  private drawTail(ctx: CanvasRenderingContext2D): void {
    const sway = Math.sin(this.time * 1.6) * 0.12;

    ctx.save();
    // Ogon zawinięty w PRAWO, za plecami — po lewej stronie ekranu nie ma
    // na niego miejsca, a wychodził poza kadr.
    ctx.translate(46, 4);
    ctx.rotate(sway);

    const gradient = ctx.createLinearGradient(10, -90, 80, 60);
    gradient.addColorStop(0, PALETTE.julia.furLight);
    gradient.addColorStop(1, PALETTE.julia.fur);
    ctx.fillStyle = gradient;

    // Ogon: łuk zawinięty nad grzbietem, zwężający się ku nasadzie.
    ctx.beginPath();
    ctx.moveTo(0, 44);
    ctx.bezierCurveTo(62, 40, 82, -34, 38, -78);
    ctx.bezierCurveTo(8, -104, -26, -78, -20, -46);
    ctx.bezierCurveTo(-14, -20, 8, -16, 6, 12);
    ctx.closePath();
    ctx.fill();
    inkStroke(ctx, 5);
    ctx.stroke();
    ctx.restore();
  }

  private drawBody(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = PALETTE.julia.fur;
    ctx.beginPath();
    ctx.ellipse(0, 34, 46, 52, 0, 0, Math.PI * 2);
    ctx.fill();
    inkStroke(ctx, 5);
    ctx.stroke();

    ctx.fillStyle = PALETTE.julia.belly;
    ctx.beginPath();
    ctx.ellipse(2, 42, 30, 38, 0, 0, Math.PI * 2);
    ctx.fill();
    inkStroke(ctx, 3.5);
    ctx.stroke();

    // Łapki
    ctx.fillStyle = PALETTE.julia.furLight;
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.ellipse(side * 34, 62, 14, 11, side * 0.3, 0, Math.PI * 2);
      ctx.fill();
      inkStroke(ctx, 4);
      ctx.stroke();
    }
  }

  private drawHead(ctx: CanvasRenderingContext2D): void {
    const tilt = Math.sin(this.time * 1.3) * 0.05;

    ctx.save();
    ctx.translate(0, -34);
    ctx.rotate(tilt);

    // Uszy z różowym wnętrzem — najprostszy sposób na "uroczą" postać.
    for (const side of [-1, 1] as const) {
      ctx.fillStyle = PALETTE.julia.ear;
      ctx.beginPath();
      ctx.ellipse(side * 30, -36, 16, 24, side * 0.35, 0, Math.PI * 2);
      ctx.fill();
      inkStroke(ctx, 4.5);
      ctx.stroke();

      ctx.fillStyle = PALETTE.julia.earInner;
      ctx.beginPath();
      ctx.ellipse(side * 30, -34, 8, 14, side * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }

    // Głowa
    const gradient = ctx.createRadialGradient(-10, -12, 8, 0, 0, 54);
    gradient.addColorStop(0, PALETTE.julia.furLight);
    gradient.addColorStop(1, PALETTE.julia.fur);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.ellipse(0, 0, 50, 46, 0, 0, Math.PI * 2);
    ctx.fill();
    inkStroke(ctx, 5);
    ctx.stroke();

    // Pyszczek
    ctx.fillStyle = PALETTE.julia.belly;
    ctx.beginPath();
    ctx.ellipse(0, 16, 27, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    inkStroke(ctx, 3.5);
    ctx.stroke();

    this.drawEyes(ctx);

    // Nosek
    ctx.fillStyle = PALETTE.julia.nose;
    ctx.beginPath();
    ctx.ellipse(0, 6, 8, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();

    this.drawMouth(ctx);

    // Rumieńce
    ctx.fillStyle = 'rgba(232, 120, 130, 0.35)';
    ctx.beginPath();
    ctx.ellipse(-30, 12, 11, 7, 0, 0, Math.PI * 2);
    ctx.ellipse(30, 12, 11, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawEyes(ctx: CanvasRenderingContext2D): void {
    const openness = 1 - clamp01(this.blink);
    const happy = this.mood === 'happy' || this.mood === 'cheer';

    for (const side of [-1, 1] as const) {
      const ex = side * 17;
      const ey = -6;

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ex, ey, 12, 13 * openness + 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      inkStroke(ctx, 3);
      ctx.stroke();

      if (openness > 0.2) {
        ctx.fillStyle = PALETTE.julia.eye;
        ctx.beginPath();
        ctx.ellipse(ex + side * 1.5, ey + (happy ? 1 : 0), 6, 7 * openness, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex + side * 3, ey - 3, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawMouth(ctx: CanvasRenderingContext2D): void {
    inkStroke(ctx, 4);
    ctx.beginPath();

    if (this.mood === 'concerned') {
      ctx.moveTo(-9, 22);
      ctx.quadraticCurveTo(0, 17, 9, 22);
    } else {
      const openMouth = this.mood === 'cheer' ? 8 : 4;
      ctx.moveTo(-11, 17);
      ctx.quadraticCurveTo(0, 17 + openMouth + 6, 11, 17);
    }
    ctx.stroke();
  }
}

/**
 * Implementacja dla oficjalnych assetów fundacji.
 *
 * Przyjmuje gotowy obrazek (PNG/SVG/atlas klatek) i rysuje go w tym samym
 * miejscu, w którym stała wersja proceduralna. Jeśli assety mają animację
 * poklatkową, wystarczy rozszerzyć `frames` o mapę nastrój -> zakres klatek.
 */
export class SpriteCharacter implements CharacterRenderer {
  private time = 0;
  private mood: JuliaMood = 'idle';

  constructor(
    private readonly image: CanvasImageSource,
    private readonly frameWidth: number,
    private readonly frameHeight: number,
    private readonly frames: Readonly<Record<JuliaMood, number>> = {
      idle: 0,
      happy: 0,
      concerned: 0,
      cheer: 0,
    },
  ) {}

  update(dt: number, mood: JuliaMood): void {
    this.time += dt;
    this.mood = mood;
  }

  render(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
    const frame = this.frames[this.mood];
    const bob = Math.sin(this.time * 2.1) * 4;

    ctx.save();
    ctx.translate(x, y + bob);
    ctx.scale(scale, scale);
    ctx.drawImage(
      this.image,
      frame * this.frameWidth,
      0,
      this.frameWidth,
      this.frameHeight,
      -this.frameWidth / 2,
      -this.frameHeight / 2,
      this.frameWidth,
      this.frameHeight,
    );
    ctx.restore();
  }
}
