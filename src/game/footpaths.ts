import * as THREE from 'three';
import { biome, road, water } from './regions';
import { PathGrid } from './pathGrid';
import { getTerrainHeight } from './terrain';
import type { MaterialLibrary } from './materials';
import type { FarmFieldManager } from './farmField';
import type { BuiltSite } from './construction';

const pitch = 0.8, capacity = 8192;
const cell = (x:number,z:number) => Math.round(x/pitch)*10000 + Math.round(z/pitch);
type Visit = {x:number;z:number;passes:number;last:number};
type Walker = {x:number;z:number;recent:number[]};

// Moving into a cell counts once. The recent-cell window filters idle jitter and small turns.
const recovery=1200, fadeStart=900;
function wear(v:Visit,now:number) {
  const age=now-v.last;
  if(v.passes<100 || age>=recovery) return 0;
  const level=1+Math.floor((v.passes-100)/25);
  return Math.ceil(level*Math.min(1,(recovery-age)/(recovery-fadeStart)));
}
export class Footpaths {
  readonly paths=new PathGrid();
  private now=0;
  private sweep=0;
  private roadKey='';
  private walkers = new WeakMap<object,Walker>();
  private readonly visits = new Map<number,Visit>();
  private readonly hidden = new Set<number>();
  private readonly originals = new WeakMap<THREE.InstancedMesh,Float32Array>();
  private dirty = true;
  private cooldown = 0;
  readonly mesh: THREE.InstancedMesh;

  constructor(mats:MaterialLibrary,private readonly pond:{x:number;z:number}) {
    this.mesh = new THREE.InstancedMesh(mats.geo.circle(1,10),mats.getFlatMaterial(0xffffff,1),capacity);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.name = 'Worn footpaths';
    this.mesh.userData.ignoreCameraCollision = true;
  }

  walk(actor:object,x:number,z:number) {
    const k = cell(x,z);
    const last = this.walkers.get(actor);
    if (!last || Math.hypot(x-last.x,z-last.z)>4) {
      this.walkers.set(actor,{x,z,recent:[k]});
      return;
    }
    if (Math.hypot(x-last.x,z-last.z)<0.32) return;
    last.x=x; last.z=z;
    if (last.recent.includes(k)) return;
    last.recent.push(k);
    if (last.recent.length>4) last.recent.shift();
    if (water(x,z) || biome(x,z).id==='city' || (z>94 && z<305 && Math.abs(x-road(z))<6)) return;
    const v = this.visits.get(k);
    if (v) {
      const before=wear(v,this.now);
      v.passes=Math.min(200,v.passes+1);
      v.last=this.now;
      this.visits.delete(k);
      this.visits.set(k,v);
      if(before!==wear(v,this.now)) this.dirty=true;
      return;
    }
    if (this.visits.size>=capacity) {
      const oldest = this.visits.keys().next().value!;
      this.visits.delete(oldest);
      this.dirty=true;
    }
    this.visits.set(k,{x:Math.round(x/pitch)*pitch,z:Math.round(z/pitch)*pitch,passes:1,last:this.now});
  }

  serialize() { return Array.from(this.visits.values(), v=>[v.x,v.z,v.passes,this.now-v.last]); }

  load(saved:number[][] = []) {
    this.walkers = new WeakMap();
    this.visits.clear();
    for (const row of saved.slice(-capacity)) {
      if (!Array.isArray(row) || (row.length!==3 && row.length!==4) || !row.every(Number.isFinite)) continue;
      const [x,z,passes,age=0] = row;
      if (Number.isInteger(passes) && passes>=1 && passes<=200 && age>=0 && age<recovery) this.visits.set(cell(x,z),{x,z,passes,last:this.now-age});
    }
    this.invalidate();
  }
  invalidate() { this.dirty=true; this.cooldown=0; }

  private mask(mesh:THREE.InstancedMesh) {
    const transforms = mesh.instanceMatrix.array;
    let original = this.originals.get(mesh);
    if (!original) {
      original = new Float32Array(transforms);
      this.originals.set(mesh,original);
    }
    let changed = false;
    for (let i=0;i<original.length;i+=16) {
      const y = this.hidden.has(cell(original[i+12],original[i+14])) ? -300 : original[i+13];
      if (transforms[i+13]!==y) {transforms[i+13]=y; changed=true;}
    }
    if (changed) mesh.instanceMatrix.needsUpdate=true;
  }

  private soilRevision=-1;
  update(dt:number,fields:FarmFieldManager,sites:readonly BuiltSite[],plants:THREE.InstancedMesh[],soil?:import('./digTerrain').ChunkedDigTerrain) {
    if(soil && this.soilRevision!==soil.surface.revision){
      this.soilRevision=soil.surface.revision;
      this.dirty=true;
    }
    this.now+=dt;
    if(this.now>=this.sweep) {
      this.sweep=this.now+1;
      for(const [k,v] of this.visits) {
        if(this.now-v.last>=recovery) this.visits.delete(k);
        if(v.passes>=100 && this.now-v.last>=fadeStart) this.dirty=true;
      }
    }
    const key=sites.filter(s=>s.def.isRoad && s.status==='complete').map(s=>[s.instanceId,s.x,s.z,s.rotationY,s.def.size.width,s.def.size.depth].join(',')).join('|');
    if(key!==this.roadKey){this.roadKey=key;this.invalidate();}
    this.cooldown-=dt;
    if (!this.dirty || this.cooldown>0) return;
    this.dirty=false;
    this.cooldown=0.75;
    this.hidden.clear();
    const cover = (x:number,z:number,w:number,d:number) => {
      for(let i=Math.round((x-w)/pitch);i<=Math.round((x+w)/pitch);i++)
        for(let j=Math.round((z-d)/pitch);j<=Math.round((z+d)/pitch);j++) this.hidden.add(i*10000+j);
    };
    if(soil)for(const c of soil.marks())cover(c.x,c.z,.46,.46);
    for (const {data:p} of fields.plots) cover(p.x,p.z,1.06,1.06);
    for (const s of sites) if (s.def.isRoad) {
      const c=Math.abs(Math.cos(s.rotationY)), t=Math.abs(Math.sin(s.rotationY));
      const {width,depth}=s.def.size;
      cover(s.x,s.z,(width*c+depth*t)/2,(depth*c+width*t)/2);
    }
    const pose=new THREE.Object3D(), color=new THREE.Color();
    let count=0;
    this.paths.reset(sites);
    for(const [k,v] of this.visits) {
      const {x,z}=v;
      const passes=wear(v,this.now)+1;
      if (passes<2 || this.hidden.has(k) || Math.hypot(x-this.pond.x,z-this.pond.z)<4) continue;
      this.paths.addTrail(x,z);
      const r=0.38+0.061*passes;
      const slopeX=(getTerrainHeight(x+r,z)-getTerrainHeight(x-r,z))/(2*r);
      const slopeZ=(getTerrainHeight(x,z+r)-getTerrainHeight(x,z-r))/(2*r);
      pose.position.set(x,getTerrainHeight(x,z)+0.022+passes*0.002+0.002*Math.sin(k),z);
      pose.scale.set(r,r*0.91,1);
      pose.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),new THREE.Vector3(-slopeX,1,-slopeZ).normalize());
      pose.rotateZ(k%7);
      pose.updateMatrix();
      this.mesh.setMatrixAt(count,pose.matrix);
      this.mesh.setColorAt(count++,color.setHex([0,0,0x93a556,0xa69d57,0xb79858,0xb28a52,0xa77b4b][passes]));
    }
    this.mesh.count=count;
    this.mesh.instanceMatrix.needsUpdate=true;
    if(this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate=true;
    for(const [k,v] of this.visits) if(wear(v,this.now)>=2) this.hidden.add(k);
    for(const plant of plants) this.mask(plant);
    for(const p of fields.tallGrassPatches) p.mesh.visible=!p.cut && !this.hidden.has(cell(p.x,p.z));
  }
}
