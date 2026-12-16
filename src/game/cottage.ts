import * as T from 'three';
import type { MaterialLibrary } from './materials';
import { PlayerController } from './player';
import { CONFIG } from './config';
import type { Collider } from './config';

// Local cottage coordinates, measured from the top of the 0.56 m plinth.
export function cottageShell(m: MaterialLibrary, widthScale=1, loft=false, store=false) {
  const room = new T.Group();
  function box(mat:T.Material,x:number,y:number,z:number,w:number,h:number,d:number) {
    const piece=new T.Mesh(m.geo.box(w,h,d),mat);
    piece.position.set(x,y,z);
    room.add(piece);
    return piece;
  }
  const dark=m.woodDark, oak=m.woodMedium;
  // Two chamfered corners leave six edges, with the porch facade intact.
  function board(mat:T.Material,z:number,d:number,y:number,h:number) {
    const geom=new T.BoxGeometry(5.7,h,d,1,1,1);
    const pos=geom.attributes.position;
    for(let i=0;i<pos.count;i++)
      pos.setX(i,Math.sign(pos.getX(i))*(2.85+Math.min(0,z+pos.getZ(i)+1.4375)));
    geom.computeVertexNormals();
    const plank=new T.Mesh(geom,mat);
    plank.position.set(0,y,z);
    room.add(plank);
  }
  for(let i=0;i<16;i++) {
    const z=(i-7.5)*.2875;
    if(loft && i>=3 && i<=10){
      // Leave an actual stairwell through the subfloor.
      for(const [a,b] of [[-2.85,-2.46],[-1.48,2.85]]){
        box(dark,(a+b)/2,-.09,z,b-a,.12,.2875);
        box(i%4===1?m.agedPlank:oak,(a+b)/2,-.025,z,b-a,.05,.282);
      }
      continue;
    }
    board(dark,z,.2875,-.09,.12);
    board(i%4===1?m.agedPlank:oak,z,.282,-.025,.05);
  }
  box(m.houseWall,0,1.425,-2.24,3.98,2.85,.12).name='Rear wall';
  box(dark,0,.07,-2.24,4,.14,.12);
  for(const s of [-1,1]){
    box(dark,s*2.36,.07,-1.82,1.23,.14,.13).rotation.y=-s*Math.PI/4;
    box(oak,s*1.03,2.39,2.12,.105,1.26,.14).rotation.z=s*.76;
  }
  box(m.houseWall,0,1.425,2.24,5.7,2.85,.12);
  box(dark,0,2.72,2.16,5.7,.2,.18);
  const frame=.79/widthScale;
  if (!loft) {
  box(dark,0,1.08,2.14,1.36*frame,2.16,.12);
  for(let i=-2;i<=2;i++) box(oak,i*.22*frame,1,2.064,.214*frame,2,.05);
  for(const y of [.29,1.72]) box(dark,0,y,2.025,1.12*frame,.1,.05);
  box(m.tractorYellow,.39*frame,1,1.98,.11*frame,.11,.1);
  }
  function windowFrame(x:number,z:number,side:boolean) {
    const trim=(mat:T.Material,u:number,y:number,w:number,h:number,d:number)=>
      box(mat,x+(side?0:u*frame),y,z+(side?u:0),side?d:w*frame,h,side?w:d);
    trim(dark,0,1.44,1.06,1.06,.12);
    trim(m.windowGlow,0,1.44,.8,.8,.14);
    trim(dark,0,1.44,.06,.84,.16);
    trim(dark,0,1.44,.84,.06,.16);
    trim(oak,0,.90,1.17,.09,.27);
  }
  for(const s of [-1,1]) {
    box(m.houseWall,s*2.79,1.425,.43,.12,2.85,3.74);
    box(dark,s*2.7,.085,.43,.13,.17,3.74);
    box(dark,s*2.7,2.72,.43,.16,.2,3.74);
    const edge=.68*frame;
    box(dark,s*(2.83+edge)/2,.085,2.14,2.83-edge,.17,.14);
    for(const z of [-1.34,2.15]) box(dark,s*2.68,1.42,z,.19,2.84,.19);
    if(!loft) windowFrame(s*1.78,2.13,false);
    if(!loft) windowFrame(s*2.68,0,true);
  }

  if(loft){
    windowFrame(.15,2.13,false);
    box(dark,0,.09,2.12,1.6,.18,.13);
    for(const side of [-1,1]){
      box(oak,side*1.58,1.43,2.1,.15,2.8,.15);
      box(dark,side*2.47,.45,.43,.17,.9,3.6);
      box(oak,side*2.14,1.81,2.05,.17,2.25,.2).rotation.z=side*.37;
    }
    box(dark,1.76,.24,.84,1.14,.44,2.14);
    box(oak,1.76,.58,1.9,1.18,1.15,.12);
    box(m.barnTrim,1.76,.58,.84,1.08,.27,2.05);
    box(m.barnRed,1.76,.69,.49,1.1,.19,1.39);
    box(m.barnTrim,1.76,.8,1.06,1.11,.08,.19);
    box(m.barnTrim,1.76,.83,1.54,.82,.23,.41);
    for(const x of [1.31,2.21]) box(m.tractorYellow,x,.79,.08,.055,.025,.52);
  }
  if(store) return room;
  // View the same staircase from opposite landings.
  const sx=-1.97;
  const rise=loft?0:.171, run=.235;
  if(loft){
    box(dark,sx,-.36,-.29,1.02,.06,2.32);
    for(const s of [-1,1])box(dark,sx+s*.5,-.18,-.29,.06,.36,2.32);
  } else box(dark,sx,.008,-.25,1.04,.016,2.16);
  for(let i=0;i<9;i++){
    const y=.065+i*rise,z=-1.2+i*run;
    const tread=loft ? .015-(8-i)*.04 : y;
    box(dark,sx,tread-.035,z,.94,.07,run);
    if(!loft) box(dark,sx,y/2,z,.92,y,run-.01);
    box(loft && i<5?dark:oak,sx,tread,z,.99,.055,run);
    box(loft?oak:m.agedPlank,sx,tread+.014,z-run/2,.99,.045,.035);
    for(const side of [-1,1]) if(i%2===0){
      box(dark,sx+side*.49,y+.31,z,.075,.66,.075);
      box(oak,sx+side*.49,y+.65,z,.105,.08,.105);
    }
  }
  for(const side of [-1,1]){
    box(dark,sx+side*.49,.69+4*rise,-.26,.093,.085,Math.hypot(run,rise)*8+.14)
      .rotation.x=-Math.atan2(rise,run);
  }
  if(loft) box(dark,sx,.69,-1.2,1,.085,.09);
  return room;
}

export class CottageRoom {
  private readonly scale = .55;
  private readonly widthScale = 1;
  private floors:T.Group[];
  upstairs=false;
  private loftWalls:Collider[];
  scene=new T.Scene();
  camera=new T.OrthographicCamera(-5,5,4,-4,.1,60);
  actor:PlayerController;
  walls:Collider[]=[];
  private shopShell:T.Group;
  private display=new T.Group();
  private shopWalls:Collider[];
  shop?:import('./city').CityBuilding;
  stairTime=0;
  constructor(private m:MaterialLibrary) {
    this.shopShell=cottageShell(m,1,false,true);
    this.shopShell.getObjectByName('Rear wall')!.visible=false;
    this.shopShell.add(this.display);
    this.shopShell.visible=false;
    this.scene.add(this.shopShell);
    this.floors=[false,true].map(loft=>{
    const shell=cottageShell(m,this.widthScale,loft);
    // Stage the cutaway like an RPG room while keeping the original asset intact.

    shell.getObjectByName('Rear wall')!.visible=false;
    shell.visible=!loft;
    return shell;
    });
    this.actor=new PlayerController(m);
    this.actor.root.scale.setScalar(this.scale);
    this.scene.background=new T.Color(0x17131c);
    const sun=new T.DirectionalLight(0xffe2b4,1.6);
    sun.position.set(-3,7,-4);
    this.scene.add(...this.floors,this.actor.root,new T.HemisphereLight(0xfff4dd,0xeca778,2),sun);
    this.camera.position.set(0,11,-11);
    this.camera.lookAt(0,1.39,0);
    for(const s of [-1,1]){
      this.walls.push({id:'side'+s,kind:'box',x:s*2.73*this.widthScale,z:0,halfW:.16,halfD:3},
        {id:'end'+s,kind:'box',x:0,z:s*2.17,halfW:3*this.widthScale,halfD:.1});
    }
    this.shopWalls=[...this.walls,{kind:'box',id:'counter',x:0,z:-1.45,halfW:1.56,halfD:.37},
      ...[-1,1].map(side=>({kind:'box' as const,id:'rack'+side,x:side*2.19,z:.26,halfW:.36,halfD:1.35}))];
    this.walls.push({kind:'box',id:'stairs',x:-1.97*this.widthScale,z:-.25,halfW:.52*this.widthScale,halfD:1.08});
    this.loftWalls=[...this.walls,{kind:'box',id:'bed',x:1.76*this.widthScale,z:.84,halfW:.57*this.widthScale,halfD:1.07}];
  }
  private floor(upper:boolean){
    this.upstairs=upper;
    this.floors[0].visible=!upper;
    this.floors[1].visible=upper;
  }
  private stock(shop:import('./city').CityBuilding){
    const m=this.m;
    this.display.clear();
    const box=(mat:T.Material,x:number,y:number,z:number,w:number,h:number,d:number)=>{
      const part=new T.Mesh(m.geo.box(w,h,d),mat);
      part.position.set(x,y,z);this.display.add(part);return part;
    };
    const motor=shop.district==='Motor Row',pet=shop.district==='Willow Pens';
    const produce=['supermarket','grocer','food_store','farm_supply','florist'].includes(shop.id);
    const green=m.shutterGreen,blue=m.awningBlue;
    const accent=motor?blue:pet?m.tractorYellow:produce?green:m.barnRed;
    const fruit=m.geo.sphere(.095),tyre=m.geo.torus(.24,.09,6,16);
    box(m.woodMedium,0,.34,-1.45,3,.68,.65);
    box(m.woodDark,0,.72,-1.45,3.12,.1,.74);
    box(accent,0,.55,-1.12,3,.16,.03);
    box(m.metalDark,1,.88,-1.45,.41,.23,.34);
    box(m.barnTrim,1,1,-1.45,.34,.06,.24);
    for(const side of [-1,1]){
      const x=side*2.19;
      for(const z of [-1,1.52])box(m.woodDark,x,.74,z,.56,1.48,.09);
      for(let i=0;i<3;i++){
        const y=.12+i*.49;
        box(m.woodMedium,x,y,.26,.68,.09,2.63);
        for(let j=0;j<4;j++){
          const z=-.68+j*.62;
          const mat=[accent,m.tractorYellow,m.barnTrim,m.barnRed,green][(i+j+shop.id.length)%5];
          if(motor){
            const wheel=new T.Mesh(tyre,m.metalDark);
            wheel.rotation.y=Math.PI/2;wheel.scale.setScalar(.64);
            wheel.position.set(x,y+.26,z);this.display.add(wheel);
            box(mat,x,y+.26,z,.12,.19,.19);
          }else if(produce){
            box(m.agedPlank,x,y+.11,z,.58,.17,.56);
            for(const a of [-1,1])for(const b of [-1,1]){
              const item=new T.Mesh(fruit,mat);item.position.set(x+a*.12,y+.25,z+b*.12);
              this.display.add(item);
            }
          }else{
            box(mat,x,y+.22,z,.4,.36,.45);
            box(m.barnTrim,x-side*.21,y+.21,z,.03,.13,.3);
            if(pet)box(accent,x,y+.42,z,.29,.055,.42);
          }
        }
      }
    }
    if(pet){
      // Paw emblem on the counter
      for(const [x,y,r] of [[0,.3,1.45],[-.19,.44,.65],[0,.51,.65],[.19,.44,.65]]){
        const pad=new T.Mesh(fruit,m.barnTrim);pad.position.set(x,y,-1.09);pad.scale.setScalar(r);this.display.add(pad);
      }
    }
  }
  enter(shop?:import('./city').CityBuilding){
    this.stairTime=0;
    this.floor(false);
    this.shop=shop;
    this.shopShell.visible=!!shop;
    this.floors[0].visible=!shop;
    if(shop)this.stock(shop);
    this.actor.setPosition(0,1.15,Math.PI);
  }
  atCounter(){return !!this.shop && Math.abs(this.actor.x)<1.6 && this.actor.z<-.25}
  startStairs(z:number){
    if(this.shop || Math.abs(this.actor.x+1.97)>.5 ||
      !(this.upstairs ? z>0 && this.actor.z>=1.12 && this.actor.z<1.4 : z<0 && this.actor.z<=-1.6))return;
    this.stairTime=.001;
  }
  climb(dt:number){
    this.stairTime=Math.min(1,this.stairTime+dt/1.18);
    const t=this.stairTime;
    const dir=this.upstairs?-1:1;
    const step=this.actor.update(dt,0,dir,.45,false,[],3000,true);
    this.actor.x=T.MathUtils.lerp(this.actor.x,-1.97,Math.min(1,dt*15));
    this.actor.z=this.upstairs?1.16-2.35*t:-1.64+2.36*t;
    this.actor.root.position.set(this.actor.x,this.upstairs?-.33*t:1.46*T.MathUtils.smoothstep(t,.11,1),this.actor.z);
    return step;
  }
  finishStairs(){
    this.floor(!this.upstairs);
    this.stairTime=0;
    this.actor.setPosition(-1.97,this.upstairs?1.32:-1.66,this.upstairs?0:Math.PI);
  }
  atDoor(){return !this.upstairs && Math.abs(this.actor.x)<.9 && this.actor.z>.88}
  step(dt:number,x:number,z:number,magnitude:number,sprint:boolean) {
    const len=Math.hypot(x,z)||1;
    const stepped=this.actor.update(dt,-x/len,-z/len,magnitude*this.scale,sprint,this.shop?this.shopWalls:this.upstairs?this.loftWalls:this.walls,3000,true,
      CONFIG.player.radius*this.scale);
    const limit=3.95+this.actor.z;
    this.actor.x=T.MathUtils.clamp(this.actor.x,-limit,limit);
    this.actor.root.position.set(this.actor.x,0,this.actor.z);
    return stepped;
  }
  fit(aspect:number){
    // Fit both axes without clipping the front wall or the floor on narrow screens.
    const h=Math.max(2.79,3.08/aspect);
    Object.assign(this.camera,{left:-h*aspect,right:h*aspect,top:h,bottom:-h});
    this.camera.updateProjectionMatrix();
  }
}
