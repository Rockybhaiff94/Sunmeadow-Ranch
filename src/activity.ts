// The normal browser game continues to use its original storage keys.
type Data = Record<string,string>;
let profile: Data | undefined;
let session = '';
let revision = 0;
let dirty = false;
let pending: Promise<void> | undefined;
let visiting = false;
let conflict = false;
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
  const response=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json','X-Ranch-Session':session},
    body:payload,keepalive:!!payload && new Blob([payload]).size<60000,signal:AbortSignal.timeout(20000)});
  if(!response.ok){
    if(response.status===409 || response.status===401) conflict=true;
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
      notice(conflict?'Sync stopped. Reopen Discord Activity before continuing.':'Save pending · reconnecting…');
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
    await limit(sdk.ready(),10000);
    stage='Discord authorization unavailable';
    const {code}=await limit(sdk.commands.authorize({client_id:clientId,response_type:'code',state:crypto.randomUUID(),prompt:'none',scope:['identify']}),60000);
    stage='Save server unavailable';
    const result=await api('session','POST',{code});
    if(!result?.access_token || !result.session || !Number.isSafeInteger(result.revision) ||
      !result.data || typeof result.data!=='object' || Array.isArray(result.data)) throw Error();
    stage='Discord authentication failed';
    if(!await limit(sdk.commands.authenticate({access_token:result.access_token}),15000)) throw Error();
    session=result.session;
    revision=result.revision;
    profile=result.data;
    window.addEventListener('online',()=>void flush());
  }catch{
    profile={};
    return stage;
  }
}

export async function connectActivity(){
  const embedded=location.hostname.endsWith('.discordsays.com') || new URLSearchParams(location.search).has('frame_id');
  if(!embedded) return;
  profile={};
  const clientId=location.hostname.match(/^(\d+)\.discordsays\.com$/)?.[1] ?? import.meta.env.VITE_DISCORD_CLIENT_ID;
  let reason:string|undefined;
  try{
    if(!clientId) reason='Missing Discord application ID';
    else {
      const {DiscordSDK}=await import('@discord/embedded-app-sdk');
      reason=await openSession(clientId,new DiscordSDK(clientId));
    }
  }catch{ reason='Discord SDK unavailable'; }
  if(reason) notice(reason+' · Temporary ranch · Progress lasts until you close or reload');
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
