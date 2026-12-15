import test from 'node:test';
import assert from 'node:assert/strict';
import {SkinnedMesh,Vector3} from 'three';
import {AnimalManager} from './animals';
import {checkBreedingEligibility} from './animalLogic';
import {createMaterialLibrary} from './materials';

test('Sheep keep sex and fleece across shearing, regrowth and saves',()=>{
 const manager=new AnimalManager(createMaterialLibrary(4));
 for(let variant=0;variant<4;variant++){
  const a=manager.spawnAnimal('sheep',variant,0,{variant});
  assert.equal(a.spec.name,variant>=2?'Ram':'Ewe');
  const mesh=a.rig.root.children.find(m=>m instanceof SkinnedMesh) as SkinnedMesh;
  assert.equal(mesh.skeleton.bones.length,20);
  assert.ok(mesh.name.startsWith(a.name));
  function measure(){
   a.rig.root.updateMatrixWorld(true);
   const v=new Vector3();
   let high=0,low=Infinity,width=0;
   for(let n=0;n<mesh.geometry.attributes.position.count;n++){
    mesh.getVertexPosition(n,v);
    high=Math.max(high,v.y);low=Math.min(low,v.y);
    if(Math.abs(v.z)<.15)width=Math.max(width,Math.abs(v.x));
   }
   return {high,low,width};
  }
  const full=measure();
  assert.ok(Math.abs(full.low)<.001);
  assert.equal(full.high>1.37,variant>=2);
  a.woolProgress=0;a.syncWoolVisual();
  const shorn=measure();
  assert.ok(full.width-shorn.width>.06);
  assert.equal(full.high,shorn.high);
  for(let i=0;i<9;i++){
   Object.assign(a.stats,{sick:false,hunger:100,thirst:100,happiness:100});
   a.update({dt:.016,dtGameMinutes:60,dayFraction:.5,isNight:false,playerX:0,playerZ:0,playerHerding:false,colliders:[],playableRadius:50,vehicles:[],troughs:[],shelters:[]},[],null);
  }
  assert.ok(a.woolProgress>.99);
  assert.ok(a.rig.woolGroup!.scale.x>.99);
 }
 manager.animals[2].woolProgress=.42;
 manager.loadAll(manager.serializeAll());
 assert.deepEqual(manager.animals.map(a=>a.variant),[0,1,2,3]);
 assert.equal(manager.animals[2].woolProgress,.42);
 const [ewe,female,ram,male]=manager.animals;
 assert.equal(checkBreedingEligibility(ewe,female,4,8),false);
 assert.equal(checkBreedingEligibility(ram,male,4,8),false);
 assert.equal(checkBreedingEligibility(ewe,ram,4,8),true);
});
