import * as T from 'three';
import {layers,type RainOptions} from './rainOptions';
import {getTerrainHeight} from './terrain';

export type Surface='grass'|'soil'|'stone'|'wood'|'water';
export type Impact=(point:T.Vector3)=>Surface;
const surfaces={grass:0,soil:1,stone:2,wood:3,water:4};
const wrap=(v:number)=>v-Math.floor(v);
const shared=`
  attribute vec4 loc;
  attribute vec4 style;
  uniform float aspect;
  uniform float pixel;
  varying vec2 q;
  varying vec4 info;
`;
function batch(count:number,vertex:string,fragment:string){
  const geo=new T.InstancedBufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,-1,1,0,1,1,0],3));
  geo.setIndex([0,1,2,2,1,3]);
  for(const key of ['loc','style'])geo.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(count*4),4).setUsage(T.DynamicDrawUsage));
  geo.instanceCount=0;
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:true,toneMapped:false,forceSinglePass:true,
    uniforms:{pixel:{value:1/900},aspect:{value:1},ground:{value:0}},
    vertexShader:shared+'uniform float ground; void main(){ q=position.xy;info=style;'+vertex+'}',
    fragmentShader:'varying vec2 q; varying vec4 info; void main(){'+fragment+
      '\n#include <colorspace_fragment>\n}'
  });
  const mesh=new T.Mesh(geo,mat);
  mesh.frustumCulled=false;
  mesh.renderOrder=80;
  return mesh;
}

export class RainField {
  readonly group=new T.Group();
  readonly streaks;
  readonly hits=batch(128,`
    vec4 center=projectionMatrix*viewMatrix*vec4(loc.xyz,1.);
    center.xy+=vec2(q.x/aspect,(q.y-.36)*1.45)*max(loc.w,12.*pixel)*center.w;
    gl_Position=center;`,`
    float t=info.x;
    vec2 p=floor(vec2(q.x*4.,(q.y-.36)*6.)+.5);
    float water=step(3.5,info.y);
    float radius=floor(1.+t*2.95);
    float arc=floor(2.95*4.*t*(1.-t));
    float drop=step(abs(abs(p.x)-radius),.1)*step(abs(p.y-arc),.1);
    float rim=step(abs(p.y),.1)*step(abs(p.x),radius)*(1.-step(.45,t));
    float ring=step(abs(length(p*vec2(1.,2.))-radius),.67);
    float mask=mix(max(drop,rim),ring,water);
    gl_FragColor=vec4(mix(vec3(.74,.85,.94),vec3(.45,.8,1.),water),mask*info.z*(1.-t*t));`);
  private readonly drops:Float32Array;
  private readonly pool=new Float32Array(128*7);
  private hitCursor=0;
  private time=0;
  private camera?:T.PerspectiveCamera;
  private readonly point=new T.Vector3();
  private readonly dir=new T.Vector3();
  impact?:Impact;
  constructor(readonly capacity:number){
    this.drops=new Float32Array(capacity*6);
    this.streaks=batch(capacity,`
      vec2 tip=loc.xy*2.-1.;
      // Estimate the view-space ground plane along this ray. Distant rain is
      // hidden by roofs and canopies, while close rain falls in front of them.
      vec3 ray=vec3(tip.x/projectionMatrix[0][0],tip.y/projectionMatrix[1][1],-1.);
      float down=-dot(ray,viewMatrix[1].xyz);
      float distanceZ=clamp((cameraPosition.y-ground)/max(.04,down),1.1,90.)*style.z;
      vec4 clip=projectionMatrix*vec4(0.,0.,-distanceZ,1.);
      vec2 offset=vec2((q.x*max(style.y,pixel*.94)-q.y*loc.z*loc.w*2.)/aspect,q.y*loc.z*2.);
      gl_Position=vec4((tip+offset)*clip.w,clip.z,clip.w);`,`
      float fade=(1.-q.y*.85)*(1.-smoothstep(.3,1.,abs(q.x)));
      gl_FragColor=vec4(.68,.81,.96,info.x*fade);`);
    this.group.add(this.streaks,this.hits);
    this.reset();
  }
  view(camera:T.PerspectiveCamera,ground:number,height=900){
    this.camera=camera;
    this.hits.material.uniforms.pixel.value=this.streaks.material.uniforms.pixel.value=1/Math.max(1,height);
    camera.updateMatrixWorld();
    this.streaks.material.uniforms.ground.value=ground;
    this.hits.material.uniforms.aspect.value=this.streaks.material.uniforms.aspect.value=camera.aspect;
  }
  reset(){
    this.group.visible=false;
    this.streaks.geometry.instanceCount=this.hits.geometry.instanceCount=0;
    this.drops.fill(0);this.pool.fill(0);
  }
  private splash(x:number,y:number,opt:RainOptions){
    const cam=this.camera;
    if(!cam)return;
    const dir=this.dir.set(2*x-1,2*y-1,.5).unproject(cam).sub(cam.position).normalize();
    if(dir.y>-.08)return;
    const p=this.point;
    let floor=this.streaks.material.uniforms.ground.value;
    for(let i=0;i<3;i++){
      const distance=(floor-cam.position.y)/dir.y;
      if(distance<=0||distance>115)return;
      p.copy(cam.position).addScaledVector(dir,distance);
      floor=getTerrainHeight(p.x,p.z);
    }
    p.y=floor;
    const kind=this.impact?.(p)??'grass';
    const j=this.hitCursor*7;
    this.hitCursor=(this.hitCursor+1)%128;
    this.pool[j]=p.x;this.pool[j+1]=p.y+.045;this.pool[j+2]=p.z;
    this.pool[j+3]=opt.lifetime*(.8+.4*Math.random());
    this.pool[j+4]=this.pool[j+3];
    this.pool[j+5]=surfaces[kind];
    this.pool[j+6]=(.011+Math.random()*.005)*(kind==='water'?1.45:kind==='grass'?.82:1);
  }
  update(dt:number,intensity:number,opt:RainOptions,x=0,z=0){
    this.time+=dt;
    const g=this.streaks.geometry,d=this.drops;
    const loc=g.getAttribute('loc'),style=g.getAttribute('style');
    const wind=(opt.wind+.35)*.4+x*.57+.035*Math.sin(this.time*.83)+.019*Math.sin(this.time*1.71);
    const aspect=this.camera?.aspect??1;
    let count=0;
    for(let i=0;i<this.capacity;i++){
      const k=i*6;
      // Interleave layers so even the smallest budget retains all three.
      const rank=(i*73%100+.5)/100;
      const l=rank<layers[0].share?layers[0]:rank<1-layers[2].share?layers[1]:layers[2];
      const wanted=i<Math.round(opt.maxDrops*intensity*opt[l.key]);
      if(!d[k+2]&&!wanted)continue;
      const lean=wind*l.wind;
      if(d[k+2]){
        const travel=dt*l.speed*opt.speed*(.64+.36*intensity+.11*z)*d[k+2];
        d[k]=wrap(d[k]+lean*travel/aspect);
        d[k+1]-=travel;
        if(d[k+1]<d[k+4]){
          if(d[k+4]>0)this.splash(d[k],d[k+4],opt);
          d[k+2]=0;
        }
      }
      if(!d[k+2]){
        if(!wanted)continue;
        const first=d[k+3]===0;
        d[k]=Math.random();d[k+1]=first?Math.random():1-Math.random()*Math.min(.08,dt*l.speed*opt.speed);
        d[k+2]=.75+Math.random()*.5;
        d[k+3]=.62+Math.random()*.78;
        d[k+4]=Math.random()<(.25+.75*intensity)*opt.splashes/(opt.maxDrops*l.speed*opt.speed)?
          .02+Math.random()*Math.max(0,Math.min(.95,d[k+1]-.02)):-l.length*d[k+3]*opt.length*(.58+.42*intensity);
        d[k+5]=0;
      }
      d[k+5]=Math.min(1,d[k+5]+dt*7);
      const opacity=l.opacity*opt.opacity*d[k+5]*(wanted?1:Math.min(1,d[k+1]*4+.4));
      loc.setXYZW(count,d[k],d[k+1],l.length*d[k+3]*opt.length*(.58+.42*intensity),lean);
      style.setXYZW(count,Math.max(0,opacity),l.width*(.85+.3*d[k+3]),l.depth,0);
      count++;
    }
    g.instanceCount=count;
    if(count)loc.needsUpdate=style.needsUpdate=true;
    const h=this.hits.geometry,p=this.pool,a=h.getAttribute('loc'),b=h.getAttribute('style');
    let n=0;
    for(let j=0;j<p.length;j+=7){
      if(p[j+3]<=0)continue;
      const t=1-p[j+3]/p[j+4],kind=p[j+5];
      a.setXYZW(n,p[j],p[j+1],p[j+2],p[j+6]);
      b.setXYZW(n,t,kind,kind===0?.69:kind===1?.75:kind===3?.81:.9,0);
      p[j+3]-=dt;n++;
    }
    h.instanceCount=n;
    if(n)a.needsUpdate=b.needsUpdate=true;
    this.group.visible=count+n>0;
  }
  dispose(){
    for(const mesh of [this.streaks,this.hits]){mesh.geometry.dispose();mesh.material.dispose()}
  }
}
