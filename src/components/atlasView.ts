import type {Point} from '../game/regions'
export type View=Point & {span:number}
export type Size={w:number,h:number}
export const world={x:0,z:768,span:2440}
export const city={x:0,z:1500,span:345}
export function units(view:View,size:Size){
 const ratio=Math.min(1,Math.max(0,(view.span-500)/1940))
 return view.span/Math.min(size.h,size.w*(1+.5*ratio))
}
export function constrain(v:View){
 const span=Math.max(45,Math.min(world.span,v.span))
 return {x:Math.max(-768,Math.min(768,v.x)),z:Math.max(-384,Math.min(1920,v.z)),span}
}
export function moveView(v:View,size:Size,from:Point,to:Point,factor=1){
 const next=constrain({...v,span:v.span*factor})
 const before=units(v,size),after=units(next,size)
 return constrain({...next,x:v.x+from.x*before-to.x*after,z:v.z+from.z*before-to.z*after})
}

