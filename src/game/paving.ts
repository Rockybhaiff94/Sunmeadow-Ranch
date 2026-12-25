import type {BuildCatalogItem} from './buildCatalog'

export type Paving = {x:number,z:number,rotationY:number,def:BuildCatalogItem}
export type Stamp = Paving & {buildId:string,level:number}

// Project each oriented rectangle onto both sets of edge normals. Equality is a joint.
function radius(p:Paving,axis:number){
  const a=axis-p.rotationY
  return (Math.abs(Math.cos(a))*p.def.size.width+Math.abs(Math.sin(a))*p.def.size.depth)/2
}
export function overlaps(a:Paving,b:Paving){
  const dx=a.x-b.x,dz=a.z-b.z
  const reach=(a.def.size.width+a.def.size.depth+b.def.size.width+b.def.size.depth)/2
  if(Math.abs(dx)>reach || Math.abs(dz)>reach)return false
  for(const axis of [a.rotationY,a.rotationY+Math.PI/2,b.rotationY,b.rotationY+Math.PI/2]){
    if(Math.abs(dx*Math.cos(axis)-dz*Math.sin(axis))>=radius(a,axis)+radius(b,axis)-.0001)return false
  }
  return true
}

// Compare the unsnapped pointer to each edge so the grid cannot push a joint apart.
export function magnet(cursor:Paving,neighbors:readonly Paving[]){
  let best=Infinity,point:{x:number,z:number}|undefined
  for(const p of neighbors){
    const dx=cursor.x-p.x,dz=cursor.z-p.z
    if(Math.abs(dx)+Math.abs(dz)>p.def.size.width+p.def.size.depth+16)continue
    for(const axis of [p.rotationY,p.rotationY+Math.PI/2]){
      const c=Math.cos(axis),s=Math.sin(axis)
      const normal=dx*c-dz*s,tangent=dx*s+dz*c
      const span=radius(p,axis),gap=span+radius(cursor,axis)
      if(Math.abs(normal)<span-.001 || Math.abs(normal)>gap+.65)continue
      const side=radius(p,axis+Math.PI/2)
      if(Math.abs(tangent)>side+.25)continue
      const offset=Math.abs(tangent)<=Math.min(side,1.25)?0:tangent
      const score=Math.abs(Math.abs(normal)-gap)+Math.abs(tangent-offset)*.3
      if(score>=best)continue
      const n=Math.sign(normal)*gap
      const candidate={x:p.x+n*c+offset*s,z:p.z-n*s+offset*c}
      const tile={...cursor,...candidate}
      if(neighbors.some(other=>other!==p && overlaps(tile,other)))continue
      point=candidate
      best=score
    }
  }
  return point
}

// Advance one edge at a time even if the pointer jumped several tiles in one frame.
export function dragStep(last:Paving,cursor:Paving){
  const c=Math.cos(last.rotationY),s=Math.sin(last.rotationY)
  const dx=cursor.x-last.x,dz=cursor.z-last.z
  const u=dx*c-dz*s,v=dx*s+dz*c
  const alongX=Math.abs(u)/last.def.size.width>=Math.abs(v)/last.def.size.depth
  const axis=last.rotationY+(alongX?0:Math.PI/2)
  const gap=radius(last,axis)+radius(cursor,axis)
  const delta=alongX?u:v
  if(Math.abs(delta)<gap*.55)return
  const step=Math.sign(delta)*gap*(alongX?1:-1)
  return {x:last.x+Math.cos(axis)*step,z:last.z-Math.sin(axis)*step}
}
