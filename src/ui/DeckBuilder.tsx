import { useEffect, useMemo, useState } from 'react';
import { CARDS } from '../game/cards';
import { DECK_MAX, DECK_MIN, MAX_COPIES, validateDeck } from '../game/deck';
import { cacheDecks } from '../net/deckCache';
import { activeDeckId, deckApi, setActiveDeckId, type Profile } from '../net/profile';
import { useProfileContext } from '../net/ProfileContext';
import { errorText, useLang } from '../i18n';
import { CardFace } from './CardFace';
import { DeckPreview } from './DeckPreview';
import { Toast, useToast } from './feedback';

interface DeckSummary {
  id: string;
  name: string;
  cards: string[];
}

interface Draft {
  deckId?: string;
  name: string;
  counts: Record<string, number>;
}

function draftCards(draft: Draft): string[] {
  return Object.entries(draft.counts).flatMap(([id, n]) => Array<string>(n).fill(id));
}

/** 🃏 Balíčky — build, save and pick the active deck (online, and the default in AI and hot-seat games). */
export function DeckBuilder({ onBack }: { onBack: () => void }) {
  const { t } = useLang();
  const { profile, loading } = useProfileContext();
  const { toast, showToast } = useToast();
  const [decks, setDecks] = useState<DeckSummary[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [active, setActive] = useState<string | null>(activeDeckId);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [openDeck, setOpenDeck] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    deckApi<{ decks: DeckSummary[] }>('/api/decks/list', profile)
      .then((data) => {
        setDecks(data.decks);
        setLoaded(true);
      })
      .catch((e) => showToast(e instanceof Error ? e.message : String(e)));
  }, [profile, showToast]);

  // Mirror every change into the local copy the AI and hot-seat games read.
  useEffect(() => {
    if (loaded) cacheDecks(decks);
  }, [decks, loaded]);

  if (loading) return <Center>{t('loading_profile')}</Center>;
  if (!profile) {
    return (
      <Center>
        {t('profile_missing')}
        <button onClick={onBack} className="navia-back-btn mt-4">
          {t('back_menu')}
        </button>
      </Center>
    );
  }

  if (draft) {
    return (
      <DeckEditor
        profile={profile}
        draft={draft}
        setDraft={setDraft}
        busy={busy}
        onSave={async () => {
          setBusy(true);
          try {
            const cards = draftCards(draft);
            const saved = await deckApi<{ deckId: string; name: string }>('/api/decks/save', profile, {
              deckId: draft.deckId,
              deckName: draft.name,
              cards,
            });
            setDecks((prev) => {
              const rest = prev.filter((d) => d.id !== saved.deckId);
              return [{ id: saved.deckId, name: saved.name, cards }, ...rest];
            });
            setDraft(null);
            showToast(t('decks_saved'));
          } catch (e) {
            showToast(e instanceof Error ? e.message : String(e));
          } finally {
            setBusy(false);
          }
        }}
        toast={toast}
      />
    );
  }

  const openEditor = (deck?: DeckSummary) => {
    const counts: Record<string, number> = {};
    for (const id of deck?.cards ?? []) counts[id] = (counts[id] ?? 0) + 1;
    setDraft({ deckId: deck?.id, name: deck?.name ?? t('decks_default_name'), counts });
  };

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-2xl p-6">
        <div className="menu-panel p-6">
          <h2 className="navia-heading text-2xl font-bold">{t('decks_title')}</h2>
          <p className="mt-1 text-xs text-stone-400">
            {t('decks_hint')}
          </p>

          <button
            onClick={() => openEditor()}
            className="navia-btn navia-btn--fire mt-4 w-full py-3 text-sm"
          >
            {t('decks_new')}
          </button>

          <div className="mt-4 space-y-2">
            {decks.length === 0 && <p className="text-sm text-stone-500">{t('decks_none')}</p>}
            {decks.map((deck) => (
              <div key={deck.id} className="flex flex-col gap-2">
                <div className="menu-button flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                  {/* On phones the name takes its own line and the buttons wrap under it.
                      Clicking it opens the deck's contents below the row. */}
                  <button
                    type="button"
                    aria-expanded={openDeck === deck.id}
                    aria-label={t('deckview_toggle', { name: deck.name })}
                    onClick={() => setOpenDeck((open) => (open === deck.id ? null : deck.id))}
                    className="group flex min-w-0 basis-full items-center gap-2 text-left sm:basis-0 sm:flex-1"
                  >
                    <span
                      aria-hidden="true"
                      className={`icon-mask icon-mask--chevron-right h-3 w-3 shrink-0 bg-amber-500 transition-transform ${openDeck === deck.id ? 'rotate-90' : ''}`}
                    />
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-amber-100 group-hover:text-white">
                        {deck.name}{' '}
                        {active === deck.id && <span className="text-xs font-normal text-amber-400">{t('decks_active')}</span>}
                      </span>
                      <span className="block text-xs text-stone-500">{t('decks_cards', { n: deck.cards.length })}</span>
                    </span>
                  </button>
                  {active !== deck.id && (
                    <button
                      onClick={() => {
                        setActiveDeckId(deck.id);
                        setActive(deck.id);
                      }}
                      className="navia-btn navia-btn--fire navia-btn--sm"
                    >
                      {t('decks_set_active')}
                    </button>
                  )}
                  <button
                    onClick={() => openEditor(deck)}
                    className="navia-btn navia-btn--sm"
                  >
                    {t('decks_edit')}
                  </button>
                  <button
                    onClick={async () => {
                      try {
                        await deckApi('/api/decks/delete', profile, { deckId: deck.id });
                        setDecks((prev) => prev.filter((d) => d.id !== deck.id));
                        if (active === deck.id) {
                          setActiveDeckId(null);
                          setActive(null);
                        }
                      } catch (e) {
                        showToast(e instanceof Error ? e.message : String(e));
                      }
                    }}
                    className="navia-btn navia-btn--blood navia-btn--sm"
                  >
                    {t('decks_delete')}
                  </button>
                </div>
                {openDeck === deck.id && <DeckPreview cards={deck.cards} />}
              </div>
            ))}
          </div>

          <button onClick={onBack} className="navia-back-btn mt-6">
            {t('back_menu')}
          </button>
        </div>
        {toast && <Toast message={toast} />}
      </div>
    </div>
  );
}

function DeckEditor({
  draft,
  setDraft,
  onSave,
  busy,
  toast,
}: {
  profile: Profile;
  draft: Draft;
  setDraft: (d: Draft | null) => void;
  onSave: () => void;
  busy: boolean;
  toast: string | null;
}) {
  const { t, lang } = useLang();
  const cards = useMemo(() => draftCards(draft), [draft]);
  const error = validateDeck(cards);

  const bump = (cardId: string, delta: number) => {
    const next = Math.max(0, Math.min(MAX_COPIES, (draft.counts[cardId] ?? 0) + delta));
    const counts = { ...draft.counts };
    if (next === 0) delete counts[cardId];
    else counts[cardId] = next;
    setDraft({ ...draft, counts });
  };

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-5xl p-4 sm:p-6">
        <div className="menu-panel sticky top-0 z-20 flex flex-wrap items-center gap-3 px-4 py-3">
          <input
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            maxLength={30}
            className="navia-input font-semibold"
          />
          <span className={`text-sm font-bold ${cards.length > DECK_MAX ? 'text-red-400' : 'text-amber-100/80'}`}>
            {t('editor_count', { n: cards.length, min: DECK_MIN, max: DECK_MAX })}
          </span>
          <span className="text-xs text-red-400">{error ? errorText(lang, error.code, error.params) : ''}</span>
          <div className="ml-auto flex gap-2">
            <button
              onClick={onSave}
              disabled={!!error || busy}
              className="navia-btn navia-btn--fire"
            >
              {t('editor_save')}
            </button>
            <button
              onClick={() => setDraft(null)}
              className="navia-btn"
            >
              {t('action_cancel')}
            </button>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap justify-center gap-4">
          {Object.values(CARDS).map((card) => {
            const count = draft.counts[card.id] ?? 0;
            return (
              <div key={card.id} className="flex flex-col items-center gap-1">
                {/* CardFace takes its height from the parent (it sizes to the hand tray in play). */}
                <div className="h-44 sm:h-52">
                  <CardFace cardId={card.id} affordable={count > 0} onClick={() => bump(card.id, +1)} />
                </div>
                <div className="navia-chip gap-2 !px-1 py-0.5 text-sm">
                  <button
                    onClick={() => bump(card.id, -1)}
                    className="navia-btn navia-btn--sm h-7 w-7 !p-0"
                  >
                    −
                  </button>
                  <span className={`w-8 text-center font-bold ${count > 0 ? 'text-amber-200' : 'text-stone-600'}`}>
                    {count}/{MAX_COPIES}
                  </span>
                  <button
                    onClick={() => bump(card.id, +1)}
                    className="navia-btn navia-btn--sm h-7 w-7 !p-0"
                  >
                    +
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        {toast && <Toast message={toast} />}
      </div>
    </div>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center p-6">
      <div className="menu-panel p-6 text-sm text-stone-400">{children}</div>
    </div>
  );
}
