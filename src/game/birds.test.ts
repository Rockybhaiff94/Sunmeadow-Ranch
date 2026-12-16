import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {birdModel,exposed,peck,flockSize,routine} from './birds';
import type {FarmPlotData} from './farmField';
import type {BuiltSite} from './construction';

test('Blender sections contain valid triangles and vertex colors',()=>{
  for(const species of ['Sparrow','Pigeon','Crow']){
    const bytes=readFileSync('public/assets/birds/'+species+'.bin');
    const group=birdModel(Uint8Array.from(bytes).buffer);
    assert.equal(group.children.length,6);
    group.children.forEach(o=>{
      const geo=(o as import('three').Mesh).geometry;
      const n=geo.attributes.position.count;
      assert.equal(n,geo.attributes.color.count);
      assert.ok(n>0 && geo.index!.array.every(i=>i<n));
    });
  }
});
test('scarecrow coverage, harvest safety and bounded peck costs',()=>{
  const plot={x:1,z:1,state:'growing',cropId:'wheat',stageProgressMinutes:13} as FarmPlotData;
  const site={buildId:'scarecrow',status:'complete',x:8,z:1} as BuiltSite;
  assert.equal(exposed(plot,[site]),false);
  site.x=10;
  assert.equal(exposed(plot,[site]),true);
  assert.equal(peck(plot,'Crow'),9);
  assert.equal(peck(plot,'Sparrow'),3);
  assert.equal(peck(plot,'Pigeon'),1);
  assert.equal(plot.stageProgressMinutes,0);
  plot.state='ready';
  assert.equal(exposed(plot,[]),false);
});

test('species routines rest at night and vary their daytime stops',()=>{
  for(const species of ['Sparrow','Pigeon','Crow'] as const){
    assert.equal(routine(species,1200,0),'roost');
    assert.equal(routine(species,200,0),'roost');
    assert.ok(flockSize(species,0)===1 && flockSize(species,.9999)<=10);
    const stops=[0,1,2,3].map(i=>routine(species,720,i));
    assert.ok(stops.includes('drink') && stops.includes('forage'));
  }
  assert.equal(flockSize('Pigeon',.999),10);
  assert.equal(routine('Sparrow',720,0),'dust');
  assert.equal(routine('Crow',510,0),'watch');
});

test('invited flocks wait for space, land on grain, and flee when approached', async t=>{
  const {RanchBirds}=await import('./birds');
  const birds=new RanchBirds();
  t.mock.method(globalThis,'fetch',async (url:string)=>new Response(readFileSync('public'+url)));
  birds.start();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(birds.visitors.length,3);
  const player={x:1,z:0};
  const h={player,minutes:600,fields:{plots:[]},sites:[],dogs:[],rocks:[],quiet:false,
    blocked:()=>false,audio:{birdCall(){}},notify:()=>{}} as unknown as Parameters<typeof birds.update>[1];
  for(let i=0;i<500;i++)birds.update(.05,h);
  assert.ok(birds.visitors.every(b=>b.phase==='away'));
  assert.ok(birds.scatter(0,0));
  assert.equal(birds.scatter(0,0),false);
  const flock=birds.visitors.filter(b=>b.phase==='waiting');
  assert.ok(flock.length>0 && flock.length<=10);
  for(let i=0;i<40;i++)birds.update(.05,h);
  assert.ok(flock.every(b=>b.phase==='waiting'));
  player.x=4;
  for(let i=0;i<165;i++)birds.update(.05,h);
  assert.ok(flock.every(b=>b.phase==='feeding'));
  player.x=1;birds.update(.05,h);
  assert.ok(flock.every(b=>b.phase==='escaping'));
  assert.equal(flockSize('Crow',.79),1);
  assert.equal(flockSize('Crow',.88),2);
  birds.dispose();
});

test('individual stone landings, alarm propagation, crow avoidance and dog flush',async t=>{
  const {RanchBirds}=await import('./birds');
  const birds=new RanchBirds();
  t.mock.method(globalThis,'fetch',async (url:string)=>new Response(readFileSync('public'+url)));
  birds.start();
  await new Promise(resolve=>setImmediate(resolve));
  const h={player:{x:-12,z:0},minutes:600,fields:{plots:[]},sites:[],dogs:[],rocks:[],quiet:false,
    blocked:()=>false,audio:{birdCall(){}},notify:()=>{}} as unknown as Parameters<typeof birds.update>[1];
  const sparrow=birds.visitors.find(v=>v.species==='Sparrow')!;
  const pigeon=birds.visitors.find(v=>v.species==='Pigeon')!;
  const crow=birds.visitors.find(v=>v.species==='Crow')!;
  const perch={x:0,y:.45,z:0};
  pigeon.schedule({activity:'perch',spot:perch},1,0);
  sparrow.schedule({activity:'watch',spot:{x:6,y:0,z:0}},2,0);
  for(let i=0;i<140;i++)birds.update(.05,h);
  assert.equal(pigeon.phase,'feeding');
  assert.equal(pigeon.model.position.y,perch.y);
  crow.schedule({activity:'watch',spot:{x:7,y:0,z:0}},3,0);
  for(let i=0;i<110 && sparrow.phase!=='escaping';i++)birds.update(.05,h);
  assert.equal(sparrow.phase,'escaping');
  h.dogs=[{x:0,z:0}];birds.update(.05,h);
  assert.equal(pigeon.phase,'escaping');
  birds.dispose();
});
