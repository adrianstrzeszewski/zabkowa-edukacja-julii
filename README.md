# Ząbkowa edukacja Julii

Edukacyjna gra przeglądarkowa ucząca dzieci prawidłowego mycia zębów, z
Wiewiórką Julią — maskotką [Fundacji Wiewiórki Julii](https://wiewiorkajulia.pl).
Działa na komputerze, tablecie i telefonie, bez instalacji i bez zaplecza
serwerowego.

**▶ Graj: https://adrianstrzeszewski.github.io/zabkowa-edukacja-julii/**

Dla kogo: dzieci 3–6 lat, które jeszcze nie czytają. Stąd cała instrukcja idzie
głosem, a nie napisami.

---

## Publikacja

Strona buduje się i publikuje sama przy każdym pushu do gałęzi `main`
(`.github/workflows/deploy.yml` → GitHub Pages). W repozytorium nie ma wyniku
builda: jedynym źródłem prawdy jest `src/`, a to, co widzą dzieci, powstaje
z niego w CI. Dzięki temu opublikowana gra nie może rozjechać się z kodem.

Ręczne wypchnięcie publikacji: zakładka **Actions** → *Publikacja gry na GitHub
Pages* → **Run workflow**.

---

## Prawa

Postać Wiewiórki Julii, nagrania lektorskie i materiały edukacyjne należą do
**Fundacji Wiewiórki Julii**. Kod gry powstał na potrzeby Fundacji. Repozytorium
jest publiczne, żeby grę dało się otworzyć jednym linkiem — nie oznacza to zgody
na wykorzystanie maskotki ani nagrań poza projektami Fundacji.

---

## 1. Czego uczy gra

Gra nie jest kolorowanką z zębami. Każda mechanika ma odpowiednik w zaleceniach
stomatologicznych:

| Mechanika w grze | Czego uczy |
|---|---|
| Bez pasty płytka schodzi w minimalnym stopniu, a kamień wcale | pasta nie jest ozdobą, tylko warunkiem skuteczności |
| Osad odkłada się przy linii dziąseł i między zębami | gdzie faktycznie gromadzi się płytka |
| Świeżo doczyszczony ząb ma 30 sekund spokoju | osad wraca, ale nie unieważnia wysiłku dziecka |
| Czyszczenie zależy od przebytej drogi, nie od nacisku | trzeba szorować, nie dociskać |
| Cztery ćwiartki po 30 sekund | standardowy podział dwuminutowego mycia |
| Ruchy okrężne i wymiatające punktowane wyżej niż poziome | metoda Fonesa; szorowanie w poziomie wpycha osad pod dziąsło |
| Dwie powierzchnie: zewnętrzna i od strony języka | strona wewnętrzna jest pomijana najczęściej |
| Kamień powstaje wyłącznie z płytki, która zalegała zbyt długo | zaniedbanie ma trwałą, widoczną konsekwencję |
| Wywoływacz płytki (różowy barwnik) po umyciu | odpowiednik prawdziwych tabletek wybarwiających |
| Nić dentystyczna jako osobne narzędzie | szczoteczka nie wchodzi między zęby |
| Szczotkowanie języka | bakterie i nieświeży oddech |
| Woda zabiera pianę i resztki, ale nie płytkę | płukanie nie zastępuje szczotkowania |
| Kalendarz z podziałem rano/wieczorem | nawyk dwa razy dziennie |
| Julia zachęca częściej, niż poprawia | dziecko dokańcza mycie, zamiast porzucać je w połowie |

---

## 2. Uruchomienie

```bash
npm install
npm run dev        # serwer deweloperski z podglądem na żywo
npm run build      # produkcyjny build do dist/
npm run build:single   # jeden samowystarczalny plik w dist-single/index.html
npm run typecheck  # kontrola typów bez budowania
```

Testy w prawdziwej przeglądarce:

```bash
node scripts/smoke-test.mjs      # rozgrywka, wydajność, błędy konsoli
node scripts/capture-phases.mjs  # zrzuty ekranu wszystkich etapów
```

---

## 3. Osadzenie na stronie

**Wariant A — cała strona.** Skopiuj zawartość `dist/` na hosting. Build używa
ścieżek względnych (`base: './'`), więc działa też w podkatalogu.

**Wariant B — ramka w istniejącej stronie.** Najprostszy sposób na wpięcie
w stronę fundacji bez ruszania jej szablonu:

```html
<div style="position:relative;width:100%;aspect-ratio:16/9;max-width:1280px;margin:0 auto">
  <iframe
    src="/gra/index.html"
    title="Wiewiórka Julia — gra edukacyjna o myciu zębów"
    style="position:absolute;inset:0;width:100%;height:100%;border:0"
    allow="autoplay"
    loading="lazy"
  ></iframe>
</div>
```

**Wariant C — jeden plik.** `npm run build:single` daje pojedynczy
`index.html` ze wszystkim w środku. Można go wgrać do dowolnego CMS-a albo
uruchomić lokalnie z pliku.

---

## 4. Architektura

```
src/
  config/       parametry rozgrywki i układ uzębienia (jedyne miejsce z liczbami balansu)
  core/         pętla gry, skalowanie ekranu, szyna zdarzeń, matematyka, losowość
  domain/       symulacja: osad, piana, szczoteczka, technika, obszary, ocena
  state/        przebieg rundy — kolejność etapów i prowadzenie dziecka
  render/       warstwy obrazu; postać Julii za wymiennym interfejsem
  input/        ujednolicone wejście wskaźnika (mysz, dotyk, rysik)
  audio/        dźwięki syntezowane w Web Audio + lektor
  persistence/  zapis postępu w localStorage
  i18n/         wszystkie teksty; jednocześnie skrypt dla lektora
```

Zasady, które warto utrzymać przy dalszym rozwoju:

- **Domena nie zna przeglądarki.** `MouthSimulation` nie importuje niczego
  z `render/` ani `input/`. Komunikuje się zdarzeniami.
- **Balans mieszka w `config/`.** Żadna liczba wpływająca na trudność nie może
  trafić do kodu logiki.
- **Julia jest wymienna.** Patrz punkt 5.
- **Jeden układ uzębienia.** Zarówno render, jak i symulacja czytają `DENTITION`.
  Zmiana geometrii w `config/dentition.data.ts` przelicza całość.

### Model zabrudzeń

Osad to nie licznik na ząb, tylko trzy maski pikselowe w połowie rozdzielczości
projektowej (640×360), ścierane operacją `destination-out` pod włosiem.
Dzięki temu dziecko widzi *konkretne miejsce* do doczyszczenia, a nie pasek postępu.

Odczyt pokrycia (`getImageData`) jest kosztowny, więc wykonujemy go 5 razy na
sekundę z próbkowaniem co drugi piksel, a nie w każdej klatce. Mapa przynależności
pikseli do zębów jest budowana raz i współdzielona przez wszystkie trzy powierzchnie.

---

## 5. Podmiana Julii na oficjalną grafikę fundacji

Postać jest schowana za interfejsem `CharacterRenderer`
(`src/render/CharacterRenderer.ts`). Wersja rysowana kodem to placeholder.

```ts
// src/GameApp.ts
const atlas = new Image();
atlas.src = '/assets/julia-atlas.png';

this.renderer = new Renderer(
  this.canvas,
  new SpriteCharacter(atlas, 320, 360, { idle: 0, happy: 1, concerned: 2, cheer: 3 }),
);
```

Kolory marki zmienia się w `src/render/palette.ts`. Logo fundacji ma gotowe
miejsce na tubce pasty (`PropsRenderer.drawToothpasteTube`).

> **Uwaga prawna.** Wiewiórka Julia jest maskotką Fundacji Wiewiórki Julii.
> Wykorzystanie postaci, imienia i identyfikacji wizualnej wymaga zgody fundacji.
> Kod jest przygotowany tak, aby warstwę postaci dało się wymienić bez zmian
> w logice gry.

---

## 5a. Wywoływacz płytki i ocena

Farbka wywołująca jest **widoczna od początku mycia**, a nie dopiero na etapie
sprawdzania. Tak wygląda prawdziwe użycie tabletki wybarwiającej: żuje się ją
PRZED szczotkowaniem, żeby wiedzieć, co szorować. Dziecko nie ma jak zgadnąć,
gdzie leży niewidoczna płytka — kolor zamienia to w konkretne zadanie.
Dedykowany etap „Sprawdź płytkę" zostaje jako moment kontroli; różni się tym,
że plama wtedy pulsuje (`disclosingEmphasis`).

Wybarwienie działa **progowo**: maska płytki jest nakładana na siebie sześć razy,
zanim dostanie kolor. Ślad o kryciu 0,1 — dla oka niewidoczny — rośnie w ten
sposób do ok. 0,47. Bez tego pokolorowana płytka dawała ledwie widoczny welon
i pytanie „gdzie mam czyścić?" wracało.

**Ekran wyniku nie może przeczyć sam sobie.** Ocena łączy cztery składniki
(czystość, technika, nitkowanie, język), więc rundę z idealnie czystymi zębami,
ale przeciętną techniką, kwitowała kwestia „prawie, zostało jeszcze kilka
miejsc" — tuż obok wiersza „Czyste ząbki 100%". Dlatego czystość ustala DOLNĄ
granicę oceny: komplet to zawsze trzy gwiazdki i pochwała bez zastrzeżeń,
a przy 100% liczba wyczyszczonych zębów pokazuje pełne 20/20. Pozostałe
składniki mogą ocenę podnieść, nigdy obniżyć poniżej tego, co widać w tabeli.

Liczba na pasku czystości przechodzi przez `displayCleanliness`
(`src/domain/scoring.ts`): wartość surowa praktycznie nie dobija do 100%, bo na
styku maski i krawędzi zęba zawsze zostaje kilka procent. Wszystko powyżej
`perfectCleanliness` (0,94) pokazujemy jako komplet — inaczej setka byłaby
nieosiągalna niezależnie od starań dziecka.

---

## 6. Głos Julii

Gra najpierw szuka **paczki głosowej**: plików MP3 w `public/assets/voice/`,
nazwanych kluczem kwestii (`julia.needPaste.mp3`, `julia.great.mp3`, …).
Brakujący plik nie jest błędem — ta jedna kwestia leci wtedy przez syntezę mowy
przeglądarki. Dzięki temu pakiet da się uzupełniać stopniowo.

Komplet **30 nagrań** jest wgrany (`public/assets/voice/`) — lista plików,
teksty i mapa przebiegu rundy: **`docs/skrypt-lektorski.md`**. Każda kwestia
w grze ma swój plik; `node scripts/audit-przebieg.mjs` pilnuje, żeby tak
zostało po każdej zmianie przebiegu.

Manifest (`manifest.json`) powstaje automatycznie z zawartości katalogu podczas
builda (`npm run voice:manifest`), więc wymiana nagrania nie wymaga edycji
żadnej listy — wystarczy podmienić plik i przebudować.

Build jednoplikowy niesie nagrania **w samym dokumencie**, jako data URI w
`window.__JULIA_VOICE__` (`scripts/embed-voice.mjs`, przekodowanie do 64 kb/s).
Dzięki temu `dist-single/index.html` działa też z dysku i w `<iframe>`, bez
katalogu z zasobami obok. Build standardowy pobiera pliki po sieci, na żądanie.

**Żadnej syntezy mowy.** Wcześniejsza wersja miała awaryjnego lektora na
`Web Speech API`. Wypadał w tle nagrań jako drugi, obcy głos (w polskich
systemach zwykle męski), więc został usunięty razem z zapisywaną flagą
`voiceEnabled`. Brakujące nagranie oznacza teraz ciszę — tekst kwestii dziecko
i tak widzi w dymku.

Julia nie powtarza się: kwestie wypowiadane wielokrotnie mają w `src/i18n/pl.ts`
kilka wariantów, a ta sama kwestia nie wraca częściej niż raz na 11 sekund.

**Żaden komunikat nie może zginąć.** Kwestie mają dwa priorytety: instrukcja
etapu przerywa to, co gra (mówi, co robić TERAZ), a pochwały i zapowiedzi
czekają w kolejce. Kolejka ma trzy miejsca, nie jedno — przy jednym nowsza
kwestia kasowała starszą i przepadały „Najpierw pasta!" oraz „Zaczynamy!".
Przerwanie nie czyści już kolejki, a kwestia starsza niż 20 s wypada z niej
sama. Do tego etap kończy się z opóźnieniem `stageHandoffSeconds` (2,5 s):
pochwała za ukończenie zdąży wybrzmieć, zanim wejdzie instrukcja następnego
etapu. Pilnuje tego `scripts/diag-komunikaty.mjs` — mierzy CZAS ŻYCIA każdej
wypowiedzi na komputerze, tablecie i telefonie i wymaga, żeby żadna kluczowa
kwestia nie została ucięta poniżej 400 ms.

**Telefon: dźwięk i orientacja.** Głos Julii idzie przez tę samą warstwę
Web Audio co efekty (`AudioService.playVoice`), a nie przez element `<audio>`.
Na telefonie element `<audio>` ma własne reguły — bywa wyciszany przełącznikiem
dzwonka, część przeglądarek pozwala grać tylko jednemu naraz, a odblokowanie
gestem dotyczy każdego elementu osobno; efekt był taki, że na komputerze słychać
wszystko, a na telefonie połowę. Kontekst Web Audio odblokowuje się raz, przy
pierwszym dotknięciu. Głos ma osobną szynę z pominięciem filtra 2200 Hz, który
efektom odbiera ostrość, a mowie odbierałby zrozumiałość.

Scena ma proporcje 16:9, więc na telefonie trzymanym pionowo byłaby paskiem na
jednej trzeciej ekranu. Przy pierwszym dotknięciu gra próbuje wejść w pełny
ekran i zablokować orientację poziomą (każdy krok osobno osłonięty — iPhone nie
zna `requestFullscreen`), a niezależnie od tego pionowa orientacja na
urządzeniu dotykowym wyświetla prośbę o obrót telefonu. Prośba jest czystym
CSS-em, bez JavaScriptu, więc działa także zanim gra się uruchomi.

**Cisza w trakcie szorowania.** Przy paście, myciu, sprawdzaniu farbką i
czyszczeniu języka jedynym dźwiękiem jest szum włosia i głos Julii. Dziecko
myje zęby dwie minuty; nagroda za każdy z czterdziestu wyczyszczonych zębów,
sygnał o kamieniu i „pyk" przy każdej zmianie strony wpadały w ten czas
kilkadziesiąt razy i zagłuszały zarówno szczoteczkę, jak i instrukcje. Nagroda
za ząb jest teraz wyłącznie wizualna (iskierki i uśmiech Julii), a uwagi niesie
kwestia mówiona. Dźwięki czynności zostają tam, gdzie się nie szoruje: nitka,
woda przy płukaniu, fanfara na wyniku, „pyk" przycisków w menu. Regresję
wychwytuje `scripts/verify-voice-and-paste.mjs` — podpina się pod warstwę audio
i wymaga zera wywołań w etapach szorowania.

**Nitkowanie ma własną nagrodę.** Każda wyczyszczona szczelina daje „ffit"
przeciąganej nitki plus nutkę **o stopień wyżej niż poprzednia** (pentatonika,
więc żadne dwa stopnie nie zabrzmią fałszywie). Dziewiętnaście prawie
identycznych szczelin to najnudniejsza część rytuału; wznosząca się linia
melodyczna obiecuje, że następna zabrzmi wyżej — ten sam mechanizm, który każe
zbierać monety w grach platformowych. Seria zeruje się po 7 s przerwy, żeby
drabinka nie wyszła poza skalę.

**Rytuał płynie sam i pilnuje ZADANIA, nie stopera.** Ćwiartka kończy się po
wyczyszczeniu obu stron zębów, nitkowanie po przeczyszczeniu wszystkich
szczelin, język po usunięciu ostatniego stworka. Liczby w konfiguracji
(45 s na ćwiartkę, 75 s na nitkę, 40 s na język, 20 s na płukanie) to
bezpieczniki na wypadek odejścia od ekranu, nie harmonogram — szczegóły i
uzasadnienie w `docs/projekt-zmian-tempo.md`. Pierścień postępu pokazuje
wykonaną pracę, nie upływ czasu. „Dalej" zostaje jako wyjście awaryjne dla
dorosłego. Osad narasta **wyłącznie w czasie mycia** — przy nitce,
języku i płukaniu dziecko nie ma już czym go zdjąć, więc patrzenie, jak
wyszorowane zęby brudzą się na jego oczach, było karą bez wyjścia.
Pilnuje tego `scripts/przebieg-e2e.mjs`: gra całą rundę w czasie rzeczywistym
bez ani jednego kliknięcia i sprawdza kolejność etapów, ich czasy oraz to, że
czystość po myciu już nie spada.

**Każda zmiana zadania idzie głosem.** Dziecko, które nie czyta, nie ma jak
odczytać z animacji, że gra przełączyła się na wewnętrzną stronę zębów.
Zapowiadane są więc: start mycia, każda ćwiartka, każda zmiana strony, półmetek,
ukończenie nitkowania, języka i płukania oraz nawyk „dwa razy dziennie" na
koniec. Skrypt `scripts/audit-przebieg.mjs` przechodzi przez całą rundę i
wypisuje kwestie w kolejności, oznaczając te bez nagrania — lista kwestii do
nagrania jest w `docs/skrypt-lektorski.md`.

**Napisy zgodne z nagraniem.** Paczka głosowa ma jeden plik na klucz, więc gdy
nagranie istnieje, dymek pokazuje wariant PIERWSZY — ten, który słychać
(`tRecorded` w `src/i18n/pl.ts`, `Narrator.hasRecording`). Losowanie tekstu przy
istniejącym nagraniu dawało efekt zepsutych napisów: Julia mówiła jedno, ekran
pokazywał drugie. Losowanie zostaje dla kwestii bez nagrania.

**Kolejka zamiast blokady.** Wcześniej obowiązywała sztywna zasada „nic przez
7 sekund od ostatniej wypowiedzi", liczona od POCZĄTKU nagrania. Kwestia, która
trafiła w ten odstęp, znikała bez śladu — ale dymek z tekstem pojawiał się mimo
to, bo idzie osobną ścieżką. Efekt: „tekst się wyświetla, ale nie ma interakcji
głosowej". Teraz odstęp liczy się od KOŃCA nagrania (`ended`), a kwestia, która
trafi w trwające nagranie, czeka w jednomiejscowej kolejce. Kolejka ma jedno
miejsce celowo: głębsza oznaczałaby komentarz do sytuacji sprzed pół minuty.

---

## 7. Dane osobowe i RODO

Produkt kierowany do dzieci, więc obowiązuje zaostrzony reżim (art. 8 RODO).
Świadome decyzje projektowe:

- zapisujemy wyłącznie dane o rozgrywce: gwiazdki, naklejki, daty myć,
- **nie zbieramy** imienia, wieku, adresu e-mail ani żadnego identyfikatora,
- nic nie opuszcza urządzenia: brak wysyłki na serwer, brak analityki, brak ciasteczek,
- `localStorage` jest przypisany do przeglądarki, nie do osoby,
- cały zapis kasuje `ProgressStore.clear()`.

Jeżeli w przyszłości pojawi się konto dziecka albo synchronizacja między
urządzeniami, `src/persistence/ProgressStore.ts` jest miejscem, od którego
trzeba zacząć — i zacząć od analizy podstawy prawnej oraz zgody rodzica,
a nie od dołożenia pól „przy okazji".

---

## 8. Dostępność

- Kontrast tekstu spełnia WCAG 2.1 AA.
- Pola dotykowe znacznie powyżej minimum 44×44.
- Instrukcje podawane równolegle tekstem, głosem i wskazaniem na ekranie.
- Gra respektuje `prefers-reduced-motion`.
- Dźwięk i lektor wyłączane jednym przyciskiem, ustawienie jest zapamiętywane.

---

## 9. Znane ograniczenia i plan rozwoju

Wersja obecna to działający rdzeń przygotowany do testów z dziećmi.

**Do dopracowania:**

- powierzchnia żująca („od góry") została usunięta — przy widoku z przodu nie
  dawała się pokazać przekonująco; wróci, gdy powstanie osobny widok okluzyjny
  z własną geometrią,
- postać Julii to placeholder rysowany kodem,
- nagranie `julia.disclose.mp3` mówi jeszcze „różowa farbka", a wywoływacz jest
  od tej wersji jasnofioletowy — tekst na ekranie jest neutralny, ale to jedno
  nagranie warto wymienić,
- brak testów jednostkowych domeny (jest test dymny w przeglądarce).

**Naturalne kolejne kroki:**

- pacjenci-przyjaciele Julii: jeżyk z aparatem, króliczek z ruszającym się mleczakiem,
- ekran „co dziś jadła Julia" wiążący dietę z rodzajem osadu,
- PWA i tryb offline do instalacji na tablecie w przedszkolu,
- panel prowadzącego ze statystykami grupy,
- wersja angielska (teksty są już wydzielone).
