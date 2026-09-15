import type { Viewport } from '../core/Viewport';
import type { Vec2 } from '../core/math';

/**
 * Ujednolicone wejście wskaźnika: mysz, dotyk i rysik jednym kodem.
 *
 * Świadomie używamy wyłącznie Pointer Events, bez osobnych ścieżek dla
 * `mouse*` i `touch*`. Powód jest praktyczny: podwójna obsługa to klasyczne
 * źródło błędu "na tablecie z podłączoną myszką szczoteczka skacze",
 * a `setPointerCapture` rozwiązuje problem palca wysuniętego poza canvas
 * w trakcie szczotkowania — bez niego ruch urywa się w połowie.
 *
 * Obsługujemy jeden aktywny wskaźnik. Dziecko myjące dwiema szczoteczkami
 * naraz nie jest scenariuszem, który chcemy wspierać.
 */

export interface PointerState {
  /** Pozycja w przestrzeni projektowej. */
  readonly position: Vec2;
  /** Czy wskaźnik jest wciśnięty. */
  readonly pressed: boolean;
  /** Czy źródłem jest palec lub rysik (wpływa na przesunięcie szczoteczki). */
  readonly isTouch: boolean;
}

export interface PointerInputHandlers {
  /** Wywoływane przy każdym wciśnięciu — również do odblokowania audio. */
  onPress?: (state: PointerState) => void;
  onRelease?: (state: PointerState) => void;
  onMove?: (state: PointerState) => void;
}

export class PointerInput {
  private activePointerId: number | null = null;
  private readonly position: Vec2 = { x: 640, y: 400 };
  private pressed = false;
  private isTouch = false;
  private bounds: DOMRect;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly viewport: Viewport,
    private readonly handlers: PointerInputHandlers = {},
  ) {
    this.bounds = canvas.getBoundingClientRect();

    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    // Menu kontekstowe po długim przytrzymaniu przerywa szczotkowanie na Androidzie.
    canvas.addEventListener('contextmenu', this.preventDefault);
  }

  get state(): PointerState {
    return { position: this.position, pressed: this.pressed, isTouch: this.isTouch };
  }

  /** Odświeża cache prostokąta canvasu. Wywoływać po każdej zmianie rozmiaru. */
  refreshBounds(): void {
    this.bounds = this.canvas.getBoundingClientRect();
  }

  dispose(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerUp);
    this.canvas.removeEventListener('contextmenu', this.preventDefault);
  }

  // ---------------------------------------------------------------- zdarzenia

  private readonly preventDefault = (event: Event): void => {
    event.preventDefault();
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (this.activePointerId !== null) return;

    this.activePointerId = event.pointerId;
    this.isTouch = event.pointerType !== 'mouse';
    this.pressed = true;
    this.updatePosition(event);

    // Bez przechwycenia ruch urywa się, gdy palec wyjedzie poza canvas.
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {
      /* niektóre przeglądarki odrzucają przechwycenie — działamy dalej */
    }

    event.preventDefault();
    this.handlers.onPress?.(this.state);
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    // Ruch myszy bez wciśnięcia też prowadzi szczoteczkę — dzięki temu
    // na komputerze widać, gdzie się celuje.
    if (this.activePointerId !== null && event.pointerId !== this.activePointerId) return;

    this.updatePosition(event);
    event.preventDefault();
    this.handlers.onMove?.(this.state);
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.activePointerId) return;

    this.updatePosition(event);
    this.pressed = false;
    this.activePointerId = null;

    try {
      this.canvas.releasePointerCapture(event.pointerId);
    } catch {
      /* przechwycenie mogło nie zostać przyznane */
    }

    event.preventDefault();
    this.handlers.onRelease?.(this.state);
  };

  private updatePosition(event: PointerEvent): void {
    const design = this.viewport.toDesignSpace(event.clientX, event.clientY, this.bounds);
    this.position.x = design.x;
    this.position.y = design.y;
  }
}
