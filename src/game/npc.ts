import {RanchShift} from './farmHands';
import type {ConstructionManager} from './construction';
import { Commute } from './commute';
import type { PathGrid } from './pathGrid';
import * as THREE from 'three';
import { CONFIG, type Collider } from './config';
import type { MaterialLibrary } from './materials';
import { dampAngle, dampScalar, moveWithSliding } from './physics';
import { getTerrainHeight } from './terrain';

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
  accessory?: 'sun_hat' | 'cap' | 'bandana' | 'glasses';
  idleActivity?: 'wave' | 'stretch' | 'whistle' | 'inspect';
  hairColor?: number;
  hasApron?: boolean;
}

/**
 * Storybook ranch villager NPC with random-waypoint wandering, expressive head tracking
 * toward the player, varied idle animations, and friendly dialogue rotation.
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
  private readonly idleActivity: 'wave' | 'stretch' | 'whistle' | 'inspect';
  private lineIndex = 0;

  private targetX: number;
  private targetZ: number;
  private pauseTimer: number;
  private talkFreezeTimer = 0;

  private walkPhase = 0;
  private idleTime = 0;
  private headTurnY = 0;
  private readonly idleOffset:number;
  private blinkTimer = 1.9;

  private readonly bodyGroup = new THREE.Group();
  private readonly headPivot = new THREE.Group();
  private readonly eyesGroup = new THREE.Group();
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
    this.idleActivity = spec.idleActivity ?? 'wave';
    this.x = spec.homeX;
    this.z = spec.homeZ;
    this.targetX = spec.homeX;
    this.targetZ = spec.homeZ;
    this.seed = 400 + seedOffset * 97;
    this.pauseTimer = 1.2 + seedOffset * 0.7;
    this.idleOffset=seedOffset*2.39996;
    this.blinkTimer = 1.5 + seedOffset * 1.1;

    this.root.name = `npc-${spec.id}`;
    const { geo } = mats;

    // Contact shadow
    const shadow = new THREE.Mesh(geo.circle(0.7, 14), mats.contactShadow);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.048;
    shadow.renderOrder = 2;
    shadow.castShadow = false;
    shadow.receiveShadow = false;
    this.root.add(shadow);
    this.root.add(this.bodyGroup);

    const shirtMat = mats.getFlatMaterial(spec.shirtColor, 0.85);
    const hatMat = mats.getFlatMaterial(spec.hatColor, 0.88);
    const hairMat = mats.getFlatMaterial(spec.hairColor ?? 0x5c3c24, 0.9);
    const eyeMat = mats.getFlatMaterial(0x281e1a, 0.4);
    const skinMat = mats.skinTones[spec.skinIndex % mats.skinTones.length];

    // Legs
    const legGeo = geo.box(0.21, 0.44, 0.22);
    const shoeGeo = geo.box(0.22, 0.18, 0.29);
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

    // Shirt torso with warm outline
    const torso = new THREE.Mesh(geo.box(0.6, 0.62, 0.35), shirtMat);
    torso.position.y = 0.96;
    torso.castShadow = true;
    torso.receiveShadow = true;
    mats.attachOutline(torso, spec.shirtColor, 0.016);
    this.bodyGroup.add(torso);

    // Apron or neckerchief detail for personality
    if (spec.hasApron !== false) {
      const apron = new THREE.Mesh(geo.box(0.42, 0.44, 0.06), mats.awningWhite);
      apron.position.set(0, 0.82, 0.19);
      this.bodyGroup.add(apron);
    } else {
      const scarf = new THREE.Mesh(geo.box(0.48, 0.11, 0.39), hatMat);
      scarf.position.set(0, 1.24, 0);
      this.bodyGroup.add(scarf);
    }

    // Arms
    const armGeo = geo.box(0.18, 0.38, 0.19);
    const handGeo = geo.box(0.15, 0.15, 0.15);
    const buildArm = (xOff: number, pivot: THREE.Group) => {
      pivot.position.set(xOff, 1.18, 0);
      const arm = new THREE.Mesh(armGeo, shirtMat);
      arm.position.y = -0.17;
      arm.castShadow = true;
      pivot.add(arm);
      const hand = new THREE.Mesh(handGeo, skinMat);
      hand.position.y = -0.4;
      pivot.add(hand);
      this.bodyGroup.add(pivot);
    };
    buildArm(-0.4, this.leftArm);
    buildArm(0.4, this.rightArm);

    // Expressive Head Pivot (smoothly turns to greet the player)
    this.headPivot.position.set(0, 1.3, 0);
    this.bodyGroup.add(this.headPivot);

    const neck = new THREE.Mesh(geo.cylinder(.108, .122, .19, 9), skinMat);
    neck.position.y = -.018;
    this.headPivot.add(neck);

    const head = new THREE.Mesh(geo.dodecahedron(0.245, 1), skinMat);
    head.position.y = 0.24;
    head.castShadow = true;
    mats.attachOutline(head, 0xe8b992, 0.016);
    this.headPivot.add(head);

    // Glossy eyes with sparkle catchlights + rosy cheeks
    this.eyesGroup.position.set(0, 0.26, 0.22);
    this.headPivot.add(this.eyesGroup);
    for (const ex of [-0.09, 0.09]) {
      const eye = new THREE.Mesh(geo.sphere(0.032, 7, 6), eyeMat);
      eye.scale.set(0.85, 1.15, 0.5);
      eye.position.set(ex, 0, 0);
      this.eyesGroup.add(eye);
      const shine = new THREE.Mesh(geo.sphere(.008, 6, 4), mats.awningWhite);
      shine.position.set(ex + 0.01, 0.014, 0.012);
      this.eyesGroup.add(shine);
    }
    for (const cx of [-0.145, 0.145]) {
      const cheek = new THREE.Mesh(geo.sphere(0.04, 6, 5), mats.cheekRosy);
      cheek.scale.set(1.1, 0.7, 0.35);
      cheek.position.set(cx, 0.205, 0.2);
      this.headPivot.add(cheek);
    }

    // Hair tuft
    const hair = new THREE.Mesh(geo.dodecahedron(.25,1), hairMat);
    hair.scale.set(1.02,.68,.76);
    for(const side of [-1,1]){
      const ear=new THREE.Mesh(geo.dodecahedron(.053,1),skinMat);
      ear.position.set(side*.222,.227,.018);this.headPivot.add(ear);
      const lock=new THREE.Mesh(geo.dodecahedron(.086,1),hairMat);
      lock.scale.set(.72,spec.accessory==='glasses'?1.75:1.14,1.3);
      lock.position.set(side*.193,.321,-.022);this.headPivot.add(lock);
    }
    for(let j=-2;j<=2;j++){
      const tuft=new THREE.Mesh(geo.dodecahedron(.088,1),hairMat);
      tuft.position.set(j*.078,.414-.012*Math.abs(j),.106-.017*j*j);
      tuft.scale.set(1.09,.91+.13*Math.sin(j+spec.skinIndex),1.06);this.headPivot.add(tuft);
    }
    const smile=new THREE.Mesh(geo.custom('resident-smile',()=>new THREE.TubeGeometry(
      new THREE.QuadraticBezierCurve3(new THREE.Vector3(-.038,.009,-.002),
        new THREE.Vector3(0,-.009,.012),new THREE.Vector3(.038,.009,-.002)),5,.007,5,false)),eyeMat);
    smile.position.set(0,.159,.229);this.headPivot.add(smile);
    hair.position.set(0, 0.27, -0.13);
    this.headPivot.add(hair);

    // Distinct headwear / accessory
    const acc = spec.accessory ?? 'cap';
    if (acc === 'sun_hat') {
      const brim = new THREE.Mesh(geo.cylinder(0.5, 0.54, 0.055, 10), hatMat);
      brim.position.y = 0.43;
      brim.castShadow = true;
      this.headPivot.add(brim);
      const crown = new THREE.Mesh(geo.cylinder(0.24, 0.29, 0.19, 9), hatMat);
      crown.position.y = 0.53;
      this.headPivot.add(crown);
      const flower = new THREE.Mesh(geo.dodecahedron(0.065, 0), mats.dandelionYellow);
      flower.position.set(0.26, 0.48, 0.16);
      this.headPivot.add(flower);
    } else if (acc === 'bandana') {
      const band = new THREE.Mesh(geo.cylinder(0.25, 0.26, 0.16, 9), hatMat);
      band.position.y = 0.42;
      this.headPivot.add(band);
      const knot = new THREE.Mesh(geo.box(0.11, 0.09, 0.14), hatMat);
      knot.position.set(0, 0.39, -0.26);
      this.headPivot.add(knot);
    } else if (acc === 'glasses') {
      const bridge=new THREE.Mesh(geo.box(.075,.014,.014),mats.metalDark);
      bridge.position.set(0,.265,.25);
      this.headPivot.add(bridge);
      const hairTop = new THREE.Mesh(geo.dodecahedron(.239,1), hairMat);
      hairTop.scale.set(1,.51,.92);
      hairTop.position.set(0, 0.408, -0.01);
      this.headPivot.add(hairTop);
      for (const gx of [-0.095, 0.095]) {
        const rim = new THREE.Mesh(geo.torus(0.055, 0.012, 5, 10), mats.metalDark);
        rim.position.set(gx, 0.26, 0.245);
        this.headPivot.add(rim);
      }
    } else {
      const cap = new THREE.Mesh(geo.cylinder(.185,.255,.15,12), hatMat);
      cap.position.set(0, 0.46, 0);
      cap.castShadow = true;
      this.headPivot.add(cap);
      const visor = new THREE.Mesh(geo.box(0.36, 0.05, 0.2), hatMat);
      visor.position.set(0, 0.4, 0.24);
      this.headPivot.add(visor);
    }

    this.root.position.set(this.x, getTerrainHeight(this.x, this.z), this.z);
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

  public streetPose(dt:number,x:number,z:number,yaw:number,moving:boolean){
    this.x=x;this.z=z;this.root.position.set(x,.074,z);this.root.rotation.y=yaw;
    this.idleTime+=dt;
    const phase=this.idleTime+this.idleOffset;
    const swing=moving?Math.sin(phase*9)*.52:0;
    this.leftLeg.rotation.x=swing;this.rightLeg.rotation.x=-swing;
    this.leftArm.rotation.x=-swing*.7;this.rightArm.rotation.x=swing*.7;
    this.bodyGroup.position.y=Math.abs(swing)*.07+.009*Math.sin(phase*2.4);
    this.headPivot.rotation.y=moving ? .07*Math.sin(phase) : .34*Math.sin(phase*1.1);
    this.eyesGroup.scale.y=Math.sin(phase*2)>.994?.12:1;
  }

  public workCounter(dt:number,px:number,pz:number){
    this.idleTime+=dt;
    this.talkFreezeTimer=Math.max(0,this.talkFreezeTimer-dt);
    const talking=this.talkFreezeTimer>0;
    this.root.rotation.y=Math.PI;
    this.headPivot.rotation.y=dampScalar(this.headPivot.rotation.y,
      Math.max(-.68,Math.min(.68,Math.atan2(this.x-px,Math.max(.01,this.z-pz)))),7,dt);
    this.headPivot.rotation.x=-.27 + (talking ? .08*Math.sin(this.idleTime*6) : .05*Math.sin(this.idleTime*2));
    this.rightArm.rotation.x=talking?-1.8+.4*Math.sin(this.idleTime*8):-.45+.21*Math.sin(this.idleTime*3);
    this.leftArm.rotation.x=-.52-.13*Math.cos(this.idleTime*2.7);
    this.bodyGroup.position.y=.012*Math.sin(this.idleTime*3);
    this.eyesGroup.scale.y=Math.sin((this.idleTime+this.idleOffset)*2)>.994?.12:1;
  }

  public talkTo(playerX: number, playerZ: number): string {
    const line = this.lines[this.lineIndex % this.lines.length];
    this.lineIndex = (this.lineIndex + 1) % this.lines.length;
    this.talkFreezeTimer = 4.2;
    this.yaw = Math.atan2(playerX - this.x, playerZ - this.z);
    return line;
  }

  public isIndoors = false;
  private commute=new Commute();

  private shift?:RanchShift;
  public update(
    dt: number,
    colliders: readonly Collider[],
    playerX: number,
    playerZ: number,
    isNight = false,
    paths?: PathGrid,
    build?:ConstructionManager
  ): void {
    this.idleTime += dt;
    let moving = false;

    if(this.commute.update(this.id,isNight,dt,this.root,this.leftLeg,this.rightLeg,paths)){
      this.x=this.root.position.x;
      this.z=this.root.position.z;
      this.isIndoors=!this.root.visible;
      this.targetX=this.homeX;
      this.targetZ=this.homeZ;
      return;
    }

    if(build && this.id==='barnaby' && !isNight && this.talkFreezeTimer<=0){
      this.shift??=new RanchShift();
      if(this.shift.work(dt,build,{root:this.root,leftLeg:this.leftLeg,rightLeg:this.rightLeg,rightArm:this.rightArm},colliders,0)){
        this.x=this.root.position.x;this.z=this.root.position.z;this.yaw=this.root.rotation.y;
        this.isIndoors=false;
        return;
      }
    }
    if(paths && !paths.contains(this.x,this.z)){
      const p=paths.nearest(this.x,this.z);
      if(p){this.x=p.x;this.z=p.z;}
    }
    const distToPlayer = Math.hypot(playerX - this.x, playerZ - this.z);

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
      const point=paths?.next(this,this.x,this.z,this.targetX,this.targetZ);
      const dx = (point?.x ?? (paths ? this.x : this.targetX)) - this.x;
      const dz = (point?.z ?? (paths ? this.z : this.targetZ)) - this.z;
      const dist = Math.hypot(dx, dz);

      if (dist < (paths ? .065 : .45)) {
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

        if(paths && !paths.contains(this.moveOut.x,this.moveOut.z)){
          this.moveOut.x=this.x;
          this.moveOut.z=this.z;
        }
        const moved = Math.hypot(this.moveOut.x - this.x, this.moveOut.z - this.z);
        this.x = this.moveOut.x;
        this.z = this.moveOut.z;

        if ((hit || paths) && moved < step * 0.25) {
          this.pauseTimer = 1.4;
        } else {
          moving = true;
          this.walkPhase += moved * 2.8;
          const desiredYaw = Math.atan2(dirX, dirZ);
          this.yaw = dampAngle(this.yaw, desiredYaw, CONFIG.npc.turnDamping, dt);
        }
      }
    }

    // Periodic blink
    this.blinkTimer -= dt;
    if (this.blinkTimer < -0.14) {
      this.blinkTimer = 2.6 + this.rand() * 2.8;
    }
    this.eyesGroup.scale.y = this.blinkTimer < 0 ? 0.14 : 1;

    // Smooth head turning toward player when nearby
    let targetHeadY = 0;
    if (distToPlayer < 7.5) {
      const desiredWorldYaw = Math.atan2(playerX - this.x, playerZ - this.z);
      let rel = desiredWorldYaw - this.yaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      targetHeadY = Math.max(-0.75, Math.min(0.75, rel));
    } else if (!moving) {
      targetHeadY = Math.sin(this.idleTime * 0.85) * 0.25;
    }
    this.headTurnY = dampScalar(this.headTurnY, targetHeadY, 6.5, dt);
    this.headPivot.rotation.y = this.headTurnY;
    this.headPivot.rotation.x =
      !moving && this.idleActivity === 'whistle' ? Math.sin(this.idleTime * 3.8) * 0.08 : 0;

    const blend = moving ? 1 : 0;
    const swing = Math.sin(this.walkPhase) * 0.58 * blend;
    this.leftLeg.rotation.x = swing;
    this.rightLeg.rotation.x = -swing;

    // Friendly wave when greeting nearby player, or varied idle motions
    const waving = !moving && (this.talkFreezeTimer > 0 || (distToPlayer < 4.5 && this.idleActivity === 'wave'));
    if (waving) {
      this.leftArm.rotation.x = 0.05;
      this.rightArm.rotation.x = -2.35;
      this.rightArm.rotation.z = -0.35 + Math.sin(this.idleTime * 8.5) * 0.35;
    } else if (!moving && this.idleActivity === 'stretch') {
      const stretch = Math.max(0, Math.sin(this.idleTime * 0.75));
      this.leftArm.rotation.x = -stretch * 0.9;
      this.rightArm.rotation.x = -stretch * 0.9;
      this.rightArm.rotation.z = -0.08;
    } else {
      this.leftArm.rotation.x = -swing * 0.85;
      this.rightArm.rotation.x = swing * 0.85;
      this.rightArm.rotation.z = -0.05;
    }

    this.bodyGroup.position.y = moving
      ? Math.abs(Math.sin(this.walkPhase)) * 0.07
      : Math.sin(this.idleTime * 2.2) * 0.02;

    this.root.position.set(this.x, getTerrainHeight(this.x, this.z), this.z);
    this.root.rotation.y = this.yaw;
  }
}
