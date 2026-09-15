import type { DirtKind } from '../domain/types';

/**
 * Jedyne miejsce z parametrami rozgrywki.
 *
 * Zasada: żadna wartość liczbowa wpływająca na balans nie może być zapisana
 * na sztywno w kodzie logiki. Dzięki temu stomatolog albo metodyk może zmienić
 * trudność bez czytania implementacji, a w przyszłości da się wczytać ten obiekt
 * z pliku JSON lub z panelu rodzica.
 */

export interface DirtProfile {
  /** Ile plam na sekundę pojawia się na jednym zębie (0 = tylko przez przemianę). */
  readonly spawnRatePerTooth: number;
  /** Jak łatwo schodzi pod szczoteczką: 1 = od razu, 0 = nie schodzi wcale. */
  readonly erasability: number;
  /**
   * Mnożnik skuteczności przy szczotkowaniu BEZ pasty.
   *
   * Odwzorowuje rzeczywistość: resztki jedzenia zetrze samo włosie, ale płytka
   * nazębna wymaga środków ściernych i fluoru, a kamienia bez pasty nie ruszymy
   * w ogóle. To jest mechaniczne uzasadnienie, dlaczego pasta jest obowiązkowa.
   */
  readonly pastelessFactor: number;
  /** Waga w liczeniu ogólnego zabrudzenia — kamień boli w ocenie bardziej niż okruszek. */
  readonly severity: number;
  /** Promień pojedynczej plamy w przestrzeni projektowej. */
  readonly blobRadius: readonly [min: number, max: number];
  /** Krycie pojedynczej plamy. */
  readonly blobAlpha: number;
  readonly color: string;
}

export interface DifficultyProfile {
  readonly id: 'easy' | 'normal' | 'challenge';
  readonly labelKey: string;
  /** Globalny mnożnik tempa brudzenia. */
  readonly soilRateMultiplier: number;
  /** Mnożnik siły czyszczenia. */
  readonly brushPowerMultiplier: number;
  /** Ile sekund zalegającej płytki zamienia się w kamień. */
  readonly tartarFormationSeconds: number;
}

export const GAME_CONFIG = {
  /** Zalecany przez stomatologów czas mycia zębów. */
  sessionSeconds: 120,

  /**
   * Rytuał mycia — kolejne etapy i ich długości.
   *
   * Podział na cztery ćwiartki po 30 sekund to standardowe zalecenie
   * stomatologiczne. Wewnątrz ćwiartki dzielimy czas na dwie powierzchnie,
   * z przewagą dla zewnętrznej, bo od niej dziecko zaczyna naturalnie.
   */
  steps: {
    /**
     * Górna granica czasu na ćwiartkę.
     *
     * Wcześniej to był sztywny takt: co 30 sekund gra przeskakiwała dalej,
     * niezależnie od tego, czy zęby były czyste. Dziecko musiało się śpieszyć,
     * a wolniejsze nie miało szans domyć ćwiartki. Teraz ćwiartka kończy się,
     * gdy jest CZYSTA (patrz `quadrantCleanThreshold`), a ta liczba tylko
     * pilnuje, żeby runda nie stanęła, gdy dziecko odejdzie od ekranu.
     */
    secondsPerQuadrant: 42,
    /**
     * Poniżej tego zabrudzenia ćwiartka (na oglądanej stronie) uchodzi za umytą.
     *
     * Wartość dobrana z pomiaru, nie z wyczucia (`node scripts/diag-tempo.mjs`):
     * przy spokojnym, systematycznym szorowaniu jednej strony ćwiartki
     * zabrudzenie spada poniżej 0,10 po 13 sekundach, poniżej 0,08 po ok. 17,
     * poniżej 0,05 dopiero po 26.
     *
     * Sam próg nie decyduje już o tempie — od tego jest `minSecondsPerSurface`,
     * który i tak nie pozwoli obrócić buzi wcześniej niż po 14 sekundach.
     * Próg odpowiada wyłącznie za stronę wewnętrzną, która startuje brudniejsza:
     * przy 0,08 schodziło jej ponad 25 sekund i ćwiartka rozciągała się do
     * pięćdziesięciu, przez co całe mycie trwało ponad trzy minuty.
     */
    quadrantCleanThreshold: 0.1,
    /**
     * Minimalny czas na jednej stronie, zanim gra sama przełączy widok.
     *
     * Nawet gdy dziecko wyczyści stronę błyskawicznie, obrót buzi nie może
     * nastąpić od razu: przy przeskokach co kilka sekund dziecko nie nadąża
     * zauważyć, na co właśnie patrzy, i cały etap zlewa się w migotanie.
     */
    minSecondsPerSurface: 14,
    /**
     * Minimalny czas na ćwiartkę.
     *
     * Stomatolodzy zalecają dwie minuty szczotkowania podzielone na cztery
     * ćwiartki — trzydzieści sekund na każdą. To jest treść, której gra uczy,
     * więc nie może pozwolić skończyć wcześniej tylko dlatego, że maska
     * pikseli zgłosiła czystość. Górna granica (`secondsPerQuadrant`) chroni
     * z drugiej strony: dziecko, które nie daje rady, też pójdzie dalej.
     */
    minSecondsPerQuadrant: 30,
    surfaceShare: { outer: 0.55, inner: 0.45 },
    /**
     * Górne granice czasu etapów końcowych.
     *
     * Każdy etap kończy się sam: albo po wykonaniu czynności, albo po upływie
     * tego czasu. Rytuał ma płynąć tak samo jak zmiany ćwiartek przy myciu —
     * dziecko w wieku 3–6 lat nie szuka przycisku "Dalej", a czekanie na
     * kliknięcie zatrzymywało grę w miejscu, w którym nic się już nie działo.
     */
    discloseSeconds: 20,

    /**
     * LIMITY, NIE HARMONOGRAM.
     *
     * Etapy kończą się teraz po WYKONANIU ZADANIA — ćwiartka po wyczyszczeniu
     * zębów, nitkowanie po przeczyszczeniu wszystkich szczelin, język po
     * usunięciu wszystkich stworków. Liczby poniżej są wyłącznie bezpiecznikiem
     * na wypadek, gdyby dziecko przestało grać: bez nich runda potrafiłaby
     * trwać w nieskończoność. Dlatego są hojne — mają nie odbierać czasu
     * dziecku, które pracuje wolno, ale dokładnie.
     */
    flossMaxSeconds: 75,
    tongueMaxSeconds: 40,
    /** Płukanie też musi mieć koniec — inaczej dziecko, które nie chwyci szklanki, utknie. */
    rinseMaxSeconds: 20,
    /**
     * Cisza po wypłukaniu, zanim padnie kolejne słowo.
     *
     * Woda milknie, dymek gaśnie i przez chwilę nic się nie dzieje. To nie jest
     * przerwa techniczna, tylko oddech: po dwóch i pół minutach nieprzerwanej
     * pracy i mówienia dziecko potrzebuje momentu, w którym rytuał się domyka,
     * zanim ruszy podsumowanie.
     */
    rinseSettleSeconds: 2.5,
    /**
     * Ile czasu dostaje potwierdzenie ukończenia etapu, zanim wejdzie następny.
     *
     * Bez tej przerwy „Gotowe! Między ząbkami czyściutko" i „Na języku też
     * mieszkają bakterie" padały w tej samej milisekundzie. Jedno z nich
     * musiało przegrać — i przegrywała instrukcja, czyli zdanie, bez którego
     * dziecko nie wie, co ma teraz robić. Pochwała dostaje więc swoje dwie
     * i pół sekundy, a dopiero potem zmienia się etap.
     */
    stageHandoffSeconds: 2.5,
    /** Po tylu sekundach bezczynności Julia powtarza instrukcję. */
    idleReminderSeconds: 7,
  },

  /** Rozdzielczość maski zabrudzeń względem przestrzeni projektowej. */
  dirtMaskScale: 0.5,

  /** Częstotliwość odczytu pokrycia zabrudzeniem (Hz). Kompromis jakość/wydajność. */
  coverageSampleHz: 5,
  /** Co który piksel maski próbkujemy przy liczeniu pokrycia. */
  coverageSampleStride: 2,

  brush: {
    /** Promień działania włosia w przestrzeni projektowej. */
    radius: 34,
    /**
     * Ilość osadu zdejmowana przez pojedynczy odcisk włosia.
     *
     * Model odwzorowuje fizykę szczotkowania: usunięcie osadu zależy od
     * PRZEBYTEJ DROGI, nie od czasu przyciśnięcia. Trzymanie szczoteczki
     * w miejscu prawie nic nie daje — dokładnie jak przy prawdziwym myciu.
     */
    perStampAlpha: 0.17,
    /** Co ile pikseli przestrzeni projektowej odbija się włosie wzdłuż ruchu. */
    maxStampSpacing: 6,
    /** Górny limit stempli na klatkę — ochrona przed skokiem wskaźnika. */
    maxStampsPerSegment: 64,
    /** Skuteczność przy braku ruchu. Celowo znikoma, ale niezerowa. */
    idleEfficiency: 0.015,
    /** Prędkość (px/s) uznawana za "energiczne szorowanie" — steruje dźwiękiem i efektami. */
    referenceSpeed: 520,
    /** Wygładzanie ruchu szczoteczki (półokres w sekundach). */
    followHalfLife: 0.035,
    /**
     * Przesunięcie główki szczoteczki względem punktu dotyku (tylko palec/rysik).
     * Bez tego dziecko zasłania palcem dokładnie to miejsce, które ma wyczyścić.
     */
    touchOffsetY: -52,
  },

  /**
   * Pasta do zębów.
   *
   * Nie jest ozdobą: bez pasty płytka schodzi w niewielkim stopniu, a kamień
   * wcale (patrz `pastelessFactor`). Dziecko musi więc nauczyć się kolejności
   * "najpierw pasta, potem mycie", a gdy pasta się zużyje — nałożyć ponownie.
   */
  paste: {
    /**
     * Zużycie ładunku na jeden piksel przebytej drogi włosia.
     *
     * W realnym myciu pastę nakłada się raz, wyjątkowo dwa razy. Gra dokłada
     * trzecie nałożenie, żeby czynność w ogóle się utrwaliła — ale nie więcej,
     * bo bieganie do tubki co kilkanaście sekund rozbija rytm szczotkowania.
     */
    consumptionPerPixel: 0.00002,
    /**
     * Górna granica zużycia na sekundę kontaktu — twardy limit liczby nałożeń.
     *
     * Samo przeliczanie drogi na zużycie premiuje szarpany ruch: dziecko
     * wywijające szczoteczką po ekranie zużywało pastę kilka razy szybciej niż
     * to, co robi w łazience. Limit sprawia, że jeden ładunek starcza zawsze na
     * co najmniej 50 sekund pracy, czyli na całą rundę wystarczają trzy tubki.
     */
    maxConsumptionPerSecond: 0.02,
    /** Tempo nakładania po przyłożeniu szczoteczki do tubki (ładunek/s). */
    loadRatePerSecond: 1.5,
    /** Poniżej tego ładunku szczoteczka działa jak sucha. */
    minimumUsableCharge: 0.02,
    /** Poniżej tego progu Julia przypomina o dołożeniu pasty. */
    lowChargeWarning: 0.12,
    /** Tubka w przestrzeni projektowej; wylot znajduje się na górnej krawędzi. */
    tube: {
      x: 1004,
      y: 498,
      width: 114,
      height: 178,
      nozzleRadius: 54,
    },
  },

  /**
   * Piana. Powstaje tam, gdzie włosie z pastą pracuje na powierzchni zęba,
   * i powoli opada. Pełni dwie funkcje: nagradza wizualnie prawidłowe ruchy
   * i buduje potrzebę wypłukania ust na koniec.
   */
  foam: {
    /** Przyrost krycia piany na jeden odcisk włosia. */
    buildPerStamp: 0.1,
    /** Naturalne opadanie piany w trakcie mycia (ułamek krycia na sekundę). */
    decayPerSecond: 0.1,
    /** Przyspieszone znikanie w trakcie płukania. */
    rinseDecayPerSecond: 1.6,
    /** Promień plamy piany w przestrzeni projektowej. */
    blobRadius: [10, 20] as const,
    /** Ile bąbelków może istnieć jednocześnie — twardy limit kosztu renderu. */
    maxBubbles: 90,
  },

  /**
   * Szczotkowanie języka.
   *
   * Osad z języka schodził po sekundzie ruchu — etap kończył się, zanim dziecko
   * zdążyło zrozumieć, że w ogóle się zaczął. Przy tych wartościach porządne
   * wyszczotkowanie zajmuje 8–10 sekund, czyli tyle, ile w rzeczywistości, i
   * mieści się z zapasem w `tongueMaxSeconds`.
   */
  tongue: {
    /**
     * Ile osadu schodzi z jednego piksela przebytej drogi.
     *
     * Dobrane tak, żeby przy sensownym szorowaniu to nie droga decydowała o
     * czasie, tylko limit poniżej — inaczej dziecko wodzące szczoteczką wolno
     * czyściłoby język w nieskończoność.
     */
    cleanPerPixel: 0.0009,
    /**
     * Górna granica na sekundę — to ona wyznacza realny czas etapu.
     *
     * Startowy osad to 0,6–0,85, więc porządne wyszczotkowanie zajmuje ok. 7–9
     * sekund kontaktu z językiem. Mieści się z zapasem w `tongueMaxSeconds`.
     */
    maxCleanPerSecond: 0.09,

    /**
     * Bakterie jako policzalne stworki do wyszczotkowania.
     *
     * Sam nalot był jedną liczbą i półprzezroczystą plamą: dziecko nie
     * widziało, ile zostało ani gdzie szorować. Stworki zamieniają język w
     * zadanie z widocznym postępem. Liczba dobrana tak, żeby zajęły kilkanaście
     * sekund — przy pięciu etap kończy się, zanim dziecko zrozumie zasadę,
     * przy dwudziestu robi się z tego praca.
     */
    critters: {
      count: 11,
      /** Promień stworka w przestrzeni projektowej. */
      radius: 17,
      /** Ile „zdrowia" (0..1) ubywa na sekundę szczotkowania stworka. */
      removalPerSecond: 1.7,
    },
  },

  /**
   * Płukanie — obowiązkowy ostatni etap.
   *
   * Woda zabiera pianę i luźne resztki jedzenia, ale NIE rusza płytki
   * ani kamienia. To celowe: dziecko ma zobaczyć, że płukanie nie zastępuje
   * szczotkowania.
   */
  rinse: {
    /**
     * Ile sekund lania wody kończy etap.
     *
     * Cztery sekundy mijały, zanim dziecko zdążyło zauważyć, że coś się dzieje.
     * Płukanie jest osobną czynnością higieniczną, więc ma trwać na tyle długo,
     * żeby dało się ją zapamiętać — i żeby było widać opróżniającą się szklankę.
     */
    requiredSeconds: 4,
    /**
     * Ile zawartości szklanki ubywa na sekundę lania.
     *
     * WAŻNE: `requiredSeconds * glassDrainPerSecond` musi być mniejsze od 1.
     * Przy poprzednich wartościach (4 s x 0,3) szklanka pustoszała po 3,3 s, a
     * pusta przestaje lać — etapu nie dało się dokończyć w ogóle. Teraz po
     * pełnym płukaniu zostaje w szklance ok. 10%, czyli widać, że prawie pusta.
     */
    glassDrainPerSecond: 0.22,
    /** Ułamek warstwy resztek jedzenia zmywany w ciągu sekundy płukania. */
    foodWashPerSecond: 0.5,
    /** Szklanka w przestrzeni projektowej. */
    glass: {
      x: 1142,
      y: 508,
      width: 106,
      height: 166,
    },
    /** Promień strefy, w której szklanka uznaje się za przyłożoną do ust. */
    pourRadius: 210,
  },

  soil: {
    /** Próg pokrycia płytką, powyżej którego zaczyna się liczyć czas zalegania. */
    plaqueThresholdForTartar: 0.3,
    /**
     * Poniżej tej wartości ząb uznajemy za umyty.
     *
     * Podniesione z 0,07: przy rozmytych krawędziach maski na styku zęba i
     * dziąsła zawsze zostaje cienki welon, przez który ząb wyszorowany do
     * czysta nie zaliczał się jako umyty.
     */
    cleanThreshold: 0.1,
    /**
     * Ile sekund świeżo doczyszczony ząb jest wolny od nowego osadu.
     *
     * Bez tej przerwy brud pojawiał się natychmiast tam, gdzie dziecko właśnie
     * skończyło szorować — wysiłek wyglądał na zmarnowany. Osad ma wracać,
     * ale na tyle późno, żeby powrót czytało się jako "wróć tu jeszcze raz",
     * a nie jako karę za dobrą robotę.
     *
     * Wydłużone z 45 s: ćwiartka umyta na początku rundy zaczynała zarastać,
     * zanim dziecko dojechało do czwartej, przez co komplet czystych zębów był
     * nieosiągalny nawet przy bezbłędnym myciu. Teraz ochrona obejmuje niemal
     * całą fazę szczotkowania (120 s), a osad wraca dopiero na etapie
     * sprawdzania — czyli dokładnie wtedy, gdy ma czegoś nauczyć.
     */
    cleanProtectionSeconds: 95,
    /**
     * Po zakończeniu ochrony osad NIE wraca od razu z pełną siłą — narasta
     * przez tyle sekund od zera do normalnego tempa. Powrót brudu ma być
     * łagodnym przypomnieniem, a nie cofnięciem postępu.
     */
    regrowthRampSeconds: 60,
    /** Opóźnienie startu brudzenia po rozpoczęciu rundy (s) — dziecko zdąży się rozejrzeć. */
    warmupSeconds: 1.5,
  },

  hint: {
    /** Minimalne zabrudzenie, żeby Julia w ogóle wskazała ząb. */
    minSoilToPoint: 0.18,
    /** Co ile sekund Julia może zmienić cel wskazania (bez migotania). */
    retargetSeconds: 2.2,
    /**
     * Po ilu sekundach szorowania dziąseł pojawia się upomnienie.
     *
     * Przy 1,6 s dziecko trzymające szczoteczkę przy linii dziąseł — czyli
     * robiące dokładnie to, o co prosimy — dostawało sygnał kilkanaście razy
     * w ciągu jednej ćwiartki. Dźwięk powtarzany tak często przestaje znaczyć
     * "uważaj" i zaczyna znaczyć "coś się zepsuło".
     */
    gumScrubWarningSeconds: 3.5,
  },

  scoring: {
    /**
     * Progi oceny dla drugiej i trzeciej gwiazdki.
     *
     * Pierwsza gwiazdka nie ma progu — należy się za przejście całego rytuału
     * do końca. Zero czyta się jako „nie udało ci się" i zniechęca skuteczniej
     * niż jakakolwiek podpowiedź.
     *
     * Progi obniżone: poprzednie 0,9 na trzy gwiazdki wymagało jednoczesnego
     * maksimum z czystości, techniki, nitkowania i języka. Dziecko myjące
     * sprawnie i uważnie kończyło z dwiema gwiazdkami i bez pojęcia, czego
     * jeszcze od niego chciano.
     */
    starThresholds: { two: 0.68, three: 0.85 } as const,
    /**
     * Czystość, od której pokazujemy 100%.
     *
     * Patrz `src/domain/scoring.ts` — surowa wartość praktycznie nie dobija do
     * jedynki, więc bez tego progu setka byłaby nieosiągalna niezależnie od
     * tego, jak dobrze dziecko umyje zęby.
     */
    perfectCleanliness: 0.94,
  },
} as const;

export const DIRT_PROFILES: Readonly<Record<DirtKind, DirtProfile>> = {
  food: {
    // Tempo dobrane tak, żeby w ciągu 2-minutowej sesji zaniedbany ząb
    // wyraźnie się zabrudził, ale wyczyszczony nie zdążył zniweczyć pracy
    // dziecka. To najczulszy parametr balansu w całej grze.
    spawnRatePerTooth: 0.05,
    erasability: 1,
    pastelessFactor: 0.7,
    severity: 0.5,
    blobRadius: [7, 13],
    blobAlpha: 0.62,
    color: '#d8a13c',
  },
  plaque: {
    spawnRatePerTooth: 0.018,
    erasability: 0.42,
    pastelessFactor: 0.22,
    severity: 1,
    blobRadius: [9, 16],
    blobAlpha: 0.55,
    color: '#c9d18a',
  },
  tartar: {
    // Kamień nigdy nie pojawia się sam — wyłącznie z płytki, która zalegała zbyt długo.
    spawnRatePerTooth: 0,
    erasability: 0.12,
    // Bez pasty kamienia nie da się usunąć w ogóle.
    pastelessFactor: 0,
    severity: 1.6,
    blobRadius: [8, 13],
    blobAlpha: 0.78,
    color: '#9c7b52',
  },
};

export const DIFFICULTY_PROFILES: Readonly<Record<DifficultyProfile['id'], DifficultyProfile>> = {
  easy: {
    id: 'easy',
    labelKey: 'difficulty.easy',
    soilRateMultiplier: 0.6,
    brushPowerMultiplier: 1.35,
    tartarFormationSeconds: 20,
  },
  normal: {
    id: 'normal',
    labelKey: 'difficulty.normal',
    soilRateMultiplier: 1,
    brushPowerMultiplier: 1,
    tartarFormationSeconds: 13,
  },
  challenge: {
    id: 'challenge',
    labelKey: 'difficulty.challenge',
    soilRateMultiplier: 1.5,
    brushPowerMultiplier: 0.85,
    tartarFormationSeconds: 9,
  },
};

export const DEFAULT_DIFFICULTY: DifficultyProfile['id'] = 'normal';
