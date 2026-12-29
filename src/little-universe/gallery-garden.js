// The flower banks, steps and small curved lawn stay with the building
// through the camera change, so the same plants are visible from both sides.
import * as THREE from 'three';
import { galleryStudio, gold, ivory } from './gallery-materials.js';
import { HALL } from './gallery-plan.js';

// Tiny florets share a single mesh rather than allocating a sphere per petal.
function florets(s) {
  const points = [], colors = [];
  function blossom(x, y, z, radius, tone, yaw) {
    const c = new THREE.Color(tone);
    for (let j = 0; j < 5; j++) {
      const a = j * 2 * Math.PI / 5 + yaw;
      for (const [delta, scale, height, light] of [[0, 0, 0, .45], [.51, 1, .34, 1], [-.51, 1, .62, 1.24]]) {
        points.push(x + Math.cos(a + delta) * scale * radius, y + radius * height, z + Math.sin(a + delta) * scale * radius);
        colors.push(c.r * light, c.g * light, c.b * light);
      }
    }
  }
  function finish() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geo.computeVertexNormals();
    s.mesh(geo, ivory, [0, 0, 0], 'foliage');
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  }
  return { blossom, finish };
}

function steps(s, flowers) {
  const g = s.group([0, 0, HALL.halfLength]);
  for (let i = 0; i < 3; i++) {
    const r = 2.29 + i * .42, y = -.052 - i * .205;
    for (const [width, h, offset, color] of [[r, .2, -.12, '#d1a888'], [r + .03, .046, 0, ivory]]) {
      const shape = new THREE.CylinderGeometry(width, width, h, 48, 1, false, -Math.PI / 2, Math.PI);
      s.mesh(shape, color, [0, y + offset, 0], 'plaster', g);
    }
  }
  for (const side of [-1, 1]) {
    const pot = s.group([side * 2.81, -.029, .73], 0, g);
    s.rod(pot, '#dbc1a6', [0, -.55, 0], [0, 0, 0], .49, 'plaster', 32);
    const terracotta = '#c67150';
    s.turn(pot, terracotta, [0, 0, 0], [[0, 0], [.36, 0], [.36, .12], [.29, .16],
      [.28, .25], [.434, .51], [.477, .79], [.439, .9], [.49, .93], [.49, 1], [0, 1]], 'glaze', 32);
    s.rod(pot, gold, [0, .864, 0], [0, .891, 0], .461, 'brass', 32);
    s.oval(pot, '#427150', [0, 1.16, 0], [.585, .45, .571], 'foliage', 14);
    for (let k = 0; k < 18; k++) {
      const a = k * 2.4, d = Math.sqrt(k / 18);
      const x = .52 * d * Math.cos(a), z = .52 * d * Math.sin(a), y = 1.64 - .37 * d * d;
      const tone = ['#ed7788', '#f89b9d', ivory][k % 3];
      s.oval(pot, tone, [x, y, z], [.148, .126, .148], 'painted', 8);
      for (let j = 0; j < 12; j++) {
        const t = j * 2.4, r = .15 * Math.sqrt(j / 12);
        flowers.blossom(pot.position.x + x + r * Math.cos(t), y + .105 - r * r * 4.1,
          HALL.halfLength + pot.position.z + z + r * Math.sin(t), .055, j % 3 ? tone : '#ffdeba', a);
      }
    }
  }
}

const ground = (x, z) => -.537 - Math.max(0, Math.hypot(x, z) - 11) ** 2 * .14;
export function createGalleryGarden() {
  const s = galleryStudio();
  const { halfWidth: w, halfLength: l } = HALL;
  s.box(s.root, '#d4b899', [0, -.34, 0], [w * 2 + .35, .65, l * 2 + .35], 'plaster');
  s.box(s.root, ivory, [0, -.056, 0], [w * 2 + .435, .108, l * 2 + .435], 'plaster');
  const paving = new THREE.PlaneGeometry(1.94, 6.4, 8, 48).rotateX(-Math.PI / 2);
  const path = paving.attributes.position;
  for (let i = 0; i < path.count; i++) {
    const z = path.getZ(i) + 14.55, x = path.getX(i) + .046 * (z - 11.35) ** 2;
    path.setXYZ(i, x, ground(x, z) + .034, z);
  }
  paving.computeVertexNormals();
  const pathColors = s.mesh(paving, '#dab99d', [0, 0, 0], 'plaster').geometry.attributes.color;
  for (let i = 0; i < path.count; i++) {
    const t = (i % 9 === 0 || i % 9 === 8 || Math.floor(i / 9) % 4 === 0) ? .73 : 1;
    pathColors.setXYZ(i, pathColors.getX(i) * t, pathColors.getY(i) * t, pathColors.getZ(i) * t);
  }
  const flowers = florets(s);
  steps(s, flowers);
  const lawn = new THREE.RingGeometry(.01, 20.5, 88, 30).rotateX(-Math.PI / 2);
  const { position } = lawn.attributes;
  const turf = s.mesh(lawn, '#668850', [0, 0, 0], 'turf');
  const rgb = turf.geometry.attributes.color;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i);
    position.setY(i, ground(x, z));
    const d = Math.max(Math.abs(x) - w, Math.abs(z) - l);
    const shade = .53 + .12 * Math.sin(x * .93 + z) + .44 * Math.exp(-((d - 1.4) ** 2));
    const pools = Math.exp(-1.8 * (d - 1.08) ** 2) * (1 + Math.cos(z * 1.49 + x * .88)) ** 3;
    rgb.setXYZ(i, rgb.getX(i) * (shade + pools * .68), rgb.getY(i) * (shade + pools * .37), rgb.getZ(i) * (shade + pools * .19));
  }
  lawn.computeVertexNormals();
  let seed = 51;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (const side of [-1, 1]) {
    for (const [i, z] of [-12.42, -5.3, 5.3, 12.42].entries()) {
      const end = i === 0 || i === 3;
      const x = side * (end ? 5.23 : 11.61) * (side * z > 0 ? end ? 1.66 : 1.2 : 1);
      const tree = s.group([x, ground(x, z), z]);
      const h = 1.52 + rand() * .31;
      s.rod(tree, '#825537', [0, 0, 0], [0, h, 0], .093, 'wood', 9);
      for (const dir of [-1, 1]) s.rod(tree, '#805535', [0, h * .49, 0], [.55 * dir, h * .94, .19], .045, 'wood', 7);
      const hues = i % 3 === 1 ? ['#507765', '#779b74', '#96b088'] : ['#cd798f', '#efa3af', '#ffc2bc'];
      s.oval(tree, hues[0], [0, h, 0], [.92, 1.04, .89], 'foliage', 12);
      for (let k = 0; k < 38; k++) {
        const a = k * 2.4, t = k / 38, r = Math.sin(t * Math.PI);
        const tip = [r * .86 * Math.cos(a), h + t * 1.65 - .72, r * .78 * Math.sin(a)];
        const cluster = new THREE.IcosahedronGeometry(.342);
        cluster.setAttribute('normal', cluster.attributes.position.clone());
        cluster.normalizeNormals();
        s.mesh(cluster, hues[Math.floor(t * 3)], tip, 'foliage', tree);
        for (let j = 0; j < 3; j++) {
          const angle = a + j * 2.4;
          flowers.blossom(x + tip[0] + .23 * Math.cos(angle), tree.position.y + tip[1] + .214,
            z + tip[2] + .23 * Math.sin(angle), .099, hues[(j + 1) % 3], angle);
        }
      }
    }
    for (let i = 0; i < 37; i++) {
      const front = i >= 26;
      const x = side * (front ? 3.9 + rand() * 2.6 : w + .51 + rand() * .75);
      const z = front ? (9.4 + rand() * .65) * (i % 2 ? 1 : -1) : (i / 25 - .5) * 18;
      const y = ground(x, z);
      const plant = s.group([x, y, z]);
      const size = .32 + rand() * .38;
      s.oval(plant, i % 2 ? '#50704a' : '#65894e', [0, .05, 0], [size, size * .84, size], 'foliage', 6);
      if (i % 5 === 2) {
        s.oval(plant, '#ffdf86', [side * .25, size * .93, .17], [.084, .082, .084], 'bulb', 6);
      }
      for (let k = 0; k < 22; k++) {
        const a = k * 2.4, r = Math.sqrt(rand()) * size, h = .071 + size * .84 * Math.sqrt(1 - r * r / size ** 2);
        flowers.blossom(x + r * Math.cos(a), y + h, z + r * Math.sin(a), .046 + rand() * .05,
          [ivory, '#ff92a6', '#ffc89e', '#f1718d'][k % 4], a);
      }
    }
  }
  flowers.finish();
  const garden = s.finish();
  garden.name = 'gallery-garden';
  return garden;
}
