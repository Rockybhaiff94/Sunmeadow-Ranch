import { CONFIG } from './config';

export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface DayNightLighting {
  day: number;
  minutesOfDay: number;
  dayFraction: number; // 0..1 where 0 = midnight, 0.5 = noon
  timeText: string;
  isNight: boolean;
  sunAngle: number; // Radians across sky
  sunElevation: number; // -1..1
  sunIntensity: number;
  hemiIntensity: number;
  lanternGlow: number; // 0 during day, 1 at night
  skyColor: RGB;
  sunColor: RGB;
  hemiSkyColor: RGB;
  hemiGroundColor: RGB;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRGB(a: RGB, b: RGB, t: number): RGB {
  const c = Math.max(0, Math.min(1, t));
  return {
    r: lerp(a.r, b.r, c),
    g: lerp(a.g, b.g, c),
    b: lerp(a.b, b.b, c),
  };
}

const SKY_NIGHT: RGB = { r: 0.08, g: 0.13, b: 0.25 };
const SKY_DAWN: RGB = { r: 0.96, g: 0.67, b: 0.52 };
const SKY_DAY: RGB = { r: 0.54, g: 0.81, b: 0.98 };
const SKY_DUSK: RGB = { r: 0.91, g: 0.52, b: 0.38 };

const SUN_NIGHT: RGB = { r: 0.45, g: 0.58, b: 0.9 };
const SUN_WARM: RGB = { r: 1.0, g: 0.72, b: 0.45 };
const SUN_DAY: RGB = { r: 1.0, g: 0.96, b: 0.86 };

const HEMI_SKY_DAY: RGB = { r: 0.66, g: 0.88, b: 1.0 };
const HEMI_SKY_NIGHT: RGB = { r: 0.18, g: 0.26, b: 0.46 };
const HEMI_GROUND_DAY: RGB = { r: 0.42, g: 0.54, b: 0.32 };
const HEMI_GROUND_NIGHT: RGB = { r: 0.09, g: 0.12, b: 0.16 };

/**
 * Formats minutes-of-day (0..1439) into a friendly 12-hour clock string like "08:30 AM".
 */
export function formatClock(minutesOfDay: number): string {
  const wrapped = ((Math.floor(minutesOfDay) % 1440) + 1440) % 1440;
  const hour24 = Math.floor(wrapped / 60);
  const mins = wrapped % 60;
  const suffix = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const hh = hour12 < 10 ? `0${hour12}` : `${hour12}`;
  const mm = mins < 10 ? `0${mins}` : `${mins}`;
  return `${hh}:${mm} ${suffix}`;
}

export class DayNightCycle {
  public totalMinutes: number;

  constructor(
    startDay: number = CONFIG.dayNight.startDay,
    startMinutes: number = CONFIG.dayNight.startMinutes
  ) {
    this.totalMinutes = (startDay - 1) * 1440 + startMinutes;
  }

  public advance(dtSeconds: number): { dtGameMinutes: number; crossedSixAm: boolean } {
    const prevShifted = Math.floor((this.totalMinutes - CONFIG.farming.dayRolloverHour * 60) / 1440);
    const dtGameMinutes = dtSeconds * CONFIG.dayNight.minutesPerRealSecond;
    this.totalMinutes += dtGameMinutes;
    const nextShifted = Math.floor((this.totalMinutes - CONFIG.farming.dayRolloverHour * 60) / 1440);
    return {
      dtGameMinutes,
      crossedSixAm: nextShifted > prevShifted,
    };
  }

  /** Advances clock cleanly to the next 06:00 AM morning rollover (used by dev command & rest). */
  public advanceToNextMorning(): number {
    const rolloverMin = CONFIG.farming.dayRolloverHour * 60;
    const curDay = Math.floor(this.totalMinutes / 1440);
    const curMinOfDay = ((this.totalMinutes % 1440) + 1440) % 1440;
    const targetDay = curMinOfDay >= rolloverMin ? curDay + 1 : curDay;
    const targetTotal = targetDay * 1440 + rolloverMin + 1;
    const elapsed = Math.max(0, targetTotal - this.totalMinutes);
    this.totalMinutes = targetTotal;
    return elapsed;
  }

  public setTotalMinutes(minutes: number): void {
    if (Number.isFinite(minutes) && minutes >= 0) {
      this.totalMinutes = minutes;
    }
  }

  public reset(): void {
    this.totalMinutes = (CONFIG.dayNight.startDay - 1) * 1440 + CONFIG.dayNight.startMinutes;
  }

  public getState(): DayNightLighting {
    const day = Math.floor(this.totalMinutes / 1440) + 1;
    const minutesOfDay = ((this.totalMinutes % 1440) + 1440) % 1440;
    const dayFraction = minutesOfDay / 1440;
    const hour = minutesOfDay / 60;

    // Sun rises at 06:00 (0.25), peaks at 12:00 (0.5), sets at 18:00 (0.75)
    const sunAngle = (dayFraction - 0.25) * Math.PI * 2;
    const sunElevation = Math.sin(sunAngle); // +1 at noon, -1 at midnight
    const isNight = hour < 5.75 || hour >= 19.75;

    let skyColor: RGB;
    let sunColor: RGB;
    let daylightFactor: number;

    if (hour >= 5 && hour < 7.5) {
      // Dawn transition
      const t = (hour - 5) / 2.5;
      skyColor = t < 0.5 ? lerpRGB(SKY_NIGHT, SKY_DAWN, t * 2) : lerpRGB(SKY_DAWN, SKY_DAY, (t - 0.5) * 2);
      sunColor = lerpRGB(SUN_WARM, SUN_DAY, t);
      daylightFactor = lerp(0.18, 1.0, t);
    } else if (hour >= 7.5 && hour < 17) {
      // Bright cheerful day
      skyColor = SKY_DAY;
      sunColor = SUN_DAY;
      daylightFactor = 1.0;
    } else if (hour >= 17 && hour < 20) {
      // Golden sunset -> dusk -> night
      const t = (hour - 17) / 3.0;
      skyColor = t < 0.45 ? lerpRGB(SKY_DAY, SKY_DUSK, t / 0.45) : lerpRGB(SKY_DUSK, SKY_NIGHT, (t - 0.45) / 0.55);
      sunColor = t < 0.65 ? lerpRGB(SUN_DAY, SUN_WARM, t / 0.65) : lerpRGB(SUN_WARM, SUN_NIGHT, (t - 0.65) / 0.35);
      daylightFactor = lerp(1.0, 0.2, t);
    } else {
      // Moonlit night
      skyColor = SKY_NIGHT;
      sunColor = SUN_NIGHT;
      daylightFactor = 0.2;
    }

    const sunIntensity = lerp(0.38, 1.32, daylightFactor);
    const hemiIntensity = lerp(0.28, 0.56, daylightFactor);
    const lanternGlow = Math.max(0, Math.min(1, 1 - (daylightFactor - 0.2) / 0.55));

    return {
      day,
      minutesOfDay,
      dayFraction,
      timeText: formatClock(minutesOfDay),
      isNight,
      sunAngle,
      sunElevation,
      sunIntensity,
      hemiIntensity,
      lanternGlow,
      skyColor,
      sunColor,
      hemiSkyColor: lerpRGB(HEMI_SKY_NIGHT, HEMI_SKY_DAY, daylightFactor),
      hemiGroundColor: lerpRGB(HEMI_GROUND_NIGHT, HEMI_GROUND_DAY, daylightFactor),
    };
  }
}
