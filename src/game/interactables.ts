import type { InteractableEntry } from './config';

/**
 * Reusable InteractableManager (Stage 1 Foundation).
 * Any NPC, pickup item, vehicle, farm plot, or door registers a position, radius, label,
 * and onInteract callback. Later stages plug in directly without changing interaction plumbing.
 */
export class InteractableManager {
  private entries = new Map<string, InteractableEntry>();

  public register(entry: InteractableEntry): void {
    this.entries.set(entry.id, entry);
  }

  public unregister(id: string): void {
    this.entries.delete(id);
  }

  public get(id: string): InteractableEntry | undefined {
    return this.entries.get(id);
  }

  public setEnabled(id: string, enabled: boolean): void {
    const entry = this.entries.get(id);
    if (entry) entry.enabled = enabled;
  }

  public updatePosition(id: string, x: number, y: number, z: number): void {
    const entry = this.entries.get(id);
    if (entry) {
      entry.x = x;
      entry.y = y;
      entry.z = z;
    }
  }

  /**
   * Finds the best interactable in range of (px, pz), favoring objects directly in front
   * of the player's facing direction (facingX, facingZ) and higher priority items/NPCs.
   */
  public findNearest(
    px: number,
    pz: number,
    facingX: number,
    facingZ: number,
    filterType?: InteractableEntry['type']
  ): InteractableEntry | null {
    let best: InteractableEntry | null = null;
    let bestScore = Infinity;

    for (const entry of this.entries.values()) {
      if (!entry.enabled) continue;
      if (filterType && entry.type !== filterType) continue;

      const dx = entry.x - px;
      const dz = entry.z - pz;
      const dist = Math.hypot(dx, dz);
      if (dist > entry.radius) continue;

      // Directional bonus for objects in front of the player
      let facingPenalty = 0;
      if (dist > 0.05) {
        const dot = (dx / dist) * facingX + (dz / dist) * facingZ; // -1..1
        facingPenalty = (1 - dot) * 0.45;
      }

      const priorityBonus = (entry.priority ?? 0) * 0.55;
      const score = dist + facingPenalty - priorityBonus;
      if (score < bestScore) {
        bestScore = score;
        best = entry;
      }
    }

    return best;
  }
}
