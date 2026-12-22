/**
 * Core game engine — a pure reducer over GameState (GDD §2).
 *
 * `applyAction` never mutates its input; it clones, validates, applies and
 * returns the new state. Player-facing output is language-neutral: log
 * entries are structured message keys (localized by the UI) and thrown
 * errors are short codes (mapped to text client-side). All randomness
 * comes from the injected Rng; in multiplayer this reducer runs inside
 * the GameRoom Durable Object.
 */
import {
  BURN_TICK_DAMAGE,
  EXTERMINATE_HP,
  MAX_MANA,
  MAX_MATCH_TURNS,
  NEXUS_HP,
  OPENING_PLAYABLE_COST,
  SANCTUM_SLOTS,
  SECOND_PLAYER_CATCH_UP_TURNS,
  SECOND_PLAYER_HAND_BONUS,
  STARTING_HAND,
  VANGUARD_SLOTS,
} from './constants';
import { getCard, getUnitCard, STARTER_DECK } from './cards';
import { rollChain, rollCheck } from './dice';
import type {
  Action,
  GameState,
  LaneId,
  MsgKey,
  PlayerId,
  PlayerState,
  Rng,
  SlotRef,
  TargetRef,
  UnitCardDef,
  UnitState,
} from './types';

// ── Setup ───────────────────────────────────────────────────────────────────

function shuffle<T>(items: T[], rng: Rng): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function createPlayer(
  id: PlayerId,
  name: string,
  rng: Rng,
  openingHandSize: number,
  deckList?: string[],
): PlayerState {
  const deck = shuffle(deckList ?? STARTER_DECK, rng);
  const hand = deck.splice(0, openingHandSize);
  // Automatic mulligan: when the deck permits it, swap an expensive opener
  // for a card that can be played by turn two.
  if (
    hand.length > 0 &&
    !hand.some((cardId) => getCard(cardId).cost <= OPENING_PLAYABLE_COST)
  ) {
    const playableIndex = deck.findIndex(
      (cardId) => getCard(cardId).cost <= OPENING_PLAYABLE_COST,
    );
    if (playableIndex >= 0) {
      const expensiveIndex = hand.reduce((best, cardId, index) =>
        getCard(cardId).cost > getCard(hand[best]).cost ? index : best, 0);
      [hand[expensiveIndex], deck[playableIndex]] = [deck[playableIndex], hand[expensiveIndex]];
    }
  }
  return {
    id,
    name,
    nexusHp: NEXUS_HP,
    mana: 0,
    maxMana: 0,
    fatigue: 0,
    deck,
    hand,
    lanes: {
      vanguard: Array<UnitState | null>(VANGUARD_SLOTS).fill(null),
      sanctum: Array<UnitState | null>(SANCTUM_SLOTS).fill(null),
    },
  };
}

export function createGame(
  rng: Rng,
  names: [string, string] = ['Hráč 1', 'Hráč 2'],
  decks?: [string[] | undefined, string[] | undefined],
): GameState {
  const active: PlayerId = rng() < 0.5 ? 'p1' : 'p2';
  const second = opponentOf(active);
  const state: GameState = {
    players: {
      p1: createPlayer(
        'p1',
        names[0],
        rng,
        STARTING_HAND + (second === 'p1' ? SECOND_PLAYER_HAND_BONUS : 0),
        decks?.[0],
      ),
      p2: createPlayer(
        'p2',
        names[1],
        rng,
        STARTING_HAND + (second === 'p2' ? SECOND_PLAYER_HAND_BONUS : 0),
        decks?.[1],
      ),
    },
    active,
    startingPlayer: active,
    catchUpManaTurns: SECOND_PLAYER_CATCH_UP_TURNS,
    turn: 1,
    phase: 'main',
    winner: null,
    log: [],
    nextUid: 1,
    nextLogId: 1,
  };
  // The starting player skips the turn-one draw (initiative is its own reward).
  startTurn(state, { draw: false });
  logMsg(state, 'gameStart', { player: state.players[active].name });
  return state;
}

// ── Helpers ─────────────────────────────────────────────────────────────────

export function opponentOf(player: PlayerId): PlayerId {
  return player === 'p1' ? 'p2' : 'p1';
}

export function logMsg(state: GameState, msgKey: MsgKey, params: Record<string, string | number> = {}): void {
  state.log.push({ id: state.nextLogId++, kind: 'msg', msgKey, params });
}

/** True for the two real lane ids — client-supplied refs are unchecked JSON, not the SlotRef type. */
function isLaneId(lane: unknown): lane is LaneId {
  return lane === 'vanguard' || lane === 'sanctum';
}

/** Bounds-checked slot lookup — never throws and never treats an out-of-range slot as "empty". */
function unitAt(player: PlayerState, ref: SlotRef): UnitState | null {
  if (!isLaneId(ref.lane)) return null;
  const lane = player.lanes[ref.lane];
  if (!Number.isInteger(ref.slot) || ref.slot < 0 || ref.slot >= lane.length) return null;
  return lane[ref.slot] ?? null;
}

function cardOf(unit: UnitState): UnitCardDef {
  return getUnitCard(unit.cardId);
}

function laneHasUnits(player: Pick<PlayerState, 'lanes'>, lane: LaneId): boolean {
  return player.lanes[lane].some((u) => u !== null);
}

/** Berserker units need less on the dice the more they are wounded (min 2+). */
export function effectiveThreshold(unit: UnitState): number {
  const card = cardOf(unit);
  if (!card.dice) return 7;
  if (!card.keywords.includes('berserker')) return card.dice.threshold;
  return Math.max(2, card.dice.threshold - (unit.maxHp - unit.hp));
}

function damageNexus(state: GameState, player: PlayerId, amount: number): void {
  const p = state.players[player];
  p.nexusHp = Math.max(0, p.nexusHp - amount);
  logMsg(state, 'nexusDamage', { player: p.name, n: amount, hp: p.nexusHp });
  if (p.nexusHp <= 0 && !state.winner) {
    state.winner = opponentOf(player);
    logMsg(state, 'winner', { player: state.players[state.winner].name });
  }
}

/** Armor absorbs damage first; pestControl kills weakened units outright, past their armor. */
function damageUnit(
  state: GameState,
  owner: PlayerId,
  ref: SlotRef,
  amount: number,
  opts: { pestControl?: boolean } = {},
): void {
  const player = state.players[owner];
  const unit = unitAt(player, ref);
  if (!unit) return;
  const card = cardOf(unit);
  if (opts.pestControl && unit.hp <= EXTERMINATE_HP) {
    unit.hp = 0;
    logMsg(state, 'exterminate', { card: card.id });
  } else {
    const absorbed = Math.min(unit.armor, amount);
    unit.armor -= absorbed;
    unit.hp -= amount - absorbed;
    if (absorbed > 0) logMsg(state, 'unitDamageAbsorbed', { card: card.id, n: amount, a: absorbed });
    else logMsg(state, 'unitDamage', { card: card.id, n: amount });
  }
  cleanupIfDead(state, owner, ref);
}

/** Kyselina: each stack strips 1 armor; stacks past armor deal 1 damage. */
function applyAcid(state: GameState, owner: PlayerId, ref: SlotRef, stacks: number): void {
  const player = state.players[owner];
  const unit = unitAt(player, ref);
  if (!unit) return;
  const card = cardOf(unit);
  let shredded = 0;
  let bled = 0;
  for (let i = 0; i < stacks; i++) {
    if (unit.armor > 0) {
      unit.armor--;
      shredded++;
    } else {
      unit.hp--;
      bled++;
    }
  }
  if (shredded > 0) logMsg(state, 'acidArmor', { card: card.id, n: shredded });
  if (bled > 0) logMsg(state, 'acidHp', { card: card.id, n: bled });
  cleanupIfDead(state, owner, ref);
}

function cleanupIfDead(state: GameState, owner: PlayerId, ref: SlotRef): void {
  const player = state.players[owner];
  const unit = unitAt(player, ref);
  if (unit && unit.hp <= 0) {
    player.lanes[ref.lane][ref.slot] = null;
    logMsg(state, 'unitDies', { card: unit.cardId });
  }
}

/** Left/right neighbours in the same lane (cleave sweep). */
export function laneNeighbors(ref: SlotRef): SlotRef[] {
  const laneSize = ref.lane === 'vanguard' ? VANGUARD_SLOTS : SANCTUM_SLOTS;
  const neighbors: SlotRef[] = [];
  if (ref.slot > 0) neighbors.push({ lane: ref.lane, slot: ref.slot - 1 });
  if (ref.slot < laneSize - 1) neighbors.push({ lane: ref.lane, slot: ref.slot + 1 });
  return neighbors;
}

/** Cross-shaped AoE neighbours (piškvorková mriežka): left, right, and the aligned slot in the other lane. */
export function crossNeighbors(ref: SlotRef): SlotRef[] {
  const otherLane: LaneId = ref.lane === 'vanguard' ? 'sanctum' : 'vanguard';
  return [...laneNeighbors(ref), { lane: otherLane, slot: ref.slot }];
}

/**
 * The vanguard wall: while it stands, sanctum and Nexus cannot be attacked.
 * Flyers live above it: they strike sanctum units behind the wall, and the
 * wall can't hide them either. The Nexus stays protected from everyone.
 */
export function wallBlocks(
  defender: Pick<PlayerState, 'lanes'>,
  target: { kind: 'nexus' } | ({ kind: 'unit' } & SlotRef),
  attackerCard: UnitCardDef,
): boolean {
  if (!laneHasUnits(defender, 'vanguard')) return false;
  if (target.kind === 'nexus') return true;
  if (target.lane === 'vanguard' || attackerCard.keywords.includes('flying')) return false;
  const unit = defender.lanes.sanctum[target.slot];
  return !(unit && cardOf(unit).keywords.includes('flying'));
}

function assertLegalTarget(state: GameState, attacker: PlayerId, target: TargetRef, attackerCard: UnitCardDef): void {
  const defender = state.players[opponentOf(attacker)];
  if (wallBlocks(defender, target, attackerCard)) {
    throw new Error('wallProtects');
  }
  if (target.kind === 'unit' && !unitAt(defender, target)) {
    throw new Error('targetEmpty');
  }
}

function startTurn(state: GameState, { draw = true }: { draw?: boolean } = {}): void {
  const player = state.players[state.active];
  player.maxMana = Math.min(MAX_MANA, player.maxMana + 1);
  player.mana = player.maxMana;
  state.phase = 'main';

  // Catch-up for the player going second: temporary mana above the cap.
  if (state.active !== state.startingPlayer && (state.catchUpManaTurns ?? 0) > 0) {
    state.catchUpManaTurns = (state.catchUpManaTurns ?? 0) - 1;
    player.mana += 1;
    logMsg(state, 'catchUpMana', { player: player.name });
  }

  // Draw one card (skipped only on the starting player's first turn).
  if (draw) {
    const drawn = player.deck.shift();
    if (drawn) player.hand.push(drawn);
    else {
      player.fatigue = (player.fatigue ?? 0) + 1;
      logMsg(state, 'fatigue', { player: player.name, n: player.fatigue });
      damageNexus(state, player.id, player.fatigue);
      if (state.winner) return;
    }
  }

  // Static effects (GDD §2.2): burn ticks on the active player's units.
  for (const lane of ['vanguard', 'sanctum'] as const) {
    player.lanes[lane].forEach((unit, slot) => {
      if (!unit) return;
      unit.ready = true;
      unit.movedThisTurn = false;
      if (unit.burn > 0) {
        const dmg = unit.burn * BURN_TICK_DAMAGE;
        unit.hp -= dmg;
        logMsg(state, 'burnTick', { card: unit.cardId, n: dmg });
        cleanupIfDead(state, player.id, { lane, slot });
      }
    });
  }
}

// ── Actions ─────────────────────────────────────────────────────────────────

export function applyAction(prev: GameState, action: Action, rng: Rng): GameState {
  if (prev.winner) throw new Error('gameOver');
  if (action.player !== prev.active) throw new Error('notYourTurn');
  const state = structuredClone(prev);

  switch (action.type) {
    case 'PLAY_CARD':
      playCard(state, action, rng);
      break;
    case 'ENTER_COMBAT':
      if (state.phase !== 'main') throw new Error('combatAlready');
      state.phase = 'combat';
      logMsg(state, 'enterCombat', { player: state.players[state.active].name });
      break;
    case 'ATTACK':
      attack(state, action.attacker, action.target, action.useDice, rng);
      break;
    case 'ACTIVATE':
      activate(state, action.unit, rng);
      break;
    case 'MOVE_UNIT':
      moveUnit(state, action.from, action.to);
      break;
    case 'END_TURN': {
      state.active = opponentOf(state.active);
      state.turn++;
      if (state.turn > MAX_MATCH_TURNS) {
        resolveTurnLimit(state);
        break;
      }
      startTurn(state);
      if (!state.winner) {
        logMsg(state, 'turnStart', { n: state.turn, player: state.players[state.active].name });
      }
      break;
    }
  }
  return state;
}

function boardScore(player: PlayerState): number {
  const units = [...player.lanes.vanguard, ...player.lanes.sanctum];
  return (
    player.nexusHp * 100 +
    units.reduce(
      (total, unit) => total + (unit ? unit.hp + unit.armor + cardOf(unit).attack : 0),
      0,
    ) +
    player.hand.length
  );
}

function resolveTurnLimit(state: GameState): void {
  const p1Score = boardScore(state.players.p1);
  const p2Score = boardScore(state.players.p2);
  // Exact ties favour the player who went second, compensating for initiative.
  state.winner =
    p1Score === p2Score
      ? opponentOf(state.startingPlayer ?? 'p1')
      : p1Score > p2Score
        ? 'p1'
        : 'p2';
  logMsg(state, 'turnLimit', { player: state.players[state.winner].name });
  logMsg(state, 'winner', { player: state.players[state.winner].name });
}

function playCard(
  state: GameState,
  action: Extract<Action, { type: 'PLAY_CARD' }>,
  rng: Rng,
): void {
  if (state.phase !== 'main') throw new Error('mainPhaseOnly');
  const player = state.players[state.active];
  const cardId = player.hand[action.handIndex];
  if (!cardId) throw new Error('invalidHandCard');
  const card = getCard(cardId);
  if (card.cost > player.mana) throw new Error('noMana');

  if (card.type === 'unit') {
    const lane = action.lane;
    const slot = action.slot;
    if (lane === undefined || slot === undefined) throw new Error('needSlot');
    if (lane !== card.lane) throw new Error('wrongLane');
    if (!Number.isInteger(slot) || slot < 0 || slot >= player.lanes[lane].length) throw new Error('invalidSlot');
    if (player.lanes[lane][slot]) throw new Error('slotTaken');
    player.mana -= card.cost;
    player.hand.splice(action.handIndex, 1);
    player.lanes[lane][slot] = {
      uid: state.nextUid++,
      cardId: card.id,
      hp: card.maxHp,
      maxHp: card.maxHp,
      armor: card.armor,
      burn: 0,
      ready: false, // summoning sickness — acts from the owner's next turn
      movedThisTurn: false,
    };
    logMsg(state, 'summon', { player: player.name, card: card.id, lane });
  } else {
    castInfernalChain(state, action, card, rng);
  }
}

function castInfernalChain(
  state: GameState,
  action: Extract<Action, { type: 'PLAY_CARD' }>,
  card: ReturnType<typeof getCard>,
  rng: Rng,
): void {
  if (card.type !== 'spell') throw new Error('notASpell');
  const target = action.target;
  if (!target || target.kind !== 'unit' || target.player === state.active) {
    throw new Error('spellNeedsTarget');
  }
  const player = state.players[state.active];
  // Spells are not "direct attacks" (GDD §2.1) — they ignore the vanguard wall,
  // but the initial target must exist.
  if (!unitAt(state.players[target.player], target)) {
    throw new Error('targetEmpty');
  }
  player.mana -= card.cost;
  player.hand.splice(action.handIndex, 1);
  logMsg(state, 'spellCast', { player: player.name, card: card.id });

  const chain = rollChain(rng);
  state.log.push({
    id: state.nextLogId++,
    kind: 'dice',
    player: state.active,
    source: card.id,
    ability: null,
    rolls: chain.rolls,
    kept: chain.rolls[chain.rolls.length - 1],
    threshold: 3,
    success: chain.successes > 0,
  });

  for (const roll of chain.rolls) {
    if (roll >= 3 && roll <= 5) {
      // The chain remains attached to its declared unit; it never redirects
      // later links into a different target.
      const targetUnit = unitAt(state.players[target.player], target);
      if (targetUnit) {
        damageUnit(state, target.player, target, card.spell.damagePerSuccess);
        player.nexusHp = Math.min(NEXUS_HP, player.nexusHp + card.spell.healPerSuccess);
      }
    }
  }
  if (chain.outcome === 'overload') {
    logMsg(state, 'overload');
    damageNexus(state, state.active, card.spell.overloadSelfDamage);
  } else {
    logMsg(state, 'chainEnd', { n: chain.successes });
  }
}

function attack(
  state: GameState,
  attackerRef: SlotRef,
  target: TargetRef,
  useDice: boolean,
  rng: Rng,
): void {
  if (state.phase !== 'combat') throw new Error('combatPhaseOnly');
  const player = state.players[state.active];
  const attacker = unitAt(player, attackerRef);
  if (!attacker) throw new Error('noUnitHere');
  if (!attacker.ready) throw new Error('unitExhausted');
  const card = cardOf(attacker);
  // Never trust the client's target.player for the actual effect — the only legal target is the real opponent.
  const enemyId = opponentOf(state.active);
  if (target.player !== enemyId) throw new Error('invalidTarget');
  assertLegalTarget(state, state.active, target, card);

  // Dice rider (GDD §2.3): pay extra mana, roll, unlock the special effect on success.
  let diceSuccess = false;
  if (useDice) {
    if (!card.dice || card.dice.activation) throw new Error('noDiceAttack');
    if (player.mana < card.dice.manaCost) throw new Error('noDiceMana');
    player.mana -= card.dice.manaCost;
    const roll = rollCheck(rng, effectiveThreshold(attacker), card.keywords.includes('advantage'));
    state.log.push({
      id: state.nextLogId++,
      kind: 'dice',
      player: state.active,
      source: card.id,
      ability: card.dice.label,
      rolls: roll.rolls,
      kept: roll.kept,
      threshold: effectiveThreshold(attacker),
      success: roll.success,
    });
    diceSuccess = roll.success;
  }

  attacker.ready = false;
  state.log.push({
    id: state.nextLogId++,
    kind: 'attack',
    player: state.active,
    from: attackerRef,
    target,
  });

  if (target.kind === 'nexus') {
    let damage = card.attack;
    if (diceSuccess && card.dice?.effect.kind === 'berserk') damage += card.dice.effect.bonusDamage;
    logMsg(state, 'attackNexus', { card: card.id });
    damageNexus(state, enemyId, damage);
    return;
  }

  const primary: SlotRef = { lane: target.lane, slot: target.slot };
  const targets: SlotRef[] = [primary];
  if (diceSuccess && card.dice?.effect.kind === 'aoe') {
    logMsg(state, 'aoeTrigger', { card: card.id });
    targets.push(...crossNeighbors(primary));
  } else if (diceSuccess && card.dice?.effect.kind === 'cleave') {
    logMsg(state, 'cleaveTrigger', { card: card.id });
    targets.push(...laneNeighbors(primary));
  }

  for (const ref of targets) {
    const victim = unitAt(state.players[enemyId], ref);
    if (!victim) continue;
    let damage = card.attack;
    const isPrimary = ref.lane === primary.lane && ref.slot === primary.slot;
    if (isPrimary && diceSuccess && card.dice?.effect.kind === 'berserk') {
      damage += card.dice.effect.bonusDamage;
    }
    damageUnit(state, enemyId, ref, damage, {
      pestControl: card.keywords.includes('pestControl'),
    });
    // On-hit riders apply to survivors of every hit.
    const survivor = unitAt(state.players[enemyId], ref);
    if (survivor) {
      if (card.keywords.includes('lavaTouch')) {
        survivor.burn += 1;
        logMsg(state, 'burnApplied', { card: survivor.cardId });
      }
      if (card.keywords.includes('acidTouch')) {
        const extra = isPrimary && diceSuccess && card.dice?.effect.kind === 'acidBlast'
          ? card.dice.effect.stacks
          : 0;
        applyAcid(state, enemyId, ref, 1 + extra);
      }
    }
  }
}

function activate(state: GameState, ref: SlotRef, rng: Rng): void {
  if (state.phase !== 'combat') throw new Error('combatPhaseOnly');
  const player = state.players[state.active];
  const unit = unitAt(player, ref);
  if (!unit) throw new Error('noUnitHere');
  const card = cardOf(unit);
  if (!card.dice || !card.dice.activation) throw new Error('noActivation');
  if (!unit.ready) throw new Error('unitExhausted');
  if (player.mana < card.dice.manaCost) throw new Error('noMana');

  player.mana -= card.dice.manaCost;
  unit.ready = false;
  const roll = rollCheck(rng, card.dice.threshold, card.keywords.includes('advantage'));
  state.log.push({
    id: state.nextLogId++,
    kind: 'dice',
    player: state.active,
    source: card.id,
    ability: card.dice.label,
    rolls: roll.rolls,
    kept: roll.kept,
    threshold: card.dice.threshold,
    success: roll.success,
  });
  if (!roll.success) {
    logMsg(state, 'diceFail');
    return;
  }

  const effect = card.dice.effect;
  if (effect.kind === 'fortify') {
    unit.hp = Math.min(unit.maxHp, unit.hp + effect.heal);
    unit.armor += effect.armor;
    logMsg(state, 'fortify', { card: card.id, heal: effect.heal, armor: effect.armor });
  } else if (effect.kind === 'blessVanguard') {
    for (const ally of player.lanes.vanguard) {
      if (!ally) continue;
      ally.hp = Math.min(ally.maxHp, ally.hp + effect.heal);
      ally.armor += effect.armor;
    }
    logMsg(state, 'bless', { card: card.id, heal: effect.heal, armor: effect.armor });
  } else if (effect.kind === 'stormcall') {
    logMsg(state, 'stormcall', { card: card.id });
    const enemyId = opponentOf(state.active);
    const enemy = state.players[enemyId];
    for (const lane of ['vanguard', 'sanctum'] as const) {
      for (let slot = 0; slot < enemy.lanes[lane].length; slot++) {
        if (enemy.lanes[lane][slot]) damageUnit(state, enemyId, { lane, slot }, effect.damage);
      }
    }
  }
}

function moveUnit(state: GameState, from: SlotRef, to: SlotRef): void {
  if (state.phase !== 'combat') throw new Error('moveCombatOnly');
  const player = state.players[state.active];
  const unit = unitAt(player, from);
  if (!unit) throw new Error('noUnitHere');
  const card = cardOf(unit);
  if (!card.keywords.includes('agile')) throw new Error('cantMove');
  if (unit.movedThisTurn) throw new Error('alreadyMoved');
  if (!isLaneId(to.lane) || !Number.isInteger(to.slot) || to.slot < 0 || to.slot >= player.lanes[to.lane].length) {
    throw new Error('invalidSlot');
  }
  if (to.lane === from.lane) throw new Error('mustChangeLane');
  if (player.lanes[to.lane][to.slot]) throw new Error('targetSlotTaken');
  player.lanes[to.lane][to.slot] = unit;
  player.lanes[from.lane][from.slot] = null;
  unit.movedThisTurn = true;
  logMsg(state, 'move', { card: card.id, lane: to.lane });
}
