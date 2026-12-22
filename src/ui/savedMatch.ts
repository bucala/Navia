/**
 * Keeps an unfinished offline match on this device, so leaving to the menu,
 * a reload or the phone killing the app does not throw the game away.
 */
import { CARDS } from '../game/cards';
import type { GameState } from '../game/types';
import type { DeckChoice } from './DeckPicker';

export type OfflineMode = 'ai' | 'local';

export interface SavedMatch {
  state: GameState;
  /** Deck choices, so a rematch after resuming still uses them. */
  decks: [DeckChoice, DeckChoice];
}

/** Bump whenever GameState changes shape; older saves are then dropped. */
const VERSION = 1;
const key = (mode: OfflineMode) => `navia-saved-${mode}`;

export function saveMatch(mode: OfflineMode, match: SavedMatch): void {
  try {
    if (match.state.winner) localStorage.removeItem(key(mode));
    else localStorage.setItem(key(mode), JSON.stringify({ version: VERSION, ...match }));
  } catch {
    // Storage full or blocked — the match just isn't resumable.
  }
}

export function loadMatch(mode: OfflineMode): SavedMatch | null {
  try {
    const saved = JSON.parse(localStorage.getItem(key(mode)) ?? 'null') as (SavedMatch & { version: number }) | null;
    if (!saved || saved.version !== VERSION || saved.state.winner || !cardsKnown(saved.state)) return null;
    return { state: saved.state, decks: saved.decks };
  } catch {
    return null;
  }
}

export function clearMatch(mode: OfflineMode): void {
  try {
    localStorage.removeItem(key(mode));
  } catch {
    // Nothing stored, nothing to clear.
  }
}

/** A save from another release may name cards this one doesn't have. */
function cardsKnown(state: GameState): boolean {
  return Object.values(state.players).every((player) =>
    [
      ...player.hand,
      ...player.deck,
      ...player.lanes.vanguard.flatMap((unit) => (unit ? [unit.cardId] : [])),
      ...player.lanes.sanctum.flatMap((unit) => (unit ? [unit.cardId] : [])),
    ].every((id) => id in CARDS),
  );
}
