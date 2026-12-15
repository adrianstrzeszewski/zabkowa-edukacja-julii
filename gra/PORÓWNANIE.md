# Obecna i poprzednia wersja Wiewiórki Julii

Porównanie opiera się na dokumentacji i kodzie poprzedniej wersji (gałąź `archiwum-wersja-claude`, katalog `src/`) oraz na testach obecnej wersji w Node. Nie prowadzono badania z dziećmi ani porównawczych pomiarów obu wersji w przeglądarce. Korzyści dla dziecka poniżej są założeniami do sprawdzenia.

## Co się zmieniło i dlaczego

| Obszar | Poprzednia wersja (TypeScript) | Obecna wersja |
| --- | --- | --- |
| Tempo | `GameSession` ma minimum czasu oraz limit 42 s na ćwiartkę. Limity mogą doprowadzić do kolejnego etapu także bez ukończenia zadania. | Każdy ząb z osobna wymaga ruchu. Gra czeka na dziecko. Nie ma utraty efektów ani pochwały za pozostawione szczeliny. |
| Cel | Zabrudzenia są rozłożone na maskach, a osad podczas mycia może wracać. | Widać pięć wyróżnionych zębów, plamy maleją, czyste zęby się uśmiechają. Dziecko może policzyć, co jeszcze zostało. |
| Farbowanie | Po szczotkowaniu jest osobny etap sprawdzania, domyślnie 20 s. | Nagranie o farbce wybrzmiewa podczas pierwszej ćwiartki. Wszystkie plamy trzeba usunąć na bieżąco, więc odpada powtórna kontrola. |
| Nitka | `MouthSimulation.updateFlossing` dopuszcza odchylenie w poziomie o 18 jednostek oryginalnej sceny. | Na planszy o szerokości 1100 jednostek nitka trafia z odległości do 58 jednostek w poziomie i trzyma szczelinę podczas ruchu. Po przerwie tolerancja rośnie. |
| Podpowiedź | Wskazuje zabrudzone miejsce i używa głosu. | Pokaz toru ruchu narzędzia i rączkę. Dymek powtarza instrukcję na życzenie. Jest tylko jedno aktywne narzędzie. |
| Głos | Część potwierdzeń poprzedza przejście o stałe 2,5 s. Zmiana zadania może przerwać trwającą wypowiedź. | Normalnie gra czeka na faktyczny koniec odtwarzania. Wyciszenie, błąd lub zawieszenie odtwarzacza mają osobną obsługę. W etapie „Wypluj pianę” instrukcję pokazuje dymek. Kwestia `spitFoam` czeka na nagranie. |
| Woda i pasta | Płukanie kończy grę, a zapas pasty może się wyczerpać. | Płukanie pojawia się tylko na początku. Jedna porcja pasty wystarcza do końca. Po oczyszczeniu języka dziecko jednym stuknięciem pomaga Julii wypluć pianę do umywalki. Dopiero wtedy dostaje naklejkę. To ćwiczenie wypluwania nadmiaru pasty z fluorem bez płukania ust. |
| Postać i nagrody | Mała Julia obok osobnego modelu buzi, gwiazdki, tabela i naklejki. | Autorska postać z leśnej polany wypełnia ekran. Gracz myje zęby bezpośrednio Julii. W nagrodę dostaje jedną z sześciu naklejek z żołędziami. Nie ma oceny za szybkość. |
| Uruchomienie | Źródła wymagają narzędzi do budowania. Dostarczony gotowy HTML działa z dysku. | Edytowane pliki są jednocześnie wersją do uruchomienia. Testy korzystają wyłącznie z Node. |

W obu wersjach kod opisuje 20 zębów, 4 ćwiartki i po 9 szczelin na łuk. W części dokumentacji poprzedniej wersji pojawia się 19 szczelin. W porównaniu przyjęto 18 zgodnie z funkcją `buildGaps` w `domain/regions.ts`.

## W czym poprzednia wersja ma przewagę

- Maski pikselowe w oryginale dają precyzyjniejszy ślad włosia. Tutaj ruch przy zębie zmniejsza całą jego plamkę. Dziecko nie musi dotrzeć do każdego brzegu.
- Oryginalny analizator uwzględnia skręt toru i kierunek wymiatania. Tutaj rozpoznaję przedłużone ruchy poziome i pokazuję poprawkę. Brak pełnej klasyfikacji kółek i kierunku ruchu.
- W oryginale dorosły może użyć przycisku „Dalej”. Tutaj można wstrzymać grę albo ją zakończyć. Przy trudnościach motorycznych dokończenie wszystkich zadań może wymagać pomocy dorosłego.
- Poprzednia wersja ma kalendarz, podział na poranek i wieczór, tryby trudności w konfiguracji i bogatsze statystyki. Obecny album pokazuje wyłącznie osiągnięcia w grze.
- Pojedynczy plik HTML poprzedniej wersji łatwiej przesłać. Obecna wersja wymaga zachowania katalogu z zasobami.
- Poprzednia wersja zawiera skrypty testów przeglądarkowych i korzysta z TypeScript. Obecne testy są łatwe do uruchomienia offline, lecz nie mierzą płynności i nie weryfikują zachowania prawdziwej przeglądarki.

## Co sprawdzić w próbie z dzieckiem

Czy po demonstracji dziecko samodzielnie rozpoczyna ruch nitką, czy rozpoznaje stronę języka i czy po dwóch ćwiartkach nadal chce myć. Obie wersje pokazują przód i stronę języka. Osobne ćwiczenie powierzchni żujących wymagałoby dodatkowego widoku i instrukcji głosowej.
