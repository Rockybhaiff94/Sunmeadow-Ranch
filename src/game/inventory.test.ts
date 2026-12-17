import test from 'node:test';
import assert from 'node:assert/strict';
import {InventorySystem,SlotContainer,applyBagCommand,sortStorage,type ContainerKind} from './inventory';
import {ITEMS} from './items';
import type {ItemId} from './config';
import {serializeSaveData,deserializeSaveData} from './saveSystem';

function setup(kind:ContainerKind='inventory'){
  const bag=new InventorySystem(36,9),other=new SlotContainer(18);
  function move(i:number,j:number,action:'move'|'quick'|'half'='move',from:ContainerKind='inventory',to:ContainerKind=kind){
    const expected={...(from==='inventory'?bag:other).getSlot(i)!};
    return applyBagCommand(bag,kind,other,{action,from:{kind:from,index:i},to:{kind:to,index:j},expected});
  }
  return {bag,other,move};
}

test('empty and full bags, odd split, partial merge, swap and invalid drops',()=>{
  const {bag,move}=setup();
  assert.equal(move(9,0),'Selection changed');
  const id='crop_wheat',max=ITEMS[id].stackSize;
  bag.setSlot(9,{itemId:id,count:9});
  move(9,10,'half');
  assert.deepEqual([bag.getSlot(9)?.count,bag.getSlot(10)?.count],[5,4]);
  bag.setSlot(0,{itemId:id,count:max-2});
  move(9,0);
  assert.equal(bag.getSlot(9)?.count,3);
  assert.equal(bag.getSlot(0)?.count,max);
  bag.setSlot(1,{itemId:'hoe',count:1});
  move(1,10);
  assert.equal(bag.getSlot(10)?.itemId,'hoe');
  const before=bag.cloneSlots();
  for(const bad of [-1,36,1.5,NaN,Infinity,9])move(9,bad);
  move(9,0);move(9,10,'half');
  assert.deepEqual(bag.slots,before);
  bag.addItem('hoe',36);
  assert.equal(move(1,0,'quick'),'Moved 4');
  bag.addItem('hoe',1);
  assert.equal(move(2,0,'quick'),'No room in destination');
  assert.equal(bag.addItem('hoe',1).addedCount,0);
  assert.equal(bag.countOf(id),max+7);
});

test('backpack and hotbar quick transfers merge before filling empty slots',()=>{
  const {bag,move}=setup();
  bag.setSlot(21,{itemId:'seed_wheat',count:7});bag.setSlot(6,{itemId:'seed_wheat',count:5});
  move(21,0,'quick');
  assert.equal(bag.getSlot(6)?.count,12);
  move(6,0,'quick');
  assert.equal(bag.getSlot(9)?.count,12);
  assert.equal(bag.countOf('seed_wheat'),12);
});

test('shipping rejects tools in either direction, including reverse swaps and stale events',()=>{
  const {bag,other,move}=setup('shipping');
  bag.initStarterLoadout();other.addItem('crop_wheat',12);
  const items=bag.cloneSlots(),queued=other.cloneSlots();
  move(0,0);move(0,0,'quick');move(0,0,'move','shipping','inventory');
  assert.deepEqual(bag.slots,items);assert.deepEqual(other.slots,queued);
  const expected={...bag.getSlot(3)!};
  move(3,1,'half');
  assert.equal(applyBagCommand(bag,'shipping',other,{action:'move',from:{kind:'inventory',index:3},to:{kind:'shipping',index:2},expected}),'Selection changed');
  assert.equal(other.getSlot(2),null);
});

test('all sorts consolidate partial stacks, leave shortcuts untouched and preserve totals',()=>{
  for(const order of ['name','category','quantity','value'] as const){
    const {bag}=setup();bag.initStarterLoadout();
    bag.setSlot(14,{itemId:'milk_normal',count:3});bag.setSlot(35,{itemId:'milk_normal',count:5});
    bag.setSlot(12,{itemId:'crop_wheat',count:20});bag.setSlot(27,{itemId:'axe',count:1});
    const bar=bag.cloneSlots().slice(0,9);
    sortStorage(bag,9,order);
    assert.deepEqual(bag.slots.slice(0,9),bar);
    assert.equal(bag.slots.slice(9).filter(Boolean).length,3);
    assert.equal(bag.countOf('milk_normal'),8);
    if(order==='quantity')assert.equal(bag.getSlot(9)?.count,20);
    if(order==='name')assert.equal(bag.getSlot(9)?.itemId,'milk_normal');
    if(order==='value')assert.equal(bag.getSlot(9)?.itemId,'milk_normal');
    const once=bag.cloneSlots();sortStorage(bag,9,order);assert.deepEqual(bag.slots,once);
  }
});

test('rapid mixed transfers conserve inventory, chest and cargo counts and respect stack caps',()=>{
  for(const kind of ['chest','trailer'] as const){
    const {bag,other,move}=setup(kind);
    const ids=Object.keys(ITEMS) as ItemId[];
    let state=1127;
    const rand=(n:number)=>{state=state*16807%2147483647;return state%n};
    for(const container of [bag,other])for(let i=0;i<container.length;i++){
      const itemId=ids[rand(ids.length)];
      container.setSlot(i,{itemId,count:1+rand(ITEMS[itemId].stackSize)});
    }
    const totals=()=>ids.map(id=>bag.countOf(id)+other.countOf(id));
    const before=totals();
    for(let n=0;n<5000;n++){
      const reverse=rand(2);
      move(rand(reverse?18:36),rand(reverse?36:18),(['move','half','quick'] as const)[rand(3)],reverse?kind:'inventory',reverse?'inventory':kind);
    }
    assert.deepEqual(totals(),before);
    for(const s of [...bag.slots,...other.slots])if(s)assert.ok(s.count>0&&s.count<=ITEMS[s.itemId].stackSize);
  }
});

test('legacy and current saves round trip after reorganization without changing cash or other containers',()=>{
  for(const version of [3,4,5,6,7,8]){
    const {bag,other,move}=setup('chest');bag.initStarterLoadout();other.addItem('milk_normal',4);
    const saved=deserializeSaveData(JSON.stringify({version,coins:412,totalMinutes:610,inventorySlots:bag.cloneSlots(),chestSlots:other.cloneSlots(),selectedSlot:3,plots:[]}));
    assert.ok(saved);
    bag.loadSlots(saved.inventorySlots);move(3,4,'half');
    const reload=deserializeSaveData(serializeSaveData({...saved,inventorySlots:bag.cloneSlots(),chestSlots:other.cloneSlots()}))!;
    assert.deepEqual(reload.inventorySlots,bag.slots);assert.deepEqual(reload.chestSlots,other.slots);
    assert.equal(reload.coins,412);assert.equal(reload.selectedSlot,3);
  }
});
