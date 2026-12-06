/**
 * Deck construction rules — shared by the deckbuilder UI and the
 * server-side validation in the Worker (never trust the client).
 * Errors are codes + params so the client can localize them.
 */
import { CARDS } from './cards';

export const DECK_MIN = 15;
export const DECK_MAX = 25;
export const MAX_COPIES = 2;

export interface DeckError {
  code: 'deckInvalid' | 'deckTooSmall' | 'deckTooBig' | 'deckUnknownCard' | 'deckTooManyCopies';
  params: Record<string, string | number>;
}

/** Returns an error descriptor, or null when the deck is legal. */
export function validateDeck(cards: unknown): DeckError | null {
  if (!Array.isArray(cards) || cards.some((card) => typeof card !== 'string')) {
    return { code: 'deckInvalid', params: {} };
  }
  if (cards.length < DECK_MIN) return { code: 'deckTooSmall', params: { n: DECK_MIN } };
  if (cards.length > DECK_MAX) return { code: 'deckTooBig', params: { n: DECK_MAX } };
  const counts = new Map<string, number>();
  for (const id of cards) {
    if (!CARDS[id]) return { code: 'deckUnknownCard', params: { card: id } };
    const count = (counts.get(id) ?? 0) + 1;
    if (count > MAX_COPIES) return { code: 'deckTooManyCopies', params: { card: id, n: MAX_COPIES } };
    counts.set(id, count);
  }
  return null;
}

/** Highest cost with its own mana-curve column; dearer cards share the last one ("6+"). */
export const CURVE_MAX = 6;

export interface DeckSummary {
  /** Distinct cards with their copy count, cheapest first. */
  entries: { id: string; count: number }[];
  /** Cards per cost: index 0 is cost 0, the last bucket is CURVE_MAX and above. */
  curve: number[];
  units: number;
  spells: number;
  averageCost: number;
}

/** What a deck is made of — for the deck previews. Unknown card ids are skipped. */
export function summarizeDeck(cards: string[]): DeckSummary {
  const known = cards.filter((id) => CARDS[id]);
  const counts = new Map<string, number>();
  for (const id of known) counts.set(id, (counts.get(id) ?? 0) + 1);
  const entries = [...counts]
    .map(([id, count]) => ({ id, count }))
    .sort((a, b) => CARDS[a.id].cost - CARDS[b.id].cost || a.id.localeCompare(b.id));
  const curve = Array<number>(CURVE_MAX + 1).fill(0);
  for (const id of known) curve[Math.min(CARDS[id].cost, CURVE_MAX)]++;
  const spells = known.filter((id) => CARDS[id].type === 'spell').length;
  const totalCost = known.reduce((sum, id) => sum + CARDS[id].cost, 0);
  return {
    entries,
    curve,
    units: known.length - spells,
    spells,
    averageCost: known.length ? totalCost / known.length : 0,
  };
}
