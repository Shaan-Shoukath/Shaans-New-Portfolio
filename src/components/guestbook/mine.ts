import type { GuestbookEntry } from "@/lib/types";

/**
 * The visitor's own marks, kept in localStorage so they see their doodle on the
 * wall straight away while it waits for approval. Nobody else sees these.
 */
const KEY = "bench-guestbook-mine";
const EVENT = "guestbook:mine";
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export function readMineRaw(): string {
  try {
    return localStorage.getItem(KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

export function parseMine(raw: string, approvedIds: string[]): GuestbookEntry[] {
  try {
    const list = JSON.parse(raw) as GuestbookEntry[];
    if (!Array.isArray(list)) return [];
    const now = Date.now();
    return list.filter(
      (e) =>
        e &&
        typeof e.id === "string" &&
        typeof e.name === "string" &&
        Array.isArray(e.strokes) &&
        !approvedIds.includes(e.id) && now - Date.parse(e.created_at) < MAX_AGE_MS
    );
  } catch {
    return [];
  }
}

export function addMine(entry: GuestbookEntry) {
  try {
    const list = parseMine(readMineRaw(), []);
    localStorage.setItem(KEY, JSON.stringify([entry, ...list].slice(0, 6)));
  } catch {
    // Private mode or full storage: the mark is still saved on the server.
  }
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeMine(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}
