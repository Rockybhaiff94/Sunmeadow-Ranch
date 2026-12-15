// Coordinates are metres, south is +Z. The atlas and renderer share the same survey.
export type Point={x:number,z:number}
export type Marker=Point & {name:string,kind:string,description:string}
function region(id:string,name:string,bounds:number[],color:string,climate:string,sound:string,animals:string,resource:string,landmark:string,danger:number,amplitude:number){
 const [l,t,r,b]=bounds
 return {id,biome:id,name,bounds,color,climate,sound,animals:animals?animals.split(', '):[],resource,landmark,danger,amplitude,unlocked:true,x:(l+r)/2,z:(t+b)/2}
}
export const WORLD_REGIONS=[
 region('ranch','Sunmeadow',[-128,-128,128,128],'#aaca72','Mild','pasture','','Hay','Ranch gate',0,0),
 region('city','Bellwater',[-150,1350,150,1650],'#ecc58e','Maritime','town','','Supplies','Market square',0,0),
 region('snow','Frostcap Heights',[-768,-384,-256,544],'#d5e6eb','Snow flurries','alpine wind','arctic foxes, elk, snowy owls','Rare herbs','Hot spring',3,14),
 region('mountains','Amber Crags',[256,-384,768,544],'#b6a18b','Cool winds','upland wind','mountain goats, eagles, mountain lions, bears','Ore','Old mine',3,22),
 region('pine','Whisper Pines',[-256,180,256,544],'#689680','Cold mist','pine wind','wolves, bears, lynx','Mushrooms','Ruined cabin',3,5),
 region('river','Silverrun',[-768,544,768,896],'#90c8cf','River mist','babbling water','','River clay','Cascade pool',1,3),
 region('marsh','Reedwater',[-768,896,-240,1650],'#89b9a4','Humid fog','frogs','ducks, geese, frogs, herons, beavers','Clay','Boardwalk',1,1),
 region('canyon','Ochre Canyon',[240,896,768,1650],'#df9c64','Dry haze','desert wind','coyotes, bison, snakes, vultures','Ore','Standing stone',2,8),
 region('meadow','Honeyfields',[-240,896,240,1650],'#cbd781','Sunny','insects','wild horses, sheep herds, hares, butterflies','Wild honey','Bee garden',0,2),
 region('coast','Lantern Coast',[-768,1650,768,1920],'#eed6a0','Sea breeze','surf','seagulls, crabs, seals','Driftwood','Lighthouse',1,1),
 region('forest','Fernwood',[-256,-384,256,180],'#85af6c','Temperate','leaves','deer, rabbits, foxes, owls, wild boar','Berries','Grand oak',1,4)
]
export function biome(x:number,z:number){
 for(const r of WORLD_REGIONS){const a=r.bounds;if(x>=a[0]&&x<=a[2]&&z>=a[1]&&z<=a[3])return r}
 return WORLD_REGIONS.at(-1)!
}
const generateZones=()=>WORLD_REGIONS.flatMap(r=>r.animals.map((animal,i)=>({animal,region:r.id,x:r.x+55*Math.cos(i*2),z:r.z+60*Math.sin(i*2),radius:34,density:1+i%4,time:i%3===2?'night':'day'})))
export function road(z:number){
 if(z<98)return 0
 const t=Math.min(1,(z-98)/1252)
 const a=Math.max(0,Math.min(1,(Math.abs(z-720)-44)/82))
 return (-1.813*(1-t)**12+Math.sin(t*Math.PI*4)*42*Math.sin(t*Math.PI)**2)*a*a*(3-2*a)
}
export function river(x:number){return 720+62*Math.sin(x*.008)+18*Math.sin(x*.021)}
export function width(x:number){return 17+4*Math.cos(.019*x)+68*Math.exp(-(((x+350)/82)**2))+Math.max(0,(x-580)*.32)}
export const crossings=[-566,-192,0,241,508]
export function water(x:number,z:number){return Math.abs(z-river(x))<width(x)||z>1860||Math.hypot(x-134,z-786)<32}
export const POI:Marker[]=[]
for(const r of WORLD_REGIONS.slice(2)){
 if(r.id==='forest')r.z=-223
 if(r.id==='river'){r.x=-350;r.z=river(-350)-width(-350)-14}
 if(r.id==='meadow')r.z=1120
 if(r.id==='coast')r.z=1838
 if(r.id==='pine')r.x=-75
 if(r.id==='meadow')r.x=105
 POI.push({x:r.x,z:r.z,name:r.landmark,kind:'Landmark',description:r.name+' · '+r.climate},
 {x:r.x+19,z:r.z-16,name:r.resource,kind:'Resource',description:'Gathering site in '+r.name})
}
POI.push({x:134,z:824,name:'Mill pond',kind:'Fishing',description:'Still water beside the mill. Future fishing spot.'},
 ...[-455,338].map((x,i)=>({x,z:river(x)+width(x)+6,name:i?'Willow bend':'Lake shallows',kind:'Fishing',description:'Future fishing spot on the Silverrun.'})))
export const SPAWN_ZONES=generateZones()
export const BRIDGES:Marker[]=crossings.map((x,i)=>({x,z:river(x),name:['Birch bridge','West ford','Kingstone bridge','Mill bridge','Reed bridge'][i],kind:'Bridge',description:'Silverrun crossing'}))
export const RANCH_STOP={x:-5,z:36}
export type Travel={visited:string[],found:string[],waypoint:Marker|null,fast:boolean,fog:boolean,legacy:boolean,minimap:boolean,pause:boolean,life:number,range:number,cab:boolean}
export function fresh():Travel{return {visited:['ranch','city'],found:[],waypoint:null,fast:false,fog:true,legacy:false,minimap:true,pause:true,life:1,range:144,cab:true}}
export function blocked(x:number,z:number,r:number){
 if(Math.abs(x)>756-r||z< -372+r||z>1860-r)return true
 if(Math.hypot(x-134,z-786)<32+r)return true
 if(Math.abs(z-river(x))<width(x)+r){
  for(const a of crossings)if(Math.abs(x-a)<(a===0?5:3.8)-r)return false
  return true
 }
 return false
}
