import test from 'node:test';
import assert from 'node:assert/strict';
import {SkinnedMesh,Vector3} from 'three';
import {buildAnimalModel} from './animals';
import {createMaterialLibrary} from './materials';
import skin from './horseSkin.json';
import {ANIMALS,pickDefaultAnimalName} from './animalLogic';

test('All six horses bind at ground level and respond to independent neck and leg poses',()=>{
 const mats=createMaterialLibrary(4);
 assert.equal(ANIMALS.horse.variants,6);
 for(let i=0;i<6;i++){
  const rig=buildAnimalModel('horse',i,mats);
  const mesh=rig.root.children.find(m=>m instanceof SkinnedMesh) as SkinnedMesh;
  assert.ok(mesh.name.startsWith(pickDefaultAnimalName('horse',i)));
  assert.equal(mesh.skeleton.bones.length,19);
  assert.ok(rig.saddlePoint);
  rig.root.position.set(16,1,-3);rig.root.scale.setScalar(.7);rig.root.updateMatrixWorld(true);
  const v=new Vector3();
  let min=Infinity,top=0,ear=0,foot=0;
  for(let n=0;n<mesh.geometry.attributes.position.count;n++){
   mesh.getVertexPosition(n,v);
   if(v.y>top){top=v.y;ear=n}
   if(v.y<min){min=v.y;foot=n}
  }
  assert.ok(Math.abs(min)<.0001&&top>2.39);
  const rest=mesh.getVertexPosition(foot,new Vector3());
  rig.headPivot.rotation.x=.5;rig.root.updateMatrixWorld(true);
  assert.ok(mesh.getVertexPosition(ear,v).y<top-.1);
  assert.ok(mesh.getVertexPosition(foot,v).distanceTo(rest)<.001);
  rig.legs.fl!.rotation.x=.3;rig.root.updateMatrixWorld(true);
  assert.ok(mesh.getVertexPosition(foot,v).distanceTo(rest)>.2);
 }
});

test('Both eyes mirror each other and follow the face through grazing poses',()=>{
 const rig=buildAnimalModel('horse',0,createMaterialLibrary(4));
 const mesh=rig.root.children.find(m=>m instanceof SkinnedMesh) as SkinnedMesh;
 const marks=skin.vertices.flatMap(([x,y,z],i)=>skin.colors[i]===11||skin.colors[i]===8?[i]:[]);
 const eye=marks.filter(i=>skin.vertices[i][0]>0);
 assert.ok(eye.length>0);
 assert.equal(eye.length*2,marks.length);
 const keys=new Set(marks.map(i=>skin.vertices[i].join(',')));
 for(const i of eye){
  const [x,y,z]=skin.vertices[i];
  assert.ok(keys.has([-x,y,z].join(',')));
 }
 rig.headPivot.rotation.x=.72;
 rig.root.updateMatrixWorld(true);
 const face=mesh.skeleton.bones.find(b=>b.name==='skin-face')!;
 for(const i of marks){
  assert.equal(skin.weights[i],'face');
  const [x,y,z]=skin.vertices[i];
  const expected=new Vector3(x,z,y).applyMatrix4(mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(face)]).applyMatrix4(face.matrixWorld);
  assert.ok(mesh.getVertexPosition(i,new Vector3()).distanceTo(expected)<.0001);
 }
});
