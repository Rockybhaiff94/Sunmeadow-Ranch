import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {activityServer} from './activity-server.mjs';

test('Discord identity, isolation, stale writes and private temporary visits',async t=>{
  const app=activityServer({file:':memory:',clientId:'123',secret:'test',request:async(url,init)=>{
    if(url.endsWith('/token')) return Response.json({access_token:init.body.get('code'),expires_in:1000});
    return Response.json({id:init.headers.Authorization.split(' ')[1]});
  }});
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{server.close();app.locals.close()});
  const api=(route,session='',method='GET',body)=>fetch('http://127.0.0.1:'+server.address().port+'/api/'+route,
    {method,headers:{'Content-Type':'application/json','X-Ranch-Session':session},body:JSON.stringify(body)});
  const login=async code=>(await api('session','','POST',{code})).json();
  const a=await login('111');
  assert.equal((await api('ranch','111','PUT',{})).status,401);
  const data={sunmeadow_ranch_save_v3:JSON.stringify({coins:42,plots:[{x:1}],inventorySlots:['private']}),
    sunmeadow_ranch_settings_v8:'{}'};
  const put=()=>api('ranch',a.session,'PUT',{owner:'222',revision:0,data});
  assert.equal((await put()).status,200);
  assert.equal((await put()).status,409);
  const b=await login('222');
  assert.deepEqual(b.data,{});
  const share=async()=> (await (await api('invite',a.session,'POST')).json()).code;
  const key=await share();
  assert.deepEqual(await (await api('visit/'+key,b.session)).json(),{plots:[{x:1}]});
  await share();
  assert.equal((await api('visit/'+key,b.session)).status,404);
  assert.deepEqual((await login('111')).data,data);
  assert.deepEqual((await login('222')).data,{});
});
