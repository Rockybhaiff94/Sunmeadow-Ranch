export const rainControls = {
  maxDrops:['Streak limit',100,1330,10,1330],
  intensity:['Rain intensity',.05,1,.05,1],
  speed:['Fall speed',.4,2,.05,1],
  length:['Streak length',.35,2,.05,1],
  opacity:['Streak brightness',.1,1.5,.05,1],
  wind:['Wind direction and strength',-1,1,.05,-.35],
  far:['Far rain density',0,1,.05,1],
  middle:['Middle rain density',0,1,.05,1],
  near:['Near rain density',0,1,.05,1],
  splashes:['Splash rate per second',0,160,5,100],
  lifetime:['Splash duration (s)',.1,.6,.05,.25],
  wetness:['Wet surface strength',0,1,.05,1],
  drying:['Drying time (s)',5,180,5,55],
  transition:['Weather transition (s)',1,20,.5,5],
} as const;
export type RainOptions=Record<keyof typeof rainControls,number>;
export const rainKeys=Object.keys(rainControls) as (keyof RainOptions)[];
export function rainOptions(input:Partial<RainOptions>={}):RainOptions{
  const result={} as RainOptions;
  for(const key of rainKeys){
    const [,min,max,,fallback]=rainControls[key];
    const v=input?.[key];
    result[key]=typeof v==='number'&&Number.isFinite(v)?Math.min(max,Math.max(min,v)):fallback;
  }
  result.maxDrops=Math.round(result.maxDrops);
  return result;
}
// Units are fractions of viewport height, independent of pixel ratio and zoom.
export const layers=[
  {key:'far',share:.42,speed:.82,length:.012,width:.0012,opacity:.22,wind:.8,depth:.96},
  {key:'middle',share:.41,speed:1.29,length:.024,width:.00155,opacity:.36,wind:1,depth:.71},
  {key:'near',share:.17,speed:1.94,length:.044,width:.00205,opacity:.46,wind:1.12,depth:.33}
] as const;
