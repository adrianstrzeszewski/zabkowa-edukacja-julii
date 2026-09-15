Nagrania kwestii Julii (MP3), po jednym na klucz z src/i18n/pl.ts.

Nazwa pliku = klucz kwestii, np. julia.needPaste.mp3

manifest.json NIE jest pisany ręcznie — powstaje z zawartości tego katalogu:

    npm run voice:manifest

(wywoływane automatycznie przy `npm run build` i `npm run build:single`).

Gra odtwarza wyłącznie nagrania z manifestu, więc brakujący plik nie generuje
błędów 404 w konsoli — ta jedna kwestia idzie wtedy przez awaryjną syntezę mowy.

Wymiana głosu: podmień pliki (te same nazwy) i przebuduj. Żadna zmiana w kodzie
nie jest potrzebna.

Pełna lista kwestii z tekstami: docs/skrypt-lektorski.md
