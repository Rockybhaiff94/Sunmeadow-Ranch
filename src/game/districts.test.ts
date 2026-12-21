import test from 'node:test';
import assert from 'node:assert/strict';
import {City,CITY_BUILDINGS,CITY_STREETS,dailyRoute} from './city';
import {createMaterialLibrary} from './materials';
import {ANIMALS} from './animalLogic';
import {RanchGame} from './game';
import {CONFIG} from './config';
import {CottageRoom} from './cottage';
import {moveWithSliding} from './physics';

const mats=createMaterialLibrary(4);
const city=new City(mats);
test('moving traffic blocks walking and clears when street life is off',()=>{
 city.update(.016,0,450,0,2,720);
 for(let i=0;i<5;i++){
  const body=city.mobile.find(c=>c.id==='city-traffic-'+i+'-1');
  assert.ok(body);
  const out={x:0,z:0};
  moveWithSliding(body.x+1.7,body.z,-.5,0,.46,city.mobile,3000,out);
  assert.ok(Math.hypot(out.x-body.x,out.z-body.z)>=1.63);
 }
 assert.ok(city.mobile.some(c=>c.id.startsWith('city-resident-')));
 city.update(.016,0,450,1,0,720);
 assert.equal(city.mobile.length,0);
});
const boxes=city.colliders.filter(c=>c.kind==='box');
const obstruction=(x:number,z:number,r:number)=>boxes.find(c=>Math.abs(c.x-x)<c.halfW+r&&Math.abs(c.z-z)<c.halfD+r);

test('six pier decks and the bridge are walkable but water beyond the planks is solid',()=>{
 for(const side of [-1,1]){
  for(const x of [23,38,53]){
   for(let z=569;z<579.5;z+=.2)assert.ok(!obstruction(side*x,z,.46));
   assert.ok(obstruction(side*x,580.5,.46));
  }
  assert.ok(obstruction(side*30.5,578,.46));
 }
 for(let z=569;z<591;z++)assert.ok(!obstruction(0,z,.46));
});

test('every block has a destination, buildings are separate and roads remain clear',()=>{
 const blocks=new Set();
 for(const b of CITY_BUILDINGS){
  blocks.add(Math.floor((b.x+120)/60)+4*Math.floor((b.z-330)/60));
  for(const c of boxes){
   if(c.id.startsWith('city-'+b.id+'-'))continue;
   assert.ok(Math.abs(c.x-b.x)>=c.halfW+b.width/2-.05||Math.abs(c.z-b.z)>=c.halfD+b.depth/2-.05,b.id+' vs '+c.id);
  }
  const arrival=city.clearArrival(b.x,b.z,.47);
  assert.ok(!obstruction(arrival.x,arrival.z,.47));
 }
 assert.equal(blocks.size,16);
 for(const r of CITY_STREETS){
  for(const c of boxes)assert.ok(Math.abs(c.x-r.x)>=c.halfW+r.w/2||Math.abs(c.z-r.z)>=c.halfD+r.d/2,c.id+' in road');
 }
 for(let z=510;z<524;z+=.2)assert.ok(!obstruction(30,z,1.85),'pump approach '+z);
 assert.deepEqual(city.clearArrival(1,15,.5),{x:1,z:15});
});

test('36 daily walks clear buildings and garden fences',()=>{
 for(let i=0;i<36;i++)for(let t=340;t<1350;t++){
  const p=dailyRoute(i,t);
  if(p.awake)assert.equal(obstruction(p.x,p.z,.34),undefined,'resident '+i+' at '+t);
 }
});

test('all interiors initialize, return to the farmhouse and retain a usable counter',t=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'document');
 Object.defineProperty(globalThis,'document',{value:{createElement:()=>({getContext:()=>({fillRect(){},strokeRect(){},fillText(){}})})},configurable:true});
 t.after(()=>original?Object.defineProperty(globalThis,'document',original):Reflect.deleteProperty(globalThis,'document'));
 const room:any=new CottageRoom(mats);
 for(const b of CITY_BUILDINGS){
  room.enter(b);
  assert.equal(room.shop.id,b.id);
  assert.ok(room.worker,b.id);
  room.actor.setPosition(room.worker.x,.55,0);
  assert.ok(room.atCounter(),b.id);
 }
 room.enter();
 assert.equal(room.shop,undefined);
});

test('pet and livestock sales use separate stock, debit the existing price and deliver to the ranch',()=>{
 const delivered:string[]=[];
 const noop=()=>{};
 const game=Object.assign(Object.create(RanchGame.prototype),{
  mode:'playing',player:{x:90,z:460},coins:20000,allAnimalsUnlocked:true,
  world:{animalMarketPos:{x:3,z:6}},structureManager:{structures:[],pastures:[]},
  findClearAnimalSpawn:(x:number,z:number)=>({x,z}),
  animalManager:{spawnAnimal(species:string,x:number,z:number){
    assert.equal(x,3);assert.ok(z<10);delivered.push(species);return {x,z,spec:{name:species}};
  }},
  input:{clearHeldState:noop,exitPointerLock:noop},audio:{playUiClick:noop,playAnimalSound:noop},particles:{burst:noop},
  assignAnimalHomeAreas:noop,addCoins(n:number){game.coins+=n},grantFirstAnimalGiftTools:noop,
  addFloatingText:noop,pushNotification:noop,saveGame:noop,emitHud:noop
 });
 game.openModal('animals','pets');
 assert.equal(game.buyAnimal('cow'),false);
 assert.equal(game.buyAnimal('dog'),true);
 game.openModal('animals','livestock');
 assert.equal(game.buyAnimal('dog'),false);
 assert.equal(game.buyAnimal('cow'),true);
 assert.deepEqual(delivered,['dog','cow']);
 assert.equal(game.coins,20000-ANIMALS.dog.buyPrice-ANIMALS.cow.buyPrice);
});

test('fuel service charges the existing per-litre price once',()=>{
 const noop=()=>{};
 const v={spec:{fuelTankSize:50},kinematics:{fuel:25},x:30,z:521};
 const game=Object.assign(Object.create(RanchGame.prototype),{
  coins:500,drivingVehicle:v,addCoins(n:number){game.coins+=n},audio:{playRefuelGlug:noop},
  particles:{burst:noop},showToast:noop,addFloatingText:noop,emitHud:noop
 });
 assert.ok(game.refuelNearestVehicle());
 assert.equal(v.kinematics.fuel,50);
 assert.equal(game.refuelNearestVehicle(),false);
 assert.equal(game.coins,500-Math.max(2,Math.ceil(25*CONFIG.vehicles.fuelPricePerLiter)));
});
