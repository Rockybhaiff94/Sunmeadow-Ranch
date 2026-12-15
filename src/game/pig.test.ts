import test from 'node:test';
import assert from 'node:assert/strict';
import {SkinnedMesh,Vector3} from 'three';
import {AnimalManager} from './animals';
import {createMaterialLibrary} from './materials';
import {ANIMALS} from './animalLogic';

test('All pig coats use rigged meshes, produce truffles and retain saved identities',()=>{
 const manager=new AnimalManager(createMaterialLibrary(4));
 const names=['Peaches','Rosie','Pepper','Toffee','Pip','Nutmeg'];
 assert.equal(ANIMALS.pig.variants,names.length);
 const colors=new Set<string>();
 for(let variant=0;variant<names.length;variant++){
  const a=manager.spawnAnimal('pig',variant,0,{variant});
  const mesh=a.rig.root.children.find(m=>m instanceof SkinnedMesh) as SkinnedMesh;
  assert.equal(mesh.skeleton.bones.length,19);
  assert.equal(a.name,names[variant]);
  assert.ok(mesh.name.startsWith(a.name));
  colors.add(Array.from(mesh.geometry.attributes.color.array.slice(0,3)).join(','));
  a.rig.root.updateMatrixWorld(true);
  let low=Infinity,snout=0,forward=0;
  const v=new Vector3();
  for(let i=0;i<mesh.geometry.attributes.position.count;i++){
   mesh.getVertexPosition(i,v);
   low=Math.min(low,v.y);
   if(v.z>forward){forward=v.z;snout=i}
  }
  assert.ok(Math.abs(low)<.001);
  const rest=mesh.getVertexPosition(snout,new Vector3());
  a.rig.headPivot.rotation.x=.45;
  a.rig.root.updateMatrixWorld(true);
  assert.ok(mesh.getVertexPosition(snout,v).y<rest.y-.15);
  Object.assign(a.stats,{sick:false,hunger:100,thirst:100,happiness:100});
  a.productTimerMinutes=a.spec.productTimeMinutes-1;
  const drops:string[]=[];
  a.update({dt:.016,dtGameMinutes:1,dayFraction:.5,isNight:false,playerX:0,playerZ:0,playerHerding:false,colliders:[],playableRadius:50,vehicles:[],troughs:[],shelters:[],onDropProduct:id=>drops.push(id)},[],null);
  assert.equal(drops.length,1);assert.match(drops[0],/truffle/);
 }
 assert.equal(colors.size,6);
 const saved=manager.serializeAll();
 assert.equal(manager.spawnAnimal('pig',8,1,{variant:0}).name,'Peaches 2');
 saved[0].name='Old Friend';
 manager.loadAll(saved);
 assert.deepEqual(manager.animals.map(a=>a.variant),[0,1,2,3,4,5]);
 assert.equal(manager.animals[0].name,'Old Friend');
});
