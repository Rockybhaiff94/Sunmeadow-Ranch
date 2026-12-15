import * as THREE from 'three';
import type { BuiltSite } from './construction';
import type { PlacedStructure } from './ranchStructures';

export type PlotTarget = {instanceId:string;mesh:THREE.Group;x:number;z:number;rotationY:number;spec:{size:{width:number;depth:number;height:number}}};
export type Editable = BuiltSite | PlacedStructure | PlotTarget;
export function editRoot(item: Editable) {
  return 'mesh' in item ? item.mesh : item.status === 'constructing' ? item.root : item.modelGroup;
}

function solid(obj: THREE.Object3D): obj is THREE.Mesh {
  return obj instanceof THREE.Mesh && !obj.userData.isStorybookOutline &&
    obj.material.visible !== false && obj.material.opacity !== 0;
}

// The same mesh test drives preview and click. Ignore empty space inside pens.
export function pickEditable<T extends Editable>(items: T[], ray: THREE.Raycaster): T | null {
  let best: T | null = null;
  let distance = Infinity;
  const hits: THREE.Intersection[] = [];
  const bounds = new THREE.Sphere();
  for (const item of items) {
    if ('status' in item && item.status === 'demolishing') continue;
    const root = editRoot(item);
    const size = 'def' in item ? item.def.size : item.spec.size;
    bounds.center.set(item.x,root.parent?.position.y ?? 0,item.z);
    bounds.radius = Math.hypot(size.width,size.depth,size.height ?? 4) + 2;
    if (!ray.ray.intersectsSphere(bounds)) continue;
    root.updateWorldMatrix(true,true);
    root.traverseVisible(obj => {
      if (!solid(obj)) return;
      hits.length = 0;
      obj.raycast(ray,hits);
      for (const hit of hits) {
        if (hit.distance >= distance) continue;
        distance = hit.distance;
        best = item;
      }
    });
  }
  return best;
}

export function nearbyEditable(items: Editable[], x:number,z:number) {
  let best: Editable | null = null, distance = 2.2;
  for (const item of items) {
    if ('status' in item && (item.status === 'demolishing' || item.def.isRoad)) continue;
    const size = 'def' in item ? item.def.size : item.spec.size;
    const c = Math.cos(item.rotationY), s = Math.sin(item.rotationY);
    const dx=x-item.x, dz=z-item.z;
    const d=Math.hypot(Math.max(0,Math.abs(dx*c-dz*s)-size.width/2),
                       Math.max(0,Math.abs(dx*s+dz*c)-size.depth/2));
    if (d < distance) { distance=d; best=item; }
  }
  return best;
}

// Render only the selected silhouette. Dilating one shared mask avoids outlines
// between individual boards, posts and roof tiles. No changes to shared materials.
export class SelectionOutline {
  private mask = new THREE.WebGLRenderTarget(1,1,{depthBuffer:false});
  private shapes = new THREE.Scene();
  private white = new THREE.MeshBasicMaterial({side:THREE.DoubleSide,depthTest:false});
  private size = new THREE.Vector2();
  private overlay = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1,1,1,-1,0,2);
  private ink = new THREE.ShaderMaterial({
    transparent:true,depthTest:false,depthWrite:false,
    uniforms:{mask:{value:this.mask.texture},stepUV:{value:new THREE.Vector2()},strength:{value:1}},
    vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      varying vec2 vUv;
      uniform sampler2D mask;
      uniform vec2 stepUV;
      uniform float strength;
      void main(){
        float inside=texture2D(mask,vUv).r;
        if(inside>.99) discard;
        float edge=0.;
        for(int i=0;i<8;i++){
          float a=float(i)*.78539816;
          edge=max(edge,texture2D(mask,vUv+stepUV*vec2(cos(a),sin(a))).r);
        }
        gl_FragColor=vec4(1.,1.,1.,max(0.,edge-inside)*strength);
      }`
  });
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2,2),this.ink);
  constructor(){
    this.shapes.background=new THREE.Color(0);
    this.overlay.add(this.quad);
  }
  render(renderer:THREE.WebGLRenderer,camera:THREE.Camera,item:Editable,selected:boolean) {
    renderer.getDrawingBufferSize(this.size);
    if (!this.size.x || !this.size.y) return;
    this.mask.setSize(this.size.x,this.size.y);
    let i=0;
    editRoot(item).traverseVisible(obj=>{
      if(!solid(obj)) return;
      let proxy=this.shapes.children[i++] as THREE.Mesh;
      if(!proxy){
        proxy=new THREE.Mesh(obj.geometry,this.white);
        proxy.matrixAutoUpdate=false;
        this.shapes.add(proxy);
      }
      proxy.geometry=obj.geometry;
      proxy.matrix.copy(obj.matrixWorld);
      proxy.matrixWorldNeedsUpdate=true;
    });
    while(this.shapes.children.length>i) this.shapes.remove(this.shapes.children.at(-1)!);
    if(!i) return;
    const px=renderer.getPixelRatio()*(selected?2.4:1.6);
    this.ink.uniforms.stepUV.value.set(px/this.size.x,px/this.size.y);
    this.ink.uniforms.strength.value=selected ? .98 : .64;
    const prev=renderer.getRenderTarget(), clear=renderer.autoClear;
    try {
      renderer.setRenderTarget(this.mask);
      renderer.render(this.shapes,camera);
      renderer.setRenderTarget(prev);
      renderer.autoClear=false;
      renderer.render(this.overlay,this.camera);
    } finally {
      renderer.setRenderTarget(prev);
      renderer.autoClear=clear;
    }
  }
  dispose(){
    this.mask.dispose();
    this.white.dispose();
    this.ink.dispose();
    this.quad.geometry.dispose();
  }
}
