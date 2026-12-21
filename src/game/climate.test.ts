import test from 'node:test'
import assert from 'node:assert/strict'
import {calendar,plan,patterns,Atmosphere} from './climate'
import {DayNightCycle,seasons} from './timeCycle'
import {WeatherSystem} from './weather'

test('solar boundaries independent of frame size and season',()=>{
 for(const season of Object.keys(seasons) as (keyof typeof seasons)[]){
  const p=seasons[season]
  for(const fps of [1,30]){
   const c=new DayNightCycle(1,p.rise*60)
   c.season=season;c.profile={...p}
   for(let i=0;i<p.day*fps;i++)c.advance(1/fps)
   assert.ok(Math.abs(c.totalMinutes-p.set*60)<.001)
   for(let i=0;i<p.night*fps;i++)c.advance(1/fps)
   assert.ok(Math.abs(c.totalMinutes-1440-p.rise*60)<.001)
  }
 }
})
test('multi-day memory, rarity, cool-downs and cloud lead',()=>{
 const b=calendar(123),counts=new Set(),c=new DayNightCycle(),a=new Atmosphere()
 let runs=0,storms=0,wet=0,prior=-10,multi=0,storm=-10,showers=0
 a.book=b
 for(let d=1;d<=2000;d++){
   const p=plan(b,d,'default')
   counts.add(p.kind)
   if(p.kind===b.plans.find(t=>t.day===d-1)?.kind)multi++
   if(p.shower)showers++
   if(p.kind==='thunderstorm'){assert.ok(d-storm>9);storm=d;storms++}
   if(patterns[p.kind][5]){
     if(d-prior===1){
       runs++
       assert.ok(patterns[p.kind][5]<=.6)
       assert.equal(patterns[b.plans.find(t=>t.day===d-2)!.kind][5],0)
     }
     if(p.kind==='thunderstorm')assert.ok(['cloudy','overcast'].includes(b.plans.find(t=>t.day===d-1)!.kind))
     prior=d;wet++
     a.cover=.1
     for(let m=-300;m<150;m++){
       c.totalMinutes=(d-1)*1440+p.start+m
       a.step(.8,c,0)
       if(!p.shower&&a.rain>0)assert.ok(a.cover>.8)
     }
     assert.ok(a.rain>0)
   }
 }
 console.log({wet,storms,multi,showers})
 assert.equal(counts.size,15);assert.ok(runs>0)
 assert.ok(storms>0&&storms<60&&wet<400&&multi>100&&showers>0)
})
test('save continuity, thunder delay and independent water timers',()=>{
 const w=new WeatherSystem(),c=w.clock=new DayNightCycle()
 w.setParticlesEnabled(false);w.command('weather thunderstorm',c)
 for(let i=0;i<800;i++)w.update(.1,0,0,0)
 assert.equal(w.pool,1)
 w.air.strike()
 const v=new WeatherSystem();v.clock=c;v.setParticlesEnabled(false)
 const copy=()=>JSON.parse(JSON.stringify(w.snapshot()))
 v.restore(copy())
 let calls=0;v.air.thunder=()=>calls++
 v.update(.1,0,0,0);w.update(.1,0,0,0)
 assert.equal(calls,0)
 assert.deepEqual(JSON.parse(JSON.stringify(v.snapshot())),copy())
 v.command('weather sunny',c)
 while(v.rainBlend>0)v.update(.05,0,0,0)
 assert.equal(calls,1)
 for(let i=0;i<100;i++)v.update(.05,0,0,0)
 assert.ok(v.pool>0)
 for(let i=0;i<65;i++)v.update(.05,0,0,0)
 assert.equal(v.pool,0);assert.ok(v.wetness>0)
})

import {serializeSaveData,deserializeSaveData} from './saveSystem'
test('save codec preserves a partial transition and accepts pre-climate saves',()=>{
 const w=new WeatherSystem(),c=w.clock=new DayNightCycle()
 w.command('weather rain',c);w.update(5,0,0,0)
 const base={version:8,coins:100,inventorySlots:[],plots:[],totalMinutes:c.totalMinutes}
 const old=deserializeSaveData(JSON.stringify(base))!
 assert.ok(old)
 const saved=w.snapshot()
 old.climate=saved
 const data=deserializeSaveData(serializeSaveData(old))!
 w.update(5,0,0,0)
 w.restore(data.climate)
 assert.deepEqual(JSON.parse(JSON.stringify(w.snapshot())),data.climate)
})

test('fog alternates by forecast and clears its dark tone before noon',()=>{
 const c=new DayNightCycle(1,480),a=new Atmosphere()
 a.book=calendar(56)
 let light=0,dark=0
 for(let d=1;d<=800;d++){
   const p=plan(a.book,d,'default')
   if(p.kind!=='fog')continue
   c.totalMinutes=(d-1)*1440+480
   a.step(120,c,0)
   if(a.darkFog>.95)dark++
   else light++
   c.totalMinutes+=240
   a.step(120,c,0)
   assert.ok(a.darkFog<.01)
 }
 assert.ok(light>0&&dark>0)
})
test('storm builds, illuminates the landscape, then thunder follows',()=>{
 const c=new DayNightCycle(),a=new Atmosphere()
 a.forced='thunderstorm'
 let sound=0
 a.thunder=()=>sound++
 for(let t=0;t<600&&a.flash===0;t++)a.step(.1,c,0)
 assert.ok(a.flash>0&&a.storm>.9&&a.rain>.7)
 assert.equal(sound,0)
 a.step(6,c,1)
 assert.equal(sound,1)
 assert.ok(a.flash<.01)
})

test('snow cools the air without rain and wind carries leaves',()=>{
 const c=new DayNightCycle(1,720),a=new Atmosphere()
 a.forced='snow'
 for(let i=0;i<60;i++)a.step(1,c,0)
 assert.ok(a.snow>.9&&a.temperature<3&&a.rain===0)
 a.forced='windy'
 for(let i=0;i<90;i++)a.step(1,c,0)
 assert.ok(a.snow<.01&&a.leaves>.8)
})
