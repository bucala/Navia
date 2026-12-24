import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGame } from '../game/engine';
import { clearMatch, loadMatch, saveMatch } from './savedMatch';

describe('saved offline matches', () => {
  let store: Map<string, string>;
  beforeEach(() => {
    store = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  const decks: [undefined, undefined] = [undefined, undefined];

  it('round-trips a running match, separately per mode', () => {
    const state = createGame(Math.random);
    saveMatch('ai', { state, decks });
    expect(loadMatch('ai')?.state).toEqual(state);
    expect(loadMatch('local')).toBeNull();
    clearMatch('ai');
    expect(loadMatch('ai')).toBeNull();
  });

  it('forgets a finished match', () => {
    const state = createGame(Math.random);
    saveMatch('ai', { state, decks });
    saveMatch('ai', { state: { ...state, winner: 'p1' }, decks });
    expect(store.size).toBe(0);
  });

  it('ignores damaged saves and cards that no longer exist', () => {
    store.set('navia-saved-ai', '{broken');
    expect(loadMatch('ai')).toBeNull();
    const state = createGame(Math.random);
    state.players.p1.hand[0] = 'removed_card';
    saveMatch('ai', { state, decks });
    expect(loadMatch('ai')).toBeNull();
  });

  it('survives blocked storage', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } });
    expect(() => saveMatch('ai', { state: createGame(Math.random), decks })).not.toThrow();
    expect(loadMatch('ai')).toBeNull();
  });
});
