import test from 'node:test';
import assert from 'node:assert/strict';
import { InputManager } from './input';
import { PlayerController } from './player';
import { createMaterialLibrary } from './materials';
import { SprintMeter } from './sprint';

test('Releasing movement while holding Shift stops the farmer immediately',()=>{
  const input = new InputManager(()=>true,()=>false,()=>false);
  const farmer = new PlayerController(createMaterialLibrary(1));
  function tick(){
    input.update(1/60);
    const m = input.getMovementIntent();
    farmer.update(1/60,m.x,m.z,m.magnitude,m.sprinting,[],3000,true);
  }
  input.keysDown.add('ShiftLeft');
  input.keysDown.add('KeyW');
  for(let i=0;i<30;i++) tick();
  assert.ok(farmer.speed>0);
  const z=farmer.z;
  input.keysDown.delete('KeyW');
  for(let i=0;i<60;i++) tick();
  assert.equal(farmer.z,z);
  assert.equal(farmer.speed,0);
});

test('Five seconds of sprint then eight seconds walking even with Shift held',()=>{
  for(const fps of [30,60,120]){
    const meter = new SprintMeter();
    for(let i=0;i<5*fps;i++) assert.equal(meter.step(1/fps,true),true);
    assert.equal(meter.charge,0);
    for(let i=0;i<8*fps;i++) assert.equal(meter.step(1/fps,true),false);
    assert.equal(meter.charge,1);
    assert.equal(meter.step(1/fps,true),true);
  }
});

test('Stopping early recharges without locking sprint',()=>{
  const meter = new SprintMeter();
  meter.step(2.5,true);
  meter.step(2,false);
  assert.equal(meter.charge,0.75);
  assert.equal(meter.step(0.1,true),true);
});

test('Leaving the game releases mouse movement and drag input without a mouseup',()=>{
  const input = new InputManager(()=>true,()=>false,()=>false);
  input.leftMouseHeld = input.leftMouseHeldOnWorld = true;
  input.leftMouseHoldDuration = 1;
  input.stick.active = true;
  input.stick.smoothX = 0.8;
  input['onPointerExit']();
  assert.equal(input.leftMouseHeldOnWorld,false);
  assert.equal(input.leftMouseHoldDuration,0);
  assert.equal(input.getMovementIntent().magnitude,0);
});
