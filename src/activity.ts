// The normal browser game continues to use its original storage keys.
type Data = Record<string,string>;
let profile: Data | undefined;
let session = '';
let revision = 0;
let dirty = false;
let pending: Promise<void> | undefined;
let visiting = false;
let conflict = false;
let sdk: import('@discord/embedded-app-sdk').DiscordSDK | undefined;
let signInIssue='';
let activitySessionId = '';
let lastHeartbeatCoins = 0;
let walletSeq = 0;
let heartbeatTimer: number | undefined;
let maintenanceNotice = '';
export type RanchSyncPatch = {
  serverCoins: number;
  baseCoinsSent: number;
  walletSeq: number;
  appliedDeliveries: Array<{ id: string; kind: string; payload: Record<string, unknown> }>;
  pendingDeliveryCount: number;
};
let onSyncPatch: ((patch: RanchSyncPatch) => void) | undefined;
export const setRanchSyncHandler = (fn: ((patch: RanchSyncPatch) => void) | undefined) => {
  onSyncPatch = fn;
};
export const maintenanceMessage = () => maintenanceNotice;
export const activityIssue=()=>signInIssue;
export const cloudWebsite=()=>['sunmeadow-ranch.vercel.app','sunmeadow-ranch.itsalex0ff.workers.dev'].includes(location.hostname);
export const inActivity = () => profile !== undefined;
export const hasCloudSession = () => !!session;
export const temporaryActivity = () => inActivity() && !session;
export const isVisiting = () => visiting;

function notice(message:string){
  const el=document.getElementById('activity-status');
  if(el) el.textContent=message;
}

async function api(path:string, method='GET',body?:unknown){
  const payload=JSON.stringify(body);
  const response=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json','X-Ranch-Session':path==='browser'?'browser':session},
    body:payload,keepalive:!!payload && new Blob([payload]).size<60000,signal:AbortSignal.timeout(20000)});
  if(!response.ok){
    if(path==='ranch' && [409,401,413,400].includes(response.status)) conflict=true;
    const errPayload=await response.json().catch(()=>null) as {error?:unknown} | null;
    const detail=typeof errPayload?.error==='string' ? errPayload.error : '';
    throw Object.assign(Error('Activity request failed'),{code:response.status,detail});
  }
  return response.json();
}

export async function flush(){
  if(pending) return pending;
  if(!session || !dirty || visiting || conflict) return;
  pending=(async()=>{
    try{
      while(dirty){
        dirty=false;
        notice('Saving…');
        const rawSave = profile?.sunmeadow_ranch_save_v3;
        let sentCoins = lastHeartbeatCoins;
        if (rawSave) {
          try {
            const p = JSON.parse(rawSave) as { coins?: number };
            if (typeof p.coins === 'number') sentCoins = Math.round(p.coins);
          } catch { /* ignore */ }
        }
        const result=await api('ranch','PUT',{revision,baseWalletSeq:walletSeq,data:profile});
        revision=result.revision;
        if (typeof result.serverCoins === 'number') {
          lastHeartbeatCoins = result.serverCoins;
          walletSeq = typeof result.walletSeq === 'number' ? result.walletSeq : walletSeq;
          if (profile?.sunmeadow_ranch_save_v3) {
            try {
              const p = JSON.parse(profile.sunmeadow_ranch_save_v3) as Record<string, unknown>;
              p.coins = result.serverCoins;
              profile.sunmeadow_ranch_save_v3 = JSON.stringify(p);
            } catch { /* ignore */ }
          }
          onSyncPatch?.({
            serverCoins: result.serverCoins,
            baseCoinsSent: sentCoins,
            walletSeq,
            appliedDeliveries: Array.isArray(result.appliedDeliveries) ? result.appliedDeliveries : [],
            pendingDeliveryCount: Number(result.pendingDeliveryCount ?? 0),
          });
        }
      }
      notice('');
    }catch{
      dirty=true;
      notice(conflict?'Sync stopped. Reopen the ranch before continuing.':'Save pending · reconnecting…');
      if(!conflict) window.setTimeout(()=>void flush(),5000);
    }finally{ pending=undefined; }
  })();
  return pending;
}

function changed(){
  if(!session) return;
  if(!dirty) {
    dirty=true;
    queueMicrotask(()=>void flush());
  }
}
export const ranchStorage={
  getItem(key:string){return profile ? profile[key]??null : localStorage.getItem(key)},
  setItem(key:string,value:string){
    if(!profile) return localStorage.setItem(key,value);
    if(visiting || profile[key]===value) return;
    profile[key]=value;
    changed();
  },
  removeItem(key:string){
    if(!profile) return localStorage.removeItem(key);
    if(visiting) return;
    delete profile[key];
    changed();
  }
};

export async function openSession(clientId:string, sdk:Pick<import('@discord/embedded-app-sdk').DiscordSDK,'ready'|'commands'>){
  let stage='Discord handshake timed out';
  let timer:ReturnType<typeof setTimeout> | undefined;
  async function limit<T>(work:Promise<T>,ms:number){
    try {
      return await Promise.race([work,new Promise<never>((_,reject)=>{
        timer=setTimeout(()=>reject(Error('Timeout')),ms);
      })]);
    } finally {clearTimeout(timer);}
  }
  try{
    await limit(sdk.ready(),20000);
    stage='Discord authorization unavailable';
    let code:string;
    try{
      ({code}=await limit(sdk.commands.authorize({client_id:clientId,response_type:'code',state:'',prompt:'none',scope:['identify']}),120000));
    }catch(authError){
      const authCode=(authError as {code?:number})?.code;
      const authMsg=typeof (authError as {message?:unknown})?.message==='string' ? (authError as {message:string}).message : '';
      // If silent authorize (prompt: 'none') fails for missing consent/prompt handling, fall back to interactive prompt.
      if(authCode!==5000 || /redirect_uri|invalid_client|unauthorized_client|invalid_scope|access_denied|cancel|declin|reject/i.test(authMsg)){
        throw authError;
      }
      ({code}=await limit(sdk.commands.authorize({client_id:clientId,response_type:'code',state:'',scope:['identify']}),120000));
    }
    stage='Save server unavailable';
    const result=await api('session','POST',{code});
    if(!result?.access_token || !result.session || !Number.isSafeInteger(result.revision) ||
      !result.data || typeof result.data!=='object' || Array.isArray(result.data)) throw Error();
    stage='Discord authentication failed';
    if(!await limit(sdk.commands.authenticate({access_token:result.access_token}),15000)) throw Error();
    session=result.session;
    conflict=false;
    revision=result.revision;
    walletSeq=Number(result.walletSeq??0);
    lastHeartbeatCoins=Number(result.serverCoins??0);
    profile=result.data;
    startActivityHeartbeat();
    window.addEventListener('online',()=>void flush());
  }catch(error){
    profile??={};
    const err=error as {code?:number;message?:unknown;detail?:unknown};
    const code=err?.code;
    const rawDetail=typeof err?.detail==='string' ? err.detail.trim()
      : (Number.isInteger(code) && typeof err?.message==='string' ? err.message.trim() : '');
    if(code===5000 && /redirect_uri/i.test(rawDetail)){
      return stage+' (5000: add https://127.0.0.1 under OAuth2 Redirects in Discord Developer Portal)';
    }
    if(Number.isInteger(code)) return rawDetail ? `${stage} (${code}: ${rawDetail})` : `${stage} (${code})`;
    return stage;
  }
}

export async function connectActivity(){
  const embedded=location.hostname.endsWith('.discordsays.com') || new URLSearchParams(location.search).has('frame_id');
  if(!embedded){
    if(!cloudWebsite()) return;
    const saved=await api('browser','POST');
    if(!saved?.data || !Number.isSafeInteger(saved.revision)) throw Error('Save service unavailable');
    session='browser';
    revision=saved.revision;
    walletSeq=Number(saved.walletSeq??0);
    lastHeartbeatCoins=Number(saved.serverCoins??0);
    profile=saved.data;
    // Only bootstrap a new Vercel profile. Never replace an existing cloud ranch.
    if(revision===0 && location.hostname==='sunmeadow-ranch.vercel.app'){
      try{
        for(const key of ['sunmeadow_ranch_save_v3','sunmeadow_ranch_settings_v8','sunmeadow_ranch_camera_mode_v8']){
          const value=localStorage.getItem(key);
          if(value) ranchStorage.setItem(key,value);
        }
      }catch{ /* Browser storage may be disabled. */ }
    }
    startActivityHeartbeat();
    window.addEventListener('online',()=>void flush());
    return;
  }
  profile??={};
  const clientId=location.hostname.match(/^(\d+)\.discordsays\.com$/)?.[1] ?? import.meta.env.VITE_DISCORD_CLIENT_ID;
  let reason:string|undefined;
  try{
    if(!clientId) reason='Missing Discord application ID';
    else {
      const {DiscordSDK}=await import('@discord/embedded-app-sdk');
      sdk??=new DiscordSDK(clientId);
      reason=await openSession(clientId,sdk);
    }
  }catch{ reason='Discord SDK unavailable'; }
  signInIssue=reason??'';
  notice('');
}

export async function invite(){
  await flush();
  if(dirty || conflict) throw Error();
  return (await api('invite','POST')).code as string;
}

export async function visit(code:string){
  const layout=await api('visit/'+encodeURIComponent(code.trim()));
  await flush();
  if(!profile || dirty || conflict || !Array.isArray(layout.plots)) throw Error();
  const snapshot={...layout,version:8,coins:0,inventorySlots:[],totalMinutes:540,cityCenterZ:450,
    playerX:0,playerZ:0,tutorialDismissed:true};
  visiting=true;
  profile={...profile,sunmeadow_ranch_save_v3:JSON.stringify(snapshot)};
  notice('Visiting · changes won’t save');
}

function sendEndKeepalive(){
  if(!session || !activitySessionId) return;
  const sid = activitySessionId;
  activitySessionId = '';
  try{
    fetch('/api/activity/end',{
      method:'POST',
      headers:{'Content-Type':'application/json','X-Ranch-Session':session==='browser'?'browser':session},
      body:JSON.stringify({sessionId:sid}),
      keepalive:true,
    }).catch(()=>{});
  }catch{ /* ignore unload fetch issues */ }
}

export function startActivityHeartbeat(){
  if(!session || typeof window === 'undefined' || typeof window.setInterval !== 'function' || heartbeatTimer !== undefined) return;
  void api('activity/start','POST',{clientVersion:'web'}).then(res=>{
    if(res?.maintenance){
      maintenanceNotice = String(res.reason || 'Maintenance in progress');
      notice(maintenanceNotice);
      return;
    }
    if(typeof res?.sessionId === 'string') activitySessionId = res.sessionId;
  }).catch(()=>{ /* ignore transient startup errors */ });

  heartbeatTimer = window.setInterval(()=>{
    if(!session || !activitySessionId) return;
    if(typeof document !== 'undefined' && document.hidden) return;
    void api('activity/heartbeat','POST',{sessionId:activitySessionId}).then(res=>{
      if(res && res.active === false){
        void api('activity/start','POST',{clientVersion:'web'}).then(r=>{
          if(typeof r?.sessionId === 'string') activitySessionId = r.sessionId;
        }).catch(()=>{});
      } else if(typeof res?.walletSeq === 'number' && res.walletSeq > walletSeq && !dirty && onSyncPatch){
        const deltaPrev = lastHeartbeatCoins;
        lastHeartbeatCoins = Number(res.serverCoins ?? deltaPrev);
        walletSeq = res.walletSeq;
        onSyncPatch({
          serverCoins: lastHeartbeatCoins,
          baseCoinsSent: deltaPrev,
          walletSeq,
          appliedDeliveries: [],
          pendingDeliveryCount: Number(res.pendingDeliveryCount ?? 0),
        });
      }
    }).catch(()=>{ /* retry on next tick */ });
  }, 60_000);

  window.addEventListener('pagehide', sendEndKeepalive);
}

export function reportActivityMilestone(milestoneKey:string,label:string,detail=''){
  if(!session) return;
  void api('activity/event','POST',{milestoneKey,label,detail}).catch(()=>{});
}

export async function createWebDiscordLinkCode(){
  if(!session) throw Error('Cloud session required');
  return api('link/create','POST') as Promise<{code:string;expiresAt:number}>;
}
