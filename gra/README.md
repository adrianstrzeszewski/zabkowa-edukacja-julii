# Wiewiórka Julia • Myjemy ząbki!

Otwórz **index.html** dwuklikiem w aktualnym Chrome lub Edge. Przenoś cały katalog `gra`, razem z podkatalogiem `voice`. Gra używa klasycznych skryptów i względnych ścieżek do MP3. Nie wymaga instalacji, serwera, konta ani internetu.

## Jak zagrać

Naciśnij **Graj**. Ten pierwszy gest pozwala przeglądarce odtworzyć powitanie. Przytrzymaj lewy przycisk myszy lub dotknij ekranu jednym palcem. Naśladowanie ruchu pokazywanego przez rączkę wystarcza do przejścia gry.

1. Dotknij kubka lub buzi. Przytrzymaj albo dotknij kilka razy. Woda pojawi się w buzi Julii. W tej zabawie woda jest na początku.
2. Dotknij tubki lub przeciągnij na nią szczoteczkę. Jedno nałożenie pasty wystarcza na rundę.
3. Rób małe kółeczka na fioletowych plamkach. W każdej ćwiartce świeci się pięć zębów. Julia najpierw pokazuje przód, potem stronę języka. Zmiana strony i narzędzia jest automatyczna. Kierunki zgadzają się z tym, co widać na ekranie. Po ukończeniu zęba pojawia się uśmiech.
4. Przesuwaj nitkę w górę i w dół przy fioletowych znacznikach. Nitka pomaga trafić w szczelinę. W każdym rzędzie jest dziewięć szczelin.
5. Przesuwaj szczoteczkę po stworkach na języku. Gdy zniknie ostatni z dwunastu, Julia pokaże pianę.
6. **Wypluj pianę**. Stuknij raz w pianę w buzi Julii. Piana wpadnie do umywalki, a Julia przyzna naklejkę do albumu. Jest sześć wzorów, później wracają w tej samej kolejności.

Na ekranie startowym gwiazdka otwiera album. W grze pauza zatrzymuje rundę i lektorkę. Trójkąt wznawia grę, a domek wraca na początek bez przyznania nagrody za przerwaną rundę. Głośnik wycisza głos i efekty. Po zakończeniu wypowiedzi dotknięcie dymka powtarza instrukcję bieżącego zadania. Na wyniku zakręcona strzałka rozpoczyna nową rundę.

## Dla dorosłych

Płukanie pojawia się w grze tylko na początku. Po myciu pastą z fluorem wypluwamy nadmiar pasty bez płukania ust. Dlatego po oczyszczeniu języka dziecko pomaga Julii wypluć pianę do umywalki, a kubek już nie wraca. Ten etap opiera się na zaleceniach pacjent.gov.pl i Zakładu Stomatologii Dziecięcej WUM.

To zabawa do wspólnego ćwiczenia z dzieckiem. Nie ocenia stanu zębów dziecka ani tego, czy umyło je w rzeczywistości. Warto przy prawdziwym myciu pokazać również powierzchnie żujące, których ten rysunek nie przedstawia osobno. Nitka na ekranie jest uproszczonym ćwiczeniem koordynacji. Czasy gier z wodą, nitką i stworkami są parametrami zabawy.

## Decyzje projektowe

- Na ekranie jest najwyżej jeden aktywny przyrząd. Automat pokazuje ruch, gdy dziecko nie dotyka ekranu. Po kilku sekundach bez postępu zwiększa tolerancję trafienia. Po dłuższej przerwie wraca podpowiedź głosowa. Wskaźniki reagują na pracę. Sam upływ czasu nie kończy żadnego zadania.
- Czas szczotkowania liczy się podczas ruchu przy właściwym zębie. Każda z 40 powierzchni potrzebuje 3 s pracy, czyli razem około dwóch minut, do których dochodzą inne czynności, głos i przerwy. Długie poziome szorowanie działa wolniej. Wskazówki dotyczą kółek i ruchu od dziąsła. Gra nie mierzy nacisku.
- Julia w grze składa się z tych samych rysunków co na ekranie startowym (oczy, nos, piegi, uszy, czub, kwiatek). Na początku każdego etapu z paska postępu widać ją całą, gdy mówi, co robimy. Po ok. 2 s (przy powitaniu 3,5 s) albo przy pierwszym dotyku kamera najeżdża na buzię, żeby zęby były duże pod palec. Zmiana strony zębów w tej samej ćwiartce nie oddala kamery. Kamerą jest `viewBox` sceny, więc trafianie w zęby działa tak samo w obu kadrach. Przy ograniczonym ruchu zamiast najazdu jest cięcie. Przy wypluwaniu piany Julia jest widoczna w całości.
- Ruchomy przykład, mruganie i rozpryski można ograniczyć systemowym ustawieniem `prefers-reduced-motion`. Pozostają strzałki i reakcja na gest. Gra obsługuje pion i poziom bez wymuszania obrotu urządzenia.
- Głos pochodzi z 30 dostarczonych MP3. Dymki opracowano według skryptu lektorskiego poprzedniej wersji (`docs/archiwum-wersja-claude/skrypt-lektorski.md`). Nowa kwestia `spitFoam` czeka na nagranie w [DO-NAGRANIA.md](DO-NAGRANIA.md). Do tego czasu dziecko widzi dymek i rączkę wskazującą pianę. Brak pliku nie blokuje nagrody. Nagrania instrukcji i potwierdzeń mają pierwszeństwo przed podpowiedziami. Nie wszystkie kwestie muszą paść w jednej grze. Przy braku dźwięku pozostają ilustracja i napisy. Brak syntezy mowy i pobierania danych.
- Ukrycie karty włącza pauzę. Zapis obejmuje wyłącznie liczbę ukończonych rund i wyciszenie w `localStorage` pod kluczami `julia.forest.rounds` i `julia.forest.quiet`. Jeśli przeglądarka zablokuje zapis lokalnego pliku, album działa do zamknięcia lub odświeżenia strony. Inna ścieżka pliku lub profil przeglądarki mogą mieć oddzielny zapis.

## Kod i weryfikacja

| Plik | Odpowiedzialność |
| --- | --- |
| `index.html`, `style.css` | Ekrany, przyciski, układ i ograniczenie ruchu |
| `game.js` | Reguły, wspólne współrzędne, kolejność i warunki zaliczenia |
| `art.js`, `scene.js` | Rysunki SVG, przykłady gestów i zmiany w trakcie gry |
| `sound.js` | Teksty, kolejka odtwarzania i efekty Web Audio |
| `app.js` | Sterowanie, pauza, główna pętla i zapis |
| `voice/` | Lokalne kopie plików MP3 |

W katalogu `gra` uruchom polecenia w Node.js. Nie ma kroku budowania ani zależności npm.

```sh
node tests/game.test.js
node tests/voice.js
node tests/round.js
node tests/ui.js
```

Pierwszy test obejmuje reguły i kolejkę głosu. Drugi sprawdza zgodność nazw, odwołania, nagłówki MPEG i tekst do nagrania. Trzeci symuluje pełną rundę aż do wyplucia piany i zdobycia naklejki. Czwarty uruchamia skrypty w kolejności z HTML na uproszczonym modelu DOM, z wyciszeniem i ograniczonym ruchem. Testy nie sprawdzają rzeczywistego dekodowania MP3, wyglądu w przeglądarce ani ergonomii dotyku.

Przy próbie na urządzeniu sprawdź przede wszystkim, czy słychać pierwszą instrukcję po kliknięciu, czy dziecko rozpoznaje zmianę strony, czy nitka trafia pod palcem oraz czy powrót po pauzie zachowuje ostatni wyczyszczony ząb.
