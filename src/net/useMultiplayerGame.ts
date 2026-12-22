/**
 * Multiplayer client hook — replaces local dispatch with a WebSocket to
 * the GameRoom Durable Object. The UI is "dumb": it sends actions and
 * only re-renders when the authoritative ROOM_STATE arrives.
 *
 * A dropped connection is re-opened automatically: the server hands the seat
 * back by token, so the board simply stays up until the state returns.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Action, PlayerId, PublicGameState } from '../game/types';
import { wsUrl } from './api';
import { activeDeckId, ensureProfile, type Profile } from './profile';
import { PING, PONG, type ClientMessage, type SeatsInfo, type SeatsOnline, type ServerMessage } from './protocol';
import { GIVE_UP_AFTER_MS, isFinalClose, PING_INTERVAL_MS, PONG_TIMEOUT_MS, reconnectDelay } from './reconnect';

export type ConnectionStatus = 'connecting' | 'waiting' | 'playing' | 'reconnecting' | 'closed';

/** Stable per-room identity so refresh/reconnect returns the same seat. */
function playerToken(roomId: string): string {
  const key = `pantheon-token-${roomId}`;
  let token = localStorage.getItem(key);
  if (!token) {
    token = crypto.randomUUID();
    localStorage.setItem(key, token);
  }
  return token;
}

export function useMultiplayerGame(roomId: string, playerName: string, onError: (message: string) => void) {
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [seat, setSeat] = useState<PlayerId | null>(null);
  const [state, setState] = useState<PublicGameState | null>(null);
  const [seats, setSeats] = useState<SeatsInfo>({ p1: null, p2: null });
  const [online, setOnline] = useState<SeatsOnline>({ p1: true, p2: true });
  /** True between sending an action and the server's reply. */
  const [pending, setPending] = useState(false);
  /** Servers that announce keep-alives also understand CONCEDE. */
  const [canConcede, setCanConcede] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  useEffect(() => {
    let disposed = false;
    let joined = false;
    let attempt = 0;
    let lostAt = 0;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let pingTimer: ReturnType<typeof setInterval> | undefined;
    let pongTimer: ReturnType<typeof setTimeout> | undefined;

    const stopTimers = () => {
      clearTimeout(retryTimer);
      clearInterval(pingTimer);
      clearTimeout(pongTimer);
      pongTimer = undefined;
    };

    /** The connection is gone: retry with a growing pause, give up after a while. */
    const lost = (ws: WebSocket, code: number) => {
      if (disposed || wsRef.current !== ws) return;
      wsRef.current = null;
      stopTimers();
      setPending(false);
      if (!lostAt) lostAt = Date.now();
      if (isFinalClose(code) || Date.now() - lostAt > GIVE_UP_AFTER_MS) {
        setStatus('closed');
        return;
      }
      setStatus(joined ? 'reconnecting' : 'connecting');
      retryTimer = setTimeout(connect, reconnectDelay(attempt++));
    };

    /** A mobile network switch kills sockets silently — an unanswered ping reveals it. */
    const ping = (ws: WebSocket) => {
      if (wsRef.current !== ws || pongTimer !== undefined) return;
      if (ws.readyState !== WebSocket.OPEN) {
        lost(ws, 1006);
        return;
      }
      ws.send(PING);
      pongTimer = setTimeout(() => {
        ws.close();
        lost(ws, 1006);
      }, PONG_TIMEOUT_MS);
    };

    let canPing = false;
    let profile: Profile | null = null;

    function connect() {
      const ws = new WebSocket(wsUrl(`/api/rooms/${roomId}/ws`));
      wsRef.current = ws;

      ws.onopen = async () => {
        // Attach the D1 profile and active deck so the match can be ranked
        // and use the player's own deck (both validated server-side).
        profile ??= await ensureProfile(playerName);
        if (wsRef.current !== ws || ws.readyState !== WebSocket.OPEN) return;
        const join: ClientMessage = {
          type: 'JOIN_ROOM',
          token: playerToken(roomId),
          name: playerName,
          playerId: profile?.playerId,
          secret: profile?.secret,
          deckId: activeDeckId() ?? undefined,
        };
        ws.send(JSON.stringify(join));
      };
      ws.onmessage = (event) => {
        if (wsRef.current !== ws) return;
        // Any traffic proves the connection is alive.
        clearTimeout(pongTimer);
        pongTimer = undefined;
        if (event.data === PONG) return;
        const msg = JSON.parse(event.data as string) as ServerMessage;
        if (msg.type === 'ASSIGNED') {
          joined = true;
          attempt = 0;
          lostAt = 0;
          setSeat(msg.seat);
          canPing = msg.ping === true;
          setCanConcede(canPing);
          clearInterval(pingTimer);
          if (canPing) pingTimer = setInterval(() => ping(ws), PING_INTERVAL_MS);
        } else if (msg.type === 'ROOM_STATE') {
          setState(msg.state);
          setSeats(msg.seats);
          if (msg.online) setOnline(msg.online);
          setPending(false);
          setStatus(msg.state ? 'playing' : 'waiting');
        } else {
          setPending(false);
          onErrorRef.current(msg.message);
        }
      };
      ws.onclose = (event) => lost(ws, event.code);
    }

    /** Back in the foreground or on the network: check (or retry) right away. */
    const wake = () => {
      if (disposed || document.visibilityState === 'hidden') return;
      const ws = wsRef.current;
      if (ws) {
        if (canPing) ping(ws);
      } else if (lostAt && Date.now() - lostAt <= GIVE_UP_AFTER_MS) {
        clearTimeout(retryTimer);
        connect();
      }
    };

    setStatus('connecting');
    connect();
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);

    return () => {
      disposed = true;
      stopTimers();
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
      const ws = wsRef.current;
      wsRef.current = null;
      ws?.close();
    };
  }, [roomId, playerName]);

  const send = useCallback((msg: ClientMessage): boolean => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      onErrorRef.current('wsNotActive');
      return false;
    }
    setPending(true);
    ws.send(JSON.stringify(msg));
    return true;
  }, []);

  const sendAction = useCallback((action: Action) => send({ type: 'ACTION', action }), [send]);
  const concede = useCallback(() => send({ type: 'CONCEDE' }), [send]);

  return { status, seat, state, seats, online, pending, canConcede, sendAction, concede };
}
