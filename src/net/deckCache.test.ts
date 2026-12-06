import { describe, expect, it } from 'vitest';
import { STARTER_DECK } from '../game/cards';
import { createGame } from '../game/engine';
import { playableDecks } from './deckCache';

const lavaDeck = [
  ...['salamandra', 'ohnivak', 'mesha', 'lavovy_skriatok', 'pekelne_zaklinadlo', 'megadrak'].flatMap((id) => [id, id]),
  ...['kamenny_strazca', 'kamenny_strazca', 'nebesky_vrabec', 'nebesky_vrabec'],
];

describe('playableDecks', () => {
  it('keeps legal decks with their id, name and cards', () => {
    expect(playableDecks([{ id: 'd1', name: 'Láva', cards: lavaDeck, extra: true }])).toEqual([
      { id: 'd1', name: 'Láva', cards: lavaDeck },
    ]);
  });

  it('drops malformed entries and decks that break the rules', () => {
    const decks = playableDecks([
      null,
      { id: 'small', name: 'Malý', cards: lavaDeck.slice(0, 5) },
      { id: 'unknown', name: 'Starý', cards: [...lavaDeck.slice(1), 'odstranena_karta'] },
      { id: 'copies', name: 'Kópie', cards: [...lavaDeck, 'salamandra'] },
      { id: 42, name: 'Bez id', cards: lavaDeck },
      { id: 'ok', name: 'OK', cards: lavaDeck },
    ]);
    expect(decks.map((d) => d.id)).toEqual(['ok']);
  });

  it('treats anything but an array as no decks', () => {
    expect(playableDecks({ decks: [] })).toEqual([]);
    expect(playableDecks(null)).toEqual([]);
  });
});

describe('createGame with a chosen deck', () => {
  it('builds each seat from its own deck, the starter deck when none is given', () => {
    const state = createGame(() => 0.3, ['A', 'B'], [lavaDeck, undefined]);
    const p1Cards = [...state.players.p1.hand, ...state.players.p1.deck].sort();
    const p2Cards = [...state.players.p2.hand, ...state.players.p2.deck].sort();
    expect(p1Cards).toEqual([...lavaDeck].sort());
    expect(p2Cards).toEqual([...STARTER_DECK].sort());
  });
});
