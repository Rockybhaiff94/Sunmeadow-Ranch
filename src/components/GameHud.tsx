import {depthLabel} from '../game/soilLayers';
import { CoffeeLink } from './CoffeeLink';
import { RECOVERY_SECONDS, SPRINT_SECONDS } from '../game/sprint';
import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  Camera,
  Hammer,
  Pause,
  Settings,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { CropId, HudSnapshot } from '../game/config';
import type { CameraViewMode } from '../game/settings';
import { CROP_IDS, CROPS } from '../game/crops';
import { ITEMS, isSeedItem } from '../game/items';
import { AnimalIcon, CashIcon, ItemIcon, RainIcon, SunMoonIcon, WaterDropIcon } from './Icons';
import { ControlsHelpPanel } from './ControlsHelpPanel';

interface GameHudProps {
  hud: HudSnapshot;
  onSelectSlot: (index: number) => void;
  onSelectSeedCrop: (cropId: CropId) => void;
  onToggleInventory: () => void;
  onToggleRanchBook: () => void;
  onEditTool: (tool: HudSnapshot['buildToolMode']) => void;
  onFeedBirds:()=>void;
  onToggleBuildMenu: () => void;
  onToggleLandMap: () => void;
  onToggleModelViewer: () => void;
  onSetCameraMode: (mode: CameraViewMode) => void;
  onCycleCameraMode: (dir: 1 | -1) => void;
  onToggleLantern: () => void;
  onCancelStructurePlacement: () => void;
  onCancelBuildMode: () => void;
  onApplyScale: () => void;
  onRoadFinish:(blended:boolean)=>void;
  onResizePath: (axis:"width"|"depth", step:number) => void;
  onCycleBuildGridMode: () => void;
  onSkipConstructionSite: (instanceId: string) => void;
  onDismissTutorial: () => void;
  onToggleHelp: () => void;
  onToggleMute: () => void;
  onOpenSettings: () => void;
  onPause: () => void;
  onExecuteCommand: (command: string) => void;
  onCloseConsole: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  onSelectSlot,
  onSelectSeedCrop,
  onToggleInventory,
  onToggleRanchBook,
  onEditTool,
  onFeedBirds,
  onToggleBuildMenu,
  onToggleLandMap,
  onToggleModelViewer,
  onSetCameraMode,
  onCycleCameraMode,
  onToggleLantern,
  onCancelStructurePlacement,
  onCancelBuildMode,
  onApplyScale,
  onRoadFinish,
  onResizePath,
  onCycleBuildGridMode,
  onSkipConstructionSite,
  onDismissTutorial,
  onToggleHelp,
  onToggleMute,
  onOpenSettings,
  onPause,
  onExecuteCommand,
  onCloseConsole,
}) => {
  const [cmdText, setCmdText] = useState('');
  const [showCoinDelta, setShowCoinDelta] = useState(false);
  const [cameraMenuOpen, setCameraMenuOpen] = useState(false);
  const consoleInputRef = useRef<HTMLInputElement | null>(null);
  const consoleLogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (hud.consoleOpen) {
      setTimeout(() => consoleInputRef.current?.focus(), 10);
    }
  }, [hud.consoleOpen]);

  useEffect(() => {
    if (hud.consoleOpen && consoleLogRef.current) {
      consoleLogRef.current.scrollTop = consoleLogRef.current.scrollHeight;
    }
  }, [hud.consoleOpen, hud.consoleLog.length]);

  useEffect(() => {
    if (hud.coinDeltaSeq === 0 || hud.coinDelta === 0) return;
    setShowCoinDelta(true);
    const id = window.setTimeout(() => setShowCoinDelta(false), 1600);
    return () => window.clearTimeout(id);
  }, [hud.coinDeltaSeq, hud.coinDelta]);

  if (hud.mode !== 'playing' || hud.activeModal === 'inventory' || hud.activeModal === 'cottage') return null;

  const moving=!!(hud.buildPlacement?.isMoving || hud.placement?.isMoving);
  const editTools=!hud.selectedBuildingInfo && !hud.buildMenuOpen && !hud.activeModal && !hud.driving &&
    (moving || (hud.buildToolMode !== 'none' && hud.buildToolMode !== 'place'));
  const heldStack = hud.slots[hud.selectedSlot];
  const heldDef = heldStack ? ITEMS[heldStack.itemId] : null;
  const holdingSeed = Boolean(heldStack && isSeedItem(heldStack.itemId));
  const holdingWaterCan = heldStack?.itemId === 'watering_can';
  const waterPct = Math.round((hud.waterLevel / Math.max(1, hud.maxWaterLevel)) * 100);

  // Owned seed types for quick switching when holding seeds
  const ownedSeedTypes: { cropId: CropId; count: number }[] = [];
  if (holdingSeed) {
    for (const cropId of CROP_IDS) {
      const seedId = CROPS[cropId].seedItemId;
      let total = 0;
      for (const s of hud.slots) {
        if (s && s.itemId === seedId) total += s.count;
      }
      if (total > 0) ownedSeedTypes.push({ cropId, count: total });
    }
  }

  const ringRadius = 24;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - Math.min(1, Math.max(0, hud.holdFProgress)));

  const handleConsoleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cmdText.trim()) return;
    onExecuteCommand(cmdText);
    setCmdText('');
  };

  return (
    <div
      className="fixed inset-0 pointer-events-none select-none overflow-hidden z-20"
      aria-label="Game HUD"
    >
      {/* Stage 8: First-person Center Crosshair */}
      {hud.cameraMode === 'first_person' &&
        hud.activeModal === null &&
        !hud.buildMenuOpen &&
        !hud.consoleOpen && (
          <div
            data-testid="fp-crosshair"
            aria-hidden="true"
            className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-20"
          >
            <div className="relative w-5 h-5 flex items-center justify-center">
              <span className="w-1.5 h-1.5 rounded-full bg-[#fffaf0] ring-2 ring-[#3c2411]/75 shadow-sm" />
              <span className="absolute -top-1 left-1/2 -translate-x-1/2 w-[2px] h-1.5 bg-[#fffaf0]/85 shadow-sm" />
              <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-[2px] h-1.5 bg-[#fffaf0]/85 shadow-sm" />
              <span className="absolute -left-1 top-1/2 -translate-y-1/2 h-[2px] w-1.5 bg-[#fffaf0]/85 shadow-sm" />
              <span className="absolute -right-1 top-1/2 -translate-y-1/2 h-[2px] w-1.5 bg-[#fffaf0]/85 shadow-sm" />
            </div>
          </div>
        )}

      {/* Stage 8: Camera View Switch Label (~1s) */}
      {hud.cameraViewLabel && (
        <div
          data-testid="camera-view-label"
          className="fixed top-[126px] left-1/2 -translate-x-1/2 z-30 pointer-events-none"
        >
          <div className="storybook-panel px-4 py-1.5 rounded-2xl flex items-center gap-2 text-[#452d1b]">
            <Camera className="w-4 h-4 text-[#c96636]" />
            <span className="font-['Fredoka'] text-sm font-bold tracking-wide">
              {hud.cameraViewLabel}
            </span>
          </div>
        </div>
      )}

      {/* Stage 8: Active Tree Chopping Health Bar */}
      {hud.activeModal === null && hud.treeHealthBar && (
        <div
          data-testid="tree-health-bar"
          className="fixed top-[170px] left-1/2 -translate-x-1/2 z-25 pointer-events-none"
        >
          <div className="storybook-panel px-3.5 py-2 rounded-2xl min-w-[210px]">
            <div className="flex items-center justify-between text-xs font-extrabold text-[#452d1b] mb-1">
              <span className="font-['Fredoka']">{hud.treeHealthBar.name}</span>
              <span className="tabular-nums text-[#78573b]">
                {Math.max(0, Math.round(hud.treeHealthBar.hp))}/{hud.treeHealthBar.maxHp}
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-[#e6d5b3] overflow-hidden border border-[#b89365]">
              <div
                style={{
                  width: `${Math.max(
                    0,
                    Math.min(100, (hud.treeHealthBar.hp / Math.max(1, hud.treeHealthBar.maxHp)) * 100)
                  )}%`,
                }}
                className="h-full bg-[#5fa34b] transition-all duration-100"
              />
            </div>
          </div>
        </div>
      )}

      {/* Floating World +1 / Harvest / XP Texts */}
      {hud.floatingTexts.map((ft) => (
        <div
          key={ft.id}
          style={{
            transform: `translate(${Math.round(ft.x)}px, ${Math.round(ft.y)}px) translate(-50%, -50%)`,
            opacity: ft.opacity,
            color: ft.color,
          }}
          className="fixed left-0 top-0 pointer-events-none font-['Fredoka'] text-base font-bold drop-shadow-[0_2px_3px_rgba(52,32,14,0.88)] whitespace-nowrap will-change-transform"
        >
          {ft.text}
        </div>
      ))}

      {/* Stage 7: Subtle Storybook Villager Nameplates */}
      {hud.activeModal === null &&
        hud.npcLabels.map((npc) => (
          <div
            key={npc.id}
            style={{
              transform: `translate(${Math.round(npc.screen.x)}px, ${Math.round(
                npc.screen.y
              )}px) translate(-50%, -115%)`,
            }}
            className="fixed left-0 top-0 pointer-events-none will-change-transform"
          >
            <div className="px-2.5 py-0.5 rounded-xl bg-[#fbf5e6]/92 border border-[#8f6741] text-[#4a301d] shadow-sm text-center whitespace-nowrap">
              <span className="font-['Fredoka'] text-xs font-bold">{npc.name}</span>
              <span className="text-[10px] font-bold text-[#8a603b] ml-1.5">{npc.role}</span>
            </div>
          </div>
        ))}

      {/* Stage 6: Floating Construction Site Progress Badges */}
      {hud.activeModal === null &&
        hud.activeConstructionSites.map((site) => {
          if (!site.screen.visible) return null;
          const isDemo = site.status === 'demolishing';
          return (
            <div
              key={site.instanceId}
              data-testid={`construction-site-${site.instanceId}`}
              style={{
                transform: `translate(${Math.round(site.screen.x)}px, ${Math.round(
                  site.screen.y
                )}px) translate(-50%, -115%)`,
              }}
              className="fixed left-0 top-0 pointer-events-none will-change-transform z-10"
            >
              <div className="px-3 py-2 rounded-2xl border-2 border-[#f4d48c]/90 bg-[#281a10]/94 text-[#fff7e7] shadow-[0_8px_20px_rgba(14,7,2,0.55)] min-w-[186px]">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-['Fredoka'] text-xs font-bold text-[#ffe599] truncate">
                    {isDemo ? `Clearing ${site.name}` : site.name}
                  </span>
                  <span className="text-[10px] font-extrabold tabular-nums text-[#f7c948]">
                    {site.progressPct}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#170f09] overflow-hidden border border-[#e6c484]/25 mb-1">
                  <div
                    style={{ width: `${site.progressPct}%` }}
                    className={`h-full transition-all ${isDemo ? 'bg-[#e35f48]' : 'bg-[#63c754]'}`}
                  />
                </div>
                <div className="flex items-center justify-between gap-1.5 text-[10px] font-bold text-[#d8c19a]">
                  <span className="truncate">
                    {isDemo
                      ? 'Reclaiming materials...'
                      : `Stage ${site.stageIndex + 1}/${site.stageCount} · ${site.stageLabel}`}
                  </span>
                </div>
                {!isDemo && (
                  <div className="mt-1.5 flex items-center justify-between gap-1.5">
                    {site.playerNear ? (
                      <span className="px-1.5 py-0.5 rounded bg-[#2a542d] text-[#a7f5ab] text-[9.5px] font-extrabold">
                        {site.workerCount === 0 ? 'Hold Click: DIY Build' : 'Hold Click: Help (+2×)'}
                      </span>
                    ) : (
                      <span className="text-[9.5px] font-bold text-[#bfa782]">
                        {site.workerCount === 0
                          ? 'Walk near & Hold Click'
                          : `${site.workerCount} worker${site.workerCount > 1 ? 's' : ''} active`}
                      </span>
                    )}
                    <button
                      type="button"
                      tabIndex={-1}
                      data-ui-interactive="true"
                      data-testid={`btn-skip-site-${site.instanceId}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        e.currentTarget.blur();
                        onSkipConstructionSite(site.instanceId);
                      }}
                      className="pointer-events-auto px-2 py-0.5 rounded-lg bg-[#d98524] hover:bg-[#ea9532] text-[#fff8eb] text-[10px] font-extrabold cursor-pointer shrink-0"
                    >
                      Skip (${site.skipCostCoins})
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}

      {/* Floating Plot Growth Bar & Water Indicator */}
      {hud.activeModal === null && hud.plotHover && hud.plotHover.screen.visible && (
        <div
          data-testid="plot-hover-hud"
          style={{
            transform: `translate(${Math.round(hud.plotHover.screen.x)}px, ${Math.round(
              hud.plotHover.screen.y
            )}px) translate(-50%, -110%)`,
          }}
          className="fixed left-0 top-0 pointer-events-none will-change-transform"
        >
          <div className="storybook-panel px-3 py-1.5 rounded-xl min-w-[144px]">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#6e421b] leading-none">
                {hud.plotHover.isWithered
                  ? 'Withered'
                  : hud.plotHover.cropName ?? 'Tilled Soil'}
              </span>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold tabular-nums">
                <WaterDropIcon className="w-3.5 h-3.5" wet={hud.plotHover.isWet} />
                <span className={hud.plotHover.isWet ? 'text-[#2879a8]' : 'text-[#9a7f64]'}>
                  {hud.plotHover.waterPct}%
                </span>
              </span>
            </div>

            {hud.plotHover.cropName && !hud.plotHover.isWithered && (
              <div className="flex items-center gap-1.5">
                <div className="flex-1 h-2 rounded-full bg-[#e6d5b3] overflow-hidden border border-[#b89365]">
                  <div
                    style={{ width: `${hud.plotHover.growthPct}%` }}
                    className={`h-full transition-all ${
                      hud.plotHover.isReady ? 'bg-[#d9952b]' : 'bg-[#63a355]'
                    }`}
                  />
                </div>
                <span className="text-[10px] font-extrabold tabular-nums text-[#4a301d]">
                  {hud.plotHover.isReady ? 'READY' : `${hud.plotHover.growthPct}%`}
                </span>
              </div>
            )}
            {hud.plotHover.isWithered && (
              <div className="text-[10.5px] font-bold text-[#a84232]">Clear with Hoe or Sickle</div>
            )}
          </div>
        </div>
      )}

      {/* Stage 5: Floating Animal Inspector (when walking near an animal on foot) */}
      {hud.activeModal === null && hud.hoveredAnimal && hud.hoveredAnimal.screen.visible && (() => {
        const a = hud.hoveredAnimal;
        const hpPct = Math.round((a.health / Math.max(1, a.maxHealth)) * 100);
        const bars = [
          { label: 'Food', val: a.hunger, color: a.hunger < 30 ? 'bg-[#e34b3b]' : 'bg-[#63c754]' },
          { label: 'Water', val: a.thirst, color: a.thirst < 30 ? 'bg-[#e34b3b]' : 'bg-[#4fc3f7]' },
          { label: 'Happy', val: a.happiness, color: 'bg-[#f7c948]' },
          { label: 'Health', val: hpPct, color: a.sick ? 'bg-[#e34b3b]' : 'bg-[#e86d78]' },
        ];
        return (
          <div
            data-testid="animal-inspector"
            style={{
              transform: `translate(${Math.round(a.screen.x)}px, ${Math.round(
                a.screen.y
              )}px) translate(-50%, -112%)`,
            }}
            className="fixed left-0 top-0 pointer-events-none will-change-transform"
          >
            <div className="px-3 py-2 rounded-2xl border-2 border-[#e8c682] bg-[#281a10]/94 text-[#fff7e7] shadow-[0_8px_22px_rgba(14,7,2,0.58)] min-w-[196px]">
              <div className="flex items-center gap-2 mb-1.5">
                <div className="w-7 h-7 rounded-lg bg-[#3c2718] border border-[#e6c484]/40 flex items-center justify-center shrink-0">
                  <AnimalIcon species={a.species} className="w-6 h-6" />
                </div>
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-['Fredoka'] text-sm font-bold text-[#fff6df] truncate">
                      {a.name}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-[#462f1d] text-[9.5px] font-extrabold uppercase text-[#f7d06b] shrink-0">
                      {a.ageStage}
                    </span>
                  </div>
                  <div className="text-[10.5px] font-bold text-[#d5bd95] truncate">
                    {a.speciesName} · {a.stateLabel}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-2.5 gap-y-1 mb-1.5">
                {bars.map((b) => (
                  <div key={b.label} className="flex flex-col gap-0.5">
                    <div className="flex items-center justify-between text-[9.5px] font-extrabold text-[#e4cda5]">
                      <span>{b.label}</span>
                      <span className="tabular-nums">{b.val}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#170f09] overflow-hidden border border-[#e6c484]/20">
                      <div style={{ width: `${b.val}%` }} className={`h-full ${b.color}`} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1 mb-1">
                {a.sick && (
                  <span className="px-1.5 py-0.5 rounded bg-[#6b2019] text-[#ffd4cf] text-[9.5px] font-extrabold uppercase">
                    Sick · Use Medicine
                  </span>
                )}
                {a.unenclosed && (
                  <span className="px-1.5 py-0.5 rounded bg-[#5e3d14] text-[#ffe19c] text-[9.5px] font-extrabold uppercase">
                    Unenclosed · Shift Herd
                  </span>
                )}
                {(a.species === 'cow'||a.species==='goat') && a.milkReady && (
                  <span className="px-1.5 py-0.5 rounded bg-[#234a5c] text-[#bceaff] text-[9.5px] font-extrabold uppercase">
                    Milk Ready
                  </span>
                )}
                {a.species === 'sheep' && (
                  <span className="px-1.5 py-0.5 rounded bg-[#42382b] text-[#f6ead3] text-[9.5px] font-extrabold uppercase">
                    Wool {a.woolPct}%
                  </span>
                )}
                {a.species === 'dog' && (
                  <span className="px-1.5 py-0.5 rounded bg-[#294a2b] text-[#bdf5be] text-[9.5px] font-extrabold uppercase">
                    {a.dogStaying ? 'Staying' : 'Following'}
                  </span>
                )}
              </div>

              <div className="text-[10px] font-bold text-[#c7b08a] border-t border-[#e6c484]/20 pt-1 text-center">
                <strong className="text-[#ffe38e]">E</strong> Pet ·{' '}
                <strong className="text-[#ffe38e]">2×E</strong> Rename · Left-Click Care
              </div>
            </div>
          </div>
        );
      })()}

      {/* Stage 5: Screen-Edge Tracking Arrow from Ranch Book "Find" */}
      {hud.activeModal === null && hud.trackedAnimalArrow && (
        <div
          data-testid="track-arrow"
          style={{
            transform: `translate(${Math.round(hud.trackedAnimalArrow.screenX)}px, ${Math.round(
              hud.trackedAnimalArrow.screenY
            )}px) translate(-50%, -50%)`,
          }}
          className="fixed left-0 top-0 pointer-events-none will-change-transform z-20"
        >
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border-2 border-[#f7c948] bg-[#2d1e13]/95 text-[#fff6df] shadow-[0_8px_20px_rgba(12,6,2,0.6)]">
            <span
              style={{ transform: `rotate(${Math.round(hud.trackedAnimalArrow.angleDeg)}deg)` }}
              className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#f7c948] text-[#2d1e13] font-black text-xs shrink-0"
            >
              ➜
            </span>
            <div className="leading-none whitespace-nowrap">
              <div className="font-['Fredoka'] text-xs font-bold text-[#ffe699]">
                {hud.trackedAnimalArrow.animalName}
              </div>
              <div className="text-[10px] font-extrabold text-[#d8c19a] tabular-nums">
                {hud.trackedAnimalArrow.speciesName} · {hud.trackedAnimalArrow.distanceMeters}m
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating World Interactable Prompt */}
      {hud.activeModal === null && hud.activePrompt && hud.activePrompt.screen.visible && (
        <div
          style={{
            transform: `translate(${Math.round(hud.activePrompt.screen.x)}px, ${Math.round(
              hud.activePrompt.screen.y
            )}px) translate(-50%, -115%)`,
          }}
          className="fixed left-0 top-0 pointer-events-none will-change-transform"
        >
          <div className="storybook-panel px-3.5 py-1.5 rounded-xl text-center whitespace-nowrap">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#9c5722] leading-none mb-0.5">
              {hud.activePrompt.label}
            </div>
            <div className="text-[13px] font-extrabold text-[#452d1b] leading-tight">
              {hud.activePrompt.actionHint}
            </div>
          </div>
          <div className="w-2.5 h-2.5 bg-[#fbf5e6] border-r-2 border-b-2 border-[#754f30] rotate-45 mx-auto -mt-1.5" />
        </div>
      )}

      {/* Floating "Press F to drive" Vehicle Boarding Prompt */}
      {hud.activeModal === null &&
        !hud.driving &&
        hud.nearbyVehiclePrompt &&
        hud.nearbyVehiclePrompt.screen.visible && (
          <div
            data-testid="vehicle-enter-prompt"
            style={{
              transform: `translate(${Math.round(hud.nearbyVehiclePrompt.screen.x)}px, ${Math.round(
                hud.nearbyVehiclePrompt.screen.y
              )}px) translate(-50%, -115%)`,
            }}
            className="fixed left-0 top-0 pointer-events-none will-change-transform"
          >
            <div className="px-3.5 py-1.5 rounded-xl border-2 border-[#7ee081] bg-[#1f2c1b]/94 text-[#f5ffef] shadow-[0_6px_18px_rgba(12,18,8,0.52)] text-center whitespace-nowrap">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#9cf29e] leading-none mb-0.5">
                {hud.nearbyVehiclePrompt.label}
              </div>
              <div className="text-[13px] font-bold leading-tight">
                {hud.nearbyVehiclePrompt.actionHint}
              </div>
            </div>
            <div className="w-2.5 h-2.5 bg-[#1f2c1b] border-r-2 border-b-2 border-[#7ee081] rotate-45 mx-auto -mt-1.5" />
          </div>
        )}

      {/* Long-Press F Circular Progress Ring (Exit Vehicle) */}
      {(hud.driving || hud.nearbyVehiclePrompt) && hud.holdFProgress > 0.02 && (
        <div
          data-testid="hold-f-ring"
          aria-label="Vehicle dismount hold progress"
          className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1.5"
        >
          <div className="relative w-16 h-16 flex items-center justify-center rounded-full bg-[#2b1c11]/92 border-2 border-[#e8c682]/70 shadow-lg">
            <svg viewBox="0 0 60 60" className="w-14 h-14 -rotate-90">
              <circle
                cx="30"
                cy="30"
                r={ringRadius}
                fill="none"
                stroke="rgba(255,244,218,0.22)"
                strokeWidth="5"
              />
              <circle
                cx="30"
                cy="30"
                r={ringRadius}
                fill="none"
                stroke="#f7c948"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
              />
            </svg>
            <span className="absolute font-['Fredoka'] text-lg font-bold text-[#fff6df]">F</span>
          </div>
          <span className="px-2.5 py-0.5 rounded-lg bg-[#2b1c11]/92 text-[#f7d586] text-[11px] font-extrabold uppercase tracking-wider">
            {hud.driving ? 'Hold F to get off' : 'Hold F to drive'}
          </span>
        </div>
      )}

      {/* TOP CENTER: Build Placement / Tool Banner, Legacy Placement Banner, Tutorial & Level-Up Banner */}
      <div className="fixed top-[70px] left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 max-w-[min(640px,calc(100vw-48px))] z-20">
        {/* Stage 6: Build Placement Banner */}
        {hud.buildPlacement && hud.activeModal === null && (
          <div
            data-testid="build-placement-banner"
            data-ui-interactive="true"
            className="pointer-events-auto flex items-center gap-3 px-4 py-2 rounded-2xl border-2 border-[#f7c948] bg-[#2b1d12]/96 text-[#fff7e7] shadow-[0_10px_26px_rgba(12,6,2,0.62)]"
          >
            <div className="flex flex-col leading-tight min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-['Fredoka'] text-sm font-bold text-[#ffe494]">
                  {hud.buildPlacement.scaling ? 'Scaling: ' : hud.buildPlacement.isMoving ? 'Moving: ' : 'Building: '}
                  {hud.buildPlacement.name} · <span className="text-[#acf0ae]">${hud.buildPlacement.cashCost}</span>
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${
                    hud.buildPlacement.valid
                      ? 'bg-[#264f2a] text-[#a6f5ab]'
                      : 'bg-[#6b2019] text-[#ffc4bc]'
                  }`}
                >
                  {hud.buildPlacement.valid ? 'Ready to Place' : hud.buildPlacement.reason ?? 'Blocked'}
                </span>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="btn-cycle-grid"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onCycleBuildGridMode();
                  }}
                  className="px-2 py-0.5 rounded-md bg-[#462f1e] hover:bg-[#5c3e27] border border-[#e6c484]/40 text-[#ffe3a3] text-[10px] font-extrabold uppercase cursor-pointer"
                >
                  Grid [X]: {hud.buildPlacement.gridMode}
                </button>
                <span className="text-[10.5px] font-bold text-[#d5bd95] tabular-nums">
                  {hud.buildPlacement.rotationDeg}°
                </span>
              </div>

              {(hud.buildPlacement.isLineMode || hud.buildPlacement.pathSize) && hud.buildPlacement.linePieceCount > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap mt-1">
                  <span className="px-1.5 py-0.5 rounded bg-[#462f1e] text-[#f7c948] text-[10px] font-extrabold tabular-nums">
                    {hud.buildPlacement.isLineMode ? 'Line' : 'Path'}: {hud.buildPlacement.linePieceCount} piece{hud.buildPlacement.linePieceCount > 1 ? 's' : ''}
                  </span>
                  {hud.buildPlacement.lineTotalMaterials.map((m) => (
                    <span
                      key={m.itemId}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold tabular-nums ${
                        m.have >= m.need
                          ? 'bg-[#234525] text-[#a6f5ab]'
                          : 'bg-[#63221a] text-[#ffc4bc]'
                      }`}
                    >
                      {m.name}: {m.have}/{m.need}
                    </span>
                  ))}
                </div>
              )}

              <div className="text-[11px] font-bold text-[#e6cca1] mt-0.5">
                {hud.buildPlacement.blended!==undefined && (
                  <div className="flex gap-2 flex-wrap items-center mb-1 text-[#ffda87]">
                    {hud.buildPlacement.canResize && (['width','depth'] as const).map(axis => (
                      <div key={axis} className="flex items-center gap-1">
                        <button type="button" aria-label={'Decrease path '+axis} className="bg-[#67442a] rounded w-6 h-6 cursor-pointer" onClick={() => onResizePath(axis,-1)}>−</button>
                        <span className="capitalize">{axis} {hud.buildPlacement?.pathSize?.[axis] ?? 3} m</span>
                        <button type="button" aria-label={'Increase path '+axis} className="bg-[#67442a] rounded w-6 h-6 cursor-pointer" onClick={() => onResizePath(axis,1)}>+</button>
                      </div>
                    ))}
                    {hud.buildPlacement.scaling && <button className="px-3 py-1 rounded-lg bg-[#397239] text-white disabled:opacity-50 cursor-pointer" type="button" disabled={!hud.buildPlacement.valid} onClick={onApplyScale}>Apply</button>}
                    <div role="group" aria-label="Path finish" className="flex gap-1 rounded-lg bg-[#1d130c] p-1">
                      {['Blended','Raised'].map((label,i)=>{
                        const active=hud.buildPlacement?.blended===(i===0);
                        return <button key={label} type="button" aria-pressed={active}
                          className={'cursor-pointer rounded-md px-2 py-1 '+(active?'bg-[#ffda87] text-[#392414]':'text-[#fff7e7]')}
                          onClick={()=>onRoadFinish(i===0)}>{label}</button>;
                      })}
                    </div>
                  </div>
                )}
                {hud.buildPlacement.scaling ? 'R rotates · Apply to confirm · Esc cancels' : hud.buildPlacement.buildId === 'farm_plot'
                  ? hud.buildPlacement.isMoving ? 'Click to move plot · R rotates · Esc cancels' : 'Click to add squares · $10 + 1 log each · R turns rows · X changes snap · Esc finishes'
                  : hud.buildPlacement.isLineMode
                  ? hud.buildPlacement.lineStarted
                    ? 'Click End Point to Place Line · Right-Click / Esc Cancel'
                    : 'Click Start Point (or Hold Shift) · Wheel/R Rotate · Right-Click Cancel'
                  : hud.buildPlacement.aiming
                    ? 'Position pinned · Aim with mouse · Click to place · Release Ctrl to move'
                    : 'Click to place · ' + (hud.cameraMode === 'first_person' ? '' : 'Ctrl + mouse to aim · ') +
                      'Wheel/R rotate · Shift repeat · Esc cancel'}
              </div>
            </div>
            <button
              type="button"
              tabIndex={-1}
              data-testid="btn-cancel-build"
              onClick={(e) => {
                e.currentTarget.blur();
                onCancelBuildMode();
              }}
              className="px-2.5 py-1 rounded-xl bg-[#5e2920] hover:bg-[#783428] text-[#ffe9e3] text-xs font-extrabold cursor-pointer shrink-0"
            >
              Cancel
            </button>
          </div>
        )}

        {/* Stage 6: Active Build Tool Mode Banner (Demolish / Move / Rotate / Paint) */}
        {!hud.buildPlacement && hud.buildToolMode !== 'none' && hud.activeModal === null && (
          <div
            data-testid="build-tool-banner"
            data-ui-interactive="true"
            className="pointer-events-auto flex items-center gap-3 px-4 py-2 rounded-2xl border-2 border-[#f7c948] bg-[#2b1d12]/96 text-[#fff7e7] shadow-[0_10px_26px_rgba(12,6,2,0.58)]"
          >
            <div className="flex flex-col leading-tight">
              <span className="font-['Fredoka'] text-sm font-bold text-[#ffe494] capitalize">
                Build Tool: {hud.buildToolMode}
              </span>
              <span className="text-[11px] font-bold text-[#e6cca1]">
                {hud.buildToolMode === 'select' && 'Click a structure or plot to edit it · Esc finishes'}
                {hud.buildToolMode === 'dig' && 'Click ground to dig down (up to 3 levels) or remove tree stumps'}
                {hud.buildToolMode === 'demolish' && 'Click an outlined structure or an empty farm plot to remove it'}
                {hud.buildToolMode === 'move' && 'Click a built structure to pick it up and relocate it'}
                {hud.buildToolMode === 'rotate' && 'Click a built structure to rotate it 90°'}
                {hud.buildToolMode === 'paint' && 'Click a painted building to apply your selected wall & roof colors'}
              </span>
            </div>
            <button
              type="button"
              tabIndex={-1}
              data-testid="btn-cancel-build-tool"
              onClick={(e) => {
                e.currentTarget.blur();
                onCancelBuildMode();
              }}
              className="px-2.5 py-1 rounded-xl bg-[#5e2920] hover:bg-[#783428] text-[#ffe9e3] text-xs font-extrabold cursor-pointer shrink-0"
            >
              Done (RMB / Esc)
            </button>
          </div>
        )}

        {hud.placement && hud.activeModal === null && (
          <div
            data-testid="placement-banner"
            data-ui-interactive="true"
            className="pointer-events-auto flex items-center gap-3 px-4 py-2 rounded-2xl border-2 border-[#f7c948] bg-[#2b1d12]/96 text-[#fff7e7] shadow-[0_10px_26px_rgba(12,6,2,0.58)]"
          >
            <div className="flex flex-col leading-tight">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-['Fredoka'] text-sm font-bold text-[#ffe494]">
                  Placing: {hud.placement.name} (${hud.placement.price})
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${
                    hud.placement.valid
                      ? 'bg-[#264f2a] text-[#a6f5ab]'
                      : 'bg-[#6b2019] text-[#ffc4bc]'
                  }`}
                >
                  {hud.placement.valid ? 'Ready to Place' : hud.placement.reason ?? 'Blocked'}
                </span>
                <span className="text-[10.5px] font-bold text-[#d5bd95] tabular-nums">
                  {hud.placement.rotationDeg}°
                </span>
              </div>
              <div className="text-[11px] font-bold text-[#e6cca1] mt-0.5">
                Wheel Rotate 15° · Left-Click Place · Right-Click / Esc Cancel
              </div>
            </div>
            <button
              type="button"
              tabIndex={-1}
              data-testid="btn-cancel-placement"
              onClick={(e) => {
                e.currentTarget.blur();
                onCancelStructurePlacement();
              }}
              className="px-2.5 py-1 rounded-xl bg-[#5e2920] hover:bg-[#783428] text-[#ffe9e3] text-xs font-extrabold cursor-pointer shrink-0"
            >
              Cancel
            </button>
          </div>
        )}

        {!hud.placement &&
          !hud.buildPlacement &&
          hud.buildToolMode === 'none' &&
          !hud.buildMenuOpen &&
          hud.settings.gameplay.tutorialHints &&
          !hud.tutorial.dismissed &&
          !hud.tutorial.completed && (
          <div
            data-testid="tutorial-bar"
            data-ui-interactive="true"
            className="pointer-events-auto storybook-panel flex items-center gap-2 px-2.5 h-10 rounded-xl"
          >
            <span className="px-2 py-0.5 rounded-lg bg-[#efe0c2] border border-[#c8a577] text-[#8a5220] text-[10px] font-extrabold uppercase tracking-wider shrink-0 tabular-nums">
              {hud.tutorial.stepIndex + 1}/{hud.tutorial.totalSteps}
            </span>
            <span className="text-[12.5px] font-bold leading-snug text-[#4a301d]">
              {hud.tutorial.text}
            </span>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onDismissTutorial();
              }}
              aria-label="Dismiss Tutorial"
              title="Dismiss Tutorial (T)"
              className="w-6 h-6 rounded-lg bg-[#efe0c2] hover:bg-[#e3cfa7] text-[#6e4b2c] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {hud.unlockBanner && (
          <div
            data-testid="unlock-banner"
            className="storybook-panel px-4 py-2.5 rounded-2xl border-[#c98532] flex items-center gap-2.5"
          >
            <Sparkles className="w-5 h-5 text-[#c97e24] shrink-0" />
            <div className="leading-tight">
              <div className="font-storybook text-base font-bold text-[#6e3d14]">
                {hud.unlockBanner.title}
              </div>
              <div className="text-xs font-bold text-[#5e4128]">{hud.unlockBanner.subtitle}</div>
            </div>
          </div>
        )}
      </div>

      {/* TOP LEFT: Coins + Level/XP Bar + F3 Debug */}
      <div className="fixed top-3 left-3 max-[480px]:scale-75 origin-top-left flex flex-col items-start gap-2">
        <div className="storybook-panel flex flex-col gap-1 px-2.5 py-1.5 rounded-xl min-w-[146px]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CashIcon className="w-7 h-5 text-[11px]" />
              <div className="flex flex-col leading-none">
                <span
                  data-testid="hud-coins" aria-label="Cash"
                  className="font-['Fredoka'] text-[18px] font-bold tabular-nums text-[#257046] mt-0.5"
                >
                  {Math.round(hud.coins).toLocaleString()}
                </span>
              </div>
            </div>
            {showCoinDelta && hud.coinDelta !== 0 && (
              <span
                key={hud.coinDeltaSeq}
                className={`font-['Fredoka'] text-sm font-bold tabular-nums px-1.5 py-0.5 rounded-md ${
                  hud.coinDelta > 0
                    ? 'bg-[#dcf2d8] text-[#285e22]'
                    : 'bg-[#f8dcd6] text-[#993326]'
                }`}
              >
                {hud.coinDelta > 0 ? `+${hud.coinDelta}` : hud.coinDelta}
              </span>
            )}
          </div>

          {/* Farmer Level & XP Bar */}
          <div className="pt-1 border-t border-[#d8bc93]">
            <div className="flex items-center justify-between text-[10.5px] font-extrabold mb-1">
              <span data-testid="hud-level" className="text-[#9c5722] uppercase tracking-wider">
                Lv. {hud.level}
              </span>
              <span className="text-[#78573b] tabular-nums">
                {hud.xp} / {hud.xpForNextLevel} XP
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[#e6d5b3] overflow-hidden border border-[#c29f70]">
              <div
                style={{ width: `${Math.round(hud.xpProgress * 100)}%` }}
                className="h-full bg-[#63a355] transition-all duration-300"
              />
            </div>
          </div>
        </div>

        {/* Stage 5: Compact Ranch Event Notification Feed (max 3 items) */}
        {hud.notifications.length > 0 && (
          <div
            data-testid="notification-feed"
            aria-label="Ranch Notifications"
            className="flex flex-col gap-1.5 max-w-[270px]"
          >
            {hud.notifications.slice(0, 3).map((n) => {
              const accent =
                n.tone === 'warn'
                  ? 'border-l-[#cc5441] text-[#80291c]'
                  : n.tone === 'happy'
                    ? 'border-l-[#5ea150] text-[#295c22]'
                    : n.tone === 'product'
                      ? 'border-l-[#cc8a29] text-[#6e4510]'
                      : 'border-l-[#9c7046] text-[#4a301d]';
              return (
                <div
                  key={n.id}
                  className={`px-3 py-1.5 rounded-xl border border-[#c8a577] border-l-4 bg-[#fbf5e6]/95 text-[11.5px] font-bold leading-snug shadow-sm ${accent}`}
                >
                  {n.text}
                </div>
              );
            })}
          </div>
        )}

        {/* F3 Debug Overlay (Hidden by default) */}
        {hud.showDebug && (
          <aside
            data-testid="debug-overlay"
            aria-label="Debug Telemetry Overlay"
            className="px-3.5 py-2.5 rounded-xl border border-[#e6c484]/65 bg-[#1e150e]/92 text-[#f6e8cc] font-mono text-[11.5px] leading-relaxed shadow-lg tabular-nums min-w-[235px]"
          >
            <div className="text-[#f7c948] font-bold text-[10px] uppercase tracking-widest mb-1">
              F3 Debug Telemetry
            </div>
            <div>FPS: {hud.debug.fps}</div>
            <div>
              Player: ({hud.debug.playerX.toFixed(2)}, {hud.debug.playerY.toFixed(2)},{' '}
              {hud.debug.playerZ.toFixed(2)}) · {hud.debug.playerSpeed.toFixed(1)} m/s
            </div>
            <div>
              Camera: ({hud.debug.cameraX.toFixed(2)}, {hud.debug.cameraY.toFixed(2)},{' '}
              {hud.debug.cameraZ.toFixed(2)})
            </div>
            <div>
              Land Radius: {hud.debug.playableRadius}m · Spawned: {hud.debug.spawnedCount}
            </div>
            <div className="text-[#c8b28e] border-t border-[#e6c484]/25 mt-1 pt-1">
              Draws: {hud.debug.drawCalls} · Tris: {hud.debug.triangles} · Geos: {hud.debug.geometries} · Shadow: ±{hud.debug.shadowBounds}m
            </div>
          </aside>
        )}
      </div>

      {/* TOP RIGHT: Day/Night + Rain Clock + Utility Controls */}
      <div className="fixed top-3 right-3 max-[480px]:scale-75 origin-top-right flex items-center gap-1.5">
        <div
          data-testid="hud-clock" title={hud.isNight ? hud.moonPhaseName : undefined}
          className="storybook-panel flex items-center gap-2.5 px-3.5 py-2 rounded-2xl"
        >
          {hud.isRaining ? <RainIcon className="w-5 h-5" /> : <SunMoonIcon isNight={hud.isNight} />}
          <div className="flex flex-col leading-none">
            <span className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#8a5e36]">
              Day {hud.day} · {hud.isRaining ? 'Rain' : hud.nightPhaseLabel}
            </span>
            <span className="font-['Fredoka'] text-[18px] font-bold tabular-nums text-[#452d1b] mt-0.5">
              {hud.timeText}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 pointer-events-auto">

          <button
            type="button"
            tabIndex={-1}
            data-ui-interactive="true"
            data-testid="btn-hud-settings"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenSettings();
            }}
            aria-label="Open Settings"
            title="Settings"
            className={`w-10 h-10 rounded-xl border-2 flex items-center justify-center shadow-sm transition-colors cursor-pointer ${
              hud.activeModal === 'settings'
                ? 'border-[#7a3717] bg-[#c96636] text-[#fffaf0]'
                : 'border-[#754f30] bg-[#fbf5e6] hover:bg-[#efe0c0] text-[#4a301d]'
            }`}
          >
            <Settings className="w-5 h-5" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-ui-interactive="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={hud.muted ? 'Unmute Audio' : 'Mute Audio'}
            title="Mute / Unmute (N)"
            className="w-10 h-10 rounded-xl border-2 border-[#754f30] bg-[#fbf5e6] hover:bg-[#efe0c0] text-[#4a301d] flex items-center justify-center shadow-sm transition-colors cursor-pointer"
          >
            {hud.muted ? <VolumeX className="w-5 h-5 text-[#c24a38]" /> : <Volume2 className="w-5 h-5" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-ui-interactive="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause Game"
            title="Pause (Esc)"
            className="w-10 h-10 rounded-xl border-2 border-[#754f30] bg-[#fbf5e6] hover:bg-[#efe0c0] text-[#4a301d] flex items-center justify-center shadow-sm transition-colors cursor-pointer"
          >
            <Pause className="w-5 h-5" />
          </button>
        </div>
      </div>

      {!hud.driving && !hud.placement && !hud.selectedBuildingInfo && !hud.buildMenuOpen && !hud.buildPlacement && hud.buildToolMode === "none" && <div className="fixed right-3 bottom-3 max-[820px]:bottom-20 pointer-events-auto flex gap-2">
          <button type="button" data-ui-interactive="true" data-testid="feed-birds" title="Scatter one wheat seed (J)" aria-label="Feed birds with one wheat seed"
            className="storybook-panel rounded-xl h-10 px-2 text-xs font-bold cursor-pointer hover:bg-amber-100"
            onClick={e=>{e.currentTarget.blur();onFeedBirds()}}>
            <span className="max-[1050px]:hidden">Feed birds · </span>J
          </button>
          <button
            type="button"
            tabIndex={-1}
            data-ui-interactive="true"
            data-testid="btn-build-menu"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleBuildMenu();
            }}
            aria-label="Open Build Menu"
            title="Build Menu (B)"
            className="h-10 px-3 rounded-xl border-2 flex items-center gap-2 shadow-md cursor-pointer border-[#753916] bg-[#ba572c] hover:bg-[#99401b] text-white"
          >
            <Hammer className="w-4 h-4" />
            <span className="font-['Fredoka'] text-xs font-bold tracking-wide">Build</span>
            <span className="px-1 py-0.2 rounded bg-[#e8d5b0] text-[9.5px] font-extrabold text-[#5c3d24]">
              B
            </span>
          </button>
          <CoffeeLink compact />
      </div>}

      {/* Collapsible In-Game Controls Help Panel (Toggle with H) */}
      {hud.showHelp && (
        <div className="fixed top-[74px] right-4">
          <ControlsHelpPanel compact controls={hud.settings.controls} onClose={onToggleHelp} />
        </div>
      )}

      {!hud.driving && !hud.activeModal && !hud.buildMenuOpen && (
        <div className={`fixed left-3 pointer-events-none storybook-panel rounded-xl px-2.5 py-1.5 w-32 text-[#553821] ${hud.stickActive ? 'bottom-32' : 'bottom-4 max-[820px]:bottom-20'}`}>
          <div className="flex justify-between items-center font-extrabold text-xs tabular-nums">
            <span>{hud.sprintExhausted ? 'Recovering' : 'Sprint'}</span>
            <span>{hud.sprintExhausted
              ? Math.ceil((1 - hud.sprintCharge) * RECOVERY_SECONDS)
              : (hud.sprintCharge * SPRINT_SECONDS).toFixed(1)}s</span>
          </div>
          <div role="meter" aria-label="Sprint stamina" aria-valuemin={0} aria-valuemax={100}
            aria-valuenow={Math.round(hud.sprintCharge * 100)}
            className="mt-1 h-2 rounded-full overflow-hidden bg-[#e1cfab]">
            <div className="h-full rounded-full" style={{width: `${hud.sprintCharge * 100}%`,
              backgroundColor: hud.sprintExhausted ? '#c26a32' : '#57913d'}} />
          </div>
        </div>
      )}

      {/* Optional Virtual Drag Joystick Visual (only appears when user enables Mouse Drag Joystick in Settings) */}
      {hud.stickActive && (
        <div
          aria-hidden="true"
          className="fixed bottom-8 left-8 w-20 h-20 rounded-full border-2 border-[#754f30] bg-[#fbf5e6]/80 flex items-center justify-center shadow-md pointer-events-none"
        >
          <div
            style={{
              transform: `translate(${Math.round(hud.stickX * 24)}px, ${Math.round(
                hud.stickY * 24
              )}px)`,
            }}
            className="w-7 h-7 rounded-full bg-[#c96636] border-2 border-[#6e2c14] shadow-sm"
          />
        </div>
      )}

      {/* Action / Status Toast */}
      {hud.toast && (
        <div
          role="status"
          aria-live="polite"
          data-testid="hud-toast"
          className={`storybook-panel fixed left-1/2 -translate-x-1/2 px-4 py-2 rounded-xl font-sans text-[16px] font-bold leading-snug text-[#452d1b] w-max max-w-[min(90vw,34rem)] text-center text-balance z-30 ${
            hud.buildMenuOpen ? 'bottom-[388px]' : 'bottom-[134px]'
          }`}
        >
          {hud.toast.text}
        </div>
      )}

      {/* Developer Console Command Box (Backtick Key) */}
      {hud.consoleOpen && (
        <div
          data-ui-interactive="true"
          data-testid="dev-console"
          className="pointer-events-auto fixed bottom-[122px] left-4 w-[min(470px,calc(100vw-32px))] rounded-2xl border-2 border-[#f4d48c]/85 bg-[#1b130d]/95 text-[#f6ead3] p-3 shadow-[0_14px_32px_rgba(10,5,1,0.65)] z-40"
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#f7c948]">
              Dev Console (` to close)
            </span>
            <button
              type="button"
              onClick={onCloseConsole}
              aria-label="Close Developer Console"
              className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#3b291a] hover:bg-[#4f3825] text-[#f3dfb8] cursor-pointer"
            >
              Esc
            </button>
          </div>
          <div
            ref={consoleLogRef}
            className="font-mono text-[11px] text-[#d8c4a0] space-y-0.5 max-h-[86px] overflow-y-auto mb-2 pr-1 select-text"
          >
            {hud.consoleLog.map((line, idx) => (
              <div key={idx} className="break-words">
                {line}
              </div>
            ))}
          </div>
          <form onSubmit={handleConsoleSubmit} className="flex items-center gap-1.5">
            <label htmlFor="dev-console-input" className="sr-only">
              Developer Console Command
            </label>
            <input
              id="dev-console-input"
              ref={consoleInputRef}
              type="text"
              value={cmdText}
              onChange={(e) => setCmdText(e.target.value)}
              placeholder="materials | unlockbuild | instantbuild | build barn | build small_cabin | money 5000"
              className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#2d1f14] border border-[#e6c484]/45 text-[#fff6e3] font-mono text-xs placeholder-[#9d8565] focus:outline-none focus:border-[#f7c948]"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-[#d95b2b] hover:bg-[#e56838] text-[#fff8eb] font-mono text-xs font-bold cursor-pointer"
            >
              Run
            </button>
          </form>
        </div>
      )}

      {/* BOTTOM RIGHT: Stage 4 Vehicle Dashboard HUD (Appears ONLY while driving!) */}
      {hud.driving && (() => {
        const d = hud.driving;
        const speedFrac = Math.min(1, d.speedKmh / Math.max(1, d.maxSpeedKmh));
        const needleDeg = -125 + speedFrac * 250;
        const lowFuel = !d.isHorseDrawn && d.fuelPct <= 20;
        const fuelColor = d.isHorseDrawn
          ? 'bg-[#63c754]'
          : d.fuelPct <= 15
            ? 'bg-[#e34b3b]'
            : d.fuelPct <= 40
              ? 'bg-[#f5a623]'
              : 'bg-[#5ec756]';

        return (
          <section
            data-testid="vehicle-hud"
            aria-label="Vehicle Dashboard"
            className="fixed bottom-4 right-4 flex flex-col items-end gap-2 max-w-[300px]"
          >
            {/* Status Chips: Attachment / Combine / Garage */}
            {(d.attachmentName || d.combineTankCapacity > 0 || d.parkedInGarage) && (
              <div className="flex flex-col items-end gap-1.5 w-full">
                {d.parkedInGarage && (
                  <div className="px-2.5 py-1 rounded-xl border border-[#8ce388]/80 bg-[#213820]/94 text-[#c2f7bd] text-[11px] font-extrabold uppercase tracking-wider">
                    Parked in Garage · Protected
                  </div>
                )}

                {d.attachmentName && (
                  <div
                    data-testid="vehicle-attachment-hud"
                    className="w-full px-3 py-2 rounded-2xl border-2 border-[#e6c484]/80 bg-[#2d1e13]/94 text-[#fff7e7] shadow-md"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                      <span className="text-[#f7c948] truncate">{d.attachmentName}</span>
                      {d.attachmentId !== 'trailer' ? (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] uppercase tracking-wider ${
                            d.attachmentLowered
                              ? 'bg-[#2c5c2e] text-[#a7f5aa]'
                              : 'bg-[#4f3925] text-[#e6cca1]'
                          }`}
                        >
                          {d.attachmentLowered ? 'Working (R)' : 'Raised (R)'}
                        </span>
                      ) : (
                        <span className="text-[10px] text-[#d9c19c] tabular-nums">
                          Cargo: {d.cargoCount} items
                        </span>
                      )}
                    </div>

                    {d.sprayerWaterPct !== null && (
                      <div className="mt-1.5 flex items-center gap-2">
                        <WaterDropIcon className="w-3.5 h-3.5" wet={d.sprayerWaterPct > 0} />
                        <div className="flex-1 h-2 rounded-full bg-[#16222c] overflow-hidden border border-[#72c6f5]/30">
                          <div
                            style={{ width: `${d.sprayerWaterPct}%` }}
                            className="h-full bg-[#4fc3f7]"
                          />
                        </div>
                        <span className="text-[10.5px] font-extrabold text-[#9ee0ff] tabular-nums">
                          {d.sprayerWaterPct}%
                        </span>
                      </div>
                    )}

                    {d.seederSeedCount !== null && (
                      <div className="mt-1 flex items-center justify-between text-[11px] font-bold text-[#e6d1ab]">
                        <span>Seed: {d.seederCropName}</span>
                        <span
                          className={`tabular-nums font-extrabold ${
                            d.seederSeedCount > 0 ? 'text-[#9cf29e]' : 'text-[#f29183]'
                          }`}
                        >
                          {d.seederSeedCount} left
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {d.combineTankCapacity > 0 && (
                  <div
                    data-testid="combine-tank-hud"
                    className="w-full px-3 py-2 rounded-2xl border-2 border-[#f7c948]/85 bg-[#2d1e13]/94 text-[#fff7e7] shadow-md"
                  >
                    <div className="flex items-center justify-between text-xs font-extrabold mb-1">
                      <span className="text-[#f7c948]">Grain Tank</span>
                      <span className="tabular-nums text-[#fff5df]">
                        {d.combineTankCount} / {d.combineTankCapacity}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[#1a110a] overflow-hidden border border-[#e6c484]/25">
                      <div
                        style={{
                          width: `${Math.round(
                            (d.combineTankCount / Math.max(1, d.combineTankCapacity)) * 100
                          )}%`,
                        }}
                        className="h-full bg-[#f7c948] transition-all"
                      />
                    </div>
                    {d.canUnloadCombine && (
                      <div className="mt-1 text-[11px] font-extrabold text-[#9cf29e]">
                        Press E to Unload Harvest!
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Main Speedometer + Fuel Card */}
            <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl border-2 border-[#e6c484]/85 bg-[#2d1e13]/94 text-[#fff7e7] shadow-[0_10px_26px_rgba(12,6,2,0.52)]">
              {/* Round Analog SVG Speedometer */}
              <div className="relative w-[76px] h-[76px] shrink-0">
                <svg viewBox="0 0 80 80" className="w-full h-full">
                  <circle cx="40" cy="40" r="36" fill="#1b120b" stroke="#e6c484" strokeWidth="2.5" />
                  <path
                    d="M 16 58 A 28 28 0 1 1 64 58"
                    fill="none"
                    stroke="rgba(230,196,132,0.22)"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 16 58 A 28 28 0 1 1 64 58"
                    fill="none"
                    stroke={d.boosting ? '#ff8b3d' : '#f7c948'}
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray="134"
                    strokeDashoffset={134 * (1 - speedFrac)}
                  />
                  {/* Needle */}
                  <g transform={`rotate(${needleDeg.toFixed(1)} 40 40)`}>
                    <line
                      x1="40"
                      y1="40"
                      x2="40"
                      y2="15"
                      stroke="#ff6b4a"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                  </g>
                  <circle cx="40" cy="40" r="4" fill="#f7c948" stroke="#2d1e13" strokeWidth="1.4" />
                </svg>
                <div className="absolute inset-x-0 bottom-1.5 flex flex-col items-center leading-none">
                  <span
                    data-testid="vehicle-speed"
                    className="font-['Fredoka'] text-base font-bold tabular-nums text-[#fff6df]"
                  >
                    {d.speedKmh}
                  </span>
                  <span className="text-[8.5px] font-extrabold uppercase tracking-wider text-[#d9bc8e]">
                    km/h
                  </span>
                </div>
              </div>

              {/* Right Column: Name, Gear, Fuel Bar, Headlight/Boost Flags */}
              <div className="flex flex-col gap-1.5 min-w-[148px]">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-['Fredoka'] text-sm font-bold text-[#fff5df] truncate">
                    {d.name}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-[#47301e] border border-[#e6c484]/40 text-[10px] font-extrabold text-[#ffe18c] tabular-nums">
                    {d.gear}
                  </span>
                </div>

                {/* Fuel Gauge */}
                <div>
                  <div className="flex items-center justify-between text-[10px] font-extrabold mb-0.5">
                    <span className={lowFuel ? 'text-[#ff8b7d]' : 'text-[#e6c484]'}>
                      {d.isHorseDrawn ? 'STAMINA' : lowFuel ? 'LOW FUEL' : 'FUEL'}
                    </span>
                    <span data-testid="vehicle-fuel" className="tabular-nums text-[#fff4dc]">
                      {d.isHorseDrawn ? 'No Fuel' : `${d.fuelPct}%`}
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-[#19100a] overflow-hidden border border-[#e6c484]/30">
                    <div
                      style={{ width: `${d.fuelPct}%` }}
                      className={`h-full transition-all ${fuelColor}`}
                    />
                  </div>
                </div>

                {/* Compact Badges: Lights / Boost / Hold F */}
                <div className="flex items-center justify-between gap-1 text-[9.5px] font-extrabold uppercase tracking-wider">
                  <span className={d.headlightsOn ? 'text-[#ffe68a]' : 'text-[#9d8768]'}>
                    L · Lights {d.headlightsOn ? 'ON' : 'OFF'}
                  </span>
                  {d.allowsBoost && (
                    <span className={d.boosting ? 'text-[#ff9c54]' : 'text-[#b59c79]'}>
                      Shift · Boost
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Key Hints Strip */}
            <div className="px-2.5 py-1 rounded-xl bg-[#24170e]/90 border border-[#e6c484]/45 text-[10px] font-bold text-[#ead3ae] text-right">
              Hold <strong className="text-[#ffe28a]">F</strong> Exit ·{' '}
              <strong className="text-[#ffe28a]">Q</strong> Horn ·{' '}
              <strong className="text-[#ffe28a]">Space</strong> Brake
              {d.canAttach && (
                <>
                  {' '}
                  · <strong className="text-[#ffe28a]">G</strong> Hitch ·{' '}
                  <strong className="text-[#ffe28a]">R</strong> Lift
                </>
              )}
            </div>
          </section>
        );
      })()}

      {/* BOTTOM CENTER: Held Item / Water Gauge / Seed Switcher + 9-Slot Hotbar (hidden while Build Menu is open) */}
      {!hud.buildMenuOpen && (
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5">
        <div className={`flex items-center gap-2 flex-wrap justify-center ${hud.selectedBuildingInfo ? "mb-[60px] max-[600px]:mb-[108px]" : ""}`}>
          {!editTools && !hud.driving && !hud.buildPlacement && heldDef && (
            <div className="storybook-panel px-3 py-0.5 rounded-lg text-[#553821] text-xs font-extrabold tracking-wide">
              {heldDef.name}
              {heldStack && heldStack.count > 1 ? ` (x${heldStack.count})` : ''}{hud.selectedBuildingInfo ? ' · Esc to deselect' : ' · Left-click to use'}
            </div>
          )}

          {/* Watering Can Gauge */}
          {!hud.buildPlacement && holdingWaterCan && (
            <div
              data-testid="water-can-bar"
              className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-[#edf6fb] border-2 border-[#5b9ec7] text-[#225273] text-xs font-extrabold shadow-sm"
            >
              <WaterDropIcon className="w-3.5 h-3.5" wet={hud.waterLevel > 0} />
              <div className="w-16 h-2 rounded-full bg-[#cce4f2] overflow-hidden">
                <div
                  style={{ width: `${waterPct}%` }}
                  className="h-full bg-[#4ea8de] transition-all"
                />
              </div>
              <span className="tabular-nums text-[11px]">{waterPct}%</span>
            </div>
          )}

          {/* Stage 8: Chainsaw Fuel Gauge */}
          {heldStack?.itemId === 'chainsaw' && (
            <div
              data-testid="chainsaw-fuel-bar"
              className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-[#fbf0df] border-2 border-[#c96636] text-[#6e2f12] text-xs font-extrabold shadow-sm"
            >
              <span>Fuel</span>
              <div className="w-16 h-2 rounded-full bg-[#e6d5b3] overflow-hidden">
                <div
                  style={{ width: `${hud.chainsawFuelPct}%` }}
                  className="h-full bg-[#e06224] transition-all"
                />
              </div>
              <span className="tabular-nums text-[11px]">{hud.chainsawFuelPct}%</span>
            </div>
          )}

          {/* Stage 8: Digging Ground Validity Hint */}
          {hud.digIndicator && !hud.driving && (
            <div
              data-testid="dig-indicator"
              className={`px-2.5 py-0.5 rounded-lg border-2 text-xs font-extrabold shadow-sm ${
                hud.digIndicator.canDig
                  ? 'bg-[#e3f5df] border-[#4c9142] text-[#25571e]'
                  : 'bg-[#fbe3de] border-[#c44d3b] text-[#7a2419]'
              }`}
            >
              {hud.digIndicator.canDig
                ? `Hold to deepen · Drag to dig · ${depthLabel(hud.digIndicator.depth)}`
                : hud.digIndicator.reason ?? 'Cannot dig here'}
            </div>
          )}

          {/* Quick Seed Selector when player owns multiple seed types */}
          {!hud.buildPlacement && holdingSeed && ownedSeedTypes.length > 1 && (
            <div className="pointer-events-auto storybook-panel flex items-center gap-1 px-2 py-0.5 rounded-lg">
              {ownedSeedTypes.map(({ cropId }) => (
                <button
                  key={cropId}
                  type="button"
                  tabIndex={-1}
                  data-ui-interactive="true"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectSeedCrop(cropId);
                  }}
                  className={`px-1.5 py-0.5 rounded text-[11px] font-extrabold transition-colors cursor-pointer ${
                    hud.selectedSeedId === cropId
                      ? 'bg-[#c96636] text-[#fffaf0]'
                      : 'text-[#5c3d24] hover:bg-[#efe0c0]'
                  }`}
                >
                  {CROPS[cropId].name}
                </button>
              ))}
            </div>
          )}
        </div>

        {editTools && (
          <div role="toolbar" aria-label="Build tools" data-testid="active-build-tools" data-ui-interactive="true"
            className="storybook-panel pointer-events-auto flex items-center justify-center flex-wrap gap-1 p-1 rounded-2xl w-max max-w-[96vw]">
            {(['select','move','rotate','demolish'] as const).map(tool=>{
              const active=moving ? tool==='move' : hud.buildToolMode===tool;
              return <button type="button" key={tool} aria-pressed={active}
                onClick={e=>{e.currentTarget.blur();onEditTool(tool);}}
                className={'rounded-xl h-9 px-2.5 text-xs font-extrabold capitalize cursor-pointer '+(active
                  ? tool==='demolish' ? 'bg-[#b34331] text-white' : 'bg-[#b95b2c] text-white'
                  : 'text-[#51311d] hover:bg-[#edd8b3]')}>{tool}</button>;
            })}
            <button type="button" aria-label="Exit build tools" title="Cancel (Esc)"
              onClick={hud.placement?.isMoving ? onCancelStructurePlacement : onCancelBuildMode}
              className="rounded-xl p-2 cursor-pointer text-[#51311d] hover:bg-[#edd8b3]"><X size={17}/></button>
          </div>
        )}

        {/* 9-Slot Cream-Paper Hotbar */}
        <div
          role="toolbar"
          aria-label="Inventory Hotbar"
          className="pointer-events-auto storybook-panel flex items-center gap-1 p-1 rounded-2xl"
        >
          {hud.slots.slice(0, 9).map((slot, idx) => {
            const active = idx === hud.selectedSlot;
            const def = slot ? ITEMS[slot.itemId] : null;
            const isWaterCanSlot = slot?.itemId === 'watering_can';

            return (
              <button
                key={idx}
                type="button"
                tabIndex={-1}
                data-ui-interactive="true"
                data-testid={`hotbar-slot-${idx}`}
                aria-label={def && slot ? `Slot ${idx + 1}: ${def.name} x${slot.count}` : `Slot ${idx + 1}: Empty`}
                aria-pressed={active}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSelectSlot(idx);
                }}
                className={`relative w-[min(41px,9vw)] aspect-square rounded-xl border-2 flex items-center justify-center transition-transform cursor-pointer ${
                  active
                    ? 'border-[#c96636] bg-[#f7e2b5] -translate-y-0.5 shadow-[inset_0_0_0_1px_rgba(201,102,54,0.3)]'
                    : 'border-[#c5a173] bg-[#f3e6cb] hover:bg-[#ebd8b2]'
                }`}
              >
                <span className="absolute top-0.5 left-1 text-[9.5px] font-extrabold text-[#8a613b] leading-none tabular-nums">
                  {idx + 1}
                </span>
                {slot && <ItemIcon key={slot.itemId+slot.count} kind={slot.itemId} className="pack-collected w-[60%] h-[60%] mt-0.5" />}
                {slot && slot.count > 1 && (
                  <span className="absolute bottom-0.5 right-1 px-1 rounded bg-[#6b482e] text-[#fffaf0] text-[9.5px] font-extrabold leading-tight tabular-nums">
                    {slot.count}
                  </span>
                )}
                {isWaterCanSlot && (
                  <span className="absolute bottom-1 left-1.5 right-1.5 h-1 rounded-full bg-[#cce4f2] overflow-hidden">
                    <span
                      style={{ width: `${waterPct}%` }}
                      className="block h-full bg-[#4ea8de]"
                    />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      )}
    </div>
  );
};
