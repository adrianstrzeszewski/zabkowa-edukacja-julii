/**
 * Wszystkie teksty w jednym miejscu.
 *
 * DWIE ROLE TEGO PLIKU
 * --------------------
 *  1. Napisy w grze.
 *  2. Gotowy skrypt dla lektora — klucz odpowiada nazwie pliku audio
 *     w paczce głosowej (patrz `VoicePackNarrator`).
 *
 * WARIANTY WYPOWIEDZI
 * -------------------
 * Kwestie, które Julia wypowiada wielokrotnie w trakcie jednej rundy, są
 * TABLICAMI. Pojedyncze zdanie powtarzane co kilkanaście sekund brzmi jak
 * automat i dziecko przestaje go słyszeć po trzecim razie. Losujemy wariant,
 * nigdy nie powtarzając dwóch pod rząd.
 *
 * PIERWSZY WARIANT JEST TYM NAGRANYM
 * ----------------------------------
 * Paczka głosowa ma jeden plik na klucz, więc gdy nagranie istnieje, dymek
 * musi pokazać dokładnie to zdanie, które słychać — inaczej dziecko słyszy
 * jedno, a rodzic czyta na ekranie drugie. Do tego służy {@link tRecorded}.
 * Losowanie zostaje dla kwestii bez nagrania.
 */

export type Phrase = string | readonly string[];

export const PL = {
  'game.title': 'Wiewiórka Julia',
  'game.subtitle': 'Myjemy ząbki!',
  'menu.play': 'GRAMY!',
  'menu.hint': 'Dotknij, żeby zacząć',

  'step.paste': 'Nałóż pastę',
  'step.brush': 'Myjemy ząbki',
  'step.floss': 'Nitkujemy',
  'step.tongue': 'Czyścimy język',
  'step.rinse': 'Płuczemy buzię',
  'step.done': 'Gotowe!',

  'surface.outer': 'Od przodu',
  'surface.inner': 'Od środka',

  'hud.clean': 'Czystość',
  'hud.paste': 'Pasta',

  // --- kwestie Julii ------------------------------------------------------
  'julia.welcome': [
    'Cześć! Jestem Julia. Umyjemy razem ząbki?',
    'Dzień dobry! Zaczynamy mycie ząbków?',
  ],
  'julia.needPaste': [
    'Najpierw pasta! Dotknij tubki szczoteczką.',
    'Zacznijmy od pasty. Przyłóż szczoteczkę do tubki.',
    'Bez pasty ani rusz. Weź trochę z tubki!',
  ],
  'julia.pasteReady': [
    'Super! Teraz możemy myć ząbki.',
    'Pasta jest. Ruszamy!',
    'Świetnie! Bierzemy się do pracy.',
  ],
  'julia.pasteEmpty': [
    'Pasta się skończyła. Nabierz nowej z tubki!',
    'Ojej, pasty już nie ma. Wróć na chwilę do tubki.',
    'Potrzebujemy jeszcze trochę pasty.',
  ],
  'julia.noPasteWarning': [
    'Samą szczoteczką nie doczyścisz. Weź pastę!',
    'Bez pasty brud zostanie. Nabierz jej z tubki.',
  ],
  'julia.circles': [
    'Rysuj małe kółeczka, tak jak ja!',
    'Kółeczka, kółeczka — o właśnie tak!',
    'Małe kółka czyszczą najlepiej.',
  ],
  'julia.gums': [
    'Delikatnie przy dziąsełkach!',
    'Uwaga na dziąsełka, one są wrażliwe.',
    'Lżej, lżej — dziąsełka tego nie lubią.',
  ],
  'julia.quadrantUpperRight': 'Teraz górne ząbki po prawej stronie.',
  'julia.quadrantUpperLeft': 'Teraz górne ząbki po lewej stronie.',
  'julia.quadrantLowerLeft': 'Teraz dolne ząbki po lewej stronie.',
  'julia.quadrantLowerRight': 'Teraz dolne ząbki po prawej stronie.',

  // --- zachęty ------------------------------------------------------------
  // Dziecko potrzebuje częściej usłyszeć "dobrze ci idzie" niż "robisz źle".
  // Te trzy klucze niosą cały ciężar motywacyjny gry.
  'julia.keepGoing': [
    'Jeszcze troszkę! Dasz radę.',
    'Nie poddawaj się, świetnie ci idzie!',
    'Jeszcze chwilkę i będzie pięknie.',
  ],
  'julia.almostThere': [
    'Tutaj został jeszcze malutki brudzik.',
    'Prawie czysto! Jeszcze parę kółeczek.',
    'Popracuj tu jeszcze chwilkę.',
  ],
  'julia.praise': [
    'O, ładnie! Tak trzymaj.',
    'Świetnie ci idzie!',
    'Brawo, właśnie tak!',
    'Pięknie szorujesz!',
    'Ale ty to potrafisz!',
    'Ząbki są z ciebie dumne!',
    'Super robota, myj dalej!',
    'Widzisz? Już się świecą!',
  ],
  // --- kwestie dodane po audycie przebiegu gry ---------------------------
  // Dziecko w wieku 3–6 lat nie czyta, więc KAŻDA zmiana tego, co ma robić,
  // musi zostać powiedziana. Napis i animacja są dodatkiem, nie komunikatem.
  'julia.brushStart': 'Zaczynamy! Rysuj małe kółeczka na każdym ząbku.',
  'julia.surfaceOuter': 'Myjemy ząbki z przodu — te, które widać w uśmiechu.',
  'julia.surfaceInner': 'A teraz od środka! Obróć szczoteczkę na stronę języka.',
  'julia.sweep': 'Zamiataj od dziąsełka w stronę końca ząbka.',
  'julia.halfway': 'Połowa za nami! Świetnie ci idzie.',
  'julia.flossDone': 'Gotowe! Między ząbkami czyściutko.',
  'julia.tongueDone': 'Język umyty! Brawo.',
  'julia.rinseDone': 'Wypłukane! Buzia świeża i czysta.',
  'julia.goodbye': 'Pamiętaj: myjemy ząbki dwa razy dziennie. Do zobaczenia!',

  'julia.floss': 'Między ząbkami szczoteczka nie wejdzie. Bierzemy nitkę!',
  'julia.tongue': 'Na języku też mieszkają bakterie. Wyszczotkujmy go.',
  'julia.rinse': [
    'Teraz woda! Wypłucz buzię.',
    'Czas wypłukać usta wodą.',
  ],
  // Bez nazwy koloru: wywoływacz jest jasnofioletowy, ale nagranie
  // julia.disclose.mp3 mówi jeszcze "różowa farbka". Tekst neutralny
  // pasuje do obu wersji — do czasu wymiany tego jednego nagrania.
  'julia.disclose': 'Patrz! Ta farbka pokazuje, gdzie jeszcze jest brud.',
  // --- zakończenie --------------------------------------------------------
  // ZASADA: runda NIGDY nie kończy się przyganą. Dziecko, które przez dwie
  // minuty szorowało ząbki, zasługuje na pochwałę niezależnie od wyniku —
  // a to, co zostało do poprawy, i tak widać na pasku i na gwiazdkach.
  'julia.great': [
    'Pięknie! Ząbki aż lśnią.',
    'Wspaniale! Taki uśmiech to radość.',
    'Brawo! Ząbki są czyściutkie jak śnieg.',
    'Ale super! Jestem z ciebie dumna.',
  ],
  'julia.almost': [
    'Świetna robota! Ząbki są dużo czystsze.',
    'Brawo! Widzisz, ile udało ci się wyczyścić?',
    'Bardzo dobrze ci poszło. Ząbki ci dziękują!',
  ],
  'julia.tryAgain': [
    'Dziękuję, że umyłeś ze mną ząbki! Jutro pójdzie jeszcze lepiej.',
    'Dobra robota, że w ogóle zaczęliśmy. To najważniejsze!',
    'Brawo za wytrwałość! Każde mycie się liczy.',
  ],

  // Dodatkowe pochwały pokazywane na ekranie wyniku — zawsze, dla każdego.
  'result.praise1': [
    'Twoje ząbki są dziś czystsze niż rano!',
    'Bakterie uciekły w popłochu!',
    'Dziąsełka mówią ci dziękuję.',
  ],
  'result.praise2': [
    'Julia jest z ciebie bardzo dumna.',
    'Umyłeś ząbki jak prawdziwy mistrz!',
    'Twój uśmiech jest dziś piękniejszy.',
  ],

  'result.title': 'Koniec mycia!',
  'result.clean': 'Czyste ząbki',
  'result.technique': 'Technika',
  'result.teeth': 'Wyczyszczone ząbki',
  'result.tartar': 'Został kamień',
  'result.again': 'JESZCZE RAZ',
  'result.finish': 'ZAKOŃCZ',
  'result.sticker': 'Nowa naklejka!',

  'calendar.title': 'Kalendarz mycia',
  'calendar.streak': 'Dni pod rząd: {days}',

  'button.disclose': 'Sprawdź płytkę',
  'button.skip': 'Dalej',
} as const;

export type StringKey = keyof typeof PL;

/** Ostatnio użyty wariant każdego klucza — żeby nie powtórzyć go dwa razy z rzędu. */
const lastVariant = new Map<StringKey, number>();

function pickVariant(key: StringKey, phrase: readonly string[]): string {
  if (phrase.length === 1) return phrase[0] as string;

  const previous = lastVariant.get(key);
  let index = Math.floor(Math.random() * phrase.length);
  if (index === previous) index = (index + 1) % phrase.length;
  lastVariant.set(key, index);

  return phrase[index] as string;
}

/**
 * Zwraca tekst dla klucza, losując wariant i podstawiając parametry `{nazwa}`.
 * Bez zależności zewnętrznych i bez `eval`.
 */
/**
 * Kwestia w brzmieniu NAGRANYM — zawsze pierwszy wariant, bez losowania.
 *
 * Używana dla kluczy, dla których paczka głosowa ma plik. Patrz komentarz
 * „PIERWSZY WARIANT JEST TYM NAGRANYM" na górze pliku.
 */
export function tRecorded(key: StringKey): string {
  const phrase = PL[key] as Phrase;
  return typeof phrase === 'string' ? phrase : (phrase[0] ?? '');
}

export function t(key: StringKey, params?: Readonly<Record<string, string | number>>): string {
  const phrase = PL[key] as Phrase;
  const text = typeof phrase === 'string' ? phrase : pickVariant(key, phrase);

  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}
