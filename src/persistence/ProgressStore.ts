/**
 * Trwały postęp dziecka.
 *
 * ZASADA NADRZĘDNA — OCHRONA DANYCH
 * ---------------------------------
 * Produkt jest kierowany do dzieci, więc obowiązuje tu zaostrzony reżim RODO
 * (art. 8) i zasada minimalizacji danych (art. 5 ust. 1 lit. c). Dlatego:
 *
 *  - zapisujemy WYŁĄCZNIE dane o rozgrywce: gwiazdki, naklejki, daty myć,
 *  - nie zbieramy imienia, wieku, adresu e-mail ani żadnego identyfikatora,
 *  - nic nie opuszcza urządzenia — brak wysyłki na serwer, brak analityki,
 *  - `localStorage` jest przypisany do przeglądarki, nie do osoby,
 *  - cały zapis da się usunąć jednym wywołaniem `clear()`.
 *
 * Jeśli kiedykolwiek pojawi się konto albo synchronizacja między urządzeniami,
 * TO jest miejsce, w którym trzeba zacząć od analizy podstawy prawnej i zgody
 * rodzica — a nie dokładać pól "przy okazji".
 */

/** Wersja schematu — pozwala bezpiecznie zmigrować lub odrzucić stary zapis. */
const SCHEMA_VERSION = 1;
const STORAGE_KEY = 'wiewiorka-julia.progress.v1';

/** Pora dnia mycia — podstawa nawyku "rano i wieczorem". */
export type BrushingSlot = 'morning' | 'evening';

export interface DayRecord {
  /** Data w formacie YYYY-MM-DD, czas lokalny. */
  readonly date: string;
  readonly morning: boolean;
  readonly evening: boolean;
}

export interface ProgressData {
  readonly version: number;
  readonly totalSessions: number;
  readonly bestStars: number;
  readonly stickers: readonly string[];
  readonly days: readonly DayRecord[];
  readonly soundEnabled: boolean;
}

const EMPTY: ProgressData = {
  version: SCHEMA_VERSION,
  totalSessions: 0,
  bestStars: 0,
  stickers: [],
  days: [],
  soundEnabled: true,
  // Synteza mowy jest DOMYŚLNIE WYŁĄCZONA. Systemowy głos brzmi
  // mechanicznie i psuje postać; dopóki nie ma nagranej paczki głosowej,
  // lepiej milczeć niż mówić robotem. Nagrania MP3 grają niezależnie
  // od tego ustawienia.
};

/** Ile dni historii trzymamy. Więcej nie jest do niczego potrzebne. */
const MAX_DAYS = 60;

/** Granica poranka/wieczoru — 15:00 czasu lokalnego. */
const EVENING_HOUR = 15;

function todayKey(now: Date): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function slotForTime(now: Date): BrushingSlot {
  return now.getHours() >= EVENING_HOUR ? 'evening' : 'morning';
}

export class ProgressStore {
  private data: ProgressData = EMPTY;
  private available = true;

  constructor() {
    this.data = this.read();
  }

  get snapshot(): ProgressData {
    return this.data;
  }

  /**
   * Zapisuje zakończoną sesję.
   * @returns identyfikator przyznanej naklejki albo `null`
   */
  recordSession(stars: number, now: Date = new Date()): string | null {
    const date = todayKey(now);
    const slot = slotForTime(now);

    const days = [...this.data.days];
    const existingIndex = days.findIndex((entry) => entry.date === date);
    const existing = existingIndex >= 0 ? days[existingIndex]! : { date, morning: false, evening: false };
    const updated: DayRecord = { ...existing, [slot]: true };

    if (existingIndex >= 0) days[existingIndex] = updated;
    else days.push(updated);

    // Przycinamy historię od najstarszej strony.
    const trimmed = days.slice(-MAX_DAYS);

    const candidate = this.pickSticker(stars, trimmed);
    // Nagradzamy tylko naklejką, której dziecko jeszcze nie ma — powtórka
    // tej samej nagrody dewaluuje cały system.
    const isNew = candidate !== null && !this.data.stickers.includes(candidate);

    this.data = {
      ...this.data,
      totalSessions: this.data.totalSessions + 1,
      bestStars: Math.max(this.data.bestStars, stars),
      days: trimmed,
      stickers: isNew ? [...this.data.stickers, candidate] : this.data.stickers,
    };
    this.write();

    return isNew ? candidate : null;
  }

  setSoundEnabled(enabled: boolean): void {
    this.data = { ...this.data, soundEnabled: enabled };
    this.write();
  }

  /** Liczba kolejnych dni, w których dziecko umyło zęby co najmniej raz. */
  get streak(): number {
    if (this.data.days.length === 0) return 0;

    const sorted = [...this.data.days].sort((a, b) => (a.date < b.date ? 1 : -1));
    let streak = 0;
    const cursor = new Date();

    for (const record of sorted) {
      if (record.date !== todayKey(cursor)) break;
      if (!record.morning && !record.evening) break;
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }

  /** Ostatnie `count` dni w kolejności chronologicznej — na pasek kalendarza. */
  recentDays(count: number, now: Date = new Date()): DayRecord[] {
    const result: DayRecord[] = [];
    const cursor = new Date(now);
    cursor.setDate(cursor.getDate() - (count - 1));

    for (let i = 0; i < count; i += 1) {
      const key = todayKey(cursor);
      const found = this.data.days.find((entry) => entry.date === key);
      result.push(found ?? { date: key, morning: false, evening: false });
      cursor.setDate(cursor.getDate() + 1);
    }
    return result;
  }

  /** Usuwa cały zapis — realizacja prawa do bycia zapomnianym. */
  clear(): void {
    this.data = EMPTY;
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      this.available = false;
    }
  }

  // ---------------------------------------------------------------- prywatne

  private pickSticker(stars: number, days: readonly DayRecord[]): string | null {
    const today = days[days.length - 1];
    if (today?.morning && today.evening) return 'sticker.twiceADay';
    if (stars >= 3) return 'sticker.perfect';
    if (this.data.totalSessions + 1 >= 5) return 'sticker.fiveSessions';
    if (stars >= 2) return 'sticker.good';
    return null;
  }

  private read(): ProgressData {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return EMPTY;

      const parsed = JSON.parse(raw) as Partial<ProgressData>;
      // Nieznana wersja schematu: zaczynamy od zera zamiast ryzykować
      // interpretację danych, których nie rozumiemy.
      if (parsed.version !== SCHEMA_VERSION) return EMPTY;

      return {
        version: SCHEMA_VERSION,
        totalSessions: Number(parsed.totalSessions) || 0,
        bestStars: Number(parsed.bestStars) || 0,
        stickers: Array.isArray(parsed.stickers) ? parsed.stickers.map(String) : [],
        days: Array.isArray(parsed.days)
          ? parsed.days
              .filter((entry): entry is DayRecord => typeof entry?.date === 'string')
              .map((entry) => ({
                date: entry.date,
                morning: Boolean(entry.morning),
                evening: Boolean(entry.evening),
              }))
          : [],
        soundEnabled: parsed.soundEnabled !== false,
      };
    } catch {
      // Tryb prywatny, wyłączone ciasteczka, uszkodzony wpis — gra ma działać mimo to.
      this.available = false;
      return EMPTY;
    }
  }

  private write(): void {
    if (!this.available) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      this.available = false;
    }
  }
}
