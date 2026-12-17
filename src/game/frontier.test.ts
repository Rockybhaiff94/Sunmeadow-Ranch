import test from 'node:test'
import assert from 'node:assert/strict'
import {Frontier} from './frontier'
import {WORLD_REGIONS,BRIDGES,POI,SPAWN_ZONES,road,river,blocked,fresh,biome} from './regions'
import {createMaterialLibrary} from './materials'
import {CITY_BUILDINGS,CITY_STOP} from './city'
import {getTerrainHeight} from './terrain'
import {moveWithSliding} from './physics'
import {deserializeSaveData} from './saveSystem'
test('Bellwater route, crossings and world limits',()=>{
 for(let z=98;z<=300;z++){
  const x=road(z)
  assert.equal(blocked(x,z,2),false,'road blocked at '+z)
  assert.equal(getTerrainHeight(x,z),0)
 }
 for(const b of BRIDGES)assert.equal(blocked(b.x,b.z,1.5),false)
 assert.ok(blocked(100,river(100),.4))
 assert.ok(blocked(779,300,1))
 for(const p of POI)assert.ok(!blocked(p.x,p.z,.5),p.name)
 assert.ok(SPAWN_ZONES.length>30)
})
test('Stream tiles, check doors, bus arrivals, city service counters and route clearance',()=>{
 const f=new Frontier(createMaterialLibrary(4)),s=fresh()
 const out={x:0,z:0}
 function check(x:number,z:number,r:number){
  moveWithSliding(x,z,0,0,r,f.colliders,3000,out)
  assert.ok(Math.hypot(out.x-x,out.z-z)<.01,'obstacle at '+x+','+z)
 }
 for(let z=98;z<300;z+=16){
  f.update(.016,road(z),z,.2,s)
  check(road(z),z,1.9)
  assert.equal(f.tiles.size,49)
 }
 f.update(.016,0,450,1,s)
 assert.equal(new Set(CITY_BUILDINGS.map(d=>d.id)).size,39)
 for(const b of CITY_BUILDINGS){
  check(b.doorX,b.doorZ,.58)
  if(b.service)check(b.doorX+3.4,b.doorZ+b.face*3.4,.58)
 }
 check(CITY_STOP.x+1.5,CITY_STOP.z,.58)
 for(const r of WORLD_REGIONS){
  assert.equal(biome(r.x,r.z).id,r.id)
  f.update(.016,r.x,r.z,.7,s);assert.equal(f.tiles.size,49)
 }
})
test('Map progress and waypoints survive loading',()=>{
 const travel={...fresh(),fast:true,visited:['city','ranch','forest'],found:[POI[0].name],waypoint:POI[0]}
 const save={version:8,coins:55,totalMinutes:100,inventorySlots:[],plots:[],travel}
 assert.deepEqual(deserializeSaveData(JSON.stringify(save))?.travel,travel)
})

import {stepVehicleKinematics,VEHICLES} from './vehiclePhysics'
test('Full tank tractor can reach Bellwater at road speed',()=>{
 const spec=VEHICLES.small_tractor
 const v={x:0,z:43,yaw:0,speed:0,steerAngle:0,fuel:spec.fuelTankSize,wheelSpinFront:0,wheelSpinRear:0,bodyRoll:0,bodyPitch:0,sputterTimer:0,boosting:false}
 for(let k=0;k<180*60 && v.z<338;k++){
  v.yaw=Math.atan2(road(v.z+1)-v.x,1)
  stepVehicleKinematics(v,spec,{throttle:1,steer:0,handbrake:false,boost:false},1/60,[],3000,true)
 }
 assert.ok(v.z>=338 && v.fuel>0,JSON.stringify(v))
})
test('walk from the pavement through each entrance and keep the bus bay and piers open',()=>{
 const f=new Frontier(createMaterialLibrary(4))
 f.update(.016,0,450,0,fresh())
 const out={x:0,z:0}
 for(const b of CITY_BUILDINGS){
  for(let offset=0;offset<6;offset+=.2){
   const z=b.doorZ+b.face*offset
   moveWithSliding(b.doorX,z,0,0,.46,f.colliders,3000,out)
   assert.ok(Math.hypot(out.x-b.doorX,out.z-z)<.01,b.name+' at '+offset)
  }
 }
 for(const [x,z] of [[CITY_STOP.x,CITY_STOP.z],[23,570],[-23,570],[38,570],[-38,570],[53,570],[-53,570]]){
  moveWithSliding(x,z,0,0,.46,f.colliders,3000,out)
  assert.ok(Math.hypot(out.x-x,out.z-z)<.01,'access at '+x+','+z)
 }
})
