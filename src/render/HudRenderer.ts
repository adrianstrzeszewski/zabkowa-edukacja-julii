import { GAME_CONFIG } from '../config/gameConfig';
import { clamp01 } from '../core/math';
import type { GamePhase } from '../state/GameSession';
import type { SessionResult, ToothSurface } from '../domain/types';
import { TOOTH_SURFACES } from '../domain/types';
import type { DayRecord } from '../persistence/ProgressStore';
import { t, type StringKey } from '../i18n/pl';
import { PALETTE, clearShadow, font, inkStroke, roundedRect, softShadow } from './palette';

/**
 * Interfejs gracza: pasek stanu, zakładki powierzchni, dymek Julii,
 * ekran startowy i ekran wyniku.
 *
 * Przyciski są opisane danymi (`UiButton`), a nie rozrzucone po kodzie
 * rysującym. Dzięki temu render i test trafienia korzystają z JEDNEJ definicji
 * prostokąta — rozjazd między tym, co widać, a tym, co da się kliknąć,
 * jest najczęstszym błędem interfejsu rysowanego na canvasie.
 *
 * Rozmiary pól dotykowych: minimum 44x44 jednostek projektowych zgodnie
 * z wytycznymi WCAG 2.1 (2.5.5) — a w praktyce znacznie więcej, bo trafia
 * w nie palec pięciolatka.
 */

export type UiActionId =
  | 'play'
  | 'skip'
  | 'sound'
  | 'restart'
  | 'finish'
  | 'surface:outer'
  | 'surface:inner';

export interface UiButton {
  readonly id: UiActionId;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly label: string;
  readonly active?: boolean;
  readonly primary?: boolean;
}

const PHASE_LABEL: Record<GamePhase, StringKey | null> = {
  menu: null,
  paste: 'step.paste',
  brush: 'step.brush',
  disclose: 'button.disclose',
  floss: 'step.floss',
  tongue: 'step.tongue',
  rinse: 'step.rinse',
  result: 'step.done',
};

const SURFACE_LABEL: Record<ToothSurface, StringKey> = {
  outer: 'surface.outer',
  inner: 'surface.inner',
};

export interface HudState {
  readonly phase: GamePhase;
  readonly phaseProgress: number;
  readonly cleanliness: number;
  readonly pasteCharge: number;
  readonly activeSurface: ToothSurface;
  readonly bubbleText: string;
  readonly soundEnabled: boolean;
  readonly result: SessionResult | null;
  readonly stickers: readonly string[];
  readonly recentDays: readonly DayRecord[];
  readonly streak: number;
}

const STICKER_LABEL: Record<string, string> = {
  'sticker.perfect': '3 gwiazdki',
  'sticker.good': 'Dobra robota',
  'sticker.twiceADay': 'Rano i wieczorem',
  'sticker.fiveSessions': '5 myć',
};

export class HudRenderer {
  private buttons: UiButton[] = [];
  private time = 0;

  /**
   * Pochwały losowane RAZ na ekran wyniku.
   * Losowanie w każdej klatce dawałoby migoczący, nieczytelny tekst.
   */
  private praise: readonly [string, string] | null = null;

  /** Wywoływane przy wejściu na ekran wyniku. */
  refreshPraise(): void {
    this.praise = [t('result.praise1'), t('result.praise2')];
  }

  update(dt: number): void {
    this.time += dt;
  }

  /** Zwraca identyfikator przycisku pod punktem albo `null`. */
  hitTest(x: number, y: number): UiActionId | null {
    for (const button of this.buttons) {
      if (
        x >= button.x &&
        x <= button.x + button.width &&
        y >= button.y &&
        y <= button.y + button.height
      ) {
        return button.id;
      }
    }
    return null;
  }

  render(ctx: CanvasRenderingContext2D, state: HudState): void {
    this.buttons = [];

    if (state.phase === 'menu') {
      this.drawMenu(ctx, state);
      return;
    }

    this.drawTopBar(ctx, state);
    if (state.phase === 'brush' || state.phase === 'disclose') {
      this.drawSurfaceTabs(ctx, state.activeSurface);
    }
    this.drawControlButtons(ctx, state);
    if (state.bubbleText) this.drawSpeechBubble(ctx, state.bubbleText);

    if (state.phase === 'result' && state.result) {
      this.drawResult(ctx, state, state.result);
    }

    this.drawButtons(ctx);
  }

  // ---------------------------------------------------------------- części HUD

  private drawTopBar(ctx: CanvasRenderingContext2D, state: HudState): void {
    ctx.save();

    // Etykieta etapu
    const labelKey = PHASE_LABEL[state.phase];
    if (labelKey) {
      const label = t(labelKey);
      ctx.font = font(30, 'display');
      const width = ctx.measureText(label).width + 52;

      softShadow(ctx, 14, 5);
      ctx.fillStyle = PALETTE.panel;
      roundedRect(ctx, 24, 18, width, 60, 30);
      ctx.fill();
      clearShadow(ctx);
      inkStroke(ctx, 3.5);
      ctx.stroke();

      ctx.fillStyle = PALETTE.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 50, 49);
    }

    // Pierścień postępu etapu
    this.drawProgressRing(ctx, 640, 46, 30, state.phaseProgress);

    // Pasek czystości
    this.drawMeter(ctx, 900, 20, 300, 24, state.cleanliness, t('hud.clean'), PALETTE.success);
    // Pasek pasty
    this.drawMeter(ctx, 900, 52, 300, 18, state.pasteCharge, t('hud.paste'), PALETTE.paste);

    ctx.restore();
  }

  private drawProgressRing(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    progress: number,
  ): void {
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 5, 0, Math.PI * 2);
    ctx.fill();
    inkStroke(ctx, 3.5);
    ctx.stroke();

    ctx.lineWidth = 9;
    ctx.strokeStyle = '#f1e6d6';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.accent;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp01(progress));
    ctx.stroke();

    ctx.fillStyle = PALETTE.text;
    ctx.font = font(20, 'display');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${Math.round(clamp01(progress) * 100)}%`, cx, cy + 1);
    ctx.restore();
  }

  private drawMeter(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    value: number,
    label: string,
    color: string,
  ): void {
    ctx.save();
    ctx.fillStyle = '#ffffff';
    roundedRect(ctx, x, y, width, height, height / 2);
    ctx.fill();
    inkStroke(ctx, 3);
    ctx.stroke();

    const filled = Math.max(height, width * clamp01(value));
    ctx.fillStyle = color;
    roundedRect(ctx, x + 3, y + 3, Math.max(height - 6, filled - 6), height - 6, height / 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.text;
    ctx.font = font(Math.max(13, height - 6), 'body');
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x - 12, y + height / 2);
    ctx.restore();
  }

  private drawSurfaceTabs(ctx: CanvasRenderingContext2D, active: ToothSurface): void {
    const width = 206;
    const height = 52;
    const gap = 14;
    const startX = 24;
    const y = 88;

    TOOTH_SURFACES.forEach((surface, index) => {
      this.buttons.push({
        id: `surface:${surface}` as UiActionId,
        x: startX + index * (width + gap),
        y,
        width,
        height,
        label: t(SURFACE_LABEL[surface]),
        active: surface === active,
      });
    });
    void ctx;
  }

  private drawControlButtons(ctx: CanvasRenderingContext2D, state: HudState): void {
    if (state.phase !== 'result') {
      this.buttons.push({
        id: 'skip',
        x: 1096,
        y: 88,
        width: 160,
        height: 52,
        label: t('button.skip'),
      });
    }
    // Etykieta słowna zamiast emoji: emoji renderuje się różnie w zależności
    // od systemu, a na starszym Androidzie potrafi wyjść jako pusty prostokąt.
    this.buttons.push({
      id: 'sound',
      x: 964,
      y: 88,
      width: 118,
      height: 52,
      label: state.soundEnabled ? 'Dźwięk' : 'Cisza',
      active: state.soundEnabled,
    });
    void ctx;
  }

  private drawButtons(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const button of this.buttons) {
      const cx = button.x + button.width / 2;
      const cy = button.y + button.height / 2;

      const radius = button.height / 2;
      const face = button.primary || button.active ? PALETTE.accent : '#ffffff';
      const edge = button.primary || button.active ? PALETTE.accentDark : '#e6d8c6';

      // Dolna krawędź o ciemniejszym odcieniu daje wrażenie miękkiego,
      // "cukierkowego" przycisku, który aż prosi się o dotknięcie.
      ctx.fillStyle = edge;
      roundedRect(ctx, button.x, button.y + 6, button.width, button.height, radius);
      ctx.fill();

      ctx.fillStyle = face;
      roundedRect(ctx, button.x, button.y, button.width, button.height, radius);
      ctx.fill();

      inkStroke(ctx, 3.5);
      ctx.stroke();

      ctx.fillStyle = PALETTE.text;
      ctx.font = font(button.primary ? 34 : 22, 'display');
      ctx.fillText(button.label, cx, cy + 1);
    }
    ctx.restore();
  }

  /** Dymek Julii. Tekst jest jednocześnie skryptem dla lektora. */
  private drawSpeechBubble(ctx: CanvasRenderingContext2D, text: string): void {
    const x = 258;
    const y = 546;
    const width = 660;
    const height = 104;

    ctx.save();
    softShadow(ctx, 20, 8);
    ctx.fillStyle = '#ffffff';
    roundedRect(ctx, x, y, width, height, 32);
    ctx.fill();
    clearShadow(ctx);

    // Dzióbek w stronę Julii
    ctx.beginPath();
    ctx.moveTo(x + 8, y + 42);
    ctx.lineTo(x - 32, y + 66);
    ctx.lineTo(x + 12, y + 80);
    ctx.closePath();
    ctx.fill();

    inkStroke(ctx, 4);
    ctx.stroke();
    roundedRect(ctx, x, y, width, height, 32);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.text;
    ctx.font = font(27, 'display');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    this.drawWrappedText(ctx, text, x + 28, y + height / 2, width - 56, 32);
    ctx.restore();
  }

  private drawWrappedText(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    centerY: number,
    maxWidth: number,
    lineHeight: number,
  ): void {
    const words = text.split(' ');
    const lines: string[] = [];
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);

    const startY = centerY - ((lines.length - 1) * lineHeight) / 2;
    lines.forEach((line, index) => {
      ctx.fillText(line, x, startY + index * lineHeight);
    });
  }

  // ---------------------------------------------------------------- ekrany

  private drawMenu(ctx: CanvasRenderingContext2D, state: HudState): void {
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(0, 0, 1280, 720);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const bounce = Math.sin(this.time * 2) * 6;
    // Tytuł z grubym konturem — czytelny na każdym tle, jak w bajce.
    ctx.font = font(78, 'display');
    inkStroke(ctx, 12);
    ctx.strokeText(t('game.title'), 640, 150 + bounce);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(t('game.title'), 640, 150 + bounce);

    ctx.font = font(42, 'display');
    inkStroke(ctx, 10);
    ctx.strokeText(t('game.subtitle'), 640, 216 + bounce);
    ctx.fillStyle = PALETTE.accent;
    ctx.fillText(t('game.subtitle'), 640, 216 + bounce);

    this.buttons.push({
      id: 'play',
      x: 490,
      y: 300,
      width: 300,
      height: 92,
      label: t('menu.play'),
      primary: true,
    });

    this.drawCalendarStrip(ctx, state);
    this.drawStickerShelf(ctx, state.stickers, 640, 664);
    this.drawButtons(ctx);
    ctx.restore();
  }

  private drawCalendarStrip(ctx: CanvasRenderingContext2D, state: HudState): void {
    const days = state.recentDays;
    if (days.length === 0) return;

    const cellWidth = 62;
    const totalWidth = days.length * cellWidth;
    const startX = 640 - totalWidth / 2;
    const y = 480;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = font(24, 'display');
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(t('calendar.title'), 640, y - 34);

    days.forEach((day, index) => {
      const x = startX + index * cellWidth;

      // Dwa pola na dzień: rano i wieczorem — nawyk 2x dziennie
      // jest tu widoczny wprost, bez tłumaczenia.
      ctx.fillStyle = day.morning ? PALETTE.accent : '#ffffff';
      roundedRect(ctx, x + 6, y, 46, 26, 9);
      ctx.fill();
      inkStroke(ctx, 3);
      ctx.stroke();

      ctx.fillStyle = day.evening ? '#9ad7f5' : '#ffffff';
      roundedRect(ctx, x + 6, y + 30, 46, 26, 9);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = PALETTE.textMuted;
      ctx.font = font(15, 'body');
      ctx.fillText(day.date.slice(-2), x + 29, y + 76);
    });

    ctx.fillStyle = PALETTE.text;
    ctx.font = font(22, 'display');
    ctx.fillText(t('calendar.streak', { days: state.streak }), 640, y + 108);
    ctx.restore();
  }

  private drawStickerShelf(
    ctx: CanvasRenderingContext2D,
    stickers: readonly string[],
    centerX: number,
    y: number,
  ): void {
    if (stickers.length === 0) return;

    const width = 190;
    const startX = centerX - (stickers.length * width) / 2;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    stickers.forEach((sticker, index) => {
      const x = startX + index * width;
      ctx.fillStyle = PALETTE.accent;
      roundedRect(ctx, x + 8, y, width - 16, 48, 24);
      ctx.fill();
      inkStroke(ctx, 3.5);
      ctx.stroke();

      ctx.fillStyle = PALETTE.text;
      ctx.font = font(18, 'display');
      ctx.fillText(STICKER_LABEL[sticker] ?? sticker, x + width / 2, y + 24);
    });
    ctx.restore();
  }

  private drawResult(
    ctx: CanvasRenderingContext2D,
    state: HudState,
    result: SessionResult,
  ): void {
    ctx.save();
    ctx.fillStyle = 'rgba(255, 246, 232, 0.82)';
    ctx.fillRect(0, 0, 1280, 720);

    const panelX = 300;
    const panelY = 78;
    const panelWidth = 680;
    const panelHeight = 560;

    softShadow(ctx, 28, 10);
    ctx.fillStyle = '#ffffff';
    roundedRect(ctx, panelX, panelY, panelWidth, panelHeight, 38);
    ctx.fill();
    clearShadow(ctx);
    inkStroke(ctx, 5);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.text;
    ctx.font = font(46, 'display');
    ctx.fillText(t('result.title'), 640, panelY + 58);

    this.drawStars(ctx, 640, panelY + 140, result.stars);

    // Świadomie BEZ pozycji "został kamień" i innych negatywów — ekran wyniku
    // ma być nagrodą, a nie protokołem z kontroli.
    const rows: Array<[string, string]> = [
      [t('result.clean'), `${Math.round(result.finalCleanliness * 100)}%`],
      [t('result.teeth'), `${result.teethCleaned} / ${result.teethTotal}`],
    ];

    ctx.font = font(26, 'body');
    rows.forEach(([label, value], index) => {
      const y = panelY + 236 + index * 44;
      ctx.textAlign = 'left';
      ctx.fillStyle = PALETTE.textMuted;
      ctx.fillText(label, panelX + 70, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(value, panelX + panelWidth - 70, y);
    });

    // Dwie ciepłe pochwały — pojawiają się ZAWSZE, niezależnie od liczby gwiazdek.
    if (!this.praise) this.refreshPraise();
    if (this.praise) {
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.text;
      ctx.font = font(25, 'display');
      ctx.fillText(this.praise[0], 640, panelY + 372);
      ctx.font = font(22, 'body');
      ctx.fillStyle = PALETTE.textMuted;
      ctx.fillText(this.praise[1], 640, panelY + 404);
    }

    if (result.stickerId) {
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.accent;
      ctx.font = font(26, 'display');
      ctx.fillText(
        `${t('result.sticker')} ${STICKER_LABEL[result.stickerId] ?? ''}`,
        640,
        panelY + 438,
      );
    }

    // Dwa wyjścia z ekranu wyniku. „Jeszcze raz" jest wyróżnione, bo tego
    // zwykle chce dziecko; „Zakończ" wraca do ekranu tytułowego i jest po to,
    // żeby rytuał dawało się DOMKNĄĆ — bez niego jedyną drogą dalej było
    // rozpoczęcie kolejnej rundy albo zamknięcie karty przez dorosłego.
    this.buttons.push({
      id: 'restart',
      x: 330,
      y: panelY + 466,
      width: 290,
      height: 82,
      label: t('result.again'),
      primary: true,
    });

    this.buttons.push({
      id: 'finish',
      x: 660,
      y: panelY + 466,
      width: 290,
      height: 82,
      label: t('result.finish'),
    });

    void state;
    ctx.restore();
  }

  private drawStars(ctx: CanvasRenderingContext2D, cx: number, cy: number, stars: number): void {
    const spacing = 100;
    for (let i = 0; i < 3; i += 1) {
      const x = cx + (i - 1) * spacing;
      const earned = i < stars;
      const pop = earned ? 1 + Math.sin(this.time * 3 + i) * 0.05 : 0.82;
      this.drawStar(ctx, x, cy, 40 * pop, earned);
    }
  }

  private drawStar(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    filled: boolean,
  ): void {
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const angle = (Math.PI / 5) * i - Math.PI / 2;
      const r = i % 2 === 0 ? radius : radius * 0.45;
      ctx.lineTo(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r);
    }
    ctx.closePath();

    ctx.fillStyle = filled ? PALETTE.accent : '#f1e6d6';
    ctx.fill();
    inkStroke(ctx, 4.5);
    ctx.stroke();
    ctx.restore();
  }
}

/** Czas pozostały do końca etapu szczotkowania — udostępnione dla HUD-u i testów. */
export const brushPhaseDuration = GAME_CONFIG.steps.secondsPerQuadrant * 4;
