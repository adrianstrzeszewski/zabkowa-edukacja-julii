import { MOUTH_CENTER_X } from '../config/dentition.data';
import { DENTITION, DENTITION_BOUNDS } from './dentition';
import { QUADRANT_ORDER, type QuadrantId, type ToothDefinition } from './types';

/**
 * Podział uzębienia na obszary robocze: ćwiartki (rytm "30 sekund na ćwiartkę")
 * oraz przestrzenie międzyzębowe (praca nicią).
 *
 * Wszystko wyliczane z jednego źródła prawdy — układu zębów. Ręczne listy
 * identyfikatorów rozjechałyby się przy pierwszej zmianie geometrii.
 *
 * UWAGA TERMINOLOGICZNA: "lewa" i "prawa" są tu z perspektywy DZIECKA
 * patrzącego na ekran, nie z perspektywy stomatologa. Dla pięciolatka
 * "po lewej" musi znaczyć to, co widzi po swojej lewej stronie.
 */

export interface QuadrantDefinition {
  readonly id: QuadrantId;
  readonly label: string;
  readonly toothIds: readonly number[];
  /** Środek obszaru — cel dla wskaźnika Julii i ramki podpowiedzi. */
  readonly centerX: number;
  readonly centerY: number;
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

const QUADRANT_LABELS: Record<QuadrantId, string> = {
  'upper-right': 'górne ząbki po prawej',
  'upper-left': 'górne ząbki po lewej',
  'lower-left': 'dolne ząbki po lewej',
  'lower-right': 'dolne ząbki po prawej',
};

function quadrantOf(tooth: ToothDefinition): QuadrantId {
  const onLeftSideOfScreen = tooth.x + tooth.width / 2 < MOUTH_CENTER_X;
  if (tooth.arch === 'upper') return onLeftSideOfScreen ? 'upper-left' : 'upper-right';
  return onLeftSideOfScreen ? 'lower-left' : 'lower-right';
}

function buildQuadrants(): QuadrantDefinition[] {
  return QUADRANT_ORDER.map((id) => {
    const teeth = DENTITION.filter((tooth) => quadrantOf(tooth) === id);
    const minX = Math.min(...teeth.map((t) => t.x));
    const maxX = Math.max(...teeth.map((t) => t.x + t.width));
    const minY = Math.min(...teeth.map((t) => t.y));
    const maxY = Math.max(...teeth.map((t) => t.y + t.height));

    return {
      id,
      label: QUADRANT_LABELS[id],
      toothIds: teeth.map((t) => t.id),
      centerX: (minX + maxX) / 2,
      centerY: (minY + maxY) / 2,
      minX,
      minY,
      maxX,
      maxY,
    };
  });
}

export const QUADRANTS: readonly QuadrantDefinition[] = buildQuadrants();

export const QUADRANT_BY_TOOTH: readonly QuadrantId[] = DENTITION.map(quadrantOf);

/** Przestrzeń międzyzębowa — miejsce pracy nicią dentystyczną. */
export interface InterdentalGap {
  readonly id: number;
  readonly leftToothId: number;
  readonly rightToothId: number;
  readonly x: number;
  /** Zakres pionowy szczeliny. */
  readonly topY: number;
  readonly bottomY: number;
  readonly quadrant: QuadrantId;
}

function buildGaps(): InterdentalGap[] {
  const gaps: InterdentalGap[] = [];
  let id = 0;

  for (const arch of ['upper', 'lower'] as const) {
    const row = DENTITION.filter((tooth) => tooth.arch === arch).sort((a, b) => a.x - b.x);

    for (let i = 0; i < row.length - 1; i += 1) {
      const left = row[i]!;
      const right = row[i + 1]!;
      const x = (left.x + left.width + right.x) / 2;
      const topY = Math.min(left.y, right.y);
      const bottomY = Math.max(left.y + left.height, right.y + right.height);

      gaps.push({
        id: id++,
        leftToothId: left.id,
        rightToothId: right.id,
        x,
        topY,
        bottomY,
        quadrant: quadrantOf(left),
      });
    }
  }

  return gaps;
}

export const INTERDENTAL_GAPS: readonly InterdentalGap[] = buildGaps();

/**
 * Język — osobny obszar czyszczenia.
 * Rysowany i testowany jako elipsa w dolnej części jamy ustnej.
 */
export const TONGUE = {
  centerX: (DENTITION_BOUNDS.minX + DENTITION_BOUNDS.maxX) / 2,
  // Język leży w głębi, między łukami — nie może zasłaniać zębów dolnych.
  centerY: (DENTITION_BOUNDS.minY + DENTITION_BOUNDS.maxY) / 2 + 34,
  radiusX: 152,
  radiusY: 46,
} as const;

export function isOverTongue(x: number, y: number): boolean {
  const dx = (x - TONGUE.centerX) / TONGUE.radiusX;
  const dy = (y - TONGUE.centerY) / TONGUE.radiusY;
  return dx * dx + dy * dy <= 1;
}
