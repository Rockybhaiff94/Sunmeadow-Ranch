import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {ChunkedDigTerrain} from './digTerrain';

function ground(x=0){
  const g=new T.PlaneGeometry(4,4,2,2).rotateX(-Math.PI/2);
  g.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(27).fill(1),3));
  const base=new T.Mesh(g,new T.MeshStandardMaterial());
  base.position.x=x;
  return base;
}
test('free impacts cross a terrain seam, persist, refill and regrow',()=>{
  const d=new ChunkedDigTerrain(),a=ground(),b=ground(4);
  const original=a.geometry.index!.array.slice();
  d.surface.attach(a);d.surface.attach(b);
  const ctx={colliders:[],isPointOwned:()=>false};
  const hit=d.digAt(1.91,-.06,'meadow',ctx,false);
  assert.equal(hit.centerX,1.91);
  assert.equal(hit.ok,true);
  d.update(.1);
  assert.equal(a.children.length,2);
  assert.equal(b.children.length,2);
  assert.ok(d.surface.depth(2,0)>.14);
  const save=d.serialize();
  d.surface.detach(b);d.surface.attach(b);
  d.loadState(save); d.update(.1);
  assert.equal(b.children.length,2);
  assert.equal(d.getDepthAt(2.01,.02),1);
  assert.ok(d.fillAt(1.91,-.06).ok);
  d.update(46);
  assert.equal(d.serialize().cells.length,1);
  d.update(.1,1440*2);
  const filled=d.serialize();
  assert.ok(filled.cells[0].regrowProgress! > .5);
  d.loadState(filled);
  assert.deepEqual(d.serialize(),filled);
  d.update(.1,1440*2);
  assert.equal(a.children.length,0);
  assert.deepEqual(a.geometry.index!.array,original);
  assert.equal(d.checkCell(4,4,{...ctx,occupiedByField:()=>true}).canDig,false);
});
test('legacy pond keeps its original world location',()=>{
  const d=new ChunkedDigTerrain();
  d.loadState({cells:[{gx:-7,gz:2,depth:2,hasPondWater:true}]});
  assert.deepEqual(d.getDugPondCenters(),[{x:-13,z:5}]);
  d.loadState(d.serialize());
  assert.ok(d.isPondWaterAt(-13,5));
});
test('a diagonal trench carries water across bucket boundaries and stops at a gap',()=>{
  const d=new ChunkedDigTerrain();
  for(const x of [4.36,4.78,5.2,3])d.devDigAt(x,x,2);
  assert.equal(d.pourWaterAt(4.36,4.36).count,3);
  assert.ok(d.isPondWaterAt(5.2,5.2));
  assert.equal(d.isPondWaterAt(3,3),false);
});
test('packed track follows the cut and returns to grade after filling',()=>{
  const d=new ChunkedDigTerrain(),track=ground();
  d.surface.track(track);
  d.devDigAt(0,0,3);
  d.update(.1);
  assert.ok(track.geometry.attributes.position.getY(4)<-.46);
  d.devFillAt(0,0);
  d.update(.1);
  assert.equal(track.geometry.attributes.position.getY(4),0);
});


test('shovel exposes four soil layers, stops at bedrock and backfills',()=>{
  const d=new ChunkedDigTerrain();
  const ctx={colliders:[],isPointOwned:()=>true};
  assert.equal(d.checkCell(-5,-5,{...ctx,paved:()=>true}).canDig,false);
  for(let i=1;i<=12;i++){
    const hit=d.digAt(-5,-5,'meadow',ctx,false);
    assert.equal(hit.newDepth,i);
    assert.ok(hit.drops.some(v=>v.itemId===(i<=2?'soil':i<=5?'clay':i<=8?'gravel':'stone')));
  }
  assert.match(d.checkCell(-5,-5,ctx).reason,/Bedrock/);
  d.loadState(d.serialize());
  assert.ok(Math.abs(d.surface.depth(-5,-5)-1.86)<.001);
  for(let i=0;i<12;i++)assert.ok(d.fillAt(-5,-5).ok);
  assert.equal(d.surface.depth(-5,-5),0);
});
