import express from 'express';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export function activityServer({clientId,secret,file,request=fetch}) {
  if (!clientId || !secret) {
    console.warn('Temporary play only. Set DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET to enable account saves.');
    const guest = express();
    guest.use('/api',(_req,res)=>res.status(503).json({error:'discord_unconfigured'}));
    guest.use(express.static('dist', { extensions: ['html'] }));
    return guest;
  }
  const db = new DatabaseSync(file);
  db.exec('CREATE TABLE IF NOT EXISTS ranches (owner TEXT PRIMARY KEY, revision INTEGER, data TEXT)');
  const sessions = new Map(), invites = new Map();
  const app = express();
  app.disable('x-powered-by');
  app.use('/api', (req,res,next)=>{
    res.set('Cache-Control','no-store');
    if (req.path === '/session') return next();
    const session = sessions.get(req.get('X-Ranch-Session'));
    if (!session || session.until <= Date.now()) return res.sendStatus(401);
    res.locals.owner = session.owner;
    next();
  });
  app.post('/api/session',express.json({limit:'4kb'}),async(req,res)=>{
    const code = req.body?.code;
    if (typeof code !== 'string' || !code) return res.sendStatus(400);
    try {
      const result = await request('https://discord.com/api/oauth2/token',{
        method:'POST',body:new URLSearchParams({client_id:clientId,client_secret:secret,
          grant_type:'authorization_code',code}),signal:AbortSignal.timeout(10000)
      });
      if (!result.ok) return res.sendStatus(401);
      const token = await result.json();
      const profile = await request('https://discord.com/api/v10/users/@me',{
        headers:{Authorization:'Bearer '+token.access_token},signal:AbortSignal.timeout(10000)
      });
      if (!profile.ok) return res.sendStatus(401);
      const {id} = await profile.json();
      if (!/^[0-9]{1,20}$/.test(id)) return res.sendStatus(401);
      for(const map of [sessions,invites]) for(const [key,item] of map)
        if(item.until<=Date.now()) map.delete(key);
      const session = randomBytes(32).toString('hex');
      sessions.set(session,{owner:id,until:Date.now()+1000*Math.min(token.expires_in,86400)});
      const row = db.prepare('SELECT revision,data FROM ranches WHERE owner=?').get(id);
      res.json({session,access_token:token.access_token,revision:row?.revision??0,data:JSON.parse(row?.data??'{}')});
    } catch { res.sendStatus(502); }
  });
  app.put('/api/ranch',express.json({limit:'4mb'}),(req,res)=>{
    const {data,revision} = req.body;
    const owner = res.locals.owner;
    if (!Number.isSafeInteger(revision) || !data || typeof data!=='object' || Array.isArray(data) ||
      Object.entries(data).some(([key,value])=>!/^sunmeadow_ranch_(save|settings|camera_mode)_v\d+$/.test(key) || typeof value!=='string')) return res.sendStatus(400);
    const raw = JSON.stringify(data);
    const result = revision===0
      ? db.prepare('INSERT OR IGNORE INTO ranches VALUES (?,1,?)').run(owner,raw)
      : db.prepare('UPDATE ranches SET revision=revision+1,data=? WHERE owner=? AND revision=?').run(raw,owner,revision);
    if (!result.changes) return res.sendStatus(409);
    res.json({revision:revision+1});
  });
  app.post('/api/invite',(_req,res)=>{
    const owner = res.locals.owner;
    const row = db.prepare('SELECT data FROM ranches WHERE owner=?').get(owner);
    if(!row || !JSON.parse(row.data).sunmeadow_ranch_save_v3) return res.sendStatus(404);
    for(const [key,item] of invites) if(item.owner===owner || item.until<=Date.now()) invites.delete(key);
    const code = randomBytes(9).toString('base64url');
    invites.set(code,{owner,until:Date.now()+600000});
    res.json({code});
  });
  app.get('/api/visit/:code',(req,res)=>{
    const invite = invites.get(req.params.code);
    if(!invite || invite.until<=Date.now()) return res.sendStatus(404);
    const row = db.prepare('SELECT data FROM ranches WHERE owner=?').get(invite.owner);
    try {
      const save = JSON.parse(JSON.parse(row.data).sunmeadow_ranch_save_v3);
      const layout = {};
      for(const key of ['plots','builtSites','structures','forestry','digTerrain','landPlots','trails','gateOpen','unlockedZones'])
        layout[key]=save[key];
      res.json(layout);
    } catch {res.sendStatus(404)}
  });
  app.use(express.static('dist', { extensions: ['html'] }));
  app.locals.close = ()=>db.close();
  return app;
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  activityServer({clientId:process.env.DISCORD_CLIENT_ID,secret:process.env.DISCORD_CLIENT_SECRET,
    file:process.env.RANCH_DB || 'ranches.sqlite'}).listen(Number(process.env.PORT || 3001));
}
