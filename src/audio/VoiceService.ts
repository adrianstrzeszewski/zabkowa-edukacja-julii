import type { StringKey } from '../i18n/pl';

/**
 * Lektor — głos Julii.
 *
 * DLACZEGO TO NIE JEST DODATEK, TYLKO WYMÓG
 * -----------------------------------------
 * Odbiorcą jest dziecko w wieku 3–6 lat, które nie czyta. Podpowiedź napisana
 * na ekranie jest dla niego niewidzialna.
 *
 * TYLKO NAGRANIA — ŻADNEJ SYNTEZY
 * -------------------------------
 * Julia mówi wyłącznie z plików MP3 ({@link VoicePackNarrator}). Wcześniejsza
 * wersja miała awaryjnego lektora na `Web Speech API`, ale synteza systemowa
 * brzmi jak nawigacja samochodowa i w polskich systemach jest zwykle męska —
 * wiewiórka mówiąca dwoma różnymi głosami psuła postać bardziej, niż milczenie
 * psuje instrukcję. Brakujące nagranie oznacza teraz ciszę ({@link SilentNarrator}),
 * a tekst kwestii i tak jest widoczny w dymku.
 *
 * Klucz kwestii (np. `julia.needPaste`) jest jednocześnie nazwą pliku audio,
 * więc wymiana nagrania nie wymaga żadnej zmiany w kodzie gry.
 */

/**
 * Nagrania wklejone bezpośrednio w stronę (klucz -> data URI).
 *
 * Build jednoplikowy (`dist-single/index.html`) ma być samowystarczalny —
 * wrzucany na dowolny CMS albo do `<iframe>`, bez katalogu z zasobami obok.
 * Osobne pliki MP3 nie mają się wtedy skąd wziąć, więc skrypt
 * `scripts/embed-voice.mjs` wstawia je do dokumentu jako data URI.
 * Build standardowy (`dist/`) tego obiektu nie ma i pobiera pliki po sieci —
 * dzięki temu nie płaci base64 ani nie ładuje nagrań, których nie użyje.
 */
export interface InlineVoicePack {
  readonly [key: string]: string;
}

declare global {
  interface Window {
    __JULIA_VOICE__?: InlineVoicePack;
  }
}

/**
 * Wyjście dźwiękowe dla kwestii Julii.
 *
 * Lektor nie wie, czy gra przez Web Audio, czy przez element `<audio>` —
 * interesuje go tylko: „zagraj to i powiedz, kiedy skończysz". Dzięki temu
 * kolejka kwestii jest jedna, niezależnie od tego, co potrafi urządzenie.
 */
export interface VoiceOutput {
  /** Czy warstwa jest gotowa (kontekst audio odblokowany gestem). */
  readonly voiceReady: boolean;
  playVoice(key: string, source: string, onEnded: () => void): Promise<boolean>;
  stopVoice(): void;
}

export type SpeechPriority = 'interrupt' | 'queue' | 'drop';

export interface Narrator {
  /**
   * @param key klucz kwestii — zarazem nazwa pliku w paczce głosowej
   * @param text tekst do wypowiedzenia (fallback dla syntezy)
   */
  speak(key: StringKey, text: string, priority?: SpeechPriority): void;
  stop(): void;
  setEnabled(enabled: boolean): void;
  /**
   * Czy dla tej kwestii istnieje nagranie.
   *
   * Potrzebne poza dźwiękiem: dymek na ekranie musi pokazać dokładnie to
   * zdanie, które słychać. Kwestie z kilkoma wariantami mają jedno nagranie,
   * więc przy losowaniu tekstu obraz rozjeżdżał się z głosem.
   */
  hasRecording(key: StringKey): boolean;
  readonly available: boolean;
}

/**
 * Ta sama kwestia nie powtórzy się częściej niż raz na tyle milisekund.
 *
 * Wcześniej było 25 sekund i to była główna przyczyna wrażenia, że „Julia
 * milczy": pochwały i podpowiedzi wracają w grze co kilkanaście sekund, więc
 * większość z nich wpadała w blokadę.
 */
const REPEAT_COOLDOWN_MS = 11_000;

/**
 * Przerwa po zakończeniu poprzedniej kwestii, zanim ruszy następna.
 *
 * Kluczowa zmiana względem poprzedniej wersji: odstęp liczymy od KOŃCA
 * nagrania, nie od jego początku, i kwestia, która trafi w trwające nagranie,
 * czeka w kolejce zamiast zniknąć. Sztywne „nic przez 7 sekund od ostatniej
 * wypowiedzi" po cichu kasowało większość kwestii — dymek z tekstem pojawiał
 * się (bo to osobna ścieżka), a głosu nie było. Stąd raport: „tekst się
 * wyświetla, ale nie ma interakcji głosowej".
 */
const GAP_AFTER_LINE_MS = 700;

/** Wspólna logika ograniczania gadatliwości. */
abstract class ThrottledNarrator implements Narrator {
  protected enabled = true;
  private readonly lastSpokenAt = new Map<StringKey, number>();

  abstract readonly available: boolean;
  abstract hasRecording(key: StringKey): boolean;
  protected abstract deliver(key: StringKey, text: string, priority: SpeechPriority): void;
  abstract stop(): void;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.stop();
  }

  speak(key: StringKey, text: string, priority: SpeechPriority = 'queue'): void {
    if (!this.enabled || !this.available || !text) return;

    // Jedyna blokada na tym poziomie: nie powtarzamy w kółko tej samej kwestii.
    // Rozłożeniem wypowiedzi w czasie zajmuje się kolejka odtwarzacza, która
    // wie, kiedy nagranie faktycznie się skończyło.
    if (priority !== 'interrupt') {
      const previous = this.lastSpokenAt.get(key) ?? -Infinity;
      if (Date.now() - previous < REPEAT_COOLDOWN_MS) return;
    }

    this.lastSpokenAt.set(key, Date.now());
    this.deliver(key, text, priority);
  }
}

/**
 * Odtwarzacz paczki głosowej.
 *
 * Oczekuje plików `<baseUrl>/<klucz>.mp3`, np. `assets/voice/julia.needPaste.mp3`.
 * Brakujące pliki nie są błędem — kwestia trafia wtedy do lektora zapasowego.
 */
export class VoicePackNarrator extends ThrottledNarrator {
  private readonly cache = new Map<string, HTMLAudioElement>();
  private current: HTMLAudioElement | null = null;

  /**
   * Kwestia czekająca na swoją kolej — najwyżej jedna.
   *
   * Głębsza kolejka byłaby gorsza: dziecko usłyszałoby komentarz do sytuacji
   * sprzed pół minuty. Jedno miejsce oznacza „powiedz to zaraz po obecnej
   * kwestii, a jeśli w międzyczasie pojawi się nowsza — powiedz nowszą".
   */
  private readonly pending: Array<{ key: StringKey; text: string; at: number }> = [];

  /**
   * Ile kwestii może czekać w kolejce.
   *
   * Jedno miejsce okazało się za mało: wejście w etap mycia ustawia w kolejce
   * „Zaczynamy!", a ułamek sekundy później dochodzi zapowiedź strony — przy
   * jednym miejscu nowsza kasowała starszą i instrukcja startowa nigdy nie
   * padała. Trzy miejsca mieszczą naturalne zbitki (potwierdzenie + instrukcja
   * + zapowiedź strony), a przeterminowanie poniżej pilnuje, żeby kolejka nie
   * zamieniła się w monolog o sprawach sprzed pół minuty.
   */
  private static readonly PENDING_LIMIT = 3;

  /**
   * Po tylu milisekundach kwestia czekająca w kolejce traci sens.
   *
   * Komentarz do sytuacji sprzed pół minuty myli bardziej, niż pomaga — ale
   * kilkanaście sekund to normalna długość jednej wypowiedzi Julii i kwestia,
   * która na nią czeka, jest nadal aktualna.
   */
  private static readonly PENDING_STALE_MS = 20_000;

  /** Kiedy najwcześniej może ruszyć następna kwestia. */
  private nextAllowedAt = 0;

  /**
   * Klucze, dla których nagranie faktycznie istnieje.
   *
   * Czytamy je z `manifest.json`, zamiast próbować pobrać każdy plik i czekać
   * na błąd. Ślepe próby zasypywały konsolę błędami 404 przy każdej kwestii,
   * co utrudniało diagnostykę prawdziwych problemów. Klucz spoza tej listy
   * oznacza ciszę — nigdy podmiany na inny głos.
   */
  private available_keys: ReadonlySet<string> = new Set();

  /** Nagrania wklejone w dokument; `null` w buildzie z osobnymi plikami. */
  private readonly inline: InlineVoicePack | null;

  /**
   * Warstwa Web Audio. Gdy jest gotowa, gramy przez nią — na telefonach element
   * `<audio>` bywa wyciszany osobnymi regułami niż reszta dźwięków i połowa
   * kwestii nie dochodziła do dziecka.
   */
  private readonly output: VoiceOutput | null;

  constructor(
    private readonly baseUrl: string,
    private readonly fallback: Narrator,
    output: VoiceOutput | null = null,
  ) {
    super();
    this.output = output;
    this.inline = typeof window !== 'undefined' ? (window.__JULIA_VOICE__ ?? null) : null;

    if (this.inline) {
      // Paczka wklejona w stronę jest zarazem swoim własnym manifestem.
      this.available_keys = new Set(Object.keys(this.inline));
      return;
    }
    void this.loadManifest();
  }

  /** Adres nagrania: data URI z paczki wklejonej albo plik obok strony. */
  private sourceFor(key: StringKey): string {
    return this.inline?.[key] ?? `${this.baseUrl}/${key}.mp3`;
  }

  private async loadManifest(): Promise<void> {
    try {
      const response = await fetch(`${this.baseUrl}/manifest.json`, { cache: 'no-cache' });
      if (!response.ok) return;
      const data = (await response.json()) as { files?: unknown };
      if (Array.isArray(data.files)) {
        this.available_keys = new Set(
          data.files.map((name) => String(name).replace(/\.mp3$/i, '')),
        );
      }
    } catch {
      // Brak manifestu = brak nagrań. Gra działa dalej na lektorze zapasowym.
    }
  }

  override get available(): boolean {
    return true;
  }

  hasRecording(key: StringKey): boolean {
    return this.available_keys.has(key);
  }

  protected deliver(key: StringKey, text: string, priority: SpeechPriority): void {
    if (!this.available_keys.has(key)) {
      this.fallback.speak(key, text, 'interrupt');
      return;
    }

    if (priority === 'interrupt') {
      // Kwestia pilna przerywa TO, CO GRA — ale nie kasuje tego, co czeka.
      // Wcześniej kasowała: instrukcja etapu ustawiona w kolejce znikała,
      // gdy zaraz po niej padała zapowiedź ćwiartki albo potwierdzenie pasty.
      // Tak przepadały „Najpierw pasta!", „Zaczynamy!" i „Na języku też
      // mieszkają bakterie" — czyli dokładnie te zdania, bez których dziecko
      // nie wie, co robić.
      this.play(key, text);
      return;
    }

    if (this.busy) {
      // 'drop' = kwestia doraźna, nieaktualna po chwili (np. pochwała za ruch).
      if (priority === 'drop') return;
      // Ta sama kwestia dwa razy w kolejce to zawsze pomyłka.
      if (this.pending.some((entry) => entry.key === key)) return;
      if (this.pending.length >= VoicePackNarrator.PENDING_LIMIT) this.pending.shift();
      this.pending.push({ key, text, at: Date.now() });
      return;
    }

    this.play(key, text);
  }

  /** Czy trwa nagranie albo obowiązkowa przerwa po nim. */
  private get busy(): boolean {
    if (this.webAudioPlaying) return true;
    const playing = this.current !== null && !this.current.paused && !this.current.ended;
    return playing || Date.now() < this.nextAllowedAt;
  }

  /** Czy w tej chwili gra kwestia puszczona przez Web Audio. */
  private webAudioPlaying = false;

  private play(key: StringKey, text: string): void {
    // Najpierw Web Audio: jedna droga wyjścia dla wszystkich dźwięków w grze.
    if (this.output?.voiceReady) {
      this.stopElement();
      this.webAudioPlaying = true;
      void this.output.playVoice(key, this.sourceFor(key), this.handleEnded).then((played) => {
        if (played) return;
        this.webAudioPlaying = false;
        this.playElement(key, text);
      });
      return;
    }

    this.playElement(key, text);
  }

  /** Rozwiązanie zapasowe: zwykły element `<audio>`. */
  private playElement(key: StringKey, text: string): void {
    let audio = this.cache.get(key);
    if (!audio) {
      audio = new Audio(this.sourceFor(key));
      audio.preload = 'auto';
      this.cache.set(key, audio);
    }

    if (this.current && this.current !== audio && !this.current.paused) {
      this.current.pause();
      this.current.currentTime = 0;
    }

    this.current = audio;
    audio.currentTime = 0;
    audio.onended = this.handleEnded;
    void audio.play().catch(() => {
      // Odtwarzanie może odmówić, zanim padnie pierwsze kliknięcie w stronę.
      // Nie blokujemy wtedy kolejki — następna kwestia spróbuje od nowa.
      this.nextAllowedAt = 0;
      this.fallback.speak(key, text, 'interrupt');
    });
  }

  private readonly handleEnded = (): void => {
    this.webAudioPlaying = false;
    this.nextAllowedAt = Date.now() + GAP_AFTER_LINE_MS;

    // Kwestie, które zestarzały się w kolejce, wypadają bez odtwarzania.
    const now = Date.now();
    while (
      this.pending.length > 0 &&
      now - this.pending[0]!.at > VoicePackNarrator.PENDING_STALE_MS
    ) {
      this.pending.shift();
    }

    const next = this.pending.shift();
    if (!next) return;

    window.setTimeout(() => {
      // Jeśli w międzyczasie coś ważniejszego przerwało ciszę, odpuszczamy.
      if (this.webAudioPlaying) return;
      if (this.current && !this.current.paused && !this.current.ended) return;
      this.play(next.key, next.text);
    }, GAP_AFTER_LINE_MS);
  };

  override setEnabled(enabled: boolean): void {
    super.setEnabled(enabled);
    this.fallback.setEnabled(enabled);
  }

  stop(): void {
    this.pending.length = 0;
    this.nextAllowedAt = 0;
    this.output?.stopVoice();
    this.stopElement();
    this.fallback.stop();
  }

  private stopElement(): void {
    if (!this.current) return;
    this.current.pause();
    this.current.currentTime = 0;
  }
}

/**
 * Cisza — używana jako zapas dla brakującego nagrania i gdy głos jest wyłączony.
 */
export class SilentNarrator implements Narrator {
  readonly available = false;
  hasRecording(): boolean {
    return false;
  }
  speak(): void {
    /* celowo pusta */
  }
  stop(): void {
    /* celowo pusta */
  }
  setEnabled(): void {
    /* celowo pusta */
  }
}
