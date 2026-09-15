import {
  ARCH_SPECS,
  INTERDENTAL_GAP,
  MOUTH_CENTER_X,
  PERSPECTIVE,
  type ToothSpec,
} from '../config/dentition.data';
import type { ArchId, ToothDefinition, ToothKind } from './types';

/**
 * Buduje konkretny układ zębów z deklaratywnej specyfikacji łuków.
 *
 * Layout jest generowany, a nie wpisany ręcznie 20 razy — zmiana jednego
 * wymiaru w `dentition.data.ts` przelicza całość i zachowuje symetrię.
 */

const ARCH_LABEL: Record<ArchId, string> = {
  upper: 'górny',
  lower: 'dolny',
};

const KIND_LABEL: Record<ToothKind, string> = {
  incisor: 'przedni ząbek',
  lateral: 'boczny ząbek',
  canine: 'kiełek',
  molar: 'trzonowiec',
};

type Side = -1 | 1;

/** Etykieta strony z perspektywy dziecka patrzącego na ekran. */
const sideLabel = (side: Side): string => (side === -1 ? 'po lewej' : 'po prawej');

interface Placement {
  readonly centerX: number;
  readonly width: number;
}

/**
 * Rozmieszcza połowę łuku od linii środkowej na zewnątrz, uwzględniając
 * zwężanie perspektywiczne. Zwraca pozycje w kolejności od środka.
 */
function placeHalfArch(teeth: readonly ToothSpec[], side: Side, halfSpan: number): Placement[] {
  const placements: Placement[] = [];
  let cursor = INTERDENTAL_GAP / 2;

  for (const spec of teeth) {
    // Wstępny środek bez perspektywy, żeby wyznaczyć współczynnik zwężenia.
    const rawCenterOffset = cursor + spec.width / 2;
    const t = Math.min(1, rawCenterOffset / halfSpan);
    const width = spec.width * (1 - PERSPECTIVE.widthFalloff * t * t);

    placements.push({
      centerX: MOUTH_CENTER_X + side * (cursor + width / 2),
      width,
    });
    cursor += width + INTERDENTAL_GAP;
  }

  return placements;
}

function createDentition(): ToothDefinition[] {
  const definitions: ToothDefinition[] = [];
  let id = 0;

  for (const archSpec of ARCH_SPECS) {
    const halfSpan =
      archSpec.teeth.reduce((sum, tooth) => sum + tooth.width + INTERDENTAL_GAP, 0) -
      INTERDENTAL_GAP / 2;

    for (const side of [-1, 1] as const) {
      const placements = placeHalfArch(archSpec.teeth, side, halfSpan);

      placements.forEach((placement, index) => {
        const spec = archSpec.teeth[index] as ToothSpec;
        const t = Math.min(1, Math.abs(placement.centerX - MOUTH_CENTER_X) / halfSpan);
        const falloff = t * t;

        const height = spec.height * (1 - PERSPECTIVE.heightFalloff * falloff);
        const gumShift = PERSPECTIVE.gumCurve * falloff;

        // Zęby górne wyrastają z dziąsła w dół, dolne w górę.
        const y =
          archSpec.arch === 'upper'
            ? archSpec.gumLineY + gumShift
            : archSpec.gumLineY - gumShift - height;

        definitions.push({
          id: id++,
          arch: archSpec.arch,
          kind: spec.kind,
          name: `${ARCH_LABEL[archSpec.arch]} ${KIND_LABEL[spec.kind]} ${sideLabel(side)}`,
          x: placement.centerX - placement.width / 2,
          y,
          width: placement.width,
          height,
          freeEdgeRadius: spec.freeEdgeRadius,
          gumEdgeRadius: spec.gumEdgeRadius,
          soilMultiplier: spec.soilMultiplier,
        });
      });
    }
  }

  return definitions;
}

/** Niezmienny układ uzębienia — pojedyncze źródło prawdy dla symulacji i renderu. */
export const DENTITION: readonly ToothDefinition[] = Object.freeze(createDentition());

export const TOOTH_COUNT = DENTITION.length;

/** Prostokąt obejmujący całe uzębienie — używany do kadrowania i masek. */
export const DENTITION_BOUNDS = DENTITION.reduce(
  (bounds, tooth) => ({
    minX: Math.min(bounds.minX, tooth.x),
    minY: Math.min(bounds.minY, tooth.y),
    maxX: Math.max(bounds.maxX, tooth.x + tooth.width),
    maxY: Math.max(bounds.maxY, tooth.y + tooth.height),
  }),
  { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
);

/**
 * Buduje ścieżkę zęba: krawędź przydziąsłowa jest lekko zaokrąglona,
 * krawędź swobodna (zgryzowa) wyraźnie bardziej — tak wyglądają zęby mleczne.
 */
export function buildToothPath(tooth: ToothDefinition): Path2D {
  const path = new Path2D();
  const { x, y, width: w, height: h } = tooth;
  const maxRadius = Math.min(w, h) / 2;
  const gumR = Math.min(tooth.gumEdgeRadius, maxRadius);
  const freeR = Math.min(tooth.freeEdgeRadius, maxRadius);

  // `topR` to promień przy krawędzi górnej danego zęba — dla łuku górnego
  // górna krawędź przylega do dziąsła, dla dolnego jest krawędzią swobodną.
  const topR = tooth.arch === 'upper' ? gumR : freeR;
  const bottomR = tooth.arch === 'upper' ? freeR : gumR;

  path.moveTo(x + topR, y);
  path.lineTo(x + w - topR, y);
  path.quadraticCurveTo(x + w, y, x + w, y + topR);
  path.lineTo(x + w, y + h - bottomR);
  path.quadraticCurveTo(x + w, y + h, x + w - bottomR, y + h);
  path.lineTo(x + bottomR, y + h);
  path.quadraticCurveTo(x, y + h, x, y + h - bottomR);
  path.lineTo(x, y + topR);
  path.quadraticCurveTo(x, y, x + topR, y);
  path.closePath();

  return path;
}

/** Ścieżki zębów budowane raz — Path2D jest niemutowalny i tani w ponownym użyciu. */
export const TOOTH_PATHS: readonly Path2D[] = DENTITION.map(buildToothPath);

/**
 * Suma wszystkich zębów jako jedna ścieżka.
 * Używana do przycinania warstw osadu i piany, żeby nic nie "wylewało się"
 * na dziąsła i wargi.
 */
export const TEETH_UNION_PATH: Path2D = TOOTH_PATHS.reduce((union, path) => {
  union.addPath(path);
  return union;
}, new Path2D());
