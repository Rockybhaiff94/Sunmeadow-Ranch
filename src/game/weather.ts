import {Atmosphere,climate,patterns,unit,type Kind} from './climate'
import {seasons,type DayNightCycle,type Season} from './timeCycle'
import {Motes} from './motes'
import {RainField} from './rainField';
import {rainOptions, type RainOptions} from './rainOptions';
import {WetSurfaces} from './wetSurfaces';

export class WeatherSystem {
  readonly field:RainField;
  readonly surfaces=new WetSurfaces();
  options=rainOptions();
  isRaining=false;
  rainBlend=0;
  wetness=0;
  private strength=1;
  readonly motes=new Motes()
  private rainRemainingGameMin=0;
  private particlesEnabled=true;
  constructor(capacity=1330){
    this.field=new RainField(capacity);
    this.options.maxDrops=capacity;
  }
  configure(options:RainOptions){this.options=rainOptions(options)}
  setParticlesEnabled(enabled:boolean){
    this.particlesEnabled=enabled;
    if(!enabled)this.field.reset();
  }
  setRaining(active:boolean,durationGameMinutes=140,strength=1){
    this.isRaining=active;
    this.strength=Math.max(0,Math.min(1,strength));

    this.manual=true;this.rainRemainingGameMin=durationGameMinutes;this.air.forced=active?"heavy":"sunny";
  }
  toggleRain(){
    this.setRaining(!this.isRaining,150);
    return this.isRaining;
  }
  get outlook(){
    const tomorrow=Math.floor((this.clock?.totalMinutes??0)/1440)+2
    const kind=this.air.book.plans.find(p=>p.day===tomorrow)?.kind
    if(!kind)return ''
    return ({partly:'Partly cloudy',heavy:'Heavy rain',drizzle:'Light rain'} as Record<string,string>)[kind]??kind[0].toUpperCase()+kind.slice(1)
  }
  get description(){
    const a=this.air
    const label=a.snow>.05?'Snow':this.isRaining?(a.kind==='thunderstorm'&&this.rainBlend>.72?'Thunderstorm':this.rainBlend<.34?'Drizzle':this.rainBlend<.72?'Rain':'Heavy rain'):
      a.leaves>.15?'Windy':a.fog>.32?(a.darkFog>.5?'Dark fog':'Fog'):a.dust>.16?'Dusty':a.cover>.83?'Overcast':a.cover>.6?'Cloudy':a.temperature>32?'Hot':a.wind>.47?'Windy':a.humidity>.73?'Humid':a.humidity<.3?'Dry':a.cover>.3?'Partly cloudy':a.brightness<.5?'Clear':'Sunny'
    return label+' · '+Math.round(a.temperature)+'°C'
  }
  get state(){
    if(this.isRaining)return this.rainBlend<.34?'light':this.rainBlend<.72?'moderate':'heavy';
    if(this.rainBlend||this.field.group.visible)return 'stopping';
    return this.wetness?'drying':'clear';
  }
  reset(){
    this.manual=false;this.isRaining=false;const sound=this.air.thunder;this.air=new Atmosphere();this.air.thunder=sound;this.pool=this.drain=0;
    this.rainBlend=this.wetness=this.surfaces.level.value=0;
    this.field.reset();this.sync();this.motes.mesh.visible=false;
  }
  air=new Atmosphere()
  pool=0
  private drain=0
  private manual=false
  clock?:DayNightCycle
  snapshot(){
    const {thunder,...air}=this.air
    return {air:{...air,book:{...air.book,plans:air.book.plans.slice()},overrides:{...air.overrides}},pool:this.pool,drain:this.drain,wetness:this.wetness,blend:this.rainBlend,
      manual:this.manual,remaining:this.rainRemainingGameMin,strength:this.strength,raining:this.isRaining,
      season:this.clock?.season,profile:this.clock?{...this.clock.profile}:undefined}
  }
  restore(data?:ReturnType<WeatherSystem['snapshot']>){
    this.reset()
    if(!data?.air?.book?.plans||!Array.isArray(data.air.book.plans))return
    const plans=data.air.book.plans
    const day=Math.floor((this.clock?.totalMinutes??0)/1440)+1
    if(plans.length&&(!plans.some(p=>p?.day===day)||plans.some((p,i)=>
      !p||!Object.hasOwn(patterns,p.kind)||!Number.isSafeInteger(p.day)||(i>0&&p.day!==plans[i-1].day+1))))return
    Object.assign(this.air,data.air,{book:{...data.air.book,plans:plans.slice()},overrides:{...data.air.overrides}})
    this.pool=data.pool;this.drain=data.drain;this.wetness=data.wetness
    this.rainBlend=data.blend;this.manual=data.manual;this.strength=data.strength
    this.rainRemainingGameMin=data.remaining;this.isRaining=data.raining
    if(this.clock&&data.season&&data.profile&&data.profile.day>0&&data.profile.night>0&&data.profile.rise>=0&&data.profile.rise<data.profile.set&&data.profile.set<24&&Object.prototype.hasOwnProperty.call(seasons,data.season)){
      this.clock.season=data.season
      this.clock.profile={...seasons[data.season],...data.profile}
    }
    this.sync()
  }
  command(cmd:string,clock:DayNightCycle){
    const [,key,arg]=cmd.split(/\s+/),a=this.air,v=Number(arg)
    if(key==='auto'||Object.prototype.hasOwnProperty.call(patterns,key)){
      a.forced=key==='auto'?undefined:key as Kind
      a.overrides={};this.manual=false
      if(key==='fog'&&(arg==='dark'||arg==='white'))a.overrides.tone=arg==='dark'?1:0
      if(Number.isFinite(v))a.overrides.amount=unit(v)
    }else if(key==='season'&&Object.prototype.hasOwnProperty.call(seasons,arg))clock.season=arg as Season
    else if(['midnight','midday','sunrise','sunset'].includes(key)){
      const h=key==='sunrise'?clock.profile.rise:key==='sunset'?clock.profile.set:key==='midday'?12:0
      clock.setTotalMinutes(Math.floor(clock.totalMinutes/1440)*1440+h*60)
    }else if(key==='lightning')a.strike()
    else if(key==='puddle'){this.pool=unit(Number.isFinite(v)?v:1);this.drain=this.pool/climate.puddleSeconds}
    else if(key==='wet'&&Number.isFinite(v))this.wetness=unit(v)
    else if(Number.isFinite(v)&&['direction','wind','cloud','sun','temperature','humidity'].includes(key))
      a.overrides[key]=key==='direction'?v*Math.PI/180:key==='temperature'?v:unit(v)
    else if(key==='forecast')return a.book.plans.filter(p=>p.day>=Math.floor(clock.totalMinutes/1440)+1).slice(0,7).map(p=>p.day+' '+p.kind).join(', ')
    else if(key!=='status')return Object.keys(patterns).join(', ')+', auto, status, forecast'
    return [key,arg??'',a.temperature.toFixed(1)+' C',Math.round(a.humidity*100)+'% RH','wind '+a.wind.toFixed(2),'cover '+a.cover.toFixed(2),'pools '+this.pool.toFixed(2)].join(' ')
  }
  private sync(){
    this.surfaces.level.value=this.wetness*this.options.wetness
    this.surfaces.sync(this.air,this.pool,this.rainBlend)
  }
  update(dt:number,minutes:number,x:number,z:number){
    const a=this.air,opt=this.options,was=this.isRaining
    if(this.clock)a.step(dt,this.clock,this.wetness)
    if(this.manual&&(this.rainRemainingGameMin-=minutes)<=0){this.manual=false;a.forced=undefined}
    if(!this.manual)this.isRaining=a.rain>.001
    const target=this.isRaining?(this.manual?this.strength:a.rain)*opt.intensity:0
    const step=dt/opt.transition
    this.rainBlend+=Math.max(-step,Math.min(step,target-this.rainBlend))
    const r=this.rainBlend
    const evaporation=Math.max(.38,1.12+.025*(a.temperature-20)+.32*a.wind-(a.humidity-.45))
    this.wetness=unit(this.wetness+(r>0?dt*r*(1-this.wetness*(1-unit(r*1.8)))/12:-dt*evaporation/opt.drying))
    if(r>0){
      this.pool=Math.max(this.pool,Math.min(unit(r*1.5),this.pool+dt*r*r*this.wetness/climate.fillSeconds))
      this.drain=this.pool/climate.puddleSeconds
    }else this.pool=Math.max(0,this.pool-dt*this.drain)
    this.sync()
    this.motes.update(a,x,z)
    if(this.particlesEnabled&&(r||this.field.group.visible))
      this.field.update(dt,r,opt,a.x,a.z)
    return {weatherChanged:was!==this.isRaining}
  }
  dispose(){this.motes.dispose();this.field.dispose()}
}
