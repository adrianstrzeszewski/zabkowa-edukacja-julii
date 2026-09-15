import { DENTITION, DENTITION_BOUNDS, TEETH_UNION_PATH, TOOTH_PATHS } from '../domain/dentition';
import { INTERDENTAL_GAPS, QUADRANTS, TONGUE } from '../domain/regions';
import type { MouthSimulation } from '../domain/MouthSimulation';
import { DIRT_KINDS, type QuadrantId, type ToothSurface } from '../domain/types';
import { clamp01, easeInOutSine } from '../core/math';
import { PALETTE, clearShadow, inkStroke, softShadow } from './palette';

/**
 * Rysowanie jamy ustnej: wargi, dziąsła, zęby, osad, piana, język.
 *
 * Renderer jest bezstanowy poza buforami pomocniczymi — całą prawdę o świecie
 * czyta z {@link MouthSimulation}. Dzięki temu nie ma ryzyka, że obraz i logika
 * rozjadą się po dodaniu nowego etapu.
 */

/** Prostokąt kopiowania maski: źródło w pikselach maski, cel w przestrzeni projektowej. */
interface MaskRect {
  readonly sx: number;
  readonly sy: number;
  readonly sw: number;
  readonly sh: number;
  readonly dx: number;
  readonly dy: number;
  readonly dw: number;
  readonly dh: number;
}

/** Styl zależny od oglądanej powierzchni zęba. */
interface SurfaceStyle {
  readonly toothTop: string;
  readonly toothBottom: string;
  readonly interior: string;
  /** Czy dziąsła są na pierwszym planie (widok od zewnątrz). */
  readonly prominentGums: boolean;
  /**
   * Czy język zasłania zęby.
   *
   * Patrząc na uzębienie OD STRONY JĘZYKA, to właśnie język jest najbliżej
   * obserwatora. Bez tego widok "od środka" różnił się od zewnętrznego
   * wyłącznie odcieniem i dziecko nie miało pojęcia, że coś się zmieniło.
   */
  readonly tongueInFront: boolean;
  /** Podpis widoku rysowany przy ustach. */
  readonly caption: string;
}

const SURFACE_STYLES: Record<ToothSurface, SurfaceStyle> = {
  outer: {
    toothTop: '#ffffff',
    toothBottom: PALETTE.toothShadow,
    interior: PALETTE.mouthInterior,
    prominentGums: true,
    tongueInFront: false,
    caption: 'ZĘBY OD PRZODU',
  },
  inner: {
    // Strona od języka jest w cieniu — nieco chłodniejszy odcień od razu
    // komunikuje dziecku, że to inne miejsce. Bez zjeżdżania w szarość.
    toothTop: '#fbfaff',
    toothBottom: '#e4e2ec',
    interior: '#b04f64',
    prominentGums: true,
    tongueInFront: true,
    caption: 'ZĘBY OD STRONY JĘZYKA',
  },
};

export class MouthRenderer {
  /** Płótno pomocnicze do barwienia masek (wywoływacz płytki). */
  private tintCanvas: HTMLCanvasElement | null = null;
  private tintCtx: CanvasRenderingContext2D | null = null;

  /**
   * Gradienty zębów zależą wyłącznie od powierzchni i geometrii zęba,
   * więc tworzymy je raz. `createLinearGradient` 20 razy na klatkę było
   * wyraźnie widoczne w profilu wydajności na słabszym sprzęcie.
   */
  private readonly toothGradients = new Map<string, CanvasGradient>();

  /** Gotowy "stempel" refleksu — tańszy niż gradient radialny co ząb, co klatkę. */
  private shineSprite: HTMLCanvasElement | null = null;

  /**
   * Obrys wnętrza jamy ustnej.
   *
   * Służy jako maska przycinająca dziąsła: pas dziąsła jest prostokątem
   * szerszym niż usta i bez przycięcia wylewał się na policzki.
   */
  private interiorPath: Path2D | null = null;

  /**
   * Zapamiętany wycinek masek osadu (bounding box uzębienia).
   *
   * Maski mają rozmiar całej sceny, ale zęby zajmują tylko jej środek —
   * przerysowywanie pełnej bitmapy cztery razy na klatkę to czysty koszt.
   * Prostokąt zależy wyłącznie od geometrii łuków, więc liczymy go raz.
   */
  private maskRect: MaskRect | null = null;

  private time = 0;

  /**
   * Odświeżanie wybarwienia płytki.
   *
   * Wzmocnienie krycia kosztuje kilka przebiegów po masce, a płytka zmienia się
   * wolno w porównaniu z klatkami. Przeliczamy więc kilkanaście razy na sekundę,
   * co jest dla oka nieodróżnialne od pełnej częstotliwości.
   */
  private stainAge = Infinity;

  private stainSource: HTMLCanvasElement | null = null;

  private static readonly STAIN_REFRESH_SECONDS = 0.08;

  /**
   * Ile razy nakładamy maskę na siebie przy wybarwianiu.
   *
   * Prawdziwa tabletka wybarwiająca działa progowo: ślad płytki, którego oko
   * nie widzi, po zabarwieniu jest wyraźnie kolorowy. Maska ma w takim miejscu
   * krycie rzędu 0,1 — pokolorowana wprost dawała ledwie widoczny welon i
   * dziecko nadal nie wiedziało, gdzie doczyścić. Każdy kolejny przebieg
   * podnosi krycie (a' = a + a(1-a)), więc sześć przebiegów zamienia 0,1 na
   * ok. 0,47, a 0,3 na ponad 0,9 — nie tworząc śladu tam, gdzie płytki nie ma.
   */
  private static readonly STAIN_PASSES = 6;

  /**
   * Animacja obrotu przy zmianie oglądanej powierzchni.
   *
   * Bez niej przełączenie widoku było niewidzialne — zmieniał się wyłącznie
   * układ osadu, co dziecko odbierało jako "zęby same się zabrudziły".
   * Obrót jak odwracanie karty czyta się natychmiast: patrzymy z innej strony.
   */
  private flipTimer = 0;

  private static readonly FLIP_SECONDS = 0.5;

  update(dt: number): void {
    this.time += dt;
    this.stainAge += dt;
    this.flipTimer = Math.max(0, this.flipTimer - dt);
  }

  /** Uruchamia animację obrotu. Wywoływane przy każdej zmianie powierzchni. */
  notifySurfaceChange(): void {
    this.flipTimer = MouthRenderer.FLIP_SECONDS;
  }

  /** Czy trwa obrót — HUD wycisza wtedy inne elementy. */
  get isFlipping(): boolean {
    return this.flipTimer > 0;
  }

  render(
    ctx: CanvasRenderingContext2D,
    sim: MouthSimulation,
    options: {
      highlightQuadrant: QuadrantId | null;
      hintToothId: number;
      showGaps: boolean;
      highlightTongue: boolean;
    },
  ): void {
    const style = SURFACE_STYLES[sim.activeSurface];
    const cx = (DENTITION_BOUNDS.minX + DENTITION_BOUNDS.maxX) / 2;
    const cy = (DENTITION_BOUNDS.minY + DENTITION_BOUNDS.maxY) / 2;

    ctx.save();

    // Ściśnięcie w poziomie daje wrażenie obracania buzi wokół osi pionowej.
    if (this.flipTimer > 0) {
      const progress = 1 - this.flipTimer / MouthRenderer.FLIP_SECONDS;
      const squeeze = Math.max(0.06, Math.abs(Math.cos(progress * Math.PI)));
      ctx.translate(cx, cy);
      ctx.scale(squeeze, 1);
      ctx.translate(-cx, -cy);
    }

    this.drawLipsAndInterior(ctx, style);
    if (!style.tongueInFront) this.drawTongue(ctx, sim, options.highlightTongue, style);
    if (style.prominentGums) this.drawGums(ctx);
    if (sim.disclosingActive) this.drawGumlineStain(ctx, sim);
    this.drawTeeth(ctx, sim, style);
    this.drawDirtLayers(ctx, sim);
    this.drawFoam(ctx, sim);
    this.drawShine(ctx, sim);
    if (style.tongueInFront) this.drawTongue(ctx, sim, options.highlightTongue, style);
    if (options.showGaps) this.drawGaps(ctx, sim);
    if (options.highlightQuadrant) this.drawQuadrantHighlight(ctx, options.highlightQuadrant);
    if (options.hintToothId >= 0) this.drawToothHint(ctx, options.hintToothId);

    ctx.restore();

    this.drawSurfaceCaption(ctx, style);
  }

  /** Stały podpis przy ustach — dziecko zawsze wie, na co patrzy. */
  private drawSurfaceCaption(ctx: CanvasRenderingContext2D, style: SurfaceStyle): void {
    const cx = (DENTITION_BOUNDS.minX + DENTITION_BOUNDS.maxX) / 2;
    // Nad ustami, nie pod nimi — pod spodem stoi dymek Julii i podpis znikał.
    const y = DENTITION_BOUNDS.minY - 54;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 26px "Nunito", "Segoe UI", system-ui, sans-serif';
    inkStroke(ctx, 8);
    ctx.strokeText(style.caption, cx, y);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(style.caption, cx, y);
    ctx.restore();
  }

  // ---------------------------------------------------------------- elementy

  private drawLipsAndInterior(ctx: CanvasRenderingContext2D, style: SurfaceStyle): void {
    const cx = (DENTITION_BOUNDS.minX + DENTITION_BOUNDS.maxX) / 2;
    const cy = (DENTITION_BOUNDS.minY + DENTITION_BOUNDS.maxY) / 2;
    const rx = (DENTITION_BOUNDS.maxX - DENTITION_BOUNDS.minX) / 2 + 44;
    const ry = (DENTITION_BOUNDS.maxY - DENTITION_BOUNDS.minY) / 2 + 40;

    ctx.save();

    // Wargi: jasna obwódka, ciemniejsze wnętrze i gruby, ciepły kontur.
    const lipGradient = ctx.createLinearGradient(0, cy - ry, 0, cy + ry);
    lipGradient.addColorStop(0, PALETTE.lipLight);
    lipGradient.addColorStop(0.45, PALETTE.lip);
    lipGradient.addColorStop(1, PALETTE.lipDark);

    softShadow(ctx, 26, 10);
    ctx.fillStyle = lipGradient;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx + 14, ry + 14, 0, 0, Math.PI * 2);
    ctx.fill();
    clearShadow(ctx);

    inkStroke(ctx, 7);
    ctx.stroke();

    // Połysk na górnej wardze — bez niego usta wyglądają jak płaska plama.
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(cx - rx * 0.28, cy - ry * 0.92, rx * 0.3, ry * 0.12, -0.16, 0, Math.PI * 2);
    ctx.fill();

    // Wnętrze jamy ustnej — ciepły róż zamiast bordowej dziury.
    const interior = ctx.createRadialGradient(cx, cy + 20, 24, cx, cy, ry);
    interior.addColorStop(0, PALETTE.throat);
    interior.addColorStop(1, style.interior);
    ctx.fillStyle = interior;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx - 16, ry - 12, 0, 0, Math.PI * 2);
    ctx.fill();

    inkStroke(ctx, 4);
    ctx.globalAlpha = 0.45;
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  /** Wycinek maski odpowiadający uzębieniu; liczony raz. */
  private getMaskRect(scale: number): MaskRect {
    if (this.maskRect) return this.maskRect;

    const margin = 24;
    const dx = Math.max(0, DENTITION_BOUNDS.minX - margin);
    const dy = Math.max(0, DENTITION_BOUNDS.minY - margin);
    const dw = Math.min(1280 - dx, DENTITION_BOUNDS.maxX - DENTITION_BOUNDS.minX + margin * 2);
    const dh = Math.min(720 - dy, DENTITION_BOUNDS.maxY - DENTITION_BOUNDS.minY + margin * 2);

    this.maskRect = {
      sx: Math.floor(dx * scale),
      sy: Math.floor(dy * scale),
      sw: Math.ceil(dw * scale),
      sh: Math.ceil(dh * scale),
      dx,
      dy,
      dw,
      dh,
    };
    return this.maskRect;
  }

  /** Elipsa wnętrza ust, budowana raz — geometria uzębienia się nie zmienia. */
  private getInteriorPath(): Path2D {
    if (this.interiorPath) return this.interiorPath;

    const cx = (DENTITION_BOUNDS.minX + DENTITION_BOUNDS.maxX) / 2;
    const cy = (DENTITION_BOUNDS.minY + DENTITION_BOUNDS.maxY) / 2;
    const rx = (DENTITION_BOUNDS.maxX - DENTITION_BOUNDS.minX) / 2 + 44 - 14;
    const ry = (DENTITION_BOUNDS.maxY - DENTITION_BOUNDS.minY) / 2 + 40 - 12;

    const path = new Path2D();
    path.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    this.interiorPath = path;
    return path;
  }

  private drawGums(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.clip(this.getInteriorPath());

    for (const arch of ['upper', 'lower'] as const) {
      const teeth = DENTITION.filter((tooth) => tooth.arch === arch);
      if (teeth.length === 0) continue;

      const minX = Math.min(...teeth.map((t) => t.x)) - 34;
      const maxX = Math.max(...teeth.map((t) => t.x + t.width)) + 34;
      const gumLine =
        arch === 'upper'
          ? Math.min(...teeth.map((t) => t.y))
          : Math.max(...teeth.map((t) => t.y + t.height));
      const direction = arch === 'upper' ? -1 : 1;

      const gradient = ctx.createLinearGradient(0, gumLine, 0, gumLine + direction * 90);
      gradient.addColorStop(0, PALETTE.gum);
      gradient.addColorStop(1, PALETTE.gumShadow);

      ctx.save();
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.moveTo(minX, gumLine + direction * 96);
      ctx.lineTo(maxX, gumLine + direction * 96);
      ctx.lineTo(maxX, gumLine + direction * 6);
      ctx.quadraticCurveTo(
        (minX + maxX) / 2,
        gumLine - direction * 22,
        minX,
        gumLine + direction * 6,
      );
      ctx.closePath();
      ctx.fill();

      // Brodawki dziąsłowe między zębami — bez nich dziąsło wygląda jak pasek.
      ctx.fillStyle = PALETTE.gumHighlight;
      for (const tooth of teeth) {
        const edgeY = arch === 'upper' ? tooth.y : tooth.y + tooth.height;
        ctx.beginPath();
        ctx.ellipse(tooth.x, edgeY, 11, 15, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(tooth.x + tooth.width, edgeY, 11, 15, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  private drawTongue(
    ctx: CanvasRenderingContext2D,
    sim: MouthSimulation,
    highlight: boolean,
    style: SurfaceStyle,
  ): void {
    ctx.save();
    // Z przodu język jest bliżej obserwatora, więc rysujemy go większy.
    if (style.tongueInFront) {
      ctx.translate(TONGUE.centerX, TONGUE.centerY);
      ctx.scale(1.5, 1.45);
      ctx.translate(-TONGUE.centerX, -TONGUE.centerY);
      ctx.globalAlpha = 0.96;
    }
    const gradient = ctx.createRadialGradient(
      TONGUE.centerX,
      TONGUE.centerY - 30,
      10,
      TONGUE.centerX,
      TONGUE.centerY,
      TONGUE.radiusX,
    );
    gradient.addColorStop(0, '#f08d97');
    gradient.addColorStop(1, PALETTE.tongue);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.ellipse(TONGUE.centerX, TONGUE.centerY, TONGUE.radiusX, TONGUE.radiusY, 0, 0, Math.PI * 2);
    ctx.fill();
    inkStroke(ctx, 4.5);
    ctx.stroke();

    // Bruzda pośrodkowa — bez niej owal nie czyta się jako język.
    ctx.strokeStyle = 'rgba(180, 90, 100, 0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(TONGUE.centerX, TONGUE.centerY - TONGUE.radiusY * 0.55);
    ctx.lineTo(TONGUE.centerX, TONGUE.centerY + TONGUE.radiusY * 0.65);
    ctx.stroke();

    // Stworki rysujemy po nalocie, żeby były na wierzchu — to one są zadaniem.
    // Rysujemy je wyłącznie na etapie języka: na wcześniejszych byłyby ozdobą
    // bez znaczenia, a dziecko szukałoby sposobu, żeby je usunąć szczoteczką
    // przeznaczoną w tym momencie do czegoś innego.
    const showCritters = sim.mode === 'tongue';

    // Nalot na języku — bakterie, o których dzieci nie wiedzą.
    if (sim.tongueDirt > 0.01) {
      ctx.globalAlpha = clamp01(sim.tongueDirt) * 0.55;
      ctx.fillStyle = PALETTE.tongueCoat;
      ctx.beginPath();
      ctx.ellipse(
        TONGUE.centerX,
        TONGUE.centerY - 6,
        TONGUE.radiusX * 0.88,
        TONGUE.radiusY * 0.82,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    if (highlight) {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 4);
      ctx.strokeStyle = `rgba(255, 209, 102, ${0.4 + pulse * 0.5})`;
      ctx.lineWidth = 5;
      ctx.setLineDash([14, 10]);
      ctx.beginPath();
      ctx.ellipse(
        TONGUE.centerX,
        TONGUE.centerY,
        TONGUE.radiusX + 8,
        TONGUE.radiusY + 8,
        0,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (showCritters) this.drawCritters(ctx, sim);
    ctx.restore();
  }

  private drawTeeth(
    ctx: CanvasRenderingContext2D,
    sim: MouthSimulation,
    style: SurfaceStyle,
  ): void {
    ctx.save();
    DENTITION.forEach((tooth, id) => {
      const path = TOOTH_PATHS[id];
      if (!path) return;

      const key = `${sim.activeSurface}:${id}`;
      let gradient = this.toothGradients.get(key);
      if (!gradient) {
        gradient = ctx.createLinearGradient(0, tooth.y, 0, tooth.y + tooth.height);
        const flip = tooth.arch === 'upper';
        gradient.addColorStop(0, flip ? style.toothBottom : style.toothTop);
        gradient.addColorStop(0.45, style.toothTop);
        gradient.addColorStop(1, flip ? style.toothTop : style.toothBottom);
        this.toothGradients.set(key, gradient);
      }

      ctx.fillStyle = gradient;
      ctx.fill(path);

      // Gruby, ciepły kontur — najważniejszy pojedynczy element
      // „bajkowego" wyglądu. Cienka szara kreska sprawiała, że zęby
      // wyglądały jak elementy interfejsu, a nie jak rysunek.
      inkStroke(ctx, 4);
      ctx.stroke(path);

      void sim;
    });
    ctx.restore();
  }

  /**
   * Warstwy osadu. Maski są w połowie rozdzielczości, więc skalujemy je
   * przy rysowaniu — rozmycie skalowania działa tu na naszą korzyść.
   */
  private drawDirtLayers(ctx: CanvasRenderingContext2D, sim: MouthSimulation): void {
    ctx.save();
    ctx.clip(TEETH_UNION_PATH);

    const rect = this.getMaskRect(sim.maskScale);

    for (const kind of DIRT_KINDS) {
      const canvas = sim.getDirtLayer(kind);

      if (kind === 'plaque' && sim.disclosingActive) {
        // Wywoływacz płytki: to samo, co robi prawdziwa tabletka wybarwiająca.
        // Niewidoczny osad dostaje jasnofioletowy kolor i nie da się go przeoczyć.
        const stain = this.getDiscloseStain(canvas);
        // W etapie sprawdzania plama „oddycha" — pulsowanie przyciąga wzrok
        // mocniej niż statyczny kolor. Przez resztę mycia świeci równo, bo
        // migające zęby przez dwie minuty byłyby męczące.
        ctx.globalAlpha = sim.disclosingEmphasis
          ? 0.86 + 0.14 * Math.sin(this.time * 3.4)
          : 0.95;
        ctx.drawImage(stain, rect.sx, rect.sy, rect.sw, rect.sh, rect.dx, rect.dy, rect.dw, rect.dh);
        ctx.globalAlpha = 1;
        continue;
      }

      ctx.drawImage(canvas, rect.sx, rect.sy, rect.sw, rect.sh, rect.dx, rect.dy, rect.dw, rect.dh);
    }
    ctx.restore();
  }

  private drawFoam(ctx: CanvasRenderingContext2D, sim: MouthSimulation): void {
    ctx.save();
    ctx.clip(TEETH_UNION_PATH);
    const rect = this.getMaskRect(sim.maskScale);
    ctx.globalAlpha = 0.9;
    ctx.drawImage(
      sim.foamCanvas,
      rect.sx,
      rect.sy,
      rect.sw,
      rect.sh,
      rect.dx,
      rect.dy,
      rect.dw,
      rect.dh,
    );
    ctx.restore();
  }

  /**
   * Połysk czystego zęba.
   *
   * To jest wizualna nagroda całej gry: ząb doprowadzony do czystości
   * dostaje mocny refleks i przesuwający się błysk. Dziecko widzi różnicę
   * natychmiast i bez czytania czegokolwiek.
   */
  private drawShine(ctx: CanvasRenderingContext2D, sim: MouthSimulation): void {
    ctx.save();
    ctx.clip(TEETH_UNION_PATH);

    DENTITION.forEach((tooth, id) => {
      const shine = sim.toothShine(id);
      if (shine < 0.15) return;

      const cx = tooth.x + tooth.width * 0.34;
      const cy = tooth.y + tooth.height * (tooth.arch === 'upper' ? 0.34 : 0.42);

      // Stały refleks — gotowy stempel przeskalowany do rozmiaru zęba.
      const sprite = this.getShineSprite();
      const rx = tooth.width * 0.5;
      const ry = tooth.height * 0.34;
      ctx.globalAlpha = 0.9 * shine;
      ctx.drawImage(sprite, cx - rx, cy - ry, rx * 2, ry * 2);
      ctx.globalAlpha = 1;

      if (shine < 0.75) return;

      // Wędrujący błysk. Przesunięcie fazy zależy od numeru zęba,
      // żeby cały uśmiech nie mrugał jednocześnie jak choinka.
      const phase = (this.time * 0.55 + id * 0.13) % 1;
      const sweep = easeInOutSine(clamp01((phase - 0.1) / 0.28));
      if (phase > 0.38) return;

      const gx = tooth.x - tooth.width * 0.4 + sweep * tooth.width * 1.8;
      const glint = ctx.createLinearGradient(gx - 18, 0, gx + 18, 0);
      glint.addColorStop(0, 'rgba(255,255,255,0)');
      glint.addColorStop(0.5, `rgba(255,255,255,${0.75 * (shine - 0.75) * 4})`);
      glint.addColorStop(1, 'rgba(255,255,255,0)');

      ctx.fillStyle = glint;
      ctx.fillRect(gx - 20, tooth.y, 40, tooth.height);
    });

    ctx.restore();
  }

  private drawGaps(ctx: CanvasRenderingContext2D, sim: MouthSimulation): void {
    ctx.save();
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 5);

    for (const gap of INTERDENTAL_GAPS) {
      const dirt = sim.gapDirt[gap.id] ?? 0;
      if (dirt <= 0.02) continue;

      ctx.strokeStyle = `rgba(224, 57, 155, ${0.35 + dirt * 0.5})`;
      ctx.lineWidth = 7 * dirt + 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(gap.x, gap.topY + 6);
      ctx.lineTo(gap.x, gap.bottomY - 6);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 209, 102, ${0.25 + pulse * 0.35})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawQuadrantHighlight(ctx: CanvasRenderingContext2D, quadrantId: QuadrantId): void {
    const quadrant = QUADRANTS.find((q) => q.id === quadrantId);
    if (!quadrant) return;

    const pulse = 0.5 + 0.5 * Math.sin(this.time * 3);
    ctx.save();
    ctx.strokeStyle = `rgba(255, 209, 102, ${0.45 + pulse * 0.35})`;
    ctx.lineWidth = 5;
    ctx.setLineDash([18, 12]);
    ctx.lineDashOffset = -this.time * 40;
    ctx.beginPath();
    ctx.roundRect?.(
      quadrant.minX - 16,
      quadrant.minY - 16,
      quadrant.maxX - quadrant.minX + 32,
      quadrant.maxY - quadrant.minY + 32,
      22,
    );
    ctx.stroke();
    ctx.restore();
  }

  private drawToothHint(ctx: CanvasRenderingContext2D, toothId: number): void {
    const tooth = DENTITION[toothId];
    if (!tooth) return;

    const pulse = 0.5 + 0.5 * Math.sin(this.time * 6);
    const cx = tooth.x + tooth.width / 2;
    const cy = tooth.y + tooth.height / 2;
    const radius = Math.max(tooth.width, tooth.height) * 0.72 + pulse * 6;

    ctx.save();
    ctx.strokeStyle = `rgba(255, 209, 102, ${0.55 + pulse * 0.4})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // ---------------------------------------------------------------- pomocnicze

  /** Biały, miękko wygaszony okrąg używany jako refleks na zębie. */
  private getShineSprite(): HTMLCanvasElement {
    if (this.shineSprite) return this.shineSprite;

    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      gradient.addColorStop(0, 'rgba(255,255,255,0.95)');
      gradient.addColorStop(0.5, 'rgba(255,255,255,0.42)');
      gradient.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, size, size);
    }

    this.shineSprite = canvas;
    return canvas;
  }

  /**
   * Zwraca maskę przebarwioną na zadany kolor.
   * Bufor jest jeden i wielokrotnego użytku — tworzenie płótna co klatkę
   * byłoby najdroższą operacją w całym renderze.
   */
  /**
   * Stworki na języku.
   *
   * Świadomie sympatyczne: kolorowa kulka, wielkie oczy, uśmiech i trzy
   * nóżki. Straszenie pięciolatka bakteriami nie uczy mycia zębów — uczy
   * bania się własnej buzi. Kiwanie się z fazą zależną od stworka sprawia,
   * że grupa wygląda żywo, a nie jak rząd naklejek.
   */
  private drawCritters(ctx: CanvasRenderingContext2D, sim: MouthSimulation): void {
    const COLORS = [
      { body: '#8fe3a4', dark: '#5cc178' },
      { body: '#a9c7ff', dark: '#7ba3ee' },
      { body: '#ffc48f', dark: '#e8a45f' },
    ];

    ctx.save();
    for (const critter of sim.critters.items) {
      const wobble = Math.sin(this.time * 3.2 + critter.phase);
      const squash = 1 + wobble * 0.06;
      const cx = critter.x + Math.cos(this.time * 1.4 + critter.phase) * 2.5;
      const cy = critter.y + wobble * 2;
      const r = critter.radius * clamp01(0.55 + critter.health * 0.45);
      const color = COLORS[critter.variant % COLORS.length]!;

      // Nóżki — trzy kreski pod spodem, machają razem z korpusem.
      ctx.strokeStyle = color.dark;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      for (let leg = -1; leg <= 1; leg += 1) {
        const lx = cx + leg * r * 0.5;
        ctx.beginPath();
        ctx.moveTo(lx, cy + r * 0.6);
        ctx.lineTo(lx + wobble * 2, cy + r * 1.15);
        ctx.stroke();
      }

      ctx.fillStyle = color.body;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * squash, 0, 0, Math.PI * 2);
      ctx.fill();
      inkStroke(ctx, 2.6);
      ctx.stroke();

      // Oczy i uśmiech.
      ctx.fillStyle = '#ffffff';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(cx + side * r * 0.32, cy - r * 0.12, r * 0.24, r * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = PALETTE.text;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(cx + side * r * 0.32, cy - r * 0.08, r * 0.11, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = PALETTE.text;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy + r * 0.22, r * 0.28, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Wybarwiona płytka: maska ze wzmocnionym kryciem, pokolorowana na fiolet.
   *
   * Wynik jest zapamiętywany między klatkami — patrz {@link stainAge}.
   */
  private getDiscloseStain(source: HTMLCanvasElement): HTMLCanvasElement {
    const fresh =
      this.stainSource === source && this.stainAge < MouthRenderer.STAIN_REFRESH_SECONDS;
    if (fresh && this.tintCanvas) return this.tintCanvas;

    const result = this.tintMask(source, PALETTE.disclose, MouthRenderer.STAIN_PASSES);
    this.stainSource = source;
    this.stainAge = 0;
    return result;
  }

  /**
   * Ślad wywoływacza na brzegu dziąsła.
   *
   * Płytka gromadzi się przy szyjce zęba i prawdziwy wywoływacz barwi tam
   * również dziąsło. Bez tego pasa fiolet kończył się równo na krawędzi zęba,
   * przez co miejsce najczęściej pomijane przy myciu — czyli linia dziąsła —
   * wyglądało na czyste. Rysujemy tę samą maskę przesuniętą o kilka pikseli
   * w stronę dziąsła i przyciętą do dziąsła, więc ślad pojawia się wyłącznie
   * tam, gdzie faktycznie została płytka.
   */
  private drawGumlineStain(ctx: CanvasRenderingContext2D, sim: MouthSimulation): void {
    const stain = this.getDiscloseStain(sim.getDirtLayer('plaque'));
    const rect = this.getMaskRect(sim.maskScale);

    ctx.save();
    ctx.clip(this.getInteriorPath());
    ctx.globalAlpha = 0.5;
    for (const arch of ['upper', 'lower'] as const) {
      const shift = arch === 'upper' ? -9 : 9;
      ctx.drawImage(
        stain,
        rect.sx,
        rect.sy,
        rect.sw,
        rect.sh,
        rect.dx,
        rect.dy + shift,
        rect.dw,
        rect.dh,
      );
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  private tintMask(
    source: HTMLCanvasElement,
    color: string,
    passes = 1,
  ): HTMLCanvasElement {
    if (!this.tintCanvas || !this.tintCtx) {
      const canvas = document.createElement('canvas');
      canvas.width = source.width;
      canvas.height = source.height;
      const context = canvas.getContext('2d');
      if (!context) return source;
      this.tintCanvas = canvas;
      this.tintCtx = context;
    }

    const ctx = this.tintCtx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, this.tintCanvas.width, this.tintCanvas.height);
    for (let pass = 0; pass < passes; pass += 1) ctx.drawImage(source, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, this.tintCanvas.width, this.tintCanvas.height);
    ctx.globalCompositeOperation = 'source-over';

    return this.tintCanvas;
  }
}
