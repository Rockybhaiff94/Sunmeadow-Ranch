import { useState } from 'react';
import type { LandPlotHudSummary } from '../game/config';
import { LAND_GRID_ORIGIN_X, LAND_GRID_ORIGIN_Z, LAND_PLOT_SIZE, LAND_TIER_INFO, type LandPlotId } from '../game/landManager';

interface LandMapModalProps {
  open: boolean;
  plots: LandPlotHudSummary[];
  currentPlotId: string | null;
  playerX: number;
  playerZ: number;
  coins: number;
  level: number;
  onClose: () => void;
  onBuyPlot: (plotId: LandPlotId) => void;
  onUpgradePlot: (plotId: LandPlotId) => void;
}

export function LandMapModal({
  open,
  plots,
  currentPlotId,
  playerX,
  playerZ,
  coins,
  level,
  onClose,
  onBuyPlot,
  onUpgradePlot,
}: LandMapModalProps) {
  const [selectedId, setSelectedId] = useState<string>(currentPlotId ?? 'plot_1_1');
  const [confirmBuyId, setConfirmBuyId] = useState<string | null>(null);

  if (!open) return null;

  const selected = plots.find((p) => p.id === selectedId) ?? plots[4] ?? plots[0];
  const ownedCount = plots.filter((p) => p.status === 'owned').length;

  // Player normalized marker inside the 3x3 map
  const totalSpan = LAND_PLOT_SIZE * 3;
  const playerPctX = Math.max(3, Math.min(97, ((playerX - LAND_GRID_ORIGIN_X) / totalSpan) * 100));
  const playerPctY = Math.max(3, Math.min(97, ((playerZ - LAND_GRID_ORIGIN_Z) / totalSpan) * 100));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="storybook-panel relative flex w-full max-w-4xl flex-col overflow-hidden rounded-2xl border-2 border-[#8c6438] bg-[#f8f0dc] text-[#3c2a19] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#d4be94] bg-[#efe1be] px-6 py-4">
          <div>
            <h2 className="font-serif text-2xl font-bold text-[#3f2915]">Sunmeadow Valley Land Map</h2>
            <p className="text-xs font-semibold text-[#6e5134]">
              Owned Plots: {ownedCount} / {plots.length} &nbsp;•&nbsp; Treasury: ${coins} &nbsp;•&nbsp; Ranch Level {level}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-3 text-xs font-bold sm:flex">
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-sm border border-[#2c5e2c] bg-[#80bd6f]" /> Owned
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-sm border border-[#966a1d] bg-[#f0cd67]" /> For Sale
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-sm border border-[#6c6860] bg-[#bfb8aa]" /> Locked
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#8c6438] bg-[#fdf6e7] px-3 py-1.5 text-sm font-bold text-[#4a3118] hover:bg-[#f2e2be]"
            >
              Close (M)
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid gap-5 p-5 md:grid-cols-[1.25fr_1fr]">
          {/* Painted 3x3 Storybook Map */}
          <div className="relative aspect-square w-full overflow-hidden rounded-xl border-2 border-[#7b5832] bg-[#d8c79e] p-2 shadow-inner">
            <div className="grid h-full w-full grid-cols-3 grid-rows-3 gap-2">
              {plots.map((plot, idx) => {
                const isSelected = selected?.id === plot.id;
                const isHere = currentPlotId === plot.id;
                const bgClass =
                  plot.status === 'owned'
                    ? 'bg-[#86be73] hover:bg-[#78b365] border-[#3d6c34]'
                    : plot.status === 'for_sale'
                    ? 'bg-[#edd074] hover:bg-[#e7c357] border-[#9b7120]'
                    : 'bg-[#c5bfb1] hover:bg-[#b8b1a2] border-[#777166]';

                return (
                  <button
                    key={plot.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(plot.id);
                      setConfirmBuyId(null);
                    }}
                    className={`relative flex flex-col items-start justify-between rounded-lg border-2 p-2.5 text-left transition ${bgClass} ${
                      isSelected ? 'ring-3 ring-[#5e3413] ring-offset-1 ring-offset-[#f8f0dc]' : ''
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="rounded bg-[#3c2a19]/20 px-1.5 py-0.5 text-[11px] font-extrabold text-[#2f1e0e]">
                        #{idx + 1}
                      </span>
                      {plot.status === 'owned' && (
                        <span className="rounded bg-[#295524] px-1.5 py-0.5 text-[10px] font-extrabold text-[#f5f2e1]">
                          T{plot.tier}
                        </span>
                      )}
                      {plot.status === 'for_sale' && (
                        <span className="rounded bg-[#8a4d11] px-1.5 py-0.5 text-[10px] font-extrabold text-[#fff8e6]">
                          ${plot.price}
                        </span>
                      )}
                      {plot.status === 'locked' && (
                        <span className="rounded bg-[#5c564d] px-1.5 py-0.5 text-[10px] font-extrabold text-[#f0ebe1]">
                          Lv {plot.unlockLevel}
                        </span>
                      )}
                    </div>

                    <div className="mt-auto w-full">
                      <div className="truncate text-xs font-extrabold leading-tight text-[#2b1c0e]">
                        {plot.name}
                      </div>
                      <div className="mt-0.5 text-[10px] font-bold text-[#3f2c19]/80">
                        {plot.status === 'owned'
                          ? plot.tierLabel
                          : plot.status === 'for_sale'
                          ? 'Available to buy'
                          : 'Locked parcel'}
                      </div>
                    </div>

                    {isHere && (
                      <span className="absolute right-1.5 bottom-1.5 rounded bg-[#a43820] px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-white shadow">
                        You
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Live Player Position Pin */}
            <div
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${playerPctX}%`, top: `${playerPctY}%` }}
            >
              <div className="h-4 w-4 rounded-full border-2 border-white bg-[#d64528] shadow-md" />
            </div>

            {/* Compass Rose Label */}
            <div className="pointer-events-none absolute top-3 left-3 rounded bg-[#3b2817]/75 px-1.5 py-0.5 text-[10px] font-extrabold text-[#f9ecd0]">
              N ↑
            </div>
          </div>

          {/* Selected Plot Details & Actions */}
          {selected && (
            <div className="flex flex-col justify-between rounded-xl border border-[#cbb082] bg-[#fdf6e7] p-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wider text-[#8a6539]">
                      Parcel ({selected.col + 1}, {selected.row + 1})
                    </div>
                    <h3 className="font-serif text-xl font-bold text-[#3b2511]">{selected.name}</h3>
                  </div>
                  <span
                    className={`rounded-md px-2.5 py-1 text-xs font-extrabold uppercase ${
                      selected.status === 'owned'
                        ? 'bg-[#d8edd1] text-[#265824]'
                        : selected.status === 'for_sale'
                        ? 'bg-[#fae8b4] text-[#7c4d0f]'
                        : 'bg-[#e3ded4] text-[#5c574f]'
                    }`}
                  >
                    {selected.status === 'owned'
                      ? `Owned • Tier ${selected.tier}`
                      : selected.status === 'for_sale'
                      ? 'For Sale'
                      : 'Locked'}
                  </span>
                </div>

                <p className="text-sm font-medium text-[#5e4429]">{selected.bonuses}</p>

                {/* Tier Progression Ladder */}
                <div className="rounded-lg border border-[#e0cda4] bg-[#f6ebd3] p-3">
                  <div className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[#72522d]">
                    Land Upgrade Tiers
                  </div>
                  <div className="space-y-1.5">
                    {([1, 2, 3, 4] as const).map((t) => {
                      const active = selected.status === 'owned' && selected.tier >= t;
                      const info = LAND_TIER_INFO[t];
                      return (
                        <div
                          key={t}
                          className={`flex items-center justify-between rounded px-2 py-1 text-xs ${
                            active
                              ? 'bg-[#dcecd2] font-bold text-[#254f23]'
                              : 'bg-white/50 text-[#765f44]'
                          }`}
                        >
                          <span>
                            {active ? '✓ ' : `${t}. `}
                            {info.name}
                          </span>
                          <span className="text-[11px] opacity-85">
                            {t === 1 ? 'Base' : `$${info.upgradeCost}`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="mt-4 space-y-2 border-t border-[#e0cda4] pt-3">
                {selected.status === 'for_sale' && (
                  <>
                    {confirmBuyId === selected.id ? (
                      <div className="space-y-2 rounded-lg border border-[#b47f2f] bg-[#fcedc4] p-2.5">
                        <p className="text-xs font-bold text-[#5d3b0e]">
                          Buy <strong>{selected.name}</strong> for <strong>${selected.price}</strong>?
                        </p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onBuyPlot(selected.id as LandPlotId);
                              setConfirmBuyId(null);
                            }}
                            disabled={coins < selected.price}
                            className="flex-1 rounded-lg bg-[#3c7a36] px-3 py-2 text-xs font-extrabold text-white hover:bg-[#31682c] disabled:opacity-50"
                          >
                            Confirm Purchase
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmBuyId(null)}
                            className="rounded-lg border border-[#9d7747] bg-white px-3 py-2 text-xs font-bold text-[#5e4120]"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={coins < selected.price}
                        onClick={() => setConfirmBuyId(selected.id)}
                        className="w-full rounded-lg bg-[#427d3a] px-4 py-2.5 text-sm font-extrabold text-white shadow hover:bg-[#366a2f] disabled:cursor-not-allowed disabled:bg-[#a9a192]"
                      >
                        {coins >= selected.price
                          ? `Buy Land Plot — $${selected.price}`
                          : `Need $${selected.price} (You have $${coins})`}
                      </button>
                    )}
                  </>
                )}

                {selected.status === 'owned' && selected.tier < 4 && (
                  <button
                    type="button"
                    disabled={coins < selected.upgradePrice}
                    onClick={() => onUpgradePlot(selected.id as LandPlotId)}
                    className="w-full rounded-lg bg-[#c47a27] px-4 py-2.5 text-sm font-extrabold text-white shadow hover:bg-[#a9661d] disabled:cursor-not-allowed disabled:bg-[#a9a192]"
                  >
                    Upgrade to Tier {selected.tier + 1} ({LAND_TIER_INFO[(selected.tier + 1) as 2 | 3 | 4].name}) — ${selected.upgradePrice}
                  </button>
                )}

                {selected.status === 'owned' && selected.tier >= 4 && (
                  <div className="rounded-lg bg-[#dff0d6] px-3 py-2 text-center text-xs font-extrabold text-[#2a5c28]">
                    Maximum Tier Reached — Fertile & Auto-Irrigated!
                  </div>
                )}

                {selected.status === 'locked' && (
                  <div className="rounded-lg bg-[#ebe5d8] px-3 py-2.5 text-center text-xs font-bold text-[#665b4c]">
                    {level < selected.unlockLevel
                      ? `Reach Ranch Level ${selected.unlockLevel} to unlock this parcel.`
                      : 'Purchase an adjoining parcel first to expand here.'}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
