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

test('Discord authorize retries without prompt on silent OAuth 5000 and surfaces redirect_uri errors',async t=>{
  globalThis.window=new EventTarget();
  t.after(()=>delete globalThis.window);
  t.mock.method(globalThis,'fetch',async()=>Response.json({
    session:'retry-session',revision:1,data:{save:'retried'},access_token:'tok'
  }));
  let calls=0;
  const sdk={
    ready:async()=>{},
    commands:{
      authorize:async(args)=>{
        calls++;
        if(args.prompt==='none') throw {code:5000,message:'OAuth2 Error: consent_required'};
        return {code:'interactive-code'};
      },
      authenticate:async()=>({})
    }
  };
  assert.equal(await openSession('123',sdk),undefined);
  assert.equal(calls,2);
  assert.equal(ranchStorage.getItem('save'),'retried');

  let redirectCalls=0;
  sdk.commands.authorize=async()=>{
    redirectCalls++;
    throw {code:5000,message:'OAuth2 Error: invalid_request: Missing "redirect_uri" in request.'};
  };
  const msg=await openSession('123',sdk);
  assert.equal(redirectCalls,1);
  assert.match(msg,/5000.*https:\/\/127\.0\.0\.1/);

  let deniedCalls=0;
  sdk.commands.authorize=async()=>{
    deniedCalls++;
    throw {code:5000,message:'OAuth2 Error: access_denied'};
  };
  assert.equal(await openSession('123',sdk),'Discord authorization unavailable (5000: OAuth2 Error: access_denied)');
  assert.equal(deniedCalls,1);

  sdk.commands.authorize=async()=>({code:'good-code'});
  t.mock.method(globalThis,'fetch',async()=>Response.json({error:'exchange_failed'},{status:401}));
  assert.equal(await openSession('123',sdk),'Save server unavailable (401: exchange_failed)');
});
