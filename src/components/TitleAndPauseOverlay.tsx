import React from 'react';
import { FolderOpen, Home, Play, RotateCcw, Save, Volume2 } from 'lucide-react';
import type { HudSnapshot } from '../game/config';
import { RanchTitleLockup } from './Icons';
import { ControlsHelpPanel } from './ControlsHelpPanel';

interface TitleAndPauseOverlayProps {
  hud: HudSnapshot;
  onStart: () => void;
  onResume: () => void;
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
  onSaveGame,
  onLoadGame,
  onRestart,
  onReturnTitle,
  onVolumeChange,
}) => {
  if (hud.mode === 'title') {
    return (
      <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-6 md:p-9 select-none">
        <div className="flex flex-col md:flex-row items-start justify-between gap-6">
          <div className="pointer-events-auto flex flex-col items-start gap-4 max-w-[400px]">
            <RanchTitleLockup />

            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onStart();
              }}
              className="group inline-flex items-center gap-3 px-8 py-3.5 rounded-2xl border-2 border-[#fff0bd] bg-[#d95b2b] hover:bg-[#e56838] active:translate-y-0.5 text-[#fff9ec] font-['Fredoka'] text-xl font-bold tracking-wide shadow-[0_8px_0_#7d2c12,0_14px_26px_rgba(24,12,4,0.45)] transition-all cursor-pointer"
            >
              <Play className="w-6 h-6 fill-current" />
              Play Ranch
            </button>
          </div>

          <div className="hidden sm:block">
            <ControlsHelpPanel />
          </div>
        </div>

        <div className="w-full text-center">
          <p className="inline-block px-4 py-1.5 rounded-xl bg-[#271a10]/82 text-[#f9ebd1] text-xs md:text-[13px] font-bold tracking-wide">
            WASD / Arrows or Hold LMB Move · B Build Menu · Left-Click Tool / Harvest / Inspect · 1–9 Hotbar · I Inventory · E Shops &amp; Stations · H Help · Esc Pause
          </p>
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
        className="fixed inset-0 z-30 flex items-center justify-center bg-[#1b120a]/62 p-4 select-none"
      >
        <div className="w-full max-w-[400px] rounded-3xl border-2 border-[#e6c484] bg-[#2e1f14] text-[#fff6e5] p-6 shadow-[0_20px_50px_rgba(12,6,2,0.65)]">
          <h1 className="font-['Fredoka'] text-3xl font-bold text-center text-[#fff5df] tracking-wide mb-1">
            Ranch Paused
          </h1>
          <p className="text-center text-xs font-bold uppercase tracking-[0.16em] text-[#e6c484] mb-4">
            Day {hud.day} · {hud.timeText} · Lv.{hud.level} · {Math.round(hud.coins)} Coins
          </p>

          {/* Master Volume Slider */}
          <div className="mb-4 p-3 rounded-2xl bg-[#22160d] border border-[#e6c484]/30">
            <div className="flex items-center justify-between text-xs font-extrabold uppercase tracking-wider text-[#e6c484] mb-1.5">
              <span className="inline-flex items-center gap-1.5">
                <Volume2 className="w-4 h-4 text-[#f7c948]" />
                Master Volume
              </span>
              <span className="tabular-nums text-[#fff6df]">{volumePct}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={volumePct}
              aria-label="Master Volume"
              onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
              className="w-full accent-[#f7c948] cursor-pointer"
            />
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onResume();
              }}
              className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-2xl border-2 border-[#fff0bd] bg-[#469b4b] hover:bg-[#52ad57] text-[#fffdf5] font-['Fredoka'] text-lg font-bold shadow-[0_4px_0_#245928] transition-colors cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" />
              Resume
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="btn-save-game"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSaveGame();
                }}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl border-2 border-[#e6c484]/55 bg-[#462f1e] hover:bg-[#593c26] text-[#fff3dc] font-['Fredoka'] text-base font-semibold transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4 text-[#f7c948]" />
                Save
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
                    ? 'border-[#e6c484]/55 bg-[#462f1e] hover:bg-[#593c26] text-[#fff3dc] cursor-pointer'
                    : 'border-[#5a4533] bg-[#332418] text-[#85725e] cursor-not-allowed'
                }`}
              >
                <FolderOpen className="w-4 h-4" />
                Load
              </button>
            </div>

            <button
              type="button"
              data-testid="btn-new-game"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-2.5 rounded-2xl border-2 border-[#e6c484]/45 bg-[#3e2919] hover:bg-[#523722] text-[#fff3dc] font-['Fredoka'] text-base font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              New Game
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onReturnTitle();
              }}
              className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-2 rounded-2xl border-2 border-[#e6c484]/30 bg-[#352315] hover:bg-[#452e1d] text-[#e8d5b5] font-['Fredoka'] text-sm font-semibold transition-colors cursor-pointer"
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
