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
