// Geometry shared with the distant Villa sky. The live door swings out over the
// landing, and the sign sits on the timber lintel, just below the rose window.
import * as THREE from 'three';
import { studio, batchMiniature } from './miniature.js';

export const PAVILION_DOOR = { position: [-.12, .106, .451], width: .24, height: .424, color: '#42766b' };
export const PAVILION_SIGN = { position: [0, .6, .452], size: [.576, .079] };

export function createGalleryMiniature(options = {}) {
  const s = studio(new Map(), options);
  const { distant } = options;
  const timber = '#94623b', glazing = '#a6d6da';
  const brass = '#deab60', cream = '#ffedc9', stone = '#d8b890', green = '#38655e';
  const block = (color, p, size) => s.mesh(new THREE.BoxGeometry(...size), color, p);
  const shape = (path, color, pos, depth) => s.mesh(new THREE.ExtrudeGeometry(path, {
    depth, bevelEnabled: false, curveSegments: distant ? 3 : 10,
  }), color, pos);
  const pitch = .52, peak = .98;
  const house = new THREE.Shape();
  house.moveTo(-.62, .045); house.lineTo(.62, .045);
  house.lineTo(.62, peak - pitch * .62); house.lineTo(0, peak);
  house.lineTo(-.62, peak - pitch * .62); house.closePath();
  shape(house, '#f4dfba', [0, 0, -.4], .8);
  s.cylinder('#91a985', [0, .005, 0], .875, .08);
  block(stone, [0, .078, 0], [1.258, .066, .815]);
  block(timber, [0, .069, .509], [.656, .048, .203]);
  block(cream, [0, .098, .509], [.68, .01, .203]);
  block(stone, [0, .056, .657], [.76, .022, .093]);
  block('#473f30', [0, .32, .41], [.244, .436, .02]);
  for (const side of [-1, 1]) {
    block(timber, [side * .143, .323, .421], [.038, .44, .042]);
    block(stone, [side * .593, .359, .412], [.054, .554, .024]);
    block(cream, [side * .593, .355, .426], [.031, .502, .008]);
  }
  block(timber, [0, .6, .425], [.616, .111, .05]);
  if (distant) block(cream, [0, .6, .452], [.57, .073, .006]);

  for (const side of [-1, 1]) {
    const roof = (lo, hi, offset, depth, length, color, z = 0) => {
      const mid = (lo + hi) / 2;
      const panel = block(color, [side * mid, peak - pitch * mid + offset, z],
        [(hi - lo) * Math.hypot(1, pitch), depth, length]);
      panel.rotation.z = -side * Math.atan(pitch);
    };
    roof(0, .695, .024, .048, .944, green);
    roof(0, .699, .049, .013, .97, '#63887c');
    roof(.019, .24, .061, .014, .77, glazing);
    for (const x of [.245, .69]) block(green, [side * x, peak - pitch * x + .057, 0], [.022, .037, .966]);
    if (!distant) {
      for (let i = -3; i <= 3; i++) roof(.012, .684, .068, .022, .017, green, i * .129);
      for (const z of [-.479, .479]) roof(0, .707, .019, .049, .017, brass, z);
    }
  }
  block(green, [0, peak + .053, 0], [.05, .053, .993]);
  for (const z of [-.411, .411]) {
    const front = z > 0 ? 1 : -1;
    for (const [r, depth, color] of [[.098, 0, timber], [.081, .015, glazing], [.034, .023, '#ffcb70']]) {
      s.cylinder(color, [0, .79, z + depth * front], r, .023).rotation.x = Math.PI / 2;
    }
    if (!distant) for (let i = 0; i < 4; i++) {
      block(cream, [0, .79, z + front * .03], [.009, .158, .007]).rotation.z = i * Math.PI / 4;
    }
  }

  function window(x, z, angle) {
    const group = new THREE.Group();
    group.position.set(x, 0, z); group.rotation.y = angle; s.root.add(group);
    for (const [r, color, depth] of [[.136, timber, .001], [.116, '#ffdfa2', .015]]) {
      const arch = new THREE.Shape();
      arch.moveTo(-r, .19); arch.lineTo(r, .19); arch.absarc(0, .417, r, 0, Math.PI); arch.closePath();
      group.add(shape(arch, color, [0, 0, depth], .014));
    }
    group.add(block(stone, [0, .19, .021], [.315, .032, .074]));
    group.add(block(green, [0, .418, .034], [.239, .014, .011]));
    group.add(block(green, [0, .363, .034], [.012, .34, .011]));
    if (!distant) {
      group.add(block(green, [0, .304, .034], [.239, .012, .011]));
      for (const side of [-1, 1]) {
        const spoke = block(green, [side * .04, .458, .034], [.012, .115, .011]);
        spoke.rotation.z = side * -Math.PI / 4;
        group.add(spoke);
      }
    }
  }
  for (const side of [-1, 1]) {
    window(.389 * side, .4, 0);
    window(.389 * side, -.4, Math.PI);
    for (const z of [-.18, .18]) window(.62 * side, z, side * Math.PI / 2);
    const x = .493 * side, z = .585;
    s.mesh(new THREE.CylinderGeometry(.097, .068, .136, distant ? 8 : 18), '#b56c4b', [x, .113, z]);
    s.cylinder('#e59b70', [x, .173, z], .104, .029);
    s.ball('#527956', [x, .242, z], [.111, .121, .111]);
    if (!distant) {
      for (let i = 0; i < 5; i++) {
        const a = i * 2.4;
        const pos = [x + Math.cos(a) * .078, .272 + Math.sin(a) * .082, z + .069];
        s.mesh(new THREE.SphereGeometry(.029, 8, 5), i % 2 ? '#f6b39d' : cream, pos);
      }
    }
  }
  const root = batchMiniature(s.root);
  root.name = 'gallery-pavilion';
  return root;
}
