import * as T from 'three';
import type {StreetKit} from './city';
import type {MaterialLibrary} from './materials';
import {ranchWater} from './water';

// One world-space light map for all the instanced streets and façades.
// The horizontal extent is [-160,160], north to south is [290,610].
export function streetLighting(mat:T.MeshToonMaterial,lamps:{x:number;z:number}[],dusk:{value:number},mats:MaterialLibrary){
  // Store irradiance and the weighted incoming direction of the bulbs.
  // Evaluate the surface normal in the shader so rear faces stay dark.
  const size=640, sums=new Float32Array(size*size*4);
  for(const lamp of lamps){
    const u=(lamp.x+160)*2,v=(lamp.z-290)*2;
    for(let j=Math.max(0,Math.floor(v-28));j<Math.min(size,v+28);j++){
      for(let i=Math.max(0,Math.floor(u-28));i<Math.min(size,u+28);i++){
        const dx=(u-i-.5)/2,dz=(v-j-.5)/2;
        const radius=Math.hypot(dx,dz),distance=Math.hypot(radius,3.8);
        const power=(1-T.MathUtils.smoothstep(radius,6,14))*14.44/(distance*distance);
        const p=4*(j*size+i);
        sums[p]+=power;
        sums[p+1]+=power*dx/distance;
        sums[p+2]+=power*3.8/distance;
        sums[p+3]+=power*dz/distance;
      }
    }
  }
  const pixels=new Uint8Array(sums.length);
  for(let i=0;i<sums.length;i+=4){
    const strength=sums[i];
    pixels[i]=Math.round(255*(1-Math.exp(-strength)));
    for(let j=1;j<4;j++)pixels[i+j]=Math.round(127.5*(1+sums[i+j]/Math.max(strength,.001)));
  }
  const map=new T.DataTexture(pixels,size,size,T.RGBAFormat);
  map.magFilter=map.minFilter=T.LinearFilter;
  map.needsUpdate=true;
  mats.disposables.push(map);
  mat.customProgramCacheKey=()=> 'bellwater-street-lights';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.lampMap={value:map};
    shader.uniforms.dusk=dusk;
    shader.vertexShader='varying vec3 cityPos;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      cityPos=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
    `);
    shader.fragmentShader='varying vec3 cityPos; uniform sampler2D lampMap; uniform float dusk;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec4 pool=texture2D(lampMap,(cityPos.xz+vec2(160.,-290.))/320.);
      vec3 incoming=pool.gba*2.-1.;
      incoming.y*=clamp(1.-cityPos.y/3.85,-1.,1.);
      vec3 n=inverseTransformDirection(normal,viewMatrix);
      float incidence=max(0.,dot(n,incoming));
      float glow=dusk*pool.r*(.065+incidence)*(1.-smoothstep(3.25,4.6,cityPos.y));
      outgoingLight+=glow*vec3(1.,.66,.32)*(.055+diffuseColor.rgb*1.14);
      #include <opaque_fragment>
    `);
  };
}

const teak=0xae643c, oak=0x764830, cream=0xfff4d9, navy=0x24435a, brass=0xf2b954, red=0xcf4235;
function launch(k:StreetKit,x:number,paint:number){
  const boat=new T.Group();
  boat.name='Harbour launch';
  boat.position.set(x,0,578);
  k.parent.add(boat);
  function part(geo:T.BufferGeometry,c:number,dx:number,y:number,z:number,w:number,h:number,d:number){
    const m=new T.Mesh(geo,k.mats.getFlatMaterial(c));
    m.position.set(dx,y,z);
    m.scale.set(w,h,d);
    m.castShadow=m.receiveShadow=true;
    boat.add(m);
    return m;
  }
  function box(c:number,dx:number,y:number,z:number,w:number,h:number,d:number){
    return part(k.mats.geo.box(1,1,1),c,dx,y,z,w,h,d);
  }
  // A pointed bow, broad stern and flared gunwales share a single footprint.
  const outline=new T.Shape();
  outline.moveTo(-1.35,3.8);
  for(const [a,b] of [[1.35,3.8],[1.78,2.8],[1.78,-1.4],[1.38,-2.8],[0,-4.65],[-1.38,-2.8],[-1.78,-1.4],[-1.78,2.8]])outline.lineTo(a,b);
  outline.closePath();
  const hull=new T.ExtrudeGeometry(outline,{depth:1,bevelEnabled:false});
  for(const [y,h,w,c] of [[0,.61,.96,paint],[.61,.18,1,navy],[.79,.21,1.02,cream],[1,.045,.87,teak]]){
    part(hull,c,0,y,0,w,h,w).rotation.x=-Math.PI/2;
  }
  box(cream,0,1.42,-.44,2.59,.78,3.73);
  box(0x387497,0,2.12,-.44,2.36,.69,3.26);
  box(cream,0,2.56,-.44,2.77,.22,3.74);
  box(paint,0,2.71,-.45,1.92,.1,2.54);
  box(navy,0,3.1,-1.4,.085,1.2,.085);
  box(red,.35,3.46,-1.4,.7,.4,.055);
  for(const s of [-1,1]){
    for(const z of [-2.03,-.44,1.15])box(cream,s*1.18,2.1,z,.11,.73,.12);
    for(const z of [-2,0,1.8])part(k.mats.geo.cylinder(1,1,1,12),navy,s*1.8,.76,z,.21,.79,.21);
    box(navy,s*1.29,1.29,1.96,.065,.51,.065);
    box(cream,s*.68,1.54,2.85,.068,.08,2.26).rotation.y=-s*.6;
    box(s>0?red:0x45b883,s*1.32,2.71,0,.15,.19,.32);
  }
  box(cream,0,2.12,1.19,.1,.71,.08);
  box(navy,0,1.24,-3,.98,.54,.59);
  return boat;
}

export function harbour(k:StreetKit){
  k.at();
  const tide={value:0};
  const water=ranchWater(tide,'river');
  k.mats.disposables.push(water);
  const basin=new T.Mesh(new T.PlaneGeometry(294,18),water);
  basin.position.set(0,.115,580);
  basin.rotation.x=-Math.PI/2;
  basin.receiveShadow=true;
  basin.name='Rectangular harbour';
  k.parent.add(basin);
  // Masonry coping encloses the water on all four sides.
  for(const s of [-1,1]){
    k.box(s*147.3,.17,580,.62,.35,19,0x847567);
    k.box(s*76,.12,569,142,.24,4,0xc8b291);
    for(let i=0;i<47;i++){
      const x=s*(6.5+i*3);
      for(const z of [570.78,589.23])k.box(x,.23,z,2.95,.46,.54,i%3===0?0xa58d76:0xc2aa8b);
    }
    for(const [l,r] of [[5,21.5],[24.5,36.5],[39.5,51.5],[54.5,147]]){
      k.solid(s*(l+r)/2,580,r-l,18,'basin');
    }
    k.solid(s*38,584.5,33,9,'pier-end');
    k.box(s*4.9,.73,580,.34,1.24,19,0x867b6d);
    k.solid(s*4.9,580,.35,19);
    for(let n=0;n<3;n++){
      const x=s*(23+n*15);
      k.box(x,.25,575,2.9,.29,10,oak);
      for(let i=0;i<18;i++)k.box(x,.44,570.28+i*.555,3,.14,.53,[teak,0xc2804b,0xba7447][i%3]);
      for(const edge of [-1,1]){
        for(const z of [571,575.2,579.6]){
          const px=x+edge*1.43;
          k.round(px,.56,z,.19,1.1,oak);
          k.round(px,1.13,z,.217,.13,cream);
          k.round(px,.86,z,.2,.12,brass);
        }
      }
      const post=x+s*1.42;
      k.round(post,1.59,579.6,.07,1.75,navy);
      k.box(post+s*.52,2.24,579.6,1,.53,.07,n===1?red:brass);
      k.box(post+s*.52,2.24,579.6,.94,.11,.09,cream);
    }
  }
  k.box(0,.1,580,10,.24,21,0xb4a48d);
  for(let i=0;i<10;i++)k.box(0,.222,571+i*2,9.4,.018,.045,0x877767);
  const boats=[launch(k,-30.5,red),launch(k,30.5,0x27729c)];
  return (time:number)=>{
    tide.value=time;
    boats.forEach((boat,i)=>{
      boat.position.y=.045*Math.sin(time*1.65+i*2);
      boat.rotation.z=.025*Math.sin(time*1.1+i);
    });
  };
}
