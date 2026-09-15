import './styles/game.css';
import { GameApp } from './GameApp';

/**
 * Punkt wejścia.
 *
 * Celowo minimalny: znajduje kontener, tworzy aplikację, uruchamia pętlę.
 * Cała reszta jest złożona w {@link GameApp}, dzięki czemu grę da się osadzić
 * w dowolnej stronie — także kilka razy na jednej — bez globalnego stanu.
 */

function mount(): void {
  const root = document.getElementById('game-root');
  if (!root) {
    console.error('Nie znaleziono kontenera #game-root — gra nie została uruchomiona.');
    return;
  }

  try {
    const app = new GameApp(root);
    app.start();

    // Ułatwia diagnostykę na urządzeniu docelowym bez podpiętego debuggera.
    (window as unknown as { __wiewiorkaJulia?: GameApp }).__wiewiorkaJulia = app;
  } catch (error) {
    console.error('Nie udało się uruchomić gry:', error);
    root.innerHTML =
      '<p style="color:#fff;padding:32px;text-align:center;font-size:18px">' +
      'Ups! Gra nie uruchomiła się w tej przeglądarce. Spróbuj odświeżyć stronę.' +
      '</p>';
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mount, { once: true });
} else {
  mount();
}
