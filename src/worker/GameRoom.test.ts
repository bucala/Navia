import { describe, expect, it } from 'vitest';
import { GameRoom } from './GameRoom';
import type { Env } from './env';
import { PRESENCE_PATH } from './presence';
import { HIDDEN_CARD_ID, type GameState } from '../game/types';
import type { ServerMessage } from '../net/protocol';

/**
 * Minimal in-memory stand-ins for the Cloudflare primitives GameRoom
 * touches: `ctx.storage` (get/put/delete) and `ctx.getWebSockets()`
 * (used by `broadcast`). `fetch()` itself needs a real `WebSocketPair`
 * and is intentionally not exercised here — every test drives the room
 * through the public `webSocketMessage` entry point instead, exactly
 * like the real Durable Object runtime does after `fetch()` accepts a
 * connection.
 */
function fakeCtx(): {
  ctx: DurableObjectState;
  sockets: FakeWebSocket[];
  map: Map<string, unknown>;
  alarms: number[];
} {
  const map = new Map<string, unknown>();
  const sockets: FakeWebSocket[] = [];
  const alarms: number[] = [];
  const storage = {
    get: async (key: string) => map.get(key),
    put: async (keyOrEntries: string | Record<string, unknown>, value?: unknown) => {
      if (typeof keyOrEntries === 'string') map.set(keyOrEntries, value);
      else for (const [key, entry] of Object.entries(keyOrEntries)) map.set(key, entry);
    },
    delete: async (key: string) => map.delete(key),
    deleteAll: async () => map.clear(),
    setAlarm: async (time: number | Date) => {
      alarms.push(Number(time));
    },
  };
  return {
    ctx: { storage, getWebSockets: () => sockets } as unknown as DurableObjectState,
    sockets,
    map,
    alarms,
  };
}

class FakeWebSocket {
  sent: ServerMessage[] = [];
  closed: { code: number; reason?: string } | null = null;
  private attachment: unknown = null;
  send(data: string): void {
    this.sent.push(JSON.parse(data) as ServerMessage);
  }
  close(code: number, reason?: string): void {
    this.closed = { code, reason };
  }
  serializeAttachment(value: unknown): void {
    this.attachment = value;
  }
  deserializeAttachment(): unknown {
    return this.attachment;
  }
}

/** Records every query D1 was asked to run without ever answering it. */
function fakeEnv(): { env: Env; dbCalls: string[] } {
  const dbCalls: string[] = [];
  const DB = {
    prepare(query: string) {
      dbCalls.push(query);
      throw new Error('unexpected D1 access in this test');
    },
  } as unknown as Env['DB'];
  return { env: { DB } as unknown as Env, dbCalls };
}

function joinMsg(token: string, name: string): string {
  return JSON.stringify({ type: 'JOIN_ROOM', token, name });
}

/** Most recent ROOM_STATE broadcast — a socket usually accumulates several. */
function roomState(sent: ServerMessage[]): Extract<ServerMessage, { type: 'ROOM_STATE' }> | undefined {
  for (let i = sent.length - 1; i >= 0; i--) {
    const m = sent[i];
    if (m.type === 'ROOM_STATE') return m;
  }
  return undefined;
}

describe('GameRoom', () => {
  it('the first joiner is seated p1; the game waits for a second player', async () => {
    const { ctx, sockets } = fakeCtx();
    const { env } = fakeEnv();
    const room = new GameRoom(ctx, env);
    const ws1 = new FakeWebSocket();
    sockets.push(ws1);

    await room.webSocketMessage(ws1 as unknown as WebSocket, joinMsg('t1', 'Alica'));

    expect(ws1.sent).toContainEqual({ type: 'ASSIGNED', seat: 'p1', ping: true });
    expect(roomState(ws1.sent)).toMatchObject({ state: null, seats: { p1: 'Alica', p2: null } });
  });

  it('a second, distinct joiner is seated p2 and the match starts', async () => {
    const { ctx, sockets } = fakeCtx();
    const { env } = fakeEnv();
    const room = new GameRoom(ctx, env);
    const ws1 = new FakeWebSocket();
    const ws2 = new FakeWebSocket();
    sockets.push(ws1, ws2);

    await room.webSocketMessage(ws1 as unknown as WebSocket, joinMsg('t1', 'Alica'));
    await room.webSocketMessage(ws2 as unknown as WebSocket, joinMsg('t2', 'Bob'));

    expect(ws2.sent).toContainEqual({ type: 'ASSIGNED', seat: 'p2', ping: true });
    const started = roomState(ws2.sent);
    expect(started?.state).not.toBeNull();
    expect(started?.seats).toEqual({ p1: 'Alica', p2: 'Bob' });
    // Both sockets are re-broadcast the freshly created game.
    expect(roomState(ws1.sent)?.state).not.toBeNull();
    const p1View = roomState(ws1.sent)?.state;
    const p2View = roomState(ws2.sent)?.state;
    expect(p1View).toBeDefined();
    expect(p2View).toBeDefined();
    if (!p1View || !p2View) throw new Error('room state views were not broadcast');
    expect(p1View.players.p1.hand).not.toContain(HIDDEN_CARD_ID);
    expect(p1View.players.p2.hand).toEqual(
      Array<string>(p1View.players.p2.hand.length).fill(HIDDEN_CARD_ID),
    );
    expect(p2View.players.p2.hand).not.toContain(HIDDEN_CARD_ID);
    expect(p2View.players.p1.hand).toEqual(
      Array<string>(p2View.players.p1.hand.length).fill(HIDDEN_CARD_ID),
    );
    expect('deck' in (p1View?.players.p1 ?? {})).toBe(false);
    expect('deck' in (p1View?.players.p2 ?? {})).toBe(false);
  });

  it('serializes simultaneous joins so distinct players cannot claim the same seat', async () => {
    const { ctx, sockets } = fakeCtx();
    const { env } = fakeEnv();
    const room = new GameRoom(ctx, env);
    const ws1 = new FakeWebSocket();
    const ws2 = new FakeWebSocket();
    sockets.push(ws1, ws2);

    await Promise.all([
      room.webSocketMessage(ws1 as unknown as WebSocket, joinMsg('t1', 'Alica')),
      room.webSocketMessage(ws2 as unknown as WebSocket, joinMsg('t2', 'Bob')),
    ]);

    expect(ws1.sent).toContainEqual({ type: 'ASSIGNED', seat: 'p1', ping: true });
    expect(ws2.sent).toContainEqual({ type: 'ASSIGNED', seat: 'p2', ping: true });
  });

  it('rejoining with the same token returns the same seat instead of stealing a new one', async () => {
    const { ctx, sockets } = fakeCtx();
    const { env } = fakeEnv();
    const room = new GameRoom(ctx, env);
    const ws1 = new FakeWebSocket();
    sockets.push(ws1);
    await room.webSocketMessage(ws1 as unknown as WebSocket, joinMsg('t1', 'Alica'));

    const ws1Reconnect = new FakeWebSocket();
    sockets.push(ws1Reconnect);
    await room.webSocketMessage(ws1Reconnect as unknown as WebSocket, joinMsg('t1', 'Alica'));

    expect(ws1Reconnect.sent).toContainEqual({ type: 'ASSIGNED', seat: 'p1', ping: true });
  });

  it('a third, distinct joiner is rejected once both seats are taken', async () => {
    const { ctx, sockets } = fakeCtx();
    const { env } = fakeEnv();
    const room = new GameRoom(ctx, env);
    const ws1 = new FakeWebSocket();
    const ws2 = new FakeWebSocket();
    const ws3 = new FakeWebSocket();
    sockets.push(ws1, ws2, ws3);

    await room.webSocketMessage(ws1 as unknown as WebSocket, joinMsg('t1', 'Alica'));
    await room.webSocketMessage(ws2 as unknown as WebSocket, joinMsg('t2', 'Bob'));
    await room.webSocketMessage(ws3 as unknown as WebSocket, joinMsg('t3', 'Cyril'));

    expect(ws3.sent).toContainEqual({ type: 'ERROR', message: 'roomFull' });
    expect(ws3.closed).toMatchObject({ code: 1008 });
  });

  it('an action with no prior JOIN_ROOM is rejected with joinFirst', async () => {
    const { ctx } = fakeCtx();
    const { env } = fakeEnv();
    const room = new GameRoom(ctx, env);
    const ws = new FakeWebSocket();

    await room.webSocketMessage(
      ws as unknown as WebSocket,
      JSON.stringify({ type: 'ACTION', action: { type: 'END_TURN', player: 'p1' } }),
    );

    expect(ws.sent).toContainEqual({ type: 'ERROR', message: 'joinFirst' });
  });

  it('an action before the second seat is filled is rejected with gameNotStarted', async () => {
    const { ctx, sockets } = fakeCtx();
    const { env } = fakeEnv();
    const room = new GameRoom(ctx, env);
    const ws1 = new FakeWebSocket();
    sockets.push(ws1);
    await room.webSocketMessage(ws1 as unknown as WebSocket, joinMsg('t1', 'Alica'));
    ws1.sent = [];

    await room.webSocketMessage(
      ws1 as unknown as WebSocket,
      JSON.stringify({ type: 'ACTION', action: { type: 'END_TURN', player: 'p1' } }),
    );

    expect(ws1.sent).toContainEqual({ type: 'ERROR', message: 'gameNotStarted' });
  });

  it('the seat-spoofing guard rejects an action submitted for the other seat', async () => {
    const { ctx, sockets } = fakeCtx();
    const { env } = fakeEnv();
    const room = new GameRoom(ctx, env);
    const ws1 = new FakeWebSocket();
    const ws2 = new FakeWebSocket();
    sockets.push(ws1, ws2);
    await room.webSocketMessage(ws1 as unknown as WebSocket, joinMsg('t1', 'Alica'));
    await room.webSocketMessage(ws2 as unknown as WebSocket, joinMsg('t2', 'Bob'));
    ws1.sent = [];

    // ws1 is seated p1 — submitting an action as p2 must be rejected before
    // it ever reaches the engine, regardless of whose turn it actually is.
    await room.webSocketMessage(
      ws1 as unknown as WebSocket,
      JSON.stringify({ type: 'ACTION', action: { type: 'END_TURN', player: 'p2' } }),
    );

    expect(ws1.sent).toContainEqual({ type: 'ERROR', message: 'notYourSeat' });
  });

  it('the double-win guard skips D1 entirely once a result is already recorded', async () => {
    const { ctx, sockets } = fakeCtx();
    const { env, dbCalls } = fakeEnv();
    const room = new GameRoom(ctx, env);
    const ws1 = new FakeWebSocket();
    const ws2 = new FakeWebSocket();
    sockets.push(ws1, ws2);
    await room.webSocketMessage(ws1 as unknown as WebSocket, joinMsg('t1', 'Alica'));
    await room.webSocketMessage(ws2 as unknown as WebSocket, joinMsg('t2', 'Bob'));

    // Hand-craft a lethal, combat-phase position and mark the result as
    // already recorded — as if this exact winning move had been processed
    // once already (e.g. a duplicated message after a reconnect).
    const game = (await ctx.storage.get('game')) as GameState;
    game.active = 'p1';
    game.phase = 'combat';
    game.players.p1.lanes.vanguard[0] = {
      uid: game.nextUid++,
      cardId: 'megadrak', // attack 3
      hp: 6,
      maxHp: 6,
      armor: 0,
      burn: 0,
      ready: true,
      movedThisTurn: false,
    };
    game.players.p2.nexusHp = 1; // one hit from lethal
    await ctx.storage.put('game', game);
    await ctx.storage.put('resultRecorded', true);
    ws1.sent = [];

    await room.webSocketMessage(
      ws1 as unknown as WebSocket,
      JSON.stringify({
        type: 'ACTION',
        action: {
          type: 'ATTACK',
          player: 'p1',
          attacker: { lane: 'vanguard', slot: 0 },
          target: { kind: 'nexus', player: 'p2' },
          useDice: false,
        },
      }),
    );

    // The win itself still resolves normally...
    expect(roomState(ws1.sent)?.state?.winner).toBe('p1');
    // ...but recordResult's guard must stop it before it ever asks D1 anything.
    expect(dbCalls).toEqual([]);
  });

  it('deletes an inactive waiting room when its alarm fires', async () => {
    const { ctx, map } = fakeCtx();
    const { env } = fakeEnv();
    const room = new GameRoom(ctx, env);
    await ctx.storage.put('lastActivity', Date.now() - 10 * 60_000);
    await ctx.storage.put('meta', {
      tokens: {},
      names: { p1: null, p2: null },
      profiles: {},
      decks: {},
    });

    await room.alarm();

    expect(map.size).toBe(0);
  });

  it('ends an expired turn and forfeits after a second timeout', async () => {
    const { ctx, sockets } = fakeCtx();
    const { env } = fakeEnv();
    const room = new GameRoom(ctx, env);
    const ws1 = new FakeWebSocket();
    const ws2 = new FakeWebSocket();
    sockets.push(ws1, ws2);
    await room.webSocketMessage(ws1 as unknown as WebSocket, joinMsg('t1', 'Alica'));
    await room.webSocketMessage(ws2 as unknown as WebSocket, joinMsg('t2', 'Bob'));

    let game = (await ctx.storage.get('game')) as GameState;
    game.active = 'p1';
    game.turnDeadline = Date.now() - 1;
    await ctx.storage.put('game', game);
    await room.alarm();
    expect(((await ctx.storage.get('game')) as GameState).active).toBe('p2');

    game = (await ctx.storage.get('game')) as GameState;
    game.active = 'p1';
    game.turnDeadline = Date.now() - 1;
    await ctx.storage.put('game', game);
    await room.alarm();
    expect(((await ctx.storage.get('game')) as GameState).winner).toBe('p2');
  });

  /** Room with both players seated and the match running. */
  async function startedRoom() {
    const { ctx, sockets, alarms } = fakeCtx();
    const { env, dbCalls } = fakeEnv();
    const room = new GameRoom(ctx, env);
    const ws1 = new FakeWebSocket();
    const ws2 = new FakeWebSocket();
    sockets.push(ws1, ws2);
    await room.webSocketMessage(ws1 as unknown as WebSocket, joinMsg('t1', 'Alica'));
    await room.webSocketMessage(ws2 as unknown as WebSocket, joinMsg('t2', 'Bob'));
    return { ctx, room, ws1, ws2, sockets, alarms, dbCalls };
  }

  it('keeps a waiting room open while its host is connected, but not forever', async () => {
    const { ctx, map, sockets, alarms } = fakeCtx();
    const { env } = fakeEnv();
    const room = new GameRoom(ctx, env);
    const ws1 = new FakeWebSocket();
    sockets.push(ws1);
    await room.webSocketMessage(ws1 as unknown as WebSocket, joinMsg('t1', 'Alica'));
    await ctx.storage.put('waitingSince', Date.now() - 10 * 60_000);
    await ctx.storage.put('lastActivity', Date.now() - 6 * 60_000);

    await room.alarm();
    expect(ws1.closed).toBeNull();
    expect(map.has('meta')).toBe(true);
    expect(alarms.at(-1)).toBeGreaterThan(Date.now());

    await ctx.storage.put('waitingSince', Date.now() - 3 * 60 * 60_000);
    await ctx.storage.put('lastActivity', Date.now() - 6 * 60_000);
    await room.alarm();
    expect(ws1.closed?.code).toBe(1001);
    expect(map.size).toBe(0);
  });

  it('starts only once both players are connected at the same time', async () => {
    const { ctx, sockets } = fakeCtx();
    const { env } = fakeEnv();
    const room = new GameRoom(ctx, env);
    const ws1 = new FakeWebSocket();
    sockets.push(ws1);
    await room.webSocketMessage(ws1 as unknown as WebSocket, joinMsg('t1', 'Alica'));
    sockets.splice(0);
    await room.webSocketClose(ws1 as unknown as WebSocket);

    const ws2 = new FakeWebSocket();
    sockets.push(ws2);
    await room.webSocketMessage(ws2 as unknown as WebSocket, joinMsg('t2', 'Bob'));
    expect(roomState(ws2.sent)).toMatchObject({ state: null, online: { p1: false, p2: true } });

    const back = new FakeWebSocket();
    sockets.push(back);
    await room.webSocketMessage(back as unknown as WebSocket, joinMsg('t1', 'Alica'));
    expect(roomState(ws2.sent)?.state).not.toBeNull();
    expect(roomState(ws2.sent)?.online).toEqual({ p1: true, p2: true });
  });

  it('answers a closing socket and tells the opponent about it', async () => {
    const { room, ws1, ws2 } = await startedRoom();
    await room.webSocketClose(ws1 as unknown as WebSocket);
    expect(ws1.closed?.code).toBe(1000);
    expect(roomState(ws2.sent)?.online).toEqual({ p1: false, p2: true });
  });

  it('reports to the matchmaker whether anyone is connected', async () => {
    const { room, sockets } = await startedRoom();
    const ask = async () => (await room.fetch(new Request(`https://room${PRESENCE_PATH}`))).json();
    expect(await ask()).toEqual({ present: true });
    sockets.splice(0);
    expect(await ask()).toEqual({ present: false });
  });

  it('lets a player concede on the opponent\u2019s turn and hands them the loss', async () => {
    const { ctx, room, ws1, ws2 } = await startedRoom();
    const game = (await ctx.storage.get('game')) as GameState;
    const waiting = game.active === 'p1' ? { ws: ws2, seat: 'p2' } : { ws: ws1, seat: 'p1' };
    await room.webSocketMessage(waiting.ws as unknown as WebSocket, JSON.stringify({ type: 'CONCEDE' }));
    const state = roomState(ws1.sent)?.state;
    expect(state?.winner).toBe(waiting.seat === 'p1' ? 'p2' : 'p1');
    expect(state?.log.some((e) => e.kind === 'msg' && e.msgKey === 'concede')).toBe(true);

    // The match is over; the winner can't undo it by conceding as well.
    await room.webSocketMessage((waiting.ws === ws1 ? ws2 : ws1) as unknown as WebSocket, JSON.stringify({ type: 'CONCEDE' }));
    expect(((await ctx.storage.get('game')) as GameState).winner).toBe(state?.winner);
  });
});
