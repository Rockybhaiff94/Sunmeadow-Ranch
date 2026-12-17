import * as THREE from 'three';
import { CONFIG, type ItemKind, type ToolAnimStyle } from './config';
import type { MaterialLibrary } from './materials';
import { buildItemMesh } from './items';
import { dampAngle, dampScalar } from './physics';
import type { CameraSettings, CameraViewMode } from './settings';

const MODE_ORDER: readonly CameraViewMode[] = ['overhead', 'third_person', 'first_person'];

export const CAMERA_MODE_LABELS: Record<CameraViewMode, string> = {
  overhead: 'Overhead view',
  third_person: 'Third-person view',
  first_person: 'First-person view',
};

export interface CameraUpdateContext {
  dt: number;
  elapsed: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetVelX: number;
  targetVelZ: number;
  targetYaw: number;
  targetSpeed: number;
  isDriving: boolean;
  drivingSpeedKmh: number;
  drivingMaxSpeedKmh: number;
  followSmoothness: number;
  wheelDelta: number;
  orbitDx: number;
  orbitDy: number;
  orbitKeyDir: number; // -1 left (Z), +1 right (C)
  obstacleMeshes: readonly THREE.Object3D[];
  cityWalls?: readonly THREE.Box3[];
  groundHeightAt: (x: number, z: number) => number;
  heldItem: ItemKind | null;
  toolAnimProgress: number; // -1 if idle, 0..1 while using tool
  toolAnimStyle: ToolAnimStyle;
  lanternOn: boolean;
}

/**
 * Owns all 3 camera views (Overhead, Third-person spring-arm, First-person with hands/tool rig),
 * smooth 0.6s view transitions, 360-degree damped orbiting around the player, and collision avoidance.
 */
export class CameraController {
  public readonly camera: THREE.PerspectiveCamera;
  public readonly firstPersonRig = new THREE.Group();

  public mode: CameraViewMode = 'overhead';
  public yaw = 0; // World camera yaw (0 = looking -Z from +Z)
  public targetYaw = 0;
  public overheadPitchDeg: number = CONFIG.camera.tiltDeg;
  public targetOverheadPitchDeg: number = CONFIG.camera.tiltDeg;
  public overheadDistance: number = CONFIG.camera.defaultDistance;
  public targetOverheadDistance: number = CONFIG.camera.defaultDistance;

  public thirdPersonPitchDeg = 22;
  public targetThirdPersonPitchDeg = 22;
  public thirdPersonDistance: number = CONFIG.camera.thirdPersonDefaultDistance;
  public targetThirdPersonDistance: number = CONFIG.camera.thirdPersonDefaultDistance;
  private springArmCurrentDist: number = CONFIG.camera.thirdPersonDefaultDistance;

  public firstPersonPitchRad = 0;
  public targetFirstPersonPitchRad = 0;

  private settings: CameraSettings = {
    mode: 'overhead',
    rotationSpeed: 1.0,
    zoomSpeed: 1.0,
    fov: 62,
    invertY: false,
    headBob: true,
    pointerLockFirstPerson: false,
  };

  // Smooth transition state (~0.6s blend between views)
  private blendElapsed = 1;
  private blendDuration: number = CONFIG.camera.transitionDurationSec;
  private blendFromPos = new THREE.Vector3();
  private blendFromLook = new THREE.Vector3();
  private firstPersonZoom = 0;
  private blendFromFov: number = CONFIG.camera.overheadFov;
  private currentLookAt = new THREE.Vector3(0, 1.1, 2.5);

  // Follow & look-ahead smoothing (zero GC pre-allocated vectors)
  private followX: number = CONFIG.player.spawnX;
  private followY = 0;
  private followZ: number = CONFIG.player.spawnZ;
  private lookAheadX = 0;
  private lookAheadZ = 0;

  private readonly wallHit = new THREE.Vector3();
  private readonly _raycaster = new THREE.Raycaster();
  private readonly _rayOrigin = new THREE.Vector3();
  private readonly _rayDir = new THREE.Vector3();
  private readonly _rayMeshes: THREE.Object3D[] = [];
  private readonly _desiredPos = new THREE.Vector3();
  private readonly _desiredLook = new THREE.Vector3();
  private readonly _blendedPos = new THREE.Vector3();
  private readonly _blendedLook = new THREE.Vector3();
  private readonly _camQuat = new THREE.Quaternion();
  private readonly _euler = new THREE.Euler(0, 0, 0, 'YXZ');

  // View-switch banner label (shown for ~1.3s)
  public viewLabelText: string | null = null;
  private viewLabelTimer = 0;

  // First-person viewmodel hands & held tool
  private readonly mats: MaterialLibrary;
  private readonly fpRightHand = new THREE.Group();
  private readonly fpLeftHand = new THREE.Group();
  private readonly fpToolAnchor = new THREE.Group();
  private readonly fpLanternGroup = new THREE.Group();
  private readonly fpMeshCache = new Map<ItemKind, THREE.Group>();
  private fpHeldKind: ItemKind | null = null;
  private fpHeldMesh: THREE.Group | null = null;
  private walkBobPhase = 0;

  constructor(camera: THREE.PerspectiveCamera, mats: MaterialLibrary) {
    this.camera = camera;
    this.mats = mats;
    this._raycaster.camera = camera;
    this.buildFirstPersonRig();
    this.camera.add(this.firstPersonRig);
    this.firstPersonRig.visible = false;
  }

  private collectSolidObstacles(roots: readonly THREE.Object3D[]): THREE.Object3D[] {
    this._rayMeshes.length = 0;
    const visit = (obj: THREE.Object3D) => {
      if (!obj.visible || obj.userData?.ignoreCameraCollision) return;
      // Never raycast Sprites, Points, Lines, or large InstancedMeshes (grass/foliage/wildlife)
      if (
        obj instanceof THREE.Sprite ||
        obj instanceof THREE.Points ||
        obj instanceof THREE.Line ||
        obj instanceof THREE.InstancedMesh
      ) {
        return;
      }
      if (obj instanceof THREE.Mesh) {
        const mat = obj.material;
        const isTransparent = Array.isArray(mat)
          ? mat.every((m) => m && m.transparent)
          : Boolean(mat && mat.transparent);
        if (!isTransparent) {
          this._rayMeshes.push(obj);
        }
      }
      const children = obj.children;
      for (let i = 0; i < children.length; i++) {
        visit(children[i]);
      }
    };
    for (let i = 0; i < roots.length; i++) {
      visit(roots[i]);
    }
    return this._rayMeshes;
  }

  private buildFirstPersonRig(): void {
    const { geo } = this.mats;
    const gloveMat = this.mats.getFlatMaterial(0xc28f58, 0.88);
    const sleeveMat = this.mats.barnRed;
    const cuffMat = this.mats.getFlatMaterial(0xdfa65b, 0.85);

    // Right forearm + gloved hand holding tool/item
    this.fpRightHand.position.set(0.36, -0.34, -0.58);
    const rSleeve = new THREE.Mesh(geo.box(0.11, 0.11, 0.28), sleeveMat);
    rSleeve.position.set(0.03, -0.05, 0.22);
    const rCuff = new THREE.Mesh(geo.box(0.12, 0.12, 0.06), cuffMat);
    rCuff.position.set(0.02, -0.04, 0.08);
    const rGlove = new THREE.Mesh(geo.box(0.1, 0.095, 0.14), gloveMat);
    rGlove.position.set(0, -0.02, -0.02);
    this.fpRightHand.add(rSleeve, rCuff, rGlove);

    this.fpToolAnchor.position.set(-0.02, 0.02, -0.08);
    this.fpRightHand.add(this.fpToolAnchor);
    this.firstPersonRig.add(this.fpRightHand);

    // Left forearm + gloved hand (holds lantern when lit or balances)
    this.fpLeftHand.position.set(-0.38, -0.38, -0.56);
    const lSleeve = new THREE.Mesh(geo.box(0.11, 0.11, 0.28), sleeveMat);
    lSleeve.position.set(-0.03, -0.05, 0.22);
    const lCuff = new THREE.Mesh(geo.box(0.12, 0.12, 0.06), cuffMat);
    lCuff.position.set(-0.02, -0.04, 0.08);
    const lGlove = new THREE.Mesh(geo.box(0.1, 0.095, 0.14), gloveMat);
    lGlove.position.set(0, -0.02, -0.02);
    this.fpLeftHand.add(lSleeve, lCuff, lGlove);

    // First-person warm lantern in left hand when lit
    const cage = new THREE.Mesh(geo.cylinder(0.075, 0.07, 0.18, 6), this.mats.metalDark);
    cage.position.set(0.02, 0.06, -0.08);
    const glass = new THREE.Mesh(geo.cylinder(0.058, 0.055, 0.13, 6), this.mats.lanternGlow);
    glass.position.set(0.02, 0.06, -0.08);
    const cap = new THREE.Mesh(geo.cone(0.09, 0.06, 6), this.mats.metalDark);
    cap.position.set(0.02, 0.18, -0.08);
    this.fpLanternGroup.add(cage, glass, cap);
    this.fpLanternGroup.visible = false;
    this.fpLeftHand.add(this.fpLanternGroup);
    this.firstPersonRig.add(this.fpLeftHand);

    // Keep FP rig clean without casting distracting shadows onto the world
    this.firstPersonRig.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = false;
        obj.receiveShadow = false;
      }
    });
  }

  public applySettings(next: CameraSettings, announceMode = false): void {
    const modeChanged = next.mode !== this.mode;
    this.settings = { ...next };
    if (modeChanged) {
      this.setMode(next.mode, announceMode);
    }
  }

  public setMode(nextMode: CameraViewMode, showLabel = true, alignYaw?: number): void {
    if (this.mode === nextMode) {
      if (showLabel) {
        this.viewLabelText = CAMERA_MODE_LABELS[nextMode];
        this.viewLabelTimer = 1.35;
      }
      return;
    }

    // Snapshot current camera state to blend smoothly over ~0.6s
    this.blendFromPos.copy(this.camera.position);
    this.blendFromLook.copy(this.currentLookAt);
    this.blendFromFov = this.camera.fov;
    this.blendElapsed = 0;

    // When entering third-person or first-person from overhead, orient gently behind player facing
    if (alignYaw !== undefined && this.mode === 'overhead' && nextMode !== 'overhead') {
      // Player yaw=0 faces +Z, camera behind player needs yaw = PI - playerYaw? Let's use unified convention:
      // Forward look vector from yaw is (-sin(yaw), -cos(yaw)).
      // Player facing vector is (sin(playerYaw), cos(playerYaw)).
      // So camera looking in player facing direction has yaw = Math.atan2(-sin(pYaw), -cos(pYaw)) = pYaw + PI.
      this.targetYaw = alignYaw + Math.PI;
      this.yaw = this.targetYaw;
    }

    this.mode = nextMode;
    this.settings.mode = nextMode;

    if (showLabel) {
      this.viewLabelText = CAMERA_MODE_LABELS[nextMode];
      this.viewLabelTimer = 1.35;
    }
  }

  public cycleMode(direction: 1 | -1, alignYaw?: number): CameraViewMode {
    const idx = MODE_ORDER.indexOf(this.mode);
    const nextIdx = (idx + direction + MODE_ORDER.length) % MODE_ORDER.length;
    const next = MODE_ORDER[nextIdx];
    this.setMode(next, true, alignYaw);
    return next;
  }

  public snapToTarget(x: number, y: number, z: number): void {
    this.followX = x;
    this.followY = y;
    this.followZ = z;
    this.lookAheadX = 0;
    this.lookAheadZ = 0;
    this.blendElapsed = this.blendDuration;
  }

  public getCameraYaw(): number {
    return this.yaw;
  }

  public getForwardDirection(out: THREE.Vector3): THREE.Vector3 {
    this.camera.getWorldDirection(out);
    return out;
  }

  public updateTitleOrbit(dt: number, elapsed: number, focusX: number, focusZ: number): void {
    this.firstPersonRig.visible = false;
    const angle = elapsed * CONFIG.camera.titleOrbitSpeed;
    const tx = focusX + Math.sin(angle) * CONFIG.camera.titleOrbitRadius;
    const tz = focusZ + Math.cos(angle) * CONFIG.camera.titleOrbitRadius;
    const ty = CONFIG.camera.titleOrbitHeight;
    this.camera.position.set(
      dampScalar(this.camera.position.x, tx, 2.5, dt),
      dampScalar(this.camera.position.y, ty, 2.5, dt),
      dampScalar(this.camera.position.z, tz, 2.5, dt)
    );
    this.currentLookAt.set(focusX, 1.2, focusZ);
    this.camera.lookAt(this.currentLookAt);
    if (Math.abs(this.camera.fov - CONFIG.camera.overheadFov) > 0.05) {
      this.camera.fov = dampScalar(this.camera.fov, CONFIG.camera.overheadFov, 5, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  public update(ctx: CameraUpdateContext): void {
    const { dt } = ctx;

    // Tick temporary view switch toast label
    if (this.viewLabelTimer > 0) {
      this.viewLabelTimer -= dt;
      if (this.viewLabelTimer <= 0) {
        this.viewLabelText = null;
      }
    }

    // 1. Orbit & look input (works smoothly in all 3 modes with damping)
    const rotMult = this.settings.rotationSpeed;
    const zoomMult = this.settings.zoomSpeed;
    const invertYSign = this.settings.invertY ? -1 : 1;

    if (ctx.orbitKeyDir !== 0) {
      this.targetYaw -= ctx.orbitKeyDir * CONFIG.camera.keyOrbitSpeedRad * rotMult * dt;
    }

    if (ctx.orbitDx !== 0) {
      this.targetYaw -= ctx.orbitDx * CONFIG.camera.mouseOrbitSensitivity * rotMult;
    }

    if (ctx.orbitDy !== 0) {
      const pitchStepDeg = ctx.orbitDy * 0.22 * rotMult * invertYSign;
      if (this.mode === 'overhead') {
        this.targetOverheadPitchDeg = THREE.MathUtils.clamp(
          this.targetOverheadPitchDeg + pitchStepDeg,
          CONFIG.camera.minOverheadTiltDeg,
          CONFIG.camera.maxOverheadTiltDeg
        );
      } else if (this.mode === 'third_person') {
        this.targetThirdPersonPitchDeg = THREE.MathUtils.clamp(
          this.targetThirdPersonPitchDeg + pitchStepDeg,
          CONFIG.camera.thirdPersonMinPitchDeg,
          CONFIG.camera.thirdPersonMaxPitchDeg
        );
      } else {
        const maxRad = THREE.MathUtils.degToRad(CONFIG.camera.firstPersonMaxPitchDeg);
        this.targetFirstPersonPitchRad = THREE.MathUtils.clamp(
          this.targetFirstPersonPitchRad - ctx.orbitDy * CONFIG.camera.mouseOrbitSensitivity * rotMult * invertYSign,
          -maxRad,
          maxRad
        );
      }
    }

    // Wheel zoom for Overhead and Third-person
    if (ctx.wheelDelta !== 0) {
      if (this.mode === 'overhead') {
        this.targetOverheadDistance = THREE.MathUtils.clamp(
          this.targetOverheadDistance + ctx.wheelDelta * CONFIG.camera.zoomStep * zoomMult,
          CONFIG.camera.minDistance,
          CONFIG.camera.maxDistance
        );
      } else if (this.mode === 'third_person') {
        this.targetThirdPersonDistance = THREE.MathUtils.clamp(
          this.targetThirdPersonDistance + ctx.wheelDelta * 0.45 * zoomMult,
          CONFIG.camera.thirdPersonMinDistance,
          CONFIG.camera.thirdPersonMaxDistance
        );
      } else {
        this.firstPersonZoom = THREE.MathUtils.clamp(this.firstPersonZoom + ctx.wheelDelta * 4 * zoomMult, -35, 20);
      }
    }

    if(ctx.isDriving&&this.mode==='first_person'){
      const front=ctx.targetYaw+Math.PI
      const delta=this.targetYaw-front
      this.targetYaw=front+THREE.MathUtils.clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-1.047,1.047)*Math.exp(-dt*1.8)
      this.targetFirstPersonPitchRad=THREE.MathUtils.clamp(this.targetFirstPersonPitchRad,-.52,.52)*Math.exp(-dt)
    }
    // Damped orbital angles & zoom distances
    const orbitLambda = CONFIG.camera.orbitDamping;
    this.yaw = dampAngle(this.yaw, this.targetYaw, orbitLambda, dt);
    this.overheadPitchDeg = dampScalar(this.overheadPitchDeg, this.targetOverheadPitchDeg, orbitLambda, dt);
    this.thirdPersonPitchDeg = dampScalar(this.thirdPersonPitchDeg, this.targetThirdPersonPitchDeg, orbitLambda, dt);
    this.firstPersonPitchRad = dampScalar(this.firstPersonPitchRad, this.targetFirstPersonPitchRad, orbitLambda * 1.4, dt);
    this.overheadDistance = dampScalar(this.overheadDistance, this.targetOverheadDistance, CONFIG.camera.zoomDamping, dt);
    this.thirdPersonDistance = dampScalar(this.thirdPersonDistance, this.targetThirdPersonDistance, CONFIG.camera.zoomDamping, dt);

    // 2. Smooth player follow anchor (player moves FIRST, camera follows SECOND in same frame)
    const followLambda = Math.max(3, ctx.followSmoothness);
    this.followX = dampScalar(this.followX, ctx.targetX, followLambda, dt);
    this.followY = dampScalar(this.followY, ctx.targetY, followLambda, dt);
    this.followZ = dampScalar(this.followZ, ctx.targetZ, followLambda, dt);

    const lookFactor = ctx.isDriving ? CONFIG.vehicles.drivingLookAhead : CONFIG.camera.lookAheadFactor;
    this.lookAheadX = dampScalar(this.lookAheadX, ctx.targetVelX * lookFactor, CONFIG.camera.lookAheadDamping, dt);
    this.lookAheadZ = dampScalar(this.lookAheadZ, ctx.targetVelZ * lookFactor, CONFIG.camera.lookAheadDamping, dt);

    // 3. Compute desired camera position, look target, and FOV for active mode
    let targetFov: number = this.settings.fov;

    if (this.mode === 'overhead') {
      targetFov = THREE.MathUtils.clamp(this.settings.fov - 16, 40, 72);
      const speedExtra = ctx.isDriving
        ? CONFIG.vehicles.drivingZoomOffset +
          Math.min(7.5, ctx.drivingSpeedKmh * CONFIG.vehicles.speedZoomFactor)
        : 0;
      const dist = this.overheadDistance + speedExtra;
      const tiltRad = THREE.MathUtils.degToRad(this.overheadPitchDeg);
      const horizDist = Math.cos(tiltRad) * dist;
      const vertDist = Math.sin(tiltRad) * dist;

      const focusX = this.followX + this.lookAheadX;
      const focusZ = this.followZ + this.lookAheadZ;
      const focusY = this.followY + 0.9;

      this._desiredLook.set(focusX, focusY, focusZ);
      this._desiredPos.set(
        focusX + Math.sin(this.yaw) * horizDist,
        focusY + vertDist,
        focusZ + Math.cos(this.yaw) * horizDist
      );
    } else if (this.mode === 'third_person') {
      targetFov = THREE.MathUtils.clamp(this.settings.fov, 50, 90);
      const pitchRad = THREE.MathUtils.degToRad(this.thirdPersonPitchDeg);
      const desiredDist = this.thirdPersonDistance + (ctx.isDriving ? 2.4 : 0);
      const shoulderY = this.followY + (ctx.isDriving ? 2.15 : 1.55);

      // Right vector relative to camera yaw so we get a pleasant subtle over-the-shoulder framing
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);
      const shoulderOffset = ctx.isDriving ? 0 : CONFIG.camera.thirdPersonShoulderOffset;

      const pivotX = this.followX + rightX * shoulderOffset;
      const pivotY = shoulderY;
      const pivotZ = this.followZ + rightZ * shoulderOffset;

      const horiz = Math.cos(pitchRad);
      const dirX = Math.sin(this.yaw) * horiz;
      const dirY = Math.sin(pitchRad);
      const dirZ = Math.cos(this.yaw) * horiz;

      // Spring-arm raycast to pull camera closer if a solid wall, building, or tree blocks sightline
      let clippedDist = desiredDist;
      if (ctx.obstacleMeshes.length > 0) {
        const solidMeshes = this.collectSolidObstacles(ctx.obstacleMeshes);
        if (solidMeshes.length > 0) {
          this._raycaster.camera = this.camera;
          this._rayOrigin.set(pivotX, pivotY, pivotZ);
          this._rayDir.set(dirX, dirY, dirZ).normalize();
          this._raycaster.set(this._rayOrigin, this._rayDir);
          this._raycaster.near = 0.35;
          this._raycaster.far = desiredDist + 0.45;
          const hits = this._raycaster.intersectObjects(solidMeshes, false);
          for (const h of hits) {
            if (h.distance > 0.35 && h.distance < clippedDist) {
              clippedDist = Math.max(1.25, h.distance - 0.38);
              break;
            }
          }
        }
      }

      if (ctx.cityWalls) {
        this._rayOrigin.set(pivotX,pivotY,pivotZ);
        this._rayDir.set(dirX,dirY,dirZ).normalize();
        const ray=this._raycaster.ray.set(this._rayOrigin,this._rayDir);
        for (const box of ctx.cityWalls) {
          if (ray.intersectBox(box,this.wallHit)) {
            clippedDist = Math.min(clippedDist,Math.max(.52,this.wallHit.distanceTo(this._rayOrigin)-.23));
          }
        }
        this.springArmCurrentDist=Math.min(this.springArmCurrentDist,clippedDist);
      }
      // Snap inward quickly on obstacle hit, ease outward smoothly when clear
      const armLambda = clippedDist < this.springArmCurrentDist ? 22 : 8;
      this.springArmCurrentDist = dampScalar(this.springArmCurrentDist, clippedDist, armLambda, dt);

      const camX = pivotX + dirX * this.springArmCurrentDist;
      const camZ = pivotZ + dirZ * this.springArmCurrentDist;
      const groundAtCam = ctx.groundHeightAt(camX, camZ);
      const camY = Math.max(groundAtCam + 0.55, pivotY + dirY * this.springArmCurrentDist);

      this._desiredPos.set(camX, camY, camZ);
      // Look slightly ahead of the character in the camera forward direction
      this._desiredLook.set(
        pivotX - Math.sin(this.yaw) * 3.5,
        pivotY - Math.sin(pitchRad) * 0.45,
        pivotZ - Math.cos(this.yaw) * 3.5
      );
    } else {
      // First-person view at eye height
      targetFov = THREE.MathUtils.clamp(this.settings.fov + 8 + this.firstPersonZoom, 30, 95);
      if (ctx.targetSpeed > 0.35 && !ctx.isDriving) {
        this.walkBobPhase += dt * (ctx.targetSpeed * 1.65);
      }
      const bobWeight = this.settings.headBob && !ctx.isDriving ? Math.min(1, ctx.targetSpeed / 5.0) : 0;
      const bobY = Math.sin(this.walkBobPhase * 2) * 0.055 * bobWeight;
      const bobX = Math.cos(this.walkBobPhase) * 0.03 * bobWeight;

      const eyeY =
        ctx.targetY + (ctx.isDriving ? 2.05 : CONFIG.camera.firstPersonEyeHeight) + bobY;
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);

      const eyeX = ctx.targetX + rightX * bobX;
      const eyeZ = ctx.targetZ + rightZ * bobX;

      this._desiredPos.set(eyeX, eyeY, eyeZ);

      // Look direction from yaw and firstPersonPitchRad
      const cosP = Math.cos(this.firstPersonPitchRad);
      const lookX = eyeX - Math.sin(this.yaw) * cosP * 6.0;
      const lookY = eyeY + Math.sin(this.firstPersonPitchRad) * 6.0;
      const lookZ = eyeZ - Math.cos(this.yaw) * cosP * 6.0;
      this._desiredLook.set(lookX, lookY, lookZ);
    }

    // 4. Smooth ~0.6s view transition blend
    if (this.blendElapsed < this.blendDuration) {
      this.blendElapsed = Math.min(this.blendDuration, this.blendElapsed + dt);
      const rawT = this.blendElapsed / this.blendDuration;
      const smoothT = rawT * rawT * (3 - 2 * rawT);

      this._blendedPos.lerpVectors(this.blendFromPos, this._desiredPos, smoothT);
      this._blendedLook.lerpVectors(this.blendFromLook, this._desiredLook, smoothT);
      this.camera.position.copy(this._blendedPos);
      this.currentLookAt.copy(this._blendedLook);
      this.camera.lookAt(this.currentLookAt);

      const nextFov = THREE.MathUtils.lerp(this.blendFromFov, targetFov, smoothT);
      if (Math.abs(this.camera.fov - nextFov) > 0.02) {
        this.camera.fov = nextFov;
        this.camera.updateProjectionMatrix();
      }
    } else {
      this.camera.position.copy(this._desiredPos);
      this.currentLookAt.copy(this._desiredLook);
      if (this.mode === 'first_person') {
        this._euler.set(this.firstPersonPitchRad, this.yaw, 0, 'YXZ');
        this._camQuat.setFromEuler(this._euler);
        this.camera.quaternion.copy(this._camQuat);
      } else {
        this.camera.lookAt(this.currentLookAt);
      }

      if (Math.abs(this.camera.fov - targetFov) > 0.04) {
        this.camera.fov = dampScalar(this.camera.fov, targetFov, 7, dt);
        this.camera.updateProjectionMatrix();
      }
    }

    // 5. Update first-person hands & tool rig
    const showFpRig =
      this.mode === 'first_person' &&
      !ctx.isDriving &&
      this.blendElapsed >= this.blendDuration * 0.65;
    this.firstPersonRig.visible = showFpRig;
    if (showFpRig) {
      this.updateFirstPersonRig(ctx);
    }
  }

  private updateFirstPersonRig(ctx: CameraUpdateContext): void {
    // Sync held tool/item mesh
    if (this.fpHeldKind !== ctx.heldItem) {
      if (this.fpHeldMesh) {
        this.fpHeldMesh.visible = false;
        this.fpHeldMesh = null;
      }
      this.fpHeldKind = ctx.heldItem;
      if (ctx.heldItem) {
        let mesh = this.fpMeshCache.get(ctx.heldItem);
        if (!mesh) {
          mesh = buildItemMesh(ctx.heldItem, this.mats);
          mesh.scale.setScalar(0.56);
          mesh.rotation.set(-0.32, Math.PI * 0.85, 0.14);
          mesh.position.set(0, -0.08, -0.04);
          mesh.traverse((o) => {
            if (o instanceof THREE.Mesh) {
              o.castShadow = false;
              o.receiveShadow = false;
            }
          });
          this.fpToolAnchor.add(mesh);
          this.fpMeshCache.set(ctx.heldItem, mesh);
        }
        mesh.visible = true;
        this.fpHeldMesh = mesh;
      }
    }

    const bobWeight = this.settings.headBob ? Math.min(1, ctx.targetSpeed / 5.0) : 0;
    const swayX = Math.cos(this.walkBobPhase) * 0.022 * bobWeight;
    const swayY = Math.abs(Math.sin(this.walkBobPhase)) * 0.028 * bobWeight;
    const idleFloat = Math.sin(ctx.elapsed * 2.1) * 0.008;

    let animRotX = 0;
    let animRotZ = 0;
    let animPosZ = 0;
    let animPosY = 0;

    if (ctx.toolAnimProgress >= 0 && ctx.toolAnimProgress <= 1) {
      const u = ctx.toolAnimProgress;
      const env = Math.sin(u * Math.PI);
      if (ctx.toolAnimStyle === 'dig') {
        animRotX = -env * 0.95;
        animPosZ = -env * 0.16;
        animPosY = -env * 0.12;
      } else if (ctx.toolAnimStyle === 'chainsaw') {
        animRotX = -0.25 + Math.sin(u * Math.PI * 12) * 0.08;
        animPosZ = -0.14 + Math.cos(u * Math.PI * 16) * 0.02;
      } else if (ctx.toolAnimStyle === 'pour') {
        animRotX = -env * 0.65;
        animRotZ = env * 0.42;
      } else {
        animRotX = u < 0.35 ? (u / 0.35) * 0.45 : 0.45 - ((u - 0.35) / 0.65) * 1.45;
        animRotZ = env * 0.28;
        animPosZ = -env * 0.12;
      }
    }

    this.fpRightHand.position.set(
      0.35 + swayX,
      -0.33 - swayY + idleFloat + animPosY,
      -0.56 + animPosZ
    );
    this.fpRightHand.rotation.set(animRotX, 0, animRotZ);

    // Left hand raises smoothly when holding the glowing lantern
    this.fpLanternGroup.visible = ctx.lanternOn;
    const leftY = ctx.lanternOn ? -0.26 : -0.44;
    this.fpLeftHand.position.set(-0.36 - swayX * 0.7, leftY - swayY * 0.7 - idleFloat, -0.54);
    this.fpLeftHand.rotation.set(ctx.lanternOn ? 0.12 : -0.15, 0, 0);
  }
}
