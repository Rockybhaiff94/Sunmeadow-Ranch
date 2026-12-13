import { CONFIG } from './config';
import {
  applyStickDelta,
  createKeyboardRamp,
  createVirtualStick,
  getNormalizedStick,
  resolveMovementIntent,
  updateKeyboardRamp,
  updateVirtualStick,
  type KeyboardRampState,
  type MoveIntent,
  type VirtualStickState,
} from './inputLogic';
import { DEFAULT_SETTINGS, type ControlSettings } from './settings';

export interface InputFrameEvents {
  leftClick: boolean;
  quickRightDrop: boolean;
  interactE: boolean;
  tapF: boolean;
  longPressF: boolean;
  hornQ: boolean;
  toggleBuildMenu: boolean;
  cycleGridSnap: boolean;
  attachG: boolean;
  raiseLowerR: boolean;
  headlightsL: boolean;
  togglePause: boolean;
  toggleHelp: boolean;
  toggleMute: boolean;
  toggleDebug: boolean;
  toggleConsole: boolean;
  toggleInventory: boolean;
  toggleRanchBook: boolean;
  rightClickCancel: boolean;
  dismissTutorial: boolean;
  closeActiveUi: boolean;
  slotSelect: number | null;
  slotWheelDelta: number;
  wheelDelta: number;
}

/**
 * Central InputManager for Sunmeadow Ranch (Stage 7: Settings-Driven Controls & Free Cursor).
 * - Cursor is completely FREE by default (pointer lock is OFF unless toggled on in Settings).
 * - Mouse drag joystick is OFF by default (enable in Settings -> Controls if desired).
 * - WASD + Arrow keys are always active and smoothly ramped, with all 16 actions rebindable.
 * - Click-and-hold walk on ground is ON by default (toggleable in Settings).
 */
export class InputManager {
  public readonly keysDown = new Set<string>();
  public readonly stick: VirtualStickState = createVirtualStick();
  public readonly keyboardRamp: KeyboardRampState = createKeyboardRamp();
  public pointerLocked = false;
  public holdFProgress = 0;
  public pointerNdcX = 0;
  public pointerNdcY = 0;
  public leftMouseHeld = false;
  public leftMouseHeldOnWorld = false;
  public leftMouseHoldDuration = 0;

  private controls: ControlSettings = {
    ...DEFAULT_SETTINGS.controls,
    keybinds: { ...DEFAULT_SETTINGS.controls.keybinds },
  };
  private canvas: HTMLCanvasElement | null = null;
  private isPlayingQuery: () => boolean;
  private isConsoleOpenQuery: () => boolean;
  private isModalOpenQuery: () => boolean;
  private onPointerLockExitWhilePlaying?: () => void;
  private isPlacementModeQuery: () => boolean;
  private isBuildMenuOpenQuery: () => boolean;

  private fHeld = false;
  private fHoldTime = 0;
  private fLongTriggered = false;
  private lastDragClientX = 0;
  private lastDragClientY = 0;

  private pending: InputFrameEvents = {
    leftClick: false,
    quickRightDrop: false,
    interactE: false,
    tapF: false,
    longPressF: false,
    hornQ: false,
    toggleBuildMenu: false,
    cycleGridSnap: false,
    attachG: false,
    raiseLowerR: false,
    headlightsL: false,
    togglePause: false,
    toggleHelp: false,
    toggleMute: false,
    toggleDebug: false,
    toggleConsole: false,
    toggleInventory: false,
    toggleRanchBook: false,
    rightClickCancel: false,
    dismissTutorial: false,
    closeActiveUi: false,
    slotSelect: null,
    slotWheelDelta: 0,
    wheelDelta: 0,
  };

  constructor(
    isPlayingQuery: () => boolean,
    isConsoleOpenQuery: () => boolean,
    isModalOpenQuery: () => boolean,
    onPointerLockExitWhilePlaying?: () => void,
    isPlacementModeQuery: () => boolean = () => false,
    isBuildMenuOpenQuery: () => boolean = () => false
  ) {
    this.isPlayingQuery = isPlayingQuery;
    this.isConsoleOpenQuery = isConsoleOpenQuery;
    this.isModalOpenQuery = isModalOpenQuery;
    this.onPointerLockExitWhilePlaying = onPointerLockExitWhilePlaying;
    this.isPlacementModeQuery = isPlacementModeQuery;
    this.isBuildMenuOpenQuery = isBuildMenuOpenQuery;
  }

  public applySettings(next: ControlSettings): void {
    this.controls = {
      ...next,
      keybinds: { ...next.keybinds },
    };
    if (!this.controls.pointerLock && this.pointerLocked) {
      this.exitPointerLock();
    }
    if (!this.controls.mouseDragJoystick) {
      this.stick.active = false;
      this.stick.x = 0;
      this.stick.y = 0;
      this.stick.smoothX = 0;
      this.stick.smoothY = 0;
    }
  }

  private isGameplayActive(): boolean {
    return this.isPlayingQuery() && !this.isConsoleOpenQuery() && !this.isModalOpenQuery();
  }

  public attach(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  public detach(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.clearHeldState();
    this.canvas = null;
  }

  /** Only locks the pointer if the player explicitly enabled Pointer Lock in Settings. */
  public requestPointerLock(): void {
    if (!this.controls.pointerLock || !this.canvas) return;
    try {
      if (document.pointerLockElement !== this.canvas && typeof this.canvas.requestPointerLock === 'function') {
        this.canvas.requestPointerLock();
      }
    } catch {
      // Ignore browser iframe/gesture restrictions
    }
  }

  public exitPointerLock(): void {
    try {
      if (document.pointerLockElement && typeof document.exitPointerLock === 'function') {
        document.exitPointerLock();
      }
    } catch {
      // Ignore
    }
  }

  private onPointerLockChange = (): void => {
    const locked = Boolean(this.canvas && document.pointerLockElement === this.canvas);
    const wasLocked = this.pointerLocked;
    this.pointerLocked = locked;
    if (wasLocked && !locked && this.controls.pointerLock && this.isGameplayActive()) {
      this.onPointerLockExitWhilePlaying?.();
    }
  };

  public clearHeldState(): void {
    this.keysDown.clear();
    this.stick.active = false;
    this.stick.x = 0;
    this.stick.y = 0;
    this.stick.smoothX = 0;
    this.stick.smoothY = 0;
    this.stick.totalTravelPx = 0;
    this.keyboardRamp.x = 0;
    this.keyboardRamp.z = 0;
    this.fHeld = false;
    this.fHoldTime = 0;
    this.fLongTriggered = false;
    this.holdFProgress = 0;
    this.leftMouseHeld = false;
    this.leftMouseHeldOnWorld = false;
    this.leftMouseHoldDuration = 0;
  }

  public update(dt: number): void {
    const activePlay = this.isGameplayActive();
    updateKeyboardRamp(
      this.keyboardRamp,
      activePlay ? this.keysDown : EMPTY_KEY_SET,
      dt,
      CONFIG.input.keyboardRampDamping,
      this.controls.keybinds
    );

    if (this.controls.mouseDragJoystick) {
      updateVirtualStick(
        this.stick,
        dt,
        CONFIG.joystick.decayRate,
        this.controls.joystickSmoothing,
        CONFIG.joystick.maxRadius,
        this.controls.joystickDeadzone
      );
    }

    if (this.leftMouseHeld && this.leftMouseHeldOnWorld && activePlay) {
      this.leftMouseHoldDuration += dt;
    } else {
      this.leftMouseHoldDuration = 0;
    }

    if (this.fHeld && activePlay) {
      if (!this.fLongTriggered) {
        this.fHoldTime += dt;
        this.holdFProgress = Math.min(1, this.fHoldTime / CONFIG.input.longPressFSeconds);
        if (this.fHoldTime >= CONFIG.input.longPressFSeconds) {
          this.fLongTriggered = true;
          this.pending.longPressF = true;
        }
      }
    } else {
      this.holdFProgress = 0;
    }
  }

  public getMovementIntent(): MoveIntent {
    if (!this.isGameplayActive()) {
      return { x: 0, z: 0, magnitude: 0, sprinting: false, source: 'none' };
    }
    return resolveMovementIntent(this.keysDown, this.stick, this.keyboardRamp, this.controls.keybinds);
  }

  public getVehicleControls(): {
    throttle: number;
    steer: number;
    handbrake: boolean;
    boost: boolean;
  } {
    if (!this.isGameplayActive()) {
      return { throttle: 0, steer: 0, handbrake: false, boost: false };
    }
    const kb = this.controls.keybinds;
    let throttle =
      (this.keysDown.has(kb.moveForward) || this.keysDown.has('ArrowUp') ? 1 : 0) -
      (this.keysDown.has(kb.moveBack) || this.keysDown.has('ArrowDown') ? 1 : 0);
    let steer =
      (this.keysDown.has(kb.moveRight) || this.keysDown.has('ArrowRight') ? 1 : 0) -
      (this.keysDown.has(kb.moveLeft) || this.keysDown.has('ArrowLeft') ? 1 : 0);

    if (this.controls.mouseDragJoystick && throttle === 0 && steer === 0) {
      const st = getNormalizedStick(this.stick);
      if (st.magnitude > 0.05) {
        throttle = -st.y;
        steer = st.x;
      }
    }

    const handbrake = this.keysDown.has('Space');
    const boost =
      this.keysDown.has(kb.run) || this.keysDown.has('ShiftLeft') || this.keysDown.has('ShiftRight');

    return { throttle, steer, handbrake, boost };
  }

  public isShiftHeld(): boolean {
    const runKey = this.controls.keybinds.run;
    return (
      this.isGameplayActive() &&
      (this.keysDown.has(runKey) || this.keysDown.has('ShiftLeft') || this.keysDown.has('ShiftRight'))
    );
  }

  public isAltOrCtrlHeld(): boolean {
    return (
      this.keysDown.has('AltLeft') ||
      this.keysDown.has('AltRight') ||
      this.keysDown.has('ControlLeft') ||
      this.keysDown.has('ControlRight')
    );
  }

  public getNormalizedStick(): { x: number; y: number; active: boolean } {
    if (!this.controls.mouseDragJoystick) {
      return { x: 0, y: 0, active: false };
    }
    const s = getNormalizedStick(this.stick);
    return { x: s.x, y: s.y, active: this.stick.active && s.magnitude > 0.01 };
  }

  public consumeEvents(): InputFrameEvents {
    const snapshot: InputFrameEvents = { ...this.pending };
    this.pending.leftClick = false;
    this.pending.quickRightDrop = false;
    this.pending.interactE = false;
    this.pending.tapF = false;
    this.pending.longPressF = false;
    this.pending.hornQ = false;
    this.pending.toggleBuildMenu = false;
    this.pending.cycleGridSnap = false;
    this.pending.attachG = false;
    this.pending.raiseLowerR = false;
    this.pending.headlightsL = false;
    this.pending.togglePause = false;
    this.pending.toggleHelp = false;
    this.pending.toggleMute = false;
    this.pending.toggleDebug = false;
    this.pending.toggleConsole = false;
    this.pending.toggleInventory = false;
    this.pending.toggleRanchBook = false;
    this.pending.rightClickCancel = false;
    this.pending.dismissTutorial = false;
    this.pending.closeActiveUi = false;
    this.pending.slotSelect = null;
    this.pending.slotWheelDelta = 0;
    this.pending.wheelDelta = 0;
    return snapshot;
  }

  private isTypingInInput(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    return (
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' ||
      Boolean(target.closest('[data-rebinding="true"]'))
    );
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    const kb = this.controls.keybinds;

    // Ignore keys while user is rebinding a key in Settings
    if (document.body.dataset.rebinding === 'true') {
      return;
    }

    if (code === 'Backquote' && !e.repeat) {
      if (this.isPlayingQuery() || this.isConsoleOpenQuery()) {
        e.preventDefault();
        this.pending.toggleConsole = true;
      }
      return;
    }

    if (code === kb.debug && !e.repeat) {
      e.preventDefault();
      this.pending.toggleDebug = true;
      return;
    }

    if (this.isConsoleOpenQuery()) {
      if (code === 'Escape' && !e.repeat) {
        e.preventDefault();
        this.pending.toggleConsole = true;
      }
      return;
    }

    if (this.isTypingInInput(e.target)) {
      if (code === 'Escape' && !e.repeat) {
        (e.target as HTMLElement).blur();
        e.preventDefault();
        this.pending.closeActiveUi = true;
      }
      return;
    }

    // Build Menu toggle
    if (code === kb.buildMenu && !e.repeat && this.isPlayingQuery() && !this.isModalOpenQuery()) {
      e.preventDefault();
      this.pending.toggleBuildMenu = true;
      return;
    }

    // Inventory toggle (rebindable + Tab fallback)
    if ((code === kb.inventory || code === 'Tab') && !e.repeat && this.isPlayingQuery()) {
      e.preventDefault();
      this.pending.toggleInventory = true;
      return;
    }

    // Ranch Book toggle
    if (code === kb.ranchBook && !e.repeat && this.isPlayingQuery()) {
      e.preventDefault();
      this.pending.toggleRanchBook = true;
      return;
    }

    // Escape closes active UI modal, build menu, or placement tool first; otherwise pauses/resumes
    if (code === 'Escape' && !e.repeat) {
      if (this.isModalOpenQuery() || this.isBuildMenuOpenQuery() || this.isPlacementModeQuery()) {
        e.preventDefault();
        this.pending.closeActiveUi = true;
      } else {
        this.pending.togglePause = true;
      }
      return;
    }

    if (this.isModalOpenQuery()) {
      return;
    }

    if (code === 'KeyP' && !e.repeat) {
      this.pending.togglePause = true;
      return;
    }

    if (code === 'KeyH' && !e.repeat) {
      this.pending.toggleHelp = true;
      return;
    }

    if (code === 'KeyM' && !e.repeat) {
      this.pending.toggleMute = true;
      return;
    }

    if (code === 'KeyT' && !e.repeat && this.isPlayingQuery()) {
      this.pending.dismissTutorial = true;
      return;
    }

    if (!this.isPlayingQuery()) return;

    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    this.keysDown.add(code);

    if (code === kb.interact && !e.repeat) {
      this.pending.interactE = true;
    }
    if (code === kb.drop && !e.repeat) {
      this.pending.quickRightDrop = true;
    }
    if (code === kb.horn && !e.repeat) {
      this.pending.hornQ = true;
    }
    if (code === 'KeyX' && !e.repeat) {
      this.pending.cycleGridSnap = true;
    }
    if (code === kb.attach && !e.repeat) {
      this.pending.attachG = true;
    }
    if (code === kb.raiseLower && !e.repeat) {
      this.pending.raiseLowerR = true;
    }
    if (code === kb.headlights && !e.repeat) {
      this.pending.headlightsL = true;
    }
    if (code === kb.vehicle && !e.repeat) {
      this.fHeld = true;
      this.fHoldTime = 0;
      this.fLongTriggered = false;
      this.holdFProgress = 0;
    }
    if (code >= 'Digit1' && code <= 'Digit9' && !e.repeat) {
      this.pending.slotSelect = Number(code.slice(5)) - 1;
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    const code = e.code;
    this.keysDown.delete(code);

    if (code === this.controls.keybinds.vehicle && this.fHeld) {
      if (!this.fLongTriggered && this.isGameplayActive()) {
        this.pending.tapF = true;
      }
      this.fHeld = false;
      this.fHoldTime = 0;
      this.fLongTriggered = false;
      this.holdFProgress = 0;
    }
  };

  private isTargetUiElement(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    return Boolean(target.closest('button, a, input, select, textarea, [data-ui-interactive="true"]'));
  }

  private onMouseDown = (e: MouseEvent): void => {
    if (!this.isGameplayActive()) return;
    if (this.isTargetUiElement(e.target)) return;

    if (this.canvas) {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this.pointerNdcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.pointerNdcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      }
    }

    if (e.button === 0) {
      if (this.controls.pointerLock && !this.pointerLocked) {
        this.requestPointerLock();
      }
      this.pending.leftClick = true;
      this.leftMouseHeld = true;
      this.leftMouseHeldOnWorld = true;
      this.leftMouseHoldDuration = 0;
    } else if (e.button === 2) {
      e.preventDefault();
      if (this.isPlacementModeQuery()) {
        this.pending.rightClickCancel = true;
      } else if (this.controls.mouseDragJoystick) {
        this.stick.active = true;
        this.stick.x = 0;
        this.stick.y = 0;
        this.stick.pressStartMs = performance.now();
        this.stick.totalTravelPx = 0;
        this.lastDragClientX = e.clientX;
        this.lastDragClientY = e.clientY;
      }
    }
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.canvas) {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this.pointerNdcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.pointerNdcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      }
    }

    if (this.controls.mouseDragJoystick && this.stick.active && this.isGameplayActive()) {
      const dx = this.pointerLocked ? e.movementX : e.clientX - this.lastDragClientX;
      const dy = this.pointerLocked ? e.movementY : e.clientY - this.lastDragClientY;
      this.lastDragClientX = e.clientX;
      this.lastDragClientY = e.clientY;
      applyStickDelta(this.stick, dx, dy, this.controls.joystickSensitivity, CONFIG.joystick.maxRadius);
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.leftMouseHeld = false;
      this.leftMouseHeldOnWorld = false;
      this.leftMouseHoldDuration = 0;
    } else if (e.button === 2 && this.stick.active) {
      this.stick.active = false;
      this.stick.x = 0;
      this.stick.y = 0;
    }
  };

  private onWheel = (e: WheelEvent): void => {
    if (!this.isGameplayActive()) return;
    if (this.isTargetUiElement(e.target)) return;
    e.preventDefault();
    const rawDir = Math.sign(e.deltaY);
    if (rawDir !== 0) {
      if (e.ctrlKey) {
        this.pending.slotWheelDelta += rawDir;
      } else {
        this.pending.wheelDelta += this.controls.invertCameraZoom ? -rawDir : rawDir;
      }
    }
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onWindowBlur = (): void => {
    this.clearHeldState();
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.clearHeldState();
    }
  };
}

const EMPTY_KEY_SET: ReadonlySet<string> = new Set();
