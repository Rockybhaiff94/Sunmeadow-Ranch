import * as T from 'three';
import type {CropId} from './config';
import type {MaterialLibrary} from './materials';

const {sin,cos,PI}=Math;
const tau=2*PI, V=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);
type P=T.Vector3;
const offset=(p:P,a:number,r:number,h:number)=>V(p.x+cos(a)*r,p.y+h,p.z+sin(a)*r);
const green=[0x548f35,0x83b83b,0x3e843d,0x99c746,0x34734a];
const gold=[0xffca45,0xe8992d,0xffdb68,0xf9b83e];

// A single indexed, vertex-coloured mesh per plot. Parts share the same local origin for growth and sway.
class Plant {
  xyz:number[]=[];
  rgb:number[]=[];
  idx:number[]=[];
  private color=new T.Color();
  vertex(p:P,c:number,light=1){
    const i=this.xyz.length/3;
    this.xyz.push(p.x,p.y,p.z);
    this.color.setHex(c).multiplyScalar(light);
    this.rgb.push(this.color.r,this.color.g,this.color.b);
    return i;
  }
  quad(a:number,b:number,c:number,d:number){this.idx.push(a,b,d,b,c,d)}
  // Cross sections model both tapered stems and lobed fruit. Rings go from base to tip.
  spindle(start:P,end:P,radii:number[],color:number,n=7,ribs=0){
    const dir=end.clone().sub(start).normalize();
    const u=V(0,0,1);
    if(Math.abs(dir.z)>.94)u.set(1,0,0);
    u.cross(dir).normalize();
    const v=dir.clone().cross(u);
    const base=this.xyz.length/3;
    radii.forEach((r,j)=>{
      const t=j/(radii.length-1),center=start.clone().lerp(end,t);
      for(let k=0;k<n;k++){
        const a=k*tau/n,ridge=ribs?cos(ribs*a):0;
        const w=Math.max(.0001,r)*(1+ridge*.077);
        const p=center.clone().addScaledVector(u,cos(a)*w).addScaledVector(v,sin(a)*w);
        const b=this.vertex(p,color,.68+.39*t+.105*ridge);
        if(j){
          const q=base+j*n+(k+1)%n;
          this.quad(b-n,q-n,q,b);
        }
      }
    });
    const last=base+n*(radii.length-1);
    for(let i=1;i<n-1;i++)this.idx.push(base,base+i+1,base+i,last,last+i,last+i+1);
  }
  stem(a:P,b:P,r:number,c:number,tip=.76){this.spindle(a,b,[r,r*tip],c,5)}
  bud(a:P,b:P,r:number,c:number,n=6){this.spindle(a,b,[r*.16,r,r*.77,r*.08],c,n)}
  // Curved three-column blade with a raised midrib and a shaded fold.
  leaf(p:P,a:number,length:number,width:number,rise:number,arch:number,c:number,serrated=false){
    const rows=serrated?9:5;
    for(let j=0;j<=rows;j++){
      const t=j/rows;
      const w=width*(.015+sin(t*PI)**.68)*(serrated && j%2===0?.77:1);
      const mid=offset(p,a,length*t,rise*t+arch*sin(t*PI));
      const i=this.vertex(offset(mid,a+PI/2,w,-w*.28),c,.64+.23*t);
      this.vertex(mid,c,.94+t*.23);
      this.vertex(offset(mid,a-PI/2,w,-w*.33),c,.84+.16*t);
      if(j){this.quad(i-3,i-2,i+1,i);this.quad(i-2,i-1,i+2,i+1)}
    }
  }
  star(p:P,r:number,c:number,n=5){
    for(let k=0;k<n;k++)this.leaf(p,k*tau/n,r,r*.26,-r*.24,r*.21,c);
  }
  blossom(p:P,r:number,c:number){
    for(let j=0;j<5;j++)this.bud(p,offset(p,tau*j/5,r,.02),r*.36,c,5);
    this.bud(p,offset(p,0,0,r*.53),r*.36,0xffbc22);
  }
  finish(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3));
    g.setIndex(this.idx);g.computeVertexNormals();g.computeBoundingBox();
    return g;
  }
}

function wheat(m:Plant,p:P,i:number,s:number){
  const a=i*2.4,h=[.19,.46,.8,.96][s]*(.94+.09*sin(i*7));
  const top=offset(p,a,.065,h),ripe=s===3;
  const c=ripe?0xe0a538:green[i%4];
  m.stem(p,top,.021,c);
  for(let j=0;j<(s?4:2);j++)
    m.leaf(p.clone().lerp(top,.16+j*.17),a+j*2.68,s?.235:.12,.038,h*.14,h*.12,ripe?gold[(j+i)%4]:green[(i+j)%4]);
  if(s<2)return;
  const tip=offset(top,a,.092,.37);
  m.stem(top,tip,.017,c);
  for(let j=0;j<8;j++){
    const root=top.clone().lerp(tip,j*.107);
    const dir=a+j*2.43;
    const end=offset(root,dir,.067-j*.003,.121);
    m.bud(root,end,.042,ripe?gold[(j+i)%4]:0xb3c54e,5);
    if(j>3)m.stem(end,offset(end,dir,.022,.084),.006,ripe?0xffdd74:0xcfe678,.12);
  }
}

function carrot(m:Plant,p:P,i:number,s:number){
  const r=[.022,.056,.107,.144][s];
  const top=offset(p,0,0,r*1.22);
  m.spindle(offset(p,0,0,-r*1.35),top,[.017,r*.64,r*.91,r,r*.86,r*.42],0xff7223,10);
  if(s>=2){
    for(let k=0;k<3;k++){
      const a=i+k*2.19;
      const q=offset(p,a,r*.94,r*(.37+k*.12));
      m.stem(q,offset(q,a+PI/2,r*.41,.014),.009,0xcf5019,.18);
    }
  }
  for(let j=0;j<s+3;j++){
    const a=j*2.4+i*.7,h=(.21+s*.11)*(.8+.18*cos(j*4+i));
    const end=offset(top,a,(.09+s*.06)*(.62+.34*sin(j*3+i)),h);
    m.stem(top,end,.012,0x75aa35,.32);
    const c=green[(i+j)%5];
    if(s)for(let k=0;k<3;k++){
      const root=top.clone().lerp(end,.31+.21*k);
      for(const side of [-1,1])m.leaf(root,a+side*1.04,.105-.014*k,.033,.062,.025,c);
    }
    m.leaf(end,a,.078,.036,.081,.02,c);
  }
}

function tomato(m:Plant,p:P,i:number,s:number){
  const h=[.23,.53,.83,1.02][s],top=offset(p,0,0,h);
  m.stem(p,top,.028,0x477832);
  if(s>0){
    m.stem(offset(p,0,-.063,0),offset(top,0,-.063,.095),.026,0x9f683f,1);
    for(const t of [.32,.73])m.stem(offset(p,0,-.094,h*t),offset(p,0,.033,h*t),.022,0xe1b674);
  }
  for(let j=0;j<3+s*2;j++){
    const a=i*1.36+j*2.4;
    const base=offset(p,0,0,h*(.2+.8*j/(3+2*s)));
    const end=offset(base,a,s?.24:.08,.09);
    m.stem(base,end,.014,0x589235);
    const c=green[(i+j)%5];
    for(const side of [-1,1])m.leaf(base.clone().lerp(end,.61),a+side*1.05,s?.134:.067,.061,-.041,.051,c,true);
    m.leaf(end,a,s?.148:.074,.074,-.068,.042,c,true);
  }
  if(s<2)return;
  for(let j=0;j<3;j++){
    const a=i*1.57+j*2.11+.4;
    const base=offset(p,0,0,h*(.46+j*.23));
    const fork=offset(base,a,.258,.054);
    m.stem(base,fork,.019,0x527b29);
    for(const side of [-1,1]){
      const cap=offset(fork,a+side*.88,.121,side<0?-.04:-.124);
      m.stem(fork,cap,.012,0x608335);
      if(s===2 && side>0){m.blossom(cap,.071,0xffdb42);continue}
      const r=s===2?.068:side<0?.112:.09;
      const c=s===2?0x9ec348:j===2&&side>0?0xff7628:side<0?0xea3423:0xc61f1f;
      m.spindle(offset(cap,0,0,-r*1.74),cap,[.03,r*.81,r,r*.97,r*.77,.024],c,10,5);
      m.star(cap,r*.78,0x497c25);
    }
  }
}

function corn(m:Plant,p:P,i:number,s:number){
  const h=[.22,.67,1.07,1.38][s]*(1+.046*sin(i*3));
  const top=offset(p,0,0,h);
  m.stem(p,top,.044,0x73a63d,.64);
  for(let j=0;j<3+2*s;j++){
    const a=i*1.6+j*2.82;
    const q=offset(p,0,0,h*(.1+.79*j/(3+2*s)));
    const l=(.15+s*.087)*(1-.23*cos(j));
    m.leaf(q,a,l,.047+.018*s,.04*j-.058,l*.47,green[(j+i)%5]);
  }
  if(s<2)return;
  for(let k=0;k<5;k++){
    const a=k*tau/5;
    const q=offset(top,a,.12,.16+(k%2)*.061);
    m.stem(top,q,.009,0xc98729);
    m.bud(q,offset(q,a,.046,.104),.018,0xf6c74a);
  }
  for(let j=0;j<2;j++){
    const a=1.34+j*2.87+i*.43;
    const base=offset(p,a,.034,h*(.35+j*.2)),tip=offset(base,a,.178,.39);
    m.bud(base,tip,.09,s===3?0xf2a51a:0x93b847,8);
    if(s===3)for(let k=0;k<6;k++){
      const q=base.clone().lerp(tip,.32+k*.097);
      for(let l=-1;l<=1;l++){
        const b=offset(q,a+l*.61,.077-k*.004,-.034);
        m.bud(b,offset(b,0,0,.047),.022,gold[(k+l+4)%4],5);
      }
    }
    for(const side of [-1,1])m.leaf(base,a+side*.58,.2,.072,.29,.023,j?0x87ad3b:0x9ebf42);
    m.bud(tip,offset(tip,a,.031,.08),.028,0xab5320);
  }
}

function strawberry(m:Plant,p:P,i:number,s:number){
  for(let j=0;j<3+s;j++){
    const a=i+j*2.4;
    const q=offset(p,a,s?.142:.068,(.11+s*.069)*(.89+.2*sin(i+j)));
    m.stem(p,q,.012,0x53822c);
    for(const side of [-1,0,1])
      m.leaf(q,a+side*.99,s?.176:.079,s?.075:.04,.043,.054,green[(j+i+side+6)%5],true);
  }
  if(s<2)return;
  for(let j=0;j<4;j++){
    const a=j*PI/2+.6+i*.25;
    const q=offset(p,a,.265,.38);
    const cap=offset(q,a,.076,-.088);
    m.stem(p,q,.012,0x61943a);m.stem(q,cap,.011,0x61943a);
    if(s===2||j===3){m.blossom(cap,.098,0xfff3cf);continue}
    const r=j===1?.083:.104;
    m.spindle(offset(cap,0,0,-r*2.03),cap,[.012,r*.5,r*.76,r,r*.96,r*.61],j===1?0xfc5034:0xd9182f,9);
    m.star(cap,.087,0x669c2d,6);
    for(let k=0;k<12;k++){
      const angle=k*2.4;
      const seed=offset(cap,angle,r*(k%3===0?.746:k%3===1?.965:.91),-r*(1.26-k%3*.4));
      m.bud(seed,offset(seed,angle,0,.019),.008,0xffd57a,4);
    }
  }
}

function pumpkin(m:Plant,p:P,i:number,s:number){
  const scale=[.2,.63,.88,1][s];
  for(let j=0;j<7;j++){
    const a=j*tau/7+.17;
    const q=offset(p,a,.62*scale,.085),tip=offset(q,a+.6,.11,.036);
    m.stem(p,q,.029,0x447532);m.stem(q,tip,.02,0x6d9728);
    for(let l=-2;l<=2;l++)m.leaf(q,a+l*.6,scale*(.322-.044*Math.abs(l)),scale*.122,.018,.089,green[(j+5)%5],true);
    if(s && j%2===0){
      let prev=tip;
      for(let k=1;k<=13;k++){
        const r=.092*(1-k/17);
        const next=offset(tip,a+k*.69,r,k*.008);
        m.stem(prev,next,.012,0x88a838,1);prev=next;
      }
    }
    if(s===2&&j%2)m.blossom(tip,.122,0xffb525);
  }
  if(s<2)return;
  const r=s===3?.53:.25;
  const top=offset(p,0,0,r*1.54);
  m.spindle(p,top,[r*.38,r*.74,r*.9,r*.98,r,r*.96,r*.84,r*.62,r*.26],s===3?0xfa7116:0xaaab35,40,10);
  const elbow=offset(top,.1,.032,.126);
  m.stem(top,elbow,.08,0x667932);m.stem(elbow,offset(elbow,-.62,.1,.08),.061,0x587031);
  m.leaf(elbow,2.67,.24,.113,-.046,.052,0x73a53f);
}

const renderers={wheat,carrot,tomato,corn,strawberry,pumpkin};
const paints=new WeakMap<MaterialLibrary,T.MeshStandardMaterial>();
export function cropStage(id:CropId,s:number,mats:MaterialLibrary){
  const geometry=mats.geo.custom('harvest-'+id+'-'+s,()=>{
    const plant=new Plant();
    const count={wheat:4,carrot:3,corn:2,tomato:2,strawberry:2,pumpkin:1}[id];
    for(let i=0;i<count*count;i++){
      const spacing=id==='wheat'?.39:id==='carrot'?.545:.82;
      const p=V((i%count-(count-1)/2)*spacing,0,(Math.floor(i/count)-(count-1)/2)*spacing);
      renderers[id](plant,p,i,s);
    }
    return plant.finish();
  });
  let paint=paints.get(mats);
  if(!paint){
    paint=new T.MeshStandardMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide,roughness:.87});
    mats.disposables.push(paint);paints.set(mats,paint);
  }
  const g=new T.Group(),mesh=new T.Mesh(geometry,paint);
  mesh.name=id+' stage '+s;mesh.castShadow=mesh.receiveShadow=true;g.add(mesh);return g;
}
