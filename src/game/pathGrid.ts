import type { BuiltSite } from './construction';
import { RANCH_GATE_Z } from './terrain';

type Point={x:number;z:number};
const step=.4, stride=20000;
const key=(x:number,z:number)=>Math.round(x/step)*stride+Math.round(z/step);
const offsets=[1,-1,stride,-stride];

// A four-connected grid keeps corners on the path. Routes are cached per walker.
export class PathGrid {
  private nodes=new Map<number,Point>();
  private routes=new WeakMap<object,{goal:number;steps:Point[]}>();

  private patch(x:number,z:number,w:number,d:number,angle=0,round=false){
    const c=Math.cos(angle),s=Math.sin(angle);
    const a=Math.abs(w*c)+Math.abs(d*s), b=Math.abs(w*s)+Math.abs(d*c);
    for(let i=Math.ceil((x-a)/step);i<=Math.floor((x+a)/step);i++)
      for(let j=Math.ceil((z-b)/step);j<=Math.floor((z+b)/step);j++){
        const dx=i*step-x,dz=j*step-z;
        const u=(dx*c-dz*s)/w,v=(dx*s+dz*c)/d;
        if(round ? u*u+v*v<=1 : Math.max(Math.abs(u),Math.abs(v))<=1)
          this.nodes.set(i*stride+j,{x:i*step,z:j*step});
      }
  }

  reset(sites:readonly BuiltSite[]){
    this.nodes.clear();
    this.routes=new WeakMap();
    // Match the packed earth, driveway and porch steps in RanchWorld.
    this.patch(0,2.2,4.55,4.55,0,true);
    this.patch(0,(1.5+RANCH_GATE_Z)/2,2,(RANCH_GATE_Z-1.5)/2);
    this.patch(0,RANCH_GATE_Z-4.2,5,5,0,true);
    this.patch(5.4,1.8,5.2,1);
    this.patch(-5.8,-2,5,1);
    this.patch(0,-2,.38,1.4);
    for(const site of sites) if(site.def.isRoad && site.status==='complete')
      this.patch(site.x,site.z,site.def.size.width/2,site.def.size.depth/2,site.rotationY,site.buildId==='stone_circle');
  }

  addTrail(x:number,z:number){this.patch(x,z,.48,.48,0,true);}
  contains(x:number,z:number){return this.nodes.has(key(x,z));}

  nearest(x:number,z:number){
    let best:Point|undefined,dist=Infinity;
    for(const p of this.nodes.values()){
      const d=(p.x-x)**2+(p.z-z)**2;
      if(d<dist){best=p;dist=d;}
    }
    return best;
  }

  next(actor:object,x:number,z:number,tx:number,tz:number){
    const start=key(x,z),goal=key(tx,tz);
    if(!this.nodes.has(start)) return null;
    let route=this.routes.get(actor);
    if(!route || route.goal!==goal){
      const queue=[start],prev=new Map([[start,start]]);
      let end=start,dist=Infinity;
      for(let i=0;i<queue.length;i++){
        const id=queue[i],p=this.nodes.get(id)!;
        const d=(p.x-tx)**2+(p.z-tz)**2;
        if(d<dist){end=id;dist=d;}
        if(id===goal)break;
        for(const offset of offsets){
          const n=id+offset;
          if(!prev.has(n)&&this.nodes.has(n)){prev.set(n,id);queue.push(n);}
        }
      }
      const steps:Point[]=[];
      for(let at=end;at!==start;at=prev.get(at)!)steps.push(this.nodes.get(at)!);
      route={goal,steps};
      this.routes.set(actor,route);
    }
    while(route.steps.length){
      const p=route.steps.at(-1)!;
      if(Math.hypot(x-p.x,z-p.z)>.07)return p;
      route.steps.pop();
    }
    return null;
  }
}
