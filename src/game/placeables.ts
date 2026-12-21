import * as THREE from 'three';
import type { BuildCatalogItem } from './buildCatalog';
import type { Collider } from './config';
import type { InteractableManager } from './interactables';
import type { NightLightPool } from './nightLighting';
import { getTerrainHeight } from './terrain';

export type Pose = {instanceId:string; x:number; z:number; rotationY:number};
type Point = {x:number; z:number};

// Static models have frozen local matrices. Only the placement root needs to move.
export class Placeable implements Pose {
  readonly spec: BuildCatalogItem;
  readonly initial: Pose;
  readonly instanceId: string;
  readonly links: {point:Point; x:number; z:number; y?:number}[]=[];
  readonly lights: string[]=[];
  readonly interaction: string;
  readonly colliderId: string;
  get x(){return this.mesh.position.x}
  get z(){return this.mesh.position.z}
  get rotationY(){return this.mesh.rotation.y}
  get visible(){
    for(let o:THREE.Object3D|null=this.mesh;o;o=o.parent) if(!o.visible)return false;
    return true;
  }
  constructor(readonly key:string, name:string, readonly mesh:THREE.Group,
              width:number,depth:number,height:number, anchor?:Point) {
    this.instanceId='starter:'+key;
    this.colliderId='col-'+key;
    this.interaction=key==='starter-house'?'starter-cottage':'prop-'+key.replace(/^starter-/, '');
    this.initial=this.pose();
    if(anchor)this.link(anchor);
    this.spec={
      id:this.instanceId,worldCatalogId:key,name,description:name,category:'decoration',
      size:{width,depth,height},colliderType:'box',materials:[],buildTime:0,unlockLevel:0,
      unlockCondition:'',defaultUnlocked:false,refundPct:0,placementStyle:'single',
      rotateStepDeg:90,capacityLabel:name,xpReward:0,
      build:()=>{
        const copy=mesh.clone();
        copy.matrixAutoUpdate=true;
        return copy;
      }
    };
  }
  pose():Pose {return {instanceId:this.instanceId,x:this.x,z:this.z,rotationY:this.rotationY}}
  link(point:Point & {y?:number}){
    this.links.push({point,x:point.x-this.x,z:point.z-this.z,y:point.y});
    return this;
  }
  apply(p:Pose,colliders:Collider[],interactions:InteractableManager,lights:NightLightPool){
    const {x,z,rotationY}=p;
    if(![x,z,rotationY].every(Number.isFinite))return;
    const delta=rotationY-this.initial.rotationY,c=Math.cos(delta),s=Math.sin(delta);
    const y=getTerrainHeight(x,z);
    const lift=y-this.mesh.position.y;
    for(const id of this.lights)lights.moveEmitter(id,this.x,this.z,x,z,lift,rotationY-this.rotationY);
    this.mesh.position.set(x,y,z);
    this.mesh.rotation.y=rotationY;
    this.mesh.updateMatrix();
    this.mesh.updateWorldMatrix(true,true);
    for(const link of this.links){
      link.point.x=x+c*link.x+s*link.z;
      link.point.z=z-s*link.x+c*link.z;
      if(link.y!==undefined)Object.assign(link.point,{y:link.y+y-getTerrainHeight(this.initial.x,this.initial.z)});
    }
    const col=colliders.find(v=>v.id===this.colliderId);
    if(col){
      col.x=x;col.z=z;
      if('legacyX' in col){col.legacyX=x;if(!this.visible)col.x=10000}
      if(col.kind==='box')col.rotationY=rotationY;
    }
    const entry=interactions.get(this.interaction);
    const target=this.links[0]?.point??this;
    if(entry)interactions.updatePosition(entry.id,target.x,entry.y+lift,target.z);
  }
}
