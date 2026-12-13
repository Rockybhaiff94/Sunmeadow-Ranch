import React from 'react';
import { ArrowUpCircle, FastForward, Move, Paintbrush, RotateCw, Trash2, X } from 'lucide-react';
import { CONFIG, type BuildingInfoHud } from '../game/config';
import { ItemIcon } from './Icons';

interface BuildingInfoPanelProps {
  info: BuildingInfoHud | null;
  coins: number;
  onClose: () => void;
  onSkip: (instanceId: string) => void;
  onUpgrade: () => void;
  onPaint: (wallHex: number, roofHex: number) => void;
  onMove: () => void;
  onRotate: () => void;
  onDemolish: () => void;
}

export const BuildingInfoPanel: React.FC<BuildingInfoPanelProps> = ({
  info,
  coins,
  onClose,
  onSkip,
  onUpgrade,
  onPaint,
  onMove,
  onRotate,
  onDemolish,
}) => {
  if (!info) return null;

  return (
    <aside
      data-testid="building-info-panel"
      data-ui-interactive="true"
      aria-label="Building Inspector"
      className="fixed top-20 right-4 z-30 w-[312px] pointer-events-auto select-none rounded-3xl border-2 border-[#e6c484] bg-[#2a1c12]/96 text-[#fff6e5] p-4 shadow-[0_18px_40px_rgba(10,5,1,0.68)]"
    >
      <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#e6c484]/25">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h2 className="font-['Fredoka'] text-lg font-bold text-[#fff5df] truncate">
              {info.name}
            </h2>
            <span className="px-1.5 py-0.5 rounded bg-[#4b321e] text-[#f7c948] text-[10px] font-extrabold shrink-0">
              Lv.{info.level}
            </span>
          </div>
          <p className="text-[11px] font-bold text-[#d5bd95] mt-0.5">{info.capacityLabel}</p>
        </div>
        <button
          type="button"
          data-testid="btn-close-building-info"
          onClick={onClose}
          aria-label="Close Building Info"
          className="w-8 h-8 rounded-xl border border-[#e6c484]/40 bg-[#462f1e] hover:bg-[#5c3e27] flex items-center justify-center text-[#fff5df] cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Condition & Construction Progress */}
      <div className="mt-2.5 space-y-2">
        <div className="flex items-center justify-between text-xs font-extrabold">
          <span className="text-[#d7ba8c]">Condition</span>
          <span className="text-[#9cf29e] tabular-nums">{info.conditionPct}%</span>
        </div>

        {info.status === 'constructing' && (
          <div className="p-2.5 rounded-2xl bg-[#1f140c] border border-[#f7c948]/45 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-extrabold">
              <span className="text-[#ffe494]">{info.stageLabel}</span>
              <span className="tabular-nums text-[#fff6df]">{info.progressPct}%</span>
            </div>
            <div className="h-2 rounded-full bg-[#120b06] overflow-hidden">
              <div
                style={{ width: `${info.progressPct}%` }}
                className="h-full bg-[#f7c948] transition-all"
              />
            </div>
            <button
              type="button"
              data-testid="btn-info-skip-build"
              disabled={coins < info.skipCostCoins}
              onClick={() => onSkip(info.instanceId)}
              className={`w-full py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 ${
                coins >= info.skipCostCoins
                  ? 'bg-[#d95b2b] hover:bg-[#e56838] text-[#fffdf5] cursor-pointer'
                  : 'bg-[#3d2d20] text-[#8f7b65] cursor-not-allowed'
              }`}
            >
              <FastForward className="w-3.5 h-3.5" />
              Finish Instantly ({info.skipCostCoins}c)
            </button>
          </div>
        )}

        {/* Upgrade Section */}
        {info.status === 'complete' && info.upgradeToName && (
          <div className="p-2.5 rounded-2xl bg-[#1f140c] border border-[#e6c484]/30 space-y-1.5">
            <div className="text-[11px] font-extrabold text-[#f7c948] flex items-center gap-1">
              <ArrowUpCircle className="w-3.5 h-3.5" />
              Upgrade to {info.upgradeToName}
            </div>
            <div className="grid grid-cols-2 gap-1">
              {info.upgradeDiff.map((m) => (
                <div
                  key={m.itemId}
                  className={`flex items-center justify-between px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    m.have >= m.need ? 'bg-[#1f3a20] text-[#b4f7b0]' : 'bg-[#4a1e1a] text-[#ffb8ae]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1 truncate">
                    <ItemIcon kind={m.itemId} className="w-3 h-3 shrink-0" />
                    <span className="truncate">{m.name}</span>
                  </span>
                  <span className="tabular-nums shrink-0">
                    {m.have}/{m.need}
                  </span>
                </div>
              ))}
            </div>
            <button
              type="button"
              data-testid="btn-upgrade-building"
              disabled={!info.canUpgrade}
              onClick={onUpgrade}
              className={`w-full py-1.5 rounded-xl text-xs font-extrabold ${
                info.canUpgrade
                  ? 'bg-[#469b4b] hover:bg-[#52ad57] text-[#fffdf5] cursor-pointer'
                  : 'bg-[#3d2d20] text-[#8f7b65] cursor-not-allowed'
              }`}
            >
              {info.canUpgrade ? `Upgrade to ${info.upgradeToName}` : info.upgradeReason ?? 'Cannot Upgrade'}
            </button>
          </div>
        )}

        {/* Paint Swatches */}
        {info.supportsPaint && info.status === 'complete' && (
          <div className="p-2.5 rounded-2xl bg-[#1f140c] border border-[#e6c484]/25 space-y-1.5">
            <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#d9be92] flex items-center gap-1">
              <Paintbrush className="w-3.5 h-3.5 text-[#7dd3fc]" /> Paint Wall &amp; Roof
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {CONFIG.building.wallSwatches.map((sw) => (
                <button
                  key={sw.hex}
                  type="button"
                  title={`Wall: ${sw.name}`}
                  data-testid={`paint-wall-${sw.hex}`}
                  onClick={() => onPaint(sw.hex, info.roofColor)}
                  style={{ backgroundColor: `#${sw.hex.toString(16).padStart(6, '0')}` }}
                  className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                    info.wallColor === sw.hex ? 'border-[#f7c948] scale-110' : 'border-[#20140c]'
                  }`}
                />
              ))}
            </div>
            <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-[#e6c484]/15">
              {CONFIG.building.roofSwatches.map((sw) => (
                <button
                  key={sw.hex}
                  type="button"
                  title={`Roof: ${sw.name}`}
                  data-testid={`paint-roof-${sw.hex}`}
                  onClick={() => onPaint(info.wallColor, sw.hex)}
                  style={{ backgroundColor: `#${sw.hex.toString(16).padStart(6, '0')}` }}
                  className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                    info.roofColor === sw.hex ? 'border-[#f7c948] scale-110' : 'border-[#20140c]'
                  }`}
                />
              ))}
            </div>
          </div>
        )}

        {/* Action Buttons: Move, Rotate, Demolish */}
        <div className="grid grid-cols-2 gap-1.5 pt-1">
          <button
            type="button"
            data-testid="btn-info-move"
            disabled={coins < info.moveFee}
            onClick={onMove}
            className={`py-2 px-2.5 rounded-xl border text-xs font-extrabold inline-flex items-center justify-center gap-1 ${
              coins >= info.moveFee
                ? 'border-[#e6c484]/45 bg-[#3c2818] hover:bg-[#523722] text-[#fff3dc] cursor-pointer'
                : 'border-[#4a392b] bg-[#2a1d13] text-[#84725e] cursor-not-allowed'
            }`}
          >
            <Move className="w-3.5 h-3.5" /> Move ({info.moveFee}c)
          </button>

          <button
            type="button"
            data-testid="btn-info-rotate"
            onClick={onRotate}
            className="py-2 px-2.5 rounded-xl border border-[#e6c484]/45 bg-[#3c2818] hover:bg-[#523722] text-[#fff3dc] text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" /> Rotate 90°
          </button>
        </div>

        {info.canDemolish && (
          <div className="pt-1">
            <button
              type="button"
              data-testid="btn-info-demolish"
              onClick={onDemolish}
              className="w-full py-2 px-3 rounded-xl border border-[#e87966]/55 bg-[#66231a] hover:bg-[#7d2b20] text-[#ffe8e3] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> Demolish (Refunds 65% Materials)
            </button>
            {info.refundSummary.length > 0 && (
              <div className="mt-1 text-[10px] text-[#c7b08a] text-center">
                Returns:{' '}
                {info.refundSummary
                  .slice(0, 3)
                  .map((r) => `${r.count} ${r.name}`)
                  .join(', ')}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
