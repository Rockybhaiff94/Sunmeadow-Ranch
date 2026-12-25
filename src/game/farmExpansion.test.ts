import { RanchWorld } from './world';
import { pickEditable } from './selection';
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
    fields,construction,coins:500,addCoins(this:{coins:number},n:number){this.coins+=n;},buildWorkerTier:3,inventory:new InventorySystem(),chest:new SlotContainer(4),
    player:{x:5,z:5},world:{placeables:new Map(),pondPos:{x:16.5,z:7.4},colliders:[],digTerrain:{isPondWaterAt:()=>false,isDugCell:()=>false}},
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
  assert.equal(g.coins,480);
  const p=g.fields.plots[2].data;
  assert.ok(Math.abs(p.x-122.18)<0.001);
  assert.equal(p.state,'plowed');
  assert.equal(g.fields.updateHighlightedPlot(122.18,209,0,1).id,p.id);
  p.state='seeded'; p.cropId='wheat'; p.water=90;
  stepPlotGrowth(p,12,false,false);
  assert.ok(!g.fields.removePlot(p.id));
  const saved=deserializeSaveData(JSON.stringify({version:8,coins:500,totalMinutes:12,inventorySlots:[],
    plots:g.fields.serializePlots(),farmJobs:['water'],farmDuties:{water:'auto'},trails:[[2,3,4]]}))!;
  g.fields.loadPlots(saved.plots);
  assert.deepEqual(g.fields.plots[2].data,p);
  assert.equal(g.fields.plots[2].root.rotation.y,Math.PI/2);
  assert.deepEqual(saved.trails,[[2,3,4]]);
  assert.deepEqual(saved.farmJobs,['water']);
  assert.equal(saved.farmDuties?.water,'auto');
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
  const actions=new Set<string>();
  for(let i=0;i<250 && p.water===0;i++){
    hand.update(.1,false,g.fields,g.chest,[]);
    actions.add(hand.action);
  }
  assert.ok(actions.has('refill')&&actions.has('water'));
  assert.equal(p.water,100);
  p.state='ready';
  assert.ok(!tendPlot('harvest',p,new SlotContainer(0)));
  assert.equal(p.state,'ready');
  assert.ok(tendPlot('harvest',p,g.chest));
  assert.equal(p.state,'growing');
  assert.ok(g.chest.countOf('crop_strawberry')>0);
});

test('Trails appear after 100 passes and recover after 20 inactive minutes across reloads',()=>{
  const trails=new Footpaths(mats,{x:16.5,z:7.4}), actor={};
  const plants=new THREE.InstancedMesh(mats.geo.box(1,1,1),mats.grassBase,1);
  plants.setMatrixAt(0,new THREE.Matrix4().makeTranslation(4,0,0));
  const fields=new FarmFieldManager(mats);
  for(let i=0;i<100;i++)trails.walk(actor,4,0);
  assert.equal(trails.serialize().length,0);
  const walk=(n:number)=>{for(let i=0;i<13;i++)trails.walk(actor,0.8*(n%2?12-i:i),0);};
    for(let n=0;n<99;n++) walk(n);
    trails.update(1,fields,[],[plants]);
    assert.equal(trails.mesh.count,0);
    walk(99);
    trails.update(1,fields,[],[plants]);
    assert.ok(trails.mesh.count>0);
    for(let n=100;n<200;n++) walk(n);
  trails.update(1,fields,[],[plants]);
  assert.ok(trails.mesh.count>0);
  assert.equal(plants.instanceMatrix.array[13],-300);
  trails.load();
  trails.update(1,fields,[],[plants]);
  assert.equal(plants.instanceMatrix.array[13],0);
  assert.equal(trails.mesh.count,0);
});

test('starter squares support selection, rotation, moving and safe removal across reloads',()=>{
  const g=game();
  const squares=g.fields.createField('starter',0,0,3,3);
  g._raycaster=new THREE.Raycaster(new THREE.Vector3(0,8,0),new THREE.Vector3(0,-1,0));
  g.pointedItem=()=>pickEditable(g.editableItems(),g._raycaster);
  g.interactables={findNearest:()=>null};
  g.player={x:0,z:0,getFacingVector:()=>({x:0,z:1})};
  g.input.isShiftHeld=()=>true;
  g.input.exitPointerLock=noop;
  g.structureManager.isPlacementActive=()=>false;
  g.buildToolMode='select';
  g.addCoins=(n:number)=>g.coins+=n;
  g.handlePrimaryLeftClick();
  assert.equal(g.selectedBuildingId,squares[4].id);
  assert.equal(g.buildSelectedBuildingInfoHud().canDemolish,true);
  g.closeBuildMenu();
  assert.equal(g.selectedBuildingId,null);
  let picks=0;
  g.pointedItem=()=>{picks++;return pickEditable(g.editableItems(),g._raycaster);};
  g.getAimedGroundPoint=()=>({x:0,z:0});
  g.world.digTerrain.getDepthAt=()=>0;
  g.inventory.getSelectedStack=()=>({itemId:'watering_can',count:1});
  g.interactables.findNearest=()=>({type:'water',onInteract:noop});
  g.handlePrimaryLeftClick();
  g.handlePrimaryLeftClick();
  assert.equal(picks,0);
  assert.equal(g.selectedBuildingId,null);
  g.buildToolMode='select';
  g.handlePrimaryLeftClick();
  g.rotateSelectedBuilding();
  const plot=squares[4];
  plot.cropId='wheat';plot.state='seeded';plot.water=64;
  g.demolishSelectedBuilding();
  assert.equal(g.fields.plots.length,9);
  g.raycastPointerToGround=()=>({x:120,z:210});
  g.moveSelectedBuilding();
  assert.deepEqual([g.construction.cursorX,g.construction.cursorZ],[120,210]);
  g.closeBuildMenu();
  assert.deepEqual([plot.x,plot.z,g.coins],[0,0,500]);
  assert.equal(g.buildToolMode,'none');
  g.buildToolMode='move';
  g.handlePrimaryLeftClick();
  g.confirmStage6Placement();
  assert.equal(plot.x,120);
  assert.equal(g.coins,465);
  g.buildToolMode='demolish';
  g._raycaster.ray.origin.x=squares[0].x;
  g._raycaster.ray.origin.z=squares[0].z;
  g.handleStage6ToolClick();
  assert.equal(g.fields.plots.length,8);
  const data=JSON.parse(JSON.stringify(g.fields.serializePlots()));
  g.fields.loadPlots(data);
  assert.equal(g.fields.plots.length,8);
  const moved=g.fields.plots.find((v:any)=>v.data.id===plot.id);
  assert.equal(moved.root.rotation.y,Math.PI/2);
  assert.deepEqual(moved.data,plot);
  g.fields.resetAllPlots();
  assert.equal(g.fields.plots.length,9);
  assert.equal(g.fields.plots[4].data.x,0);
});

test('villager routes follow the drive around grass and reject disconnected paths',()=>{
  const grid=new Footpaths(mats,{x:16,z:7}).paths;
  const ranch=game(); ranch.construction.seedPaving(); grid.reset(ranch.construction.sites);
  grid.addTrail(20,20);
  const walker={};
  let x=8,z=3.6;
  for(let i=0;i<100;i++){
    const next=grid.next(walker,x,z,0,12);
    if(!next)break;
    assert.ok(grid.contains(next.x,next.z));
    assert.ok(Math.hypot(next.x-x,next.z-z)<.41);
    x=next.x; z=next.z;
  }
  assert.deepEqual([x,z],[0,12]);
  assert.equal(grid.next({},20,20,0,12)?.x!>=19.5,true);
  assert.equal(grid.contains(5,7),false);
});

test('Road preview and purchase charge two dollars per square without partial payment',()=>{
  const g=game();
  g.buildWorkerTier=0;
  g.audio.playHammerKnock=noop;
  g.particles={burst:noop};
  g.inventory.addItem('sand',10);
  g.raycastPointerToGround=()=>({x:120,z:210});
  g.construction.startPlacement('dirt_path');
  g.construction.resizePath('width',-1);
  g.coins=11;
  g.updateStage6PlacementCursor();
  assert.equal(g.lastBuildPlacementHud.cashCost,12);
  g.confirmStage6Placement();
  assert.equal(g.coins,11);
  assert.equal(g.inventory.countOf('sand'),10);
  g.buildPinnedBlueprint();
  assert.equal(g.coins,11);
  g.coins=12;
  g.buildPinnedBlueprint();
  assert.equal(g.buildMenuOpen,true);
  assert.equal(g.coins,0);
});

test('Older saves keep balances and move Bellwater visitors only once',()=>{
  const load=(data:unknown)=>deserializeSaveData(JSON.stringify(data))!;
  const save=load({version:8,coins:701,totalMinutes:12,inventorySlots:[],plots:[],playerX:10,playerZ:1500});
  assert.equal(save.coins,701);
  assert.equal(save.playerZ,450);
  assert.equal(load({...save,playerZ:1500}).playerZ,1500);
});


test('the Move tool takes editable items beyond the starting radius but rejects city streets',()=>{
  const g=game();
  g.assignAnimalHomeAreas=noop;
  g.audio.playDrop=noop;
  for(const def of ['small_cabin','electric_pole','scarecrow','storage_chest','river_cobbles','twin_slabs']){
    g.construction.clearAll();
    const site=g.construction.spawnSite(def,10,10,0,{instant:true,workerCount:0});
    g.selectedBuildingId=site.instanceId;
    g.raycastPointerToGround=()=>({x:120,z:210});
    g.moveSelectedBuilding();
    assert.ok(g.construction.placementValid,def+' '+g.construction.placementReason);
    g.confirmStage6Placement();
    assert.deepEqual([site.x,site.z],[120,210]);
    g.selectedBuildingId=site.instanceId;
    g.raycastPointerToGround=()=>({x:0,z:450});
    g.moveSelectedBuilding();
    assert.equal(g.construction.placementValid,false);
    g.construction.cancelPlacement();
  }
});

test('starter meshes pick, preview, cancel, move and reload with their original IDs',()=>{
  const g=game();
  const ctx=new Proxy({}, {get:()=>()=>({addColorStop:noop})});
  Object.assign(globalThis,{document:{createElement:()=>({getContext:()=>ctx})}});
  const world=new RanchWorld(mats);
  Reflect.deleteProperty(globalThis,'document');
  g.world=world;
  g.interactables={get:noop};
  g.audio.playDrop=g.assignAnimalHomeAreas=noop;
  g.coins=10000;
  const poses=[];
  for(const [i,key] of ['starter-house','drive_lamp_1','storage-chest','sawmill-bench','garden-bench','beehive'].entries()){
    const item=world.placeables.get('starter:'+key)!;
    const before=item.pose();
    const ray=new THREE.Raycaster(new THREE.Vector3(item.x,50,item.z),new THREE.Vector3(0,-1,0));
    g.pointedItem=()=>pickEditable(g.editableItems(),ray);
    assert.equal(g.pointedItem()?.instanceId,item.instanceId,key);
    g.raycastPointerToGround=()=>({x:500,z:500});
    g.buildToolMode='move';
    g.handleStage6ToolClick();
    assert.equal(g.construction.movingSiteId,item.instanceId);
    assert.equal(g.construction.placementValid,false);
    g.confirmStage6Placement();
    g.construction.cancelPlacement();
    assert.deepEqual(item.pose(),before);
    g.buildToolMode='move';
    g.raycastPointerToGround=()=>({x:-50+i*16,z:-48});
    g.handleStage6ToolClick();
    g.construction.rotatePlacement(1,false);
    g.updateStage6PlacementCursor();
    assert.ok(g.construction.placementValid,g.construction.placementReason);
    g.confirmStage6Placement();
    assert.equal(item.z,-48);
    assert.notEqual(item.rotationY,before.rotationY);
    poses.push(item.pose());
  }
  const save=deserializeSaveData(JSON.stringify({version:8,coins:500,totalMinutes:12,inventorySlots:[],plots:[],placements:poses}))!;
  const count=world.placeables.size;
  world.restorePlacements([],g.interactables);
  world.restorePlacements(save.placements!,g.interactables);
  for(const pose of poses)assert.deepEqual(world.placeables.get(pose.instanceId)?.pose(),pose);
  assert.equal(count,world.placeables.size);
});

test('planter walks around a blocked strip and spends one stored seed after sowing',()=>{
  const g=game(),h=new FarmHand('plant',mats);
  h.reset(true);
  const p=g.fields.addPlot(3,3.2);
  p.state='plowed';p.cropId=null;
  g.chest.addItem('seed_wheat',2);
  const wall={kind:'box' as const,id:'wall',x:0,z:3.2,halfW:.5,halfD:2};
  let sowing=false;
  for(let i=0;i<300&&!p.cropId;i++){
    const prev=h.rig.root.position.clone();
    h.update(.05,false,g.fields,g.chest,[wall]);
    const pos=h.rig.root.position;
    assert.ok(Math.hypot(pos.x-prev.x,pos.z-prev.z)<.15);
    assert.ok(Math.abs(pos.x)>.5||Math.abs(pos.z-3.2)>2);
    if(h.action==='plant'&&!p.cropId)sowing=true;
  }
  assert.ok(sowing);
  assert.equal(p.cropId,'wheat');
  assert.equal(g.chest.countOf('seed_wheat'),1);
});

test('assigned helpers share one plot and stop consuming supplies when rested',()=>{
  const g=game(),a=new FarmHand('harvest',mats),b=new FarmHand('water',mats);
  const plot=g.fields.addPlot(-4,4);
  plot.state='plowed';
  g.chest.addItem('seed_carrot',2);
  for(const h of [a,b]){h.reset(true);h.assign('plant')}
  for(let i=0;i<100;i++){
    const claimed=new Set<string>();
    for(const h of [a,b])h.update(.05,false,g.fields,g.chest,[],undefined,undefined,undefined,[],undefined,claimed);
    assert.ok(!(a.action==='plant'&&b.action==='plant'));
  }
  assert.equal(plot.cropId,'carrot');
  assert.equal(g.chest.countOf('seed_carrot'),1);
  a.assign('craft');g.chest.addItem('log',2);
  const mill=a.rig.root.position.clone();
  for(let i=0;i<110;i++)a.update(.05,false,g.fields,g.chest,[],undefined,undefined,undefined,[],mill);
  assert.equal(g.chest.countOf('wood_plank'),3);
  a.assign('rest');
  for(let i=0;i<120;i++)a.update(.05,false,g.fields,g.chest,[]);
  assert.equal(g.chest.countOf('log'),1);
});
