import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as THREE from 'three';
import type { MaterialLibrary } from './materials';
import type { StageAnimStyle } from './buildLogic';

/**
 * Procedural low-poly flat-shaded 3D mesh builders for Stage 6 Build Menu & Construction.
 * Every part is tagged with:
 * - `userData.buildStage`: 0..3 (foundation -> walls -> roof -> details)
 * - `userData.stageAnim`: 'rise' | 'drop' | 'pop' | 'slide' | 'grade'
 * - `userData.paintRole`: 'wall' | 'roof' (optional, for the Paint tool)
 */

function tagPart(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  stage: number,
  anim: StageAnimStyle = 'rise',
  paintRole?: 'wall' | 'roof',
  cast = true,
  receive = true
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  m.userData.buildStage = stage;
  m.userData.stageAnim = anim;
  if (paintRole) m.userData.paintRole = paintRole;
  parent.add(m);
  return m;
}

/**
 * Automatically assigns `buildStage` (0..3) and `stageAnim` to legacy models
 * (e.g. from Stage 5 StructureManager or Stage 2 Catalog) based on vertical height.
 */
export function autoAssignBuildStages(root: THREE.Group, stageCount = 4): THREE.Group {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const minY = Number.isFinite(box.min.y) ? box.min.y : 0;
  const maxY = Number.isFinite(box.max.y) ? box.max.y : 2;
  const span = Math.max(0.25, maxY - minY);

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (typeof obj.userData.buildStage === 'number') return;
    const meshBox = new THREE.Box3().setFromObject(obj);
    const centerY = (meshBox.min.y + meshBox.max.y) * 0.5;
    const norm = Math.max(0, Math.min(0.999, (centerY - minY) / span));
    const stage = Math.min(stageCount - 1, Math.floor(norm * stageCount));
    obj.userData.buildStage = stage;
    obj.userData.stageAnim = stage === 0 ? 'rise' : stage === stageCount - 1 ? 'drop' : 'rise';
  });
  return root;
}

/**
 * Applies custom wall and roof colors to any paint-tagged meshes in a building.
 */
export function applyBuildingColors(
  root: THREE.Object3D,
  wallHex: number | null | undefined,
  roofHex: number | null | undefined,
  mats: MaterialLibrary
): void {
  const wallMat = typeof wallHex === 'number' ? mats.getFlatMaterial(wallHex, 0.82, 0.02) : null;
  const roofMat = typeof roofHex === 'number' ? mats.getFlatMaterial(roofHex, 0.74, 0.06) : null;
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.userData.paintRole === 'wall' && wallMat) {
      obj.material = wallMat;
    } else if (obj.userData.paintRole === 'roof' && roofMat) {
      obj.material = roofMat;
    }
  });
}

// ============================================================================
// 1. ROADS & PATHS
// ============================================================================

export function buildRoadStraight(
  mats: MaterialLibrary,
  style: 'dirt' | 'gravel' | 'paved'
): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const surfaceMat =
    style === 'dirt'
      ? mats.getFlatMaterial(0xb48a59, 0.95)
      : style === 'gravel'
        ? mats.getFlatMaterial(0x9a9992, 0.92)
        : mats.getFlatMaterial(0x434850, 0.88);
  const borderMat =
    style === 'dirt'
      ? mats.getFlatMaterial(0x987246, 0.96)
      : style === 'gravel'
        ? mats.stoneDark
        : mats.getFlatMaterial(0xc8c7be, 0.86);

  // Stage 0: graded earth base
  tagPart(g, geo.box(3, 0.06, 3), mats.cliffEarth, 0, 0.03, 0, 0, 'grade', undefined, false, true);
  // Stage 1: main surface
  tagPart(g, geo.box(2.9, 0.09, 3), surfaceMat, 0, 0.06, 0, 1, 'grade', undefined, false, true);
  // Stage 2: kerbs / edge details / road markings
  if (style === 'paved') {
    tagPart(g, geo.box(0.16, 0.14, 3), borderMat, -1.42, 0.08, 0, 2, 'pop', undefined, false, true);
    tagPart(g, geo.box(0.16, 0.14, 3), borderMat, 1.42, 0.08, 0, 2, 'pop', undefined, false, true);
    tagPart(g, geo.box(0.14, 0.02, 1.2), mats.tractorYellow, 0, 0.115, 0, 2, 'pop', undefined, false, false);
  } else if (style === 'gravel') {
    for (const px of [-1.05, 0.95, -0.35, 0.45]) {
      tagPart(g, geo.box(0.22, 0.06, 0.22), mats.stoneDark, px, 0.11, px * 0.7, 2, 'pop', undefined, false, true);
    }
  } else {
    tagPart(g, geo.box(0.16, 0.05, 2.9), borderMat, -1.4, 0.05, 0, 2, 'pop', undefined, false, true);
    tagPart(g, geo.box(0.16, 0.05, 2.9), borderMat, 1.4, 0.05, 0, 2, 'pop', undefined, false, true);
  }
  return g;
}

// Low-poly river stones with sloping shoulders and broad, flat walking faces.
export function buildRiverPath(mats:MaterialLibrary, slabs:boolean){
  const g=new THREE.Group();
  tagPart(g,mats.geo.box(3,.064,3),mats.cliffEarth,0,.032,0,0,'grade');
  const palette=[0x99938c,0xb6aa94,0x807e7b,0xa69885];
  for(let shade=0;shade<(slabs?2:4);shade++){
    const geo=mats.geo.custom('river-set-'+slabs+'-'+shade,()=>{
      const pieces:THREE.BufferGeometry[]=[];
      const rows=slabs?2:6;
      for(let row=0;row<rows;row++){
        const count=slabs?1:5+row%2;
        for(let col=0;col<count;col++){
          if((col+row*3)%(slabs?2:4)!==shade)continue;
          const seed=row*11+col*17;
          const rock=new THREE.CylinderGeometry(.84,1,.105,slabs?14:10);
          rock.rotateY(seed*.7);
          rock.scale((1.43+.05*Math.sin(seed))/count,1,(1.42+.06*Math.cos(seed))/rows);
          rock.translate(3*(col+.5)/count-1.5,.0,3*(row+.5)/rows-1.5);
          pieces.push(rock);
        }
      }
      const batch=mergeGeometries(pieces);
      pieces.forEach(piece=>piece.dispose());
      return batch;
    });
    tagPart(g,geo,mats.getFlatMaterial(palette[shade],.94),0,.084,0,1+shade%2,'grade');
  }
  return g;
}

// Soil collects in the joints and tapers over the outer faces of inset paving.
export function preparePathEdges(g:THREE.Group,mats:MaterialLibrary,id:string){
  const circle=id==='stone_circle';
  const height=['dirt_path','gravel_road','paved_road','road_corner','road_junction'].includes(id) ? .105 : circle ? .146 : .136;
  const edges=new THREE.Group();
  edges.name='Earth in joints';
  const geo=mats.geo.custom('path-wash-'+id,()=>{
    const pieces:THREE.BufferGeometry[]=[];
    const scatter=(x:number,z:number,angle:number,size:number)=>{
      const mud=new THREE.CylinderGeometry(.32,1,.052,7);
      mud.scale(size,1,size*.73);
      mud.rotateY(angle);
      mud.translate(x,height-.021,z);
      pieces.push(mud);
    };
    if(id==='twin_slabs'||id==='river_cobbles'){
      const rows=id==='twin_slabs'?2:6;
      for(let row=0;row<rows;row++){
        const count=rows===2?1:5+row%2;
        for(let col=0;col<count;col++){
          const seed=row*11+col*17;
          const spots=rows===2?24:3;
          for(let k=0;k<spots;k++){
            const a=seed+k*2*Math.PI/spots+.13*Math.cos(k*5);
            const x=3*(col+.5)/count-1.5+1.23*Math.cos(a)/count;
            const z=3*(row+.5)/rows-1.5+1.23*Math.sin(a)/rows;
            scatter(x,z,a,(rows===2 ? .13 : .06)*(1+.38*Math.cos(a*7)));
          }
        }
      }
    }else{
      for(let i=0;i<64;i++){
        const a=i*Math.PI/32, r=1.43+.055*Math.cos(5*i);
        const t=-1.4+2.8*(i%16)/15;
        const dx=circle?Math.sin(a):[0,1,0,-1][i>>4];
        const dz=circle?Math.cos(a):[1,0,-1,0][i>>4];
        scatter(dx*r+(circle?0:dz*t),dz*r-(circle?0:dx*t),a,.13+.075*Math.sin(i*13));
      }
    }
    const merged=mergeGeometries(pieces);
    pieces.forEach(p=>p.dispose());
    const pos=merged.getAttribute('position');
    for(let i=0;i<pos.count;i++){
      pos.setX(i,Math.max(-1.499,Math.min(1.499,pos.getX(i))));
      pos.setZ(i,Math.max(-1.499,Math.min(1.499,pos.getZ(i))));
    }
    return merged;
  });
  tagPart(edges,geo,mats.getFlatMaterial(0x99734b,1),0,0,0,1,'grade',undefined,false,true);
  edges.visible=false;
  g.add(edges);
  g.userData.inset=height-.029;
}

export function setPathEdges(g:THREE.Group,blended:boolean,level?:number){
  const edges=g.getObjectByName('Earth in joints');
  if(edges)edges.visible=level===undefined?blended:level<0;
  const inset=g.userData.inset??0;
  if(level===undefined)return blended?-inset:0;
  const step=Math.max(-3,Math.min(5,level));
  if(edges)edges.scale.y=1+Math.max(0,-step)*.026;
  // Ground leaves a small clearance above terrain even at the deepest blend.
  return -inset+(step<0?step*.006:step*.015);
}

export function buildStonePath(mats: MaterialLibrary, circle: boolean): THREE.Group {
  const g = new THREE.Group();
  const {geo} = mats;
  const stone = [mats.stone, mats.getFlatMaterial(0x89868a,0.95), mats.getFlatMaterial(0xbaaa92, 0.95)];
  if (circle) {
    tagPart(g, geo.cylinder(1.48,1.5,0.075,24), mats.stoneDark, 0,0.035,0,0,'grade');
    tagPart(g, geo.cylinder(0.43,0.45,0.09,10), stone[2], 0,0.098,0,1,'grade');
    for (const [radius,count] of [[0.7,10],[1.21,16]]) {
      for (let i=0;i<count;i++) {
        const a = i*2*Math.PI/count;
        const block = tagPart(g,geo.cylinder(0.265,0.28,0.09,6),stone[i%3],
          radius*Math.sin(a),0.101,radius*Math.cos(a),2,'grade');
        block.rotation.y = a;
      }
    }
  } else {
    tagPart(g,geo.box(3,0.075,3),mats.stoneDark,0,0.035,0,0,'grade');
    // Batch stones by construction stage and material while retaining a pickable road section.
    for(let parity=0;parity<2;parity++)for(let color=0;color<3;color++){
      const blocks=geo.custom('flagstone-'+parity+'-'+color,()=>{
        const parts:THREE.BufferGeometry[]=[];
        for(let row=parity;row<6;row+=2){
          const n=3+parity;
          for(let i=0;i<n;i++)if((row+i)%3===color)
            parts.push(geo.box(3/n-.034,.075,.465).clone().translate(-1.5+(i+.5)*3/n,0,-1.25+row*.5));
        }
        const merged=mergeGeometries(parts);
        for(const part of parts)part.dispose();
        return merged;
      });
      tagPart(g,blocks,stone[color],0,.098,0,1+parity,'grade');
    }
  }
  return g;
}

export function buildRoadCorner(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const asphalt = mats.getFlatMaterial(0x434850, 0.88);
  const kerb = mats.getFlatMaterial(0xc8c7be, 0.86);
  // Connects +Z and +X in local space
  tagPart(g, geo.box(3, 0.06, 3), mats.cliffEarth, 0, 0.03, 0, 0, 'grade', undefined, false, true);
  tagPart(g, geo.box(2.9, 0.09, 2.9), asphalt, 0, 0.06, 0, 1, 'grade', undefined, false, true);
  // Outer kerbs along -X and -Z
  tagPart(g, geo.box(0.16, 0.14, 3), kerb, -1.42, 0.08, 0, 2, 'pop', undefined, false, true);
  tagPart(g, geo.box(3, 0.14, 0.16), kerb, 0, 0.08, -1.42, 2, 'pop', undefined, false, true);
  // Inner corner post kerb at (+X, +Z)
  tagPart(g, geo.box(0.32, 0.14, 0.32), kerb, 1.34, 0.08, 1.34, 2, 'pop', undefined, false, true);
  // Dashed corner stripe
  tagPart(g, geo.box(0.14, 0.02, 0.9), mats.tractorYellow, 0, 0.115, 0.55, 2, 'pop', undefined, false, false);
  tagPart(g, geo.box(0.9, 0.02, 0.14), mats.tractorYellow, 0.55, 0.115, 0, 2, 'pop', undefined, false, false);
  return g;
}

export function buildRoadJunction(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const asphalt = mats.getFlatMaterial(0x434850, 0.88);
  const kerb = mats.getFlatMaterial(0xc8c7be, 0.86);
  tagPart(g, geo.box(3, 0.06, 3), mats.cliffEarth, 0, 0.03, 0, 0, 'grade', undefined, false, true);
  tagPart(g, geo.box(3, 0.09, 3), asphalt, 0, 0.06, 0, 1, 'grade', undefined, false, true);
  for (const cx of [-1.33, 1.33]) {
    for (const cz of [-1.33, 1.33]) {
      tagPart(g, geo.box(0.34, 0.14, 0.34), kerb, cx, 0.08, cz, 2, 'pop', undefined, false, true);
    }
  }
  // Crosswalk stripes on +Z
  for (const sx of [-0.9, -0.3, 0.3, 0.9]) {
    tagPart(g, geo.box(0.28, 0.02, 0.65), mats.barnTrim, sx, 0.115, 1.1, 2, 'pop', undefined, false, false);
  }
  return g;
}

export function buildRoadBridge(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  // Support pilings
  const piling = geo.cylinder(0.18, 0.22, 1.4, 7);
  for (const px of [-1.35, 1.35]) {
    for (const pz of [-2.1, 0, 2.1]) {
      tagPart(g, piling, mats.woodDark, px, 0.1, pz, 0, 'rise');
    }
  }
  // Deck planks
  for (let i = -5; i <= 5; i++) {
    tagPart(g, geo.box(3.1, 0.16, 0.44), mats.woodMedium, 0, 0.42, i * 0.5, 1, 'slide');
  }
  // Side beams & railings
  for (const sx of [-1.48, 1.48]) {
    tagPart(g, geo.box(0.18, 0.22, 5.6), mats.woodDark, sx, 0.56, 0, 2, 'rise');
    tagPart(g, geo.box(0.14, 0.14, 5.6), mats.woodLight, sx, 1.28, 0, 3, 'slide');
    for (const pz of [-2.4, -1.2, 0, 1.2, 2.4]) {
      tagPart(g, geo.box(0.16, 0.85, 0.16), mats.woodDark, sx, 0.92, pz, 2, 'rise');
    }
  }
  return g;
}

export function buildRoadKerb(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  tagPart(g, geo.box(3.0, 0.16, 0.34), mats.stone, 0, 0.08, 0, 0, 'grade');
  tagPart(g, geo.box(3.02, 0.08, 0.28), mats.getFlatMaterial(0xd5d4cc, 0.84), 0, 0.18, 0, 1, 'pop');
  return g;
}

export function buildRoadGate(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  // Two stone & timber archway pillars
  for (const sx of [-2.05, 2.05]) {
    tagPart(g, geo.box(0.65, 1.2, 0.65), mats.stone, sx, 0.6, 0, 0, 'rise');
    tagPart(g, geo.box(0.26, 2.6, 0.26), mats.woodDark, sx, 2.2, 0, 1, 'rise');
  }
  // Overhead beam
  tagPart(g, geo.box(4.7, 0.28, 0.3), mats.woodDark, 0, 3.45, 0, 2, 'drop');
  tagPart(g, geo.box(2.2, 0.45, 0.12), mats.woodLight, 0, 3.55, 0.18, 3, 'pop');
  // Swing barrier arm (interactive)
  const pivot = new THREE.Group();
  pivot.position.set(-1.75, 1.05, 0);
  tagPart(pivot, geo.box(3.4, 0.14, 0.1), mats.barnRed, 1.7, 0, 0, 3, 'slide');
  tagPart(pivot, geo.box(0.55, 0.15, 0.12), mats.barnTrim, 0.85, 0, 0, 3, 'pop');
  tagPart(pivot, geo.box(0.55, 0.15, 0.12), mats.barnTrim, 2.05, 0, 0, 3, 'pop');
  tagPart(pivot, geo.box(0.55, 0.15, 0.12), mats.barnTrim, 3.1, 0, 0, 3, 'pop');
  g.add(pivot);
  g.userData.gatePivot = pivot;
  return g;
}

export function buildRoadSign(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  tagPart(g, geo.cylinder(0.24, 0.28, 0.25, 7), mats.stone, 0, 0.12, 0, 0, 'rise');
  tagPart(g, geo.cylinder(0.08, 0.09, 2.35, 7), mats.woodDark, 0, 1.25, 0, 1, 'rise');
  const b1 = tagPart(g, geo.box(1.15, 0.28, 0.08), mats.woodLight, 0.28, 2.1, 0.08, 2, 'pop');
  b1.rotation.y = 0.22;
  const b2 = tagPart(g, geo.box(1.05, 0.26, 0.08), mats.woodMedium, -0.25, 1.72, -0.06, 2, 'pop');
  b2.rotation.y = -0.35;
  return g;
}

// ============================================================================
// 2. HOUSES (Distinct silhouettes, roofs, walls, porches, paint-ready!)
// ============================================================================

export function buildSmallCabin(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const wallMat = mats.getFlatMaterial(0xc58d52, 0.85);
  const roofMat = mats.getFlatMaterial(0x5c3c28, 0.82);

  // Stage 0: stone foundation + front step
  tagPart(g, geo.box(5.0, 0.45, 4.4), mats.stone, 0, 0.225, 0, 0, 'rise');
  tagPart(g, geo.box(1.8, 0.24, 0.8), mats.woodDark, 0, 0.12, 2.45, 0, 'rise');
  // Stage 1: cabin log walls + corner timber posts
  tagPart(g, geo.box(4.6, 2.55, 4.0), wallMat, 0, 1.7, 0, 1, 'rise', 'wall');
  for (const cx of [-2.32, 2.32]) {
    for (const cz of [-2.02, 2.02]) {
      tagPart(g, geo.box(0.24, 2.6, 0.24), mats.woodDark, cx, 1.7, cz, 1, 'rise');
    }
  }
  // Stage 2: pitched A-frame roof + chimney
  const slopeGeo = geo.box(3.1, 0.22, 4.65);
  const rL = tagPart(g, slopeGeo, roofMat, -1.25, 3.68, 0, 2, 'drop', 'roof');
  rL.rotation.z = 0.58;
  const rR = tagPart(g, slopeGeo, roofMat, 1.25, 3.68, 0, 2, 'drop', 'roof');
  rR.rotation.z = -0.58;
  tagPart(g, geo.box(0.65, 1.5, 0.65), mats.stoneDark, 1.35, 4.2, -0.9, 2, 'rise');
  // Stage 3: door, glowing windows, shutters
  tagPart(g, geo.box(0.95, 1.75, 0.14), mats.woodDark, 0, 1.32, 2.02, 3, 'pop');
  for (const wx of [-1.38, 1.38]) {
    tagPart(g, geo.box(0.76, 0.76, 0.12), mats.barnTrim, wx, 1.78, 2.02, 3, 'pop');
    tagPart(g, geo.box(0.58, 0.58, 0.14), mats.windowGlow, wx, 1.78, 2.04, 3, 'pop', undefined, false, false);
  }
  return g;
}

export function buildModernFarmhouse(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const wallMat = mats.getFlatMaterial(0xe9ddc4, 0.84);
  const roofMat = mats.getFlatMaterial(0xb85838, 0.76);

  // Stage 0: stone foundation + front porch deck
  tagPart(g, geo.box(6.8, 0.5, 5.4), mats.stone, 0, 0.25, -0.2, 0, 'rise');
  tagPart(g, geo.box(6.4, 0.34, 1.65), mats.woodMedium, 0, 0.18, 3.15, 0, 'rise');
  // Stage 1: main house walls + porch columns
  tagPart(g, geo.box(6.4, 3.1, 5.0), wallMat, 0, 2.05, -0.2, 1, 'rise', 'wall');
  for (const px of [-2.8, -1.0, 1.0, 2.8]) {
    tagPart(g, geo.box(0.2, 2.6, 0.2), mats.barnTrim, px, 1.65, 3.82, 1, 'rise');
  }
  // Stage 2: terracotta roof + porch awning + brick chimney
  const slopeGeo = geo.box(4.1, 0.24, 5.8);
  const rL = tagPart(g, slopeGeo, roofMat, -1.72, 4.45, -0.2, 2, 'drop', 'roof');
  rL.rotation.z = 0.52;
  const rR = tagPart(g, slopeGeo, roofMat, 1.72, 4.45, -0.2, 2, 'drop', 'roof');
  rR.rotation.z = -0.52;
  const porchRoof = tagPart(g, geo.box(6.6, 0.18, 1.9), roofMat, 0, 2.98, 3.18, 2, 'drop', 'roof');
  porchRoof.rotation.x = 0.18;
  tagPart(g, geo.box(0.82, 1.9, 0.82), mats.barnRed, -2.0, 4.9, -1.2, 2, 'rise');
  // Stage 3: door, green shutters, windows, porch railing
  tagPart(g, geo.box(1.05, 2.0, 0.16), mats.woodDark, 0, 1.5, 2.34, 3, 'pop');
  for (const wx of [-1.85, 1.85]) {
    tagPart(g, geo.box(1.05, 1.0, 0.12), mats.barnTrim, wx, 2.05, 2.34, 3, 'pop');
    tagPart(g, geo.box(0.84, 0.8, 0.15), mats.windowGlow, wx, 2.05, 2.36, 3, 'pop', undefined, false, false);
    tagPart(g, geo.box(0.26, 0.96, 0.1), mats.shutterGreen, wx - 0.64, 2.05, 2.34, 3, 'pop');
    tagPart(g, geo.box(0.26, 0.96, 0.1), mats.shutterGreen, wx + 0.64, 2.05, 2.34, 3, 'pop');
  }
  tagPart(g, geo.box(1.85, 0.12, 0.12), mats.barnTrim, -1.9, 1.05, 3.82, 3, 'slide');
  tagPart(g, geo.box(1.85, 0.12, 0.12), mats.barnTrim, 1.9, 1.05, 3.82, 3, 'slide');
  return g;
}

export function buildTwoStoreyHouse(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const wallMat = mats.getFlatMaterial(0x5c8ab5, 0.8);
  const roofMat = mats.getFlatMaterial(0x3b414a, 0.78);

  // Stage 0: grand foundation + front veranda
  tagPart(g, geo.box(7.8, 0.55, 6.4), mats.stone, 0, 0.275, 0, 0, 'rise');
  tagPart(g, geo.box(5.0, 0.36, 1.5), mats.woodMedium, 0, 0.2, 3.65, 0, 'rise');
  // Stage 1: ground floor + upper floor + trim band
  tagPart(g, geo.box(7.4, 2.8, 6.0), wallMat, 0, 1.95, 0, 1, 'rise', 'wall');
  tagPart(g, geo.box(7.6, 0.22, 6.2), mats.barnTrim, 0, 3.4, 0, 1, 'pop');
  tagPart(g, geo.box(7.2, 2.6, 5.8), wallMat, 0, 4.8, 0, 1, 'rise', 'wall');
  // Stage 2: slate hip/gable roof + balcony roof + chimney
  const slopeGeo = geo.box(4.6, 0.24, 6.5);
  const rL = tagPart(g, slopeGeo, roofMat, -1.95, 7.05, 0, 2, 'drop', 'roof');
  rL.rotation.z = 0.5;
  const rR = tagPart(g, slopeGeo, roofMat, 1.95, 7.05, 0, 2, 'drop', 'roof');
  rR.rotation.z = -0.5;
  tagPart(g, geo.box(4.8, 0.22, 1.7), roofMat, 0, 3.45, 3.65, 2, 'drop', 'roof');
  tagPart(g, geo.box(0.88, 2.2, 0.88), mats.stoneDark, 2.3, 7.4, -1.2, 2, 'rise');
  // Stage 3: double front door, 2nd-floor balcony + 6 glowing windows
  tagPart(g, geo.box(1.4, 2.1, 0.18), mats.woodDark, 0, 1.6, 3.04, 3, 'pop');
  for (const wx of [-2.25, 2.25]) {
    tagPart(g, geo.box(1.05, 1.1, 0.14), mats.barnTrim, wx, 2.0, 3.04, 3, 'pop');
    tagPart(g, geo.box(0.84, 0.88, 0.16), mats.windowGlow, wx, 2.0, 3.06, 3, 'pop', undefined, false, false);
  }
  for (const wx of [-2.25, 0, 2.25]) {
    tagPart(g, geo.box(1.05, 1.05, 0.14), mats.barnTrim, wx, 4.85, 2.94, 3, 'pop');
    tagPart(g, geo.box(0.84, 0.84, 0.16), mats.windowGlow, wx, 4.85, 2.96, 3, 'pop', undefined, false, false);
  }
  for (const px of [-2.2, 2.2]) {
    tagPart(g, geo.box(0.22, 2.9, 0.22), mats.barnTrim, px, 1.95, 4.25, 3, 'rise');
  }
  return g;
}

export function buildPorchCottage(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const wallMat = mats.getFlatMaterial(0x6f9668, 0.84);
  const roofMat = mats.getFlatMaterial(0xc99c47, 0.86);

  tagPart(g, geo.box(5.8, 0.45, 5.6), mats.stone, 0, 0.225, 0.2, 0, 'rise');
  tagPart(g, geo.box(5.2, 2.6, 4.2), wallMat, 0, 1.75, -0.45, 1, 'rise', 'wall');
  // Wrap-around porch deck + posts
  tagPart(g, geo.box(5.8, 0.28, 1.65), mats.woodLight, 0, 0.32, 2.35, 0, 'rise');
  for (const px of [-2.6, -0.9, 0.9, 2.6]) {
    tagPart(g, geo.box(0.18, 2.35, 0.18), mats.woodLight, px, 1.55, 3.05, 1, 'rise');
  }
  // Steep cottage thatch-style roof
  const roofL = tagPart(g, geo.box(3.75, 0.26, 6.2), roofMat, -1.42, 3.95, 0.25, 2, 'drop', 'roof');
  roofL.rotation.z = 0.62;
  const roofR = tagPart(g, geo.box(3.75, 0.26, 6.2), roofMat, 1.42, 3.95, 0.25, 2, 'drop', 'roof');
  roofR.rotation.z = -0.62;
  // Flower boxes & round window
  tagPart(g, geo.box(0.95, 1.85, 0.14), mats.woodDark, 0, 1.38, 1.68, 3, 'pop');
  for (const wx of [-1.6, 1.6]) {
    tagPart(g, geo.box(0.85, 0.85, 0.14), mats.barnTrim, wx, 1.85, 1.68, 3, 'pop');
    tagPart(g, geo.box(0.65, 0.65, 0.16), mats.windowGlow, wx, 1.85, 1.7, 3, 'pop', undefined, false, false);
    tagPart(g, geo.box(0.92, 0.28, 0.3), mats.woodMedium, wx, 1.25, 1.82, 3, 'pop');
    tagPart(g, geo.box(0.78, 0.18, 0.22), mats.blossomPink, wx, 1.44, 1.82, 3, 'pop', undefined, false, false);
  }
  return g;
}

export function buildWorkerBunkhouse(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const wallMat = mats.getFlatMaterial(0xb58554, 0.86);
  const roofMat = mats.getFlatMaterial(0x7c8a96, 0.45, 0.45);

  tagPart(g, geo.box(7.4, 0.4, 4.4), mats.stone, 0, 0.2, 0, 0, 'rise');
  tagPart(g, geo.box(7.0, 2.7, 4.0), wallMat, 0, 1.75, 0, 1, 'rise', 'wall');
  const rL = tagPart(g, geo.box(7.5, 0.2, 2.65), roofMat, 0, 3.45, -1.05, 2, 'drop', 'roof');
  rL.rotation.x = -0.3;
  const rR = tagPart(g, geo.box(7.5, 0.2, 2.65), roofMat, 0, 3.45, 1.05, 2, 'drop', 'roof');
  rR.rotation.x = 0.3;
  // Two bunk entrances & 3 windows
  for (const dx of [-2.1, 2.1]) {
    tagPart(g, geo.box(0.92, 1.8, 0.14), mats.woodDark, dx, 1.3, 2.04, 3, 'pop');
  }
  for (const wx of [-0.7, 0.7]) {
    tagPart(g, geo.box(0.88, 0.78, 0.14), mats.barnTrim, wx, 1.82, 2.04, 3, 'pop');
    tagPart(g, geo.box(0.68, 0.58, 0.16), mats.windowGlow, wx, 1.82, 2.06, 3, 'pop', undefined, false, false);
  }
  tagPart(g, geo.box(1.6, 0.42, 0.14), mats.tractorYellow, 0, 2.75, 2.08, 3, 'pop');
  return g;
}

// ============================================================================
// 3. FARM BUILDINGS (New pieces; legacy ones auto-staged via autoAssignBuildStages)
// ============================================================================

export function buildBigBarn(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const wallMat = mats.barnRed;
  const roofMat = mats.roofDark;

  tagPart(g, geo.box(10.8, 0.55, 8.6), mats.stone, 0, 0.275, 0, 0, 'rise');
  const body = tagPart(g, geo.box(10.2, 4.6, 8.0), wallMat, 0, 2.85, 0, 1, 'rise', 'wall');
  mats.attachOutline(body, 0x6b281f, 0.026);
  // White corner trim boards
  for (const cx of [-5.08, 5.08]) {
    for (const cz of [-3.98, 3.98]) {
      tagPart(g, geo.box(0.26, 4.7, 0.26), mats.barnTrim, cx, 2.85, cz, 1, 'rise');
    }
  }
  // Gambrel roof slopes + mossy patches
  const slopes: [number, number, number, number][] = [
    [-4.6, 6.25, 3.0, 1.08],
    [4.6, 6.25, 3.0, -1.08],
    [-2.05, 8.1, 4.3, 0.34],
    [2.05, 8.1, 4.3, -0.34],
  ];
  for (const [rx, ry, w, rz] of slopes) {
    const p = tagPart(g, geo.box(w, 0.28, 8.9), roofMat, rx, ry, 0, 2, 'drop', 'roof');
    p.rotation.z = rz;
    mats.attachOutline(p, 0x3b3538, 0.026);
  }
  // Moss tufts on barn roof
  for (const [mx, my, mz] of [[-2.4, 8.35, 1.8], [2.1, 8.32, -1.5], [-4.2, 6.7, -2.0]]) {
    const moss = tagPart(g, geo.dodecahedron(0.45, 0), mats.mossGreen, mx, my, mz, 3, 'pop', undefined, false, true);
    moss.scale.set(1.4, 0.35, 1.2);
  }
  // Cupola + golden rooster weathervane
  tagPart(g, geo.box(1.8, 1.25, 1.8), wallMat, 0, 9.2, 0, 3, 'pop', 'wall');
  const cup = tagPart(g, geo.cone(1.5, 1.05, 4), roofMat, 0, 10.35, 0, 3, 'drop', 'roof');
  cup.rotation.y = Math.PI / 4;
  tagPart(g, geo.cylinder(0.04, 0.04, 0.95, 5), mats.metalDark, 0, 11.2, 0, 3, 'pop', undefined, false, false);
  tagPart(g, geo.box(0.7, 0.06, 0.06), mats.tractorYellow, 0, 11.52, 0, 3, 'pop', undefined, false, false);
  tagPart(g, geo.dodecahedron(0.18, 0), mats.tractorYellow, 0.14, 11.68, 0, 3, 'pop', undefined, false, false);
  // Big white-trimmed X-cross barn doors + hanging lantern
  tagPart(g, geo.box(3.9, 3.45, 0.18), mats.barnTrim, 0, 2.22, 4.04, 3, 'pop');
  tagPart(g, geo.box(3.4, 3.1, 0.22), wallMat, 0, 2.12, 4.08, 3, 'pop', 'wall');
  const xBraceGeo = geo.box(1.75, 0.14, 0.1);
  for (const sx of [-0.82, 0.82]) {
    const b1 = tagPart(g, xBraceGeo, mats.barnTrim, sx, 2.12, 4.2, 3, 'pop', undefined, false, false);
    b1.rotation.z = 0.92;
    const b2 = tagPart(g, xBraceGeo, mats.barnTrim, sx, 2.12, 4.2, 3, 'pop', undefined, false, false);
    b2.rotation.z = -0.92;
  }
  tagPart(g, geo.box(0.22, 0.3, 0.22), mats.lanternGlow, 2.35, 3.65, 4.18, 3, 'pop', undefined, false, false);
  // Open hayloft window with golden hay sticking out & hoist beam
  tagPart(g, geo.box(1.55, 1.35, 0.18), mats.barnTrim, 0, 5.95, 4.04, 3, 'pop');
  tagPart(g, geo.box(1.22, 1.05, 0.22), mats.woodDark, 0, 5.95, 4.08, 3, 'pop');
  tagPart(g, geo.box(1.1, 0.56, 0.72), mats.hayGold, 0, 5.72, 4.32, 3, 'pop');
  tagPart(g, geo.box(0.24, 0.24, 1.1), mats.woodDark, 0, 7.25, 4.45, 3, 'pop');
  // Hay bale + leaning pitchfork outside barn door
  tagPart(g, geo.box(1.2, 0.75, 0.85), mats.hayGold, -3.5, 0.65, 4.55, 3, 'pop');
  const handle = tagPart(g, geo.cylinder(0.03, 0.03, 1.55, 5), mats.woodMedium, -2.7, 0.95, 4.48, 3, 'pop', undefined, false, false);
  handle.rotation.z = -0.18;
  tagPart(g, geo.box(0.36, 0.06, 0.05), mats.metalSteel, -2.55, 1.65, 4.48, 3, 'pop', undefined, false, false);
  return g;
}

export function buildGreenhouse(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const glass = mats.greenhouseGlass;
  tagPart(g, geo.box(5.8, 0.65, 7.2), mats.stone, 0, 0.325, 0, 0, 'rise');
  // Wooden front entry ramp
  const ramp = tagPart(g, geo.box(1.65, 0.12, 1.15), mats.woodMedium, 0, 0.24, 4.05, 0, 'rise');
  ramp.rotation.x = 0.26;
  // Warm cream timber mullions & roof ridge
  for (const rz of [-3.35, -1.68, 0, 1.68, 3.35]) {
    tagPart(g, geo.box(0.16, 2.25, 0.16), mats.woodLight, -2.7, 1.75, rz, 1, 'rise');
    tagPart(g, geo.box(0.16, 2.25, 0.16), mats.woodLight, 2.7, 1.75, rz, 1, 'rise');
  }
  tagPart(g, geo.box(0.18, 0.18, 7.0), mats.woodMedium, 0, 4.05, 0, 1, 'drop');
  // Reflective translucent pastel glass walls & roof
  tagPart(g, geo.box(5.3, 2.15, 6.7), glass, 0, 1.75, 0, 2, 'pop', undefined, false, false);
  const gL = tagPart(g, geo.box(3.15, 0.1, 6.8), glass, -1.38, 3.48, 0, 2, 'drop', undefined, false, false);
  gL.rotation.z = 0.45;
  const gR = tagPart(g, geo.box(3.15, 0.1, 6.8), glass, 1.38, 3.48, 0, 2, 'drop', undefined, false, false);
  gR.rotation.z = -0.45;
  // Subtle diagonal white shine reflections on glass roof
  const shine = tagPart(g, geo.box(1.2, 0.04, 5.4), mats.barnTrim, -1.35, 3.55, 0, 2, 'pop', undefined, false, false);
  shine.rotation.z = 0.45;
  // Overflowing indoor raised beds with leafy greens & tomatoes
  for (const bx of [-1.45, 1.45]) {
    tagPart(g, geo.box(1.42, 0.58, 5.5), mats.woodMedium, bx, 0.9, 0, 3, 'pop');
    tagPart(g, geo.box(1.25, 0.35, 5.2), mats.leafBright, bx, 1.32, 0, 3, 'pop');
    for (const tz of [-1.8, -0.5, 0.8, 2.0]) {
      tagPart(g, geo.sphere(0.11, 6, 5), tz > 0 ? mats.appleRed : mats.dandelionYellow, bx, 1.56, tz, 3, 'pop', undefined, false, false);
    }
  }
  return g;
}

export function buildToolShed(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const wallMat = mats.woodMedium;
  const roofMat = mats.shingleRoof;
  tagPart(g, geo.box(3.5, 0.28, 3.1), mats.stone, 0, 0.14, 0, 0, 'rise');
  const body = tagPart(g, geo.box(3.1, 2.25, 2.7), wallMat, 0, 1.38, 0, 1, 'rise', 'wall');
  mats.attachOutline(body, 0x5c3c22, 0.022);
  const roof = tagPart(g, geo.box(3.7, 0.2, 3.35), roofMat, 0, 2.68, 0, 2, 'drop', 'roof');
  roof.rotation.x = 0.16;
  mats.attachOutline(roof, 0x4c3423, 0.022);
  tagPart(g, geo.box(1.05, 1.75, 0.12), mats.woodDark, 0, 1.15, 1.38, 3, 'pop');
  tagPart(g, geo.box(0.65, 0.55, 0.12), mats.windowGlow, 1.0, 1.55, 1.38, 3, 'pop', undefined, false, false);
  // Leaning shovel, galvanized bucket & climbing ivy
  const shovel = tagPart(g, geo.cylinder(0.03, 0.03, 1.45, 5), mats.woodLight, -1.2, 0.85, 1.48, 3, 'pop', undefined, false, false);
  shovel.rotation.z = 0.14;
  tagPart(g, geo.cylinder(0.18, 0.14, 0.34, 8), mats.metalSteel, 1.15, 0.32, 1.6, 3, 'pop');
  for (const [ix, iy, iz] of [[-1.58, 0.9, 0.8], [-1.58, 1.5, 0.5], [-1.58, 2.0, 0.9]]) {
    tagPart(g, geo.dodecahedron(0.24, 0), mats.leafMid, ix, iy, iz, 3, 'pop', undefined, false, false);
  }
  return g;
}

export function buildStorageShed(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const wallMat = mats.woodMedium;
  const roofMat = mats.shingleRoof;
  tagPart(g, geo.box(5.3, 0.34, 4.1), mats.stone, 0, 0.17, 0, 0, 'rise');
  const body = tagPart(g, geo.box(4.8, 2.7, 3.6), wallMat, 0, 1.65, 0, 1, 'rise', 'wall');
  mats.attachOutline(body, 0x5c3c22, 0.024);
  const rL = tagPart(g, geo.box(3.1, 0.22, 4.2), roofMat, -1.25, 3.45, 0, 2, 'drop', 'roof');
  rL.rotation.z = 0.42;
  const rR = tagPart(g, geo.box(3.1, 0.22, 4.2), roofMat, 1.25, 3.45, 0, 2, 'drop', 'roof');
  rR.rotation.z = -0.42;
  tagPart(g, geo.box(2.1, 2.0, 0.14), mats.woodDark, 0, 1.34, 1.82, 3, 'pop');
  tagPart(g, geo.box(0.65, 0.65, 0.65), mats.woodLight, -1.7, 0.65, 2.15, 3, 'pop');
  tagPart(g, geo.box(0.55, 0.55, 0.55), mats.burlap, 1.7, 0.6, 2.12, 3, 'pop');
  // Leaning pitchfork & bucket beside door
  const fork = tagPart(g, geo.cylinder(0.03, 0.03, 1.55, 5), mats.woodLight, -1.25, 0.9, 1.92, 3, 'pop', undefined, false, false);
  fork.rotation.z = 0.12;
  tagPart(g, geo.cylinder(0.2, 0.15, 0.36, 8), mats.metalSteel, 1.22, 0.34, 1.98, 3, 'pop');
  for (const [ix, iy, iz] of [[2.44, 0.95, 1.1], [2.44, 1.6, 0.85], [2.44, 2.2, 1.2]]) {
    tagPart(g, geo.dodecahedron(0.26, 0), mats.leafMid, ix, iy, iz, 3, 'pop', undefined, false, false);
  }
  return g;
}

export function buildHayBarn(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const roofMat = mats.getFlatMaterial(0x7c8a96, 0.45, 0.45);
  tagPart(g, geo.box(6.6, 0.26, 4.8), mats.stone, 0, 0.13, 0, 0, 'rise');
  for (const px of [-3.0, 0, 3.0]) {
    for (const pz of [-2.1, 2.1]) {
      tagPart(g, geo.box(0.24, 3.4, 0.24), mats.woodDark, px, 1.8, pz, 1, 'rise');
    }
  }
  const rL = tagPart(g, geo.box(7.2, 0.2, 3.0), roofMat, 0, 3.9, -1.25, 2, 'drop', 'roof');
  rL.rotation.x = -0.32;
  const rR = tagPart(g, geo.box(7.2, 0.2, 3.0), roofMat, 0, 3.9, 1.25, 2, 'drop', 'roof');
  rR.rotation.x = 0.32;
  // Golden hay bales stacked inside
  for (const bx of [-1.7, 0, 1.7]) {
    tagPart(g, geo.box(1.35, 0.82, 1.8), mats.hayGold, bx, 0.68, -0.2, 3, 'pop');
  }
  tagPart(g, geo.box(1.35, 0.82, 1.75), mats.hayGold, -0.85, 1.5, -0.2, 3, 'pop');
  tagPart(g, geo.box(1.35, 0.82, 1.75), mats.hayGold, 0.85, 1.5, -0.2, 3, 'pop');
  return g;
}

export function buildWaterTower(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  tagPart(g, geo.box(3.8, 0.35, 3.8), mats.stone, 0, 0.175, 0, 0, 'rise');
  // 4 tall timber stilts + cross-bracing
  for (const sx of [-1.35, 1.35]) {
    for (const sz of [-1.35, 1.35]) {
      tagPart(g, geo.box(0.24, 4.8, 0.24), mats.woodDark, sx, 2.55, sz, 1, 'rise');
    }
  }
  tagPart(g, geo.box(3.4, 0.22, 3.4), mats.woodMedium, 0, 4.95, 0, 1, 'drop');
  // Cylindrical wooden water tank + steel bands
  tagPart(g, geo.cylinder(1.55, 1.65, 2.6, 12), mats.woodLight, 0, 6.35, 0, 2, 'rise', 'wall');
  for (const by of [5.55, 6.35, 7.15]) {
    const hoop = tagPart(g, geo.torus(1.62, 0.05, 6, 14), mats.metalDark, 0, by, 0, 3, 'pop', undefined, false, false);
    hoop.rotation.x = Math.PI / 2;
  }
  tagPart(g, geo.cone(1.9, 1.25, 12), mats.roofDark, 0, 8.25, 0, 3, 'drop', 'roof');
  return g;
}

// ============================================================================
// 4. FENCES & WALLS
// ============================================================================

export function buildPicketFence(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  tagPart(g, geo.box(2.9, 0.1, 0.08), mats.woodMedium, 0, 0.35, 0, 0, 'slide');
  tagPart(g, geo.box(2.9, 0.1, 0.08), mats.woodMedium, 0, 0.82, 0, 0, 'slide');
  for (let i = -4; i <= 4; i++) {
    const h = 1.0 + ((Math.abs(i) * 3) % 3) * 0.08;
    const picket = tagPart(g, geo.box(0.17, h, 0.08), i % 2 === 0 ? mats.woodLight : mats.woodMedium, i * 0.32, h * 0.52, 0.04, 1, 'rise');
    picket.rotation.z = ((i % 3) - 1) * 0.025;
  }
  // Tiny trailing vine & blossom clinging to the rustic fence
  tagPart(g, geo.dodecahedron(0.15, 0), mats.leafMid, -0.85, 0.56, 0.09, 1, 'pop', undefined, false, false);
  tagPart(g, geo.dodecahedron(0.12, 0), mats.leafSunlit, -0.62, 0.78, 0.09, 1, 'pop', undefined, false, false);
  return g;
}

export function buildRopeFence(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  for (const px of [-1.35, 0, 1.35]) {
    tagPart(g, geo.cylinder(0.1, 0.12, 1.15, 7), mats.woodDark, px, 0.58, 0, 0, 'rise');
  }
  const ropeBar = geo.cylinder(0.04, 0.04, 2.8, 6);
  const r1 = tagPart(g, ropeBar, mats.rope, 0, 0.9, 0, 1, 'slide');
  r1.rotation.z = Math.PI / 2;
  const r2 = tagPart(g, ropeBar, mats.rope, 0, 0.48, 0, 1, 'slide');
  r2.rotation.z = Math.PI / 2;
  return g;
}

export function buildMetalFence(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  for (const px of [-1.38, 1.38]) {
    tagPart(g, geo.box(0.14, 1.4, 0.14), mats.metalDark, px, 0.7, 0, 0, 'rise');
  }
  tagPart(g, geo.box(2.9, 0.09, 0.08), mats.metalDark, 0, 1.25, 0, 1, 'slide');
  tagPart(g, geo.box(2.9, 0.09, 0.08), mats.metalDark, 0, 0.25, 0, 1, 'slide');
  for (let i = -4; i <= 4; i++) {
    tagPart(g, geo.box(0.06, 1.25, 0.06), mats.metalSteel, i * 0.3, 0.76, 0, 1, 'rise');
  }
  return g;
}

export function buildStyledGate(
  mats: MaterialLibrary,
  style: 'stone' | 'picket' | 'rope' | 'metal'
): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const postMat =
    style === 'stone'
      ? mats.stoneDark
      : style === 'picket'
        ? mats.barnTrim
        : style === 'metal'
          ? mats.metalDark
          : mats.woodDark;
  const leafMat =
    style === 'picket'
      ? mats.barnTrim
      : style === 'metal'
        ? mats.metalSteel
        : style === 'rope'
          ? mats.rope
          : mats.woodMedium;
  const postSize = style === 'stone' ? 0.55 : 0.22;
  for (const px of [-1.42, 1.42]) {
    tagPart(g, geo.box(postSize, 1.45, postSize), postMat, px, 0.72, 0, 0, 'rise');
  }
  const pivot = new THREE.Group();
  pivot.position.set(-1.22, 0, 0);
  tagPart(pivot, geo.box(2.4, 0.12, 0.1), leafMat, 1.2, 0.96, 0, 1, 'slide');
  tagPart(pivot, geo.box(2.4, 0.12, 0.1), leafMat, 1.2, 0.42, 0, 1, 'slide');
  tagPart(pivot, geo.box(0.14, 0.92, 0.12), leafMat, 0.15, 0.7, 0, 1, 'rise');
  tagPart(pivot, geo.box(0.14, 0.92, 0.12), leafMat, 2.25, 0.7, 0, 1, 'rise');
  g.add(pivot);
  g.userData.gatePivot = pivot;
  return g;
}

export function buildFencePost(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  tagPart(g, geo.cylinder(0.18, 0.22, 0.22, 6), mats.stone, 0, 0.11, 0, 0, 'rise');
  tagPart(g, geo.box(0.24, 1.25, 0.24), mats.woodDark, 0, 0.7, 0, 1, 'rise');
  tagPart(g, geo.box(0.3, 0.1, 0.3), mats.woodLight, 0, 1.34, 0, 1, 'pop');
  return g;
}

export function buildFenceCorner(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  tagPart(g, geo.box(0.26, 1.3, 0.26), mats.woodDark, 0, 0.65, 0, 0, 'rise');
  tagPart(g, geo.box(1.5, 0.14, 0.1), mats.woodMedium, 0.75, 0.92, 0, 1, 'slide');
  tagPart(g, geo.box(1.5, 0.14, 0.1), mats.woodMedium, 0.75, 0.46, 0, 1, 'slide');
  tagPart(g, geo.box(0.1, 0.14, 1.5), mats.woodMedium, 0, 0.92, 0.75, 1, 'slide');
  tagPart(g, geo.box(0.1, 0.14, 1.5), mats.woodMedium, 0, 0.46, 0.75, 1, 'slide');
  return g;
}

// ============================================================================
// 5. DECORATION
// ============================================================================

export function buildPlantedTree(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  tagPart(g, geo.cylinder(0.65, 0.72, 0.16, 8), mats.soilTilled, 0, 0.08, 0, 0, 'grade');
  tagPart(g, geo.cylinder(0.22, 0.3, 1.9, 7), mats.bark, 0, 1.0, 0, 1, 'rise');
  tagPart(g, geo.dodecahedron(1.25, 0), mats.oakLeaves, 0, 2.55, 0, 2, 'pop');
  tagPart(g, geo.dodecahedron(0.85, 0), mats.pineLeaves, 0.55, 2.15, 0.35, 2, 'pop');
  return g;
}

export function buildDecorativeBush(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  tagPart(g, geo.dodecahedron(0.62, 0), mats.bushLeaves, 0, 0.48, 0, 0, 'pop');
  tagPart(g, geo.dodecahedron(0.45, 0), mats.oakLeaves, 0.42, 0.38, 0.22, 1, 'pop');
  tagPart(g, geo.dodecahedron(0.42, 0), mats.oakLeaves, -0.38, 0.35, -0.18, 1, 'pop');
  tagPart(g, geo.box(0.14, 0.14, 0.14), mats.blossomPink, 0.2, 0.85, 0.32, 1, 'pop', undefined, false, false);
  return g;
}

export function buildFlowerBed(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  tagPart(g, geo.box(2.3, 0.28, 1.3), mats.woodMedium, 0, 0.14, 0, 0, 'rise');
  tagPart(g, geo.box(2.05, 0.2, 1.05), mats.soilTilled, 0, 0.22, 0, 0, 'grade');
  const flowerColors = [0xf26d95, 0xf7c948, 0x82b4ff, 0xff8a5b];
  for (let i = 0; i < 6; i++) {
    const fx = -0.82 + (i % 3) * 0.82;
    const fz = i < 3 ? -0.24 : 0.24;
    tagPart(g, geo.box(0.14, 0.22, 0.14), mats.leafAccent, fx, 0.38, fz, 1, 'rise', undefined, false, false);
    tagPart(
      g,
      geo.dodecahedron(0.18, 0),
      mats.getFlatMaterial(flowerColors[i % flowerColors.length], 0.72),
      fx,
      0.56,
      fz,
      1,
      'pop',
      undefined,
      false,
      false
    );
  }
  return g;
}

export function buildGardenBench(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  for (const lx of [-0.78, 0.78]) {
    tagPart(g, geo.box(0.14, 0.46, 0.56), mats.metalDark, lx, 0.23, 0, 0, 'rise');
  }
  tagPart(g, geo.box(1.9, 0.1, 0.55), mats.woodLight, 0, 0.48, 0, 1, 'slide');
  const back = tagPart(g, geo.box(1.9, 0.42, 0.08), mats.woodMedium, 0, 0.82, -0.24, 1, 'rise');
  back.rotation.x = -0.16;
  return g;
}

export function buildLampPost(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  tagPart(g, geo.cylinder(0.26, 0.34, 0.35, 8), mats.metalDark, 0, 0.175, 0, 0, 'rise');
  tagPart(g, geo.cylinder(0.08, 0.11, 3.2, 8), mats.metalDark, 0, 1.8, 0, 1, 'rise');
  tagPart(g, geo.box(0.55, 0.1, 0.1), mats.metalDark, 0.24, 3.3, 0, 2, 'slide');
  tagPart(g, geo.box(0.32, 0.4, 0.32), mats.windowGlow, 0.46, 3.05, 0, 2, 'pop', undefined, false, false);
  tagPart(g, geo.cone(0.32, 0.24, 4), mats.metalDark, 0.46, 3.34, 0, 2, 'drop');
  return g;
}

export function buildWoodenSign(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  for (const sx of [-0.55, 0.55]) {
    tagPart(g, geo.box(0.14, 1.6, 0.14), mats.woodDark, sx, 0.8, 0, 0, 'rise');
  }
  tagPart(g, geo.box(1.55, 0.78, 0.12), mats.woodLight, 0, 1.25, 0.04, 1, 'pop');
  tagPart(g, geo.box(1.65, 0.12, 0.2), mats.woodDark, 0, 1.66, 0.04, 1, 'drop');
  return g;
}

export function buildHayBalesDecor(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  tagPart(g, geo.box(1.25, 0.72, 0.85), mats.hayGold, -0.58, 0.36, 0, 0, 'drop');
  tagPart(g, geo.box(1.25, 0.72, 0.85), mats.hayGold, 0.62, 0.36, 0.1, 0, 'drop');
  const top = tagPart(g, geo.box(1.2, 0.7, 0.82), mats.hayGold, 0, 1.06, 0.05, 1, 'drop');
  top.rotation.y = 0.24;
  return g;
}

export function buildScarecrow(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  tagPart(g, geo.cylinder(0.08, 0.1, 2.2, 6), mats.woodDark, 0, 1.1, 0, 0, 'rise');
  tagPart(g, geo.box(1.65, 0.12, 0.12), mats.woodMedium, 0, 1.55, 0, 1, 'slide');
  tagPart(g, geo.box(0.55, 0.85, 0.38), mats.barnRed, 0, 1.38, 0, 1, 'pop');
  tagPart(g, geo.sphere(0.28, 7, 6), mats.burlap, 0, 2.05, 0, 2, 'pop');
  tagPart(g, geo.cylinder(0.52, 0.56, 0.08, 8), mats.strawHat, 0, 2.28, 0, 2, 'drop');
  tagPart(g, geo.cone(0.3, 0.35, 8), mats.strawHat, 0, 2.48, 0, 2, 'drop');
  for (const side of [-1,1]) {
    tagPart(g,geo.sphere(0.035,6,4),mats.tireRubber,side*0.105,2.08,0.25,3,'pop');
    tagPart(g,geo.box(0.46,0.25,0.24),mats.barnRed,side*0.48,1.55,0,2);
    tagPart(g,geo.box(0.18,0.18,0.15),mats.hayGold,side*0.79,1.55,0,2);
  }
  tagPart(g,geo.box(0.57,0.12,0.42),mats.denim,0,1.76,0,3);
  tagPart(g,geo.box(0.13,0.33,0.06),mats.denim,0.1,1.59,0.22,3).rotation.z = 0.32;
  tagPart(g,geo.cone(0.055,0.16,5),mats.carrotOrange,0,2,0.32,3).rotation.x = Math.PI/2;
  return g;
}

export function buildCampfire(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    tagPart(g, geo.dodecahedron(0.22, 0), mats.stoneDark, Math.cos(a) * 0.78, 0.14, Math.sin(a) * 0.78, 0, 'pop');
  }
  const l1 = tagPart(g, geo.cylinder(0.1, 0.12, 1.1, 6), mats.bark, 0, 0.16, 0, 1, 'drop');
  l1.rotation.z = Math.PI / 2;
  const l2 = tagPart(g, geo.cylinder(0.1, 0.12, 1.1, 6), mats.bark, 0, 0.22, 0, 1, 'drop');
  l2.rotation.x = Math.PI / 2;
  const flame = tagPart(
    g,
    geo.cone(0.32, 0.72, 5),
    mats.getFlatMaterial(0xff7722, 0.4),
    0,
    0.55,
    0,
    1,
    'pop',
    undefined,
    false,
    false
  );
  g.userData.campfireFlame = flame;
  return g;
}

export function buildMailbox(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  tagPart(g, geo.box(0.14, 1.15, 0.14), mats.woodDark, 0, 0.58, 0, 0, 'rise');
  tagPart(g, geo.box(0.34, 0.28, 0.58), mats.awningBlue, 0, 1.24, 0.06, 1, 'pop');
  tagPart(g, geo.box(0.06, 0.22, 0.1), mats.barnRed, 0.2, 1.32, 0.12, 1, 'pop');
  return g;
}

export function buildRanchStatue(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const bronze = mats.getFlatMaterial(0xc89948, 0.38, 0.65);
  tagPart(g, geo.box(2.0, 0.45, 2.0), mats.stone, 0, 0.225, 0, 0, 'rise');
  tagPart(g, geo.box(1.4, 1.05, 1.4), mats.stoneDark, 0, 0.95, 0, 1, 'rise');
  // Stylized golden bull / horse silhouette
  tagPart(g, geo.box(0.7, 0.65, 1.25), bronze, 0, 1.98, 0, 2, 'pop');
  tagPart(g, geo.box(0.42, 0.48, 0.46), bronze, 0, 2.42, 0.62, 2, 'pop');
  for (const lx of [-0.22, 0.22]) {
    for (const lz of [-0.42, 0.42]) {
      tagPart(g, geo.box(0.15, 0.55, 0.15), bronze, lx, 1.62, lz, 2, 'rise');
    }
  }
  return g;
}

export function buildGardenPond(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  tagPart(g, geo.cylinder(2.15, 2.35, 0.18, 12), mats.stone, 0, 0.09, 0, 0, 'grade');
  tagPart(g, geo.cylinder(1.85, 1.85, 0.16, 12), mats.waterPond, 0, 0.14, 0, 1, 'grade', undefined, false, true);
  tagPart(g, geo.cylinder(0.32, 0.32, 0.05, 8), mats.lilyPad, -0.55, 0.24, 0.35, 2, 'pop', undefined, false, false);
  tagPart(g, geo.cylinder(0.26, 0.26, 0.05, 8), mats.lilyPad, 0.65, 0.24, -0.4, 2, 'pop', undefined, false, false);
  tagPart(g, geo.dodecahedron(0.12, 0), mats.blossomPink, -0.55, 0.3, 0.35, 2, 'pop', undefined, false, false);
  return g;
}

// ============================================================================
// 6. UTILITIES
// ============================================================================

export function buildElectricPole(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  tagPart(g, geo.cylinder(0.28, 0.34, 0.35, 7), mats.stone, 0, 0.175, 0, 0, 'rise');
  tagPart(g, geo.cylinder(0.13, 0.18, 5.2, 7), mats.woodDark, 0, 2.7, 0, 1, 'rise');
  tagPart(g, geo.box(1.9, 0.14, 0.14), mats.woodMedium, 0, 4.95, 0, 2, 'slide');
  for (const ix of [-0.78, 0, 0.78]) {
    tagPart(g, geo.cylinder(0.06, 0.08, 0.18, 6), mats.glassCab, ix, 5.1, 0, 2, 'pop', undefined, false, false);
  }
  g.userData.wireAnchorY = 5.1;
  return g;
}

export function buildWaterPipe(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const pipeMat = mats.getFlatMaterial(0x5288a8, 0.42, 0.55);
  const tube = tagPart(g, geo.cylinder(0.12, 0.12, 2.9, 8), pipeMat, 0, 0.24, 0, 0, 'slide');
  tube.rotation.z = Math.PI / 2;
  for (const sx of [-1.2, 1.2]) {
    tagPart(g, geo.box(0.24, 0.32, 0.34), mats.stoneDark, sx, 0.16, 0, 1, 'rise');
  }
  tagPart(g, geo.torus(0.16, 0.04, 6, 10), mats.barnRed, 0, 0.44, 0, 1, 'pop');
  return g;
}

export function buildGenerator(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  tagPart(g, geo.box(2.2, 0.22, 1.5), mats.stone, 0, 0.11, 0, 0, 'rise');
  tagPart(g, geo.box(1.85, 1.05, 1.15), mats.tractorYellow, 0, 0.74, 0, 1, 'rise', 'wall');
  tagPart(g, geo.box(0.55, 0.72, 1.22), mats.metalDark, -0.52, 0.74, 0, 2, 'pop');
  tagPart(g, geo.cylinder(0.08, 0.1, 0.85, 7), mats.metalDark, 0.65, 1.55, -0.25, 2, 'rise');
  return g;
}

export function buildFuelPump(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  tagPart(g, geo.box(1.5, 0.22, 1.2), mats.stone, 0, 0.11, 0, 0, 'rise');
  tagPart(g, geo.box(0.85, 1.75, 0.65), mats.tractorRed, 0, 1.08, 0, 1, 'rise', 'wall');
  tagPart(g, geo.box(0.62, 0.48, 0.08), mats.barnTrim, 0, 1.48, 0.34, 2, 'pop');
  tagPart(g, geo.box(0.18, 0.55, 0.14), mats.tireRubber, 0.48, 1.15, 0, 2, 'pop');
  return g;
}

export function buildStorageChestModel(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  tagPart(g, geo.box(1.45, 0.72, 0.95), mats.woodMedium, 0, 0.36, 0, 0, 'rise');
  tagPart(g, geo.box(1.52, 0.22, 1.02), mats.woodDark, 0, 0.8, 0, 1, 'drop');
  tagPart(g, geo.box(0.24, 0.24, 0.08), mats.tractorYellow, 0, 0.68, 0.5, 1, 'pop');
  return g;
}

export function buildWorkbenchModel(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  for (const lx of [-1.05, 1.05]) {
    for (const lz of [-0.48, 0.48]) {
      tagPart(g, geo.box(0.16, 0.92, 0.16), mats.woodDark, lx, 0.46, lz, 0, 'rise');
    }
  }
  tagPart(g, geo.box(2.45, 0.14, 1.25), mats.woodLight, 0, 0.96, 0, 1, 'drop');
  // Cross braces, plank seams and a lower shelf
  for (const side of [-1,1]) {
    tagPart(g, geo.box(2.22,.13,.09), mats.woodMedium,0,.78,side*.5,1);
    tagPart(g, geo.box(2.42,.012,.016), mats.woodDark,0,1.031,side*.21,1);
    for (const x of [-.94,.94]) tagPart(g,geo.box(.06,.06,.03),mats.metalSteel,x,.78,side*.55,1);
  }
  tagPart(g,geo.box(2.05,.09,.84),mats.woodMedium,0,.24,0,1);
  // Circular saw blade + log prop
  const blade = tagPart(g, geo.cylinder(0.32, 0.32, 0.04, 12), mats.metalSteel, 0.35, 1.16, 0, 2, 'pop');
  blade.rotation.x = Math.PI / 2;
  const log = tagPart(g, geo.cylinder(0.16, 0.18, 0.95, 7), mats.bark, -0.55, 1.16, 0.08, 2, 'drop');
  log.rotation.z = Math.PI / 2;
  return g;
}

export function buildCraftingTableModel(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  tagPart(g, geo.box(2.2, 0.88, 1.2), mats.stone, 0, 0.44, 0, 0, 'rise');
  tagPart(g, geo.box(2.35, 0.14, 1.32), mats.stoneDark, 0, 0.94, 0, 1, 'drop');
  for (const x of [-.52,.52]) {
    tagPart(g,geo.box(.96,.57,.06),mats.woodDark,x,.46,.62,1);
    tagPart(g,geo.box(.85,.46,.06),mats.woodMedium,x,.46,.66,1);
    tagPart(g,geo.box(.23,.055,.09),mats.metalSteel,x,.56,.71,2);
  }
  tagPart(g, geo.box(0.55, 0.35, 0.45), mats.metalDark, -0.55, 1.18, 0, 2, 'pop');
  tagPart(g, geo.box(0.52, 0.32, 0.38), mats.barnRed, 0.55, 1.16, 0.1, 2, 'pop');
  return g;
}

export function buildShippingBoxModel(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  tagPart(g, geo.box(1.9, 1.05, 1.3), mats.woodMedium, 0, 0.525, 0, 0, 'rise');
  tagPart(g, geo.box(2.04, 0.18, 1.42), mats.barnRed, 0, 1.12, 0, 1, 'drop');
  tagPart(g, geo.box(0.52, 0.44, 0.08), mats.tractorYellow, 0, 0.62, 0.68, 1, 'pop');
  return g;
}

// ============================================================================
// CONSTRUCTION SITE PROPS, NPC BUILDER RIG & ROAD ROLLER
// ============================================================================

export interface NpcBuilderRig {
  root: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  plankProp: THREE.Mesh;
  hammerProp: THREE.Group;
}

export function buildNpcBuilderRig(mats: MaterialLibrary, variant = 0): NpcBuilderRig {
  const root = new THREE.Group();
  const { geo } = mats;
  const vestMat = mats.getFlatMaterial(variant % 2 === 0 ? 0xf59e0b : 0x84cc16, 0.72);
  const hatMat = mats.getFlatMaterial(variant === 2 ? 0xf97316 : 0xfacc15, 0.42);
  const skinMat = mats.skinTones[variant % mats.skinTones.length];

  // Legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.14, 0.58, 0);
  const lLegM = new THREE.Mesh(geo.box(0.18, 0.56, 0.18), mats.denim);
  lLegM.position.y = -0.28;
  lLegM.castShadow = true;
  leftLeg.add(lLegM);
  root.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.14, 0.58, 0);
  const rLegM = new THREE.Mesh(geo.box(0.18, 0.56, 0.18), mats.denim);
  rLegM.position.y = -0.28;
  rLegM.castShadow = true;
  rightLeg.add(rLegM);
  root.add(rightLeg);

  // Torso with high-vis vest
  const torso = new THREE.Mesh(geo.box(0.52, 0.64, 0.32), vestMat);
  torso.position.y = 0.92;
  torso.castShadow = true;
  root.add(torso);
  // Reflective stripe
  const stripe = new THREE.Mesh(geo.box(0.54, 0.1, 0.34), mats.barnTrim);
  stripe.position.y = 0.9;
  root.add(stripe);

  // Head + Hard hat
  const head = new THREE.Mesh(geo.box(0.36, 0.36, 0.36), skinMat);
  head.position.y = 1.44;
  head.castShadow = true;
  root.add(head);

  const hatBrim = new THREE.Mesh(geo.cylinder(0.29, 0.31, 0.06, 8), hatMat);
  hatBrim.position.set(0, 1.61, 0.03);
  root.add(hatBrim);
  const hatDome = new THREE.Mesh(geo.sphere(0.24, 8, 6, Math.PI / 2), hatMat);
  hatDome.position.y = 1.62;
  root.add(hatDome);

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.35, 1.15, 0);
  const lArmM = new THREE.Mesh(geo.box(0.15, 0.5, 0.15), skinMat);
  lArmM.position.y = -0.22;
  leftArm.add(lArmM);
  root.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.35, 1.15, 0);
  const rArmM = new THREE.Mesh(geo.box(0.15, 0.5, 0.15), skinMat);
  rArmM.position.y = -0.22;
  rightArm.add(rArmM);

  // Hammer attached to right arm
  const hammerProp = new THREE.Group();
  hammerProp.position.set(0, -0.44, 0.14);
  const hHandle = new THREE.Mesh(geo.box(0.06, 0.34, 0.06), mats.woodMedium);
  hHandle.rotation.x = Math.PI / 2;
  hammerProp.add(hHandle);
  const hHead = new THREE.Mesh(geo.box(0.18, 0.1, 0.1), mats.metalDark);
  hHead.position.z = 0.16;
  hammerProp.add(hHead);
  rightArm.add(hammerProp);
  root.add(rightArm);

  // Carried wood plank prop
  const plankProp = new THREE.Mesh(geo.box(1.35, 0.09, 0.24), mats.woodLight);
  plankProp.position.set(0, 1.05, 0.42);
  plankProp.visible = false;
  root.add(plankProp);

  return { root, leftArm, rightArm, leftLeg, rightLeg, plankProp, hammerProp };
}

export interface RoadRollerRig {
  root: THREE.Group;
  drum: THREE.Mesh;
  beacon: THREE.Mesh;
}

export function buildRoadRollerModel(mats: MaterialLibrary): RoadRollerRig {
  const root = new THREE.Group();
  const { geo } = mats;
  const body = new THREE.Mesh(geo.box(1.15, 0.65, 1.65), mats.tractorYellow);
  body.position.set(0, 0.72, -0.2);
  body.castShadow = true;
  root.add(body);

  const seat = new THREE.Mesh(geo.box(0.55, 0.45, 0.5), mats.metalDark);
  seat.position.set(0, 1.22, -0.55);
  root.add(seat);

  const drum = new THREE.Mesh(geo.cylinder(0.45, 0.45, 1.38, 12), mats.metalSteel);
  drum.rotation.z = Math.PI / 2;
  drum.position.set(0, 0.45, 0.82);
  drum.castShadow = true;
  root.add(drum);

  for (const wx of [-0.65, 0.65]) {
    const wheel = new THREE.Mesh(geo.cylinder(0.38, 0.38, 0.26, 10), mats.tireRubber);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, 0.38, -0.78);
    root.add(wheel);
  }

  const beacon = new THREE.Mesh(
    geo.cylinder(0.11, 0.13, 0.2, 8),
    mats.getFlatMaterial(0xff7700, 0.35)
  );
  beacon.position.set(0, 1.56, -0.52);
  root.add(beacon);

  return { root, drum, beacon };
}

export interface ConstructionSiteProps {
  root: THREE.Group;
  scaffolding: THREE.Group;
  materialPiles: THREE.Group[];
  progressFill: THREE.Mesh;
}

export function buildConstructionSiteProps(
  width: number,
  depth: number,
  height: number,
  mats: MaterialLibrary
): ConstructionSiteProps {
  const root = new THREE.Group();
  const { geo } = mats;
  const hw = Math.max(0.85, width * 0.52);
  const hd = Math.max(0.85, depth * 0.52);

  // Dug earth foundation patch
  const dirt = new THREE.Mesh(geo.box(hw * 2.05, 0.06, hd * 2.05), mats.soilTilled);
  dirt.position.y = 0.03;
  dirt.receiveShadow = true;
  root.add(dirt);

  // 4 corner stakes + perimeter rope
  for (const sx of [-hw, hw]) {
    for (const sz of [-hd, hd]) {
      const stake = new THREE.Mesh(geo.box(0.12, 0.85, 0.12), mats.woodDark);
      stake.position.set(sx, 0.42, sz);
      root.add(stake);
    }
  }
  const ropeFront = new THREE.Mesh(geo.box(hw * 2, 0.04, 0.04), mats.rope);
  ropeFront.position.set(0, 0.68, hd);
  root.add(ropeFront);
  const ropeBack = new THREE.Mesh(geo.box(hw * 2, 0.04, 0.04), mats.rope);
  ropeBack.position.set(0, 0.68, -hd);
  root.add(ropeBack);
  const ropeLeft = new THREE.Mesh(geo.box(0.04, 0.04, hd * 2), mats.rope);
  ropeLeft.position.set(-hw, 0.68, 0);
  root.add(ropeLeft);
  const ropeRight = new THREE.Mesh(geo.box(0.04, 0.04, hd * 2), mats.rope);
  ropeRight.position.set(hw, 0.68, 0);
  root.add(ropeRight);

  // Site sign board with 3D progress bar
  const sign = new THREE.Group();
  sign.position.set(-hw * 0.6, 0, hd + 0.48);
  const sPost = new THREE.Mesh(geo.box(0.1, 1.15, 0.1), mats.woodDark);
  sPost.position.y = 0.58;
  sign.add(sPost);
  const sBoard = new THREE.Mesh(geo.box(1.15, 0.52, 0.08), mats.woodLight);
  sBoard.position.y = 1.02;
  sign.add(sBoard);
  const barBg = new THREE.Mesh(geo.box(0.95, 0.14, 0.1), mats.metalDark);
  barBg.position.set(0, 0.94, 0.02);
  sign.add(barBg);
  const progressFill = new THREE.Mesh(
    geo.box(0.91, 0.1, 0.12),
    mats.getFlatMaterial(0x4ade80, 0.5)
  );
  progressFill.position.set(0, 0.94, 0.03);
  sign.add(progressFill);
  root.add(sign);

  // Wooden scaffolding around larger buildings
  const scaffolding = new THREE.Group();
  const useScaffolding = width >= 3.2 || height >= 3.2;
  if (useScaffolding) {
    const sh = Math.min(5.2, Math.max(2.2, height * 0.72));
    for (const side of [-1, 1]) {
      const sx = side * (hw + 0.25);
      for (const sz of [-hd * 0.75, hd * 0.75]) {
        const pole = new THREE.Mesh(geo.box(0.1, sh, 0.1), mats.woodMedium);
        pole.position.set(sx, sh * 0.5, sz);
        scaffolding.add(pole);
      }
      const walk = new THREE.Mesh(geo.box(0.55, 0.09, hd * 1.65), mats.woodLight);
      walk.position.set(sx, sh * 0.55, 0);
      scaffolding.add(walk);
    }
  }
  scaffolding.visible = useScaffolding;
  root.add(scaffolding);

  // 3 Material piles (planks, bricks, stones) that shrink as progress advances
  const materialPiles: THREE.Group[] = [];
  // Pile 0: stacked wood planks
  const plankPile = new THREE.Group();
  plankPile.position.set(hw + 0.55, 0, hd * 0.45);
  for (let i = 0; i < 3; i++) {
    const p = new THREE.Mesh(geo.box(0.95, 0.14, 0.48), mats.woodLight);
    p.position.set(0, 0.08 + i * 0.15, (i % 2) * 0.05);
    plankPile.add(p);
  }
  root.add(plankPile);
  materialPiles.push(plankPile);

  // Pile 1: stacked clay bricks
  const brickPile = new THREE.Group();
  brickPile.position.set(hw + 0.55, 0, -hd * 0.45);
  for (let i = 0; i < 2; i++) {
    const b = new THREE.Mesh(geo.box(0.68, 0.24, 0.52), mats.barnRed);
    b.position.y = 0.12 + i * 0.24;
    brickPile.add(b);
  }
  root.add(brickPile);
  materialPiles.push(brickPile);

  // Pile 2: stone & gravel heap
  const stonePile = new THREE.Group();
  stonePile.position.set(-hw - 0.55, 0, -hd * 0.25);
  const st = new THREE.Mesh(geo.dodecahedron(0.42, 0), mats.stone);
  st.scale.set(1.2, 0.72, 1.1);
  st.position.y = 0.22;
  stonePile.add(st);
  root.add(stonePile);
  materialPiles.push(stonePile);

  return { root, scaffolding, materialPiles, progressFill };
}
