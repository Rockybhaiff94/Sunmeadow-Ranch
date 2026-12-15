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
    throw Error('Activity request failed');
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
        const result=await api('ranch','PUT',{revision,data:profile});
        revision=result.revision;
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
    const {code}=await limit(sdk.commands.authorize({client_id:clientId,response_type:'code',state:'',prompt:'none',scope:['identify']}),120000);
    stage='Save server unavailable';
    const result=await api('session','POST',{code});
    if(!result?.access_token || !result.session || !Number.isSafeInteger(result.revision) ||
      !result.data || typeof result.data!=='object' || Array.isArray(result.data)) throw Error();
    stage='Discord authentication failed';
    if(!await limit(sdk.commands.authenticate({access_token:result.access_token}),15000)) throw Error();
    session=result.session;
    conflict=false;
    revision=result.revision;
    profile=result.data;
    window.addEventListener('online',()=>void flush());
  }catch(error){
    profile??={};
    const code=(error as {code?:number})?.code;
    if(Number.isInteger(code)) return stage+' ('+code+')';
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
