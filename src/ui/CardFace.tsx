import { useEffect, useState } from 'react';
import { getCard } from '../game/cards';
import type { Faction } from '../game/types';
import { useLang } from '../i18n';
import { CardArt } from './CardArt';
import { Card3D, prefersReducedMotion, useCardTilt } from './Card3D';
import { ArmorIcon, AttackIcon, HpIcon } from './icons';
import { sfxCardFlip, sfxDeal } from './sfx';

const FACTION_BG: Record<Faction, string> = {
  lava: 'from-red-950 to-orange-950',
  nature: 'from-emerald-950 to-green-950',
  celestial: 'from-sky-950 to-indigo-950',
};

interface Props {
  cardId: string;
  selected?: boolean;
  affordable?: boolean;
  onClick?: () => void;
  interactive?: boolean;
  /** Sizes the card by its grid column instead of the row's height (phones held sideways). */
  fluid?: boolean;
  /**
   * When set, the card is dealt face-down and flips over after this delay —
   * used for freshly drawn cards in the hand.
   */
  dealDelayMs?: number;
}

/** A card in hand — full-bleed art on top, name banner, rules text and stats. */
export function CardFace({ cardId, selected = false, affordable = true, onClick, interactive = true, fluid = false, dealDelayMs }: Props) {
  const { lx, t } = useLang();
  const card = getCard(cardId);
  const tilt = useCardTilt(10);
  const [revealed, setRevealed] = useState(() => dealDelayMs === undefined || prefersReducedMotion());

  useEffect(() => {
    if (revealed) return;
    sfxDeal();
    const timer = setTimeout(() => {
      setRevealed(true);
      sfxCardFlip();
    }, dealDelayMs);
    return () => clearTimeout(timer);
  }, [revealed, dealDelayMs]);

  const front = (
    <div className="@container h-full w-full rounded-[inherit]">
      <div
        className={`card-frame card-frame--${card.rarity} flex h-full w-full flex-col overflow-hidden rounded-[inherit] bg-gradient-to-b ${FACTION_BG[card.faction]}`}
      >
        {/* Art fills the top half of the card; a card too narrow for its text shows more of it. */}
        <div className="relative h-[62%] w-full shrink-0 @min-[6rem]:h-[44%]">
          <CardArt cardId={cardId} className="h-full w-full" glyphClass="text-5xl" />
          <span className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-black/70 to-transparent" />
          <span className="absolute left-1 top-1 flex h-7 w-7 rotate-45 items-center justify-center rounded-sm border border-cyan-200 bg-gradient-to-br from-cyan-400 to-blue-700 shadow-lg">
            <span className="-rotate-45 text-sm font-bold text-white drop-shadow">{card.cost}</span>
          </span>
        </div>

        <span className="shrink-0 truncate px-1 pt-0.5 text-center text-[10px] font-semibold text-amber-100 @min-[6rem]:text-[11px] @min-[8rem]:text-xs @min-[14rem]:text-base">
          {lx(card.name)}
        </span>
        <span className="hidden px-1.5 pt-0.5 text-left text-[10px] leading-tight text-stone-200 @min-[6rem]:line-clamp-3 @min-[8.5rem]:line-clamp-4 @min-[10rem]:line-clamp-5 @min-[10rem]:text-[11px] @min-[12.5rem]:line-clamp-none @min-[14rem]:pt-2 @min-[14rem]:text-sm">
          {lx(card.text)}
        </span>
        <div className="mt-auto flex items-center justify-between bg-black/40 px-1.5 py-0.5 text-xs font-bold">
          {card.type === 'unit' ? (
            <>
              <span className="flex items-center gap-0.5 text-orange-300"><AttackIcon className="h-2.5 w-2.5" /> {card.attack}</span>
              {card.armor > 0 && <span className="flex items-center gap-0.5 text-stone-300"><ArmorIcon className="h-2.5 w-2.5" /> {card.armor}</span>}
              <span className="flex items-center gap-0.5 text-red-400"><HpIcon className="h-2.5 w-2.5" /> {card.maxHp}</span>
            </>
          ) : (
            <span className="mx-auto uppercase tracking-widest text-fuchsia-300">{t('spell_badge')}</span>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <button
      type="button"
      onClick={interactive ? onClick : undefined}
      // Not `disabled`: the hand's hold-to-preview needs pointer events.
      aria-disabled={!interactive}
      tabIndex={interactive ? undefined : -1}
      aria-pressed={selected}
      aria-label={`${lx(card.name)}. ${t('a11y_card_cost', { n: card.cost })}. ${lx(card.text)}`}
      title={lx(card.text)}
      onPointerMove={tilt.onPointerMove}
      onPointerLeave={tilt.onPointerLeave}
      // A dealt card starts up by the draw pile (player bar, top right) and
      // slides into place while it turns face-up.
      style={revealed ? undefined : { transform: 'translate(70%, -60%) rotate(12deg) scale(0.6)' }}
      className={`relative h-full min-h-16 aspect-[5/7] shrink-0 ${fluid ? 'compact:h-auto compact:min-h-0 compact:w-full' : ''} origin-bottom card-shape transition-transform ${revealed ? 'duration-500' : 'duration-0'} ${
        selected
          ? '-translate-y-4 scale-110 z-20'
          : 'hover:-translate-y-2 hover:scale-105 hover:z-10'
      } ${affordable ? '' : 'opacity-40 grayscale'}`}
    >
      <Card3D
        front={front}
        flipped={!revealed}
        className={`card3d--${card.rarity} h-full w-full ${
          selected ? 'shadow-[0_0_18px_rgba(245,158,11,0.9)] ring-4 ring-amber-400' : ''
        }`}
      />
    </button>
  );
}
