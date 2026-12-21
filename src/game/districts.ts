import * as T from 'three';
import type {StreetKit,CityBuilding} from './city';
import type {MaterialLibrary} from './materials';
import {MarketPen} from './marketPen';
import {buildVehicleModel} from './vehicles';

const red=0xc74732, blue=0x376081, gold=0xedac37, milk=0xfff0cc, wood=0x93502c,
  dark=0x433b38, glass=0x74b4c6, path=0xdcb78a, grass=0x6e9b39, leaf=0x437a39;
const colors=[red,blue,0x368879,gold,0xdc7794];
function fence(k:StreetKit,x:number,z:number,n:number,vertical=false,c=wood){
 const w=vertical?.16:n,d=vertical?n:.16;
 for(const y of [.42,1]) k.box(x,y,z,w,.18,d,c);
 const count=Math.ceil(n/2.25);
 for(let i=0;i<=count;i++){
  const a=n*(i/count-.5);
  k.box(x+(vertical?0:a),.67,z+(vertical?a:0),.24,1.34,.24,c)
 }
 k.solid(x,z,w,d,'fence')
}
function bed(k:StreetKit,x:number,z:number,n=4){
 k.box(x,.23,z,n,.46,1,wood); k.solid(x,z,n,1,'flowers');
 for(let i=0;i<n*2;i++){
  const a=x-n/2+.25+i*.5;
  k.fruit(a,.59,z,.42,i%2?grass:leaf)
  k.fruit(a,.96,z+Math.sin(i)*.18,.21,[gold,0xee7692,milk,red][i%4])
 }
}
function tree(k:StreetKit,x:number,z:number,pink=false){
 k.round(x,1.75,z,.28,3.5,wood);k.solid(x,z,.6,.6,'tree')
 k.fruit(x,3.5,z,2.08,pink?0xda7198:leaf)
 for(let i=0;i<5;i++)k.fruit(x+1.28*Math.sin(i*1.257),4.19+.36*Math.sin(i*4),z+1.28*Math.cos(i*1.257),1.36,pink?(i%2?0xfda7bf:0xffc5c4):(i%2?0x83ad35:0x619739))
 k.fruit(x,5.22,z,1.46,pink?0xffb5ca:0xa1bf46)
}
function bench(k:StreetKit,x:number,z:number){
 for(const s of [-1,1])k.box(x+s,.32,z,.18,.64,.83,dark);
 k.box(x,.63,z,2.7,.19,.85,wood);k.box(x,1,z-.4,2.7,.68,.16,wood);k.solid(x,z,2.7,.9,'seat')
}
function lamp(k:StreetKit,x:number,z:number){
 k.lamps.push({x,z})
 k.round(x,1.8,z,.115,3.6,dark);k.round(x,.28,z,.28,.56,dark);
 k.round(x,3.8,z,.35,.88,k.mats.lanternGlow);k.round(x,4.29,z,.48,.14,blue);
 k.round(x,3.36,z,.39,.12,blue)
 for(const side of [-1,1])k.box(x+.34*side,3.8,z,.055,.85,.07,dark)
 k.round(x,.6,z,.18,.1,gold)
 k.fruit(x,4.5,z,.21,gold);k.solid(x,z,.4,.4,'lamp')
}
function canopy(k:StreetKit,x:number,z:number,c:number){
 for(let i=-3;i<=3;i++)k.box(x+i*.64,2.79,z,.645,.21,3,i%2?milk:c,.16)
 for(const s of [-1,1])k.box(x+s*1.94,1.33,z,.14,2.66,.14,wood)
 k.box(x,.59,z,4,1.16,2,wood);k.solid(x,z,4.1,2,'stall')
 for(let n=-3;n<=3;n++)k.fruit(x+n*.5,1.28,z,.26,n%2?gold:c)
}
function cafe(k:StreetKit,x:number,z:number,c:number){
 k.round(x,.84,z,1,.16,wood);k.round(x,1.8,z,.1,3.6,dark)
 k.shape(k.mats.geo.cone(1,1,8),x,3.39,z,2.16,1,2.16,c)
 for(let j=0;j<4;j++){
  const a=j*Math.PI/2;
  k.box(x+.98*Math.sin(a),3.42,z+.98*Math.cos(a),.53,.09,2.22,milk,.45,a)
  k.round(x+1.47*Math.sin(a),.35,z+1.47*Math.cos(a),.41,.7,wood)
 }
 k.solid(x,z,3.3,3.3,'patio')
}
function plot(k:StreetKit,x:number,z:number,w:number,d:number){
 k.box(x,.056,z,w,.11,d,0x91603e)
 for(let j=1;j<w;j+=1.45){
  k.box(x-w/2+j,.15,z,.84,.22,d,0x774429)
  for(let a=1;a<d;a+=1.35){
   const px=x-w/2+j,pz=z-d/2+a
   k.fruit(px,.49,pz,.56,j%3<1.5?leaf:grass)
   k.fruit(px+.23,.74,pz+.23,.23,a%3>1.5?gold:red)
  }
 }
}
function car(k:StreetKit,x:number,z:number,c:number,van=false){
 k.box(x,.87,z,2.32,1.04,4.5,c);k.box(x,1.71,z-.25,2.12,.85,2.8,blue)
 k.box(x,2.18,z-.25,2.21,.16,2.9,c)
 if(van)k.box(x,1.91,z-.93,2.39,2.24,2.96,c)
 for(const s of [-1,1]){
  for(const t of [-1,1])k.box(x+s*1.09,.4,z+t*1.51,.32,.8,.84,dark)
  k.box(x+s*.76,1,z+2.28,.48,.26,.08,milk)
 }
 k.solid(x,z,2.47,4.55,'parked')
}
function parking(k:StreetKit,x:number,z:number,w:number){
 k.box(x,.044,z,w,.08,11,0x88827c)
 for(let i=0;i<=w;i+=4) k.box(x-w/2+i,.094,z,.11,.02,5.8,milk)
}
function cycle(k:StreetKit,x:number,z:number){
 for(const s of [-1,1]){
  k.shape(k.mats.geo.torus(1,.11,5,12),x+s*.62,.45,z,.43,.43,.43,dark)
  k.box(x+s*.48,.78,z,.09,.95,.1,red,0,0,-.38)
 }
 k.box(x,.73,z,1.22,.09,.11,red);k.box(x+.65,1.2,z,.1,.09,.63,dark);k.box(x-.37,1.15,z,.5,.12,.25,dark)
 k.solid(x,z,2,.4,'bike')
}
export function landmark(k:StreetKit,b:CityBuilding,h:number,roof:number){
 k.at(b.x,b.z,b.face)
 const id=b.id,w=b.width,f=b.depth/2;
 const sign=(text:string,color:number,width=9,y=5.3)=>{
  k.box(0,y,f+.66,width+.42,1.96,.3,color)
  k.label(text,0,y,f+.838,width,1.76)
 }
 if(['town_hall','library','police','gym','clinic','supermarket','pet_shop','animal_market','fire_station','garage','fuel_station'].includes(id)){
  const names:Record<string,string>={library:'▤  Library',gym:'●━●   Gym',police:'★  POLICE',supermarket:'✿  Market',clinic:'Hospital',fuel_station:'Quick Stop',fire_station:'Fire & Rescue'}
  sign(names[id]??b.name,roof,Math.min(w*.8,12),h+.62)
  for(const s of [-1,1]){
   k.box(s*w*.31,2.6,f+.69,w*.33,.23,1.7,roof,.16)
   k.box(s*w*.31,1.51,f+.38,w*.3,1.8,.13,k.mats.windowGlow)
   for(let n=-2;n<=2;n++)k.box(s*w*.31+n*w*.072,1.5,f+.49,.11,2,.1,milk)
  }
 }
 if(id==='gym'){
  k.box(0,h+2.32,f,.3,.3,.3,milk)
  k.box(0,h+2.4,f,5,.32,.33,dark)
  for(const s of [-1,1])k.box(s*1.9,h+2.4,f,.94,1.91,.66,blue)
 }
 if(id==='fuel_station'){
  for(const s of [-1,1])for(let j=0;j<3;j++)k.box(s*7.4,6.68,f+4+j*2,3,.14,1.77,0x96372a)
 }
 if(id==='clinic'){
  for(const v of [true,false])k.box(0,h+.715,0,v?1.84:7,.14,v?7:1.84,red)
  k.box(0,h+3,f+.23,4,4,.24,milk)
  for(const v of [true,false])k.box(0,h+3,f+.4,v?1:3,v?3:1,.2,red)
 }
 if(id==='town_hall'||id==='library'){
  for(const x of [-5,-3,3,5]){
   k.round(x,2.48,f+1.32,.36,4.96,milk);k.round(x,.26,f+1.32,.52,.52,wood)
   k.solid(x,f+1.32,.84,.84,'column')
  }
  k.box(0,5,f+.74,12,.45,3,milk)
  for(let i=0;i<3;i++)k.box(0,.06+i*.08,f+3-i*.6,10,.13,.62,0xe1c392)
  if(id==='town_hall'){
   k.round(0,h+9,0,.085,5,gold);k.box(1.12,h+10.4,0,2.24,1.24,.1,red)
  }
 }
 if(id==='garage'||id==='fire_station'){
  for(const s of [-1,1]){
   const x=s*w*.29
   for(let i=0;i<11;i++)k.box(x,.17+i*.35,f+.64,w*.32,.32,.18,i===7?glass:id==='garage'?0x737d86:red)
   k.box(x,.038,f+2.8,w*.34,.064,5.7,0x989898)
  }
 }
 if(id==='police'){
  k.round(-6,h+2,0,.12,5,blue)
  for(let j=0;j<4;j++)k.box(-6,h+2+j*.68,0,2.8-j*.45,.11,.11,dark)
  for(const s of [-1,1])k.box(s*8,4,f+.57,.3,.34,.93,dark,.4)
 }
 if(id==='fuel_station'){
  const z=f+6.4;
  for(const s of [-1,1]){
   k.box(s*4,3,z,.45,6,.45,red);k.solid(s*4,z,.5,.5,'canopy')
   k.box(s*7,.09,z,.15,.02,11,milk)
   k.round(s*7,.12,z+3,.56,.04,dark)
   k.box(s*4,5.69,z,3,.12,1,k.mats.lanternGlow)
   for(const t of [-1,1])k.box(s*1.41,.112,z+t*3,.14,.02,1.5,milk,0,s*.65)
  }
  k.box(0,6,z,20,.56,10,milk);k.box(0,6.42,z,20.2,.48,10.2,red)
  k.box(0,6.74,z+5,10,2,.4,red);k.label('◆  FUEL',0,6.74,z+5.24,9.7,1.81)
  k.sign('AIR + WATER',11,z);k.sign('Fuel  •  Pump',-11,z)
 }
 if(id==='grain_mill'||id==='animal_market'){
  for(const s of [-1,1]){
   k.box(s*w*.28,1.72,f+.56,3.6,3.44,.25,wood)
   for(const t of [-1,1])k.box(s*w*.28,1.72,f+.74,.19,4.61,.12,milk,0,0,t*.8)
  }
 }
 if(id==='bakery'||id==='restaurant'){
  k.round(0,h+1.21,f,.78,1.16,milk)
  if(id==='bakery')k.shape(k.mats.geo.dodecahedron(1),0,h+1.45,f+.4,1.97,.67,.81,gold)
  else k.shape(k.mats.geo.torus(1,.2,6,12),.91,h+1.28,f,.41,.4,.4,milk)
 }
 if(['supermarket','gym','police','garage','fire_station','clinic','fuel_station'].includes(id)){
  for(const side of [-1,1]){
   for(let n=0;n<3;n++) k.box(side*(w*.34-n*1.14),h+.83,-1,1.04,.31,3.1,side<0?blue:0x8b9498)
   k.box(0,h+.72,side*(f-.15),w,.3,.32,milk)
  }
 }
 if(id==='town_hall'||id==='library'){
  for(const side of [-1,1])for(let i=0;i<3;i++)k.box(side*w*.33,h+1.69,i*2.12-2.1,w*.21,.14,1.91,blue,0,0,-side*.33)
 }
 if(id==='clothing')for(const s of [-1,1]){
  k.fruit(s*3,2.1,f+.58,.25,wood);k.box(s*3,1.55,f+.58,.69,.91,.29,s===1?red:blue)
 }
}

function home(k:StreetKit,x:number,z:number,face:number,i:number){
 k.at(x,z,face)
 const h=[4.2,7,5,4.6,6.8,6][i%6],roof=[0xad4931,blue,0x478575,0xb66732,0x5d697d,0x904a32][i%6]
 k.box(0,h/2,0,10,h,8,[milk,0xefb976,0xd68358][i%3]);k.solid(0,0,10,8,'home')
 if(i%6===2)k.box(0,h+.25,0,11,.55,9,roof)
 else{
  k.box(0,h+.67,0,7,1.39,8,roof)
  for(const s of [-1,1])k.box(s*2.59,h+.86,0,5.95,.35,9,roof,0,0,-s*.35)
  k.box(3,h+1.14,-2,.91,2.1,.83,wood)
 }
 k.box(0,1.23,4.06,1.62,2.46,.14,wood);k.fruit(.57,1.16,4.18,.1,gold)
 k.box(0,2.8,4.57,3,.24,1.58,roof,.22)
 k.box(1,2.24,4.26,.25,.42,.32,k.mats.lanternGlow)
 k.box(0,.033,5.88,2,.06,3.76,path)
 k.box(-3.8,.034,5.89,3,.06,3.76,0xbfae96)
 for(const s of [-1,1]){
  for(let j=1.7;j<h-1;j+=3){
   k.box(s*3,j,4.1,2,1.73,.2,roof);k.box(s*3,j,4.23,1.6,1.4,.12,k.mats.windowGlow);k.box(s*3,j,4.32,.12,1.4,.09,milk)
  }
  fence(k,6.6*s,0,13,true,i%2?wood:milk)
 }
 bed(k,3.5,5.2,4);fence(k,3.8,6.88,4.8,false,milk)
 k.box(1.49,.72,6.62,.14,1.44,.14,dark);k.box(1.49,1.44,6.62,.66,.51,.54,red)
 tree(k,-5.73,-4.8,i%4===1);bench(k,3,-5.28)
 if(i%2===0)for(let j=0;j<3;j++)k.box(-2.4,h+1.21,j*1.63-2,4.1,.16,1.5,blue,0,0,.35)
 k.at()
}
function pen(k:StreetKit,x:number,z:number,w:number,d:number){
 k.box(x,.046,z,w,.085,d,0xd6b574)
 for(const s of [-1,1]){
  fence(k,x+s*w/2,z,d,true)
  fence(k,x+s*(w+2)/4,z+d/2,(w-2)/2)
 }
 fence(k,x,z-d/2,w)
 k.box(x,.57,z+d/2,2,1.14,.16,wood);k.solid(x,z+d/2,2,.17,'gate')
 k.box(x-w*.26,.28,z-d*.31,1.7,.54,.81,wood);k.box(x-w*.26,.58,z-d*.31,1.54,.08,.68,glass)
 k.box(x+w*.28,.49,z-d*.31,1.47,1,.93,gold)
}
function stringLights(k:StreetKit,x:number,z:number,length:number){
 for(const s of [-1,1])lamp(k,x+s*length/2,z)
 k.box(x,3.66,z,length,.05,.05,dark)
 for(let i=1;i<length;i+=1.35)k.round(x-length/2+i,3.5,z,.13,.32,k.mats.lanternGlow)
}
export function landscape(k:StreetKit){
 k.at()
 // Town approach and transit court
 for(const s of [-1,1]){
  for(let i=0;i<10;i++){
   const x=s*(19+i*10.8)
   if(s===1||i>1)tree(k,x,314,i===8);fence(k,x,311,10.6)
   if(i%2)bed(k,x,320,6);else bench(k,x,320)
   if(i%3===0)lamp(k,x+3,319)
  }
  k.box(s*66,.023,320,111,.04,5,path)
  k.sign(s>0?'Bus • Markets':'Town Hall',s*14,319)
 }
 k.box(-30,3.75,316,17,4.35,.59,wood)
 for(const s of [-1,1])k.box(-30+s*7,2.25,316,.5,4.5,.64,dark)
 k.label('Sunmeadow City',-30,3.75,316.34,16,3.51)
 k.solid(-30,316,16,.61,'welcome')
 k.sign('BUS',6,319,2)
 for(const side of [-1,1]){
  for(let n=0;n<10;n++){
   const z=335+n*23
   if(z>530&&z<552)continue
   k.box(129*side,.026,z,2.51,.05,23,path)
   if(n%2===0)bench(k,132*side,z)
   else bed(k,132*side,z,3)
   lamp(k,127.2*side,z)
  }
 }
 for(const x of [78,82])for(const z of [316,320])k.box(x,4,z,.4,8,.4,wood)
 k.round(80,9,318,3.84,5,wood)
 for(const h of [7,9,11])k.round(80,h,318,3.94,.27,dark)
 k.shape(k.mats.geo.cone(1,1,12),80,12.6,318,4.23,2.37,4.23,red);k.solid(80,318,5,5,'tower')
 // Curb furniture, crossing paint and lamps kept outside traffic lanes.
 for(const z of [330,390,450,510,560])for(const x of [-120,-60,0,60,120]){
  if(x<120){
   for(const dx of [11,23,37,49])lamp(k,x+dx,z-6.45)
   for(let i=9;i<55;i+=5)k.box(x+i,.049,z,2.8,.021,.16,milk)
   k.round(x+34,.051,z+2,.59,.025,0x635a52)
   for(let i=-4;i<=4;i++)k.box(x+6,.05,z+i*.95,2,.02,.48,milk)
   k.box(x+17,.077,z-4.93,1.12,.04,.61,dark)
   if(z!==560)k.sign('STOP',x+8.5,z+7.04,1.62)
  }
  if(z!==560)lamp(k,x-4.95,z+32)
  if(x!==120&&z!==560){
   for(const s of [-1,1]){
    const a=x+30+s*21.3
    for(const b of [z+9,z+(z===510?41:51)])tree(k,a,b,(x+z)%7===0)
    lamp(k,a,z+16)
   }
  }
 }
 for(const x of [-60,0,60])for(const z of [390,450,510]){
  k.box(x-6.8,3.21,z+6.8,.65,1.74,.62,dark)
  for(let i=0;i<3;i++)k.fruit(x-6.8,3.74-i*.5,z+7.13,.2,[red,gold,grass][i])
 }
 // Houses with private gardens and a shared rear lane
 ;[[-77,345,-1],[-104,375,1],[-90,375,1],[30,345,-1],[-90,435,1],[-76,435,1],
   [-104,465,-1],[-90,345,-1],[-76,465,-1],[-104,495,1],[-90,495,1],[-76,495,1],
   [-103,525,-1],[-89,525,-1],[-46,465,-1],[-14,465,-1],[14,465,-1],[46,465,-1]]
 .forEach(([x,z,f],i)=>home(k,x,z,f,i))
 for(const [x,z] of [[-90,360],[30,360],[-90,480]]){
  k.box(x,.026,z,45,.05,3,path)
  for(const side of [-1,1]){
   plot(k,x-15,z+side*6,9,6)
   tree(k,x+18,z+side*6,true);cafe(k,x+10,z+side*6,side===1?red:blue)
   bench(k,x,z+side*4)
  }
  for(const dx of [-5,2])k.box(x+dx,1.45,z-5,.16,2.9,.16,wood)
  k.box(x-1.5,2.75,z-5,7,.07,.07,dark)
  for(let i=0;i<5;i++)k.box(x-4+i*1.2,2.2,z-5,.91,1.14,.08,colors[i])
  cycle(k,x-6,z+2.46)
 }
 for(const x of [-46,-38,-22,-14])car(k,x,362,colors[Math.abs(x)%5])
 for(const x of [-48,-12]){
  tree(k,x,347);bed(k,x,354,5);bench(k,x,350)
 }
 k.sign('Town notices',-40,355)
 // Willow Fields
 pen(k,89,361,18,10);plot(k,74,365,8,15)
 k.round(94,5,345,3,10,0xbe8f6d);k.fruit(94,10,345,3,0xa8aaaf);k.solid(94,345,6,6,'silo')
 for(const y of [2,5,8])k.round(94,y,345,3.07,.24,dark)
 k.box(90,.035,370,25,.066,3,path);canopy(k,84,375,gold)
 for(let i=0;i<4;i++)k.box(107,.79,356+2*i,2,1.57,1.77,i%2?gold:wood)
 // Hospital and fire access
 parking(k,-90,419,44);car(k,-103,419,milk,true);car(k,-78,419,blue)
 for(const x of [-103])for(const v of [true,false])k.box(x,3.04,418,v?.32:1.46,.1,v?1.41:.32,red)
 for(const x of [-108,-72]){bench(k,x,407);bed(k,x,412)}
 parking(k,30,419,44);car(k,16,419,red,true);car(k,36,419,gold);car(k,48,419,blue)
 k.box(16,3.12,418,1.36,.17,3,milk)
 k.box(36,4,436,3,8,3,red);k.solid(36,436,3,3,'tower');k.box(36,8.4,436,3.6,.7,3.6,blue)
 for(const x of [39,42,45,48])k.box(x,.61,412,2.1,1.22,1.55,wood)
 // Plaza
 for(const x of [-39,-34]){cafe(k,x,436,x===-39?red:gold);bench(k,x,440)}
 for(const x of [-39,-20])tree(k,x,422,true)
 stringLights(k,-30,417,17);canopy(k,-14,423,gold)
 // Market forecourt
 parking(k,90,421,44);car(k,76,421,blue);car(k,100,421,red);car(k,107,406,milk,true)
 for(let i=0;i<4;i++){k.box(104+i*1.18,.78,413,1,1.03,1.82,glass);k.box(104+i*1.18,1.4,413.9,1.1,.12,.12,red)}
 for(const x of [74,95]){tree(k,x,434,true);bed(k,x,439,6);bench(k,x,430)}
 canopy(k,82,433,red)
 // Library and gym
 plot(k,-30,494,12,10);k.sign('Seed exchange',-38,486)
 for(const x of [-46,-14]){tree(k,x,479,true);bench(k,x,483)}
 k.box(-30,.025,481,40,.05,4,path)
 parking(k,30,479,44);car(k,20,479,blue);car(k,44,479,gold)
 canopy(k,22,486,gold)
 for(const x of [36,38,40]){cycle(k,x,485);k.box(x,1.5,488,.21,3,.21,blue)}
 k.box(38,3,488,4.2,.2,.2,blue);k.solid(38,488,4.3,.25,'exercise')
 // Display pens are scenery. Ownership is exclusively managed by the ranch animal store.
 for(const x of [74,106]){
  pen(k,x,465,10,11);k.box(x,1,462.5,2.4,2,2,wood)
  k.box(x,.79,463.53,1,1.58,.12,dark)
  for(const side of [-1,1])k.box(x+side*.7,2.19,462.5,1.81,.23,2.46,red,0,0,-side*.45)
  k.fruit(x-2,.31,468,.32,red)
  pen(k,x,495,10,10)
 }
 k.box(90,.022,480,44,.042,17,0xcfa570)
 for(const x of [74,84.7,95.3,106])pen(k,x,480,9.9,9)
 for(const x of [74,106]){
  for(const s of [-1,1])k.box(x+s*4,2,491,.25,4,.25,wood)
  k.box(x,4,491,9.4,.36,4.5,red,.24)
 }

 // Football pitch
 k.box(-85,.044,542,33,.08,17,0x73a547)
 for(const x of [-100,-85,-70])k.box(x,.099,542,.16,.02,14,milk)
 for(const z of [535,549])k.box(-85,.099,z,30,.02,.16,milk)
 k.shape(k.mats.geo.torus(1,.027,4,32),-85,.11,542,3.4,3.4,3.4,milk,Math.PI/2)
 for(const x of [-100,-70]){
  for(const z of [540,544])k.box(x,1.28,z,.16,2.56,.16,milk)
  k.box(x,2.51,542,.17,.18,4.16,milk);k.solid(x,542,.2,4,'goal')
  lamp(k,x,551)
 }
 fence(k,-85,533,32);for(const x of [-95,-76]){fence(k,x,551,13);bench(k,x,550)}
 // Nursery
 parking(k,-30,534,44);car(k,-42,534,blue);car(k,-18,534,blue)
 for(const x of [-42,-18]){k.box(x,2.33,534,1.3,.23,.4,red);k.box(x,2.34,534,.65,.24,.42,blue)}
 plot(k,-30,546,10,10);plot(k,-44,546,10,9)
 const pane=k.mats.greenhouseGlass
 k.box(-44,1.68,546,11,3.36,10,pane);k.solid(-44,546,11,10,'glasshouse')
 for(const s of [-1,1]){
  k.box(-44+s*2.75,4.58,546,6.17,.18,10,pane,0,0,-s*.43)
  for(let z=541;z<=551;z+=2){
   k.box(-44+s*5.5,1.72,z,.12,3.44,.12,milk)
   k.box(-44+s*2.75,4.58,z,6.21,.21,.16,milk,0,0,-s*.43)
  }
 }
 // Southern workshops
 k.box(30,.028,526,44,.054,18,0x918c83)
 car(k,13,525,red);car(k,47,525,blue)
 for(const x of [33,49])for(let i=0;i<3;i++)k.round(x,.61,536+i*1.48,.58,1.22,i%2?blue:red)
 // Funfair
 k.box(90,.033,538,42,.064,12,path)
 stringLights(k,89,544,14);canopy(k,76,545,red);canopy(k,90,525,blue)
 for(const s of [-1,1])k.box(94+s*4,5.2,537,.52,11.5,.6,blue,0,0,s*.39)
 k.solid(94,537,10,1,'wheel');k.solid(81,535,8,8,'carousel')
 k.box(108,1.17,536,1.8,.3,5,gold,.44);k.solid(108,536,1.8,5,'slide')
 k.sign('Tickets',80,550)
 // Perimeter planting and low hedges along the sides of each parcel.
 for(const x of [-90,-30,30,90])for(const z of [360,420,480,535]){
  for(const side of [-1,1]){
   const edge=x+side*21.75
   if(z===535&&x===30)continue
   for(const offset of [-8,7]){
    if(z===535 && (x===90||x===-90))continue
    if(z===420 && x===-30 && side<0)continue
    tree(k,edge,z+offset,(x+z+offset)%5===0)
   }
   for(let j=0;j<9;j++){
    if(z!==535&&j>2&&j<6)continue
    k.fruit(edge,.59,z-14+j*3.5,.86,j%2?leaf:grass)
   }
  }
 }
 for(const s of [-1,1]){
  for(let i=0;i<14;i++){
   const x=s*(14+i*9)
   k.tree(x,594,.85+i%3*.18)
   if(i%2)k.fruit(x+2,.48,592,.86,grass)
  }
 }
 k.solid(105,347,3.8,2.6,'windmill')
 for(const side of [-1,1]){
   k.box(105,4.4,347+side,3.3,.22,.24,wood)
   k.box(105+side*1.14,4.7,347,.23,9.62,.24,wood,0,0,side*.14)
   for(const dir of [-1,1])k.box(105,2.28,347+side,.17,5.32,.18,wood,0,0,dir*.59)
 }
 k.box(105,8.7,347,2.45,.32,2.6,wood)
 k.box(105,9.4,347,1.95,1.31,2.03,red)
 k.shape(k.mats.geo.cone(1,1,8),105,10.64,347,1.86,1.43,1.86,blue)
 k.round(105,9,348,.35,2.3,dark,Math.PI/2)
 k.round(105,9,349.37,.66,.52,gold,Math.PI/2)
 k.fruit(105,9,349.74,.31,red)
 k.solid(97,374,2.8,4.7,'tractor')
 for(const x of [-37,-23]){bed(k,x,479,5);bench(k,x,483)}
 for(const x of [14,46]){bed(k,x,474,5);bench(k,x,471)}

 // Nursery tables, irrigation, produce crates and a small potting barrow.
 for(const x of [-47,-43,-39]){
  k.box(x,.76,539.5,3,.19,1.18,wood)
  for(const s of [-1,1])k.box(x+s,.4,539.5,.15,.8,.76,dark)
  for(let i=-1;i<=1;i++){k.round(x+i,1.06,539.5,.37,.44,red);k.fruit(x+i,1.43,539.5,.43,grass)}
  k.solid(x,539.5,3,1.2,'pots')
 }
 k.box(-24,.32,546,.18,.21,10,blue)
 k.box(-21,.64,544,1.93,.81,1.42,grass)
 for(const s of [-1,1])k.box(-21,.59,544+s*.54,3,.14,.13,wood)
 k.box(-22,.44,544,.7,.83,.31,dark)
 for(const x of [39,42,45,48])k.solid(x,412,2.1,1.55,'stock')
 for(const x of [33,49])k.solid(x,537.5,1.13,4.12,'barrels')
 k.solid(107,359,2,7.8,'hay')
 k.solid(105.8,413,4.6,1.82,'carts')
 // Striped carnival pavilion, boardwalk kiosks and flower beds.
 for(const s of [-1,1]){
  for(const x of [12,56,90,107,125])bed(k,x*s,568,3)
 }
 for(let i=0;i<8;i++){
  const a=i*Math.PI/4
  k.fruit(81+4*Math.cos(a),3.85,535+4*Math.sin(a),.42,i%2?milk:red)
 }
 // Boardwalk
 for(const s of [-1,1]){
  for(const a of [16,32,46,62,80,98,116]){
   const x=s*a
   if(a===62||a===98)canopy(k,x,568,gold)
   else if(a===80)cafe(k,x,568,red)
   else bench(k,x,568)
   lamp(k,x+3*s,569)

  }
  for(let i=0;i<18;i++){
   const z=329+i*13
   if(Math.abs(z-545)>9)tree(k,s*135,z,i%6===0)
   fence(k,s*141,z,12.9,true)
  }
 }
 for(let i=0;i<6;i++)k.round(131,1.4+i*2.6,576,4.3-i*.34,2.8,i%2?milk:red)
 k.round(131,16.81,576,2.4,2.5,k.mats.lanternGlow)
 k.shape(k.mats.geo.cone(1,1,10),131,19.38,576,3.67,2.8,3.67,red)
 k.round(131,.27,576,6,.54,0x746a5d)
}

export class CityMotion{
 private pens:MarketPen[]=[]
 private rides:{pivot:T.Group,speed:number,level:boolean}[]=[]
 private time=0
 constructor(group:T.Group,m:MaterialLibrary){
  const tractor=buildVehicleModel('small_tractor',m).root
  tractor.position.set(97,0,374);group.add(tractor)
  for(const x of [74,106]){
   this.pens.push(new MarketPen(group,m,'dog',x,465,10,11),new MarketPen(group,m,x===74?'goat':'chicken',x,495,10,10))
  }
  for(const [i,species] of (['cow','horse','sheep','pig'] as const).entries())
   this.pens.push(new MarketPen(group,m,species,[74,84.7,95.3,106][i],480,9.9,9))
  this.pens.push(new MarketPen(group,m,'cow',89,361,18,10))
  const ride=(x:number,y:number,z:number,speed:number,level=false)=>{
   const pivot=new T.Group();pivot.position.set(x,y,z);group.add(pivot)
   this.rides.push({pivot,speed,level});return pivot
  }
  const bar=(p:T.Group,x:number,y:number,z:number,w:number,h:number,d:number,c:number,a=0)=>{
   const obj=new T.Mesh(m.geo.box(w,h,d),m.getFlatMaterial(c))
   obj.position.set(x,y,z);obj.rotation.z=a;p.add(obj);return obj
  }
  const mill=ride(105,9,349,.48), wheel=ride(94,10.4,538,.19,true), carousel=ride(81,.14,535,-.38)
  const pole=new T.Group();group.add(pole);bar(pole,105,4.5,347,.82,9,.82,wood)
  const hoop=new T.Mesh(m.geo.torus(8,.21,5,32),m.getFlatMaterial(blue));wheel.add(hoop)
  for(let i=0;i<8;i++){
   const a=i*Math.PI/4,x=Math.cos(a),y=Math.sin(a)
   if(i%2===0){
    bar(mill,x*3,y*3,0,6,.24,.25,wood,a)
    bar(mill,x*3.85-y*.59,y*3.85+x*.59,0,4.16,1.04,.14,milk,a)
    for(const r of [2,3.8,5.78])bar(mill,x*r-y*.59,y*r+x*.59,.1,.14,1.29,.1,r>5?red:wood,a)
   }
   bar(wheel,x*4,y*4,0,8,.18,.19,wood,a)
   bar(wheel,x*8,y*8,.42,2.18,1.51,1.8,colors[i%5]).name='gondola'
   bar(carousel,x*3,1.99,y*3,.11,4,.11,gold)
   bar(carousel,x*3,1.1,y*3,1,.83,.91,colors[i%5])
  }
  const top=new T.Mesh(m.geo.cone(4.9,2.88,12),m.getFlatMaterial(red));top.position.y=5.17;carousel.add(top)
  for(let i=0;i<8;i++){
   const a=i*Math.PI/4
   const stripe=bar(carousel,2.4*Math.sin(a),5.25,2.4*Math.cos(a),.87,.12,5.69,milk)
   stripe.rotation.set(.53,a,0,'YXZ')
  }
  const base=new T.Mesh(m.geo.cylinder(4.4,4.4,.35,16),m.getFlatMaterial(wood));carousel.add(base)
 }
 update(dt:number,x:number,z:number,life:number,night:number,audio?:import('./audio').AudioEngine,minutes?:number){
  this.time+=dt
  for(const {pivot,speed,level} of this.rides){
   if(Math.hypot(x-pivot.position.x,z-pivot.position.z)>105)continue
   if(speed<0)pivot.rotation.y+=dt*speed
   else pivot.rotation.z+=dt*speed
   if(level)for(const child of pivot.children)if(child.name==='gondola')child.rotation.z=-pivot.rotation.z
  }
  for(const pen of this.pens)pen.update(dt,x,z,life,night,audio,minutes)
 }
}
