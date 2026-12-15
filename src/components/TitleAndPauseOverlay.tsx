import {invite,visit,hasCloudSession,isVisiting,temporaryActivity,activityIssue,connectActivity,cloudWebsite} from '../activity';
import React from 'react';
import { CoffeeLink } from './CoffeeLink';
import { FolderOpen, Home, Play, RotateCcw, Save, Settings, Volume2 } from 'lucide-react';
import type { HudSnapshot } from '../game/config';
import { RanchTitleLockup } from './Icons';
import { ControlsHelpPanel } from './ControlsHelpPanel';

interface TitleAndPauseOverlayProps {
  hud: HudSnapshot;
  onStart: () => void;
  onResume: () => void;
  onOpenSettings: () => void;
  onSaveGame: () => void;
  onLoadGame: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
  onVolumeChange: (vol: number) => void;
}

export const TitleAndPauseOverlay: React.FC<TitleAndPauseOverlayProps> = ({
  hud,
  onStart,
  onResume,
  onOpenSettings,
  onSaveGame,
  onLoadGame,
  onRestart,
  onReturnTitle,
  onVolumeChange,
}) => {
  const [code,setCode]=React.useState('');
  const [message,setMessage]=React.useState('');
  const [busy,setBusy]=React.useState(false);
  // Let SettingsModal take clean focus when opened from Title or Pause
  if (hud.activeModal === 'settings') return null;

  if (hud.mode === 'title') {
    return (
      <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-6 md:p-9 select-none">
        <div className="flex flex-col md:flex-row items-start justify-between gap-6">
          <div className="pointer-events-auto flex flex-col items-start gap-4 max-w-[400px]">
            <RanchTitleLockup />

            <div className="flex items-center gap-3 flex-wrap">
              <button
                type="button"
                data-start="true"
                disabled={busy}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onStart();
                }}
                className="group inline-flex items-center gap-2.5 px-8 py-3.5 rounded-2xl border-2 border-[#6e2c14] bg-[#d46334] hover:bg-[#df7041] active:translate-y-0.5 text-[#fffaf0] font-['Fredoka'] text-xl font-bold tracking-wide shadow-[0_6px_0_#7d3116,0_12px_24px_rgba(64,36,16,0.32)] transition-all cursor-pointer"
              >
                <Play className="w-6 h-6 fill-current" />
                Play Ranch
              </button>

              <button
                type="button"
                data-testid="btn-title-settings"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenSettings();
                }}
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl border-2 border-[#754f30] bg-[#fbf5e6] hover:bg-[#f2e4c7] active:translate-y-0.5 text-[#4a301d] font-['Fredoka'] text-lg font-semibold shadow-[0_5px_0_#8c633e,0_10px_20px_rgba(64,36,16,0.22)] transition-all cursor-pointer"
              >
                <Settings className="w-5 h-5 text-[#8c542b]" />
                Settings
              </button>
            </div>
            {temporaryActivity() && <div className="storybook-panel rounded-xl px-3 py-2 text-sm max-w-sm">
              <b>Temporary ranch · Saves last until you leave</b>
              <p className="text-xs">{activityIssue()}</p>
              <button disabled={busy} className="font-bold underline mt-1" onClick={async e=>{
                e.currentTarget.blur();
                setBusy(true);
                await connectActivity();
                if(hasCloudSession()) window.dispatchEvent(new Event('ranch-account-ready'));
                else setBusy(false);
              }}>{busy?'Connecting…':'Retry sign-in · switches to your saved ranch'}</button>
            </div>}
            {hasCloudSession() && <div className="storybook-panel rounded-xl p-3 text-sm font-bold" onKeyDown={e=>e.stopPropagation()}>
              {cloudWebsite() && <p className="text-xs mb-1">Cloud save linked to this browser. Keep site cookies to return.</p>}
              <div className="flex gap-2 items-center flex-wrap">
                <button disabled={!hud.hasSavedGame || busy} className="disabled:opacity-50" onClick={async()=>{
                  setBusy(true);
                  try {setMessage('10-minute visit code · '+await invite());}
                  catch {setMessage('Save your ranch and try again.');}
                  finally {setBusy(false);}
                }}>Share ranch</button>
                <input className="bg-white rounded-lg p-1 w-36 select-text" aria-label="Visit code" placeholder="Visit code" maxLength={12} value={code} onChange={e=>setCode(e.target.value)}/>
                <button disabled={busy || code.trim().length!==12} className="disabled:opacity-50" onClick={async()=>{
                  setBusy(true);
                  try {await visit(code); onLoadGame();}
                  catch {setMessage('Visit unavailable. Check the code or reconnect.');}
                  finally {setBusy(false);}
                }}>Visit</button>
              </div>
              <p className="select-text">{message || 'Visitors explore a temporary copy of your saved layout.'}</p>
            </div>}
          </div>

          <div className="hidden sm:block">
            <ControlsHelpPanel controls={hud.settings.controls} />
          </div>
        </div>

        <div className="fixed inset-x-3 bottom-3 flex items-end justify-end gap-3 text-center">
          <p className="hidden sm:block mx-auto px-4 py-1.5 rounded-xl storybook-panel text-[#553821] text-xs md:text-[13px] font-extrabold tracking-wide">
            Free Cursor · WASD / Arrows Move · B Build Menu · E Shops, Gate &amp; Villagers · Left-Click Tool · Settings for Joystick &amp; Outlines
          </p>
          <CoffeeLink />
        </div>
      </div>
    );
  }

  if (hud.mode === 'paused') {
    const volumePct = Math.round(hud.masterVolume * 100);

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Game Paused"
        data-testid="pause-modal"
        className="fixed inset-0 z-30 flex items-center justify-center bg-[#2c1c0f]/48 p-4 select-none"
      >
        <div className="storybook-panel w-full max-w-[410px] rounded-3xl p-6">
          <h1 className="font-storybook text-3xl font-bold text-center text-[#452d1b] tracking-wide mb-1">
            Ranch Paused
          </h1>
          <p className="text-center text-xs font-extrabold uppercase tracking-[0.14em] text-[#8a5d36] mb-4">
            Day {hud.day} · {hud.timeText} · Lv.{hud.level} · ${Math.round(hud.coins)}
          </p>

          {/* Master Volume Slider */}
          <div className="mb-4 p-3 rounded-2xl bg-[#f3e6cb] border border-[#c8a577]">
            <div className="flex items-center justify-between text-xs font-extrabold uppercase tracking-wider text-[#6e4b2c] mb-1.5">
              <span className="inline-flex items-center gap-1.5">
                <Volume2 className="w-4 h-4 text-[#b8672b]" />
                Master Volume
              </span>
              <span className="tabular-nums text-[#452d1b]">{volumePct}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={volumePct}
              aria-label="Master Volume"
              onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
              className="w-full accent-[#b8672b] cursor-pointer"
            />
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onResume();
              }}
              className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-2xl border-2 border-[#3b6b31] bg-[#63a355] hover:bg-[#57944a] text-[#fffdf5] font-['Fredoka'] text-lg font-bold shadow-[0_4px_0_#3b6b31] transition-colors cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" />
              Resume
            </button>

            <button
              type="button"
              data-testid="btn-pause-settings"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenSettings();
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl border-2 border-[#9c734b] bg-[#f3e5c7] hover:bg-[#e8d5ae] text-[#4a301d] font-['Fredoka'] text-base font-semibold transition-colors cursor-pointer"
            >
              <Settings className="w-4 h-4 text-[#8c542b]" />
              Settings
            </button>

            {!isVisiting() && <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="btn-save-game"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSaveGame();
                }}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl border-2 border-[#b89365] bg-[#f7edd6] hover:bg-[#ede0c0] text-[#4a301d] font-['Fredoka'] text-base font-semibold transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4 text-[#b8672b]" />
                {temporaryActivity() ? 'Save for session' : 'Save'}
              </button>

              <button
                type="button"
                disabled={!hud.hasSavedGame}
                data-testid="btn-load-game"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onLoadGame();
                }}
                className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl border-2 font-['Fredoka'] text-base font-semibold transition-colors ${
                  hud.hasSavedGame
                    ? 'border-[#b89365] bg-[#f7edd6] hover:bg-[#ede0c0] text-[#4a301d] cursor-pointer'
                    : 'border-[#d4c4a8] bg-[#efe5d0] text-[#a69278] cursor-not-allowed'
                }`}
              >
                <FolderOpen className="w-4 h-4" />
                Load
              </button>
            </div>}

            <button
              type="button"
              data-testid="btn-new-game"
              onClick={(e) => {
                e.currentTarget.blur();
                if(isVisiting()) location.reload(); else onRestart();
              }}
              className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-2.5 rounded-2xl border-2 border-[#c8a577] bg-[#f6ebd3] hover:bg-[#ebd9b5] text-[#5c3d24] font-['Fredoka'] text-base font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              {isVisiting() ? "Leave visit" : "New Game"}
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onReturnTitle();
              }}
              className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-2 rounded-2xl border border-[#c8a577] bg-[#f8efe0] hover:bg-[#ede0c4] text-[#755438] font-['Fredoka'] text-sm font-semibold transition-colors cursor-pointer"
            >
              <Home className="w-4 h-4" />
              Title Screen
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
