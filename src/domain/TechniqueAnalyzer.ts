import { clamp01, damp, normalize } from '../core/math';
import type { ArchId, BrushTechnique } from './types';

/**
 * Rozpoznawanie sposobu prowadzenia szczoteczki.
 *
 * DLACZEGO TO JEST W GRZE
 * -----------------------
 * Samo "zamalowanie" brudu nauczyłoby dziecko, że zęby myje się dowolnym
 * machaniem. Stomatolodzy uczą czegoś innego:
 *
 *  - ruchy OKRĘŻNE (metoda Fonesa) — podstawa dla dzieci przedszkolnych,
 *  - ruchy WYMIATAJĄCE od dziąsła w stronę korony ("od czerwonego do białego"),
 *  - ruchy SZORUJĄCE w poziomie — technika błędna: wpychają osad pod dziąsło
 *    i z czasem powodują recesje.
 *
 * Analizator ocenia ostatni ułamek sekundy ruchu i zwraca mnożnik skuteczności.
 * Świadomie NIE blokuje postępu przy złej technice — trzylatek musi mieć poczucie
 * sprawczości. Zła technika po prostu czyści wolniej, a Julia mówi, co poprawić.
 */

/** Ile ostatnich odcinków ruchu bierzemy pod uwagę (~0,4 s przy 60 Hz). */
const WINDOW_SIZE = 26;

/** Poniżej tej długości odcinek uznajemy za brak ruchu i pomijamy. */
const MIN_SEGMENT_LENGTH = 0.6;

export interface TechniqueReading {
  readonly technique: BrushTechnique;
  /** Mnożnik skuteczności czyszczenia. */
  readonly effectiveness: number;
  /** Jakość 0..1 — do oceny końcowej i do pochwał Julii. */
  readonly quality: number;
}

export class TechniqueAnalyzer {
  private readonly dx = new Float32Array(WINDOW_SIZE);
  private readonly dy = new Float32Array(WINDOW_SIZE);
  private cursor = 0;
  private filled = 0;

  /** Wygładzona jakość — bez tego ocena skakałaby co klatkę. */
  private smoothedQuality = 0.6;

  private currentTechnique: BrushTechnique = 'idle';

  /** Skumulowana jakość i czas — podstawa oceny końcowej. */
  private qualityIntegral = 0;
  private activeTime = 0;

  reset(): void {
    this.dx.fill(0);
    this.dy.fill(0);
    this.cursor = 0;
    this.filled = 0;
    this.smoothedQuality = 0.6;
    this.currentTechnique = 'idle';
    this.qualityIntegral = 0;
    this.activeTime = 0;
  }

  /** Średnia jakość techniki w całej sesji, 0..1. */
  get sessionQuality(): number {
    return this.activeTime > 0 ? clamp01(this.qualityIntegral / this.activeTime) : 0;
  }

  get technique(): BrushTechnique {
    return this.currentTechnique;
  }

  /**
   * @param arch łuk, nad którym pracuje szczoteczka — wyznacza kierunek "wymiatania"
   */
  update(deltaX: number, deltaY: number, dt: number, arch: ArchId | null): TechniqueReading {
    const length = Math.hypot(deltaX, deltaY);

    if (length < MIN_SEGMENT_LENGTH) {
      this.currentTechnique = 'idle';
      // Bezczynność nie psuje oceny — po prostu nie liczy się do średniej.
      return { technique: 'idle', effectiveness: 1, quality: this.smoothedQuality };
    }

    this.dx[this.cursor] = deltaX;
    this.dy[this.cursor] = deltaY;
    this.cursor = (this.cursor + 1) % WINDOW_SIZE;
    this.filled = Math.min(WINDOW_SIZE, this.filled + 1);

    const circular = this.circularScore();
    const { sweep, horizontal } = this.directionalScores(arch);

    // Kółka i wymiatanie są równorzędnie dobre; liczy się ten, który dominuje.
    const goodTechnique = Math.max(circular, sweep);
    // Szorowanie poziome karzemy tylko wtedy, gdy NIE towarzyszy mu obrót —
    // w prawidłowych kółkach też występuje ruch poziomy.
    const scrubPenalty = clamp01(horizontal - circular * 1.4) * 0.55;

    const rawQuality = clamp01(0.35 + 0.75 * goodTechnique - scrubPenalty);
    this.smoothedQuality = damp(this.smoothedQuality, rawQuality, 0.18, dt);

    this.currentTechnique =
      circular > 0.42 ? 'circular' : sweep > 0.45 ? 'sweeping' : horizontal > 0.5 ? 'scrubbing' : 'circular';

    this.qualityIntegral += this.smoothedQuality * dt;
    this.activeTime += dt;

    return {
      technique: this.currentTechnique,
      // 0,6 przy najgorszej technice, 1,25 przy wzorowej — różnica odczuwalna,
      // ale nie frustrująca.
      effectiveness: 0.6 + 0.65 * this.smoothedQuality,
      quality: this.smoothedQuality,
    };
  }

  /**
   * Miara "kręcenia kółek": suma kątów zwrotu między kolejnymi odcinkami.
   * Pełny obrót to 2π; ruch po linii prostej daje sumę bliską zeru.
   */
  private circularScore(): number {
    if (this.filled < 6) return 0;

    let totalTurn = 0;
    let previousAngle: number | null = null;

    for (let i = 0; i < this.filled; i += 1) {
      const index = (this.cursor - this.filled + i + WINDOW_SIZE * 2) % WINDOW_SIZE;
      const x = this.dx[index]!;
      const y = this.dy[index]!;
      if (Math.hypot(x, y) < MIN_SEGMENT_LENGTH) continue;

      const angle = Math.atan2(y, x);
      if (previousAngle !== null) {
        let turn = angle - previousAngle;
        // Normalizacja do (-π, π] — bez tego przejście przez ±π daje fałszywy skok.
        while (turn > Math.PI) turn -= Math.PI * 2;
        while (turn < -Math.PI) turn += Math.PI * 2;
        totalTurn += turn;
      }
      previousAngle = angle;
    }

    // Pełne kółko w oknie = wynik 1. Liczy się wartość bezwzględna,
    // bo kierunek kręcenia nie ma znaczenia.
    return clamp01(Math.abs(totalTurn) / (Math.PI * 1.7));
  }

  /**
   * Rozkład ruchu na składową pionową (wymiatanie) i poziomą (szorowanie).
   * Wymiatanie liczy się tylko w prawidłowym kierunku: od dziąsła do korony.
   */
  private directionalScores(arch: ArchId | null): { sweep: number; horizontal: number } {
    let horizontalSum = 0;
    let verticalSum = 0;
    let correctDirectionSum = 0;

    for (let i = 0; i < this.filled; i += 1) {
      const index = (this.cursor - this.filled + i + WINDOW_SIZE * 2) % WINDOW_SIZE;
      const x = this.dx[index]!;
      const y = this.dy[index]!;
      horizontalSum += Math.abs(x);
      verticalSum += Math.abs(y);

      // Górny łuk: dziąsło u góry, korona niżej -> prawidłowy ruch ma dodatnie dy.
      if (arch === 'upper' && y > 0) correctDirectionSum += y;
      if (arch === 'lower' && y < 0) correctDirectionSum += -y;
    }

    const total = horizontalSum + verticalSum;
    if (total <= 0) return { sweep: 0, horizontal: 0 };

    const verticalRatio = verticalSum / total;
    const directionRatio = verticalSum > 0 ? correctDirectionSum / verticalSum : 0;

    return {
      // Wymiatanie wymaga jednocześnie przewagi pionu I właściwego zwrotu.
      sweep: clamp01(normalize(verticalRatio, 0.45, 0.85)) * clamp01(normalize(directionRatio, 0.3, 0.7)),
      horizontal: clamp01(normalize(horizontalSum / total, 0.5, 0.9)),
    };
  }
}
