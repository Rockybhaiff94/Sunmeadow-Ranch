import { CITY_BUILDINGS, CITY_STOP } from './city';
import { RANCH_STOP } from './regions';
import type { PathGrid } from './pathGrid';
import { getTerrainHeight } from './terrain';
import type { Object3D } from 'three';

const homes: Record<string,string> = {
  clara:'cottage', barnaby:'villa', pip:'bungalow', plant:'apartments', water:'apartments', harvest:'apartments'
};

// The express connects the two stops. Walk the last leg along High Street
// and the pavement outside the assigned Rosebank address.
export class Commute {
  private route:{x:number;z:number}[]=[];
  private inCity=false;
  private returning=false;
  private phase=0;
  private timeout=0;
  reset(){this.inCity=this.returning=false;this.route=[];this.timeout=0}
  update(id:string,night:boolean,dt:number,root:Object3D,left:Object3D,right:Object3D,paths?:PathGrid){
    const p=root.position;
    if(!night && !this.inCity){this.timeout=0;return false}
    if(!this.inCity){
      this.timeout+=dt;
      const stop=paths?.next(this,p.x,p.z,RANCH_STOP.x,RANCH_STOP.z);
      if(stop && this.timeout<45){
        this.walk(stop,dt,root,left,right);
        return true;
      }
      this.inCity=true;
      p.set(CITY_STOP.x,0,CITY_STOP.z);
      this.plan(id,false);
    }
    if(this.returning===night){
      this.route.reverse();
      this.plan(id,!night);
    }
    root.visible=true;
    const next=this.route[0];
    if(next){
      if(this.walk(next,dt,root,left,right))this.route.shift();
    }else if(night){
      root.visible=false;
    }else{
      const arrival=paths?.nearest(RANCH_STOP.x,RANCH_STOP.z)??RANCH_STOP;
      p.set(arrival.x,getTerrainHeight(arrival.x,arrival.z),arrival.z);
      this.reset();
    }
    return true;
  }
  private plan(id:string,back:boolean){
    const home=CITY_BUILDINGS.find(b=>b.id===(homes[id]??'apartments'))!;
    const street=home.street;
    const path=[CITY_STOP,{x:0,z:CITY_STOP.z},{x:0,z:street},{x:home.doorX,z:street},{x:home.doorX,z:home.doorZ}];
    this.route=back?path.reverse():path;
    this.returning=back;
  }
  private walk(to:{x:number;z:number},dt:number,root:Object3D,left:Object3D,right:Object3D){
    const p=root.position,dx=to.x-p.x,dz=to.z-p.z,d=Math.hypot(dx,dz);
    if(d<.01)return true;
    const step=Math.min(d,dt*3.8);
    p.x+=dx*step/d;p.z+=dz*step/d;
    p.y=getTerrainHeight(p.x,p.z);
    root.rotation.y=Math.atan2(dx,dz);
    this.phase+=step*3;
    left.rotation.x=Math.sin(this.phase)*.4;right.rotation.x=-left.rotation.x;
    return d<=step;
  }
}
