/**
 * Local copy of the player's saved decks, so the AI and hot-seat games can
 * offer them without waiting on the server (or without one, offline). The
 * server stays the source of truth: the copy is refreshed after login and
 * whenever the deck builder loads, saves or deletes a deck.
 */
import { validateDeck } from '../game/deck';

export interface SavedDeck {
  id: string;
  name: string;
  cards: string[];
}

const DECKS_KEY = 'navia-decks';

/** Keeps the well-formed decks that are still legal (cards can leave the game between versions). */
export function playableDecks(raw: unknown): SavedDeck[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((deck: Partial<SavedDeck> | null) =>
    deck && typeof deck.id === 'string' && typeof deck.name === 'string' && validateDeck(deck.cards) === null
      ? [{ id: deck.id, name: deck.name, cards: [...(deck.cards as string[])] }]
      : [],
  );
}

export function cachedDecks(): SavedDeck[] {
  try {
    return playableDecks(JSON.parse(localStorage.getItem(DECKS_KEY) ?? '[]'));
  } catch {
    return [];
  }
}

export function cacheDecks(decks: SavedDeck[]): void {
  try {
    localStorage.setItem(DECKS_KEY, JSON.stringify(decks));
  } catch {
    // Storage full or blocked — the games fall back to the starter deck.
  }
}
