import { useState } from 'react';
import { getCard, STARTER_DECK } from '../game/cards';
import type { Faction } from '../game/types';
import { useLang } from '../i18n';
import { cachedDecks } from '../net/deckCache';
import { activeDeckId } from '../net/profile';
import { DeckPreview } from './DeckPreview';

/** The chosen cards for one seat; undefined means the starter deck. */
export type DeckChoice = string[] | undefined;

const FACTIONS: { id: Faction; bar: string }[] = [
  { id: 'lava', bar: 'bg-orange-500' },
  { id: 'nature', bar: 'bg-emerald-500' },
  { id: 'celestial', bar: 'bg-sky-400' },
];

/** Thin bar showing how a deck splits across the three factions. */
function FactionMix({ cards }: { cards: string[] }) {
  const { t } = useLang();
  const counts = FACTIONS.map(({ id }) => cards.filter((card) => getCard(card).faction === id).length);
  const label = FACTIONS.map(({ id }, i) => `${t(`faction_${id}`)}: ${counts[i]}`).join(', ');
  return (
    <span className="mt-1.5 flex h-1.5 w-full overflow-hidden rounded-full bg-black/40" role="img" aria-label={label} title={label}>
      {FACTIONS.map(({ id, bar }, i) =>
        counts[i] ? <span key={id} className={bar} style={{ width: `${(counts[i] / cards.length) * 100}%` }} /> : null,
      )}
    </span>
  );
}

/**
 * Pre-game deck choice for the AI and hot-seat games — one column per seat.
 * Seat 1 starts on the active deck (when it is still saved here), everyone
 * else on the starter deck.
 */
export function DeckPicker({ seats, onStart }: { seats: string[]; onStart: (decks: DeckChoice[]) => void }) {
  const { t } = useLang();
  const [decks] = useState(cachedDecks);
  const [picked, setPicked] = useState<(string | null)[]>(() => {
    const active = activeDeckId();
    return seats.map((_, i) => (i === 0 && decks.some((d) => d.id === active) ? active : null));
  });
  const options = [{ id: null, name: t('deckpick_starter'), cards: STARTER_DECK }, ...decks];

  return (
    <div className="flex flex-1 flex-col items-center overflow-y-auto px-3 py-6">
      <div className={`menu-panel my-auto flex w-full flex-col px-5 py-6 sm:px-8 ${seats.length > 1 ? 'max-w-2xl' : 'max-w-md'}`}>
        <h2 className="navia-heading text-center text-2xl font-bold">
          {t(seats.length > 1 ? 'deckpick_title_local' : 'deckpick_title')}
        </h2>
        <img src="/art/frames/ornament-divider.svg" alt="" aria-hidden="true" className="mx-auto mt-2 h-3 w-32" />

        <div className={`mt-4 grid gap-5 ${seats.length > 1 ? 'sm:grid-cols-2' : ''}`}>
          {seats.map((seat, seatIndex) => (
            <fieldset key={seat} className="min-w-0">
              {seats.length > 1 && (
                <legend className="mb-2 text-[11px] font-bold uppercase tracking-widest text-amber-200/70">{seat}</legend>
              )}
              <div className="flex flex-col gap-2">
                {options.map((deck) => {
                  const chosen = picked[seatIndex] === deck.id;
                  return (
                    <div key={deck.id ?? 'starter'} className="flex flex-col gap-2">
                      <button
                        type="button"
                        aria-pressed={chosen}
                        onClick={() => setPicked((prev) => prev.map((id, i) => (i === seatIndex ? deck.id : id)))}
                        className="menu-button w-full px-4 py-2.5 text-left"
                      >
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="truncate font-semibold text-amber-100">{deck.name}</span>
                          <span className="shrink-0 text-xs text-stone-400">{t('decks_cards', { n: deck.cards.length })}</span>
                        </span>
                        <FactionMix cards={deck.cards} />
                      </button>
                      {/* The chosen deck opens up to show what's inside. */}
                      {chosen && <DeckPreview cards={deck.cards} />}
                    </div>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>

        <button
          autoFocus
          onClick={() => onStart(picked.map((id) => decks.find((d) => d.id === id)?.cards))}
          className="navia-btn navia-btn--fire mt-6 py-3 text-sm"
        >
          {t('deckpick_start')}
        </button>
        <p className="mt-3 text-center text-xs text-stone-500">{t('deckpick_hint')}</p>
      </div>
    </div>
  );
}
