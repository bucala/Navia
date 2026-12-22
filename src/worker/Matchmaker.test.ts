import { describe, expect, it } from 'vitest';
import { Matchmaker } from './Matchmaker';

/**
 * Minimal in-memory stand-in for `DurableObjectState` — Matchmaker only
 * ever touches `ctx.storage.get/put/delete`, so that's all this fakes.
 */
function fakeCtx(): DurableObjectState {
  const map = new Map<string, unknown>();
  const storage = {
    get: async (key: string) => map.get(key),
    put: async (key: string, value: unknown) => {
      map.set(key, value);
    },
    delete: async (key: string) => map.delete(key),
  };
  return { storage } as unknown as DurableObjectState;
}

function request(action: 'join' | 'heartbeat' | 'cancel', body?: unknown): Request {
  return new Request(`https://mm.internal/${action}`, {
    method: 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

interface JoinBody {
  roomId: string;
  matched: boolean;
  queueTicket?: string;
}

describe('Matchmaker', () => {
  it('the first joiner opens a room and waits', async () => {
    const mm = new Matchmaker(fakeCtx());
    const body = (await (await mm.fetch(request('join'))).json()) as JoinBody;
    expect(body.matched).toBe(false);
    expect(body.roomId).toMatch(/^[A-Z0-9]{6}$/);
  });

  it('the second joiner is paired straight into the first joiner\u2019s room', async () => {
    const ctx = fakeCtx();
    const mm = new Matchmaker(ctx);
    const first = (await (await mm.fetch(request('join'))).json()) as JoinBody;
    const second = (await (await mm.fetch(request('join'))).json()) as JoinBody;
    expect(second.matched).toBe(true);
    expect(second.roomId).toBe(first.roomId);
  });

  it('a third joiner after a pairing opens a brand new room (queue is empty again)', async () => {
    const ctx = fakeCtx();
    const mm = new Matchmaker(ctx);
    await mm.fetch(request('join')); // p1 waits
    await mm.fetch(request('join')); // p2 pairs — queue emptied
    const third = (await (await mm.fetch(request('join'))).json()) as JoinBody;
    expect(third.matched).toBe(false);
  });

  it('an abandoned entry (stale heartbeat) is replaced rather than matched', async () => {
    const ctx = fakeCtx();
    const mm = new Matchmaker(ctx);
    const first = (await (await mm.fetch(request('join'))).json()) as JoinBody;
    // Simulate the seeker's tab having been closed ~90s+ ago.
    await ctx.storage.put('waiting', { roomId: first.roomId, ticketId: 'stale', seenAt: Date.now() - 200_000 });
    const second = (await (await mm.fetch(request('join'))).json()) as JoinBody;
    expect(second.matched).toBe(false);
    expect(second.roomId).not.toBe(first.roomId);
  });

  it('heartbeat refreshes the same waiting entry', async () => {
    const ctx = fakeCtx();
    const mm = new Matchmaker(ctx);
    const first = (await (await mm.fetch(request('join'))).json()) as JoinBody;
    const res = await mm.fetch(request('heartbeat', { roomId: first.roomId, ticket: first.queueTicket }));
    expect(await res.json()).toEqual({ ok: true });
    expect(await ctx.storage.get('waiting')).toMatchObject({ roomId: first.roomId });
  });

  it('heartbeat without a valid signed ticket never creates or changes an entry', async () => {
    const ctx = fakeCtx();
    const mm = new Matchmaker(ctx);
    const first = (await (await mm.fetch(request('join'))).json()) as JoinBody;
    const response = await mm.fetch(request('heartbeat', { roomId: 'SOMEOTHERROOM', ticket: 'forged' }));
    expect(response.status).toBe(401);
    expect(await ctx.storage.get('waiting')).toMatchObject({ roomId: first.roomId });
  });

  it('heartbeat and cancel require both a room id and signed ticket', async () => {
    const mm = new Matchmaker(fakeCtx());
    const res = await mm.fetch(request('heartbeat', {}));
    expect(res.status).toBe(401);
  });

  it('cancel only clears the entry owned by its signed ticket', async () => {
    const ctx = fakeCtx();
    const mm = new Matchmaker(ctx);
    const first = (await (await mm.fetch(request('join'))).json()) as JoinBody;

    await mm.fetch(request('cancel', { roomId: 'NOT-THE-SAME', ticket: first.queueTicket }));
    expect(await ctx.storage.get('waiting')).toBeDefined();

    await mm.fetch(request('cancel', { roomId: first.roomId, ticket: first.queueTicket }));
    expect(await ctx.storage.get('waiting')).toBeUndefined();
  });

  it('does not upsert a consumed queue entry from a later heartbeat', async () => {
    const ctx = fakeCtx();
    const mm = new Matchmaker(ctx);
    const first = (await (await mm.fetch(request('join'))).json()) as JoinBody;
    await mm.fetch(request('join'));

    const response = await mm.fetch(
      request('heartbeat', { roomId: first.roomId, ticket: first.queueTicket }),
    );

    expect(response.status).toBe(409);
    expect(await ctx.storage.get('waiting')).toBeUndefined();
  });

  it('rejects non-POST requests', async () => {
    const mm = new Matchmaker(fakeCtx());
    const res = await mm.fetch(new Request('https://mm.internal/join', { method: 'GET' }));
    expect(res.status).toBe(405);
  });

  it('rejects unknown actions', async () => {
    const mm = new Matchmaker(fakeCtx());
    const res = await mm.fetch(new Request('https://mm.internal/nope', { method: 'POST' }));
    expect(res.status).toBe(404);
  });

  describe('host presence', () => {
    const env = (present: boolean) =>
      ({
        GAME_ROOM: {
          idFromName: (name: string) => name,
          get: () => ({ fetch: async () => Response.json({ present }) }),
        },
      }) as unknown as ConstructorParameters<typeof Matchmaker>[1];

    /** Opens a room and ages it past the grace period for connecting. */
    async function waitingHost(ctx: DurableObjectState, mm: Matchmaker): Promise<JoinBody> {
      const first = (await (await mm.fetch(request('join'))).json()) as JoinBody;
      const entry = (await ctx.storage.get('waiting')) as { createdAt: number };
      await ctx.storage.put('waiting', { ...entry, createdAt: Date.now() - 60_000 });
      return first;
    }

    it('does not pair a seeker with a host who already left', async () => {
      const ctx = fakeCtx();
      const mm = new Matchmaker(ctx, env(false));
      const gone = await waitingHost(ctx, mm);
      const seeker = (await (await mm.fetch(request('join'))).json()) as JoinBody;
      expect(seeker.matched).toBe(false);
      expect(seeker.roomId).not.toBe(gone.roomId);
      expect(((await ctx.storage.get('waiting')) as { roomId: string }).roomId).toBe(seeker.roomId);
    });

    it('pairs a seeker with a host who is still connected', async () => {
      const ctx = fakeCtx();
      const mm = new Matchmaker(ctx, env(true));
      const host = await waitingHost(ctx, mm);
      const seeker = (await (await mm.fetch(request('join'))).json()) as JoinBody;
      expect(seeker).toMatchObject({ matched: true, roomId: host.roomId });
    });
  });
});
