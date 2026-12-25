import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {fitOut} from './interiors';
import * as T from 'three';
import type { MaterialLibrary } from './materials';
import { PlayerController } from './player';
import { CONFIG } from './config';
import type { Collider } from './config';

// The loft threshold is halfway along the shared stair flight.
const stairBase=-1.4375, stairRun=2.3, stairRise=2.2;
const stairThreshold=stairBase+stairRun/2;

// Local cottage coordinates, measured from the top of the 0.56 m plinth.
export function cottageShell(m: MaterialLibrary, widthScale=1, loft=false, store=false) {
  const room = new T.Group();
  function box(mat:T.Material,x:number,y:number,z:number,w:number,h:number,d:number) {
    const piece=new T.Mesh(m.geo.box(w,h,d),mat);
    piece.position.set(x,y,z);
    room.add(piece);
    return piece;
  }
  function soft(mat:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,r:number){
    const mesh=new T.Mesh(new RoundedBoxGeometry(w,h,d,2,r),mat);
    mesh.userData.cottageOwned=true;
    mesh.position.set(x,y,z);
    room.add(mesh);
    return mesh;
  }
  // Soft painted pools keep the room lit on devices without shadow maps.
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d')!;
  const gradient=ctx.createRadialGradient(64,64,0,64,64,64);
  gradient.addColorStop(0,'white');
  gradient.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,128,128);
  const mask=new T.CanvasTexture(canvas);
  const daylight=new T.MeshBasicMaterial({map:mask,color:0xffdb89,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  const amber=daylight.clone();
  amber.color.set(0xffa447);
  room.userData.lighting={mask,daylight,amber};
  function pool(x:number,z:number,w:number,d:number,mat:T.Material){
    const plane=new T.Mesh(new T.PlaneGeometry(w,d),mat);
    plane.userData.cottageOwned=true;
    plane.rotation.x=-Math.PI/2;
    plane.position.set(x,.025,z);
    room.add(plane);
  }
  const dark=m.woodDark, oak=m.woodMedium;

  // Four extra courses leave a clear approach to the stair foot.
  for(let i=-8;i<16;i++) {
    const z=(i-7.5)*.2875;
    const spans=loft && i>=3 && i<=10 ? [[-2.85,-2.46],[-1.48,4]] : [[-2.85,4]];
    for(const [a,b] of spans){
      box(dark,(a+b)/2,-.09,z,b-a,.12,.2875);
      box(i%4===1?m.agedPlank:oak,(a+b)/2,-.025,z,b-a,.05,.282);
    }
  }
  // Continue the plaster above the cornice so high and wide orbits stay enclosed.
  for(const z of [-4.54,2.24])box(m.houseWall,.575,5.925,z,6.85,6.15,.12);
  for(const x of [-2.79,3.94])box(m.houseWall,x,5.925,-1.15,.12,6.15,6.9);
  const rear=new T.Group();
  rear.name='Rear wall';
  room.add(rear);
  rear.add(box(m.houseWall,.575,1.425,-4.54,6.85,2.85,.12),box(dark,.575,2.8,-4.54,6.85,.14,.16));
  box(dark,.575,.07,-4.46,6.85,.14,.12);

  for(const s of [-1,1]){
    box(oak,s*1.03,2.39,2.12,.105,1.26,.14).rotation.z=s*.76;
  }
  box(m.houseWall,.575,1.425,2.24,6.85,2.85,.12);
  box(dark,.575,2.72,2.16,6.85,.2,.18);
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
    const pane=new T.Mesh(new T.PlaneGeometry(.87*frame,.87),new T.MeshBasicMaterial({color:0xffedce}));
    pane.rotation.y=side?-Math.sign(x)*Math.PI/2:Math.PI;
    pane.position.set(x,1.44,z);
    pane.translateZ(.071);
    pane.userData.windowView={x,side};
    room.add(pane);
    if(!side)pool(x,.8,1.8,3.1,daylight);
    else pool(x-Math.sign(x)*1.2,z,3,1.5,daylight);
    trim(oak,0,1.99,1.17,.08,.21);
    for(const sign of [-1,1])trim(oak,sign*.49,1.44,.084,1.01,.17);
    trim(dark,0,1.44,.06,.84,.16);
    trim(dark,0,1.44,.84,.06,.16);
    trim(oak,0,.90,1.17,.09,.27);
  }
  for(const s of [-1,1]) {
    const offset=s>0?1.15:0;
    box(m.houseWall,offset+s*2.79,1.425,-1.15,.12,2.85,6.9);
    box(dark,offset+s*2.7,.085,-1.15,.13,.17,6.9);
    box(dark,offset+s*2.7,2.72,-1.15,.16,.2,6.9);
    const edge=.68*frame;
    box(dark,s*(2.83+offset+edge)/2,.085,2.14,2.83+offset-edge,.17,.14);
    for(const z of [-4.44,2.15]) box(dark,offset+s*2.68,1.42,z,.19,2.84,.19);
    if(!loft) windowFrame(offset+s*1.78,2.13,false);
    if(!loft) windowFrame(offset+s*2.68,0,true);
  }

  if(loft){
    windowFrame(.15,2.13,false);
    box(dark,0,.09,2.12,1.6,.18,.13);
    for(const side of [-1,1]){
      box(oak,side*1.58,1.43,2.1,.15,2.8,.15);
      box(dark,side>0?3.62:-2.47,.45,.43,.17,.9,3.6);
      box(oak,side*2.14,1.81,2.05,.17,2.25,.2).rotation.z=side*.37;
    }
  }
  if(loft){
    const quilt=m.getFlatMaterial(0xa6392a),stitch=m.getFlatMaterial(0xd57847);
    // Slatted headboard, raised frame, tucked quilt and piped pillows.
    for(const x of [1.23,2.29]){
      for(const z of [-.15,1.82]){
        const h=z>0?1.18:.66;
        box(dark,x,h/2,z,.105,h,.105);
        soft(oak,x,h,z,.14,.085,.14,.018);
      }
      box(oak,x,.29,.84,.09,.19,2);
    }
    for(let i=0;i<7;i++)box(oak,1.34+i*.14,.71,1.84,.132,.78,.08);
    soft(dark,1.76,1.1,1.84,1.14,.105,.14,.022);
    box(oak,1.76,.39,-.16,1.03,.32,.085);
    soft(m.barnTrim,1.76,.47,.84,1.06,.3,1.91,.09);
    soft(quilt,1.76,.59,.52,1.09,.24,1.32,.085);
    for(const x of [1.35,1.4,2.12,2.17])box(stitch,x,.711,.53,.017,.005,1.16);
    soft(m.barnTrim,1.76,.69,1.11,1.08,.105,.19,.045);
    for(const x of [1.52,2])soft(m.barnTrim,x,.726,1.51,.47,.17,.39,.084).rotation.x=-.18;
    box(dark,2.85,.31,1.53,.57,.62,.54);
    box(oak,2.85,.65,1.53,.62,.075,.59);
    for(const y of [.2,.46]){
      box(oak,2.85,y,1.25,.51,.22,.04);
      box(m.tractorYellow,2.85,y,1.21,.08,.05,.055);
    }
  }
  if(store) return room;
  // Record furniture footprints with their meshes so both floors stay walkable.
  const fixtures:Collider[]=room.userData.fixtures=[];
  function fixture(id:string,x:number,z:number,w:number,d:number){
    fixtures.push({id,kind:'box',x,z,halfW:w/2,halfD:d/2});
  }
  const linen=m.getFlatMaterial(0xffdfa9), rust=m.getFlatMaterial(0xb04c2d), brass=m.tractorYellow;
  function table(id:string,x:number,z:number,w:number,d:number,h:number){
    fixture(id,x,z,w,d);
    soft(oak,x,h-.04,z,w,.08,d,.023);
    box(dark,x,h-.11,z,w-.075,.075,d-.075);
    for(const a of [-1,1])for(const b of [-1,1])
      box(dark,x+a*(w/2-.06),h/2,z+b*(d/2-.06),.075,h-.05,.075);
  }
  function plant(x:number,y:number,z:number){
    box(linen,x,y+.08,z,.19,.16,.19);
    for(let i=0;i<7;i++){
      const a=i*2.4;
      box(i%2?m.leafBright:m.leafMid,x+.09*Math.sin(a),y+.21,z+.09*Math.cos(a),.085,.05,.24)
        .rotation.set(.45,a,0,'YXZ');
    }
  }
  const rugZ=loft?-1.31:-2.3;
  box(linen,.22,.009,rugZ,2,.018,1.47);
  for(const side of [-1,1])for(const inset of [.83,.9])
    box(rust,.22+side*inset,.021,rugZ,.032,.01,1.47);
  if(loft){
    fixture('nightstand',2.85,1.53,.62,.59);
    table('desk',.24,1.78,1.26,.54,.6);
    plant(.66,.6,1.79);
    for(const side of [-1,1])box(linen,.16+side*.1,.63,1.73,.19,.052,.25).rotation.z=side*.12;
    fixture('trunk',-.94,1.78,.72,.46);
    box(oak,-.94,.21,1.78,.72,.42,.46);
    for(const x of [-1.19,-.69])box(dark,x,.22,1.78,.055,.445,.48);
    box(brass,-.94,.27,1.53,.1,.11,.04);
    fixture('dresser',2.26,-2.79,.72,.54);
    box(oak,2.26,.4,-2.79,.72,.8,.54);
    plant(2.26,.8,-2.79);
  }else{
    const kitchenStart=room.children.length;
    table('dining',1.54,1.57,.76,.67,.59);
    box(linen,1.54,.598,1.57,.35,.015,.68);
    plant(1.54,.61,1.57);
    for(const side of [-1,1]){
      const x=1.54+side*.57;
      table('chair'+side,x,1.57,.34,.4,.32);
      box(dark,x+side*.15,.5,1.57,.05,.38,.4);
    }
    fixture('sink',2.32,.14,.55,1.61);
    fixture('stove',1.83,-.82,1.53,.54);
    for(const [x,z,w,d] of [[2.32,.14,.55,1.61],[1.83,-.82,1.53,.54]]){
      box(linen,x,.3,z,w,.6,d);
      box(oak,x,.63,z,w+.03,.07,d+.03);
    }
    const iron=m.getFlatMaterial(0x403934);
    box(iron,2.32,.68,.24,.42,.05,.57);
    box(m.getFlatMaterial(0x95b6bc),2.32,.71,.24,.36,.02,.49);
    box(iron,1.79,.35,-.82,.53,.67,.56);
    for(const a of [-1,1])for(const b of [-1,1])
      box(dark,1.79+a*.12,.7,-.82+b*.12,.17,.03,.17);
    // Faucet, cabinet fronts, oven glass, brass handle and stove controls.
    box(iron,2.57,.83,.24,.038,.34,.038);
    box(iron,2.49,.99,.24,.18,.035,.04);
    box(iron,2.41,.95,.24,.04,.105,.04);
    for(const z of [-.25,.14,.53]){
      box(oak,2.04,.31,z,.03,.51,.36);
      box(brass,2.01,.48,z,.04,.035,.14);
    }
    box(dark,1.79,.31,-1.11,.45,.37,.03);
    box(m.getFlatMaterial(0x283235),1.79,.32,-1.13,.37,.24,.02);
    box(brass,1.79,.52,-1.15,.4,.028,.04);
    for(let i=0;i<4;i++)box(oak,1.61+i*.12,.62,-1.12,.06,.06,.04);
    plant(2.32,.67,.78);
    for(const part of room.children.slice(kitchenStart))part.position.x+=1.15;
    for(const item of fixtures)item.x+=1.15;
    fixture('sofa',.25,-1.56,1.42,.67);
    box(dark,.25,.18,-1.56,1.42,.27,.67);
    soft(linen,.25,.51,-1.32,1.31,.54,.21,.075);
    for(const side of [-1,1]){
      soft(linen,.25+side*.304,.36,-1.65,.598,.17,.45,.055);
      box(oak,.25+side*.66,.41,-1.56,.13,.28,.68);
      soft(side===1?rust:m.woodLight,.25+side*.41,.57,-1.54,.32,.29,.17,.073).rotation.z=side*.22;
    }
    table('coffee',.25,-2.56,1,.48,.34);
    plant(.04,.34,-2.56);
    box(rust,.51,.377,-2.55,.21,.07,.27).rotation.y=.31;
    table('lamp stand',1.76,-2.49,.48,.47,.48);
  }
  const lx=loft?2.85:1.76,lz=loft?1.53:-2.49,ly=loft?.69:.48;
  for(const y of [.032,.345])box(dark,lx,ly+y,lz,.24,.06,.24);
  box(m.windowGlow,lx,ly+.19,lz,.17,.26,.17);
  for(const a of [-1,1])for(const b of [-1,1])box(oak,lx+a*.092,ly+.19,lz+b*.092,.022,.27,.022);
  box(brass,lx,ly+.4,lz,.09,.065,.09);
  const glow=new T.PointLight(0xffb45d,1,3.6,1.6);
  glow.name='Lantern';
  glow.position.set(lx,ly+.28,lz);
  room.add(glow);
  pool(lx,lz,2.9,2.9,amber);
  for(const item of fixtures)if(item.kind==='box'){
    box(m.contactShadow,item.x,.004,item.z,item.halfW*2+.05,.003,item.halfD*2+.05);
  }
  // Both rooms share the same flight, measured relative to their own floor.
  const sx=-1.97, run=stairRun/11, rise=stairRise/11, top=loft?0:stairRise;
  const start=stairBase, end=start+11*run;
  for(let i=0;i<11;i++){
    const z=start+(i+.5)*run, y=top-(10-i)*rise;
    box(dark,sx,y-(rise+.054)/2,z,.96,rise-.054,run-.003);
    box(oak,sx,y-.027,z,.98,.054,run-.002);
    box(m.agedPlank,sx,y-.027,z-run*.5-.003,.99,.048,.007);
    if(!loft && i%2===0)for(const side of [-1,1])
      box(dark,sx+side*.49,y+.29,z,.065,.61,.065);
  }
  if(!loft){
    fixture('landing',sx,1.48,1.46,1.25);
    // Loft edge, joists and an open landing above the bottom floor.
    box(dark,sx,top-.125,1.48,1.46,.17,1.23);
    for(let i=0;i<6;i++)box(oak,sx,top-.02,end+(i+.5)*.207,1.46,.04,.204);
    for(const x of [sx-.59,sx+.59]){
      box(dark,x,1.03,1.94,.14,2.06,.14);
      box(dark,x,1.71,1.56,.11,.94,.11).rotation.x=-.78;
    }
    for(const side of [-1,1]){
      box(oak,sx+side*.49,1.8,start+5.5*run,.09,.08,Math.hypot(run,rise)*10+.12)
        .rotation.x=-Math.atan2(rise,run);
      box(dark,sx+side*.49,top+.29,1.96,.08,.62,.08);
      box(oak,sx+side*.49,top+.6,1.36,.09,.08,1.24);
    }
  }else{
    for(const side of [-1,1]){
      box(dark,sx+side*.52,-1.15,-.2875,.065,2.3,2.3);
      for(let i=0;i<=4;i++)box(dark,sx+side*.49,.31,start+i*.56,.075,.62,.075);
      box(oak,sx+side*.49,.64,-.2875,.095,.08,2.34);
    }
    box(dark,sx,.64,start,1,.08,.09);
  }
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
  private houseCam=new T.PerspectiveCamera(CONFIG.camera.overheadFov,1,.03,60);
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
    if(!this.shop && this.floors?.length){
      const floor=this.floors[Number(this.upstairs)];
      const {daylight,amber}=floor.userData.lighting;
      for(const pane of this.windows.keys())pane.material.color.setRGB(1-.67*night,1-.59*night,1-.39*night);
      daylight.opacity=.21*(1-night);
      amber.opacity=.085+.26*night;
      const lantern=floor.getObjectByName('Lantern') as T.PointLight;
      lantern.intensity=.64+2.1*night;
      this.sky.color.set(0xfff5df).lerp(this.moonTint,night);
      this.sun.intensity=1.65-1.43*night;
    }
    if(!this.immersive && !this.shop){
      // Orbit around the farmer. Dolly instead of narrowing the lens.
      const cam=this.houseCam, p=this.actor.root.position;
      const distance=6.7/this.camera.zoom;
      const x=p.x,z=p.z;
      const dx=-Math.sin(this.topYaw), dz=Math.cos(this.topYaw);
      const y=p.y+.46;
      // Keep the lens and manual zoom stable. When the room runs out of
      // space, lift the boom instead of pushing through the farmer.
      let radius=distance*Math.cos(this.topPitch);
      if(Math.abs(dx)>1e-6)radius=Math.min(radius,((dx<0?-2.5:3.65)-x)/dx);
      if(Math.abs(dz)>1e-6)radius=Math.min(radius,((dz<0?-4.25:1.86)-z)/dz);
      radius=Math.max(.01,radius);
      const reach=Math.max(.85*distance,radius/Math.cos(this.topPitch));

      // Clear the loft opening, rails and landing. Ease into the steeper
      // view on approach and restore the chosen tilt after stepping off.
      const side=Math.abs(x+1.97);
      const gap=Math.max(stairBase-z,z-stairBase-stairRun,0);
      const onFlight=(1-T.MathUtils.smoothstep(side,.2,.85))*
        (1-T.MathUtils.smoothstep(gap,0,.7));
      const depth=this.upstairs?T.MathUtils.smoothstep(-p.y,0,.85):0;
      const across=Math.abs(dx);
      const uphill=Math.max(0,dz);
      const slope=this.upstairs
        ? .76+depth*(.39+.19*across)
        : .76+Math.max(across*.49,uphill*.54);
      radius=Math.min(radius,T.MathUtils.lerp(radius,reach*Math.cos(slope),onFlight));
      // Keep a view over the high side of the flight from the adjacent aisle.
      if(!this.upstairs && x>-1.45 && dx<0){
        const near=1-T.MathUtils.smoothstep(x,-1.15,.85);
        const behind=1-T.MathUtils.smoothstep(gap,.15,1.45);
        const lift=near*behind*T.MathUtils.smoothstep(-dx,.05,.45);
        radius=Math.min(radius,T.MathUtils.lerp(radius,reach*.13,lift));
      }
      this.actor.root.visible=true;
      cam.position.set(x+dx*radius,y+Math.sqrt(reach*reach-radius*radius),z+dz*radius);
      cam.lookAt(x,y,z);
      return cam;
    }
    if(!this.immersive){
      const radius=15*Math.cos(this.topPitch);
      this.camera.position.set(-radius*Math.sin(this.topYaw),1.39+15*Math.sin(this.topPitch),radius*Math.cos(this.topYaw));
      const follow=1-1/this.camera.zoom;
      const x=this.actor.root.position.x*follow,z=this.actor.root.position.z*follow,height=1.39;
      this.camera.position.x+=x;
      this.camera.position.z+=z;
      this.camera.lookAt(x,height,z);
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
        limit((!this.shop&&side>0?3.72:w)-side*eye.x,side*back.x);
        limit((!this.shop&&side<0?4.35:d)-side*eye.z,side*back.z);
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
    if(this.stairCommitted)return this.upstairs?'Upstairs ↑':'Downstairs ↓';
    if(!this.shop && (this.stairTime || this.nearStairs()))return this.upstairs?'Downstairs ↓':'Upstairs ↑';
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
  private moonTint=new T.Color(0x9eb5ec);
  private windows=new Map<T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>,T.WebGLRenderTarget>();
  private exterior?:T.Object3D;
  private refreshAt=0;
  private windowIndex=0;
  // Cache one small ranch view per pane. Refresh one at a time while indoors.
  updateWindows(renderer:T.WebGLRenderer,outdoors:T.Scene,player:T.Object3D){
    if(this.shop)return;
    const house=this.exterior??=outdoors.getObjectByName('storybook-thatched-cottage');
    if(!house)return;
    const now=performance.now();
    const count=this.upstairs?1:4;
    let index=0, refreshed=false;
    for(const [pane,target] of this.windows){
      if(!pane.parent?.visible)continue;
      const due=index++===this.windowIndex%count && now>=this.refreshAt;
      if(pane.material.map && !due)continue;
      refreshed=true;
      const {x,side}=pane.userData.windowView;
      const lens=new T.PerspectiveCamera(66,target.width/target.height,.08,140);
      lens.position.set(side?Math.sign(x)*2.95:x-.575,this.upstairs?4.1:2,side?0:2.52);
      house.localToWorld(lens.position);
      lens.quaternion.copy(house.getWorldQuaternion(new T.Quaternion()));
      lens.rotateY(pane.rotation.y+Math.PI);
      lens.rotateX(this.upstairs?-.14:-.055);
      const before=renderer.getRenderTarget(),showPlayer=player.visible,showHouse=house.visible;
      try{
        player.visible=house.visible=false;
        renderer.setRenderTarget(target);
        renderer.render(outdoors,lens);
      }finally{
        renderer.setRenderTarget(before);
        player.visible=showPlayer;
        house.visible=showHouse;
      }
      if(!pane.material.map){
        pane.material.map=target.texture;
        pane.material.color.set(0xffffff);
        pane.material.needsUpdate=true;
      }
    }
    if(refreshed){this.windowIndex++;this.refreshAt=now+3000;}
  }
  dispose(){
    this.disposeSigns();
    this.sun.shadow.dispose();
    for(const [pane,target] of this.windows){
      target.dispose();pane.material.dispose();pane.geometry.dispose();
    }
    for(const floor of this.floors){
      const {mask,daylight,amber}=floor.userData.lighting;
      mask.dispose();daylight.dispose();amber.dispose();
    }
    for(const floor of this.floors)floor.traverse(o=>{
      if(o instanceof T.Mesh && o.userData.cottageOwned)o.geometry.dispose();
    });
  }
  private shopWalls:Collider[];
  shop?:import('./city').CityBuilding;
  private stairStart=0;
  private stairX=0;
  stairCommitted=false;
  stairTime=0;
  constructor(private m:MaterialLibrary) {
    this.shopShell=new T.Group();
    this.shopShell.visible=false;
    this.scene.add(this.shopShell);
    this.floors=[false,true].map(loft=>{
    const shell=cottageShell(m,this.widthScale,loft);
    shell.traverse(o=>{
      if(o instanceof T.Mesh){
        if(o.userData.windowView)this.windows.set(o,new T.WebGLRenderTarget(256,320));
        o.receiveShadow=true;
        o.castShadow=o.position.y>0 && o.position.y<2 && o.geometry.parameters?.height<2.1;
      }
    });
    shell.visible=!loft;
    return shell;
    });
    this.actor=new PlayerController(m);
    this.actor.root.scale.setScalar(this.scale);
    const foundation=new T.Mesh(m.geo.box(60,.1,60),m.getFlatMaterial(0x473428));
    foundation.position.y=-.2;
    this.floors[0].add(foundation);
    const below=foundation.clone();below.position.y=-2.32;this.floors[1].add(below);
    this.scene.background=new T.Color(0x17131c);
    this.sun.position.set(3,6,4);
    this.sun.castShadow=true;
    Object.assign(this.sun.shadow.camera,{left:-6,right:6,top:6,bottom:-6,near:.1,far:18});
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.shadow.mapSize.set(1024,1024);
    this.sun.shadow.normalBias=.012;
    this.sun.shadow.bias=-.0004;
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
      this.walls.push({id:'side'+s,kind:'box',x:s<0?-2.73:3.88,z:-1.15,halfW:.16,halfD:3.6},
        {id:'end'+s,kind:'box',x:.575,z:s<0?-4.47:2.17,halfW:3.5,halfD:.1});
    }
    this.shopWalls=[];
    this.walls.push({kind:'box',id:'stairs',x:-1.97*this.widthScale,z:-.2875,halfW:.52*this.widthScale,halfD:1.15});
    this.loftWalls=[...this.walls,...this.floors[1].userData.fixtures,{kind:'box',id:'bed',x:1.76*this.widthScale,z:.84,halfW:.57*this.widthScale,halfD:1.07}];
    this.walls.push(...this.floors[0].userData.fixtures);
  }
  private floor(upper:boolean){
    this.upstairs=upper;
    this.floors[0].visible=!upper;
    this.floors[1].visible=upper;
  }
  enter(shop?:import('./city').CityBuilding){
    this.camera.zoom=shop?1:1.32;
    this.camera.updateProjectionMatrix();
    this.setView("overhead");
    this.topYaw=this.targetYaw=Math.PI;this.topPitch=this.targetPitch=Math.PI/4;this.pitch=-.21;
    this.yaw=0;
    this.stairTime=0;
    this.stairCommitted=false;
    this.floor(false);
    this.shop=shop;
    this.sky.color.set(0xfff8e6);
    this.exterior=undefined;
    if(!shop)for(const pane of this.windows.keys())pane.material.map=null;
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
  nearStairs(){
    return !this.shop && Math.abs(this.actor.x+1.97)<.49 &&
      (this.upstairs ? this.actor.z>=1 && this.actor.z<1.56 : this.actor.z<=-1.42 && this.actor.z>=-2.12);
  }
  startStairs(z:number){
    if(!this.nearStairs() || (this.upstairs?z<=.35:z>=-.35))return;
    this.stairStart=this.actor.z;
    this.stairX=this.actor.x;
    this.stairTime=.001;
  }
  private stairPose(){
    this.actor.poseOnStairs(stairBase,stairRun/11,stairRise/11,11,this.upstairs?stairRise:0);
  }
  climb(dt:number,forward:number){
    // Before the threshold the player owns movement. Afterwards the destination owns it.
    const dir=(this.upstairs===this.stairCommitted)?1:-1;
    const speed=this.stairCommitted?1:T.MathUtils.clamp(dir*forward,-1,1);
    const from=this.stairCommitted?stairThreshold:this.stairStart;
    const to=this.stairCommitted?(this.upstairs?1.32:-1.82):stairThreshold;
    this.stairTime=T.MathUtils.clamp(this.stairTime+dt*speed*1.65/Math.abs(to-from),0,1);
    const step=this.actor.update(dt,0,dir*Math.sign(speed),Math.abs(speed)*.29,false,[],3000,true);
    this.actor.x=T.MathUtils.lerp(this.stairX,-1.97,T.MathUtils.smoothstep(this.stairTime,0,.35));
    this.actor.z=T.MathUtils.lerp(from,to,this.stairTime);
    this.stairPose();
    return step;
  }
  crossStairThreshold(){
    this.floor(!this.upstairs);
    this.stairCommitted=true;
    this.stairX=-1.97;
    this.stairTime=.001;
    this.stairPose();
  }
  finishStairs(){
    this.stairCommitted=false;
    this.stairTime=0;
    this.actor.setPosition(-1.97,this.upstairs?1.32:-1.82,this.upstairs?0:Math.PI);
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
    this.actor.root.position.set(this.actor.x,0,this.actor.z);
    return stepped;
  }
  fit(aspect:number){
    this.houseCam.aspect=aspect;this.houseCam.updateProjectionMatrix();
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
