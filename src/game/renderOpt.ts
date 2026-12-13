import * as THREE from 'three';

/**
 * Pure Three.js rendering optimization utilities:
 * 1. World-space shadow-map texel snapping (prevents shadow swimming when the directional
 *    sun light follows the player).
 * 2. Shared BufferGeometry pool (reuses identical primitive geometries across buildings,
 *    vehicles, animals, props, and character limbs, eliminating duplicate GPU buffers).
 * 3. Static subtree matrix freezing (disables redundant per-frame matrixWorld recomputation
 *    for immovable world geometry).
 */

export interface SnappedShadowTarget {
  x: number;
  z: number;
}

/**
 * Quantizes a directional light's world-space target (x, z) to exact shadow-map texel
 * increments so shadow edges never shimmer or crawl as the player moves smoothly.
 */
export function snapShadowTargetToTexel(
  x: number,
  z: number,
  shadowBounds: number,
  shadowMapSize: number,
  out: SnappedShadowTarget = { x: 0, z: 0 }
): SnappedShadowTarget {
  const worldUnitsPerTexel = (shadowBounds * 2) / Math.max(1, shadowMapSize);
  out.x = Math.round(x / worldUnitsPerTexel) * worldUnitsPerTexel;
  out.z = Math.round(z / worldUnitsPerTexel) * worldUnitsPerTexel;
  return out;
}

/**
 * Computes a tight directional shadow frustum half-extent tailored to the current camera zoom
 * distance so shadow texel density stays crisp without wasting resolution off-screen.
 */
export function computeShadowFrustumHalfExtent(
  cameraDistance: number,
  minBounds = 22,
  maxBounds = 34
): number {
  const scaled = cameraDistance * 1.12;
  return Math.max(minBounds, Math.min(maxBounds, scaled));
}

/**
 * Reusable geometry cache keyed by primitive type & quantized parameters.
 * Tagged with `userData.shared = true` so removing individual spawned objects from the
 * scene never disposes buffers still used by other instances.
 */
export class SharedGeometryPool {
  private readonly cache = new Map<string, THREE.BufferGeometry>();

  private getOrCreate(key: string, factory: () => THREE.BufferGeometry): THREE.BufferGeometry {
    let geo = this.cache.get(key);
    if (!geo) {
      geo = factory();
      geo.userData.shared = true;
      this.cache.set(key, geo);
    }
    return geo;
  }

  public box(w: number, h: number, d: number): THREE.BufferGeometry {
    const key = `box:${w.toFixed(3)}:${h.toFixed(3)}:${d.toFixed(3)}`;
    return this.getOrCreate(key, () => new THREE.BoxGeometry(w, h, d));
  }

  public cylinder(
    rTop: number,
    rBot: number,
    h: number,
    radialSegments = 8
  ): THREE.BufferGeometry {
    const key = `cyl:${rTop.toFixed(3)}:${rBot.toFixed(3)}:${h.toFixed(3)}:${radialSegments}`;
    return this.getOrCreate(key, () => new THREE.CylinderGeometry(rTop, rBot, h, radialSegments));
  }

  public cone(r: number, h: number, radialSegments = 6): THREE.BufferGeometry {
    const key = `cone:${r.toFixed(3)}:${h.toFixed(3)}:${radialSegments}`;
    return this.getOrCreate(key, () => new THREE.ConeGeometry(r, h, radialSegments));
  }

  public sphere(
    r: number,
    widthSegments = 8,
    heightSegments = 6,
    thetaLength = Math.PI
  ): THREE.BufferGeometry {
    const key = `sph:${r.toFixed(3)}:${widthSegments}:${heightSegments}:${thetaLength.toFixed(3)}`;
    return this.getOrCreate(
      key,
      () => new THREE.SphereGeometry(r, widthSegments, heightSegments, 0, Math.PI * 2, 0, thetaLength)
    );
  }

  public circle(r: number, segments = 16): THREE.BufferGeometry {
    const key = `cir:${r.toFixed(3)}:${segments}`;
    return this.getOrCreate(key, () => new THREE.CircleGeometry(r, segments));
  }

  public dodecahedron(r: number, detail = 0): THREE.BufferGeometry {
    const key = `dod:${r.toFixed(3)}:${detail}`;
    return this.getOrCreate(key, () => new THREE.DodecahedronGeometry(r, detail));
  }

  public torus(
    r: number,
    tube: number,
    radialSegments = 6,
    tubularSegments = 12,
    arc = Math.PI * 2
  ): THREE.BufferGeometry {
    const key = `tor:${r.toFixed(3)}:${tube.toFixed(3)}:${radialSegments}:${tubularSegments}:${arc.toFixed(3)}`;
    return this.getOrCreate(
      key,
      () => new THREE.TorusGeometry(r, tube, radialSegments, tubularSegments, arc)
    );
  }

  public custom(key: string, factory: () => THREE.BufferGeometry): THREE.BufferGeometry {
    return this.getOrCreate(`custom:${key}`, factory);
  }

  public get size(): number {
    return this.cache.size;
  }

  public dispose(): void {
    for (const geo of this.cache.values()) {
      geo.dispose();
    }
    this.cache.clear();
  }
}

/**
 * Freezes local matrices on a static Object3D hierarchy after computing their final transform.
 * Prevents Three.js from recomputing unchanged matrices every frame.
 */
export function freezeStaticHierarchy(
  root: THREE.Object3D,
  skipPredicate?: (obj: THREE.Object3D) => boolean
): void {
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    if (skipPredicate && skipPredicate(obj)) return;
    obj.updateMatrix();
    obj.matrixAutoUpdate = false;
  });
}

/**
 * Safely disposes only non-shared geometries inside a removed subtree,
 * protecting pooled geometries that other live scene objects still reference.
 */
export function disposeUnsharedGeometries(root: THREE.Object3D): void {
  root.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const geo = (child as THREE.Mesh).geometry;
      if (geo && !geo.userData?.shared) {
        geo.dispose();
      }
    }
  });
}
