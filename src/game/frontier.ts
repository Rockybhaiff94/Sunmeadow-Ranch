import {climate,type Atmosphere} from './climate'
import {ranchWater} from './water';
import * as T from 'three'
import {biome,road,river,width,water,BRIDGES,POI,RANCH_STOP,type Travel} from './regions'
import {getTerrainHeight as ground} from './terrain'
import type {Collider} from './config'
import {City,CITY_STREETS,CITY_BUILDINGS,gardens} from './city'
import type {MaterialLibrary} from './materials'

const distantCrown=new T.IcosahedronGeometry(1,0)
const cube=new T.BoxGeometry(),rock=new T.DodecahedronGeometry(1),cone=new T.ConeGeometry(1,1,7),log=new T.CylinderGeometry(.83,1,1,7)
const crown=rock.clone(),needles=cone.clone(),treeTrunk=log.clone()
const paint=new T.MeshStandardMaterial({flatShading:true,roughness:1})
const floor=new T.MeshStandardMaterial({vertexColors:true,flatShading:true})
const color=new T.Color(),pineGrass=new T.Color(0x547748),cityGrass=new T.Color(0xb3c96a)
class Batch {
 parts=new Map<T.BufferGeometry,Array<[T.Matrix4,number]>>()
 pose=new T.Object3D()
 add(g:T.BufferGeometry,c:number,x:number,y:number,z:number,w:number,h:number,d=w,yaw=0,roll=0){
  const o=this.pose;o.position.set(x,y,z);o.rotation.set(0,yaw,roll);o.scale.set(w,h,d);o.updateMatrix()
  if(!this.parts.has(g))this.parts.set(g,[])
  this.parts.get(g)!.push([o.matrix.clone(),c])
 }
 flush(group:T.Group){
  for(const [g,items] of this.parts){
   const mesh=new T.InstancedMesh(g,paint,items.length)
   items.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,color.setHex(c))})
   mesh.receiveShadow=true;mesh.castShadow=items.length<480;group.add(mesh)
   if(g===blossom || g===tuft) mesh.userData.groundPlant=true
  }
 }
}
const wood=0x945f3e,stone=0x928679,green=0x749e44
function tree(b:Batch,x:number,z:number,s:number,id:string,r:number){
 const y=ground(x,z)
 b.add(treeTrunk,wood,x,y+s*1.5,z,.26*s,3.3*s)
 if(id==='pine'||id==='snow'||r<.23){
  for(let j=0;j<3;j++)b.add(needles,id==='snow'&&j?0xeaf3f4:0x315e49+j*0x071203,x,y+(2.5+j*1.26)*s,z,(1.9-j*.38)*s,3.3*s)
 }else{
  b.add(crown,r>.82?0xbe702f:0x608f41,x,y+3.9*s,z,2.1*s,2.28*s)
  b.add(crown,r>.82?0xe79a43:0x90b64f,x+s,y+3.65*s,z+.35*s,1.52*s,1.7*s)
 }
}
function sign(g:T.Group,x:number,z:number,title:string){
 if(typeof document==='undefined')return
 const c=document.createElement('canvas');c.width=512;c.height=112
 const ctx=c.getContext('2d')!;ctx.fillStyle='#603e28';ctx.fillRect(0,0,512,112);ctx.fillStyle='#ffedbf';ctx.fillRect(7,7,498,98)
 ctx.fillStyle='#503725';ctx.font='bold 47px Georgia';ctx.textAlign='center';ctx.fillText(title,256,71,475)
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace
 for(const dir of [0,Math.PI]){
 const m=new T.Mesh(new T.PlaneGeometry(3.7,.82),new T.MeshBasicMaterial({map:tex}))
 m.rotation.y=dir;m.position.set(x,ground(x,z)+2,z+.02*Math.cos(dir));g.add(m)
 }
}
function landmark(b:Batch,x:number,z:number,id:string){
 const y=ground(x,z)
 const add=(g:T.BufferGeometry,c:number,a:number,h:number,v:number,w:number,l:number,d=w)=>b.add(g,c,x+a,y+h,z+v,w,l,d)
 switch(id){
 case 'forest':tree(b,x,z,2.7,id,.56);break
 case 'mountains':case 'pine':
 add(cube,wood,0,1.6,0,5,3.2,4);add(cone,0x814231,0,4,0,4.3,2.4);add(cube,0x362923,0,1,-2.05,2,2,.16)
 for(const a of [-2,2])add(cube,0xdaa56a,a,1.6,-2.15,.28,3.3,.26)
 break
 case 'snow':add(log,0x6cc6bf,0,.3,0,4,.48);for(let j=0;j<15;j++)add(rock,stone,4*cos(j),.24,4*sin(j),.88,.6);break
 case 'marsh':for(let j=-16;j<=16;j++)add(cube,wood,0,.33,j*.62,3,.23,.58);break
 case 'meadow':for(let j=-1;j<=1;j++){add(cube,0xefaf43,j*2,.65,0,1,1.3);add(cone,wood,j*2,1.58,0,1,.65)}break
 case 'coast':for(let j=0;j<6;j++)add(log,j%2?0xf9eacb:0xc34936,0,1.5+j*3,0,3-j*.22,3)
 add(log,0xffcc63,0,19,0,2,2);add(cone,wood,0,21,0,2.9,2)
 for(let j=0;j<27;j++)add(cube,wood,10,.32,j*1.4,5,.25,1.37)
 break
 case 'river':add(rock,stone,0,2,0,6,4);add(cube,0x84d9ee,0,2.2,5,5,4.5,2);add(cube,0x72b9cb,0,.19,10,5,.3,11);break
 default:add(rock,0xa55537,0,4,0,3,7,2)
 }
}
const {sin,cos}=Math
// One instance per fan of leaves. Independent seed keeps terrain and saves stable.
const tuft=new T.BufferGeometry()
const blades:number[]=[]
for(let n=0;n<7;n++){
 const angle=n*2.4,dx=cos(angle),dz=sin(angle),h=.57+.4*cos(n*4)**2
 const a=[.14*dx-.09*dz,0,.14*dz+.09*dx], b=[.14*dx+.09*dz,0,.14*dz-.09*dx]
 const tip=[dx*(1.15-h),h,dz*(1.15-h)]
 blades.push(...a,...b,...tip,...b,...a,...tip)
}
tuft.setAttribute('position',new T.Float32BufferAttribute(blades,3))
tuft.computeVertexNormals()

function lawn(x:number,z:number){
 if(Math.abs(x)>148 || z<305 || z>565)return false
 if(CITY_STREETS.some(r=>Math.abs(x-r.x)<r.w/2+3.4 && Math.abs(z-r.z)<r.d/2+3.4))return false
 if(Math.abs(x+30)<22.5 && (Math.abs(z-423)<11.4 || Math.abs(z-362)<6.5))return false
 if(Math.abs(z-419)<8||(Math.abs(z-480)<7 || Math.abs(z-535)<6))return false
 if(Math.abs(z-320)<3 || Math.abs(z-360)<2 || Math.abs(z-526)<10 && Math.abs(x-30)<23)return false
 if(Math.abs(x-90)<23 && z>458 && z<501)return false
 if(Math.abs(x+85)<17 && Math.abs(z-542)<9)return false
 if(gardens.some(g=>Math.abs(x-g.x)<1.4 && Math.abs(z-g.z)<6))return false
 return !CITY_BUILDINGS.some(b=>{
  const dx=Math.abs(x-b.x),front=(z-b.z)*b.face
  return (dx<b.width/2+.32 && front> -b.depth/2-.4 && front<b.depth/2+.45) ||
    (front>0 && front<8 && dx<(b.depth>10?6:1.52))
 })
}
function cityMeadow(b:Batch,x0:number,z0:number){
 let seed=173+(x0+192)*73+z0*193
 const random=()=>((seed=seed*16807%2147483647)/2147483647)
 const greens=[0x557e35,0x769d40,0x91b848,0xaaba54]
 for(let n=0;n<300;n++){
  const cx=x0+random()*64,cz=z0+random()*64
  if(!lawn(cx,cz))continue
  const flowering=random()<.16
  for(let j=0;j<7;j++){
   const x=cx+(random()-.5)*3,z=cz+(random()-.5)*3
   if(!lawn(x,z))continue
   const h=.14+random()*.24
   b.add(tuft,greens[Math.floor(random()*4)],x,0,z,.4,h,.4,random()*6.28)
   if(flowering && j<4)b.add(blossom,n%3===0?0xffc742:n%3===1?0xffeed2:0xcb99de,x,h*.85,z,.074,.046)
   else if(random()<.046)b.add(rock,n%2?0xb3a78b:0x948e78,x,.022,z,.14,.074,.094,random()*6)
  }
 }
}
function chunk(i:number,j:number,terrain:T.Material=floor){
 const g=new T.Group(),b=new Batch(),cols:Collider[]=[]
 const x0=i*64,z0=j*64
 let seed=((i+151)*731+(j+153)*1831)
 const rnd=()=>((seed=seed*16807%2147483647)/2147483647)
 const block=(x:number,z:number,radius:number)=>cols.push({id:'grove-'+i+'-'+j+'-'+cols.length,kind:'circle',x,z,radius})
 if(i< -2||i>=2||j< -2||j>=2){
  const geo=new T.PlaneGeometry(64,64,32,32);geo.rotateX(-Math.PI/2)
  const p=geo.attributes.position,colors=[]
  for(let k=0;k<p.count;k++){
   const x=x0+32+p.getX(k),z=z0+32+p.getZ(k),y=ground(x,z)
   p.setY(k,y)
   // Match the 256-unit home terrain texture, including at streamed tile seams.
   geo.attributes.uv.setXY(k,.5+x/256,.5-z/256)
   const id=biome(x,z).id
   const tint=({forest:0x87b15a,city:0x9bbb6d,meadow:0xa5c85b,river:0x81ad64,coast:0xecd292,snow:0xeaf6ff,pine:0x547748,canyon:0xe3a060,marsh:0x789a62,mountains:y>13?0xececeb:0xa19a7c} as Record<string,number>)[id]||0x87ad59
   color.setHex(Math.abs(z-river(x))<width(x)+4?0xd7ba7d:tint).multiplyScalar(.96+.054*sin(.3*x)*cos(.13*z))
   if((id==='forest'||id==='pine') && Math.abs(z-180)<14){
    color.setHex(0x87b15a).lerp(pineGrass,T.MathUtils.smoothstep(z,166,194))
   }
   if(id==='forest'||id==='pine'){
    color.multiplyScalar(.93+.075*sin(.55*x+.23*z)+.05*cos(.31*x-.82*z))
   }
   if(id==='city'){
    const patch=.5+.24*sin(.39*x+.18*z)+.16*cos(.71*z-.21*x)+.1*sin(1.37*x+z)
    color.setHex(0x779d50).lerp(cityGrass,patch)
   }
   colors.push(color.r,color.g,color.b)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,terrain);mesh.position.set(x0+32,0,z0+32);mesh.receiveShadow=true;mesh.userData.tile=true;g.add(mesh)
 }
 // Leave tracks through the dense outer belt at the four compass points.
 if(Math.hypot(x0+32,z0+32)<175)for(let k=0;k<256;k++){
  const angle=k*Math.PI/128,x=121*sin(angle),z=121*cos(angle)
  if(x<x0||x>=x0+64||z<z0||z>=z0+64||Math.min(Math.abs(x),Math.abs(z))<10)continue
  // Stable silhouettes without consuming the terrain random sequence.
  const s=1+.14*sin(k), y=ground(x,z), pine=k%7===0, amber=k%13===3
  tree(b,x,z,s,'forest',pine?.12:amber?.9:.5)
  const yaw=k*2.39996
  for(let j=0;j<3;j++){
   const a=yaw+j*2.094
   b.add(log,0x785035,x+.31*s*cos(a),y+.19*s,z-.31*s*sin(a),.115*s,.69*s,.14*s,a,1.04)
  }
  if(!pine){
   b.add(log,0x835337,x-.49*s,y+2.11*s,z,.14*s,1.59*s,.13*s,0,.74)
   b.add(crown,amber?0xd78734:0x78a246,x-1.18*s,y+3.13*s,z-.36*s,1.23*s,1.25*s)
   b.add(crown,amber?0xf3b451:0xa1c35c,x-.32*s,y+5.38*s,z+.52*s,1.09*s,1.05*s)
  }
  block(x,z,1.24)
 }
 for(let n=0;n<200;n++){
  const x=x0+rnd()*64,z=z0+rnd()*64,y=ground(x,z),r=rnd(),id=biome(x,z).id
  if(Math.hypot(x,z)<119||id==='city'||(z>85&&z<310&&Math.abs(x-road(z))<10)||POI.some(q=>Math.hypot(q.x-x,q.z-z)<10))continue
  const bank=Math.abs(z-river(x))-width(x)
  if(water(x,z)){
   if(bank> -7&&r<.32)b.add(log,0x6d9c54,x,-.36,z,.55,.05)
   continue
  }
  if(bank<8||id==='marsh'){
   b.add(log,0x84a547,x,y+.62,z,.063,1.3);b.add(log,wood,x,y+1.32,z,.091,.27)
  }else if(id==='canyon'){
   if(r<.12){b.add(log,0x669552,x,y+1,z,.31,2.4);b.add(cube,0x669552,x+.37,y+1,z,.7,.33,.3);b.add(log,green,x+.7,y+1.3,z,.18,.9)}
   else if(r>.95){b.add(rock,0xb95f42,x,y+1,z,2,4);block(x,z,1.7)}
  }else if(id==='coast'||id==='mountains'||r<.054){
   const s=id==='mountains'&&r>.85?2+r*2:.12+r*.36
   b.add(rock,id==='coast'?0xf9ebd0:stone,x,y,z,s,s*.86)
   if(s>1)block(x,z,s*.8)
  }else if(r>(id==='meadow'?.98:id==='pine'?.48:.73)&&Math.abs(x-180)>3&&Math.abs(z-360)>3&&Math.abs(z-1100)>3){
   tree(b,x,z,.68+rnd()*.64,id,rnd());block(x,z,.38)
  }else if(id!=='snow'){
   const height=.28+.22*r
   b.add(tuft,r<.35?0x719c3e:0x537e37,x,y-.035,z,.58,height,.58,x+z)
   if(r<.4)b.add(blossom,id==='forest'?0xc5643b:r<.22?0xffdc52:0xffede4,x,y+height*.83,z,.094,.065)
  }
 }
 if(x0<150&&x0+64> -150&&z0<565&&z0+64>305)cityMeadow(b,x0,z0)
 b.flush(g);return {g,cols}
}
const blossom=rock.clone()
export class Frontier {
 readonly groundFinish:MaterialLibrary["grassBase"]
 groundPlants:T.InstancedMesh[]=[]
 group=new T.Group()
 city:City
 tiles=new Map<number,ReturnType<typeof chunk>>()
 colliders:Collider[]=[]
 pin=new T.Group()
 leaves:T.Points<T.BufferGeometry,T.PointsMaterial>
 snow:T.Points<T.BufferGeometry,T.PointsMaterial>
 private tide={value:0};
 water:T.Mesh
 last=''
 readonly foliage=paint.clone()
 constructor(mats:MaterialLibrary,private soil?:import('./soilSurface').SoilSurface){
  this.groundFinish=mats.grassBase
  mats.disposables.push(this.foliage)
  this.city=new City(mats);this.group.add(this.city.group,this.pin)
  const b=new Batch()
  const board=(x:number,z:number,text:string)=>{sign(this.group,x,z,text);b.add(cube,wood,x,ground(x,z)+1,z,.17,2,.17)}
  for(let z=98;z<300;z+=4){
   const x=road(z+2),a=Math.atan2(road(z+4)-road(z),4)
   b.add(cube,z<150?0xc69a60:z<230?0xa69a89:0x646368,x,.022,z+2,8,.04,4.45,a)
   if(z>230)b.add(cube,0xfff6da,x,.055,z+2,.18,.02,2,a)
   if((z-98)%100===0){board(x+6,z,'Bellwater  ·  '+(450-z)+' m');b.add(cube,0xb29e80,x-6,.012,z,5,.03,13)}
   if((z-98)%12===0&&Math.abs(z-720)>36){
    b.add(cube,wood,x+6,.61,z,.22,1.3,.22)
    b.add(cube,wood,x+6,.84,z,5,.14,.12)
   }
  }
  for(const m of BRIDGES){
   const l=width(m.x)*2+18
   if(m.x===-192){
    for(let j=-l/2;j<=l/2;j+=1.5)for(let k=-3;k<=3;k+=2)b.add(rock,stone,m.x+k,-.34,m.z+j,1.23,.48,1.1)
    board(m.x+6,m.z-l/2-3,m.name);continue
   }
   b.add(cube,m.x===0?stone:wood,m.x,.01,m.z,m.x===0?10:8,.12,l)
   for(const s of [-1,1])for(let j=0;j<l;j+=4)b.add(cube,wood,m.x+s*(m.x===0?5:4),.52,m.z-l/2+j,.29,1.1,.29)
   board(m.x+6,m.z-l/2-3,m.name)
  }
  for(let x=-768;x<768;x+=1.6){
   if(BRIDGES.some(p=>Math.abs(p.x-x)<7))continue
   for(const side of [-1,1]){
    const z=river(x)+side*(width(x)-2.5-sin(x*.8))
    b.add(log,0xc4ebe3,x,-.414,z,1.15,.046,.39)
    if(sin(x*1.2)>.86)b.add(rock,0x998e7c,x,-.28,z+side,1,.8,.8)
   }
  }
  for(const p of POI){
   if(p.kind==='Fishing'){board(p.x,p.z,p.name);continue}
   if(p.kind==='Landmark'){landmark(b,p.x,p.z,biome(p.x,p.z).id);board(p.x-4,p.z-4,p.name)}
   else for(let i=0;i<6;i++)b.add(rock,i%2?green:0xd69a57,p.x+sin(i),ground(p.x,p.z)+.3,p.z+cos(i),.54,.49)
  }
  board(RANCH_STOP.x,RANCH_STOP.z,'Bellwater Express')
  b.flush(this.group)
  // Only render water over its actual basins. A map-wide sheet flooded dry excavations.
  const riverbed=new T.PlaneGeometry(2100,2,525,1);
  const pos=riverbed.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i);
    pos.setY(i,-river(x)+pos.getY(i)*(width(x)+3));
  }
  const waterMat=ranchWater(this.tide,'river');
  const coastMat=ranchWater(this.tide,'coast'),lakeMat=ranchWater(this.tide,'lake');
  mats.disposables.push(waterMat,coastMat,lakeMat);
  this.water=new T.Mesh(riverbed,waterMat);
  this.water.rotation.x=-Math.PI/2;
  this.water.position.y=-.43;
  const ocean=new T.Mesh(new T.PlaneGeometry(2100,444),coastMat);
  ocean.position.y=-2078;
  const lake=new T.Mesh(new T.CircleGeometry(35,48),lakeMat);
  lake.position.set(134,-786,0);
  this.water.add(ocean,lake);
  this.group.add(this.water);
  // Shared buffers for illustrated snow and windblown leaves.
  const art=climate.art
  const makeField=(leaf:boolean,count:number)=>{
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(Array.from({length:count*3},()=>Math.random()*32-16),3))
    const mat=new T.PointsMaterial({size:leaf?art.leafSize:art.flakeSize,color:leaf?art.leafColor:art.snow,transparent:true,depthWrite:false})
    mat.customProgramCacheKey=()=>leaf?'paintedLeaf':'snowStar'
    mat.onBeforeCompile=shader=>{
      const shape=leaf?
        'vec2 p=gl_PointCoord-.5; p.y+=.35*p.x; if(abs(p.y)>.26*(1.-4.*p.x*p.x))discard; if(abs(p.y)<.035)diffuseColor.rgb*=.62;':
        'vec2 p=abs(gl_PointCoord-.5); if(min(p.x,p.y)>.09 && (abs(p.x-p.y)>.08 || max(p.x,p.y)>.32))discard;'
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+shape)
    }
    const field=new T.Points(geo,mat)
    field.visible=false;field.frustumCulled=false
    this.group.add(field);mats.disposables.push(mat)
    return field
  }
  this.snow=makeField(false,typeof window!=='undefined'&&window.innerWidth<720?art.phoneFlakes:art.flakes)
  this.leaves=makeField(true,art.leafCount)
  const tip=new T.Mesh(cone,new T.MeshBasicMaterial({color:0xffbe28}));tip.scale.set(.52,1,.52);tip.rotation.z=Math.PI;this.pin.add(tip)
 }
 update(dt:number,x:number,z:number,night:number,state:Travel,minutes=720,air?:Atmosphere){
  const i=Math.floor(x/64),j=Math.floor(z/64),n=Math.ceil(state.range/64)
  const key=[i,j,n].join(':')
  if(key!==this.last){
   this.last=key;this.colliders.length=0
   const keep=new Set<number>()
   for(let a=i-n;a<=i+n;a++)for(let d=j-n;d<=j+n;d++){
    const k=a*1000+d;keep.add(k)
    let tile=this.tiles.get(k)
    if(!tile){tile=chunk(a,d,this.groundFinish);this.group.add(tile.g);this.tiles.set(k,tile)
     for(const mesh of tile.g.children){
       if(mesh.userData.tile)this.soil?.attach(mesh as T.Mesh<T.PlaneGeometry>)
       if(mesh instanceof T.InstancedMesh&&[crown,needles,treeTrunk,tuft,blossom].includes(mesh.geometry))mesh.material=this.foliage
     }
    }
    const far=Math.hypot(a-i,d-j)>2.5
    for(const mesh of tile.g.children)if(mesh instanceof T.InstancedMesh && (mesh.geometry===rock||mesh.geometry===distantCrown)){
     mesh.geometry=far?distantCrown:rock
    }
    if(Math.abs(a-i)<=1&&Math.abs(d-j)<=1)this.colliders.push(...tile.cols)
   }
   for(const [k,t] of this.tiles)if(!keep.has(k)){
    for(const mesh of t.g.children)if(mesh.userData.tile)this.soil?.detach(mesh as T.Mesh<T.PlaneGeometry>)
    this.group.remove(t.g);t.g.traverse(o=>{if(o instanceof T.InstancedMesh)o.dispose();else if(o instanceof T.Mesh)o.geometry.dispose()});this.tiles.delete(k)
   }
   this.groundPlants=[]
   for(const tile of this.tiles.values())for(const mesh of tile.g.children)
    if(mesh instanceof T.InstancedMesh && mesh.userData.groundPlant)this.groundPlants.push(mesh)
   if(Math.abs(z-450)<260)this.colliders.push(...this.city.colliders)
  }
  this.city.update(dt,x,z,night,state.life,minutes)
  const localSnow=biome(x,z).id==='snow'
  for(const field of [this.snow,this.leaves]){
    const leaf=field===this.leaves
    const amount=leaf?(air?.leaves??0):localSnow?1:(air?.snow??0)
    field.visible=amount>.01
    if(!field.visible)continue
    field.material.opacity=amount*.92
    field.material.color.setHex(leaf?climate.art.leafColor:climate.art.snow).multiplyScalar(1-night*.63)
    field.position.set(x,ground(x,z),z)
    const pos=field.geometry.attributes.position
    for(let k=0;k<pos.count;k++){
      const phase=(air?.time??0)*2+k
      const speed=leaf?8:3
      const px=pos.getX(k)+dt*((air?.x??0)*speed+Math.sin(phase))
      const pz=pos.getZ(k)+dt*((air?.z??0)*speed+.55*Math.cos(phase))
      const py=pos.getY(k)-dt*(leaf?.8:climate.art.fallSpeed)*(.72+(k%9)*.065)
      pos.setXYZ(k,px-32*Math.floor((px+16)/32),py<0?(leaf?4:14)*(.6+Math.random()*.4):py,pz-32*Math.floor((pz+16)/32))
    }
    pos.needsUpdate=true
  }
  this.tide.value+=dt;this.water.position.y=-.43+.024*sin(this.tide.value*1.8)
  const p=state.waypoint;this.pin.visible=!!p
  if(p)this.pin.position.set(p.x,ground(p.x,p.z)+2.5+.3*sin(performance.now()*.004),p.z)
 }
}
