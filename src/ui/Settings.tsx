import { useState } from 'react';
import { useLang, type Lang } from '../i18n';
import { getPlayerName, setPlayerName } from '../net/profile';
import { useProfileContext } from '../net/ProfileContext';
import { setMuted, useMuted } from './sfx';

/** ⚙ Nastavenia — language, sound and the summoner's name. */
export function Settings({ onBack }: { onBack: () => void }) {
  const { lang, setLang, t } = useLang();
  const muted = useMuted();
  const { refresh } = useProfileContext();
  const [name, setName] = useState(() => getPlayerName());
  const [saved, setSaved] = useState(false);

  const saveName = async () => {
    const trimmed = name.trim() || t('you');
    setPlayerName(trimmed);
    await refresh(trimmed); // sync the rename to the D1 profile and header when online
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };

  const pickLang = (next: Lang) => setLang(next);
  const toggleSound = (next: boolean) => setMuted(!next);


  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-md p-6">
        <div className="menu-panel p-6">
          <h2 className="navia-heading flex items-center gap-2 text-2xl font-bold">
            <img src="/art/icons/icon-gear.svg" alt="" aria-hidden="true" className="h-6 w-6" />
            {t('set_title')}
          </h2>

          <h3 className="mt-6 text-[11px] font-bold uppercase tracking-widest text-amber-200/60">{t('set_lang')}</h3>
          <div className="mt-2 flex gap-2">
            <button onClick={() => pickLang('sk')} aria-pressed={lang === 'sk'} className="navia-btn">
              🇸🇰 Slovenčina
            </button>
            <button onClick={() => pickLang('en')} aria-pressed={lang === 'en'} className="navia-btn">
              🇬🇧 English
            </button>
          </div>

          <h3 className="mt-6 text-[11px] font-bold uppercase tracking-widest text-amber-200/60">{t('set_sound')}</h3>
          <div className="mt-2 flex gap-2">
            <button onClick={() => toggleSound(true)} aria-pressed={!muted} className="navia-btn">
              <img src="/art/icons/icon-speaker-on.svg" alt="" aria-hidden="true" className="h-4 w-4" />
              {t('set_sound_on')}
            </button>
            <button onClick={() => toggleSound(false)} aria-pressed={muted} className="navia-btn">
              <img src="/art/icons/icon-speaker-off.svg" alt="" aria-hidden="true" className="h-4 w-4" />
              {t('set_sound_off')}
            </button>
          </div>

          <h3 className="mt-6 text-[11px] font-bold uppercase tracking-widest text-amber-200/60">{t('set_name')}</h3>
          <div className="mt-2 flex gap-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('set_name_ph')}
              maxLength={20}
              className="navia-input min-w-0 flex-1"
            />
            <button
              onClick={saveName}
              className="navia-btn navia-btn--fire"
            >
              {saved ? t('set_saved') : t('set_save')}
            </button>
          </div>

          <button onClick={onBack} className="navia-back-btn mt-8">
            {t('back_menu')}
          </button>
        </div>
      </div>
    </div>
  );
}
