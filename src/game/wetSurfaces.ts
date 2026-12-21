import {climate,type Atmosphere} from './climate'
import * as T from 'three';
import type {MaterialLibrary} from './materials';

// Only registered ground finishes participate. Preserve the toon lighting and ink pass.
export class WetSurfaces {
  readonly level={value:0};
  private readonly registered=new WeakSet<T.Material>();
  readonly wash={value:new T.Vector2()}
  readonly snowColor={value:new T.Color(climate.art.snow)}
  readonly water={value:new T.Vector4()}
  readonly sky={value:new T.Vector4()}
  readonly breeze={value:new T.Vector3()}
  sync(a:Atmosphere,pool:number,rain:number){
    this.wash.value.set(a.snow*climate.art.snowWash,a.cloudShade*climate.art.cloudWash)
    this.water.value.set(pool,rain,a.time,Math.max(0,.42-a.humidity))
    this.sky.value.set(a.driftX,a.driftZ,climate.shadow*a.cover*a.sun*3,a.brightness)
    this.breeze.value.set(a.x,a.z,a.time)
  }
  bind(m:MaterialLibrary){
    for(const mat of [m.grassBase,...m.grassPatches])this.add(mat,.19,.025);
    for(const mat of [m.dirtPath,m.roadRut,m.sandShore,m.soilTilled,m.soilFurrow])this.add(mat,.36,.044);
    for(const mat of [m.tuftInstanced,m.pineLeaves,m.oakLeaves,m.bushLeaves,m.leafMid,m.leafBright,m.leafSunlit,m.leafDeep,m.leafWillow])this.animate(mat)
    this.add(m.soilBorder,.23,.045);
  }
  animate(mat:T.Material){
      const old=mat.onBeforeCompile,key=mat.customProgramCacheKey()
      mat.customProgramCacheKey=()=>key+'-breeze'
      mat.onBeforeCompile=(shader,r)=>{
        old.call(mat,shader,r)
        shader.uniforms.breeze=this.breeze
        shader.vertexShader='uniform vec3 breeze;\n'+shader.vertexShader.replace('#include <project_vertex>',[
          '#include <project_vertex>',
          'vec3 anchor=(vec4(mvPosition.xyz,0.)*viewMatrix).xyz+cameraPosition;',
          'float phase=dot(anchor.xz,vec2(.81,.57))+breeze.z*2.;',
          'float bend=.105*(.85+.34*sin(phase)+.14*sin(phase*2.6))*smoothstep(-.38,.35,position.y);',
          'mvPosition.xyz+=mat3(viewMatrix)*vec3(breeze.x,0.,breeze.y)*bend;',
          'gl_Position=projectionMatrix*mvPosition;'
        ].join('\n'))
      }
      mat.needsUpdate=true

  }
  add(mat:T.Material,darken:number,sheen:number){
    if(this.registered.has(mat)||!(mat instanceof T.MeshToonMaterial||mat instanceof T.MeshStandardMaterial))return;
    this.registered.add(mat);
    const prev=mat.onBeforeCompile,key=mat.customProgramCacheKey();
    mat.customProgramCacheKey=()=>key+'-rain-'+darken+'-'+sheen;
    mat.onBeforeCompile=(shader,renderer)=>{
      prev.call(mat,shader,renderer);
      shader.uniforms.wxWash=this.wash;shader.uniforms.snowColor=this.snowColor;shader.uniforms.ranchWet=this.level;shader.uniforms.waterWx=this.water;shader.uniforms.skyWx=this.sky;
      shader.fragmentShader='uniform vec2 wxWash;uniform vec3 snowColor;uniform vec4 skyWx,waterWx;uniform float ranchWet;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        float upward=smoothstep(.48,.96,transformDirectionByInverseViewMatrix(normal,viewMatrix).y);
        float dampness=ranchWet*upward;
        float gloss=pow(1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0),2.0);
        outgoingLight*=mix(vec3(1.),vec3(1.-${darken},1.-${darken}*.9,1.-${darken}*.67),dampness);
        outgoingLight+=vec3(.66,.84,1.)*dampness*${sheen}*(.08+gloss);
        vec3 wp=cameraPosition-vViewPosition*mat3(viewMatrix);
        vec2 shadowP=wp.xz-skyWx.xy*2.;
        float shade=smoothstep(.1,1.6,sin(shadowP.x*.24)+sin(shadowP.y*.35));
        outgoingLight*=1.-shade*skyWx.z*skyWx.w;
        outgoingLight*=vec3(1.+waterWx.w*.32,1.,1.-waterWx.w*.3);
        // Keep brush texture and outlines under a cool, translucent wash.
        float luminanceWx=dot(outgoingLight,vec3(.21,.72,.07));
        outgoingLight=mix(outgoingLight,vec3(luminanceWx),wxWash.y);
        outgoingLight=mix(outgoingLight,snowColor*(.46*skyWx.w+luminanceWx*.68),wxWash.x*upward);
        if(waterWx.x>0. && upward>.98){
          vec2 uv=mat2(.89,.46,-.46,.89)*wp.xz/3.7;
          vec2 cell=floor(uv);
          float seed=fract(sin(dot(cell,vec2(41.7,83.1)))*437.5);
          vec2 q=fract(uv)-.5+vec2(fract(seed*47.),fract(seed*29.))*.43-.215;
          q+=.022*sin(q.yx*33.+seed*14.)+.03*sin(q.xy*17.+seed*32.);
          float radius=length(q*vec2(.95+seed*.25,1.1+fract(seed*17.)));
          float size=(.11+fract(seed*41.)*.13)*sqrt(waterWx.x);
          float mask=(1.-smoothstep(size*.7,size,radius))*smoothstep(.62,.82,seed+clamp(-wp.y*.1,-.15,.14))*smoothstep(0.,.35,waterWx.x);
          float ring=fract(length(q+vec2(.04,-.02))*15.-waterWx.z*2.+seed);
          vec3 reflection=vec3(.36,.54,.68)*skyWx.w*(.48+gloss+.35*waterWx.y*smoothstep(.85,1.,ring));
          outgoingLight=mix(outgoingLight,reflection,mask*.56);
        }
        #include <opaque_fragment>`);
    };
    mat.needsUpdate=true;
  }
}
