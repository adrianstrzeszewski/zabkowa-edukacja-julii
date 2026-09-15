import { GAME_CONFIG } from '../config/gameConfig';
import { clamp01, damp, normalize } from '../core/math';

/**
 * Stan szczoteczki w przestrzeni projektowej.
 *
 * Klasa celowo nie zna zdarzeń DOM — dostaje gotową pozycję docelową
 * i informację o kontakcie. Dzięki temu tę samą logikę można napędzić
 * myszą, dotykiem, rysikiem, a w przyszłości nagraniem do samouczka.
 */
export class BrushModel {
  /** Wygładzona pozycja główki — to nią czyścimy. */
  x = 640;
  y = 640;
  /** Pozycja z poprzedniego kroku symulacji; odcinek między nimi to ślad szczotkowania. */
  previousX = 640;
  previousY = 640;

  /** Pozycja zadana przez wskaźnik (przed wygładzeniem). */
  private targetX = 640;
  private targetY = 640;

  /** Czy szczoteczka dotyka powierzchni (przycisk wciśnięty / palec na ekranie). */
  contact = false;

  /** Prędkość główki w px/s. */
  speed = 0;

  /** Droga przebyta w ostatnim kroku symulacji (px przestrzeni projektowej). */
  travelled = 0;

  /** Znormalizowana energia ruchu 0..1 — steruje dźwiękiem i cząsteczkami. */
  intensity = 0;

  /** Kąt pochylenia rysowanej szczoteczki (radiany). */
  tilt = 0;

  /**
   * Zapas pasty na włosiu, 0..1.
   *
   * Zużywa się proporcjonalnie do przebytej drogi — czyli do faktycznej pracy,
   * a nie do upływu czasu. Gdy spadnie do zera, trzeba wrócić do tubki.
   */
  pasteCharge = 0;

  /** Krycie animowanej "kropli" pasty na włosiu — wyłącznie do renderu. */
  pasteVisual = 0;

  get radius(): number {
    return GAME_CONFIG.brush.radius;
  }

  get hasPaste(): boolean {
    return this.pasteCharge > GAME_CONFIG.paste.minimumUsableCharge;
  }

  get pasteRunningLow(): boolean {
    return this.pasteCharge < GAME_CONFIG.paste.lowChargeWarning;
  }

  /** Nakłada pastę; wywoływane, gdy włosie dotyka wylotu tubki. */
  loadPaste(dt: number): void {
    this.pasteCharge = clamp01(this.pasteCharge + GAME_CONFIG.paste.loadRatePerSecond * dt);
  }

  /**
   * Zużywa pastę proporcjonalnie do przebytej drogi w przestrzeni projektowej,
   * ale nie szybciej niż `maxConsumptionPerSecond`.
   *
   * Limit na sekundę jest tu celowo: bez niego szarpany ruch myszą zużywał
   * ładunek kilka razy szybciej niż spokojne szczotkowanie, przez co dziecko
   * co chwilę wracało do tubki zamiast myć zęby.
   */
  consumePaste(distance: number, dt: number): void {
    if (this.pasteCharge <= 0) return;
    const byDistance = distance * GAME_CONFIG.paste.consumptionPerPixel;
    const cap = GAME_CONFIG.paste.maxConsumptionPerSecond * dt;
    this.pasteCharge = clamp01(this.pasteCharge - Math.min(byDistance, cap));
  }

  /** Ustawia cel; `fromTouch` włącza przesunięcie spod palca. */
  setTarget(x: number, y: number, fromTouch: boolean): void {
    this.targetX = x;
    this.targetY = y + (fromTouch ? GAME_CONFIG.brush.touchOffsetY : 0);
  }

  setContact(contact: boolean): void {
    this.contact = contact;
  }

  /** Natychmiastowe przeniesienie bez interpolacji — na start rundy i po utracie wskaźnika. */
  teleport(x: number, y: number): void {
    this.x = this.previousX = this.targetX = x;
    this.y = this.previousY = this.targetY = y;
    this.speed = 0;
    this.intensity = 0;
  }

  update(dt: number): void {
    this.previousX = this.x;
    this.previousY = this.y;

    const halfLife = GAME_CONFIG.brush.followHalfLife;
    this.x = damp(this.x, this.targetX, halfLife, dt);
    this.y = damp(this.y, this.targetY, halfLife, dt);

    const dx = this.x - this.previousX;
    const dy = this.y - this.previousY;
    const travelled = Math.hypot(dx, dy);
    this.travelled = travelled;
    this.speed = dt > 0 ? travelled / dt : 0;

    const targetIntensity = this.contact
      ? clamp01(normalize(this.speed, 30, GAME_CONFIG.brush.referenceSpeed))
      : 0;
    this.intensity = damp(this.intensity, targetIntensity, 0.06, dt);

    this.pasteVisual = damp(this.pasteVisual, this.pasteCharge, 0.12, dt);

    // Szczoteczka odchyla się w stronę ruchu — subtelnie, żeby nie wirowała.
    if (travelled > 0.5) {
      const desiredTilt = Math.atan2(dy, dx) * 0.12;
      this.tilt = damp(this.tilt, desiredTilt, 0.12, dt);
    } else {
      this.tilt = damp(this.tilt, 0, 0.25, dt);
    }
  }
}
