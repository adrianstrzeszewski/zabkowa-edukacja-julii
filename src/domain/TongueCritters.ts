import { GAME_CONFIG } from '../config/gameConfig';
import { clamp01 } from '../core/math';
import type { Random } from '../core/random';
import { TONGUE } from './regions';

/**
 * Bakterie na języku — jako stworki do wyszczotkowania.
 *
 * DLACZEGO STWORKI, A NIE NALOT
 * -----------------------------
 * Poprzednia wersja miała na języku jedną liczbę („nalot") i półprzezroczystą
 * plamę. Dziecko nie widziało, ile zostało ani gdzie ma szorować — po prostu
 * wodziło szczoteczką, aż etap sam się skończył. Policzalne stworki zamieniają
 * to w zadanie: widać, ile ich jest, widać, że ubywają, i widać, które
 * jeszcze zostały.
 *
 * Wygląd jest celowo sympatyczny (kolorowa kulka z oczami i nóżkami, nie
 * zarazek z podręcznika). Straszenie pięciolatka bakteriami nie uczy mycia
 * zębów — uczy bania się własnej buzi.
 *
 * Model jest czysto domenowy: nie wie nic o rysowaniu. Renderer czyta z niego
 * pozycje i stan, a wygaszanie stworka to zwykły spadek `health`.
 */

export interface Critter {
  readonly id: number;
  /** Środek w przestrzeni projektowej. */
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  /** 0..1 — spada pod szczoteczką; przy zerze stworek znika. */
  health: number;
  /** Przesunięcie fazy animacji, żeby nie kiwały się zgodnie jak metronom. */
  readonly phase: number;
  /** Wariant koloru; renderer trzyma paletę. */
  readonly variant: number;
}

export class TongueCritters {
  private readonly critters: Critter[] = [];

  /** Ile stworków było na starcie — do liczenia postępu. */
  private initialCount = 0;

  get items(): readonly Critter[] {
    return this.critters;
  }

  get remaining(): number {
    return this.critters.length;
  }

  /** 0..1, gdzie 1 = język czysty. */
  get progress(): number {
    if (this.initialCount === 0) return 1;
    return clamp01(1 - this.critters.length / this.initialCount);
  }

  /**
   * Rozstawia stworki na języku.
   *
   * Losujemy punkt w prostokącie i odrzucamy te poza elipsą — przy takiej
   * liczbie prób jest to tańsze i czytelniejsze niż losowanie po kącie
   * i promieniu, a rozkład wychodzi równomierny.
   */
  reset(rng: Random): void {
    this.critters.length = 0;
    const { count, radius } = GAME_CONFIG.tongue.critters;

    let id = 0;
    let guard = 0;
    while (this.critters.length < count && guard < count * 40) {
      guard += 1;
      const x = rng.range(-1, 1);
      const y = rng.range(-1, 1);
      if (x * x + y * y > 0.82) continue;

      const px = TONGUE.centerX + x * (TONGUE.radiusX - radius);
      const py = TONGUE.centerY + y * (TONGUE.radiusY - radius * 0.6);

      // Stworki nie mogą się nakładać, bo dwa w tym samym miejscu wyglądają
      // jak błąd rysowania i giną jednym ruchem.
      const tooClose = this.critters.some(
        (other) => Math.hypot(other.x - px, other.y - py) < radius * 1.9,
      );
      if (tooClose) continue;

      this.critters.push({
        id: id++,
        x: px,
        y: py,
        radius: radius * rng.range(0.85, 1.15),
        health: 1,
        phase: rng.range(0, Math.PI * 2),
        variant: Math.floor(rng.range(0, 3)),
      });
    }

    this.initialCount = this.critters.length;
  }

  /**
   * Szczotkowanie w punkcie. Zwraca stworki, które właśnie zniknęły — razem
   * z pozycją, bo dźwięk i cząsteczki mają się pojawić dokładnie tam.
   */
  brush(x: number, y: number, brushRadius: number, dt: number): Critter[] {
    const removed: Critter[] = [];
    const rate = GAME_CONFIG.tongue.critters.removalPerSecond;

    for (let i = this.critters.length - 1; i >= 0; i -= 1) {
      const critter = this.critters[i]!;
      const distance = Math.hypot(critter.x - x, critter.y - y);
      if (distance > brushRadius + critter.radius) continue;

      critter.health -= rate * dt;
      if (critter.health <= 0) {
        removed.push(critter);
        this.critters.splice(i, 1);
      }
    }

    return removed;
  }
}
