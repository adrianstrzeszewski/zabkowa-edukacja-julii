import { DEFAULT_DIFFICULTY, DIFFICULTY_PROFILES, GAME_CONFIG } from '../config/gameConfig';
import { EventBus } from '../core/EventBus';
import { clamp01 } from '../core/math';
import { MouthSimulation } from '../domain/MouthSimulation';
import { displayCleanliness } from '../domain/scoring';
import { QUADRANTS } from '../domain/regions';
import {
  QUADRANT_ORDER,
  TOOTH_SURFACES,
  type QuadrantId,
  type SessionResult,
  type ToothSurface,
} from '../domain/types';
import { t, type StringKey } from '../i18n/pl';
import type { SpeechPriority } from '../audio/VoiceService';

/**
 * Przebieg rundy: kolejność etapów, prowadzenie dziecka i ocena końcowa.
 *
 * Warstwa ta odpowiada na pytanie "co robimy teraz i dlaczego", podczas gdy
 * {@link MouthSimulation} odpowiada na pytanie "co się dzieje z zębami".
 * Rozdzielenie tych dwóch spraw jest celowe — scenariusz lekcji będzie się
 * zmieniał (inna kolejność, inne etapy, inna grupa wiekowa) znacznie częściej
 * niż fizyka osadu.
 *
 * ETAPY ODWZOROWUJĄ PRAWDZIWY RYTUAŁ:
 *   pasta -> szczotkowanie 4 ćwiartek -> sprawdzenie wywoływaczem
 *         -> nić -> język -> płukanie
 * Dziecko uczy się nie pojedynczej czynności, tylko całej sekwencji.
 */

export type GamePhase =
  | 'menu'
  | 'paste'
  | 'brush'
  | 'disclose'
  | 'floss'
  | 'tongue'
  | 'rinse'
  | 'result';

export interface SessionEvents extends Record<string, unknown> {
  'phase:changed': { phase: GamePhase; previous: GamePhase };
  'surface:changed': { surface: ToothSurface };
  /**
   * Cisza na żądanie: gaśnie dymek i milknie lektor.
   *
   * Potrzebne po wypłukaniu ust — przerwa, w której „nic się nie dzieje",
   * przestaje być przerwą, jeśli na ekranie wisi jeszcze poprzednia kwestia.
   */
  'julia:hush': Record<string, never>;
  'julia:say': { key: StringKey; text: string; priority: SpeechPriority };
  'session:finished': SessionResult;
  'celebrate': { intensity: number };
}

/** Gotowe zdania o ćwiartkach — po jednym kluczu, żeby dało się je nagrać. */
/**
 * Kwestia zapowiadająca oglądaną powierzchnię.
 *
 * Bez niej dziecko, które nie czyta, nie miało jak się dowiedzieć, że gra
 * przełączyła się na wewnętrzną stronę zębów — animacja obrotu i napis nad
 * ustami są dla niego tylko ruchem i wzorkiem.
 */
const SURFACE_LINE: Record<ToothSurface, StringKey> = {
  outer: 'julia.surfaceOuter',
  inner: 'julia.surfaceInner',
};

const QUADRANT_LINE: Record<QuadrantId, StringKey> = {
  'upper-right': 'julia.quadrantUpperRight',
  'upper-left': 'julia.quadrantUpperLeft',
  'lower-left': 'julia.quadrantLowerLeft',
  'lower-right': 'julia.quadrantLowerRight',
};

/** Jak długo wybór dziecka ma pierwszeństwo przed harmonogramem ćwiartki. */
const MANUAL_SURFACE_LOCK_SECONDS = 14;

/** Kolejność etapów. Jedno miejsce, w którym da się przebudować cały scenariusz. */
const PHASE_ORDER: readonly GamePhase[] = [
  'paste',
  'brush',
  'disclose',
  'floss',
  'tongue',
  'rinse',
  'result',
];

export class GameSession {
  readonly events = new EventBus<SessionEvents>();
  readonly sim = new MouthSimulation();

  phase: GamePhase = 'menu';
  phaseElapsed = 0;

  /** Indeks aktualnie prowadzonej ćwiartki w trakcie szczotkowania. */
  quadrantIndex = 0;

  result: SessionResult | null = null;

  private totalElapsed = 0;
  private idleTime = 0;
  private lastAnnouncedQuadrant: QuadrantId | null = null;
  private lastAnnouncedSurface: ToothSurface | null = null;
  private techniqueHintCooldown = 0;

  /** Czy padła już zapowiedź półmetka mycia. */
  private halfwayAnnounced = false;

  /** Licznik pochwał — co trzecia zamienia się w naukę ruchu zamiatającego. */
  private praiseCount = 0;

  /** Etap, do którego przechodzimy po wybrzmieniu potwierdzenia. */
  private pendingPhase: GamePhase | null = null;

  private pendingPhaseTimer = 0;

  /** Odliczanie ciszy po wypłukaniu ust; 0 = nie trwa. */
  private rinseSettle = 0;

  /** Ostatni krok czasu — potrzebny odliczaniom, które nie są w `update`. */
  private lastDelta = 0;

  /** Czas spędzony w bieżącej ćwiartce i na bieżącej stronie (sekundy). */
  private quadrantElapsed = 0;

  private surfaceElapsed = 0;

  /**
   * Zabrudzenie ćwiartki w chwili wejścia — punkt odniesienia dla pierścienia
   * postępu. Bez niego pierścień pokazywałby „ile brudu zostało", a ma
   * pokazywać „ile pracy wykonano".
   */
  private quadrantStartSoil = 1;

  /**
   * Które strony bieżącej ćwiartki zostały już doprowadzone do czystości.
   *
   * Liczy się FAKT wyczyszczenia, nie stan w tej sekundzie. Sprawdzanie obu
   * stron jednocześnie nie działało: podczas mycia strony wewnętrznej zewnętrzna
   * zdążała się z powrotem zabrudzić i warunek nigdy nie był spełniony — każda
   * ćwiartka dobijała do górnego limitu, przez co mycie ciągnęło się ponad trzy
   * minuty. Człowiek liczy to tak samo: „przód zrobiony, środek zrobiony, dalej".
   */
  private readonly surfaceDone: Record<ToothSurface, boolean> = { outer: false, inner: false };

  /**
   * Ile sekund automatyka NIE może zmienić powierzchni.
   *
   * Bez tego ręczne przełączenie zakładki było cofane w ciągu sekundy przez
   * harmonogram ćwiartki — dziecko klikało i "nic się nie działo".
   */
  private manualSurfaceLock = 0;

  constructor(private readonly difficultyId = DEFAULT_DIFFICULTY) {
    this.bindSimulationEvents();
  }

  // ---------------------------------------------------------------- sterowanie

  start(seed = Math.floor(Math.random() * 0xffffffff)): void {
    this.sim.reset(seed, DIFFICULTY_PROFILES[this.difficultyId]);
    this.sim.seedInitialSoil();
    this.result = null;
    this.totalElapsed = 0;
    this.quadrantIndex = 0;
    this.lastAnnouncedQuadrant = null;
    this.lastAnnouncedSurface = null;

    // Powitanie MUSI paść po kliknięciu START, nie wcześniej: przeglądarka
    // blokuje dźwięk do pierwszego gestu użytkownika, więc kwestia wypowiadana
    // w menu i tak przepadała. Instrukcja o paście wchodzi zaraz po niej —
    // jako 'queue', czyli czeka na koniec powitania zamiast je uciąć.
    this.say('julia.welcome', 'interrupt');
    this.enterPhase('paste');
  }

  backToMenu(): void {
    this.sim.mode = 'idle';
    this.setPhase('menu');
  }

  /** Ręczne przejście dalej — przycisk "Dalej" i awaryjne wyjście z zablokowanego etapu. */
  skip(): void {
    const index = PHASE_ORDER.indexOf(this.phase);
    if (index >= 0 && index < PHASE_ORDER.length - 1) {
      this.enterPhase(PHASE_ORDER[index + 1]!);
    }
  }

  /** Ręczne przełączenie oglądanej powierzchni zęba. */
  selectSurface(surface: ToothSurface): void {
    if (this.sim.activeSurface === surface) return;
    this.sim.activeSurface = surface;
    this.lastAnnouncedSurface = surface;
    this.manualSurfaceLock = MANUAL_SURFACE_LOCK_SECONDS;
    this.events.emit('surface:changed', { surface });
  }

  get totalTime(): number {
    return this.totalElapsed;
  }

  /** Postęp bieżącego etapu 0..1 — na pierścień w HUD. */
  get phaseProgress(): number {
    switch (this.phase) {
      case 'brush': {
        // Pierścień pokazuje POSTĘP PRACY, nie upływ czasu: ile ćwiartek za
        // nami plus ile zrobione w bieżącej. Stoper mówił dziecku „śpiesz się",
        // a ma mówić „zostało tyle do zrobienia".
        const done = this.quadrantIndex / QUADRANT_ORDER.length;
        const quadrant = this.currentQuadrant;
        const soil = quadrant ? this.sim.quadrantSoil(quadrant) : 0;
        const within = clamp01(1 - soil / Math.max(this.quadrantStartSoil, 0.001));
        return clamp01(done + within / QUADRANT_ORDER.length);
      }
      case 'disclose':
        return clamp01(this.phaseElapsed / GAME_CONFIG.steps.discloseSeconds);
      case 'floss':
        return this.sim.flossProgress;
      case 'tongue':
        // Postęp liczony stworkami — to je dziecko widzi i liczy.
        return this.sim.critters.progress;
      case 'rinse':
        return this.sim.rinseProgress;
      case 'paste':
        return clamp01(this.sim.brush.pasteCharge);
      default:
        return 0;
    }
  }

  get currentQuadrant(): QuadrantId | null {
    if (this.phase !== 'brush') return null;
    return QUADRANT_ORDER[this.quadrantIndex] ?? null;
  }

  // ---------------------------------------------------------------- krok

  update(dt: number): void {
    if (this.phase === 'menu' || this.phase === 'result') {
      this.sim.brush.update(dt);
      return;
    }

    this.phaseElapsed += dt;
    this.totalElapsed += dt;
    this.lastDelta = dt;
    this.techniqueHintCooldown = Math.max(0, this.techniqueHintCooldown - dt);

    // Przejście etapu odłożone na czas pochwały — patrz `handOverTo`.
    if (this.pendingPhase) {
      this.pendingPhaseTimer -= dt;
      if (this.pendingPhaseTimer <= 0) {
        const next = this.pendingPhase;
        this.pendingPhase = null;
        this.enterPhase(next);
      }
      return;
    }

    if (this.phase === 'brush') {
      this.quadrantElapsed += dt;
      this.surfaceElapsed += dt;
    }
    this.manualSurfaceLock = Math.max(0, this.manualSurfaceLock - dt);

    this.trackIdle(dt);
    this.sim.update(dt);

    switch (this.phase) {
      case 'paste':
        this.updatePastePhase();
        break;
      case 'brush':
        this.updateBrushPhase();
        break;
      case 'disclose':
        this.updateDisclosePhase();
        break;
      case 'floss':
        this.updateFlossPhase();
        break;
      case 'tongue':
        this.updateTonguePhase();
        break;
      case 'rinse':
        this.updateRinsePhase();
        break;
      default:
        break;
    }
  }

  // ---------------------------------------------------------------- etapy

  private updatePastePhase(): void {
    if (this.sim.brush.pasteCharge >= 0.85) {
      this.say('julia.pasteReady', 'interrupt');
      this.enterPhase('brush');
    } else if (this.idleTime > GAME_CONFIG.steps.idleReminderSeconds) {
      this.idleTime = 0;
      this.say('julia.needPaste', 'queue');
    }
  }

  private updateBrushPhase(): void {
    const steps = GAME_CONFIG.steps;
    const quadrant = QUADRANT_ORDER[this.quadrantIndex]!;
    if (quadrant !== this.lastAnnouncedQuadrant) {
      this.lastAnnouncedQuadrant = quadrant;
      this.lastAnnouncedSurface = null;
      this.say(QUADRANT_LINE[quadrant], 'interrupt');
    }

    // Strona przełącza się PO WYCZYSZCZENIU, nie po upływie czasu. Dziecko,
    // które myje wolno i dokładnie, dostaje tyle czasu, ile potrzebuje;
    // minimalny czas na stronie chroni przed przeskokiem, zanim zdąży spojrzeć.
    const currentSurface = this.sim.activeSurface;
    const surfaceSoil = this.quadrantSurfaceSoil(quadrant, currentSurface);
    if (
      this.surfaceElapsed >= steps.minSecondsPerSurface &&
      surfaceSoil <= steps.quadrantCleanThreshold
    ) {
      this.surfaceDone[currentSurface] = true;
    }

    const surfaceTimedOut = this.surfaceElapsed >= steps.secondsPerQuadrant / 2;

    const surface: ToothSurface =
      currentSurface === 'outer' && (this.surfaceDone.outer || surfaceTimedOut)
        ? 'inner'
        : currentSurface;

    if (surface !== this.lastAnnouncedSurface && this.manualSurfaceLock <= 0) {
      this.lastAnnouncedSurface = surface;
      this.sim.activeSurface = surface;
      this.surfaceElapsed = 0;
      this.events.emit('surface:changed', { surface });

      // Zmiana strony ZAWSZE idzie głosem — to jedyny nośnik dostępny dla
      // dziecka, które nie czyta. Gdy w tym samym momencie padła zapowiedź
      // ćwiartki, kwestia o stronie czeka w kolejce lektora i zostanie
      // wypowiedziana zaraz po niej; dwa zdania naraz nigdy się nie nakładają.
      this.say(SURFACE_LINE[surface], 'queue');
    }

    // Półmetek liczony w ćwiartkach, nie w sekundach — bo czas etapu zależy
    // teraz od tego, jak szybko dziecko pracuje.
    if (!this.halfwayAnnounced && this.quadrantIndex >= QUADRANT_ORDER.length / 2) {
      this.halfwayAnnounced = true;
      this.say('julia.halfway', 'queue');
    }

    this.coach();

    // Ćwiartka jest gotowa, gdy OBIE strony są czyste — ale nie wcześniej niż
    // po `minSecondsPerQuadrant`. Sama czystość maski nie wystarcza: zalecane
    // trzydzieści sekund na ćwiartkę jest treścią, której gra uczy, a nie
    // formalnością do odhaczenia. Górny limit działa w drugą stronę i wypuszcza
    // dziecko, które nie daje rady.
    const bothSurfacesClean = TOOTH_SURFACES.every((side) => this.surfaceDone[side]);
    const minimumSpent = this.quadrantElapsed >= steps.minSecondsPerQuadrant;

    if ((bothSurfacesClean && minimumSpent) || this.quadrantElapsed >= steps.secondsPerQuadrant) {
      this.advanceQuadrant();
    }
  }

  /**
   * Kończy etap pochwałą i przechodzi dalej dopiero, gdy pochwała wybrzmi.
   *
   * Dwa zdania wypowiedziane w tej samej milisekundzie to jedno zdanie
   * usłyszane. Odstęp jest tu, a nie w lektorze, bo to decyzja o przebiegu
   * rundy, nie o kolejce dźwięków.
   */
  private handOverTo(next: GamePhase, confirmation: StringKey): void {
    this.say(confirmation, 'interrupt');
    this.pendingPhase = next;
    this.pendingPhaseTimer = GAME_CONFIG.steps.stageHandoffSeconds;
  }

  /** Zabrudzenie ćwiartki na wskazanej stronie — bez zmiany aktywnego widoku. */
  private quadrantSurfaceSoil(quadrant: QuadrantId, surface: ToothSurface): number {
    const previous = this.sim.activeSurface;
    this.sim.activeSurface = surface;
    const soil = this.sim.quadrantSoil(quadrant);
    this.sim.activeSurface = previous;
    return soil;
  }

  /** Przejście do kolejnej ćwiartki albo do etapu sprawdzania farbką. */
  private advanceQuadrant(): void {
    if (this.quadrantIndex >= QUADRANT_ORDER.length - 1) {
      this.enterPhase('disclose');
      return;
    }

    this.quadrantIndex += 1;
    this.quadrantElapsed = 0;
    this.surfaceElapsed = 0;
    this.surfaceDone.outer = false;
    this.surfaceDone.inner = false;
    this.quadrantStartSoil = Math.max(
      this.sim.quadrantSoil(QUADRANT_ORDER[this.quadrantIndex]!),
      0.001,
    );
    // Nową ćwiartkę zaczynamy zawsze od strony zewnętrznej — tak jak dziecko
    // zaczyna przy lustrze.
    if (this.sim.activeSurface !== 'outer') {
      this.sim.activeSurface = 'outer';
      this.lastAnnouncedSurface = 'outer';
      this.events.emit('surface:changed', { surface: 'outer' });
      this.say('julia.surfaceOuter', 'queue');
    }
  }

  /**
   * Trener — jedna wypowiedź naraz, wybrana według priorytetu.
   *
   * PRZERWY MIĘDZY WYPOWIEDZIAMI
   * Najkrótszą przerwę ma pochwała (9 s), najdłuższą przypomnienie o paście
   * (20 s). Powód jest wychowawczy: pochwała, która przychodzi rzadko, ginie w
   * rozgrywce, a upomnienie powtarzane co chwilę zamienia grę w gderanie.
   * Kolejność wypowiedzi rozstrzyga niżej priorytet, nie te liczby.
   *
   * Kolejność nie jest przypadkowa. Najpierw usuwamy przeszkodę, która czyni
   * pracę bezskuteczną (brak pasty), potem poprawiamy technikę, a dopiero na
   * końcu zachęcamy. Zachęta jest tu równoprawną funkcją, nie ozdobą: dziecko
   * musi częściej słyszeć "dobrze ci idzie" niż "robisz źle", inaczej porzuci
   * mycie przed końcem drugiej ćwiartki.
   */
  private coach(): void {
    if (this.techniqueHintCooldown > 0) return;
    const sim = this.sim;

    // Przerwa w szczotkowaniu — zachęcamy do powrotu.
    if (!sim.brush.contact) {
      if (this.idleTime > 5) {
        this.techniqueHintCooldown = 11;
        this.say('julia.keepGoing', 'queue');
      }
      return;
    }

    if (!sim.brush.hasPaste) {
      this.techniqueHintCooldown = 20;
      this.say('julia.noPasteWarning', 'queue');
      return;
    }

    if (sim.technique.technique === 'scrubbing') {
      // Świadomie podpowiedź POZYTYWNA ("rysuj kółeczka") zamiast zakazu.
      this.techniqueHintCooldown = 14;
      this.say('julia.circles', 'queue');
      return;
    }

    const quadrant = this.currentQuadrant;
    const soil = quadrant ? sim.quadrantSoil(quadrant) : 0;

    if (soil > 0.22) {
      this.techniqueHintCooldown = 13;
      this.say('julia.almostThere', 'queue');
      return;
    }

    // Co trzecia pochwała ustępuje miejsca nauce ruchu zamiatającego.
    // Kółeczka zdejmują płytkę z powierzchni, ale osad przy dziąśle wygarnia
    // dopiero ruch od dziąsła w stronę końca zęba — a dziecko nie dowie się
    // tego samo, jeśli gra chwali i milknie.
    this.praiseCount += 1;
    this.techniqueHintCooldown = 9;
    this.say(this.praiseCount % 3 === 0 ? 'julia.sweep' : 'julia.praise', 'queue');
  }

  private updateDisclosePhase(): void {
    if (this.phaseElapsed >= GAME_CONFIG.steps.discloseSeconds) {
      this.enterPhase('floss');
    }
  }

  private updateFlossPhase(): void {
    // KAŻDA szczelina, nie 90% — o to prosił zamawiający i tak wygląda
    // prawdziwe nitkowanie. Limit czasu zostaje wyłącznie jako bezpiecznik.
    const allGapsClean = this.sim.flossProgress >= 0.999;
    if (allGapsClean || this.phaseElapsed >= GAME_CONFIG.steps.flossMaxSeconds) {
      // Potwierdzenie ukończenia czynności, a nie tylko zapowiedź następnej:
      // dziecko musi usłyszeć, że to, co robiło, zostało zrobione dobrze.
      this.handOverTo('tongue', 'julia.flossDone');
    }
  }

  private updateTonguePhase(): void {
    // Zadaniem są stworki: etap kończy się, gdy zniknie ostatni.
    const allCrittersGone = this.sim.critters.remaining === 0;
    if (allCrittersGone || this.phaseElapsed >= GAME_CONFIG.steps.tongueMaxSeconds) {
      this.handOverTo('rinse', 'julia.tongueDone');
    }
  }

  private updateRinsePhase(): void {
    // Po wypłukaniu robimy ciszę: woda milknie, Julia nie mówi, nic nie
    // przeskakuje. Dopiero po tym oddechu pada potwierdzenie i wchodzi wynik.
    if (this.rinseSettle > 0) {
      this.rinseSettle -= this.lastDelta;
      this.sim.mode = 'idle';
      if (this.rinseSettle <= 0) {
        this.say('julia.rinseDone', 'interrupt');
        this.enterPhase('result');
      }
      return;
    }

    if (this.sim.rinseProgress >= 1) {
      this.rinseSettle = GAME_CONFIG.steps.rinseSettleSeconds;
      this.sim.mode = 'idle';
      this.events.emit('julia:hush', {});
      return;
    }

    // Bez górnej granicy dziecko, które nie chwyci szklanki, zostawało na tym
    // ekranie w nieskończoność — runda nie miała jak się skończyć.
    if (this.phaseElapsed >= GAME_CONFIG.steps.rinseMaxSeconds) {
      this.enterPhase('result');
      return;
    }

    if (this.idleTime > GAME_CONFIG.steps.idleReminderSeconds) {
      this.idleTime = 0;
      this.say('julia.rinse', 'queue');
    }
  }

  // ---------------------------------------------------------------- przejścia

  private enterPhase(next: GamePhase): void {
    const previous = this.phase;
    this.setPhase(next);
    this.phaseElapsed = 0;
    this.idleTime = 0;

    switch (next) {
      case 'paste':
        this.sim.mode = 'paste';
        // Farbka wywołująca działa od początku rundy — tak samo jak w gabinecie,
        // gdzie tabletkę żuje się PRZED myciem. Dziecko nie ma jak zgadnąć,
        // gdzie jest niewidoczna płytka; kolor zamienia to w zadanie do zrobienia.
        this.sim.disclosingActive = true;
        this.sim.disclosingEmphasis = false;
        this.say('julia.needPaste', 'queue');
        break;
      case 'brush':
        this.sim.mode = 'brush';
        this.sim.disclosingActive = true;
        this.sim.disclosingEmphasis = false;
        this.halfwayAnnounced = false;
        this.quadrantIndex = 0;
        this.quadrantElapsed = 0;
        this.surfaceElapsed = 0;
        this.surfaceDone.outer = false;
        this.surfaceDone.inner = false;
        this.quadrantStartSoil = Math.max(this.sim.quadrantSoil(QUADRANT_ORDER[0]!), 0.001);
        this.say('julia.brushStart', 'queue');
        this.sim.activeSurface = 'outer';
        this.lastAnnouncedQuadrant = null;
        this.lastAnnouncedSurface = null;
        break;
      case 'disclose': {
        this.sim.mode = 'brush';
        // Wywoływacz płytki ujawnia to, co dziecko przeoczyło. Najmocniejszy
        // moment edukacyjny całej rundy — dlatego dostaje własny etap.
        this.sim.disclosingActive = true;
        this.sim.disclosingEmphasis = true;
        // Pokazujemy stronę, na której zostało najwięcej płytki. Inaczej etap
        // startował na powierzchni świeżo doczyszczonej i nie było czego barwić.
        const surface = this.sim.dirtiestSurface();
        if (surface !== this.sim.activeSurface) {
          this.sim.activeSurface = surface;
          this.lastAnnouncedSurface = surface;
          this.events.emit('surface:changed', { surface });
        }
        this.manualSurfaceLock = 0;
        this.say('julia.disclose', 'interrupt');
        break;
      }
      case 'floss':
        this.sim.mode = 'floss';
        this.sim.disclosingActive = false;
        this.sim.disclosingEmphasis = false;
        // 'interrupt': to zdanie mówi, co dziecko ma robić TERAZ, więc nie
        // może czekać w kolejce za pochwałą. Pochwała nie ginie — dostaje
        // swoje `stageHandoffSeconds`, zanim etap w ogóle się zmieni.
        this.say('julia.floss', 'interrupt');
        break;
      case 'tongue':
        this.sim.mode = 'tongue';
        // 'interrupt': to zdanie mówi, co dziecko ma robić TERAZ, więc nie
        // może czekać w kolejce za pochwałą. Pochwała nie ginie — dostaje
        // swoje `stageHandoffSeconds`, zanim etap w ogóle się zmieni.
        this.say('julia.tongue', 'interrupt');
        break;
      case 'rinse':
        this.sim.mode = 'rinse';
        this.rinseSettle = 0;
        // 'interrupt': to zdanie mówi, co dziecko ma robić TERAZ, więc nie
        // może czekać w kolejce za pochwałą. Pochwała nie ginie — dostaje
        // swoje `stageHandoffSeconds`, zanim etap w ogóle się zmieni.
        this.say('julia.rinse', 'interrupt');
        break;
      case 'result':
        this.sim.mode = 'idle';
        this.finish();
        break;
      case 'menu':
        this.sim.mode = 'idle';
        break;
    }

    void previous;
  }

  private setPhase(next: GamePhase): void {
    if (this.phase === next) return;
    const previous = this.phase;
    this.phase = next;
    this.events.emit('phase:changed', { phase: next, previous });
  }

  private finish(): void {
    // Do oceny i na ekran idzie ta sama liczba, którą dziecko widziało na
    // pasku w trakcie mycia — inaczej wynik "spadałby" na koniec rundy.
    const finalCleanliness = displayCleanliness(this.sim.cleanliness);
    const technique = this.sim.technique.sessionQuality;

    // Ocena łączy trzy rzeczy: efekt (czyste zęby), sposób (technika)
    // i kompletność rytuału. Samo "wyszorowanie na siłę" nie daje trzech gwiazdek.
    const score = clamp01(
      finalCleanliness * 0.55 + technique * 0.25 + this.sim.flossProgress * 0.1 + (1 - this.sim.tongueDirt) * 0.1,
    );

    const { two, three } = GAME_CONFIG.scoring.starThresholds;
    // Minimum jedna gwiazdka za DOJŚCIE DO KOŃCA — patrz komentarz przy
    // `starThresholds`.
    const fromScore: 1 | 2 | 3 = score >= three ? 3 : score >= two ? 2 : 1;

    /**
     * Ocena nie może przeczyć temu, co widać na ekranie wyniku.
     *
     * Ocena łączy cztery składniki, więc dziecko z idealnie czystymi zębami,
     * ale przeciętną techniką, dostawało dwie gwiazdki i kwestię „prawie,
     * zostało jeszcze kilka miejsc" — obok wiersza „Czyste ząbki 100%".
     * Sprzeczność, której nie da się wytłumaczyć pięciolatkowi.
     *
     * Dlatego sama czystość ustala DOLNĄ granicę oceny: komplet czystych zębów
     * to zawsze trzy gwiazdki, a 90% to co najmniej dwie. Technika, nitkowanie
     * i język nadal mogą ocenę podnieść — nigdy nie obniżą jej poniżej tego,
     * co dziecko widzi w tabeli.
     */
    const fromCleanliness: 1 | 2 | 3 =
      finalCleanliness >= 0.999 ? 3 : finalCleanliness >= 0.9 ? 2 : 1;

    const stars: 0 | 1 | 2 | 3 = Math.max(fromScore, fromCleanliness) as 1 | 2 | 3;

    this.result = {
      durationSeconds: this.totalElapsed,
      averageCleanliness: displayCleanliness(this.sim.averageCleanliness),
      finalCleanliness,
      // Gdy raport mówi „100% czystości", liczba wyczyszczonych zębów nie może
      // mówić „18 z 20". To ten sam stan jamy ustnej opisany dwa razy —
      // rozjazd między tymi wierszami dziecko czyta jako pomyłkę gry.
      teethCleaned: finalCleanliness >= 0.999 ? 20 : this.sim.teethFullyCleaned,
      teethTotal: 20,
      tartarRemaining: this.sim.tartarAmount,
      techniqueQuality: technique,
      completedSteps: ['paste', 'brush', 'disclose', 'floss', 'tongue', 'rinse'],
      stars,
      stickerId: null,
    };

    // Zawsze pochwała — zmienia się tylko jej odcień, nigdy wydźwięk.
    this.say(stars >= 3 ? 'julia.great' : stars >= 2 ? 'julia.almost' : 'julia.tryAgain', 'interrupt');
    // Jedyne zdanie w całej rundzie, które mówi o NAWYKU, a nie o technice.
    // Kolejka lektora wypuści je po pochwale, nie zamiast niej.
    this.say('julia.goodbye', 'queue');
    this.events.emit('celebrate', { intensity: stars / 3 });
    this.events.emit('session:finished', this.result);
  }

  // ---------------------------------------------------------------- pomocnicze

  private trackIdle(dt: number): void {
    if (this.sim.brush.contact && this.sim.brush.travelled > 0.6) this.idleTime = 0;
    else this.idleTime += dt;
  }

  private say(key: StringKey, priority: SpeechPriority): void {
    this.events.emit('julia:say', { key, text: t(key), priority });
  }

  private bindSimulationEvents(): void {
    // 'queue', nie 'drop': przy 'drop' kwestia znikała, ilekroć akurat trwała
    // inna — a "delikatnie przy dziąsełkach" to jedyna uwaga o bezpieczeństwie
    // w całej grze i nie może zależeć od tego, czy Julia właśnie milczy.
    this.sim.events.on('gums:scrubbed', () => this.say('julia.gums', 'queue'));
    this.sim.events.on('paste:empty', () => this.say('julia.pasteEmpty', 'queue'));
    // Kamień nazębny sygnalizujemy wyłącznie obrazem — osobna kwestia przy
    // każdym powstaniu kamienia zamieniała rundę w potok komentarzy.
  }
}

/** Definicje ćwiartek wyeksportowane dla warstwy renderu. */
export { QUADRANTS, TOOTH_SURFACES };
