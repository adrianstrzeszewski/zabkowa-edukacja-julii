/**
 * Minimalna, w pełni otypowana szyna zdarzeń.
 *
 * Cel architektoniczny: domena (symulacja) nie zna warstwy prezentacji.
 * Zamiast wywoływać HUD czy audio bezpośrednio, publikuje zdarzenia —
 * dzięki temu można dołożyć np. analitykę albo panel rodzica bez zmiany
 * logiki gry (Open/Closed Principle).
 */
export type Listener<T> = (payload: T) => void;

export class EventBus<EventMap extends Record<string, unknown>> {
  private readonly listeners = new Map<keyof EventMap, Set<Listener<never>>>();

  /** Rejestruje słuchacza. Zwraca funkcję wyrejestrowującą. */
  on<K extends keyof EventMap>(event: K, listener: Listener<EventMap[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener as Listener<never>);
    return () => this.off(event, listener);
  }

  off<K extends keyof EventMap>(event: K, listener: Listener<EventMap[K]>): void {
    this.listeners.get(event)?.delete(listener as Listener<never>);
  }

  emit<K extends keyof EventMap>(event: K, payload: EventMap[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    // Kopia chroni przed modyfikacją zbioru w trakcie iteracji
    // (słuchacz może się wyrejestrować w reakcji na zdarzenie).
    for (const listener of [...set]) {
      (listener as Listener<EventMap[K]>)(payload);
    }
  }

  /** Usuwa wszystkich słuchaczy — wywoływane przy niszczeniu instancji gry. */
  clear(): void {
    this.listeners.clear();
  }
}
