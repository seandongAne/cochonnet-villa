import * as THREE from 'three';
import { ivory, pine, gold, walnut, oak } from './gallery-materials.js';

// Ribbons with a raised centre vein, a continuous curved stem and a pointed tip.
function leaf(s, g, height, reach, turn, span, shade) {
  const positions = [], index = [], colors = [];
  const leaf = s.group([0, 0, 0], turn, g);
  const point = t => [reach * t ** 1.25, height * t + reach * .86 * Math.sin(t * Math.PI), 0];
  const start = .39;
  let prev = point(0);
  for (let i = 1; i <= 3; i++) {
    const next = point(start * i / 3);
    s.rod(leaf, '#537247', prev, next, .007, 'foliage', 5);
    prev = next;
  }
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const [x, y] = point(start + t * (1 - start));
    const w = span * Math.sin(Math.PI * t) ** .8;
    for (let j = 0; j < 3; j++) {
      positions.push(x, y - Math.abs(j - 1) * w * .42, w * (j - 1));
      colors.push((j === 1 ? 1.25 : .75) * (.6 + .5 * t));
      const k = i * 3 + j;
      if (i && j) index.push(k - 4, k - 3, k, k, k - 1, k - 4);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(index);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  s.mesh(geo, shade, [0, 0, 0], 'foliage', leaf);
  const rgb = geo.attributes.color;
  colors.forEach((v, i) => rgb.setXYZ(i, rgb.getX(i) * v, rgb.getY(i) * v, rgb.getZ(i) * v));
}

function planter(s, { x, z }) {
  const g = s.group([x, 0, z]);
  s.turn(g, '#c77d5b', [0, 0, 0], [[0, 0], [.20, 0], [.21, .04], [.19, .065], [.235, .125],
    [.282, .31], [.28, .48], [.254, .53], [.27, .55], [.27, .59], [.235, .59], [.231, .53]], 'glaze', 48);
  s.turn(g, '#f2c199', [0, 0, 0], [[.282, .35], [.285, .354], [.285, .375], [.282, .38]], 'glaze', 48);
  s.rod(g, '#43392e', [0, .51, 0], [0, .55, 0], .235, 'plaster', 36);
  const stems = s.group([0, .54, 0], 0, g);
  for (let i = 0; i < 24; i++) {
    const t = i / 24;
    leaf(s, stems, .15 + .96 * t, .485 - .35 * t, 2.4 * i, .105 - .04 * t, ['#41634b', '#789348', '#528066'][i % 3]);
  }
}

function bench(s, { x, z, width, depth }) {
  const g = s.group([x, 0, z]);
  for (const dx of [-.94, .94]) for (const dz of [-.26, .26]) {
    s.turn(g, walnut, [dx, 0, dz], [[.038, .037], [.046, .12], [.054, .14], [.045, .157], [.054, .23], [.066, .33]], 'wood', 16);
    s.rod(g, gold, [dx, 0, dz], [dx, .046, dz], .04, 'brass');
  }
  s.box(g, walnut, [0, .37, 0], [width, .11, depth], 'wood', .03);
  // Recessed brass inlay on each rail, terminating before the rounded ends.
  for (const side of [-1, 1]) {
    s.box(g, gold, [0, .38, side * depth / 2], [width - .07, .011, .005], 'brass');
    s.box(g, gold, [side * width / 2, .38, 0], [.005, .011, depth - .07], 'brass');
  }
  for (const dx of [-.91, .91]) {
    s.rod(g, walnut, [dx, .4, .305], [dx, .94, .305], .035, 'wood');
  }
  s.box(g, oak, [0, .857, .307], [2.05, .297, .114], 'wood', .045);
  s.box(g, '#638579', [0, .85, .213], [1.96, .256, .13], 'plaster', .058);
  s.box(g, pine, [0, .513, -.077], [2.151, .179, .625], 'plaster', .072);
  const seam = new THREE.Shape();
  const hx = 1.075, hz = .313, radius = .07;
  for (let i = 0; i < 4; i++) {
    const angle = i * Math.PI / 2;
    const x = (i === 0 || i === 3 ? 1 : -1) * (hx - radius);
    const z = (i < 2 ? 1 : -1) * (hz - radius);
    seam.absarc(x, z, radius, angle, angle + Math.PI / 2);
  }
  const path = new THREE.CurvePath();
  for (const curve of seam.curves) {
    const points = curve.getPoints(curve.isEllipseCurve ? 8 : 1);
    for (let j = 1; j < points.length; j++) {
      const at = n => new THREE.Vector3(points[n].x, .52, points[n].y - .077);
      path.add(new THREE.LineCurve3(at(j - 1), at(j)));
    }
  }
  s.mesh(new THREE.TubeGeometry(path, 160, .005, 6, true), '#e2c590', [0, 0, 0], 'plaster', g);
  for (const side of [-1, 1]) {
    const pillow = s.group([.759 * side, .788, .029], side * -.09, g);
    pillow.rotation.x = .24;
    s.box(pillow, side < 0 ? '#c7795f' : '#daa255', [0, 0, 0], [.415, .389, .195], 'plaster', .093);
    s.oval(pillow, ivory, [0, 0, -.096], [.027, .027, .008], 'plaster', 12);
  }
}

function pig(s, g) {
  const ivoryPink = '#ffded0', glaze = 'glaze';
  s.oval(g, pine, [0, .199, 0], [.216, .21, .179], glaze, 32);
  const collar = new THREE.TorusGeometry(.188, .028, 12, 48);
  s.mesh(collar, '#517e74', [0, .305, 0], glaze, g).rotation.x = Math.PI / 2;
  s.oval(g, gold, [0, .25, .178], [.029, .029, .01], 'brass');
  for (const side of [-1, 1]) {
    s.oval(g, ivoryPink, [side * .138, .083, .111], [.089, .083, .092], glaze);
    s.oval(g, '#517e74', [side * .179, .219, .105], [.07, .088, .063], glaze).rotation.z = side * -.53;
    s.oval(g, ivoryPink, [side * .192, .196, .141], [.049, .046, .05], glaze);
    s.oval(g, ivoryPink, [side * .192, .642, -.01], [.085, .127, .048], glaze, 24).rotation.z = -side * .65;
    s.oval(g, '#dc917b', [side * .202, .653, .019], [.057, .09, .028], glaze).rotation.z = -side * .65;
    s.oval(g, '#402f2d', [side * .103, .479, .197], [.019, .023, .013], glaze);
  }
  s.oval(g, ivoryPink, [0, .46, 0], [.267, .225, .214], glaze, 40);
  for (const i of [-1, 0, 1]) {
    s.oval(g, '#f7b5a1', [i * .046, .678 - Math.abs(i) * .012, .04], [.042, .066, .046], glaze).rotation.z = -.51 + i * .15;
  }
  s.oval(g, '#f69c90', [0, .408, .206], [.105, .068, .046], glaze, 28);
  for (const side of [-1, 1]) s.oval(g, '#914e44', [.038 * side, .412, .249], [.01, .019, .006], glaze, 12);
  s.mesh(new THREE.TorusGeometry(.044, .008, 8, 24), gold, [-.249, .6, .021], 'brass', g);
}

function swan(s, g) {
  const glaze = 'glaze';
  s.oval(g, ivory, [0, .142, -.018], [.161, .145, .274], glaze, 32);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const wing = s.oval(g, i % 2 ? '#f9e7c6' : ivory, [side * (.132 - i * .008), .15 + .032 * i, -.071 - i * .019], [.049, .065, .227 - i * .014], glaze);
      wing.rotation.x = .2 + i * .095;
    }
  }
  const curve = new THREE.CatmullRomCurve3([[0, .18, .14], [0, .295, .195], [0, .47, .079],
    [0, .591, .039], [.028, .69, .117], [.058, .705, .204]].map(p => new THREE.Vector3(...p)));
  s.mesh(new THREE.TubeGeometry(curve, 36, .056, 20), ivory, [0, 0, 0], glaze, g);
  const head = s.group([.055, .697, .192], .56, g);
  s.oval(head, ivory, [0, 0, 0], [.081, .076, .096], glaze, 28);
  s.oval(head, '#372f30', [0, -.011, .076], [.055, .041, .034], glaze);
  s.oval(head, '#e69236', [0, -.041, .126], [.042, .028, .07], glaze).rotation.x = .45;
  for (const side of [-1, 1]) s.oval(head, '#302c2b', [side * .06, .008, .059], [.01, .011, .01], glaze, 12);
}

export function furnishGallery(s, seat, plinths, planters) {
  bench(s, seat);
  for (const p of planters) planter(s, p);
  plinths.forEach(({ x, z, width }, i) => {
    const g = s.group([x, 0, z]);
    const h = i ? .947 : 1.09;
    s.box(g, walnut, [0, .045, 0], [width, .09, width], 'wood', .012);
    s.box(g, '#e7d8bf', [0, .09 + h / 2, 0], [width - .073, h, width - .073], 'plaster', .018);
    s.box(g, gold, [0, h + .103, 0], [width - .04, .026, width - .04], 'brass', .004);
    s.box(g, ivory, [0, h + .151, 0], [width, .07, width], 'plaster', .011);
    s.rod(g, oak, [0, h + .186, 0], [0, h + .22, 0], .325, 'wood', 48);
    s.shade(g, [0, h + .221, 0], .21, .23, .164, .42).rotation.x = -Math.PI / 2;
    const art = s.group([0, h + .22, 0], i ? 3.67 : 1.97, g);
    if (i) swan(s, art);
    else pig(s, art);
  });
}
