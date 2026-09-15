import { GAME_CONFIG } from '../config/gameConfig';
import { DENTITION_BOUNDS } from './dentition';

/**
 * Geometria rekwizytów sceny (tubka pasty, szklanka wody) i strefy interakcji.
 *
 * Wydzielone z konfiguracji, bo test trafienia jest logiką domenową i musi być
 * wspólny dla wejścia, symulacji i renderu — trzy różne "prawie takie same"
 * sprawdzenia to klasyczne źródło błędów typu "widzę tubkę, ale jej nie łapię".
 */

export const PASTE_TUBE = GAME_CONFIG.paste.tube;
export const WATER_GLASS = GAME_CONFIG.rinse.glass;

/** Wylot tubki — punkt, do którego dziecko przykłada szczoteczkę. */
export const NOZZLE = {
  x: PASTE_TUBE.x + PASTE_TUBE.width / 2,
  y: PASTE_TUBE.y,
} as const;

/** Środek jamy ustnej — cel przy płukaniu i punkt odniesienia dla podpowiedzi. */
export const MOUTH_CENTER = {
  x: (DENTITION_BOUNDS.minX + DENTITION_BOUNDS.maxX) / 2,
  y: (DENTITION_BOUNDS.minY + DENTITION_BOUNDS.maxY) / 2,
} as const;

export function isOverNozzle(x: number, y: number): boolean {
  return Math.hypot(x - NOZZLE.x, y - NOZZLE.y) <= PASTE_TUBE.nozzleRadius;
}

export function isOverMouth(x: number, y: number): boolean {
  return Math.hypot(x - MOUTH_CENTER.x, y - MOUTH_CENTER.y) <= GAME_CONFIG.rinse.pourRadius;
}
