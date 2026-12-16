import * as T from 'three';

// Keep scene lighting and fog. UVs describe the banks, world space anchors the ripples.
export function ranchWater(clock:{value:number},kind:'pond'|'river'|'lake'|'coast',splash={value:new T.Vector3(0,0,-100)}){
  const material=new T.MeshStandardMaterial({roughness:.25,metalness:0});
  material.customProgramCacheKey=()=> 'ranch-water-'+kind;
  material.onBeforeCompile=shader=>{
    shader.uniforms.ranchTime=clock;shader.uniforms.impact=splash;
    const shared='varying vec2 wetUV; varying vec2 waterXZ;\n';
    shader.vertexShader=shared+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      wetUV=uv;
      waterXZ=(modelMatrix*vec4(position,1.)).xz;
    `);
    const shore=kind==='pond'||kind==='lake'?'length(wetUV-.5)*2.':
      kind==='river'?'abs(wetUV.y-.5)*2.':'wetUV.y';
    shader.fragmentShader=shared+'uniform vec3 impact; uniform float ranchTime;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float t=ranchTime;
      vec2 q=waterXZ*${kind==='pond'?'1.92':'.95'};
      q.x-=t*${kind==='river'?'1.1':'.18'};
      float a=sin(dot(q,vec2(1.13,2.43))+t*.97);
      float b=sin(dot(q,vec2(-1.51,3.15))-t*1.36+.54*a);
      float c=sin(dot(q,vec2(3.1,.94))+t*.67+b*.51);
      float dt=t-impact.z;
      vec2 delta=waterXZ-impact.xy;
      float d=length(delta);
      float pulse=sin(d*17.-dt*10.)*exp(-3.5*abs(d-dt*.82))*max(0.,1.-dt/4.);
      vec2 slopes=vec2(a+.52*c,b+.44*a)*.066+pulse*delta/(.01+d)*.36;
      float bank=${shore}+.013*b;
      vec3 water=mix(vec3(.04,.216,.29),vec3(.17,.53,.46),smoothstep(.47,1.,bank));
      float caustic=pow(max(0.,1.-abs(a*b+.52*c)),7.);
      water+=.045*caustic*smoothstep(.34,.93,bank);
      float lace=smoothstep(.962,.998,bank)*(.26+.15*b);
      diffuseColor.rgb=mix(water,vec3(.72,.91,.86),clamp(lace+.35*max(0.,pulse),0.,.72));
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      normal=normalize(normal+mat3(viewMatrix)*vec3(slopes.x,0.,slopes.y));
    `).replace('#include <opaque_fragment>',`
      vec3 reflected=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      float fresnel=pow(1.-max(0.,dot(normalize(vViewPosition),normal)),3.);
      float sunGlint=pow(max(0.,dot(reflected,normalize(vec3(-.32,.77,-.53)))),85.);
      float lightLevel=clamp(dot(outgoingLight,vec3(.5,1.,.5)),0.,1.);
      vec3 sky=mix(vec3(.085,.21,.24),vec3(.55,.8,.94),smoothstep(.18,.83,reflected.y));
      outgoingLight=mix(outgoingLight,sky*lightLevel,.2+.54*fresnel)+lightLevel*sunGlint*vec3(.86,.82,.66);
      #include <opaque_fragment>
    `);
  };
  return material;
}

export function creek(radius:number){
  const geo=new T.PlaneGeometry(14.6,2,48,1);
  const p=geo.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)+10.3;
    const bend=Math.sin((x-3.6)*.265)*1.45;
    p.setXY(i,x,-bend+p.getY(i)*(radius+.11*Math.sin(x*1.65)));
  }
  return geo;
}
