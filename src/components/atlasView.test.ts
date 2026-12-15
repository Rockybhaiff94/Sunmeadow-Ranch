import test from 'node:test'
import assert from 'node:assert/strict'
import {moveView,units,world,city} from './atlasView'

test('World and city fit both axes on phones and desktops',()=>{
 for(const size of [{w:340,h:510},{w:1280,h:650},{w:410,h:210}]){
  const u=units(world,size)
  assert.ok(size.w*u>=1536&&size.h*u>=2304)
  assert.ok(Math.min(size.w,size.h)*units(city,size)>=300)
 }
})
test('Zoom keeps the cursor anchored, pan follows the gesture, bounds stop runaway drags',()=>{
 const size={w:960,h:640},a={x:75,z:-50},b={x:149,z:45}
 for(const point of [a,b]){
  const next=moveView(world,size,a,point,.52)
  for(const key of ['x','z'] as const){
   assert.ok(Math.abs(next[key]+point[key]*units(next,size)-world[key]-a[key]*units(world,size))<.001)
  }
 }
 const limit=moveView(world,size,a,{x:99999,z:-99999},.001)
 assert.deepEqual(limit,{x:-768,z:1920,span:45})
})
