import { describe, expect, it } from 'vitest';
import { applyAction, createGame, crossNeighbors, effectiveThreshold } from './engine';
import { getCard, getUnitCard } from './cards';
import { d6seq } from './dice.test';
import type { GameState, LaneId, PlayerId, UnitState } from './types';

function newGame(): GameState {
  return createGame(() => 0);
}

/** Test helper: put a unit straight onto the board, ready to act. */
function place(
  state: GameState,
  player: PlayerId,
  lane: LaneId,
  slot: number,
  cardId: string,
  overrides: Partial<UnitState> = {},
): UnitState {
  const card = getUnitCard(cardId);
  const unit: UnitState = {
    uid: state.nextUid++,
    cardId,
    hp: card.maxHp,
    maxHp: card.maxHp,
    armor: card.armor,
    burn: 0,
    ready: true,
    movedThisTurn: false,
    ...overrides,
  };
  state.players[player].lanes[lane][slot] = unit;
  return unit;
}

function inCombat(state: GameState): GameState {
  return applyAction(state, { type: 'ENTER_COMBAT', player: state.active }, Math.random);
}

describe('game setup and turn flow', () => {
  it('starts with 30 HP nexuses and compensates the player going second', () => {
    const g = newGame();
    expect(g.players.p1.nexusHp).toBe(30);
    expect(g.players.p2.nexusHp).toBe(30);
    expect(g.players.p1.maxMana).toBe(1);
    expect(g.players.p1.hand).toHaveLength(4); // 4 starting, no turn-one draw for the starter
    expect(g.players.p2.hand).toHaveLength(5); // one extra opening card for going second
    expect(g.startingPlayer).toBe('p1');
  });

  it('gives the player going second +1 mana on their first two turns only', () => {
    let g = newGame();
    g = applyAction(g, { type: 'END_TURN', player: 'p1' }, Math.random);
    expect(g.players.p2.maxMana).toBe(1);
    expect(g.players.p2.mana).toBe(2);
    g = applyAction(g, { type: 'END_TURN', player: 'p2' }, Math.random);
    expect(g.players.p1.mana).toBe(2); // the starter never gets the bonus
    g = applyAction(g, { type: 'END_TURN', player: 'p1' }, Math.random);
    expect(g.players.p2.mana).toBe(3);
    g = applyAction(g, { type: 'END_TURN', player: 'p2' }, Math.random);
    g = applyAction(g, { type: 'END_TURN', player: 'p1' }, Math.random);
    expect(g.players.p2.mana).toBe(3); // bonus spent: plain 3/3
    expect(g.players.p2.maxMana).toBe(3);
  });

  it('randomizes which seat takes the first turn', () => {
    expect(createGame(() => 0).active).toBe('p1');
    expect(createGame(() => 0.99).active).toBe('p2');
  });

  it('automatically mulligans a dead opening hand when an early play exists', () => {
    const g = newGame();
    for (const player of Object.values(g.players)) {
      expect(player.hand.some((cardId) => getCard(cardId).cost <= 2)).toBe(true);
    }
  });

  it('ramps mana by 1 per turn up to the cap and refills it', () => {
    let g = newGame();
    g = applyAction(g, { type: 'END_TURN', player: 'p1' }, Math.random);
    expect(g.active).toBe('p2');
    expect(g.players.p2.maxMana).toBe(1);
    g = applyAction(g, { type: 'END_TURN', player: 'p2' }, Math.random);
    expect(g.players.p1.maxMana).toBe(2);
    expect(g.players.p1.mana).toBe(2);
  });

  it('rejects actions from the player not on turn', () => {
    const g = newGame();
    expect(() => applyAction(g, { type: 'END_TURN', player: 'p2' }, Math.random)).toThrow();
  });
});

describe('playing cards', () => {
  it('summons a unit into its lane, paying mana, with summoning sickness', () => {
    const g = newGame();
    g.players.p1.hand = ['kamenny_strazca'];
    g.players.p1.mana = 3;
    const next = applyAction(
      g,
      { type: 'PLAY_CARD', player: 'p1', handIndex: 0, lane: 'vanguard', slot: 1 },
      Math.random,
    );
    const unit = next.players.p1.lanes.vanguard[1];
    expect(unit?.cardId).toBe('kamenny_strazca');
    expect(unit?.ready).toBe(false);
    expect(next.players.p1.mana).toBe(2); // paid the 1-mana cost
    expect(next.players.p1.hand).toHaveLength(0);
  });

  it('rejects the wrong lane and insufficient mana', () => {
    const g = newGame();
    g.players.p1.hand = ['papagaj', 'kamenny_strazca'];
    g.players.p1.mana = 10;
    expect(() =>
      applyAction(g, { type: 'PLAY_CARD', player: 'p1', handIndex: 0, lane: 'vanguard', slot: 0 }, Math.random),
    ).toThrow('wrongLane');
    g.players.p1.mana = 0;
    expect(() =>
      applyAction(g, { type: 'PLAY_CARD', player: 'p1', handIndex: 1, lane: 'vanguard', slot: 0 }, Math.random),
    ).toThrow('noMana');
  });
});

describe('combat and the vanguard wall', () => {
  it('blocks attacks on sanctum and nexus while the vanguard stands', () => {
    let g = newGame();
    place(g, 'p1', 'vanguard', 0, 'kamenny_strazca');
    place(g, 'p2', 'vanguard', 0, 'kamenny_strazca');
    place(g, 'p2', 'sanctum', 0, 'rysoslav');
    g = inCombat(g);
    expect(() =>
      applyAction(
        g,
        { type: 'ATTACK', player: 'p1', attacker: { lane: 'vanguard', slot: 0 }, target: { kind: 'nexus', player: 'p2' }, useDice: false },
        Math.random,
      ),
    ).toThrow('wallProtects');
    expect(() =>
      applyAction(
        g,
        { type: 'ATTACK', player: 'p1', attacker: { lane: 'vanguard', slot: 0 }, target: { kind: 'unit', player: 'p2', lane: 'sanctum', slot: 0 }, useDice: false },
        Math.random,
      ),
    ).toThrow('wallProtects');
  });

  it('lets flyers strike sanctum units over the wall, but never the nexus', () => {
    let g = newGame();
    place(g, 'p1', 'sanctum', 0, 'nebesky_vrabec'); // flying, attack 2
    place(g, 'p2', 'vanguard', 0, 'kamenny_strazca');
    place(g, 'p2', 'sanctum', 1, 'zlaty_gryf');
    g = inCombat(g);
    expect(() =>
      applyAction(
        g,
        { type: 'ATTACK', player: 'p1', attacker: { lane: 'sanctum', slot: 0 }, target: { kind: 'nexus', player: 'p2' }, useDice: false },
        Math.random,
      ),
    ).toThrow('wallProtects');
    g = applyAction(
      g,
      { type: 'ATTACK', player: 'p1', attacker: { lane: 'sanctum', slot: 0 }, target: { kind: 'unit', player: 'p2', lane: 'sanctum', slot: 1 }, useDice: false },
      Math.random,
    );
    expect(g.players.p2.lanes.sanctum[1]?.hp).toBe(getUnitCard('zlaty_gryf').maxHp - 2);
  });

  it('armor absorbs damage before HP', () => {
    let g = newGame();
    place(g, 'p1', 'vanguard', 0, 'opici_kral'); // attack 2
    const defender = place(g, 'p2', 'vanguard', 0, 'kamenny_strazca', { armor: 1 });
    g = inCombat(g);
    g = applyAction(
      g,
      { type: 'ATTACK', player: 'p1', attacker: { lane: 'vanguard', slot: 0 }, target: { kind: 'unit', player: 'p2', lane: 'vanguard', slot: 0 }, useDice: false },
      Math.random,
    );
    const hit = g.players.p2.lanes.vanguard[0];
    expect(hit?.armor).toBe(0);
    expect(hit?.hp).toBe(defender.maxHp - 1);
  });

  it('reduces the nexus and declares a winner when it falls', () => {
    let g = newGame();
    place(g, 'p1', 'vanguard', 0, 'megadrak'); // attack 4
    g.players.p2.nexusHp = 3;
    g = inCombat(g);
    g = applyAction(
      g,
      { type: 'ATTACK', player: 'p1', attacker: { lane: 'vanguard', slot: 0 }, target: { kind: 'nexus', player: 'p2' }, useDice: false },
      Math.random,
    );
    expect(g.players.p2.nexusHp).toBe(0);
    expect(g.winner).toBe('p1');
    expect(() => applyAction(g, { type: 'END_TURN', player: 'p1' }, Math.random)).toThrow('gameOver');
  });
});

describe('keyword mechanics', () => {
  it('lavaTouch sets targets on fire and burn ticks at the owner’s turn start', () => {
    let g = newGame();
    place(g, 'p1', 'vanguard', 0, 'lavovy_skriatok'); // attack 1, lavaTouch
    place(g, 'p2', 'vanguard', 0, 'gorila', { armor: 0 });
    g = inCombat(g);
    g = applyAction(
      g,
      { type: 'ATTACK', player: 'p1', attacker: { lane: 'vanguard', slot: 0 }, target: { kind: 'unit', player: 'p2', lane: 'vanguard', slot: 0 }, useDice: false },
      Math.random,
    );
    const burned = g.players.p2.lanes.vanguard[0]!;
    expect(burned.burn).toBe(1);
    const hpAfterAttack = burned.hp;
    g = applyAction(g, { type: 'END_TURN', player: 'p1' }, Math.random);
    expect(g.players.p2.lanes.vanguard[0]!.hp).toBe(hpAfterAttack - 1);
  });

  it('acidTouch shreds armor first, then HP', () => {
    let g = newGame();
    place(g, 'p1', 'sanctum', 0, 'papagaj'); // attack 2, acidTouch
    place(g, 'p2', 'vanguard', 0, 'kamenny_strazca', { armor: 3 });
    g = inCombat(g);
    g = applyAction(
      g,
      { type: 'ATTACK', player: 'p1', attacker: { lane: 'sanctum', slot: 0 }, target: { kind: 'unit', player: 'p2', lane: 'vanguard', slot: 0 }, useDice: false },
      Math.random,
    );
    // 2 attack fully absorbed by armor (3 → 1), then 1 acid stack strips the last point.
    const hit = g.players.p2.lanes.vanguard[0]!;
    expect(hit.armor).toBe(0);
    expect(hit.hp).toBe(hit.maxHp);
  });

  it('the wall hides grounded sanctum units but not flyers', () => {
    const base = newGame();
    place(base, 'p1', 'vanguard', 0, 'opici_kral');
    place(base, 'p2', 'vanguard', 0, 'kamenny_strazca');
    place(base, 'p2', 'sanctum', 1, 'nebesky_vrabec');
    place(base, 'p2', 'sanctum', 2, 'rysoslav');
    const g = inCombat(base);
    const attack = (slot: number) =>
      applyAction(g, { type: 'ATTACK', player: 'p1', attacker: { lane: 'vanguard', slot: 0 }, target: { kind: 'unit', player: 'p2', lane: 'sanctum', slot }, useDice: false }, Math.random);
    expect(attack(1).players.p2.lanes.sanctum[1]).toBeNull();
    expect(() => attack(2)).toThrow('wallProtects');
  });

  it('pestControl finishes units at 3 HP or less through their armor, not healthier ones', () => {
    for (const [hp, dies] of [[3, true], [4, false]] as const) {
      let g = newGame();
      place(g, 'p1', 'vanguard', 0, 'megadrak');
      place(g, 'p2', 'vanguard', 0, 'khadga', { hp, armor: 9 });
      g = applyAction(
        inCombat(g),
        { type: 'ATTACK', player: 'p1', attacker: { lane: 'vanguard', slot: 0 }, target: { kind: 'unit', player: 'p2', lane: 'vanguard', slot: 0 }, useDice: false },
        Math.random,
      );
      expect(g.players.p2.lanes.vanguard[0] === null).toBe(dies);
    }
  });

  it('pestControl exterminates tokens through their armor', () => {
    let g = newGame();
    place(g, 'p1', 'vanguard', 0, 'megadrak');
    place(g, 'p2', 'vanguard', 0, 'lavovy_skriatok', { armor: 5 });
    g = inCombat(g);
    g = applyAction(
      g,
      { type: 'ATTACK', player: 'p1', attacker: { lane: 'vanguard', slot: 0 }, target: { kind: 'unit', player: 'p2', lane: 'vanguard', slot: 0 }, useDice: false },
      Math.random,
    );
    expect(g.players.p2.lanes.vanguard[0]).toBeNull();
  });

  it('berserker dice requirement drops with missing HP, floored at 2+', () => {
    const g = newGame();
    const fresh = place(g, 'p1', 'vanguard', 0, 'bojovy_kohut');
    expect(effectiveThreshold(fresh)).toBe(5);
    const wounded = place(g, 'p1', 'vanguard', 1, 'bojovy_kohut', { hp: 1 });
    expect(effectiveThreshold(wounded)).toBe(2);
  });

  it('agile units can hop lanes once per turn during combat', () => {
    let g = newGame();
    place(g, 'p1', 'vanguard', 0, 'opici_kral');
    g = inCombat(g);
    g = applyAction(
      g,
      { type: 'MOVE_UNIT', player: 'p1', from: { lane: 'vanguard', slot: 0 }, to: { lane: 'sanctum', slot: 2 } },
      Math.random,
    );
    expect(g.players.p1.lanes.vanguard[0]).toBeNull();
    expect(g.players.p1.lanes.sanctum[2]?.cardId).toBe('opici_kral');
    expect(() =>
      applyAction(
        g,
        { type: 'MOVE_UNIT', player: 'p1', from: { lane: 'sanctum', slot: 2 }, to: { lane: 'vanguard', slot: 0 } },
        Math.random,
      ),
    ).toThrow('alreadyMoved');
  });
});

describe('dice-boosted attacks', () => {
  it('Megadrak AoE (3+) hits the target and its cross neighbours', () => {
    let g = newGame();
    place(g, 'p1', 'vanguard', 0, 'megadrak'); // attack 3
    place(g, 'p2', 'vanguard', 1, 'gorila', { armor: 0, hp: 7 });
    place(g, 'p2', 'vanguard', 0, 'kamenny_strazca', { armor: 0 }); // left neighbour
    place(g, 'p2', 'sanctum', 1, 'nebesky_vrabec'); // aligned back-line slot, 2 HP
    g.players.p1.mana = 5;
    g = inCombat(g);
    g = applyAction(
      g,
      { type: 'ATTACK', player: 'p1', attacker: { lane: 'vanguard', slot: 0 }, target: { kind: 'unit', player: 'p2', lane: 'vanguard', slot: 1 }, useDice: true },
      d6seq(4), // success vs 3+
    );
    expect(g.players.p1.mana).toBe(3); // paid the 2-mana dice cost
    expect(g.players.p2.lanes.vanguard[1]!.hp).toBe(2); // 7 - 4, then 1 acid bleed
    expect(g.players.p2.lanes.vanguard[0]).toBeNull(); // 3 HP warden dies
    expect(g.players.p2.lanes.sanctum[1]).toBeNull(); // 2 HP sparrow dies
    expect(g.players.p2.lanes.vanguard[1]!.burn).toBe(1); // Láva ∞ sticks to survivors
  });

  it('a failed dice roll still lands the basic attack', () => {
    let g = newGame();
    place(g, 'p1', 'vanguard', 0, 'megadrak');
    place(g, 'p2', 'vanguard', 1, 'gorila', { armor: 0, hp: 7 });
    // hp/maxHp pinned explicitly so this test doesn't depend on kamenny_strazca's current base stats.
    place(g, 'p2', 'vanguard', 0, 'kamenny_strazca', { armor: 0, hp: 4, maxHp: 4 });
    g.players.p1.mana = 5;
    g = inCombat(g);
    g = applyAction(
      g,
      { type: 'ATTACK', player: 'p1', attacker: { lane: 'vanguard', slot: 0 }, target: { kind: 'unit', player: 'p2', lane: 'vanguard', slot: 1 }, useDice: true },
      d6seq(2), // fails vs 3+
    );
    expect(g.players.p2.lanes.vanguard[1]!.hp).toBe(2); // basic damage + acid bleed applied
    expect(g.players.p2.lanes.vanguard[0]!.hp).toBe(4); // no AoE splash
  });

  it('Medvebor cleave (4+) hits left/right neighbours in the same lane only', () => {
    let g = newGame();
    place(g, 'p1', 'vanguard', 0, 'medvebor'); // attack 3
    place(g, 'p2', 'vanguard', 0, 'gorila', { armor: 0, hp: 6 }); // left neighbour, 6 HP
    place(g, 'p2', 'vanguard', 1, 'mahisa', { armor: 0, hp: 7, maxHp: 7 }); // primary, 7 HP
    // hp/maxHp pinned explicitly so this test doesn't depend on kamenny_strazca's current base stats.
    place(g, 'p2', 'vanguard', 2, 'kamenny_strazca', { armor: 0, hp: 4, maxHp: 4 }); // right neighbour, 4 HP
    place(g, 'p2', 'sanctum', 1, 'nebesky_vrabec'); // aligned back slot must stay safe
    g.players.p1.mana = 5;
    g = inCombat(g);
    g = applyAction(
      g,
      { type: 'ATTACK', player: 'p1', attacker: { lane: 'vanguard', slot: 0 }, target: { kind: 'unit', player: 'p2', lane: 'vanguard', slot: 1 }, useDice: true },
      d6seq(4), // success vs 4+
    );
    expect(g.players.p2.lanes.vanguard[0]!.hp).toBe(3);
    expect(g.players.p2.lanes.vanguard[1]!.hp).toBe(4);
    expect(g.players.p2.lanes.vanguard[2]!.hp).toBe(1);
    expect(g.players.p2.lanes.sanctum[1]!.hp).toBe(2); // cleave never reaches the back line
  });

  it('Rysoslav stormcall (4+) zaps every enemy unit on the board', () => {
    let g = newGame();
    place(g, 'p1', 'sanctum', 0, 'rysoslav');
    place(g, 'p2', 'vanguard', 0, 'kamenny_strazca', { armor: 1 }); // armor absorbs the bolt
    place(g, 'p2', 'sanctum', 2, 'nebesky_vrabec'); // 2 HP
    g.players.p1.mana = 4;
    g = inCombat(g);
    g = applyAction(g, { type: 'ACTIVATE', player: 'p1', unit: { lane: 'sanctum', slot: 0 } }, d6seq(5));
    const guard = g.players.p2.lanes.vanguard[0]!;
    expect(guard.armor).toBe(0);
    expect(guard.hp).toBe(guard.maxHp);
    expect(g.players.p2.lanes.sanctum[2]!.hp).toBe(1);
  });

  it('Gorila fortifies with advantage (2d6, keep better)', () => {
    let g = newGame();
    place(g, 'p1', 'vanguard', 0, 'gorila', { hp: 2, armor: 0 });
    g.players.p1.mana = 3;
    g = inCombat(g);
    g = applyAction(
      g,
      { type: 'ACTIVATE', player: 'p1', unit: { lane: 'vanguard', slot: 0 } },
      d6seq(2, 6), // low die fails, advantage keeps the 6
    );
    const gorila = g.players.p1.lanes.vanguard[0]!;
    expect(gorila.hp).toBe(5); // +3 heal
    expect(gorila.armor).toBe(3);
    const dice = g.log.filter((e) => e.kind === 'dice').at(-1)!;
    expect(dice.kind === 'dice' && dice.rolls).toEqual([2, 6]);
  });

  it('rejects activated abilities outside the combat phase', () => {
    const g = newGame();
    place(g, 'p1', 'vanguard', 0, 'gorila');
    g.players.p1.mana = 3;
    expect(() =>
      applyAction(
        g,
        { type: 'ACTIVATE', player: 'p1', unit: { lane: 'vanguard', slot: 0 } },
        d6seq(6),
      ),
    ).toThrow('combatPhaseOnly');
  });
});

describe('Pekelné zaklínadlo (push-your-luck spell)', () => {
  it('deals chain damage, heals the caster, and overloads on a 6', () => {
    let g = newGame();
    place(g, 'p2', 'vanguard', 0, 'gorila', { armor: 0, hp: 6 }); // 6 HP target
    g.players.p1.hand = ['pekelne_zaklinadlo'];
    g.players.p1.mana = 3;
    g.players.p1.nexusHp = 20;
    g = applyAction(
      g,
      { type: 'PLAY_CARD', player: 'p1', handIndex: 0, target: { kind: 'unit', player: 'p2', lane: 'vanguard', slot: 0 } },
      d6seq(3, 5, 6), // 2 successes, then overload
    );
    expect(g.players.p2.lanes.vanguard[0]!.hp).toBe(2); // 6 - 2×2
    // +2 healed from successes, −3 overload backlash.
    expect(g.players.p1.nexusHp).toBe(19);
  });

  it('stops damaging once the declared unit target dies', () => {
    let g = newGame();
    place(g, 'p2', 'vanguard', 0, 'lavovy_skriatok'); // 1 HP
    g.players.p1.hand = ['pekelne_zaklinadlo'];
    g.players.p1.mana = 3;
    g = applyAction(
      g,
      { type: 'PLAY_CARD', player: 'p1', handIndex: 0, target: { kind: 'unit', player: 'p2', lane: 'vanguard', slot: 0 } },
      d6seq(4, 4, 1), // two successes, then a safe stop
    );
    expect(g.players.p2.lanes.vanguard[0]).toBeNull();
    expect(g.players.p2.nexusHp).toBe(30);
  });
});

describe('anti-stall rules', () => {
  it('applies escalating fatigue when the active player cannot draw', () => {
    let g = newGame();
    g.active = 'p2';
    g.players.p1.deck = [];
    g.players.p1.nexusHp = 3;

    g = applyAction(g, { type: 'END_TURN', player: 'p2' }, Math.random);
    expect(g.players.p1.fatigue).toBe(1);
    expect(g.players.p1.nexusHp).toBe(2);
    g = applyAction(g, { type: 'END_TURN', player: 'p1' }, Math.random);
    g.players.p1.deck = [];
    g = applyAction(g, { type: 'END_TURN', player: 'p2' }, Math.random);
    expect(g.players.p1.nexusHp).toBe(0);
    expect(g.winner).toBe('p2');
  });

  it('resolves a game that reaches the hard turn limit', () => {
    const g = newGame();
    g.turn = 80;
    const next = applyAction(g, { type: 'END_TURN', player: 'p1' }, Math.random);
    expect(next.winner).toBe('p2');
    expect(next.log.some((event) => event.kind === 'msg' && event.msgKey === 'turnLimit')).toBe(true);
  });
});

describe('action shape hardening (never trust the client)', () => {
  it('rejects PLAY_CARD with a slot outside the lane bounds', () => {
    const g = newGame();
    g.players.p1.hand = ['kamenny_strazca'];
    g.players.p1.mana = 3;
    expect(() =>
      applyAction(
        g,
        { type: 'PLAY_CARD', player: 'p1', handIndex: 0, lane: 'vanguard', slot: 99 },
        Math.random,
      ),
    ).toThrow('invalidSlot');
  });

  it('rejects MOVE_UNIT whose destination slot is outside the lane bounds', () => {
    let g = newGame();
    place(g, 'p1', 'vanguard', 0, 'opici_kral'); // agile
    g = inCombat(g);
    expect(() =>
      applyAction(
        g,
        {
          type: 'MOVE_UNIT',
          player: 'p1',
          from: { lane: 'vanguard', slot: 0 },
          to: { lane: 'sanctum', slot: 99 },
        },
        Math.random,
      ),
    ).toThrow('invalidSlot');
    // The unit must stay put — a rejected move is not a partial move.
    expect(g.players.p1.lanes.vanguard[0]?.cardId).toBe('opici_kral');
  });

  it('rejects an ATTACK whose target.player is spoofed to the attacker\u2019s own seat', () => {
    let g = newGame();
    place(g, 'p1', 'vanguard', 0, 'megadrak');
    g = inCombat(g);
    expect(() =>
      applyAction(
        g,
        {
          type: 'ATTACK',
          player: 'p1',
          attacker: { lane: 'vanguard', slot: 0 },
          target: { kind: 'nexus', player: 'p1' },
          useDice: false,
        },
        Math.random,
      ),
    ).toThrow('invalidTarget');
    // Nothing should have happened — not even the attacker's own nexus.
    expect(g.players.p1.nexusHp).toBe(30);
  });

  it('rejects a spoofed unit target the same way', () => {
    let g = newGame();
    place(g, 'p1', 'vanguard', 0, 'megadrak');
    g = inCombat(g);
    expect(() =>
      applyAction(
        g,
        {
          type: 'ATTACK',
          player: 'p1',
          attacker: { lane: 'vanguard', slot: 0 },
          target: { kind: 'unit', player: 'p1', lane: 'vanguard', slot: 0 },
          useDice: false,
        },
        Math.random,
      ),
    ).toThrow('invalidTarget');
  });
});

describe('crossNeighbors', () => {
  it('returns left, right and the aligned slot in the other lane', () => {
    expect(crossNeighbors({ lane: 'vanguard', slot: 1 })).toEqual([
      { lane: 'vanguard', slot: 0 },
      { lane: 'vanguard', slot: 2 },
      { lane: 'sanctum', slot: 1 },
    ]);
    expect(crossNeighbors({ lane: 'sanctum', slot: 0 })).toEqual([
      { lane: 'sanctum', slot: 1 },
      { lane: 'vanguard', slot: 0 },
    ]);
  });
});
