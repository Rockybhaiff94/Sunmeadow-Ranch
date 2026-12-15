import * as T from 'three';

// A single depth pass covers animated, instanced and newly built objects alike.
// Compare opposite samples so a sloping field doesn't get stripes.
export class SceneInk {
  private readonly size=new T.Vector2();
  private readonly target=new T.WebGLRenderTarget(1,1,{
    depthTexture:new T.DepthTexture(1,1), minFilter:T.NearestFilter, magFilter:T.NearestFilter
  });
  private readonly camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
  private readonly material=new T.ShaderMaterial({
    depthTest:false,depthWrite:false,
    uniforms:{
      picture:{value:this.target.texture},surface:{value:this.target.depthTexture},
      pixel:{value:new T.Vector2()},clipRange:{value:new T.Vector2()},ink:{value:0}
    },
    vertexShader:`
      varying vec2 screen;
      void main(){screen=uv;gl_Position=vec4(position.xy,0.,1.);}
    `,
    fragmentShader:`
      varying vec2 screen;
      uniform sampler2D picture,surface;
      uniform vec2 pixel,clipRange;
      uniform float ink;
      float distanceAt(vec2 coord){
        float d=texture2D(surface,coord).r;
        float n=clipRange.x,f=clipRange.y;
        return n*f/(f-d*(f-n));
      }
      void main(){
        vec2 dx=vec2(pixel.x,0.),dy=vec2(0.,pixel.y);
        float z=distanceAt(screen);
        float edge=max(distanceAt(screen+dx)+distanceAt(screen-dx),
                       distanceAt(screen+dy)+distanceAt(screen-dy))-2.*z;
        float stroke=smoothstep(.003,.019,edge/max(z,1.))*(1.-smoothstep(55.,150.,z));
        gl_FragColor=texture2D(picture,screen);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb*=1.-stroke*ink;
      }
    `
  });
  private readonly quad=new T.Mesh(new T.PlaneGeometry(2,2),this.material);
  constructor(renderer:T.WebGLRenderer){
    if(renderer.extensions.has('EXT_color_buffer_float')) this.target.texture.type=T.HalfFloatType;
    this.quad.frustumCulled=false;
  }
  render(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,strength:number){
    if(!strength){renderer.render(scene,camera);return;}
    renderer.getDrawingBufferSize(this.size);
    const {x,y}=this.size;
    if(!x || !y) return;
    this.target.setSize(x,y);
    const uniforms=this.material.uniforms;
    const width=Math.max(1,Math.round(renderer.getPixelRatio()));
    uniforms.pixel.value.set(width/x,width/y);
    uniforms.clipRange.value.set(camera.near,camera.far);
    uniforms.ink.value=strength*.51;
    renderer.setRenderTarget(this.target);
    try {renderer.render(scene,camera);} finally {renderer.setRenderTarget(null);}
    const {calls,triangles}=renderer.info.render;
    renderer.render(this.quad,this.camera);
    renderer.info.render.calls+=calls;
    renderer.info.render.triangles+=triangles;
  }
  dispose(){
    this.target.dispose();
    this.quad.geometry.dispose();
    this.material.dispose();
  }
}
