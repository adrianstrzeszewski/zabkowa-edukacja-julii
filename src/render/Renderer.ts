import { DESIGN_HEIGHT, DESIGN_WIDTH, Viewport } from '../core/Viewport';
import type { Random } from '../core/random';
import type { GameSession } from '../state/GameSession';
import { ProceduralJulia, type CharacterRenderer, type JuliaMood } from './CharacterRenderer';
import { HudRenderer, type HudState, type UiActionId } from './HudRenderer';
import { MouthRenderer } from './MouthRenderer';
import { PALETTE } from './palette';
import { ParticleSystem } from './ParticleSystem';
import { PropsRenderer, type ToolKind } from './PropsRenderer';

/**
 * Spina wszystkie warstwy obrazu w jedną klatkę i zarządza transformacją
 * przestrzeni projektowej.
 *
 * Kolejność rysowania jest tu jedyną prawdą o tym, co jest przed czym.
 * Trzymanie jej w jednym miejscu (zamiast rozproszonej po komponentach)
 * sprawia, że dołożenie nowej warstwy to zmiana jednej linii, a nie
 * poszukiwanie, kto rysuje po kim.
 */

/** Gdzie stoi Julia i jak duża jest względem przestrzeni projektowej. */
const JULIA_POSITION = { x: 132, y: 542, scale: 0.94 } as const;

export class Renderer {
  readonly viewport = new Viewport();
  readonly particles = new ParticleSystem();
  readonly hud = new HudRenderer();

  private readonly mouth = new MouthRenderer();
  private readonly props = new PropsRenderer();
  private readonly ctx: CanvasRenderingContext2D;

  /**
   * Tło jest statyczne, więc rysujemy je raz do bufora i w każdej klatce
   * tylko kopiujemy. Dwa gradienty na pełny ekran co klatkę były jednym
   * z trzech najdroższych elementów renderu w pomiarach.
   */
  private backgroundCache: HTMLCanvasElement | null = null;

  constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly character: CharacterRenderer = new ProceduralJulia(),
  ) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Nie udało się utworzyć kontekstu 2D dla głównego płótna.');
    this.ctx = ctx;
  }

  /** Dopasowuje bufor canvasu do rozmiaru kontenera. */
  resize(cssWidth: number, cssHeight: number): boolean {
    return this.viewport.resize(this.canvas, cssWidth, cssHeight);
  }

  /** Sygnał zmiany oglądanej powierzchni — uruchamia animację obrotu buzi. */
  notifySurfaceChange(): void {
    this.mouth.notifySurfaceChange();
  }

  update(dt: number, mood: JuliaMood): void {
    this.mouth.update(dt);
    this.props.update(dt);
    this.hud.update(dt);
    this.character.update(dt, mood);
    this.particles.update(dt);
  }

  hitTestUi(x: number, y: number): UiActionId | null {
    return this.hud.hitTest(x, y);
  }

  render(
    session: GameSession,
    hudState: HudState,
    tool: ToolKind,
    pointer: { x: number; y: number; pressed: boolean },
  ): void {
    const ctx = this.ctx;

    // Tło rysujemy bez transformacji, żeby wypełnić także pasy letterboxa.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.skyMid;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    this.viewport.applyTransform(ctx);
    this.drawBackground(ctx);

    const phase = session.phase;
    if (phase !== 'menu') {
      this.mouth.render(ctx, session.sim, {
        highlightQuadrant: session.currentQuadrant,
        hintToothId:
          phase === 'brush' || phase === 'disclose'
            ? session.sim.findDirtiestTooth(session.currentQuadrant ?? undefined)
            : -1,
        showGaps: phase === 'floss',
        highlightTongue: phase === 'tongue',
      });

      this.props.drawToothpasteTube(ctx, phase === 'paste' || !session.sim.brush.hasPaste);
      // Podczas płukania szklanka jest W RĘCE — nie może stać jednocześnie obok.
      if (phase !== 'rinse') this.props.drawWaterGlass(ctx, false, 1);

      this.particles.render(ctx);
      if (tool === 'brush') this.props.drawBrushTarget(ctx, session.sim.brush);
      this.props.drawTool(ctx, tool, session.sim.brush, {
        fill: session.sim.glassFill,
        pouring: session.sim.pouring,
      });
    }

    this.character.render(ctx, JULIA_POSITION.x, JULIA_POSITION.y, JULIA_POSITION.scale);
    this.hud.render(ctx, hudState);

    // Wskaźnik NA SAMYM WIERZCHU — także nad interfejsem, żeby przy celowaniu
    // w przycisk gracz zawsze widział, gdzie jest.
    this.props.drawPointer(ctx, pointer.x, pointer.y, pointer.pressed);
  }

  /** Miękkie tło w kolorach marki, z delikatną winietą skupiającą wzrok na buzi. */
  private drawBackground(ctx: CanvasRenderingContext2D): void {
    if (!this.backgroundCache) this.backgroundCache = this.buildBackground();
    ctx.drawImage(this.backgroundCache, 0, 0);
  }

  private buildBackground(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = DESIGN_WIDTH;
    canvas.height = DESIGN_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    // Pastelowe niebo: chłodna góra, ciepły dół. Bez winiety — przyciemnianie
    // brzegów dawało wrażenie klinicznego wnętrza zamiast bajki.
    const gradient = ctx.createLinearGradient(0, 0, 0, DESIGN_HEIGHT);
    gradient.addColorStop(0, PALETTE.skyTop);
    gradient.addColorStop(0.55, PALETTE.skyMid);
    gradient.addColorStop(1, PALETTE.skyBottom);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, DESIGN_WIDTH, DESIGN_HEIGHT);

    // Miękkie bąbelki — dają głębię i „łazienkowy" nastrój bez rysowania sceny.
    const bubbles: Array<[number, number, number]> = [
      [140, 130, 92],
      [1140, 108, 74],
      [1015, 250, 44],
      [250, 320, 52],
      [640, 74, 58],
      [420, 132, 36],
      [880, 150, 40],
      [70, 470, 66],
      [1215, 420, 58],
    ];
    ctx.fillStyle = PALETTE.bubble;
    for (const [x, y, r] of bubbles) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Delikatna poświata za buzią zamiast ciemnej winiety.
    const glow = ctx.createRadialGradient(640, 366, 60, 640, 366, 470);
    glow.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
    glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, DESIGN_WIDTH, DESIGN_HEIGHT);

    return canvas;
  }

  /** Wygodne przekazanie generatora do cząsteczek — jedno źródło losowości. */
  spawnSparkles(x: number, y: number, rng: Random, count: number): void {
    this.particles.spawn(0, x, y, rng, count);
  }
}
