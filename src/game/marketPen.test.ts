import test from 'node:test';
import assert from 'node:assert/strict';
import {Group} from 'three';
import {MarketPen} from './marketPen';
import {AnimalManager,type AnimalUpdateContext} from './animals';
import {createMaterialLibrary} from './materials';

const mats=createMaterialLibrary(1);
test('market groups walk, stay clear of pen edges, rest and wake',()=>{
 for(const species of ['dog','horse','pig','cow','sheep','goat','chicken'] as const){
  const group=new Group();
  const pen=new MarketPen(group,mats,species,0,0,species==='dog'?10:9.9,species==='dog'?11:9);
  console.log(species,pen.residents.length);
  assert.ok(pen.residents.length>=3);
  let distance=0;
  for(let i=0;i<900;i++){
   pen.update(1/30,0,0,1,0);
   for(const {a} of pen.residents){
    assert.ok(a.x>=pen.left&&a.x<=pen.right&&a.z>=pen.rear&&a.z<=pen.front);
    assert.ok(Number.isFinite(a.rig.headPivot.rotation.x));
    distance+=a.speed/30;
    for(const {a:b} of pen.residents)if(a!==b)assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=2*a.effectiveRadius,species);
   }
  }
  assert.ok(distance>pen.residents.length*3);
  for(let i=0;i<240;i++)pen.update(1/30,0,0,1,1);
  assert.ok(pen.residents.every(({a})=>a.aiState==='sleep'&&a.rig.root.visible),species);
  for(let i=0;i<60;i++)pen.update(1/30,0,0,1,0);
  assert.ok(pen.residents.every(({a})=>a.aiState!=='sleep'));
 }
});
test('ranch animals drink, eat, recover from empty troughs and sleep separately',()=>{
 const manager=new AnimalManager(mats);
 const ctx:AnimalUpdateContext={dt:1/30,dtGameMinutes:0,dayFraction:.5,isNight:false,playerX:10,playerZ:10,playerHerding:false,colliders:[],playableRadius:72,vehicles:[],
 troughs:[{id:'water',kind:'water',x:0,z:0,fillLevel:100,consume:n=>n},{id:'feed',kind:'hay',x:0,z:0,fillLevel:100,consume:n=>n}],
 shelters:[{id:'barn',kind:'barn',capacity:4,x:0,z:-4,doorX:0,doorZ:0}]};
 const a=manager.spawnAnimal('cow',0,0);
 a.stats.thirst=a.stats.hunger=25;
 manager.updateAll(ctx);
 assert.equal(a.aiState,'go_to_water');
 ctx.troughs[0].fillLevel=0;
 manager.updateAll(ctx);
 assert.equal(a.aiState,'go_to_food');
 ctx.troughs[0].fillLevel=100;
 for(let i=0;i<400;i++)manager.updateAll(ctx);
 assert.ok(a.stats.thirst>90&&a.stats.hunger>90);
 const b=manager.spawnAnimal('cow',-3,2);
 a.homeArea.shelterId=b.homeArea.shelterId='barn';
 ctx.dayFraction=.94;ctx.isNight=true;
 for(let i=0;i<450;i++)manager.updateAll(ctx);
 assert.ok(a.aiState as string==='sleep'&&b.aiState==='sleep');
 assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>1.7);
});
