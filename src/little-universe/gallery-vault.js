// All arches use the same spring line for the opening, reveal and fanlight.
import * as THREE from 'three';
import { ivory, plaster, limestone, pine, sage, walnut, oak, gold, glass } from './gallery-materials.js';

function arch(r, base, spring, x = 0, path = new THREE.Shape()) {
  path.moveTo(x - r, base); path.lineTo(x + r, base);
  path.absarc(x, spring, r, 0, Math.PI, false);
  path.lineTo(x - r, base); path.closePath();
  return path;
}

function surround(s, g, radius, base, spring, width, depth, color, front = 0) {
  const shape = new THREE.Shape();
  shape.absarc(0, spring, radius + width, 0, Math.PI, false);
  shape.lineTo(-radius - width, base); shape.lineTo(-radius, base);
  shape.absarc(0, spring, radius, Math.PI, 0, true);
  shape.lineTo(radius, base); shape.lineTo(radius + width, base); shape.closePath();
  s.relief(g, color, [0, 0, front], shape, depth, color === gold ? 'brass' : 'painted');
}

function fanlight(s, g, r, spring, depth) {
  for (let n = 1; n < 6; n++) {
    const a = n * Math.PI / 6;
    const point = dist => [Math.cos(a) * dist, spring + Math.sin(a) * dist, depth];
    s.rod(g, ivory, point(r * .3), point(r), .016, 'painted');
  }
  const arc = new THREE.TorusGeometry(r * .3, .021, 8, 36, Math.PI);
  s.mesh(arc, ivory, [0, spring, depth], 'painted', g);
  s.box(g, ivory, [0, spring, depth], [2 * r, .057, .062]);
}

// A backlit garden in leaded glass, set into the depth of the wall. The leaves,
// hills and sky all sit *behind* the mullions, even when viewed edge-on.
function gardenGlass(s, g, r, spring) {
  const base = .95;
  const sky = new THREE.ShapeGeometry(arch(r, base, spring), 32);
  const pane = s.mesh(sky, glass, [0, 0, -.146], 'sky', g);
  const { position, color } = pane.geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const mix = (position.getY(i) - base) / (spring + r - base);
    const c = new THREE.Color('#fff5c9').lerp(new THREE.Color('#9fd7f6'), mix);
    color.setXYZ(i, c.r, c.g, c.b);
  }
  for (const [index, tone] of ['#b3c8ba', '#92b3a2', '#628e7e'].entries()) {
    const hill = new THREE.Shape();
    hill.moveTo(-r, base);
    for (let i = 0; i <= 28; i++) {
      const x = r * (i / 14 - 1);
      hill.lineTo(x, 1.91 - index * .26 + .105 * Math.sin(x * 3.8 + index * 2.1) + .036 * Math.cos(10 * x + index));
    }
    hill.lineTo(r, base); hill.closePath();
    s.mesh(new THREE.ShapeGeometry(hill), tone, [0, 0, -.135 + index * .013], 'sky', g);
  }
  for (let i = 0; i < 8; i++) {
    const x = -.68 + i * .19, h = .44 + .33 * Math.sin(i * 6.92);
    const tree = new THREE.Shape();
    tree.moveTo(x, 1.35 + h);
    for (const dir of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const t = dir < 0 ? j : 2 - j;
        tree.lineTo(x + dir * (.042 + t * .02), 1.27 + h * (.69 - t * .34));
      }
    }
    tree.closePath();
    s.mesh(new THREE.ShapeGeometry(tree), i % 2 ? '#577d72' : '#769885', [0, 0, -.092], 'sky', g);
  }
}

export function galleryWindows(s, g, centers) {
  const r = .8, spring = 2.98;
  const wall = new THREE.Shape();
  wall.moveTo(-6, 0); wall.lineTo(6, 0); wall.lineTo(6, 4.3); wall.lineTo(-6, 4.3); wall.closePath();
  for (const cx of centers) {
    wall.holes.push(arch(r, .95, spring, cx, new THREE.Path()));
    const w = s.group([cx, 0, 0], 0, g);
    gardenGlass(s, w, r, spring);
    surround(s, w, r, .95, spring, .127, .06, limestone);
    surround(s, w, r + .072, .95, spring, .034, .037, ivory, .06);
    surround(s, w, r - .051, .95, spring, .051, .093, pine, -.062);
    fanlight(s, w, r - .051, spring, -.012);
    for (const x of [-.25, .25]) s.box(w, ivory, [x, 1.95, -.016], [.029, 2, .044]);
    for (const y of [1.62, 2.3]) s.box(w, ivory, [0, y, .012], [1.5, .03, .024]);
    s.box(w, oak, [0, .926, .05], [1.98, .076, .29], 'wood', .014);
    s.box(w, walnut, [0, .86, .046], [1.78, .056, .092], 'wood');
  }
  s.relief(g, plaster, [0, 0, -.16], wall, .16, 'plaster');
}

function oculus(s, g, wall) {
  const y = 4.57, radius = .72;
  const hole = new THREE.Path();
  hole.absarc(0, y, radius, 0, Math.PI * 2);
  wall.holes.push(hole);
  const ring = (r, cross, z, tone, finish) => s.mesh(new THREE.TorusGeometry(r, cross, 10, 80), tone, [0, y, z], finish, g);
  ring(.819, .079, .001, limestone, 'plaster');
  ring(.749, .051, .036, ivory, 'plaster');
  ring(.71, .019, .064, gold, 'brass');
  ring(.55, .014, .01, gold, 'brass');
  const disc = (r, z, color) => s.mesh(new THREE.CircleGeometry(r, 80), color, [0, y, z], 'sky', g);
  disc(radius, -.1, glass);
  disc(.55, -.08, '#fff3c9');
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8;
    const spoke = r => [r * Math.cos(a), y + r * Math.sin(a), .01];
    s.rod(g, ivory, spoke(.55), spoke(.71), .014);
    const star = new THREE.Shape();
    const ray = i % 2 ? .32 : .522;
    star.moveTo(0, ray); star.lineTo(-.046, .145); star.lineTo(.046, .145); star.closePath();
    s.mesh(new THREE.ShapeGeometry(star), i % 2 ? oak : gold, [0, y, -.02], 'brass', g).rotation.z = a;
  }
  disc(.153, 0, '#ffce64');
  ring(.157, .016, .006, gold, 'brass');
}

export function galleryEntrance(s, g, wall, entrance) {
  oculus(s, g, wall);
  if (!entrance) return;
  const spring = 2.15;
  s.relief(g, pine, [0, 0, .002], arch(.95, 0, spring), .036, 'painted');
  surround(s, g, .95, 0, spring, .18, .097, limestone);
  surround(s, g, 1.07, 0, spring, .038, .032, ivory, .097);
  surround(s, g, .95, 0, spring, .026, .02, gold, .097);
  const fan = new THREE.Shape();
  fan.absarc(0, spring, .895, 0, Math.PI); fan.closePath();
  s.mesh(new THREE.ShapeGeometry(fan, 32), '#ffe7b9', [0, 0, .045], 'sky', g);
  fanlight(s, g, .895, spring, .073);
  for (const side of [-1, 1]) {
    const x = side * .476;
    s.box(g, '#52766d', [x, 1.05, .052], [.936, 2.1, .028]);
    for (const [y, h] of [[.46, .57], [1.42, 1.07]]) {
      s.box(g, pine, [x, y, .073], [.747, h + .08, .014]);
      s.box(g, sage, [x, y, .086], [.711, h + .046, .012]);
      s.box(g, '#496e65', [x, y, .098], [.663, h, .012]);
    }
    s.box(g, walnut, [side * .058, 1.1, .079], [.072, .4, .026], 'wood', .007);
    for (const y of [.96, 1.24]) s.rod(g, gold, [side * .058, y, .092], [side * .058, y, .147], .016, 'brass');
    s.rod(g, gold, [side * .058, .94, .147], [side * .058, 1.26, .147], .019, 'brass', 20);
    // Opal sconces on turned brass stems bookend the entrance.
    const lamp = s.group([side * 1.55, 2.22, 0], 0, g);
    s.shade(lamp, [0, -.12, .002], .147, .31, .095);
    s.box(lamp, walnut, [0, -.1, .034], [.18, .36, .068], 'wood', .025);
    s.rod(lamp, gold, [0, -.14, .067], [0, -.14, .266], .02, 'brass');
    s.turn(lamp, gold, [0, -.18, .266], [[0, 0], [.045, 0], [.026, .072], [.09, .103], [.09, .14], [0, .14]], 'brass');
    s.oval(lamp, '#fff0c6', [0, .067, .266], [.14, .14, .14], 'bulb', 28);
  }
}

const ridge = x => 6.6 - Math.abs(x) * .46;
export function galleryRoof(s, arches) {
  // Cut the rafters and glazing to the same pitch, with vertical mitres at
  // the ridge and eaves. No overhanging beam tips or gaps at either gable.
  function strip(x1, x2, z, span, drop, thickness, color, finish) {
    const path = new THREE.Shape();
    path.moveTo(x1, ridge(x1) - drop); path.lineTo(x2, ridge(x2) - drop);
    path.lineTo(x2, ridge(x2) - drop - thickness); path.lineTo(x1, ridge(x1) - drop - thickness);
    path.closePath();
    s.relief(s.root, color, [0, 0, z - span / 2], path, span, finish);
  }
  for (const side of [-1, 1]) {
    strip(0, side * 1.74, 0, 12, 0, .036, '#ceebfd', 'sky');
    strip(side * 1.74, side * 5, 0, 12, 0, .075, '#f4e1c4', 'plaster');
    for (const x of [.86, 1.74, 4.89]) {
      const w = x === .86 ? .042 : .14;
      strip((x - w / 2) * side, (x + w / 2) * side, 0, 12, .036, .13, x === .86 ? ivory : walnut, 'wood');
    }
    for (const z of [-5.87, ...arches, 0, 5.87]) {
      strip(.085 * side, 4.82 * side, z, .145, .075, .16, oak, 'wood');
    }
    for (let i = -5; i <= 5; i++) {
      if (i % 3) strip(.085 * side, 1.67 * side, i * 1.175, .047, .037, .055, ivory, 'painted');
    }
  }
  s.box(s.root, walnut, [0, 6.45, 0], [.17, .219, 12], 'wood');
  s.box(s.root, oak, [0, 6.325, 0], [.196, .031, 12], 'wood');
}

export function galleryPortals(s, arches, pier) {
  const spring = 3.22, rx = 4.61, ry = 2.12;
  for (const z of arches) {
    const g = s.group([0, 0, z]);
    // An open timber rib, rather than an opaque wall across the skylight.
    for (const [offset, width, depth, tone] of [[0, .065, .275, walnut], [.065, .14, .21, oak], [.205, .048, .25, walnut], [.095, .026, .227, gold]]) {
      const rib = new THREE.Shape();
      rib.absellipse(0, spring, rx + offset, ry + offset, 0, Math.PI, false);
      rib.absellipse(0, spring, rx + offset + width, ry + offset + width, Math.PI, 0, true);
      rib.closePath();
      s.relief(g, tone, [0, 0, -depth / 2], rib, depth, tone === gold ? 'brass' : 'wood', 56);
    }
    for (const side of [-1, 1]) {
      const column = (y, h, width, depth, color) => s.box(g, color, [side * (5 - width / 2), y + h / 2, 0], [width, h, depth], 'plaster');
      column(0, .18, pier.width, pier.depth, limestone);
      column(.18, .5, .423, .378, ivory);
      column(.68, .05, .454, .398, limestone);
      column(.73, 2.30, .375, .31, '#edddc0');
      column(3.03, .07, .409, .341, limestone);
      column(3.1, .12, pier.width, pier.depth, ivory);
      for (const dz of [-.101, 0, .101]) {
        s.rod(g, ivory, [side * 4.626, .73, dz], [side * 4.626, 3.03, dz], .023, 'plaster');
      }
      column(spring, .86, .128, .195, oak);
    }
    s.rod(g, gold, [0, spring + ry + .24, 0], [0, 6.31, 0], .027, 'brass');
  }
}
