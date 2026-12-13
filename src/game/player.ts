import * as THREE from 'three';
import { CONFIG, type Collider, type ItemKind } from './config';
import type { MaterialLibrary } from './materials';
import { buildItemMesh } from './items';
import { dampAngle, dampScalar, moveWithSliding } from './physics';

/**
 * Articulated Low-Poly Farmer Character (Stage 2 Smooth Movement & Joint Hierarchy).
 * Hierarchy of anatomical joint pivots:
 *   root -> hipsPivot -> torsoPivot -> headPivot (straw hat)
 *                                   -> leftShoulderPivot -> leftElbowPivot (hand)
 *                                   -> rightShoulderPivot -> rightElbowPivot (hand)
 *                                   -> carryAnchor
 *                     -> leftHipPivot -> leftKneePivot (boot)
 *                     -> rightHipPivot -> rightKneePivot (boot)
 * Every rotation pivots cleanly from its joint, walk/run cycle is driven by real ground
 * distance travelled with smooth idle/walk/run/carry blend weights and ~0.2s stop easing.
 */
export class PlayerController {
  public readonly root = new THREE.Group();
  public x: number = CONFIG.player.spawnX;
  public y = 0;
  public z: number = CONFIG.player.spawnZ;
  public vx = 0;
  public vz = 0;
  public yaw = 0; // Facing +Z (into open yard from farmhouse porch)
  public speed = 0;

  // Anatomical joint pivots
  private readonly hipsPivot = new THREE.Group();
  private readonly torsoPivot = new THREE.Group();
  private readonly headPivot = new THREE.Group();
  private readonly leftHipPivot = new THREE.Group();
  private readonly rightHipPivot = new THREE.Group();
  private readonly leftKneePivot = new THREE.Group();
  private readonly rightKneePivot = new THREE.Group();
  private readonly leftShoulderPivot = new THREE.Group();
  private readonly rightShoulderPivot = new THREE.Group();
  private readonly leftElbowPivot = new THREE.Group();
  private readonly rightElbowPivot = new THREE.Group();
  private readonly carryAnchor = new THREE.Group();
  private readonly rightHandAnchor = new THREE.Group();
  private readonly shadowDisc: THREE.Mesh;

  private readonly mats: MaterialLibrary;
  private readonly heldMeshCache = new Map<ItemKind, THREE.Group>();
  private heldMesh: THREE.Group | null = null;
  private heldKind: ItemKind | null = null;
  private heldIsSingleHandTool = false;

  // Animation state & smooth blend weights
  private stridePhase = 0;
  private idleTime = 0;
  private stepAccum = 0;
  private moveWeight = 0; // 0 = idle, 1 = full locomotion
  private runWeight = 0; // 0 = walk, 1 = run
  private carryWeight = 0; // 0 = empty hands, 1 = carrying two-hand item

  // Smooth ~0.48s tool-use action animation (layered onto arm & torso pivots)
  private toolAnimTimer = -1;
  private toolAnimStyle: 'swing' | 'pour' | 'scatter' | 'slash' = 'swing';

  // Smoothed joint angles for soft ~0.2s return-to-idle easing
  private curLeftHipX = 0;
  private curRightHipX = 0;
  private curLeftKneeX = 0;
  private curRightKneeX = 0;
  private curLeftArmX = 0;
  private curRightArmX = 0;
  private curLeftArmZ = 0.06;
  private curRightArmZ = -0.06;
  private curLeftElbowX = -0.08;
  private curRightElbowX = -0.08;
  private curTorsoPitch = 0;
  private curTorsoTwist = 0;
  private curTorsoRoll = 0;
  private curHipBob = 0;

  private hopTimer = -1;
  private squashX = 1;
  private squashY = 1;

  private readonly moveOut = { x: 0, z: 0 };

  constructor(mats: MaterialLibrary) {
    this.mats = mats;
    this.root.name = 'player-farmer';

    const { geo } = mats;

    // Soft round shadow blob staying flat on the ground beneath the character
    this.shadowDisc = new THREE.Mesh(geo.circle(0.76, 18), mats.contactShadow);
    this.shadowDisc.rotation.x = -Math.PI / 2;
    this.shadowDisc.position.y = 0.038;
    this.shadowDisc.renderOrder = 2;
    this.shadowDisc.castShadow = false;
    this.shadowDisc.receiveShadow = false;
    this.root.add(this.shadowDisc);

    // 1. HIPS PIVOT (Pelvis height = 0.72m)
    this.hipsPivot.position.set(0, 0.72, 0);
    this.root.add(this.hipsPivot);

    const pelvis = new THREE.Mesh(geo.box(0.62, 0.22, 0.38), mats.denim);
    pelvis.castShadow = true;
    pelvis.receiveShadow = true;
    this.hipsPivot.add(pelvis);

    // 2. LEGS (Hip -> Upper Leg -> Knee -> Lower Leg + Boot)
    const upperLegGeo = geo.box(0.22, 0.34, 0.23);
    const lowerLegGeo = geo.box(0.19, 0.22, 0.2);
    const bootGeo = geo.box(0.22, 0.16, 0.32);
    const buildArticulatedLeg = (
      xOff: number,
      hipPivot: THREE.Group,
      kneePivot: THREE.Group
    ) => {
      hipPivot.position.set(xOff, -0.04, 0);
      const upperLeg = new THREE.Mesh(upperLegGeo, mats.denim);
      upperLeg.position.y = -0.17;
      upperLeg.castShadow = true;
      hipPivot.add(upperLeg);

      kneePivot.position.set(0, -0.34, 0);
      const lowerLeg = new THREE.Mesh(lowerLegGeo, mats.denim);
      lowerLeg.position.y = -0.11;
      lowerLeg.castShadow = true;
      kneePivot.add(lowerLeg);

      const boot = new THREE.Mesh(bootGeo, mats.boots);
      boot.position.set(0, -0.26, 0.04);
      boot.castShadow = true;
      kneePivot.add(boot);

      hipPivot.add(kneePivot);
      this.hipsPivot.add(hipPivot);
    };
    buildArticulatedLeg(-0.16, this.leftHipPivot, this.leftKneePivot);
    buildArticulatedLeg(0.16, this.rightHipPivot, this.rightKneePivot);

    // 3. TORSO PIVOT (Waist joint slightly above pelvis)
    this.torsoPivot.position.set(0, 0.1, 0);
    this.hipsPivot.add(this.torsoPivot);

    const shirt = new THREE.Mesh(geo.box(0.64, 0.56, 0.36), mats.barnRed);
    shirt.position.y = 0.28;
    shirt.castShadow = true;
    shirt.receiveShadow = true;
    this.torsoPivot.add(shirt);

    const bib = new THREE.Mesh(geo.box(0.36, 0.34, 0.06), mats.denim);
    bib.position.set(0, 0.24, 0.19);
    this.torsoPivot.add(bib);

    const strapGeo = geo.box(0.08, 0.24, 0.39);
    for (const sx of [-0.14, 0.14]) {
      const strap = new THREE.Mesh(strapGeo, mats.denim);
      strap.position.set(sx, 0.45, 0);
      this.torsoPivot.add(strap);
    }

    const btnGeo = geo.box(0.055, 0.055, 0.04);
    for (const bx of [-0.12, 0.12]) {
      const btn = new THREE.Mesh(btnGeo, mats.tractorYellow);
      btn.position.set(bx, 0.36, 0.22);
      this.torsoPivot.add(btn);
    }

    // 4. ARMS (Shoulder -> Upper Arm -> Elbow -> Forearm + Hand)
    const upperArmGeo = geo.box(0.18, 0.28, 0.19);
    const forearmGeo = geo.box(0.15, 0.2, 0.16);
    const handGeo = geo.box(0.15, 0.12, 0.15);
    const buildArticulatedArm = (
      xOff: number,
      shoulderPivot: THREE.Group,
      elbowPivot: THREE.Group
    ) => {
      shoulderPivot.position.set(xOff, 0.49, 0);
      const upperArm = new THREE.Mesh(upperArmGeo, mats.barnRed);
      upperArm.position.y = -0.14;
      upperArm.castShadow = true;
      shoulderPivot.add(upperArm);

      elbowPivot.position.set(0, -0.28, 0);
      const forearm = new THREE.Mesh(forearmGeo, mats.skinTones[0]);
      forearm.position.y = -0.1;
      forearm.castShadow = true;
      elbowPivot.add(forearm);

      const hand = new THREE.Mesh(handGeo, mats.skinTones[0]);
      hand.position.y = -0.22;
      elbowPivot.add(hand);

      shoulderPivot.add(elbowPivot);
      this.torsoPivot.add(shoulderPivot);
    };
    buildArticulatedArm(-0.42, this.leftShoulderPivot, this.leftElbowPivot);
    buildArticulatedArm(0.42, this.rightShoulderPivot, this.rightElbowPivot);

    // Carry anchor in front of chest/hands (+Z local forward) for two-hand items
    this.carryAnchor.position.set(0, 0.18, 0.56);
    this.torsoPivot.add(this.carryAnchor);

    // Right-hand grip anchor attached directly to the right forearm/hand for tools
    this.rightHandAnchor.position.set(0, -0.22, 0.08);
    this.rightElbowPivot.add(this.rightHandAnchor);

    // 5. HEAD PIVOT (Neck joint at top of torso)
    this.headPivot.position.set(0, 0.58, 0);
    this.torsoPivot.add(this.headPivot);

    const head = new THREE.Mesh(geo.box(0.44, 0.42, 0.42), mats.skinTones[0]);
    head.position.y = 0.21;
    head.castShadow = true;
    this.headPivot.add(head);

    const eyeGeo = geo.box(0.06, 0.07, 0.04);
    for (const ex of [-0.1, 0.1]) {
      const eye = new THREE.Mesh(eyeGeo, mats.tireRubber);
      eye.position.set(ex, 0.24, 0.21);
      this.headPivot.add(eye);
    }

    // Wide-brimmed straw hat with red ribbon band
    const brim = new THREE.Mesh(geo.cylinder(0.55, 0.59, 0.06, 10), mats.strawHat);
    brim.position.y = 0.42;
    brim.castShadow = true;
    this.headPivot.add(brim);

    const crown = new THREE.Mesh(geo.cylinder(0.25, 0.31, 0.24, 9), mats.strawHat);
    crown.position.y = 0.55;
    crown.castShadow = true;
    this.headPivot.add(crown);

    const hatBand = new THREE.Mesh(geo.cylinder(0.315, 0.32, 0.06, 9), mats.barnRed);
    hatBand.position.y = 0.46;
    this.headPivot.add(hatBand);

    this.resetPosition();
  }

  public resetPosition(): void {
    this.x = CONFIG.player.spawnX;
    this.y = 0;
    this.z = CONFIG.player.spawnZ;
    this.vx = 0;
    this.vz = 0;
    this.yaw = 0; // Facing south into open starter yard in front of house
    this.speed = 0;
    this.stridePhase = 0;
    this.moveWeight = 0;
    this.runWeight = 0;
    this.hopTimer = -1;
    this.squashX = 1;
    this.squashY = 1;
    this.root.position.set(this.x, 0, this.z);
    this.root.rotation.y = this.yaw;
  }

  public setPosition(x: number, z: number, yaw = 0): void {
    this.x = x;
    this.y = 0;
    this.z = z;
    this.vx = 0;
    this.vz = 0;
    this.yaw = yaw;
    this.speed = 0;
    this.root.position.set(this.x, 0, this.z);
    this.root.rotation.y = this.yaw;
  }

  public setHeldItem(kind: ItemKind | null): void {
    if (this.heldKind === kind) return;
    if (this.heldMesh) {
      this.heldMesh.visible = false;
      this.heldMesh = null;
    }
    this.heldKind = kind;
    const isTool = kind === 'hoe' || kind === 'watering_can' || kind === 'sickle';
    this.heldIsSingleHandTool = isTool;

    if (kind) {
      let mesh = this.heldMeshCache.get(kind);
      if (!mesh) {
        mesh = buildItemMesh(kind, this.mats);
        if (isTool) {
          mesh.scale.setScalar(kind === 'watering_can' ? 0.85 : 0.92);
          if (kind === 'hoe') {
            mesh.rotation.set(Math.PI * 0.44, 0, 0);
            mesh.position.set(0, -0.05, 0.08);
          } else if (kind === 'sickle') {
            mesh.rotation.set(Math.PI * 0.36, 0.25, 0);
            mesh.position.set(0, -0.04, 0.08);
          } else {
            mesh.rotation.set(0.18, 0, 0);
            mesh.position.set(0.05, -0.24, 0.16);
          }
          this.rightHandAnchor.add(mesh);
        } else {
          mesh.scale.setScalar(0.76);
          this.carryAnchor.add(mesh);
        }
        this.heldMeshCache.set(kind, mesh);
      }
      mesh.visible = true;
      this.heldMesh = mesh;
    }
  }

  public triggerToolUse(style: 'swing' | 'pour' | 'scatter' | 'slash'): void {
    this.toolAnimStyle = style;
    this.toolAnimTimer = 0;
  }

  public triggerHop(): void {
    if (this.hopTimer >= 0) return;
    this.hopTimer = 0;
    this.squashX = 0.85;
    this.squashY = 1.18;
  }

  public getFacingVector(): { x: number; z: number } {
    return {
      x: Math.sin(this.yaw),
      z: Math.cos(this.yaw),
    };
  }

  /**
   * Advances smooth acceleration/deceleration velocity, single-pass sliding collision,
   * shortest-angle smooth turning, and distance-driven articulated limb animation.
   * Returns true on footstep beats for procedural Web Audio footsteps.
   */
  public update(
    dt: number,
    moveDirX: number,
    moveDirZ: number,
    magnitude: number,
    sprinting: boolean,
    colliders: readonly Collider[],
    playableRadius: number
  ): boolean {
    let stepped = false;
    this.idleTime += dt;

    // 1. Smooth velocity with acceleration & deceleration (no instant speed jumps)
    const maxSpeed = sprinting ? CONFIG.player.runSpeed : CONFIG.player.walkSpeed;
    const targetVx = magnitude > 0.005 ? moveDirX * maxSpeed * magnitude : 0;
    const targetVz = magnitude > 0.005 ? moveDirZ * maxSpeed * magnitude : 0;
    const accelRate =
      magnitude > 0.005 ? CONFIG.player.acceleration : CONFIG.player.deceleration;

    this.vx = dampScalar(this.vx, targetVx, accelRate, dt);
    this.vz = dampScalar(this.vz, targetVz, accelRate, dt);

    // Clamp tiny residual drift cleanly to zero
    const rawVelLen = Math.hypot(this.vx, this.vz);
    if (magnitude <= 0.005 && rawVelLen < 0.03) {
      this.vx = 0;
      this.vz = 0;
    }

    // 2. Single-pass sliding collision with skin width
    const stepX = this.vx * dt;
    const stepZ = this.vz * dt;
    let actualDist = 0;

    if (Math.abs(stepX) > 1e-6 || Math.abs(stepZ) > 1e-6) {
      const prevX = this.x;
      const prevZ = this.z;
      moveWithSliding(
        prevX,
        prevZ,
        stepX,
        stepZ,
        CONFIG.player.radius,
        colliders,
        playableRadius,
        this.moveOut,
        CONFIG.player.collisionSkinWidth
      );
      const dx = this.moveOut.x - prevX;
      const dz = this.moveOut.z - prevZ;
      actualDist = Math.hypot(dx, dz);
      this.x = this.moveOut.x;
      this.z = this.moveOut.z;
      this.speed = dt > 0 ? actualDist / dt : 0;

      // Sync velocity to resolved slide so colliding walls never fight velocity next frame
      if (dt > 0) {
        this.vx = dx / dt;
        this.vz = dz / dt;
      }
    } else {
      this.speed = 0;
    }

    // 3. Smooth shortest-angle facing turn toward movement direction
    if (magnitude > 0.02 && Math.hypot(moveDirX, moveDirZ) > 0.01) {
      const targetYaw = Math.atan2(moveDirX, moveDirZ);
      this.yaw = dampAngle(this.yaw, targetYaw, CONFIG.player.turnDamping, dt);
    }

    // 4. Distance-driven stride phase (zero moonwalking or foot sliding!)
    // One full cycle = 2*PI radians over ~2.55m walking stride (slightly longer when sprinting)
    const strideLength = 2.45 + this.runWeight * 0.65;
    if (actualDist > 0.0001) {
      this.stridePhase += (actualDist / strideLength) * Math.PI * 2;
      this.stepAccum += actualDist;
      if (this.stepAccum >= strideLength * 0.5) {
        this.stepAccum -= strideLength * 0.5;
        stepped = true;
      }
    }

    // 5. Smooth blend weights (idle <-> walk <-> run, empty <-> carry)
    const targetMoveWeight = Math.min(1, this.speed / (CONFIG.player.walkSpeed * 0.55));
    const targetRunWeight =
      this.speed > CONFIG.player.walkSpeed * 0.9
        ? Math.min(
            1,
            (this.speed - CONFIG.player.walkSpeed * 0.9) /
              (CONFIG.player.runSpeed - CONFIG.player.walkSpeed * 0.9)
          )
        : 0;
    const targetCarryWeight = this.heldKind && !this.heldIsSingleHandTool ? 1 : 0;

    // Ease limbs smoothly (~0.2s) when starting or stopping
    const blendLambda = CONFIG.player.limbResetDamping;
    this.moveWeight = dampScalar(this.moveWeight, targetMoveWeight, blendLambda, dt);
    this.runWeight = dampScalar(this.runWeight, targetRunWeight, 9.0, dt);
    this.carryWeight = dampScalar(this.carryWeight, targetCarryWeight, 11.0, dt);

    // 6. Procedural articulated joint targets
    const sinP = Math.sin(this.stridePhase);
    const cosP = Math.cos(this.stridePhase);

    // Leg swing amplitude increases smoothly from walk -> run
    const legSwingAmp = 0.62 + this.runWeight * 0.34;
    const leftHipTarget = sinP * legSwingAmp * this.moveWeight;
    const rightHipTarget = -sinP * legSwingAmp * this.moveWeight;

    // Knees bend naturally on back/recovery swing (positive X bends lower leg backward)
    const kneeAmp = 0.58 + this.runWeight * 0.5;
    const leftKneeTarget = Math.max(0, -cosP) * kneeAmp * this.moveWeight;
    const rightKneeTarget = Math.max(0, cosP) * kneeAmp * this.moveWeight;

    // Arms swing opposite to legs when free, bend elbows more when running
    const armSwingAmp = 0.54 + this.runWeight * 0.42;
    const freeLeftArmX = -sinP * armSwingAmp * this.moveWeight;
    const freeRightArmX = this.heldIsSingleHandTool
      ? -0.34 + sinP * 0.16 * this.moveWeight
      : sinP * armSwingAmp * this.moveWeight;
    const freeElbowX = (-0.1 - this.runWeight * 0.78) * this.moveWeight - 0.06 * (1 - this.moveWeight);
    const toolElbowRestX = this.heldIsSingleHandTool ? -0.32 : freeElbowX;

    // Carrying pose: both arms smoothly lift forward with bent elbows around two-hand item
    const carryArmX = -0.95 + sinP * 0.08 * this.moveWeight;
    const carryElbowX = -0.42;

    let targetLeftArmX =
      freeLeftArmX * (1 - this.carryWeight) + carryArmX * this.carryWeight;
    let targetRightArmX =
      freeRightArmX * (1 - this.carryWeight) + carryArmX * this.carryWeight;
    let targetLeftArmZ = 0.06 * (1 - this.carryWeight) + 0.24 * this.carryWeight;
    let targetRightArmZ = -0.06 * (1 - this.carryWeight) - 0.24 * this.carryWeight;
    let targetLeftElbowX =
      freeElbowX * (1 - this.carryWeight) + carryElbowX * this.carryWeight;
    let targetRightElbowX =
      toolElbowRestX * (1 - this.carryWeight) + carryElbowX * this.carryWeight;

    // Smooth ~0.48s tool use animation (swing, pour, scatter, slash)
    let toolTorsoPitchAdd = 0;
    let toolTorsoTwistAdd = 0;
    if (this.toolAnimTimer >= 0) {
      this.toolAnimTimer += dt;
      const u = this.toolAnimTimer / CONFIG.player.toolUseDuration;
      if (u >= 1) {
        this.toolAnimTimer = -1;
      } else {
        const envelope = Math.sin(u * Math.PI);
        if (this.toolAnimStyle === 'swing') {
          // Hoe overhead windup (u < 0.35) -> firm downward chop (u > 0.35)
          const wave = u < 0.35 ? -Math.sin((u / 0.35) * Math.PI * 0.5) * 1.45 : -1.45 + Math.sin(((u - 0.35) / 0.65) * Math.PI) * 2.15;
          targetRightArmX = -0.9 + wave;
          targetRightElbowX = -0.35 - envelope * 0.25;
          toolTorsoPitchAdd = envelope * 0.28;
          toolTorsoTwistAdd = (u < 0.35 ? -0.22 : 0.26) * envelope;
        } else if (this.toolAnimStyle === 'pour') {
          // Watering can gentle lift forward and tilt pour
          targetRightArmX = -1.15 * envelope + targetRightArmX * (1 - envelope);
          targetRightElbowX = -0.15;
          targetRightArmZ = -0.18 - envelope * 0.16;
          toolTorsoPitchAdd = envelope * 0.2;
        } else if (this.toolAnimStyle === 'scatter') {
          // Seed scatter sweep side-to-side
          const sweep = Math.sin(u * Math.PI * 2) * 0.55;
          targetRightArmX = -1.05 * envelope;
          targetRightArmZ = -0.25 + sweep;
          targetLeftArmX = -0.85 * envelope;
          toolTorsoPitchAdd = envelope * 0.16;
          toolTorsoTwistAdd = sweep * 0.45;
        } else {
          // Sickle crisp horizontal harvesting slash
          const slash = Math.sin(u * Math.PI) * 1.1;
          targetRightArmX = -1.12 * envelope;
          targetRightArmZ = -0.7 + slash * 1.15;
          targetRightElbowX = -0.45 * envelope;
          toolTorsoTwistAdd = (-0.35 + u * 0.85) * envelope;
          toolTorsoPitchAdd = envelope * 0.22;
        }
      }
    }

    // Torso: forward lean when running, gentle twist while walking, slow breathing & weight shift when idle
    const idleBreath = Math.sin(this.idleTime * 2.1);
    const idleShift = Math.sin(this.idleTime * 1.15);
    const targetTorsoPitch =
      (0.05 + this.runWeight * 0.18) * this.moveWeight +
      idleBreath * 0.018 * (1 - this.moveWeight) +
      toolTorsoPitchAdd;
    const targetTorsoTwist =
      sinP * (0.11 + this.runWeight * 0.07) * this.moveWeight * (1 - this.carryWeight * 0.65) +
      toolTorsoTwistAdd;
    const targetTorsoRoll =
      cosP * 0.03 * this.moveWeight + idleShift * 0.025 * (1 - this.moveWeight);

    // Body bobs up and down twice per full stride (|sin(stridePhase)|)
    const bobAmp = 0.065 + this.runWeight * 0.055;
    const targetHipBob =
      Math.abs(sinP) * bobAmp * this.moveWeight +
      idleBreath * 0.015 * (1 - this.moveWeight);

    // Smoothly damp every joint angle so stopping eases back to idle over ~0.2s
    const jointLambda = CONFIG.player.limbResetDamping;
    this.curLeftHipX = dampScalar(this.curLeftHipX, leftHipTarget, jointLambda, dt);
    this.curRightHipX = dampScalar(this.curRightHipX, rightHipTarget, jointLambda, dt);
    this.curLeftKneeX = dampScalar(this.curLeftKneeX, leftKneeTarget, jointLambda, dt);
    this.curRightKneeX = dampScalar(this.curRightKneeX, rightKneeTarget, jointLambda, dt);
    this.curLeftArmX = dampScalar(this.curLeftArmX, targetLeftArmX, jointLambda, dt);
    this.curRightArmX = dampScalar(this.curRightArmX, targetRightArmX, jointLambda, dt);
    this.curLeftArmZ = dampScalar(this.curLeftArmZ, targetLeftArmZ, jointLambda, dt);
    this.curRightArmZ = dampScalar(this.curRightArmZ, targetRightArmZ, jointLambda, dt);
    this.curLeftElbowX = dampScalar(this.curLeftElbowX, targetLeftElbowX, jointLambda, dt);
    this.curRightElbowX = dampScalar(this.curRightElbowX, targetRightElbowX, jointLambda, dt);
    this.curTorsoPitch = dampScalar(this.curTorsoPitch, targetTorsoPitch, jointLambda, dt);
    this.curTorsoTwist = dampScalar(this.curTorsoTwist, targetTorsoTwist, jointLambda, dt);
    this.curTorsoRoll = dampScalar(this.curTorsoRoll, targetTorsoRoll, jointLambda, dt);
    this.curHipBob = dampScalar(this.curHipBob, targetHipBob, jointLambda, dt);

    // Hop animation arc (F-key vehicle preview)
    let hopY = 0;
    if (this.hopTimer >= 0) {
      this.hopTimer += dt;
      const t = this.hopTimer / CONFIG.player.hopDuration;
      if (t >= 1) {
        this.hopTimer = -1;
        hopY = 0;
        this.squashX = 1.16;
        this.squashY = 0.84;
      } else {
        hopY = Math.sin(t * Math.PI) * CONFIG.player.hopHeight;
      }
    }
    this.y = hopY;

    this.squashX = dampScalar(this.squashX, 1, 14, dt);
    this.squashY = dampScalar(this.squashY, 1, 14, dt);

    // Apply transforms to joint hierarchy
    this.leftHipPivot.rotation.x = this.curLeftHipX;
    this.rightHipPivot.rotation.x = this.curRightHipX;
    this.leftKneePivot.rotation.x = this.curLeftKneeX;
    this.rightKneePivot.rotation.x = this.curRightKneeX;

    this.leftShoulderPivot.rotation.x = this.curLeftArmX;
    this.rightShoulderPivot.rotation.x = this.curRightArmX;
    this.leftShoulderPivot.rotation.z = this.curLeftArmZ;
    this.rightShoulderPivot.rotation.z = this.curRightArmZ;
    this.leftElbowPivot.rotation.x = this.curLeftElbowX;
    this.rightElbowPivot.rotation.x = this.curRightElbowX;

    this.torsoPivot.rotation.set(this.curTorsoPitch, this.curTorsoTwist, this.curTorsoRoll);
    // Subtle breathing chest expansion when idle
    const breathScale = 1 + idleBreath * 0.015 * (1 - this.moveWeight);
    this.torsoPivot.scale.set(breathScale, 1, breathScale);

    // Counter-rotate head so it stays level and stable while torso leans & twists
    this.headPivot.rotation.set(
      -this.curTorsoPitch * 0.72,
      -this.curTorsoTwist * 0.68,
      -this.curTorsoRoll * 0.7
    );

    // Slight lateral weight shift in hips during idle
    const idleHipShiftX = idleShift * 0.025 * (1 - this.moveWeight);
    this.hipsPivot.position.set(idleHipShiftX, 0.72 + hopY + this.curHipBob, 0);
    this.hipsPivot.scale.set(this.squashX, this.squashY, this.squashX);

    // Keep shadow flat on ground; scale gently during hop
    const shadowScale = Math.max(0.55, 1 - hopY * 0.28);
    this.shadowDisc.scale.setScalar(shadowScale);

    this.root.position.set(this.x, 0, this.z);
    this.root.rotation.y = this.yaw;

    return stepped;
  }

  /**
   * Smoothly animates the farmer walking/sliding to the vehicle seat over ~0.4s.
   */
  public setBoardingPose(
    dt: number,
    worldX: number,
    worldY: number,
    worldZ: number,
    targetYaw: number,
    progress: number
  ): void {
    this.x = worldX;
    this.y = worldY;
    this.z = worldZ;
    this.yaw = dampAngle(this.yaw, targetYaw, 14, dt);
    this.speed = 0;
    this.vx = 0;
    this.vz = 0;

    // Smoothly bend hips & arms into seated posture as progress approaches 1
    const seatBlend = Math.max(0, Math.min(1, progress));
    this.leftHipPivot.rotation.x = -1.35 * seatBlend;
    this.rightHipPivot.rotation.x = -1.35 * seatBlend;
    this.leftKneePivot.rotation.x = 1.25 * seatBlend;
    this.rightKneePivot.rotation.x = 1.25 * seatBlend;
    this.leftShoulderPivot.rotation.x = -1.05 * seatBlend;
    this.rightShoulderPivot.rotation.x = -1.05 * seatBlend;
    this.leftElbowPivot.rotation.x = -0.35 * seatBlend;
    this.rightElbowPivot.rotation.x = -0.35 * seatBlend;
    this.torsoPivot.rotation.set(0.06 * seatBlend, 0, 0);
    this.headPivot.rotation.set(0, 0, 0);
    this.hipsPivot.position.set(0, 0.72 * (1 - seatBlend * 0.55), 0);
    this.hipsPivot.scale.set(1, 1, 1);
    this.shadowDisc.visible = seatBlend < 0.35;
    if (this.heldMesh) this.heldMesh.visible = false;

    this.root.position.set(worldX, worldY, worldZ);
    this.root.rotation.y = this.yaw;
  }

  /**
   * Keeps the farmer properly seated in a vehicle cab/seat with hands on the steering wheel.
   * Arms smoothly follow the steering angle when visible in open-cab vehicles.
   */
  public setSeatedInVehicle(
    dt: number,
    seatWorldX: number,
    seatWorldY: number,
    seatWorldZ: number,
    vehicleYaw: number,
    steerAngle: number,
    vehicleRoll: number,
    visible: boolean
  ): void {
    this.x = seatWorldX;
    this.y = seatWorldY;
    this.z = seatWorldZ;
    this.yaw = vehicleYaw;
    this.vx = 0;
    this.vz = 0;
    this.speed = 0;

    this.root.visible = visible;
    this.shadowDisc.visible = false;
    if (this.heldMesh) this.heldMesh.visible = false;

    // Seated legs bent forward with feet resting on pedals
    this.leftHipPivot.rotation.x = -1.42;
    this.rightHipPivot.rotation.x = -1.42;
    this.leftKneePivot.rotation.x = 1.32;
    this.rightKneePivot.rotation.x = 1.32;

    // Arms reach forward onto the wheel and track the steering angle smoothly
    const steerArmDelta = steerAngle * 0.55;
    this.curLeftArmX = dampScalar(this.curLeftArmX, -1.16 + steerArmDelta, 14, dt);
    this.curRightArmX = dampScalar(this.curRightArmX, -1.16 - steerArmDelta, 14, dt);
    this.curLeftArmZ = dampScalar(this.curLeftArmZ, 0.18 + steerAngle * 0.2, 14, dt);
    this.curRightArmZ = dampScalar(this.curRightArmZ, -0.18 + steerAngle * 0.2, 14, dt);
    this.leftShoulderPivot.rotation.x = this.curLeftArmX;
    this.rightShoulderPivot.rotation.x = this.curRightArmX;
    this.leftShoulderPivot.rotation.z = this.curLeftArmZ;
    this.rightShoulderPivot.rotation.z = this.curRightArmZ;
    this.leftElbowPivot.rotation.x = -0.32;
    this.rightElbowPivot.rotation.x = -0.32;

    this.torsoPivot.rotation.set(0.08, steerAngle * 0.22, vehicleRoll * 0.85);
    this.torsoPivot.scale.set(1, 1, 1);
    this.headPivot.rotation.set(-0.06, steerAngle * 0.3, -vehicleRoll * 0.5);
    this.hipsPivot.position.set(0, 0.28, 0);
    this.hipsPivot.scale.set(1, 1, 1);

    this.root.position.set(seatWorldX, seatWorldY, seatWorldZ);
    this.root.rotation.y = vehicleYaw;
  }

  /** Restores standing visuals & shadow disc after exiting a vehicle. */
  public restoreStandingFromVehicle(x: number, z: number, yaw: number): void {
    this.root.visible = true;
    this.shadowDisc.visible = true;
    if (this.heldMesh) this.heldMesh.visible = true;
    this.setPosition(x, z, yaw);
    this.hipsPivot.position.set(0, 0.72, 0);
    this.leftHipPivot.rotation.x = 0;
    this.rightHipPivot.rotation.x = 0;
    this.leftKneePivot.rotation.x = 0;
    this.rightKneePivot.rotation.x = 0;
    this.curLeftHipX = 0;
    this.curRightHipX = 0;
    this.curLeftKneeX = 0;
    this.curRightKneeX = 0;
  }
}
