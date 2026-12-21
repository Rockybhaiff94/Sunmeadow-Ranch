export const seasons={
 default:{rise:6,set:18,day:600,night:300,temp:0,rh:0},
 summer:{rise:5,set:20,day:710,night:240,temp:6,rh:-.06},
 winter:{rise:7.5,set:16.5,day:420,night:500,temp:-10,rh:.08},
 spring:{rise:6,set:18.5,day:540,night:420,temp:1,rh:.05},
 autumn:{rise:6.5,set:17.5,day:490,night:460,temp:-3,rh:.04}
}
export type Season=keyof typeof seasons
import { CONFIG } from './config';
import type { NightDarknessLevel } from './settings';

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
  phaseLabel: string;
  isNight: boolean;
  nightBlend: number; // 0 = full day, 1 = deep night
  sunAngle: number; // Radians across sky
  sunElevation: number; // -1..1
  lightDir: { x: number; y: number; z: number };
  sunIntensity: number;
  hemiIntensity: number;
  ambientIntensity: number;
  shadowStrength: number;
  fogDensityScale: number;
  lanternGlow: number; // 0 during day, 1 at night
  starOpacity: number; // 0 during day, 1 at deep night
  auroraOpacity: number; // subtle shimmer in deep night
  godRayOpacity: number; // peaks softly at sunrise and sunset
  moonPhase: number; // 0..1 lunar cycle across days
  moonPhaseName: string;
  skyColor: RGB; // Horizon haze / fog color
  zenithColor: RGB; // Upper sky dome color
  sunColor: RGB; // Directional sun or cool blue-white moonlight
  hemiSkyColor: RGB;
  hemiGroundColor: RGB;
  ambientColor: RGB;
  gradeTint: RGB; // Subtle color-grading multiplier
}

interface TimeKeyframe {
  hour: number;
  label: string;
  zenith: RGB;
  horizon: RGB;
  sun: RGB;
  sunIntensity: number;
  hemiSky: RGB;
  hemiGround: RGB;
  hemiIntensity: number;
  ambient: RGB;
  ambientIntensity: number;
  shadowStrength: number;
  fogDensityScale: number;
  gradeTint: RGB;
  nightBlend: number;
  godRay: number;
}

const MOON_PHASE_NAMES = [
  'New Moon',
  'Waxing Crescent',
  'First Quarter',
  'Waxing Gibbous',
  'Full Moon',
  'Waning Gibbous',
  'Last Quarter',
  'Waning Crescent',
] as const;

/**
 * 10 storybook clock keyframes across the full 24-hour cycle:
 * deep night -> pre-dawn -> sunrise -> morning -> noon -> afternoon -> golden hour -> sunset -> dusk -> night.
 * Night shifts into rich indigo/navy with cool blue-white moonlight and purple-tinted shadows (never pure black).
 */
const TIME_KEYFRAMES: readonly TimeKeyframe[] = [
  {
    hour: 0.0,
    label: 'Deep Night',
    zenith: { r: 0.035, g: 0.055, b: 0.145 },
    horizon: { r: 0.075, g: 0.105, b: 0.22 },
    sun: { r: 0.56, g: 0.70, b: 0.98 },
    sunIntensity: 0.28,
    hemiSky: { r: 0.11, g: 0.15, b: 0.30 },
    hemiGround: { r: 0.075, g: 0.07, b: 0.14 },
    hemiIntensity: 0.32,
    ambient: { r: 0.14, g: 0.17, b: 0.32 },
    ambientIntensity: 0.2,
    shadowStrength: 0.45,
    fogDensityScale: 1.25,
    gradeTint: { r: 0.76, g: 0.84, b: 1.06 },
    nightBlend: 1.0,
    godRay: 0,
  },
  {
    hour: 4.5,
    label: 'Pre-Dawn',
    zenith: { r: 0.09, g: 0.12, b: 0.26 },
    horizon: { r: 0.26, g: 0.25, b: 0.40 },
    sun: { r: 0.74, g: 0.72, b: 0.92 },
    sunIntensity: 0.34,
    hemiSky: { r: 0.22, g: 0.25, b: 0.44 },
    hemiGround: { r: 0.14, g: 0.13, b: 0.22 },
    hemiIntensity: 0.38,
    ambient: { r: 0.24, g: 0.24, b: 0.38 },
    ambientIntensity: 0.22,
    shadowStrength: 0.5,
    fogDensityScale: 1.15,
    gradeTint: { r: 0.86, g: 0.88, b: 1.02 },
    nightBlend: 0.78,
    godRay: 0.12,
  },
  {
    hour: 6.25,
    label: 'Sunrise',
    zenith: { r: 0.46, g: 0.58, b: 0.82 },
    horizon: { r: 0.97, g: 0.74, b: 0.56 },
    sun: { r: 1.0, g: 0.78, b: 0.52 },
    sunIntensity: 0.92,
    hemiSky: { r: 0.76, g: 0.76, b: 0.88 },
    hemiGround: { r: 0.48, g: 0.44, b: 0.34 },
    hemiIntensity: 0.62,
    ambient: { r: 0.62, g: 0.52, b: 0.48 },
    ambientIntensity: 0.24,
    shadowStrength: 0.78,
    fogDensityScale: 1.06,
    gradeTint: { r: 1.04, g: 0.97, b: 0.92 },
    nightBlend: 0.18,
    godRay: 0.45,
  },
  {
    hour: 9.0,
    label: 'Morning',
    zenith: { r: 0.22, g: 0.55, b: 0.94 },
    horizon: { r: 0.82, g: 0.89, b: 0.95 },
    sun: { r: 1.0, g: 0.95, b: 0.84 },
    sunIntensity: 1.62,
    hemiSky: { r: 0.78, g: 0.90, b: 0.98 },
    hemiGround: { r: 0.65, g: 0.58, b: 0.46 },
    hemiIntensity: 1.14,
    ambient: { r: 0.72, g: 0.78, b: 0.76 },
    ambientIntensity: 0.2,
    shadowStrength: 0.92,
    fogDensityScale: 0.98,
    gradeTint: { r: 1.0, g: 1.0, b: 0.98 },
    nightBlend: 0.0,
    godRay: 0.06,
  },
  {
    hour: 12.5,
    label: 'Noon',
    zenith: { r: 0.17, g: 0.49, b: 0.94 },
    horizon: { r: 0.74, g: 0.87, b: 0.98 },
    sun: { r: 1.0, g: 0.98, b: 0.90 },
    sunIntensity: 1.72,
    hemiSky: { r: 0.80, g: 0.92, b: 1.0 },
    hemiGround: { r: 0.65, g: 0.58, b: 0.46 },
    hemiIntensity: 1.22,
    ambient: { r: 0.76, g: 0.82, b: 0.80 },
    ambientIntensity: 0.22,
    shadowStrength: 1.0,
    fogDensityScale: 0.94,
    gradeTint: { r: 1.0, g: 1.0, b: 1.0 },
    nightBlend: 0.0,
    godRay: 0.0,
  },
  {
    hour: 15.5,
    label: 'Afternoon',
    zenith: { r: 0.21, g: 0.51, b: 0.88 },
    horizon: { r: 0.86, g: 0.88, b: 0.88 },
    sun: { r: 1.0, g: 0.93, b: 0.78 },
    sunIntensity: 1.64,
    hemiSky: { r: 0.78, g: 0.86, b: 0.94 },
    hemiGround: { r: 0.65, g: 0.58, b: 0.46 },
    hemiIntensity: 1.12,
    ambient: { r: 0.72, g: 0.74, b: 0.68 },
    ambientIntensity: 0.2,
    shadowStrength: 0.92,
    fogDensityScale: 0.98,
    gradeTint: { r: 1.02, g: 0.99, b: 0.95 },
    nightBlend: 0.0,
    godRay: 0.08,
  },
  {
    hour: 17.75,
    label: 'Golden Hour',
    zenith: { r: 0.44, g: 0.56, b: 0.78 },
    horizon: { r: 0.98, g: 0.76, b: 0.52 },
    sun: { r: 1.0, g: 0.80, b: 0.48 },
    sunIntensity: 0.96,
    hemiSky: { r: 0.76, g: 0.72, b: 0.78 },
    hemiGround: { r: 0.52, g: 0.44, b: 0.30 },
    hemiIntensity: 0.62,
    ambient: { r: 0.68, g: 0.54, b: 0.44 },
    ambientIntensity: 0.22,
    shadowStrength: 0.82,
    fogDensityScale: 1.05,
    gradeTint: { r: 1.08, g: 0.96, b: 0.86 },
    nightBlend: 0.14,
    godRay: 0.46,
  },
  {
    hour: 19.0,
    label: 'Sunset',
    zenith: { r: 0.28, g: 0.31, b: 0.54 },
    horizon: { r: 0.92, g: 0.50, b: 0.38 },
    sun: { r: 1.0, g: 0.58, b: 0.38 },
    sunIntensity: 0.64,
    hemiSky: { r: 0.52, g: 0.44, b: 0.62 },
    hemiGround: { r: 0.32, g: 0.24, b: 0.24 },
    hemiIntensity: 0.48,
    ambient: { r: 0.44, g: 0.34, b: 0.42 },
    ambientIntensity: 0.22,
    shadowStrength: 0.62,
    fogDensityScale: 1.12,
    gradeTint: { r: 1.04, g: 0.88, b: 0.88 },
    nightBlend: 0.46,
    godRay: 0.38,
  },
  {
    hour: 20.25,
    label: 'Dusk',
    zenith: { r: 0.11, g: 0.14, b: 0.30 },
    horizon: { r: 0.28, g: 0.24, b: 0.42 },
    sun: { r: 0.62, g: 0.68, b: 0.94 },
    sunIntensity: 0.34,
    hemiSky: { r: 0.20, g: 0.24, b: 0.44 },
    hemiGround: { r: 0.13, g: 0.11, b: 0.20 },
    hemiIntensity: 0.38,
    ambient: { r: 0.20, g: 0.21, b: 0.36 },
    ambientIntensity: 0.22,
    shadowStrength: 0.5,
    fogDensityScale: 1.18,
    gradeTint: { r: 0.84, g: 0.86, b: 1.04 },
    nightBlend: 0.82,
    godRay: 0.08,
  },
  {
    hour: 21.75,
    label: 'Night',
    zenith: { r: 0.05, g: 0.075, b: 0.18 },
    horizon: { r: 0.10, g: 0.135, b: 0.26 },
    sun: { r: 0.58, g: 0.72, b: 0.98 },
    sunIntensity: 0.30,
    hemiSky: { r: 0.13, g: 0.17, b: 0.34 },
    hemiGround: { r: 0.085, g: 0.08, b: 0.16 },
    hemiIntensity: 0.34,
    ambient: { r: 0.15, g: 0.18, b: 0.34 },
    ambientIntensity: 0.21,
    shadowStrength: 0.48,
    fogDensityScale: 1.22,
    gradeTint: { r: 0.78, g: 0.86, b: 1.06 },
    nightBlend: 0.96,
    godRay: 0,
  },
];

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

function scaleRGB(c: RGB, mult: number): RGB {
  return {
    r: Math.min(1, c.r * mult),
    g: Math.min(1, c.g * mult),
    b: Math.min(1, c.b * mult),
  };
}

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


 season:Season='default'
 profile={...seasons.default}
 get visualHour(){
   const {rise,set}=this.profile,h=this.totalMinutes%1440/60
   return h>=rise&&h<set?6+12*(h-rise)/(set-rise):
     (18+12*((h-set+24)%24)/(24-set+rise))%24
 }
  constructor(
    startDay: number = CONFIG.dayNight.startDay,
    startMinutes: number = CONFIG.dayNight.startMinutes
  ) {
    this.totalMinutes = (startDay - 1) * 1440 + startMinutes;
  }

  public advance(dtSeconds: number): { dtGameMinutes: number; crossedSixAm: boolean } {
    const prevShifted = Math.floor((this.totalMinutes - CONFIG.farming.dayRolloverHour * 60) / 1440);
    const before=this.totalMinutes, p=this.profile, target=seasons[this.season]
    let left=dtSeconds
    while(left>1e-9){
      const h=this.totalMinutes%1440/60
      const day=h>=p.rise && h<p.set
      const rate=60*(day?(p.set-p.rise)/p.day:(24-p.set+p.rise)/p.night)
      const boundary=day?p.set:h<p.rise?p.rise:p.rise+24
      const step=Math.min(left,1,(boundary-h)*60/rate)
      this.totalMinutes+=step*rate
      if(step<1e-9)this.totalMinutes+=1e-8
      left-=step
      for(const key of Object.keys(p) as (keyof typeof p)[])p[key]+=(target[key]-p[key])*(-Math.expm1(-step/120))
    }
    const dtGameMinutes=this.totalMinutes-before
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
    this.season='default';this.profile={...seasons.default}
    this.totalMinutes = (CONFIG.dayNight.startDay - 1) * 1440 + CONFIG.dayNight.startMinutes;
  }

  public getState(nightDarkness: NightDarknessLevel = 'normal'): DayNightLighting {
    const day = Math.floor(this.totalMinutes / 1440) + 1;
    const minutesOfDay = ((this.totalMinutes % 1440) + 1440) % 1440;
    const dayFraction = minutesOfDay / 1440;
    const hour = this.visualHour;

    // Locate bracketing keyframes across the 10-point 24-hour cycle
    let kA = TIME_KEYFRAMES[TIME_KEYFRAMES.length - 1];
    let kB = TIME_KEYFRAMES[0];
    let span = 24 - kA.hour + kB.hour;
    let localH = hour >= kA.hour ? hour - kA.hour : hour + (24 - kA.hour);

    for (let i = 0; i < TIME_KEYFRAMES.length; i++) {
      const cur = TIME_KEYFRAMES[i];
      const next = TIME_KEYFRAMES[(i + 1) % TIME_KEYFRAMES.length];
      const nextHour = next.hour > cur.hour ? next.hour : next.hour + 24;
      const testHour = hour >= cur.hour ? hour : hour + 24;
      if (testHour >= cur.hour && testHour <= nextHour) {
        kA = cur;
        kB = next;
        span = Math.max(0.01, nextHour - cur.hour);
        localH = testHour - cur.hour;
        break;
      }
    }

    const rawT = Math.max(0, Math.min(1, localH / span));
    // Smoothstep easing so transitions glide naturally between keyframes
    const t = rawT * rawT * (3 - 2 * rawT);

    const nightBlend = lerp(kA.nightBlend, kB.nightBlend, t);
    const isNight = hour < 6 || hour >= 18;

    // Moon phases cycle smoothly over 8 ranch days
    const moonPhase = ((day - 1 + dayFraction) % 8) / 8;
    const moonIdx = Math.floor(moonPhase * 8) % 8;
    const moonPhaseName = MOON_PHASE_NAMES[moonIdx];
    // Full moon (phase ~0.5) casts slightly brighter moonlight than New moon
    const moonBrightness = 0.72 + Math.sin(moonPhase * Math.PI) * 0.36;

    // Night darkness preference scales night light intensity (never pitch black!)
    const darknessLightMult =
      nightDarkness === 'soft' ? 1.42 : nightDarkness === 'dark' ? 0.68 : 1.0;
    const darknessSkyMult =
      nightDarkness === 'soft' ? 1.38 : nightDarkness === 'dark' ? 0.72 : 1.0;
    const effectiveLightMult = lerp(1.0, darknessLightMult * moonBrightness, nightBlend);
    const effectiveSkyMult = lerp(1.0, darknessSkyMult, nightBlend);

    // Sun rises at 06:00 (0.25), peaks at 12:00 (0.5), sets at 18:00 (0.75)
    const sunAngle = (hour/24 - 0.25) * Math.PI * 2;
    const sunElevation = Math.sin(sunAngle);

    // Directional light seamlessly hands off from Sun (day) to Moon (night)
    const useMoonDir = sunElevation < -0.05;
    const activeAngle = useMoonDir ? sunAngle + Math.PI : sunAngle;
    // Match the sky dome's solar arc, with a minimum angle near the horizon.
    const dirX = Math.cos(activeAngle) * 42.5;
    const dirY = Math.max(12, Math.sin(activeAngle) * 50);
    const dirZ = useMoonDir ? -21 : 21;

    const sunIntensity = lerp(kA.sunIntensity, kB.sunIntensity, t) * effectiveLightMult;
    const hemiIntensity = lerp(kA.hemiIntensity, kB.hemiIntensity, t) * effectiveLightMult;
    const ambientIntensity = lerp(kA.ambientIntensity, kB.ambientIntensity, t) * effectiveLightMult;

    const zenithColor = scaleRGB(lerpRGB(kA.zenith, kB.zenith, t), effectiveSkyMult);
    const skyColor = scaleRGB(lerpRGB(kA.horizon, kB.horizon, t), effectiveSkyMult);
    const sunColor = lerpRGB(kA.sun, kB.sun, t);
    const hemiSkyColor = scaleRGB(lerpRGB(kA.hemiSky, kB.hemiSky, t), effectiveSkyMult);
    const hemiGroundColor = scaleRGB(lerpRGB(kA.hemiGround, kB.hemiGround, t), effectiveSkyMult);
    const ambientColor = scaleRGB(lerpRGB(kA.ambient, kB.ambient, t), effectiveSkyMult);

    const lanternGlow = Math.max(0, Math.min(1, (nightBlend - 0.16) / 0.56));
    const starOpacity = Math.max(0, Math.min(1, (nightBlend - 0.45) / 0.42));
    const auroraOpacity = Math.max(0, Math.min(1, (nightBlend - 0.82) / 0.18));

    return {
      day,
      minutesOfDay,
      dayFraction,
      timeText: formatClock(minutesOfDay),
      phaseLabel: hour<2?'Midnight':hour<5?'Late Night':hour<6?'Dawn':hour<7?'Sunrise':hour<11?'Morning':hour<13?'Midday':hour<17?'Afternoon':hour<18?'Sunset':hour<20?'Evening':hour<23?'Early Night':'Midnight',
      isNight,
      nightBlend,
      sunAngle,
      sunElevation,
      lightDir: { x: dirX, y: dirY, z: dirZ },
      sunIntensity,
      hemiIntensity,
      ambientIntensity,
      shadowStrength: lerp(kA.shadowStrength, kB.shadowStrength, t),
      fogDensityScale: lerp(kA.fogDensityScale, kB.fogDensityScale, t),
      lanternGlow,
      starOpacity,
      auroraOpacity,
      godRayOpacity: lerp(kA.godRay, kB.godRay, t),
      moonPhase,
      moonPhaseName,
      skyColor,
      zenithColor,
      sunColor,
      hemiSkyColor,
      hemiGroundColor,
      ambientColor,
      gradeTint: lerpRGB(kA.gradeTint, kB.gradeTint, t),
    };
  }
}
