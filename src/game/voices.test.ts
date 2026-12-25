import {RanchCalls} from './recordedCalls';
import {clips} from './callOffsets';
import {renderCall,rate,phrase,personality,type Voice} from './voices';
import {AnimalManager} from './animals';
import {MarketPen} from './marketPen';
import {createMaterialLibrary} from './materials';
import type {AudioEngine} from './audio';
import {Group} from 'three';
import test from 'node:test';
import assert from 'node:assert/strict';
const mats=createMaterialLibrary(1);
test('distinct bounded audio, stable individual pitch, and varied phrases',()=>{
 const signatures=new Set<string>();
 for(const v of ['dog','cow','pig','sheep','goat','duck','horse','chicken','rooster','Crow','Pigeon','Sparrow','hoof'] as Voice[]){
  const choices=new Set([0,1,phrase(v,'content','a'),phrase(v,'idle','a',.99)]);
  for(const index of choices){
   const samples=renderCall(v,index);
   let power=0,peak=0;
   for(const value of samples){power+=value*value;peak=Math.max(peak,Math.abs(value))}
   assert.ok(peak<=1&&power/samples.length>.0005&&samples.length<rate*3,v+index+' peak '+peak);
   assert.ok(!signatures.has(power.toFixed(6)),v);
   signatures.add(power.toFixed(6));
  }
 }
 assert.notEqual(personality('dog-1').pitch,personality('dog-2').pitch);
 assert.deepEqual(personality('dog-1'),personality('dog-1'));
});
test('rooster crows once a morning at the market, not at night or at noon',()=>{
 const pen=new MarketPen(new Group(),mats,'chicken',0,0,10,10);
 const calls:number[]=[];
 let time=0;
 const audio={playAnimalSound(...args:unknown[]){if(args[6]==='dawn')calls.push(time);return true}} as unknown as AudioEngine;
 for(time of [100,345,346,510,720,1440+510,1440+511])pen.update(.03,0,0,1,0,audio,time);
 assert.deepEqual(calls,[345,1950]);
});
test('hoof impacts use distance and bunch into groups at a run',()=>{
 const manager=new AnimalManager(mats);
 const horse=manager.spawnAnimal('horse',0,0);
 assert.equal(horse.hoofContact(0),false);
 assert.equal(manager.spawnAnimal('cow',0,0).hoofContact(.8),false);
 horse.speed=5;
 const impacts=[];
 for(let i=1;i<=300;i++)if(horse.hoofContact(.01))impacts.push(i);
 assert.equal(impacts.length,4);
 assert.ok(impacts[3]-impacts[2]>impacts[1]-impacts[0]);
});


test('two cows overlap with distinct recordings while one cow cannot interrupt itself',()=>{
 const mixer=new RanchCalls();
 const first=mixer.reserve('cow','a','idle',0,1)!;
 const second=mixer.reserve('cow','b','idle',0,1)!;
 assert.notEqual(first.offset,second.offset);
 assert.equal(mixer.reserve('cow','a','alert',.1,1),undefined);
 assert.notEqual(mixer.reserve('cow','a','idle',3,1)!.offset,first.offset);
});
test('drinking, morning crow and running impacts are separate cues',()=>{
 const mixer=new RanchCalls();
 assert.equal(mixer.reserve('pig','p','drink',0,1)?.offset,clips.drink[0]);
 assert.equal(mixer.reserve('rooster','r','dawn',0,1)?.offset,clips.dawn[0]);
 assert.ok(mixer.reserve('horse','h','run',0,1));
 assert.equal(mixer.reserve('hoof','h','run',0,1)?.offset,clips.gallop[0]);
 assert.ok(mixer.reserve('hoof','h2','run',0,1));
});
