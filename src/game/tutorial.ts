import type { TutorialHudState } from './config';

export const TUTORIAL_STEPS: readonly string[] = [
  'Select the Iron Hoe (Key 1) and walk to the farm plots',
  'Left-click a highlighted grass plot to plow the soil',
  'Select Wheat Seeds (Key 4) from your hotbar',
  'Left-click the plowed plot to plant seeds',
  'Select the Watering Can (Key 2) and left-click to water the plot',
  'Wait for your crop to grow (or press ` and type "grow")',
  'Select the Sickle (Key 3) and left-click the ripe crop to harvest',
  'Walk to the Wooden Shipping Box by the house and press E to ship it',
];

export type TutorialAction =
  | 'select_hoe'
  | 'plow'
  | 'select_seed'
  | 'plant'
  | 'water'
  | 'crop_ready'
  | 'harvest'
  | 'ship';

const STEP_REQUIRED_ACTION: readonly TutorialAction[] = [
  'select_hoe',
  'plow',
  'select_seed',
  'plant',
  'water',
  'crop_ready',
  'harvest',
  'ship',
];

export class TutorialTracker {
  public stepIndex = 0;
  public dismissed = false;

  public reset(): void {
    this.stepIndex = 0;
    this.dismissed = false;
  }

  public load(stepIndex: number, dismissed: boolean): void {
    this.stepIndex = Math.max(0, Math.min(TUTORIAL_STEPS.length, Math.floor(stepIndex)));
    this.dismissed = Boolean(dismissed);
  }

  public dismiss(): void {
    this.dismissed = true;
  }

  public isCompleted(): boolean {
    return this.stepIndex >= TUTORIAL_STEPS.length;
  }

  /**
   * Advances tutorial automatically whenever the player completes the current (or a later) step.
   */
  public recordAction(action: TutorialAction): boolean {
    if (this.dismissed || this.isCompleted()) return false;
    const actionIdx = STEP_REQUIRED_ACTION.indexOf(action);
    if (actionIdx === -1) return false;
    if (actionIdx === this.stepIndex) {
      this.stepIndex += 1;
      return true;
    }
    // If player jumped ahead (e.g., already had hoe selected and plowed immediately), catch up cleanly
    if (actionIdx === this.stepIndex + 1 && (this.stepIndex === 0 || this.stepIndex === 2)) {
      this.stepIndex = actionIdx + 1;
      return true;
    }
    return false;
  }

  public getHudState(): TutorialHudState {
    const completed = this.isCompleted();
    return {
      stepIndex: Math.min(this.stepIndex, TUTORIAL_STEPS.length - 1),
      totalSteps: TUTORIAL_STEPS.length,
      text: completed
        ? 'Great job! Your harvest sells automatically at 6:00 AM every morning.'
        : TUTORIAL_STEPS[this.stepIndex],
      completed,
      dismissed: this.dismissed,
    };
  }
}
