import { useEffect, type ReactNode } from 'react';
import type { GameState } from '../game/types';
import { useLang } from '../i18n';

/** Modal question in the menu-panel style; Escape means "never mind". */
export function Dialog({ title, body, onDismiss, children }: {
  title: string;
  body: ReactNode;
  onDismiss: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onDismiss]);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4"
    >
      <div className="menu-panel flex w-full max-w-sm flex-col items-stretch gap-3 px-6 py-7 text-center">
        <h2 id="dialog-title" className="navia-heading text-xl font-bold">{title}</h2>
        <p className="mb-1 text-sm text-stone-300">{body}</p>
        {children}
      </div>
    </div>
  );
}

/** Offered when an unfinished offline match is stored on this device. */
export function ResumePanel({ state, onResume, onNew }: { state: GameState; onResume: () => void; onNew: () => void }) {
  const { t } = useLang();
  const { p1, p2 } = state.players;
  return (
    <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-3 py-6">
      <div className="menu-panel flex w-full max-w-sm flex-col items-stretch gap-3 px-6 py-7 text-center">
        <h2 className="navia-heading text-2xl font-bold">{t('resume_title')}</h2>
        <p className="text-sm text-stone-300">{t('resume_turn', { n: state.turn })}</p>
        <div className="mb-2 flex items-center justify-center gap-3 text-sm text-amber-100">
          <span className="min-w-0 truncate">{p1.name} · {p1.nexusHp} ❤</span>
          <span className="text-stone-400">vs</span>
          <span className="min-w-0 truncate">{p2.name} · {p2.nexusHp} ❤</span>
        </div>
        <button autoFocus onClick={onResume} className="navia-btn navia-btn--fire py-3 text-sm">{t('resume_continue')}</button>
        <button onClick={onNew} className="navia-btn py-3 text-sm">{t('resume_new')}</button>
      </div>
    </div>
  );
}
