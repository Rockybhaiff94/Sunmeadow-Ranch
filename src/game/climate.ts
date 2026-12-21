import type {DayNightCycle,Season} from './timeCycle'

// weight, afternoon Celsius, relative humidity, wind, cover, rain
export const patterns={
 snow:[3,0,.87,.32,.8,0],
 sunny:[32,24,.46,.13,.09,0], partly:[16,23,.52,.26,.42,0],
 cloudy:[10,21,.64,.3,.69,0], overcast:[6,20,.73,.32,.94,0],
 hot:[6,37,.23,.15,.05,0], dry:[7,29,.21,.32,.16,0],
 dusty:[5,28,.19,.84,.29,0], windy:[8,22,.42,.85,.36,0],
 humid:[6,28,.88,.14,.55,0], fog:[4,17,.97,.07,.68,0],
 drizzle:[6,20,.83,.23,.87,.23], rain:[5,19,.88,.43,.96,.58],
 heavy:[2,18,.92,.67,1,.85], thunderstorm:[1,19,.94,.96,1,1]
}
export type Kind=keyof typeof patterns
export const climate={
 // Illustrated lighting and weather effects. Colours are sRGB, times are seconds.
 art:{
   warm:0xffe6bd,cloud:0xc5cdd3,rain:0x93adc9,storm:0x677697,mist:0xe0e6e5,snow:0xdbeeff,
   cloudLoss:.21,rainLoss:.16,nightStormLoss:.36,snowBounce:.42,snowWash:.31,snowHaze:.64,cloudWash:.11,flakeSize:.33,leafSize:.38,leafColor:0xbfa346,shadowSoftness:3,
   fade:5,flakes:400,phoneFlakes:180,leafCount:44,fallSpeed:2.3,
   snowWind:.043,rustle:.034,rainVolume:.075,fadeAudio:.4,
   followRain:2.8,stormParents:['cloudy','overcast']
 },
 darkMorningChance:.33,lightningMin:10,lightningMax:41,history:10,ahead:14,repeat:.25,maxDays:3,stormGap:9,heavyGap:4,sunshower:.035,
 start:550,end:850,minDuration:230,maxDuration:520,
 tempMin:-20,tempMax:46,temperatureSeconds:34,humiditySeconds:27,
 windSeconds:15,cloudSeconds:10,puddleSeconds:8,fillSeconds:15,
 shadow:.19,dust:1,fog:1,tree:.11,cloudSpeed:1,ambient:1,
 overrides:{} as Partial<Record<Season,{weights?:Partial<Record<Kind,number>>,duration?:number}>>
}
export const unit=(x:number)=>Math.max(0,Math.min(1,x))
const smooth=(x:number)=>unit(x)**2*(3-2*unit(x))
const wet=(k:Kind)=>patterns[k][5]>0
export function calendar(seed=Math.random()*4294967296>>>0){
 return {seed,plans:[] as {day:number,kind:Kind,start:number,end:number,angle:number,amount:number,shower:boolean}[]}
}
export function plan(book:ReturnType<typeof calendar>,day:number,season:Season){
 const list=book.plans,c=climate,o=c.overrides[season]
 const rand=()=> (book.seed=(Math.imul(book.seed,1664525)+1013904223)>>>0)/4294967296
 while(!list.length||list[list.length-1].day<day+c.ahead){
   const last=list[list.length-1],prev=last?.kind
   const recent=(n:number,k:Kind)=>list.slice(-n).some(p=>p.kind===k)
   const choices=Object.keys(patterns) as Kind[]
   const weights=choices.map(k=>{
     if(!last)return k==='sunny'?1:0
     if(k==='thunderstorm'&&(!c.art.stormParents.includes(prev)||recent(c.stormGap,k)))return 0
     if(patterns[k][5]>=.8&&(recent(c.heavyGap,'heavy')||recent(c.heavyGap,'thunderstorm')))return 0
     // Moist fronts can linger for two days. A second day can only be light or normal rain.
     if(wet(k)&&['hot','dry','dusty','snow'].includes(prev))return 0
     if(k==='snow'&&!['overcast','cloudy','fog','snow'].includes(prev))return 0
     if(prev==='snow'&&!['snow','cloudy','overcast','fog','partly'].includes(k))return 0
     if(wet(prev)&&wet(k)){
       if(patterns[k][5]>.6||wet(list[list.length-2].kind))return 0
       return (o?.weights?.[k]??patterns[k][0])*c.art.followRain
     }
     if(wet(prev)&&!['cloudy','partly','humid','fog','overcast'].includes(k))return 0
     if(k==='dusty'&&!['dry','hot','windy','dusty'].includes(prev))return 0
     if(list.length>=c.maxDays&&list.slice(-c.maxDays).every(p=>p.kind===k))return 0
     const boost=wet(k)&&['overcast','humid','cloudy'].includes(prev)?2.6:1
     return (o?.weights?.[k]??patterns[k][0])*boost*(recent(3,k)?.55:1)
   })
   let roll=rand()*weights.reduce((a,b)=>a+b,0)
   const kind=prev&&!wet(prev)&&weights[choices.indexOf(prev)]&&rand()<c.repeat?prev:choices[weights.findIndex(w=>(roll-=w)<0)]??'partly'
   const start=c.start+rand()*(c.end-c.start)
   const duration=(c.minDuration+rand()*(c.maxDuration-c.minDuration))*(o?.duration??1)
   list.push({day:last?last.day+1:day,kind,start,end:Math.min(1410,start+duration),angle:rand()*Math.PI*2,amount:.35+.65*rand(),shower:kind==='drizzle'&&rand()<c.sunshower})
   if(list.length>c.history+c.ahead+1)list.shift()
 }
 return list.find(p=>p.day===day)!
}

export class Atmosphere {
 book=calendar()
 forced?:Kind
 overrides:Record<string,number>={}
 kind:Kind='sunny'
 cover=.09; sun=1; temperature=20; humidity=.48; wind=.13; angle=0
 x=0;z=0;fog=0;dust=0;rain=0;time=0;driftX=0;driftZ=0
 snow=0;leaves=0;cloudShade=0
 darkFog=0;storm=0
 brightness=1;flash=0;strikeIn=9;thunderIn=-1;distance=0
 thunder?: (distance:number)=>void
 strike(){
   this.flash=1;this.distance=.15+Math.random()*.85
   this.thunderIn=this.distance*5;this.strikeIn=climate.lightningMin+Math.random()*(climate.lightningMax-climate.lightningMin)
 }
 step(dt:number,clock:DayNightCycle,moisture:number){
   const c=climate,m=clock.totalMinutes%1440,h=clock.visualHour
   const p=plan(this.book,Math.floor(clock.totalMinutes/1440)+1,clock.season)
   const k=this.kind=this.forced??p.kind
   const [,temp,rh,breeze,cloud,precip]=patterns[k]
   const o=this.overrides,day=smooth((h-5)/9)*(1-smooth((h-15)/8))
   this.brightness=.18+.82*smooth((h-5)/3)*(1-smooth((h-17)/3))
   const approach=this.forced?1:smooth((m-p.start+235)/200)*(1-smooth((m-p.end-15)/195))
   const envelope=this.forced?1:smooth((m-p.start)/115)*smooth((p.end-m)/95)
   const shower=!this.forced&&p.shower
   const blend=(a:number,b:number,t:number)=>a+(b-a)*(-Math.expm1(-dt/t))
   this.time+=dt
   const angle=(o.direction??p.angle)
   this.angle+=Math.atan2(Math.sin(angle-this.angle),Math.cos(angle-this.angle))*(-Math.expm1(-dt/35))
   this.wind=blend(this.wind,o.wind??breeze*(.55+.45*(precip?envelope:day)),c.windSeconds)
   const gust=this.wind*(.94+.13*Math.sin(this.time*.65)+.07*Math.sin(this.time*1.72))
   this.x=Math.cos(this.angle)*gust;this.z=Math.sin(this.angle)*gust
   this.driftX+=dt*this.x;this.driftZ+=dt*this.z
   this.cover=blend(this.cover,o.cloud??(shower?.33:precip?.48+(cloud-.48)*approach:cloud),c.cloudSeconds)
   this.sun=o.sun??unit(1.08-this.cover**1.8*1.13)
   this.rain=precip*envelope*(shower||o.cloud!==undefined?1:smooth((this.cover-.71)/.13))
   this.temperature=blend(this.temperature,o.temperature??Math.max(c.tempMin,Math.min(c.tempMax,
     temp+(k==="snow"?0:clock.profile.temp)-8*(1-day)+this.sun*day*2-this.wind*2-3*this.rain)),k==="snow"?6:c.temperatureSeconds)
   this.humidity=blend(this.humidity,o.humidity??unit(rh+clock.profile.rh+moisture*.09+this.rain*.13-(this.temperature-22)*.005-this.wind*.045),c.humiditySeconds)
   const amount=o.amount??(this.forced?1:p.amount)
   this.fog=blend(this.fog,k==='fog'?amount*(this.forced?1:1-.75*day):Math.max(0,this.humidity-.72)*.8,12)
   this.dust=blend(this.dust,(k==='dusty'||k==='dry')?amount*smooth((gust-.24)/.5)*(1-moisture)*unit((.6-this.humidity)*4):0,4)
   // Derive a stable choice from the saved plan without advancing the forecast RNG.
   const darkDay=(p.angle*137%1)<c.darkMorningChance
   const morning=smooth((h-4.5)/1.5)*(1-smooth((h-9)/2))
   const tone=o.tone??(darkDay?morning:0)
   this.darkFog=blend(this.darkFog,k==='fog'?tone:0,10)
   this.storm=blend(this.storm,k==='thunderstorm'?approach:0,9)
   this.snow=blend(this.snow,k==='snow'&&this.temperature<3?smooth((3-this.temperature)/3)*amount:0,c.art.fade)
   this.leaves=blend(this.leaves,k==='windy'?smooth((this.wind-.24)/.43):0,c.art.fade)
   this.cloudShade=smooth((this.cover-.22)/.6)
   this.flash*=Math.exp(-dt*8)
   if(this.thunderIn>0&&(this.thunderIn-=dt)<=0)this.thunder?.(this.distance)
   if(k==='thunderstorm'&&this.rain>.72&&(this.strikeIn-=dt)<=0)this.strike()
 }
}
