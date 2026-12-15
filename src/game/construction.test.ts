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
