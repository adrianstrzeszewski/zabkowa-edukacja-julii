import {
  DIFFICULTY_PROFILES,
  DIRT_PROFILES,
  GAME_CONFIG,
  type DifficultyProfile,
} from '../config/gameConfig';
import { clamp01 } from '../core/math';
import { TongueCritters } from './TongueCritters';
import { EventBus } from '../core/EventBus';
import { Random } from '../core/random';
import { BrushModel } from './BrushModel';
import { DENTITION } from './dentition';
import { DirtField } from './DirtField';
import { FoamField } from './FoamField';
import { INTERDENTAL_GAPS, isOverTongue, QUADRANT_BY_TOOTH } from './regions';
import { isOverMouth, isOverNozzle } from './props';
import { TechniqueAnalyzer } from './TechniqueAnalyzer';
import { getSharedToothIndexMap, NO_TOOTH } from './ToothIndexMap';
import {
  DIRT_KINDS,
  TOOTH_SURFACES,
  type BrushTechnique,
  type DirtKind,
  type QuadrantId,
  type ToothSurface,
} from './types';

/**
 * Serce gry: stan jamy ustnej i wszystkie reguły jego zmiany.
 *
 * Klasa nie zna canvasu, DOM-u ani dźwięku. Komunikuje się ze światem przez
 * zdarzenia — dzięki temu renderer, audio, lektor i ewentualna analityka są
 * wymienne, a samą symulację da się uruchomić w teście bez przeglądarki
 * (poza fabryką płócien, którą podmienia się jedną linią).
 */

/** Czynność wykonywana aktualnie przez gracza. */
export type ActionMode = 'idle' | 'paste' | 'brush' | 'floss' | 'tongue' | 'rinse';

export interface SimulationEvents extends Record<string, unknown> {
  'tooth:cleaned': { toothId: number; surface: ToothSurface };
  'tooth:tartar': { toothId: number };
  'paste:loaded': { charge: number };
  'paste:empty': Record<string, never>;
  'gums:scrubbed': { x: number; y: number };
  'gap:cleaned': { gapId: number };
  'tongue:cleaned': Record<string, never>;
  /** Zniknął jeden stworek — do dźwięku i cząsteczek. */
  'critter:removed': { x: number; y: number };
  'rinse:progress': { progress: number };
  'brush:removed': { x: number; y: number; amount: number; withPaste: boolean };
  'technique:changed': { technique: BrushTechnique };
}

interface SurfaceState {
  readonly dirt: DirtField;
  readonly foam: FoamField;
  /** Budżet plam oczekujących na wyrenderowanie, [ząb * rodzaj]. */
  readonly soilBudget: Float32Array;
  /** Czas zalegania płytki na każdym zębie — źródło powstawania kamienia. */
  readonly plaquePersistence: Float32Array;
  /** Czy ząb był w tej sesji doprowadzony do czystości. */
  readonly cleaned: Uint8Array;
  /** Wygładzony "połysk" zęba 0..1 — wyłącznie do efektu wizualnego. */
  readonly shine: Float32Array;
  /**
   * Ile sekund ząb pozostaje chroniony przed nowym osadem po doczyszczeniu.
   *
   * POWÓD ISTNIENIA: bez tego brud pojawiał się natychmiast w miejscu, które
   * dziecko dopiero co wyczyściło — wysiłek wyglądał na zmarnowany, a to
   * odwrotność tego, czego gra ma uczyć. Osad ma wracać, ale dopiero po chwili
   * i wolniej, żeby powrót był czytelnym sygnałem "tu trzeba jeszcze raz",
   * a nie karą za dobrą robotę.
   */
  readonly cleanProtection: Float32Array;
  /** Ile sekund minęło, odkąd ząb przestał być chroniony — steruje rozbiegiem. */
  readonly regrowthAge: Float32Array;
}

const TOOTH_COUNT = DENTITION.length;
const KIND_COUNT = DIRT_KINDS.length;

/** Pokrycie ważone, przy którym ząb uznajemy za maksymalnie zabrudzony. */
const FULL_SOIL_COVERAGE = 0.72;

export class MouthSimulation {
  readonly events = new EventBus<SimulationEvents>();
  readonly brush = new BrushModel();
  readonly technique = new TechniqueAnalyzer();

  private readonly rng = new Random();
  private readonly indexMap = getSharedToothIndexMap();
  private readonly surfaces = new Map<ToothSurface, SurfaceState>();

  /** Zabrudzenie przestrzeni międzyzębowych, 0..1. */
  readonly gapDirt = new Float32Array(INTERDENTAL_GAPS.length);

  /** Zabrudzenie języka, 0..1. */
  tongueDirt = 0;

  /**
   * Bakterie na języku jako policzalne stworki.
   *
   * Nalot (`tongueDirt`) zostaje jako warstwa graficzna i składnik oceny,
   * ale ZADANIEM są stworki: widać ile ich jest i które jeszcze zostały.
   */
  readonly critters = new TongueCritters();

  activeSurface: ToothSurface = 'outer';
  mode: ActionMode = 'idle';

  /** Czy działa wywoływacz płytki (tabletki wybarwiające). */
  disclosingActive = false;

  /**
   * Czy trwa dedykowany etap sprawdzania płytki.
   *
   * Wybarwienie jest widoczne przez całe mycie (tabletkę wywołującą żuje się
   * PRZED szczotkowaniem — inaczej nie wiadomo, co szorować). Ten dodatkowy
   * stan włącza tylko podkreślenie: pulsowanie plamy w etapie sprawdzania.
   */
  disclosingEmphasis = false;

  /** Postęp płukania 0..1. */
  rinseProgress = 0;

  /** Ile wody zostało w szklance, 0..1. Maleje w trakcie lania. */
  glassFill = 1;

  /** Czy w tej chwili leci strumień wody — do renderu i dźwięku. */
  pouring = false;

  /** Czy w tej rundzie w ogóle nałożono pastę — Julia o to dopytuje. */
  pasteEverApplied = false;

  private difficulty: DifficultyProfile = DIFFICULTY_PROFILES.normal;
  private sampleTimer = 0;
  private elapsed = 0;
  private gumScrubTime = 0;
  private cleanlinessIntegral = 0;
  private lastTechnique: BrushTechnique = 'idle';

  constructor() {
    for (const surface of TOOTH_SURFACES) {
      this.surfaces.set(surface, {
        dirt: new DirtField(this.indexMap),
        foam: new FoamField(),
        soilBudget: new Float32Array(TOOTH_COUNT * KIND_COUNT),
        plaquePersistence: new Float32Array(TOOTH_COUNT),
        cleaned: new Uint8Array(TOOTH_COUNT),
        shine: new Float32Array(TOOTH_COUNT),
        cleanProtection: new Float32Array(TOOTH_COUNT),
        regrowthAge: new Float32Array(TOOTH_COUNT),
      });
    }
  }

  // ---------------------------------------------------------------- cykl życia

  /**
   * Przygotowuje nową rundę.
   * @param seed ziarno losowości — ta sama wartość daje identyczny układ osadu
   */
  reset(seed: number, difficulty: DifficultyProfile = DIFFICULTY_PROFILES.normal): void {
    this.difficulty = difficulty;
    this.rng.reseed(seed);
    this.technique.reset();

    for (const state of this.surfaces.values()) {
      state.dirt.reset();
      state.foam.reset();
      state.soilBudget.fill(0);
      state.plaquePersistence.fill(0);
      state.cleaned.fill(0);
      state.shine.fill(0);
      state.cleanProtection.fill(0);
      state.regrowthAge.fill(0);
    }

    this.brush.pasteCharge = 0;
    this.brush.pasteVisual = 0;
    this.pasteEverApplied = false;
    this.tongueDirt = 0;
    this.critters.reset(this.rng);
    this.gapDirt.fill(0);
    this.rinseProgress = 0;
    this.glassFill = 1;
    this.pouring = false;
    this.elapsed = 0;
    this.sampleTimer = 0;
    this.gumScrubTime = 0;
    this.cleanlinessIntegral = 0;
    this.activeSurface = 'outer';
    this.mode = 'idle';
    this.disclosingActive = false;
    this.disclosingEmphasis = false;
  }

  /**
   * Nakłada startowy osad, żeby dziecko od razu miało co czyścić.
   * Bez tego pierwsze kilkanaście sekund rundy byłoby puste.
   */
  seedInitialSoil(intensity = 1): void {
    for (const [surface, state] of this.surfaces) {
      // Strona od języka jest w rzeczywistości zaniedbywana najbardziej —
      // startuje wyraźnie brudniejsza niż widoczna strona zewnętrzna.
      // Strona wewnętrzna startuje brudniejsza (tak jest naprawdę — tam
      // szczoteczka dociera najrzadziej), ale różnica musi zostawiać szansę na
      // domycie: przy 1,35 ćwiartka regularnie dobijała do limitu czasu i etap
      // kończył się „bo minął czas", zamiast „bo zrobione".
      const surfaceBias = surface === 'outer' ? 0.8 : 1.15;

      for (let toothId = 0; toothId < TOOTH_COUNT; toothId += 1) {
        const tooth = DENTITION[toothId]!;
        // Runda zaczyna się od WYRAŹNIE zaniedbanych zębów — to jest zadanie
        // do wykonania. Bieżące narastanie osadu w trakcie mycia jest osobnym,
        // znacznie wolniejszym zjawiskiem (patrz `growSoil`).
        const foodBlobs = Math.round(this.rng.range(1.5, 4.5) * intensity * surfaceBias);
        const plaqueBlobs = Math.round(
          this.rng.range(5, 9.5) * intensity * surfaceBias * tooth.soilMultiplier,
        );

        for (let i = 0; i < foodBlobs; i += 1) state.dirt.soilTooth(toothId, 'food', this.rng);
        for (let i = 0; i < plaqueBlobs; i += 1) state.dirt.soilTooth(toothId, 'plaque', this.rng);
      }
      state.dirt.sampleCoverage();
    }

    for (let i = 0; i < this.gapDirt.length; i += 1) {
      this.gapDirt[i] = this.rng.range(0.55, 1);
    }
    this.tongueDirt = this.rng.range(0.6, 0.85);
    this.critters.reset(this.rng);
  }

  // ---------------------------------------------------------------- krok symulacji

  update(dt: number): void {
    this.elapsed += dt;
    this.brush.update(dt);

    switch (this.mode) {
      case 'paste':
        this.updatePasteLoading(dt);
        break;
      case 'brush':
        this.updateBrushing(dt);
        break;
      case 'floss':
        this.updateFlossing(dt);
        break;
      case 'tongue':
        this.updateTongue(dt);
        break;
      case 'rinse':
        this.updateRinsing(dt);
        break;
      case 'idle':
        break;
    }

    // Lanie wody jest stanem WYŁĄCZNIE etapu płukania. Bez tego zerowania
    // `pouring` zostawało włączone w chwili zakończenia etapu i szum wody
    // ciągnął się na ekranie wyniku — bo `updateRinsing`, które je gasi, nie
    // jest już wtedy wywoływane.
    if (this.mode !== 'rinse') this.pouring = false;

    // Osad narasta WYŁĄCZNIE w czasie mycia zębów.
    //
    // Wcześniej narastał też przy nitkowaniu, języku i płukaniu — czyli wtedy,
    // gdy dziecko nie ma już czym go zdjąć. Patrzyło więc, jak wyszorowane
    // przed chwilą zęby brudzą się na jego oczach, bez możliwości reakcji.
    // Lekcja "zaniedbane miejsce nie czeka" zostaje: osad narasta w trakcie
    // mycia (i tak zaczynamy rundę od zębów zaniedbanych przez cały dzień),
    // ale po zakończeniu szczotkowania wynik jest już zamknięty.
    const soilGrows = this.mode === 'paste' || this.mode === 'brush';
    if (soilGrows && this.elapsed > GAME_CONFIG.soil.warmupSeconds) {
      this.growSoil(dt);
    }

    for (const [surface, state] of this.surfaces) {
      state.foam.update(dt, this.mode === 'rinse');
      this.updateShine(state, surface, dt);
    }

    this.sampleTimer += dt;
    const samplePeriod = 1 / GAME_CONFIG.coverageSampleHz;
    if (this.sampleTimer >= samplePeriod) {
      this.sampleTimer = 0;
      this.refreshCoverage();
    }

    this.cleanlinessIntegral += this.cleanliness * dt;
  }

  // ---------------------------------------------------------------- tryby

  private updatePasteLoading(dt: number): void {
    if (!this.brush.contact) return;
    if (!isOverNozzle(this.brush.x, this.brush.y)) return;

    const before = this.brush.pasteCharge;
    this.brush.loadPaste(dt);
    if (before < 1 && this.brush.pasteCharge > 0) {
      this.pasteEverApplied = true;
      this.events.emit('paste:loaded', { charge: this.brush.pasteCharge });
    }
  }

  private updateBrushing(dt: number): void {
    // Pastę można dołożyć w dowolnym momencie mycia — tak jak przy umywalce.
    if (this.brush.contact && isOverNozzle(this.brush.x, this.brush.y)) {
      this.brush.loadPaste(dt);
      this.pasteEverApplied = true;
      return;
    }

    if (!this.brush.contact) {
      this.gumScrubTime = 0;
      return;
    }

    const state = this.currentSurface;
    const toothId = this.indexMap.toothAt(this.brush.x, this.brush.y);
    const arch = toothId === NO_TOOTH ? null : DENTITION[toothId]!.arch;

    const reading = this.technique.update(
      this.brush.x - this.brush.previousX,
      this.brush.y - this.brush.previousY,
      dt,
      arch,
    );
    if (reading.technique !== this.lastTechnique) {
      this.lastTechnique = reading.technique;
      this.events.emit('technique:changed', { technique: reading.technique });
    }

    // Szorowanie dziąseł zamiast zębów — częsty błąd, wart osobnej reakcji.
    if (toothId === NO_TOOTH && isOverMouth(this.brush.x, this.brush.y) && this.brush.travelled > 1) {
      this.gumScrubTime += dt;
      if (this.gumScrubTime > GAME_CONFIG.hint.gumScrubWarningSeconds) {
        this.gumScrubTime = 0;
        this.events.emit('gums:scrubbed', { x: this.brush.x, y: this.brush.y });
      }
    } else {
      this.gumScrubTime = Math.max(0, this.gumScrubTime - dt);
    }

    const hadPaste = this.brush.hasPaste;
    const effectiveness = this.buildEffectiveness(reading.effectiveness, hadPaste);

    const removed = state.dirt.brushSegment(
      this.brush.previousX,
      this.brush.previousY,
      this.brush.x,
      this.brush.y,
      this.brush.radius,
      effectiveness,
      dt,
    );

    this.brush.consumePaste(this.brush.travelled, dt);
    if (hadPaste && !this.brush.hasPaste) {
      this.events.emit('paste:empty', {});
    }

    if (hadPaste && this.brush.travelled > 1 && toothId !== NO_TOOTH) {
      state.foam.addAlongSegment(
        this.brush.previousX,
        this.brush.previousY,
        this.brush.x,
        this.brush.y,
        this.brush.radius,
        clamp01(0.35 + this.brush.intensity),
        this.rng,
      );
    }

    if (removed > 0.02 && toothId !== NO_TOOTH) {
      this.events.emit('brush:removed', {
        x: this.brush.x,
        y: this.brush.y,
        amount: removed,
        withPaste: hadPaste,
      });
    }
  }

  private updateFlossing(dt: number): void {
    if (!this.brush.contact) return;

    const verticalTravel = Math.abs(this.brush.y - this.brush.previousY);
    if (verticalTravel < 0.4) return;

    for (const gap of INTERDENTAL_GAPS) {
      if (this.gapDirt[gap.id]! <= 0) continue;
      if (Math.abs(this.brush.x - gap.x) > 18) continue;
      if (this.brush.y < gap.topY - 10 || this.brush.y > gap.bottomY + 10) continue;

      const before = this.gapDirt[gap.id]!;
      // Czyszczenie proporcjonalne do ruchu w pionie — nić działa przez
      // przesuwanie góra-dół, a nie przez dociskanie.
      this.gapDirt[gap.id] = Math.max(0, before - verticalTravel * 0.006);

      if (before > 0 && this.gapDirt[gap.id] === 0) {
        this.events.emit('gap:cleaned', { gapId: gap.id });
      }
      break;
    }

    void dt;
  }

  private updateTongue(dt: number): void {
    if (!this.brush.contact || this.tongueDirt <= 0) return;
    if (!isOverTongue(this.brush.x, this.brush.y)) return;

    const before = this.tongueDirt;
    // Tak jak przy zębach: droga mówi, ile pracy wykonano, a limit na sekundę
    // pilnuje, żeby szarpanie szczoteczką nie zastąpiło szczotkowania.
    const byTravel = this.brush.travelled * GAME_CONFIG.tongue.cleanPerPixel;
    const cap = GAME_CONFIG.tongue.maxCleanPerSecond * dt;
    this.tongueDirt = Math.max(0, before - Math.min(byTravel, cap));

    // Stworki znikają niezależnie od nalotu: to one są zadaniem i to ich
    // ubywanie decyduje o zakończeniu etapu.
    for (const gone of this.critters.brush(this.brush.x, this.brush.y, this.brush.radius, dt)) {
      this.events.emit('critter:removed', { x: gone.x, y: gone.y });
    }

    if (this.brush.hasPaste) this.brush.consumePaste(this.brush.travelled * 0.4, dt);
    if (before > 0 && this.tongueDirt === 0) {
      this.events.emit('tongue:cleaned', {});
    }
  }

  private updateRinsing(dt: number): void {
    // Woda leci tylko wtedy, gdy szklanka jest przechylona nad ustami
    // I jeszcze coś w niej jest. Puste naczynie nie napełni buzi.
    this.pouring =
      this.brush.contact && isOverMouth(this.brush.x, this.brush.y) && this.glassFill > 0;
    if (!this.pouring) return;

    this.glassFill = Math.max(0, this.glassFill - GAME_CONFIG.rinse.glassDrainPerSecond * dt);
    this.rinseProgress = clamp01(this.rinseProgress + dt / GAME_CONFIG.rinse.requiredSeconds);
    for (const state of this.surfaces.values()) {
      state.dirt.washLayer('food', GAME_CONFIG.rinse.foodWashPerSecond * dt);
    }
    this.events.emit('rinse:progress', { progress: this.rinseProgress });
  }

  // ---------------------------------------------------------------- narastanie osadu

  /**
   * Mnożniki skuteczności czyszczenia dla każdego rodzaju osadu.
   * To tutaj spotykają się trzy czynniki: technika, pasta i poziom trudności.
   */
  private buildEffectiveness(
    techniqueFactor: number,
    hasPaste: boolean,
  ): Record<DirtKind, number> {
    const base = techniqueFactor * this.difficulty.brushPowerMultiplier;
    const result = {} as Record<DirtKind, number>;
    for (const kind of DIRT_KINDS) {
      result[kind] = base * (hasPaste ? 1 : DIRT_PROFILES[kind].pastelessFactor);
    }
    return result;
  }

  private growSoil(dt: number): void {
    const globalRate = this.difficulty.soilRateMultiplier;

    for (const [surface, state] of this.surfaces) {
      // Powierzchnie niewidoczne brudzą się wolniej, żeby gracz nie wracał
      // do sceny, w której nie da się nadążyć.
      const surfaceRate = surface === this.activeSurface ? 1 : 0.35;

      for (let toothId = 0; toothId < TOOTH_COUNT; toothId += 1) {
        const tooth = DENTITION[toothId]!;

        // Świeżo doczyszczony ząb ma chwilę pełnego spokoju.
        if (state.cleanProtection[toothId]! > 0) {
          state.cleanProtection[toothId] = Math.max(0, state.cleanProtection[toothId]! - dt);
          state.regrowthAge[toothId] = 0;
          this.updateTartar(state, toothId, dt);
          continue;
        }

        // Po ochronie osad wraca ROZBIEGIEM — od zera do normalnego tempa.
        // Nagły powrót brudu na dopiero co umyty ząb czyta się jak kara
        // za dobrą robotę, a nie jak przypomnienie o powtórce.
        state.regrowthAge[toothId] += dt;
        const ramp = clamp01(
          state.regrowthAge[toothId]! / GAME_CONFIG.soil.regrowthRampSeconds,
        );
        if (ramp <= 0.001) {
          this.updateTartar(state, toothId, dt);
          continue;
        }

        for (let k = 0; k < KIND_COUNT; k += 1) {
          const kind = DIRT_KINDS[k]!;
          const rate = DIRT_PROFILES[kind].spawnRatePerTooth;
          if (rate <= 0) continue;

          const slot = toothId * KIND_COUNT + k;
          state.soilBudget[slot] +=
            rate * tooth.soilMultiplier * globalRate * surfaceRate * ramp * dt;

          while (state.soilBudget[slot]! >= 1) {
            state.soilBudget[slot] -= 1;
            state.dirt.soilTooth(toothId, kind, this.rng);
          }
        }

        this.updateTartar(state, toothId, dt);
      }
    }

    // Przestrzenie międzyzębowe i język także się zabrudzają.
    for (let i = 0; i < this.gapDirt.length; i += 1) {
      this.gapDirt[i] = clamp01(this.gapDirt[i]! + 0.012 * globalRate * dt);
    }
    this.tongueDirt = clamp01(this.tongueDirt + 0.02 * globalRate * dt);
  }

  /**
   * Kamień nazębny nie pojawia się losowo — powstaje dokładnie tam, gdzie
   * płytka nazębna zalegała zbyt długo. To jest lekcja, którą gra ma przekazać:
   * zaniedbanie ma widoczną, trwałą konsekwencję.
   */
  private updateTartar(state: SurfaceState, toothId: number, dt: number): void {
    const plaque = state.dirt.getCoverage(toothId, 'plaque');

    if (plaque > GAME_CONFIG.soil.plaqueThresholdForTartar) {
      state.plaquePersistence[toothId] += dt;
    } else {
      state.plaquePersistence[toothId] = Math.max(0, state.plaquePersistence[toothId]! - dt * 1.5);
    }

    if (state.plaquePersistence[toothId]! >= this.difficulty.tartarFormationSeconds) {
      state.plaquePersistence[toothId] = this.difficulty.tartarFormationSeconds * 0.45;
      state.dirt.soilTooth(toothId, 'tartar', this.rng);
      this.events.emit('tooth:tartar', { toothId });
    }
  }

  // ---------------------------------------------------------------- pomiary

  private refreshCoverage(): void {
    for (const [surface, state] of this.surfaces) {
      state.dirt.sampleCoverage();

      for (let toothId = 0; toothId < TOOTH_COUNT; toothId += 1) {
        // Ochrona odnawia się dopóki ząb jest czysty — dzięki temu dziecko,
        // które utrzymuje porządek, nie walczy z odrastaniem w kółko.
        if (state.cleaned[toothId]) {
          if (this.soilLevel(surface, toothId) <= GAME_CONFIG.soil.cleanThreshold) {
            state.cleanProtection[toothId] = Math.max(
              state.cleanProtection[toothId]!,
              GAME_CONFIG.soil.cleanProtectionSeconds * 0.5,
            );
          }
          continue;
        }
        if (this.soilLevel(surface, toothId) <= GAME_CONFIG.soil.cleanThreshold) {
          state.cleaned[toothId] = 1;
          state.cleanProtection[toothId] = GAME_CONFIG.soil.cleanProtectionSeconds;
          this.events.emit('tooth:cleaned', { toothId, surface });
        }
      }
    }
  }

  /** Płynne narastanie połysku czystego zęba — czysto wizualne. */
  private updateShine(state: SurfaceState, surface: ToothSurface, dt: number): void {
    for (let toothId = 0; toothId < TOOTH_COUNT; toothId += 1) {
      const target = 1 - clamp01(this.soilLevel(surface, toothId) / 0.25);
      const current = state.shine[toothId]!;
      state.shine[toothId] = current + (target - current) * Math.min(1, dt * 3.5);
    }
  }

  /** Zabrudzenie pojedynczego zęba na danej powierzchni, 0..1. */
  soilLevel(surface: ToothSurface, toothId: number): number {
    const state = this.surfaces.get(surface);
    if (!state) return 0;

    let weighted = 0;
    for (const kind of DIRT_KINDS) {
      weighted += state.dirt.getCoverage(toothId, kind) * DIRT_PROFILES[kind].severity;
    }
    return clamp01(weighted / FULL_SOIL_COVERAGE);
  }

  /** Ogólna czystość jamy ustnej 0..1 — uśredniona po wszystkich powierzchniach. */
  get cleanliness(): number {
    let sum = 0;
    let count = 0;
    for (const surface of TOOTH_SURFACES) {
      for (let toothId = 0; toothId < TOOTH_COUNT; toothId += 1) {
        sum += this.soilLevel(surface, toothId);
        count += 1;
      }
    }
    return count > 0 ? clamp01(1 - sum / count) : 1;
  }

  /** Czystość wyłącznie aktualnie oglądanej powierzchni — do paska w HUD. */
  surfaceCleanliness(surface: ToothSurface = this.activeSurface): number {
    let sum = 0;
    for (let toothId = 0; toothId < TOOTH_COUNT; toothId += 1) {
      sum += this.soilLevel(surface, toothId);
    }
    return clamp01(1 - sum / TOOTH_COUNT);
  }

  get averageCleanliness(): number {
    return this.elapsed > 0 ? clamp01(this.cleanlinessIntegral / this.elapsed) : 1;
  }

  get teethFullyCleaned(): number {
    let count = 0;
    for (let toothId = 0; toothId < TOOTH_COUNT; toothId += 1) {
      const allSurfaces = TOOTH_SURFACES.every(
        (surface) => this.soilLevel(surface, toothId) <= GAME_CONFIG.soil.cleanThreshold,
      );
      if (allSurfaces) count += 1;
    }
    return count;
  }

  get tartarAmount(): number {
    let sum = 0;
    for (const surface of TOOTH_SURFACES) {
      const state = this.surfaces.get(surface);
      if (!state) continue;
      for (let toothId = 0; toothId < TOOTH_COUNT; toothId += 1) {
        sum += state.dirt.getCoverage(toothId, 'tartar');
      }
    }
    return sum / (TOOTH_SURFACES.length * TOOTH_COUNT);
  }

  get flossProgress(): number {
    if (this.gapDirt.length === 0) return 1;
    let sum = 0;
    for (let i = 0; i < this.gapDirt.length; i += 1) sum += this.gapDirt[i]!;
    return clamp01(1 - sum / this.gapDirt.length);
  }

  /**
   * Prostokąt zajmowany przez zęby ćwiartki — do diagnostyki i testów.
   *
   * Pole ćwiartki wynika z geometrii uzębienia, a nie z intuicji patrzącego:
   * „ćwiartka górna prawa" to prawa strona PACJENTA, czyli lewa połowa obrazu.
   * Pomyłka w tę stronę potrafi unieważnić cały pomiar.
   */
  quadrantBounds(quadrant: QuadrantId): { x: number; y: number; width: number; height: number } {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (let toothId = 0; toothId < TOOTH_COUNT; toothId += 1) {
      if (QUADRANT_BY_TOOTH[toothId] !== quadrant) continue;
      const tooth = DENTITION[toothId]!;
      minX = Math.min(minX, tooth.x);
      minY = Math.min(minY, tooth.y);
      maxX = Math.max(maxX, tooth.x + tooth.width);
      maxY = Math.max(maxY, tooth.y + tooth.height);
    }

    return { x: minX, y: (minY + maxY) / 2, width: maxX - minX, height: maxY - minY };
  }

  /** Średnie zabrudzenie ćwiartki na oglądanej powierzchni, 0..1. */
  quadrantSoil(quadrant: QuadrantId): number {
    let sum = 0;
    let count = 0;
    for (let toothId = 0; toothId < TOOTH_COUNT; toothId += 1) {
      if (QUADRANT_BY_TOOTH[toothId] !== quadrant) continue;
      sum += this.soilLevel(this.activeSurface, toothId);
      count += 1;
    }
    return count > 0 ? sum / count : 0;
  }

  /**
   * Powierzchnia, na której zostało najwięcej osadu.
   *
   * Etap wywoływacza pokazuje jedną powierzchnię naraz. Gdy dziecko dopiero co
   * doczyściło tę oglądaną, wybarwiać nie było czego i cały etap wyglądał na
   * zepsuty — dlatego zaczynamy od tej, na której faktycznie coś zostało.
   */
  dirtiestSurface(): ToothSurface {
    let worst: ToothSurface = this.activeSurface;
    let worstLevel = -1;
    for (const surface of TOOTH_SURFACES) {
      const level = 1 - this.surfaceCleanliness(surface);
      if (level > worstLevel) {
        worstLevel = level;
        worst = surface;
      }
    }
    return worst;
  }

  /** Najbardziej zaniedbany ząb na aktywnej powierzchni — cel wskazania Julii. */
  findDirtiestTooth(restrictTo?: QuadrantId): number {
    let worstId = NO_TOOTH;
    let worstLevel: number = GAME_CONFIG.hint.minSoilToPoint;

    for (let toothId = 0; toothId < TOOTH_COUNT; toothId += 1) {
      if (restrictTo && QUADRANT_BY_TOOTH[toothId] !== restrictTo) continue;
      const level = this.soilLevel(this.activeSurface, toothId);
      if (level > worstLevel) {
        worstLevel = level;
        worstId = toothId;
      }
    }
    return worstId;
  }

  // ---------------------------------------------------------------- dostęp dla renderu

  get currentSurface(): SurfaceState {
    const state = this.surfaces.get(this.activeSurface);
    if (!state) throw new Error(`Brak stanu dla powierzchni ${this.activeSurface}`);
    return state;
  }

  /** Skala masek względem przestrzeni projektowej — potrzebna rendererowi. */
  get maskScale(): number {
    return this.indexMap.scale;
  }

  getDirtLayer(kind: DirtKind): HTMLCanvasElement {
    return this.currentSurface.dirt.getLayerCanvas(kind);
  }

  get foamCanvas(): HTMLCanvasElement {
    return this.currentSurface.foam.canvas;
  }

  get foamAmount(): number {
    let sum = 0;
    for (const state of this.surfaces.values()) sum += state.foam.amount;
    return sum / this.surfaces.size;
  }

  toothShine(toothId: number): number {
    return this.currentSurface.shine[toothId] ?? 0;
  }
}
