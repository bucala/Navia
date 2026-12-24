import type { DOMAttributes } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { getUnitCard } from '../game/cards';
import type { Faction, UnitState } from '../game/types';
import { useLang } from '../i18n';
import { CardArt } from './CardArt';
import { ArmorIcon, AttackIcon, BurnIcon, HpIcon } from './icons';
import { FloatingPopup } from './FloatingPopup';
import type { SlotFx } from './useCombatFx';

export type SlotHighlight = 'none' | 'place' | 'attack' | 'move' | 'selected';

const HIGHLIGHT_RING: Record<SlotHighlight, string> = {
  none: '',
  place: 'shadow-[0_0_15px_rgba(52,211,153,0.85)] ring-2 ring-emerald-400 cursor-pointer scale-[1.02] transition-[box-shadow,transform] duration-200',
  attack: 'shadow-[0_0_18px_rgba(239,68,68,0.9)] ring-2 ring-red-500 cursor-pointer',
  move: 'shadow-[0_0_15px_rgba(56,189,248,0.85)] ring-2 ring-sky-400 cursor-pointer scale-[1.02] transition-[box-shadow,transform] duration-200',
  selected: 'shadow-[0_0_20px_rgba(251,191,36,0.95)] ring-2 ring-yellow-300 scale-105 z-10',
};

const FACTION_BG: Record<Faction, string> = {
  lava: 'from-red-950 to-orange-900',
  nature: 'from-emerald-950 to-green-900',
  celestial: 'from-sky-950 to-indigo-900',
};

interface Props {
  unit: UnitState | null;
  highlight: SlotHighlight;
  /** Enemy units lunge downward (toward the viewer's side). */
  enemySide?: boolean;
  fx?: SlotFx;
  onClick?: () => void;
  interactive?: boolean;
  /** `${player}:${lane}:${slot}` — lets board effects (spell bolts) find this slot. */
  slotKey?: string;
  /** Hold/hover preview handlers from Board. */
  gestureProps?: DOMAttributes<HTMLButtonElement>;
}

/** One recessed stone slot in a lane — empty, or holding an animated unit. */
export function UnitSlot({ unit, highlight, enemySide = false, fx, onClick, interactive = false, slotKey, gestureProps }: Props) {
  const { lx, t } = useLang();
  const card = unit ? getUnitCard(unit.cardId) : null;
  const fxClasses = [
    fx?.lunge ? (enemySide ? 'animate-lunge-down' : 'animate-lunge-up') : '',
    fx?.hit ? 'animate-hit' : '',
  ].join(' ');

  const description =
    unit && card
      ? t('a11y_unit_slot', {
          name: lx(card.name),
          attack: card.attack,
          hp: unit.hp,
          armor: unit.armor,
        })
      : t('a11y_empty_slot');
  const action =
    highlight === 'place'
      ? t('a11y_place_here')
      : highlight === 'attack'
        ? t('a11y_attack_here')
        : highlight === 'move'
          ? t('a11y_move_here')
          : '';

  return (
    <button
      type="button"
      data-slot={slotKey}
      {...(unit ? gestureProps : undefined)}
      // aria-disabled instead of `disabled`: disabled buttons swallow pointer
      // events, and every occupied slot must still answer the hold preview.
      onClick={interactive ? onClick : undefined}
      aria-disabled={!interactive}
      tabIndex={interactive ? undefined : -1}
      aria-label={action ? `${description}. ${action}` : description}
      aria-pressed={highlight === 'selected'}
      className={`slot-alcove relative rounded-lg transition ${HIGHLIGHT_RING[highlight]}`}
    >
      <AnimatePresence>
        {unit && card && (
          <motion.div
            key={unit.uid}
            // Summoned units turn over into place like a card slammed onto the table.
            initial={{ rotateY: -100, scale: 1.25, y: -10, opacity: 0, transformPerspective: 500 }}
            animate={{ rotateY: 0, scale: 1, y: 0, opacity: 1, transformPerspective: 500 }}
            exit={{ scale: 0.4, opacity: 0, rotate: 10 }}
            transition={{ duration: 0.45, ease: [0.22, 1.2, 0.36, 1] }}
            title={lx(card.text)}
            className={`card-edge slot-frame slot-frame--${card.rarity} absolute rounded-[8%/6.4%] bg-gradient-to-b ${FACTION_BG[card.faction]} ${fxClasses}`}
          >
            <CardArt cardId={card.id} className="absolute inset-0 h-full w-full rounded-[4%]" glyphClass="text-3xl" />
            <span className="card-rim -inset-(--frame)" aria-hidden="true" />
            {/* Only where a name has room to be read; hold or hover shows the full card. */}
            <p className="absolute inset-x-0 bottom-[28cqw] hidden truncate bg-black/60 px-0.5 text-center text-[10px] leading-tight text-stone-100 @min-[4.5rem]:block">
              {lx(card.name)}
            </p>
            <span className="token-stat token-stat--attack"><AttackIcon />{card.attack}</span>
            {unit.armor > 0 && <span className="token-stat token-stat--armor"><ArmorIcon />{unit.armor}</span>}
            <span className="token-stat token-stat--hp"><HpIcon />{unit.hp}</span>
            {unit.burn > 0 && (
              <span className="absolute right-0.5 top-0.5 flex items-center gap-0.5 rounded-full bg-red-900/90 px-1 text-[clamp(8px,16cqw,12px)] font-bold"><BurnIcon className="h-2.5 w-2.5" />{unit.burn}</span>
            )}
            {unit.ready && (
              <span className="absolute left-[6cqw] top-[6cqw] flex h-[clamp(5px,12cqw,10px)] w-[clamp(5px,12cqw,10px)]">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-full w-full bg-emerald-500 shadow-[0_0_8px_#34d399]"></span>
              </span>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {fx?.hit && <span className="impact-burst" aria-hidden="true" />}
      <FloatingPopup popup={fx?.popup} className="top-1" />
    </button>
  );
}
