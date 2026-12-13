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
      className="storybook-panel fixed top-20 right-4 z-30 w-[312px] pointer-events-auto select-none rounded-3xl p-4"
    >
      <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#d4b68c]">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h2 className="font-storybook text-lg font-bold text-[#452d1b] truncate">
              {info.name}
            </h2>
            <span className="px-1.5 py-0.5 rounded bg-[#efe0c2] border border-[#c8a577] text-[#8a5220] text-[10px] font-extrabold shrink-0">
              Lv.{info.level}
            </span>
          </div>
          <p className="text-[11px] font-bold text-[#78573b] mt-0.5">{info.capacityLabel}</p>
        </div>
        <button
          type="button"
          data-testid="btn-close-building-info"
          onClick={onClose}
          aria-label="Close Building Info"
          className="w-8 h-8 rounded-xl border border-[#b89365] bg-[#f3e5c7] hover:bg-[#e6d1a8] flex items-center justify-center text-[#4a301d] cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Condition & Construction Progress */}
      <div className="mt-2.5 space-y-2">
        <div className="flex items-center justify-between text-xs font-extrabold">
          <span className="text-[#78573b]">Condition</span>
          <span className="text-[#3e7d36] tabular-nums">{info.conditionPct}%</span>
        </div>

        {info.status === 'constructing' && (
          <div className="p-2.5 rounded-2xl bg-[#f3e5c7] border border-[#c8a577] space-y-1.5">
            <div className="flex items-center justify-between text-xs font-extrabold">
              <span className="text-[#7d491c]">{info.stageLabel}</span>
              <span className="tabular-nums text-[#452d1b]">{info.progressPct}%</span>
            </div>
            <div className="h-2 rounded-full bg-[#e3d0ab] overflow-hidden">
              <div
                style={{ width: `${info.progressPct}%` }}
                className="h-full bg-[#c97e2c] transition-all"
              />
            </div>
            <button
              type="button"
              data-testid="btn-info-skip-build"
              disabled={coins < info.skipCostCoins}
              onClick={() => onSkip(info.instanceId)}
              className={`w-full py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 ${
                coins >= info.skipCostCoins
                  ? 'bg-[#c96636] hover:bg-[#d87342] text-[#fffdf5] cursor-pointer'
                  : 'bg-[#e3d4b8] text-[#9b866c] cursor-not-allowed'
              }`}
            >
              <FastForward className="w-3.5 h-3.5" />
              Finish Instantly ({info.skipCostCoins}c)
            </button>
          </div>
        )}

        {/* Upgrade Section */}
        {info.status === 'complete' && info.upgradeToName && (
          <div className="p-2.5 rounded-2xl bg-[#f3e5c7] border border-[#c8a577] space-y-1.5">
            <div className="text-[11px] font-extrabold text-[#7d491c] flex items-center gap-1">
              <ArrowUpCircle className="w-3.5 h-3.5" />
              Upgrade to {info.upgradeToName}
            </div>
            <div className="grid grid-cols-2 gap-1">
              {info.upgradeDiff.map((m) => (
                <div
                  key={m.itemId}
                  className={`flex items-center justify-between px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    m.have >= m.need ? 'bg-[#dcf2d8] text-[#285e22]' : 'bg-[#f8dcd6] text-[#8c2d20]'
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
                  ? 'bg-[#63a355] hover:bg-[#559247] text-[#fffdf5] cursor-pointer'
                  : 'bg-[#e3d4b8] text-[#9b866c] cursor-not-allowed'
              }`}
            >
              {info.canUpgrade ? `Upgrade to ${info.upgradeToName}` : info.upgradeReason ?? 'Cannot Upgrade'}
            </button>
          </div>
        )}

        {/* Paint Swatches */}
        {info.supportsPaint && info.status === 'complete' && (
          <div className="p-2.5 rounded-2xl bg-[#f3e5c7] border border-[#c8a577] space-y-1.5">
            <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#6e4b2c] flex items-center gap-1">
              <Paintbrush className="w-3.5 h-3.5 text-[#4987ab]" /> Paint Wall &amp; Roof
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
                    info.wallColor === sw.hex ? 'border-[#5a3619] scale-110 ring-2 ring-[#d98932]' : 'border-[#8f6f4c]'
                  }`}
                />
              ))}
            </div>
            <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-[#d4b68c]">
              {CONFIG.building.roofSwatches.map((sw) => (
                <button
                  key={sw.hex}
                  type="button"
                  title={`Roof: ${sw.name}`}
                  data-testid={`paint-roof-${sw.hex}`}
                  onClick={() => onPaint(info.wallColor, sw.hex)}
                  style={{ backgroundColor: `#${sw.hex.toString(16).padStart(6, '0')}` }}
                  className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                    info.roofColor === sw.hex ? 'border-[#5a3619] scale-110 ring-2 ring-[#d98932]' : 'border-[#8f6f4c]'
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
                ? 'border-[#b89365] bg-[#f3e5c7] hover:bg-[#e6d1a8] text-[#4a301d] cursor-pointer'
                : 'border-[#d6c6aa] bg-[#efe5d2] text-[#a38e73] cursor-not-allowed'
            }`}
          >
            <Move className="w-3.5 h-3.5" /> Move ({info.moveFee}c)
          </button>

          <button
            type="button"
            data-testid="btn-info-rotate"
            onClick={onRotate}
            className="py-2 px-2.5 rounded-xl border border-[#b89365] bg-[#f3e5c7] hover:bg-[#e6d1a8] text-[#4a301d] text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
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
              className="w-full py-2 px-3 rounded-xl border border-[#b5483a] bg-[#cc5a47] hover:bg-[#b84a38] text-[#fffaf5] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> Demolish (Refunds 65% Materials)
            </button>
            {info.refundSummary.length > 0 && (
              <div className="mt-1 text-[10px] font-bold text-[#78573b] text-center">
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
