import * as T from 'three';
import type { MaterialLibrary } from './materials';
import { PlayerController } from './player';
import { CONFIG } from './config';
import type { Collider } from './config';

// Local cottage coordinates, measured from the top of the 0.56 m plinth.
export function cottageShell(m: MaterialLibrary, widthScale=1, loft=false) {
  const room = new T.Group();
  function box(mat:T.Material,x:number,y:number,z:number,w:number,h:number,d:number) {
    const piece=new T.Mesh(m.geo.box(w,h,d),mat);
    piece.position.set(x,y,z);
    room.add(piece);
    return piece;
  }
  const dark=m.woodDark, oak=m.woodMedium;
  box(dark,0,-.09,0,5.7,.12,4.6);
  for(let i=0;i<16;i++) {
    box(i%4===1?m.agedPlank:oak,0,-.025,(i-7.5)*.2875,5.7,.05,.282);
  }
  // Cut away the blank rear wall in the game camera view.
  box(m.houseWall,0,1.425,-2.24,5.7,2.85,.12).name='Rear wall';
  box(dark,0,.08,-2.2,5.7,.16,.16);
  box(m.houseWall,0,1.425,2.24,5.7,2.85,.12);
  box(dark,0,2.72,2.16,5.7,.2,.18);
  const frame=1/widthScale;
  if (!loft) {
  box(dark,0,1.08,2.14,1.36*frame,2.16,.12);
  for(let i=-2;i<=2;i++) box(oak,i*.22*frame,1,2.064,.214*frame,2,.05);
  for(const y of [.29,1.72]) box(dark,0,y,2.025,1.12*frame,.1,.05);
  box(m.tractorYellow,.39*frame,1,1.98,.11*frame,.11,.1);
  }
  function windowFrame(x:number,z:number,side:boolean) {
    const trim=(mat:T.Material,u:number,y:number,w:number,h:number,d:number)=>
      box(mat,x+(side?0:u*frame),y,z+(side?u:0),side?d:w*frame,h,side?w:d);
    trim(dark,0,1.30,1.06,1.06,.12);
    trim(m.windowGlow,0,1.30,.8,.8,.14);
    trim(dark,0,1.30,.06,.84,.16);
    trim(dark,0,1.30,.84,.06,.16);
    trim(oak,0,.76,1.17,.09,.27);
  }
  for(const s of [-1,1]) {
    box(m.houseWall,s*2.79,1.425,0,.12,2.85,4.6);
    box(dark,s*2.7,.085,0,.13,.17,4.6);
    box(dark,s*2.7,2.72,0,.16,.2,4.6);
    const edge=.68*frame;
    box(dark,s*(2.83+edge)/2,.085,2.14,2.83-edge,.17,.14);
    for(const z of [-2.15,2.15]) box(dark,s*2.68,1.42,z,.19,2.84,.19);
    if(!loft) windowFrame(s*1.78,2.13,false);
    if(!loft) windowFrame(s*2.68,0,true);
  }

  if(loft){
    windowFrame(.15,2.13,false);
    box(dark,0,.09,2.12,1.6,.18,.13);
    for(const side of [-1,1]){
      box(oak,side*1.58,1.43,2.1,.15,2.8,.15);
      box(dark,side*2.47,.45,0,.17,.9,4.4);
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
  // View the same staircase from opposite landings.
  const sx=-1.97;
  box(dark,sx,.025,.27,1.04,.05,2.16);
  for(let i=0;i<9;i++){
    const y=loft ? .055+i*.022 : .2+i*.241;
    const z=-.68+i*.235;
    box(dark,sx,y/2,z,.94,y,.235);
    box(loft && i<4?dark:oak,sx,y,z,.99,.067,.24);
    if(i%2===0) box(dark,sx+.49,y+.29,z,.08,.62,.08);
  }
  const rail=box(oak,sx+.49,loft ? .75 : 1.77,.26,.11,.1,loft?2.04:2.86);
  rail.rotation.x=loft ? -.09 : -.8;
  return room;
}

export class CottageRoom {
  private readonly scale = .62;
  private readonly widthScale = 1.27;
  private floors:T.Group[];
  upstairs=false;
  private loftWalls:Collider[];
  scene=new T.Scene();
  camera=new T.OrthographicCamera(-5,5,4,-4,.1,60);
  actor:PlayerController;
  walls:Collider[]=[];
  constructor(m:MaterialLibrary) {
    this.floors=[false,true].map(loft=>{
    const shell=cottageShell(m,this.widthScale,loft);
    // Stage the cutaway like an RPG room while keeping the original asset intact.
    shell.scale.set(this.widthScale,.76,1);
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
    this.camera.position.set(0,14.9,-10);
    this.camera.lookAt(0,.9,0);
    for(const s of [-1,1]){
      this.walls.push({id:'side'+s,kind:'box',x:s*2.73*this.widthScale,z:0,halfW:.16,halfD:3},
        {id:'end'+s,kind:'box',x:0,z:s*2.17,halfW:3*this.widthScale,halfD:.1});
    }
    this.walls.push({kind:'box',id:'stairs',x:-1.97*this.widthScale,z:.27,halfW:.52*this.widthScale,halfD:1.08});
    this.loftWalls=[...this.walls,{kind:'box',id:'bed',x:1.76*this.widthScale,z:.84,halfW:.57*this.widthScale,halfD:1.07}];
  }
  private floor(upper:boolean){
    this.upstairs=upper;
    this.floors[0].visible=!upper;
    this.floors[1].visible=upper;
  }
  useStairs(){
    if(this.actor.x> -1.1) return false;
    this.floor(!this.upstairs);
    this.actor.setPosition(-1.27,this.upstairs?1.25:-1.21,Math.PI/2);
    return true;
  }
  enter(){this.floor(false);this.actor.setPosition(0,1.24,Math.PI)}
  atDoor(){return !this.upstairs && Math.abs(this.actor.x)<.9 && this.actor.z>.88}
  step(dt:number,x:number,z:number) {
    const len=Math.hypot(x,z)||1;
    this.actor.update(dt,-x/len,-z/len,(x || z) ? .34 : 0,false,this.upstairs?this.loftWalls:this.walls,3000,true,
      CONFIG.player.radius*this.scale);
    this.actor.root.position.y=0;
  }
  fit(aspect:number){
    // Fit both axes without clipping the front wall or the floor on narrow screens.
    const h=Math.max(2.82,3.94/aspect);
    Object.assign(this.camera,{left:-h*aspect,right:h*aspect,top:h,bottom:-h});
    this.camera.updateProjectionMatrix();
  }
}
