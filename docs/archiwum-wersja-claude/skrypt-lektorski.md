# Skrypt lektorski — Wiewiórka Julia

## Zasada, z której wynika cała lista

Odbiorcą jest dziecko w wieku 3–6 lat, które **nie czyta**. Napis na ekranie,
animacja obrotu buzi i kolorowy baner są dla niego wyłącznie ruchem i wzorkiem.
Z tego wynika reguła, którą sprawdza `scripts/audit-przebieg.mjs`:

> Każda zmiana tego, co dziecko ma robić, musi zostać **powiedziana**.

Audyt przechodzi przez całą rundę i wypisuje kwestie w kolejności, oznaczając
te bez pliku MP3. Uruchomienie: `node scripts/audit-przebieg.mjs`.

---

## Stan na dziś

| | |
| --- | --- |
| Nagrań wgranych | **30** (`public/assets/voice/`) |
| Kwestii w grze | **30** |
| **Do nagrania** | **nic — komplet** |

Sprawdzenie: `node scripts/audit-przebieg.mjs` — sekcja „Kwestie bez nagrania"
ma być pusta.

Brakujące nagranie nie psuje gry: kwestia jest wtedy cicha, a tekst i tak
pojawia się w dymku. Ale dla dziecka, które nie czyta, cicha kwestia oznacza
brak informacji — dlatego komplet ma znaczenie.

---

## Przebieg rundy — co po czym następuje

Każda wymieniona kwestia ma nagranie.

```
MENU
 └─ klik START ──────────────► julia.welcome
                               (powitanie pada PO kliknięciu, nie w menu —
                                przeglądarka blokuje dźwięk do pierwszego gestu)

PASTA
 ├─ wejście ─────────────────► julia.needPaste
 ├─ bezczynność 7 s ─────────► julia.needPaste (przypomnienie)
 └─ pasta nałożona ──────────► julia.pasteReady

MYCIE  (4 ćwiartki × 30 s = 120 s; farbka wywołująca widoczna przez cały czas)
 ├─ wejście ─────────────────► julia.brushStart
 ├─ nowa ćwiartka (4×) ──────► julia.quadrantUpperRight / UpperLeft /
 │                             LowerLeft / LowerRight
 ├─ strona zewnętrzna (4×) ──► julia.surfaceOuter
 ├─ strona wewnętrzna (4×) ──► julia.surfaceInner
 ├─ półmetek ────────────────► julia.halfway
 └─ trener (jedna kwestia naraz, wg priorytetu):
      brak kontaktu 5 s ─────► julia.keepGoing
      brak pasty ────────────► julia.noPasteWarning
      pasta się skończyła ───► julia.pasteEmpty
      szorowanie w poprzek ──► julia.circles
      szorowanie dziąseł ────► julia.gums
      dużo osadu w ćwiartce ─► julia.almostThere
      dobrze idzie ──────────► julia.praise  (co trzecia: julia.sweep)

SPRAWDZANIE FARBKĄ  (26 s, plama pulsuje, widok wskakuje na brudniejszą stronę)
 └─ wejście ─────────────────► julia.disclose

NITKOWANIE  (max 45 s)
 ├─ wejście ─────────────────► julia.floss
 └─ ukończone ───────────────► julia.flossDone

JĘZYK  (max 26 s, ok. 8 s szczotkowania)
 ├─ wejście ─────────────────► julia.tongue
 └─ ukończone ───────────────► julia.tongueDone

PŁUKANIE  (9 s lania wody, szklanka pustoszeje)
 ├─ wejście ─────────────────► julia.rinse
 ├─ bezczynność 7 s ─────────► julia.rinse (przypomnienie)
 └─ ukończone ───────────────► julia.rinseDone

WYNIK
 ├─ 3 gwiazdki ──────────────► julia.great
 ├─ 2 gwiazdki ──────────────► julia.almost
 ├─ 1 gwiazdka ──────────────► julia.tryAgain
 └─ zawsze na koniec ────────► julia.goodbye
```

---

## Nagrania wgrane (30)

Teksty odpowiadają temu, co pokazuje dymek. Kwestie z kilkoma wariantami tekstu
mają jedno nagranie — na ekranie wyświetlany jest wtedy **wariant pierwszy**,
czyli ten nagrany (`tRecorded` w `src/i18n/pl.ts`).

Kolejność w tabeli odpowiada kolejności w rundzie.

| # | Plik | Tekst |
| --- | --- | --- |
| 1 | `julia.welcome.mp3` | Cześć! Jestem Julia. Umyjemy razem ząbki? |
| 2 | `julia.needPaste.mp3` | Najpierw pasta! Dotknij tubki szczoteczką. |
| 3 | `julia.pasteReady.mp3` | Super! Teraz możemy myć ząbki. |
| 4 | `julia.pasteEmpty.mp3` | Pasta się skończyła. Nabierz nowej z tubki! |
| 5 | `julia.noPasteWarning.mp3` | Samą szczoteczką nie doczyścisz. Weź pastę! |
| 6 | `julia.brushStart.mp3` | Zaczynamy! Rysuj małe kółeczka na każdym ząbku. |
| 7 | `julia.circles.mp3` | Rysuj małe kółeczka, tak jak ja! |
| 8 | `julia.sweep.mp3` | Zamiataj od dziąsełka w stronę końca ząbka. |
| 9 | `julia.gums.mp3` | Delikatnie przy dziąsełkach! |
| 10 | `julia.quadrantUpperRight.mp3` | Teraz górne ząbki po prawej stronie. |
| 11 | `julia.quadrantUpperLeft.mp3` | Teraz górne ząbki po lewej stronie. |
| 12 | `julia.quadrantLowerLeft.mp3` | Teraz dolne ząbki po lewej stronie. |
| 13 | `julia.quadrantLowerRight.mp3` | Teraz dolne ząbki po prawej stronie. |
| 14 | `julia.surfaceOuter.mp3` | Myjemy ząbki z przodu — te, które widać w uśmiechu. |
| 15 | `julia.surfaceInner.mp3` | A teraz od środka! Obróć szczoteczkę na stronę języka. |
| 16 | `julia.halfway.mp3` | Połowa za nami! Świetnie ci idzie. |
| 17 | `julia.keepGoing.mp3` | Jeszcze troszkę! Dasz radę. |
| 18 | `julia.almostThere.mp3` | Tutaj został jeszcze malutki brudzik. |
| 19 | `julia.praise.mp3` | O, ładnie! Tak trzymaj. |
| 20 | `julia.disclose.mp3` | Patrz! Ta farbka pokazuje, gdzie jeszcze jest brud. |
| 21 | `julia.floss.mp3` | Między ząbkami szczoteczka nie wejdzie. Bierzemy nitkę! |
| 22 | `julia.flossDone.mp3` | Gotowe! Między ząbkami czyściutko. |
| 23 | `julia.tongue.mp3` | Na języku też mieszkają bakterie. Wyszczotkujmy go. |
| 24 | `julia.tongueDone.mp3` | Język umyty! Brawo. |
| 25 | `julia.rinse.mp3` | Teraz woda! Wypłucz buzię. |
| 26 | `julia.rinseDone.mp3` | Wypłukane! Buzia świeża i czysta. |
| 27 | `julia.great.mp3` | Pięknie! Ząbki aż lśnią. |
| 28 | `julia.almost.mp3` | Prawie! Zostało jeszcze kilka miejsc. |
| 29 | `julia.tryAgain.mp3` | Spróbujmy jeszcze raz, razem nam się uda. |
| 30 | `julia.goodbye.mp3` | Pamiętaj: myjemy ząbki dwa razy dziennie. Do zobaczenia! |

---

## Jak wgrać nagrania

1. Wrzuć pliki MP3 do `public/assets/voice/` — nazwa pliku = klucz kwestii.
2. Przebuduj: `npm run build` oraz `npm run build:single`.

Manifest powstaje automatycznie z zawartości katalogu, a build jednoplikowy
wkleja nagrania do dokumentu jako data URI (przekodowane do 64 kb/s), dzięki
czemu `dist-single/index.html` działa też z dysku i w `<iframe>`.

Sprawdzenie po wgraniu: `node scripts/audit-przebieg.mjs` — lista „Kwestie bez
nagrania" ma być pusta.

---

## Historia

Wersja demonstracyjna nagrań powstała w ElevenLabs (głos *Asia — Silky Polish
Narrator*) i została zastąpiona nagraniami dostarczonymi przez zamawiającego.
Komplet uzupełniono po audycie przebiegu rundy o dziewięć kwestii
zapowiadających zmianę zadania (start mycia, obie strony zębów, ruch
zamiatający, półmetek, trzy potwierdzenia ukończenia etapów, pożegnanie).
Kwestia o farbce została nagrana ponownie, bez nazwy koloru — wywoływacz płytki
jest jasnofioletowy, a poprzednie nagranie mówiło „różowa".
