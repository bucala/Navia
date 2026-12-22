/**
 * Duch Arény — a simple deterministic opponent for single player.
 * Pure function over GameState, so it is testable and could later run
 * server-side too. Policy: develop the board, then attack with every
 * ready unit (vanguard targets first, dice riders whenever affordable),
 * use activated abilities on damaged units, and pass.
 */
import { getCard, getUnitCard } from './cards';
import { effectiveThreshold, opponentOf, wallBlocks } from './engine';
import type { Action, GameState, PlayerId, PlayerState, SlotRef, UnitState } from './types';

function effectiveHealth(unit: UnitState): number {
  return unit.hp + unit.armor;
}

function occupiedSlots(state: GameState, seat: PlayerId): { ref: SlotRef; unit: UnitState }[] {
  const player = state.players[seat];
  return (['vanguard', 'sanctum'] as const).flatMap((lane) =>
    player.lanes[lane].flatMap((unit, slot) =>
      unit ? [{ ref: { lane, slot }, unit }] : [],
    ),
  );
}

export function chooseAiAction(state: GameState, seat: PlayerId): Action {
  const me = state.players[seat];
  const foe = state.players[opponentOf(seat)];

  if (state.phase === 'main') {
    const enemyUnits = occupiedSlots(state, foe.id).sort(
      (a, b) => effectiveHealth(a.unit) - effectiveHealth(b.unit),
    );
    const spellIndex = me.hand.findIndex((cardId) => {
      const card = getCard(cardId);
      // The chain can backfire (Overload) — never gamble the last few Nexus HP on it.
      return card.type === 'spell' && card.cost <= me.mana && me.nexusHp > card.spell.overloadSelfDamage;
    });
    if (spellIndex >= 0 && enemyUnits.length > 0) {
      const target = enemyUnits[0].ref;
      return {
        type: 'PLAY_CARD',
        player: seat,
        handIndex: spellIndex,
        target: { kind: 'unit', player: foe.id, ...target },
      };
    }

    // Develop the strongest affordable body, rather than depending on deck order.
    const candidates = me.hand
      .map((cardId, handIndex) => ({ card: getCard(cardId), handIndex }))
      .filter(({ card }) => card.type === 'unit' && card.cost <= me.mana)
      .sort((a, b) => b.card.cost - a.card.cost);
    for (const { card, handIndex } of candidates) {
      if (card.type !== 'unit') continue;
      const slot = me.lanes[card.lane].findIndex((unit) => unit === null);
      if (slot >= 0) {
        return { type: 'PLAY_CARD', player: seat, handIndex, lane: card.lane, slot };
      }
    }
    return { type: 'ENTER_COMBAT', player: seat };
  }

  const ready = occupiedSlots(state, seat)
    .filter(({ unit }) => unit.ready)
    .sort((a, b) => getUnitCard(b.unit.cardId).attack - getUnitCard(a.unit.cardId).attack);

  // Use activations only when their board effect has useful targets.
  for (const { ref, unit } of ready) {
    const card = getUnitCard(unit.cardId);
    if (!card.dice?.activation || me.mana < card.dice.manaCost) continue;
    const effect = card.dice.effect;
    const useful =
      (effect.kind === 'fortify' && unit.hp < unit.maxHp) ||
      (effect.kind === 'blessVanguard' &&
        me.lanes.vanguard.some((ally) => ally && ally.hp < ally.maxHp)) ||
      (effect.kind === 'stormcall' && occupiedSlots(state, foe.id).length >= 2);
    if (useful) return { type: 'ACTIVATE', player: seat, unit: ref };
  }

  const foeHasWall = foe.lanes.vanguard.some(Boolean);
  for (const { ref, unit } of ready) {
    const card = getUnitCard(unit.cardId);
    // An open Nexus goes first; otherwise the weakest unit in reach (flyers
    // reach over the wall, and enemy flyers are in reach of everyone).
    const reachable = foeHasWall
      ? occupiedSlots(state, foe.id)
          .filter(({ ref: at }) => !wallBlocks(foe, { kind: 'unit', ...at }, card))
          .sort((a, b) => effectiveHealth(a.unit) - effectiveHealth(b.unit))
      : [];
    const target = reachable.length > 0
      ? ({ kind: 'unit', player: foe.id, ...reachable[0].ref } as const)
      : ({ kind: 'nexus', player: foe.id } as const);
    const threshold = effectiveThreshold(unit);
    const useDice =
      !!card.dice &&
      !card.dice.activation &&
      me.mana >= card.dice.manaCost &&
      // Spend mana on reliable riders, or when berserk bonus can secure lethal.
      (threshold <= 4 ||
        (target.kind === 'nexus' &&
          card.dice.effect.kind === 'berserk' &&
          card.attack + card.dice.effect.bonusDamage >= foe.nexusHp));
    return { type: 'ATTACK', player: seat, attacker: ref, target, useDice };
  }
  return agileMove(me) ?? { type: 'END_TURN', player: seat };
}

/** After attacking: a wounded agile unit hides behind the wall, a healthy one mans an empty wall. */
function agileMove(me: PlayerState): Action | null {
  const wall = me.lanes.vanguard.filter(Boolean).length;
  for (const lane of ['vanguard', 'sanctum'] as const) {
    const to = lane === 'vanguard' ? 'sanctum' : 'vanguard';
    const free = me.lanes[to].indexOf(null);
    if (free < 0) continue;
    for (const [slot, unit] of me.lanes[lane].entries()) {
      if (!unit || unit.movedThisTurn || !getUnitCard(unit.cardId).keywords.includes('agile')) continue;
      const wounded = unit.hp * 2 <= unit.maxHp;
      if (lane === 'vanguard' ? wounded && wall > 1 : wall === 0) {
        return { type: 'MOVE_UNIT', player: me.id, from: { lane, slot }, to: { lane: to, slot: free } };
      }
    }
  }
  return null;
}
