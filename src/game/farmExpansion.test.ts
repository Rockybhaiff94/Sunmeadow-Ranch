import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createMaterialLibrary } from './materials';
import { RanchGame } from './game';
import { FarmFieldManager, stepPlotGrowth } from './farmField';
import { FarmHand, tendPlot } from './farmHands';
import { SlotContainer, InventorySystem } from './inventory';
import { Footpaths } from './footpaths';
import { ConstructionManager } from './construction';
import { ParticlePool } from './particles';
import { AudioEngine } from './audio';
import { deserializeSaveData } from './saveSystem';
import { getBuildCatalogByCategory } from './buildCatalog';

const mats = createMaterialLibrary(1);
const noop = () => {};
const game = () => {
  const fields = new FarmFieldManager(mats);
  const construction = new ConstructionManager(mats,new ParticlePool(mats),new AudioEngine(),{
    onSiteCompleted:noop,onSiteDemolished:noop
  });
  return Object.assign(Object.create(RanchGame.prototype),{
    fields,construction,coins:500,buildWorkerTier:3,inventory:new InventorySystem(),chest:new SlotContainer(4),
    world:{pondPos:{x:16.5,z:7.4},colliders:[],digTerrain:{isPondWaterAt:()=>false,isDugCell:()=>false}},
    landManager:{getPlayableRadius:()=>72},structureManager:{structures:[]},frontier:{colliders:[]},
    input:{isShiftHeld:()=>false,isControlHeld:()=>false},cameraController:{mode:'overhead'},
    audio:{playHoeThud:noop,playUiClick:noop},trails:{invalidate:noop},showToast:noop,
    syncHeldVisual:noop,emitHud:noop,saveGame:noop,isWithinAnyStorageChestRange:()=>false,
  });
};

test('Farm menu places adjacent squares beyond starter land without crew fees, duplicates or lost crops',()=>{
  const g = game();
  assert.deepEqual(getBuildCatalogByCategory('farm_buildings').slice(0,3).map(b=>b.id),['farm_plot','scarecrow','wooden_fence']);
  g.inventory.addItem('log',4);
  g.fields.createField('starter',0,0,1,1);
  g.construction.startPlacement('farm_plot');
  const place=(x:number,z:number)=>{
    g.raycastPointerToGround=()=>({x,z});
    g.confirmStage6Placement();
  };
  place(120,210);
  place(120,210);
  place(16.5,7.4);
  g.construction.rotatePlacement(1,false);
  place(122,210);
  assert.equal(g.fields.plots.length,3);
  assert.equal(g.inventory.countOf('log'),2);
  assert.equal(g.coins,500);
  const p=g.fields.plots[2].data;
  assert.ok(Math.abs(p.x-122.18)<0.001);
  assert.equal(p.state,'plowed');
  assert.equal(g.fields.updateHighlightedPlot(122.18,209,0,1).id,p.id);
  p.state='seeded'; p.cropId='wheat'; p.water=90;
  stepPlotGrowth(p,12,false,false);
  assert.ok(!g.fields.removePlot(p.id));
  const saved=deserializeSaveData(JSON.stringify({version:8,coins:500,totalMinutes:12,inventorySlots:[],
    plots:g.fields.serializePlots(),farmJobs:['water'],trails:[[2,3,4]]}))!;
  g.fields.loadPlots(saved.plots);
  assert.deepEqual(g.fields.plots[2].data,p);
  assert.equal(g.fields.plots[2].root.rotation.y,Math.PI/2);
  assert.deepEqual(saved.trails,[[2,3,4]]);
  assert.deepEqual(saved.farmJobs,['water']);
  g.fields.loadPlots(saved.plots);
  assert.equal(g.fields.plots.length,3);
  g.inventory.addItem('wood_plank',12);
  g.inventory.addItem('rope',4);
  g.inventory.addItem('nails',10);
  g.construction.rotationY = 0;
  g.construction.startPlacement('scarecrow');
  assert.ok(g.construction.updatePlacementCursor(120,210,g.getPlacementContext(),false).valid);
  g.construction.startPlacement('wooden_fence');
  assert.ok(!g.construction.updatePlacementCursor(120,210,g.getPlacementContext(),false).valid);
  assert.ok(g.construction.updatePlacementCursor(120,212,g.getPlacementContext(),false).valid);
  g.fields.resetAllPlots();
  assert.equal(g.fields.plots.length,1);
});

test('Town Hall charges once, workers water and collect, full storage protects harvest',()=>{
  const g=game();
  const hand=new FarmHand('water',mats);
  g.hands=[hand];
  g.activeModal='farm_jobs';
  g.addCoins=(n:number)=>g.coins+=n;
  g.hireFarmHand('water'); g.hireFarmHand('water');
  assert.equal(g.coins,400);
  const p=g.fields.addPlot(-4,4);
  p.cropId='strawberry'; p.state='growing'; p.water=0;
  hand.update(0.1,false,g.fields,g.chest,[]);
  assert.equal(p.water,100);
  p.state='ready';
  assert.ok(!tendPlot('harvest',p,new SlotContainer(0)));
  assert.equal(p.state,'ready');
  assert.ok(tendPlot('harvest',p,g.chest));
  assert.equal(p.state,'growing');
  assert.ok(g.chest.countOf('crop_strawberry')>0);
});

test('Walking wears a path, staying put does not, plants return on reset',()=>{
  const trails=new Footpaths(mats,{x:16.5,z:7.4}), actor={};
  const plants=new THREE.InstancedMesh(mats.geo.box(1,1,1),mats.grassBase,1);
  plants.setMatrixAt(0,new THREE.Matrix4().makeTranslation(4,0,0));
  const fields=new FarmFieldManager(mats);
  for(let i=0;i<100;i++)trails.walk(actor,4,0);
  assert.equal(trails.serialize().length,0);
  for(let n=0;n<5;n++)for(let i=0;i<13;i++)trails.walk(actor,0.8*(n%2?12-i:i),0);
  trails.update(1,fields,[],[plants]);
  assert.ok(trails.mesh.count>0);
  assert.equal(plants.instanceMatrix.array[13],-300);
  trails.load();
  trails.update(1,fields,[],[plants]);
  assert.equal(plants.instanceMatrix.array[13],0);
  assert.equal(trails.mesh.count,0);
});
