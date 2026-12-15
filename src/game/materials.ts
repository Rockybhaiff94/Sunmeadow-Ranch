import * as THREE from 'three';
import { SharedGeometryPool } from './renderOpt';
import {
  PALETTE,
  ProceduralTextureKind,
  applyStorybookToonShader,
  attachStorybookOutline,
  createProceduralStorybookTexture,
  createStorybookGradientMap,
} from './storybookStyle';

/**
 * Shared procedural Storybook Material, Geometry & Texture Library (Stage 7).
 *
 * Every material uses soft 3-step MeshToonMaterial shading with cool lavender-blue
 * storybook shadow tinting, gentle warm rim highlights, and seamless procedural
 * hand-painted CanvasTextures (zero external files).
 */
export interface MaterialLibrary {
  grassBase: THREE.MeshToonMaterial;
  grassPatches: THREE.MeshToonMaterial[];
  dirtPath: THREE.MeshToonMaterial;
  roadRut: THREE.MeshToonMaterial;
  sandShore: THREE.MeshToonMaterial;
  cliffEarth: THREE.MeshToonMaterial;
  waterOcean: THREE.MeshToonMaterial;
  waterPond: THREE.MeshToonMaterial;
  foamRing: THREE.MeshToonMaterial;
  soilTilled: THREE.MeshToonMaterial;
  soilFurrow: THREE.MeshToonMaterial;
  soilBorder: THREE.MeshToonMaterial;
  barnRed: THREE.MeshToonMaterial;
  barnTrim: THREE.MeshToonMaterial;
  roofDark: THREE.MeshToonMaterial;
  roofTerracotta: THREE.MeshToonMaterial;
  roofMetal: THREE.MeshToonMaterial;
  thatchRoof: THREE.MeshToonMaterial;
  shingleRoof: THREE.MeshToonMaterial;
  houseWall: THREE.MeshToonMaterial;
  weatheredWall: THREE.MeshToonMaterial;
  agedPlank: THREE.MeshToonMaterial;
  oldRoof: THREE.MeshToonMaterial;
  rope: THREE.MeshToonMaterial;
  smokePuff: THREE.MeshToonMaterial;
  tuftInstanced: THREE.MeshToonMaterial;
  particleInstanced: THREE.MeshToonMaterial;
  stone: THREE.MeshToonMaterial;
  stoneDark: THREE.MeshToonMaterial;
  woodLight: THREE.MeshToonMaterial;
  woodMedium: THREE.MeshToonMaterial;
  woodDark: THREE.MeshToonMaterial;
  windowGlow: THREE.MeshToonMaterial;
  lanternGlow: THREE.MeshToonMaterial;
  shutterGreen: THREE.MeshToonMaterial;
  hayGold: THREE.MeshToonMaterial;
  twineBrown: THREE.MeshToonMaterial;
  awningWhite: THREE.MeshToonMaterial;
  awningRed: THREE.MeshToonMaterial;
  awningBlue: THREE.MeshToonMaterial;
  awningGreen: THREE.MeshToonMaterial;
  tractorGreen: THREE.MeshToonMaterial;
  tractorRed: THREE.MeshToonMaterial;
  tractorYellow: THREE.MeshToonMaterial;
  tireRubber: THREE.MeshToonMaterial;
  metalSteel: THREE.MeshToonMaterial;
  metalDark: THREE.MeshToonMaterial;
  glassCab: THREE.MeshToonMaterial;
  greenhouseGlass: THREE.MeshToonMaterial;
  headlightGlow: THREE.MeshToonMaterial;
  pineLeaves: THREE.MeshToonMaterial;
  oakLeaves: THREE.MeshToonMaterial;
  bushLeaves: THREE.MeshToonMaterial;
  leafSunlit: THREE.MeshToonMaterial;
  leafBright: THREE.MeshToonMaterial;
  leafMid: THREE.MeshToonMaterial;
  leafDeep: THREE.MeshToonMaterial;
  leafWillow: THREE.MeshToonMaterial;
  mossGreen: THREE.MeshToonMaterial;
  bark: THREE.MeshToonMaterial;
  birchBark: THREE.MeshToonMaterial;
  appleRed: THREE.MeshToonMaterial;
  berryRed: THREE.MeshToonMaterial;
  pearYellow: THREE.MeshToonMaterial;
  dandelionYellow: THREE.MeshToonMaterial;
  daisyWhite: THREE.MeshToonMaterial;
  pumpkinOrange: THREE.MeshToonMaterial;
  carrotOrange: THREE.MeshToonMaterial;
  cabbageGreen: THREE.MeshToonMaterial;
  radishPink: THREE.MeshToonMaterial;
  windmillPlaster: THREE.MeshToonMaterial;
  sailCloth: THREE.MeshToonMaterial;
  burlap: THREE.MeshToonMaterial;
  leafAccent: THREE.MeshToonMaterial;
  lilyPad: THREE.MeshToonMaterial;
  blossomPink: THREE.MeshToonMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  skinTones: THREE.MeshToonMaterial[];
  cheekRosy: THREE.MeshToonMaterial;
  woolCream: THREE.MeshToonMaterial;
  denim: THREE.MeshToonMaterial;
  strawHat: THREE.MeshToonMaterial;
  boots: THREE.MeshToonMaterial;
  gradientMap: THREE.DataTexture;
  /** Returns a deduplicated shared storybook MeshToonMaterial (roughness/metalness kept for API compatibility). */
  getFlatMaterial: (
    color: number,
    roughness?: number,
    metalness?: number
  ) => THREE.MeshToonMaterial;
  /** Returns a cached storybook MeshToonMaterial with a named procedural hand-painted texture. */
  getPaintedMaterial: (
    color: number,
    textureKind: ProceduralTextureKind,
    repeatX?: number,
    repeatY?: number
  ) => THREE.MeshToonMaterial;
  /** Helper to attach a thin warm-brown inverted-hull storybook outline to a hero mesh. */
  attachOutline: (mesh: THREE.Mesh, baseHex: number, thickness?: number) => THREE.Mesh;
  /** Shared geometry pool reused across world props, items, player, and catalog spawns. */
  geo: SharedGeometryPool;
  /** Maximum supported texture anisotropy for procedural CanvasTextures. */
  maxAnisotropy: number;
  disposables: (THREE.Material | THREE.Texture)[];
}

function createContactShadowTexture(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Cool soft storybook violet-slate contact shadow instead of harsh black
    const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(66, 62, 92, 0.42)');
    grad.addColorStop(0.58, 'rgba(66, 62, 92, 0.20)');
    grad.addColorStop(1, 'rgba(66, 62, 92, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Shared soft matte material helper for Stage 8 procedural structures, terrain, and trees. */
export function createSoftMat(
  color: number,
  roughness = 0.86,
  metalness = 0.04,
  opts?: {
    flatShading?: boolean;
    transparent?: boolean;
    opacity?: number;
    side?: THREE.Side;
    emissive?: number;
    emissiveIntensity?: number;
    depthWrite?: boolean;
  }
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    flatShading: opts?.flatShading ?? true,
    transparent: opts?.transparent ?? false,
    opacity: opts?.opacity ?? 1,
    side: opts?.side ?? THREE.FrontSide,
    emissive: opts?.emissive ?? 0x000000,
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    depthWrite: opts?.depthWrite ?? true,
  });
}

export function createMaterialLibrary(maxAnisotropy = 4): MaterialLibrary {
  const disposables: (THREE.Material | THREE.Texture)[] = [];
  const flatCache = new Map<string, THREE.MeshToonMaterial>();
  const paintedCache = new Map<string, THREE.MeshToonMaterial>();
  const textureCache = new Map<string, THREE.CanvasTexture | null>();
  const geo = new SharedGeometryPool();

  const track = <T extends THREE.Material | THREE.Texture>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const gradientMap = track(createStorybookGradientMap());
  const shadowTex = createContactShadowTexture();
  if (shadowTex) track(shadowTex);

  const getTexture = (
    kind: ProceduralTextureKind,
    repeatX = 1,
    repeatY = 1
  ): THREE.CanvasTexture | null => {
    const key = `${kind}:${repeatX}:${repeatY}`;
    if (textureCache.has(key)) return textureCache.get(key) ?? null;
    const base = createProceduralStorybookTexture(kind, maxAnisotropy);
    if (base) {
      base.repeat.set(repeatX, repeatY);
      track(base);
    }
    textureCache.set(key, base);
    return base;
  };

  const makeToon = (
    color: number,
    extra?: Partial<THREE.MeshToonMaterialParameters>,
    withStorybookShader = true
  ): THREE.MeshToonMaterial => {
    const mat = new THREE.MeshToonMaterial({
      color,
      gradientMap,
      ...extra,
    });
    if (withStorybookShader) {
      applyStorybookToonShader(mat);
    }
    return track(mat);
  };

  const getFlatMaterial = (
    color: number,
    _roughness = 0.85,
    _metalness = 0.0
  ): THREE.MeshToonMaterial => {
    const key = color.toString(16);
    let mat = flatCache.get(key);
    if (!mat) {
      mat = makeToon(color);
      flatCache.set(key, mat);
    }
    return mat;
  };

  const getPaintedMaterial = (
    color: number,
    textureKind: ProceduralTextureKind,
    repeatX = 1,
    repeatY = 1
  ): THREE.MeshToonMaterial => {
    const key = `${color.toString(16)}:${textureKind}:${repeatX}:${repeatY}`;
    let mat = paintedCache.get(key);
    if (!mat) {
      const map = getTexture(textureKind, repeatX, repeatY);
      mat = makeToon(color, map ? { map } : undefined);
      paintedCache.set(key, mat);
    }
    return mat;
  };

  const grassTex = getTexture('grass', 28, 28);
  const paintTex = getTexture('paint', 2, 2);
  const woodTex = getTexture('wood', 2, 2);
  const thatchTex = getTexture('thatch', 2, 2);
  const shingleTex = getTexture('shingles', 2, 2);
  const stoneTex = getTexture('stone', 2, 2);
  const soilTex = getTexture('soil', 2, 2);
  const barkTex = getTexture('bark', 1, 2);
  const birchTex = getTexture('birch', 1, 2);
  const plasterTex = getTexture('plaster', 2, 2);

  // Terrain uses vertexColors for biome blending + soft grass brush texture
  const grassBase = makeToon(0xffffff, {
    ...(grassTex ? { map: grassTex } : {}),
    vertexColors: true,
  });

  const grassPatches = [
    makeToon(PALETTE.meadowWarm, {
      ...(paintTex ? { map: paintTex } : {}),
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    makeToon(PALETTE.meadowBase, {
      ...(paintTex ? { map: paintTex } : {}),
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    makeToon(PALETTE.flowerMeadow, {
      ...(paintTex ? { map: paintTex } : {}),
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    makeToon(PALETTE.meadowCool, {
      ...(paintTex ? { map: paintTex } : {}),
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  ];

  const dirtPath = makeToon(PALETTE.dirtWarm, {
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const roadRut = makeToon(PALETTE.dirtRut, {
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });

  const sandShore = makeToon(PALETTE.sandBank, paintTex ? { map: paintTex } : undefined);
  const cliffEarth = makeToon(PALETTE.woodWarm, stoneTex ? { map: stoneTex } : undefined);

  const waterOcean = makeToon(PALETTE.waterDeep, {
    transparent: true,
    opacity: 0.9,
  });

  const waterPond = makeToon(PALETTE.waterPastel, {
    ...(paintTex ? { map: paintTex } : {}),
    transparent: true,
    opacity: 0.9,
  });

  const foamRing = makeToon(PALETTE.waterFoam, {
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const soilTilled = makeToon(PALETTE.soilDry, soilTex ? { map: soilTex } : undefined);
  const soilFurrow = makeToon(PALETTE.soilWet, soilTex ? { map: soilTex } : undefined);
  const soilBorder = makeToon(PALETTE.woodWarm, woodTex ? { map: woodTex } : undefined);

  const barnRed = makeToon(PALETTE.barnRed, woodTex ? { map: woodTex } : undefined);
  const barnTrim = makeToon(PALETTE.barnTrimCream, paintTex ? { map: paintTex } : undefined);
  const roofDark = makeToon(PALETTE.shingleSlate, shingleTex ? { map: shingleTex } : undefined);
  const roofTerracotta = makeToon(PALETTE.roofTerracotta, shingleTex ? { map: shingleTex } : undefined);
  const roofMetal = makeToon(PALETTE.roofMetal, paintTex ? { map: paintTex } : undefined);
  const thatchRoof = makeToon(PALETTE.thatchGold, thatchTex ? { map: thatchTex } : undefined);
  const shingleRoof = makeToon(PALETTE.shingleBrown, shingleTex ? { map: shingleTex } : undefined);

  const houseWall = makeToon(PALETTE.plasterCream, plasterTex ? { map: plasterTex } : undefined);
  const weatheredWall = makeToon(PALETTE.plasterWarm, plasterTex ? { map: plasterTex } : undefined);
  const agedPlank = makeToon(PALETTE.woodWarm, woodTex ? { map: woodTex } : undefined);
  const oldRoof = makeToon(PALETTE.shingleBrown, shingleTex ? { map: shingleTex } : undefined);
  const rope = makeToon(PALETTE.thatchGold);
  const smokePuff = makeToon(
    0xfaf6ec,
    {
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    },
    false
  );

  // Instanced foliage/particles keep crisp toon lighting with per-instance color tinting
  const tuftInstanced = makeToon(0xffffff, { side: THREE.DoubleSide });
  const particleInstanced = makeToon(0xffffff, undefined, false);

  const stone = makeToon(PALETTE.stoneCream, stoneTex ? { map: stoneTex } : undefined);
  const stoneDark = makeToon(PALETTE.stoneDeep, stoneTex ? { map: stoneTex } : undefined);

  const woodLight = makeToon(PALETTE.woodLight, woodTex ? { map: woodTex } : undefined);
  const woodMedium = makeToon(PALETTE.woodWarm, woodTex ? { map: woodTex } : undefined);
  const woodDark = makeToon(PALETTE.woodDark, woodTex ? { map: woodTex } : undefined);

  const windowGlow = makeToon(PALETTE.windowWarm, {
    emissive: new THREE.Color(0xffc763),
    emissiveIntensity: 0.16,
  });
  const lanternGlow = makeToon(0xfff2bf, {
    emissive: new THREE.Color(0xffbe52),
    emissiveIntensity: 0.45,
  });
  const shutterGreen = makeToon(PALETTE.shutterSage, woodTex ? { map: woodTex } : undefined);

  const hayGold = makeToon(PALETTE.hayGold, thatchTex ? { map: thatchTex } : undefined);
  const twineBrown = makeToon(PALETTE.woodDark);

  const awningWhite = makeToon(PALETTE.barnTrimCream, paintTex ? { map: paintTex } : undefined);
  const awningRed = makeToon(PALETTE.barnRed, paintTex ? { map: paintTex } : undefined);
  const awningBlue = makeToon(PALETTE.denimBlue, paintTex ? { map: paintTex } : undefined);
  const awningGreen = makeToon(PALETTE.leafMid, paintTex ? { map: paintTex } : undefined);

  const tractorGreen = makeToon(PALETTE.tractorGreen, paintTex ? { map: paintTex } : undefined);
  const tractorRed = makeToon(PALETTE.tractorRed, paintTex ? { map: paintTex } : undefined);
  const tractorYellow = makeToon(PALETTE.tractorYellow, paintTex ? { map: paintTex } : undefined);
  const tireRubber = makeToon(PALETTE.tireCharcoal);
  const metalSteel = makeToon(PALETTE.steelSoft, paintTex ? { map: paintTex } : undefined);
  const metalDark = makeToon(PALETTE.ironSoft);
  const glassCab = makeToon(
    PALETTE.greenhouseGlass,
    {
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    },
    false
  );
  const greenhouseGlass = makeToon(
    PALETTE.greenhouseGlass,
    {
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      side: THREE.DoubleSide,
    },
    false
  );
  const headlightGlow = makeToon(0xfff7d4, {
    emissive: new THREE.Color(0xffe694),
    emissiveIntensity: 0.35,
  });

  const pineLeaves = makeToon(PALETTE.leafPine, paintTex ? { map: paintTex } : undefined);
  const oakLeaves = makeToon(PALETTE.leafBright, paintTex ? { map: paintTex } : undefined);
  const bushLeaves = makeToon(PALETTE.leafMid, paintTex ? { map: paintTex } : undefined);
  const leafSunlit = makeToon(PALETTE.leafSunlit, paintTex ? { map: paintTex } : undefined);
  const leafBright = makeToon(PALETTE.leafBright, paintTex ? { map: paintTex } : undefined);
  const leafMid = makeToon(PALETTE.leafMid, paintTex ? { map: paintTex } : undefined);
  const leafDeep = makeToon(PALETTE.leafDeep, paintTex ? { map: paintTex } : undefined);
  const leafWillow = makeToon(PALETTE.leafWillow, paintTex ? { map: paintTex } : undefined);
  const mossGreen = makeToon(PALETTE.mossGreen, paintTex ? { map: paintTex } : undefined);
  const bark = makeToon(PALETTE.barkWarm, barkTex ? { map: barkTex } : undefined);
  const birchBark = makeToon(PALETTE.birchBark, birchTex ? { map: birchTex } : undefined);

  const appleRed = makeToon(PALETTE.appleRed);
  const berryRed = makeToon(PALETTE.berryRed);
  const pearYellow = makeToon(PALETTE.pearYellow);
  const dandelionYellow = makeToon(PALETTE.dandelionYellow);
  const daisyWhite = makeToon(PALETTE.daisyWhite);
  const pumpkinOrange = makeToon(PALETTE.pumpkinOrange, paintTex ? { map: paintTex } : undefined);
  const carrotOrange = makeToon(PALETTE.carrotOrange);
  const cabbageGreen = makeToon(PALETTE.cabbageGreen, paintTex ? { map: paintTex } : undefined);
  const radishPink = makeToon(PALETTE.radishPink);

  const windmillPlaster = makeToon(PALETTE.plasterCream, plasterTex ? { map: plasterTex } : undefined);
  const sailCloth = makeToon(PALETTE.barnTrimCream, { side: THREE.DoubleSide });

  const burlap = makeToon(PALETTE.woodLight, thatchTex ? { map: thatchTex } : undefined);
  const leafAccent = makeToon(PALETTE.leafSunlit);
  const lilyPad = makeToon(PALETTE.leafMid);
  const blossomPink = makeToon(PALETTE.blossomPink);

  const contactShadow = track(
    new THREE.MeshBasicMaterial({
      ...(shadowTex ? { map: shadowTex } : { color: 0x423e5c }),
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    })
  );

  const skinTones = [
    makeToon(PALETTE.skinLight),
    makeToon(PALETTE.skinMid),
    makeToon(PALETTE.skinWarm),
  ];
  const cheekRosy = makeToon(PALETTE.cheekRosy);
  const woolCream = makeToon(PALETTE.woolCream, paintTex ? { map: paintTex } : undefined);
  const denim = makeToon(PALETTE.denimBlue, paintTex ? { map: paintTex } : undefined);
  const strawHat = makeToon(PALETTE.strawHat, thatchTex ? { map: thatchTex } : undefined);
  const boots = makeToon(PALETTE.bootBrown);

  return {
    grassBase,
    grassPatches,
    dirtPath,
    roadRut,
    sandShore,
    cliffEarth,
    waterOcean,
    waterPond,
    foamRing,
    soilTilled,
    soilFurrow,
    soilBorder,
    barnRed,
    barnTrim,
    roofDark,
    roofTerracotta,
    roofMetal,
    thatchRoof,
    shingleRoof,
    houseWall,
    weatheredWall,
    agedPlank,
    oldRoof,
    rope,
    smokePuff,
    tuftInstanced,
    particleInstanced,
    stone,
    stoneDark,
    woodLight,
    woodMedium,
    woodDark,
    windowGlow,
    lanternGlow,
    shutterGreen,
    hayGold,
    twineBrown,
    awningWhite,
    awningRed,
    awningBlue,
    awningGreen,
    tractorGreen,
    tractorRed,
    tractorYellow,
    tireRubber,
    metalSteel,
    metalDark,
    glassCab,
    greenhouseGlass,
    headlightGlow,
    pineLeaves,
    oakLeaves,
    bushLeaves,
    leafSunlit,
    leafBright,
    leafMid,
    leafDeep,
    leafWillow,
    mossGreen,
    bark,
    birchBark,
    appleRed,
    berryRed,
    pearYellow,
    dandelionYellow,
    daisyWhite,
    pumpkinOrange,
    carrotOrange,
    cabbageGreen,
    radishPink,
    windmillPlaster,
    sailCloth,
    burlap,
    leafAccent,
    lilyPad,
    blossomPink,
    contactShadow,
    skinTones,
    cheekRosy,
    woolCream,
    denim,
    strawHat,
    boots,
    gradientMap,
    getFlatMaterial,
    getPaintedMaterial,
    attachOutline: attachStorybookOutline,
    geo,
    maxAnisotropy,
    disposables,
  };
}
