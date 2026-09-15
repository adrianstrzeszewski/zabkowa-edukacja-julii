import { DIRT_PROFILES, GAME_CONFIG } from '../config/gameConfig';
import { clamp01, smoothstep } from '../core/math';
import type { Random } from '../core/random';
import { DENTITION } from './dentition';
import { getSharedToothIndexMap, NO_TOOTH, type ToothIndexMap } from './ToothIndexMap';
import { DIRT_KINDS, type DirtKind, type ToothDefinition } from './types';

/**
 * Symulacja zabrudzeń jednej powierzchni uzębienia jako maski pikselowe.
 *
 * DLACZEGO PIKSELE, A NIE LICZNIK NA ZĄB
 * ---------------------------------------
 * Prostszy model ("ząb jest brudny w 40%") jest tani, ale nie uczy techniki —
 * dziecko widzi pasek postępu, nie miejsce do doczyszczenia. Maska pikselowa
 * pokazuje dokładnie *gdzie* został osad, więc gracz musi trafić szczoteczką
 * w linię dziąseł i przestrzenie międzyzębowe, czyli tam, gdzie w rzeczywistości
 * gromadzi się płytka.
 *
 * KOSZT I JEGO KONTROLA
 * ---------------------
 * Maski trzymamy w 1/2 rozdzielczości projektowej (640x360) — osad jest z natury
 * nieostry, a wypełnianie jest 4x tańsze. Odczyt pokrycia (`getImageData`)
 * wykonujemy kilka razy na sekundę z próbkowaniem co drugi piksel, nie co klatkę.
 *
 * Instancja odpowiada JEDNEJ powierzchni (zewnętrznej, żującej albo wewnętrznej).
 * Mapa przynależności pikseli do zębów jest współdzielona — patrz {@link ToothIndexMap}.
 */

interface DirtLayer {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  /** Kolor rozłożony na składowe — unikamy parsowania stringa przy każdej plamie. */
  readonly rgb: readonly [number, number, number];
}

/** Limit prób przy losowaniu miejsca na plamę. */
const MAX_SPAWN_ATTEMPTS = 10;

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  const full =
    value.length === 3
      ? value
          .split('')
          .map((c) => c + c)
          .join('')
      : value;
  const int = Number.parseInt(full, 16);
  return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
}

function createContext(width: number, height: number, readFrequently: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: true, willReadFrequently: readFrequently });
  if (!ctx) {
    throw new Error('Przeglądarka nie udostępniła kontekstu 2D — gra nie może działać.');
  }
  return ctx;
}

export class DirtField {
  readonly maskWidth: number;
  readonly maskHeight: number;
  readonly maskScale: number;

  private readonly layers = new Map<DirtKind, DirtLayer>();
  private readonly coverage: Float32Array;
  private readonly kindIndex: ReadonlyMap<DirtKind, number>;

  constructor(
    private readonly indexMap: ToothIndexMap = getSharedToothIndexMap(),
    private readonly teeth: readonly ToothDefinition[] = DENTITION,
  ) {
    this.maskScale = indexMap.scale;
    this.maskWidth = indexMap.width;
    this.maskHeight = indexMap.height;

    this.kindIndex = new Map(DIRT_KINDS.map((kind, index) => [kind, index]));

    for (const kind of DIRT_KINDS) {
      const ctx = createContext(this.maskWidth, this.maskHeight, true);
      this.layers.set(kind, { canvas: ctx.canvas, ctx, rgb: hexToRgb(DIRT_PROFILES[kind].color) });
    }

    this.coverage = new Float32Array(this.teeth.length * DIRT_KINDS.length);
  }

  // ---------------------------------------------------------------- zapytania

  toothAt(designX: number, designY: number): number {
    return this.indexMap.toothAt(designX, designY);
  }

  getCoverage(toothId: number, kind: DirtKind): number {
    const k = this.kindIndex.get(kind);
    if (k === undefined) return 0;
    return this.coverage[toothId * DIRT_KINDS.length + k] ?? 0;
  }

  /** Płótno warstwy — renderer rysuje je bezpośrednio, bez kopiowania pikseli. */
  getLayerCanvas(kind: DirtKind): HTMLCanvasElement {
    const layer = this.layers.get(kind);
    if (!layer) throw new Error(`Nieznana warstwa zabrudzenia: ${kind}`);
    return layer.canvas;
  }

  // ---------------------------------------------------------------- mutacje

  reset(): void {
    for (const layer of this.layers.values()) {
      layer.ctx.setTransform(1, 0, 0, 1, 0, 0);
      layer.ctx.globalCompositeOperation = 'source-over';
      layer.ctx.clearRect(0, 0, this.maskWidth, this.maskHeight);
    }
    this.coverage.fill(0);
  }

  /**
   * Dokłada jedną plamę wskazanego rodzaju na wskazany ząb.
   *
   * Miejsce losowane jest z przewagą przy linii dziąseł i przy krawędziach
   * bocznych (przestrzenie międzyzębowe) — czyli tam, gdzie osad odkłada się
   * naprawdę. To nie kosmetyka, tylko sedno wartości edukacyjnej gry.
   */
  soilTooth(toothId: number, kind: DirtKind, rng: Random): void {
    const tooth = this.teeth[toothId];
    const layer = this.layers.get(kind);
    if (!tooth || !layer) return;

    const spot = this.pickSoilSpot(tooth, toothId, rng);
    if (!spot) return;

    const profile = DIRT_PROFILES[kind];
    const [minR, maxR] = profile.blobRadius;
    const radius = rng.range(minR, maxR) * this.maskScale;

    this.paintBlob(
      layer,
      spot.x * this.maskScale,
      spot.y * this.maskScale,
      radius,
      profile.blobAlpha,
      rng,
    );
  }

  /**
   * Ściera zabrudzenie wzdłuż odcinka ruchu szczoteczki.
   *
   * MODEL: usunięcie osadu jest proporcjonalne do PRZEBYTEJ DROGI włosia,
   * a nie do czasu przyciśnięcia. Wynika to wprost z fizyki — czas, przez który
   * dany punkt pozostaje pod włosiem, maleje odwrotnie proporcjonalnie do
   * prędkości, więc jedno przejście zdejmuje tyle samo niezależnie od tempa,
   * ale szybszy ruch daje więcej przejść w tej samej sekundzie.
   *
   * Konsekwencja dla gracza: trzymanie szczoteczki w miejscu prawie nie działa.
   *
   * @param effectiveness mnożnik 0..1 osobno dla każdego rodzaju osadu
   *        (uwzględnia obecność pasty, jakość techniki i poziom trudności)
   * @param dt czas kroku symulacji — używany wyłącznie dla ruchu zerowego
   * @returns przybliżona ilość zdjętego osadu, do sprzężenia zwrotnego
   */
  brushSegment(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    radius: number,
    effectiveness: Readonly<Record<DirtKind, number>>,
    dt: number,
  ): number {
    const { maxStampSpacing, maxStampsPerSegment, perStampAlpha, idleEfficiency } =
      GAME_CONFIG.brush;

    const s = this.maskScale;
    const x0 = fromX * s;
    const y0 = fromY * s;
    const x1 = toX * s;
    const y1 = toY * s;
    const maskRadius = radius * s;

    const length = Math.hypot(x1 - x0, y1 - y0);
    const spacing = maxStampSpacing * s;
    const moving = length > spacing * 0.25;

    const steps = moving ? Math.min(maxStampsPerSegment, Math.ceil(length / spacing)) : 0;
    const stampAlpha = moving ? perStampAlpha : perStampAlpha * idleEfficiency * dt * 60;

    let removed = 0;

    for (const kind of DIRT_KINDS) {
      const layer = this.layers.get(kind);
      if (!layer) continue;

      const strength = clamp01(
        stampAlpha * (effectiveness[kind] ?? 0) * DIRT_PROFILES[kind].erasability,
      );
      if (strength <= 0.0005) continue;

      const ctx = layer.ctx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'destination-out';

      for (let i = 0; i <= steps; i += 1) {
        const t = steps === 0 ? 1 : i / steps;
        this.paintEraser(ctx, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, maskRadius, strength);
      }

      ctx.globalCompositeOperation = 'source-over';
      removed += strength * (steps + 1);
    }

    return removed;
  }

  /**
   * Równomiernie zmywa wskazaną warstwę na całej powierzchni.
   * Woda zabiera luźne resztki, ale nie płytkę i nie kamień — to celowe.
   */
  washLayer(kind: DirtKind, amount: number): void {
    const layer = this.layers.get(kind);
    if (!layer || amount <= 0) return;

    const ctx = layer.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = `rgba(0,0,0,${clamp01(amount)})`;
    ctx.fillRect(0, 0, this.maskWidth, this.maskHeight);
    ctx.globalCompositeOperation = 'source-over';
  }

  /** Odczytuje faktyczne pokrycie z masek. Wywoływane kilka razy na sekundę. */
  sampleCoverage(): void {
    const stride = GAME_CONFIG.coverageSampleStride;
    const kindCount = DIRT_KINDS.length;
    const sums = new Float64Array(this.teeth.length);
    const { index, sampleCount } = this.indexMap;

    for (let k = 0; k < kindCount; k += 1) {
      const layer = this.layers.get(DIRT_KINDS[k]!);
      if (!layer) continue;

      layer.ctx.setTransform(1, 0, 0, 1, 0, 0);
      const { data } = layer.ctx.getImageData(0, 0, this.maskWidth, this.maskHeight);
      sums.fill(0);

      for (let y = 0; y < this.maskHeight; y += stride) {
        const row = y * this.maskWidth;
        for (let x = 0; x < this.maskWidth; x += stride) {
          const pixel = row + x;
          const id = index[pixel]!;
          if (id === NO_TOOTH) continue;
          sums[id] += data[pixel * 4 + 3]!;
        }
      }

      for (let id = 0; id < this.teeth.length; id += 1) {
        const denominator = sampleCount[id]! * 255;
        this.coverage[id * kindCount + k] = denominator > 0 ? sums[id]! / denominator : 0;
      }
    }
  }

  // ---------------------------------------------------------------- prywatne

  /**
   * Waga miejsca na powierzchni zęba: 1 = osad odkłada się tu najchętniej.
   * `u`, `v` to współrzędne lokalne 0..1 (v liczone od górnej krawędzi).
   */
  private soilWeight(tooth: ToothDefinition, u: number, v: number): number {
    const gumDistance = tooth.arch === 'upper' ? v : 1 - v;
    const lateral = Math.abs(u - 0.5) * 2;

    const gumBand = 1 - smoothstep(0.05, 0.5, gumDistance);
    const interdental = smoothstep(0.55, 1, lateral);

    return clamp01(0.14 + 0.8 * gumBand + 0.55 * interdental);
  }

  private pickSoilSpot(
    tooth: ToothDefinition,
    toothId: number,
    rng: Random,
  ): { x: number; y: number } | null {
    let fallback: { x: number; y: number } | null = null;

    for (let attempt = 0; attempt < MAX_SPAWN_ATTEMPTS; attempt += 1) {
      const u = rng.next();
      const v = rng.next();
      const x = tooth.x + u * tooth.width;
      const y = tooth.y + v * tooth.height;

      // Punkt musi realnie leżeć na zębie — rogi prostokąta wypadają poza ścieżkę.
      if (this.indexMap.toothAt(x, y) !== toothId) continue;
      fallback ??= { x, y };

      if (rng.next() <= this.soilWeight(tooth, u, v)) return { x, y };
    }

    return fallback;
  }

  /** Plama złożona z kilku miękkich kropli — pojedyncze koło wygląda jak naklejka. */
  private paintBlob(
    layer: DirtLayer,
    x: number,
    y: number,
    radius: number,
    alpha: number,
    rng: Random,
  ): void {
    const ctx = layer.ctx;
    const [r, g, b] = layer.rgb;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';

    for (let i = 0; i < 3; i += 1) {
      const angle = rng.next() * Math.PI * 2;
      const dist = i === 0 ? 0 : rng.range(0.15, 0.55) * radius;
      const cx = x + Math.cos(angle) * dist;
      const cy = y + Math.sin(angle) * dist;
      const cr = radius * (i === 0 ? 1 : rng.range(0.45, 0.8));
      if (cr <= 0.5) continue;

      const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, cr);
      gradient.addColorStop(0, `rgba(${r},${g},${b},${alpha})`);
      gradient.addColorStop(0.6, `rgba(${r},${g},${b},${alpha * 0.72})`);
      gradient.addColorStop(1, `rgba(${r},${g},${b},0)`);

      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Miękka gumka: mocniej w środku włosia, słabiej przy krawędzi. */
  private paintEraser(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    strength: number,
  ): void {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, `rgba(0,0,0,${clamp01(strength)})`);
    gradient.addColorStop(0.65, `rgba(0,0,0,${clamp01(strength * 0.7)})`);
    gradient.addColorStop(1, 'rgba(0,0,0,0)');

    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
}
