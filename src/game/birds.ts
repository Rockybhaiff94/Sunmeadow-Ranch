import * as T from 'three';
import type { FarmPlotData, FarmFieldManager } from './farmField';
import type { BuiltSite } from './construction';
import type { AudioEngine } from './audio';
import { getTerrainHeight } from './terrain';

export type Species='Sparrow'|'Crow'|'Pigeon';
const traits={
  Sparrow:{scale:.15,beats:8,alert:2.9,loss:3},
  Crow:{scale:.29,beats:3.8,alert:5,loss:9},
  Pigeon:{scale:.22,beats:5.6,alert:3.4,loss:4}
};
type Point={x:number,z:number};
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);
export function exposed(plot:FarmPlotData,sites:readonly BuiltSite[]){
  return !!plot.cropId && (plot.state==='seeded'||plot.state==='growing') &&
    distance(plot,{x:-11.4,z:4.5})>4.5 &&
    !sites.some(s=>s.buildId==='scarecrow'&&s.status==='complete'&&distance(plot,s)<=7);
}
export function peck(plot:FarmPlotData,species:Species){
  const lost=Math.min(plot.stageProgressMinutes,traits[species].loss);
  plot.stageProgressMinutes-=lost;
  return lost;
}

// BirdStudies/pack.py emits six indexed sections in Blender local space.
export function birdModel(data:ArrayBuffer){
  const view=new DataView(data);
  let offset=0;
  const root=new T.Group(),color=new T.Color();
  const mat=new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.88});
  for(const name of ['body','fold','leftFoot','rightFoot','leftWing','rightWing']){
    const count=view.getUint32(offset,true),length=view.getUint32(offset+4,true);
    offset+=8;
    const xyz=new Float32Array(count*3),rgb=new Float32Array(count*3);
    for(let i=0;i<count;i++,offset+=10){
      xyz[i*3]=view.getInt16(offset,true)/10000;
      xyz[i*3+1]=view.getInt16(offset+4,true)/10000;
      xyz[i*3+2]=-view.getInt16(offset+2,true)/10000;
      color.setRGB(view.getUint8(offset+6)/255,view.getUint8(offset+7)/255,view.getUint8(offset+8)/255,T.SRGBColorSpace).toArray(rgb,i*3);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(xyz,3));
    geo.setAttribute('color',new T.BufferAttribute(rgb,3));
    geo.setIndex(new T.BufferAttribute(new Uint16Array(data,offset,length),1));
    offset+=length*2;
    geo.computeVertexNormals();
    const part=new T.Mesh(geo,mat);part.name=name;part.castShadow=true;
    const side=name.startsWith('left')?1:-1;
    if(name.endsWith('Wing'))part.position.set(-.23,1.22,.35*side);
    if(name.endsWith('Foot'))part.position.set(.01,.6,.195*side);
    root.add(part);
  }
  return root;
}

export function flockSize(species:Species,random=Math.random()){
  if(species==='Crow')return random<.8?1:random<.97?2:3;
  const single=species==='Pigeon' ? .32 : .42;
  return random<single?1:Math.min(10,2+Math.floor((random-single)/(1-single)*(species==='Pigeon'?9:6)));
}

type Activity='roost'|'forage'|'drink'|'watch'|'rest'|'dust'|'grain'|'perch';
// Ranch-clock windows are gameplay approximations, not fixed biological times.
export function routine(species:Species,minutes:number,visit:number):Activity{
  const hour=minutes/60;
  if(hour<5.75 || hour>=19.75)return 'roost';
  const midday=hour>=10.5 && hour<15.5;
  const choices:Record<Species,Activity[]>=midday?{
    Sparrow:['dust','drink','forage','rest'],Pigeon:['drink','rest','forage','rest'],Crow:['watch','forage','rest','drink']
  }:{
    Sparrow:['forage','forage','drink','dust'],Pigeon:['forage','drink','forage','rest'],Crow:['watch','forage','forage','watch']
  };
  return choices[species][visit%4];
}


type Spot=Point & {y:number};
type Grain=Point & {time:number};
type Habitat={
  player:Point; minutes:number; quiet:boolean; fields:FarmFieldManager;
  sites:BuiltSite[]; dogs:Point[]; rocks:Spot[];
  blocked:(x:number,z:number)=>boolean;
  audio:AudioEngine; notify:(message:string)=>void;
};
type Visit={spot:Spot; activity:Activity; crop?:FarmPlotData; grain?:Grain};
const rand=(a:number,b:number)=>a+Math.random()*(b-a);
const pick=<T,>(list:T[])=>list[Math.floor(Math.random()*list.length)];
const ground=(x:number,z:number)=>({x,z,y:getTerrainHeight(x,z)});

class Bird {
  phase:'away'|'waiting'|'landing'|'feeding'|'escaping'='away';
  activity:Activity='roost';
  plan?:Visit;
  clock=0;
  visit=0;
  private wariness=rand(.83,1.23);
  private preferredHour=rand(-35,35);
  private cadence=rand(.88,1.12);
  private hunger=Math.random();
  private thirst=Math.random();
  private alarm=0;
  private alerted=false;
  private nextDecision=0;
  private from=new T.Vector3();
  private to=new T.Vector3();
  private duration=0;
  private bend=0;
  private stay=0;
  private yaw=0;
  private begin=0;
  private lastStop?:Point;
  constructor(public model:T.Group,public species:Species){
    model.name=species;model.visible=false;model.scale.setScalar(traits[species].scale);
  }
  choose(minutes:number):Activity{
    if(this.thirst>.86 && this.visit%3===1)return 'drink';
    if(this.hunger>.88 && this.visit%2===0)return 'forage';
    return routine(this.species,T.MathUtils.clamp(minutes+this.preferredHour,345,1184),this.visit);
  }
  schedule(plan:Visit,bearing:number,lag:number){
    this.plan=plan;this.phase='waiting';this.begin=lag;this.clock=0;this.visit++;
    this.alarm=0;this.alerted=false;
    this.model.rotation.x=0;
    this.model.rotation.z=0;
    const {x,z}=plan.spot;
    const range=rand(13,24);
    this.model.position.set(x+range*Math.cos(bearing),rand(9,13),z+range*Math.sin(bearing));
  }
  private flight(phase:'landing'|'escaping',spot:Spot){
    this.phase=phase;this.clock=0;
    this.from.copy(this.model.position);this.to.set(spot.x,spot.y,spot.z);
    this.duration=Math.max(2,this.from.distanceTo(this.to)/(this.species==='Pigeon'?8:6)/this.cadence);
    this.bend=(Math.random()<.5?-1:1)*rand(.09,.33);
  }
  private leave(threat?:Point){
    const p=this.model.position;
    const a=threat?Math.atan2(p.z-threat.z,p.x-threat.x)+rand(-.56,.56):rand(0,Math.PI*2);
    this.flight('escaping',{x:p.x+21*Math.cos(a),y:rand(12,16),z:p.z+21*Math.sin(a)});
    this.alarm=threat?1.3:0;
  }
  update(dt:number,h:Habitat,others:Bird[],call:(species:Species,d:number,id:string)=>void){
    this.clock+=dt;this.alarm=Math.max(0,this.alarm-dt);
    this.hunger=Math.min(1,this.hunger+dt/500);this.thirst=Math.min(1,this.thirst+dt/610);
    const plan=this.plan;
    if(!plan || this.phase==='away')return;
    const {player,quiet,sites,fields,dogs}=h;
    const {crop,grain,spot}=plan;
    const model=this.model,p=model.position;
    if(this.phase==='waiting'){
      if(quiet || (grain && grain.time<=0)){this.phase='away';this.plan=undefined;return}
      if(this.clock<this.begin || (grain && distance(grain,player)<3))return;
      if(grain && grain.time<6){this.phase='away';this.plan=undefined;return}
      this.activity=plan.activity;
      model.visible=true;this.flight('landing',spot);
      this.stay=crop?10:rand(9,19);
    }
    const near=Math.hypot(distance(p,player),p.y-getTerrainHeight(player.x,player.z));
    if(this.phase!=='escaping'){
      const dog=dogs.find(d=>p.y<2.5 && distance(d,p)<5.5*this.wariness);
      const startled=grain?this.phase==='feeding'&&distance(player,grain)<2.3:near<traits[this.species].alert*this.wariness;
      const changed=crop && (distance(crop,spot)>1 || !fields.plots.some(v=>v.data===crop)||!exposed(crop,sites));
      if(quiet || changed || grain && grain.time<=0)this.leave();
      else if(dog || startled){this.leave(dog??player);call(this.species,near,this.model.uuid);}
      else if(this.phase==='feeding'){
        for(const other of others){
          if(other===this || !other.model.visible)continue;
          const q=other.model.position,d=p.distanceTo(q);
          if(other.alarm>0 && !this.alerted && d<6){
            this.alerted=true;
            if(other.species===this.species || this.wariness>1.02){this.leave(q);break}
            this.activity='watch';this.nextDecision=this.clock+2;
          }
          if(other.species==='Crow' && this.species!=='Crow' && d<3.5 && other.phase!=='escaping'){
            if(this.species==='Sparrow' || d<1.45){this.leave(q);break}
            this.activity='watch';
          }
        }
      }
    }
    if(this.phase==='landing'||this.phase==='escaping'){
      const up=this.phase==='escaping',t=Math.min(1,this.clock/this.duration);
      const dx=this.to.x-this.from.x,dz=this.to.z-this.from.z;
      const curve=4*t*(1-t)*this.bend,turn=4*(1-2*t)*this.bend;
      model.rotation.y=Math.atan2(dz+dx*turn,-dx+dz*turn);
      p.lerpVectors(this.from,this.to,t);p.x-=dz*curve;p.z+=dx*curve;
      p.y+=Math.sin(t*Math.PI)*(up?2:1.3);
      if(t>=1){
        this.clock=0;
        if(up){model.visible=false;this.phase='away';this.activity='roost';this.plan=undefined;return}
        this.phase='feeding';this.lastStop=spot;
        this.yaw=grain||crop?Math.atan2((grain??crop!).z-p.z,p.x-(grain??crop!).x):rand(0,6.28);
        if(plan.activity==='drink')this.yaw=Math.atan2(7.4-p.z,p.x-16.5);
        this.nextDecision=rand(1,3);call(this.species,near,this.model.uuid);
        if(crop)h.notify(this.species+' in the crops! Walk close to scare it away.');
      }
    }else{
      p.copy(this.to);
      if(this.clock>=this.nextDecision){
        this.nextDecision=this.clock+rand(1.1,3.7);
        this.activity=Math.random()<.29*this.wariness?'watch':plan.activity;
        if(this.activity==='watch')this.yaw+=rand(-1,1);
        else if(plan.activity==='drink')this.yaw=Math.atan2(7.4-p.z,p.x-16.5);
        if(Math.random()<.27)call(this.species,near,this.model.uuid);
      }
      model.rotation.y=this.yaw;
      if(this.activity==='watch')model.rotation.y+=.45*Math.sin(this.clock*1.7);
      if(this.activity==='drink')this.thirst=0;
      if(this.activity==='forage'||this.activity==='grain'){
        this.hunger=0;
        const stride=this.species==='Sparrow'?Math.floor(this.clock*2.1)*.56:this.clock*.7;
        p.x+=.18*Math.sin(stride);p.z+=.18*Math.cos(stride);
      }
      if(this.clock>this.stay){
        if(crop && exposed(crop,sites) && peck(crop,this.species)>0)h.notify(this.species+' pecked the crop. Growth slowed a little.');
        this.leave();
      }
    }
    this.pose(model,this.clock*this.cadence,this.phase!=='feeding');
  }
  recent(spot:Point){return !!this.lastStop&&distance(spot,this.lastStop)<1}
  private pose(model:T.Group,t:number,air:boolean){
    const species=this.species;
    const beat=Math.sin(t*traits[species].beats*2*Math.PI);
    const [,fold,lf,rf,lw,rw]=model.children;
    fold.visible=!air;lw.visible=rw.visible=air;
    const glide=species==='Crow' && Math.sin(t*4) < -.48;
    lw.rotation.x=glide?-.13:-(.18+.76*beat);rw.rotation.x=-lw.rotation.x;
    const stride=this.activity!=="forage" || species==='Sparrow'?0:Math.sin(t*9)*.2;
    lf.rotation.z=air?1.3:stride;rf.rotation.z=air?1.3:-stride;
    model.rotation.order='YXZ';
    const watch=species==='Crow' && Math.sin(t*2)>.3;
    model.rotation.z=air?(this.phase==='escaping'?-.32:.12):watch?-.12:
      Math.max(0,Math.sin(t*4))**6*.53+(species==='Pigeon'?.09*Math.sin(t*9):0);
    if(!air){
      if(this.activity==='rest'||this.activity==='watch'||this.activity==='perch')model.rotation.z=-.07+.05*Math.sin(t*2);
      if(this.activity==='drink')model.rotation.z=.36+.35*Math.sin(t*2.7);
      if(this.activity!=='dust')model.rotation.x=0;
      if(this.activity==='dust')model.rotation.x=.32*Math.sin(t*17);
    }else model.rotation.x=0;
    if(air)model.position.y+=.025*(1+beat);
    else if(species==='Sparrow' && this.activity==='forage')model.position.y+=.09*Math.max(0,Math.sin(t*6))**4;
  }
}

export class RanchBirds{
  group=new T.Group();
  visitors:Bird[]=[];
  private abort=new AbortController();
  private nextVisit=rand(55,100);
  private lastCrow=-Infinity;
  private elapsed=0;
  private voice=new Map<string,number>();
  grain?:Grain;
  private seeds=new T.InstancedMesh(new T.IcosahedronGeometry(.043,0),new T.MeshStandardMaterial({color:0xf7bd41}),32);
  private available(species:Species){
    const pool=this.visitors.filter(v=>v.species===species);
    return pool.find(v=>v.phase==='away') ?? (pool.length?this.add(pool[0].model.clone(),species):undefined);
  }
  private add(model:T.Group,species:Species){
    const bird=new Bird(model,species);
    this.group.add(model);this.visitors.push(bird);return bird;
  }
  private arrange(species:Species,count:number,center:Spot,activity:Activity,h?:Habitat,crop?:FarmPlotData,grain?:Grain){
    const bearing=rand(0,Math.PI*2);
    let placed=0;
    const space=10-this.visitors.filter(v=>v.phase!=='away').length;
    for(let i=0;i<Math.min(count,space);i++){
      const bird=this.available(species);
      if(!bird)break;
      const a=i*2.4+bearing,r=i===0?(crop || grain ? .46 : 0):.65+.28*Math.sqrt(i);
      let spot=ground(center.x+Math.cos(a)*r,center.z+Math.sin(a)*r);
      const preference=bird.choose(h?.minutes??600);
      let task=i===0?activity:grain?'grain':
        preference==='drink'||preference==='roost'?'watch':preference;
      if(h && (activity==='drink'||activity==='perch')){
        const rock=pick(h.rocks.filter(q=>distance(q,h.player)>5 && !bird.recent(q) &&
          !this.visitors.some(v=>v.plan && distance(v.plan.spot,q)<.6)));
        if(!rock)break;
        spot=rock;task=i===0?activity:'perch';
      }else if(h && !crop && (bird.recent(spot)||h.blocked(spot.x,spot.z)))continue;
      bird.schedule({spot,activity:task,crop:i===0?crop:undefined,grain},bearing+rand(-.18,.18),i*rand(.15,.46));
      placed++;
    }
    return placed;
  }
  scatter(x:number,z:number){
    if(this.grain || !this.visitors.length || this.visitors.filter(v=>v.phase!=='away').length>=10)return false;
    const grain={x,z,time:36};
    const species=pick(this.visitors.filter(v=>v.species!=='Crow').map(v=>v.species))??this.visitors[0].species;
    if(!this.arrange(species,flockSize(species),ground(x,z),'grain',undefined,undefined,grain))return false;
    this.grain=grain;this.nextVisit=Math.max(this.nextVisit,95);
    this.group.add(this.seeds);this.seeds.visible=true;
    for(let i=0;i<32;i++){
      const r=.2+Math.sqrt(i)*.2;
      this.seeds.setMatrixAt(i,new T.Matrix4().makeTranslation(x+r*Math.sin(i*2.4),getTerrainHeight(x,z)+.055,z+r*Math.cos(i*2.4)));
    }
    this.seeds.instanceMatrix.needsUpdate=true;this.seeds.computeBoundingSphere();
    return true;
  }
  private visit(h:Habitat){
    const city=Math.abs(h.player.z-450)<145 && Math.abs(h.player.x)<140;
    if(!city && Math.hypot(h.player.x,h.player.z)>48)return;
    const roll=Math.random();
    const species=city?'Pigeon':roll<.15 && this.elapsed-this.lastCrow>360?'Crow':roll<.58?'Sparrow':'Pigeon';
    const leader=this.available(species);
    if(!leader)return;
    let task=leader.choose(h.minutes);
    if(task==='roost')return;
    const nearPond=distance(h.player,{x:16.5,z:7.4})<26;
    if(nearPond && Math.random()<.28)task='perch';
    if(!nearPond && task==='drink')task='rest';
    const crop=task==='forage'?pick(h.fields.plots.map(p=>p.data).filter(d=>exposed(d,h.sites)
      && distance(d,h.player)<29 && distance(d,h.player)>7 && !leader.recent(d))):undefined;
    const perch=task==='drink'||task==='perch';
    let stop=crop?ground(crop.x,crop.z):perch?pick(h.rocks):undefined;
    for(let j=0;!stop && j<24;j++){
      const a=rand(0,2*Math.PI),r=rand(7,20);
      const q=ground(h.player.x+r*Math.cos(a),h.player.z+r*Math.sin(a));
      if(h.blocked(q.x,q.z)||leader.recent(q)||(!city && Math.hypot(q.x,q.z)>42) ||
        distance(q,{x:16.5,z:7.4})<6 || (q.x>16 && Math.abs(q.z-7.4)<4) ||
        h.fields.plots.some(v=>distance(v.data,q)<2)||h.sites.some(v=>distance(v,q)<3))continue;
      stop=q;
    }
    if(!stop)return;
    if(!this.arrange(species,flockSize(species),stop,task,h,crop))return;
    if(species==='Crow')this.lastCrow=this.elapsed;
    // Occasional shared feeding sites allow cross-species encounters.
    if(!city && !perch && Math.random()<.17)this.arrange(species==='Sparrow'?'Pigeon':'Sparrow',1,ground(stop.x+2.4,stop.z),'watch',h);
  }
  update(dt:number,h:Habitat){
    this.elapsed+=dt;
    if(this.grain && (this.grain.time-=dt)<=0){this.seeds.visible=false;this.grain=undefined;}
    if(!h.quiet && (this.nextVisit-=dt)<=0){
      this.nextVisit=rand(115,195);
      if(!this.grain)this.visit(h);
    }
    const call=(species:Species,d:number,id:string)=>{
      if(h.quiet || d>=16)return;
      const due=this.voice.get(id);
      if(due===undefined || due<this.elapsed-16)this.voice.set(id,this.elapsed+rand(.2,4));
      else if(due<=this.elapsed){
        h.audio.birdCall(species,d,id);
        this.voice.set(id,this.elapsed+rand(7,16));
      }
    };
    for(const v of this.visitors)v.update(dt,h,this.visitors,call);
  }
  start(){
    (['Sparrow','Pigeon','Crow'] as const).forEach(async species=>{
      try{
        const response=await fetch('/assets/birds/'+species+'.bin',{signal:this.abort.signal});
        if(!response.ok)throw Error(response.statusText);
        const bytes=await response.arrayBuffer();
        if(!this.abort.signal.aborted)this.add(birdModel(bytes),species);
      }catch(error){if(!this.abort.signal.aborted)console.warn('Skipped bird',species,error)}
    });
  }
  dispose(){
    this.abort.abort();this.seeds.dispose();
    const resources=new Set<T.Material|T.BufferGeometry>([this.seeds.material as T.Material,this.seeds.geometry]);
    this.group.traverse(o=>{if(o instanceof T.Mesh){resources.add(o.geometry);resources.add(o.material)}});
    resources.forEach(r=>r.dispose());
    this.group.clear();this.visitors=[];
  }
}
