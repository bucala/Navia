import { useEffect, useState } from 'react';
import { getCard, getUnitCard } from '../game/cards';
import { effectiveThreshold, opponentOf, wallBlocks } from '../game/engine';
import { NEXUS_DANGER_HP } from '../game/constants';
import { nextStepHint } from '../game/hints';
import type { Action, GameViewState, LaneId, PlayerId, SlotRef, TargetRef, UnitState } from '../game/types';
import { CardFace } from './CardFace';
import { CardArt } from './CardArt';
import { CardBack } from './Card3D';
import { CardPreview, deckSize, DrawPile, SpellBolt, TurnBanner, usePreviewGesture, type PreviewTarget } from './BoardFx';
import { ArmorIcon, AttackIcon, HpIcon, ManaIcon, NexusHeartIcon } from './icons';
import { UnitSlot, type SlotHighlight } from './UnitToken';
import { slotFxKey, useCombatFx } from './useCombatFx';
import { useDragScroll } from './useDragScroll';
import { FloatingPopup } from './FloatingPopup';
import { useLang } from '../i18n';

type Selection =
  | { mode: 'idle' }
  | { mode: 'hand'; index: number }
  | { mode: 'unit'; ref: SlotRef }
  | { mode: 'move'; ref: SlotRef }
  | { mode: 'dicePrompt'; attacker: SlotRef; target: TargetRef };

interface Props {
  state: GameViewState;
  dispatch: (action: Action) => boolean;
  /** Whose seat this client renders — locally the active player, online the assigned seat. */
  viewpoint: PlayerId;
  /** False while it's the opponent's turn (or an action awaits the server). */
  canAct: boolean;
  /** Opens the match log; rendered in the player bar on phones only. */
  onShowLog?: () => void;
  /** False while something covers the board (hot-seat hand-off) — the turn banner waits. */
  announceTurns?: boolean;
}

function sameSlot(a: SlotRef, b: SlotRef): boolean {
  return a.lane === b.lane && a.slot === b.slot;
}

function ManaBar({ mana, maxMana, label }: { mana: number; maxMana: number; label: string }) {
  return (
    <div className="flex items-center gap-0.5" title={label}>
      {Array.from({ length: Math.max(mana, maxMana) }, (_, i) => (
        // Pips past the cap are the going-second catch-up bonus.
        <span
          key={i}
          className={`h-2 w-2 rotate-45 sm:h-3 sm:w-3 compact:h-2 compact:w-2 rounded-sm ${i >= maxMana ? 'bg-amber-400' : i < mana ? 'bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.7)]' : 'bg-black/50 ring-1 ring-amber-900/70'}`}
        />
      ))}
      <span className="ml-1 text-xs text-cyan-300">
        {mana}/{maxMana}
      </span>
    </div>
  );
}

/**
 * Stable React keys for a hand: the nth copy of a card keeps its key when
 * other cards leave, so only freshly drawn cards mount (and flip in). The
 * seat is part of the key so a pass-and-play handoff re-deals the new hand.
 */
function stableHandKeys(seat: PlayerId, hand: string[]): string[] {
  const seen = new Map<string, number>();
  return hand.map((cardId) => {
    const n = seen.get(cardId) ?? 0;
    seen.set(cardId, n + 1);
    return `${seat}:${cardId}#${n}`;
  });
}

/** The opponent's hidden hand as a small fan of card backs. */
function OpponentHand({ count, label }: { count: number; label: string }) {
  const shown = Math.min(count, 7);
  return (
    <span className="flex items-center gap-1.5 text-xs text-amber-100/60" title={label}>
      <span aria-hidden="true" className="relative flex h-7 items-end" style={{ width: `${12 + shown * 7}px` }}>
        {Array.from({ length: shown }, (_, i) => {
          const spread = shown > 1 ? i / (shown - 1) - 0.5 : 0;
          return (
            <span
              key={i}
              className="card-shape absolute bottom-0 h-6 w-[17px] origin-bottom shadow-[0_1px_0_#a87434,-1px_0_2px_rgba(0,0,0,0.6)]"
              style={{ ['--card-rim' as string]: '1px', left: `${i * 7}px`, transform: `rotate(${spread * 28}deg) translateY(${Math.abs(spread) * 3}px)` }}
            >
              <CardBack />
            </span>
          );
        })}
      </span>
      <span className="sr-only whitespace-nowrap sm:not-sr-only compact:sr-only">{label}</span>
    </span>
  );
}

/** The arena, rendered from the given seat's perspective. */
export function Board({ state, dispatch, viewpoint, canAct, onShowLog, announceTurns = true }: Props) {
  const { t, lx } = useLang();
  const laneLabel = (lane: LaneId) => t(lane === 'vanguard' ? 'lane_vanguard' : 'lane_sanctum');
  const [selection, setSelection] = useState<Selection>({ mode: 'idle' });
  const me = state.players[viewpoint];
  const foe = state.players[opponentOf(viewpoint)];
  const foeHasVanguard = foe.lanes.vanguard.some((u) => u !== null);
  const { fx, nexusFx, spell } = useCombatFx(state);
  const [preview, setPreview] = useState<PreviewTarget | null>(null);
  const previewGesture = usePreviewGesture(setPreview);
  const handScroll = useDragScroll<HTMLDivElement>();
  const handKeys = stableHandKeys(viewpoint, me.hand);

  // Drop stale selections when the turn or seat changes.
  useEffect(() => setSelection({ mode: 'idle' }), [state.active, viewpoint]);

  const reset = () => setSelection({ mode: 'idle' });
  const act = (action: Action) => {
    if (dispatch(action)) reset();
  };
  useEffect(() => {
    if (selection.mode !== 'dicePrompt') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') reset();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selection.mode]);

  // ── Selection-derived helpers ─────────────────────────────────────────────

  const selectedHandCard = selection.mode === 'hand' ? getCard(me.hand[selection.index]) : null;

  const selectedUnit: UnitState | null =
    selection.mode === 'unit' || selection.mode === 'move'
      ? me.lanes[selection.ref.lane][selection.ref.slot]
      : null;
  const selectedUnitCard = selectedUnit ? getUnitCard(selectedUnit.cardId) : null;

  // Selected hand card must actually be payable — otherwise every slot would
  // light up as "playable" only to reject the card with a mana error on click.
  const canAffordSelected = !selectedHandCard || me.mana >= selectedHandCard.cost;

  const canPlaceAt = (lane: LaneId, slot: number): boolean =>
    selectedHandCard?.type === 'unit' &&
    state.phase === 'main' &&
    selectedHandCard.lane === lane &&
    canAffordSelected &&
    !me.lanes[lane][slot];

  const isAttackTarget = (lane: LaneId, slot: number): boolean => {
    if (!foe.lanes[lane][slot]) return false;
    if (selectedHandCard?.type === 'spell') return canAffordSelected; // spells ignore the wall
    if (selection.mode !== 'unit' || state.phase !== 'combat' || !selectedUnit?.ready || !selectedUnitCard) return false;
    return !wallBlocks(foe, { kind: 'unit', lane, slot }, selectedUnitCard);
  };

  const nexusTargetable =
    selection.mode === 'unit' && state.phase === 'combat' && !!selectedUnit?.ready && !foeHasVanguard;

  const canMoveTo = (lane: LaneId, slot: number): boolean =>
    selection.mode === 'move' && lane !== selection.ref.lane && !me.lanes[lane][slot];

  // Pulse the button that moves the turn along once nothing else is left to do.
  const hint = canAct ? nextStepHint(state, me.id) : null;

  // ── Click handlers ────────────────────────────────────────────────────────

  const clickHandCard = (index: number) => {
    if (!canAct || state.phase !== 'main') return;
    setSelection(selection.mode === 'hand' && selection.index === index ? { mode: 'idle' } : { mode: 'hand', index });
  };

  const clickMySlot = (lane: LaneId, slot: number) => {
    if (!canAct) return;
    if (selection.mode === 'hand' && canPlaceAt(lane, slot)) {
      act({ type: 'PLAY_CARD', player: me.id, handIndex: selection.index, lane, slot });
      return;
    }
    if (selection.mode === 'move' && canMoveTo(lane, slot)) {
      act({ type: 'MOVE_UNIT', player: me.id, from: selection.ref, to: { lane, slot } });
      return;
    }
    const unit = me.lanes[lane][slot];
    if (unit) {
      const ref = { lane, slot };
      setSelection(
        (selection.mode === 'unit' || selection.mode === 'move') && sameSlot(selection.ref, ref)
          ? { mode: 'idle' }
          : { mode: 'unit', ref },
      );
    }
  };

  const clickFoeSlot = (lane: LaneId, slot: number) => {
    if (!canAct || !foe.lanes[lane][slot]) return;
    const target: TargetRef = { kind: 'unit', player: foe.id, lane, slot };
    if (selection.mode === 'hand' && selectedHandCard?.type === 'spell' && canAffordSelected) {
      act({ type: 'PLAY_CARD', player: me.id, handIndex: selection.index, target });
      return;
    }
    if (selection.mode === 'unit' && isAttackTarget(lane, slot)) {
      startAttack(selection.ref, target);
    }
  };

  const clickFoeNexus = () => {
    if (!canAct) return;
    if (selection.mode === 'unit' && nexusTargetable) {
      startAttack(selection.ref, { kind: 'nexus', player: foe.id });
    }
  };

  /** Offer the dice rider when the attacker has one and the mana is there. */
  const startAttack = (attacker: SlotRef, target: TargetRef) => {
    const unit = me.lanes[attacker.lane][attacker.slot];
    const card = unit ? getUnitCard(unit.cardId) : null;
    if (card?.dice && !card.dice.activation && me.mana >= card.dice.manaCost) {
      setSelection({ mode: 'dicePrompt', attacker, target });
    } else {
      act({ type: 'ATTACK', player: me.id, attacker, target, useDice: false });
    }
  };

  // ── Row renderers ─────────────────────────────────────────────────────────

  const renderLane = (owner: 'me' | 'foe', lane: LaneId) => {
    const player = owner === 'me' ? me : foe;
    return (
      <div className="flex min-h-0 items-center justify-center gap-1 py-1 compact:py-0.5 sm:gap-2">
        {/* Vertical on phones so the label fits its narrow gutter; a dark pill keeps
            it legible over the arena decorations behind it. */}
        <span className="relative z-10 w-4 shrink-0 self-stretch overflow-hidden text-ellipsis whitespace-nowrap rotate-180 rounded border border-amber-900/50 bg-black/60 py-0.5 text-center text-[7px] font-semibold uppercase tracking-tight text-amber-100/80 shadow-[0_2px_6px_rgba(0,0,0,0.5)] [writing-mode:vertical-rl] sm:w-14 sm:self-auto sm:rotate-0 sm:px-1 sm:py-0.5 sm:text-right sm:text-[9px] sm:tracking-widest sm:[writing-mode:horizontal-tb] md:w-16 lg:w-20 lg:text-[10px] compact:text-[8px] compact:tracking-tight">
          {laneLabel(lane)}
        </span>
        <div className="lane-slots flex h-full min-h-0 flex-1 items-center justify-center gap-1 sm:gap-2">
          {player.lanes[lane].map((unit, slot) => {
            let highlight: SlotHighlight = 'none';
            if (owner === 'me') {
              if (canPlaceAt(lane, slot)) highlight = 'place';
              else if (canMoveTo(lane, slot)) highlight = 'move';
              else if (
                (selection.mode === 'unit' || selection.mode === 'move') &&
                sameSlot(selection.ref, { lane, slot })
              )
                highlight = 'selected';
            } else if (isAttackTarget(lane, slot)) {
              highlight = 'attack';
            }
            return (
              <UnitSlot
                key={slot}
                unit={unit}
                highlight={highlight}
                enemySide={owner === 'foe'}
                fx={fx[slotFxKey(player.id, lane, slot)]}
                slotKey={slotFxKey(player.id, lane, slot)}
                gestureProps={unit ? previewGesture({ cardId: unit.cardId, unit }) : undefined}
                interactive={
                  canAct &&
                  (owner === 'me'
                    ? Boolean(unit) || canPlaceAt(lane, slot) || canMoveTo(lane, slot)
                    : isAttackTarget(lane, slot))
                }
                onClick={() => (owner === 'me' ? clickMySlot(lane, slot) : clickFoeSlot(lane, slot))}
              />
            );
          })}
        </div>
        <span className="hidden w-14 shrink-0 sm:block md:w-16 lg:w-20" />
      </div>
    );
  };

  const dicePromptUnit =
    selection.mode === 'dicePrompt'
      ? me.lanes[selection.attacker.lane][selection.attacker.slot]
      : null;
  const dicePromptCard = dicePromptUnit ? getUnitCard(dicePromptUnit.cardId) : null;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto compact:grid compact:grid-cols-[minmax(0,1fr)_minmax(15rem,37%)] compact:grid-rows-[auto_minmax(0,1fr)] compact:overflow-hidden">
      {/* Opponent bar */}
      <div className="navia-surface relative z-10 flex shrink-0 items-center justify-between gap-2 border-b border-amber-800/60 px-4 py-2 shadow-[0_4px_12px_rgba(0,0,0,0.5)] compact:px-3 compact:py-0.5">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <span className="truncate font-semibold text-amber-100">{foe.name}</span>
          <OpponentHand count={foe.hand.length} label={t('cards_in_hand', { n: foe.hand.length })} />
          <DrawPile count={deckSize(foe)} label={t('deck_pile', { n: deckSize(foe) })} />
        </div>
        <ManaBar mana={foe.mana} maxMana={foe.maxMana} label={t('mana_label', { m: foe.mana, max: foe.maxMana })} />
        <button
          type="button"
          onClick={clickFoeNexus}
          disabled={!nexusTargetable}
          aria-label={t('a11y_nexus', { name: foe.name, hp: foe.nexusHp })}
          className={`nexus-badge ${nexusTargetable ? 'nexus-badge--target' : ''} ${nexusFx[foe.id]?.kind === 'damage' ? 'animate-hit' : ''} ${foe.nexusHp <= NEXUS_DANGER_HP ? 'nexus-danger' : ''}`}
          title={t('nexus_title')}
        >
          <span className="inline-flex items-center gap-1"><NexusHeartIcon className="h-3.5 w-3.5" /> {foe.nexusHp}</span>
          <FloatingPopup popup={nexusFx[foe.id]} className="-top-2" />
        </button>
      </div>

      {/* Arena */}
      <div className="arena-bg flex flex-1 min-h-[8rem] flex-col justify-center relative overflow-hidden compact:min-h-0">
        {/* Environmental Battlefield Assets */}
        <img
          src="/art/assets/rune_monolith.webp"
          alt=""
          aria-hidden="true"
          draggable={false}
          decoding="async"
          className="pointer-events-none absolute left-1 sm:left-4 top-3 h-24 sm:h-36 md:h-44 w-auto z-0 opacity-80 drop-shadow-[0_10px_15px_rgba(0,0,0,0.8)]"
        />
        <img
          src="/art/assets/mana_crystals.webp"
          alt=""
          aria-hidden="true"
          draggable={false}
          decoding="async"
          className="pointer-events-none absolute right-1 sm:right-4 top-4 h-20 sm:h-32 md:h-40 w-auto z-0 opacity-85 drop-shadow-[0_8px_20px_rgba(56,189,248,0.4)]"
        />
        <img
          src="/art/assets/battle_banner.webp"
          alt=""
          aria-hidden="true"
          draggable={false}
          decoding="async"
          className="pointer-events-none absolute left-2 sm:left-6 bottom-3 h-24 sm:h-36 md:h-44 w-auto z-0 opacity-80 drop-shadow-[0_10px_15px_rgba(0,0,0,0.8)]"
        />
        <img
          src="/art/assets/rune_altar.webp"
          alt=""
          aria-hidden="true"
          draggable={false}
          decoding="async"
          className="pointer-events-none absolute right-2 sm:right-6 bottom-3 h-16 sm:h-24 md:h-32 w-auto z-0 opacity-80 drop-shadow-[0_10px_15px_rgba(0,0,0,0.8)]"
        />

        <div className="relative z-10 grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_minmax(0,1fr)_auto_minmax(0,1fr)_minmax(0,1fr)] py-1">
          {renderLane('foe', 'sanctum')}
          {renderLane('foe', 'vanguard')}

          {/* Mid controls */}
          <div className="navia-surface my-1 flex items-center justify-center gap-4 border-y border-amber-800/60 py-1.5 compact:my-0 compact:py-0.5 shadow-[0_6px_16px_rgba(0,0,0,0.55)]">
            <span className="text-xs text-amber-100/80">
              {t('turn_label', { n: state.turn })} ·{' '}
              <span className="font-semibold text-amber-300">
                {state.phase === 'main' ? t('phase_main') : t('phase_combat')}
              </span>
            </span>
            {state.phase === 'main' && (
              <button
                onClick={() => act({ type: 'ENTER_COMBAT', player: me.id })}
                disabled={!canAct}
                title={hint === 'combat' ? t('hint_combat') : undefined}
                className={`navia-btn navia-btn--blood navia-btn--sm ${hint === 'combat' ? 'btn-hint' : ''}`}
              >
                {t('btn_combat')}
              </button>
            )}
            <button
              onClick={() => act({ type: 'END_TURN', player: me.id })}
              disabled={!canAct}
              title={hint === 'end' ? t('hint_end_turn') : undefined}
              className={`navia-btn navia-btn--sm ${hint === 'end' ? 'btn-hint' : ''}`}
            >
              {t('btn_endturn')}
            </button>
          </div>

          {renderLane('me', 'vanguard')}
          {renderLane('me', 'sanctum')}
        </div>

        <TurnBanner state={state} viewpoint={viewpoint} enabled={announceTurns} />

      </div>

      {/* Player bar + hand */}
      <div className="hand-tray relative flex min-h-[12rem] min-w-0 shrink grow-0 basis-[clamp(14rem,36dvh,24rem)] flex-col overflow-hidden border-t border-amber-800/60 px-4 py-2 compact:col-start-2 compact:row-span-2 compact:row-start-1 compact:min-h-0 compact:border-l compact:border-t-0 compact:px-2 compact:pb-0">
        <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate font-semibold text-amber-100">{me.name}</span>
            {onShowLog && (
              <button
                type="button"
                onClick={onShowLog}
                title={t('log_show')}
                aria-label={t('log_show')}
                className="navia-btn navia-btn--sm shrink-0 !p-1 lg:hidden"
              >
                <img src="/art/icons/icon-scroll.svg" alt="" aria-hidden="true" className="h-4 w-4" />
              </button>
            )}
          </span>
          <ManaBar mana={me.mana} maxMana={me.maxMana} label={t('mana_label', { m: me.mana, max: me.maxMana })} />
          <span className="flex items-center gap-3">
            <DrawPile count={deckSize(me)} label={t('deck_pile', { n: deckSize(me) })} />
            <span
              title={me.nexusHp <= NEXUS_DANGER_HP ? t('nexus_danger') : undefined}
              className={`nexus-badge ${nexusFx[me.id]?.kind === 'damage' ? 'animate-hit' : ''} ${me.nexusHp <= NEXUS_DANGER_HP ? 'nexus-danger' : ''}`}
            >
              <span className="inline-flex items-center gap-1"><NexusHeartIcon className="h-3.5 w-3.5" /> {me.nexusHp}</span>
              <FloatingPopup popup={nexusFx[me.id]} className="-top-2" />
            </span>
          </span>
        </div>
        {/* Selected-unit action bar — over the hand's headroom, so it neither
            resizes the board nor covers the lanes the unit can act on. */}
        {selection.mode === 'unit' && selectedUnit && selectedUnitCard && (
          <div className="navia-surface absolute inset-x-0 top-[3.25rem] z-20 flex flex-wrap items-center justify-center gap-3 border-y border-amber-800/60 px-4 py-2 text-xs shadow-[0_6px_18px_rgba(0,0,0,0.55)]">
          <div className="flex items-center gap-2">
            <div className="h-10 w-8 shrink-0 overflow-hidden rounded border border-amber-500/60 shadow">
              <CardArt cardId={selectedUnitCard.id} className="h-full w-full object-cover object-[center_15%]" />
            </div>
            <div className="text-left">
              <span className="font-bold text-amber-100 block">{lx(selectedUnitCard.name)}</span>
              <span className="inline-flex items-center gap-1 text-[10px] text-stone-300">
                <AttackIcon className="h-2.5 w-2.5" /> {selectedUnitCard.attack} ·
                <ArmorIcon className="h-2.5 w-2.5" /> {selectedUnit.armor} ·
                <HpIcon className="h-2.5 w-2.5" /> {selectedUnit.hp}/{selectedUnitCard.maxHp}
              </span>
            </div>
          </div>
          {!selectedUnit.ready && <span className="italic text-stone-400">{t('action_exhausted')}</span>}
          {selectedUnitCard.dice?.activation && selectedUnit.ready && state.phase === 'combat' && (
            <button
              onClick={() => act({ type: 'ACTIVATE', player: me.id, unit: selection.ref })}
              disabled={me.mana < selectedUnitCard.dice.manaCost}
              className="navia-btn navia-btn--fire navia-btn--sm"
            >
              <img src="/art/icons/icon-dice.svg" alt="" aria-hidden="true" className="h-4 w-4" />
              {lx(selectedUnitCard.dice.label)} ({selectedUnitCard.dice.threshold}+, {selectedUnitCard.dice.manaCost}
              <ManaIcon className="h-2.5 w-2.5" />)
            </button>
          )}
          {selectedUnitCard.keywords.includes('agile') &&
            state.phase === 'combat' &&
            !selectedUnit.movedThisTurn && (
              <button
                onClick={() => setSelection({ mode: 'move', ref: selection.ref })}
                className="navia-btn navia-btn--sm"
              >
                {t('action_move')}
              </button>
            )}
          <button onClick={reset} className="navia-btn navia-btn--sm opacity-80">
            {t('action_cancel')}
          </button>
        </div>
      )}
        {selection.mode === 'move' && (
          <div className="navia-surface absolute inset-x-0 top-[3.25rem] z-20 flex items-center justify-center gap-2 border-y border-amber-800/60 py-1.5 text-xs text-amber-100">
            {t('move_hint')}
            <button onClick={reset} className="navia-btn navia-btn--sm">
              {t('action_cancel')}
            </button>
          </div>
        )}
        <div
          ref={handScroll.ref}
          onPointerDown={handScroll.onPointerDown}
          onClickCapture={handScroll.onClickCapture}
          className="no-scrollbar relative z-10 flex min-h-0 min-w-0 w-full flex-1 cursor-grab items-stretch gap-3 overflow-x-auto overflow-y-hidden px-4 pb-4 pt-[clamp(1.9rem,6dvh,3.25rem)] active:cursor-grabbing sm:gap-4 compact:grid compact:auto-rows-max compact:grid-cols-3 compact:gap-2 compact:overflow-y-auto compact:px-1.5 compact:pt-5"
        >
          {me.hand.length === 0 && <span className="py-6 text-xs text-amber-100/70">{t('hand_empty')}</span>}
          {me.hand.map((cardId, i) => (
            // `contents` keeps the flex layout; the wrapper only listens for the hold preview.
            <div key={handKeys[i]} className="contents" {...previewGesture({ cardId }, { hover: false })}>
              <CardFace
                cardId={cardId}
                fluid
                dealDelayMs={200 + Math.min(i, 6) * 140}
                selected={selection.mode === 'hand' && selection.index === i}
                affordable={canAct && getCard(cardId).cost <= me.mana && state.phase === 'main'}
                interactive={canAct && state.phase === 'main'}
                onClick={() => clickHandCard(i)}
              />
            </div>
          ))}
        </div>
        {selectedHandCard && (
          <p
            className={`pointer-events-none absolute inset-x-0 bottom-0.5 z-20 text-center text-xs drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] ${
              canAffordSelected ? 'text-amber-100/80' : 'text-red-300'
            }`}
          >
            {!canAffordSelected
              ? t('afford_hint', { cost: selectedHandCard.cost, mana: me.mana })
              : selectedHandCard.type === 'unit'
                ? t('place_hint', { lane: laneLabel(selectedHandCard.lane) })
                : t('spell_hint')}
          </p>
        )}
      </div>

      {/* Dice rider prompt */}
      {selection.mode === 'dicePrompt' && dicePromptCard?.dice && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="dice-prompt-title"
            className="menu-panel w-80 max-w-[calc(100vw-2rem)] p-5 text-center"
          >
            <p id="dice-prompt-title" className="mb-1 font-semibold text-amber-100">{lx(dicePromptCard.name)}</p>
            <p className="mb-4 text-xs text-stone-300">
              {t('dice_prompt', {
                label: lx(dicePromptCard.dice.label),
                t: effectiveThreshold(me.lanes[selection.attacker.lane][selection.attacker.slot]!),
                n: dicePromptCard.dice.manaCost,
              })}
            </p>
            <div className="flex justify-center gap-2">
              <button
                autoFocus
                onClick={() =>
                  act({ type: 'ATTACK', player: me.id, attacker: selection.attacker, target: selection.target, useDice: false })
                }
                className="navia-btn navia-btn--sm"
              >
                {t('dice_basic')}
              </button>
              <button
                onClick={() =>
                  act({ type: 'ATTACK', player: me.id, attacker: selection.attacker, target: selection.target, useDice: true })
                }
                className="navia-btn navia-btn--fire navia-btn--sm"
              >
                {t('dice_roll_btn', { n: dicePromptCard.dice.manaCost })}
              </button>
              <button onClick={reset} className="navia-btn navia-btn--sm opacity-80">
                {t('action_cancel')}
              </button>
            </div>
          </div>
        </div>
      )}

      <SpellBolt spell={spell} viewpoint={viewpoint} />
      <CardPreview target={preview} />
    </div>
  );
}
