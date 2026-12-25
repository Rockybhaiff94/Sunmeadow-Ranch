import * as THREE from 'three';
import { nearbyEditable, pickEditable } from './selection';
import { StructureManager } from './ranchStructures';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMaterialLibrary } from './materials';
import { ConstructionManager, type PlacementContext } from './construction';
import { ParticlePool } from './particles';
import { AudioEngine } from './audio';
import { BUILD_CATALOG_LIST } from './buildCatalog';

const context: PlacementContext = {
  playableRadius: 80, isOnWater: () => false, isBlockedByWorld: () => null,
  availableMaterials: Object.fromEntries(BUILD_CATALOG_LIST.flatMap(b => b.materials.map(m => [m.itemId, 999]))),
  workerFee: 0, playerCoins: 1000, instantBuild: false,
};

function createManager() {
  const mats = createMaterialLibrary(1);
  return new ConstructionManager(mats, new ParticlePool(mats), new AudioEngine(), {
    onSiteCompleted() {}, onSiteDemolished() {},
  });
}

test('aim pins the footprint, rotates the proposed site and rechecks obstacles', () => {
  const manager = createManager();
  manager.startPlacement('small_cabin');
  const update = (x: number, z: number, aim: boolean, ctx = context) =>
    manager.updatePlacementCursor(x, z, ctx, false, aim)!;
  assert.ok(update(4, 6, false).valid);
  const aimed = update(9, 6, true);
  assert.equal(aimed.rotationDeg, 90);
  assert.equal(aimed.aiming, true);
  const [site] = manager.lineSegments;
  assert.deepEqual([site.x, site.z, site.rotationY], [4, 6, Math.PI / 2]);
  const blocked = update(4, 11, true, {...context, isBlockedByWorld: () => 'Occupied'});
  assert.equal(blocked.valid, false);
  assert.equal(blocked.reason, 'Occupied');
  assert.equal(update(10, 10, false).aiming, false);
  assert.deepEqual([manager.cursorX, manager.cursorZ], [10, 10]);
  manager.cancelPlacement();
  assert.equal(manager.updatePlacementCursor(0, 0, context, false), null);
  manager.dispose();
});

test('line placement keeps both endpoints and scales material costs while Ctrl is held', () => {
  const manager = createManager();
  for (const style of ['road_line', 'fence_line']) {
    const item = BUILD_CATALOG_LIST.find(b => b.placementStyle === style)!;
    manager.startPlacement(item.id);
    manager.lineStart = {x: 0, z: 0};
    const hud = manager.updatePlacementCursor(12, 0, context, false, true)!;
    assert.equal(hud.aiming, false);
    assert.ok(hud.linePieceCount > 1);
    assert.equal(hud.lineTotalMaterials[0].need, item.materials[0].count * hud.linePieceCount);
  }
  manager.dispose();
});

test('path stamps resize independently, rotate, persist and charge expansion only', () => {
  const m = createManager();
  m.startPlacement('dirt_path');
  m.resizePath('width',-1);
  m.resizePath('depth',1);
  const state = m.updatePlacementCursor(5,6,context,false,false)!;
  assert.deepEqual(state.pathSize,{width:2,depth:4});
  assert.equal(state.isLineMode,false);
  assert.equal(state.lineTotalMaterials[0].need,2);
  m.rotatePlacement(1,false);
  const site = m.spawnSite('dirt_path',5,6,m.rotationY,{instant:true,workerCount:0,pathSize:m.pathSize})!;
  assert.equal(site.modelGroup.scale.x,2/3);
  const save = JSON.parse(JSON.stringify(m.serialize()));
  m.cancelPlacement();
  m.deserialize(save);
  assert.equal(m.sites[0].modelGroup.scale.z,4/3);
  m.startPlacement('dirt_path',site.instanceId);
  assert.deepEqual(m.pathSize,{width:2,depth:4});
  m.resizePath('width',1);
  assert.equal(m.updatePlacementCursor(8,6,{...context,availableMaterials:{}},false,false)!.valid,false);
  assert.equal(m.moveMaterials(m.placementDefinition!)[0].count,1);
  assert.ok(m.relocateSite(site.instanceId,8,6,0,m.pathSize));
  assert.equal(m.sites[0].modelGroup.scale.x,1);
  m.startPlacement('small_cabin');
  m.resizePath('width',1);
  assert.equal(m.pathSize,undefined);
  m.dispose();
});



test('a roof click selects the visible cabin, then demolition removes it once',()=>{
  const m=createManager();
  const cabin=m.spawnSite('small_cabin',0,0,0,{instant:true,workerCount:0})!;
  const y=cabin.root.position.y;
  const ray=new THREE.Raycaster(new THREE.Vector3(0,y+6,10),new THREE.Vector3(0,-.4,-1).normalize());
  assert.equal(pickEditable(m.sites,ray)?.instanceId,cabin.instanceId);
  assert.equal(nearbyEditable(m.sites,0,1)?.instanceId,cabin.instanceId);
  assert.equal(nearbyEditable(m.sites,30,30),null);
  assert.ok(m.startDemolish(cabin.instanceId));
  assert.equal(m.startDemolish(cabin.instanceId),null);
  assert.equal(pickEditable(m.sites,ray),null);
  for(let i=0;i<100;i++)m.update(.05,i*.05,0,0);
  assert.equal(m.sites.length,0);
  assert.equal(m.serialize().length,0);
  m.dispose();
});

test('pinned scaling ignores pointer travel and cancel restores the path',()=>{
  const m=createManager();
  const road=m.spawnSite('stone_road',2,4,0,{instant:true,workerCount:0})!;
  m.startPlacement(road.buildId,road.instanceId);
  m.pinPathForScaling();
  m.resizePath('depth',1);
  const state=m.updatePlacementCursor(20,30,context,false,false)!;
  assert.equal(state.scaling,true);
  assert.deepEqual([m.cursorX,m.cursorZ],[2,4]);
  assert.equal(road.modelGroup.visible,false);
  m.cancelPlacement();
  assert.equal(road.modelGroup.visible,true);
  assert.equal(road.def.size.depth,3);
  m.dispose();
});

test('livestock structures share picking, preserve identity on move and can be removed',()=>{
  const m=new StructureManager(createMaterialLibrary(1));
  const coop=m.placeStructure('chicken_coop',0,0);
  const ray=new THREE.Raycaster(new THREE.Vector3(0,9,-.5),new THREE.Vector3(0,-1,0));
  assert.equal(pickEditable(m.structures,ray)?.instanceId,coop.instanceId);
  const moved=m.relocate(coop,6,2,Math.PI/2);
  assert.equal(moved.instanceId,coop.instanceId);
  assert.equal(m.structures.length,1);
  assert.equal(pickEditable(m.structures,ray),null);
  m.removePlaced(moved);
  assert.equal(m.serializeAll().length,0);
});

test('starter flagstones are editable and a removed section stays absent after loading',()=>{
  const manager=createManager();
  manager.seedPaving();
  const count=manager.sites.length;
  manager.seedPaving();
  assert.equal(manager.sites.length,count);
  for(let z=-3.99;z<=42.5;z+=.1)assert.ok(manager.pavedAt(0,z));
  assert.equal(manager.pavedAt(0,43.2),false);
  const ray=new THREE.Raycaster(new THREE.Vector3(0,6,5),new THREE.Vector3(0,-1,0));
  const section=pickEditable(manager.sites,ray)!;
  assert.equal(section.buildId,'stone_road');
  assert.ok(manager.startDemolish(section.instanceId));
  manager.deserialize(manager.serialize());
  assert.equal(manager.pavedAt(0,5),false);
  assert.ok(manager.pavedAt(0,9));
  manager.spawnSite('dirt_path',0,5,0,{instant:true,workerCount:0,pathSize:{width:2,depth:4}});
  assert.ok(manager.pavedAt(0,5));
});

import {ANIMAL_STRUCTURES,type StructureTypeId} from './animalLogic';
import {getTerrainHeight} from './terrain';

test('all construction blueprints move, rotate and retain their new transform on reload',()=>{
  const manager=createManager();
  const defs=BUILD_CATALOG_LIST.filter(d=>d.id!=='farm_plot');
  for(const def of defs){
    manager.clearAll();
    const site=manager.spawnSite(def.id,0,0,0,{instant:true,workerCount:0})!;
    // Pick a visible face, including narrow poles and hollow fence sections.
    site.root.updateWorldMatrix(true,true);
    let picked=false;
    site.modelGroup.traverseVisible(obj=>{
      if(picked || !(obj instanceof THREE.Mesh) || obj.userData.isStorybookOutline)return;
      const box=new THREE.Box3().setFromObject(obj);
      const mid=box.getCenter(new THREE.Vector3());
      const ray=new THREE.Raycaster(new THREE.Vector3(mid.x,box.max.y+10,mid.z),new THREE.Vector3(0,-1,0));
      picked=pickEditable(manager.sites,ray)===site;
    });
    assert.ok(picked,'mesh picking '+def.id);
    manager.startPlacement(def.id,site.instanceId);
    manager.rotatePlacement(1,false);
    const state=manager.updatePlacementCursor(120,210,{...context,playableRadius:Infinity},false)!;
    assert.ok(state.valid,def.id+' '+state.reason);
    const rot=manager.rotationY;
    assert.ok(manager.relocateSite(site.instanceId,120,210,rot,manager.pathSize),def.id);
    manager.cancelPlacement();
    manager.deserialize(manager.serialize());
    const copy=manager.sites[0];
    assert.equal(copy.instanceId,site.instanceId);
    assert.deepEqual(copy.root.position.toArray(),[120,getTerrainHeight(120,210),210],def.id);
    assert.ok(Math.abs(copy.rotationY-rot)<.001,def.id);
  }
  console.log('Construction blueprints moved',defs.length);
});
test('both finishes survive rescaling and save round trips',()=>{
  const m=createManager();
  for(const id of ['river_cobbles','twin_slabs','stone_road','stone_circle','dirt_path','gravel_road','paved_road']){
    m.clearAll();
    m.startPlacement(id);
    assert.equal(m.updatePlacementCursor(4,4,context,false)?.blended,true);
    m.cancelPlacement();
    const s=m.spawnSite(id,4,4,0,{instant:true,workerCount:0,blended:true})!;
    m.deserialize(m.serialize());
    const copy=m.sites[0];
    assert.equal(copy.blended,true);
    assert.ok(copy.modelGroup.position.y<0);
    assert.equal(copy.modelGroup.getObjectByName('Earth in joints')?.visible,true);
    m.relocateSite(s.instanceId,10,10,0,{width:4,depth:2},false);
    m.deserialize(m.serialize());
    assert.equal(m.sites[0].modelGroup.position.y,0);
    assert.equal(m.sites[0].modelGroup.getObjectByName('Earth in joints')?.visible,false);
    assert.equal(m.sites[0].def.size.depth,2);
  }
});
test('all livestock structures move to grade and preserve their identity',()=>{
  const manager=new StructureManager(createMaterialLibrary(1));
  const ids=Object.keys(ANIMAL_STRUCTURES) as StructureTypeId[];
  for(const type of ids){
    const item=manager.placeStructure(type,0,0,0,{fillLevel:42});
    manager.startPlacement(type,0,0,item);
    manager.updatePlacementPosition(120,210,Infinity,[],[]);
    assert.ok(manager.activePlacement!.valid,type);
    manager.cancelPlacement();
    const moved=manager.relocate(item,120,210,Math.PI/2);
    assert.equal(moved.instanceId,item.instanceId);
    assert.equal(moved.mesh.position.y,getTerrainHeight(120,210));
    assert.equal(moved.fillLevel,item.fillLevel);
    manager.removePlaced(moved);
  }
  console.log('Livestock structures moved',ids.length);
});
test('material piles stay attached to a relocated construction site',()=>{
  const m=createManager(),site=m.spawnSite('barn',0,0,0,{workerCount:0})!;
  const pile=site.siteProps!.materialPiles[0];
  const start=pile.getWorldPosition(new THREE.Vector3());
  m.relocateSite(site.instanceId,10,8,0);
  assert.ok(pile.getWorldPosition(new THREE.Vector3()).sub(start).distanceTo(new THREE.Vector3(10,0,8))<.0001);
});

test('pinned road ignores HUD mouse movement, recalculates spacing and clears on cancel',()=>{
  const m=createManager();
  m.startPlacement('dirt_path');
  m.lineStart={x:0,z:0};
  m.blueprint={x:0,z:9};
  const update=()=>m.updatePlacementCursor(45,46,context,false,true)!;
  assert.equal(update().linePieceCount,4);
  m.resizePath('width',1);
  m.resizePath('depth',1);
  assert.equal(update().pinned,true);
  assert.deepEqual(m.lineSegments.map(seg=>[seg.x,seg.z]),[[0,0],[0,4],[0,8]]);
  assert.equal(m.updatePlacementCursor(45,46,{...context,playerCoins:0},false)!.valid,false);
  m.cancelPlacement();
  assert.equal(m.blueprint,null);
  assert.equal(m.lineStart,null);
  m.dispose();
});

test('magnetic paving joins built and planned edges, fills fast drags and rejects duplicates',()=>{
  const m=createManager();
  m.spawnSite('stone_road',0,0,0,{instant:true,workerCount:0});
  m.startPlacement('stone_road');
  const update=(x:number,z:number)=>m.updatePlacementCursor(x,z,context,false)!;
  update(-2.4,.2);
  assert.ok(m.stamp());
  assert.equal(m.stamps[0].x,-3);
  update(-3,0);
  assert.equal(m.stamp(),false);
  assert.ok(m.dragTo(-3,9,context));
  assert.deepEqual(m.stamps.map(t=>t.z),[0,3,6,9]);
  m.setLevel(-20);
  update(-5.3,9.2);
  assert.ok(m.stamp());
  m.setLevel(20);
  assert.equal(m.stamps[4].x,-6);
  assert.equal(m.stamps[3].level,-3);
  assert.equal(m.stamps[4].level,5);
  assert.equal(update(30,30).linePieceCount,5);
  m.undoStamp();
  assert.equal(m.level,-3);
  assert.equal(update(30,30).linePieceCount,4);
  m.cancelPlacement();
  assert.equal(m.stamps.length,0);
  m.dispose();
});

test('paving elevation survives save and load separately from building upgrades',()=>{
  const m=createManager();
  for(const level of [-3,0,5]){
    m.spawnSite('stone_road',level*3,0,0,{instant:true,workerCount:0,pathLevel:level,blended:level<=0});
  }
  const saved=m.serialize();
  m.deserialize(saved);
  assert.deepEqual(m.sites.map(s=>s.pathLevel),[-3,0,5]);
  const heights=m.sites.map(s=>s.modelGroup.position.y);
  assert.ok(heights[0]<heights[1] && heights[1]<heights[2] && heights[2]-heights[0]<.1);
  m.dispose();
});

test('centimetre adjustments persist with fractional elevation and clean ground edges',()=>{
  const m=createManager();
  m.startPlacement('dirt_path');
  m.resizePath('width',.01);
  m.resizePath('depth',-.1);
  m.setLevel(.1);
  const size=m.updatePlacementCursor(0,0,context,false)!.pathSize;
  assert.deepEqual(size,{width:3.01,depth:2.9});
  m.spawnSite('dirt_path',0,0,0,{instant:true,workerCount:0,pathSize:size,pathLevel:m.level});
  m.deserialize(m.serialize());
  assert.equal(m.sites[0].def.size.width,3.01);
  assert.equal(m.sites[0].pathLevel,.1);
  assert.equal(m.sites[0].modelGroup.getObjectByName('Earth in joints')?.visible,false);
  m.dispose();
});

test('walking surfaces follow rotated paved bounds, raised level and demolition',()=>{
  const m=createManager();
  const site=m.spawnSite('stone_road',0,0,Math.PI/2,{instant:true,workerCount:0,pathLevel:5,pathSize:{width:2,depth:4}})!;
  assert.ok(m.walkingHeight(1.9,0,0)>.1);
  assert.equal(m.walkingHeight(0,1.1,0),0);
  site.status='demolishing';
  assert.equal(m.walkingHeight(0,0,0),0);
  m.dispose();
});
