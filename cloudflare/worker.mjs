const json = (data, status=200, headers={}) => Response.json(data,{
  status, headers:{'Cache-Control':'private, no-store', ...headers}
});
const fail = (status,error) => json({error},status);
const hex = bytes => Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const digest = async key => hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key))));
const cookieName='__Host-sunmeadow';
const frontend='https://sunmeadow-ranch.vercel.app';

async function load(db, owner){
  const row=await db.prepare('SELECT revision,data FROM ranches WHERE owner=?').bind(owner).first();
  if(!row) return {revision:0,data:{}};
  const stream=new Response(new Uint8Array(row.data)).body.pipeThrough(new DecompressionStream('gzip'));
  return {revision:row.revision,data:await new Response(stream).json()};
}

async function discord(req,env,now){
  if(!env.DISCORD_CLIENT_SECRET) return fail(503,'discord_unconfigured');
  const body=await req.json().catch(()=>null);
  if(!body || typeof body.code!=='string' || !body.code || body.code.length>512) return fail(400,'missing_code');
  const auth=await fetch('https://discord.com/api/oauth2/token',{
    method:'POST',
    headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({client_id:env.DISCORD_CLIENT_ID,
      client_secret:env.DISCORD_CLIENT_SECRET,grant_type:'authorization_code',code:body.code}),
    signal:AbortSignal.timeout(10000)
  });
  if(!auth.ok) {
    const err=await auth.json().catch(()=>null);
    console.error(JSON.stringify({event:'discord_exchange_failed',status:auth.status,error:err?.error,description:err?.error_description}));
    return fail(401,'exchange_failed');
  }
  const {access_token,expires_in}=await auth.json();
  const user=await fetch('https://discord.com/api/v10/users/@me',{
    headers:{Authorization:'Bearer '+access_token},signal:AbortSignal.timeout(10000)
  });
  if(!user.ok) {
    console.error(JSON.stringify({event:'discord_identity_failed',status:user.status}));
    return fail(401,'identity_failed');
  }
  const {id}=await user.json();
  if(!/^\d{1,20}$/.test(id)) return fail(401,'invalid_identity');
  const owner='discord:'+id,session=random(),db=env.DB;
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires<=?').bind(now),
    db.prepare('INSERT INTO sessions VALUES (?,?,?)').bind(await digest(session),owner,now+1000*Math.min(expires_in,86400))
  ]);
  return json({session,access_token,...await load(db,owner)});
}

async function route(req,env){
  const url=new URL(req.url), path=url.pathname, db=env.DB, now=Date.now();
  if(!path.startsWith('/api/')){
    if(req.method!=='GET' && req.method!=='HEAD') return fail(405,'method');
    // Existing workers.dev saves depend on their host-only cookie. Let those
    // players load the Vercel client without forwarding cookies or auth headers.
    const legacy=/(?:^|;\s*)__Host-sunmeadow=[a-f0-9]{64}(?:;|$)/.test(req.headers.get('Cookie')||'');
    if(legacy || url.searchParams.has('frame_id') || path.startsWith('/assets/') || path.startsWith('/build-catalog/')){
      const response=await fetch(frontend+path,{method:req.method,redirect:'manual'});
      const headers=new Headers(response.headers);
      headers.delete('set-cookie');
      headers.set('Cache-Control','private, no-store');
      return new Response(response.body,{status:response.status,headers});
    }
    return new Response(null,{status:302,headers:{Location:frontend+path+url.search,'Cache-Control':'private, no-store'}});
  }
  if(path==='/api/health' && req.method==='GET'){
    await db.prepare('SELECT revision FROM ranches LIMIT 1').first();
    return json({database:'ready',discordConfigured:!!env.DISCORD_CLIENT_SECRET});
  }
  if(Number(req.headers.get('Content-Length'))>4194304) return fail(413,'too_large');
  if(path==='/api/session' && req.method==='POST') return discord(req,env,now);
  const cookie=(req.headers.get('Cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1);
  const known=/^[a-f0-9]{64}$/.test(cookie);
  const session=req.headers.get('X-Ranch-Session');
  if(path==='/api/browser' && req.method==='POST'){
    const origin=req.headers.get('Origin');
    if((origin!==url.origin && origin!==frontend) || session!=='browser') return fail(403,'origin');
    const key=known?cookie:random();
    return json(await load(db,'web:'+await digest(key)),200,{
      'Set-Cookie':cookieName+'='+key+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=31536000'
    });
  }
  let owner;
  if(session==='browser' && known) owner='web:'+await digest(cookie);
  else if(/^[a-f0-9]{64}$/.test(session)){
    owner=(await db.prepare('SELECT owner FROM sessions WHERE digest=? AND expires>?')
      .bind(await digest(session),now).first())?.owner;
  }
  if(!owner) return fail(401,'session_required');
  if(path==='/api/ranch' && req.method==='PUT'){
    const {data,revision}=await req.json().catch(()=>null)??{};
    const allowed=['sunmeadow_ranch_save_v3','sunmeadow_ranch_settings_v8','sunmeadow_ranch_camera_mode_v8'];
    if(!Number.isSafeInteger(revision)||revision<0||!data||Array.isArray(data)||typeof data!=='object'||
      Object.entries(data).some(([key,value])=>!allowed.includes(key)||typeof value!=='string')) return fail(400,'invalid_save');
    const stream=new Response(JSON.stringify(data)).body.pipeThrough(new CompressionStream('gzip'));
    const bytes=await new Response(stream).arrayBuffer();
    if(bytes.byteLength>1900000) return fail(413,'too_large');
    const result=revision===0
      ? await db.prepare('INSERT OR IGNORE INTO ranches VALUES (?,1,?,?)').bind(owner,bytes,now).run()
      : await db.prepare('UPDATE ranches SET revision=revision+1,data=?,updated=? WHERE owner=? AND revision=?')
          .bind(bytes,now,owner,revision).run();
    return result.meta.changes ? json({revision:revision+1}) : fail(409,'stale_save');
  }
  if(path==='/api/invite' && req.method==='POST'){
    if(!(await load(db,owner)).data.sunmeadow_ranch_save_v3) return fail(404,'no_ranch');
    const code=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(9)))).replaceAll('+','-').replaceAll('/','_');
    await db.batch([
      db.prepare('DELETE FROM invites WHERE expires<=?').bind(now),
      db.prepare('INSERT OR REPLACE INTO invites VALUES (?,?,?)').bind(owner,await digest(code),now+600000)
    ]);
    return json({code});
  }
  if(/^\/api\/visit\/[\w-]{12}$/.test(path) && req.method==='GET'){
    const invite=await db.prepare('SELECT owner FROM invites WHERE digest=? AND expires>?')
      .bind(await digest(path.slice(-12)),now).first();
    if(!invite) return fail(404,'expired');
    const raw=(await load(db,invite.owner)).data.sunmeadow_ranch_save_v3;
    if(!raw) return fail(404,'no_ranch');
    const save=JSON.parse(raw),layout={};
    for(const key of ['plots','builtSites','structures','forestry','digTerrain','landPlots','trails','gateOpen','unlockedZones']) layout[key]=save[key];
    return json(layout);
  }
  return fail(404,'unknown_route');
}

export default {
  async fetch(req,env){
    try {return await route(req,env);}
    catch (err) {
      console.error(JSON.stringify({event:'worker_error',error:err instanceof Error?err.message:String(err)}));
      return fail(500,'service_unavailable');
    }
  }
};
