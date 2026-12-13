import { CONFIG } from './config';
import {
  createKeyboardRamp,
  createVirtualStick,
  resolveMovementIntent,
  updateKeyboardRamp,
  type KeyboardRampState,
  type MoveIntent,
  type VirtualStickState,
} from './inputLogic';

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
 * Central InputManager for Sunmeadow Ranch (Stage 6).
 * - Right-click movement joystick and pointer lock are completely removed.
 * - Free cursor is always active for clicking UI, menus, tools, and the 3D world.
 * - Movement uses smooth ramped WASD / Arrow keys + Shift to sprint (plus optional LMB click-and-hold walk on ground).
 * - Right-click is strictly for cancelling/deleting in build mode.
 * - B toggles the Build Menu; Q honks the vehicle horn; X cycles build grid snap; R rotates in build mode or raises/lowers attachments.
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

  private canvas: HTMLCanvasElement | null = null;
  private isPlayingQuery: () => boolean;
  private isConsoleOpenQuery: () => boolean;
  private isModalOpenQuery: () => boolean;
  private isPlacementModeQuery: () => boolean;
  private isBuildMenuOpenQuery: () => boolean;

  private fHeld = false;
  private fHoldTime = 0;
  private fLongTriggered = false;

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
    _onPointerLockExitWhilePlaying?: () => void,
    isPlacementModeQuery: () => boolean = () => false,
    isBuildMenuOpenQuery: () => boolean = () => false
  ) {
    this.isPlayingQuery = isPlayingQuery;
    this.isConsoleOpenQuery = isConsoleOpenQuery;
    this.isModalOpenQuery = isModalOpenQuery;
    this.isPlacementModeQuery = isPlacementModeQuery;
    this.isBuildMenuOpenQuery = isBuildMenuOpenQuery;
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
    this.clearHeldState();
    this.canvas = null;
  }

  /** No-op in Stage 6: free cursor is always active. */
  public requestPointerLock(): void {
    // Pointer lock removed in Stage 6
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
      CONFIG.input.keyboardRampDamping
    );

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
    // Always keyboard-only here (stick is never activated in Stage 6)
    return resolveMovementIntent(this.keysDown, this.stick, this.keyboardRamp);
  }

  /**
   * Stage 6 Vehicle Controls: keyboard-only (W/S throttle & brake, A/D steer, Space handbrake, Shift boost).
   * Mouse stick steering completely removed.
   */
  public getVehicleControls(): {
    throttle: number;
    steer: number;
    handbrake: boolean;
    boost: boolean;
  } {
    if (!this.isGameplayActive()) {
      return { throttle: 0, steer: 0, handbrake: false, boost: false };
    }
    const kbThrottle =
      (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp') ? 1 : 0) -
      (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown') ? 1 : 0);
    const kbSteer =
      (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight') ? 1 : 0) -
      (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft') ? 1 : 0);
    const handbrake = this.keysDown.has('Space');
    const boost = this.keysDown.has('ShiftLeft') || this.keysDown.has('ShiftRight');

    return {
      throttle: kbThrottle,
      steer: kbSteer,
      handbrake,
      boost,
    };
  }

  public isShiftHeld(): boolean {
    return this.isGameplayActive() && (this.keysDown.has('ShiftLeft') || this.keysDown.has('ShiftRight'));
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
    return { x: 0, y: 0, active: false };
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
    return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT';
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;

    if (code === 'Backquote' && !e.repeat) {
      if (this.isPlayingQuery() || this.isConsoleOpenQuery()) {
        e.preventDefault();
        this.pending.toggleConsole = true;
      }
      return;
    }

    if (code === 'F3' && !e.repeat) {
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

    // If user is typing in a search box or rename input, only Escape exits
    if (this.isTypingInInput(e.target)) {
      if (code === 'Escape' && !e.repeat) {
        (e.target as HTMLElement).blur();
        e.preventDefault();
        this.pending.closeActiveUi = true;
      }
      return;
    }

    // Build Menu toggle with B (works to open and close, even while game runs behind it)
    if (code === 'KeyB' && !e.repeat && this.isPlayingQuery() && !this.isModalOpenQuery()) {
      e.preventDefault();
      this.pending.toggleBuildMenu = true;
      return;
    }

    // Inventory toggle with I or Tab
    if ((code === 'KeyI' || code === 'Tab') && !e.repeat && this.isPlayingQuery()) {
      e.preventDefault();
      this.pending.toggleInventory = true;
      return;
    }

    // Ranch Book toggle with K
    if (code === 'KeyK' && !e.repeat && this.isPlayingQuery()) {
      e.preventDefault();
      this.pending.toggleRanchBook = true;
      return;
    }

    // Escape closes active UI modal, build menu, or placement/build tool first; otherwise pauses/resumes game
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

    if (code === 'KeyE' && !e.repeat) {
      this.pending.interactE = true;
    }

    // Q is now the Vehicle Horn (moved from B)
    if (code === 'KeyQ' && !e.repeat) {
      this.pending.hornQ = true;
    }

    // X cycles build placement grid snap (Normal 1m -> Fine 0.5m -> Free)
    if (code === 'KeyX' && !e.repeat) {
      this.pending.cycleGridSnap = true;
    }

    if (code === 'KeyG' && !e.repeat) {
      this.pending.attachG = true;
    }

    if (code === 'KeyR' && !e.repeat) {
      this.pending.raiseLowerR = true;
    }

    if (code === 'KeyL' && !e.repeat) {
      this.pending.headlightsL = true;
    }

    if (code === 'KeyF' && !e.repeat) {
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

    if (code === 'KeyF' && this.fHeld) {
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
      this.pending.leftClick = true;
      this.leftMouseHeld = true;
      this.leftMouseHeldOnWorld = true;
      this.leftMouseHoldDuration = 0;
    } else if (e.button === 2) {
      e.preventDefault();
      // Right-click ONLY cancels placement / active build tool (never moves anything!)
      if (this.isPlacementModeQuery()) {
        this.pending.rightClickCancel = true;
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
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.leftMouseHeld = false;
      this.leftMouseHeldOnWorld = false;
      this.leftMouseHoldDuration = 0;
    }
  };

  private onWheel = (e: WheelEvent): void => {
    if (!this.isGameplayActive()) return;
    if (this.isTargetUiElement(e.target)) return;
    e.preventDefault();
    const dir = Math.sign(e.deltaY);
    if (dir !== 0) {
      if (e.ctrlKey) {
        this.pending.slotWheelDelta += dir;
      } else {
        this.pending.wheelDelta += dir;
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
