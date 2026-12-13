import * as THREE from 'three';
import { CONFIG } from './config';

/**
 * Lightweight Rain Weather System using a single pre-allocated THREE.LineSegments buffer
 * (zero per-frame allocations, 1 draw call). Randomly starts/stops rain over game hours,
 * smoothly blends sky darkening, and lets FarmFieldManager water all plots automatically.
 */
export class WeatherSystem {
  public readonly rainLines: THREE.LineSegments;
  public isRaining = false;
  public rainBlend = 0; // 0 = sunny, 1 = full rain overcast

  private readonly dropCount: number;
  private readonly positions: Float32Array;
  private readonly dropX: Float32Array;
  private readonly dropY: Float32Array;
  private readonly dropZ: Float32Array;
  private readonly dropSpeed: Float32Array;
  private readonly material: THREE.LineBasicMaterial;

  private checkAccumGameMin = 0;
  private rainRemainingGameMin = 0;
  private particlesEnabled = true;

  constructor(dropCount = 260) {
    this.dropCount = dropCount;
    this.positions = new Float32Array(dropCount * 2 * 3);
    this.dropX = new Float32Array(dropCount);
    this.dropY = new Float32Array(dropCount);
    this.dropZ = new Float32Array(dropCount);
    this.dropSpeed = new Float32Array(dropCount);

    for (let i = 0; i < dropCount; i++) {
      this.dropX[i] = (Math.random() - 0.5) * 48;
      this.dropY[i] = Math.random() * 20;
      this.dropZ[i] = (Math.random() - 0.5) * 48;
      this.dropSpeed[i] = 15 + Math.random() * 7;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.material = new THREE.LineBasicMaterial({
      color: 0xdbeeff,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });

    this.rainLines = new THREE.LineSegments(geo, this.material);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
  }

  public setParticlesEnabled(enabled: boolean): void {
    this.particlesEnabled = enabled;
    if (!enabled) this.rainLines.visible = false;
  }

  public setRaining(active: boolean, durationGameMinutes = 140): void {
    this.isRaining = active;
    this.rainRemainingGameMin = active ? durationGameMinutes : 0;
  }

  public toggleRain(): boolean {
    this.setRaining(!this.isRaining, 150);
    return this.isRaining;
  }

  public reset(): void {
    this.isRaining = false;
    this.rainBlend = 0;
    this.checkAccumGameMin = 0;
    this.rainRemainingGameMin = 0;
    this.rainLines.visible = false;
  }

  public update(
    dtSeconds: number,
    dtGameMinutes: number,
    centerX: number,
    centerZ: number
  ): { weatherChanged: boolean } {
    let weatherChanged = false;

    if (this.isRaining) {
      this.rainRemainingGameMin -= dtGameMinutes;
      if (this.rainRemainingGameMin <= 0) {
        this.isRaining = false;
        weatherChanged = true;
      }
    } else {
      this.checkAccumGameMin += dtGameMinutes;
      if (this.checkAccumGameMin >= CONFIG.weather.checkIntervalGameMinutes) {
        this.checkAccumGameMin -= CONFIG.weather.checkIntervalGameMinutes;
        if (Math.random() < CONFIG.weather.rainChancePerHour) {
          this.isRaining = true;
          this.rainRemainingGameMin =
            CONFIG.weather.rainDurationMinMinutes +
            Math.random() *
              (CONFIG.weather.rainDurationMaxMinutes - CONFIG.weather.rainDurationMinMinutes);
          weatherChanged = true;
        }
      }
    }

    const targetBlend = this.isRaining ? 1 : 0;
    const rate = 1 - Math.exp(-1.4 * dtSeconds);
    this.rainBlend += (targetBlend - this.rainBlend) * rate;
    if (Math.abs(this.rainBlend - targetBlend) < 0.005) {
      this.rainBlend = targetBlend;
    }

    this.rainLines.visible = this.particlesEnabled && this.rainBlend > 0.04;
    if (!this.rainLines.visible) return { weatherChanged };

    this.material.opacity = 0.45 * this.rainBlend;

    const len = 0.72;
    const windX = -1.6;
    for (let i = 0; i < this.dropCount; i++) {
      this.dropY[i] -= this.dropSpeed[i] * dtSeconds;
      this.dropX[i] += windX * dtSeconds;
      if (this.dropY[i] < 0) {
        this.dropY[i] = 18 + Math.random() * 5;
        this.dropX[i] = (Math.random() - 0.5) * 44;
        this.dropZ[i] = (Math.random() - 0.5) * 44;
      }
      const x = centerX + this.dropX[i];
      const y = this.dropY[i];
      const z = centerZ + this.dropZ[i];
      const idx = i * 6;
      this.positions[idx] = x;
      this.positions[idx + 1] = y;
      this.positions[idx + 2] = z;
      this.positions[idx + 3] = x + windX * 0.04;
      this.positions[idx + 4] = y + len;
      this.positions[idx + 5] = z;
    }

    (this.rainLines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    return { weatherChanged };
  }

  public dispose(): void {
    this.rainLines.geometry.dispose();
    this.material.dispose();
  }
}
