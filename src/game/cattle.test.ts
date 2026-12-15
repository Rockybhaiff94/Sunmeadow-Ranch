import test from 'node:test';
import assert from 'node:assert/strict';
import {SkinnedMesh,Vector3} from 'three';
import {AnimalManager,buildAnimalModel} from './animals';
import {checkBreedingEligibility} from './animalLogic';
import {createMaterialLibrary} from './materials';

test('Cattle preserve coats, sex, milk eligibility and independent rigs',()=>{
 const mats=createMaterialLibrary(4);
 const manager=new AnimalManager(mats);
 for(let variant=0;variant<4;variant++){
  const animal=manager.spawnAnimal('cow',variant,0,{variant});
  assert.equal(animal.isBull,variant>=2);
  assert.equal(animal.spec.productItem,variant>=2?null:'milk');
  const rig=buildAnimalModel('cow',variant,mats);
  const mesh=rig.root.children.find(m=>m instanceof SkinnedMesh) as SkinnedMesh;
  assert.equal(mesh.skeleton.bones.length,19);
  rig.root.updateMatrixWorld(true);
  let high=0,low=Infinity,tip=0;
  const point=new Vector3();
  for(let n=0;n<mesh.geometry.attributes.position.count;n++){
   mesh.getVertexPosition(n,point);
   low=Math.min(point.y,low);
   if(point.y>high){high=point.y;tip=n}
  }
  assert.ok(Math.abs(low)<.001);
  assert.ok(Math.abs(high-(variant>=2?1.969:1.752))<.001);
  rig.headPivot.rotation.x=.55;rig.root.updateMatrixWorld(true);
  assert.ok(mesh.getVertexPosition(tip,point).y<high-.1);
 }
 manager.animals[0].milkReady=false;
 const save=manager.serializeAll();
 save[3].milkReady=true;
 manager.loadAll(save);
 assert.deepEqual(manager.animals.map(a=>a.variant),[0,1,2,3]);
 assert.deepEqual(manager.animals.map(a=>a.milkReady),[false,true,false,false]);
 for(const a of manager.animals)Object.assign(a.stats,{sick:false,hunger:100,thirst:100,happiness:100});
 const [cow,other,bull,male]=manager.animals;
 assert.equal(checkBreedingEligibility(cow,other,4,8),false);
 assert.equal(checkBreedingEligibility(bull,male,4,8),false);
 assert.equal(checkBreedingEligibility(cow,bull,4,8),true);
});
