/**
 * Internal GameRoom route the Matchmaker asks whether a waiting host is still
 * connected. Unreachable from outside: the Worker only forwards /api/rooms/…/ws.
 */
export const PRESENCE_PATH = '/internal/presence';
