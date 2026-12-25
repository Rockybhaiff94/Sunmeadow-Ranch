import type {AnimalId} from './animalLogic';
import type {Species} from './birds';

export type Voice=AnimalId|Species|'rooster'|'hoof';
export type Mood='idle'|'alert'|'content'|'run'|'dawn'|'drink';
// Each syllable has onset, length, start/peak/end pitch, breath, tremolo and resonance.
type Note=[number,number,number,number,number,number,number,number];
const calls:Record<Voice,Note[][]>={
 dog:[
  [[0,.24,175,315,101,.36,0,820],[.32,.19,193,284,112,.41,0,740]],
  [[0,.73,92,78,67,.48,29,390]],
  [[0,.43,460,690,508,.07,6,1370],[.54,.32,475,626,425,.09,5,1240]],
  [[0,1.53,236,504,345,.06,5,920]]],
 pig:[
  [[0,.27,114,158,87,.52,24,545],[.36,.24,96,137,79,.48,21,550]],
  [[0,.51,440,1090,552,.32,22,2020]],
  [[0,.36,78,91,72,.83,19,310]]],
 sheep:[
  [[0,1.11,241,314,189,.12,9,1140]],
  [[0,.55,295,414,266,.17,12,1280],[.68,.35,302,371,234,.12,9,1030]],
  [[0,.62,201,247,165,.09,7,810]]],
 goat:[
  [[0,.64,320,521,288,.18,14,1650]],
  [[0,.28,402,632,450,.18,15,1800],[.34,.44,378,575,281,.16,13,1540]],
  [[0,.44,290,380,245,.12,11,1110]]],
 cow:[
  [[0,1.84,91,156,84,.09,4,470]],
  [[0,1.39,126,237,109,.21,5,735]],
  [[0,.94,83,102,70,.15,4,288]]],
 horse:[
  [[0,.46,318,874,755,.09,5,1860],[.42,1.29,755,673,212,.22,9,1270]],
  [[0,.65,93,117,69,.92,23,530]],
  [[0,.68,178,219,112,.31,14,530]]],
 chicken:[
  [[0,.11,516,708,297,.24,0,1420],[.16,.12,491,658,258,.26,0,1330],[.37,.15,533,691,278,.21,0,1320]],
  [[0,.41,502,968,491,.32,15,2070],[.48,.13,585,788,357,.22,0,1650]],
  [[0,.29,359,408,268,.18,21,870]]],
 rooster:[
  [[0,.19,423,646,549,.16,0,1400],[.22,.16,535,715,637,.13,0,1510],[.4,.31,653,864,757,.15,0,1810],[.74,.17,621,706,605,.14,0,1480],[.93,1.12,647,801,429,.23,7,1690]],
  [[0,.29,530,795,416,.25,13,1740],[.37,.22,470,642,351,.23,0,1410]],
  [[0,.17,355,436,218,.2,0,1100],[.22,.14,327,404,242,.2,0,1090]]],
 duck:[
  [[0,.32,218,338,142,.4,27,1050],[.39,.23,198,275,131,.46,26,925]],
  [[0,.18,241,325,176,.47,29,1190],[.24,.16,223,303,157,.42,26,1090],[.46,.23,205,257,135,.44,24,960]],
  [[0,.33,155,202,125,.67,25,650]]],
 Pigeon:[
  [[0,.18,303,379,320,.03,0,370],[.23,.52,353,486,318,.04,5,460],[.81,.26,278,305,239,.04,0,305]],
  [[0,.44,290,384,270,.07,15,350],[.52,.38,241,298,224,.04,4,290]]],
 Crow:[
  [[0,.43,409,591,309,.4,33,1390],[.6,.46,417,545,272,.43,31,1260]],
  [[0,.65,288,424,216,.47,24,923]]],
 Sparrow:[
  [[0,.105,2870,4760,3610,.02,0,3950],[.15,.09,3540,5060,3190,.02,0,4300],[.35,.13,2930,4480,2700,.03,0,3670]],
  [[0,.15,4290,5100,2750,.02,0,4070],[.21,.12,3170,4250,3790,.02,0,3920]]],
 hoof:[[[0,.135,218,135,65,.4,0,810]],[[0,.11,272,173,76,.46,0,1220]]]
};

export function personality(id:string){
 let seed=2166136261;
 for(const c of id)seed=Math.imul(seed^c.charCodeAt(0),16777619);
 seed=Math.imul(seed^(seed>>>16),0x45d9f3b);
 return {pitch:.83+(seed&255)*.00135,pace:.91+((seed>>>8)&255)*.00074,
   chatter:.72+((seed>>>16)&255)*.0022,preferred:seed>>>24};
}
export function phrase(voice:Voice,mood:Mood,id:string,random=Math.random()){
 const count=calls[voice].length;
 if(mood==='dawn')return 0;
 if(voice==='hoof')return mood==='run'?1:0;
 if(mood==='alert'||mood==='run')return 1;
 if(mood==='content'&&count>2)return 2;
 return random<.5?personality(id).preferred%count:Math.floor((random-.5)*2*count)%count;
}

// Pulsed glottal source and turbulent airflow through a damped vocal resonance.
// Render at a fixed rate once per phrase, then let Web Audio resample each voice.
export const rate=24000;
export function renderCall(voice:Voice,index:number){
 const notes=calls[voice][index],tau=2*Math.PI;
 const pcm=new Float32Array(Math.ceil(rate*Math.max(...notes.map(n=>n[0]+n[1]))));
 let seed=931+index;
 for(const [start,len,f0,peak,end,air,pulse,hz] of notes){
  let phase=0,low=0,band=0,rough=0;
  const k=2*Math.sin(Math.PI*hz/rate),hoof=voice==='hoof';
  for(let i=0;i<len*rate;i++){
   seed=(Math.imul(1664525,seed)+1013904223)>>>0;
   const noise=seed/2147483648-1,t=i/rate,u=t/len;
   rough+=.085*(noise-rough);
   const flutter=Math.sin(tau*pulse*t+.48*Math.sin(t*16));
   const f=u<.34?f0+(peak-f0)*Math.sin(u/.34*1.571):peak+(end-peak)*((u-.34)/.66)**1.42;
   phase+=tau*f/rate*(1+rough*air*.32+.036*flutter);
   const sine=Math.sin(phase);
   const source=voice==='Pigeon'||voice==='Sparrow'?sine:
     Math.tanh(2.5*(sine+.51*Math.sin(2*phase)+.24*Math.sin(3*phase)));
   const breath=noise*air*(hoof?Math.exp(-u*14):1);
   const excitation=source*(1-air)+breath;
   low+=k*band;
   band+=k*(excitation-low-.31*band);
   const env=hoof?Math.exp(-u*5.8):Math.min(1,t/Math.min(.044,len*.14))*(1-u**3)*(.8+.2*flutter);
   const sample=hoof?sine*.6+breath+Math.sin(phase*3.7)*.31:excitation*.53+band*.61;
   pcm[Math.round(start*rate)+i]+=env*Math.tanh(sample);
  }
 }
 return pcm;
}

export function morning(dayMinutes:number){
 const m=dayMinutes%1440;
 return m>=345&&m<540?Math.floor(dayMinutes/1440):-1;
}
