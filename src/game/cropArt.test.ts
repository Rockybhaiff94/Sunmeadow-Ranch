import test from 'node:test';
import assert from 'node:assert/strict';
import {CROPS,CROP_IDS} from './crops';
import {SharedGeometryPool} from './renderOpt';
import type {MaterialLibrary} from './materials';
import type {Mesh} from 'three';

test('all 24 crop stages have shared, finite geometry inside their plots',()=>{
  const mats={geo:new SharedGeometryPool(),disposables:[]} as unknown as MaterialLibrary;
  const geometry=new Set();
  for(const id of CROP_IDS)for(let stage=0;stage<4;stage++){
    const build=()=>CROPS[id].buildStageMesh(stage,mats);
    const plot=build();
    assert.equal(plot.children.length,1);
    const mesh=plot.children[0] as Mesh;
    const g=mesh.geometry;
    geometry.add(g);
    assert.equal((build().children[0] as Mesh).geometry,g);
    assert.equal(g.userData.shared,true);
    const {position,color}=g.attributes;
    assert.ok(position.array.every(Number.isFinite));
    assert.ok(color.array.every(Number.isFinite));
    assert.equal(position.count,color.count);
    assert.ok(g.index!.array.every(i=>i<position.count));
    const {min,max}=g.boundingBox!;
    assert.ok(Math.max(-min.x,-min.z,max.x,max.z)<1,id);
    assert.ok(max.y>.05 && min.y<.03,id);
  }
  assert.equal(geometry.size,24);
  mats.geo.dispose();mats.disposables.forEach(d=>d.dispose());
});
