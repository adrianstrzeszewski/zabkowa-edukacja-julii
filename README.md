# Ząbkowa edukacja Julii

Edukacyjna gra przeglądarkowa ucząca dzieci prawidłowego mycia zębów, z
Wiewiórką Julią — maskotką [Fundacji Wiewiórki Julii](https://wiewiorkajulia.pl).
Działa na komputerze, tablecie i telefonie, bez instalacji i bez zaplecza
serwerowego.

**▶ Graj: https://adrianstrzeszewski.github.io/zabkowa-edukacja-julii/**

Dla kogo: dzieci 3–6 lat, które jeszcze nie czytają. Stąd cała instrukcja idzie
głosem, a nie napisami.

---

## Przebieg gry

Płukanie wodą → pasta → szczotkowanie 4 ćwiartek (strona zewnętrzna i wewnętrzna)
→ nitkowanie → język → **wypluj pianę (bez płukania)** → naklejka.

Płukanie jest tylko na początku: po myciu pastą z fluorem zalecenia mówią, żeby
nadmiar pasty wypluć, a ust nie płukać (pacjent.gov.pl; Zakład Stomatologii
Dziecięcej WUM). Szczegóły mechaniki i decyzji projektowych: [`gra/README.md`](gra/README.md),
porównanie z poprzednią wersją: [`gra/PORÓWNANIE.md`](gra/PORÓWNANIE.md),
kwestie lektorskie do nagrania: [`gra/DO-NAGRANIA.md`](gra/DO-NAGRANIA.md).

---

## Uruchomienie i testy

Gra jest statyczna — wystarczy otworzyć `gra/index.html` w przeglądarce
(działa też z dysku, bez serwera). Testy (sam Node.js, bez zależności):

```bash
cd gra
node tests/game.test.js   # logika i narracja
node tests/round.js       # symulacja pełnej rundy
node tests/ui.js          # interfejs na modelu DOM
node tests/voice.js       # obecność i poprawność nagrań MP3
```

## Publikacja

Strona publikuje się sama przy każdym pushu do gałęzi `main`
(`.github/workflows/deploy.yml` → GitHub Pages). CI najpierw uruchamia testy;
jeśli któryś nie przejdzie, opublikowana gra się nie zmienia. Ręczne
wypchnięcie publikacji: zakładka **Actions** → *Publikacja gry na GitHub Pages*
→ **Run workflow**.

Poprzednia wersja gry (TypeScript + Vite) jest zachowana pod tagiem
`wersja-claude-2026-09`, a jej dokumentacja w `docs/archiwum-wersja-claude/`.

---

## Prawa

Postać Wiewiórki Julii, nagrania lektorskie i materiały edukacyjne należą do
**Fundacji Wiewiórki Julii**. Kod gry powstał na potrzeby Fundacji. Repozytorium
jest publiczne, żeby grę dało się otworzyć jednym linkiem — nie oznacza to zgody
na wykorzystanie maskotki ani nagrań poza projektami Fundacji.
