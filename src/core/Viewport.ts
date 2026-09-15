import type { Vec2 } from './math';

/**
 * Mostek między stałą przestrzenią projektową gry a fizycznym ekranem.
 *
 * Gra jest w całości opisana w układzie 1280x720 ("design space"). Viewport
 * dobiera skalę tak, aby ta przestrzeń zmieściła się w kontenerze z zachowaniem
 * proporcji (letterbox), i przelicza współrzędne wskaźnika w drugą stronę.
 *
 * Dzięki temu jeden kod obsługuje telefon w pionie, tablet i desktop —
 * nie ma osobnych układów ani warunków `if (isMobile)`.
 */
export const DESIGN_WIDTH = 1280;
export const DESIGN_HEIGHT = 720;

/** Ograniczenie DPR: powyżej 2 zysk wizualny jest znikomy, a koszt wypełniania rośnie kwadratowo. */
const MAX_DEVICE_PIXEL_RATIO = 2;

/**
 * Górny limit liczby fizycznych pikseli bufora.
 *
 * Na tablecie z ekranem Retina i przeglądarce w pełnym ekranie naiwne
 * `dpr = 2` daje ponad 5 mln pikseli do wypełnienia w każdej klatce, co na
 * słabszym GPU kończy się spadkiem do ~20 kl./s. Ograniczenie powierzchni
 * bufora jest tu znacznie skuteczniejsze niż upraszczanie rysowania —
 * i praktycznie niewidoczne, bo grafika gry jest miękka.
 */
const MAX_BUFFER_PIXELS = 2_400_000;

export class Viewport {
  /** Skala: piksele CSS na jednostkę przestrzeni projektowej. */
  scale = 1;
  /** Przesunięcie (w pikselach CSS) wynikające z letterboxa. */
  offsetX = 0;
  offsetY = 0;
  /** Rozmiar kontenera w pikselach CSS. */
  cssWidth = DESIGN_WIDTH;
  cssHeight = DESIGN_HEIGHT;
  devicePixelRatio = 1;

  /**
   * Przelicza rozmiary i ustawia bufor canvasu.
   * @returns `true`, jeśli fizyczny rozmiar bufora się zmienił (wymaga przerysowania).
   */
  resize(canvas: HTMLCanvasElement, cssWidth: number, cssHeight: number): boolean {
    const area = Math.max(1, cssWidth * cssHeight);
    // Dolna granica 1 chroni przed rozmyciem na bardzo dużych oknach —
    // wolimy zejść z liczby klatek niż pokazać dziecku nieostry obraz.
    const dpr = Math.max(
      1,
      Math.min(
        window.devicePixelRatio || 1,
        MAX_DEVICE_PIXEL_RATIO,
        Math.sqrt(MAX_BUFFER_PIXELS / area),
      ),
    );
    const targetWidth = Math.max(1, Math.round(cssWidth * dpr));
    const targetHeight = Math.max(1, Math.round(cssHeight * dpr));

    const changed =
      canvas.width !== targetWidth ||
      canvas.height !== targetHeight ||
      this.cssWidth !== cssWidth ||
      this.cssHeight !== cssHeight;

    canvas.width = targetWidth;
    canvas.height = targetHeight;

    this.cssWidth = cssWidth;
    this.cssHeight = cssHeight;
    this.devicePixelRatio = dpr;

    this.scale = Math.min(cssWidth / DESIGN_WIDTH, cssHeight / DESIGN_HEIGHT);
    this.offsetX = (cssWidth - DESIGN_WIDTH * this.scale) / 2;
    this.offsetY = (cssHeight - DESIGN_HEIGHT * this.scale) / 2;

    return changed;
  }

  /**
   * Ustawia transformację kontekstu tak, aby rysować w przestrzeni projektowej.
   * Wywoływane raz na klatkę, przed renderem.
   */
  applyTransform(ctx: CanvasRenderingContext2D): void {
    const s = this.scale * this.devicePixelRatio;
    ctx.setTransform(
      s,
      0,
      0,
      s,
      this.offsetX * this.devicePixelRatio,
      this.offsetY * this.devicePixelRatio,
    );
  }

  /** Współrzędne zdarzenia wskaźnika (piksele CSS względem canvasu) -> przestrzeń projektowa. */
  toDesignSpace(clientX: number, clientY: number, bounds: DOMRect): Vec2 {
    return {
      x: (clientX - bounds.left - this.offsetX) / this.scale,
      y: (clientY - bounds.top - this.offsetY) / this.scale,
    };
  }
}
