import test from 'node:test';
import assert from 'node:assert/strict';
import {SkinnedMesh,Vector3} from 'three';
import {AnimalManager} from './animals';
import {ANIMALS,checkBreedingEligibility} from './animalLogic';
import {createMaterialLibrary} from './materials';
import models from './flockSkin.json';
const materials=createMaterialLibrary(4);
for(const species of ['dog','goat','chicken','duck'] as const){
 test(species+' coats, posing, products, breeding and persistence',()=>{
  const manager=new AnimalManager(materials);
  const bird=species==='chicken'||species==='duck';
  const list=models[species].flatMap(s=>s.coats);
  assert.equal(list.length,ANIMALS[species].variants);
  const shapes=new Set<string>();
  for(let variant=0;variant<list.length;variant++){
   const a=manager.spawnAnimal(species,variant*.5,0,{variant});
   const mesh=a.rig.root.children.find(m=>m instanceof SkinnedMesh) as SkinnedMesh;
   assert.ok(mesh.name.startsWith(list[variant].name));
   assert.equal(mesh.skeleton.bones.length,bird?13:19);
   assert.equal(a.rig.wings.length,bird?2:0);
   a.rig.root.updateMatrixWorld(true);
   const v=new Vector3();let high=0,low=Infinity,front=0,nose=0;
   for(let i=0;i<mesh.geometry.attributes.position.count;i++){
    mesh.getVertexPosition(i,v);
    high=Math.max(high,v.y);low=Math.min(low,v.y);
    if(v.z>front){front=v.z;nose=i}
   }
   assert.ok(Math.abs(low)<.002);
   if(species==='goat')assert.equal(high>1.4,variant>=3);
   if(species==='chicken')assert.equal(high>.81,variant>=3);
   const initial=mesh.getVertexPosition(nose,new Vector3());
   a.rig.headPivot.rotation.x=.5;a.rig.root.updateMatrixWorld(true);
   assert.ok(mesh.getVertexPosition(nose,v).y<initial.y-.05);
   const product=variant>=3||species==='dog'?null:bird?'egg':'milk';
   assert.equal(a.spec.productItem,product);
   a.productTimerMinutes=ANIMALS[species].productTimeMinutes-1;
   a.milkReady=false;
   const drops:string[]=[];
   Object.assign(a.stats,{sick:false,hunger:100,thirst:100,happiness:100});
   a.update({dt:.016,dtGameMinutes:1,dayFraction:.5,isNight:false,playerX:0,playerZ:0,playerHerding:false,colliders:[],playableRadius:50,vehicles:[],troughs:[],shelters:[],onDropProduct:id=>drops.push(id)},[],null);
   assert.equal(drops.length,product==='egg'?1:0);
   assert.equal(a.milkReady,product==='milk');
   shapes.add(mesh.name);
  }
  assert.equal(shapes.size,list.length);
  const records=manager.serializeAll();
  records[0].name='Old Friend';
  manager.loadAll(records);
  assert.equal(manager.animals[0].name,'Old Friend');
  assert.deepEqual(manager.animals.map(a=>a.variant),list.map((_,i)=>i));
  const [female,other,,male]=manager.animals;
  assert.equal(checkBreedingEligibility(female,other,2,10),false);
  assert.equal(checkBreedingEligibility(female,male,2,10),species!=='dog');
  if(bird){
   female.fertilizedEggDays=1;
   manager.processDailyBreeding([],baby=>assert.equal(baby.species,species));
   assert.equal(manager.animals.length,7);
  }
 });
}
