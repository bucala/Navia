import { describe, expect, it } from 'vitest';
import { isFinalClose, reconnectDelay } from './reconnect';

describe('reconnect rules', () => {
  it('backs off up to a ceiling', () => {
    const delays = [0, 1, 2, 3, 4, 5, 50].map(reconnectDelay);
    expect(delays).toEqual([...delays].sort((a, b) => a - b));
    expect(delays.at(-1)).toBe(8_000);
  });

  it('gives up only when the server ended it on purpose', () => {
    expect([1001, 1008, 1009].every(isFinalClose)).toBe(true);
    expect([1000, 1005, 1006, 1011, 1012].some(isFinalClose)).toBe(false);
  });
});
