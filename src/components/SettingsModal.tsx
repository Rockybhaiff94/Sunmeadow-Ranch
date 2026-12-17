import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Gamepad2,
  Globe,
  RotateCcw,
  Sliders,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import {
  DEFAULT_CONTROLS,
  KEYBIND_LIST,
  findKeybindConflicts,
  formatKeyCode,
  type AmbientLifeLevel,
  type CameraViewMode,
  type GameSettings,
  type KeybindAction,
  type LanguageCode,
  type ModelQuality,
  type NightDarknessLevel,
  type QualityPreset,
  type ShadowQuality,
} from '../game/settings';

interface SettingsModalProps {
  atlas?:React.ReactNode;
  settings: GameSettings;
  onUpdate: (next: GameSettings) => void;
  onApplyPreset: (preset: QualityPreset) => void;
  onResetAll: () => void;
  onClose: () => void;
}

type SettingsTab = 'camera' | 'controls' | 'graphics' | 'audio' | 'gameplay';

const LANGUAGES: { code: LanguageCode; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
  { code: 'ja', label: '日本語' },
];

const ToggleRow: React.FC<{
  label: string;
  description: string;
  checked: boolean;
  testId?: string;
  onChange: (val: boolean) => void;
}> = ({ label, description, checked, testId, onChange }) => (
  <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-[#f3e6cb] border border-[#c8a577]">
    <div className="min-w-0">
      <div className="text-sm font-extrabold text-[#452d1b] leading-snug">{label}</div>
      <div className="text-xs font-semibold text-[#78573b] leading-snug">{description}</div>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      data-testid={testId}
      onClick={() => onChange(!checked)}
      className={`relative w-12 h-7 rounded-full border-2 transition-colors shrink-0 cursor-pointer ${
        checked
          ? 'bg-[#63a355] border-[#3d7033]'
          : 'bg-[#d9c49f] border-[#96734e]'
      }`}
    >
      <span
        className={`block w-5 h-5 rounded-full bg-[#fffaf0] border border-[#6b482e] shadow-sm transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0.5'
        }`}
      />
    </button>
  </div>
);

const SliderRow: React.FC<{
  label: string;
  valueText: string;
  min: number;
  max: number;
  step: number;
  value: number;
  testId?: string;
  onChange: (val: number) => void;
}> = ({ label, valueText, min, max, step, value, testId, onChange }) => (
  <div className="px-3.5 py-2.5 rounded-2xl bg-[#f3e6cb] border border-[#c8a577]">
    <div className="flex items-center justify-between text-xs font-extrabold text-[#452d1b] mb-1.5">
      <span>{label}</span>
      <span className="tabular-nums px-2 py-0.5 rounded-lg bg-[#e8d5b0] text-[#5e3d21]">
        {valueText}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      aria-label={label}
      data-testid={testId}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full accent-[#b8672b] cursor-pointer"
    />
  </div>
);

export const SettingsModal: React.FC<SettingsModalProps> = ({
  atlas,
  settings,
  onUpdate,
  onApplyPreset,
  onResetAll,
  onClose,
}) => {
  const [tab, setTab] = useState<SettingsTab>('controls');
  const [rebindingAction, setRebindingAction] = useState<KeybindAction | null>(null);

  const conflicts = useMemo(
    () => findKeybindConflicts(settings.controls.keybinds),
    [settings.controls.keybinds]
  );

  // Capture a single key press while rebinding and tell InputManager to ignore gameplay keys
  useEffect(() => {
    if (!rebindingAction) {
      delete document.body.dataset.rebinding;
      return;
    }
    document.body.dataset.rebinding = 'true';

    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setRebindingAction(null);
        return;
      }
      onUpdate({
        ...settings,
        controls: {
          ...settings.controls,
          keybinds: {
            ...settings.controls.keybinds,
            [rebindingAction]: e.code,
          },
        },
      });
      setRebindingAction(null);
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      delete document.body.dataset.rebinding;
    };
  }, [rebindingAction, settings, onUpdate]);

  const setControl = <K extends keyof GameSettings['controls']>(
    key: K,
    val: GameSettings['controls'][K]
  ) => {
    onUpdate({
      ...settings,
      controls: { ...settings.controls, [key]: val },
    });
  };

  const setGraphic = <K extends keyof GameSettings['graphics']>(
    key: K,
    val: GameSettings['graphics'][K]
  ) => {
    onUpdate({
      ...settings,
      graphics: { ...settings.graphics, [key]: val },
    });
  };

  const setAudio = <K extends keyof GameSettings['audio']>(
    key: K,
    val: GameSettings['audio'][K]
  ) => {
    onUpdate({
      ...settings,
      audio: { ...settings.audio, [key]: val },
    });
  };

  const setCamera = <K extends keyof GameSettings['camera']>(
    key: K,
    val: GameSettings['camera'][K]
  ) => {
    onUpdate({
      ...settings,
      camera: { ...settings.camera, [key]: val },
    });
  };

  const setGameplay = <K extends keyof GameSettings['gameplay']>(
    key: K,
    val: GameSettings['gameplay'][K]
  ) => {
    onUpdate({
      ...settings,
      gameplay: { ...settings.gameplay, [key]: val },
    });
  };

  const tabs: { id: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'camera', label: 'Camera', icon: Camera },
    { id: 'controls', label: 'Controls', icon: Gamepad2 },
    { id: 'graphics', label: 'Graphics', icon: Sparkles },
    { id: 'audio', label: 'Audio', icon: Volume2 },
    { id: 'gameplay', label: 'Gameplay', icon: Sliders },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ranch Settings"
      data-testid="settings-modal"
      data-ui-interactive="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2c1c0f]/55 p-4 select-none"
    >
      <div className="storybook-panel w-full max-w-[740px] max-h-[88vh] rounded-3xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 bg-[#f3e5c7] border-b-2 border-[#c8a577]">
          <div>
            <h1 className="font-storybook text-2xl font-bold text-[#422a18] leading-tight">
              Ranch Settings
            </h1>
            <p className="text-xs font-bold text-[#7a583b]">
              Changes apply live and are saved automatically.
            </p>
          </div>
          <button
            type="button"
            data-testid="btn-close-settings"
            onClick={onClose}
            aria-label="Close Settings"
            className="w-9 h-9 rounded-xl border-2 border-[#8c633e] bg-[#fbf5e6] hover:bg-[#efe0be] text-[#4a301d] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 4 Cream-Paper Tabs */}
        <div
          role="tablist"
          aria-label="Settings Categories"
          className="flex items-center gap-1.5 px-6 pt-3 pb-2 bg-[#f7edd6] border-b border-[#d4b68c]"
        >
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`settings-tab-${t.id}`}
                onClick={() => {
                  setRebindingAction(null);
                  setTab(t.id);
                }}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border-2 font-['Fredoka'] text-sm font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#c96636] border-[#7a3717] text-[#fffaf0] shadow-[0_2px_0_#7a3717]'
                    : 'bg-[#fbf5e6] border-[#c8a577] text-[#5c3d24] hover:bg-[#efe0be]'
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
          {tab === 'camera' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <SliderRow
                  label="Orbit Rotation Speed"
                  valueText={`${settings.camera.rotationSpeed.toFixed(2)}×`}
                  min={0.4}
                  max={2.2}
                  step={0.05}
                  value={settings.camera.rotationSpeed}
                  testId="slider-camera-rotation"
                  onChange={(v) => setCamera('rotationSpeed', v)}
                />
                <SliderRow
                  label="Zoom Speed"
                  valueText={`${settings.camera.zoomSpeed.toFixed(2)}×`}
                  min={0.4}
                  max={2.2}
                  step={0.05}
                  value={settings.camera.zoomSpeed}
                  testId="slider-camera-zoom"
                  onChange={(v) => setCamera('zoomSpeed', v)}
                />
              </div>

              <SliderRow
                label="Field of View (Third / First Person)"
                valueText={`${Math.round(settings.camera.fov)}°`}
                min={50}
                max={90}
                step={1}
                value={settings.camera.fov}
                testId="slider-camera-fov"
                onChange={(v) => setCamera('fov', v)}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <ToggleRow
                  label="Invert Vertical Look (Y)"
                  description="Flip vertical tilt/pitch when dragging or looking."
                  checked={settings.camera.invertY}
                  testId="toggle-camera-invert-y"
                  onChange={(v) => setCamera('invertY', v)}
                />
                <ToggleRow
                  label="First-Person Walking Bob"
                  description="Gentle head and tool sway while walking in First-Person."
                  checked={settings.camera.headBob}
                  testId="toggle-camera-headbob"
                  onChange={(v) => setCamera('headBob', v)}
                />
                <ToggleRow
                  label="First-Person Pointer Lock"
                  description="Click canvas to lock mouse look in First-Person (Esc releases)."
                  checked={settings.camera.pointerLockFirstPerson}
                  testId="toggle-camera-fp-lock"
                  onChange={(v) => setCamera('pointerLockFirstPerson', v)}
                />
              </div>
            </div>
          )}

          {tab === 'controls' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <ToggleRow
                  label="Mouse Drag Joystick"
                  description="Hold Shift and right-drag to steer. Right-drag alone orbits the top view."
                  checked={settings.controls.mouseDragJoystick}
                  testId="toggle-mouse-joystick"
                  onChange={(v) => setControl('mouseDragJoystick', v)}
                />
                <ToggleRow
                  label="Pointer Lock"
                  description="Lock cursor inside the canvas while playing. Off by default."
                  checked={settings.controls.pointerLock}
                  testId="toggle-pointer-lock"
                  onChange={(v) => setControl('pointerLock', v)}
                />
                <ToggleRow
                  label="Click-and-Hold Walk"
                  description="Hold Left Mouse Button on open ground to walk toward the cursor."
                  checked={settings.controls.clickAndHoldMove}
                  testId="toggle-click-hold-walk"
                  onChange={(v) => setControl('clickAndHoldMove', v)}
                />
                <ToggleRow
                  label="Invert Camera Zoom"
                  description="Flip scroll wheel direction when zooming the camera."
                  checked={settings.controls.invertCameraZoom}
                  testId="toggle-invert-zoom"
                  onChange={(v) => setControl('invertCameraZoom', v)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <SliderRow
                  label="Joystick Sensitivity"
                  valueText={`${settings.controls.joystickSensitivity.toFixed(2)}×`}
                  min={0.4}
                  max={2.2}
                  step={0.05}
                  value={settings.controls.joystickSensitivity}
                  onChange={(v) => setControl('joystickSensitivity', v)}
                />
                <SliderRow
                  label="Joystick Deadzone"
                  valueText={`${Math.round(settings.controls.joystickDeadzone)}px`}
                  min={2}
                  max={20}
                  step={1}
                  value={settings.controls.joystickDeadzone}
                  onChange={(v) => setControl('joystickDeadzone', v)}
                />
                <SliderRow
                  label="Movement Smoothing"
                  valueText={`${Math.round(settings.controls.joystickSmoothing)}`}
                  min={6}
                  max={30}
                  step={1}
                  value={settings.controls.joystickSmoothing}
                  onChange={(v) => setControl('joystickSmoothing', v)}
                />
                <SliderRow
                  label="Camera Follow Smoothness"
                  valueText={`${settings.controls.cameraFollowSmoothness.toFixed(1)}`}
                  min={3}
                  max={14}
                  step={0.5}
                  value={settings.controls.cameraFollowSmoothness}
                  onChange={(v) => setControl('cameraFollowSmoothness', v)}
                />
              </div>

              {/* Keybinds Table */}
              <div className="pt-2">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div>
                    <h2 className="font-['Fredoka'] text-base font-bold text-[#452d1b]">
                      Rebindable Keys
                    </h2>
                    <p className="text-xs font-semibold text-[#7a583b]">
                      Click any binding and press a new key (Esc cancels). Arrow keys always work too.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate({
                        ...settings,
                        controls: { ...DEFAULT_CONTROLS, keybinds: { ...DEFAULT_CONTROLS.keybinds } },
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#b89365] bg-[#f3e6cb] hover:bg-[#e8d5b0] text-xs font-extrabold text-[#5c3d24] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Controls
                  </button>
                </div>

                {Object.keys(conflicts).length > 0 && (
                  <div className="mb-2 px-3 py-2 rounded-xl bg-[#fce8d2] border border-[#c9742a] text-[#85410e] text-xs font-bold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    Some actions share the same key. Highlighted bindings may overlap.
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {KEYBIND_LIST.filter(k=>!k.action.startsWith('cameraCycle')).map((kb) => {
                    const code = settings.controls.keybinds[kb.action];
                    const isListening = rebindingAction === kb.action;
                    const hasConflict = Boolean(conflicts[kb.action]?.length);
                    return (
                      <div
                        key={kb.action}
                        className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border ${
                          hasConflict
                            ? 'bg-[#fcebd9] border-[#c9742a]'
                            : 'bg-[#f6ebd5] border-[#d2b488]'
                        }`}
                      >
                        <span className="text-xs font-bold text-[#4a311e] truncate">{kb.label}</span>
                        <button
                          type="button"
                          data-testid={`keybind-${kb.action}`}
                          onClick={() => setRebindingAction(isListening ? null : kb.action)}
                          className={`min-w-[82px] px-2.5 py-1 rounded-lg border text-xs font-extrabold transition-colors cursor-pointer ${
                            isListening
                              ? 'bg-[#c96636] border-[#7a3717] text-[#fffaf0]'
                              : hasConflict
                                ? 'bg-[#f6cf9e] border-[#b5621e] text-[#663008]'
                                : 'bg-[#fbf5e6] border-[#9c764e] text-[#452d1b] hover:bg-[#ead8b4]'
                          }`}
                        >
                          {isListening ? 'Press key…' : formatKeyCode(code)}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {tab === 'graphics' && (
            <>
              {atlas}
              {/* Quality Preset Selector */}
              <div className="p-3.5 rounded-2xl bg-[#f3e6cb] border border-[#c8a577]">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <div className="text-sm font-extrabold text-[#452d1b]">Quality Preset</div>
                    <div className="text-xs font-semibold text-[#78573b]">
                      Quickly tune shadows, foliage density, draw distance, and particles for smooth 60 FPS.
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['low', 'medium', 'high'] as QualityPreset[]).map((preset) => {
                    const active = settings.graphics.qualityPreset === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        data-testid={`preset-${preset}`}
                        onClick={() => onApplyPreset(preset)}
                        className={`py-2 rounded-xl border-2 font-['Fredoka'] text-sm font-semibold capitalize transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#63a355] border-[#3b6b31] text-[#fffdf5] shadow-[0_2px_0_#3b6b31]'
                            : 'bg-[#fbf5e6] border-[#c8a577] text-[#593c23] hover:bg-[#ede0c2]'
                        }`}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Storybook Art Controls */}
              <SliderRow
                label="Storybook Outline Strength"
                valueText={`${Math.round(settings.graphics.outlineStrength * 100)}%`}
                min={0}
                max={1}
                step={0.05}
                value={settings.graphics.outlineStrength}
                testId="slider-outline-strength"
                onChange={(v) => setGraphic('outlineStrength', v)}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <ToggleRow
                  label="Paper Grain Overlay"
                  description="Subtle warm watercolor paper texture across the viewport."
                  checked={settings.graphics.paperGrain}
                  testId="toggle-paper-grain"
                  onChange={(v) => setGraphic('paperGrain', v)}
                />
                <ToggleRow
                  label="Soft Storybook Vignette"
                  description="Gentle warm edge shading that frames the valley."
                  checked={settings.graphics.vignette}
                  testId="toggle-vignette"
                  onChange={(v) => setGraphic('vignette', v)}
                />
                <ToggleRow
                  label="Tree & Crop Sway"
                  description="Gentle breeze sway on forest canopies and grass."
                  checked={settings.graphics.treeSway}
                  onChange={(v) => setGraphic('treeSway', v)}
                />
                <ToggleRow
                  label="Ambient Particles & Wildlife"
                  description="Master switch for bees, meadow butterflies, pond fireflies & blossom petals."
                  checked={settings.graphics.particles}
                  onChange={(v) => setGraphic('particles', v)}
                />
              </div>

              {/* Stage 8: Ambient Life, Night Darkness & Model Quality */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="p-3 rounded-2xl bg-[#f3e6cb] border border-[#c8a577]">
                  <div className="text-xs font-extrabold text-[#452d1b] mb-2">Ambient Life</div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['off', 'low', 'normal'] as AmbientLifeLevel[]).map((lvl) => {
                      const active = settings.graphics.ambientLife === lvl;
                      return (
                        <button
                          key={lvl}
                          type="button"
                          data-testid={`ambient-life-${lvl}`}
                          onClick={() => setGraphic('ambientLife', lvl)}
                          className={`py-1.5 rounded-lg border text-[11px] font-extrabold capitalize cursor-pointer ${
                            active
                              ? 'bg-[#c96636] border-[#7a3717] text-[#fffaf0]'
                              : 'bg-[#fbf5e6] border-[#c8a577] text-[#593c23] hover:bg-[#ede0c2]'
                          }`}
                        >
                          {lvl}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-[#f3e6cb] border border-[#c8a577]">
                  <div className="text-xs font-extrabold text-[#452d1b] mb-2">Night Darkness</div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['soft', 'normal', 'dark'] as NightDarknessLevel[]).map((lvl) => {
                      const active = settings.graphics.nightDarkness === lvl;
                      return (
                        <button
                          key={lvl}
                          type="button"
                          data-testid={`night-darkness-${lvl}`}
                          onClick={() => setGraphic('nightDarkness', lvl)}
                          className={`py-1.5 rounded-lg border text-[11px] font-extrabold capitalize cursor-pointer ${
                            active
                              ? 'bg-[#3b4e82] border-[#1f2b4d] text-[#eef4ff]'
                              : 'bg-[#fbf5e6] border-[#c8a577] text-[#593c23] hover:bg-[#ede0c2]'
                          }`}
                        >
                          {lvl}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-[#f3e6cb] border border-[#c8a577]">
                  <div className="text-xs font-extrabold text-[#452d1b] mb-2">Model Quality</div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['low', 'medium', 'high'] as ModelQuality[]).map((mq) => {
                      const active = settings.graphics.modelQuality === mq;
                      return (
                        <button
                          key={mq}
                          type="button"
                          data-testid={`model-quality-${mq}`}
                          onClick={() => setGraphic('modelQuality', mq)}
                          className={`py-1.5 rounded-lg border text-[11px] font-extrabold capitalize cursor-pointer ${
                            active
                              ? 'bg-[#63a355] border-[#3b6b31] text-[#fffdf5]'
                              : 'bg-[#fbf5e6] border-[#c8a577] text-[#593c23] hover:bg-[#ede0c2]'
                          }`}
                        >
                          {mq}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Shadow Quality */}
              <div className="p-3.5 rounded-2xl bg-[#f3e6cb] border border-[#c8a577]">
                <div className="text-xs font-extrabold text-[#452d1b] mb-2">Shadow Map Quality</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['low', 'medium', 'high'] as ShadowQuality[]).map((sq) => {
                    const active = settings.graphics.shadowQuality === sq;
                    return (
                      <button
                        key={sq}
                        type="button"
                        onClick={() => setGraphic('shadowQuality', sq)}
                        className={`py-1.5 rounded-xl border text-xs font-extrabold capitalize cursor-pointer ${
                          active
                            ? 'bg-[#c96636] border-[#7a3717] text-[#fffaf0]'
                            : 'bg-[#fbf5e6] border-[#c8a577] text-[#593c23] hover:bg-[#ede0c2]'
                        }`}
                      >
                        {sq}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <SliderRow
                  label="Draw Distance"
                  valueText={`${Math.round(settings.graphics.drawDistance)}m`}
                  min={120}
                  max={260}
                  step={10}
                  value={settings.graphics.drawDistance}
                  onChange={(v) => setGraphic('drawDistance', v)}
                />
                <SliderRow
                  label="Meadow Grass Density"
                  valueText={`${Math.round(settings.graphics.grassDensity * 100)}%`}
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.graphics.grassDensity}
                  onChange={(v) => setGraphic('grassDensity', v)}
                />
              </div>
            </>
          )}

          {tab === 'audio' && (
            <div className="space-y-2.5">
              <ToggleRow
                label="Mute All Audio"
                description="Silence all music, foley effects, and valley ambience."
                checked={settings.audio.muted}
                testId="toggle-audio-mute"
                onChange={(v) => setAudio('muted', v)}
              />
              <SliderRow
                label="Master Volume"
                valueText={`${Math.round(settings.audio.masterVolume * 100)}%`}
                min={0}
                max={1}
                step={0.02}
                value={settings.audio.masterVolume}
                onChange={(v) => setAudio('masterVolume', v)}
              />
              <SliderRow
                label="Music Volume"
                valueText={`${Math.round(settings.audio.musicVolume * 100)}%`}
                min={0}
                max={1}
                step={0.02}
                value={settings.audio.musicVolume}
                onChange={(v) => setAudio('musicVolume', v)}
              />
              <SliderRow
                label="Sound Effects"
                valueText={`${Math.round(settings.audio.effectsVolume * 100)}%`}
                min={0}
                max={1}
                step={0.02}
                value={settings.audio.effectsVolume}
                onChange={(v) => setAudio('effectsVolume', v)}
              />
              <SliderRow
                label="Ambient Nature (Wind & Rain)"
                valueText={`${Math.round(settings.audio.ambientVolume * 100)}%`}
                min={0}
                max={1}
                step={0.02}
                value={settings.audio.ambientVolume}
                onChange={(v) => setAudio('ambientVolume', v)}
              />
            </div>
          )}

          {tab === 'gameplay' && (
            <div className="space-y-2.5">
              <ToggleRow
                label="Tutorial Hints"
                description="Show helpful step-by-step farming hints at the top of the screen."
                checked={settings.gameplay.tutorialHints}
                testId="toggle-tutorial-hints"
                onChange={(v) => setGameplay('tutorialHints', v)}
              />
              <ToggleRow
                label="Auto-Pickup Ground Items"
                description="Automatically collect nearby eggs, crops, logs, and crates when walking past."
                checked={settings.gameplay.autoPickup}
                testId="toggle-auto-pickup"
                onChange={(v) => setGameplay('autoPickup', v)}
              />
              <ToggleRow
                label="Floating Action Numbers"
                description="Display +XP, +Harvest, and water/feed popups above the world."
                checked={settings.gameplay.damageNumbers}
                testId="toggle-floating-numbers"
                onChange={(v) => setGameplay('damageNumbers', v)}
              />

              <div className="px-3.5 py-3 rounded-2xl bg-[#f3e6cb] border border-[#c8a577] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[#78573b]" />
                  <div>
                    <div className="text-sm font-extrabold text-[#452d1b]">Language</div>
                    <div className="text-xs font-semibold text-[#78573b]">
                      Preferred language for future translated storybooks.
                    </div>
                  </div>
                </div>
                <select
                  aria-label="Language"
                  value={settings.gameplay.language}
                  onChange={(e) => setGameplay('language', e.target.value as LanguageCode)}
                  className="px-3 py-1.5 rounded-xl border-2 border-[#b89365] bg-[#fbf5e6] text-xs font-extrabold text-[#452d1b] cursor-pointer"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-6 py-3.5 bg-[#f3e5c7] border-t-2 border-[#c8a577]">
          <button
            type="button"
            data-testid="btn-reset-settings"
            onClick={onResetAll}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border-2 border-[#b89365] bg-[#fbf5e6] hover:bg-[#efe0be] text-xs font-extrabold text-[#5c3d24] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>

          <button
            type="button"
            data-testid="btn-save-close-settings"
            onClick={onClose}
            className="px-6 py-2 rounded-xl border-2 border-[#3b6b31] bg-[#63a355] hover:bg-[#57944a] text-[#fffdf5] font-['Fredoka'] text-base font-semibold shadow-[0_3px_0_#3b6b31] transition-colors cursor-pointer"
          >
            Save &amp; Close
          </button>
        </div>
      </div>
    </div>
  );
};
