import * as T from 'three';
import {CONFIG} from './config';
import type { DigCellState } from './digTerrain';

type Ground = T.Mesh<T.PlaneGeometry>;
import {strata,layerAt} from './soilLayers';
const radius=1.22;
const layerColors=new Map(strata.map(layer=>[layer.name,new T.Color(layer.color)]));

// Ranch and frontier use the same 2 m triangles. Replace only touched quads
// with fine patches, keeping their boundary samples on the original edges.
export class SoilSurface {
  private tracks=new Map<Ground,Float32Array>();
  revision=0;
  track(mesh:Ground){
    this.tracks.set(mesh,new Float32Array(mesh.geometry.attributes.position.array));
  }
  private grounds = new Set<Ground>();
  private patches = new Map<string,{mesh:Ground,base:Ground,offset:number,indices:number[]}>();
  private dirty = new Set<string>();
  constructor(private cells:Map<string,DigCellState>,private spacing:number){}
  attach(base:Ground) {
    this.grounds.add(base);
    for(const c of this.cells.values()) this.mark(c.gx,c.gz);
  }
  detach(base:Ground){
    this.grounds.delete(base);
    for(const [key,p] of this.patches) if(p.base===base)this.restore(key);
  }
  mark(gx:number,gz:number){
    const s=this.spacing;
    for(let x=Math.floor((gx*s-radius)/2);x<=Math.floor(((gx+1)*s+radius)/2);x++)
      for(let z=Math.floor((gz*s-radius)/2);z<=Math.floor(((gz+1)*s+radius)/2);z++)
        this.dirty.add(x+','+z);
  }
  private restore(key:string){
    const p=this.patches.get(key);
    if(!p)return;
    p.base.geometry.index!.array.set(p.indices,p.offset);
    p.base.geometry.index!.needsUpdate=true;
    p.mesh.removeFromParent();
    p.mesh.geometry.dispose();
    this.patches.delete(key);
  }
  reset(){
    this.revision++;
    for(const [mesh,original] of this.tracks){
      mesh.geometry.attributes.position.array.set(original);
      mesh.geometry.attributes.position.needsUpdate=true;
    }
    this.dirty.clear();
    for(const key of this.patches.keys())this.restore(key);
  }
  private nearby(x:number,z:number,size:number){
    const out:DigCellState[]=[],s=this.spacing;
    for(let i=Math.floor((x-radius)/s);i<=Math.floor((x+size+radius)/s);i++)
      for(let j=Math.floor((z-radius)/s);j<=Math.floor((z+size+radius)/s);j++){
        const c=this.cells.get(i+','+j);
        if(c && Math.hypot(c.x-T.MathUtils.clamp(c.x,x,x+size),c.z-T.MathUtils.clamp(c.z,z,z+size))<radius) out.push(c);
      }
    return out;
  }
  private sample(x:number,z:number,marks:DigCellState[]){
    let drop=0,dirt=0;
    for(const m of marks){
      // Successively deeper cuts open a wider bank around a flat bottom.
      const extent=.62+Math.max(0,m.depth-2)*.06;
      const r=Math.hypot(x-m.x,z-m.z)/extent;
      drop=Math.max(drop,CONFIG.digging.depthStepMeters*m.depth*(1-T.MathUtils.smoothstep(r,.32,1)));
      dirt=Math.max(dirt,(1-m.regrowProgress)*(1-T.MathUtils.smoothstep(r,.78,1)));
    }
    return {drop,dirt};
  }
  depth(x:number,z:number){
    return this.cells.size?this.sample(x,z,this.nearby(x,z,0)).drop:0;
  }
  update(){
    if(!this.dirty.size)return;
    this.revision++;
    for(const key of this.dirty){
      const [x,z]=key.split(',').map(n=>Number(n)*2);
      this.restore(key);
      const marks=this.nearby(x,z,2);
      // Depress the packed road below the cut so it cannot bridge a furrow.
      for(const [road,original] of this.tracks){
        const {width,height}=road.geometry.parameters;
        const dx=road.position.x-x,dz=road.position.z-z;
        if(Math.abs(dx-1)>1+width/2 || Math.abs(dz-1)>1+height/2)continue;
        const pos=road.geometry.attributes.position;
        for(let k=0;k<pos.count;k++){
          const u=dx+pos.getX(k),v=dz+pos.getZ(k);
          if(u<0||v<0||u>=2||v>=2)continue;
          pos.setY(k,original[3*k+1]-1.6*this.sample(x+u,z+v,marks).drop);
        }
        pos.needsUpdate=true;
      }
      if(!marks.length)continue;
      for(const base of this.grounds){
        const {position,color}=base.geometry.attributes;
        const n=base.geometry.parameters.widthSegments;
        const i=(x-base.position.x)/2+n/2,j=(z-base.position.z)/2+n/2;
        if(i<0||j<0||i>=n||j>=n)continue;
        const offset=(i+n*j)*6,index=base.geometry.index!;
        const indices=Array.from(index.array.slice(offset,offset+6));
        const geo=new T.PlaneGeometry(2,2,16,16).rotateX(-Math.PI/2);
        const pos=geo.attributes.position,colors:number[]=[];
        const a=i+j*(n+1),b=a+n+1,c=b+1,d=a+1;
        for(let k=0;k<pos.count;k++){
          const u=(1+pos.getX(k))/2,v=(1+pos.getZ(k))/2;
          const interp=(attr:T.BufferAttribute|T.InterleavedBufferAttribute,q:number)=>{
            const at=(id:number)=>attr.getComponent(id,q);
            return u+v<=1 ? at(a)*(1-u-v)+at(b)*v+at(d)*u : at(c)*(u+v-1)+at(d)*(1-v)+at(b)*(1-u);
          };
          const {drop,dirt}=this.sample(x+2*u,z+2*v,marks);
          pos.setY(k,interp(position,1)-drop);
          geo.attributes.uv.setXY(k,(i+u)/n,1-(j+v)/n);
          const tint=new T.Color(interp(color,0),interp(color,1),interp(color,2));
          const exposed=layerAt(Math.ceil(drop/CONFIG.digging.depthStepMeters));
          const grain=Math.sin(57*(x+2*u)+73*(z+2*v))*.045;
          tint.lerp(layerColors.get(exposed.name)!,dirt).multiplyScalar(1+dirt*(grain-.18*drop));
          colors.push(tint.r,tint.g,tint.b);
        }
        geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
        geo.computeVertexNormals();
        const mesh=new T.Mesh(geo,base.material);
        mesh.position.set(x+1-base.position.x,0,z+1-base.position.z);
        mesh.receiveShadow=true;
        mesh.userData.ignoreCameraCollision=true;
        base.add(mesh);
        index.array.fill(0,offset,offset+6);
        index.needsUpdate=true;
        this.patches.set(key,{mesh,base,offset,indices});
        break;
      }
    }
    this.dirty.clear();
  }
}

