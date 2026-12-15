/**
 * Persistent Game Settings, Keybindings, Quality Presets & Conflict Checking (Stage 7).
 * All defaults match the Stage 7 specification:
 * - Mouse drag joystick: OFF by default
 * - Pointer lock: OFF by default (free cursor)
 * - Click and hold to walk: ON by default
 */

export type QualityLevel = 'low' | 'medium' | 'high';
export type QualityPreset = QualityLevel;
export type ShadowQuality = QualityLevel;
export type ModelQuality = QualityLevel;
export type AmbientLifeLevel = 'off' | 'low' | 'normal';
export type NightDarknessLevel = 'soft' | 'normal' | 'dark';
export type CameraViewMode = 'overhead' | 'third_person' | 'first_person';
export type LanguageCode = 'en' | 'es' | 'fr' | 'de' | 'ja';

export type KeybindAction =
  | 'moveForward'
  | 'moveBack'
  | 'moveLeft'
  | 'moveRight'
  | 'run'
  | 'interact'
  | 'vehicle'
  | 'drop'
  | 'buildMenu'
  | 'inventory'
  | 'ranchBook'
  | 'landMap'
  | 'cameraRotLeft'
  | 'cameraRotRight'
  | 'cameraCycle'
  | 'cameraCycleBack'
  | 'modelViewer'
  | 'horn'
  | 'headlights'
  | 'attach'
  | 'raiseLower'
  | 'debug';

export interface KeybindMeta {
  action: KeybindAction;
  label: string;
  group: 'Movement' | 'Camera' | 'Actions' | 'Menus' | 'Vehicles';
  defaultCode: string;
}

export const KEYBIND_LIST: readonly KeybindMeta[] = [
  { action: 'moveForward', label: 'Move Forward / Drive', group: 'Movement', defaultCode: 'KeyW' },
  { action: 'moveBack', label: 'Move Back / Reverse', group: 'Movement', defaultCode: 'KeyS' },
  { action: 'moveLeft', label: 'Move Left / Steer Left', group: 'Movement', defaultCode: 'KeyA' },
  { action: 'moveRight', label: 'Move Right / Steer Right', group: 'Movement', defaultCode: 'KeyD' },
  { action: 'run', label: 'Sprint / Boost', group: 'Movement', defaultCode: 'ShiftLeft' },
  { action: 'cameraRotLeft', label: 'Rotate Camera Left', group: 'Camera', defaultCode: 'KeyZ' },
  { action: 'cameraRotRight', label: 'Rotate Camera Right', group: 'Camera', defaultCode: 'KeyC' },
  { action: 'cameraCycle', label: 'Next Camera View', group: 'Camera', defaultCode: 'F4' },
  { action: 'cameraCycleBack', label: 'Previous Camera View', group: 'Camera', defaultCode: 'F5' },
  { action: 'interact', label: 'Interact / Gate / Pet', group: 'Actions', defaultCode: 'KeyE' },
  { action: 'drop', label: 'Drop Held Item', group: 'Actions', defaultCode: 'KeyX' },
  { action: 'buildMenu', label: 'Build Menu', group: 'Menus', defaultCode: 'KeyB' },
  { action: 'landMap', label: 'Land Map', group: 'Menus', defaultCode: 'KeyM' },
  { action: 'inventory', label: 'Inventory Backpack', group: 'Menus', defaultCode: 'KeyI' },
  { action: 'ranchBook', label: 'Ranch Book', group: 'Menus', defaultCode: 'KeyK' },
  { action: 'modelViewer', label: 'Model Viewer Studio', group: 'Menus', defaultCode: 'F6' },
  { action: 'debug', label: 'Debug Overlay', group: 'Menus', defaultCode: 'F3' },
  { action: 'vehicle', label: 'Tap flashlight / Hold to board or exit', group: 'Vehicles', defaultCode: 'KeyF' },
  { action: 'horn', label: 'Vehicle Horn', group: 'Vehicles', defaultCode: 'KeyQ' },
  { action: 'headlights', label: 'Lantern / Vehicle Headlights', group: 'Vehicles', defaultCode: 'KeyL' },
  { action: 'attach', label: 'Hitch / Detach Tool', group: 'Vehicles', defaultCode: 'KeyG' },
  { action: 'raiseLower', label: 'Raise / Lower / Rotate', group: 'Vehicles', defaultCode: 'KeyR' },
] as const;

export type KeybindMap = Record<KeybindAction, string>;

export interface CameraSettings {
  mode: CameraViewMode;
  rotationSpeed: number; // 0.4 .. 2.2
  zoomSpeed: number; // 0.4 .. 2.2
  fov: number; // 50 .. 90
  invertY: boolean;
  headBob: boolean;
  pointerLockFirstPerson: boolean;
}

export interface ControlSettings {
  mouseDragJoystick: boolean;
  pointerLock: boolean;
  clickAndHoldMove: boolean;
  joystickSensitivity: number; // 0.3 .. 2.0
  joystickDeadzone: number; // 2 .. 20 px
  joystickSmoothing: number; // 6 .. 30
  invertCameraZoom: boolean;
  cameraFollowSmoothness: number; // 3 .. 14
  keybinds: KeybindMap;
}

export interface GraphicsSettings {
  qualityPreset: QualityLevel;
  outlineStrength: number; // 0 .. 1
  paperGrain: boolean;
  vignette: boolean;
  shadowQuality: QualityLevel;
  drawDistance: number; // 110 .. 280
  grassDensity: number; // 0.2 .. 1.0
  treeSway: boolean;
  particles: boolean;
  ambientLife: AmbientLifeLevel;
  nightDarkness: NightDarknessLevel;
  modelQuality: QualityLevel;
}

export interface AudioSettings {
  masterVolume: number; // 0 .. 1
  musicVolume: number; // 0 .. 1
  effectsVolume: number; // 0 .. 1
  ambientVolume: number; // 0 .. 1
  muted: boolean;
}

export interface GameplaySettings {
  tutorialHints: boolean;
  autoPickup: boolean;
  damageNumbers: boolean;
  language: 'en' | 'es' | 'fr' | 'de' | 'ja';
}

export interface GameSettings {
  version: number;
  autoDetectedPreset: boolean;
  camera: CameraSettings;
  controls: ControlSettings;
  graphics: GraphicsSettings;
  audio: AudioSettings;
  gameplay: GameplaySettings;
}

export const SETTINGS_STORAGE_KEY = 'sunmeadow_ranch_settings_v8';
export const CAMERA_MODE_STORAGE_KEY = 'sunmeadow_ranch_camera_mode_v8';
const LEGACY_SETTINGS_KEY = 'sunmeadow_ranch_settings_v7';

export function createDefaultKeybinds(): KeybindMap {
  const out = {} as KeybindMap;
  for (const item of KEYBIND_LIST) {
    out[item.action] = item.defaultCode;
  }
  return out;
}

export const QUALITY_PRESET_VALUES: Record<
  QualityLevel,
  Omit<GraphicsSettings, 'qualityPreset'>
> = {
  low: {
    outlineStrength: 0.45,
    paperGrain: false,
    vignette: false,
    shadowQuality: 'low',
    drawDistance: 145,
    grassDensity: 0.35,
    treeSway: false,
    particles: false,
    ambientLife: 'off',
    nightDarkness: 'normal',
    modelQuality: 'low',
  },
  medium: {
    outlineStrength: 0.72,
    paperGrain: true,
    vignette: true,
    shadowQuality: 'medium',
    drawDistance: 210,
    grassDensity: 0.7,
    treeSway: true,
    particles: true,
    ambientLife: 'low',
    nightDarkness: 'normal',
    modelQuality: 'medium',
  },
  high: {
    outlineStrength: 0.85,
    paperGrain: true,
    vignette: true,
    shadowQuality: 'high',
    drawDistance: 280,
    grassDensity: 1.0,
    treeSway: true,
    particles: true,
    ambientLife: 'normal',
    nightDarkness: 'normal',
    modelQuality: 'high',
  },
};

export function createDefaultSettings(): GameSettings {
  return {
    version: 8,
    autoDetectedPreset: false,
    camera: {
      mode: 'overhead',
      rotationSpeed: 1.0,
      zoomSpeed: 1.0,
      fov: 62,
      invertY: false,
      headBob: true,
      pointerLockFirstPerson: false,
    },
    controls: {
      mouseDragJoystick: false,
      pointerLock: false,
      clickAndHoldMove: true,
      joystickSensitivity: 0.95,
      joystickDeadzone: 6,
      joystickSmoothing: 18,
      invertCameraZoom: false,
      cameraFollowSmoothness: 7.5,
      keybinds: createDefaultKeybinds(),
    },
    graphics: {
      qualityPreset: 'medium',
      ...QUALITY_PRESET_VALUES.medium,
    },
    audio: {
      masterVolume: 0.75,
      musicVolume: 0.42,
      effectsVolume: 0.85,
      ambientVolume: 0.65,
      muted: false,
    },
    gameplay: {
      tutorialHints: true,
      autoPickup: true,
      damageNumbers: true,
      language: 'en',
    },
  };
}

export const DEFAULT_SETTINGS: GameSettings = createDefaultSettings();
export const DEFAULT_CONTROLS: ControlSettings = DEFAULT_SETTINGS.controls;

export function applyQualityPreset(
  settings: GameSettings,
  preset: QualityLevel
): GameSettings {
  return {
    ...settings,
    graphics: {
      ...QUALITY_PRESET_VALUES[preset],
      nightDarkness: settings.graphics.nightDarkness,
      qualityPreset: preset,
    },
  };
}

/** Auto-pick a quality preset based on measured FPS on first run. */
export function recommendQualityFromFps(avgFps: number): QualityLevel {
  if (avgFps >= 52) return 'high';
  if (avgFps >= 32) return 'medium';
  return 'low';
}

export function getShadowMapSizeForQuality(quality: QualityLevel): number {
  if (quality === 'high') return 2048;
  if (quality === 'medium') return 1024;
  return 512;
}

/**
 * Returns a map from KeybindAction -> array of conflicting actions sharing the same key code.
 */
export function findKeybindConflicts(
  keybinds: KeybindMap
): Partial<Record<KeybindAction, KeybindAction[]>> {
  const byCode = new Map<string, KeybindAction[]>();
  for (const item of KEYBIND_LIST) {
    const code = keybinds[item.action];
    if (!code) continue;
    const list = byCode.get(code) ?? [];
    list.push(item.action);
    byCode.set(code, list);
  }
  const conflicts: Partial<Record<KeybindAction, KeybindAction[]>> = {};
  for (const actions of byCode.values()) {
    if (actions.length > 1) {
      for (const a of actions) {
        conflicts[a] = actions.filter((other) => other !== a);
      }
    }
  }
  return conflicts;
}

/** Converts a browser KeyboardEvent.code (e.g. "KeyE", "ShiftLeft") into a clean friendly label. */
export function saveCameraMode(mode: CameraViewMode): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(CAMERA_MODE_STORAGE_KEY, mode);
    }
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function formatKeyCode(code: string): string {
  if (!code) return '—';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'Shift';
  if (code === 'ControlLeft' || code === 'ControlRight') return 'Ctrl';
  if (code === 'AltLeft' || code === 'AltRight') return 'Alt';
  if (code === 'Space') return 'Space';
  if (code === 'Backquote') return '`';
  if (code === 'ArrowUp') return '↑';
  if (code === 'ArrowDown') return '↓';
  if (code === 'ArrowLeft') return '←';
  if (code === 'ArrowRight') return '→';
  return code;
}

function clamp(v: number, min: number, max: number): number {
  return Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : min;
}

export function sanitizeSettings(raw: unknown): GameSettings {
  const def = createDefaultSettings();
  if (!raw || typeof raw !== 'object') return def;
  const p = raw as Partial<GameSettings>;
  const cam = (p.camera ?? {}) as Partial<CameraSettings>;
  const c = (p.controls ?? {}) as Partial<ControlSettings>;
  const g = (p.graphics ?? {}) as Partial<GraphicsSettings>;
  const a = (p.audio ?? {}) as Partial<AudioSettings>;
  const gp = (p.gameplay ?? {}) as Partial<GameplaySettings>;

  const keybinds = createDefaultKeybinds();
  if (c.keybinds && typeof c.keybinds === 'object') {
    for (const item of KEYBIND_LIST) {
      const candidate = (c.keybinds as Record<string, unknown>)[item.action];
      if (typeof candidate === 'string' && candidate.length > 0 && candidate.length <= 24) {
        keybinds[item.action] = candidate;
      }
    }
    // Migrate v7 drop=KeyZ to KeyX so Z/C camera rotation stays conflict-free
    if ((p.version ?? 7) < 8 && keybinds.drop === 'KeyZ') {
      keybinds.drop = 'KeyX';
    }
  }

  const preset: QualityLevel =
    g.qualityPreset === 'low' || g.qualityPreset === 'medium' || g.qualityPreset === 'high'
      ? g.qualityPreset
      : def.graphics.qualityPreset;
  const shadowQuality: QualityLevel =
    g.shadowQuality === 'low' || g.shadowQuality === 'medium' || g.shadowQuality === 'high'
      ? g.shadowQuality
      : preset;
  const ambientLife: AmbientLifeLevel =
    g.ambientLife === 'off' || g.ambientLife === 'low' || g.ambientLife === 'normal'
      ? g.ambientLife
      : def.graphics.ambientLife;
  const nightDarkness: NightDarknessLevel =
    g.nightDarkness === 'soft' || g.nightDarkness === 'normal' || g.nightDarkness === 'dark'
      ? g.nightDarkness
      : def.graphics.nightDarkness;
  const modelQuality: QualityLevel =
    g.modelQuality === 'low' || g.modelQuality === 'medium' || g.modelQuality === 'high'
      ? g.modelQuality
      : preset;
  const cameraMode: CameraViewMode =
    cam.mode === 'overhead' || cam.mode === 'third_person' || cam.mode === 'first_person'
      ? cam.mode
      : def.camera.mode;

  const lang =
    gp.language === 'en' ||
    gp.language === 'es' ||
    gp.language === 'fr' ||
    gp.language === 'de' ||
    gp.language === 'ja'
      ? gp.language
      : 'en';

  return {
    version: 8,
    autoDetectedPreset: Boolean(p.autoDetectedPreset),
    camera: {
      mode: cameraMode,
      rotationSpeed: clamp(Number(cam.rotationSpeed ?? def.camera.rotationSpeed), 0.4, 2.2),
      zoomSpeed: clamp(Number(cam.zoomSpeed ?? def.camera.zoomSpeed), 0.4, 2.2),
      fov: clamp(Number(cam.fov ?? def.camera.fov), 50, 90),
      invertY: Boolean(cam.invertY ?? def.camera.invertY),
      headBob: typeof cam.headBob === 'boolean' ? cam.headBob : def.camera.headBob,
      pointerLockFirstPerson: Boolean(
        cam.pointerLockFirstPerson ?? def.camera.pointerLockFirstPerson
      ),
    },
    controls: {
      mouseDragJoystick: Boolean(c.mouseDragJoystick ?? def.controls.mouseDragJoystick),
      pointerLock: Boolean(c.pointerLock ?? def.controls.pointerLock),
      clickAndHoldMove:
        typeof c.clickAndHoldMove === 'boolean' ? c.clickAndHoldMove : def.controls.clickAndHoldMove,
      joystickSensitivity: clamp(
        Number(c.joystickSensitivity ?? def.controls.joystickSensitivity),
        0.3,
        2.0
      ),
      joystickDeadzone: clamp(Number(c.joystickDeadzone ?? def.controls.joystickDeadzone), 2, 20),
      joystickSmoothing: clamp(Number(c.joystickSmoothing ?? def.controls.joystickSmoothing), 6, 30),
      invertCameraZoom: Boolean(c.invertCameraZoom ?? def.controls.invertCameraZoom),
      cameraFollowSmoothness: clamp(
        Number(c.cameraFollowSmoothness ?? def.controls.cameraFollowSmoothness),
        3,
        14
      ),
      keybinds,
    },
    graphics: {
      qualityPreset: preset,
      outlineStrength: clamp(Number(g.outlineStrength ?? def.graphics.outlineStrength), 0, 1),
      paperGrain: typeof g.paperGrain === 'boolean' ? g.paperGrain : def.graphics.paperGrain,
      vignette: typeof g.vignette === 'boolean' ? g.vignette : def.graphics.vignette,
      shadowQuality,
      drawDistance: clamp(Number(g.drawDistance ?? def.graphics.drawDistance), 110, 280),
      grassDensity: clamp(Number(g.grassDensity ?? def.graphics.grassDensity), 0.2, 1.0),
      treeSway: typeof g.treeSway === 'boolean' ? g.treeSway : def.graphics.treeSway,
      particles: typeof g.particles === 'boolean' ? g.particles : def.graphics.particles,
      ambientLife,
      nightDarkness,
      modelQuality,
    },
    audio: {
      masterVolume: clamp(Number(a.masterVolume ?? def.audio.masterVolume), 0, 1),
      musicVolume: clamp(Number(a.musicVolume ?? def.audio.musicVolume), 0, 1),
      effectsVolume: clamp(Number(a.effectsVolume ?? def.audio.effectsVolume), 0, 1),
      ambientVolume: clamp(Number(a.ambientVolume ?? def.audio.ambientVolume), 0, 1),
      muted: Boolean(a.muted ?? def.audio.muted),
    },
    gameplay: {
      tutorialHints:
        typeof gp.tutorialHints === 'boolean' ? gp.tutorialHints : def.gameplay.tutorialHints,
      autoPickup: typeof gp.autoPickup === 'boolean' ? gp.autoPickup : def.gameplay.autoPickup,
      damageNumbers:
        typeof gp.damageNumbers === 'boolean' ? gp.damageNumbers : def.gameplay.damageNumbers,
      language: lang,
    },
  };
}

export function loadSettings(): GameSettings {
  try {
    if (typeof localStorage === 'undefined') return createDefaultSettings();
    const raw =
      localStorage.getItem(SETTINGS_STORAGE_KEY) ?? localStorage.getItem(LEGACY_SETTINGS_KEY);
    const parsed = raw ? sanitizeSettings(JSON.parse(raw)) : createDefaultSettings();
    const savedCamMode = localStorage.getItem(CAMERA_MODE_STORAGE_KEY);
    if (
      savedCamMode === 'overhead' ||
      savedCamMode === 'third_person' ||
      savedCamMode === 'first_person'
    ) {
      parsed.camera.mode = savedCamMode;
    }
    return parsed;
  } catch {
    return createDefaultSettings();
  }
}

export function saveSettings(settings: GameSettings): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    localStorage.setItem(CAMERA_MODE_STORAGE_KEY, settings.camera.mode);
    return true;
  } catch {
    return false;
  }
}
