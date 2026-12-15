import * as T from 'three';
import flock from './flockSkin.json';
import horse from './horseSkin.json';
import pigs from './pigSkin.json';
import sheep from './sheepSkin.json';
import cattle from './cattleSkin.json';
import type {AnimalRig} from './animals';

type Joint = [string|null,number[],number[]];
type Skin=Omit<typeof horse,'joints'> & {joints:Record<string,unknown>};
const xyz=([x,y,z]:number[])=>new T.Vector3(x,z,y);
const skins=new Map<string,T.BufferGeometry>();
const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.8});

function geometry(data:Skin,keys:string[],index:number,slot:string){
 const cached=skins.get(slot);
 if(cached)return cached;
 const geo=new T.BufferGeometry(), palette=data.coats[index].palette.map(h=>new T.Color('#'+h));
 const indices:number[]=[], weights:number[]=[];
 for(const entry of data.weights){
  const [a,b,t]=typeof entry==='string'?[entry,entry,0]:entry;
  indices.push(keys.indexOf(String(a)),keys.indexOf(String(b)),0,0);
  weights.push(1-Number(t),Number(t),0,0);
 }
 geo.setAttribute('position',new T.Float32BufferAttribute(data.vertices.flatMap(p=>xyz(p).toArray()),3));
 geo.setAttribute('color',new T.Float32BufferAttribute(data.colors.flatMap(c=>palette[c].toArray()),3));
 geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));
 geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
 // Blender to Three swaps forward and vertical axes, reversing winding.
 const triangles=data.indices.slice();
 for(let i=0;i<triangles.length;i+=3)[triangles[i],triangles[i+1]]=[triangles[i+1],triangles[i]];
 geo.setIndex(triangles);geo.computeVertexNormals();
 skins.set(slot,geo);
 return geo;
}

export function mountLivestock(root:T.Group,body:T.Group,neck:T.Group,legs:AnimalRig['legs'],ears:T.Object3D[],variant:number,species:import("./animalLogic").AnimalId="horse",wings:T.Object3D[]=[]){
 const models={horse:[horse],cow:cattle,sheep,pig:pigs,...flock}[species];
 const data:Skin=models[Math.floor(variant/models[0].coats.length)%models.length];
 const slot=species+'-'+variant;
 const joints=data.joints as unknown as Record<string,Joint>;
 const keys=Object.keys(joints);
 const index=variant%data.coats.length;
 const controls:Record<string,T.Group>={body,neck};
 const bones=keys.map(key=>{
  const [parent,origin]=joints[key];
  const ctrl=controls[key]??(controls[key]=new T.Group());
  ctrl.name=key;ctrl.position.copy(xyz(origin));
  if(parent){
   ctrl.position.sub(xyz(joints[parent][1]));
   controls[parent].add(ctrl);
  }else root.add(ctrl);
  const bone=new T.Bone();bone.name='skin-'+key;ctrl.add(bone);
  return bone;
 });
 for(const id of ['fl','fr','bl','br'] as const)legs[id]=controls[id];
 if(controls['wing.L'])wings.push(controls['wing.L'],controls['wing.R']);
 else ears.push(controls['ear.L'],controls['ear.R']);
 const skin=new T.SkinnedMesh(geometry(data,keys,index,slot),material);
 skin.name=data.coats[index].name+' | '+data.coats[index].coat;
 skin.castShadow=skin.receiveShadow=true;
 root.add(skin);root.updateMatrixWorld(true);
 skin.bind(new T.Skeleton(bones));
 if(species!=='horse')return {tail:controls.tail,saddle:null,fleece:controls.fleece};
 const saddle=new T.Object3D();saddle.name='horse-saddle-point';saddle.position.set(0,.46,.04);body.add(saddle);
 return {tail:controls.tail,saddle,fleece:null};
}
