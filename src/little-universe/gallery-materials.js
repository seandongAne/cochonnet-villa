// The room owns its batches and grain map. No canvas or asset loading is needed.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { batchMiniature } from './miniature.js';

export const ivory = '#fff3dc', plaster = '#f5e7d1', limestone = '#ddc7a7';
export const walnut = '#74432b', oak = '#bc8050', gold = '#dbac61';
export const pine = '#325a56', sage = '#74938a', glass = '#a3d6e1';

const finishes = {
  plaster: { roughness: .94 },
  painted: { roughness: .61 },
  wood: { roughness: .49 },
  brass: { metalness: .42, roughness: .33 },
  glaze: { roughness: .24 },
  foliage: { side: THREE.DoubleSide, roughness: .86 },
  sky: { unlit: true },
  bulb: { unlit: true },
  contact: { unlit: true, transparent: true, depthWrite: false },
};

// Batch by finish, with the pigments and soft local occlusion stored per vertex.
export function galleryStudio() {
  const root = new THREE.Group(), materials = new Map();
  function mesh(geometry, color, position, finish = 'painted', parent = root) {
    const { unlit, ...props } = finishes[finish];
    if (!materials.has(finish)) {
      const Type = unlit ? THREE.MeshBasicMaterial : THREE.MeshStandardMaterial;
      const material = new Type({ name: finish, vertexColors: true, ...props });
      if (unlit) material.toneMapped = false;
      materials.set(finish, material);
    }
    const rgb = new THREE.Color(color);
    const { count } = geometry.attributes.position;
    const colors = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    for (let i = 0; i < count; i++) colors.setXYZ(i, rgb.r, rgb.g, rgb.b);
    geometry.setAttribute('color', colors);
    const object = new THREE.Mesh(geometry, materials.get(finish));
    object.position.set(...position);
    parent.add(object);
    return object;
  }
  function group(position, yaw = 0, parent = root) {
    const g = new THREE.Group();
    g.position.set(...position); g.rotation.y = yaw;
    parent.add(g);
    return g;
  }
  function box(g, color, p, size, finish, bevel = 0) {
    const shape = bevel ? new RoundedBoxGeometry(...size, 1, bevel) : new THREE.BoxGeometry(...size);
    return mesh(shape, color, p, finish, g);
  }
  function oval(g, color, p, radii, finish, segments = 20) {
    const object = mesh(new THREE.SphereGeometry(1, segments, Math.ceil(segments * .65)), color, p, finish, g);
    object.scale.set(...radii);
    return object;
  }
  function rod(g, color, a, b, radius, finish, sides = 12) {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b);
    const vector = to.clone().sub(from);
    const geo = new THREE.CylinderGeometry(radius, radius, vector.length(), sides);
    const piece = mesh(geo, color, from.lerp(to, .5).toArray(), finish, g);
    piece.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vector.normalize());
    return piece;
  }
  function turn(g, color, p, profile, finish, segments = 36) {
    const points = profile.map(([r, y]) => new THREE.Vector2(r, y));
    return mesh(new THREE.LatheGeometry(points, segments), color, p, finish, g);
  }
  function relief(g, color, p, path, depth, finish, segments = 28) {
    const geo = new THREE.ExtrudeGeometry(path, { depth, curveSegments: segments, bevelEnabled: false });
    return mesh(geo, color, p, finish, g);
  }
  // Soft falloff baked into a narrow border. The centre is covered by the
  // attached object. All borders share one draw, with no per-frame passes.
  function shade(g, p, width, height, radius, strength = .32, wallWidth = Infinity) {
    const geo = new THREE.PlaneGeometry(width, height, 5, 5);
    const { position } = geo.attributes;
    const colors = new THREE.BufferAttribute(new Float32Array(position.count * 4), 4);
    const bands = [radius, radius * .35, 0, 0, radius * .35, radius];
    for (let i = 0; i < position.count; i++) {
      const x = bands[i % 6], y = bands[Math.floor(i / 6)];
      const d = Math.min(1, Math.hypot(x, y) / radius);
      const px = Math.sign(position.getX(i)) * (width / 2 + x);
      position.setXY(i, THREE.MathUtils.clamp(px + p[0], -wallWidth / 2, wallWidth / 2) - p[0],
        Math.sign(position.getY(i)) * (height / 2 + y));
      colors.setXYZW(i, .047, .023, .009, strength * (1 - d) ** 2);
    }
    const piece = mesh(geo, '#ffffff', p, 'contact', g);
    geo.setAttribute('color', colors);
    return piece;
  }
  function finish() {
    const batches = batchMiniature(root);
    for (const part of batches.children) {
      part.name = 'gallery-' + part.material.name;
      if (part.material.isMeshBasicMaterial) part.castShadow = part.receiveShadow = false;
      if (part.material.name === 'wood' || part.material.name === 'plaster') {
        addSurfaceGrain(part.geometry, part.material);
      }
    }
    batches.name = 'gallery-interior';
    return batches;
  }
  return { root, group, mesh, box, oval, rod, turn, relief, shade, finish };
}

// Batching discards per-part UVs. Project the finished room at metre scale so
// a large wall and a small reveal have the same plaster grain at arm's length.
function addSurfaceGrain(geometry, material) {
  const wood = material.name === 'wood';
  const { position, normal } = geometry.attributes;
  const uv = new THREE.BufferAttribute(new Float32Array(position.count * 2), 2);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const nx = Math.abs(normal.getX(i)), ny = Math.abs(normal.getY(i)), nz = Math.abs(normal.getZ(i));
    const u = nx > nz ? z : x;
    const v = ny > Math.max(nx, nz) ? (nx > nz ? x : z) : y;
    uv.setXY(i, u / (wood ? 1.8 : .84), v / (wood ? .42 : .84));
  }
  geometry.setAttribute('uv', uv);
  const size = 256, pixels = new Uint8Array(size * size * 4);
  let seed = 391;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    seed = seed * 16807 % 2147483647;
    const u = 2 * Math.PI * i / size, v = 2 * Math.PI * j / size;
    const vein = Math.sin(29 * v + 1.8 * Math.sin(u + v) + Math.cos(u * 3));
    const pigment = 249 - 17 * seed / 2147483647 + (wood ? 6 * vein : 3 * Math.cos(4 * u + Math.sin(v * 7)));
    const k = (j * size + i) * 4;
    pixels[k] = pixels[k + 1] = pixels[k + 2] = pigment;
    pixels[k + 3] = 255;
  }
  ownMap(material, repeatingMap(pixels, size));
}

function ownMap(material, map) {
  material.map = map;
  material.addEventListener('dispose', () => map.dispose());
}

function repeatingMap(pixels, size) {
  const map = new THREE.DataTexture(pixels, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

// Six-to-one staves. The diagonals repeat exactly at the tile edges; the long
// grain follows each individual stave, including the perpendicular return.
function parquetMap() {
  const size = 768, pixels = new Uint8Array(size * size * 4);
  let seed = 1981;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const variations = Array.from({ length: 24 }, () => random());
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = (i + .5) * 12 / size, y = (j + .5) * 12 / size;
    const a = Math.floor(x), b = Math.floor(y), k = (a + b) % 12;
    const u = k % 6 + (k < 6 ? x - a : y - b), v = k < 6 ? y - b : x - a;
    const hue = variations[k < 6 ? b : a + 12];
    const vein = v * 52 + 14 * hue + 1.7 * Math.sin(u * 1.8 + hue * 7 + v) + .5 * Math.sin(10 * v + u);
    const grain = 4 * Math.sin(vein) + 2.8 * Math.sin(vein * 2.7) + 8 * (random() - .5);
    const edge = Math.min(v, 1 - v, u, 6 - u);
    const tone = (hue - .5) * 32 + grain + (k < 6 ? 4 : -4) - (edge < .013 ? 40 : edge < .026 ? 6 : 0);
    const offset = (j * size + i) * 4;
    pixels[offset] = 192 + tone;
    pixels[offset + 1] = 143 + tone;
    pixels[offset + 2] = 97 + tone * .9;
    pixels[offset + 3] = 255;
  }
  const map = repeatingMap(pixels, size);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function parquetFloor(obstacles) {
  // A single continuous walking surface. The corner falloff and the contact
  // shadows under furniture stay soft even at grazing sun angles.
  const geometry = new THREE.PlaneGeometry(10, 12, 100, 120).rotateX(-Math.PI / 2);
  const { position, uv } = geometry.attributes;
  const colors = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i);
    uv.setXY(i, (x + z) / 2.8, (x - z) / 2.8);
    let d = Math.min(5 - Math.abs(x), 6 - Math.abs(z));
    for (const [x0, x1, z0, z1] of obstacles) {
      d = Math.min(d, Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)));
    }
    const light = 1 - .54 * Math.exp(-6 * d) - .16 * Math.exp(-1.4 * d);
    colors.setXYZ(i, light, light, light);
  }
  geometry.setAttribute('color', colors);
  const material = new THREE.MeshStandardMaterial({ roughness: .56, vertexColors: true });
  ownMap(material, parquetMap());
  const floor = new THREE.Mesh(geometry, material);
  floor.name = 'gallery-parquet'; floor.receiveShadow = true;
  return floor;
}
