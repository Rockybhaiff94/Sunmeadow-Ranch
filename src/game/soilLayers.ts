import {CONFIG} from './config';

// Depth is measured in completed cuts. A tool reads the layer it removes next.
export const strata = [
  {through:2, name:'Topsoil', item:'soil', color:0x875331, seconds:.32},
  {through:5, name:'Subsoil', item:'clay', color:0xbd7951, seconds:.47},
  {through:8, name:'Gravel', item:'gravel', color:0xb6a68b, seconds:.64},
  {through:CONFIG.digging.maxDepth, name:'Weathered rock', item:'stone', color:0x858590, seconds:.85},
] as const;

export function layerAt(cut:number){
  return strata.find(s=>cut<=s.through) ?? strata[strata.length-1];
}
export function depthLabel(depth:number){
  const metres=(depth*CONFIG.digging.depthStepMeters).toFixed(2);
  return (depth>=CONFIG.digging.maxDepth?'Bedrock':layerAt(depth+1).name)+' · '+metres+' m';
}
