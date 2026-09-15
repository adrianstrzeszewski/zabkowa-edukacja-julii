import { GAME_CONFIG } from '../config/gameConfig';
import { clamp01 } from '../core/math';

/**
 * Przeliczenie czystości na liczbę pokazywaną dziecku.
 *
 * DLACZEGO NIE POKAZUJEMY WARTOŚCI SUROWEJ
 * ----------------------------------------
 * Symulacja liczy pokrycie osadem w pikselach maski, na dwóch powierzchniach
 * dwudziestu zębów, przy czym osad narasta również w trakcie rundy. Suma tych
 * mechanizmów sprawia, że wartość surowa praktycznie nigdy nie dobija do 1 —
 * nawet po myciu wykonanym bez zarzutu zostaje kilka procent na styku maski i
 * krawędzi zęba. Dorosły potraktuje 96% jako sukces; dziecko, któremu
 * powiedziano „umyj dokładnie", widzi liczbę mniejszą od stu i czyta ją jako
 * porażkę, bo nie ma jak się domyślić, że setki nie da się osiągnąć.
 *
 * Dlatego wszystko powyżej `perfectCleanliness` pokazujemy jako 100%, a resztę
 * skalujemy liniowo do tego progu. Liczba nadal mierzy pracę dziecka — zmienia
 * się tylko to, gdzie leży „komplet".
 */
export function displayCleanliness(raw: number): number {
  return clamp01(raw / GAME_CONFIG.scoring.perfectCleanliness);
}
