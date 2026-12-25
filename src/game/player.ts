import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CONFIG, type Collider, type ItemKind } from './config';
import type { MaterialLibrary } from './materials';
import { buildItemMesh } from './items';
import { dampAngle, dampScalar, moveWithSliding } from './physics';
import { getTerrainHeight } from './terrain';

// Keep the original dimensions and sharp tiny details, softening only the farmer.
function farmerBox(width: number, height: number, depth: number): THREE.BoxGeometry {
  const radius = Math.min(0.024, Math.min(width, height, depth) * 0.14);
  return new RoundedBoxGeometry(width, height, depth, 1, radius);
}

/**
 * Articulated Storybook Farmer Character (Stage 7 Detail Pass + Stage 2 Joint Hierarchy).
 * Hierarchy of anatomical joint pivots:
 *   root -> hipsPivot -> torsoPivot -> headPivot (expressive eyes, rosy cheeks, hair, straw hat + ribbons)
 *                                   -> leftShoulderPivot -> leftElbowPivot (gloved hand)
 *                                   -> rightShoulderPivot -> rightElbowPivot (gloved hand)
 *                                   -> carryAnchor / satchelPivot
 *                     -> leftHipPivot -> leftKneePivot (laced boot)
 *                     -> rightHipPivot -> rightKneePivot (laced boot)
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
  private readonly eyesGroup = new THREE.Group();
  private readonly hatRibbonPivot = new THREE.Group();
  private readonly satchelPivot = new THREE.Group();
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
  private readonly leftLanternAnchor = new THREE.Group();
  private readonly lanternGroup = new THREE.Group();
  private readonly shadowDisc: THREE.Mesh;

  private readonly mats: MaterialLibrary;
  private readonly heldMeshCache = new Map<ItemKind, THREE.Group>();
  private heldMesh: THREE.Group | null = null;
  private heldKind: ItemKind | null = null;
  private heldIsSingleHandTool = false;
  private isFirstPersonHidden = false;
  private lanternOn = false;

  // Animation state & smooth blend weights
  private stridePhase = 0;
  private idleTime = 0;
  private blinkTimer = 2.4;
  private stepAccum = 0;
  private moveWeight = 0; // 0 = idle, 1 = full locomotion
  private runWeight = 0; // 0 = walk, 1 = run
  private carryWeight = 0; // 0 = empty hands, 1 = carrying two-hand item

  // Smooth ~0.48s tool-use action animation (layered onto arm & torso pivots)
  private toolAnimTimer = -1;
  private toolAnimStyle: 'swing' | 'pour' | 'scatter' | 'slash' | 'dig' | 'chainsaw' = 'swing';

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
    const hairMat = mats.getFlatMaterial(0x6b4328, 0.9);
    const shirtCheckMat = mats.getFlatMaterial(0xdfa65b, 0.85);
    const patchMat = mats.getFlatMaterial(0x6c8ca8, 0.9);
    const beltMat = mats.getFlatMaterial(0x5e3b22, 0.86);
    const buckleMat = mats.getFlatMaterial(0xe5b953, 0.55);
    const gloveMat = mats.getFlatMaterial(0xc28f58, 0.88);
    const eyeDarkMat = mats.getFlatMaterial(0x281e1a, 0.4);
    const eyeShineMat = mats.awningWhite;

    // Soft round shadow blob staying flat on the ground beneath the character
    this.shadowDisc = new THREE.Mesh(geo.circle(0.78, 18), mats.contactShadow);
    this.shadowDisc.rotation.x = -Math.PI / 2;
    this.shadowDisc.position.y = 0.038;
    this.shadowDisc.renderOrder = 2;
    this.shadowDisc.castShadow = false;
    this.shadowDisc.receiveShadow = false;
    this.root.add(this.shadowDisc);

    // 1. HIPS PIVOT (Pelvis height = 0.72m)
    this.hipsPivot.position.set(0, 0.72, 0);
    this.root.add(this.hipsPivot);

    const pelvis = new THREE.Mesh(farmerBox(0.62, 0.23, 0.38), mats.denim);
    pelvis.castShadow = true;
    pelvis.receiveShadow = true;
    mats.attachOutline(pelvis, 0x4b6a8a, 0.016);
    this.hipsPivot.add(pelvis);

    // Warm leather belt + brass buckle
    const belt = new THREE.Mesh(farmerBox(0.65, 0.075, 0.41), beltMat);
    belt.position.y = 0.08;
    this.hipsPivot.add(belt);
    const buckle = new THREE.Mesh(farmerBox(0.11, 0.095, 0.06), buckleMat);
    buckle.position.set(0, 0.08, 0.21);
    this.hipsPivot.add(buckle);

    // Bouncing leather farmer satchel on right hip
    this.satchelPivot.position.set(0.35, 0.03, 0.02);
    const satchelBody = new THREE.Mesh(farmerBox(0.14, 0.24, 0.24), beltMat);
    satchelBody.position.set(0.04, -0.09, 0);
    satchelBody.castShadow = true;
    mats.attachOutline(satchelBody, 0x5e3b22, 0.014);
    this.satchelPivot.add(satchelBody);
    const satchelFlap = new THREE.Mesh(farmerBox(0.155, 0.1, 0.255), mats.woodMedium);
    satchelFlap.position.set(0.04, -0.02, 0);
    this.satchelPivot.add(satchelFlap);
    const satchelClasp = new THREE.Mesh(farmerBox(0.04, 0.05, 0.05), buckleMat);
    satchelClasp.position.set(0.115, -0.07, 0);
    this.satchelPivot.add(satchelClasp);
    this.hipsPivot.add(this.satchelPivot);

    // 2. LEGS (Hip -> Upper Leg -> Knee -> Lower Leg + Laced Boot)
    const upperLegGeo = farmerBox(0.22, 0.34, 0.23);
    const lowerLegGeo = farmerBox(0.19, 0.22, 0.2);
    const bootGeo = farmerBox(0.22, 0.17, 0.33);
    const bootSoleGeo = farmerBox(0.24, 0.045, 0.35);
    const buildArticulatedLeg = (
      xOff: number,
      hipPivot: THREE.Group,
      kneePivot: THREE.Group,
      withPatch: boolean
    ) => {
      hipPivot.position.set(xOff, -0.04, 0);
      const upperLeg = new THREE.Mesh(upperLegGeo, mats.denim);
      upperLeg.position.y = -0.17;
      upperLeg.castShadow = true;
      hipPivot.add(upperLeg);

      if (withPatch) {
        const kneePatch = new THREE.Mesh(farmerBox(0.14, 0.13, 0.04), patchMat);
        kneePatch.position.set(0, -0.27, 0.115);
        hipPivot.add(kneePatch);
      }

      kneePivot.position.set(0, -0.34, 0);
      const lowerLeg = new THREE.Mesh(lowerLegGeo, mats.denim);
      lowerLeg.position.y = -0.11;
      lowerLeg.castShadow = true;
      kneePivot.add(lowerLeg);

      const boot = new THREE.Mesh(bootGeo, mats.boots);
      boot.position.set(0, -0.26, 0.045);
      boot.castShadow = true;
      kneePivot.add(boot);

      const sole = new THREE.Mesh(bootSoleGeo, beltMat);
      sole.position.set(0, -0.335, 0.045);
      kneePivot.add(sole);

      // Laces highlight
      const lace = new THREE.Mesh(farmerBox(0.08, 0.08, 0.04), mats.strawHat);
      lace.position.set(0, -0.22, 0.2);
      kneePivot.add(lace);

      hipPivot.add(kneePivot);
      this.hipsPivot.add(hipPivot);
    };
    buildArticulatedLeg(-0.16, this.leftHipPivot, this.leftKneePivot, true);
    buildArticulatedLeg(0.16, this.rightHipPivot, this.rightKneePivot, false);

    // 3. TORSO PIVOT (Waist joint slightly above pelvis)
    this.torsoPivot.position.set(0, 0.1, 0);
    this.hipsPivot.add(this.torsoPivot);

    const shirt = new THREE.Mesh(farmerBox(0.64, 0.56, 0.36), mats.barnRed);
    shirt.position.y = 0.28;
    shirt.castShadow = true;
    shirt.receiveShadow = true;
    mats.attachOutline(shirt, 0xb85240, 0.016);
    this.torsoPivot.add(shirt);

    // Subtle plaid shirt stripe + warm cream collar
    const stripeH = new THREE.Mesh(farmerBox(0.66, 0.055, 0.38), shirtCheckMat);
    stripeH.position.y = 0.38;
    this.torsoPivot.add(stripeH);
    const collar = new THREE.Mesh(farmerBox(0.32, 0.07, 0.32), mats.awningWhite);
    collar.position.set(0, 0.55, 0.02);
    this.torsoPivot.add(collar);

    const bib = new THREE.Mesh(farmerBox(0.38, 0.35, 0.06), mats.denim);
    bib.position.set(0, 0.24, 0.19);
    this.torsoPivot.add(bib);

    // Front pocket on overalls bib
    const pocket = new THREE.Mesh(farmerBox(0.18, 0.13, 0.04), patchMat);
    pocket.position.set(0, 0.2, 0.215);
    this.torsoPivot.add(pocket);

    const strapGeo = farmerBox(0.08, 0.25, 0.39);
    for (const sx of [-0.14, 0.14]) {
      const strap = new THREE.Mesh(strapGeo, mats.denim);
      strap.position.set(sx, 0.45, 0);
      this.torsoPivot.add(strap);
    }

    const btnGeo = farmerBox(0.055, 0.055, 0.04);
    for (const bx of [-0.13, 0.13]) {
      const btn = new THREE.Mesh(btnGeo, buckleMat);
      btn.position.set(bx, 0.36, 0.22);
      this.torsoPivot.add(btn);
    }

    // 4. ARMS (Shoulder -> Rolled-Sleeve Upper Arm -> Elbow -> Forearm + Work Glove)
    const upperArmGeo = farmerBox(0.19, 0.27, 0.2);
    const cuffGeo = farmerBox(0.205, 0.06, 0.215);
    const forearmGeo = farmerBox(0.15, 0.19, 0.16);
    const handGeo = farmerBox(0.16, 0.14, 0.16);
    const buildArticulatedArm = (
      xOff: number,
      shoulderPivot: THREE.Group,
      elbowPivot: THREE.Group
    ) => {
      shoulderPivot.position.set(xOff, 0.49, 0);
      const upperArm = new THREE.Mesh(upperArmGeo, mats.barnRed);
      upperArm.position.y = -0.13;
      upperArm.castShadow = true;
      shoulderPivot.add(upperArm);

      const cuff = new THREE.Mesh(cuffGeo, shirtCheckMat);
      cuff.position.y = -0.25;
      shoulderPivot.add(cuff);

      elbowPivot.position.set(0, -0.28, 0);
      const forearm = new THREE.Mesh(forearmGeo, mats.skinTones[0]);
      forearm.position.y = -0.095;
      forearm.castShadow = true;
      elbowPivot.add(forearm);

      const hand = new THREE.Mesh(handGeo, gloveMat);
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

    // Left-hand lantern anchor (toggleable with L key at night)
    this.leftLanternAnchor.position.set(0, -0.24, 0.08);
    this.leftElbowPivot.add(this.leftLanternAnchor);
    const lCage = new THREE.Mesh(geo.cylinder(0.085, 0.08, 0.22, 6), mats.metalDark);
    lCage.position.y = -0.1;
    const lGlass = new THREE.Mesh(geo.cylinder(0.068, 0.064, 0.16, 6), mats.lanternGlow);
    lGlass.position.y = -0.1;
    const lCap = new THREE.Mesh(geo.cone(0.105, 0.07, 6), mats.metalDark);
    lCap.position.y = 0.04;
    const lHandle = new THREE.Mesh(geo.torus(0.06, 0.012, 5, 8, Math.PI), mats.metalSteel);
    lHandle.position.y = 0.06;
    this.lanternGroup.add(lCage, lGlass, lCap, lHandle);
    this.lanternGroup.visible = false;
    this.leftLanternAnchor.add(this.lanternGroup);

    // 5. HEAD PIVOT (Storybook expressive head + rosy cheeks + hair + straw hat + fluttering ribbons)
    this.headPivot.position.set(0, 0.58, 0);
    this.torsoPivot.add(this.headPivot);

    const neck = new THREE.Mesh(geo.cylinder(.108, .122, .19, 9), mats.skinTones[0]);
    neck.position.y = -.018;
    this.headPivot.add(neck);

    const head = new THREE.Mesh(geo.dodecahedron(0.26, 2), mats.skinTones[0]);
    head.position.y = 0.24;
    head.scale.set(1.04, 0.98, 0.98);
    head.castShadow = true;
    mats.attachOutline(head, 0xf2c8a4, 0.016);
    this.headPivot.add(head);

    // Expressive glossy eyes with white sparkle catchlights inside eyesGroup (for smooth blinking)
    this.eyesGroup.position.set(0, 0.26, 0.235);
    this.headPivot.add(this.eyesGroup);
    for (const ex of [-0.095, 0.095]) {
      const eye = new THREE.Mesh(geo.sphere(0.036, 7, 6), eyeDarkMat);
      eye.scale.set(0.85, 1.15, 0.5);
      eye.position.set(ex, 0, 0);
      this.eyesGroup.add(eye);

      const shine = new THREE.Mesh(geo.sphere(.009, 6, 4), eyeShineMat);
      shine.position.set(ex + 0.012, 0.016, 0.014);
      this.eyesGroup.add(shine);

      // Gentle expressive eyebrows
      const brow = new THREE.Mesh(geo.box(0.072, 0.02, 0.02), hairMat);
      brow.position.set(ex, 0.068, -0.005);
      brow.rotation.z = ex < 0 ? 0.12 : -0.12;
      this.headPivot.add(brow);
      brow.position.y += 0.26;
      brow.position.z += 0.235;
    }

    // Cute button nose, cheerful smile & rosy storybook cheeks
    const nose = new THREE.Mesh(geo.sphere(0.028, 6, 5), mats.skinTones[1]);
    nose.position.set(0, 0.22, 0.26);
    this.headPivot.add(nose);

    const smile = new THREE.Mesh(geo.custom('farmer-smile', () =>
      new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-.046,.01,-.006),new THREE.Vector3(0,-.013,.008),new THREE.Vector3(.046,.01,-.006)
      ), 6,.008,5,false)), beltMat);
    smile.position.set(0, 0.165, 0.245);
    this.headPivot.add(smile);

    for (const cx of [-0.155, 0.155]) {
      const cheek = new THREE.Mesh(geo.sphere(0.044, 6, 5), mats.cheekRosy);
      cheek.scale.set(1.1, 0.72, 0.35);
      cheek.position.set(cx, 0.205, 0.215);
      this.headPivot.add(cheek);
    }

    // Layered storybook chestnut hair tufts under the hat
    const hairBack = new THREE.Mesh(farmerBox(0.46, 0.22, 0.24), hairMat);
    hairBack.position.set(0, 0.26, -0.14);
    this.headPivot.add(hairBack);
    for (const hx of [-0.21, 0.21]) {
      const sideLock = new THREE.Mesh(farmerBox(0.09, 0.18, 0.16), hairMat);
      sideLock.position.set(hx, 0.26, 0.03);
      sideLock.rotation.z = -hx * .52;
      this.headPivot.add(sideLock);
      const ear = new THREE.Mesh(geo.dodecahedron(.052, 1), mats.skinTones[0]);
      ear.position.set(Math.sign(hx)*.253,.212,.033);
      ear.scale.set(.76,1.13,.88);
      this.headPivot.add(ear);
    }
    const bangs = new THREE.Mesh(farmerBox(0.32, 0.075, 0.11), hairMat);
    bangs.position.set(-0.04, 0.38, 0.19);
    bangs.rotation.z = 0.09;
    this.headPivot.add(bangs);

    // Wide-brimmed storybook straw hat with warm outline & fluttering red ribbon tails
    const brim = new THREE.Mesh(geo.cylinder(0.56, 0.62, 0.065, 16), mats.strawHat);
    brim.position.y = 0.43;
    brim.rotation.x = -0.05;
    brim.castShadow = true;
    mats.attachOutline(brim, 0xe8c77a, 0.016);
    this.headPivot.add(brim);

    const crown = new THREE.Mesh(geo.cylinder(0.24, 0.32, 0.25, 16), mats.strawHat);
    crown.position.set(0, 0.56, -0.01);
    crown.castShadow = true;
    mats.attachOutline(crown, 0xe8c77a, 0.016);
    this.headPivot.add(crown);

    const hatBand = new THREE.Mesh(geo.cylinder(0.32, 0.33, 0.065, 10), mats.barnRed);
    hatBand.position.set(0, 0.47, -0.01);
    this.headPivot.add(hatBand);

    // Fluttering hat ribbon tails at back of hat
    this.hatRibbonPivot.position.set(0, 0.45, -0.32);
    const tailL = new THREE.Mesh(geo.box(0.055, 0.24, 0.02), mats.barnRed);
    tailL.position.set(-0.045, -0.1, -0.04);
    tailL.rotation.set(0.32, 0, -0.16);
    this.hatRibbonPivot.add(tailL);
    const tailR = new THREE.Mesh(geo.box(0.05, 0.2, 0.02), mats.barnRed);
    tailR.position.set(0.045, -0.08, -0.04);
    tailR.rotation.set(0.38, 0, 0.18);
    this.hatRibbonPivot.add(tailR);
    this.headPivot.add(this.hatRibbonPivot);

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
    this.root.position.set(this.x, getTerrainHeight(this.x, this.z), this.z);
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
    this.root.position.set(this.x, getTerrainHeight(this.x, this.z), this.z);
    this.root.rotation.y = this.yaw;
  }

  public setFirstPersonHidden(hidden: boolean): void {
    if (this.isFirstPersonHidden === hidden) return;
    this.isFirstPersonHidden = hidden;
    this.headPivot.visible = !hidden;
    this.torsoPivot.visible = !hidden;
  }

  public setLanternOn(on: boolean): void {
    this.lanternOn = on;
    this.lanternGroup.visible = on;
  }

  public getLanternWorldPosition(out: THREE.Vector3): THREE.Vector3 {
    out.set(
      this.x + Math.sin(this.yaw) * 0.45 - Math.cos(this.yaw) * 0.35,
      this.root.position.y + 1.25,
      this.z + Math.cos(this.yaw) * 0.45 + Math.sin(this.yaw) * 0.35
    );
    return out;
  }

  public getToolAnimState(): { progress: number; style: 'swing' | 'pour' | 'scatter' | 'slash' | 'dig' | 'chainsaw' } {
    return {
      progress: this.toolAnimTimer >= 0 ? Math.min(1, this.toolAnimTimer / CONFIG.player.toolUseDuration) : -1,
      style: this.toolAnimStyle,
    };
  }

  public setHeldItem(kind: ItemKind | null): void {
    if (this.heldKind === kind) return;
    if (this.heldMesh) {
      this.heldMesh.visible = false;
      this.heldMesh = null;
    }
    this.heldKind = kind;
    const isTool =
      kind === 'hoe' ||
      kind === 'watering_can' ||
      kind === 'sickle' ||
      kind === 'axe' ||
      kind === 'steel_axe' ||
      kind === 'chainsaw' ||
      kind === 'pickaxe' ||
      kind === 'shovel' ||
      kind === 'shears';
    this.heldIsSingleHandTool = isTool;

    if (kind) {
      let mesh = this.heldMeshCache.get(kind);
      if (!mesh) {
        mesh = buildItemMesh(kind, this.mats);
        if (isTool) {
          mesh.scale.setScalar(kind === 'watering_can' ? 0.85 : kind === 'chainsaw' ? 0.95 : 0.92);
          if (kind === 'hoe' || kind === 'axe' || kind === 'steel_axe' || kind === 'pickaxe') {
            mesh.rotation.set(Math.PI * 0.44, 0, 0);
            mesh.position.set(0, -0.05, 0.08);
          } else if (kind === 'shovel') {
            mesh.rotation.set(Math.PI * 0.48, 0, 0);
            mesh.position.set(0, -0.04, 0.1);
          } else if (kind === 'chainsaw') {
            mesh.rotation.set(0.1, 0, 0);
            mesh.position.set(0.02, -0.12, 0.14);
          } else if (kind === 'sickle' || kind === 'shears') {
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

  public triggerToolUse(style: 'swing' | 'pour' | 'scatter' | 'slash' | 'dig' | 'chainsaw'): void {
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
    playableRadius: number,
    gateOpen = false,
    collisionRadius: number = CONFIG.player.radius
  ): boolean {
    let stepped = false;
    this.idleTime += dt;

    // Accelerate smoothly, but stop on the release frame.
    const speed = (sprinting ? CONFIG.player.runSpeed : CONFIG.player.walkSpeed) * magnitude;
    this.vx = magnitude > 0.005 ? dampScalar(this.vx, moveDirX * speed, CONFIG.player.acceleration, dt) : 0;
    this.vz = magnitude > 0.005 ? dampScalar(this.vz, moveDirZ * speed, CONFIG.player.acceleration, dt) : 0;

    // 2. Single-pass sliding collision with skin width & organic clearing/gate corridor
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
        collisionRadius,
        colliders,
        playableRadius,
        this.moveOut,
        CONFIG.player.collisionSkinWidth,
        gateOpen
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
    const bodyScale=this.root.scale.y;
    const strideLength = (2.45 + this.runWeight * 0.65)*bodyScale;
    if (actualDist > 0.0001) {
      this.stridePhase += (actualDist / strideLength) * Math.PI * 2;
      this.stepAccum += actualDist;
      if (this.stepAccum >= strideLength * 0.5) {
        this.stepAccum -= strideLength * 0.5;
        stepped = true;
      }
    }

    // 5. Smooth blend weights (idle <-> walk <-> run, empty <-> carry)
    const gaitSpeed=this.speed/bodyScale;
    const targetMoveWeight = Math.min(1, gaitSpeed / (CONFIG.player.walkSpeed * 0.55));
    const targetRunWeight =
      gaitSpeed > CONFIG.player.walkSpeed * 0.9
        ? Math.min(
            1,
            (gaitSpeed - CONFIG.player.walkSpeed * 0.9) /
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
    const freeLeftArmX = this.lanternOn
      ? -0.78 + sinP * 0.08 * this.moveWeight
      : -sinP * armSwingAmp * this.moveWeight;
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
      (this.lanternOn ? -0.45 : freeElbowX) * (1 - this.carryWeight) + carryElbowX * this.carryWeight;
    let targetRightElbowX =
      toolElbowRestX * (1 - this.carryWeight) + carryElbowX * this.carryWeight;

    // Smooth ~0.48s tool use animation (swing, pour, scatter, slash, dig, chainsaw)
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
          const wave = u < 0.35 ? -Math.sin((u / 0.35) * Math.PI * 0.5) * 1.45 : -1.45 + Math.sin(((u - 0.35) / 0.65) * Math.PI) * 2.15;
          targetRightArmX = -0.9 + wave;
          targetRightElbowX = -0.35 - envelope * 0.25;
          toolTorsoPitchAdd = envelope * 0.28;
          toolTorsoTwistAdd = (u < 0.35 ? -0.22 : 0.26) * envelope;
        } else if (this.toolAnimStyle === 'dig') {
          // Thrust shovel down into soil, then scoop upward to the side
          const thrust = u < 0.45 ? Math.sin((u / 0.45) * Math.PI * 0.5) : 1 - (u - 0.45) / 0.55;
          targetRightArmX = -0.55 - thrust * 0.95;
          targetLeftArmX = -0.65 - thrust * 0.65;
          targetRightElbowX = -0.2 - thrust * 0.45;
          toolTorsoPitchAdd = thrust * .48;
          const toss=Math.sin(Math.max(0,(u-.45)/.55)*Math.PI);
          targetRightElbowX-=.55*toss;
          targetRightArmX-=.52*toss;
          toolTorsoTwistAdd=.39*toss-.14*thrust;
        } else if (this.toolAnimStyle === 'chainsaw') {
          const buzz = Math.sin(u * Math.PI * 10) * 0.08;
          targetRightArmX = -1.05 + buzz;
          targetLeftArmX = -0.98 - buzz;
          targetRightElbowX = -0.4;
          targetLeftElbowX = -0.4;
          toolTorsoPitchAdd = 0.22 * envelope;
        } else if (this.toolAnimStyle === 'pour') {
          targetRightArmX = -1.15 * envelope + targetRightArmX * (1 - envelope);
          targetRightElbowX = -0.15;
          targetRightArmZ = -0.18 - envelope * 0.16;
          toolTorsoPitchAdd = envelope * 0.2;
        } else if (this.toolAnimStyle === 'scatter') {
          const sweep = Math.sin(u * Math.PI * 2) * 0.55;
          targetRightArmX = -1.05 * envelope;
          targetRightArmZ = -0.25 + sweep;
          targetLeftArmX = -0.85 * envelope;
          toolTorsoPitchAdd = envelope * 0.16;
          toolTorsoTwistAdd = sweep * 0.45;
        } else {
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
    this.leftHipPivot.scale.y=this.rightHipPivot.scale.y=1;
    this.leftHipPivot.position.z=this.rightHipPivot.position.z=0;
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
    const breathScale = 1 + idleBreath * 0.015 * (1 - this.moveWeight);
    this.torsoPivot.scale.set(breathScale, 1, breathScale);

    // Counter-rotate head so it stays level and stable while torso leans & twists
    const idleGlance = (1 - this.moveWeight) * Math.sin(this.idleTime * 0.72) * 0.14;
    this.headPivot.rotation.set(
      -this.curTorsoPitch * 0.72,
      -this.curTorsoTwist * 0.68 + idleGlance,
      -this.curTorsoRoll * 0.7
    );

    // Storybook secondary motion: blinking eyes, fluttering hat ribbon, bouncing hip satchel
    this.blinkTimer -= dt;
    if (this.blinkTimer < -0.14) {
      this.blinkTimer = 2.6 + (Math.sin(this.idleTime * 1.7) * 0.5 + 0.5) * 2.2;
    }
    this.eyesGroup.scale.y = this.blinkTimer < 0 ? 0.14 : 1;

    this.hatRibbonPivot.rotation.x =
      0.14 + this.moveWeight * (0.28 + this.runWeight * 0.25) + Math.sin(this.idleTime * 4.5 + this.stridePhase) * 0.12;
    this.hatRibbonPivot.rotation.z = Math.sin(this.idleTime * 3.1) * 0.09;

    this.satchelPivot.rotation.z =
      -0.06 - Math.abs(sinP) * (0.14 + this.runWeight * 0.1) * this.moveWeight;
    this.satchelPivot.rotation.x = sinP * 0.12 * this.moveWeight;

    // Slight lateral weight shift in hips during idle
    const idleHipShiftX = idleShift * 0.025 * (1 - this.moveWeight);
    this.hipsPivot.position.set(idleHipShiftX, 0.72 + hopY + this.curHipBob, 0);
    this.hipsPivot.scale.set(this.squashX, this.squashY, this.squashX);

    // Keep shadow flat on ground; scale gently during hop
    const shadowScale = Math.max(0.55, 1 - hopY * 0.28);
    this.shadowDisc.scale.setScalar(shadowScale);

    this.root.position.set(this.x, getTerrainHeight(this.x, this.z), this.z);
    this.root.rotation.y = this.yaw;

    return stepped;
  }

  // Keep both soles level. Each foot rises before crossing the next riser,
  // so playing the motion backwards plants the heel before lowering it.
  poseOnStairs(base:number,run:number,rise:number,count:number,offset:number){
    const q=(this.z-base)/run+.5;
    const n=Math.floor(q), t=q-n;
    const scale=this.root.scale.y;
    const sign=Math.cos(this.yaw)>=0?1:-1;
    this.root.rotation.y=sign>0?0:Math.PI;
    this.shadowDisc.scale.setScalar(.22);
    this.hipsPivot.position.set(0,.72,0);
    this.hipsPivot.scale.setScalar(1);
    const low=THREE.MathUtils.clamp(n,0,count)*rise;
    const high=THREE.MathUtils.clamp(n+1,0,count)*rise;
    const height=low+(high-low)*THREE.MathUtils.smoothstep(t,0,.62);
    this.root.position.set(this.x,height-offset+.012,this.z);
    for(let i=0;i<2;i++){
      const hip=i?this.rightHipPivot:this.leftHipPivot;
      const knee=i?this.rightKneePivot:this.leftKneePivot;
      const phase=THREE.MathUtils.clamp((t-(i===(n&1)?0:.21))/.79,0,1);
      const lift=(high-low)*THREE.MathUtils.smoothstep(phase,0,.48);
      const advance=THREE.MathUtils.smoothstep(phase,.48,1);
      const dz=low===high?0:(advance-t)*run;
      const dy=low+lift-height;
      hip.rotation.x=knee.rotation.x=0;
      hip.position.z=sign*dz/scale-.045;
      hip.scale.y=(.68-dy/scale)/.6975;
    }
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
