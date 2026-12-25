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
  feedBirds:boolean;
  toggleHelp: boolean;
  toggleMute: boolean;
  toggleDebug: boolean;
  toggleConsole: boolean;
  toggleInventory: boolean;
  toggleRanchBook: boolean;
  toggleLandMap: boolean;
  toggleModelViewer: boolean;
  rightClickCancel: boolean;
  dismissTutorial: boolean;
  closeActiveUi: boolean;
  slotSelect: number | null;
  slotWheelDelta: number;
  wheelDelta: number;
  orbitDx: number;
  orbitDy: number;
}

/**
 * Central InputManager for Sunmeadow Ranch (Stage 8: 3 Camera Views, Orbiting, Touch & Keybinds).
 * - Walking views follow mouse deltas. Overhead uses right drag.
 * - Middle-mouse drag, Alt + drag, and 2-finger touch drag rotate the camera smoothly.
 * - M opens Land Map, N toggles Mute, Alt + wheel zooms, F6 opens Model Viewer.
 * - X drops held item during normal play, or cycles Grid Snap during Build placement.
 */
export class InputManager {
  insideCottage = () => false;
  isWalkingView = () => this.isFirstPersonQuery();
  private mouseLook() {
    return this.isWalkingView() && (this.insideCottage() ||
      (this.isGameplayActive() && !this.isPlacementModeQuery() && !this.isBuildMenuOpenQuery()));
  }
  public readonly keysDown = new Set<string>();
  public readonly stick: VirtualStickState = createVirtualStick();
  public readonly keyboardRamp: KeyboardRampState = createKeyboardRamp();
  public pointerLocked = false;
  public holdFProgress = 0;
  public pointerNdcX = 0;
  public pointerNdcY = 0;
  public leftMouseHeld = false;
  public pathDrag=false;
  public leftMouseHeldOnWorld = false;
  public leftMouseHoldDuration = 0;
  public readonly isTouchDevice: boolean;

  private controls: ControlSettings = {
    ...DEFAULT_SETTINGS.controls,
    keybinds: { ...DEFAULT_SETTINGS.controls.keybinds },
  };
  private pointerLockFirstPerson = false;
  private isFirstPersonQuery: () => boolean = () => false;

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

  // Camera orbiting drag state (MMB, Alt+LMB, RMB in first-person, or 2-finger touch)
  private orbitDragActive = false;
  private orbitDragButton = -1;
  private lastOrbitX = 0;
  private lastOrbitY = 0;
  private touchOrbitActive = false;
  private lastTouchMidX = 0;
  private lastTouchMidY = 0;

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
    feedBirds:false,
    toggleHelp: false,
    toggleMute: false,
    toggleDebug: false,
    toggleConsole: false,
    toggleInventory: false,
    toggleRanchBook: false,
    toggleLandMap: false,
    toggleModelViewer: false,
    rightClickCancel: false,
    dismissTutorial: false,
    closeActiveUi: false,
    slotSelect: null,
    slotWheelDelta: 0,
    wheelDelta: 0,
    orbitDx: 0,
    orbitDy: 0,
  };

  constructor(
    isPlayingQuery: () => boolean,
    isConsoleOpenQuery: () => boolean,
    isModalOpenQuery: () => boolean,
    onPointerLockExitWhilePlaying?: () => void,
    isPlacementModeQuery: () => boolean = () => false,
    isBuildMenuOpenQuery: () => boolean = () => false,
    isFirstPersonQuery: () => boolean = () => false
  ) {
    this.isPlayingQuery = isPlayingQuery;
    this.isConsoleOpenQuery = isConsoleOpenQuery;
    this.isModalOpenQuery = isModalOpenQuery;
    this.onPointerLockExitWhilePlaying = onPointerLockExitWhilePlaying;
    this.isPlacementModeQuery = isPlacementModeQuery;
    this.isBuildMenuOpenQuery = isBuildMenuOpenQuery;
    this.isFirstPersonQuery = isFirstPersonQuery;
    this.isTouchDevice =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || (navigator?.maxTouchPoints ?? 0) > 0);
  }

  public applySettings(next: ControlSettings, pointerLockFirstPerson = false): void {
    this.controls = {
      ...next,
      keybinds: { ...next.keybinds },
    };
    this.pointerLockFirstPerson = pointerLockFirstPerson;
    const allowLock =
      this.mouseLook() || (!this.insideCottage() && (this.controls.pointerLock || (this.pointerLockFirstPerson && this.isFirstPersonQuery())));
    if (!allowLock && this.pointerLocked) {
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
    window.addEventListener('keyup', this.onKeyUp, true);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp, true);
    window.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('blur', this.onWindowBlur);
    canvas.addEventListener('touchstart', this.onTouchStart, { passive: false });
    canvas.addEventListener('touchmove', this.onTouchMove, { passive: false });
    canvas.addEventListener('touchend', this.onTouchEnd);
    canvas.addEventListener('touchcancel', this.onTouchEnd);
    document.addEventListener('mouseleave', this.onPointerExit);
    window.addEventListener('pointercancel', this.onPointerExit, true);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  public detach(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp, true);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp, true);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('blur', this.onWindowBlur);
    if (this.canvas) {
      this.canvas.removeEventListener('touchstart', this.onTouchStart);
      this.canvas.removeEventListener('touchmove', this.onTouchMove);
      this.canvas.removeEventListener('touchend', this.onTouchEnd);
      this.canvas.removeEventListener('touchcancel', this.onTouchEnd);
    }
    document.removeEventListener('mouseleave', this.onPointerExit);
    window.removeEventListener('pointercancel', this.onPointerExit, true);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.clearHeldState();
    this.canvas = null;
  }

  /** Free look still uses mouse deltas if the host denies pointer lock. */
  syncViewPointer() {
    this.orbitDragActive = false;
    this.stick.active = false;
    if (this.mouseLook()) this.requestPointerLock();
    else {
      this.releasingForView = this.pointerLocked;
      this.exitPointerLock();
    }
  }
  public requestPointerLock(): void {
    const allowLock =
      this.mouseLook() || (!this.insideCottage() && (this.controls.pointerLock || (this.pointerLockFirstPerson && this.isFirstPersonQuery())));
    if (!allowLock || !this.canvas) return;
    try {
      if (document.pointerLockElement !== this.canvas && typeof this.canvas.requestPointerLock === 'function') {
        this.canvas.requestPointerLock()?.catch(()=>{});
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

  private releasingForView = false;
  private onPointerLockChange = (): void => {
    const locked = Boolean(this.canvas && document.pointerLockElement === this.canvas);
    const wasLocked = this.pointerLocked;
    this.pointerLocked = locked;
    if (!locked && this.releasingForView) { this.releasingForView = false; return; }
    if (
      wasLocked &&
      !locked &&
      this.controls.pointerLock &&
      !this.isWalkingView() &&
      this.isGameplayActive()
    ) {
      this.onPointerLockExitWhilePlaying?.();
    }
  };


  public clearHeldState(): void {
    this.pathRight=undefined;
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
    this.orbitDragActive = false;
    this.orbitDragButton = -1;
    this.touchOrbitActive = false;
  }

  public update(dt: number): void {
    const activePlay = this.isGameplayActive();
    updateKeyboardRamp(
      this.keyboardRamp,
      activePlay || this.insideCottage() ? this.keysDown : EMPTY_KEY_SET,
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

  public getCameraKeyOrbitDir(): number {
    if (!this.insideCottage()) return 0;
    return Number(this.keysDown.has('Period')) - Number(this.keysDown.has('Comma'));
  }

  public getMovementIntent(): MoveIntent {
    if (!this.isGameplayActive() && !this.insideCottage()) {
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
      (this.isGameplayActive() || this.insideCottage()) &&
      (this.keysDown.has(runKey) || this.keysDown.has('ShiftLeft') || this.keysDown.has('ShiftRight'))
    );
  }

  public isAltHeld() { return this.keysDown.has('AltLeft') || this.keysDown.has('AltRight'); }

  public isControlHeld(): boolean {
    return this.keysDown.has('ControlLeft') || this.keysDown.has('ControlRight');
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
    this.pending.feedBirds=false;
    this.pending.toggleHelp = false;
    this.pending.toggleMute = false;
    this.pending.toggleDebug = false;
    this.pending.toggleConsole = false;
    this.pending.toggleInventory = false;
    this.pending.toggleRanchBook = false;
    this.pending.toggleLandMap = false;
    this.pending.toggleModelViewer = false;
    this.pending.rightClickCancel = false;
    this.pending.dismissTutorial = false;
    this.pending.closeActiveUi = false;
    this.pending.slotSelect = null;
    this.pending.slotWheelDelta = 0;
    this.pending.wheelDelta = 0;
    this.pending.orbitDx = 0;
    this.pending.orbitDy = 0;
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
    if (code === 'F5' && this.isPlayingQuery() && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      // Suppress accidental browser reloads while playing.
      return;
    }
    if (this.insideCottage()) {
      if (code === 'Tab' || code === kb.inventory) {
        e.preventDefault();
        if (!e.repeat) this.pending.toggleInventory = true;
        return;
      }
      if (!e.repeat) {
        if (code === 'Escape') this.pending.closeActiveUi = true;
        else if (code === kb.interact) this.pending.interactE = true;
        else this.keysDown.add(code);
      }
      if (code.startsWith('Arrow')) e.preventDefault();
      return;
    }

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

    // F6 opens/closes the Model Viewer studio
    if (code === kb.modelViewer && !e.repeat && this.isPlayingQuery()) {
      e.preventDefault();
      this.pending.toggleModelViewer = true;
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

    // Land Map toggle (M)
    if (code === kb.landMap && !e.repeat && this.isPlayingQuery()) {
      e.preventDefault();
      this.pending.toggleLandMap = true;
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

    // Escape frees pointer lock in first-person first; otherwise closes UI or pauses
    if (code === 'Escape' && !e.repeat) {
      if(this.isBuildMenuOpenQuery() || this.isPlacementModeQuery()){
        e.preventDefault();
        if(this.pointerLocked)this.exitPointerLock();
        this.pending.closeActiveUi=true;
        return;
      }
      if (this.pointerLocked) {
        this.exitPointerLock();
        return;
      }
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

    if(code==='KeyJ' && !e.repeat)this.pending.feedBirds=true;
    if (code === 'KeyH' && !e.repeat) {
      this.pending.toggleHelp = true;
      return;
    }

    if (code === 'KeyN' && !e.repeat) {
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

    if (!e.repeat) this.keysDown.add(code);

    if (code === kb.interact && !e.repeat) {
      this.pending.interactE = true;
    }
    // Context-aware X: grid snap in placement mode, otherwise Drop Held Item
    if (code === 'KeyX' && !e.repeat && this.isPlacementModeQuery()) {
      this.pending.cycleGridSnap = true;
    } else if (code === kb.drop && !e.repeat) {
      this.pending.quickRightDrop = true;
    }
    if (code === kb.horn && !e.repeat) {
      this.pending.hornQ = true;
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
    if (!(target instanceof Element)) return false;
    return Boolean(target.closest('button, a, input, select, textarea, [data-ui-interactive="true"]'));
  }

  pathEditing=()=>false;
  private pathRight?:{axis?:'width'|'depth',used:boolean};
  pathWheel?: (axis:'width'|'depth'|'height',delta:number)=>void;
  resizeBlueprint?: (axis:"width"|"depth",delta:number)=>boolean;
  private onMouseDown = (e: MouseEvent): void => {
    const indoors = this.insideCottage();
    if (!this.isGameplayActive() && !indoors) return;
    if (this.isTargetUiElement(e.target)) return;

    if (this.canvas) {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this.pointerNdcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.pointerNdcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      }
    }

    // Defer the secondary click until release so precision scrolling never undoes a tile.
    if(!indoors && e.button===2 && this.pathEditing()){
      e.preventDefault();
      this.pathRight={axis:e.ctrlKey?'width':e.altKey?'depth':undefined,used:false};
      return;
    }
    // Consume modified path clicks before orbit, placement and right-click cancel.
    if (!indoors && (e.button===0 || e.button===2) && (e.ctrlKey || e.altKey) &&
        this.resizeBlueprint?.(e.ctrlKey?'width':'depth',e.button===0?1:-1)){
      e.preventDefault();
      return;
    }
    if (this.mouseLook() && !this.pointerLocked && e.button === 0) this.requestPointerLock();
    if (indoors && e.button === 0 && !e.altKey) return;
    // Middle mouse button OR Alt + Left-click -> orbit camera
    if (e.button === 1 || (e.button === 0 && e.altKey)) {
      e.preventDefault();
      this.orbitDragActive = true;
      this.orbitDragButton = e.button;
      this.lastOrbitX = e.clientX;
      this.lastOrbitY = e.clientY;
      return;
    }

    if (e.button === 0) {
      const wantLock =
        this.mouseLook() || (!this.insideCottage() && (this.controls.pointerLock || (this.pointerLockFirstPerson && this.isFirstPersonQuery())));
      if (wantLock && !this.mouseLook() && !this.pointerLocked && !this.isPlacementModeQuery() && !this.isBuildMenuOpenQuery()) {
        this.requestPointerLock();
      }
      this.pending.leftClick = true;
      this.leftMouseHeld = true;
      this.pathDrag=false;
      this.leftMouseHeldOnWorld = true;
      this.leftMouseHoldDuration = 0;
    } else if (e.button === 2) {
      e.preventDefault();
      if (!indoors && this.isPlacementModeQuery()) {
        this.pending.rightClickCancel = true;
      } else if (!indoors && this.controls.mouseDragJoystick && e.shiftKey) {
        this.stick.active = true;
        this.stick.x = 0;
        this.stick.y = 0;
        this.stick.pressStartMs = performance.now();
        this.stick.totalTravelPx = 0;
        this.lastDragClientX = e.clientX;
        this.lastDragClientY = e.clientY;
      } else {
        // Right-drag orbits the overhead camera.
        this.orbitDragActive = true;
        this.orbitDragButton = 2;
        this.lastOrbitX = e.clientX;
        this.lastOrbitY = e.clientY;
      }
    }
  };

  private onMouseMove = (e: MouseEvent): void => {
    // A release outside the window may never dispatch mouseup here.
    this.pathDrag=!!(e.buttons&1) && !this.isTargetUiElement(e.target);
    if (this.leftMouseHeld && !(e.buttons & 1)) this.releaseButton(0);
    if (this.stick.active && !(e.buttons & 2)) this.releaseButton(2);
    if (this.canvas) {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this.pointerNdcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.pointerNdcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      }
    }

    if (!this.isGameplayActive() && !this.insideCottage()) return;
    if (this.orbitDragActive && !(e.buttons & [1,4,2][this.orbitDragButton])) {
      this.releaseButton(this.orbitDragButton);
    }
    if (this.mouseLook() && !this.stick.active) {
      if (!this.pointerLocked && this.isTargetUiElement(e.target)) return;
      this.pending.orbitDx += e.movementX || 0;
      this.pending.orbitDy += e.movementY || 0;
      return;
    }

    // Active camera orbit drag (MMB, Alt+LMB, or RMB look)
    if (this.orbitDragActive) {
      const dx = this.pointerLocked ? e.movementX : e.clientX - this.lastOrbitX;
      const dy = this.pointerLocked ? e.movementY : e.clientY - this.lastOrbitY;
      this.lastOrbitX = e.clientX;
      this.lastOrbitY = e.clientY;
      this.pending.orbitDx += dx;
      this.pending.orbitDy += dy;
      return;
    }

    if (this.controls.mouseDragJoystick && this.stick.active) {
      const dx = this.pointerLocked ? e.movementX : e.clientX - this.lastDragClientX;
      const dy = this.pointerLocked ? e.movementY : e.clientY - this.lastDragClientY;
      this.lastDragClientX = e.clientX;
      this.lastDragClientY = e.clientY;
      applyStickDelta(this.stick, dx, dy, this.controls.joystickSensitivity, CONFIG.joystick.maxRadius);
    }
  };

  private onPointerExit = (): void => {
    this.releaseButton(0);
    this.releaseButton(1);
    this.releaseButton(2);
  };

  private onMouseUp = (e: MouseEvent): void => {
    const press=this.pathRight;
    if(e.button===2 && press && !press.used && this.pathEditing() && !this.isTargetUiElement(e.target)){
      if(press.axis)this.resizeBlueprint?.(press.axis,-1);
      else this.pending.rightClickCancel=true;
    }
    this.releaseButton(e.button);
  };

  private releaseButton(button: number) {
    if(button===2)this.pathRight=undefined;
    if (this.orbitDragActive && button === this.orbitDragButton) {
      this.orbitDragActive = false;
      this.orbitDragButton = -1;
    }
    if (button === 0) {
      this.leftMouseHeld = false;
      this.leftMouseHeldOnWorld = false;
      this.leftMouseHoldDuration = 0;
    } else if (button === 2 && this.stick.active) {
      this.stick.active = false;
      this.stick.smoothX = this.stick.smoothY = 0;
      this.stick.x = 0;
      this.stick.y = 0;
    }
  };

  private onTouchStart = (e: TouchEvent): void => {
    if (!this.isGameplayActive()) return;
    if (e.touches.length === 2) {
      e.preventDefault();
      this.touchOrbitActive = true;
      this.lastTouchMidX = (e.touches[0].clientX + e.touches[1].clientX) * 0.5;
      this.lastTouchMidY = (e.touches[0].clientY + e.touches[1].clientY) * 0.5;
    }
  };

  private onTouchMove = (e: TouchEvent): void => {
    if (!this.isGameplayActive()) return;
    if (this.touchOrbitActive && e.touches.length === 2) {
      e.preventDefault();
      const mx = (e.touches[0].clientX + e.touches[1].clientX) * 0.5;
      const my = (e.touches[0].clientY + e.touches[1].clientY) * 0.5;
      this.pending.orbitDx += (mx - this.lastTouchMidX) * 1.25;
      this.pending.orbitDy += (my - this.lastTouchMidY) * 1.1;
      this.lastTouchMidX = mx;
      this.lastTouchMidY = my;
    }
  };

  private onTouchEnd = (e: TouchEvent): void => {
    if (e.touches.length < 2) {
      this.touchOrbitActive = false;
    }
  };

  private onWheel = (e: WheelEvent): void => {
    if (!this.isGameplayActive() && !this.insideCottage()) return;
    if (!(e.target instanceof Element && e.target.closest('[aria-label="Inventory Hotbar"]')) && this.isTargetUiElement(e.target)) return;
    e.preventDefault();
    const zoom = e.altKey ?? this.isAltHeld();
    const rawDir = Math.sign(e.deltaY || (zoom || e.shiftKey ? e.deltaX : 0));
    if(rawDir && this.pathEditing()){
      // Read modifiers at the wheel event, even if released before the next frame.
      const axis=this.keysDown.has('Space')?'height':e.ctrlKey?'width':zoom?'depth':null;
      const fine=!!this.pathRight || !!(e.buttons&2);
      if(this.pathRight)this.pathRight.used=true;
      if(axis){
        this.pathWheel?.(axis,-rawDir*(fine?.1:1));
      }else{
        this.pending.wheelDelta+=(this.controls.invertCameraZoom?-rawDir:rawDir)*(fine?.1:1);
      }
      return;
    }
    if (rawDir !== 0) {
      if (zoom) {
        this.pending.wheelDelta += this.controls.invertCameraZoom ? -rawDir : rawDir;
      } else if (!this.insideCottage()) {
        this.pending.slotWheelDelta += rawDir;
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
