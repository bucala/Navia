import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useLang } from './i18n';
import type { StringKey } from './i18n/strings';
import { useProfileContext } from './net/ProfileContext';
import { useDeckSync } from './net/useDeckSync';
import { setMuted, useMuted } from './ui/sfx';
import { activateUpdate, subscribeToUpdate } from './pwa';

// Every screen is its own chunk, so the first paint only ships the menu.
// They are prefetched once the browser is idle (see App), which keeps
// screen changes instant and lets the service worker cache them for offline.
const SCREEN_LOADERS = {
  ai: () => import('./ui/AiGame'),
  local: () => import('./ui/LocalGame'),
  online: () => import('./ui/OnlineGame'),
  codex: () => import('./ui/Codex'),
  decks: () => import('./ui/DeckBuilder'),
  ranking: () => import('./ui/Leaderboard'),
  settings: () => import('./ui/Settings'),
  rules: () => import('./ui/HowToPlay'),
};
const AiGame = lazy(() => SCREEN_LOADERS.ai().then((m) => ({ default: m.AiGame })));
const LocalGame = lazy(() => SCREEN_LOADERS.local().then((m) => ({ default: m.LocalGame })));
const OnlineGame = lazy(() => SCREEN_LOADERS.online().then((m) => ({ default: m.OnlineGame })));
const Codex = lazy(() => SCREEN_LOADERS.codex().then((m) => ({ default: m.Codex })));
const DeckBuilder = lazy(() => SCREEN_LOADERS.decks().then((m) => ({ default: m.DeckBuilder })));
const Leaderboard = lazy(() => SCREEN_LOADERS.ranking().then((m) => ({ default: m.Leaderboard })));
const Settings = lazy(() => SCREEN_LOADERS.settings().then((m) => ({ default: m.Settings })));
const HowToPlay = lazy(() => SCREEN_LOADERS.rules().then((m) => ({ default: m.HowToPlay })));

function prefetchScreens(): () => void {
  const run = () => Object.values(SCREEN_LOADERS).forEach((load) => void load().catch(() => {}));
  if ('requestIdleCallback' in window) {
    const id = window.requestIdleCallback(run, { timeout: 4000 });
    return () => window.cancelIdleCallback(id);
  }
  const timer = setTimeout(run, 1500);
  return () => clearTimeout(timer);
}

/** Shown for the moment a screen's chunk is still on its way. */
function ScreenLoader() {
  return (
    <div className="flex flex-1 items-center justify-center" role="status" aria-busy="true">
      <img src="/icons/icon-96.png" alt="" aria-hidden="true" className="h-12 w-12 animate-pulse rounded-xl shadow-[0_0_24px_rgba(249,115,22,0.45)]" />
    </div>
  );
}

type Screen =
  | 'menu'
  | 'multi'
  | 'single'
  | 'local'
  | 'online'
  | 'codex'
  | 'decks'
  | 'ranking'
  | 'settings'
  | 'rules';

interface MenuItem {
  icon: string;
  label: StringKey;
  desc: StringKey;
  screen: Screen;
}

const MAIN_MENU: MenuItem[] = [
  { icon: '/art/icons/icon-sword.svg', label: 'menu_single', desc: 'menu_single_desc', screen: 'single' },
  { icon: '/art/icons/icon-scroll.svg', label: 'menu_rules', desc: 'menu_rules_desc', screen: 'rules' },
  { icon: '/art/icons/icon-globe-rune.svg', label: 'menu_multi', desc: 'menu_multi_desc', screen: 'multi' },
  { icon: '/art/icons/icon-cards.svg', label: 'menu_decks', desc: 'menu_decks_desc', screen: 'decks' },
  { icon: '/art/icons/icon-temple.svg', label: 'menu_codex', desc: 'menu_codex_desc', screen: 'codex' },
  { icon: '/art/icons/icon-trophy.svg', label: 'menu_ranking', desc: 'menu_ranking_desc', screen: 'ranking' },
  { icon: '/art/icons/icon-gear.svg', label: 'menu_settings', desc: 'menu_settings_desc', screen: 'settings' },
];

/** Ember particles over the logo: [left %, delay s, duration s, size px, sideways drift px]. */
const EMBERS: [number, number, number, number, number][] = [
  [18, 0, 3.4, 7, -14], [27, 1.1, 2.8, 5, 10], [36, 2.3, 3.8, 8, -8], [44, 0.6, 3.1, 5, 16],
  [52, 1.8, 3.6, 7, -18], [60, 0.2, 2.9, 5, 12], [68, 2.7, 3.3, 8, -10], [76, 1.4, 3.9, 5, 14],
  [24, 3.1, 3.2, 6, 8], [57, 3.6, 2.7, 7, -12], [82, 0.9, 3.5, 5, -16], [40, 4.2, 3.0, 6, 18],
  [32, 0.4, 3.7, 4, 6], [64, 2.1, 3.2, 6, -6], [48, 3.3, 2.9, 5, 9], [72, 4.6, 3.4, 4, -9],
];

function MenuButton({ item, onClick }: { item: MenuItem; onClick: () => void }) {
  const { t } = useLang();
  return (
    <button
      onClick={onClick}
      className="menu-button group flex w-full items-center gap-4 px-5 py-3.5 text-left sm:py-4"
    >
      <img
        src={item.icon}
        alt=""
        aria-hidden="true"
        className="h-8 w-8 shrink-0 drop-shadow-lg transition-transform group-hover:scale-110 sm:h-9 sm:w-9"
      />
      <span className="min-w-0">
        <span className="block font-semibold tracking-wide text-amber-100 sm:text-lg">{t(item.label)}</span>
        <span className="block truncate text-xs text-stone-400 sm:text-sm">{t(item.desc)}</span>
      </span>
      <span
        aria-hidden="true"
        className="icon-mask icon-mask--chevron-right ml-auto h-4 w-4 shrink-0 bg-amber-700 transition-transform group-hover:translate-x-1"
      />
    </button>
  );
}

export default function App() {
  const { t } = useLang();
  // Opening an invite link (?room=XYZ) jumps straight into the online flow.
  const [screen, setScreen] = useState<Screen>(() =>
    new URLSearchParams(window.location.search).get('room') ? 'online' : 'menu',
  );
  const muted = useMuted();
  const { profile } = useProfileContext();
  const [onlineCleanup, setOnlineCleanup] = useState<(() => void) | null>(null);
  const [updateReady, setUpdateReady] = useState(false);
  useEffect(() => subscribeToUpdate(() => setUpdateReady(true)), []);
  useEffect(() => prefetchScreens(), []);
  useDeckSync();
  const toggleMute = () => setMuted(!muted);
  const toMenu = () => {
    if (screen === 'online' && onlineCleanup) {
      onlineCleanup();
      return;
    }
    setScreen('menu');
  };
  const finishOnlineExit = useCallback(() => setScreen('menu'), []);
  const registerOnlineCleanup = useCallback((cleanup: (() => void) | null) => {
    setOnlineCleanup(cleanup ? () => cleanup : null);
  }, []);

  return (
    <div className="app-bg flex h-[100dvh] min-w-0 flex-col overflow-hidden text-stone-100">
      <header className="navia-surface relative z-10 flex items-center justify-between border-b border-amber-800/60 px-4 py-1.5 shadow-[0_4px_14px_rgba(0,0,0,0.55)]">
        <button onClick={toMenu} className="flex items-center gap-2 text-sm font-bold tracking-wide text-amber-200 hover:text-amber-100">
          <img src="/icons/icon-48.png" alt="" aria-hidden="true" className="h-6 w-6 rounded shadow" />
          Navia
        </button>
        <div className="flex items-center gap-2">
          {profile && (
            <span className="hidden text-xs text-amber-100/70 sm:inline">
              🧙 {profile.name} · <span className="font-bold text-amber-200">{profile.elo}</span> ELO ·{' '}
              <span className="text-emerald-400">{profile.wins}</span>/
              <span className="text-red-400">{profile.losses}</span>
            </span>
          )}
          <button
            onClick={toggleMute}
            title={t(muted ? 'mute_on' : 'mute_off')}
            aria-label={t(muted ? 'mute_on' : 'mute_off')}
            className="rounded border border-amber-900/30 bg-stone-900 p-1.5 hover:bg-stone-800"
          >
            <img
              src={muted ? '/art/icons/icon-speaker-off.svg' : '/art/icons/icon-speaker-on.svg'}
              alt=""
              aria-hidden="true"
              className="h-4 w-4"
            />
          </button>
          {screen !== 'menu' && (
            <button
              onClick={toMenu}
              className="navia-back-btn"
            >
              {t('header_menu')}
            </button>
          )}
        </div>
      </header>

      {screen === 'menu' && (
        <div className="relative flex flex-1 flex-col items-center gap-3 overflow-y-auto px-3 py-3 sm:gap-6 sm:px-6 sm:py-8">
          <img
            src="/art/frames/ornament-corner.svg"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute left-2 top-2 h-16 w-16 opacity-70 sm:left-6 sm:top-6 sm:h-24 sm:w-24"
          />
          <img
            src="/art/frames/ornament-corner.svg"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute right-2 top-2 h-16 w-16 -scale-x-100 opacity-70 sm:right-6 sm:top-6 sm:h-24 sm:w-24"
          />
          <img
            src="/art/frames/ornament-corner.svg"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute bottom-2 left-2 h-16 w-16 -scale-y-100 opacity-70 sm:bottom-6 sm:left-6 sm:h-24 sm:w-24"
          />
          <img
            src="/art/frames/ornament-corner.svg"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute bottom-2 right-2 h-16 w-16 -scale-x-100 -scale-y-100 opacity-70 sm:bottom-6 sm:right-6 sm:h-24 sm:w-24"
          />

          <div className="menu-panel my-auto flex w-full max-w-2xl flex-col items-center gap-3 px-5 py-6 sm:px-14 sm:py-12">
            <div className="relative w-full max-w-md sm:max-w-lg">
              {/* Embers drifting up from the burning NAVIA lettering. */}
              <span aria-hidden="true" className="menu-embers">
                {EMBERS.map(([left, delay, duration, size, drift], i) => (
                  <span
                    key={i}
                    className="menu-ember"
                    style={{
                      left: `${left}%`,
                      width: size,
                      height: size,
                      animationDelay: `${delay}s`,
                      animationDuration: `${duration}s`,
                      ['--drift' as string]: `${drift}px`,
                    }}
                  />
                ))}
              </span>
              <img
                src="/art/branding/navia-logo.webp"
                alt="Navia"
                width={1024}
                height={683}
                // React 18 drops the camelCase prop; the lowercase attribute reaches the DOM.
                {...{ fetchpriority: 'high' }}
                className="menu-logo relative h-auto w-full"
              />
            </div>
            <img src="/art/frames/ornament-divider.svg" alt="" aria-hidden="true" className="h-3 w-40" />
            <div className="mt-6 flex w-full max-w-md flex-col gap-3">
              {MAIN_MENU.map((item) => (
                <MenuButton key={item.screen} item={item} onClick={() => setScreen(item.screen)} />
              ))}
            </div>
          </div>
        </div>
      )}

      {screen === 'multi' && (
        <div className="flex flex-1 flex-col items-center justify-center gap-6 px-3 sm:px-4">
          <div className="menu-panel flex w-full max-w-2xl flex-col items-center gap-3 px-6 py-8 sm:px-14 sm:py-12">
            <h2 className="flex items-center gap-2 text-2xl font-bold text-amber-100 sm:text-3xl">
              <img src="/art/icons/icon-globe-rune.svg" alt="" aria-hidden="true" className="h-7 w-7 sm:h-8 sm:w-8" />
              {t('multi_title')}
            </h2>
            <div className="mt-4 flex w-full max-w-md flex-col gap-3">
              <MenuButton
                item={{ icon: '/art/icons/icon-lightning.svg', label: 'multi_online', desc: 'multi_online_desc', screen: 'online' }}
                onClick={() => setScreen('online')}
              />
              <MenuButton
                item={{ icon: '/art/icons/icon-handshake.svg', label: 'multi_local', desc: 'multi_local_desc', screen: 'local' }}
                onClick={() => setScreen('local')}
              />
            </div>
            <button onClick={toMenu} className="navia-back-btn mt-4">
              {t('back_menu')}
            </button>
          </div>
        </div>
      )}

      <Suspense fallback={<ScreenLoader />}>
        {screen === 'single' && <AiGame key="single" />}
        {screen === 'local' && <LocalGame key="local" />}
        {screen === 'online' && (
          <OnlineGame onExit={finishOnlineExit} registerCleanup={registerOnlineCleanup} />
        )}
        {screen === 'codex' && <Codex onBack={toMenu} />}
        {screen === 'decks' && <DeckBuilder onBack={toMenu} />}
        {screen === 'ranking' && <Leaderboard onBack={toMenu} />}
        {screen === 'settings' && <Settings onBack={toMenu} />}
        {screen === 'rules' && <HowToPlay onBack={toMenu} />}
      </Suspense>
      {updateReady && (
        <div role="status" className="navia-toast fixed bottom-3 left-1/2 z-50 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-3 px-4 py-3 text-sm">
          <span>{t('update_ready')}</span>
          <button onClick={activateUpdate} className="navia-btn navia-btn--fire navia-btn--sm shrink-0">
            {t('update_apply')}
          </button>
        </div>
      )}
    </div>
  );
}
