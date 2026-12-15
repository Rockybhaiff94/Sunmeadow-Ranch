import React from 'react';
import { ArrowUpCircle, FastForward, Move, Paintbrush, RotateCw, Trash2, X } from 'lucide-react';
import { BUILD_CATALOG } from '../game/buildCatalog';
import { CONFIG, type BuildingInfoHud } from '../game/config';
import { ItemIcon } from './Icons';

interface BuildingInfoPanelProps {
  info: BuildingInfoHud | null;
  coins: number;
  onClose: () => void;
  onSkip: (instanceId: string) => void;
  onUpgrade: () => void;
  onPaint: (wallHex: number, roofHex: number) => void;
  onScale: () => void;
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
  onScale,
  onMove,
  onRotate,
  onDemolish,
}) => {
  const [expanded,setExpanded]=React.useState<string|null>(null);
  if (!info) return null;
  const details=expanded===info.instanceId;
  const canScale=BUILD_CATALOG[info.buildId]?.placementStyle==='road_line' || info.buildId==='stone_circle';
  const action='h-9 px-2.5 rounded-xl border border-[#c8a577] bg-[#f5e8cc] hover:bg-[#efd7aa] inline-flex items-center justify-center gap-1 text-xs font-extrabold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
  const refund=[info.salvage ? '$'+info.salvage : '', ...info.refundSummary.map(r=>r.count+' '+r.name)].filter(Boolean).join(', ');

  return (
    <>
    <div data-ui-interactive="true" data-testid="selection-toolbar" role="toolbar" aria-label="Edit selected object" className="storybook-panel fixed z-30 bottom-[78px] left-1/2 -translate-x-1/2 rounded-2xl flex items-center justify-center gap-1 p-1.5 text-[#4a301d] w-max max-w-[96vw] flex-wrap">
      <button type="button" className={action} aria-expanded={details} onClick={()=>setExpanded(details?null:info.instanceId)} title="Details, progress, paint and upgrades" aria-label={"Details for "+info.name}><span className="truncate max-w-[106px]">{info.name}</span> {details?"▾":"▴"}</button>
      <button type="button" className={action} data-testid="btn-info-move" disabled={coins<info.moveFee} onClick={onMove}><Move size={15}/>Move · ${info.moveFee}</button>
      <button type="button" className={action} data-testid="btn-info-rotate" title="Rotate 90° (R)" onClick={onRotate}><RotateCw size={15}/>Rotate</button>
      {canScale && <button type="button" className={action} data-testid="btn-info-scale" disabled={coins<info.moveFee} title="Resize in place" onClick={onScale}>Scale · ${info.moveFee}</button>}
      {info.canDemolish && <button type="button" data-testid="btn-info-demolish" title={refund ? "Returns "+refund : "Remove structure"} onClick={onDemolish} className="h-9 px-2.5 rounded-xl bg-[#b34331] hover:bg-[#93331e] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"><Trash2 size={14}/>Demolish{info.salvage ? " +$"+info.salvage : ""}</button>}
      <button type="button" className={action} aria-label="Deselect" title="Deselect (Esc)" onClick={onClose}><X size={15}/></button>
    </div>
    {details && <aside
      data-testid="building-info-panel"
      data-ui-interactive="true"
      aria-label="Building Inspector"
      className="storybook-panel fixed bottom-[190px] left-1/2 -translate-x-1/2 z-30 w-[min(360px,95vw)] max-h-[calc(100dvh-204px)] overflow-y-auto pointer-events-auto select-none rounded-3xl p-4"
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
          onClick={()=>setExpanded(null)}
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
              Finish Instantly (${info.skipCostCoins})
            </button>
          </div>
        )}

        {/* Upgrade Section */}
        {info.status === 'complete' && info.upgradeToName && (
          <div className="p-2.5 rounded-2xl bg-[#f3e5c7] border border-[#c8a577] space-y-1.5">
            <div className="text-[11px] font-extrabold text-[#7d491c] flex items-center gap-1">
              <ArrowUpCircle className="w-3.5 h-3.5" />
              Upgrade to {info.upgradeToName} · ${info.upgradeCost}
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

        {refund && <p className="text-xs font-bold">Demolition returns {refund}</p>}
      </div>
    </aside>}
    </>
  );
};
