import * as T from 'three'
import {climate,type Atmosphere} from './climate'

// One camera-local field of airborne grit or soft ground mist.
export class Motes {
 height=(x:number,z:number)=>0
 private slate=new T.Color(0x39485e)
 private geo=new T.BufferGeometry()
 private pos=new T.BufferAttribute(new Float32Array(850*3),3)
 private mat=new T.ShaderMaterial({
   uniforms:{density:{value:0},mist:{value:0},tint:{value:new T.Color()}},
   transparent:true,depthWrite:false,
   vertexShader:`
   uniform float mist;
   varying float fade;
   void main(){
     vec4 v=modelViewMatrix*vec4(position,1.);
     gl_Position=projectionMatrix*v;
     gl_PointSize=clamp(mix(128.,2900.,mist)/max(1.,-v.z),1.,190.);
     fade=1.-smoothstep(13.,21.,length(position.xz));
   }`,
   fragmentShader:`
   uniform float density,mist;
   uniform vec3 tint;
   varying float fade;
   void main(){
     vec2 p=gl_PointCoord-.5;
     p.y*=1.+mist;
     gl_FragColor=vec4(tint,density*fade*(1.-smoothstep(0.,.5,length(p)))*mix(.8,.11,mist));
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
   }`
 })
 mesh=new T.Points(this.geo,this.mat)
 constructor(){
   this.geo.setAttribute('position',this.pos)
   this.mesh.visible=false;this.mesh.frustumCulled=false
 }
 update(a:Atmosphere,x:number,z:number){
   const mist=a.fog>a.dust,density=mist?a.fog*climate.fog:a.dust*climate.dust
   this.mesh.visible=density>.015
   if(!this.mesh.visible)return
   this.mesh.position.set(x,0,z)
   const u=this.mat.uniforms
   u.mist.value=+mist;u.density.value=density
   u.tint.value.set(mist?0xc9d4dc:0xe7b369)
   if(mist)u.tint.value.lerp(this.slate,Math.min(1,a.darkFog+.72*a.storm))
   u.tint.value.multiplyScalar(a.brightness+a.flash*.6)
   const n=mist?80:850
   this.geo.setDrawRange(0,n)
   const wrap=(v:number)=>v-42*Math.floor((v+21)/42)
   for(let i=0;i<n;i++){
     const speed=(mist?1:5)*(1+(i%13)*.05)
     const dx=wrap(i*13.873+a.driftX*speed-x),dz=wrap(i*i*1.331+a.driftZ*speed-z)
     this.pos.setXYZ(i,dx,this.height(x+dx,z+dz)+.18+.06*(i%21)+.15*Math.sin(i+a.time),dz)
   }
   this.pos.needsUpdate=true
 }
 dispose(){this.geo.dispose();this.mat.dispose()}
}
