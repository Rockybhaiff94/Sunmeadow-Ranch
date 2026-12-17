import {NpcAgent} from './npc';
import * as T from 'three';
import type { MaterialLibrary } from './materials';
import type { Collider } from './config';

type Service = 'fuel' | 'dealer' | 'animals' | 'supply';
export interface CityBuilding {
  id: string; name: string; type: string; district: string; icon: string;
  x: number; z: number; doorX: number; doorZ: number; face: number;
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
// Each row is addressed from its pavement. Doors always face the road.
function row(district:string, street:number, face:number, start:number, entries:string[]) {
  entries.forEach((entry,i) => {
    const [id,name,icon]=entry.split('|');
    const x=start+15*i, z=street-face*15;
    const big = district==='Foundry End' || district==='Motor Row';
    const width=big?12:8+(CITY_BUILDINGS.length%4), depth=big?11:8;
    const hours=['police','fire_station','clinic','fuel_station'].includes(id)?'24 hours':
      district==='Rosebank'?'08:00–18:00':district==='Market Street'?'07:00–20:00':'08:00–17:00';
    CITY_BUILDINGS.push({id,name,icon,district,type:id,x,z,face,width,depth,
      doorX:x,doorZ:z+face*(depth/2+0.9),hours,service:services[id],movedToCity:!!services[id],interiorId:id});
  });
}
row('Motor Row',330,-1,-45,['tyres|Wheelwright Tyres|◎','garage|Hearth Garage|⚙','vehicle_dealer|Bell Motors|◆']);
row('Motor Row',330,-1,15,['fuel_station|Swift Fuel|◈','tractor_dealer|Field Machinery|⚙']);
row('Willow Pens',390,1,15,['pet_shop|Paws & Whiskers|♥','animal_market|Livestock Mart|♞','vet|Willow Vets|✚']);
row('Willow Pens',390,1,75,['feed_store|Millbrook Feed|♧']);
row('Market Street',390,1,-105,['supermarket|Fresh Basket|✿','grocer|Green Grocer|♧','butcher|The Butcher|◆']);
row('Market Street',390,1,-45,['food_store|Pantry Foods|✿','bakery|Buttercup Bakery|❧','hardware|Build & Supply|⚒']);
row('Market Street',390,-1,-105,['farm_supply|Seed & Feed|♧','general_store|General Store|★','clothing|Sunday Threads|♢']);
row('Market Street',390,-1,15,['cafe|Honey Café|☕','restaurant|Riverside Table|♨','pizza|Oven Pizza|◕']);
row('Market Street',450,1,-105,['ice_cream|Sweet Scoops|♦','florist|Iris Florist|✿','bookshop|Chapter Books|▤']);
row('Town Centre',390,-1,-45,['town_hall|Town Hall|♜','bank|Clover Bank|$','post_office|Post Office|✉']);
row('Town Centre',450,1,-15,['clock_tower|Bell Tower|◷']);
row('Town Centre',450,1,15,['library|Public Library|▤','clinic|Oak Clinic|✚','police|Constabulary|★']);
row('Town Centre',450,-1,15,['fire_station|Fire & Rescue|♨']);
row('Foundry End',330,-1,-105,['sawmill|Pine Sawmill|⚒','lumber_yard|Lumber Yard|♠','grain_mill|Grain Mill|♧']);
row('Foundry End',330,-1,75,['warehouse|Warehouse|▦','freight|Freight Depot|⬥','recycling|Recycling|♻']);
row('Rosebank',450,-1,-105,['cottage|12 Rosebank|✿','villa|14 Rosebank|✿','bungalow|16 Rosebank|✿']);
row('Rosebank',510,1,-105,['apartments|18 Rosebank|▦','school|Village School|✎','church|St Agnes|✝']);
row('Rosebank',510,1,-45,['community_hall|Community Hall|♣']);
row('Leisure',450,-1,-45,['cinema|Moon Cinema|★']);
row('Leisure',510,-1,75,['campsite|Pine Camp|▲']);
row('Leisure',510,-1,-105,['sports_field|Athletics Club|⚑']);
row('Leisure',450,-1,75,['playground|Willow Park|♣']);
row('Quayside',560,1,-45,['harbour|Boat House|⚓']);
row('Quayside',560,1,15,['station|Cart Station|♞']);

row('Market Street',450,1,75,['burger_shop|Briar Burgers|★']);

const ink=0x453837, oak=0x935936, cream=0xffefc9, brass=0xe9a746, teal=0x306461;
// Retain each original street address so other buildings and saved positions stay put.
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
    'Leisure':['cinema','campsite','sports_field','playground','community_hall']
  };
  return Object.keys(groups).find(group=>groups[group].includes(id))??'Public services';
}
export const greens=CITY_BUILDINGS.filter(b=>mergers[b.id]);
const gardens=[...greens,{x:-15,z:495,face:1},{x:45,z:525,face:-1},{x:45,z:545,face:1}];
const namesById:Record<string,string>={garage:'Hearth Garage & Tyres',vehicle_dealer:'Bell Motors & Tractors',
  supermarket:'Fresh Basket Market',restaurant:'Riverside Diner',bakery:'Bakery & Scoops',
  farm_supply:'Seed & Feed',sawmill:'Pine Mill & Timber',warehouse:'Freight Warehouse'};
for(const b of CITY_BUILDINGS)b.name=namesById[b.id]??b.name;
for(const b of greens)CITY_BUILDINGS.splice(CITY_BUILDINGS.indexOf(b),1);

const coats=[0xad4433,0x548aa3,0xd78145,0x558670,0x905576,0x526188,0xc76c6b];
const walls=[0xefd5a8,0xf4dcbb,0xdea37a,0xecd1bb,0xadc8b1,0xe1b894];
const roofs=[0x9e4934,0x4b6674,0x53796c,0xb56146];
type Traveller = { model:T.Group; start:number; x:number; z:number; speed:number; span:number };

// Bake primitive models into spatial batches. Each prefab is authored in local, door-forward coordinates.
class StreetKit {
  parent=new T.Group();
  private batch=new Map<string,{geo:T.BufferGeometry; mat:T.Material; transforms:T.Matrix4[]; tints:T.Color[]}>();
  private atlas:HTMLCanvasElement|null=null;
  private glyphs=new Map<string,number>();
  private vertices:number[]=[];
  private uv:number[]=[];
  private origin=new T.Vector3();
  private dir=1;
  private temp=new T.Object3D();
  private white:T.Material;
  constructor(readonly mats:MaterialLibrary,readonly cols:Collider[]) {
    this.white=mats.getFlatMaterial(0xffffff);
    if(typeof document!=='undefined'){
      this.atlas=document.createElement('canvas');
      this.atlas.width=2048; this.atlas.height=2048;
    }
  }
  at(x=0,z=0,dir=1){this.origin.set(x,0,z);this.dir=dir;}
  solid(x:number,z:number,w:number,d:number,id='street'){
    this.cols.push({kind:'box',id:'city-'+id+'-'+this.cols.length,x:this.origin.x+x*this.dir,z:this.origin.z+z*this.dir,halfW:w/2,halfD:d/2});
  }
  shape(geo:T.BufferGeometry,x:number,y:number,z:number,w:number,h:number,d:number,c:number|T.Material,rx=0,ry=0,rz=0){
    const ob=this.temp;
    ob.position.set(this.origin.x+x*this.dir,y,this.origin.z+z*this.dir);
    ob.scale.set(w,h,d);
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
  return {accent:coats[i%coats.length],roof:roofs[Math.floor(i/2)%4],wall:walls[i%walls.length]};
}

function building(k:StreetKit,b:CityBuilding,i:number) {
  const {id,width:w,depth:d}=b;
  const h=id==='apartments'?9.6:id==='town_hall'||id==='cinema'?7:i%3===0?5.8:4.5;
  const {accent,roof,wall}=facade(i),front=d/2;
  const glass=k.mats.windowGlow;
  k.at(b.x,b.z,b.face);
  k.solid(0,0,w,d,id);
  k.box(0,h/2,0,w,h,d,wall);
  k.box(0,.21,0,w+.14,.42,d+.12,0x987f6a);
  k.box(0,h-.15,0,w+.37,.32,d+.36,cream);
  if(i%3===1||id==='clock_tower'){
    k.box(0,h+.14,0,w+.6,.35,d+.6,roof);
    k.box(0,h+.47,0,w-.16,.38,d-.13,roof);
  }else{
    for(const s of [-1,1])k.box(s*w*.25,h+.72,0,w*.5+1,.34,d+.87,roof,0,0,-s*.33);
    k.box(0,h+.56,0,w*.72,1.15,d,roof);
    k.box(0,h+1.24,0,w*.34,.64,d,roof);
    k.box(-w*.29,h+1.27,-1,.9,2.1,.94,0xa35842);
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
  for(let j=-4;j<=4;j++)k.box(j*.55,2.86,front+.66,.55,.17,1.42,j%2?cream:accent,.24);
  k.box(0,3.64,front+.23,5.38,1.15,.36,oak);
  k.label(b.icon+' '+b.name,0,3.64,front+.43,5.21,1.03);
  if(['church','clock_tower','town_hall'].includes(id)){
    k.box(0,h+2,0,3.2,4,3.2,cream);
    k.shape(k.mats.geo.cone(1,1,4),0,h+5.8,0,3.12,4,3.12,roof,0,Math.PI/4);
    k.fruit(0,h+7.9,0,.32,brass);
    if(id==='clock_tower') {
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
    k.label('P A W S',-2.65,1.84,front+.4,1.89,.91);
    const cx=w*.3;
    k.round(cx,1.77,front+.36,.53,.08,brass,Math.PI/2);
    for(const s of [-1,1]){
      k.shape(k.mats.geo.cone(1,1,5),cx+s*.32,2.19,front+.37,.21,.52,.17,brass);
      k.fruit(cx+s*.22,1.83,front+.43,.073,ink);
    }
    k.fruit(cx,1.63,front+.43,.092,ink);
    for(const z of [-3,3]){k.box(6.1,.68,z,2.5,1.36,.12,oak);k.solid(6.1,z,2.5,.12);}
    k.box(7.3,.68,0,.12,1.36,6,oak);k.solid(7.3,0,.12,6);
  }
  if(id==='grain_mill'){
    k.round(2,h,-2,2,8,0xc8ba9e);k.shape(k.mats.geo.cone(1,1,10),2,h+5,-2,2.3,2,2.3,roof);
  }
  if(['lumber_yard','sawmill','tyres'].includes(id)){
    for(let j=0;j<4;j++)k.round(-3,.25+j*.46,front+1,.68,.44,id==='tyres'?ink:oak);
    k.solid(-3,front+1,1.4,1.4);
  }
  if(b.district==='Rosebank'){
    k.tree(5.94,front+1.37,.84);
    for(const s of [-1,1]){
      k.box(s*4,.53,front+3,5.5,1.06,.16,cream);k.solid(s*4,front+3,5.5,.17);
      for(let n=0;n<5;n++)k.fruit(s*(n+1.85),.52,front+2.3,.64,0x7c9f56);
    }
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
    k.sign(names[i],x+5.55,z-5.55,2.97);
    for(let j=-4;j<=4;j++)k.box(x+j*.95,.046,z+6,.55,.018,2.05,cream);
    if(i<4)for(let j=10;j<46;j+=5)k.box(x,.049,z+j,.15,.021,2.55,cream);
    k.round(x-5.65,1.92,z+5.65,.105,3.84,ink);
    k.box(x-5.65,3.93,z+5.65,.48,.84,.48,lamp);
    k.box(x-5.65,4.4,z+5.65,.7,.17,.7,teal);
    k.solid(x-5.65,z+5.65,.39,.39);
    if(x<120) {
      k.box(x+30,.016,z+6.02,48,.095,3.02,0xd9c3a0);
      k.box(x+30,.016,z-6.02,48,.095,3.02,0xd9c3a0);
      if(x!==0||i!==0) k.tree(x+8,z-6.5,.78);
      k.round(x+12,.53,z-6,.37,1,teal);k.solid(x+12,z-6,.8,.8);
      k.box(x+23,.52,z+6.8,2.45,.28,.85,oak);k.box(x+23,.83,z+7.16,2.45,.88,.18,oak);
      k.solid(x+23,z+6.8,2.5,.91);
    }
  }
  for(const x of routes)for(const s of [-1,1])k.box(x+s*6,.007,445,3,.09,221,0xd9c3a0);
  for(const s of [-1,1]){
    k.box(s*5,3.4,309,1.1,6.8,1.1,oak);k.solid(s*5,309,1.1,1.1);
    k.box(s*5,6.8,309,1.74,.46,1.74,brass);
  }
  k.box(0,6.2,309,10.52,1.94,.78,teal);
  k.label('B E L L W A T E R',0,6.2,308.58,9.77,1.78,true);
  k.label('Sunmeadow Ranch ↑',0,6.2,309.42,9.77,1.78);
  k.shape(k.mats.geo.cylinder(1,1,6,5),0,7.89,309,1.21,.38,1.21,brass,Math.PI/2);
  k.label('♜ ≋',0,7.86,308.76,1.58,1.26,true);
  k.solid(CITY_STOP.x,CITY_STOP.z,.18,.18);
  k.box(9,2.93,322,5,.27,2.5,teal);
  for(const x of [7,11]){k.box(x,1.5,322,.17,3,.17,oak);k.solid(x,322,.2,.2);}
  k.sign('P • Free parking',-53,364);
  k.box(-30,.013,360,41,.08,14,0x9d998d);
  for(let i=0;i<=10;i++)k.box(-50+i*4,.069,357,.14,.02,7,cream);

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
  for(const z of [420,482]){
    for(let n=0;n<9;n++)k.tree(72+n*4.52,z+Math.sin(n)*2,.88+n%3*.18);
  }
  k.round(98,.04,492,6,.12,k.mats.waterPond);k.solid(98,492,11,11);
  k.box(80,1.32,493,1.5,.18,5,brass,.47);k.solid(80,493,1.6,5);
  k.box(-83,.045,545,29,.1,10,0x8cb755);
  for(const s of [-1,1]){
    k.box(-83+s*13,1.18,545,.18,2.36,4,cream);k.solid(-83+s*13,545,.2,4);
    k.shape(k.mats.geo.cone(1,1,4),87+s*7,1.36,540,3.26,2.72,3.26,coats[s+2]);
    k.solid(87+s*7,540,4.2,4.2);
  }
  k.box(0,.04,580,294,.13,18,k.mats.waterPond);
  k.box(0,.1,580,10,.24,21,0xb4a48d);
  for(const s of [-1,1]){
    // Pier gaps stay walkable; the boat side and pier tips meet solid water.
    for(const [left,right] of [[5,21.5],[24.5,36.5],[39.5,51.5],[54.5,147]]){
      k.solid(s*(left+right)/2,580,right-left,18);
    }
    k.solid(s*29,584.5,49,9);
    k.box(s*4.9,.73,580,.34,1.24,19,0x867b6d);k.solid(s*4.9,580,.35,19);
    k.box(s*76,.12,569,142,.24,4,0xc8b291);
    for(let n=0;n<3;n++){
      const x=s*(23+n*15);
      k.box(x,.46,575,3,.43,10,oak);
      k.box(x+3,.62,577,2,.85,5,coats[n]);
      k.round(x+3,2.67,577,.081,4.1,oak);
      k.box(x+3,3.21,577,2.29,2.38,.11,cream);
    }
  }
}

export class City {
  readonly group=new T.Group();
  readonly colliders:Collider[]=[];
  private readonly crowd:Traveller[]=[];
  private time=0;

  constructor(private readonly mats:MaterialLibrary) {
    this.group.name='Bellwater';
    this.group.userData.ignoreCameraCollision=true;
    this.group.visible=false;
    // Colliders must already exist on the first frame after teleporting.
    const kit=new StreetKit(mats,this.colliders);
    CITY_BUILDINGS.forEach((b,i)=>building(kit,b,i));
    civic(kit);kit.finish();
    this.group.add(kit.parent);

    this.populate();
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
        model.name=bus?'Bellwater Bus':van?'Parcel van':'Town car';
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
    this.group.visible=Math.abs(x)<340&&Math.abs(z-450)<340;
    if(!this.group.visible)return;
    this.time+=dt;
    this.streetLife(dt,x,z,life,minutes);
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
          if(distance>5&&distance<9&&(this.time+a)%8<3)wait=true;
        }
        if(this.residents.some(({actor:a})=>a.root.visible && Math.abs(a.x-lane)<1.65 &&
          (a.z-at)*dir>0 && (a.z-at)*dir<7))wait=true;
        if(!wait&&!(Math.abs(lane-x)<2.3&&(z-at)*dir>0&&(z-at)*dir<7))t.start+=dt*t.speed;
        ob.position.set(lane,.05,at);ob.rotation.y=(dir<0?Math.PI:0)-turn;

    }
  }
}

// Each person has a local shopping street, staggered hours and a midday green.
// Evaluate the clock directly so crossing a map boundary never resets a routine.
export function dailyRoute(i:number,minutes:number){
  const green=gardens[i%gardens.length],face=green.face;
  const street=green.z+face*15;
  const lane=street-face*(5.03+(i%3)*.18);
  const shops=CITY_BUILDINGS.filter(b=>b.z===green.z&&b.face===face);
  const shop=shops[i%shops.length];
  const work=shop?.x??green.x+15;
  const start=340+(i*31)%156,clock=(minutes%1440)-start;
  const home=work>0?111-i%4:-111+i%4;
  const other=shops[(i+1)%shops.length]?.x??home;
  const stroll=green.x+(Math.floor(i/gardens.length)-1)*.63;
  const route:[number,number,number,string][]=[
    [0,home,lane,'Off to start my day.'],[155,work,lane,'I’m heading to '+(shop?.name??'the square')+'.'],
    [225,work,lane,'I’m picking up a few things.'],[340,stroll,lane,'Time for a walk.'],
    [355,stroll,green.z,'I’m taking a break in the garden.'],[432,stroll,green.z,'The flowers are lovely today.'],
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
