// Dimensions in metres. Each wall's local +Z points into the room, and its
// finished plaster face is at zero. Joinery never has to guess the wall depth.
import * as THREE from 'three';
import { galleryStudio, parquetFloor, ivory, plaster, limestone, walnut, oak, gold, pine, sage } from './gallery-materials.js';
import { furnishGallery } from './gallery-furniture.js';
import { galleryWindows, galleryRoof, galleryEntrance, galleryPortals } from './gallery-vault.js';

export const GALLERY_SPAWN = [0, 1.65, 4.55];
export const GALLERY_BOUNDS = { minX: -4.53, maxX: 4.53, minZ: -5.54, maxZ: 5.54 };
export const GALLERY_SPEED = 2.15;
const landscape = height => [height * 1.5, height];
export const GALLERY_FRAME_SIZE = landscape(1.26);
export const GALLERY_ARCHES = [-3.53, 3.53];
export const GALLERY_WINDOWS = [-4.82, 4.82];
export const GALLERY_BENCH = { x: 3.28, z: 4.86, width: 2.24, depth: .8 };
export const GALLERY_PLINTHS = [{ x: -3.9, z: 4.42, width: .78 }, { x: -2.52, z: 4.94, width: .75 }];
export const GALLERY_PLANTERS = [-1, 1].map(side => ({ x: side * 4.35, z: -4.95, width: .77 }));
export const GALLERY_PIER = { width: .49, depth: .42 };
export const GALLERY_FRAME = { border: .13, label: [.94, .16], inset: .043, lip: .091 };
const footprint = ({ x, z, width, depth = width }) => [x - width / 2, x + width / 2, z - depth / 2, z + depth / 2];
export const GALLERY_OBSTACLES = [
  GALLERY_BENCH, ...GALLERY_PLINTHS, ...GALLERY_PLANTERS,
  ...GALLERY_ARCHES.flatMap(z => [-1, 1].map(side => ({ x: side * (5 - GALLERY_PIER.width / 2), z, ...GALLERY_PIER }))),
].map(footprint);

function hanging(x, z, rotation, size) {
  const position = [x, 2.07, z];
  const [width, height] = size;
  const rise = height / 2 + .35, reach = .41;
  const light = [x + Math.sin(rotation) * reach, position[1] + rise, z + Math.cos(rotation) * reach];
  return { position, rotation, size, light, rise, reach, labelOffset: -height / 2 - .28, lampWidth: width * .48 };
}
const wallX = 5 - GALLERY_FRAME.inset, wallZ = 6 - GALLERY_FRAME.inset;
export const GALLERY_SLOTS = [
  hanging(-3.05, -wallZ, 0, GALLERY_FRAME_SIZE),
  hanging(0, -wallZ, 0, landscape(1.6)),
  hanging(3.05, -wallZ, 0, GALLERY_FRAME_SIZE),
  ...[-1, 1].flatMap(side => [-2.22, 0, 2.22].map(z =>
    hanging(side * wallX, z, -side * Math.PI / 2, z === 0 ? GALLERY_FRAME_SIZE : landscape(1.1)))),
];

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
  s.shade(g, [.009, -.052, .002 - inset], w + .24, h + .23, .18, .46);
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

function panelling(s, g, start, end) {
  const width = end - start, cx = (start + end) / 2;
  const count = Math.round(width / .93);
  const panel = width / count;
  s.shade(g, [cx, .479, .001], width, .672, .104, .22);
  s.box(g, '#52746c', [cx, .39, .018], [width, .78, .036]);
  for (let i = 0; i < count; i++) {
    const x = start + (i + .5) * panel;
    s.box(g, sage, [x, .4, .044], [panel - .095, .5, .016]);
    s.box(g, '#67887d', [x, .4, .057], [panel - .138, .457, .01]);
  }
  for (const [y, h, depth, color] of [[.054, .108, .096, pine], [.12, .024, .08, sage],
    [.717, .07, .064, pine], [.764, .024, .085, gold], [.804, .056, .112, oak]]) {
    s.box(g, color, [cx, y, depth / 2], [width, h, depth], color === gold ? 'brass' : 'wood');
  }
}

export function createGalleryRoom() {
  const s = galleryStudio();
  // The two long walls stop at the gables; the masonry extrudes outward.
  for (const side of [-1, 1]) {
    const g = s.group([side * 5, 0, 0], -side * Math.PI / 2);
    galleryWindows(s, g, GALLERY_WINDOWS);
    s.shade(g, [0, 4.203, .002], 11.998, .169, .29, .32, 12);
    const [a, b] = GALLERY_ARCHES, half = GALLERY_PIER.depth / 2;
    for (const [lo, hi] of [[-5.888, a - half], [a + half, b - half], [b + half, 5.888]]) panelling(s, g, lo, hi);
    for (const [i, end] of [-1, 1].entries()) {
      s.box(g, pine, [end * 5.916, .409, .065], [.064, .818, .13]);
      s.shade(g, [end * 5.997, 2.5, .001], .006, 3.31, .35, .28, 12);
      s.shade(g, [GALLERY_ARCHES[i], 1.99, .001], .31, 2.44, .18, .36);
    }
    for (const [y, h, d, col] of [[4.13, .1, .08, limestone], [4.23, .1, .15, ivory], [4.29, .025, .18, gold]]) {
      s.box(g, col, [0, y, d / 2], [12, h, d], 'plaster');
    }
  }
  for (const side of [-1, 1]) {
    const g = s.group([0, 0, side * 6], side < 0 ? 0 : Math.PI);
    const wall = new THREE.Shape();
    wall.moveTo(-5, 0); wall.lineTo(5, 0); wall.lineTo(5, 4.3);
    wall.lineTo(0, 6.6); wall.lineTo(-5, 4.3); wall.closePath();
    galleryEntrance(s, g, wall, side > 0);
    s.relief(g, plaster, [0, 0, -.16], wall, .16, 'plaster');
    for (const end of [-1, 1]) s.shade(g, [end * 4.997, 2.5, .001], .006, 3.31, .35, .28, 10);
    if (side < 0) panelling(s, g, -5, 5);
    else { panelling(s, g, -5, -1.13); panelling(s, g, 1.13, 5); }
  }
  galleryRoof(s, GALLERY_ARCHES);
  galleryPortals(s, GALLERY_ARCHES, GALLERY_PIER);
  for (const slot of GALLERY_SLOTS) display(s, slot);
  furnishGallery(s, GALLERY_BENCH, GALLERY_PLINTHS, GALLERY_PLANTERS);
  const room = s.finish();
  room.add(parquetFloor(GALLERY_OBSTACLES));
  return room;
}
