import type {Voice,Mood} from './voices'
import {clips} from './callOffsets'

declare const __RANCH_AUDIO__:string

type Clip=keyof typeof clips
// First choice is weighted toward the current behavior.
const calls:Record<Voice,Partial<Record<Mood,Clip[]>> & {idle:Clip[]}>={
 cow:{idle:['moo','dryMoo','barn','longMoo'],alert:['longMoo','barn','moo'],content:['dryMoo','moo','barn'],run:['barn','dryMoo']},
 goat:{idle:['goat','bleat','kid','stutter'],alert:['stutter','bleat'],content:['kid','goat']},
 pig:{idle:['grunt','oink','grumble'],alert:['grumble','oink'],content:['oink','grunt'],drink:['drink']},
 horse:{idle:['neigh','snort','whinny'],alert:['alarm','neigh'],content:['snort','whinny'],run:['whinny','snort']},
 dog:{idle:['yip','whine','bark','play'],alert:['growl','bark'],run:['pant','play'],content:['play','yip','whine']},
 chicken:{idle:['cluck','hen'],alert:['hen','cluck']},
 rooster:{idle:['crowShort','cluck'],dawn:['dawn']},
 hoof:{idle:['step'],run:['gallop']},
 sheep:{idle:['sheep']},duck:{idle:['quack']},Crow:{idle:['caw']},Pigeon:{idle:['coo']},Sparrow:{idle:['chirp']}
}

export class RanchCalls{
 bank?:AudioBuffer
 private history=new Map<string,{until:number,clip:Clip}>()
 async load(ctx:AudioContext){
   try{
     const embedded=typeof __RANCH_AUDIO__==='string' && __RANCH_AUDIO__
     let bytes:ArrayBuffer
     if(embedded){
       const raw=atob(embedded)
       const data=new Uint8Array(raw.length)
       for(let i=0;i<raw.length;i++)data[i]=raw.charCodeAt(i)
       bytes=data.buffer
     }else{
       const response=await fetch('/assets/ranch-calls/voices.wav')
       if(!response.ok)return
       bytes=await response.arrayBuffer()
     }
     const bank=await ctx.decodeAudioData(bytes)
     if(bank.duration>=clips.chirp[0]+clips.chirp[1])this.bank=bank
   }catch{ /* Source-only builds retain the original synthesized calls. */ }
 }
 reserve(voice:Voice,id:string,mood:Mood,now:number,speed:number,fallbackDuration?:number){
   const key=voice+'/'+id
   const last=this.history.get(key)
   if(last && last.until>now)return
   const busy=new Set<Clip>()
   let count=0
   for(const [other,entry] of this.history){
     if(entry.until+90<now)this.history.delete(other)
     if(entry.until>now && other.startsWith('hoof/')===(voice==='hoof')){
       busy.add(entry.clip)
       count++
     }
   }
   if(count>=12)return
   const options=calls[voice][mood]??calls[voice].idle
   const free=options.filter(c=>!busy.has(c))
   const pool=free.length?free:options
   const fresh=pool.filter(c=>c!==last?.clip)
   const choices=fresh.length?fresh:pool
   const clip=choices[Math.random()<.45?0:Math.floor(Math.random()*choices.length)]
   const [offset,duration]=clips[clip]
   this.history.set(key,{clip,until:now+(voice==='hoof'?.065:(fallbackDuration??duration)/speed)})
   return {offset,duration}
 }
}
