import type {Collider} from './config'
import type {PathGrid} from './pathGrid'
import {moveWithSliding} from './physics'
import {getTerrainHeight} from './terrain'
import type {Object3D} from 'three'

type Point={x:number,z:number}
// Local flood fill. Prefer surfaced squares, but continue over open ground to the job.
export class WorkRoute {
  private steps:Point[]=[]
  private goal=''
  private retry=0
  private plan(p:Point,t:Point,reach:number,cols:readonly Collider[],paths?:PathGrid){
    const range=Math.min(65,Math.hypot(t.x-p.x,t.z-p.z)+9)
    const nearby=cols.filter(c=>Math.hypot(c.x-p.x,c.z-p.z)<range+(c.kind==='circle'?c.radius:c.halfW+c.halfD))
    const q=[{x:p.x,z:p.z,parent:-1}],seen=new Set([0]),out={x:0,z:0}
    let best=0,score=Infinity
    for(let i=0;i<q.length && i<12000;i++){
      const a=q[i],d=Math.hypot(t.x-a.x,t.z-a.z)
      if(d<score){best=i;score=d}
      if(d<=reach-.08)break
      const choices=[]
      for(const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,1],[-1,-1],[1,-1]]){
        const x=a.x+dx*.5,z=a.z+dz*.5,k=Math.round((x-p.x)*2)*1000+Math.round((z-p.z)*2)
        if(seen.has(k)||Math.hypot(x-p.x,z-p.z)>range)continue
        seen.add(k)
        if(moveWithSliding(x,z,0,0,.31,nearby,3000,out,.01,true,false))continue
        choices.push({x,z,parent:i,cost:Math.hypot(x-t.x,z-t.z)-(paths?.contains(x,z)?.8:0)})
      }
      q.push(...choices.sort((a,b)=>a.cost-b.cost))
    }
    this.steps=[]
    while(best>0){this.steps.push(q[best]);best=q[best].parent}
  }
  walk(root:Object3D,t:Point,reach:number,dt:number,cols:readonly Collider[],paths?:PathGrid){
    const p=root.position,key=t.x+','+t.z
    if(Math.hypot(t.x-p.x,t.z-p.z)<=reach){this.goal='';return true}
    this.retry-=dt
    if(this.goal!==key || this.retry<=0){
      this.goal=key
      this.plan(p,t,reach,cols,paths)
      this.retry=this.steps.length?5:2
    }
    const next=this.steps.at(-1)
    if(!next)return false
    const dx=next.x-p.x,dz=next.z-p.z,f=Math.min(1,dt*2.6/Math.max(.001,Math.hypot(dx,dz)))
    root.rotation.y=Math.atan2(dx,dz)
    const out={x:p.x,z:p.z}
    moveWithSliding(p.x,p.z,dx*f,dz*f,.27,cols,3000,out,.01,true,false)
    p.set(out.x,getTerrainHeight(out.x,out.z),out.z)
    if(Math.hypot(next.x-p.x,next.z-p.z)<.09)this.steps.pop()
    return false
  }
}
