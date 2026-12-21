import {AnimalManager} from './animals';
import * as T from 'three';
import {plans} from './roomPlans';
import {CITY_BUILDINGS,facade,type CityBuilding} from './city';
import type {MaterialLibrary} from './materials';
import type {Collider} from './config';
import {NpcAgent} from './npc';
import {staff} from './staff';

const wood=0x945635,ink=0x452d26,biscuit=0xe6b574,ivory=0xffefd0,
  gold=0xf8b03a,red=0xcb4633,green=0x669345,blue=0x397689,slate=0x46515a,glass=0x95d2d0;
const stock=[red,gold,green,blue,ivory,wood];

export function fitOut(m:MaterialLibrary,room:T.Group,shop:CityBuilding){
  const [name,role,line,goods,feature]=staff[shop.id];
  const seed=Object.keys(staff).indexOf(shop.id);
  const motor=shop.district==='Motor Row',home=feature==='lounge';
  const diner=['tables','oven','grill','chiller'].includes(feature);
  const {id}=shop;
  const [floor,back,side,cx,z]=plans[id];
  const {accent:theme,roof,wall}=facade(CITY_BUILDINGS.findIndex(b=>b.id===id));
  const hand=Math.sign(cx),shelfX=-hand*2.25;
  const auditorium=id==='school'||id==='cinema';
  const x=auditorium?shelfX:-hand*(2.15+seed%3*.13);
  const tint=(a:number,b:number,k:number)=>new T.Color(a).lerp(new T.Color(b),k).getHex();
  const trim=tint(roof,ink,.48), pale=tint(wall,ivory,.57);
  const walls:Collider[]=[];
  const solid=(id:string,x:number,z:number,w:number,d:number)=>walls.push({kind:'box',id,x,z,halfW:w/2,halfD:d/2});
  const shape=(g:T.BufferGeometry,c:number,x:number,y:number,z:number,w:number,h:number,d:number)=>{
    const o=new T.Mesh(g,m.getFlatMaterial(c));o.position.set(x,y,z);o.scale.set(w,h,d);room.add(o);
    if(Math.min(w,h,d)>.1 && Math.max(w,h,d)<3)m.attachOutline(o,c,.011);
    return o;
  };
  const box=(c:number,x:number,y:number,z:number,w:number,h:number,d:number)=>shape(m.geo.box(1,1,1),c,x,y,z,w,h,d);
  const ball=(c:number,x:number,y:number,z:number,w:number,h=w,d=w)=>shape(m.geo.dodecahedron(1,0),c,x,y,z,w,h,d);
  const disk=(c:number,x:number,y:number,z:number,r:number,h:number)=>shape(m.geo.cylinder(1,1,1,16),c,x,y,z,r,h,r);
  const ring=(c:number,x:number,y:number,z:number,r:number,t:number)=>shape(m.geo.torus(1,t/r,7,20),c,x,y,z,r,r,r);
  const sign=(text:string,x:number,y:number,z:number,width:number,height:number)=>{
    const canvas=document.createElement('canvas');canvas.width=768;canvas.height=160;
    const ctx=canvas.getContext('2d')!;
    ctx.fillStyle='#'+theme.toString(16).padStart(6,'0');ctx.fillRect(0,0,768,160);
    ctx.strokeStyle='#f4ce85';ctx.lineWidth=5;ctx.strokeRect(9,9,750,142);
    ctx.fillStyle='#fff4d8';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='bold 82px Georgia';ctx.fillText(text,384,82,707);
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
    const mat=new T.MeshBasicMaterial({map});
    const ob=new T.Mesh(m.geo.custom('bellwater-lettering',()=>new T.PlaneGeometry(1,1)),mat);
    ob.scale.set(width,height,1);ob.rotation.y=Math.PI;ob.position.set(x,y,z);room.add(ob);
    ob.userData.roomSign=true;
  };
  // Open-front cutaway. Positive z is the far wall, with an unobstructed central exit.
  const rows=floor==='plank'?14:floor==='check'?12:floor==='tile'?10:6;
  const cols=floor==='plank'?1:floor==='check'?16:floor==='tile'?12:floor==='carpet'?1:8;
  const fw=8/cols,fd=6/rows;
  for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
    const c=floor==='check'?((i+j)%2?pale:trim):floor==='tile'?tint(ivory,theme,(i+j)%2?.24:.36):
      floor==='carpet'?trim:floor==='plank'?tint(wood,wall,.18+.055*((i+seed)%4)):
      tint(slate,ivory,(floor==='stone'?.67:.23)+.018*((i*3+j)%4));
    box(c,(j-(cols-1)/2)*fw,-.056,(i-(rows-1)/2)*fd,fw-.003,.11,fd-.004);
  }
  if(floor==='stone'||floor==='carpet'||id==='church'){
    box(theme,0,.004,0,1.57,.01,5.98);
    for(const s of [-1,1])box(gold,s*.69,.012,0,.036,.01,5.98);
  }
  if(floor==='concrete')for(const s of [-1,1])box(gold,x+s*1.19,.01,0,.067,.02,5.9);
  box(ink,0,-.12,0,8.26,.19,6.22);
  box(wall,0,1.52,3,8.17,3.04,.19);
  box(theme,0,.55,2.88,8,1.1,.08);
  box(wood,0,1.1,2.81,8,.1,.14);
  box(roof,0,3.01,2.98,8.32,.19,.29);
  for(const side of [-1,1]){
    box(wall,side*4,1.03,0,.18,2.06,6);
    box(theme,side*3.89,.44,0,.09,.88,6);
    box(roof,side*4,2.08,0,.24,.14,6.1);
    box(wood,side*3.96,1.52,2.85,.23,3.05,.23);
    box(wood,side*4,1.05,-2.96,.24,2.1,.2);
    solid('side'+side,side*4,0,.24,6.2);
    solid('end'+side,0,side*3,8.2,.21);
    for(const x of [side*.88,side*3.63]){
      box(wood,x,1.48,2.78,.12,3,.13);
    }
    disk(ink,side*.93,2.58,2.49,.036,.78);
    shape(m.geo.cone(1,1,10),gold,side*.93,2.19,2.49,.21,.23,.21);
    ball(ivory,side*.93,2.07,2.49,.093);
  }
  box(ink,0,1.12,2.81,1.4,2.24,.18);
  if(motor||floor==='tile'||floor==='stone'){
    for(const s of [-1,1]){
      box(trim,s*.31,1.07,2.69,.608,2.12,.08);
      box(glass,s*.31,1.27,2.63,.5,1.53,.035);
      box(gold,s*.097,1,2.58,.041,.45,.04);
    }
  }else{
  box(wood,0,1.06,2.69,1.21,2.12,.08);
  box(glass,0,1.47,2.63,.91,.83,.05);
  for(const y of [1.07,1.47,1.88])box(biscuit,0,y,2.59,.95,.055,.04);
  box(biscuit,0,1.47,2.59,.055,.87,.04);
  ball(gold,-.43,.87,2.6,.073);
  }
  box(theme,0,.012,2.15,1.43,.025,.76);
  for(const z of [1.88,2.43])box(gold,0,.027,z,1.33,.009,.04);
  // Keep the service sign above the street-facing window.
  const pane=hand*2.38;
  box(trim,pane,1.48,2.755,2.06,1.35,.09);
  box(glass,pane,1.48,2.69,1.92,1.21,.046);
  box(ivory,pane,1.48,2.65,.063,1.21,.044);
  box(ivory,pane,1.58,2.65,1.92,.061,.044);
  sign(shop.name,hand*2.24,2.52,2.72,2.59,.61);
  // Service counter, inset panels, brass trim, register and staff.
  const office=['desk','school','exam','vault','radio','clock'].includes(feature);
  const small=office||home||side==='seats';
  const top=small?1.78:2.48;
  const base=home?wood:motor?slate:theme;
  const counterStart=room.children.length;
  solid('counter',cx,1.85,top,2.07);
  box(wood,cx,.36,1.23,2.42,.72,.71);
  for(let i=-1;i<=1;i++){
    box(base,cx+i*.76,.36,.864,.69,.54,.035);
    box(gold,cx+i*.76,.57,.837,.49,.022,.018);
  }
  box(ink,cx,.73,1.22,2.55,.11,.84);
  box(motor||floor==='tile'?ivory:biscuit,cx,.804,1.22,2.5,.05,.8);
  for(const part of room.children.slice(counterStart)){
    part.position.x=cx+(part.position.x-cx)*top/2.5;part.scale.x*=top/2.5;
  }
  if(small){
    box(ivory,cx+.31,.845,1.2,.44,.031,.36).rotation.y=.2;
    disk(trim,cx-.51,1,1.22,.048,.39);
    shape(m.geo.cone(1,1,10),theme,cx-.51,1.23,1.22,.23,.25,.23);
  }else{
    box(slate,cx-.81,.914,1.22,.39,.18,.35);
    box(ink,cx-.81,1.093,1.34,.39,.26,.08);
    box(glass,cx-.81,1.094,1.293,.31,.19,.02);
    if(id==='garage'){
      box(wood,cx+.65,.87,1.21,.52,.065,.071);
      box(slate,cx+.87,.89,1.21,.12,.103,.28);
    }else item(cx+.61,.835,1.21,1);
  }
  if(id==='pizza'||id==='cafe'||id==='post_office'){
    box(base,cx+hand*1.05,.39,.45,.4,.78,.86);
    box(biscuit,cx+hand*1.05,.81,.45,.45,.08,.9);
    solid('return',cx+hand*1.05,.45,.45,.9);
  }
  if(id==='bank'||id==='post_office'){
    for(const s of [-1,1])box(trim,cx+s*.77,1.51,1,.059,1.38,.06);
    box(gold,cx,2.18,1,1.61,.055,.06);
  }
  const worker=new NpcAgent({id:'staff-'+shop.id,name,role,homeX:cx,homeZ:2.06,wanderRadius:0,
    lines:[name+': '+line,name+': Welcome to '+shop.name+'. I’m '+name+', the '+role.toLowerCase()+'.'],
    accessory:motor?'cap':goods==='books'||goods==='files'?'glasses':(['cap','bandana','glasses','sun_hat'] as const)[seed%4],
    shirtColor:goods==='medicine'?ivory:theme,hatColor:diner?ivory:stock[(seed+1)%6],
    hairColor:[ink,wood,0xe9bf76,0x906245,0x504349][seed%5],skinIndex:seed%4,hasApron:diner||goods==='fruit'||goods==='flowers'
  },m,seed);
  worker.root.position.set(cx,0,2.06);worker.root.scale.setScalar(.76);worker.root.rotation.y=Math.PI;room.add(worker.root);

  function item(x:number,y:number,z:number,i:number){
    const c=stock[(i+seed)%6];
    const product=id==='restaurant'?['pizza','coffee','burger'][i%3]:id==='bakery'&&i%3===0?'scoops':
      id==='supermarket'?['greens','fruit','bread','cuts'][i%4]:goods;
    switch(product){
      case 'tyres':case 'rope':
        ring(product==='tyres'?slate:biscuit,x,y+.23,z,.165,.063);break;
      case 'fruit':case 'greens':case 'flowers':case 'seeds':
        box(wood,x,y+.09,z,.51,.18,.4);box(biscuit,x,y+.15,z-.21,.51,.05,.03);
        for(let j=-1;j<=1;j++){
          const high=product==='flowers'?.38:.245;
          box(green,x+j*.14,y+.22,z,.033,.32,.036);
          ball(product==='greens'?green:[red,gold,0x91b443,0xee8c35][i%4],x+j*.14,y+high,z,.109,product==='greens'?.18:.1,.12);
        }break;
      case 'books':case 'files':
        for(let j=0;j<4;j++){
          const xx=x+j*.112-.17;
          box(stock[(i+j)%6],xx,y+.2,z,.101,.34+j*.022,.3);
          box(gold,xx,y+.14,z-.16,.081,.03,.02);
        }break;
      case 'bread':case 'cuts':
        ball(product==='bread'?0xd68736:0xc35148,x,y+.14,z,.25,.15,.163);
        for(let j=-1;j<=1;j++)box(ivory,x+j*.102,y+.252,z,.028,.024,.18).rotation.z=j*-.26;
        break;
      case 'burger':
        for(const [j,col] of [biscuit,wood,gold,green,red].entries())disk(col,x,y+.052+j*.049,z,.204,.054);
        ball(0xe59535,x,y+.27,z,.213,.106,.213);break;
      case 'pizza':case 'plates':
        disk(ivory,x,y+.055,z,.25,.08);
        if(product==='pizza'){
          disk(gold,x,y+.113,z,.222,.059);
          for(let j=0;j<5;j++)disk(red,x+.13*Math.cos(j*1.26),y+.15,z+.13*Math.sin(j*1.26),.048,.02);
        }break;
      case 'coffee':case 'scoops':case 'popcorn':
        disk(product==='popcorn'?red:c,x,y+.14,z,.136,.26);
        if(product==='coffee'){disk(ink,x,y+.276,z,.11,.015);ring(c,x+.139,y+.16,z,.078,.025)}
        else for(let j=-1;j<=1;j++)ball(product==='popcorn'?ivory:[0xfa9b92,ivory,0x8fcf9c][j+1],x+j*.084,y+.31-Math.abs(j)*.046,z,.092);
        break;
      case 'gold':case 'timber':case 'cloth':
        for(let j=0;j<3;j++)box(product==='gold'?gold:product==='timber'?wood:stock[(i+j)%6],x,y+.064+j*.114,z,.5-j*.039,.1,.35);break;
      case 'tools':case 'keys':
        box(wood,x,y+.19,z,.059,.38,.07);box(slate,x,y+.365,z,.32,.11,.14);
        if(product==='keys')ring(gold,x,y+.19,z-.05,.102,.028);break;
      case 'feed':case 'pet':
        ball(product==='feed'?biscuit:c,x,y+.198,z,.218,.236,.19);
        box(ivory,x,y+.21,z-.161,.2,.126,.06);box(wood,x,y+.398,z,.24,.04,.09);break;
      case 'boxes':case 'mail':
        box(biscuit,x,y+.168,z,.471,.33,.38);box(wood,x,y+.17,z,.06,.35,.398);
        box(ivory,x-.136,y+.21,z-.205,.125,.085,.016);break;
      default:
        disk(product==='medicine'?ivory:c,x,y+.156,z,.146,.31);
        disk(product==='oil'?ink:gold,x,y+.335,z,.123,.062);
        box(product==='medicine'?red:ivory,x,y+.183,z-.14,.18,.104,.03);
    }
  }
  // Display bay and window
  // Back wall opposite the entrance desk.
  const b=shelfX;
  if(auditorium){
    box(trim,b,1.53,2.72,2.61,2.71,.12);
    box(id==='cinema'?0x66aacd:0x224840,b,1.68,2.62,2.38,2.04,.08);
    if(id==='cinema'){
      disk(gold,b-.64,2.21,2.53,.24,.04).rotation.x=Math.PI/2;
      for(let j=-1;j<=1;j++)shape(m.geo.cone(1,1,4),j?green:roof,b+j*.51,1.38,2.47-.06*j,.63,j?.88:1.38,.05);
      for(const a of [-1,1])for(let k=0;k<3;k++)box(k%2?red:0x9d3530,b+a*(1.08+.099*k),1.51,2.25+.07*k,.13,2.74,.14);
    }else{
      for(let i=0;i<4;i++)box(ivory,b-.41,1.17+i*.36,2.56,.71+.15*i,.04,.022);
      ring(gold,b+.61,1.75,2.55,.35,.023);
    }
    solid('screen',b,2.54,2.55,.66);
  }else if(back==='rack'){
    solid('shelving',b,2.45,2.52,.73);
    for(const dx of [-1.25,1.25])box(wood,b+dx,1.28,2.47,.105,2.56,.61);
    for(let j=0;j<4;j++){
      box(wood,b,.12+j*.61,2.45,2.58,.097,.62);
      for(let i=0;i<4;i++)item(b+(i-1.5)*.612,.17+j*.61,2.4,j*4+i);
    }
    box(trim,b,2.55,2.45,2.7,.13,.73);
  }else if(back==='shutter'){
    box(trim,b,1.36,2.73,2.65,2.72,.16);
    for(let i=0;i<11;i++)box(i===6?roof:0x99a6a3,b,.145+i*.231,2.61,2.42,.205,.09);
    box(ink,b,.32,2.52,.57,.09,.067);
  }else if(back==='lockers'){
    const n=id==='apartments'||id==='post_office'?5:2;
    solid('cabinets',b,2.57,2.52,.52);
    box(trim,b,1.22,2.58,2.51,2.44,.48);
    for(let i=0;i<4;i++)for(let j=0;j<n;j++){
      const xx=b+(i-1.5)*.607,yy=.08+(j+.5)*2.3/n;
      box((i+j)%2?pale:roof,xx,yy,2.31,.574,2.3/n-.025,.08);
      box(ink,xx,yy+.38/n,2.25,.28,.052,.04);ball(gold,xx+.17,yy-.08,2.25,.041);
    }
  }else if(back==='menu'||back==='tools'||back==='gallery'){
    box(trim,b,1.89,2.72,2.55,1.68,.1);
    box(back==='menu'?0x243f39:biscuit,b,1.89,2.65,2.42,1.55,.06);
    if(back==='menu'){
      for(let i=-1;i<=1;i++){
        item(b+i*.75,2,2.48,i+1);
        for(let j=0;j<3;j++)box(j===0?gold:ivory,b+i*.75,1.85-j*.21,2.6,.54-j*.092,.045,.025);
      }
    }else if(back==='tools'){
      for(let i=-3;i<=3;i++){
        const xx=b+i*.32,h=i%2?1.8:2.17;
        box(wood,xx,h-.22,2.52,.09,.6,.08);
        box(i%2?slate:roof,xx,h+.14,2.52,.28,.16,.14);
        box(gold,xx,h-.47,2.52,.105,.17,.1);
      }
    }else for(let i=-1;i<=1;i++){
      box(ivory,b+i*.74,1.9,2.58,.64,1.11,.054);
      box(stock[i+2],b+i*.74,2.14,2.54,.51,.42,.03);
      for(let j=0;j<3;j++)box(wood,b+i*.74,1.79-j*.134,2.54,.46-.067*j,.039,.023);
    }
  }else{
    const arch=back==='arch';
    box(trim,b,1.58,2.72,2.46,arch?1.3:2.06,.08);
    if(arch){
      disk(trim,b,2,2.72,.95,.07).rotation.x=Math.PI/2;
      disk(glass,b,2,2.65,.84,.07).rotation.x=Math.PI/2;
    }
    box(glass,b,1.58,2.64,2.28,arch?1.13:1.87,.08);
    for(let i=-1;i<=1;i++)box(trim,b+i*.62,1.62,2.55,.066,arch?(i?1.83:2.51):1.96,.066);
    box(trim,b,1.95,2.55,2.36,.066,.066);
    if(back==='curtain')for(const s of [-1,1])for(let i=0;i<4;i++)
      box(i%2?theme:roof,b+s*(1.18-i*.122),1.42,2.44+i*.02,.15,2.82,.15);
    if(id==='church'){
      box(gold,b,1.62,2.45,.11,1.69,.09);box(gold,b,1.98,2.45,.92,.11,.09);
    }
  }
  if(!auditorium)solid('feature',x,z,2.34,2.14);
  const table=(x:number,z:number)=>{
    for(const s of [-1,1])for(const t of [-1,1])box(wood,x+s*.68,.34,z+t*.36,.11,.68,.11);
    box(ink,x,.68,z,1.72,.12,1.02);
    box(biscuit,x,.76,z,1.68,.06,.98);
  };
  const chair=(x:number,z:number,c:number)=>{
    disk(wood,x,.204,z,.096,.409);disk(c,x,.439,z,.26,.109);
  };
  const pot=(x:number,z:number)=>{
    disk(0xb65334,x,.19,z,.254,.38);disk(0xe08a50,x,.38,z,.292,.088);
    for(let j=0;j<6;j++)ball(j%2?green:0x43804d,x+.147*Math.cos(j),.66+j*.042,z+.147*Math.sin(j),.152,.291,.14);
  };
  if(home||feature==='reading'||id==='vehicle_dealer'||feature==='dog'){
    disk(roof,x,.016,z,1.17,.024);disk(pale,x,.03,z,1.065,.012);
  }
  if(id==='garage'||id==='animal_market'){
    for(const a of [-1,1]){
      box(trim,x+a*.99,.12,z,.29,.2,1.78);
      if(id==='garage'){
        box(blue,x+a*.99,1.05,z,.18,2.1,.28);box(gold,x+a*.99,1.9,z,.21,.14,.32);
        box(gold,x+a*.76,.23,z,.55,.1,.14);
      }else for(const t of [-1,1]){
        box(red,x+a*.99,.49,z+t*.86,.086,.98,.086);
        box(red,x+a*.99,.51+t*.23,z,.08,.08,1.79);
      }
    }
  }
  let tendAnimal:((dt:number,px:number,pz:number)=>void)|undefined;
  switch(feature){
    case 'weights':{
      box(blue,x,.44,z,.58,.2,1.62);
      for(const a of [-1,1]){
        box(slate,x+a*.61,.72,z-.42,.1,1.42,.11);
        box(ink,x+a*.32,.22,z+.46,.13,.44,.19);
        disk(ink,x+a*.88,1.46,z-.42,.36,.19).rotation.z=Math.PI/2;
      }
      box(slate,x,1.46,z-.42,2.16,.08,.08);
      break;
    }
    case 'car':case 'engine':case 'tractor':{
      const c=feature==='tractor'?green:shop.id==='garage'?0xe0a631:red;
      box(slate,x,.276,z,1.21,.26,1.72);box(c,x,.54,z,1.32,.4,1.87);
      box(glass,x,.931,z+.129,1.07,.48,.981);box(c,x,1.21,z+.13,1.19,.113,1.1);
      for(const a of [-1,1]){
        for(const b of [-1,1]){
          const r=feature==='tractor'&&b>0?.391:.264;
          disk(ink,x+a*.663,r+.05,z+b*.569,r,.189).rotation.z=Math.PI/2;
          disk(gold,x+a*.773,r+.05,z+b*.569,r*.5,.04).rotation.z=Math.PI/2;
          box(c,x+a*.535,.944,z+.13+b*.47,.063,.51,.078);
        }
        box(ivory,x+a*.447,.549,z-.95,.229,.142,.061);
      }
      box(slate,x,.438,z-.968,.55,.193,.053);
      if(feature==='engine')box(blue,x,1.331,z,.74,.18,.25);
      break;
    }
    case 'vault':case 'clock':case 'radio':case 'oven':{

      box(feature==='oven'?red:slate,x,.887,z+.27,2,1.72,.75);
      box(ink,x,.95,z-.12,1.74,1.27,.062);
      if(feature==='oven'){
        for(let j=-2;j<=2;j++)ball(j%2?red:gold,x+j*.24,.62,z-.181,.14,.16+.19*Math.cos(j),.086);
        box(wood,x,.39,z-.25,2.04,.101,.46);
      }else{
        disk(feature==='clock'?ivory:0x70838b,x,.974,z-.18,.558,.153).rotation.x=Math.PI/2;
        ring(gold,x,.974,z-.291,.472,.041);
        for(let j=0;j<(feature==='clock'?2:3);j++)box(ink,x,.974,z-.34,.073,.822,.056).rotation.z=j*1.03;
        disk(gold,x,.974,z-.402,.115,.142).rotation.x=Math.PI/2;
      }break;
    }
    case 'dog':case 'cow':{
      disk(green,x,.107,z,.88,.14);
      const animal=new AnimalManager(m).spawnAnimal(feature,x,z);
      const root=animal.rig.root;
      room.add(root);
      root.position.set(x,.18,z);
      root.scale.setScalar(feature==='cow'?.72:.9);
      let clock=0;
      tendAnimal=(dt,px,pz)=>{
        clock+=dt;
        const alert=Math.hypot(px-x,pz-z)<2.7;
        const target=alert?Math.atan2(px-x,pz-z):Math.sin(clock*.8)*.54;
        const delta=target-root.rotation.y;
        root.rotation.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*3));
        animal.idleSub=alert?'look_around':clock%10<4?(feature==='cow'?'chew':'sit_lie'):feature==='cow'?'graze':'tail_flick';
        animal.updateProceduralAnimation(dt);
      };
      break;
    }
    case 'sacks':case 'market':case 'garden':case 'parcel':case 'chiller':case 'grill':
      box(theme,x,.402,z,1.95,.71,1.42);
      box(feature==='grill'?slate:wood,x,.8,z,2.02,.117,1.51);
      for(let i=0;i<6;i++)item(x+(i%3-1)*.61,.862,z+(i<3?-.32:.32),i);
      if(feature==='market'||feature==='garden'){
        for(const side of [-1,1])box(wood,x+side*.96,1.292,z+.55,.085,1.19,.085);
        for(let k=-3;k<=3;k++)box(k%2?ivory:theme,x+k*.309,1.926,z+.4,.31,.138,.668).rotation.x=-.21;
      }break;
    case 'tyres':case 'mill':case 'pump':case 'bins':
      for(let j=-1;j<=1;j++){
        const c=feature==='bins'?stock[j+2]:feature==='pump'?red:slate;
        disk(c,x+j*.682,.596,z,.319,1.091);disk(ink,x+j*.682,1.167,z,.351,.093);
        if(feature==='tyres')for(let k=0;k<4;k++)ring(ink,x+j*.682,.196+k*.287,z,.32,.056).rotation.x=Math.PI/2;
        else box(ivory,x+j*.682,.773,z-.31,.329,.31,.061);
      }break;
    case 'lounge':case 'pews':case 'reading':
      box(theme,x,.385,z,1.918,.48,.831);box(theme,x,.839,z+.41,1.918,.82,.242);
      for(let k=-1;k<=1;k++)box(k?biscuit:ivory,x+k*.552,.761,z+.135,.491,.381,.21).rotation.x=.2;
      break;
    case 'exam':
      box(slate,x,.368,z,1.67,.6,.91);box(ivory,x,.749,z,1.91,.226,1.05);
      box(blue,x+.59,.928,z,.41,.163,.792);
      box(red,x-.33,.884,z,.482,.041,.138);box(red,x-.33,.887,z,.138,.041,.482);break;
    case 'boat':
      ball(wood,x,.412,z,1.15,.35,.467);box(wood,x,1.131,z,.066,1.63,.067);
      for(let j=0;j<7;j++)box(ivory,x-.06*(7-j),.894+j*.143,z,.119*(7-j),.148,.056);break;
    case 'school':case 'cinema':break;
    default:
      table(x,z);item(x,.8,z,1);
      if(feature==='tables'||feature==='desk'){chair(x+.2,z-.789,theme);chair(x-.2,z+.789,theme)}
      if(feature==='tailor'){box(wood,x,1.051,z,.07,.681,.07);box(theme,x,1.42,z,.771,.322,.12)}
      if(feature==='saw')disk(slate,x,1,z,.38,.035).rotation.x=Math.PI/2;
      if(feature==='cart')for(const side of [-1,1])ring(ink,x+side*.66,.336,z-.424,.257,.057);
  }
  const sx=auditorium?b:hand*2.48,sz=auditorium?-.92:-1.24;
  solid('side fixture',sx,sz,2.08,1.95);
  switch(side){
    case 'round':case 'stools':case 'booth':
      if(side==='booth'){
        for(const s of [-1,1]){
          box(red,sx,.36,sz+s*.69,1.83,.45,.43);
          box(red,sx,.66,sz+s*.93,1.83,.89,.12);
          box(ivory,sx,.94,sz+s*.93,1.85,.05,.15);
        }
        table(sx,sz);
      }else{
        disk(trim,sx,.36,sz,.12,.72);disk(pale,sx,.75,sz,.68,.09);
        for(const s of [-1,1])chair(sx+s*.83,sz,theme);
      }
      item(sx,.804,sz,2);break;
    case 'bench':case 'sofa':
      for(const s of [-1,1])box(trim,sx+s*.75,.24,sz,.14,.48,.73);
      box(trim,sx,.46,sz,1.92,.16,.79);
      box(side==='sofa'?theme:wood,sx,.83,sz+.34,1.92,.77,.19);
      if(side==='sofa')for(const s of [-1,1]){
        box(theme,sx+s*.46,.59,sz,.89,.18,.64);box(pale,sx+s*.57,.86,sz+.089,.41,.41,.16).rotation.z=s*.23;
      }break;
    case 'desks':case 'seats':
      for(let j=0;j<2;j++)for(const s of [-1,1]){
        const xx=sx+s*.446,zz=sz+j*.96-.46,h=id==='cinema'?(1-j)*.16:0;
        if(h)box(trim,xx,h/2,zz,.89,h,.92);
        box(ink,xx,.21+h,zz,.41,.42,.41);
        const c=id==='cinema'?red:theme;
        box(c,xx,.46+h,zz,.68,.17,.57);
        box(c,xx,.72+h,zz-.249,.68,.66,.125);
        if(side==='desks'){
          box(wood,xx,.39,zz+.37,.19,.78,.16);box(biscuit,xx,.81,zz+.37,.82,.08,.44);
          box(ivory,xx,.87,zz+.37,.36,.024,.31).rotation.y=.12;
        }
      }break;
    case 'queue':
      for(const a of [-1,1]){
        for(const t of [-1,1]){
          disk(trim,sx+a*.75,.39,sz+t*.63,.044,.78);
          disk(trim,sx+a*.75,.069,sz+t*.63,.18,.125);
          ball(gold,sx+a*.75,.8,sz+t*.63,.098);
        }
        box(red,sx,.66,sz+a*.63,1.52,.074,.074);
      }break;
    case 'flowers':
      for(let j=-1;j<=1;j++){
        const xx=sx+j*.65;
        pot(xx,sz+j*.28);
        for(let k=-1;k<=1;k++)ball(stock[j+1],xx+k*.127,1.04-.12*Math.abs(k),sz+j*.28,.127);
      }break;
    case 'rail':
      for(const a of [-1,1])box(trim,sx+a*.89,.81,sz,.07,1.62,.07);
      box(gold,sx,1.62,sz,1.89,.06,.06);
      for(let i=-2;i<=2;i++){
        const xx=sx+.329*i;
        if(id==='clothing'){
          box(stock[i+2],xx,1.05,sz,.29,.83,.54);
          box(stock[i+2],xx,1.29,sz,.29,.29,.82);
          ring(gold,xx,1.53,sz,.097,.019);
        }else item(xx,1.19,sz,i+2);
      }break;
    case 'pallet':
      for(let i=-3;i<=3;i++)box(wood,sx+i*.26,.12,sz,.228,.18,1.37);
      for(let j=0;j<2;j++)for(let i=-1;i<=1;i++){
        box(biscuit,sx+.55*i,.45+j*.47,sz,.51,.45,1.17);
        box(trim,sx+.55*i,.45+j*.47,sz,.059,.46,1.18);
      }break;
    case 'locker':
      for(let j=-1;j<=1;j++){
        box(trim,sx+j*.61,.74,sz,.59,1.48,.69);
        box(roof,sx+j*.61,.74,sz-.359,.53,1.37,.052);
        for(let i=0;i<3;i++)box(ink,sx+j*.61,1.3-i*.079,sz-.398,.31,.034,.034);
        ball(gold,sx+j*.61+.15,.62,sz-.4,.048);
      }break;
    case 'stock':case 'aisle':
      for(let i=0;i<2;i++){
        const y=.14+i*.62;
        box(wood,sx,y,sz,1.91,.14,1.08);
        for(let k=-1;k<=1;k++)for(const a of [-1,1])item(sx+k*.59,y+.079,sz+a*.244,k+2+i);
      }
      for(const a of [-1,1])box(trim,sx+a*.94,.49,sz,.07,.98,1.12);
      break;
  }
  if(auditorium){
    const px=hand*2.63;
    solid('supplies',px,-1.36,1.78,.98);
    table(px,-1.36);
    for(let j=-1;j<=1;j++)item(px+j*.54,.8,-1.36,j+2);
  }
  if(['panorama','arch','curtain'].includes(back)){
    pot(-hand*3.46,-2.54);solid('plant',-hand*3.46,-2.54,.55,.55);
  }
  if(id==='garage')for(const s of [-1,1]){
    ring(ink,x+s*.57,1.08,2.57,.38,.1);
    disk(slate,x+s*.57,1.08,2.56,.27,.11).rotation.x=Math.PI/2;
  }
  return {worker,walls,tendAnimal};
}
