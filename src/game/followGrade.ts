import type { Object3D } from 'three';
import { getTerrainHeight } from './terrain';

// Shear the base along the local grade. Keep posts and stems vertical and retain the exact grid width.
export function followGrade(object: Object3D): void {
  const {x,z} = object.position;
  object.matrixAutoUpdate = false;
  object.updateMatrix();
  if (x*x + z*z < 46*46) return;
  const dx = (getTerrainHeight(x+1,z)-getTerrainHeight(x-1,z))/2;
  const dz = (getTerrainHeight(x,z+1)-getTerrainHeight(x,z-1))/2;
  const e = object.matrix.elements;
  for (let i=0;i<12;i+=4) e[i+1] += dx*e[i] + dz*e[i+2];
}
