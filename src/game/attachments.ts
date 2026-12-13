import * as THREE from 'three';
import type { MaterialLibrary } from './materials';
import type { AttachmentId } from './vehiclePhysics';

export interface AttachmentVisual {
  id: AttachmentId;
  root: THREE.Group;
  liftPivot: THREE.Group; // Rotates smoothly when raising/lowering (R key)
  wheels: THREE.Object3D[]; // For trailer wheel spin
  cargoMeshes: THREE.Object3D[]; // For trailer visible crates based on cargo count
}

function addPart(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  cast = true,
  receive = true
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  parent.add(m);
  return m;
}

/**
 * Builds low-poly 3D farming attachment models (Plow, Seeder, Sprayer, Trailer)
 * using shared geometries and flat-shaded materials.
 */
export function buildAttachmentVisual(id: AttachmentId, mats: MaterialLibrary): AttachmentVisual {
  const root = new THREE.Group();
  root.name = `attachment-${id}`;
  const liftPivot = new THREE.Group();
  root.add(liftPivot);
  const { geo } = mats;
  const wheels: THREE.Object3D[] = [];
  const cargoMeshes: THREE.Object3D[] = [];

  if (id === 'plow') {
    // 3-point hitch A-frame + diagonal toolbar + 3 curved steel plowshares
    addPart(liftPivot, geo.box(0.14, 0.14, 0.85), mats.metalDark, 0, 0.42, -0.35);
    addPart(liftPivot, geo.box(2.2, 0.16, 0.18), mats.tractorRed, 0, 0.42, -0.82);
    const shankGeo = geo.box(0.1, 0.56, 0.14);
    const bladeGeo = geo.box(0.28, 0.24, 0.48);
    for (const bx of [-0.82, 0, 0.82]) {
      addPart(liftPivot, shankGeo, mats.metalDark, bx, 0.22, -0.88);
      const blade = addPart(liftPivot, bladeGeo, mats.metalSteel, bx + 0.08, 0.04, -1.04);
      blade.rotation.y = 0.42;
      blade.rotation.z = -0.18;
    }
    return { id, root, liftPivot, wheels, cargoMeshes };
  }

  if (id === 'seeder') {
    // Rear seed drill hopper + seed drop tubes + mini press wheels
    addPart(liftPivot, geo.box(0.14, 0.12, 0.68), mats.metalDark, 0, 0.42, -0.3);
    addPart(liftPivot, geo.box(2.25, 0.62, 0.72), mats.tractorGreen, 0, 0.76, -0.82);
    addPart(liftPivot, geo.box(2.32, 0.1, 0.8), mats.tractorYellow, 0, 1.1, -0.82, false, true);
    const tubeGeo = geo.cylinder(0.045, 0.055, 0.56, 6);
    for (const tx of [-0.84, -0.28, 0.28, 0.84]) {
      addPart(liftPivot, tubeGeo, mats.metalDark, tx, 0.24, -0.84, false, false);
    }
    for (const wx of [-1.22, 1.22]) {
      const w = addPart(liftPivot, geo.cylinder(0.28, 0.28, 0.16, 10), mats.tireRubber, wx, 0.28, -0.82);
      w.rotation.z = Math.PI / 2;
      wheels.push(w);
    }
    return { id, root, liftPivot, wheels, cargoMeshes };
  }

  if (id === 'sprayer') {
    // Rear pressurized water tank + wide twin spray booms with brass nozzles
    const tankBlue = mats.getFlatMaterial(0x2f86cf, 0.35, 0.18);
    addPart(liftPivot, geo.box(0.16, 0.14, 0.65), mats.metalDark, 0, 0.42, -0.28);
    addPart(liftPivot, geo.box(1.3, 0.14, 0.9), mats.metalDark, 0, 0.44, -0.84);
    const tank = addPart(liftPivot, geo.cylinder(0.46, 0.46, 1.25, 10), tankBlue, 0, 0.95, -0.84);
    tank.rotation.z = Math.PI / 2;
    addPart(liftPivot, geo.cylinder(0.14, 0.14, 0.14, 8), mats.tractorYellow, 0, 1.44, -0.84, false, false);
    // Wide spray boom bar
    addPart(liftPivot, geo.box(3.75, 0.08, 0.1), mats.metalSteel, 0, 0.68, -1.32);
    const nozGeo = geo.cone(0.055, 0.14, 5);
    for (const nx of [-1.65, -0.95, -0.32, 0.32, 0.95, 1.65]) {
      const n = addPart(liftPivot, nozGeo, mats.tractorYellow, nx, 0.57, -1.32, false, false);
      n.rotation.x = Math.PI;
    }
    return { id, root, liftPivot, wheels, cargoMeshes };
  }

  // Trailer (articulated independently in world space; origin at trailer center)
  addPart(root, geo.box(0.16, 0.12, 1.45), mats.metalDark, 0, 0.46, 1.85); // Tow tongue forward (+Z)
  addPart(root, geo.box(1.88, 0.18, 2.55), mats.woodMedium, 0, 0.58, 0); // Bed floor
  const sideGeo = geo.box(0.12, 0.62, 2.55);
  addPart(root, sideGeo, mats.woodLight, -0.9, 0.96, 0);
  addPart(root, sideGeo, mats.woodLight, 0.9, 0.96, 0);
  addPart(root, geo.box(1.92, 0.62, 0.12), mats.woodLight, 0, 0.96, 1.24);
  addPart(root, geo.box(1.92, 0.56, 0.12), mats.woodDark, 0, 0.93, -1.24);
  // Axle + 2 spinning wheels
  const axle = addPart(root, geo.cylinder(0.07, 0.07, 2.15, 6), mats.metalDark, 0, 0.42, -0.1, false, false);
  axle.rotation.z = Math.PI / 2;
  for (const wx of [-1.05, 1.05]) {
    const wg = new THREE.Group();
    wg.position.set(wx, 0.42, -0.1);
    const tire = addPart(wg, geo.cylinder(0.42, 0.42, 0.28, 10), mats.tireRubber, 0, 0, 0);
    tire.rotation.z = Math.PI / 2;
    const hub = addPart(wg, geo.cylinder(0.22, 0.22, 0.31, 8), mats.tractorYellow, 0, 0, 0, false, false);
    hub.rotation.z = Math.PI / 2;
    root.add(wg);
    wheels.push(wg);
  }
  // 6 visual cargo crate placeholders inside the trailer bed (shown proportionally to filled cargo)
  const crateGeo = geo.box(0.64, 0.48, 0.64);
  const crateSpots: [number, number, number][] = [
    [-0.4, 0.92, 0.65],
    [0.4, 0.92, 0.65],
    [-0.4, 0.92, -0.05],
    [0.4, 0.92, -0.05],
    [-0.4, 0.92, -0.75],
    [0.4, 0.92, -0.75],
  ];
  for (const [cx, cy, cz] of crateSpots) {
    const cr = addPart(root, crateGeo, mats.burlap, cx, cy, cz, false, true);
    cr.visible = false;
    cargoMeshes.push(cr);
  }

  return { id, root, liftPivot, wheels, cargoMeshes };
}
