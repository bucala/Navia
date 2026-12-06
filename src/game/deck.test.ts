import { describe, expect, it } from 'vitest';
import { STARTER_DECK } from './cards';
import { DECK_MIN, MAX_COPIES, summarizeDeck, validateDeck } from './deck';
import { ELO_START, eloDelta } from './elo';

describe('validateDeck', () => {
  it('accepts the starter deck', () => {
    expect(validateDeck(STARTER_DECK)).toBeNull();
  });

  it('rejects too small and too large decks', () => {
    expect(validateDeck(STARTER_DECK.slice(0, DECK_MIN - 1))?.code).toBe('deckTooSmall');
    expect(validateDeck([...STARTER_DECK, ...STARTER_DECK])?.code).toBe('deckTooBig');
  });

  it('rejects unknown cards and too many copies', () => {
    expect(validateDeck([...STARTER_DECK.slice(0, 14), 'falosna_karta'])?.code).toBe('deckUnknownCard');
    const tooMany = [...STARTER_DECK.slice(0, DECK_MIN - MAX_COPIES - 1), 'gorila', 'gorila', 'gorila'];
    expect(validateDeck(tooMany)?.code).toBe('deckTooManyCopies');
  });

  it('rejects malformed runtime payloads instead of throwing', () => {
    expect(validateDeck(null)?.code).toBe('deckInvalid');
    expect(validateDeck({ cards: STARTER_DECK })?.code).toBe('deckInvalid');
    expect(validateDeck([...STARTER_DECK.slice(0, -1), 42])?.code).toBe('deckInvalid');
  });
});

describe('eloDelta', () => {
  it('gives 16 points for an even match (K=32)', () => {
    expect(eloDelta(ELO_START, ELO_START)).toBe(16);
  });

  it('rewards upsets more than expected wins, never below 1', () => {
    const underdogWin = eloDelta(800, 1200);
    const favouriteWin = eloDelta(1200, 800);
    expect(underdogWin).toBeGreaterThan(favouriteWin);
    expect(eloDelta(2400, 800)).toBeGreaterThanOrEqual(1);
  });
});

describe('summarizeDeck', () => {
  it('groups copies cheapest first and counts the curve, types and average cost', () => {
    const summary = summarizeDeck(['megadrak', 'salamandra', 'pekelne_zaklinadlo', 'salamandra', 'neexistuje']);
    expect(summary.entries).toEqual([
      { id: 'salamandra', count: 2 },
      { id: 'pekelne_zaklinadlo', count: 1 },
      { id: 'megadrak', count: 1 },
    ]);
    // salamandra 2 ×2, zaklínadlo 3, megadrak 6 (in the "6+" bucket)
    expect(summary.curve).toEqual([0, 0, 2, 1, 0, 0, 1]);
    expect(summary).toMatchObject({ units: 3, spells: 1, averageCost: 13 / 4 });
  });

  it('handles an empty deck', () => {
    expect(summarizeDeck([])).toMatchObject({ entries: [], units: 0, spells: 0, averageCost: 0 });
  });
});
