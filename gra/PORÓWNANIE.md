# Dwie wersje Wiewiórki Julii

Porównanie opieram na dokumentacji i kodzie z `zrodlo-claude/src` oraz na testach mojej wersji w Node. Nie prowadziłem badania z dziećmi ani porównawczych pomiarów obu wersji w przeglądarce. Korzyści dla dziecka poniżej są założeniami do sprawdzenia.

## Co zmieniłem i dlaczego

| Obszar | Wersja Claude’a | Wersja Codex |
| --- | --- | --- |
| Tempo | `GameSession` ma minimum czasu oraz limit 42 s na ćwiartkę. Limity mogą doprowadzić do kolejnego etapu także bez ukończenia zadania. | Każdy ząb z osobna wymaga ruchu. Gra czeka na dziecko. Nie ma utraty efektów ani pochwały za pozostawione szczeliny. |
| Cel | Zabrudzenia są rozłożone na maskach, a osad podczas mycia może wracać. | Widać pięć wyróżnionych zębów, plamy maleją, czyste zęby się uśmiechają. Dziecko może policzyć, co jeszcze zostało. |
| Farbowanie | Po szczotkowaniu jest osobny etap sprawdzania, domyślnie 20 s. | Nagranie o farbce wybrzmiewa podczas pierwszej ćwiartki. Wszystkie plamy trzeba usunąć na bieżąco, więc odpada powtórna kontrola. |
| Nitka | `MouthSimulation.updateFlossing` dopuszcza odchylenie w poziomie o 18 jednostek oryginalnej sceny. | Na planszy o szerokości 1100 jednostek nitka trafia z odległości do 58 jednostek w poziomie i trzyma szczelinę podczas ruchu. Po przerwie tolerancja rośnie. |
| Podpowiedź | Oryginał wskazuje zabrudzone miejsce i używa głosu. | Dodałem pokaz toru ruchu narzędzia i rączkę. Dymek powtarza instrukcję na życzenie. Jest tylko jedno aktywne narzędzie. |
| Głos | Część potwierdzeń poprzedza przejście o stałe 2,5 s. Zmiana zadania może przerwać trwającą wypowiedź. | Normalnie czekam na faktyczny koniec odtwarzania. Wyciszenie, błąd lub zawieszenie odtwarzacza mają osobną obsługę. W etapie „Wypluj pianę” instrukcję pokazuje dymek. Kwestia `spitFoam` czeka na nagranie. |
| Woda i pasta | Płukanie kończy grę, a zapas pasty może się wyczerpać. | Płukanie pojawia się tylko na początku. Jedna porcja pasty wystarcza do końca. Po oczyszczeniu języka dziecko jednym stuknięciem pomaga Julii wypluć pianę do umywalki. Dopiero wtedy dostaje naklejkę. To ćwiczenie wypluwania nadmiaru pasty z fluorem bez płukania ust. |
| Postać i nagrody | Mała Julia obok osobnego modelu buzi, gwiazdki, tabela i naklejki. | Autorska postać z leśnej polany wypełnia ekran. Gracz myje zęby bezpośrednio Julii. W nagrodę dostaje jedną z sześciu naklejek z żołędziami. Nie ma oceny za szybkość. |
| Uruchomienie | Źródła wymagają narzędzi do budowania. Dostarczony gotowy HTML działa z dysku. | Edytowane pliki są jednocześnie wersją do uruchomienia. Testy korzystają wyłącznie z Node. |

W obu wersjach kod opisuje 20 zębów, 4 ćwiartki i po 9 szczelin na łuk. W części dokumentacji Claude’a pojawia się 19 szczelin. W porównaniu przyjąłem 18 zgodnie z funkcją `buildGaps` w `domain/regions.ts`.

## W czym oryginał ma przewagę

- Maski pikselowe w oryginale dają precyzyjniejszy ślad włosia. Tutaj ruch przy zębie zmniejsza całą jego plamkę. Dziecko nie musi dotrzeć do każdego brzegu.
- Oryginalny analizator uwzględnia skręt toru i kierunek wymiatania. Tutaj rozpoznaję przedłużone ruchy poziome i pokazuję poprawkę. Brak pełnej klasyfikacji kółek i kierunku ruchu.
- W oryginale dorosły może użyć przycisku „Dalej”. Tutaj można wstrzymać grę albo ją zakończyć. Przy trudnościach motorycznych dokończenie wszystkich zadań może wymagać pomocy dorosłego.
- Claude ma kalendarz, podział na poranek i wieczór, tryby trudności w konfiguracji i bogatsze statystyki. Mój album pokazuje wyłącznie osiągnięcia w grze.
- Pojedynczy plik HTML Claude’a łatwiej przesłać. Moja wersja wymaga zachowania katalogu z zasobami.
- Oryginał zawiera skrypty testów przeglądarkowych i korzysta z TypeScript. Moje testy są łatwe do uruchomienia offline, lecz nie mierzą płynności i nie weryfikują zachowania prawdziwej przeglądarki.

## Co sprawdziłbym w próbie z dzieckiem

Czy po demonstracji dziecko samodzielnie rozpoczyna ruch nitką, czy rozpoznaje stronę języka i czy po dwóch ćwiartkach nadal chce myć. Obie wersje pokazują przód i stronę języka. Osobne ćwiczenie powierzchni żujących wymagałoby dodatkowego widoku i instrukcji głosowej.
