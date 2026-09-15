import { GAME_CONFIG } from '../config/gameConfig';
import { DENTITION, TOOTH_PATHS } from './dentition';
import type { ToothDefinition } from './types';

/**
 * Mapa "piksel maski -> identyfikator zęba", współdzielona przez wszystkie
 * powierzchnie zębów i obie warstwy (osad, piana).
 *
 * Dlaczego osobna klasa: budowa mapy wymaga 20 rasteryzacji i odczytów pikseli.
 * Gdyby każda instancja {@link DirtField} liczyła ją od nowa, start gry na
 * tablecie wydłużyłby się kilkukrotnie bez żadnego zysku — geometria uzębienia
 * jest przecież ta sama dla strony zewnętrznej, żującej i wewnętrznej.
 */

export const NO_TOOTH = -1;

export class ToothIndexMap {
  readonly width: number;
  readonly height: number;
  readonly scale: number;

  /** Indeks zęba dla każdego piksela maski (lub NO_TOOTH). */
  readonly index: Int16Array;

  /** Liczba pikseli zęba w siatce próbkowania — mianownik przy liczeniu pokrycia. */
  readonly sampleCount: Int32Array;

  constructor(private readonly teeth: readonly ToothDefinition[] = DENTITION) {
    this.scale = GAME_CONFIG.dirtMaskScale;
    this.width = Math.round(1280 * this.scale);
    this.height = Math.round(720 * this.scale);
    this.index = new Int16Array(this.width * this.height).fill(NO_TOOTH);
    this.sampleCount = new Int32Array(this.teeth.length);
    this.build();
  }

  toothAt(designX: number, designY: number): number {
    const x = Math.round(designX * this.scale);
    const y = Math.round(designY * this.scale);
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return NO_TOOTH;
    return this.index[y * this.width + x]!;
  }

  /**
   * Rasteryzuje każdy ząb osobno.
   *
   * Osobno, a nie w jednym przebiegu z różnymi kolorami, bo antyaliasing
   * mieszałby identyfikatory sąsiadujących zębów i tworzył nieistniejące numery.
   */
  private build(): void {
    const canvas = document.createElement('canvas');
    canvas.width = this.width;
    canvas.height = this.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Brak kontekstu 2D przy budowie mapy zębów.');

    this.teeth.forEach((tooth, id) => {
      const path = TOOTH_PATHS[id];
      if (!path) return;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.width, this.height);
      ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
      ctx.fillStyle = '#ffffff';
      ctx.fill(path);
      ctx.setTransform(1, 0, 0, 1, 0, 0);

      // Czytamy tylko prostokąt obejmujący ząb — 20 pełnych odczytów byłoby marnotrawstwem.
      const bx = Math.max(0, Math.floor(tooth.x * this.scale) - 2);
      const by = Math.max(0, Math.floor(tooth.y * this.scale) - 2);
      const bw = Math.min(this.width - bx, Math.ceil(tooth.width * this.scale) + 4);
      const bh = Math.min(this.height - by, Math.ceil(tooth.height * this.scale) + 4);
      if (bw <= 0 || bh <= 0) return;

      const { data } = ctx.getImageData(bx, by, bw, bh);
      for (let y = 0; y < bh; y += 1) {
        for (let x = 0; x < bw; x += 1) {
          // Próg 128 odcina półprzezroczysty brzeg antyaliasingu.
          if (data[(y * bw + x) * 4 + 3]! > 128) {
            this.index[(by + y) * this.width + (bx + x)] = id;
          }
        }
      }
    });

    const stride = GAME_CONFIG.coverageSampleStride;
    for (let y = 0; y < this.height; y += stride) {
      const row = y * this.width;
      for (let x = 0; x < this.width; x += stride) {
        const id = this.index[row + x]!;
        if (id !== NO_TOOTH) this.sampleCount[id] += 1;
      }
    }
  }
}

let shared: ToothIndexMap | null = null;

/** Leniwie tworzona instancja współdzielona. */
export function getSharedToothIndexMap(): ToothIndexMap {
  shared ??= new ToothIndexMap();
  return shared;
}
