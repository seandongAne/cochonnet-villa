// Low-detail overview and Villa sky only. The focused pavilion and the
// walkable gallery share the full-scale glasshouse in GalleryBuilding.
import * as THREE from 'three';
import { studio, batchMiniature } from './miniature.js';
import { ENTRY, FLOOR_LEVEL, GALLERY_SLOTS, HALL, MODEL_SCALE, SIDE_BAYS, SPINE } from './gallery-plan.js';

const { halfWidth: X, halfLength: Z, eaves, ridge } = HALL;
const scaled = (x, y, z) => [x * MODEL_SCALE, FLOOR_LEVEL + y * MODEL_SCALE, z * MODEL_SCALE];
export const PAVILION_DOOR = {
  position: scaled(-ENTRY.halfWidth, 0, Z), width: ENTRY.halfWidth * 2 * MODEL_SCALE,
  height: ENTRY.height * MODEL_SCALE, color: '#285449',
};
export const PAVILION_SIGN = { position: scaled(0, 3.91, Z + .237), size: [3.4 * MODEL_SCALE, .618 * MODEL_SCALE] };

export function createGalleryMiniature(options = {}) {
  const s = studio(new Map(), options);
  const { distant } = options;
  const brass = '#ffbd5d', cream = '#ffedc9', stone = '#d8b890', green = '#24544d', glass = '#91bfda';
  const block = (color, p, size) => s.mesh(new THREE.BoxGeometry(...size), color, p);
  const pane = (p, size) => {
    const o = s.mesh(new THREE.PlaneGeometry(...size), glass, p);
    if (!distant) Object.assign(o.material, { transparent: true, opacity: .099, depthWrite: false, side: THREE.DoubleSide });
    return o;
  };
  block(stone, [0, -.74, 0], [10.36, 1.42, 18.35]);
  block('#af774a', [0, -.022, 0], [10, .044, 18]);
  block(cream, [0, SPINE.height / 2, 0], [SPINE.halfWidth * 2, SPINE.height, SPINE.halfLength * 2]);
  block(green, [0, .37, 0], [2.53, .74, 12.1]);
  if (!distant) for (const slot of GALLERY_SLOTS) {
    block('#794532', slot.position, [2.09, 1.46, .123]).rotation.y = slot.rotation;
    block(cream, slot.light, [.87, .084, .08]).rotation.y = slot.rotation;
  }
  const length = Math.hypot(X, ridge - eaves), slope = Math.atan((ridge - eaves) / X);
  for (const side of [-1, 1]) {
    const x = side * X;
    pane([x, eaves / 2, 0], [2 * Z, eaves]).rotation.y = side * Math.PI / 2;
    pane([0, eaves / 2, side * Z], [2 * X, eaves]).rotation.y = side === 1 ? 0 : Math.PI;
    const roof = pane([x / 2, (eaves + ridge) / 2, 0], [length, 2 * Z]);
    roof.rotation.set(-Math.PI / 2, 0, -side * slope, 'ZXY');
    block(green, [x, eaves, 0], [.2, .21, 2 * Z]);
    for (const z of SIDE_BAYS) {
      block(green, [x, eaves / 2, z], [.135, eaves, .135]);
      block(green, [x / 2, (eaves + ridge) / 2, z], [length, .15, .127]).rotation.z = -side * slope;
    }
    if (!distant) for (let i = 1; i < SIDE_BAYS.length; i++) {
      const z = (SIDE_BAYS[i - 1] + SIDE_BAYS[i]) / 2;
      const span = SIDE_BAYS[i] - SIDE_BAYS[i - 1];
      const arch = s.mesh(new THREE.TorusGeometry(1, .055, 4, 10, Math.PI), green, [x, 3.37, z], [span / 2, 1, 1]);
      arch.rotation.y = Math.PI / 2;
      block(green, [x, 3.37, z], [.068, .068, span]);
    }
    const end = side * Z;
    block(green, [0, eaves, end], [10, .19, .18]);
    for (const dir of [-1, 1]) block(green, [dir * 1.55, eaves / 2, end], [.2, eaves, .2]);
    s.mesh(new THREE.TorusGeometry(.91, .085, 4, distant ? 8 : 24), brass, [0, 5.56, end]);
    s.cylinder('#ffda75', [0, 5.56, end], .38, .19).rotation.x = Math.PI / 2;
    block(brass, [0, ridge + .48, end], [.093, .976, .093]);
    block(brass, [0, ridge + .68, end], [.54, .086, .086]);
    s.cylinder('#bb7153', [side * 2.51, .37, 9.72], .48, .74);
    s.ball('#e99892', [side * 2.51, .94, 9.72], [.62, .5, .62]);
  }
  block(green, [0, ridge + .07, 0], [.23, .21, 18.24]);
  for (let i = 0; i < 3; i++) {
    s.mesh(new THREE.CylinderGeometry(2.28 + i * .42, 2.28 + i * .42, .22, distant ? 10 : 28, 1, false, -Math.PI / 2, Math.PI),
      stone, [0, -.14 - i * .22, 9]);
  }
  block(brass, [0, 3.91, 9.081], [3.64, .825, .266]);
  const root = batchMiniature(s.root);
  for (const mesh of root.children) {
    mesh.geometry.scale(MODEL_SCALE, MODEL_SCALE, MODEL_SCALE).translate(0, FLOOR_LEVEL, 0);
  }
  root.name = 'gallery-pavilion';
  for (const mesh of root.children) if (mesh.material.transparent) mesh.castShadow = false;
  return root;
}
