import * as THREE from 'three';

export interface NightLightEmitter {
  id: string;
  x: number;
  y: number;
  z: number;
  color: number;
  intensity: number;
  distance: number;
  priority: number; // higher = kept in active PointLight pool first (e.g. player lantern)
  alwaysOn?: boolean;
  flicker?: number; // subtle warm flame flicker
  haloMesh?: THREE.Sprite;
  groundPoolMesh?: THREE.Mesh;
}

/**
 * Pooled Night Lighting Manager:
 * - Maintains a fixed pool of 7 Three.js PointLights (zero runtime shader recompiles, 60fps safe).
 * - Every frame assigns those 7 real lights to the nearest/highest-priority active emitters
 *   (player handheld lantern, vehicle headlights, lamp posts, cottage windows, gate lanterns, campfires).
 * - Renders soft additive warm glow halos + warm ground light-pool discs on static emitters so
 *   distant windows & lanterns still glow across the dark indigo ranch!
 */
export class NightLightPool {
  public readonly group = new THREE.Group();
  private readonly pool: THREE.PointLight[] = [];
  private readonly emitters = new Map<string, NightLightEmitter>();
  private readonly sortedScratch: { emitter: NightLightEmitter; score: number }[] = [];
  private readonly haloTex: THREE.CanvasTexture;
  private readonly poolDiscGeo: THREE.CircleGeometry;

  constructor(poolSize = 7) {
    this.group.name = 'night-light-pool';
    this.haloTex = this.createRadialGlowTexture();
    this.poolDiscGeo = new THREE.CircleGeometry(1, 18);
    this.poolDiscGeo.rotateX(-Math.PI / 2);

    for (let i = 0; i < poolSize; i++) {
      const pt = new THREE.PointLight(0xffcb78, 0, 14, 1.8);
      pt.castShadow = false;
      pt.visible = false;
      this.group.add(pt);
      this.pool.push(pt);
    }
  }

  private createRadialGlowTexture(): THREE.CanvasTexture {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255, 240, 195, 0.95)');
    grad.addColorStop(0.35, 'rgba(255, 196, 104, 0.45)');
    grad.addColorStop(0.75, 'rgba(255, 152, 62, 0.12)');
    grad.addColorStop(1, 'rgba(255, 140, 48, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public moveEmitter(id:string,fromX:number,fromZ:number,x:number,z:number,lift:number,angle:number){
    const e=this.emitters.get(id);
    if(!e)return;
    const dx=e.x-fromX,dz=e.z-fromZ;
    e.x=x+dx*Math.cos(angle)+dz*Math.sin(angle);
    e.z=z-dx*Math.sin(angle)+dz*Math.cos(angle);
    e.y+=lift;
    e.haloMesh?.position.set(e.x,e.y,e.z);
    const pool=e.groundPoolMesh;
    if(pool)pool.position.set(e.x,pool.position.y+lift,e.z);
  }

  public registerStaticEmitter(opts: {
    id: string;
    x: number;
    y: number;
    z: number;
    color?: number;
    intensity?: number;
    distance?: number;
    priority?: number;
    flicker?: number;
    haloScale?: number;
    groundY?: number;
    groundPoolRadius?: number;
  }): void {
    this.removeEmitter(opts.id);
    const color = opts.color ?? 0xffc66e;

    const spriteMat = new THREE.SpriteMaterial({
      map: this.haloTex,
      color,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const haloMesh = new THREE.Sprite(spriteMat);
    haloMesh.position.set(opts.x, opts.y, opts.z);
    const hs = opts.haloScale ?? 1.8;
    haloMesh.scale.set(hs, hs, 1);
    haloMesh.visible = false;
    this.group.add(haloMesh);

    let groundPoolMesh: THREE.Mesh | undefined;
    if (opts.groundPoolRadius && opts.groundPoolRadius > 0) {
      const discMat = new THREE.MeshBasicMaterial({
        map: this.haloTex,
        color,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      groundPoolMesh = new THREE.Mesh(this.poolDiscGeo, discMat);
      groundPoolMesh.position.set(opts.x, (opts.groundY ?? 0) + 0.06, opts.z);
      groundPoolMesh.scale.setScalar(opts.groundPoolRadius);
      groundPoolMesh.visible = false;
      this.group.add(groundPoolMesh);
    }

    this.emitters.set(opts.id, {
      id: opts.id,
      x: opts.x,
      y: opts.y,
      z: opts.z,
      color,
      intensity: opts.intensity ?? 2.6,
      distance: opts.distance ?? 13,
      priority: opts.priority ?? 1,
      flicker: opts.flicker ?? 0,
      haloMesh,
      groundPoolMesh,
    });
  }

  public setDynamicEmitter(
    id: string,
    active: boolean,
    x: number,
    y: number,
    z: number,
    color: number,
    intensity: number,
    distance: number,
    priority = 10,
    alwaysOn = true
  ): void {
    if (!active) {
      this.emitters.delete(id);
      return;
    }
    const existing = this.emitters.get(id);
    if (existing) {
      existing.x = x;
      existing.y = y;
      existing.z = z;
      existing.color = color;
      existing.intensity = intensity;
      existing.distance = distance;
      existing.priority = priority;
      existing.alwaysOn = alwaysOn;
    } else {
      this.emitters.set(id, {
        id,
        x,
        y,
        z,
        color,
        intensity,
        distance,
        priority,
        alwaysOn,
      });
    }
  }

  public removeEmitter(id: string): void {
    const e = this.emitters.get(id);
    if (!e) return;
    if (e.haloMesh) {
      this.group.remove(e.haloMesh);
      (e.haloMesh.material as THREE.Material).dispose();
    }
    if (e.groundPoolMesh) {
      this.group.remove(e.groundPoolMesh);
      (e.groundPoolMesh.material as THREE.Material).dispose();
    }
    this.emitters.delete(id);
  }

  public update(elapsed: number, lanternGlow: number, focusX: number, focusZ: number): void {
    this.sortedScratch.length = 0;

    for (const emitter of this.emitters.values()) {
      const strength = emitter.alwaysOn ? 1 : lanternGlow;
      const flicker =
        emitter.flicker && emitter.flicker > 0
          ? 1 + Math.sin(elapsed * 7.5 + emitter.x * 2.1) * emitter.flicker
          : 1;

      if (emitter.haloMesh) {
        const show = strength > 0.04;
        emitter.haloMesh.visible = show;
        if (show) {
          (emitter.haloMesh.material as THREE.SpriteMaterial).opacity =
            Math.min(0.88, strength * 0.72 * flicker);
        }
      }
      if (emitter.groundPoolMesh) {
        const show = strength > 0.05;
        emitter.groundPoolMesh.visible = show;
        if (show) {
          (emitter.groundPoolMesh.material as THREE.MeshBasicMaterial).opacity =
            Math.min(0.42, strength * 0.34 * flicker);
        }
      }

      if (strength <= 0.03) continue;
      const distSq = (emitter.x - focusX) ** 2 + (emitter.z - focusZ) ** 2;
      // Lower score wins pool slot; high-priority dynamic lights (player lantern, headlights) always win
      const score = distSq - emitter.priority * 4000;
      this.sortedScratch.push({ emitter, score });
    }

    this.sortedScratch.sort((a, b) => a.score - b.score);

    for (let i = 0; i < this.pool.length; i++) {
      const pt = this.pool[i];
      const entry = this.sortedScratch[i];
      if (!entry) {
        pt.visible = false;
        pt.intensity = 0;
        continue;
      }
      const em = entry.emitter;
      const strength = em.alwaysOn ? 1 : lanternGlow;
      const flicker =
        em.flicker && em.flicker > 0
          ? 1 + Math.sin(elapsed * 7.5 + em.x * 2.1) * em.flicker
          : 1;
      pt.visible = true;
      pt.position.set(em.x, em.y, em.z);
      pt.color.setHex(em.color);
      pt.distance = em.distance;
      pt.intensity = em.intensity * strength * flicker;
    }
  }

  public dispose(): void {
    for (const id of [...this.emitters.keys()]) {
      this.removeEmitter(id);
    }
    this.haloTex.dispose();
    this.poolDiscGeo.dispose();
  }
}
