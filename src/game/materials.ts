import * as THREE from 'three';
import { SharedGeometryPool } from './renderOpt';

/**
 * Shared procedural material, geometry & texture library for Sunmeadow Ranch.
 * Every material uses flat shading for a cheerful low-poly look, with distinct
 * roughness/metalness contrast across adjacent parts, zero external file loads,
 * and strict deduplication via getFlatMaterial() + SharedGeometryPool.
 */
export interface MaterialLibrary {
  grassBase: THREE.MeshStandardMaterial;
  grassPatches: THREE.MeshStandardMaterial[];
  dirtPath: THREE.MeshStandardMaterial;
  sandShore: THREE.MeshStandardMaterial;
  cliffEarth: THREE.MeshStandardMaterial;
  waterOcean: THREE.MeshStandardMaterial;
  waterPond: THREE.MeshStandardMaterial;
  foamRing: THREE.MeshStandardMaterial;
  soilTilled: THREE.MeshStandardMaterial;
  soilFurrow: THREE.MeshStandardMaterial;
  soilBorder: THREE.MeshStandardMaterial;
  barnRed: THREE.MeshStandardMaterial;
  barnTrim: THREE.MeshStandardMaterial;
  roofDark: THREE.MeshStandardMaterial;
  roofTerracotta: THREE.MeshStandardMaterial;
  roofMetal: THREE.MeshStandardMaterial;
  houseWall: THREE.MeshStandardMaterial;
  weatheredWall: THREE.MeshStandardMaterial;
  agedPlank: THREE.MeshStandardMaterial;
  oldRoof: THREE.MeshStandardMaterial;
  rope: THREE.MeshStandardMaterial;
  smokePuff: THREE.MeshStandardMaterial;
  tuftInstanced: THREE.MeshLambertMaterial;
  particleInstanced: THREE.MeshLambertMaterial;
  stone: THREE.MeshStandardMaterial;
  stoneDark: THREE.MeshStandardMaterial;
  woodLight: THREE.MeshStandardMaterial;
  woodMedium: THREE.MeshStandardMaterial;
  woodDark: THREE.MeshStandardMaterial;
  windowGlow: THREE.MeshStandardMaterial;
  shutterGreen: THREE.MeshStandardMaterial;
  hayGold: THREE.MeshStandardMaterial;
  twineBrown: THREE.MeshStandardMaterial;
  awningWhite: THREE.MeshStandardMaterial;
  awningRed: THREE.MeshStandardMaterial;
  awningBlue: THREE.MeshStandardMaterial;
  awningGreen: THREE.MeshStandardMaterial;
  tractorGreen: THREE.MeshStandardMaterial;
  tractorRed: THREE.MeshStandardMaterial;
  tractorYellow: THREE.MeshStandardMaterial;
  tireRubber: THREE.MeshStandardMaterial;
  metalSteel: THREE.MeshStandardMaterial;
  metalDark: THREE.MeshStandardMaterial;
  glassCab: THREE.MeshStandardMaterial;
  headlightGlow: THREE.MeshStandardMaterial;
  pineLeaves: THREE.MeshStandardMaterial;
  oakLeaves: THREE.MeshStandardMaterial;
  bushLeaves: THREE.MeshStandardMaterial;
  bark: THREE.MeshStandardMaterial;
  windmillPlaster: THREE.MeshStandardMaterial;
  sailCloth: THREE.MeshStandardMaterial;
  burlap: THREE.MeshStandardMaterial;
  leafAccent: THREE.MeshStandardMaterial;
  lilyPad: THREE.MeshStandardMaterial;
  blossomPink: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  skinTones: THREE.MeshStandardMaterial[];
  denim: THREE.MeshStandardMaterial;
  strawHat: THREE.MeshStandardMaterial;
  boots: THREE.MeshStandardMaterial;
  /** Returns a deduplicated shared flat-shaded MeshStandardMaterial for (color, roughness, metalness). */
  getFlatMaterial: (
    color: number,
    roughness?: number,
    metalness?: number
  ) => THREE.MeshStandardMaterial;
  /** Shared geometry pool reused across world props, items, player, and catalog spawns. */
  geo: SharedGeometryPool;
  /** Maximum supported texture anisotropy for procedural CanvasTextures. */
  maxAnisotropy: number;
  disposables: (THREE.Material | THREE.Texture)[];
}

function createNoiseBumpTexture(size = 128, contrast = 32): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(size, size);
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.floor(128 + (rand() - 0.5) * contrast * 2);
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

function createContactShadowTexture(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(18, 28, 16, 0.55)');
    grad.addColorStop(0.55, 'rgba(18, 28, 16, 0.28)');
    grad.addColorStop(1, 'rgba(18, 28, 16, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMaterialLibrary(maxAnisotropy = 4): MaterialLibrary {
  const disposables: (THREE.Material | THREE.Texture)[] = [];
  const flatCache = new Map<string, THREE.MeshStandardMaterial>();
  const geo = new SharedGeometryPool();

  const track = <T extends THREE.Material | THREE.Texture>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const groundBump = createNoiseBumpTexture(128, 36);
  if (groundBump) {
    groundBump.anisotropy = Math.min(4, maxAnisotropy);
    track(groundBump);
  }
  const shadowTex = createContactShadowTexture();
  if (shadowTex) {
    track(shadowTex);
  }

  const getFlatMaterial = (
    color: number,
    roughness = 0.85,
    metalness = 0.0
  ): THREE.MeshStandardMaterial => {
    const key = `${color.toString(16)}:${roughness.toFixed(2)}:${metalness.toFixed(2)}`;
    let mat = flatCache.get(key);
    if (!mat) {
      mat = track(
        new THREE.MeshStandardMaterial({
          color,
          roughness,
          metalness,
          flatShading: true,
        })
      );
      flatCache.set(key, mat);
    }
    return mat;
  };

  const flat = (
    color: number,
    roughness = 0.85,
    metalness = 0.0,
    extra?: Partial<THREE.MeshStandardMaterialParameters>
  ): THREE.MeshStandardMaterial => {
    if (!extra || Object.keys(extra).length === 0) {
      return getFlatMaterial(color, roughness, metalness);
    }
    return track(
      new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness,
        flatShading: true,
        ...extra,
      })
    );
  };

  const grassBase = flat(
    0x4e9e3a,
    0.94,
    0.0,
    groundBump ? { bumpMap: groundBump, bumpScale: 0.04 } : undefined
  );

  const grassPatches = [
    flat(0x438e31, 0.94, 0.0, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    flat(0x5bad43, 0.94, 0.0, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    flat(0x65b84b, 0.92, 0.0, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    flat(0x3c822c, 0.95, 0.0, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
  ];

  const dirtPath = flat(0xb58a58, 0.95, 0.0, {
    ...(groundBump ? { bumpMap: groundBump, bumpScale: 0.05 } : {}),
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const sandShore = flat(0xd9ba7c, 0.92, 0.0);
  const cliffEarth = flat(0x8a643f, 0.95, 0.0);

  const waterOcean = flat(0x2d94c7, 0.24, 0.06, {
    transparent: true,
    opacity: 0.94,
  });

  const waterPond = flat(0x2db4d1, 0.18, 0.08, {
    transparent: true,
    opacity: 0.92,
  });

  const foamRing = flat(0xdbf6ff, 0.45, 0.0, {
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const soilTilled = flat(
    0x5b3921,
    0.96,
    0.0,
    groundBump ? { bumpMap: groundBump, bumpScale: 0.07 } : undefined
  );
  const soilFurrow = flat(0x472a16, 0.98, 0.0);
  const soilBorder = flat(0x7d5836, 0.9, 0.0);

  const barnRed = flat(0xb82e22, 0.72, 0.04);
  const barnTrim = flat(0xf6efe2, 0.65, 0.02);
  const roofDark = flat(0x4b4648, 0.78, 0.08);
  const roofTerracotta = flat(0xb8583c, 0.76, 0.04);
  const roofMetal = flat(0x7c8a96, 0.42, 0.55);

  const houseWall = flat(0xf2e3c6, 0.84, 0.0);
  const weatheredWall = flat(0xa68967, 0.94, 0.0);
  const agedPlank = flat(0x876a4a, 0.95, 0.0);
  const oldRoof = flat(0x6f4a37, 0.9, 0.0);
  const rope = flat(0xd8b97c, 0.94, 0.0);
  const smokePuff = flat(0xeae5dc, 1.0, 0.0, {
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const tuftInstanced = track(
    new THREE.MeshLambertMaterial({
      color: 0xffffff,
      flatShading: true,
    })
  );
  const particleInstanced = track(
    new THREE.MeshLambertMaterial({
      color: 0xffffff,
      flatShading: true,
    })
  );

  const stone = flat(0x9b9a94, 0.9, 0.04);
  const stoneDark = flat(0x6d6e6a, 0.92, 0.05);

  const woodLight = flat(0xc9965c, 0.84, 0.0);
  const woodMedium = flat(0x9b6b3e, 0.86, 0.0);
  const woodDark = flat(0x694528, 0.88, 0.0);

  const windowGlow = flat(0xfff1b8, 0.25, 0.05, {
    emissive: new THREE.Color(0xffbe55),
    emissiveIntensity: 0.15,
  });
  const shutterGreen = flat(0x3f7b4c, 0.76, 0.02);

  const hayGold = flat(0xe4bc55, 0.95, 0.0);
  const twineBrown = flat(0x7d532d, 0.9, 0.0);

  const awningWhite = flat(0xfaf5eb, 0.78, 0.0);
  const awningRed = flat(0xd9483b, 0.74, 0.02);
  const awningBlue = flat(0x3277c2, 0.74, 0.02);
  const awningGreen = flat(0x3e9b5a, 0.74, 0.02);

  const tractorGreen = flat(0x2f994a, 0.32, 0.28);
  const tractorRed = flat(0xd64333, 0.36, 0.22);
  const tractorYellow = flat(0xf0c138, 0.36, 0.24);
  const tireRubber = flat(0x26282b, 0.92, 0.02);
  const metalSteel = flat(0xb8c4ce, 0.32, 0.78);
  const metalDark = flat(0x393f47, 0.42, 0.72);
  const glassCab = flat(0xaad9f0, 0.15, 0.1, {
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const headlightGlow = flat(0xfff7cc, 0.2, 0.1, {
    emissive: new THREE.Color(0xffe999),
    emissiveIntensity: 0.35,
  });

  const pineLeaves = flat(0x2f7d44, 0.88, 0.0);
  const oakLeaves = flat(0x4ea346, 0.86, 0.0);
  const bushLeaves = flat(0x46963e, 0.88, 0.0);
  const bark = flat(0x754e31, 0.94, 0.0);

  const windmillPlaster = flat(0xefe6d4, 0.86, 0.0);
  const sailCloth = flat(0xfbf4e4, 0.82, 0.0, { side: THREE.DoubleSide });

  const burlap = flat(0xc69c65, 0.94, 0.0);
  const leafAccent = flat(0x4db346, 0.75, 0.0);
  const lilyPad = flat(0x459e48, 0.7, 0.0);
  const blossomPink = flat(0xf68eb4, 0.72, 0.0);

  const contactShadow = track(
    new THREE.MeshBasicMaterial({
      ...(shadowTex ? { map: shadowTex } : { color: 0x121c10 }),
      transparent: true,
      depthWrite: false,
      opacity: 0.82,
    })
  );

  const skinTones = [flat(0xf2c29b, 0.82, 0.0), flat(0xd99e73, 0.82, 0.0), flat(0x8f5b3c, 0.82, 0.0)];
  const denim = flat(0x375f96, 0.86, 0.0);
  const strawHat = flat(0xe8c768, 0.9, 0.0);
  const boots = flat(0x523420, 0.82, 0.05);

  return {
    grassBase,
    grassPatches,
    dirtPath,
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
    headlightGlow,
    pineLeaves,
    oakLeaves,
    bushLeaves,
    bark,
    windmillPlaster,
    sailCloth,
    burlap,
    leafAccent,
    lilyPad,
    blossomPink,
    contactShadow,
    skinTones,
    denim,
    strawHat,
    boots,
    getFlatMaterial,
    geo,
    maxAnisotropy,
    disposables,
  };
}
