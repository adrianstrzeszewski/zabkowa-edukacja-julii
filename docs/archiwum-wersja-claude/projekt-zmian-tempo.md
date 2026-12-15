# Projekt zmian: tempo rytuału i stworki na języku

Wersja do przetestowania. Poniżej: co zostało zmienione, dlaczego akurat tak,
jakie liczby steruje którym zachowaniem i co warto sprawdzić z dzieckiem.

---

## Sedno zmiany: zadanie zamiast stopera

Dotychczas gra pilnowała **czasu**: co 30 sekund przeskakiwała do kolejnej
ćwiartki, po 28 sekundach kończyła nitkowanie, po 18 język. Dziecko musiało
nadążyć za grą. Kto mył wolno i dokładnie — czyli robił dokładnie to, czego
gra ma uczyć — nie zdążał, a gra i tak szła dalej.

Teraz gra pilnuje **wykonania**:

| Etap | Kiedy się kończy | Minimum | Bezpiecznik |
| --- | --- | --- | --- |
| Ćwiartka mycia | gdy obie strony zostały doprowadzone do czystości | 30 s | 42 s |
| Strona (przód → środek) | gdy ta strona jest czysta | 14 s | 21 s |
| Nitkowanie | gdy **wszystkie** szczeliny są przeczyszczone | — | 75 s |
| Język | gdy zniknie **ostatni** stworek | — | 40 s |
| Płukanie | po 4 s lania wody + 2,5 s ciszy | — | 20 s |

**Minimum jest równie ważne jak warunek zakończenia.** Pierwsza wersja tej
zmiany pilnowała samego wykonania i wyszła z niej gra, w której buzia obracała
się co kilka sekund — dziecko nie nadążało zauważyć, na co patrzy. Stomatolodzy
zalecają dwie minuty podzielone na cztery ćwiartki i to jest treść, której gra
uczy; nie może pozwolić skończyć wcześniej tylko dlatego, że maska pikseli
zgłosiła czystość.

Bezpieczniki nie są docelowym czasem gry — są zabezpieczeniem na wypadek, gdy
dziecko odejdzie od ekranu. Runda nie może stanąć w miejscu.

**Konsekwencja, o której warto wiedzieć:** czas rundy przestał być stały.
Dziecko sprawne skończy szybciej niż w poprzedniej wersji, dziecko dokładne —
wolniej. To celowe: dwie minuty szczotkowania są zaleceniem dla osoby, która
myje poprawnie, a nie karą dla tej, która się uczy.

---

## Mycie zębów

- Ćwiartka kończy się po doprowadzeniu do czystości **obu** stron, nie wcześniej
  niż po 30 sekundach (próg: 10% zabrudzenia — ostatnie procenty na krawędzi
  maski bywają nie do trafienia myszką).
- Liczy się **fakt** wyczyszczenia strony, nie jej stan w danej sekundzie.
  Sprawdzanie obu stron jednocześnie nie działało: podczas mycia środka przód
  zdążał się z powrotem zabrudzić, warunek nigdy nie był spełniony i każda
  ćwiartka dobijała do limitu czasu.
- Strona przełącza się po wyczyszczeniu, ale nie wcześniej niż po **14
  sekundach** — przy krótszym czasie obrót buzi następował, zanim dziecko zdąży
  spojrzeć, i cały etap zlewał się w migotanie.
- Strona wewnętrzna startuje brudniejsza od zewnętrznej (naprawdę tam
  szczoteczka dociera najrzadziej), ale różnicę zmniejszyłem z 1,35 do 1,15:
  przy większej ćwiartka regularnie kończyła się „bo minął czas", zamiast
  „bo zrobione".
- Każda nowa ćwiartka zaczyna się od strony zewnętrznej, tak jak dziecko
  zaczyna przy lustrze. Zmianę zapowiada Julia.
- **Pierścień postępu w HUD pokazuje teraz wykonaną pracę, nie upływ czasu.**
  Stoper mówił „śpiesz się"; licznik pracy mówi „tyle zostało do zrobienia".

## Nitkowanie

Etap kończy się po przeczyszczeniu wszystkich dziewiętnastu szczelin —
wcześniej wystarczało 90%. Nagroda dźwiękowa (nutka o stopień wyżej z każdą
kolejną szczeliną) działa bez zmian i teraz ma większy sens: drabinka
prowadzi do faktycznego końca zadania, a nie do progu 90%.

## Język: stworki zamiast nalotu

Największa zmiana wizualna. Zamiast półprzezroczystej plamy i niewidocznej
liczby — **jedenaście kolorowych stworków** rozstawionych na języku. Każdy
znika po chwili szczotkowania, z „blupem" i iskierkami dokładnie w tym
miejscu. Etap kończy się, gdy zniknie ostatni.

Trzy decyzje projektowe warte uzasadnienia:

1. **Sympatyczne, nie straszne.** Kolorowa kulka z wielkimi oczami, uśmiechem
   i trzema nóżkami. Straszenie pięciolatka bakteriami nie uczy mycia zębów —
   uczy bania się własnej buzi.
2. **Policzalne.** Dziecko widzi, ile zostało. Plama nie dawała żadnej
   informacji o postępie, więc dziecko wodziło szczoteczką na oślep.
3. **Widoczne tylko na swoim etapie.** Na wcześniejszych byłyby ozdobą bez
   znaczenia, a dziecko próbowałoby je usuwać narzędziem przeznaczonym w tym
   momencie do czegoś innego.

Etap języka przestał być „cichy": „blup" znikającego stworka niesie konkretną
informację (o jednego mniej), tak samo jak nutka przy nitkowaniu. Cisza przy
paście, myciu i sprawdzaniu farbką zostaje bez zmian.

## Płukanie i domknięcie rytuału

Skrócone do **4 sekund** lania wody (było 9, potem 6). Szklanka opróżnia się
odpowiednio szybciej, żeby nadal było widać, że pustoszeje.

Po wypłukaniu rytuał **nie przeskakuje od razu do wyniku**. Zapada 2,5 sekundy
ciszy: woda milknie, dymek gaśnie, Julia nie mówi. Dopiero po tym oddechu pada
potwierdzenie i wchodzi podsumowanie. Po dwóch i pół minutach nieprzerwanej
pracy i mówienia dziecko potrzebuje momentu, w którym rytuał się domyka.

Przy okazji naprawiony błąd: **szum wody potrafił zostać włączony na ekranie
wyniku**. Lanie wody jest stanem wyłącznie etapu płukania, ale gaszone było
w funkcji, która na innych etapach nie jest już wywoływana — więc ostatnia
wartość zostawała włączona. Teraz stan zeruje się przy każdym wyjściu z etapu.

Końcówkę mierzy `node scripts/diag-plukanie.mjs`:

```
 0,15 s   woda: leci
 4,31 s   woda: cisza
 6,85 s   kwestia: julia.rinseDone
 6,85 s   ETAP: result
```

---

## Parametry do ewentualnego dostrojenia

Wszystkie w `src/config/gameConfig.ts`, żadnej liczby nie ma w logice:

| Parametr | Wartość | Znaczenie |
| --- | --- | --- |
| `steps.secondsPerQuadrant` | 42 | bezpiecznik czasu ćwiartki |
| `steps.minSecondsPerQuadrant` | 30 | minimalny czas ćwiartki |
| `steps.quadrantCleanThreshold` | 0,1 | próg uznania strony za umytą |
| `steps.minSecondsPerSurface` | 14 | minimalny czas na stronie |
| `steps.flossMaxSeconds` | 75 | bezpiecznik nitkowania |
| `steps.tongueMaxSeconds` | 40 | bezpiecznik języka |
| `tongue.critters.count` | 11 | ile stworków na języku |
| `tongue.critters.removalPerSecond` | 1,7 | jak szybko znika stworek |
| `rinse.requiredSeconds` | 4 | długość płukania |
| `steps.rinseSettleSeconds` | 2,5 | cisza po wypłukaniu |

---

## Co sprawdzić w teście z dzieckiem

1. Czy rytm obracania buzi (nie częściej niż co 14 s) jest już spokojny — i
   czy 30 sekund minimum na ćwiartkę nie każe czekać dziecku, które skończyło.
2. Czy jedenaście stworków to dobra liczba: czy język nie robi się nudny pod
   koniec i czy dziecko rozumie, że to zadanie do wykonania.
3. Czy nitkowanie „do ostatniej szczeliny" nie frustruje na tablecie — palec
   jest grubszy od kursora myszy i ostatnie szczeliny przy trzonowcach mogą
   być trudne do trafienia.
4. Czy 4 sekundy płukania i 2,5 sekundy ciszy po nim dają dobre domknięcie.

---

## Zmierzony rytm mycia

Nie dobierałem tych liczb na wyczucie. `node scripts/diag-tempo.mjs` mierzy,
po ilu sekundach spokojnego szorowania zabrudzenie jednej strony ćwiartki
spada poniżej kolejnych progów:

```
<= 0,20  ->   7,3 s        <= 0,07  ->  21,7 s
<= 0,15  ->   7,3 s        <= 0,05  ->  26,2 s
<= 0,10  ->  13,0 s        <= 0,03  ->  35,1 s
```

`node scripts/diag-rytm.mjs` gra całą fazę mycia skutecznie (szoruje tam, gdzie
naprawdę jest brud) i wypisuje odstępy między obrotami buzi:

```
strona: outer -> +14,7 s -> inner -> +15,5 s -> [ćwiartka 2]
                 +19,1 s -> inner -> +17,1 s -> [ćwiartka 3]
                 +14,0 s -> inner -> +28,1 s -> [ćwiartka 4]
                 +14,0 s -> inner -> +24,8 s -> sprawdzanie farbką
Łącznie mycie: 146 s
```

Czyli: obrót buzi nie częściej niż co 14 sekund, ćwiartka 30–42 sekundy, całe
mycie około dwóch i pół minuty przy dokładnej pracy. Dla porównania: przed
poprawką strona potrafiła się przełączyć po 6 sekundach.

---

## Stan weryfikacji

Pełna runda bez ani jednego kliknięcia „Dalej"
(`node scripts/przebieg-e2e.mjs`, w czasie rzeczywistym):

```
paste 1,0 s -> brush 168,6 s -> disclose 20,0 s -> floss 75,1 s
   -> tongue 18,7 s -> rinse 6,6 s (4 s wody + 2,5 s ciszy) -> wynik
czystość po myciu 63,1% -> na wyniku 64,3% (nie spada)
błędy konsoli: brak
```

Etap języka skończył się **wykonaniem zadania** (18,7 s przy limicie 40 s) —
automat usunął wszystkie stworki. Mycie i nitkowanie doszły do bezpieczników,
bo skrypt nie potrafi myć zębów tak jak dziecko: wodzi kursorem po okręgu,
zamiast celować w brud.

Pozostałe zestawy: `verify-voice-and-paste.mjs` (25 sprawdzeń), `smoke-test.mjs`
(21 sprawdzeń na trzech rozdzielczościach), `audit-przebieg.mjs` (komplet
nagrań) — wszystkie przechodzą.
