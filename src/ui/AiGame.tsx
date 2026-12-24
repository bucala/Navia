import { useCallback, useEffect, useState } from 'react';
import { chooseAiAction } from '../game/ai';
import { applyAction, createGame } from '../game/engine';
import type { Action, GameState } from '../game/types';
import { errorText, useLang } from '../i18n';
import { cachedDecks } from '../net/deckCache';
import { getPlayerName } from '../net/profile';
import { Board } from './Board';
import { DeckPicker, type DeckChoice } from './DeckPicker';
import { ResumePanel } from './Dialogs';
import {
  GameOverlays,
  GameStatusOverlay,
  Toast,
  useDiceFeedback,
  useToast,
  WinnerOverlay,
} from './feedback';
import { LogPanel, useLogPanelState } from './LogPanel';
import { clearMatch, loadMatch, saveMatch } from './savedMatch';
import { useMatchStats } from './useMatchStats';

/**
 * Single player vs the Arena Spirit (Duch Arény). With saved decks the
 * player first picks one; without any the match starts on the starter deck.
 */
export function AiGame() {
  const { t } = useLang();
  const [saved, setSaved] = useState(() => loadMatch('ai'));
  const [choice, setChoice] = useState<{ deck: DeckChoice; resume?: GameState } | null>(() =>
    cachedDecks().length ? null : { deck: undefined },
  );
  if (saved) {
    return (
      <ResumePanel
        state={saved.state}
        onResume={() => {
          setChoice({ deck: saved.decks[0], resume: saved.state });
          setSaved(null);
        }}
        onNew={() => {
          clearMatch('ai');
          setSaved(null);
        }}
      />
    );
  }
  if (!choice) {
    return <DeckPicker seats={[getPlayerName() || t('you')]} onStart={([deck]) => setChoice({ deck })} />;
  }
  return <AiMatch playerDeck={choice.deck} resume={choice.resume} />;
}

function AiMatch({ playerDeck, resume }: { playerDeck: DeckChoice; resume?: GameState }) {
  const { lang, t } = useLang();
  // The Arena Spirit always plays the starter deck; rematches keep the player's choice.
  const makeGame = useCallback(
    () => createGame(Math.random, [getPlayerName() || t('you'), t('ai_name')], [playerDeck, undefined]),
    [t, playerDeck],
  );
  const [state, setState] = useState<GameState>(() => resume ?? makeGame());
  useEffect(() => saveMatch('ai', { state, decks: [playerDeck, undefined] }), [state, playerDeck]);
  const { toast, showToast } = useToast();
  const { diceEvent, shake } = useDiceFeedback(state);
  const [logOpen, setLogOpen] = useLogPanelState();
  const stats = useMatchStats(state);

  const myTurn = state.active === 'p1';

  const dispatch = useCallback(
    (action: Action): boolean => {
      try {
        setState(applyAction(state, action, Math.random));
        return true;
      } catch (e) {
        showToast(errorText(lang, e instanceof Error ? e.message : String(e)));
        return false;
      }
    },
    [state, showToast, lang],
  );

  // The Arena Spirit plays one action per beat, so its moves are watchable.
  useEffect(() => {
    if (state.active !== 'p2' || state.winner) return;
    const timer = setTimeout(() => {
      setState((current) => {
        if (current.active !== 'p2' || current.winner) return current;
        try {
          return applyAction(current, chooseAiAction(current, 'p2'), Math.random);
        } catch {
          return applyAction(current, { type: 'END_TURN', player: 'p2' }, Math.random);
        }
      });
    }, 900);
    return () => clearTimeout(timer);
  }, [state]);

  return (
    <div className={`relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${shake ? 'shake' : ''}`}>
      {!myTurn && !state.winner && (
        <GameStatusOverlay
          announcement={t('ai_thinking')}
          className="text-amber-100/75"
        >
          <img
            src="/art/icons/icon-crystal-ball.svg"
            alt=""
            aria-hidden="true"
            className="h-4 w-4 animate-pulse"
          />
          <span className="animate-pulse">{t('ai_thinking')}</span>
        </GameStatusOverlay>
      )}
      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
        <Board state={state} dispatch={dispatch} viewpoint="p1" canAct={myTurn && !state.winner} onShowLog={() => setLogOpen(true)} />
        <LogPanel state={state} open={logOpen} onOpenChange={setLogOpen} />
      </div>

      {toast && <Toast message={toast} />}
      <GameOverlays diceEvent={diceEvent} />
      {state.winner && <WinnerOverlay state={state} viewpoint="p1" stats={stats} onNewGame={() => setState(makeGame())} />}
    </div>
  );
}
