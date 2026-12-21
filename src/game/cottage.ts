import {fitOut} from './interiors';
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
  private tendAnimal?: (dt:number,x:number,z:number)=>void;
  view:'overhead'|'first_person'|'third_person'='overhead';
  get immersive(){return this.view !== 'overhead'}
  private pitch = -.21;
  private topYaw = Math.PI;
  private topPitch = Math.PI/4;
  private targetYaw = Math.PI;
  private targetPitch = Math.PI/4;
  private yaw=0;
  private back=new T.Vector3();
  private walkCam=new T.PerspectiveCamera(74,1,.025,40);
  private sun=new T.DirectionalLight(0xffefd5,1.48);
  private sky=new T.HemisphereLight(0xfff8e6,0xbb947a,1.7);
  private lamp=new T.PointLight(0xffcd8b,4,8,1.6);
  private enclosure=new T.Group();
  toggleView(){
    this.setView(this.view==='overhead'?'first_person':this.view==='first_person'?'third_person':'overhead');
  }
  private setView(view:CottageRoom['view']){
    this.view=view;
    this.actor.root.visible=view!=='first_person';
    this.enclosure.visible=this.immersive && !!this.shop;
    for(const floor of this.floors)floor.getObjectByName('Rear wall')!.visible=this.immersive;
  }
  private get heading(){return this.immersive ? this.yaw : this.topYaw}
  walkCamDirection(x:number,z:number){return x*Math.sin(this.heading)+z*Math.cos(this.heading)}
  turn(angle:number,vertical=0,dt=1/60){
    if(this.immersive){
      this.yaw+=angle;
      this.pitch=T.MathUtils.clamp(this.pitch-vertical,-1.35,1.28);
    }else{
      this.targetYaw+=angle;
      this.targetPitch=T.MathUtils.clamp(this.targetPitch+vertical,
        T.MathUtils.degToRad(CONFIG.camera.minOverheadTiltDeg),
        T.MathUtils.degToRad(CONFIG.camera.maxOverheadTiltDeg));
      const ease=1-Math.exp(-CONFIG.camera.orbitDamping*dt);
      this.topYaw+=(this.targetYaw-this.topYaw)*ease;
      this.topPitch+=(this.targetPitch-this.topPitch)*ease;
    }
  }
  zoomBy(steps:number){
    this.camera.zoom=T.MathUtils.clamp(this.camera.zoom*Math.pow(.88,steps),1,2.5);
    this.camera.updateProjectionMatrix();
  }
  viewCamera(night:number){
    this.sky.intensity=1.7-.86*night;
    this.sun.intensity=1.38-1.15*night;
    this.lamp.intensity=2.6+6*night;
    if(!this.immersive){
      const radius=15*Math.cos(this.topPitch);
      this.camera.position.set(-radius*Math.sin(this.topYaw),1.39+15*Math.sin(this.topPitch),radius*Math.cos(this.topYaw));
      const follow=1-1/this.camera.zoom;
      const x=this.actor.root.position.x*follow,z=this.actor.root.position.z*follow;
      this.camera.position.x+=x;
      this.camera.position.z+=z;
      this.camera.lookAt(x,1.39,z);
      return this.camera;
    }
    const p=this.actor.root.position;
    this.walkCam.position.set(p.x,p.y+(this.shop?1.31:1.05),p.z);
    const third=this.view==='third_person';
    const pitch=third ? T.MathUtils.clamp(this.pitch,-1.12,.55) : this.pitch;
    this.walkCam.rotation.set(pitch,-this.yaw,0,'YXZ');
    if(third){
      // Pull the camera in before it crosses the room shell or the bevelled corners.
      this.walkCam.position.y=p.y+.77;
      const eye=this.walkCam.position;
      const back=this.walkCam.getWorldDirection(this.back).negate();
      let reach=1.96;
      const limit=(gap:number,speed:number)=>{
        if(speed>0) reach=Math.min(reach,Math.max(0,gap)/speed);
      };
      const w=this.shop?3.79:2.57,d=this.shop?2.72:2.04;
      for(const side of [-1,1]){
        limit(w-side*eye.x,side*back.x);
        limit(d-side*eye.z,side*back.z);
        if(!this.shop)limit(3.85+eye.z-side*eye.x,side*back.x-back.z);
      }
      limit(2.76-eye.y,back.y);
      limit(eye.y-.1,-back.y);
      eye.addScaledVector(back,reach);
      this.actor.root.visible=reach>.49;
    }
    return this.walkCam;
  }
  worker?:import('./npc').NpcAgent;
  speech='';
  private talking=0;
  talk(){
    if(!this.worker)return;
    this.speech=this.worker.talkTo(this.actor.x,this.actor.z);
    this.talking=5;
  }
  hint(){
    if(this.talking>0)return this.speech;
    if(!this.worker || !this.shop)return '';
    if(this.shop.id==='garage'&&this.atCounter())return 'Gus · Park within 14 m for repairs and wheels';
    const service=this.shop.service || this.shop.id==='pet_shop' || ['town_hall','farm_supply'].includes(this.shop.id);
    return this.shop.name+' · '+this.worker.name+' · '+this.worker.role+
      (this.atCounter()?(service?' · E for service':' · E to talk'):' · Walk to the counter');
  }
  disposeSigns(){
    this.shopShell.traverse(o=>{
      if(o instanceof T.Mesh && o.userData.roomSign){o.material.map.dispose();o.material.dispose()}
    });
  }
  private shopWalls:Collider[];
  shop?:import('./city').CityBuilding;
  stairTime=0;
  constructor(private m:MaterialLibrary) {
    this.shopShell=new T.Group();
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
    this.sun.position.set(-3,7,-4);
    this.lamp.position.set(0,2.54,.6);
    const panel=(x:number,y:number,z:number,w:number,h:number,d:number,c:number)=>{
      const o=new T.Mesh(m.geo.box(w,h,d),m.getFlatMaterial(c));o.position.set(x,y,z);this.enclosure.add(o);
    };
    panel(0,1.52,-3,8,3.04,.14,0xf2ddb7);
    panel(0,3.06,0,8,.12,6,0xffedd4);
    for(const s of [-1,1]){
      panel(s*2.4,1.67,-2.87,1.98,1.44,.09,0x5d3928);
      panel(s*2.4,1.67,-2.81,1.8,1.28,.06,0x97c4cd);
      panel(s*2.4,1.67,-2.75,.07,1.28,.07,0xffecc8);
      panel(s*2.4,1.67,-2.75,1.8,.07,.07,0xffecc8);
      panel(s*2.4,.94,-2.76,2.12,.12,.31,0x875332);
    }
    for(const s of [-1,1]){
      panel(s*3.98,2.55,0,.16,1.02,6,0xf2ddb7);
      panel(s*1.76,2.9,0,.13,.18,6,0x75482d);
      panel(s*3.85,1.47,-.6,.08,1.24,1.75,0x654128);
      panel(s*3.79,1.47,-.6,.04,1.08,1.59,0x9ac9cf);
      panel(s*3.75,1.47,-.6,.05,1.08,.07,0xffebc7);
      panel(s*3.75,1.47,-.6,.05,.07,1.59,0xffebc7);
    }
    this.enclosure.visible=false;
    this.scene.add(...this.floors,this.actor.root,this.sky,this.sun,this.lamp,this.enclosure);
    this.camera.position.set(0,11,-11);
    this.camera.lookAt(0,1.39,0);
    for(const s of [-1,1]){
      this.walls.push({id:'side'+s,kind:'box',x:s*2.73*this.widthScale,z:0,halfW:.16,halfD:3},
        {id:'end'+s,kind:'box',x:0,z:s*2.17,halfW:3*this.widthScale,halfD:.1});
    }
    this.shopWalls=[];
    this.walls.push({kind:'box',id:'stairs',x:-1.97*this.widthScale,z:-.25,halfW:.52*this.widthScale,halfD:1.08});
    this.loftWalls=[...this.walls,{kind:'box',id:'bed',x:1.76*this.widthScale,z:.84,halfW:.57*this.widthScale,halfD:1.07}];
  }
  private floor(upper:boolean){
    this.upstairs=upper;
    this.floors[0].visible=!upper;
    this.floors[1].visible=upper;
  }
  enter(shop?:import('./city').CityBuilding){
    this.camera.zoom=1;
    this.camera.updateProjectionMatrix();
    this.setView("overhead");
    this.topYaw=this.targetYaw=Math.PI;this.topPitch=this.targetPitch=Math.PI/4;this.pitch=-.21;
    this.yaw=0;
    this.stairTime=0;
    this.floor(false);
    this.shop=shop;
    this.shopShell.visible=!!shop;
    this.floors[0].visible=!shop;
    this.disposeSigns();this.shopShell.clear();this.tendAnimal=undefined;this.worker=undefined;this.talking=0;
    if(shop){
      const interior=fitOut(this.m,this.shopShell,shop);
      this.tendAnimal=interior.tendAnimal;this.worker=interior.worker;this.shopWalls=interior.walls;
    }
    this.actor.setPosition(0,shop?1.66:1.15,Math.PI);
  }
  atCounter(){return !!this.shop && !!this.worker && Math.abs(this.actor.x-this.worker.x)<1.43 && this.actor.z>-.48 && this.actor.z<.84}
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
  atBed(){
    if (!this.upstairs || this.shop || this.stairTime) return false;
    const bed = this.loftWalls.find(wall => wall.id === 'bed');
    return !!bed && bed.kind === 'box' && Math.hypot(
      Math.max(0, Math.abs(this.actor.x - bed.x) - bed.halfW),
      Math.max(0, Math.abs(this.actor.z - bed.z) - bed.halfD)
    ) <= .82;
  }
  atDoor(){return !this.upstairs && Math.abs(this.actor.x)<.9 && this.actor.z>(this.shop?2.12:.88)}
  step(dt:number,x:number,z:number,magnitude:number,sprint:boolean) {
    const len=Math.hypot(x,z)||1;
    const c=Math.cos(this.heading),s=Math.sin(this.heading);
    const dx=x*c-z*s,dz=x*s+z*c;
    const stepped=this.actor.update(dt,dx/len,dz/len,magnitude*this.scale,sprint,this.shop?this.shopWalls:this.upstairs?this.loftWalls:this.walls,3000,true,
      CONFIG.player.radius*this.scale);
    if(this.shop){
      this.actor.root.position.set(this.actor.x,0,this.actor.z);
      this.tendAnimal?.(dt,this.actor.x,this.actor.z);
      this.worker?.workCounter(dt,this.actor.x,this.actor.z);
      this.talking=Math.max(0,this.talking-dt);
      return stepped;
    }
    const limit=3.95+this.actor.z;
    this.actor.x=T.MathUtils.clamp(this.actor.x,-limit,limit);
    this.actor.root.position.set(this.actor.x,0,this.actor.z);
    return stepped;
  }
  fit(aspect:number){
    this.walkCam.aspect=aspect;this.walkCam.updateProjectionMatrix();
    // Fit both axes without clipping the front wall or the floor on narrow screens.
    const h=this.shop?Math.max(3.65,4.54/aspect):Math.max(2.79,3.08/aspect);
    // Project the room footprint onto both camera axes as the view turns.
    const w=this.shop?4.54:3.08, d=this.shop?3.12:2.43;
    const sin=Math.abs(Math.sin(this.topYaw)),cos=Math.abs(Math.cos(this.topYaw));
    const across=w*cos+d*sin;
    const vertical=(w*sin+d*cos)*Math.sin(this.topPitch)+1.55*Math.cos(this.topPitch);
    const fit=Math.max(h,across/aspect,vertical);
    Object.assign(this.camera,{left:-fit*aspect,right:fit*aspect,top:fit,bottom:-fit});
    this.camera.updateProjectionMatrix();
  }
}
