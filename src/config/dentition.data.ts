import type { ArchId, ToothKind } from '../domain/types';

/**
 * Opis układu uzębienia mlecznego widzianego od przodu (uśmiech).
 *
 * Modelujemy 20 zębów mlecznych — po 10 w łuku — bo gra celuje w dzieci
 * w wieku przedszkolnym i wczesnoszkolnym. Wymiary podane są dla połowy łuku,
 * licząc od linii środkowej na zewnątrz; druga połowa powstaje przez odbicie.
 */

export interface ToothSpec {
  readonly kind: ToothKind;
  readonly width: number;
  readonly height: number;
  readonly freeEdgeRadius: number;
  readonly gumEdgeRadius: number;
  readonly soilMultiplier: number;
}

export interface ArchSpec {
  readonly arch: ArchId;
  /** Linia dziąsła: górna krawędź zębów górnych / dolna krawędź zębów dolnych. */
  readonly gumLineY: number;
  /** Zęby od linii środkowej na zewnątrz. */
  readonly teeth: readonly ToothSpec[];
}

export const MOUTH_CENTER_X = 640;

/** Odstęp międzyzębowy — miejsce, w którym realnie gromadzi się płytka. */
export const INTERDENTAL_GAP = 4;

/** Siła "perspektywy": jak mocno zęby przy kącikach ust maleją. */
export const PERSPECTIVE = {
  widthFalloff: 0.1,
  heightFalloff: 0.26,
  gumCurve: 7,
} as const;

export const ARCH_SPECS: readonly ArchSpec[] = [
  {
    arch: 'upper',
    gumLineY: 234,
    teeth: [
      { kind: 'incisor', width: 76, height: 120, freeEdgeRadius: 16, gumEdgeRadius: 8, soilMultiplier: 0.85 },
      { kind: 'lateral', width: 60, height: 102, freeEdgeRadius: 14, gumEdgeRadius: 8, soilMultiplier: 1.0 },
      { kind: 'canine', width: 56, height: 108, freeEdgeRadius: 20, gumEdgeRadius: 8, soilMultiplier: 1.1 },
      { kind: 'molar', width: 68, height: 94, freeEdgeRadius: 18, gumEdgeRadius: 10, soilMultiplier: 1.45 },
      { kind: 'molar', width: 72, height: 88, freeEdgeRadius: 20, gumEdgeRadius: 10, soilMultiplier: 1.5 },
    ],
  },
  {
    arch: 'lower',
    gumLineY: 502,
    teeth: [
      { kind: 'incisor', width: 54, height: 86, freeEdgeRadius: 12, gumEdgeRadius: 8, soilMultiplier: 0.9 },
      { kind: 'lateral', width: 58, height: 90, freeEdgeRadius: 13, gumEdgeRadius: 8, soilMultiplier: 1.0 },
      { kind: 'canine', width: 56, height: 98, freeEdgeRadius: 18, gumEdgeRadius: 8, soilMultiplier: 1.1 },
      { kind: 'molar', width: 68, height: 92, freeEdgeRadius: 18, gumEdgeRadius: 10, soilMultiplier: 1.45 },
      { kind: 'molar', width: 72, height: 88, freeEdgeRadius: 20, gumEdgeRadius: 10, soilMultiplier: 1.5 },
    ],
  },
];
