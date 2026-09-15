/** Wspólny słownik pojęć domenowych. Plik nie zawiera logiki ani zależności. */

export type ArchId = 'upper' | 'lower';

/**
 * Powierzchnie zęba, które trzeba wyczyścić.
 *
 * Dzieci (i dorośli) myją głównie stronę zewnętrzną, dlatego gra osobno nazywa
 * i wymusza stronę od języka — tę pomijaną najczęściej.
 *
 * Powierzchnia żująca ("od góry") została świadomie usunięta. Przy widoku
 * z przodu nie dawała się pokazać przekonująco: geometria uzębienia jest
 * wspólna dla wszystkich powierzchni, więc "spojrzenie z góry" różniło się
 * wyłącznie malowaniem guzków i wprowadzało dziecko w błąd. Wróci wtedy, gdy
 * powstanie osobny, prawdziwy widok okluzyjny — dopisanie wartości do tej
 * listy i stylu w `MouthRenderer` wystarczy.
 */
export type ToothSurface = 'outer' | 'inner';

export const TOOTH_SURFACES: readonly ToothSurface[] = ['outer', 'inner'] as const;

/** Ćwiartki jamy ustnej — podstawa reguły "30 sekund na ćwiartkę". */
export type QuadrantId = 'upper-left' | 'upper-right' | 'lower-left' | 'lower-right';

export const QUADRANT_ORDER: readonly QuadrantId[] = [
  'upper-right',
  'upper-left',
  'lower-left',
  'lower-right',
] as const;

/** Rozpoznane sposoby prowadzenia szczoteczki. */
export type BrushTechnique = 'circular' | 'sweeping' | 'scrubbing' | 'idle';

export type ToothKind = 'incisor' | 'lateral' | 'canine' | 'molar';

/**
 * Rodzaje zabrudzeń. Kolejność ma znaczenie — odpowiada kolejności rysowania
 * (od najbardziej "świeżego" do najtrwalszego, kamień na wierzchu).
 */
export type DirtKind = 'food' | 'plaque' | 'tartar';

export const DIRT_KINDS: readonly DirtKind[] = ['food', 'plaque', 'tartar'] as const;

/** Statyczny opis pojedynczego zęba w przestrzeni projektowej (1280x720). */
export interface ToothDefinition {
  readonly id: number;
  readonly arch: ArchId;
  readonly kind: ToothKind;
  /** Nazwa czytelna dla człowieka — używana przez czytniki ekranu i podpowiedzi Julii. */
  readonly name: string;
  /** Lewa krawędź prostokąta opisującego ząb. */
  readonly x: number;
  /** Górna krawędź prostokąta opisującego ząb. */
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Promień zaokrąglenia krawędzi swobodnej (zgryzowej). */
  readonly freeEdgeRadius: number;
  /** Promień zaokrąglenia przy dziąśle. */
  readonly gumEdgeRadius: number;
  /**
   * Mnożnik tempa brudzenia. Trzonowce mają bruzdy i są trudniej dostępne,
   * więc realistycznie brudzą się szybciej niż siekacze.
   */
  readonly soilMultiplier: number;
}

/** Bieżący, zmienny stan zęba wyliczany przez symulację. */
export interface ToothState {
  /** Pokrycie zabrudzeniem 0..1 dla każdego rodzaju. */
  coverage: Record<DirtKind, number>;
  /** Łączne zabrudzenie ważone dotkliwością, 0..1. */
  soilLevel: number;
  /** Czas (s), przez jaki płytka zalega ponad progiem — źródło powstawania kamienia. */
  plaquePersistence: number;
  /** Czy ząb został w tej sesji doprowadzony do czystości. */
  cleanedThisSession: boolean;
}

/** Podsumowanie rundy przekazywane na ekran wyniku. */
export interface SessionResult {
  readonly durationSeconds: number;
  /** Średnia czystość w trakcie całej rundy, 0..1. */
  readonly averageCleanliness: number;
  /** Czystość w momencie zakończenia, 0..1. */
  readonly finalCleanliness: number;
  readonly teethCleaned: number;
  readonly teethTotal: number;
  /** Pozostały kamień nazębny — sygnał, że coś było zaniedbane zbyt długo. */
  readonly tartarRemaining: number;
  /** Udział prawidłowej techniki (kółka i wymiatanie) w całym szczotkowaniu, 0..1. */
  readonly techniqueQuality: number;
  /** Czy dziecko przeszło wszystkie etapy rytuału. */
  readonly completedSteps: readonly string[];
  readonly stars: 0 | 1 | 2 | 3;
  /** Identyfikator naklejki przyznanej za tę rundę (jeśli była). */
  readonly stickerId: string | null;
}
