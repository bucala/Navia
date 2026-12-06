import { useEffect, useMemo, useState } from 'react';
import { getCard } from '../game/cards';
import { CURVE_MAX, summarizeDeck } from '../game/deck';
import { useLang } from '../i18n';
import { CardPreview } from './BoardFx';
import { CardArt } from './CardArt';

const RARITY_BORDER = {
  common: 'border-stone-500/70',
  rare: 'border-sky-400/80',
  legendary: 'border-amber-400',
} as const;

/** Mana curve: one bar per cost, the last column collects everything dearer. */
function ManaCurve({ curve }: { curve: number[] }) {
  const { t } = useLang();
  const peak = Math.max(1, ...curve);
  return (
    <figure className="flex flex-col items-center">
      <div className="flex h-12 items-end gap-1" role="img" aria-label={curve.map((n, cost) => `${cost}: ${n}`).join(', ')}>
        {curve.map((n, cost) => (
          <span key={cost} className="flex w-4 flex-col items-center justify-end gap-0.5">
            {n > 0 && <span className="text-[9px] font-bold leading-none text-amber-100/80">{n}</span>}
            <span
              className="w-full rounded-t-sm bg-gradient-to-t from-cyan-700 to-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.35)]"
              style={{ height: `${(n / peak) * 32}px` }}
            />
          </span>
        ))}
      </div>
      <div className="mt-0.5 flex gap-1 border-t border-amber-800/50 pt-0.5" aria-hidden="true">
        {curve.map((_, cost) => (
          <span key={cost} className="w-4 text-center text-[9px] text-stone-400">
            {cost === CURVE_MAX ? `${cost}+` : cost}
          </span>
        ))}
      </div>
      <figcaption className="mt-0.5 text-[9px] uppercase tracking-widest text-amber-200/60">{t('deckview_curve')}</figcaption>
    </figure>
  );
}

/**
 * What a deck holds, shown when a deck is clicked: every distinct card as a
 * small art tile (cost and copies), the mana curve and a units/spells
 * summary. Tapping a tile shows the full card.
 */
export function DeckPreview({ cards }: { cards: string[] }) {
  const { t, lx, lang } = useLang();
  const summary = useMemo(() => summarizeDeck(cards), [cards]);
  const [zoom, setZoom] = useState<string | null>(null);

  useEffect(() => {
    if (!zoom) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setZoom(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zoom]);

  const average = summary.averageCost.toLocaleString(lang === 'sk' ? 'sk-SK' : 'en-US', { maximumFractionDigits: 1 });

  return (
    <section
      aria-label={t('deckview_title')}
      className="deck-preview rounded-lg border border-amber-900/60 bg-black/35 p-3 shadow-[inset_0_2px_10px_rgba(0,0,0,0.65)]"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <dl className="grid grid-cols-[auto_auto] gap-x-2 gap-y-0.5 text-xs">
          <dt className="text-stone-400">{t('deckview_units')}</dt>
          <dd className="font-bold text-amber-100">{summary.units}</dd>
          <dt className="text-stone-400">{t('deckview_spells')}</dt>
          <dd className="font-bold text-amber-100">{summary.spells}</dd>
          <dt className="text-stone-400">{t('deckview_avg')}</dt>
          <dd className="font-bold text-cyan-300">{average}</dd>
        </dl>
        <ManaCurve curve={summary.curve} />
      </div>

      <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(4.25rem,1fr))] gap-2">
        {summary.entries.map(({ id, count }) => {
          const card = getCard(id);
          return (
            <li key={id}>
              <button
                type="button"
                onClick={() => setZoom(id)}
                title={lx(card.text)}
                aria-label={`${lx(card.name)} ×${count}. ${t('deckview_zoom')}`}
                className={`group relative block aspect-[3/4] w-full overflow-hidden rounded-md border-2 ${RARITY_BORDER[card.rarity]} shadow-[0_3px_8px_rgba(0,0,0,0.6)] transition-transform hover:-translate-y-0.5`}
              >
                <CardArt cardId={id} className="h-full w-full" glyphClass="text-2xl" />
                <span className="absolute left-0.5 top-0.5 flex h-5 w-5 rotate-45 items-center justify-center rounded-sm border border-cyan-200/70 bg-gradient-to-br from-sky-500 to-blue-700 shadow">
                  <span className="-rotate-45 text-[10px] font-extrabold text-white">{card.cost}</span>
                </span>
                {count > 1 && (
                  <span className="absolute bottom-0.5 right-0.5 rounded bg-black/80 px-1 text-[10px] font-extrabold text-amber-200 ring-1 ring-amber-500/60">
                    ×{count}
                  </span>
                )}
              </button>
              <p className="mt-0.5 truncate text-center text-[10px] leading-tight text-stone-300">{lx(card.name)}</p>
            </li>
          );
        })}
      </ul>

      {zoom && (
        <>
          {/* Full-screen catcher behind the (click-through) large card: any tap closes it. */}
          <button
            type="button"
            autoFocus
            aria-label={t('deckview_close')}
            onClick={() => setZoom(null)}
            className="fixed inset-0 z-40 cursor-zoom-out"
          />
          <CardPreview target={{ cardId: zoom }} />
        </>
      )}
    </section>
  );
}
