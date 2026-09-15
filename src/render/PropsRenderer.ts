import { GAME_CONFIG } from '../config/gameConfig';
import { clamp01 } from '../core/math';
import type { BrushModel } from '../domain/BrushModel';
import { MOUTH_CENTER, NOZZLE, PASTE_TUBE, WATER_GLASS } from '../domain/props';
import { PALETTE, font, inkStroke, roundedRect } from './palette';

/**
 * Rekwizyty i narzędzia: tubka pasty, szklanka wody oraz kursor —
 * szczoteczka, nić albo szklanka, zależnie od etapu.
 *
 * Kursor rysujemy sami i ukrywamy systemowy (`cursor: none` w CSS), bo na
 * tablecie żadnego systemowego kursora nie ma, a dziecko musi widzieć
 * dokładnie to samo narzędzie na każdym urządzeniu.
 */

export type ToolKind = 'brush' | 'floss' | 'glass' | 'none';

export class PropsRenderer {
  private time = 0;

  update(dt: number): void {
    this.time += dt;
  }

  // ---------------------------------------------------------------- rekwizyty sceny

  /** Tubka pasty. `highlight` podświetla ją, gdy to jej kolej. */
  drawToothpasteTube(ctx: CanvasRenderingContext2D, highlight: boolean): void {
    const { x, y, width, height } = PASTE_TUBE;

    ctx.save();

    if (highlight) {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 4);
      ctx.strokeStyle = `rgba(255, 209, 102, ${0.4 + pulse * 0.5})`;
      ctx.lineWidth = 5;
      ctx.setLineDash([14, 10]);
      ctx.beginPath();
      ctx.arc(NOZZLE.x, NOZZLE.y, PASTE_TUBE.nozzleRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Wylot
    ctx.fillStyle = '#e9eef2';
    roundedRect(ctx, NOZZLE.x - 18, y - 28, 36, 36, 10);
    ctx.fill();
    inkStroke(ctx, 5);
    ctx.stroke();

    // Korpus
    const body = ctx.createLinearGradient(x, 0, x + width, 0);
    body.addColorStop(0, '#e8f4fb');
    body.addColorStop(0.45, '#ffffff');
    body.addColorStop(1, '#bcd6e6');
    ctx.fillStyle = body;
    roundedRect(ctx, x, y, width, height, 26);
    ctx.fill();
    inkStroke(ctx, 5);
    ctx.stroke();

    // Pasek marki — miejsce na logo fundacji
    ctx.fillStyle = PALETTE.paste;
    roundedRect(ctx, x + 12, y + 44, width - 24, 46, 12);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = font(19, 'display');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PASTA', x + width / 2, y + 68);

    // Zawinięty koniec tubki
    ctx.fillStyle = '#aebfcc';
    roundedRect(ctx, x + 6, y + height - 14, width - 12, 18, 6);
    ctx.fill();

    ctx.restore();
  }

  /** Szklanka wody do płukania. */
  drawWaterGlass(ctx: CanvasRenderingContext2D, highlight: boolean, filled = 1): void {
    const { x, y, width, height } = WATER_GLASS;

    ctx.save();

    if (highlight) {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 4);
      ctx.strokeStyle = `rgba(255, 209, 102, ${0.4 + pulse * 0.5})`;
      ctx.lineWidth = 5;
      ctx.setLineDash([14, 10]);
      roundedRect(ctx, x - 12, y - 12, width + 24, height + 24, 20);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const waterHeight = (height - 26) * clamp01(filled);
    ctx.fillStyle = 'rgba(127, 208, 245, 0.85)';
    roundedRect(ctx, x + 8, y + height - 12 - waterHeight, width - 16, waterHeight, 10);
    ctx.fill();

    // Szkło rysujemy po wodzie, żeby dawało wrażenie przezroczystości.
    roundedRect(ctx, x, y, width, height, 18);
    inkStroke(ctx, 5);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    roundedRect(ctx, x + 10, y + 12, 16, height - 34, 8);
    ctx.fill();

    ctx.restore();
  }

  /**
   * Znacznik pozycji wskaźnika.
   *
   * POWÓD ISTNIENIA: systemowy kursor jest ukryty (`cursor: none`), bo na
   * tablecie i tak go nie ma, a narzędzie rysujemy sami. Problem w tym, że
   * na ekranach bez narzędzia (menu, wynik) NIE BYŁO WIDAĆ NIC — gracz celował
   * w ciemno. Ten pierścień jest rysowany zawsze i w dokładnym miejscu
   * wskaźnika, także wtedy, gdy główka szczoteczki jest przesunięta wyżej
   * (przesunięcie spod palca).
   */
  drawPointer(ctx: CanvasRenderingContext2D, x: number, y: number, pressed: boolean): void {
    const pulse = pressed ? 1 + Math.sin(this.time * 12) * 0.12 : 1;
    const radius = (pressed ? 15 : 12) * pulse;

    ctx.save();

    // Biały pierścień z ciemnym konturem czyta się na każdym tle.
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    inkStroke(ctx, 6);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = pressed ? PALETTE.accent : '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    inkStroke(ctx, 2.5);
    ctx.stroke();

    ctx.restore();
  }

  /** Krąg pokazujący, gdzie dokładnie pracuje włosie. */
  drawBrushTarget(ctx: CanvasRenderingContext2D, brush: BrushModel): void {
    // Ciągły okrąg zamiast animowanej kreski przerywanej: `setLineDash`
    // z ruchomym przesunięciem wymusza ponowną teselację ścieżki w każdej
    // klatce i kosztował ok. 30% wydajności na słabszym sprzęcie.
    ctx.save();
    ctx.globalAlpha = brush.contact ? 0.8 : 0.35;
    ctx.strokeStyle = brush.contact ? PALETTE.accent : '#ffffff';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(brush.x, brush.y, GAME_CONFIG.brush.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // ---------------------------------------------------------------- narzędzie w ręce

  drawTool(
    ctx: CanvasRenderingContext2D,
    tool: ToolKind,
    brush: BrushModel,
    glass: { fill: number; pouring: boolean } = { fill: 1, pouring: false },
  ): void {
    switch (tool) {
      case 'brush':
        this.drawToothbrush(ctx, brush);
        break;
      case 'floss':
        this.drawFloss(ctx, brush);
        break;
      case 'glass':
        this.drawHeldGlass(ctx, brush, glass.fill, glass.pouring);
        break;
      default:
        break;
    }
  }

  private drawToothbrush(ctx: CanvasRenderingContext2D, brush: BrushModel): void {
    const radius = GAME_CONFIG.brush.radius;

    ctx.save();
    ctx.translate(brush.x, brush.y);
    ctx.rotate(brush.tilt + 0.45);

    // Rączka — prowadzi w dół-prawo, żeby nie zasłaniała czyszczonego miejsca.
    const handle = ctx.createLinearGradient(0, 0, 30, 190);
    handle.addColorStop(0, '#4fb3e8');
    handle.addColorStop(1, '#2b7cb8');
    ctx.fillStyle = handle;
    roundedRect(ctx, -14, radius * 0.4, 28, 190, 14);
    ctx.fill();
    inkStroke(ctx, 4.5);
    ctx.stroke();

    // Główka
    ctx.fillStyle = '#fbfdff';
    roundedRect(ctx, -radius * 0.86, -radius * 0.62, radius * 1.72, radius * 1.16, radius * 0.5);
    ctx.fill();
    inkStroke(ctx, 4.5);
    ctx.stroke();

    // Włosie
    ctx.strokeStyle = '#dfe9ee';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    const wiggle = brush.contact ? Math.sin(this.time * 30) * 2 : 0;
    for (let i = -3; i <= 3; i += 1) {
      const bx = i * (radius * 0.22);
      ctx.beginPath();
      ctx.moveTo(bx, -radius * 0.2);
      ctx.lineTo(bx + wiggle * (i % 2 === 0 ? 1 : -1), -radius * 0.78);
      ctx.stroke();
    }

    // Pasta na włosiu
    if (brush.pasteVisual > 0.02) {
      const amount = clamp01(brush.pasteVisual);
      const gradient = ctx.createLinearGradient(0, -radius, 0, -radius * 0.3);
      gradient.addColorStop(0, PALETTE.paste);
      gradient.addColorStop(1, PALETTE.pasteAlt);
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.ellipse(0, -radius * 0.74, radius * 0.7 * amount + 6, 9 * amount + 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawFloss(ctx: CanvasRenderingContext2D, brush: BrushModel): void {
    ctx.save();
    ctx.translate(brush.x, brush.y);

    // Napięta nić między dwoma palcami — czytelny sygnał "ruszaj w pionie".
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-46, 0);
    ctx.lineTo(46, 0);
    ctx.stroke();

    ctx.fillStyle = '#f6f2e8';
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.ellipse(side * 56, 6, 16, 22, side * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.15)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * Szklanka trzymana w ręce.
   *
   * Trzy rzeczy, których brakowało poprzedniej wersji i przez które płukanie
   * wyglądało jak magia:
   *  1. woda UBYWA ze szklanki wraz z laniem,
   *  2. z krawędzi leci widoczny strumień,
   *  3. przechylenie zależy od tego, czy faktycznie lejemy.
   */
  private drawHeldGlass(
    ctx: CanvasRenderingContext2D,
    brush: BrushModel,
    fill: number,
    pouring: boolean,
  ): void {
    const width = 84;
    const height = 112;
    const tilt = pouring ? -1.15 : brush.contact ? -0.75 : -0.12;

    // Strumień rysujemy w przestrzeni ekranu, bo łączy dwa różne układy:
    // przechyloną szklankę i nieruchome usta.
    if (pouring && fill > 0) {
      this.drawWaterStream(ctx, brush.x, brush.y);
    }

    ctx.save();
    ctx.translate(brush.x, brush.y);
    ctx.rotate(tilt);

    // Woda w środku — poziom maleje wraz z opróżnianiem.
    const waterHeight = (height - 16) * clamp01(fill);
    if (waterHeight > 2) {
      ctx.fillStyle = 'rgba(127, 208, 245, 0.92)';
      roundedRect(ctx, -width / 2 + 8, height / 2 - 8 - waterHeight, width - 16, waterHeight, 10);
      ctx.fill();

      // Lustro wody — jasna kreska u góry słupka.
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      roundedRect(ctx, -width / 2 + 8, height / 2 - 10 - waterHeight, width - 16, 5, 3);
      ctx.fill();
    }

    // Szkło po wodzie, żeby dawało wrażenie przezroczystości.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    roundedRect(ctx, -width / 2, -height / 2, width, height, 16);
    ctx.fill();
    inkStroke(ctx, 5);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    roundedRect(ctx, -width / 2 + 12, -height / 2 + 14, 12, height - 40, 6);
    ctx.fill();

    ctx.restore();
  }

  /** Strumień wody od krawędzi szklanki do ust — falujący, zwężający się pas. */
  private drawWaterStream(ctx: CanvasRenderingContext2D, fromX: number, fromY: number): void {
    const startX = fromX - 30;
    const startY = fromY - 18;
    const endX = MOUTH_CENTER.x;
    const endY = MOUTH_CENTER.y - 40;

    ctx.save();
    const gradient = ctx.createLinearGradient(startX, startY, endX, endY);
    gradient.addColorStop(0, 'rgba(159, 223, 247, 0.95)');
    gradient.addColorStop(1, 'rgba(159, 223, 247, 0.55)');
    ctx.fillStyle = gradient;

    const steps = 14;
    const left: Array<[number, number]> = [];
    const right: Array<[number, number]> = [];

    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      // Lekki łuk: woda opada, a nie leci po linii prostej.
      const x = startX + (endX - startX) * t;
      const y = startY + (endY - startY) * t + Math.sin(t * Math.PI) * 26;
      const wobble = Math.sin(this.time * 12 + t * 7) * 3;
      const halfWidth = 22 * (1 - t * 0.35) + wobble;
      left.push([x - halfWidth, y]);
      right.push([x + halfWidth, y]);
    }

    ctx.beginPath();
    left.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    for (let i = right.length - 1; i >= 0; i -= 1) {
      const point = right[i]!;
      ctx.lineTo(point[0], point[1]);
    }
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Rozprysk w miejscu, w którym strumień trafia w zęby.
    const splash = 1 + Math.sin(this.time * 14) * 0.12;
    ctx.fillStyle = 'rgba(200, 240, 255, 0.6)';
    ctx.beginPath();
    ctx.ellipse(endX, endY + 6, 54 * splash, 16 * splash, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
