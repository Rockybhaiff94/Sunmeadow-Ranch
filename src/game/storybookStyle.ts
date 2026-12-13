import * as THREE from 'three';

/**
 * Storybook Illustration Art Direction System (Stage 7).
 *
 * Matches the hand-illustrated watercolour reference sheets:
 * - One centralized harmonious PALETTE (4 leaf greens, warm woods, barn red,
 *   buttery thatch yellow, pastel blossom pink, cream stone, cool lavender shadows).
 * - Custom soft 3-step toon gradient shading with cool purple-blue shadows & warm rim light.
 * - Thin warm-brown inverted-hull outlines (35–45% darker warm brown than each object's colour,
 *   never thick black), controlled globally via uOutlineStrength uniform (0..1).
 * - Procedural tileable hand-painted CanvasTextures (brush marks, wood grain, thatch, shingles,
 *   cobblestone, plaster, soil, bark, birch bark) with zero external file loads.
 * - Subtle per-instance hue/lightness jitter so no two trees or bushes look identical.
 */

export const PALETTE = {
  // Foliage greens (matching reference tree & bush sheets)
  leafSunlit: 0x9ec45a,
  leafBright: 0x7eb252,
  leafMid: 0x629648,
  leafDeep: 0x45733c,
  leafPine: 0x477746,
  leafForestFar: 0x3b6446,
  leafWillow: 0x86b15c,
  mossGreen: 0x7da14c,

  // Ground & biomes
  meadowBase: 0x8db85e,
  meadowWarm: 0x9dc268,
  meadowCool: 0x7aa857,
  orchardGrass: 0x95bc5c,
  flowerMeadow: 0xa2c76b,
  forestFloor: 0x5c8046,
  dirtWarm: 0xc9a273,
  dirtRut: 0xa98256,
  soilDry: 0x8f6745,
  soilWet: 0x68482f,
  sandBank: 0xdec48e,

  // Buildings & architecture (matching cottage, barn, shed, greenhouse references)
  plasterCream: 0xf4ebd6,
  plasterWarm: 0xeadcc2,
  thatchGold: 0xe3bf68,
  thatchShadow: 0xc9a04c,
  barnRed: 0xb94a3c,
  barnRedDeep: 0x9c392d,
  barnTrimCream: 0xf7f1e3,
  shingleBrown: 0x8d6346,
  shingleSlate: 0x6e6a6f,
  roofTerracotta: 0xc56b4b,
  roofMetal: 0x8e9da6,
  stoneCream: 0xcfc7b5,
  stoneWarm: 0xb7ae9c,
  stoneDeep: 0x8d867a,
  woodLight: 0xd2a46d,
  woodWarm: 0xa97848,
  woodDark: 0x765031,
  barkWarm: 0x875f3d,
  birchBark: 0xebe4d4,
  shutterSage: 0x648b63,
  greenhouseGlass: 0xcce8eb,
  windowWarm: 0xffe8a3,

  // Flowers, fruit & accents
  appleRed: 0xd9483b,
  berryRed: 0xd43d48,
  blossomPink: 0xf6c1ce,
  blossomCenter: 0xf4d36c,
  pearYellow: 0xc8cc58,
  dandelionYellow: 0xf4cf56,
  daisyWhite: 0xfbf6e8,
  pumpkinOrange: 0xe78436,
  carrotOrange: 0xe87e34,
  radishPink: 0xd94f6e,
  cabbageGreen: 0x7db363,
  hayGold: 0xe9c96c,
  wateringCanMetal: 0x9db0b5,

  // Water & sky
  waterPastel: 0x7ac3cf,
  waterDeep: 0x5da9ba,
  waterFoam: 0xf3f8f2,
  skyZenithDay: 0x8ec9e8,
  skyHorizonDay: 0xf6ebd4,
  skyZenithDawn: 0x99a9d4,
  skyHorizonDawn: 0xf7c5a1,
  skyZenithDusk: 0x686f9e,
  skyHorizonDusk: 0xee9e7c,
  skyZenithNight: 0x243154,
  skyHorizonNight: 0x454f7a,
  mountainFar: 0x8e9ebc,
  mountainSnow: 0xf4eee6,

  // Storybook shadow & linework
  shadowTint: 0x7b84b4, // Cool soft lavender-blue shadow tint
  warmRim: 0xfff1cc,
  outlineInk: 0x573b27, // Warm brown storybook ink (never harsh black)

  // Vehicles (soft storybook register)
  tractorGreen: 0x599456,
  tractorRed: 0xc85545,
  tractorYellow: 0xe5be52,
  tireCharcoal: 0x453f3d,
  steelSoft: 0xb6c0c4,
  ironSoft: 0x5a5658,

  // Characters & animals
  skinLight: 0xf4c9a6,
  skinMid: 0xdba57e,
  skinWarm: 0xa16c49,
  denimBlue: 0x557aa6,
  strawHat: 0xebd07d,
  bootBrown: 0x6c482e,
  woolCream: 0xf7f1e1,
  cheekRosy: 0xea9387,
} as const;

export type ProceduralTextureKind =
  | 'paint'
  | 'wood'
  | 'thatch'
  | 'shingles'
  | 'stone'
  | 'soil'
  | 'bark'
  | 'birch'
  | 'plaster'
  | 'grass';

/** Global live uniform shared by all storybook materials and inverted-hull outlines. */
export const STORYBOOK_UNIFORMS = {
  uOutlineStrength: { value: 0.72 },
  uShadowTint: { value: new THREE.Color(PALETTE.shadowTint) },
  uRimColor: { value: new THREE.Color(PALETTE.warmRim) },
  uRimStrength: { value: 0.22 },
  uTime: { value: 0 },
  uWindStrength: { value: 1.0 },
};

export function setGlobalOutlineStrength(strength: number): void {
  STORYBOOK_UNIFORMS.uOutlineStrength.value = Math.max(0, Math.min(1, strength));
}

export function setGlobalWindEnabled(enabled: boolean): void {
  STORYBOOK_UNIFORMS.uWindStrength.value = enabled ? 1.0 : 0.0;
}

/**
 * Soft 3-step toon gradient DataTexture with smooth transitions between shadow, midtone, and sunlit band
 * (avoids harsh cartoon black lines and gives a gentle gouache/watercolour storybook rolloff).
 */
export function createStorybookGradientMap(): THREE.DataTexture {
  const width = 32;
  const data = new Uint8Array(width * 4);
  for (let i = 0; i < width; i++) {
    const t = i / (width - 1);
    let shade: number;
    if (t < 0.34) {
      // Soft shadow band (stays bright enough for watercolour legibility)
      const u = t / 0.34;
      shade = 0.54 + u * u * 0.14;
    } else if (t < 0.68) {
      // Midtone band
      const u = (t - 0.34) / 0.34;
      shade = 0.72 + Math.sin(u * Math.PI * 0.5) * 0.14;
    } else {
      // Sunlit highlight band
      const u = (t - 0.68) / 0.32;
      shade = 0.88 + u * 0.12;
    }
    const v = Math.round(Math.max(0, Math.min(255, shade * 255)));
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, width, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Seeded PRNG for deterministic procedural painted textures.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates seamless tileable low-contrast hand-painted storybook CanvasTextures.
 * Because textures are multiplicative onto `material.color`, we keep them bright (~215-255)
 * with subtle warm/cool brushstroke variation so materials retain clean watercolour colors.
 */
export function createProceduralStorybookTexture(
  kind: ProceduralTextureKind,
  maxAnisotropy = 4
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const rand = mulberry32(kind.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 17));

  // Base bright cream-white so material color tints cleanly
  ctx.fillStyle = '#f5f2eb';
  ctx.fillRect(0, 0, size, size);

  const drawWrapped = (fn: (ox: number, oy: number) => void) => {
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        fn(ox, oy);
      }
    }
  };

  if (kind === 'paint' || kind === 'plaster') {
    const count = kind === 'plaster' ? 65 : 85;
    for (let i = 0; i < count; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const rx = 8 + rand() * 20;
      const ry = 4 + rand() * 11;
      const rot = rand() * Math.PI;
      const warm = rand() > 0.5;
      ctx.fillStyle = warm ? 'rgba(222, 206, 182, 0.14)' : 'rgba(255, 252, 244, 0.18)';
      drawWrapped((ox, oy) => {
        ctx.save();
        ctx.translate(x + ox, y + oy);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    }
  } else if (kind === 'grass') {
    for (let i = 0; i < 110; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const rx = 6 + rand() * 14;
      const ry = 4 + rand() * 10;
      ctx.fillStyle =
        rand() > 0.45 ? 'rgba(205, 224, 185, 0.18)' : 'rgba(255, 250, 225, 0.15)';
      drawWrapped((ox, oy) => {
        ctx.beginPath();
        ctx.ellipse(x + ox, y + oy, rx, ry, rand() * 0.5, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    // Delicate painted grass strokes
    ctx.strokeStyle = 'rgba(130, 152, 108, 0.18)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 65; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const h = 5 + rand() * 7;
      drawWrapped((ox, oy) => {
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.quadraticCurveTo(x + ox + 2, y + oy - h * 0.5, x + ox + (rand() - 0.5) * 4, y + oy - h);
        ctx.stroke();
      });
    }
  } else if (kind === 'wood') {
    // Hand-painted vertical wood planks + soft grain
    const plankCount = 4;
    const pw = size / plankCount;
    for (let p = 0; p < plankCount; p++) {
      const shade = 236 + Math.floor((rand() - 0.5) * 20);
      ctx.fillStyle = `rgb(${shade}, ${shade - 4}, ${shade - 10})`;
      ctx.fillRect(p * pw, 0, pw, size);
      // Soft hand-drawn plank seam
      ctx.strokeStyle = 'rgba(128, 92, 60, 0.28)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p * pw + 0.5, 0);
      ctx.lineTo(p * pw + 0.5, size);
      ctx.stroke();
      // Subtle grain waves
      ctx.strokeStyle = 'rgba(155, 118, 82, 0.16)';
      ctx.lineWidth = 1.1;
      for (let g = 0; g < 6; g++) {
        const gx = p * pw + 4 + rand() * (pw - 8);
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.bezierCurveTo(gx + 2, size * 0.33, gx - 2, size * 0.66, gx, size);
        ctx.stroke();
      }
    }
  } else if (kind === 'thatch') {
    // Layered warm golden straw rows
    for (let row = 0; row < 8; row++) {
      const y = row * (size / 8);
      ctx.fillStyle = row % 2 === 0 ? 'rgba(235, 215, 168, 0.25)' : 'rgba(255, 245, 214, 0.22)';
      ctx.fillRect(0, y, size, size / 8);
      ctx.strokeStyle = 'rgba(158, 120, 62, 0.24)';
      ctx.lineWidth = 1.2;
      for (let s = 0; s < 22; s++) {
        const sx = rand() * size;
        const dx = (rand() - 0.5) * 4;
        ctx.beginPath();
        ctx.moveTo(sx, y);
        ctx.lineTo(sx + dx, y + size / 8 + 3);
        ctx.stroke();
      }
    }
  } else if (kind === 'shingles') {
    const rows = 6;
    const cols = 5;
    const rh = size / rows;
    const cw = size / cols;
    for (let r = 0; r < rows; r++) {
      const xOff = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + xOff;
        const y = r * rh;
        const v = 232 + Math.floor((rand() - 0.5) * 26);
        ctx.fillStyle = `rgb(${v}, ${v - 3}, ${v - 7})`;
        ctx.fillRect(x + 1, y + 1, cw - 2, rh - 2);
        ctx.strokeStyle = 'rgba(110, 82, 58, 0.28)';
        ctx.lineWidth = 1.3;
        ctx.strokeRect(x + 1, y + 1, cw - 2, rh - 2);
      }
    }
  } else if (kind === 'stone') {
    // Soft rounded storybook cobblestones
    ctx.fillStyle = '#ddd6c8';
    ctx.fillRect(0, 0, size, size);
    const rows = 5;
    const cols = 4;
    const rh = size / rows;
    const cw = size / cols;
    for (let r = 0; r < rows; r++) {
      const xOff = (r % 2) * (cw * 0.45);
      for (let c = -1; c <= cols; c++) {
        const cx = c * cw + xOff + cw * 0.5;
        const cy = r * rh + rh * 0.5;
        const w = cw * (0.42 + rand() * 0.08);
        const h = rh * (0.38 + rand() * 0.08);
        const v = 234 + Math.floor((rand() - 0.5) * 26);
        ctx.fillStyle = `rgb(${v}, ${v - 2}, ${v - 6})`;
        ctx.strokeStyle = 'rgba(125, 114, 98, 0.34)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(cx, cy, w, h, (rand() - 0.5) * 0.14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  } else if (kind === 'soil') {
    for (let i = 0; i < 95; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 3 + rand() * 9;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(165, 130, 96, 0.18)' : 'rgba(245, 228, 204, 0.16)';
      drawWrapped((ox, oy) => {
        ctx.beginPath();
        ctx.ellipse(x + ox, y + oy, r * 1.4, r * 0.75, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  } else if (kind === 'bark') {
    for (let i = 0; i < 36; i++) {
      const x = rand() * size;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(130, 96, 66, 0.24)' : 'rgba(255, 244, 224, 0.18)';
      ctx.lineWidth = 1.5 + rand() * 2;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + 3, size * 0.33, x - 3, size * 0.66, x, size);
      ctx.stroke();
    }
  } else if (kind === 'birch') {
    ctx.fillStyle = '#faf6ec';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 38; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const w = 10 + rand() * 22;
      const h = 2 + rand() * 2.4;
      ctx.fillStyle = 'rgba(116, 92, 74, 0.42)';
      drawWrapped((ox, oy) => {
        ctx.beginPath();
        ctx.ellipse(x + ox, y + oy, w * 0.5, h * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(4, maxAnisotropy);
  return tex;
}

/**
 * Patches a MeshToonMaterial via onBeforeCompile so shadowed regions receive a soft
 * cool lavender-blue watercolour tint (never dull gray/black) plus a gentle warm rim light.
 */
export function applyStorybookToonShader(mat: THREE.MeshToonMaterial): THREE.MeshToonMaterial {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uShadowTint = STORYBOOK_UNIFORMS.uShadowTint;
    shader.uniforms.uRimColor = STORYBOOK_UNIFORMS.uRimColor;
    shader.uniforms.uRimStrength = STORYBOOK_UNIFORMS.uRimStrength;

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uShadowTint;
        uniform vec3 uRimColor;
        uniform float uRimStrength;`
      )
      .replace(
        '#include <dithering_fragment>',
        `
        // Soft storybook cool purple-blue lift in shadows + warm golden rim
        float sbLuma = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
        float sbShadowMask = smoothstep(0.58, 0.16, sbLuma);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * uShadowTint * 1.28 + uShadowTint * 0.04, sbShadowMask * 0.26);

        #ifdef USE_NORMAL
          vec3 sbN = normalize(vNormal);
          vec3 sbV = normalize(vViewPosition);
          float sbRim = pow(1.0 - clamp(dot(sbN, sbV), 0.0, 1.0), 2.6);
          gl_FragColor.rgb += uRimColor * sbRim * uRimStrength * 0.35;
        #endif
        #include <dithering_fragment>`
      );
  };
  mat.customProgramCacheKey = () => 'storybook-toon-v1';
  return mat;
}

/**
 * Computes a warm-brown storybook outline color roughly 38–42% darker than the object's own color,
 * blended gently toward warm sepia ink so outlines never look harsh or pure black.
 */
export function computeStorybookOutlineColor(baseHex: number): THREE.Color {
  const c = new THREE.Color(baseHex);
  const ink = new THREE.Color(PALETTE.outlineInk);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, Math.min(0.65, hsl.s * 0.85), Math.max(0.14, hsl.l * 0.56));
  c.lerp(ink, 0.38);
  return c;
}

const _outlineMaterialCache = new Map<string, THREE.ShaderMaterial>();

/**
 * Returns a shared thin warm-brown inverted-hull ShaderMaterial that expands vertices along
 * normals proportionally to `uOutlineStrength` (0..1) and attenuates cleanly with distance
 * so lines stay a crisp ~1–1.5px and never turn into thick black blobs.
 */
export function getStorybookOutlineMaterial(baseHex: number, thickness = 0.022): THREE.ShaderMaterial {
  const key = `${baseHex.toString(16)}:${thickness.toFixed(4)}`;
  let mat = _outlineMaterialCache.get(key);
  if (!mat) {
    const col = computeStorybookOutlineColor(baseHex);
    mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: true,
      transparent: false,
      fog: true,
      uniforms: {
        uOutlineColor: { value: col },
        uThickness: { value: thickness },
        uOutlineStrength: STORYBOOK_UNIFORMS.uOutlineStrength,
        fogColor: { value: new THREE.Color(PALETTE.skyHorizonDay) },
        fogNear: { value: 78 },
        fogFar: { value: 210 },
      },
      vertexShader: `
        uniform float uThickness;
        uniform float uOutlineStrength;
        varying float vFogDepth;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          float dist = max(6.0, -mvPos.z);
          // Thin, screen-consistent 1..1.5px equivalent width, fades out gracefully far away
          float distScale = clamp(dist * 0.032, 0.55, 1.45) * smoothstep(130.0, 28.0, dist);
          float expand = uThickness * uOutlineStrength * distScale;
          vec3 displaced = position + normalize(normal) * expand;
          vec4 outMv = modelViewMatrix * vec4(displaced, 1.0);
          vFogDepth = -outMv.z;
          gl_Position = projectionMatrix * outMv;
        }
      `,
      fragmentShader: `
        uniform vec3 uOutlineColor;
        uniform float uOutlineStrength;
        uniform vec3 fogColor;
        uniform float fogNear;
        uniform float fogFar;
        varying float vFogDepth;
        void main() {
          if (uOutlineStrength < 0.02) discard;
          float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
          vec3 col = mix(uOutlineColor, fogColor, fogFactor);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    _outlineMaterialCache.set(key, mat);
  }
  return mat;
}

/** Syncs fog uniforms on all cached storybook outline materials with the active sky horizon fog. */
export function syncOutlineFog(fogColor: THREE.Color, fogNear: number, fogFar: number): void {
  for (const mat of _outlineMaterialCache.values()) {
    mat.uniforms.fogColor.value.copy(fogColor);
    mat.uniforms.fogNear.value = fogNear;
    mat.uniforms.fogFar.value = fogFar;
  }
}

/**
 * Adds a thin warm-brown inverted-hull storybook outline child mesh to a hero mesh.
 * Reuses the exact same shared BufferGeometry (zero extra geometry memory).
 */
export function attachStorybookOutline(
  mesh: THREE.Mesh,
  baseHex: number,
  thickness = 0.022
): THREE.Mesh {
  const safeThickness = thickness > 0.25 ? 0.02 : Math.max(0.008, thickness);
  const outlineMat = getStorybookOutlineMaterial(baseHex, safeThickness);
  const hull = new THREE.Mesh(mesh.geometry, outlineMat);
  hull.castShadow = false;
  hull.receiveShadow = false;
  hull.userData.isStorybookOutline = true;
  mesh.add(hull);
  return hull;
}

/**
 * Adds subtle per-instance hue & lightness variation so no two trees, bushes, or stones look identical.
 */
export function varyStorybookColor(baseHex: number, seed: number, hueJitter = 0.025, lightJitter = 0.055): THREE.Color {
  const c = new THREE.Color(baseHex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  const s1 = Math.sin(seed * 12.9898) * 43758.5453;
  const r1 = s1 - Math.floor(s1) - 0.5;
  const s2 = Math.sin(seed * 78.233 + 1.7) * 43758.5453;
  const r2 = s2 - Math.floor(s2) - 0.5;
  c.setHSL(
    (hsl.h + r1 * hueJitter * 2 + 1) % 1,
    Math.max(0.05, Math.min(0.95, hsl.s + r2 * 0.05)),
    Math.max(0.12, Math.min(0.92, hsl.l + r2 * lightJitter * 2))
  );
  return c;
}
