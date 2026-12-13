import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Hammer,
  Lock,
  Move,
  Paintbrush,
  RotateCw,
  Search,
  Sparkles,
  Trash2,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { CONFIG, type BuildToolMode, type HudSnapshot } from '../game/config';
import {
  BUILD_CATALOG,
  BUILD_CATALOG_LIST,
  getBuildCatalogByCategory,
  isBuildItemUnlocked,
  type BuildCatalogItem,
} from '../game/buildCatalog';
import {
  BUILD_CATEGORIES,
  computeMaterialChecklist,
  planCraftMissingMaterials,
  type BuildCategory,
} from '../game/buildLogic';
import { BuildCategoryIcon, CoinIcon, ItemIcon } from './Icons';
import { BuildPreviewCanvas } from './BuildPreviewCanvas';

interface BuildMenuProps {
  hud: HudSnapshot;
  onClose: () => void;
  onSelectBlueprint: (buildId: string) => void;
  onSetToolMode: (mode: BuildToolMode) => void;
  onSetWorkerTier: (tier: number) => void;
  onSetPaintColors: (wallHex: number, roofHex: number) => void;
  onCycleGridMode: () => void;
  onCraftMissing: (buildId: string) => void;
}

export const BuildMenu: React.FC<BuildMenuProps> = ({
  hud,
  onClose,
  onSelectBlueprint,
  onSetToolMode,
  onSetWorkerTier,
  onSetPaintColors,
  onCycleGridMode,
  onCraftMissing,
}) => {
  const [activeCategory, setActiveCategory] = useState<BuildCategory>('houses');
  const [viewMode, setViewMode] = useState<'catalog' | 'blueprints'>('catalog');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>('small_cabin');

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base =
      q.length > 0
        ? BUILD_CATALOG_LIST.filter(
            (b) =>
              b.name.toLowerCase().includes(q) ||
              b.description.toLowerCase().includes(q) ||
              b.category.toLowerCase().includes(q)
          )
        : getBuildCatalogByCategory(activeCategory);
    return base;
  }, [activeCategory, search]);

  const selectedItem: BuildCatalogItem =
    BUILD_CATALOG[selectedId] ?? filteredItems[0] ?? BUILD_CATALOG_LIST[0];

  if (!hud.buildMenuOpen || hud.mode !== 'playing') return null;

  const unlocked = isBuildItemUnlocked(selectedItem, hud.level, hud.allBuildUnlocked);
  const checklist = computeMaterialChecklist(selectedItem.materials, hud.availableMaterials);
  const craftPlan = planCraftMissingMaterials(selectedItem.materials, hud.availableMaterials);
  const workerTier = CONFIG.building.workerTiers[hud.buildWorkerTier] ?? CONFIG.building.workerTiers[1];
  const effectiveFee = hud.instantBuild ? 0 : workerTier.fee;
  const hasCoins = hud.coins >= effectiveFee;
  const canStartBuild = unlocked && checklist.canAfford && hasCoins;
  const missingSummary = checklist.items
    .filter((i) => !i.ok)
    .slice(0, 2)
    .map((i) => `${i.missing} ${i.name}`)
    .join(', ');

  return (
    <aside
      data-testid="build-menu"
      data-ui-interactive="true"
      aria-label="Ranch Build Menu"
      className="fixed bottom-3 left-3 right-3 z-30 pointer-events-auto select-none"
    >
      <div className="mx-auto max-w-[1160px] rounded-3xl border-2 border-[#e6c484] bg-[#2a1c12]/96 text-[#fff6e5] shadow-[0_18px_46px_rgba(10,5,1,0.72)] overflow-hidden">
        {/* TOP HEADER: Title, Category Tabs, Build Tools, Search & Close */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#20140c] border-b border-[#e6c484]/25">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[#4c301b] border border-[#f7c948]/70 flex items-center justify-center text-[#ffd24d]">
              <Hammer className="w-4 h-4" />
            </div>
            <div className="leading-none">
              <div className="font-['Fredoka'] text-lg font-bold text-[#fff5df]">
                Build Menu
              </div>
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#d5b889]">
                {BUILD_CATALOG_LIST.length} Pieces · Press B to Toggle
              </div>
            </div>
          </div>

          {/* 6 Category Tabs + Blueprints Book */}
          <div className="flex items-center gap-1 flex-wrap">
            {BUILD_CATEGORIES.map((cat) => {
              const active = viewMode === 'catalog' && activeCategory === cat.id && !search.trim();
              return (
                <button
                  key={cat.id}
                  type="button"
                  data-testid={`build-tab-${cat.id}`}
                  onClick={() => {
                    setViewMode('catalog');
                    setSearch('');
                    setActiveCategory(cat.id);
                    const first = getBuildCatalogByCategory(cat.id)[0];
                    if (first) setSelectedId(first.id);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-extrabold transition-colors cursor-pointer ${
                    active
                      ? 'border-[#f7c948] bg-[#52361f] text-[#ffe59c]'
                      : 'border-[#e6c484]/25 bg-[#322115] hover:bg-[#422c1c] text-[#e6d0ac]'
                  }`}
                >
                  <BuildCategoryIcon category={cat.id} className="w-4 h-4" />
                  <span>{cat.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              data-testid="build-tab-blueprints"
              onClick={() => setViewMode(viewMode === 'blueprints' ? 'catalog' : 'blueprints')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-extrabold transition-colors cursor-pointer ${
                viewMode === 'blueprints'
                  ? 'border-[#7ee081] bg-[#244726] text-[#bdf7be]'
                  : 'border-[#e6c484]/35 bg-[#362417] hover:bg-[#49301e] text-[#f3dfb8]'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>Blueprints</span>
            </button>
          </div>

          {/* Search & Close */}
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#c8b08a] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                data-testid="build-search-input"
                onChange={(e) => {
                  setViewMode('catalog');
                  setSearch(e.target.value);
                }}
                placeholder="Search 64 pieces…"
                className="w-[155px] pl-8 pr-2.5 py-1.5 rounded-xl bg-[#2e1f14] border border-[#e6c484]/40 text-xs font-bold text-[#fff5e2] placeholder-[#9e8666] focus:outline-none focus:border-[#f7c948]"
              />
            </div>

            <button
              type="button"
              data-testid="btn-close-build-menu"
              onClick={onClose}
              aria-label="Close Build Menu"
              className="w-8 h-8 rounded-xl border border-[#e6c484]/45 bg-[#462f1e] hover:bg-[#5c3e27] flex items-center justify-center text-[#fff5df] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* BUILD TOOLS STRIP */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-1.5 bg-[#24170e] border-b border-[#e6c484]/15 text-xs">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#cbb188] mr-1">
              Tools:
            </span>
            {(
              [
                { mode: 'demolish', label: 'Demolish', icon: Trash2, tone: 'hover:bg-[#66261d]' },
                { mode: 'move', label: `Move (${CONFIG.building.moveFee}c)`, icon: Move, tone: 'hover:bg-[#4d351e]' },
                { mode: 'rotate', label: 'Rotate 90°', icon: RotateCw, tone: 'hover:bg-[#4d351e]' },
                { mode: 'paint', label: 'Paint', icon: Paintbrush, tone: 'hover:bg-[#23485c]' },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = hud.buildToolMode === t.mode;
              return (
                <button
                  key={t.mode}
                  type="button"
                  data-testid={`build-tool-${t.mode}`}
                  onClick={() => onSetToolMode(t.mode)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-extrabold transition-colors cursor-pointer ${
                    active
                      ? 'border-[#f7c948] bg-[#5c3d22] text-[#ffe699]'
                      : `border-[#e6c484]/30 bg-[#322115] text-[#f0dec0] ${t.tone}`
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              data-testid="btn-grid-mode"
              onClick={onCycleGridMode}
              className="px-2.5 py-1 rounded-lg border border-[#e6c484]/35 bg-[#322115] hover:bg-[#442e1d] text-[11px] font-extrabold text-[#ffe5a3] cursor-pointer"
            >
              Grid [X]: {hud.buildGridMode.toUpperCase()}
            </button>
          </div>

          {/* Paint Swatches Quick Picker */}
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-extrabold uppercase text-[#c9b089]">Wall:</span>
            <div className="flex items-center gap-1">
              {CONFIG.building.wallSwatches.slice(0, 6).map((sw) => (
                <button
                  key={sw.hex}
                  type="button"
                  title={`Wall: ${sw.name}`}
                  onClick={() => onSetPaintColors(sw.hex, hud.buildPaintRoofColor)}
                  style={{ backgroundColor: `#${sw.hex.toString(16).padStart(6, '0')}` }}
                  className={`w-4 h-4 rounded-full border-2 cursor-pointer ${
                    hud.buildPaintWallColor === sw.hex ? 'border-[#f7c948] scale-110' : 'border-[#20140c]'
                  }`}
                />
              ))}
            </div>
            <span className="text-[10px] font-extrabold uppercase text-[#c9b089] ml-1">Roof:</span>
            <div className="flex items-center gap-1">
              {CONFIG.building.roofSwatches.slice(0, 5).map((sw) => (
                <button
                  key={sw.hex}
                  type="button"
                  title={`Roof: ${sw.name}`}
                  onClick={() => onSetPaintColors(hud.buildPaintWallColor, sw.hex)}
                  style={{ backgroundColor: `#${sw.hex.toString(16).padStart(6, '0')}` }}
                  className={`w-4 h-4 rounded-full border-2 cursor-pointer ${
                    hud.buildPaintRoofColor === sw.hex ? 'border-[#f7c948] scale-110' : 'border-[#20140c]'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* MAIN BODY: Left Grid / Blueprints Book + Right 3D Preview & Material Checklist */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] h-[368px] min-h-0">
          {/* LEFT: Scrollable Cards OR Blueprints Book */}
          <div className="p-3 min-h-0 overflow-y-auto border-r border-[#e6c484]/20">
            {viewMode === 'blueprints' ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-extrabold text-[#f7c948] pb-1 border-b border-[#e6c484]/20">
                  <span>Ranch Blueprints Book (Level {hud.level})</span>
                  <span className="text-[#c9b089]">
                    {
                      BUILD_CATALOG_LIST.filter((b) =>
                        isBuildItemUnlocked(b, hud.level, hud.allBuildUnlocked)
                      ).length
                    }{' '}
                    / {BUILD_CATALOG_LIST.length} Unlocked
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                  {BUILD_CATALOG_LIST.map((b) => {
                    const isUnl = isBuildItemUnlocked(b, hud.level, hud.allBuildUnlocked);
                    const isSel = selectedItem.id === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setSelectedId(b.id)}
                        className={`p-2 rounded-xl border text-left transition-colors cursor-pointer ${
                          isSel
                            ? 'border-[#f7c948] bg-[#4a311d]'
                            : isUnl
                              ? 'border-[#6d4f34] bg-[#362417] hover:bg-[#432d1d]'
                              : 'border-[#4a3525] bg-[#241810] opacity-75'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-['Fredoka'] text-xs font-bold text-[#fff5df] truncate">
                            {b.name}
                          </span>
                          {!isUnl && <Lock className="w-3 h-3 text-[#f0a875] shrink-0" />}
                        </div>
                        <div className="text-[10px] font-bold text-[#c9b089] mt-0.5">
                          {isUnl ? 'Unlocked' : `Unlocks at Lv.${b.unlockLevel}`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-[#c7b08a] font-bold">
                No building pieces match "{search}".
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {filteredItems.map((b) => {
                  const isUnl = isBuildItemUnlocked(b, hud.level, hud.allBuildUnlocked);
                  const check = computeMaterialChecklist(b.materials, hud.availableMaterials);
                  const isSel = selectedItem.id === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      data-testid={`build-card-${b.id}`}
                      onClick={() => setSelectedId(b.id)}
                      onDoubleClick={() => {
                        setSelectedId(b.id);
                        if (isUnl && check.canAfford) onSelectBlueprint(b.id);
                      }}
                      className={`p-2.5 rounded-2xl border-2 text-left flex flex-col justify-between gap-1.5 transition-colors cursor-pointer ${
                        isSel
                          ? 'border-[#f7c948] bg-[#4c331e] shadow-[0_0_0_2px_rgba(247,201,72,0.22)]'
                          : isUnl
                            ? 'border-[#6f5035] bg-[#362417] hover:bg-[#442e1d]'
                            : 'border-[#4a3525] bg-[#241810] opacity-80'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <span className="font-['Fredoka'] text-[13px] font-bold text-[#fff6df] leading-tight">
                          {b.name}
                        </span>
                        {!isUnl ? (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#4f3020] text-[#f4b17e] text-[9.5px] font-extrabold shrink-0">
                            <Lock className="w-2.5 h-2.5" /> Lv.{b.unlockLevel}
                          </span>
                        ) : (
                          <span
                            className={`w-2.5 h-2.5 rounded-full shrink-0 mt-0.5 ${
                              check.canAfford ? 'bg-[#63c754]' : 'bg-[#e35a4b]'
                            }`}
                            title={check.canAfford ? 'All materials ready' : 'Missing materials'}
                          />
                        )}
                      </div>

                      <div className="flex items-center justify-between text-[10px] font-bold text-[#d4ba92]">
                        <span>
                          {b.size.width}×{b.size.depth}m
                        </span>
                        <span>{b.buildTime}s</span>
                      </div>

                      <div className="flex items-center gap-1 flex-wrap pt-1 border-t border-[#e6c484]/15">
                        {b.materials.slice(0, 3).map((m) => {
                          const have = hud.availableMaterials[m.itemId] ?? 0;
                          return (
                            <span
                              key={m.itemId}
                              className={`inline-flex items-center gap-0.5 text-[10px] font-extrabold tabular-nums ${
                                have >= m.count ? 'text-[#a3f29e]' : 'text-[#f59c90]'
                              }`}
                            >
                              <ItemIcon kind={m.itemId} className="w-3.5 h-3.5" />
                              {m.count}
                            </span>
                          );
                        })}
                        {b.materials.length > 3 && (
                          <span className="text-[9.5px] font-bold text-[#c8ae86]">
                            +{b.materials.length - 3}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* RIGHT: Live Rotating 3D Preview + Material Checklist + Pinned Crew & Build CTA */}
          <div className="p-3 bg-[#23160d] flex flex-col min-h-0 overflow-hidden gap-2">
            <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 space-y-2">
              <BuildPreviewCanvas buildId={selectedItem.id} />

              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-['Fredoka'] text-base font-bold text-[#fff5df] leading-tight truncate">
                    {selectedItem.name}
                  </div>
                  <p className="text-[11px] text-[#d5bd95] leading-snug mt-0.5">
                    {selectedItem.description}
                  </p>
                </div>
                <div className="flex items-center gap-1 text-xs font-extrabold text-[#f7c948] shrink-0 tabular-nums">
                  <CoinIcon className="w-4 h-4 text-[9px]" />
                  <span>{checklist.totalCoinValue}</span>
                </div>
              </div>

              {/* Material Checklist (Green = Enough, Red = Missing) */}
              <div className="space-y-1 bg-[#1b110a] rounded-xl p-2 border border-[#e6c484]/20">
                <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-[#d9be92]">
                  <span>Required Materials (Inv + Nearby Chest)</span>
                  <span>{selectedItem.buildTime}s</span>
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {checklist.items.map((item) => (
                    <div
                      key={item.itemId}
                      className={`flex items-center justify-between gap-1 px-1.5 py-0.5 rounded-lg text-[10.5px] font-bold ${
                        item.ok
                          ? 'bg-[#1f3a20] text-[#b4f7b0]'
                          : 'bg-[#4a1e1a] text-[#ffb8ae]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 truncate">
                        <ItemIcon kind={item.itemId} className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{item.name}</span>
                      </span>
                      <span className="tabular-nums font-extrabold shrink-0">
                        {item.have}/{item.need}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Craft Missing Shortcut */}
              {!checklist.canAfford && craftPlan.steps.length > 0 && (
                <button
                  type="button"
                  data-testid="btn-craft-missing"
                  onClick={() => onCraftMissing(selectedItem.id)}
                  className="w-full py-1.5 rounded-xl border border-[#f7c948]/65 bg-[#4f341b] hover:bg-[#664424] text-[#ffe8a3] text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  Craft Missing Materials ({craftPlan.steps.length} recipe{craftPlan.steps.length > 1 ? 's' : ''})
                </button>
              )}
            </div>

            {/* Pinned Bottom Footer: Worker Crew Tier + Primary Place CTA */}
            <div className="shrink-0 pt-2 border-t border-[#e6c484]/20 space-y-2">
              <div>
                <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-[#d9be92] mb-1">
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3 h-3" /> Builders
                  </span>
                  {hud.instantBuild && (
                    <span className="text-[#9cf29e] inline-flex items-center gap-0.5">
                      <Sparkles className="w-3 h-3" /> Instant Build ON
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {CONFIG.building.workerTiers.map((tier, idx) => (
                    <button
                      key={tier.label}
                      type="button"
                      data-testid={`worker-tier-${idx}`}
                      onClick={() => onSetWorkerTier(idx)}
                      className={`py-1 px-1 rounded-lg border text-center leading-tight cursor-pointer ${
                        hud.buildWorkerTier === idx
                          ? 'border-[#f7c948] bg-[#55381f] text-[#ffe59c]'
                          : 'border-[#e6c484]/25 bg-[#312014] hover:bg-[#3f2a1b] text-[#dfd0b4]'
                      }`}
                    >
                      <div className="text-[10px] font-extrabold">{idx === 0 ? 'Solo' : `${idx} Crew`}</div>
                      <div className="text-[9px] font-bold text-[#c7ae87]">
                        {tier.fee === 0 ? 'Free' : `${tier.fee}c`}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                data-testid="btn-start-build"
                disabled={!canStartBuild}
                onClick={() => onSelectBlueprint(selectedItem.id)}
                className={`w-full py-2 px-3 rounded-2xl border-2 font-['Fredoka'] text-sm font-bold transition-colors ${
                  canStartBuild
                    ? 'border-[#fff0bd] bg-[#469b4b] hover:bg-[#52ad57] text-[#fffdf5] shadow-[0_3px_0_#245928] cursor-pointer'
                    : 'border-[#5c4634] bg-[#36271c] text-[#9b8770] cursor-not-allowed'
                }`}
              >
                {!unlocked
                  ? `Unlocks at Level ${selectedItem.unlockLevel}`
                  : !checklist.canAfford
                    ? `Missing: ${missingSummary || 'Materials'}`
                    : !hasCoins
                      ? `Need ${effectiveFee}c to hire crew`
                      : `Place ${selectedItem.name}${effectiveFee > 0 ? ` (${effectiveFee}c)` : ''}`}
              </button>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
};
