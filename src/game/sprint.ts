export const SPRINT_SECONDS = 5;
export const RECOVERY_SECONDS = 8;

export class SprintMeter {
  charge = 1;
  exhausted = false;

  step(dt: number, requested: boolean): boolean {
    if (requested && !this.exhausted) {
      this.charge = Math.max(0, this.charge - dt / SPRINT_SECONDS);
      if (this.charge < 1e-9) {
        this.charge = 0;
        this.exhausted = true;
      }
      return true;
    }
    this.charge = Math.min(1, this.charge + dt / RECOVERY_SECONDS);
    if (this.charge >= 1 - 1e-9) {
      this.charge = 1;
      this.exhausted = false;
    }
    return false;
  }
}
