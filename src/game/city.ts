import {harbour,streetLighting} from './quayside';
import { HOUSE_SCALE } from './config';
import {landmark,landscape,CityMotion} from './districts';
import {NpcAgent} from './npc';
import * as T from 'three';
import type { MaterialLibrary } from './materials';
import type { Collider } from './config';

type Service = 'fuel' | 'dealer' | 'animals' | 'supply';
export interface CityBuilding {
  id: string; name: string; type: string; district: string; icon: string;
  x: number; z: number; doorX: number; doorZ: number; street: number; face: number;
  hours: string; interiorId: string|null; service?: Service; movedToCity: boolean;
  width: number; depth: number;
}
export const CITY_STOP = { x: 8, z: 323 };
export const CITY_BUILDINGS: CityBuilding[] = [];
const routes = [-120,-60,0,60,120];
const avenues = [330,390,450,510,560];
const names = ['Orchard Ring','Market Lane','High Street','Ferry Road','Quayside'];
export const CITY_STREETS = [
  ...routes.map(x => ({ x,z:450,w:9,d:x===0?300:230 })),
  ...avenues.map(z => ({ x:0,z,w:249,d:9 })),
];
const services: Record<string,Service> = {
  fuel_station:'fuel', vehicle_dealer:'dealer', animal_market:'animals', hardware:'supply'
};
// Keep the original order for the facade palette and existing map references.
function address(id:string,name:string,icon:string,x:number,street:number,face:number,w:number,d:number,district:string){
  const width=w*HOUSE_SCALE,depth=d*HOUSE_SCALE;
  const setback=id==='fuel_station'?20:id==='town_hall'||id==='supermarket'?17:15;
  const z=street-face*setback;
  const hours=['police','fire_station','clinic','fuel_station'].includes(id)?'24 hours':
    district==='Rosebank'?'08:00–18:00':district==='Market Street'?'07:00–20:00':'08:00–17:00';
  CITY_BUILDINGS.push({id,name,icon,district,type:id,x,z,street,face,width,depth,
    doorX:x,doorZ:z+face*(depth/2+.9),hours,service:services[id],movedToCity:!!services[id],interiorId:id});
}
address('garage','Hearth Garage & Tyres','⚙',41,560,1,16,9,'Motor Row');
address('vehicle_dealer','Bell Motors & Tractors','◆',18,560,1,14,9,'Motor Row');
address('fuel_station','Swift Fuel','◈',30,510,-1,15,8,'Motor Row');
address('pet_shop','Pet Market','♥',90,450,-1,16,8,'Willow Pens');
address('animal_market','Livestock Market','♞',90,510,1,19,9,'Willow Pens');
address('vet','Willow Vets','✚',44,510,1,11,8,'Willow Pens');
address('supermarket','Fresh Basket Market','✿',86,390,-1,28,11,'Market Street');
address('bakery','Bakery & Scoops','❧',-44,390,-1,11,8,'Market Street');
address('hardware','Build & Supply','⚒',44,390,-1,11,8,'Market Street');
address('farm_supply','Seed & Feed','♧',-17,560,1,11,8,'Market Street');
address('clothing','Sunday Threads','♢',-30,390,-1,11,8,'Market Street');
address('restaurant','Riverside Diner','♨',16,390,-1,11,8,'Market Street');
address('florist','Iris Florist','✿',-16,390,-1,10,8,'Market Street');
address('bookshop','Chapter Books','▤',30,390,-1,10,8,'Market Street');
address('town_hall','Town Hall','♜',-30,330,-1,28,11,'Civic Square');
address('bank','Clover Bank','$',-44,390,1,11,8,'Civic Square');
address('post_office','Post Office','✉',-30,390,1,10,8,'Civic Square');
address('clock_tower','Bell Tower','◷',-15,450,1,8,7,'Market Street');
address('library','Public Library','▤',-30,450,-1,16,10,'Library Green');
address('clinic','Hospital','✚',-90,390,-1,24,10,'West End');
address('police','Constabulary','★',-30,510,-1,20,9,'Civic Square');
address('fire_station','Fire & Rescue','♨',22,450,1,21,9,'East End');
address('sawmill','Pine Mill & Timber','⚒',105,390,1,10,8,'Willow Fields');
address('grain_mill','Willow Barn','♧',79,330,-1,17,11,'Willow Fields');
address('warehouse','Freight Warehouse','▦',105,450,1,11,8,'Market Street');
address('recycling','Recycling','♻',-104,450,1,10,8,'West End');
address('cottage','12 Rosebank','✿',-104,330,-1,10,8,'Rosebank');
address('villa','14 Rosebank','✿',17,330,-1,12,9,'Rosebank');
address('bungalow','16 Rosebank','✿',-90,450,-1,10,8,'Rosebank');
address('apartments','18 Rosebank','▦',43,330,-1,12,9,'Rosebank');
address('school','Village School','✎',-77,390,1,12,8,'Rosebank');
address('church','St Agnes','✝',44,390,1,10,8,'Rosebank');
address('community_hall','Community Hall','♣',45,450,1,11,8,'East End');
address('cinema','Moon Cinema','★',16,510,1,12,8,'Recreation');
address('campsite','Pine Camp','▲',105,510,-1,10,7,'Fairground');
address('sports_field','Athletics Club','⚑',-75,510,-1,10,7,'Rosebank');
address('playground','Funfair','♣',76,510,-1,9,7,'Fairground');
address('harbour','Boat House','⚓',-106,560,1,9,7,'Quayside');
address('station','Cart Station','♞',106,560,1,10,7,'Quayside');
address('gym','Sunfit Gym','★',30,450,-1,16,9,'Recreation');
const ink=0x453837, oak=0x935936, cream=0xffefc9, brass=0xe9a746, teal=0x306461;
// Keep stable IDs and facade order while grouping active storefronts together.
export const mergers:Record<string,string>={
  tyres:'garage',tractor_dealer:'vehicle_dealer',feed_store:'farm_supply',
  grocer:'supermarket',butcher:'supermarket',food_store:'supermarket',general_store:'supermarket',
  cafe:'restaurant',pizza:'restaurant',burger_shop:'restaurant',ice_cream:'bakery',
  lumber_yard:'sawmill',freight:'warehouse'
};
export function category(id:string){
  const groups:Record<string,string[]>={
    'Motoring':['garage','vehicle_dealer','fuel_station'],
    'Animals & farming':['pet_shop','animal_market','vet','farm_supply','grain_mill'],
    'Food':['supermarket','restaurant','bakery'],
    'Retail':['hardware','bookshop','clothing','florist'],
    'Homes':['villa','bungalow','apartments','cottage'],
    'Industry':['sawmill','warehouse','recycling'],
    'Travel':['station','harbour'],
    'Leisure':['gym','cinema','campsite','sports_field','playground','community_hall']
  };
  return Object.keys(groups).find(group=>groups[group].includes(id))??'Public services';
}
// Pedestrian destinations share an unobstructed centre path to the pavement.
export const gardens=[[-16,390,1],[16,390,1],[30,390,1],[-16,510,1],[-44,510,1],[30,510,1],[90,450,1]]
  .map(([x,street,face])=>({x,street,face,z:street-face*15}));

const coats=[0xad4433,0x548aa3,0xd78145,0x558670,0x905576,0x526188,0xc76c6b];
const walls=[0xefd5a8,0xf4dcbb,0xdea37a,0xecd1bb,0xadc8b1,0xe1b894];
const roofs=[0x9e4934,0x4b6674,0x53796c,0xb56146];
type Traveller = { model:T.Group; start:number; x:number; z:number; speed:number; span:number };

// Bake primitive models into spatial batches. Each prefab is authored in local, door-forward coordinates.
export class StreetKit {
  parent=new T.Group();
  private batch=new Map<string,{geo:T.BufferGeometry; mat:T.Material; transforms:T.Matrix4[]; tints:T.Color[]}>();
  private atlas:HTMLCanvasElement|null=null;
  private glyphs=new Map<string,number>();
  private vertices:number[]=[];
  private uv:number[]=[];
  private origin=new T.Vector3();
  private dir=1;
  private scale=1;
  private temp=new T.Object3D();
  private white:T.MeshToonMaterial;
  readonly lamps:{x:number;z:number}[]=[];
  readonly dusk={value:0};
  constructor(readonly mats:MaterialLibrary,readonly cols:Collider[]) {
    this.white=mats.getFlatMaterial(0xffffff).clone();
    mats.disposables.push(this.white);
    if(typeof document!=='undefined'){
      this.atlas=document.createElement('canvas');
      this.atlas.width=2048; this.atlas.height=2048;
    }
  }
  at(x=0,z=0,dir=1,scale=1){this.origin.set(x,0,z);this.dir=dir;this.scale=scale;}
  solid(x:number,z:number,w:number,d:number,id='street'){
    x*=this.scale; z*=this.scale; w*=this.scale; d*=this.scale;
    this.cols.push({kind:'box',id:'city-'+id+'-'+this.cols.length,x:this.origin.x+x*this.dir,z:this.origin.z+z*this.dir,halfW:w/2,halfD:d/2});
  }
  shape(geo:T.BufferGeometry,x:number,y:number,z:number,w:number,h:number,d:number,c:number|T.Material,rx=0,ry=0,rz=0){
    const ob=this.temp;
    ob.position.set(this.origin.x+x*this.dir*this.scale,y*this.scale,this.origin.z+z*this.dir*this.scale);
    ob.scale.set(w,h,d).multiplyScalar(this.scale);
    ob.rotation.set(rx,ry+(this.dir<0?Math.PI:0),rz,'YXZ');ob.updateMatrix();
    const mat=typeof c==='number'?this.white:c;
    const key=[geo.id,mat.id,Math.floor((ob.position.x+48)/96),Math.floor((ob.position.z-306)/96)].join('/');
    let bin=this.batch.get(key);
    if(!bin){bin={geo,mat,transforms:[],tints:[]};this.batch.set(key,bin);}
    bin.transforms.push(ob.matrix.clone());
    bin.tints.push(new T.Color(typeof c==='number'?c:0xffffff));
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,c:number|T.Material,rx=0,ry=0,rz=0){
    this.shape(this.mats.geo.box(1,1,1),x,y,z,w,h,d,c,rx,ry,rz);
  }
  round(x:number,y:number,z:number,r:number,h:number,c:number|T.Material,rx=0){
    this.shape(this.mats.geo.cylinder(1,1,1,12),x,y,z,r,h,r,c,rx);
  }
  fruit(x:number,y:number,z:number,r:number,c:number){
    this.shape(this.mats.geo.dodecahedron(1),x,y,z,r,r,r,c);
  }
  tree(x:number,z:number,s=1){
    this.round(x,1.45*s,z,.23*s,2.9*s,oak);
    this.fruit(x,3.25*s,z,1.52*s,0x639345);
    this.fruit(x+.72*s,3.74*s,z,1.07*s,0x97bb53);
    this.solid(x,z,.5*s,.5*s);
  }
  // Labels share one hand-painted canvas texture and a single draw call.
  label(text:string,x:number,y:number,z:number,w:number,h:number,back=false){
    if(!this.atlas)return;
    let index=this.glyphs.get(text);
    if(index===undefined){
      index=this.glyphs.size; this.glyphs.set(text,index);
      const ctx=this.atlas.getContext('2d'); if(!ctx)return;
      ctx.save();ctx.translate(index%8*256,Math.floor(index/8)*96);
      ctx.fillStyle='#275951';ctx.fillRect(0,0,256,96);
      ctx.strokeStyle='#f3ca74';ctx.lineWidth=3;ctx.strokeRect(6,6,244,84);
      ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillStyle='#fff3cf';
      ctx.font='bold 32px Georgia, serif';ctx.fillText(text,128,49,229);ctx.restore();
    }
    x*=this.scale; y*=this.scale; z*=this.scale; w*=this.scale; h*=this.scale;
    const facing=this.dir*(back?-1:1);
    for(const [a,b] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
      this.vertices.push(this.origin.x+x*this.dir+(a-.5)*w*facing,y+(b-.5)*h,this.origin.z+z*this.dir);
      this.uv.push((index%8*256+1+a*254)/2048,1-(Math.floor(index/8)*96+1+(1-b)*94)/2048);
    }
  }
  sign(name:string,x:number,z:number,w=3.6){
    this.box(x,1.4,z,.15,2.8,.15,oak);
    this.box(x,2.25,z,w,.95,.12,teal);
    this.label(name,x,2.25,z+.09,w,.95);
    this.label(name,x,2.25,z-.09,w,.95,true);
    this.solid(x,z,.3,.3);
  }
  finish(){
    streetLighting(this.white,this.lamps,this.dusk,this.mats);
    for(const {geo,mat,transforms,tints} of this.batch.values()){
      const im=new T.InstancedMesh(geo,mat,transforms.length);
      transforms.forEach((m,i)=>{im.setMatrixAt(i,m);im.setColorAt(i,tints[i]);});
      im.receiveShadow=true;im.castShadow=mat===this.white;
      im.computeBoundingSphere();this.parent.add(im);
    }
    this.batch.clear();
    if(this.atlas){
      const texture=new T.CanvasTexture(this.atlas);
      texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=Math.min(4,this.mats.maxAnisotropy);
      const mat=new T.MeshBasicMaterial({map:texture});
      this.mats.disposables.push(texture,mat);
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(this.vertices,3));
      geo.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
      this.parent.add(new T.Mesh(geo,mat));
    }
  }
}

export function facade(i:number){
  const id=CITY_BUILDINGS[i]?.id;
  const palette:Record<string,number[]>={town_hall:[0xbd8448,0x385774,0xf1cb94],clinic:[0xc44137,0xe1dacc,0xfff5e4],
    police:[0x325c9c,0x354f71,0xdde4e3],fire_station:[0xb93226,0x514843,0xc75439],grain_mill:[cream,0x913735,0xc3472f],
    animal_market:[0xe7b969,0x984632,0xab6035],pet_shop:[0xde6380,0x397b82,0xdb9858],
    supermarket:[0xc83824,0x676b72,0xe9c08c],library:[0x89522f,0x794433,0xcd895d],gym:[0x37779a,0x435266,0xe2ddcd],
    fuel_station:[0xe43422,0x595450,0xf7ebcf]};
  if(palette[id]){const [accent,roof,wall]=palette[id];return {accent,roof,wall}}
  return {accent:coats[i%coats.length],roof:roofs[Math.floor(i/2)%4],wall:walls[i%walls.length]};
}

function building(k:StreetKit,b:CityBuilding,i:number) {
  const {id}=b;
  const w=b.width/HOUSE_SCALE,d=b.depth/HOUSE_SCALE;
  const h=id==='apartments'?9.6:id==='town_hall'||id==='cinema'?7:i%3===0?5.8:4.5;
  const {accent,roof,wall}=facade(i),front=d/2;
  landmark(k,b,h*HOUSE_SCALE,roof);
  const glass=k.mats.windowGlow;
  k.at(b.x,b.z,b.face,HOUSE_SCALE);
  k.solid(0,0,w,d,id);
  k.box(0,h/2,0,w,h,d,wall);
  k.box(0,.21,0,w+.14,.42,d+.12,0x987f6a);
  k.box(0,h-.15,0,w+.37,.32,d+.36,cream);
  if(['fuel_station','clinic','police','fire_station','garage','gym','supermarket'].includes(id)||i%3===1&&id!=='grain_mill'||id==='clock_tower'){
    k.box(0,h+.14,0,w+.6,.35,d+.6,roof);
    k.box(0,h+.47,0,w-.16,.38,d-.13,roof);
  }else{
    for(const s of [-1,1])k.box(s*w*.25,h+.72,0,w*.5+1,.34,d+.87,roof,0,0,-s*.33);
    k.box(0,h+.56,0,w*.72,1.15,d,roof);
    k.box(0,h+1.24,0,w*.34,.64,d,roof);
    k.box(-w*.29,h+1.27,-1,.9,2.1,.94,0xa35842);
  }
  const striped=['bakery','clothing','florist','pet_shop','restaurant','animal_market','hardware'].includes(id);
  if(striped){
    for(let j=-6;j<=6;j++)k.box(j*w/14,3.02,front+.94,w/14,.14,2.06,j%2?cream:accent,.29)
  }
  for(const s of [-1,1]){
    k.box(s*(w/2-.13),h/2,front,.3,h,.32,accent);
    for(let floor=0;floor<h-1.6;floor+=3){
      const size=id==='vehicle_dealer'?3.8:w*.23;
      const x=s*w*.3;
      k.box(x,1.75+floor,front+.08,size+.26,1.9,.24,oak);
      k.box(x,1.75+floor,front+.22,size,1.64,.08,glass);
      k.box(x,1.75+floor,front+.29,.1,1.68,.08,cream);
      k.box(x,1.92+floor,front+.3,size,.09,.08,cream);
      k.box(s*w*.5,1.75+floor,-.6,.12,1.52,1.75,glass);
      k.box(s*w*.5,1.75+floor,-.6,.18,1.56,.12,accent);
    }
    if(i%3===2||id==='florist'||id==='pet_shop'){
      k.box(s*w*.3,.76,front+.35,2,.4,.54,oak);
      for(let n=-2;n<=2;n++)k.fruit(s*w*.3+n*.35,1.04,front+.39,.22,n%2?0x639e59:0xdf7483);
    }
  }
  k.box(0,1.15,front+.11,1.68,2.3,.29,ink);
  k.box(0,1.1,front+.27,1.39,2.2,.12,accent);
  k.box(0,1.63,front+.36,.98,.83,.08,glass);
  k.fruit(.49,1,front+.43,.084,brass);
  if(!striped)for(let j=-4;j<=4;j++)k.box(j*.55,2.86,front+.66,.55,.17,1.42,j%2?cream:accent,.24);
  k.box(0,3.64,front+.23,5.38,1.15,.36,oak);
  k.label(b.icon+' '+b.name,0,3.64,front+.43,5.21,1.03);
  if(['church','clock_tower','town_hall'].includes(id)){
    k.box(0,h+2,0,3.2,4,3.2,cream);
    k.shape(k.mats.geo.cone(1,1,4),0,h+5.8,0,3.12,4,3.12,roof,0,Math.PI/4);
    k.fruit(0,h+7.9,0,.32,brass);
    if(id==='town_hall'){
      k.round(0,h+2.53,-1.66,1.14,.18,ink,Math.PI/2);
      k.round(0,h+2.53,-1.79,.99,.12,cream,Math.PI/2);
      k.box(.22,h+2.78,-1.9,.094,.8,.07,ink,0,0,-.72);
      k.box(-.22,h+2.62,-1.91,.08,.65,.07,ink,0,0,1.16);
    }
    if(id==='clock_tower'||id==='town_hall') {
      k.round(0,h+2.53,1.66,1.14,.18,ink,Math.PI/2);
      k.round(0,h+2.53,1.79,.99,.12,cream,Math.PI/2);
      k.box(.22,h+2.78,1.9,.094,.8,.07,ink,0,0,-.72);
      k.box(-.22,h+2.62,1.91,.08,.65,.07,ink,0,0,1.16);
    }
    if(id==='church'){k.box(0,h+8.5,0,.16,2,.19,brass);k.box(0,h+8.8,0,1.3,.17,.19,brass);}
  }
  if(id==='bank'){
    k.box(-2,1,front+.52,1.25,2,.73,teal);
    k.label('ATM',-2,1.45,front+.91,1.1,.54);
    k.solid(-2,front+.55,1.3,.77);
  }
  if(id==='hardware'||id==='animal_market'){
    const xx=b.face*3.4;
    k.box(xx,.64,front+2.4,2.31,1.27,.82,oak);
    k.label('Service',xx,.78,front+2.83,2.14,.75);
    k.solid(xx,front+2.4,2.31,.82);
  }
  if(id==='fuel_station'||id==='vehicle_dealer'||id==='tractor_dealer'){
    for(const s of [-1,1]){
      const x=s*3.8,z=front+2.4;
      if(id==='fuel_station'){
        k.box(x,1,z,1.3,2,.87,0xb13f35);k.box(x,1.48,z+.46,1,.51,.1,cream);
        k.solid(x,z,1.35,.94);
      }else{
        k.box(x,.79,z,3.56,.83,1.63,accent);k.box(x,1.46,z,1.96,.66,1.54,0x7199a5);
        for(const a of [-1,1])k.round(x+a*1.08,.45,z+.81,id==='tractor_dealer'&&a<0?.69:.42,.28,ink,Math.PI/2);
        k.solid(x,z,3.65,1.95);
      }
    }
  }
  if(id==='pet_shop'||id==='animal_market'){
    k.label(id==='pet_shop'?'P A W S':'H E R D',-2.65,1.84,front+.4,1.89,.91);
    const cx=w*.3;
    k.round(cx,1.77,front+.36,.53,.08,brass,Math.PI/2);
    for(const s of [-1,1]){
      k.shape(k.mats.geo.cone(1,1,5),cx+s*.32,2.19,front+.37,.21,.52,.17,brass);
      k.fruit(cx+s*.22,1.83,front+.43,.073,ink);
    }
    k.fruit(cx,1.63,front+.43,.092,ink);
  }
  if(id==='grain_mill'){
    k.box(0,h+2,0,2.75,2,2.75,cream)
    k.shape(k.mats.geo.cone(1,1,4),0,h+4,0,2.63,2,2.63,roof,0,Math.PI/4)
  }
  if(['lumber_yard','sawmill','tyres'].includes(id)){
    for(let j=0;j<4;j++)k.round(-3,.25+j*.46,front+1,.68,.44,id==='tyres'?ink:oak);
    k.solid(-3,front+1,1.4,1.4);
  }
  if(b.district==='Rosebank'){
    k.tree(5.94,front+1.37,.84);
    for(const s of [-1,1]){
      k.box(s*3.92,.53,front+3,5.32,1.06,.16,cream);k.solid(s*3.92,front+3,5.32,.17);
      for(let n=0;n<5;n++)k.fruit(s*(n+1.85),.52,front+2.3,.64,0x7c9f56);
    }
  }
}

// Front paths end at the pavement. Keep the central strip clear for shop entry.
function frontage(k:StreetKit,b:CityBuilding,i:number) {
  const {width:w,depth,face,x,z,district}=b;
  const {accent,roof}=facade(i);
  k.at(x,z,face);
  const f=depth/2;
  const wide=district==='Motor Row'||district==='Foundry End';
  const garden=district==='Rosebank';
  streetDisplay(k,b,accent);
  const length=Math.abs(b.street-z)-7.46-f;
  for(let j=0;j<4;j++){
    k.box(0,.039,f+(j+.5)*length/4,wide?3.8:2.16,.07,length/4-.035,j%2?0xd7c4a4:0xe2ceb0);
  }
  k.box(0,.11,f+.5,1.64,.045,.62,accent);
  // Rear service entrance and shuttered windows facing the next block.
  k.box(0,1.19,-f-.07,1.72,2.38,.16,ink);
  k.box(0,1.11,-f-.17,1.49,2.22,.08,oak);
  k.box(0,1.69,-f-.23,1.13,.61,.06,k.mats.windowGlow);
  k.fruit(-.52,1,-f-.25,.085,brass);
  k.box(0,2.56,-f-.46,2.3,.15,1.06,roof,-.18);
  for(const sign of [-1,1]){
    const wx=sign*w*.31;
    k.box(wx,1.86,-f-.09,1.89,1.71,.17,accent);
    k.box(wx,1.86,-f-.19,1.55,1.42,.06,k.mats.windowGlow);
    k.box(wx,1.86,-f-.24,.09,1.48,.065,cream);
    k.box(wx,1.91,-f-.24,1.62,.09,.065,cream);
    k.box(wx,1,-f-.26,2,.14,.44,cream);
    k.box(sign*1.19,2.08,f+.19,.26,.48,.31,ink);
    k.box(sign*1.19,2.09,f+.33,.21,.32,.12,k.mats.lanternGlow);
    if(garden){
      // Open gates, with leaves folded back into the gardens.
      const gx=sign*1.29;
      k.box(gx,.7,f+3,.23,1.4,.24,oak);
      k.fruit(gx,1.46,f+3,.17,brass);
      for(const h of [.32,.92]) k.box(gx,h,f+2.44,.1,.13,1.15,accent);
      for(let n=0;n<5;n++)k.box(gx,.65,f+2+n*.215,.13,1.1,.15,cream);
      k.solid(gx,f+2.49,.24,1.28,'gate');
      for(let n=0;n<9;n++)k.box(sign*(1.79+n*.59),.65,f+3,.17,1.31,.2,cream);
      for(let n=0;n<7;n++)k.fruit(sign*(1.86+n*.63),1.06,f+2.25,.19,n%2?0xf49380:0xf4ce56);
    }else if(wide){
      // Painted safety bollards outside workshops.
      k.round(wx,.53,f+1,.119,1,ink);
      for(const h of [.6,.86])k.round(wx,h,f+1,.124,.15,brass);
      k.solid(wx,f+1,.25,.25,'bollard');
    }else if(sign===-1 || i%2===0){
      const px=sign*(w/2-.58);
      k.round(px,.34,f+1.4,.44,.61,0xb56847);
      k.round(px,.63,f+1.4,.48,.13,0xe49a68);
      k.fruit(px,.92,f+1.4,.51,0x668849);
      if(i%3===1)k.fruit(px,1.39,f+1.4,.38,0x829f46);
      else for(let n=0;n<6;n++)k.fruit(px+.29*Math.cos(n),1.28,f+1.4+.29*Math.sin(n),.13,n%2?0xffd573:0xf28683);
      k.solid(px,f+1.4,.87,.87,'planter');
    }
  }
}

// Use door-local coordinates so the same detail faces the pavement on either side.
function streetDisplay(k:StreetKit,b:CityBuilding,accent:number){
  const f=b.depth/2, id=b.id, z=f+1.82;
  if(id==='restaurant'||id==='bakery'){
    const x=2.56;
    k.round(x,.81,z,.62,.1,cream);
    k.round(x,.45,z,.08,.83,ink);
    k.round(x,1.64,z,.04,1.68,oak);
    k.shape(k.mats.geo.cone(1,1,8),x,2.53,z,1.16,.53,1.16,accent);
    k.round(x,2.26,z,1.15,.075,cream);
    k.fruit(x,2.83,z,.09,brass);
    for(const side of [-1,1]){
      k.round(x+side*.91,.48,z,.32,.11,oak);
      k.round(x+side*.91,.26,z,.08,.48,ink);
      k.box(x+side*1.18,.81,z,.08,.66,.48,accent);
      k.round(x+side*.32,.95,z,.102,.18,teal);
      k.round(x+side*.32,1.045,z,.087,.01,ink);
    }
    k.solid(x,z,2.54,1.22,'terrace');
  }else if(['supermarket','farm_supply','florist','bookshop'].includes(id)){
    const x=2.58;
    k.box(x,.46,z,1.86,.8,.76,oak);
    for(const h of [.22,.52,.82]) k.box(x,h,z+.41,1.93,.15,.08,0xc99252);
    for(let j=0;j<9;j++){
      const dx=x+(j-4)*.185;
      if(id==='bookshop'){
        const h=.29+.075*(j%3);
        k.box(dx,.86+h/2,z,.16,h,.36,coats[j%7]);
        k.box(dx,.96,z+.19,.125,.04,.02,cream);
      }else{
        const flowers=id==='florist';
        if(flowers)k.round(dx,1.04,z,.024,.44,0x628048);
        for(const side of [-1,1])k.fruit(dx,flowers?1.24+.06*(j%3):.95,z+.15*side,.133,
          flowers?[0xffbb44,0xf28a9a,cream][j%3]:[0xd65436,0x96af46,0xf0ac3a][Math.floor(j/3)]);
      }
    }
    k.solid(x,z,1.95,.9,'display');
  }else if(id==='garage'){
    for(let j=0;j<3;j++){
      k.round(2.37,.2+j*.34,f+1.01,.56,.32,ink);
      k.round(2.37,.37+j*.34,f+1.01,.29,.025,0x817b73);
    }
    k.solid(2.37,f+1.01,1.12,1.12,'tyres');
  }else if(id==='fuel_station'){
    for(const side of [-1,1]){
      const x=side*3.8;
      k.box(x,2.04,f+2.4,1.42,.12,.94,cream);
      k.box(x,1.47,f+2.93,.68,.21,.045,ink);
      for(let j=-1;j<2;j++)k.box(x+j*.19,1.47,f+2.96,.09,.12,.02,0xacd7b2);
      k.shape(k.mats.geo.torus(1,.095,5,16),x+side*.65,.97,f+2.58,.31,.65,.36,ink);
      k.box(x+side*.73,1.55,f+2.64,.14,.4,.15,teal,0,0,side*.35);
    }
  }else if(id==='harbour'||id==='station'){
    for(const side of [-1,1]){
      const x=side*2.65;
      k.shape(k.mats.geo.torus(1,.25,6,16),x,1.67,f+.54,.48,.48,.48,0xd85b36);
      for(let j=0;j<4;j++){
        const a=j*Math.PI/2;
        k.box(x+.48*Math.cos(a),1.67+.48*Math.sin(a),f+.54,.25,.18,.255,cream,0,0,a);
      }
    }
  }else if(id==='post_office'||id==='community_hall'){
    k.round(2.31,.73,z,.34,1.42,0xbd4335);
    k.round(2.31,1.47,z,.41,.12,ink);
    k.box(2.31,1.14,z+.33,.37,.1,.06,ink);
    k.box(2.31,.84,z+.34,.28,.23,.05,cream);
    k.solid(2.31,z,.74,.74,'mailbox');
  }
}

function neighbourhood(k:StreetKit){
  k.at();
  // A pair of covered waiting benches at the square and street trees along its edges.
  for(const x of [-40,-20])for(const z of [418,426]){
    k.tree(x,z,1.18);
    k.round(x,.27,z,1.28,.44,0xa25839);
    k.round(x,.54,z,1.39,.14,oak);
    k.round(x,.62,z,1.04,.05,0x749549);
    k.solid(x,z,2.62,2.62,'tree-seat');
  }
  for(const s of [-1,1]){
    for(const z of [414,430]){
      const x=-30+s*6;
      k.box(x,.36,z,6,.61,1.05,0xb16b48);
      k.solid(x,z,6,1.05,'flowers');
      for(let n=0;n<11;n++){
        k.fruit(x-2.55+n*.51,.84,z,.42,0x668c42);
        k.fruit(x-2.55+n*.51,1.19,z+.14*Math.cos(n),.16,n%3?0xffad73:0xffebae);
      }
    }
    // Shelter back, slatted bench, route panels and lamps.
    k.box(9,.58+s*.14,321.47,3.48,.15,.67,oak);
    k.box(9+s*1.36,.31,321.47,.15,.58,.62,ink);
    k.box(9+s*1.42,1.71,320.95,1.07,1.29,.1,cream);
    for(let j=0;j<5;j++)k.box(9+s*1.42,2.12-j*.2,321.02,.69,.055,.05,j===0?teal:oak);
    for(let j=0;j<5;j++){
      const x=s*(14+23*j);
      k.tree(x,318,1.13+j%2*.22);
      k.tree(x+s*5,318,.79);
      if(j!==2 && j!==3) k.tree(x,535,1.12);
    }
    for(const end of [7,17,25,35,40,50,60,70,79,89,99,109]){
      const x=s*end;
      k.round(x,.86,570,.2,1.58,oak);k.solid(x,570,.42,.42,'quay');
      k.round(x,1.68,570,.26,.14,cream);
      k.round(x,1.26,570,.21,.23,teal);
    }
  }
  k.box(9,1.46,320.8,4.62,2.88,.14,teal);
  k.solid(9,321.12,4.62,1.04,'shelter');
  // Timber railings with openings to the piers.
  for(const s of [-1,1])for(const x of [12,30,45,65,84,104]){
    for(const dx of [-5,0,5])k.box(s*x+dx,.73,570,.17,1.36,.18,oak);
    for(const h of [.55,1.19])k.box(s*x,h,570,10,.14,.14,oak);
    k.solid(s*x,570,10.1,.22,'rail');
  }
  for(const {x,z,face} of gardens){
    for(const s of [-1,1]){
      const gx=x+s*3.51,gz=z+face*3.82;
      for(let i=-2;i<=2;i++)k.box(gx+i,.52,gz,.14,1.04,.16,cream);
      for(const h of [.34,.83])k.box(gx,h,gz,4.4,.12,.13,oak);
      k.solid(gx,gz,4.42,.2,'picket');
    }
    for(const s of [-1,1]){
      k.box(x+s*1.24,1.35,z+face*3.72,.19,2.7,.21,teal);
      k.solid(x+s*1.24,z+face*3.72,.22,.22,'arbour');
    }
    k.box(x,2.73,z+face*3.72,3.3,.21,.46,oak);
    for(let j=-4;j<=4;j++)k.fruit(x+j*.36,2.91,z+face*3.72,.32,j%3?0x638949:0xec8973);
  }
}

function civic(k:StreetKit){
  k.at();
  for(const [i,g] of gardens.entries()){
    const {x,z}=g;
    k.box(x,.023,z,11,.065,8,0x89ae54);
    k.box(x,.062,z,2,.032,8,0xdcb875);
    for(const s of [-1,1]){
      k.tree(x+4*s,z-2*g.face,.79+(i%3)*.1);
      k.box(x+3*s,.49,z+g.face,2,.23,.82,oak);
      k.box(x+3*s,.77,z+g.face*.66,2,.69,.15,oak);
      k.solid(x+3*s,z+g.face,2,.95);
      for(let j=0;j<5;j++)k.fruit(x+s*(1.8+j*.52),.24,z+g.face*3,.18,j%2?brass:coats[i%7]);
    }
  }
  const lamp=k.mats.lanternGlow;
  k.at();
  for(const r of CITY_STREETS)k.box(r.x,.008,r.z,r.w,.056,r.d,0x807d79);
  for(const x of routes)for(const [i,z] of avenues.entries()){
    // The bus bay has its own fascia. A second board here blocks the chase camera.
    if(x!==0 || i!==0) k.sign(names[i],x+6.6,z-6.91,2.97);
    for(let j=-4;j<=4;j++)k.box(x+j*.95,.046,z+6,.55,.018,2.05,cream);
    if(i<4)for(let j=10;j<46;j+=5)k.box(x,.049,z+j,.15,.021,2.55,cream);
    k.lamps.push({x:x-6.8,z:z+6.8});
    k.round(x-6.8,1.92,z+6.8,.105,3.84,ink);
    k.box(x-6.8,3.93,z+6.8,.48,.84,.48,lamp);
    k.box(x-6.8,4.4,z+6.8,.7,.17,.7,teal);
    k.solid(x-6.8,z+6.8,.39,.39);
    if(x<120) {
      k.box(x+30,.016,z+6.02,48,.095,3.02,0xd9c3a0);
      k.box(x+30,.016,z-6.02,48,.095,3.02,0xd9c3a0);
      if(x!==0||i!==0) k.tree(x+8,z-6.5,.78);
      const binX=x===0 && i===0 ? 13 : x+10;
      k.round(binX,.53,z-6.96,.37,1,teal);k.solid(binX,z-6.96,.8,.8);
      if(z===560)continue;
      k.box(x+23,.52,z+6.8,2.45,.28,.85,oak);k.box(x+23,.83,z+7.16,2.45,.88,.18,oak);
      k.solid(x+23,z+6.8,2.5,.91);
    }
  }
  for(const x of routes)for(const s of [-1,1])k.box(x+s*6,.007,445,3,.09,221,0xd9c3a0);
  for(const s of [-1,1]){
    k.box(s*5.3,3.4,309,1.1,6.8,1.1,oak);k.solid(s*5.3,309,1.1,1.1);
    k.box(s*5.3,6.8,309,1.74,.46,1.74,brass);
  }
  k.box(0,6.2,309,10.52,1.94,.78,teal);
  k.label('Sunmeadow City',0,6.2,308.58,9.77,1.78,true);
  k.label('Sunmeadow Ranch ↑',0,6.2,309.42,9.77,1.78);
  k.shape(k.mats.geo.cylinder(1,1,6,5),0,7.89,309,1.21,.38,1.21,brass,Math.PI/2);
  k.label('♜ ≋',0,7.86,308.76,1.58,1.26,true);
  // Keep the boarding point open. Mount the route panel on the shelter fascia.
  k.box(9,2.92,323.26,4.92,.59,.14,teal);
  k.label('Bellwater Express',9,2.92,323.34,4.88,.55);
  k.box(9,2.93,322,5,.27,2.5,teal);
  for(const x of [7,11]){k.box(x,1.5,322,.17,3,.17,oak);k.solid(x,322,.2,.2);}

  k.box(-30,.013,362,45,.08,12,0x9d998d);
  for(let i=0;i<=10;i++)k.box(-50+i*4,.069,362,.14,.02,7,cream);

  k.box(-30,.025,423,44,.1,22,0xd9bc92);
  k.round(-30,.32,423,4,.6,0x978679);k.round(-30,.65,423,3.65,.12,k.mats.waterPond);
  k.round(-30,1.52,423,.67,2,cream);k.round(-30,2.17,423,2,.38,cream);
  k.round(-30,2.39,423,1.96,.1,k.mats.waterPond);k.fruit(-30,2.96,423,.68,brass);
  k.solid(-30,423,7.6,7.6);
  k.sign('Notice board',-37,415);
  k.sign('You are here • Square',-22,415,5);
  k.box(-22,1.15,415,4.8,1.32,.15,cream);
  for(const x of routes)k.box(-22+x*.016,1.15,415.093,.044,1.2,.02,teal);
  for(const z of avenues)k.box(-22,1.15-(z-450)*.004,415.1,4.4,.035,.02,teal);
  k.fruit(-22.48,1.26,415.14,.124,0xb94032);
  k.solid(-22,415,4.8,.2);
  k.sign('Market • Bus',-17,443);
  k.sign('Quay • Bus',17,553);
  for(let n=0;n<3;n++){
    const z=416+n*7;
    k.box(-46,.68,z,2.64,1.22,3.68,oak);k.solid(-46,z,2.75,3.76);
    for(let j=-3;j<=3;j++)k.box(-46,2.7,z+.55*j,3.33,.23,.55,j%2?cream:coats[n]);
    for(let j=-2;j<=2;j++)k.fruit(-45.2,1.37,z+j*.58,.31,n===0?0xd55034:n===1?brass:0x779d45);
    for(const s of [-1,1])k.box(-47.1,1.92,z+s*1.68,.1,1.58,.1,ink);
  }

}

export class City {
  animalAudio?:import('./audio').AudioEngine;
  readonly group=new T.Group();
  readonly colliders:Collider[]=[];
  readonly mobile:Collider[]=[];
  private readonly crowd:Traveller[]=[];
  private time=0;
  private motion:CityMotion;
  private readonly quay:ReturnType<typeof harbour>;
  private readonly dusk:{value:number};
  readonly cameraWalls:T.Box3[]=[];
  private readonly spray:T.InstancedMesh;
  private readonly drop=new T.Object3D();

  constructor(private readonly mats:MaterialLibrary) {
    this.group.name='Bellwater';
    this.group.userData.ignoreCameraCollision=true;
    this.group.visible=false;
    // Colliders must already exist on the first frame after teleporting.
    const kit=new StreetKit(mats,this.colliders);
    CITY_BUILDINGS.forEach((b,i)=>building(kit,b,i));
    CITY_BUILDINGS.forEach((b,i)=>frontage(kit,b,i));
    civic(kit);
    neighbourhood(kit);
    landscape(kit);
    this.quay=harbour(kit);
    this.dusk=kit.dusk;
    kit.finish();
    this.motion=new CityMotion(this.group,mats);
    for(const col of this.colliders){
      if(col.kind==='box' && col.id.startsWith('city-home-'))this.cameraWalls.push(new T.Box3(
        new T.Vector3(col.x-col.halfW,0,col.z-col.halfD),new T.Vector3(col.x+col.halfW,5,col.z+col.halfD)))
    }
    this.group.add(kit.parent);
    // The visible city is batched, so use a few simple volumes for the chase camera.
    for(const b of CITY_BUILDINGS){
      this.cameraWalls.push(new T.Box3(
        new T.Vector3(b.x-b.width/2,0,b.z-b.depth/2),
        new T.Vector3(b.x+b.width/2,4.5*HOUSE_SCALE,b.z+b.depth/2)));
    }
    this.cameraWalls.push(new T.Box3(new T.Vector3(6.48,2.5,320.7),new T.Vector3(11.52,3.25,323.42)),
      new T.Box3(new T.Vector3(6.6,0,320.67),new T.Vector3(11.4,2.8,321.1)));
    this.spray=new T.InstancedMesh(mats.geo.dodecahedron(1),mats.getFlatMaterial(0xa3e5ed),96);
    this.spray.name='Bellwater • cascading fountain';
    this.spray.position.set(-30,0,423);
    this.spray.boundingSphere=new T.Sphere(new T.Vector3(0,1.8,0),4);
    this.group.add(this.spray);

    this.populate();
  }

  // Only relocate a saved position if the rebuilt block now occupies it.
  clearArrival(x:number,z:number,radius:number){
    if(Math.abs(x)>150||z<300||z>590)return {x,z};
    const clear=(px:number,pz:number)=>!this.colliders.some(c=>c.kind==='box' &&
      Math.abs(px-c.x)<radius+c.halfW && Math.abs(pz-c.z)<radius+c.halfD);
    if(clear(x,z))return {x,z};
    for(let distance=1;distance<=32;distance++){
      for(let j=0;j<16;j++){
        const a=j*Math.PI/8,px=x+distance*Math.sin(a),pz=z+distance*Math.cos(a);
        if(pz<567&&clear(px,pz))return {x:px,z:pz};
      }
    }
    return {x:0,z:330};
  }

  private populate(){
    const m=this.mats;
    // One vehicle per road prevents passing through slower traffic on a shared lane.
    for(let i=0;i<routes.length;i++){
      const model=new T.Group();
      const add=(x:number,y:number,z:number,w:number,h:number,d:number,color:number)=>{
        const mesh=new T.Mesh(m.geo.box(w,h,d),m.getFlatMaterial(color));
        mesh.position.set(x,y,z);mesh.castShadow=true;model.add(mesh);return mesh;
      };
      const c=coats[i%coats.length];
      const x=routes[i]+2,z=335,speed=i===2?5.7:6+i*.54,span=219;
        const bus=i===2,van=i===1||i===4,l=bus?8:van?5:4;
        model.userData.length=l;
        model.name=bus?'Bellwater Bus':van?'Parcel van':'Town car';
        add(0,.52,l/2,2.1,.2,.15,ink);
        add(0,.89,l/2,.81,.28,.08,ink);
        add(0,.85,0,2.08,.98,l,c);
        add(0,1.68,0,1.97,bus||van?1.58:.8,bus||van?l-.24:l*.63,0x506474);
        add(0,bus||van?2.47:2.11,0,2.07,.16,bus||van?l:l*.71,cream);
        if(van)add(0,1.68,-.73,2.08,1.68,3.42,cream);
        for(const s of [-1,1]){
          add(.69*s,.91,l/2,.38,.28,.05,cream);
          for(const k of [-1,1]){
            const wheel=new T.Mesh(m.geo.cylinder(.44,.44,.28,10),m.tireRubber);
            wheel.rotation.z=Math.PI/2;wheel.position.set(s,.48,k*l*.32);model.add(wheel);
          }
          add(.72*s,.85,-l/2,.34,.23,.07,0xb42b26);
          add(s*1.13,1.64,l*.35,.24,.33,.21,ink);
          if(bus)for(let j=-3;j<=3;j++)add(s,1.76,j,.14,1.23,.12,brass);
        }

      this.group.add(model);
      this.crowd.push({model,start:i*93.31,x,z,speed,span});
    }
  }

  private residents:{actor:NpcAgent;activity:string;wait:number}[]=[];
  private populateResidents(){
    const names='Lena Kai Otis Nia Hugo Asha Mae Noel Mila Ben Iris Kian Leo Tess Avery Arun Gia Quinn Finn Nova Nico Mei June Luis Nora Jae Milo Eli Bea Eva Tom Zoya Uma Max Mira Ezra'.split(' ');
    for(const [i,name] of names.entries()){
      const role=['Gardener','Courier','Student','Painter','Carpenter','Baker','Reader','Musician'][i%8];
      const actor=new NpcAgent({id:'resident-'+i,name,role,homeX:0,homeZ:0,wanderRadius:0,
        accessory:(['glasses','cap','sun_hat','bandana'] as const)[Math.floor(i/3)%4],
        skinIndex:i%4,hatColor:coats[(i+3)%7],hairColor:[ink,oak,brass,0x803426,0xada89a][i%5],
        shirtColor:coats[i%7],hasApron:role==='Baker',lines:['Hello!']},this.mats,i+131);
      actor.root.scale.set(.88+(i%5)*.056,role==='Student'?.81:.91+(i%4)*.043,.97);
      this.group.add(actor.root);this.residents.push({actor,activity:'',wait:0});
    }
  }

  greet(x:number,z:number){
    if(!this.group.visible)return;
    const r=this.residents.find(({actor:a})=>a.root.visible&&Math.hypot(a.x-x,a.z-z)<2.75);
    if(!r)return;
    r.wait=3;
    return r.actor.name+' · '+r.actor.role+' — '+r.activity;
  }

  private streetLife(dt:number,x:number,z:number,life:number,minutes:number){
    if(!life)return this.residents.forEach(r=>r.actor.root.visible=false);
    if(!this.residents.length)this.populateResidents();
    for(const [i,r] of this.residents.entries()){
      const a=r.actor;
      if(i>=(life===1?25:36)){a.root.visible=false;continue}
      const point=dailyRoute(i,minutes);
      r.wait=Math.max(0,r.wait-dt);
      if(r.wait>0){a.streetPose(dt,a.x,a.z,Math.atan2(x-a.x,z-a.z),false);continue}
      r.activity=point.activity;
      a.root.visible=point.awake&&Math.hypot(point.x-x,point.z-z)<65;
      if(a.root.visible)a.streetPose(dt,point.x,point.z,point.yaw,point.walking);
    }
  }

  update(dt:number,x:number,z:number,night:number,life:number,minutes=720){
    this.mobile.length=0;
    this.group.visible=Math.abs(x)<340&&Math.abs(z-450)<340;
    if(!this.group.visible)return;
    this.time+=dt;
    this.dusk.value=T.MathUtils.smoothstep(night,.05,.85);
    this.quay(this.time);
    this.motion.update(dt,x,z,life,night,this.animalAudio,minutes);
    this.spray.visible=Math.hypot(x+30,z-423)<55;
    if(this.spray.visible){
      for(let i=0;i<this.spray.count;i++){
        const a=Math.floor(i/12)*Math.PI/4;
        const t=(i%12/12+this.time*1.2)%1;
        const r=1.82+t*1.35;
        this.drop.position.set(Math.cos(a)*r,2.43+.68*t-2.42*t*t,Math.sin(a)*r);
        this.drop.scale.set(.064,.086+.111*t,.064);
        this.drop.updateMatrix();
        this.spray.setMatrixAt(i,this.drop.matrix);
      }
      this.spray.instanceMatrix.needsUpdate=true;
    }
    this.streetLife(dt,x,z,life,minutes);
    for(const {actor:a} of this.residents)if(a.root.visible)
      this.mobile.push({kind:'circle',id:'city-resident-'+a.root.id,x:a.x,z:a.z,radius:.34});
    for(let i=0;i<this.crowd.length;i++){
      const t=this.crowd[i],ob=t.model;
      ob.visible=life>0&&(life>1||i%2===0)&&(night<.75||i===2);
      if(!ob.visible)continue;
        // Each zebra crossing includes a yielding interval before the stop line.
        const bend=2*Math.PI,half=t.span+bend;
        const phase=t.start%(half*2),dir=phase<half?1:-1;
        const progress=phase%half;
        const turn=Math.max(0,progress-t.span)/2;
        const lane=t.x-2+dir*2*Math.cos(turn);
        const at=t.z+(dir>0?Math.min(t.span,progress):Math.max(0,t.span-progress))+dir*2*Math.sin(turn);
        let wait=false;
        for(const a of avenues){
          const distance=(a-at)*dir;
          if(distance>8&&distance<12&&(this.time+a)%8<3)wait=true;
        }
        if(this.residents.some(({actor:a})=>a.root.visible && Math.abs(a.x-lane)<1.65 &&
          (a.z-at)*dir>0 && (a.z-at)*dir<7))wait=true;
        if(!wait&&!(Math.abs(lane-x)<2.6&&(z-at)*dir>0&&(z-at)*dir<9))t.start+=dt*t.speed;
        ob.position.set(lane,.05,at);ob.rotation.y=(dir<0?Math.PI:0)-turn;
        const length=ob.userData.length;
        // Overlapping sections follow the hull through the U-turns.
        for(let j=0;j<length;j++){
          const offset=j-(length-1)/2;
          this.mobile.push({kind:'circle',id:'city-traffic-'+i+'-'+j,
            x:lane+offset*Math.sin(ob.rotation.y),z:at+offset*Math.cos(ob.rotation.y),radius:1.18});
        }

    }
  }
}

const destinations=[...gardens,
  {x:-30,z:432,street:450,face:1},
  {x:84,z:567,street:560,face:-1},
  {x:8,z:323,street:330,face:1},
  {x:90,z:458,street:450,face:-1},
  {x:90,z:502,street:510,face:1},
  {x:30,z:458,street:450,face:-1},
  {x:-30,z:458,street:450,face:-1},
];
const shoppingRoutes=destinations.map(d=>CITY_BUILDINGS.filter(b=>b.street===d.street&&b.face===d.face));
const errands=['Tending the flowers.','Out for a stroll.','Meeting friends in the garden.','Looking for seedlings.',
 'Taking a reading break.','Cooling down after training.','Picking up groceries.','Meeting friends at the fountain.',
 'Watching for fish.','Waiting for the ranch express.','Checking on the puppies.','Feeding the herd.',
 'Heading to training.','Returning my library books.'];
// Each person has a local shopping street, staggered hours and a midday green.
// Evaluate the clock directly so crossing a map boundary never resets a routine.
export function dailyRoute(i:number,minutes:number){
  const green=destinations[i%destinations.length],face=green.face;
  const street=green.street;
  const lane=street-face*(5.12+(i%3)*.15);
  const shops=shoppingRoutes[i%destinations.length];
  const shop=shops[i%shops.length];
  const work=shop?.x??green.x-15;
  const start=340+(i*31)%156,clock=(minutes%1440)-start;
  const home=work>0?111-i%4:-111+i%4;
  const other=shops[(i+1)%shops.length]?.x??home;
  const stroll=green.x+(Math.floor(i/destinations.length)-1)*.24;
  const route:[number,number,number,string][]=[
    [0,home,lane,'Off to start my day.'],[155,work,lane,'I’m heading to '+(shop?.name??'the square')+'.'],
    [225,work,lane,'I’m picking up a few things.'],[340,stroll,lane,'Time for a walk.'],
    [355,stroll,green.z,errands[i%errands.length]],[432,stroll,green.z,errands[i%errands.length]],
    [450,stroll,lane,'Back to town for me.'],[600,other,lane,'One more errand before dinner.'],
    [676,other,lane,'Just enjoying the afternoon.'],[852,home,lane,'I’m heading home.']
  ];
  let k=1;
  while(k<route.length-1&&clock>route[k][0])k++;
  const [t,ax,az]=route[k-1],[end,bx,bz,activity]=route[k];
  const f=Math.max(0,Math.min(1,(clock-t)/(end-t)));
  return {x:ax+(bx-ax)*f,z:az+(bz-az)*f,walking:ax!==bx||az!==bz,
    yaw:Math.atan2(bx-ax,bz-az),activity,awake:clock>=0&&clock<=852};
}
