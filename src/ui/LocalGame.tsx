import { useCallback, useEffect, useState } from 'react';
import { applyAction, createGame } from '../game/engine';
import type { Action, GameState } from '../game/types';
import { errorText, useLang } from '../i18n';
import { cachedDecks } from '../net/deckCache';
import { Board } from './Board';
import { DeckPicker, type DeckChoice } from './DeckPicker';
import { ResumePanel } from './Dialogs';
import { GameOverlays, Toast, useDiceFeedback, useToast, WinnerOverlay } from './feedback';
import { LogPanel, useLogPanelState } from './LogPanel';
import { clearMatch, loadMatch, saveMatch } from './savedMatch';
import { useMatchStats } from './useMatchStats';

/**
 * Hot-seat Pass & Play — two players on one device. With saved decks on
 * this device each player first picks one; otherwise both play the starter deck.
 */
export function LocalGame() {
  const { t } = useLang();
  const names: [string, string] = [`${t('you')} 1`, `${t('you')} 2`];
  const [saved, setSaved] = useState(() => loadMatch('local'));
  const [resume, setResume] = useState<GameState>();
  const [decks, setDecks] = useState<[DeckChoice, DeckChoice] | null>(() =>
    cachedDecks().length ? null : [undefined, undefined],
  );
  if (saved) {
    return (
      <ResumePanel
        state={saved.state}
        onResume={() => {
          setResume(saved.state);
          setDecks(saved.decks);
          setSaved(null);
        }}
        onNew={() => {
          clearMatch('local');
          setSaved(null);
        }}
      />
    );
  }
  if (!decks) return <DeckPicker seats={names} onStart={([a, b]) => setDecks([a, b])} />;
  return <LocalMatch names={names} decks={decks} resume={resume} />;
}

function LocalMatch({ names, decks, resume }: {
  names: [string, string];
  decks: [DeckChoice, DeckChoice];
  resume?: GameState;
}) {
  const { lang, t } = useLang();
  // Rematches keep both players' deck choices.
  const [state, setState] = useState<GameState>(() => resume ?? createGame(Math.random, names, decks));
  useEffect(() => saveMatch('local', { state, decks }), [state, decks]);
  // A resumed match first asks for the right player, so nobody sees the other hand.
  const [handoff, setHandoff] = useState(resume !== undefined);
  const { toast, showToast } = useToast();
  const { diceEvent, shake } = useDiceFeedback(state);
  const [logOpen, setLogOpen] = useLogPanelState();
  const stats = useMatchStats(state);

  const dispatch = useCallback(
    (action: Action): boolean => {
      try {
        const next = applyAction(state, action, Math.random);
        setState(next);
        if (action.type === 'END_TURN' && !next.winner) setHandoff(true);
        return true;
      } catch (e) {
        showToast(errorText(lang, e instanceof Error ? e.message : String(e)));
        return false;
      }
    },
    [state, showToast, lang],
  );

  const newGame = () => {
    setState(createGame(Math.random, names, decks));
    setHandoff(false);
  };

  return (
    <div className={`flex min-h-0 min-w-0 flex-1 overflow-hidden ${shake ? 'shake' : ''}`}>
      <Board
        state={state}
        dispatch={dispatch}
        viewpoint={state.active}
        canAct
        onShowLog={() => setLogOpen(true)}
        announceTurns={!handoff}
      />
      <LogPanel state={state} open={logOpen} onOpenChange={setLogOpen} />

      {toast && <Toast message={toast} />}
      <GameOverlays diceEvent={diceEvent} />

      {handoff && !state.winner && (
        <div className="app-bg fixed inset-0 z-50 flex items-center justify-center bg-[#d6caaf] p-4">
          <div className="menu-panel flex w-full max-w-sm flex-col items-center px-6 py-8 text-center">
            <img src="/art/icons/icon-refresh.svg" alt="" aria-hidden="true" className="h-14 w-14 drop-shadow-lg" />
            <p className="mt-4 text-lg text-stone-200">
              {t('handoff_pass')}{' '}
              <span className="navia-heading font-bold">{state.players[state.active].name}</span>.
            </p>
            <button autoFocus onClick={() => setHandoff(false)} className="navia-btn navia-btn--fire mt-6 px-6 py-2.5 text-sm">
              {t('handoff_ready')}
            </button>
          </div>
        </div>
      )}

      {state.winner && <WinnerOverlay state={state} viewpoint={null} stats={stats} onNewGame={newGame} />}
    </div>
  );
}
