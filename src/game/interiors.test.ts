import {plans} from './roomPlans';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CITY_BUILDINGS} from './city';
import {staff} from './staff';
import {clampToOrganicRanch, getTerrainHeight, getOrganicRanchRadius} from './terrain';

test('every city doorway has a distinct host and a furnished room',()=>{
  const names=new Set<string>(),doors=new Set<string>();
  for(const b of CITY_BUILDINGS){
    assert.equal(b.interiorId,b.id);
    const plan=plans[b.id];
    assert.ok(plan,b.id);
    assert.ok(Math.abs(plan[3])>=2 && Math.abs(plan[3])<2.7,b.id);
    assert.ok(staff[b.id]?.every(Boolean),b.id);
    names.add(staff[b.id][0]);
    doors.add([b.doorX,b.doorZ].join(','));
  }
  assert.equal(names.size,CITY_BUILDINGS.length);
  assert.equal(doors.size,CITY_BUILDINGS.length);
});
test('ranch corners are flat and the boundary clips each axis independently',()=>{
  for(const x of [-36,36])for(const z of [-28,44])assert.equal(getTerrainHeight(x,z),0);
  assert.ok(Math.abs(getOrganicRanchRadius(Math.PI/4,36)-36*Math.SQRT2)<.001);
  const out={x:0,z:0};
  assert.equal(clampToOrganicRanch(42,42,.58,46,true,out),false);
  assert.equal(clampToOrganicRanch(52,42,.58,46,true,out),true);
  assert.equal(out.z,42);
  assert.ok(out.x<46);
});

test('consolidated services have a single address and residents follow a daily clock',async()=>{
  const {mergers,dailyRoute,category}=await import('./city');
  const ids=CITY_BUILDINGS.map(b=>b.id);
  for(const [old,host] of Object.entries(mergers)){
    assert.ok(!ids.includes(old));
    assert.ok(ids.includes(host));
  }
  assert.equal(new Set(ids.map(category)).size,9);
  for(let i=0;i<36;i++){
    const start=340+(i*31)%156;
    assert.equal(dailyRoute(i,0).awake,false);
    assert.equal(dailyRoute(i,start+100).walking,true);
    assert.equal(dailyRoute(i,start+360).walking,false);
    assert.deepEqual(dailyRoute(i,start+360),dailyRoute(i,start+1800));
  }
});
test('normal traffic includes a moving bus and quiet mode hides traffic',async()=>{
  const {City}=await import('./city');
  const {createMaterialLibrary}=await import('./materials');
  const city=new City(createMaterialLibrary());
  city.update(.1,0,390,0,1,720);
  const bus=city.group.getObjectByName('Bellwater Bus')!;
  assert.ok(bus.visible);
  const start=bus.position.clone();
  for(let i=0;i<90;i++)city.update(.1,0,390,0,1,720+i);
  assert.ok(bus.position.distanceTo(start)>1);
  city.update(.1,0,390,0,0,810);
  assert.ok(!bus.visible);
});
