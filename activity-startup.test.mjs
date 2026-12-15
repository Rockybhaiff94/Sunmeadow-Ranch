import test from 'node:test';
import assert from 'node:assert/strict';
import {openSession,ranchStorage,temporaryActivity,hasCloudSession,flush} from './src/activity.ts';

test('Discord startup survives a static host, isolated from local and cloud saves',async t=>{
  const sdk={ready:async()=>{},commands:{authorize:async()=>({code:'test'}),authenticate:async()=>({})}};
  let calls=0;
  t.mock.method(globalThis,'fetch',async()=>{
    calls++;
    return new Response('<html>static host</html>');
  });
  assert.equal(await openSession('123',sdk),'Save server unavailable');
  assert.equal(temporaryActivity(),true);
  assert.equal(hasCloudSession(),false);
  ranchStorage.setItem('save','temporary');
  assert.equal(ranchStorage.getItem('save'),'temporary');
  await flush();
  assert.equal(calls,1);
  sdk.commands.authorize=async()=>{throw Error('denied')};
  assert.equal(await openSession('123',sdk),'Discord authorization unavailable');
  assert.equal(ranchStorage.getItem('save'),'temporary');
});

test('Verified account opens its own ranch',async t=>{
  globalThis.window=new EventTarget();
  t.after(()=>delete globalThis.window);
  t.mock.method(globalThis,'fetch',async()=>Response.json({
    session:'test',revision:2,data:{save:'original'},access_token:'test'
  }));
  const sdk={ready:async()=>{},commands:{authorize:async()=>({code:'test'}),authenticate:async()=>({})}};
  assert.equal(await openSession('123',sdk),undefined);
  assert.equal(hasCloudSession(),true);
  assert.equal(ranchStorage.getItem('save'),'original');
});
