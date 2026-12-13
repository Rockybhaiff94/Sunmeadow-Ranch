import * as THREE from 'three';
import { CONFIG, type Collider } from './config';
import type { MaterialLibrary } from './materials';
import { dampAngle, moveWithSliding } from './physics';

export interface NpcSpec {
  id: string;
  name: string;
  role: string;
  shirtColor: number;
  hatColor: number;
  skinIndex: number;
  homeX: number;
  homeZ: number;
  wanderRadius: number;
  lines: string[];
}

/**
 * Low-poly ranch villager NPC with random-waypoint wandering, idle pauses,
 * smooth turning, walk-cycle animation, and placeholder dialogue rotation.
 */
export class NpcAgent {
  public readonly id: string;
  public readonly name: string;
  public readonly role: string;
  public readonly root = new THREE.Group();

  public x: number;
  public z: number;
  public yaw = 0;

  private readonly homeX: number;
  private readonly homeZ: number;
  private readonly wanderRadius: number;
  private readonly lines: string[];
  private lineIndex = 0;

  private targetX: number;
  private targetZ: number;
  private pauseTimer: number;
  private talkFreezeTimer = 0;

  private walkPhase = 0;
  private idleTime = 0;

  private readonly bodyGroup = new THREE.Group();
  private readonly leftLeg = new THREE.Group();
  private readonly rightLeg = new THREE.Group();
  private readonly leftArm = new THREE.Group();
  private readonly rightArm = new THREE.Group();
  private readonly moveOut = { x: 0, z: 0 };

  private seed: number;

  constructor(spec: NpcSpec, mats: MaterialLibrary, seedOffset: number) {
    this.id = spec.id;
    this.name = spec.name;
    this.role = spec.role;
    this.homeX = spec.homeX;
    this.homeZ = spec.homeZ;
    this.wanderRadius = spec.wanderRadius;
    this.lines = spec.lines;
    this.x = spec.homeX;
    this.z = spec.homeZ;
    this.targetX = spec.homeX;
    this.targetZ = spec.homeZ;
    this.seed = 400 + seedOffset * 97;
    this.pauseTimer = 1.2 + seedOffset * 0.7;

    this.root.name = `npc-${spec.id}`;

    // Contact shadow
    const shadow = new THREE.Mesh(mats.geo.circle(0.68, 14), mats.contactShadow);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.048;
    shadow.renderOrder = 2;
    shadow.castShadow = false;
    shadow.receiveShadow = false;
    this.root.add(shadow);
    this.root.add(this.bodyGroup);

    const shirtMat = mats.getFlatMaterial(spec.shirtColor, 0.82);
    const hatMat = mats.getFlatMaterial(spec.hatColor, 0.86);

    const skinMat = mats.skinTones[spec.skinIndex % mats.skinTones.length];

    // Legs
    const legGeo = mats.geo.box(0.21, 0.44, 0.22);
    const shoeGeo = mats.geo.box(0.22, 0.18, 0.28);
    const buildLeg = (xOff: number, pivot: THREE.Group) => {
      pivot.position.set(xOff, 0.62, 0);
      const leg = new THREE.Mesh(legGeo, mats.woodDark);
      leg.position.y = -0.22;
      leg.castShadow = true;
      pivot.add(leg);
      const shoe = new THREE.Mesh(shoeGeo, mats.boots);
      shoe.position.set(0, -0.52, 0.03);
      shoe.castShadow = true;
      pivot.add(shoe);
      this.bodyGroup.add(pivot);
    };
    buildLeg(-0.15, this.leftLeg);
    buildLeg(0.15, this.rightLeg);

    // Shirt torso
    const torso = new THREE.Mesh(mats.geo.box(0.6, 0.62, 0.35), shirtMat);
    torso.position.y = 0.96;
    torso.castShadow = true;
    torso.receiveShadow = true;
    this.bodyGroup.add(torso);

    // Apron / scarf detail for variety
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.06), mats.awningWhite);
    apron.position.set(0, 0.82, 0.19);
    this.bodyGroup.add(apron);

    // Arms
    const buildArm = (xOff: number, pivot: THREE.Group) => {
      pivot.position.set(xOff, 1.18, 0);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.38, 0.19), shirtMat);
      arm.position.y = -0.17;
      arm.castShadow = true;
      pivot.add(arm);
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.15), skinMat);
      hand.position.y = -0.4;
      pivot.add(hand);
      this.bodyGroup.add(pivot);
    };
    buildArm(-0.4, this.leftArm);
    buildArm(0.4, this.rightArm);

    // Head + hair/cap
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), skinMat);
    head.position.y = 1.52;
    head.castShadow = true;
    this.bodyGroup.add(head);

    const eyeGeo = new THREE.BoxGeometry(0.055, 0.065, 0.04);
    for (const ex of [-0.1, 0.1]) {
      const eye = new THREE.Mesh(eyeGeo, mats.tireRubber);
      eye.position.set(ex, 1.54, 0.21);
      this.bodyGroup.add(eye);
    }

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.16, 0.47), hatMat);
    cap.position.set(0, 1.78, 0);
    cap.castShadow = true;
    this.bodyGroup.add(cap);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.22), hatMat);
    visor.position.set(0, 1.72, 0.26);
    this.bodyGroup.add(visor);

    this.root.position.set(this.x, 0, this.z);
  }

  private rand(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return (this.seed - 1) / 2147483646;
  }

  private pickNextWaypoint(): void {
    const angle = this.rand() * Math.PI * 2;
    const dist = (0.35 + this.rand() * 0.65) * this.wanderRadius;
    this.targetX = this.homeX + Math.cos(angle) * dist;
    this.targetZ = this.homeZ + Math.sin(angle) * dist;
  }

  public talkTo(playerX: number, playerZ: number): string {
    const line = this.lines[this.lineIndex % this.lines.length];
    this.lineIndex = (this.lineIndex + 1) % this.lines.length;
    this.talkFreezeTimer = 4.2;
    this.yaw = Math.atan2(playerX - this.x, playerZ - this.z);
    return line;
  }

  public update(dt: number, colliders: readonly Collider[], playerX: number, playerZ: number): void {
    this.idleTime += dt;
    let moving = false;

    if (this.talkFreezeTimer > 0) {
      this.talkFreezeTimer -= dt;
      const facePlayer = Math.atan2(playerX - this.x, playerZ - this.z);
      this.yaw = dampAngle(this.yaw, facePlayer, 9, dt);
    } else if (this.pauseTimer > 0) {
      this.pauseTimer -= dt;
      if (this.pauseTimer <= 0) {
        this.pickNextWaypoint();
      }
    } else {
      const dx = this.targetX - this.x;
      const dz = this.targetZ - this.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.45) {
        this.pauseTimer =
          CONFIG.npc.minPauseSec + this.rand() * (CONFIG.npc.maxPauseSec - CONFIG.npc.minPauseSec);
      } else {
        const step = Math.min(dist, CONFIG.npc.walkSpeed * dt);
        const dirX = dx / dist;
        const dirZ = dz / dist;

        const hit = moveWithSliding(
          this.x,
          this.z,
          dirX * step,
          dirZ * step,
          0.55,
          colliders,
          CONFIG.world.fullPlayableRadius - 1,
          this.moveOut
        );

        const moved = Math.hypot(this.moveOut.x - this.x, this.moveOut.z - this.z);
        this.x = this.moveOut.x;
        this.z = this.moveOut.z;

        if (hit && moved < step * 0.25) {
          // Blocked by a building or rock — pause briefly and pick a new waypoint
          this.pauseTimer = 1.4;
        } else {
          moving = true;
          this.walkPhase += moved * 2.8;
          const desiredYaw = Math.atan2(dirX, dirZ);
          this.yaw = dampAngle(this.yaw, desiredYaw, CONFIG.npc.turnDamping, dt);
        }
      }
    }

    const blend = moving ? 1 : 0;
    const swing = Math.sin(this.walkPhase) * 0.58 * blend;
    this.leftLeg.rotation.x = swing;
    this.rightLeg.rotation.x = -swing;
    this.leftArm.rotation.x = -swing * 0.85;
    this.rightArm.rotation.x = swing * 0.85;

    this.bodyGroup.position.y = moving
      ? Math.abs(Math.sin(this.walkPhase)) * 0.07
      : Math.sin(this.idleTime * 2.2) * 0.02;

    this.root.position.set(this.x, 0, this.z);
    this.root.rotation.y = this.yaw;
  }
}
