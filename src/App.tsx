import {Atlas,Navigator,MapOptions} from './components/Atlas'
import { useCallback, useEffect, useRef, useState } from 'react';
import { CONFIG, type BuildToolMode, type CropId, type HudSnapshot, type ItemId } from './game/config';
import type { AnimalId, StructureTypeId } from './game/animalLogic';
import type { ContainerKind } from './game/inventory';
import type { AttachmentId, VehicleId } from './game/vehiclePhysics';
import { RanchGame } from './game/game';
import type { LandPlotId } from './game/landManager';
import {
  DEFAULT_SETTINGS,
  type CameraViewMode,
  type GameSettings,
  type ModelQuality,
  type QualityPreset,
} from './game/settings';
import { GameHud } from './components/GameHud';
import { GameModals } from './components/GameModals';
import { BuildMenu } from './components/BuildMenu';
import { BuildingInfoPanel } from './components/BuildingInfoPanel';
import { LandMapModal } from './components/LandMapModal';
import { ModelViewerModal } from './components/ModelViewerModal';
import { SettingsModal } from './components/SettingsModal';
import { TitleAndPauseOverlay } from './components/TitleAndPauseOverlay';

const INITIAL_HUD: HudSnapshot = {
  mode: 'title',
  activeModal: null,
  farmJobs: [],
  coins: CONFIG.economy.startingCoins,
  coinDelta: 0,
  coinDeltaSeq: 0,
  day: CONFIG.dayNight.startDay,
  timeText: '08:30 AM',
  isNight: false,
  isRaining: false,
  dayFraction: CONFIG.dayNight.startMinutes / 1440,
  level: 1,
  xp: 0,
  xpForNextLevel: 100,
  xpProgress: 0,
  unlockedCrops: ['wheat'],
  waterLevel: CONFIG.farming.maxWaterCan,
  maxWaterLevel: CONFIG.farming.maxWaterCan,
  slots: Array.from({ length: CONFIG.economy.totalInventorySlots }, () => null),
  chestSlots: Array.from({ length: CONFIG.economy.chestSlots }, () => null),
  shippingSlots: Array.from({ length: CONFIG.economy.shippingSlots }, () => null),
  selectedSlot: 0,
  selectedSeedId: 'wheat',
  pointerLocked: false,
  muted: false,
  masterVolume: 0.75,
  showHelp: false,
  showDebug: false,
  consoleOpen: false,
  consoleLog: [],
  debug: {
    fps: 60,
    playerX: CONFIG.player.spawnX,
    playerY: 0,
    playerZ: CONFIG.player.spawnZ,
    playerSpeed: 0,
    cameraX: 0,
    cameraY: 18,
    cameraZ: 15,
    stickX: 0,
    stickY: 0,
    playableRadius: CONFIG.world.starterPlayableRadius,
    spawnedCount: 0,
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    shadowBounds: CONFIG.rendering.shadowBounds,
  },
  stickX: 0,
  stickY: 0,
  stickActive: false,
  holdFProgress: 0,
  activePrompt: null,
  plotHover: null,
  floatingTexts: [],
  toast: null,
  unlockBanner: null,
  dailySummary: null,
  tutorial: {
    stepIndex: 0,
    totalSteps: 8,
    text: 'Select the Hoe (key 1) and left-click a grass plot to plow it.',
    completed: false,
    dismissed: false,
  },
  landExpansionPrice: CONFIG.farming.landExpansionPrice,
  landExpanded: false,
  hasSavedGame: false,
  playerX: CONFIG.player.spawnX,
  playerZ: CONFIG.player.spawnZ,
  driving: null,
  nearbyVehiclePrompt: null,
  ownedVehicles: [],
  allVehiclesUnlocked: false,
  garageBuilt: false,
  trailerModalTitle: 'Vehicle Cargo',
  trailerSlots: [],
  animals: [],
  hoveredAnimal: null,
  placement: null,
  notifications: [],
  trackedAnimalArrow: null,
  shelterCounts: {},
  shelterCapacities: {},
  allAnimalsUnlocked: false,
  activeRenameAnimalId: null,
  activeRenameAnimalName: '',
  activeRenameAnimalIsDog: false,
  activeRenameAnimalStaying: false,
  buildMenuOpen: false,
  buildToolMode: 'none',
  sprintCharge: 1,
  sprintExhausted: false,
  buildGridMode: 'normal',
  buildWorkerTier: 1,
  buildPaintWallColor: CONFIG.building.wallSwatches[0].hex,
  buildPaintRoofColor: CONFIG.building.roofSwatches[0].hex,
  buildPlacement: null,
  activeConstructionSites: [],
  selectedBuildingInfo: null,
  availableMaterials: {},
  allBuildUnlocked: false,
  instantBuild: false,
  craftingStationKind: 'all',
  settings: DEFAULT_SETTINGS,
  gateOpen: false,
  npcLabels: [],
  activeQualityPreset: 'medium',
  cameraMode: 'overhead',
  cameraViewLabel: null,
  lanternOn: false,
  nightPhaseLabel: 'Morning',
  moonPhaseName: 'Waxing Gibbous',
  currentLandPlot: null,
  landPlots: [],
  treeHealthBar: null,
  digIndicator: null,
  chainsawFuelPct: 100,
  isTouchDevice: false,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<RanchGame | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';

    const game = new RanchGame(
      mountEl,
      (snapshot) => {
        setHud(snapshot);
      },
      autostart
    );
    gameRef.current = game;

    return () => {
      game.dispose();
      gameRef.current = null;
    };
  }, []);

  // Bind Enter / Space on Title screen for instant start handshake (unless Settings is open)
  useEffect(() => {
    const onTitleKey = (e: KeyboardEvent) => {
      if(document.querySelector('[data-start]:disabled') || e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement) return;
      if (hud.mode !== 'title' || hud.activeModal !== null) return;
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        gameRef.current?.startGame();
      }
    };
    window.addEventListener('keydown', onTitleKey);
    return () => window.removeEventListener('keydown', onTitleKey);
  }, [hud.mode, hud.activeModal]);

  const handleStart = useCallback(() => {
    gameRef.current?.startGame();
  }, []);

  const handleResume = useCallback(() => {
    gameRef.current?.resumeGame();
  }, []);

  const handleSaveGame = useCallback(() => {
    gameRef.current?.saveGame(false);
  }, []);

  const handleLoadGame = useCallback(() => {
    gameRef.current?.loadGame();
  }, []);

  const handleRestart = useCallback(() => {
    gameRef.current?.restartRanch();
  }, []);

  const handleReturnTitle = useCallback(() => {
    gameRef.current?.returnToTitle();
  }, []);

  const handlePause = useCallback(() => {
    gameRef.current?.pauseGame();
  }, []);

  const handleVolumeChange = useCallback((vol: number) => {
    gameRef.current?.setMasterVolume(vol);
  }, []);

  const handleSelectSlot = useCallback((idx: number) => {
    gameRef.current?.selectHotbarSlot(idx);
  }, []);

  const handleSelectSeedCrop = useCallback((cropId: CropId) => {
    gameRef.current?.selectSeedCrop(cropId);
  }, []);

  const handleToggleInventory = useCallback(() => {
    gameRef.current?.toggleInventory();
  }, []);

  const handleToggleRanchBook = useCallback(() => {
    gameRef.current?.toggleRanchBook();
  }, []);

  const handleCloseModal = useCallback(() => {
    gameRef.current?.closeModal();
  }, []);

  const handleMoveSlot = useCallback(
    (fromKind: ContainerKind, fromIdx: number, toKind: ContainerKind, toIdx: number) => {
      gameRef.current?.moveInventorySlot(fromKind, fromIdx, toKind, toIdx);
    },
    []
  );

  const handleQuickTransfer = useCallback(
    (fromKind: ContainerKind, fromIdx: number, toKind: ContainerKind) => {
      gameRef.current?.quickTransferSlot(fromKind, fromIdx, toKind);
    },
    []
  );

  const handleBuySeed = useCallback((cropId: CropId, quantity: number) => {
    gameRef.current?.buySeed(cropId, quantity);
  }, []);

  const handleConfirmLandBuy = useCallback(() => {
    gameRef.current?.confirmLandExpansionPurchase();
  }, []);

  const handleBuyVehicle = useCallback((vehicleId: VehicleId) => {
    gameRef.current?.buyVehicle(vehicleId);
  }, []);

  const handleSellVehicle = useCallback((instanceId: string) => {
    gameRef.current?.sellVehicle(instanceId);
  }, []);

  const handleBuyAttachment = useCallback((attachmentId: AttachmentId) => {
    gameRef.current?.buyAttachment(attachmentId);
  }, []);

  const handleBuyJerryCan = useCallback(() => {
    gameRef.current?.buyJerryCan();
  }, []);

  const handleBuildGarage = useCallback(() => {
    gameRef.current?.buildGarage();
  }, []);

  // Stage 5: Farm Animals & Structures callbacks
  const handleBuyAnimal = useCallback((species: AnimalId,variant?:number) => {
    gameRef.current?.buyAnimal(species,variant);
  }, []);

  const handleSellAnimal = useCallback((instanceId: string) => {
    gameRef.current?.sellAnimal(instanceId);
  }, []);

  const handleStartStructurePlacement = useCallback((type: StructureTypeId) => {
    gameRef.current?.startStructurePlacement(type);
  }, []);

  const handleCancelStructurePlacement = useCallback(() => {
    gameRef.current?.cancelStructurePlacement();
  }, []);

  const handleBuyAnimalSupply = useCallback((itemId: ItemId, qty = 1) => {
    gameRef.current?.buyAnimalSupply(itemId, qty);
  }, []);

  const handleOpenRenameAnimal = useCallback((instanceId: string) => {
    gameRef.current?.openRenameAnimal(instanceId);
  }, []);

  const handleRenameAnimal = useCallback((instanceId: string, newName: string) => {
    gameRef.current?.renameAnimal(instanceId, newName);
  }, []);

  const handleToggleDogStay = useCallback((instanceId: string) => {
    gameRef.current?.toggleDogStay(instanceId);
  }, []);

  const handleTrackAnimal = useCallback((instanceId: string) => {
    gameRef.current?.trackAnimal(instanceId);
  }, []);

  const handleDismissTutorial = useCallback(() => {
    gameRef.current?.dismissTutorial();
  }, []);

  const handleToggleHelp = useCallback(() => {
    gameRef.current?.toggleHelp();
  }, []);

  const handleToggleMute = useCallback(() => {
    gameRef.current?.toggleMute();
  }, []);

  const handleExecuteCommand = useCallback((cmd: string) => {
    gameRef.current?.executeDevCommand(cmd);
  }, []);

  const handleCloseConsole = useCallback(() => {
    gameRef.current?.closeConsole();
  }, []);

  // Stage 6: Build Menu, Construction, Crafting & Building Inspector callbacks
  const handleToggleBuildMenu = useCallback(() => {
    gameRef.current?.toggleBuildMenu();
  }, []);

  const handleCloseBuildMenu = useCallback(() => {
    gameRef.current?.closeBuildMenu();
  }, []);

  const handleSelectBuildBlueprint = useCallback((buildId: string) => {
    gameRef.current?.selectBuildBlueprint(buildId);
  }, []);

  const handleSetBuildToolMode = useCallback((mode: BuildToolMode) => {
    gameRef.current?.setBuildToolMode(mode);
  }, []);

  const handleSetBuildWorkerTier = useCallback((tier: number) => {
    gameRef.current?.setBuildWorkerTier(tier);
  }, []);

  const handleSetBuildPaintColors = useCallback((wallHex: number, roofHex: number) => {
    gameRef.current?.setBuildPaintColors(wallHex, roofHex);
  }, []);

  const handleCycleBuildGridMode = useCallback(() => {
    gameRef.current?.cycleBuildGridMode();
  }, []);

  const handleCancelBuildMode = useCallback(() => {
    gameRef.current?.cancelBuildMode();
  }, []);

  const handleSkipConstructionSite = useCallback((instanceId: string) => {
    gameRef.current?.skipConstructionSite(instanceId);
  }, []);

  const handleCloseBuildingInfo = useCallback(() => {
    gameRef.current?.closeBuildingInfo();
  }, []);

  const handleUpgradeSelectedBuilding = useCallback(() => {
    gameRef.current?.upgradeSelectedBuilding();
  }, []);

  const handlePaintSelectedBuilding = useCallback((wallHex: number, roofHex: number) => {
    gameRef.current?.paintSelectedBuilding(wallHex, roofHex);
  }, []);

  const handleMoveSelectedBuilding = useCallback(() => {
    gameRef.current?.moveSelectedBuilding();
  }, []);

  const handleRotateSelectedBuilding = useCallback(() => {
    gameRef.current?.rotateSelectedBuilding();
  }, []);

  const handleDemolishSelectedBuilding = useCallback(() => {
    gameRef.current?.demolishSelectedBuilding();
  }, []);

  const handleBuyBuildingSupply = useCallback((itemId: ItemId, qty = 1) => {
    gameRef.current?.buyBuildingSupply(itemId, qty);
  }, []);

  const handleCraftRecipe = useCallback((recipeId: string) => {
    gameRef.current?.craftRecipe(recipeId);
  }, []);

  const handleCraftMissing = useCallback((buildId: string) => {
    gameRef.current?.craftMissingForBlueprint(buildId);
  }, []);

  // Stage 7: Settings callbacks
  const handleOpenSettings = useCallback(() => {
    gameRef.current?.openSettings();
  }, []);

  const handleUpdateSettings = useCallback((next: GameSettings) => {
    gameRef.current?.updateSettings(next);
  }, []);

  const handleApplyQualityPreset = useCallback((preset: QualityPreset) => {
    gameRef.current?.applyGraphicsPreset(preset);
  }, []);

  const handleResetSettings = useCallback(() => {
    gameRef.current?.resetSettings();
  }, []);

  // Stage 8: Camera, Lantern, Land Plots & 3D Model Viewer callbacks
  const handleSetCameraMode = useCallback((mode: CameraViewMode) => {
    gameRef.current?.setCameraMode(mode);
  }, []);

  const handleCycleCameraMode = useCallback((dir: 1 | -1) => {
    gameRef.current?.cycleCameraMode(dir);
  }, []);

  const handleToggleLantern = useCallback(() => {
    gameRef.current?.toggleLantern();
  }, []);

  const handleToggleLandMap = useCallback(() => {
    gameRef.current?.toggleLandMap();
  }, []);

  const handleToggleModelViewer = useCallback(() => {
    gameRef.current?.toggleModelViewer();
  }, []);

  const handleChangeModelQuality = useCallback((q: ModelQuality) => {
    gameRef.current?.setModelQuality(q);
  }, []);

  const handleBuyLandPlot = useCallback((plotId: LandPlotId) => {
    gameRef.current?.buyLandPlot(plotId);
  }, []);

  const handleUpgradeLandPlot = useCallback((plotId: LandPlotId) => {
    gameRef.current?.upgradeLandPlot(plotId);
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden">
      {/* Isolated WebGL canvas mount — React HUD state updates never tear down or reset the 3D scene */}
      <div ref={canvasMountRef} className="fixed inset-0 z-0 w-full h-full" />

      {/* Toggleable Storybook Paper Grain & Soft Vignette Overlays (zero backdrop-filter) */}
      {hud.settings.graphics.paperGrain && (
        <div
          aria-hidden="true"
          data-testid="storybook-paper-grain"
          className="fixed inset-0 z-10 pointer-events-none storybook-paper-grain"
        />
      )}
      {hud.settings.graphics.vignette && (
        <div
          aria-hidden="true"
          data-testid="storybook-vignette"
          className="fixed inset-0 z-10 pointer-events-none storybook-vignette"
        />
      )}

      <GameHud
        hud={hud}
        onSelectSlot={handleSelectSlot}
        onSelectSeedCrop={handleSelectSeedCrop}
        onToggleInventory={handleToggleInventory}
        onToggleRanchBook={handleToggleRanchBook}
        onEditTool={handleSetBuildToolMode}
        onFeedBirds={()=>gameRef.current?.feedBirds()}
        onToggleBuildMenu={handleToggleBuildMenu}
        onToggleLandMap={handleToggleLandMap}
        onToggleModelViewer={handleToggleModelViewer}
        onSetCameraMode={handleSetCameraMode}
        onCycleCameraMode={handleCycleCameraMode}
        onToggleLantern={handleToggleLantern}
        onCancelStructurePlacement={handleCancelStructurePlacement}
        onCancelBuildMode={handleCancelBuildMode}
        onApplyScale={()=>gameRef.current?.applyPathScale()}
        onRoadFinish={value=>gameRef.current?.setRoadFinish(value)}
        onResizePath={(axis, step) => gameRef.current?.resizeBuildPath(axis,step)}
        onCycleBuildGridMode={handleCycleBuildGridMode}
        onSkipConstructionSite={handleSkipConstructionSite}
        onDismissTutorial={handleDismissTutorial}
        onToggleHelp={handleToggleHelp}
        onToggleMute={handleToggleMute}
        onOpenSettings={handleOpenSettings}
        onPause={handlePause}
        onExecuteCommand={handleExecuteCommand}
        onCloseConsole={handleCloseConsole}
      />

      {hud.mode === 'playing' && hud.buildMenuOpen && hud.activeModal === null && (
        <BuildMenu
          hud={hud}
          onClose={handleCloseBuildMenu}
          onSelectBlueprint={handleSelectBuildBlueprint}
          onSetToolMode={handleSetBuildToolMode}
          onSetWorkerTier={handleSetBuildWorkerTier}
          onSetPaintColors={handleSetBuildPaintColors}
          onCycleGridMode={handleCycleBuildGridMode}
          onCraftMissing={handleCraftMissing}
        />
      )}

      {hud.mode === 'playing' && hud.activeModal === null && hud.selectedBuildingInfo && (
        <BuildingInfoPanel
          info={hud.selectedBuildingInfo}
          coins={hud.coins}
          onClose={handleCloseBuildingInfo}
          onSkip={handleSkipConstructionSite}
          onUpgrade={handleUpgradeSelectedBuilding}
          onPaint={handlePaintSelectedBuilding}
          onScale={()=>gameRef.current?.moveSelectedBuilding(true)}
          onMove={handleMoveSelectedBuilding}
          onRotate={handleRotateSelectedBuilding}
          onDemolish={handleDemolishSelectedBuilding}
        />
      )}

      <GameModals
        onHireFarmHand={id => gameRef.current?.hireFarmHand(id)}
        hud={hud}
        onClose={handleCloseModal}
        onMoveSlot={handleMoveSlot}
        onQuickTransfer={handleQuickTransfer}
        onSelectSeedCrop={handleSelectSeedCrop}
        onBuySeed={handleBuySeed}
        onConfirmLandBuy={handleConfirmLandBuy}
        onBuyVehicle={handleBuyVehicle}
        onSellVehicle={handleSellVehicle}
        onBuyAttachment={handleBuyAttachment}
        onBuyJerryCan={handleBuyJerryCan}
        onBuildGarage={handleBuildGarage}
        onBuyAnimal={handleBuyAnimal}
        onSellAnimal={handleSellAnimal}
        onStartStructurePlacement={handleStartStructurePlacement}
        onBuyAnimalSupply={handleBuyAnimalSupply}
        onOpenRenameAnimal={handleOpenRenameAnimal}
        onRenameAnimal={handleRenameAnimal}
        onToggleDogStay={handleToggleDogStay}
        onTrackAnimal={handleTrackAnimal}
        onBuyBuildingSupply={handleBuyBuildingSupply}
        onCraftRecipe={handleCraftRecipe}
      />

      {hud.mode==='playing'&&!hud.activeModal&&gameRef.current&&<Navigator game={gameRef.current}/>}
      {hud.activeModal === 'land_map' && gameRef.current && (<Atlas game={gameRef.current}>
        <LandMapModal
          open={true}
          plots={hud.landPlots}
          currentPlotId={hud.currentLandPlot?.id ?? null}
          playerX={hud.playerX}
          playerZ={hud.playerZ}
          coins={hud.coins}
          level={hud.level}
          onClose={handleCloseModal}
          onBuyPlot={handleBuyLandPlot}
          onUpgradePlot={handleUpgradeLandPlot}
        /></Atlas>
      )}

      {hud.activeModal === 'model_viewer' && (
        <ModelViewerModal
          open={true}
          modelQuality={hud.settings.graphics.modelQuality}
          onChangeModelQuality={handleChangeModelQuality}
          onClose={handleCloseModal}
        />
      )}

      {hud.activeModal === 'settings' && (
        <SettingsModal
          atlas={gameRef.current&&<MapOptions game={gameRef.current}/>}
          settings={hud.settings}
          onUpdate={handleUpdateSettings}
          onApplyPreset={handleApplyQualityPreset}
          onResetAll={handleResetSettings}
          onClose={handleCloseModal}
        />
      )}

      <TitleAndPauseOverlay
        hud={hud}
        onStart={handleStart}
        onResume={handleResume}
        onOpenSettings={handleOpenSettings}
        onSaveGame={handleSaveGame}
        onLoadGame={handleLoadGame}
        onRestart={handleRestart}
        onReturnTitle={handleReturnTitle}
        onVolumeChange={handleVolumeChange}
      />
    </main>
  );
}
