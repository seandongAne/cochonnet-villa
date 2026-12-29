// All structure is modelled on the centre lines of the glass. The camera
// can see both faces of every bay, including the two glazed gable ends.
import * as THREE from 'three';
import { HALL, SIDE_BAYS, ENTRY } from './gallery-plan.js';
import { glass, gold, ivory, walnut, pine, sage } from './gallery-materials.js';

const { halfWidth: X, halfLength: Z, eaves, ridge } = HALL;
const pitch = (ridge - eaves) / X;
const iron = '#143732';
const gilt = '#ffda89';
const panes = (s, g, x, y, w, h) => s.mesh(new THREE.PlaneGeometry(w, h), glass, [x, y, 0], 'glass', g);

function band(s, g, color, a, b, width, depth, finish) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const beam = s.box(g, color, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2] || 0],
    [Math.hypot(dx, dy), width, depth], finish);
  beam.rotation.z = Math.atan2(dy, dx);
  return beam;
}

function curve(s, g, color, points, r, finish, segments = 12) {
  const path = new THREE.CatmullRomCurve3(points.map(([x, y, z = 0]) => new THREE.Vector3(x, y, z)));
  s.mesh(new THREE.TubeGeometry(path, segments, r, 5), color, [0, 0, 0], finish, g);
}

function column(s, g, x) {
  s.box(g, iron, [x, eaves / 2, 0], [.123, eaves, .134]);
  for (const face of [-1, 1]) {
    s.box(g, sage, [x, 2.01, face * .07], [.041, 3.24, .012]);
    s.box(g, '#d9984e', [x, 2.01, face * .074], [.015, 3.24, .019], 'brass');
  }
  for (const [y, w, h, c] of [[.16, .226, .32, iron], [.335, .25, .045, gold],
    [.38, .174, .05, pine], [3.56, .16, .06, gold], [4.32, .175, .123, pine],
    [4.397, .205, .031, gold], [4.43, .255, .046, pine]]) {
    s.box(g, c, [x, y, 0], [w, h, w], c === gold ? 'brass' : 'painted');
  }
}

// Elliptical fanlights with swept shoulders, radiating bars and curled spandrels.
function fan(s, parent, x, span, spring) {
  const g = s.group([x, spring, 0], 0, parent);
  const rx = span / 2 - .047, ry = eaves - spring - .133;
  const point = (t, f = 1) => [rx * Math.cos(t) * f, ry * Math.sin(t) * f];
  const arc = f => Array.from({ length: 13 }, (_, i) => point(i * Math.PI / 12, f));
  curve(s, g, pine, arc(1), .052, 'painted', 24);
  curve(s, g, gold, arc(.935), .012, 'brass', 24);
  curve(s, g, pine, arc(.31), .033, 'painted');
  const spokes = span > 3.5 ? 10 : 6;
  for (let i = 1; i < spokes; i++) {
    const a = Math.PI * i / spokes;
    band(s, g, pine, point(a, .31), point(a, .96), .039, .052);
  }
  for (const side of [-1, 1]) {
    const curl = [[.59, .88], [.8, .96], [.92, .88], [.92, .73], [.84, .68], [.8, .77], [.853, .81]];
    curve(s, g, pine, curl.map(([u, v]) => [side * rx * u, ry * v]), .028, 'painted');
    s.oval(g, gold, [side * rx * .853, ry * .81, 0], [.042, .042, .042], 'brass', 8);
  }
  s.box(g, iron, [0, 0, 0], [span - .09, .074, .089]);
  s.box(g, gold, [0, -.042, 0], [span - .09, .012, .081], 'brass');
}

function facade(s, g, edges, front = false) {
  for (const x of edges.slice(1, -1)) column(s, g, x);
  for (let i = 1; i < edges.length; i++) {
    const w = edges[i] - edges[i - 1], x = edges[i] - w / 2;
    if (front && x === 0) continue;
    panes(s, g, x, eaves / 2, w, eaves);
    fan(s, g, x, w, w > 3.5 ? 3.06 : 3.37);
    s.box(g, iron, [x, .069, 0], [w, .138, .13]);
    s.box(g, gold, [x, .15, 0], [w, .024, .119], 'brass');
  }
  const length = edges.at(-1) - edges[0];
  s.box(g, iron, [0, eaves, 0], [length, .141, .21]);
  s.box(g, gold, [0, eaves + .078, 0], [length, .025, .22], 'brass');
}

function sunWindow(s, g) {
  const y = eaves + 1.06;
  for (const [r, tube, c] of [[.919, .071, iron], [.834, .022, gold], [.278, .023, gold]]) {
    s.mesh(new THREE.TorusGeometry(r, tube, 6, 48), c, [0, y, 0], c === gold ? 'brass' : 'painted', g);
  }
  s.oval(g, '#ffc459', [0, y, 0], [.26, .26, .084], 'bulb');
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8;
    const ray = new THREE.Shape();
    ray.moveTo(-.058, .27); ray.lineTo(.058, .27); ray.lineTo(0, .84); ray.closePath();
    s.relief(g, i % 2 ? gold : gilt, [0, y, -.031], ray, .062, 'brass').rotation.z = a;
  }
  for (const side of [-1, 1]) {
    for (const [i, curl] of [
      [[.72, 1.7], [1.41, 1.22], [1.98, .48], [2.91, .23], [4.42, .21]],
      [[.53, .24], [1.17, .69], [1.5, .54], [1.41, .29], [1.22, .35], [1.27, .47]],
      [[1.62, 1.04], [2.36, 1.06], [2.79, .69], [2.59, .46], [2.35, .56], [2.45, .73]],
    ].entries()) curve(s, g, pine, curl.map(([x, h]) => [x * side, h + eaves]), i ? .047 : .068, 'painted', 20);
  }
}

function entrance(s, g) {
  const { halfWidth: w, height: h } = ENTRY;
  const top = eaves - h;
  panes(s, g, 0, h + top / 2, 2 * w, top);
  for (const side of [-1, 1]) {
    const x = (w + .12) * side;
    s.box(g, walnut, [x, h / 2, .032], [.205, h, .214], 'wood');
    s.box(g, gold, [x, h / 2, .156], [.088, h, .036], 'brass');
    const lamp = s.group([side * (w + .29), 2.52, .11], 0, g);
    s.box(lamp, pine, [0, .055, 0], [.16, .5, .187]);
    s.rod(lamp, gold, [0, .22, 0], [0, .22, .325], .04, 'brass');
    s.rod(lamp, gold, [0, -.06, .325], [0, .23, .325], .043, 'brass');
    s.oval(lamp, '#ffedb4', [0, -.118, .325], [.19, .216, .19], 'bulb');
    for (const dy of [-.337, .076]) s.rod(lamp, gold, [0, dy, .325], [0, dy + .05, .325], .106, 'brass');
  }
  s.box(g, pine, [0, h + .093, 0], [3.41, .174, .28]);
  s.box(g, gold, [0, 3.91, .083], [3.69, .833, .24], 'brass', .109);
  s.box(g, ivory, [0, 3.91, .159], [3.53, .73, .143], 'plaster', .069);
  for (const y of [3.49, 4.33]) s.box(g, pine, [0, y, .084], [3.8, .077, .234]);
}

function finial(s, z) {
  s.rod(s.root, gold, [0, ridge, z], [0, ridge + .64, z], .036, 'brass');
  s.oval(s.root, gold, [0, ridge + .25, z], [.108, .11, .108], 'brass', 12);
  const star = new THREE.Shape();
  for (let i = 0; i < 16; i++) {
    const r = i % 2 ? .076 : i % 4 ? .198 : .31;
    const t = i * Math.PI / 8;
    star[i ? 'lineTo' : 'moveTo'](r * Math.cos(t), r * Math.sin(t));
  }
  star.closePath();
  const g = s.group([0, ridge + .684, z]);
  for (const a of [0, Math.PI / 2]) {
    const face = s.group([0, 0, 0], a, g);
    s.relief(face, '#ffdc80', [0, 0, -.016], star, .032, 'bulb');
  }
}

function roof(s) {
  for (const side of [-1, 1]) {
    const g = s.group([0, ridge, 0]);
    g.rotation.z = -side * Math.atan(pitch);
    const length = X * Math.hypot(1, pitch);
    const pane = s.mesh(new THREE.PlaneGeometry(length, Z * 2), glass, [side * length / 2, 0, 0], 'glass', g);
    pane.rotation.x = -Math.PI / 2;
    for (let i = 1; i < 4; i++) {
      s.box(g, pine, [side * length * i / 4, 0, 0], [.052, .066, Z * 2]);
    }
    for (let i = 0; i < SIDE_BAYS.length; i++) {
      const z = SIDE_BAYS[i];
      s.box(g, iron, [side * length / 2, 0, z], [length + .13, .16, .124]);
      s.box(g, gold, [side * length / 2, .084, z], [length + .12, .016, .052], 'brass');
      if (i) s.box(g, pine, [side * length / 2, 0, (z + SIDE_BAYS[i - 1]) / 2], [length, .072, .064]);
    }
  }
  s.box(s.root, pine, [0, ridge + .043, 0], [.24, .17, 2 * Z + .18]);
  s.rod(s.root, gold, [0, ridge + .151, -Z], [0, ridge + .151, Z], .049, 'brass');
  for (let i = -10; i <= 10; i++) {
    const z = i * .83;
    const g = s.group([0, ridge + .17, z], Math.PI / 2);
    for (const side of [-1, 1]) {
      curve(s, g, gold, [[0, 0], [.117 * side, .151], [.198 * side, .167], [.218 * side, .094], [.16 * side, .08]], .017, 'brass', 6);
    }
    s.oval(g, gold, [0, .14, 0], [.042, .184, .042], 'brass', 8);
  }
}

function timberRib(s, z) {
  const g = s.group([0, 0, z]);
  const r = X - .1;
  const spring = 3.35;
  const outline = new THREE.Shape();
  outline.moveTo(-r, spring);
  outline.bezierCurveTo(-r, 5.34, -1.22, 5.88, 0, 6.87);
  outline.bezierCurveTo(1.22, 5.88, r, 5.34, r, spring);
  outline.lineTo(r - .15, spring);
  outline.bezierCurveTo(r - .15, 5.01, 1.22, 5.54, 0, 6.61);
  outline.bezierCurveTo(-1.22, 5.54, -r + .15, 5.01, -r + .15, spring);
  outline.closePath();
  s.relief(g, '#94502c', [0, 0, -.09], outline, .18, 'wood', 24);
  // A narrow gilt bead follows both exposed faces of the curved beam.
  for (const face of [-1, 1]) {
    const edging = new THREE.Shape();
    edging.moveTo(-r + .104, spring);
    edging.bezierCurveTo(-r + .104, 5.111, -1.22, 5.644, 0, 6.69);
    edging.bezierCurveTo(1.22, 5.644, r - .104, 5.111, r - .104, spring);
    edging.lineTo(r - .125, spring);
    edging.bezierCurveTo(r - .125, 5.065, 1.22, 5.597, 0, 6.653);
    edging.bezierCurveTo(-1.22, 5.597, -r + .125, 5.065, -r + .125, spring);
    edging.closePath();
    const bead = s.mesh(new THREE.ShapeGeometry(edging, 18), gold, [0, 0, face * .092], 'brass', g);
    if (face < 0) bead.rotation.y = Math.PI;
  }
  for (const side of [-1, 1]) {
    s.box(g, gold, [side * (r - .052), spring, 0], [.24, .102, .207], 'brass');
    s.box(g, walnut, [side * (r - .052), spring - .116, 0], [.211, .132, .196], 'wood');
  }
  s.rod(g, gold, [0, 6.6, 0], [0, 7.1, 0], .045, 'brass');
  for (const side of [-1, 1]) {
    const x = side * 2.88;
    s.rod(g, gold, [x, 5.52, 0], [x, 4.96, 0], .023, 'brass');
    s.rod(g, walnut, [x, 4.89, 0], [x, 5, 0], .081, 'wood');
    s.oval(g, '#ffe8ab', [x, 4.795, 0], [.116, .13, .116], 'bulb', 12);
  }
}

export function glasshouse(s) {
  for (const side of [-1, 1]) {
    const long = s.group([side * X, 0, 0], side * Math.PI / 2);
    facade(s, long, SIDE_BAYS);
    const end = s.group([0, 0, side * Z], side === 1 ? 0 : Math.PI);
    facade(s, end, [-X, -1.62, 1.62, X], side === 1);
    for (const dir of [-1, 1]) {
      column(s, end, dir * X);
      s.rod(end, gold, [dir * X, eaves, 0], [dir * X, eaves + .2, 0], .107, 'brass', 8);
      s.oval(end, '#ffdc87', [dir * X, eaves + .242, 0], [.083, .142, .083], 'bulb', 8);
    }
    if (side === 1) entrance(s, end);
  }
}

export function galleryRoof(s) {
  for (const side of [-1, 1]) {
    const end = s.group([0, 0, side * Z], side === 1 ? 0 : Math.PI);
    const triangle = new THREE.Shape();
    triangle.moveTo(-X, eaves); triangle.lineTo(X, eaves);
    triangle.lineTo(0, ridge); triangle.closePath();
    s.mesh(new THREE.ShapeGeometry(triangle), glass, [0, 0, 0], 'glass', end);
    sunWindow(s, end);
    finial(s, side * Z);
  }
  for (const z of SIDE_BAYS.slice(1, -1)) timberRib(s, z);
  roof(s);
}
