import { clamp01 } from '../core/math';

/**
 * Warstwa dźwiękowa: syntezowana w Web Audio, ale nastawiona na MIĘKKIE brzmienie.
 *
 * DLACZEGO TO ZOSTAŁO PRZEPISANE
 * ------------------------------
 * Pierwsza wersja używała surowych oscylatorów (piła, prostokąt) i wąskiego
 * szumu pasmowego. Brzmiało to jak sygnalizacja sprzętu, nie jak bajka —
 * ostro, blaszanie i męcząco po kilkunastu sekundach. Dla dziecka, które ma
 * z grą spędzić dwie minuty dziennie, to jest wada krytyczna, nie kosmetyczna.
 *
 * ZASADY OBECNEJ WERSJI
 * ---------------------
 *  1. Tylko sinus i trójkąt. Żadnej piły ani prostokąta — to one dają
 *     "elektroniczny" charakter.
 *  2. Wspólny filtr dolnoprzepustowy na wyjściu zbiera ostre składowe,
 *     które i tak nie niosą informacji.
 *  3. Długie, wykładnicze wybrzmienia zamiast krótkich pyknięć.
 *  4. Delikatny pogłos (dwa opóźnienia) — dźwięki przestają brzmieć "sucho".
 *  5. Szum szczotkowania jest dolnoprzepustowy i cichy: ma sugerować
 *     szczotkowanie, a nie syczeć.
 *
 * UWAGA NA POLITYKĘ AUTOODTWARZANIA: kontekst audio wolno utworzyć dopiero
 * w reakcji na gest użytkownika. Stąd leniwa inicjalizacja w `unlock()`.
 */

/** Głośność wyjściowa. Celowo niska — gra ma być tłem, nie atrakcją. */
const MASTER_GAIN = 0.3;

/** Górna granica pasma. Powyżej zostaje głównie ostrość. */
const MASTER_LOWPASS_HZ = 2200;

/**
 * Głośność głosu Julii.
 *
 * Wyraźnie wyżej niż efekty: instrukcja jest ważniejsza od ozdobnika, a na
 * telefonie trzymanym w wyciągniętej ręce różnica decyduje o tym, czy dziecko
 * w ogóle usłyszy, co ma robić.
 */
const VOICE_GAIN = 0.9;

export class AudioService {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private reverbSend: GainNode | null = null;

  /**
   * Osobna szyna dla głosu Julii.
   *
   * DLACZEGO GŁOS NIE IDZIE PRZEZ GŁÓWNĄ SZYNĘ
   * Efekty przechodzą przez filtr dolnoprzepustowy 2200 Hz, który odcina
   * ostrość dzwonków. Mowie ten sam filtr odbiera zrozumiałość — spółgłoski
   * syczące leżą wyżej. Głos ma więc własną drogę do wyjścia: kompresor tak,
   * filtr nie.
   */
  private voiceGain: GainNode | null = null;

  private readonly voiceBuffers = new Map<string, AudioBuffer>();

  private currentVoice: AudioBufferSourceNode | null = null;

  /**
   * Numer bieżącego żądania odtworzenia kwestii.
   *
   * Dekodowanie nagrania trwa — na komputerze ułamek milisekundy, na telefonie
   * zauważalnie dłużej. Bez tego licznika kwestia, która zaczęła się dekodować
   * wcześniej, po powrocie z dekodera zabijała kwestię nowszą, wypowiadaną już
   * na głos. Na komputerze niewidoczne, na telefonie znikał cały komunikat
   * („na języku też mieszkają bakterie" przepadało pod potwierdzeniem
   * nitkowania). Numer rośnie przy każdym żądaniu; nagranie, które wróci
   * z dekodera jako nieaktualne, po prostu nie zagra.
   */
  private voiceRequest = 0;

  private brushGain: GainNode | null = null;
  private brushFilter: BiquadFilterNode | null = null;
  private waterGain: GainNode | null = null;
  private readonly loops: AudioBufferSourceNode[] = [];

  private enabled = true;

  /** Tworzy kontekst audio. Wywoływać wyłącznie z procedury obsługi gestu. */
  unlock(): void {
    if (this.context) {
      void this.context.resume();
      return;
    }

    try {
      const Ctor =
        window.AudioContext ??
        (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;

      const ctx = new Ctor();
      this.context = ctx;

      // Łagodzenie: filtr dolnoprzepustowy + kompresor o miękkim kolanie.
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = MASTER_LOWPASS_HZ;
      lowpass.Q.value = 0.7;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -20;
      compressor.knee.value = 26;
      compressor.ratio.value = 3;
      compressor.attack.value = 0.02;
      compressor.release.value = 0.3;

      const master = ctx.createGain();
      master.gain.value = this.enabled ? MASTER_GAIN : 0;

      master.connect(lowpass).connect(compressor).connect(ctx.destination);
      this.master = master;

      // Głos: własne wzmocnienie, wpięte za filtr efektów, ale przed kompresor.
      const voice = ctx.createGain();
      voice.gain.value = this.enabled ? VOICE_GAIN : 0;
      voice.connect(compressor);
      this.voiceGain = voice;

      this.setupReverb(ctx, master);
      this.setupBrushLoop(ctx, master);
      this.setupWaterLoop(ctx, master);
    } catch {
      // Brak audio nie może zatrzymać gry.
      this.context = null;
    }
  }

  /**
   * Czy warstwa Web Audio jest gotowa do odtwarzania głosu.
   *
   * Dopóki nie ma kontekstu (przed pierwszym dotknięciem ekranu), lektor
   * korzysta ze zwykłego elementu `<audio>`.
   */
  get voiceReady(): boolean {
    return this.context !== null && this.voiceGain !== null;
  }

  /**
   * Odtwarza nagranie kwestii przez Web Audio.
   *
   * DLACZEGO NIE `new Audio()` NA TELEFONIE
   * Element `<audio>` na telefonie ma własne, osobne od Web Audio reguły:
   * bywa wyciszany przełącznikiem dzwonka, część przeglądarek pozwala grać
   * tylko jednemu elementowi naraz, a odblokowanie gestem dotyczy każdego
   * elementu z osobna. Efekt: na komputerze słychać wszystko, na telefonie
   * połowę. Kontekst Web Audio jest odblokowany raz, przy pierwszym dotknięciu,
   * i od tego momentu gra wszystko tą samą drogą.
   *
   * @returns false, gdy nie udało się odtworzyć — wtedy wywołujący ma sięgnąć
   *          po rozwiązanie zapasowe.
   */
  async playVoice(key: string, source: string, onEnded: () => void): Promise<boolean> {
    const ctx = this.context;
    if (!ctx || !this.voiceGain) return false;

    const request = ++this.voiceRequest;

    try {
      let buffer = this.voiceBuffers.get(key);
      if (!buffer) {
        const response = await fetch(source);
        buffer = await ctx.decodeAudioData(await response.arrayBuffer());
        this.voiceBuffers.set(key, buffer);
      }

      // W czasie dekodowania mogła paść kwestia ważniejsza. Nie wchodzimy jej
      // w słowo — zgłaszamy sukces, żeby wywołujący nie sięgał po zapasowy
      // element <audio> i nie odtworzył tego samego dwa razy.
      if (request !== this.voiceRequest) {
        onEnded();
        return true;
      }

      this.stopVoice();

      const node = ctx.createBufferSource();
      node.buffer = buffer;
      node.connect(this.voiceGain);
      node.onended = () => {
        if (this.currentVoice === node) this.currentVoice = null;
        onEnded();
      };
      node.start();
      this.currentVoice = node;
      return true;
    } catch {
      return false;
    }
  }

  /** Przerywa bieżącą kwestię. Cisza natychmiast, bez czekania na koniec pliku. */
  stopVoice(): void {
    // Unieważnia też kwestie będące w trakcie dekodowania.
    this.voiceRequest += 1;
    if (!this.currentVoice) return;
    const node = this.currentVoice;
    this.currentVoice = null;
    node.onended = null;
    try {
      node.stop();
    } catch {
      /* mogło już samo dobiec końca */
    }
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.voiceGain && this.context) {
      this.voiceGain.gain.setTargetAtTime(
        enabled ? VOICE_GAIN : 0,
        this.context.currentTime,
        0.05,
      );
    }
    if (this.master && this.context) {
      this.master.gain.setTargetAtTime(
        enabled ? MASTER_GAIN : 0,
        this.context.currentTime,
        0.08,
      );
    }
  }

  /** Natężenie szczotkowania 0..1 — wywoływane co klatkę, musi być tanie. */
  setBrushIntensity(intensity: number, withPaste: boolean): void {
    if (!this.context || !this.brushGain || !this.brushFilter) return;
    const now = this.context.currentTime;
    // Bardzo cicho i z krótką stałą czasową: dzięki temu szum PULSUJE razem
    // z ruchami dziecka zamiast ciągnąć się jako jednostajny syk.
    this.brushGain.gain.setTargetAtTime(clamp01(intensity) * 0.05, now, 0.045);
    // Z pastą dźwięk jest bardziej "mokry", czyli ciemniejszy.
    this.brushFilter.frequency.setTargetAtTime(withPaste ? 620 : 900, now, 0.15);
  }

  setWaterFlow(active: boolean): void {
    if (!this.context || !this.waterGain) return;
    this.waterGain.gain.setTargetAtTime(active ? 0.1 : 0, this.context.currentTime, 0.14);
  }

  /**
   * Ciepłe „pyk" — przyciski i przejścia POZA etapami szorowania.
   *
   * Przy paście, myciu, sprawdzaniu farbką i języku gra milczy: patrz
   * `GameApp.quietPhase`.
   */
  playPop(): void {
    this.playBell(392, 0.5, 0.05);
    this.playBell(523.25, 0.55, 0.03, 0.06);
  }

  /**
   * Nitkowanie — krótkie „ffit" przeciąganej nitki.
   *
   * Wcześniej międzyzębie kwitował ten sam dzwoneczek co wyczyszczony ząb,
   * tylko wyżej — nie dało się odróżnić, co się właśnie udało. Nagrody
   * dźwiękowej za ząb już nie ma (mycie jest ciche), ale barwa nitki i tak
   * musi mówić sama za siebie: to osobna czynność, której dziecko się uczy.
   *
   * Nitka nie dzwoni: to szum przepuszczony przez wąski filtr, którego
   * częstotliwość szybko rośnie. Ucho czyta taki dźwięk jako „coś przejechało
   * przez szczelinę", więc niesie znaczenie samo z siebie.
   */
  playFloss(pitch = 1): void {
    const ctx = this.context;
    if (!ctx || !this.master) return;
    if (!this.allow('floss', 0.25)) return;

    const start = ctx.currentTime;
    const duration = 0.22;

    const source = ctx.createBufferSource();
    source.buffer = this.createNoiseBuffer(ctx);
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 7;
    filter.frequency.setValueAtTime(900 * pitch, start);
    filter.frequency.exponentialRampToValueAtTime(2600 * pitch, start + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.05, start + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    if (this.reverbSend) gain.connect(this.reverbSend);

    source.start(start);
    source.stop(start + duration + 0.02);
  }

  /**
   * Nagroda za wyczyszczoną szczelinę — nutka o stopień wyżej niż poprzednia.
   *
   * DLACZEGO DRABINKA, A NIE JEDEN DŹWIĘK
   * Nitkowanie jest najnudniejszą częścią rytuału: dziewiętnaście prawie
   * identycznych szczelin, w każdej ten sam ruch, bez widowiskowej zmiany na
   * ekranie. Powtarzany bez końca ten sam sygnał niczego nie obiecuje.
   * Wznosząca się linia melodyczna obiecuje: kolejna szczelina zabrzmi wyżej,
   * więc warto zrobić następną. Ten sam mechanizm, który każe zbierać monety
   * w grach platformowych.
   *
   * Skala pentatoniczna (bez półtonów) sprawia, że żadne dwa stopnie nie
   * zabrzmią fałszywie, nawet gdy dziecko wyczyści szczeliny w losowej
   * kolejności i drabinka poleci w górę nierówno.
   *
   * @param step numer w serii, liczony od zera; po przerwie zaczyna się od nowa
   */
  playFlossReward(step: number): void {
    const ctx = this.context;
    if (!ctx || !this.master) return;

    // Pentatonika durowa w półtonach, ponad dwie oktawy. Powyżej ostatniego
    // stopnia dźwięk zostaje na miejscu — wyżej robi się piskliwie.
    const LADDER = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
    const semitones = LADDER[Math.min(step, LADDER.length - 1)] ?? 0;
    const root = 523.25 * 2 ** (semitones / 12);

    // Dwie nuty: podstawa i kwinta, druga z opóźnieniem — brzmi jak krótkie
    // "ta-dam", a nie jak pojedynczy sygnał.
    this.playMallet(root, 0);
    this.playMallet(root * 1.5, 0.075, 0.6);
  }

  /**
   * „Blup" — stworek z języka znika.
   *
   * Krótkie opadające buknięcie: brzmi jak bąbelek, nie jak sygnał. Etap
   * języka jest poza ciszą obowiązującą przy myciu zębów, bo tutaj dźwięk
   * niesie konkretną informację — właśnie zniknął jeden z policzalnych
   * stworków, zostało o jednego mniej.
   */
  playBlup(): void {
    const ctx = this.context;
    if (!ctx || !this.master) return;

    const start = ctx.currentTime;
    const oscillator = ctx.createOscillator();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(720, start);
    oscillator.frequency.exponentialRampToValueAtTime(240, start + 0.13);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.055, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.17);

    oscillator.connect(gain);
    gain.connect(this.master);
    if (this.reverbSend) gain.connect(this.reverbSend);
    oscillator.start(start);
    oscillator.stop(start + 0.19);
  }

  /** Krótka, ciepła fanfara na koniec rundy — skala pentatoniczna. */
  playFanfare(): void {
    const notes = [523.25, 587.33, 698.46, 783.99, 1046.5];
    notes.forEach((frequency, index) => {
      this.playBell(frequency, 1.3, 0.05, index * 0.15);
    });
  }

  dispose(): void {
    for (const loop of this.loops) {
      try {
        loop.stop();
      } catch {
        /* mogło już zostać zatrzymane */
      }
    }
    this.loops.length = 0;
    void this.context?.close();
    this.context = null;
  }

  // ---------------------------------------------------------------- prywatne

  /**
   * Pojedyncza nutka o barwie marimby: składowe harmoniczne, szybkie
   * wygaszanie, bez metalicznego ogona. Ciepła i krótka — nie zagłuszy
   * kwestii Julii, jeśli akurat mówi.
   */
  private playMallet(frequency: number, delay: number, level = 1): void {
    const ctx = this.context;
    if (!ctx || !this.master) return;

    const start = ctx.currentTime + delay;
    for (const [ratio, gainLevel, decay] of [
      [1, 1, 0.4],
      [2, 0.26, 0.2],
      [3, 0.09, 0.11],
    ] as const) {
      const oscillator = ctx.createOscillator();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(frequency * ratio, start);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.05 * gainLevel * level, start + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + decay);

      oscillator.connect(gain);
      gain.connect(this.master);
      if (this.reverbSend) gain.connect(this.reverbSend);
      oscillator.start(start);
      oscillator.stop(start + decay + 0.02);
    }
  }

  /** Ostatnie odtworzenie danego dźwięku — do ograniczania powtórzeń. */
  private readonly lastPlayedAt = new Map<string, number>();

  /**
   * Czy dany dźwięk może się teraz odezwać.
   *
   * Sygnał powtarzany co półtorej sekundy przestaje być informacją i staje się
   * tłem, które dziecko odbiera jako usterkę. Limit jest tutaj, a nie w miejscu
   * wywołania, bo o barwie i o tym, jak często wolno ją usłyszeć, decyduje ta
   * sama warstwa.
   */
  private allow(name: string, minimumGapSeconds: number): boolean {
    const now = this.context?.currentTime ?? 0;
    const previous = this.lastPlayedAt.get(name) ?? -Infinity;
    if (now - previous < minimumGapSeconds) return false;
    this.lastPlayedAt.set(name, now);
    return true;
  }

  /**
   * Pojedynczy dzwonek w barwie POZYTYWKI.
   *
   * Poprzednia wersja (sinus + oktawa) brzmiała jak sygnał urządzenia, bo
   * czysty ton bez struktury widmowej ucho odbiera jako elektroniczny.
   * Prawdziwe dzwonki i pozytywki mają składowe NIEHARMONICZNE — leżące poza
   * kolejnymi wielokrotnościami częstotliwości podstawowej — i to one dają
   * wrażenie "metalu, w który ktoś uderzył".
   *
   * Druga rzecz, która odróżnia instrument od piszczka: wyższe składowe
   * gasną szybciej niż podstawowa. Stąd osobna obwiednia dla każdej z nich.
   */
  private playBell(frequency: number, duration: number, peak: number, delay = 0): void {
    const ctx = this.context;
    if (!ctx || !this.master) return;

    const start = ctx.currentTime + delay;
    const output = ctx.createGain();
    output.gain.value = 1;
    output.connect(this.master);
    if (this.reverbSend) output.connect(this.reverbSend);

    // Stosunki częstotliwości zbliżone do dzwonka rurowego; ostatnia składowa
    // celowo lekko rozstrojona, żeby dźwięk nie brzmiał sterylnie.
    const partials: Array<[ratio: number, level: number, decay: number]> = [
      [1, 1, 1],
      [2.0, 0.36, 0.55],
      [2.76, 0.2, 0.32],
      [5.41, 0.07, 0.16],
    ];

    for (const [ratio, level, decayScale] of partials) {
      const oscillator = ctx.createOscillator();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(frequency * ratio, start);

      const gain = ctx.createGain();
      const amplitude = Math.max(0.0002, peak * level);
      const life = duration * decayScale;

      // Bardzo krótki atak dla składowych wysokich = słyszalne "uderzenie".
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(amplitude, start + (ratio > 1 ? 0.008 : 0.02));
      gain.gain.exponentialRampToValueAtTime(0.0001, start + life);

      oscillator.connect(gain).connect(output);
      oscillator.start(start);
      oscillator.stop(start + life + 0.05);
    }
  }

  /**
   * Namiastka pogłosu: dwa opóźnienia ze sprzężeniem.
   * Pełny splot z odpowiedzią impulsową byłby lepszy, ale wymagałby pliku —
   * a to zabrałoby grze niezależność od assetów.
   */
  private setupReverb(ctx: AudioContext, master: GainNode): void {
    const send = ctx.createGain();
    send.gain.value = 0.26;

    const delayA = ctx.createDelay(1);
    delayA.delayTime.value = 0.11;
    const delayB = ctx.createDelay(1);
    delayB.delayTime.value = 0.19;

    const feedback = ctx.createGain();
    feedback.gain.value = 0.22;

    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 1800;

    send.connect(delayA).connect(tone).connect(master);
    send.connect(delayB).connect(tone);
    tone.connect(feedback).connect(delayA);

    this.reverbSend = send;
  }

  /** Bufor różowawego szumu — cieplejszy i mniej męczący niż biały. */
  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const channel = buffer.getChannelData(0);

    // Prosty filtr uśredniający zamienia biały szum na łagodniejszy.
    let previous = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      previous = previous * 0.86 + white * 0.14;
      channel[i] = previous * 3.2;
    }
    return buffer;
  }

  private setupBrushLoop(ctx: AudioContext, master: GainNode): void {
    const source = ctx.createBufferSource();
    source.buffer = this.createNoiseBuffer(ctx);
    source.loop = true;

    // Dolnoprzepustowy, nie pasmowy: pasmowy dawał charakterystyczne syczenie.
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.5;

    const gain = ctx.createGain();
    gain.gain.value = 0;

    source.connect(filter).connect(gain).connect(master);
    source.start();

    this.loops.push(source);
    this.brushFilter = filter;
    this.brushGain = gain;
  }

  private setupWaterLoop(ctx: AudioContext, master: GainNode): void {
    const source = ctx.createBufferSource();
    source.buffer = this.createNoiseBuffer(ctx);
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;

    const gain = ctx.createGain();
    gain.gain.value = 0;

    source.connect(filter).connect(gain).connect(master);
    source.start();

    this.loops.push(source);
    this.waterGain = gain;
  }
}
