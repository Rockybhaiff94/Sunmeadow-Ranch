import { CONFIG } from './config';

export interface VirtualStickState {
  x: number; // Raw stick pixels in [-maxRadius, maxRadius]
  y: number;
  smoothX: number; // Low-pass filtered normalized [-1, 1]
  smoothY: number;
  active: boolean;
  pressStartMs: number;
  totalTravelPx: number;
}

export interface KeyboardRampState {
  x: number; // Smoothly ramped [-1, 1]
  z: number;
}

export interface MoveIntent {
  x: number; // Horizontal right (+X)
  z: number; // Horizontal down (+Z; W is -Z)
  magnitude: number; // 0..1 analog intensity
  sprinting: boolean;
  source: 'none' | 'keyboard' | 'joystick';
}

export function createVirtualStick(): VirtualStickState {
  return {
    x: 0,
    y: 0,
    smoothX: 0,
    smoothY: 0,
    active: false,
    pressStartMs: 0,
    totalTravelPx: 0,
  };
}

export function createKeyboardRamp(): KeyboardRampState {
  return { x: 0, z: 0 };
}

/**
 * Accumulate relative mouse movement onto the virtual joystick vector, clamped to maxRadius.
 */
export function applyStickDelta(
  stick: VirtualStickState,
  dx: number,
  dy: number,
  sensitivity: number = CONFIG.joystick.sensitivity,
  maxRadius: number = CONFIG.joystick.maxRadius
): void {
  if (!stick.active) return;
  stick.totalTravelPx += Math.hypot(dx, dy);
  stick.x += dx * sensitivity;
  stick.y += dy * sensitivity;
  const len = Math.hypot(stick.x, stick.y);
  if (len > maxRadius && len > 0) {
    const scale = maxRadius / len;
    stick.x *= scale;
    stick.y *= scale;
  }
}

/**
 * Compute raw curved analog stick output with deadzone and smooth response exponent.
 */
export function getCurvedStickTarget(
  stick: VirtualStickState,
  maxRadius: number = CONFIG.joystick.maxRadius,
  deadzone: number = CONFIG.joystick.deadzone,
  exponent: number = CONFIG.joystick.responseExponent
): { x: number; y: number; magnitude: number } {
  if (!stick.active) return { x: 0, y: 0, magnitude: 0 };
  const len = Math.hypot(stick.x, stick.y);
  if (len <= deadzone) return { x: 0, y: 0, magnitude: 0 };
  const linear = Math.min(1, (len - deadzone) / Math.max(1, maxRadius - deadzone));
  const curved = Math.pow(linear, exponent);
  return {
    x: (stick.x / len) * curved,
    y: (stick.y / len) * curved,
    magnitude: curved,
  };
}

/**
 * Gently decay raw stick toward zero while RMB is held & mouse pauses,
 * and apply exponential low-pass smoothing to eliminate micro-twitch.
 */
export function updateVirtualStick(
  stick: VirtualStickState,
  dt: number,
  decayRate: number = CONFIG.joystick.decayRate,
  lowPassDamping: number = CONFIG.joystick.lowPassDamping,
  maxRadius: number = CONFIG.joystick.maxRadius,
  deadzone: number = CONFIG.joystick.deadzone
): void {
  if (stick.active) {
    const decay = Math.exp(-decayRate * dt);
    stick.x *= decay;
    stick.y *= decay;
    if (Math.hypot(stick.x, stick.y) < 0.2) {
      stick.x = 0;
      stick.y = 0;
    }
  } else {
    stick.x = 0;
    stick.y = 0;
  }

  const target = getCurvedStickTarget(stick, maxRadius, deadzone);
  const alpha = 1 - Math.exp(-lowPassDamping * dt);
  stick.smoothX += (target.x - stick.smoothX) * alpha;
  stick.smoothY += (target.y - stick.smoothY) * alpha;
  if (!stick.active && Math.hypot(stick.smoothX, stick.smoothY) < 0.005) {
    stick.smoothX = 0;
    stick.smoothY = 0;
  }
}

export interface MoveKeyCodes {
  moveForward: string;
  moveBack: string;
  moveLeft: string;
  moveRight: string;
  run: string;
}

const DEFAULT_MOVE_KEYS: MoveKeyCodes = {
  moveForward: 'KeyW',
  moveBack: 'KeyS',
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  run: 'ShiftLeft',
};

/**
 * Smoothly ramps keyboard WASD / custom binds / Arrow input in and out using frame-rate-independent damping.
 * Diagonal inputs are normalized so diagonal travel is never faster than straight movement.
 */
export function updateKeyboardRamp(
  ramp: KeyboardRampState,
  keysDown: ReadonlySet<string>,
  dt: number,
  damping: number = CONFIG.input.keyboardRampDamping,
  keys: MoveKeyCodes = DEFAULT_MOVE_KEYS
): void {
  let tx = 0;
  let tz = 0;
  if (keysDown.has(keys.moveLeft) || keysDown.has('ArrowLeft')) tx -= 1;
  if (keysDown.has(keys.moveRight) || keysDown.has('ArrowRight')) tx += 1;
  if (keysDown.has(keys.moveForward) || keysDown.has('ArrowUp')) tz -= 1;
  if (keysDown.has(keys.moveBack) || keysDown.has('ArrowDown')) tz += 1;

  if (tx !== 0 || tz !== 0) {
    const len = Math.hypot(tx, tz);
    tx /= len;
    tz /= len;
  }

  const alpha = 1 - Math.exp(-damping * dt);
  ramp.x += (tx - ramp.x) * alpha;
  ramp.z += (tz - ramp.z) * alpha;

  if (tx === 0 && tz === 0 && Math.hypot(ramp.x, ramp.z) < 0.004) {
    ramp.x = 0;
    ramp.z = 0;
  }
}

/**
 * Determine whether releasing RMB counts as a quick right-click Drop rather than a joystick drag.
 */
export function isQuickRightClickDrop(
  stick: VirtualStickState,
  releaseTimeMs: number,
  maxDurationMs: number = CONFIG.joystick.dropMaxDurationMs,
  maxDragPx: number = CONFIG.joystick.dropMaxDragPx
): boolean {
  const heldMs = releaseTimeMs - stick.pressStartMs;
  return heldMs <= maxDurationMs && stick.totalTravelPx <= maxDragPx;
}

/**
 * Read current smoothed normalized (-1..1) virtual stick vector.
 */
export function getNormalizedStick(stick: VirtualStickState): {
  x: number;
  y: number;
  magnitude: number;
} {
  const mag = Math.min(1, Math.hypot(stick.smoothX, stick.smoothY));
  if (mag < 0.004) return { x: 0, y: 0, magnitude: 0 };
  return { x: stick.smoothX, y: stick.smoothY, magnitude: mag };
}

/**
 * Combine smoothly ramped keyboard input and low-pass filtered virtual joystick.
 * Whichever input method has the stronger magnitude wins.
 */
export function resolveMovementIntent(
  keysDown: ReadonlySet<string>,
  stick: VirtualStickState,
  keyboardRamp?: KeyboardRampState,
  keys: MoveKeyCodes = DEFAULT_MOVE_KEYS
): MoveIntent {
  let kx = 0;
  let kz = 0;
  let kMag = 0;

  if (keyboardRamp) {
    kx = keyboardRamp.x;
    kz = keyboardRamp.z;
    kMag = Math.min(1, Math.hypot(kx, kz));
    if (kMag > 0.004) {
      kx /= kMag;
      kz /= kMag;
    } else {
      kx = 0;
      kz = 0;
      kMag = 0;
    }
  } else {
    if (keysDown.has(keys.moveLeft) || keysDown.has('ArrowLeft')) kx -= 1;
    if (keysDown.has(keys.moveRight) || keysDown.has('ArrowRight')) kx += 1;
    if (keysDown.has(keys.moveForward) || keysDown.has('ArrowUp')) kz -= 1;
    if (keysDown.has(keys.moveBack) || keysDown.has('ArrowDown')) kz += 1;
    if (kx !== 0 || kz !== 0) {
      const len = Math.hypot(kx, kz);
      kx /= len;
      kz /= len;
      kMag = 1;
    }
  }

  const sprinting =
    keysDown.has(keys.run) || keysDown.has('ShiftLeft') || keysDown.has('ShiftRight');
  const normStick = getNormalizedStick(stick);

  if (kMag === 0 && normStick.magnitude === 0) {
    return { x: 0, z: 0, magnitude: 0, sprinting: false, source: 'none' };
  }

  if (normStick.magnitude > kMag) {
    const sLen = Math.hypot(normStick.x, normStick.y) || 1;
    return {
      x: normStick.x / sLen,
      z: normStick.y / sLen,
      magnitude: normStick.magnitude,
      sprinting,
      source: 'joystick',
    };
  }

  return {
    x: kx,
    z: kz,
    magnitude: kMag,
    sprinting,
    source: 'keyboard',
  };
}
