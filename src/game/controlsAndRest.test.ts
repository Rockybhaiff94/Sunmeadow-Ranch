import test from 'node:test';
import * as THREE from 'three';
import assert from 'node:assert/strict';
import {InputManager} from './input';
import {RanchGame} from './game';
import {DayNightCycle} from './timeCycle';
import {CottageRoom} from './cottage';
import {DEFAULT_SETTINGS} from './settings';

test('wheel selects slots, Alt zooms indoors and outdoors, old camera keys stay inactive',t=>{
  const input:any=new InputManager(()=>true,()=>false,()=>false);
  const fake={document:{body:{dataset:{}}},HTMLElement:class {},Element:class {}};
  for(const [key,value] of Object.entries(fake)){
    const original=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>original?Object.defineProperty(globalThis,key,original):Reflect.deleteProperty(globalThis,key));
  }
  const key=(code:string)=>({code,preventDefault(){}});
  const wheel=()=>input.onWheel({deltaY:-100,preventDefault(){}});
  const press=()=>input.onKeyDown(key('F5'));
  const release=()=>input.onKeyUp(key('F5'));
  input.onKeyDown(key('Tab'));
  assert.equal(input.consumeEvents().toggleInventory,true);
  wheel();
  assert.equal(input.consumeEvents().slotWheelDelta,-1);
  press();wheel();release();
  const ordinary=input.consumeEvents();
  assert.equal(ordinary.slotWheelDelta,-1);
  assert.equal(ordinary.wheelDelta,0);
  for(const inside of [false,true]){
    input.insideCottage=()=>inside;
    press();release();
    input.onKeyDown(key('KeyV'));
    input.onKeyUp(key('KeyV'));
    input.onWheel({altKey:true,deltaY:-100,preventDefault(){}});
    const zoom=input.consumeEvents();
    assert.equal(zoom.wheelDelta,-1);
    assert.equal(zoom.slotWheelDelta,0);
    assert.ok(!zoom.cycleCameraBack && !zoom.cycleCameraForward);
    input.onWheel({altKey:true,deltaY:0,deltaX:100,preventDefault(){}});
    assert.equal(input.consumeEvents().wheelDelta,1);
  }
  input.insideCottage=()=>false;
  input.onKeyDown(key('AltLeft'));
  wheel();
  assert.equal(input.consumeEvents().wheelDelta,-1);
  input.clearHeldState();
  wheel();
  assert.equal(input.consumeEvents().slotWheelDelta,-1);
});

test('farmhouse follows the farmer at both zoom limits',()=>{
  const room=Object.assign(Object.create(CottageRoom.prototype),{
    houseCam:new THREE.PerspectiveCamera(),camera:new THREE.OrthographicCamera(-5,5,4,-4,.1,60),view:'overhead',topPitch:Math.PI/4,topYaw:Math.PI,
    actor:{root:{position:new THREE.Vector3(2,0,1)}},sky:{},sun:{},lamp:{}
  });
  room.zoomBy(-100);
  const close=room.viewCamera(0).position.clone();
  assert.equal(room.camera.zoom,2.5);
  assert.ok(close.x>0 && close.z<1 && close.y>1);
  room.zoomBy(100);
  assert.ok(room.viewCamera(0).position.z<close.z);
  assert.equal(room.camera.zoom,1);
  assert.ok(Math.abs(room.houseCam.position.x-2)<.001);
  room.targetPitch=room.topPitch;
  room.targetYaw=room.topYaw;
  room.turn(0,-2,1);
  assert.ok(Math.abs(room.topPitch-THREE.MathUtils.degToRad(40))<.001);
  const lens=room.viewCamera(0).fov;
  room.actor.root.position.z=-3.3;
  const near=room.viewCamera(0);
  assert.ok(Math.abs(near.position.z+4.25)<.001);
  assert.equal(near.fov,lens);
  assert.ok(room.actor.root.visible);
  room.actor.root.position.z=-4;
  room.viewCamera(0);
  assert.ok(room.actor.root.visible);
  assert.ok(near.position.distanceTo(new THREE.Vector3(2,.46,-4))>=6.7*.85-.001);
  room.actor.root.position.z=0;
  room.viewCamera(0);
  assert.equal(room.actor.root.visible,true);
  assert.equal(room.camera.zoom,1);
});

test('loft proximity, rest interruption, dusk stop and one morning rollover',()=>{
  const room=Object.assign(Object.create(CottageRoom.prototype),{upstairs:false,actor:{x:.7,z:.84},loftWalls:[{kind:'box',id:'bed',x:1.76,z:.84,halfW:.57,halfD:1.07}],turn(){}});
  assert.equal(room.atBed(),false);
  room.upstairs=true;
  assert.equal(room.atBed(),true);
  room.actor.x=-1;
  assert.equal(room.atBed(),false);
  room.actor.x=.7;
  let interactE=true, mornings=0, saves=0, growth=0;
  const game=Object.assign(Object.create(RanchGame.prototype),{
    activeModal:'cottage',settings:DEFAULT_SETTINGS,cottage:room,dayNight:new DayNightCycle(),
    input:{consumeEvents:()=>({interactE}),getCameraKeyOrbitDir:()=>0,clearHeldState(){},update(){},getMovementIntent:()=>({magnitude:0})},
    transition:(_:string,fn:()=>void)=>fn(),emitHud(){},applyDayNightLighting(){},
    processMorningRollover(){mornings++},saveGame(){saves++},
    fields:{stepAllPlots(_:number,n:number){growth+=n}},weather:{update(){}},player:{},world:{digTerrain:{update(){}}}
  });
  const tick=(use:boolean)=>{interactE=use;game.stepSimulation(.05)};
  game.dayNight.setTotalMinutes(720);
  tick(true);tick(false);
  assert.equal(game.dayNight.totalMinutes,720.72);
  tick(true);
  assert.equal(game.resting,false);
  game.dayNight.setTotalMinutes(1079.5);
  tick(true);tick(false);
  assert.equal(game.resting,false);
  assert.equal(mornings,0);
  tick(true);
  assert.equal(game.dayNight.totalMinutes,1801);
  assert.equal(mornings,1);
  assert.equal(saves,1);
  assert.ok(Math.abs(growth-(.72+1801-1079.5))<1e-6);
});

test('placed crafting station prompt and use callback agree',()=>{
  for(const [utility,kind] of [['workbench','sawmill'],['crafting_table','stonecutter']]){
    const game=Object.assign(Object.create(RanchGame.prototype),{
      mode:'playing',activeModal:null as string|null,settings:DEFAULT_SETTINGS,player:{x:0,z:0,getFacingVector:()=>({x:1,z:0})},
      interactables:{findNearest:()=>null},construction:{sites:[{status:'complete',x:1,z:0,def:{isUtility:utility,size:{width:1,depth:1,height:1}}}]},
      openModal(name:string){this.activeModal=name}
    });
    const prompt=game.getNearestInteractable();
    assert.match(prompt.actionHint,/Use crafting/);
    prompt.onInteract();
    assert.equal(game.activeModal,'crafting');
    assert.equal(game.craftingStationKind,kind);
  }
});


import {SlotContainer} from './inventory';
import {ITEMS} from './items';

test('sleep after midnight pays once, then summary returns to the room',()=>{
  const box=new SlotContainer(3);
  box.setSlot(0,{itemId:'seed_wheat',count:2});
  let paid=0, saved=0;
  const game=Object.assign(Object.create(RanchGame.prototype),{
    activeModal:'cottage',dayNight:new DayNightCycle(),shippingBox:box,
    transition:(_:string,fn:()=>void)=>fn(),emitHud(){},applyDayNightLighting(){},
    input:{clearHeldState(){}},fields:{regrowTallGrass(){},stepAllPlots(){}},
    weather:{update(){}},player:{x:0,z:0},world:{digTerrain:{update(){}},regrowDailyResources(){}},
    trails:{invalidate(){}},structureManager:{structures:[]},animalManager:{processDailyBreeding(){}},
    assignAnimalHomeAreas(){},grantXp(){},saveGame(){saved++},
    addCoins(n:number){paid+=n},openModal(name:string){this.activeModal=name}
  });
  game.dayNight.setTotalMinutes(1500);
  game.sleepUntilMorning();
  assert.equal(game.dayNight.totalMinutes,1801);
  assert.equal(game.activeModal,'summary');
  assert.equal(paid,Math.max(1,ITEMS.seed_wheat.sellPrice)*2);
  assert.equal(box.getSlot(0),null);
  assert.equal(saved,1);
  game.closeModal();
  assert.equal(game.activeModal,'cottage');
  assert.equal(game.dailySummary,null);
});

test('free mouse look and overhead right-drag indoors and outdoors',t=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'Element');
  Object.defineProperty(globalThis,'Element',{value:class {},configurable:true});
  t.after(()=>original?Object.defineProperty(globalThis,'Element',original):Reflect.deleteProperty(globalThis,'Element'));
  for(const indoors of [true,false]){
    const input:any=new InputManager(()=>true,()=>false,()=>indoors);
    input.insideCottage=()=>indoors;
    const mouse={clientX:14,clientY:10,movementX:4,movementY:-5,buttons:0,preventDefault(){}};
    input.onMouseMove(mouse);
    assert.equal(input.consumeEvents().orbitDx,0);
    input.onMouseDown({...mouse,button:2});
    input.onMouseMove({...mouse,clientX:18,clientY:5,buttons:2});
    const drag=input.consumeEvents();
    assert.equal(drag.orbitDx,4);
    assert.equal(drag.orbitDy,-5);
    input.onMouseMove(mouse);
    assert.equal(input.consumeEvents().orbitDx,0);
    input.isWalkingView=()=>true;
    for(const locked of [true,false]){
      input.pointerLocked=locked;
      input.onMouseMove(mouse);
      const look=input.consumeEvents();
      assert.equal(look.orbitDx,4);
      assert.equal(look.orbitDy,-5);
    }
    if(indoors){
      input.onKeyDown({code:'KeyV'});
      assert.ok(!input.consumeEvents().cycleCameraForward);
    }
  }
});

test('interior cycle rotates in 3D, respects walls and aligns overhead walking',()=>{
  const room=Object.assign(Object.create(CottageRoom.prototype),{
    view:'overhead',yaw:0,pitch:-.21,topYaw:Math.PI,topPitch:Math.PI/4,targetYaw:Math.PI,targetPitch:Math.PI/4,
    actor:{root:new THREE.Group()},enclosure:new THREE.Group(),floors:[],
    walkCam:new THREE.PerspectiveCamera(),back:new THREE.Vector3(),
    houseCam:new THREE.PerspectiveCamera(),camera:new THREE.OrthographicCamera(),sky:{},sun:{},lamp:{}
  });
  room.toggleView();
  assert.equal(room.view,'first_person');
  assert.equal(room.actor.root.visible,false);
  room.turn(.5,-.3);
  const forward=room.viewCamera(0).getWorldDirection(new THREE.Vector3());
  assert.ok(forward.x>0 && forward.y>0);
  room.toggleView();
  assert.equal(room.view,'third_person');
  assert.equal(room.actor.root.visible,true);
  room.actor.root.position.z=1.7;
  assert.ok(room.viewCamera(0).position.z<=2.041);
  room.toggleView();
  assert.equal(room.view,'overhead');
  assert.equal(room.actor.root.visible,true);
  room.turn(Math.PI/2,0);
  assert.ok(room.topYaw>Math.PI);
  // Allow the damped camera to settle before checking its final heading.
  for(let frame=0;frame<120;frame++)room.turn(0,0);
  assert.ok(Math.abs(room.walkCamDirection(0,1))<.001);
  assert.ok(room.viewCamera(0).position.x>0);
});
