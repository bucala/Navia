/**
 * WebSocket protocol shared by the React client and the GameRoom
 * Durable Object (GDD §5.3). The engine's Action type is the payload;
 * the server validates the seat and owns all dice rolls.
 */
import type { Action, PlayerId, PublicGameState } from '../game/types';
import { isValidAction } from '../game/validateAction';

export type ClientMessage =
  /**
   * Join (or rejoin) a room; the token identifies the player across
   * reconnects. Optional playerId+secret tie the seat to a D1 profile
   * (ELO is recorded when both seats have one); optional deckId picks
   * one of the player's saved decks instead of the starter deck.
   */
  | { type: 'JOIN_ROOM'; token: string; name: string; playerId?: string; secret?: string; deckId?: string }
  /** Any game action — PLAY_CARD, ATTACK (with the dice flag), END_TURN, … */
  | { type: 'ACTION'; action: Action }
  /** Give up the running match — allowed on either player's turn. */
  | { type: 'CONCEDE' };

/**
 * Keep-alive texts, answered by the runtime without waking the room. The
 * client only sends them once ASSIGNED has announced `ping`.
 */
export const PING = 'ping';
export const PONG = 'pong';

/** Player names by seat; null while the seat is empty. */
export interface SeatsInfo {
  p1: string | null;
  p2: string | null;
}

/** Which seats have a live connection right now. */
export type SeatsOnline = Record<PlayerId, boolean>;

export type ServerMessage =
  /** Which seat this connection plays; `ping` means keep-alives are answered. */
  | { type: 'ASSIGNED'; seat: PlayerId; ping?: boolean }
  /** Authoritative seat-specific game view; null until both players joined. */
  | { type: 'ROOM_STATE'; state: PublicGameState | null; seats: SeatsInfo; online?: SeatsOnline }
  /** Rejected action or protocol problem ("Nedostatok many", …). */
  | { type: 'ERROR'; message: string };

export function parseClientMessage(raw: string): ClientMessage | null {
  try {
    const msg = JSON.parse(raw) as Record<string, unknown>;
    if (!msg || typeof msg !== 'object') return null;

    if (msg.type === 'JOIN_ROOM') {
      const { token, name, playerId, secret, deckId } = msg;
      if (
        typeof token === 'string' &&
        token.length > 0 &&
        token.length <= 128 &&
        typeof name === 'string' &&
        name.length <= 100 &&
        (playerId === undefined || (typeof playerId === 'string' && playerId.length <= 128)) &&
        (secret === undefined || (typeof secret === 'string' && secret.length <= 128)) &&
        (deckId === undefined || (typeof deckId === 'string' && deckId.length <= 128))
      ) {
        return { type: 'JOIN_ROOM', token, name, playerId, secret, deckId };
      }
      return null;
    }

    if (msg.type === 'CONCEDE') return { type: 'CONCEDE' };

    if (msg.type === 'ACTION') {
      const { action } = msg;
      if (isValidAction(action)) return { type: 'ACTION', action };
      return null;
    }
  } catch {
    // fall through
  }
  return null;
}
