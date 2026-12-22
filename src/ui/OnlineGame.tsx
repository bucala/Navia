import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { errorText, useLang } from '../i18n';
import { apiUrl, publicAppUrl } from '../net/api';
import { getPlayerName, setPlayerName as persistPlayerName } from '../net/profile';
import { useMultiplayerGame } from '../net/useMultiplayerGame';
import { useProfileContext } from '../net/ProfileContext';
import { Board } from './Board';
import { Dialog } from './Dialogs';
import {
  GameOverlays,
  GameStatusOverlay,
  Toast,
  useDiceFeedback,
  useToast,
  WinnerOverlay,
} from './feedback';
import { LogPanel, useLogPanelState } from './LogPanel';
import { useMatchStats } from './useMatchStats';

function roomFromUrl(): string | null {
  const room = new URLSearchParams(window.location.search).get('room');
  return room ? room.toUpperCase() : null;
}

function setRoomInUrl(roomId: string | null): void {
  const url = new URL(window.location.href);
  if (roomId) url.searchParams.set('room', roomId);
  else url.searchParams.delete('room');
  window.history.replaceState(null, '', url);
}

function TurnClock({ deadline }: { deadline?: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!deadline) return;
    setNow(Date.now());
    const interval = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(interval);
  }, [deadline]);
  if (!deadline) return null;
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1_000));
  return (
    <span className={`shrink-0 tabular-nums ${seconds <= 15 ? 'text-red-300' : 'text-amber-200/70'}`}>
      {seconds}s
    </span>
  );
}

/** Paired by quick match, but the other side never connected: search again. */
const NO_SHOW_MS = 20_000;

/** Lobby → waiting room → online match. */
export function OnlineGame({
  onExit,
  registerCleanup,
}: {
  onExit: () => void;
  registerCleanup: (cleanup: (() => void) | null) => void;
}) {
  const { t } = useLang();
  const [playerName, setPlayerName] = useState(() => getPlayerName());
  const [joinCode, setJoinCode] = useState('');
  const [roomId, setRoomId] = useState<string | null>(roomFromUrl);
  const [quickMatch, setQuickMatch] = useState(false);
  /** Quick match found a room with someone already in it. */
  const [matched, setMatched] = useState(false);
  const [queueTicket, setQueueTicket] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { toast, showToast } = useToast();

  const rememberName = () => {
    const name = playerName.trim() || t('you');
    persistPlayerName(name);
    return name;
  };

  const createRoom = async () => {
    rememberName();
    setBusy(true);
    try {
      const res = await fetch(apiUrl('/api/rooms'), { method: 'POST' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { roomId: created } = (await res.json()) as { roomId: string };
      setRoomInUrl(created);
      setRoomId(created);
    } catch (e) {
      showToast(t('err_createRoom', { msg: e instanceof Error ? e.message : String(e) }));
    } finally {
      setBusy(false);
    }
  };

  /** Rýchla hra — the Matchmaker pairs us with the next seeker. */
  const quickPlay = async () => {
    rememberName();
    setBusy(true);
    try {
      const res = await fetch(apiUrl('/api/matchmaking/join'), { method: 'POST' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { roomId: found, matched: paired, queueTicket: ticket } = (await res.json()) as {
        roomId: string;
        matched: boolean;
        queueTicket?: string;
      };
      setQuickMatch(true);
      setMatched(paired);
      setQueueTicket(ticket ?? null);
      setRoomInUrl(found);
      setRoomId(found);
    } catch (e) {
      showToast(t('err_quickPlay', { msg: e instanceof Error ? e.message : String(e) }));
    } finally {
      setBusy(false);
    }
  };

  const joinRoom = () => {
    const code = joinCode.trim().toUpperCase();
    if (code.length < 4) {
      showToast(t('err_enterCode'));
      return;
    }
    rememberName();
    setRoomInUrl(code);
    setRoomId(code);
  };

  const leave = () => {
    // Free the queue slot if we bail out of a quick match before it starts.
    if (quickMatch && roomId && queueTicket) {
      void fetch(apiUrl('/api/matchmaking/cancel'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ roomId, ticket: queueTicket }),
      }).catch(() => {});
    }
    setRoomInUrl(null);
    setRoomId(null);
    onExit();
  };
  const leaveRef = useRef(leave);
  leaveRef.current = leave;

  /** Set by a running match: asks before the header's MENU button leaves it. */
  const confirmLeaveRef = useRef<(() => boolean) | null>(null);

  useEffect(() => {
    registerCleanup(() => {
      if (!confirmLeaveRef.current?.()) leaveRef.current();
    });
    return () => registerCleanup(null);
  }, [registerCleanup]);

  if (!roomId) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-3 py-6">
        <div className="menu-panel flex w-full max-w-sm flex-col items-stretch gap-3 px-6 py-7">
          <h2 className="navia-heading text-center text-2xl font-bold">{t('online_title')}</h2>
          <label className="mt-2 flex flex-col gap-1 text-[11px] font-semibold uppercase tracking-widest text-amber-200/70">
            {t('online_name')}
            <input
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder={t('you')}
              maxLength={20}
              className="navia-input normal-case tracking-normal"
            />
          </label>
          <button onClick={quickPlay} disabled={busy} className="navia-btn navia-btn--fire mt-1 py-3 text-sm">
            {t('online_quick')}
          </button>
          <button onClick={createRoom} disabled={busy} className="navia-btn py-3 text-sm">
            {t('online_create')}
          </button>
          <img src="/art/frames/ornament-divider.svg" alt="" aria-hidden="true" className="mx-auto my-1 h-3 w-32" />
          <div className="flex items-center gap-2">
            <input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder={t('online_code_ph')}
              maxLength={12}
              className="navia-input min-w-0 flex-1 uppercase tracking-widest"
            />
            <button onClick={joinRoom} className="navia-btn">
              {t('online_join')}
            </button>
          </div>
        </div>
        {toast && <Toast message={toast} />}
      </div>
    );
  }

  return (
    <OnlineMatch
      key={roomId}
      roomId={roomId}
      playerName={playerName.trim() || t('you')}
      quickMatch={quickMatch}
      queueTicket={queueTicket}
      matched={matched}
      confirmLeaveRef={confirmLeaveRef}
      onNoShow={quickPlay}
      onLeave={leave}
    />
  );
}

function OnlineMatch({
  roomId,
  playerName,
  quickMatch,
  queueTicket,
  matched,
  confirmLeaveRef,
  onNoShow,
  onLeave,
}: {
  roomId: string;
  playerName: string;
  quickMatch: boolean;
  queueTicket: string | null;
  matched: boolean;
  /** Filled while a match runs; returns true when it took over the exit. */
  confirmLeaveRef: MutableRefObject<(() => boolean) | null>;
  onNoShow: () => void;
  onLeave: () => void;
}) {
  const { lang, t } = useLang();
  const { toast, showToast } = useToast();
  const onServerError = useCallback(
    (code: string) => showToast(errorText(lang, code)),
    [showToast, lang],
  );
  const { status, seat, state, seats, online, pending, canConcede, sendAction, concede } = useMultiplayerGame(roomId, playerName, onServerError);
  const [leaving, setLeaving] = useState(false);
  const { diceEvent, shake } = useDiceFeedback(state);
  const [logOpen, setLogOpen] = useLogPanelState();
  const stats = useMatchStats(state);
  const [copied, setCopied] = useState(false);

  // Quick match: keep the queue entry alive while waiting. Cancelling is an
  // explicit user action (onLeave) — never effect cleanup, which would fire a
  // spurious cancel on StrictMode's dev double-mount. Closed tabs are handled
  // by the server-side TTL.
  useEffect(() => {
    // Only an open queue entry needs heartbeats — once matched/playing or
    // closed, the interval would just keep an abandoned entry alive.
    if (!quickMatch || !queueTicket || status === 'playing' || status === 'closed') return;
    const interval = setInterval(() => {
      void fetch(apiUrl('/api/matchmaking/heartbeat'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ roomId, ticket: queueTicket }),
      }).catch(() => {});
    }, 30_000);
    return () => clearInterval(interval);
  }, [quickMatch, queueTicket, roomId, status]);

  // Paired up, but the other side is gone (closed tab, lost signal): look for
  // someone else instead of waiting for them.
  const noShow = quickMatch && status === 'waiting' && (matched || (seats.p1 !== null && seats.p2 !== null));
  const onNoShowRef = useRef(onNoShow);
  onNoShowRef.current = onNoShow;
  useEffect(() => {
    if (!noShow) return;
    const timer = setTimeout(() => {
      showToast(t('waiting_requeue'));
      onNoShowRef.current();
    }, NO_SHOW_MS);
    return () => clearTimeout(timer);
  }, [noShow, showToast, t]);

  const running = state !== null && !state.winner && status !== 'closed';
  useEffect(() => {
    if (!running) {
      setLeaving(false);
      return;
    }
    confirmLeaveRef.current = () => {
      setLeaving(true);
      return true;
    };
    return () => {
      confirmLeaveRef.current = null;
    };
  }, [running, confirmLeaveRef]);

  // The server has written the new rating by the time the winner arrives.
  const { refresh } = useProfileContext();
  const finished = Boolean(state?.winner);
  useEffect(() => {
    if (finished) void refresh();
  }, [finished, refresh]);

  const inviteUrl = new URL(publicAppUrl('/'));
  inviteUrl.searchParams.set('room', roomId);
  const inviteLink = inviteUrl.toString();
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      showToast(t('err_copyFailed'));
    }
  };

  if (status === 'closed') {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-3">
        <div className="menu-panel flex w-full max-w-sm flex-col items-center gap-4 px-6 py-7 text-center">
          <p className="text-lg font-semibold text-red-300">{t('conn_lost')}</p>
          <button onClick={() => window.location.reload()} className="navia-btn navia-btn--fire px-6">
            {t('retry')}
          </button>
          <button onClick={onLeave} className="navia-back-btn">
            {t('back_menu')}
          </button>
        </div>
      </div>
    );
  }

  if (!state || !seat) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-3">
        <div className="menu-panel flex w-full max-w-md flex-col items-center gap-4 px-6 py-7 text-center">
          <p className="animate-pulse text-sm text-amber-100/80">
            {status === 'connecting' ? t('waiting_connect') : quickMatch ? t('waiting_search') : t('waiting_friend')}
          </p>
          <p className="navia-heading text-4xl font-bold tracking-[0.3em]">{roomId}</p>
          <div className="flex w-full items-center gap-2">
            <input readOnly value={inviteLink} className="navia-input min-w-0 flex-1 select-text text-xs" />
            <button onClick={copyLink} className="navia-btn">
              {copied ? t('copied') : t('copy')}
            </button>
          </div>
          <p className="text-xs text-amber-100/50">{t('waiting_share')}</p>
          <button onClick={onLeave} className="navia-back-btn">
            {t('back_menu')}
          </button>
        </div>
        {toast && <Toast message={toast} />}
      </div>
    );
  }

  const myTurn = state.active === seat;
  const offline = status !== 'playing';
  const canAct = myTurn && !pending && !offline && !state.winner;
  const foeSeat = seat === 'p1' ? 'p2' : 'p1';
  const foeName = seats[foeSeat] ?? t('opponent');
  const foeOffline = !offline && !online[foeSeat] && !state.winner;
  const turnStatus = offline
    ? t('reconnecting')
    : pending
    ? t('pending')
    : myTurn
      ? t('your_turn')
      : t('opp_turn', { name: foeName });

  return (
    <div className={`relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${shake ? 'shake' : ''}`}>
      <GameStatusOverlay
        announcement={turnStatus}
        className={offline ? 'border-red-500/70 text-red-200' : myTurn ? 'border-amber-500/80 text-amber-100' : 'text-amber-100/70'}
      >
        <span className={`min-w-0 truncate ${pending ? 'animate-pulse' : ''}`}>{turnStatus}</span>
        {!offline && <TurnClock deadline={state.turnDeadline} />}
        {foeOffline && <span role="status" className="shrink-0 text-red-300">{t('opp_offline', { name: foeName })}</span>}
        <span className="hidden shrink-0 text-amber-100/40 sm:inline">{t('room_label', { id: roomId })}</span>
      </GameStatusOverlay>
      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
        <Board state={state} dispatch={sendAction} viewpoint={seat} canAct={canAct} onShowLog={() => setLogOpen(true)} />
        <LogPanel state={state} open={logOpen} onOpenChange={setLogOpen} />
      </div>

      {leaving && (
        <Dialog title={t('leave_title')} body={t('leave_body', { id: roomId })} onDismiss={() => setLeaving(false)}>
          <button autoFocus onClick={() => setLeaving(false)} className="navia-btn navia-btn--fire py-2.5 text-sm">
            {t('leave_stay')}
          </button>
          {canConcede && !offline && (
            <button onClick={() => { concede(); setLeaving(false); }} className="navia-btn py-2.5 text-sm">
              {t('concede')}
            </button>
          )}
          <button onClick={onLeave} className="navia-btn py-2.5 text-sm">
            {t('leave_go')}
          </button>
        </Dialog>
      )}

      {toast && <Toast message={toast} />}
      <GameOverlays diceEvent={diceEvent} />
      {state.winner && (
        <WinnerOverlay state={state} viewpoint={seat} stats={stats} onNewGame={onLeave} backToMenu />
      )}
    </div>
  );
}
