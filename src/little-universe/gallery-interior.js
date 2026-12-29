// One closed display island. Local +Z is the finished face's outward normal.
import * as THREE from 'three';
import { galleryStudio, parquetFloor, ivory, plaster, walnut, oak, gold, pine, sage } from './gallery-materials.js';
import { furnishGallery } from './gallery-furniture.js';
import { glasshouse, galleryRoof } from './gallery-vault.js';
import { SPINE, GALLERY_FRAME, GALLERY_SLOTS, GALLERY_OBSTACLES, GALLERY_BENCHES, GALLERY_PLINTHS, GALLERY_PLANTERS } from './gallery-plan.js';
export { GALLERY_SPAWN, GALLERY_BOUNDS, GALLERY_SPEED, GALLERY_OBSTACLES, GALLERY_FRAME, GALLERY_FRAME_SIZE, GALLERY_SLOTS } from './gallery-plan.js';

// Mitred profile. Each section owns one continuous rectangular ring with
// different front and back dimensions, so even the bevel has a clean corner.
function moulding(s, group, w, h, profile) {
  for (let i = 1; i < profile.length; i++) {
    const [d0, z0, color, finish] = profile[i - 1], [d1, z1] = profile[i];
    const corners = (d, z) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => [x * (w / 2 + d), y * (h / 2 + d), z]);
    const a = corners(d0, z0), b = corners(d1, z1);
    const points = [];
    for (let j = 0; j < 4; j++) {
      const k = (j + 1) % 4;
      points.push(...a[j], ...a[k], ...b[k], ...a[j], ...b[k], ...b[j]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geo.computeVertexNormals();
    s.mesh(geo, color, [0, 0, 0], finish, group);
  }
}

function display(s, slot) {
  const g = s.group(slot.position, slot.rotation);
  const { border, label, inset, lip } = GALLERY_FRAME;
  const [w, h] = slot.size;
  const { labelOffset, lampWidth, rise, reach } = slot;
  s.shade(g, [.009, -.052, .002 - inset], w + .24, h + .23, .16, .46, slot.rotation === 0 || slot.rotation === Math.PI ? SPINE.halfWidth * 2 : SPINE.halfLength * 2);
  s.box(g, '#503d32', [0, 0, -.013], [w + .22, h + .22, .06], 'wood');
  s.box(g, '#fff7e7', [0, 0, .039], [w + .158, h + .158, .044], 'plaster');
  moulding(s, g, w, h, [
    [border, -inset, walnut, 'wood'], [border, .078, oak, 'wood'],
    [.119, lip, '#89512d', 'wood'], [.096, lip, walnut, 'wood'],
    [.085, .079, gold, 'brass'], [.079, .084, '#ffdc93', 'brass'],
    [.073, .084, '#95643c', 'brass'], [.073, .056],
  ]);
  // A separate recessed nameplate carries the live work number and timestamp.
  const [lw, lh] = label;
  s.shade(g, [0, labelOffset - .014, .002 - inset], lw, lh, .049);
  s.box(g, walnut, [0, labelOffset, -.01], [lw + .014, lh + .014, .066], 'wood', .005);
  s.box(g, gold, [0, labelOffset, .03], [lw + .023, lh + .023, .018], 'brass', .004);
  // The lamp pivots on two grounded brackets; its diffuser and light share a centre.
  for (const side of [-1, 1]) {
    const x = lampWidth * .34 * side;
    s.rod(g, walnut, [x, rise + .03, -inset], [x, rise + .03, -.01], .06, 'wood', 24);
    s.rod(g, gold, [x, rise + .03, -.01], [x, rise + .03, reach], .014, 'brass');
  }
  s.rod(g, '#ce9145', [-lampWidth / 2, rise + .03, reach], [lampWidth / 2, rise + .03, reach], .043, 'brass', 24);
  s.box(g, '#fff2c1', [0, rise - .011, reach], [lampWidth - .025, .009, .047], 'bulb');
  for (const side of [-1, 1]) {
    const x = side * lampWidth / 2;
    s.rod(g, gold, [x, rise + .03, reach], [x + side * .012, rise + .03, reach], .047, 'brass', 24);
  }
}

function panelling(s, g, half) {
  const width = 2 * half;
  const count = Math.round(width / .93);
  const panel = width / count;
  s.shade(g, [0, .479, .001], width, .672, .104, .22, width);
  s.box(g, '#52746c', [0, .39, .018], [width, .78, .036]);
  for (let i = 0; i < count; i++) {
    const x = -half + (i + .5) * panel;
    s.box(g, sage, [x, .4, .044], [panel - .095, .5, .016]);
    s.box(g, '#55796a', [x, .4, .057], [panel - .138, .457, .01]);
  }
}

function island(s) {
  const { halfWidth: x, halfLength: z, height } = SPINE;
  s.box(s.root, plaster, [0, height / 2, 0], [2 * x, height, 2 * z], 'plaster');
  for (const side of [-1, 1]) {
    panelling(s, s.group([side * x, 0, 0], side * Math.PI / 2), z);
    panelling(s, s.group([0, 0, side * z], side === 1 ? 0 : Math.PI), x);
    for (const end of [-1, 1]) s.box(s.root, pine, [side * x, .42, end * z], [.122, .64, .122]);
  }
  // Continuous returns around the four corners, with no coplanar mitres.
  for (const [y, h, d, color] of [
    [.054, .108, .096, pine], [.12, .024, .08, sage], [.717, .07, .064, pine],
    [.764, .024, .085, gold], [.804, .056, .112, oak], [3.28, .08, .047, walnut],
    [3.33, .02, .07, gold], [3.39, .1, .11, oak], [3.453, .026, .12, walnut],
    [3.47, .02, .01, ivory],
  ]) s.box(s.root, color, [0, y, 0], [2 * (x + d), h, 2 * (z + d)], color === gold ? 'brass' : 'wood');
  for (const slot of GALLERY_SLOTS) display(s, slot);
}

export function createGalleryRoom() {
  const s = galleryStudio();
  island(s);
  glasshouse(s);
  furnishGallery(s, GALLERY_BENCHES, GALLERY_PLINTHS, GALLERY_PLANTERS);
  const room = s.finish();
  const roof = galleryStudio();
  galleryRoof(roof);
  const canopy = roof.finish();
  canopy.name = 'gallery-canopy';
  room.add(parquetFloor(GALLERY_OBSTACLES), canopy);
  return room;
}
