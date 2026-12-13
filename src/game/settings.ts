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
  | 'horn'
  | 'headlights'
  | 'attach'
  | 'raiseLower'
  | 'debug';

export interface KeybindMeta {
  action: KeybindAction;
  label: string;
  group: 'Movement' | 'Actions' | 'Menus' | 'Vehicles';
  defaultCode: string;
}

export const KEYBIND_LIST: readonly KeybindMeta[] = [
  { action: 'moveForward', label: 'Move Forward / Drive', group: 'Movement', defaultCode: 'KeyW' },
  { action: 'moveBack', label: 'Move Back / Reverse', group: 'Movement', defaultCode: 'KeyS' },
  { action: 'moveLeft', label: 'Move Left / Steer Left', group: 'Movement', defaultCode: 'KeyA' },
  { action: 'moveRight', label: 'Move Right / Steer Right', group: 'Movement', defaultCode: 'KeyD' },
  { action: 'run', label: 'Sprint / Boost', group: 'Movement', defaultCode: 'ShiftLeft' },
  { action: 'interact', label: 'Interact / Gate / Pet', group: 'Actions', defaultCode: 'KeyE' },
  { action: 'drop', label: 'Drop Held Item', group: 'Actions', defaultCode: 'KeyZ' },
  { action: 'buildMenu', label: 'Build Menu', group: 'Menus', defaultCode: 'KeyB' },
  { action: 'inventory', label: 'Inventory Backpack', group: 'Menus', defaultCode: 'KeyI' },
  { action: 'ranchBook', label: 'Ranch Book', group: 'Menus', defaultCode: 'KeyK' },
  { action: 'debug', label: 'Debug Overlay', group: 'Menus', defaultCode: 'F3' },
  { action: 'vehicle', label: 'Board / Hold Exit Vehicle', group: 'Vehicles', defaultCode: 'KeyF' },
  { action: 'horn', label: 'Vehicle Horn', group: 'Vehicles', defaultCode: 'KeyQ' },
  { action: 'headlights', label: 'Vehicle Headlights', group: 'Vehicles', defaultCode: 'KeyL' },
  { action: 'attach', label: 'Hitch / Detach Tool', group: 'Vehicles', defaultCode: 'KeyG' },
  { action: 'raiseLower', label: 'Raise / Lower / Rotate', group: 'Vehicles', defaultCode: 'KeyR' },
] as const;

export type KeybindMap = Record<KeybindAction, string>;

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
  controls: ControlSettings;
  graphics: GraphicsSettings;
  audio: AudioSettings;
  gameplay: GameplaySettings;
}

export const SETTINGS_STORAGE_KEY = 'sunmeadow_ranch_settings_v7';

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
  },
};

export function createDefaultSettings(): GameSettings {
  return {
    version: 7,
    autoDetectedPreset: false,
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
      qualityPreset: preset,
      ...QUALITY_PRESET_VALUES[preset],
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
  }

  const preset: QualityLevel =
    g.qualityPreset === 'low' || g.qualityPreset === 'medium' || g.qualityPreset === 'high'
      ? g.qualityPreset
      : def.graphics.qualityPreset;
  const shadowQuality: QualityLevel =
    g.shadowQuality === 'low' || g.shadowQuality === 'medium' || g.shadowQuality === 'high'
      ? g.shadowQuality
      : preset;

  const lang =
    gp.language === 'en' ||
    gp.language === 'es' ||
    gp.language === 'fr' ||
    gp.language === 'de' ||
    gp.language === 'ja'
      ? gp.language
      : 'en';

  return {
    version: 7,
    autoDetectedPreset: Boolean(p.autoDetectedPreset),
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
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return createDefaultSettings();
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return createDefaultSettings();
  }
}

export function saveSettings(settings: GameSettings): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}
