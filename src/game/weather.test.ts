import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {WeatherSystem} from './weather';
import {rainOptions,layers} from './rainOptions';
import {parseDevCommand} from './devConsole';
import {sanitizeSettings,applyQualityPreset} from './settings';

function advance(w:WeatherSystem,seconds:number){
  for(let i=0;i<seconds*60;i++)w.update(1/60,0,0,0);
}
test('rain ramps, retains three depths, follows the viewport and drains before drying',()=>{
  const w=new WeatherSystem();
  const cam=new T.PerspectiveCamera(45,1.5,.1,300);
  cam.position.set(0,17,13);cam.lookAt(0,0,0);
  w.field.view(cam,0);
  let splashes=0;
  w.field.impact=p=>{assert.ok(Number.isFinite(p.y));splashes++;return 'water'};
  w.setRaining(true);
  advance(w,1);
  assert.equal(w.state,'light');
  advance(w,2);
  assert.equal(w.state,'moderate');
  advance(w,4);
  assert.equal(w.state,'heavy');
  const geo=w.field.streaks.geometry;
  assert.equal(geo.instanceCount,1330);
  const positions=geo.getAttribute('loc'),styles=geo.getAttribute('style');
  const depths=new Set<number>();
  const start=performance.now();
  for(let i=0;i<300;i++){
    cam.position.x+=.02;cam.zoom=1+i/300;cam.aspect=i<150?.65:2.1;
    cam.updateProjectionMatrix();
    w.field.view(cam,0,600);
    w.update(1/60,0,0,0);
    assert.equal(geo.instanceCount,1330);
    assert.equal(geo.getAttribute('loc'),positions);
    assert.ok(w.field.hits.geometry.instanceCount<=128);
  }
  console.log('Heavy rain CPU update including camera, ms/frame',(performance.now()-start)/300);
  const bins=new Set<number>();
  for(let i=0;i<1330;i++){
    depths.add(styles.getZ(i));
    bins.add(Math.floor(positions.getX(i)*5)+5*Math.floor(positions.getY(i)*5));
  }
  assert.equal(depths.size,layers.length);
  for(let bin=0;bin<25;bin++)assert.ok(bins.has(bin));
  assert.ok(splashes>0);
  w.setRaining(false);
  advance(w,1);
  assert.equal(w.state,'stopping');
  advance(w,8);
  assert.equal(w.state,'drying');
  assert.ok(w.wetness>0);
  assert.equal(geo.instanceCount,0);
  assert.equal(w.field.hits.geometry.instanceCount,0);
  advance(w,60);
  assert.equal(w.state,'clear');
  assert.equal(w.surfaces.level.value,0);
  w.dispose();
});
test('wetness is independent of rendering and rain settings survive quality changes',()=>{
  const w=new WeatherSystem();
  const settings=sanitizeSettings({graphics:{showRain:false,rain:{maxDrops:550,near:0,wind:8,drying:7}}});
  const {graphics}=applyQualityPreset(settings,'high');
  assert.equal(graphics.rain.maxDrops,550);
  assert.equal(graphics.rain.wind,1);
  w.configure(graphics.rain);
  w.setParticlesEnabled(graphics.showRain);
  w.setRaining(true);
  advance(w,15);
  assert.equal(w.surfaces.level.value,1);
  assert.equal(w.field.group.visible,false);
  w.setParticlesEnabled(true);advance(w,3);
  assert.ok(w.field.streaks.geometry.instanceCount>400&&w.field.streaks.geometry.instanceCount<550);
  w.setRaining(false);advance(w,14);
  assert.equal(w.state,'clear');
  w.reset();w.dispose();
});
test('weather commands preserve toggle and accept strengths',()=>{
  assert.deepEqual(parseDevCommand('rain',[]),{type:'rain'});
  for(const [word,strength] of Object.entries({light:.25,moderate:.58,heavy:1,off:0})){
    assert.deepEqual(parseDevCommand('rain '+word,[]),{type:'rain',strength});
  }
  assert.equal(rainOptions({maxDrops:5000}).maxDrops,1330);
});
