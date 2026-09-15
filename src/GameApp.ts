import { AudioService } from './audio/AudioService';
import {
  SilentNarrator,
  VoicePackNarrator,
  type Narrator,
} from './audio/VoiceService';
import { GameLoop } from './core/GameLoop';
import { Random } from './core/random';
import { DENTITION } from './domain/dentition';
import { MOUTH_CENTER } from './domain/props';
import { displayCleanliness } from './domain/scoring';
import { INTERDENTAL_GAPS, TONGUE } from './domain/regions';
import { PointerInput } from './input/PointerInput';
import { ProgressStore } from './persistence/ProgressStore';
import type { HudState, UiActionId } from './render/HudRenderer';
import { PARTICLE_FOAM, PARTICLE_SPARKLE, PARTICLE_WATER } from './render/ParticleSystem';
import type { ToolKind } from './render/PropsRenderer';
import { Renderer } from './render/Renderer';
import type { JuliaMood } from './render/CharacterRenderer';
import { GameSession, type GamePhase } from './state/GameSession';
import { t, tRecorded } from './i18n/pl';
import type { ToothSurface } from './domain/types';

/**
 * Kompozycja całej aplikacji.
 *
 * Tu — i tylko tu — spotykają się warstwy: symulacja, przebieg rundy, obraz,
 * dźwięk, wejście i zapis postępu. Żadna z nich nie importuje pozostałych,
 * więc każdą da się przetestować albo wymienić osobno. Ten plik jest zamierzenie
 * "nudny": same połączenia, zero reguł gry.
 */

/**
 * Katalog z nagraniami kwestii Julii. Pliki nazywają się kluczem kwestii,
 * np. `julia.needPaste.mp3`. Brak pliku nie jest błędem — wtedy odzywa się
 * lektor zapasowy.
 */
const VOICE_PACK_URL = './assets/voice';

/** Jak długo dymek Julii pozostaje na ekranie po wypowiedzi. */
const BUBBLE_SECONDS = 6;

/** Po tylu milisekundach bez wyczyszczonej szczeliny drabinka nut zaczyna od nowa. */
const FLOSS_STREAK_RESET_MS = 7000;

/** Narzędzie w ręce dziecka zależy wyłącznie od etapu. */
const TOOL_BY_PHASE: Record<GamePhase, ToolKind> = {
  menu: 'none',
  paste: 'brush',
  brush: 'brush',
  disclose: 'brush',
  floss: 'floss',
  tongue: 'brush',
  rinse: 'glass',
  result: 'none',
};

export class GameApp {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: Renderer;
  private readonly session = new GameSession();
  private readonly progress = new ProgressStore();
  private readonly audio = new AudioService();
  private readonly narrator: Narrator;
  private readonly input: PointerInput;
  private readonly loop: GameLoop;
  private readonly rng = new Random(20260815);
  private readonly resizeObserver: ResizeObserver | null = null;

  private bubbleText = '';
  private bubbleTimer = 0;
  private mood: JuliaMood = 'idle';
  /** Po ilu sekundach mina Julii wraca do neutralnej. */
  private moodTimer = 0;
  private audioUnlocked = false;

  /** Ile szczelin z rzędu wyczyszczono — wyznacza wysokość nutki nagrody. */
  private flossStreak = 0;

  private lastGapClearedAt = -Infinity;

  constructor(private readonly root: HTMLElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute(
      'aria-label',
      'Uśmiech Wiewiórki Julii. Prowadź szczoteczkę po ząbkach, aby je wyczyścić.',
    );
    root.appendChild(this.canvas);

    this.renderer = new Renderer(this.canvas);
    // Julia mówi wyłącznie nagraniami. Brak pliku = cisza, nigdy synteza
    // systemowa: dwa różne głosy w jednej postaci brzmiały gorzej niż przerwa,
    // a tekst kwestii dziecko i tak dostaje w dymku.
    // Głos gra przez tę samą warstwę Web Audio co reszta dźwięków — patrz
    // `AudioService.playVoice`. Element `<audio>` zostaje jako zapas.
    this.narrator = new VoicePackNarrator(VOICE_PACK_URL, new SilentNarrator(), this.audio);

    this.input = new PointerInput(this.canvas, this.renderer.viewport, {
      onPress: (state) => this.handlePress(state.position.x, state.position.y, state.isTouch),
      onMove: (state) =>
        this.session.sim.brush.setTarget(state.position.x, state.position.y, state.isTouch),
      // pozycja wskaźnika jest odczytywana bezpośrednio przy renderze
      onRelease: () => this.session.sim.brush.setContact(false),
    });

    this.loop = new GameLoop(
      (dt) => this.update(dt),
      () => this.render(),
    );

    this.bindSessionEvents();
    this.bindSimulationEvents();

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(root);
    }
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.handleResize();
    this.audio.setEnabled(this.progress.snapshot.soundEnabled);
    this.bubbleText = t('julia.welcome');
    this.bubbleTimer = BUBBLE_SECONDS;
  }

  start(): void {
    this.loop.start();
  }

  dispose(): void {
    this.loop.stop();
    this.input.dispose();
    this.audio.dispose();
    this.narrator.stop();
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.canvas.remove();
  }

  // ---------------------------------------------------------------- pętla

  private update(dt: number): void {
    this.session.update(dt);
    this.renderer.update(dt, this.mood);

    this.bubbleTimer = Math.max(0, this.bubbleTimer - dt);
    if (this.bubbleTimer === 0) this.bubbleText = '';

    // Bez wygaszania mina "zmartwiona" zostawała na twarzy Julii do końca rundy,
    // nawet gdy dziecko dawno naprawiło błąd.
    if (this.mood !== 'cheer') {
      this.moodTimer = Math.max(0, this.moodTimer - dt);
      if (this.moodTimer === 0) this.mood = 'idle';
    }

    this.updateAudio();
    this.updateAmbientParticles(dt);
  }

  private render(): void {
    const pointer = this.input.state;
    this.renderer.render(this.session, this.buildHudState(), TOOL_BY_PHASE[this.session.phase], {
      x: pointer.position.x,
      y: pointer.position.y,
      pressed: pointer.pressed,
    });
  }

  private buildHudState(): HudState {
    return {
      phase: this.session.phase,
      phaseProgress: this.session.phaseProgress,
      cleanliness: displayCleanliness(this.session.sim.cleanliness),
      pasteCharge: this.session.sim.brush.pasteCharge,
      activeSurface: this.session.sim.activeSurface,
      bubbleText: this.bubbleText,
      soundEnabled: this.progress.snapshot.soundEnabled,
      result: this.session.result,
      stickers: this.progress.snapshot.stickers,
      recentDays: this.progress.recentDays(7),
      streak: this.progress.streak,
    };
  }

  /**
   * Etapy, w których jedynym dźwiękiem jest szorowanie i głos Julii.
   *
   * Dziecko myje zęby dwie minuty. Każdy dodatkowy dzwoneczek — nagroda za
   * ząb, sygnał o kamieniu, „pyk" przy zmianie strony — wpada w te dwie minuty
   * kilkanaście razy i zamienia szorowanie w kanonadę sygnałów, przez którą nie
   * słychać ani szczoteczki, ani instrukcji. Dlatego przy paście, myciu,
   * sprawdzaniu farbką i czyszczeniu języka gra milczy poza szumem włosia
   * i kwestiami Julii.
   *
   * Dźwięki czynności zostają tam, gdzie NIE ma szorowania: nitka, woda przy
   * płukaniu, fanfara na wyniku i „pyk" przycisków w menu.
   */
  private get quietPhase(): boolean {
    const phase = this.session.phase;
    return phase === 'paste' || phase === 'brush' || phase === 'disclose';
  }

  private updateAudio(): void {
    const brush = this.session.sim.brush;
    const phase = this.session.phase;

    const brushing = phase === 'brush' || phase === 'disclose' || phase === 'tongue';
    this.audio.setBrushIntensity(brushing && brush.contact ? brush.intensity : 0, brush.hasPaste);
    this.audio.setWaterFlow(this.session.sim.pouring);
  }

  /** Cząsteczki niezwiązane z pojedynczym zdarzeniem: bąbelki piany i strumień wody. */
  private updateAmbientParticles(dt: number): void {
    const brush = this.session.sim.brush;

    // Krople rozpryskują się tam, gdzie strumień trafia w zęby — nie znikąd.
    if (this.session.sim.pouring) {
      if (this.rng.next() < dt * 55) {
        this.renderer.particles.spawn(
          PARTICLE_WATER,
          MOUTH_CENTER.x + this.rng.range(-90, 90),
          MOUTH_CENTER.y - 40,
          this.rng,
          1,
        );
      }
      return;
    }

    if (this.session.phase === 'tongue' && brush.contact && brush.intensity > 0.25) {
      if (this.rng.next() < dt * 12) {
        this.renderer.particles.spawn(
          PARTICLE_FOAM,
          TONGUE.centerX + this.rng.range(-120, 120),
          TONGUE.centerY + this.rng.range(-40, 40),
          this.rng,
          1,
        );
      }
    }
  }

  // ---------------------------------------------------------------- wejście

  private handlePress(x: number, y: number, isTouch: boolean): void {
    // Kontekst audio wolno utworzyć dopiero w reakcji na gest użytkownika.
    if (!this.audioUnlocked) {
      this.audioUnlocked = true;
      this.audio.unlock();
      this.requestLandscape();
    }

    const action = this.renderer.hitTestUi(x, y);
    if (action) {
      this.handleUiAction(action);
      return;
    }

    this.session.sim.brush.setTarget(x, y, isTouch);
    this.session.sim.brush.setContact(true);
  }

  private handleUiAction(action: UiActionId): void {
    if (!this.quietPhase) this.audio.playPop();

    switch (action) {
      case 'play':
      case 'restart':
        this.session.start();
        this.renderer.particles.clear();
        break;
      case 'finish':
        // Powrót na ekran tytułowy: rytuał domknięty, gra czeka na następny raz.
        this.narrator.stop();
        this.session.backToMenu();
        this.renderer.particles.clear();
        this.bubbleText = t('julia.welcome');
        this.bubbleTimer = BUBBLE_SECONDS;
        break;
      case 'skip':
        this.session.skip();
        break;
      case 'sound': {
        const enabled = !this.progress.snapshot.soundEnabled;
        this.progress.setSoundEnabled(enabled);
        this.audio.setEnabled(enabled);
        this.narrator.setEnabled(enabled);
        break;
      }
      default:
        if (action.startsWith('surface:')) {
          this.session.selectSurface(action.slice('surface:'.length) as ToothSurface);
        }
        break;
    }
  }

  /**
   * Próba wejścia w pełny ekran i zablokowania poziomej orientacji.
   *
   * Wywoływana raz, przy pierwszym dotknięciu — bo tylko w procedurze obsługi
   * gestu przeglądarka na to pozwala, tak samo jak przy odblokowaniu dźwięku.
   *
   * Wszystko tutaj może się nie udać i to jest normalne: iPhone nie zna
   * `requestFullscreen`, część przeglądarek nie zna blokady orientacji, a
   * użytkownik może odmówić. Dlatego każdy krok jest osobno osłonięty, a jego
   * niepowodzenie nic nie psuje — od tego jest prośba o obrót telefonu
   * (`#rotate-hint`), która działa bez żadnego z tych API.
   */
  private requestLandscape(): void {
    const coarse =
      typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    if (!coarse) return;

    const element = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (value: string) => Promise<void>;
    };

    void Promise.resolve()
      .then(() => element.requestFullscreen?.() ?? element.webkitRequestFullscreen?.())
      .then(() => orientation?.lock?.('landscape'))
      .catch(() => {
        /* Brak zgody albo brak wsparcia — zostaje prośba o obrót telefonu. */
      });
  }

  private readonly handleResize = (): void => {
    const rect = this.root.getBoundingClientRect();
    this.renderer.resize(rect.width, rect.height);
    this.input.refreshBounds();
  };

  /**
   * Karta w tle: zatrzymujemy pętlę i lektora.
   * Bez tego dziecko wraca do gry, w której "minęło" pół minuty,
   * a Julia mówi do pustego pokoju.
   */
  private readonly handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.loop.stop();
      this.narrator.stop();
      this.audio.setBrushIntensity(0, false);
      this.audio.setWaterFlow(false);
    } else {
      this.loop.start();
    }
  };

  // ---------------------------------------------------------------- zdarzenia

  private bindSessionEvents(): void {
    this.session.events.on('julia:say', ({ key, text, priority }) => {
      // Gdy kwestia ma nagranie, na ekranie pokazujemy dokładnie to zdanie,
      // które słychać. Losowany wariant wyglądał jak błąd napisów: Julia mówi
      // jedno, dymek pokazuje drugie.
      this.bubbleText = this.narrator.hasRecording(key) ? tRecorded(key) : text;
      this.bubbleTimer = BUBBLE_SECONDS;
      this.narrator.speak(key, text, priority);
    });

    this.session.events.on('julia:hush', () => {
      this.bubbleText = '';
      this.bubbleTimer = 0;
      this.narrator.stop();
    });

    this.session.events.on('surface:changed', () => {
      this.renderer.notifySurfaceChange();
      // Zmianę strony zapowiada Julia; „pyk" byłby tu tylko hałasem.
    });

    this.session.events.on('phase:changed', ({ phase }) => {
      if (phase === 'result') this.renderer.hud.refreshPraise();
      this.mood = phase === 'result' ? 'cheer' : 'idle';
      // Wejście w etap, w którym się szoruje, zapowiada głos, nie dzwonek.
      const quiet = phase === 'paste' || phase === 'brush' || phase === 'disclose';
      if (phase !== 'menu' && !quiet) this.audio.playPop();
    });

    this.session.events.on('session:finished', (result) => {
      const sticker = this.progress.recordSession(result.stars);
      if (sticker) {
        // Wynik jest niemutowalny, więc podmieniamy całą referencję —
        // dzięki temu HUD zawsze widzi spójny stan.
        this.session.result = { ...result, stickerId: sticker };
      }
      this.audio.playFanfare();
      this.celebrate();
    });
  }

  private bindSimulationEvents(): void {
    const sim = this.session.sim;

    sim.events.on('brush:removed', ({ x, y, withPaste }) => {
      if (this.rng.next() < 0.35) {
        this.renderer.particles.spawn(
          withPaste ? PARTICLE_FOAM : PARTICLE_SPARKLE,
          x,
          y,
          this.rng,
          1,
        );
      }
    });

    sim.events.on('tooth:cleaned', ({ toothId }) => {
      const tooth = DENTITION[toothId];
      if (!tooth) return;
      this.renderer.particles.spawn(
        PARTICLE_SPARKLE,
        tooth.x + tooth.width / 2,
        tooth.y + tooth.height / 2,
        this.rng,
        6,
      );
      // Nagroda jest teraz wyłącznie wizualna: iskierki nad zębem i uśmiech
      // Julii. Dzwoneczek przy każdym z czterdziestu wyczyszczonych zębów
      // zagłuszał szorowanie i instrukcje.
      this.setMood('happy', 2.5);
    });

    sim.events.on('tooth:tartar', () => {
      // Kamień potrafi powstać na kilkunastu zębach w krótkim czasie, a każde
      // zdarzenie przedłużało zmartwioną minę — Julia chodziła smutna przez
      // całą rundę. Mina i dźwięk reagują na FAKT, nie na liczbę zębów.
      // Kamień powstaje wyłącznie w trakcie mycia, czyli tam, gdzie gra ma
      // milczeć. Informację niesie mina Julii i brązowy nalot na zębie.
      this.setMood('concerned', 2);
    });

    sim.events.on('gums:scrubbed', () => {
      // Uwagę o dziąsłach niesie kwestia Julii (`julia.gums`) i jej mina.
      this.setMood('concerned', 3);
    });

    sim.events.on('critter:removed', ({ x, y }) => {
      // Dźwięk i iskierki dokładnie w miejscu, gdzie stworek siedział —
      // dziecko ma zobaczyć skutek swojego ruchu, a nie zmianę licznika.
      this.audio.playBlup();
      this.renderer.particles.spawn(PARTICLE_SPARKLE, x, y, this.rng, 8);
      this.setMood('happy', 1.5);
    });

    sim.events.on('gap:cleaned', ({ gapId }) => {
      // Seria zeruje się po przerwie — inaczej drabinka nut wyszłaby poza
      // skalę już przy trzeciej szczelinie w rundzie i przestała cokolwiek
      // znaczyć. Po przerwie dziecko zaczyna wspinaczkę od nowa.
      const now = performance.now();
      if (now - this.lastGapClearedAt > FLOSS_STREAK_RESET_MS) this.flossStreak = 0;
      this.lastGapClearedAt = now;

      // Dwa dźwięki, dwie różne informacje: „ffit" to fizyka przeciąganej
      // nitki, nutka to nagroda. Nutka idzie o stopień wyżej z każdą kolejną
      // szczeliną, więc słychać postęp, a nie tylko fakt.
      this.audio.playFloss(1 + gapId * 0.03);
      this.audio.playFlossReward(this.flossStreak);
      this.flossStreak += 1;

      const gap = INTERDENTAL_GAPS[gapId];
      if (gap) {
        this.renderer.particles.spawn(
          PARTICLE_SPARKLE,
          gap.x,
          (gap.topY + gap.bottomY) / 2,
          this.rng,
          7,
        );
      }
      this.setMood('happy', 2);
    });

    sim.events.on('paste:loaded', () => {
      this.renderer.particles.spawn(
        PARTICLE_FOAM,
        sim.brush.x,
        sim.brush.y,
        this.rng,
        2,
      );
    });
  }

  /** Ustawia minę Julii na określony czas; potem wraca neutralna. */
  private setMood(mood: JuliaMood, seconds: number): void {
    this.mood = mood;
    this.moodTimer = seconds;
  }

  /** Deszcz iskierek nad wyczyszczonym uśmiechem. */
  private celebrate(): void {
    for (let i = 0; i < 60; i += 1) {
      this.renderer.particles.spawn(
        PARTICLE_SPARKLE,
        this.rng.range(320, 960),
        this.rng.range(200, 520),
        this.rng,
        1,
        1.6,
      );
    }
  }
}
