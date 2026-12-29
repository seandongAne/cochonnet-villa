// The room owns its batches and grain map. No canvas or asset loading is needed.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { HALL, GALLERY_SLOTS } from './gallery-plan.js';
import { batchMiniature } from './miniature.js';

export const ivory = '#fff3dc', plaster = '#f5e7d1';
export const walnut = '#74432b', oak = '#bc8050', gold = '#f8bd58';
export const pine = '#21514a', sage = '#577462', glass = '#aacfee';

const finishes = {
  plaster: { roughness: .94 },
  painted: { roughness: .48 },
  wood: { roughness: .49 },
  brass: { metalness: .27, roughness: .3 },
  turf: { roughness: .91 },
  glaze: { roughness: .24 },
  foliage: { side: THREE.DoubleSide, roughness: .86 },
  glass: { unlit: true, transparent: true, depthWrite: false, side: THREE.DoubleSide },
  bulb: { unlit: true },
  contact: { unlit: true, transparent: true, depthWrite: false },
};

// Batch by finish, with the pigments and soft local occlusion stored per vertex.
export function galleryStudio() {
  const root = new THREE.Group(), materials = new Map(), halos = [];
  function mesh(geometry, color, position, finish = 'painted', parent = root) {
    const { unlit, ...props } = finishes[finish];
    if (!materials.has(finish)) {
      const Type = unlit ? THREE.MeshBasicMaterial : THREE.MeshStandardMaterial;
      const material = new Type({ name: finish, vertexColors: true, ...props });
      if (unlit) material.toneMapped = false;
      if (finish === 'brass') {
        // Narrow, camera-dependent sky reflections on the turned brass.
        material.onBeforeCompile = shader => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
            vec3 reflected = reflect(-normalize(vViewPosition), normal);
            float glint = pow(abs(dot(reflected, normalize(vec3(.18, .69, .71)))), 16.);
            outgoingLight += vec3(1., .62, .21) * (.19 + glint * 1.7);
            #include <opaque_fragment>
          `);
        };
      }
      if (finish === 'glass') {
        material.forceSinglePass = true;
        // Faint grazing reflections keep normal sight lines through the panes clear.
        material.onBeforeCompile = shader => {
          shader.vertexShader = 'varying vec3 vGlint; varying vec3 vPane;\n' + shader.vertexShader.replace('#include <project_vertex>', `
            #include <project_vertex>
            vec3 ray = normalize(mvPosition.xyz);
            vec3 n = normalize(normalMatrix * normal);
            vec3 reflection = reflect(ray, n) * mat3(modelViewMatrix);
            vGlint = vec3(normalize(reflection).xy, abs(dot(n, ray)));
            vPane = position;
          `);
          shader.fragmentShader = 'varying vec3 vGlint; varying vec3 vPane;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
            #include <color_fragment>
            float high = smoothstep(3.1, 4.95, vPane.y);
            float grazing = pow(1. - min(vGlint.z, 1.), 3.);
            float ribbon = sin(vGlint.x*13. + vGlint.y*7. + dot(vPane, vec3(.61,.95,.54)));
            float sheen = smoothstep(.79,1.,ribbon) + .37*smoothstep(.94,1.,-ribbon);
            float rim = 1.-smoothstep(.0,.86, vPane.y);
            diffuseColor.rgb = mix(vec3(.21,.33,.65),vec3(.92,.68,.57),.48*sheen+.21*rim);
            diffuseColor.a = .042 + .28*grazing + .094*rim + .052*sheen + high*(.185+.108*sheen);
          `);
        };
      }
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
  function oval(g, color, p, radii, finish, segments = 16) {
    const object = mesh(new THREE.SphereGeometry(1, segments, Math.ceil(segments * .65)), color, p, finish, g);
    object.scale.set(...radii);
    if (finish === 'bulb') halos.push(object);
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
      if (part.material.name === 'wood' || part.material.name === 'plaster' || part.material.name === 'turf') {
        addSurfaceGrain(part.geometry, part.material);
      }
    }
    if (halos.length) batches.add(lampHalos(halos));
    batches.name = 'gallery-interior';
    return batches;
  }
  return { root, group, mesh, box, oval, rod, turn, relief, shade, finish };
}

// All bulb glows share one camera-facing batch. Depth testing still hides
// them behind the display wall, like the physical globes at their centres.
function lampHalos(globes) {
  const xyz = [], offsets = [];
  for (const bulb of globes) {
    const centre = bulb.getWorldPosition(new THREE.Vector3()).toArray();
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      xyz.push(...centre);
      offsets.push(u, v, bulb.scale.x * 5.5);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('offset', new THREE.Float32BufferAttribute(offsets, 3));
  const glow = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 offset;
      varying vec2 point;
      void main() {
        point = offset.xy;
        vec4 p = modelViewMatrix * vec4(position, 1.);
        float size = offset.z * length(modelViewMatrix[0].xyz);
        p.xy += point * size;
        p.z += size * .19;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec2 point;
      void main() {
        float d = dot(point,point);
        gl_FragColor = vec4(1.,.61,.21, .53*exp(-5.*d));
      }`,
  });
  const batch = new THREE.Mesh(geo, glow);
  batch.name = 'gallery-lamp-halos';
  batch.raycast = () => {};
  return batch;
}

// Batching discards per-part UVs. Project the finished room at metre scale so
// a large wall and a small reveal have the same plaster grain at arm's length.
function addSurfaceGrain(geometry, material) {
  const wood = material.name === 'wood', grass = material.name === 'turf';
  const { position, normal } = geometry.attributes;
  const uv = new THREE.BufferAttribute(new Float32Array(position.count * 2), 2);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const nx = Math.abs(normal.getX(i)), ny = Math.abs(normal.getY(i)), nz = Math.abs(normal.getZ(i));
    const u = !grass && nx > nz ? z : x;
    const v = grass ? z : ny > Math.max(nx, nz) ? (nx > nz ? x : z) : y;
    uv.setXY(i, u / (wood ? 1.8 : grass ? 3.5 : .84), v / (wood ? .42 : grass ? 3.5 : .84));
  }
  geometry.setAttribute('uv', uv);
  const size = 256, pixels = new Uint8Array(size * size * 4);
  let seed = 391;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    seed = seed * 16807 % 2147483647;
    const u = 2 * Math.PI * i / size, v = 2 * Math.PI * j / size;
    const vein = Math.sin(29 * v + 1.8 * Math.sin(u + v) + Math.cos(u * 3));
    const pigment = 249 - (grass ? 111 : 17) * seed / 2147483647 + (wood ? 6 * vein : 3 * Math.cos(4 * u + Math.sin(v * 7)));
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
    pixels[offset] = 158 + tone;
    pixels[offset + 1] = 103 + tone;
    pixels[offset + 2] = 72 + tone * .9;
    pixels[offset + 3] = 255;
  }
  const map = repeatingMap(pixels, size);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function parquetFloor(obstacles) {
  // A single continuous walking surface. The corner falloff and the contact
  // shadows under furniture stay soft even at grazing sun angles.
  const { halfWidth, halfLength } = HALL;
  const geometry = new THREE.PlaneGeometry(2 * halfWidth, 2 * halfLength, 72, 120).rotateX(-Math.PI / 2);
  const { position, uv } = geometry.attributes;
  const colors = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i);
    uv.setXY(i, (x + z) / 2.8, (x - z) / 2.8);
    let d = Math.min(halfWidth - Math.abs(x), halfLength - Math.abs(z));
    for (const [x0, x1, z0, z1] of obstacles) {
      d = Math.min(d, Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)));
    }
    const light = 1 - .62 * Math.exp(-5 * d) - .19 * Math.exp(-1.6 * d);
    // Pools from the twelve lamps and grazing light at the edge of the glass.
    let warm = .84 * Math.exp(-3 * (Math.abs(x) - halfWidth + .48) ** 2);
    for (const slot of GALLERY_SLOTS) {
      const dx = x - slot.light[0] - .64 * Math.sin(slot.rotation);
      const dz = z - slot.light[2] - .64 * Math.cos(slot.rotation);
      warm += 3.7 * Math.exp(-3.85 * (dx * dx + dz * dz));
    }
    colors.setXYZ(i, light * (1 + warm), light * (1.1 + 1.1 * warm), light * (1.23 + .61 * warm));
  }
  geometry.setAttribute('color', colors);
  const material = new THREE.MeshStandardMaterial({ roughness: .31, vertexColors: true });
  // Reflect the long windows and the picture lights in the satin varnish.
  // Use the actual lamp coordinates with mirrored height in floor space.
  material.onBeforeCompile = shader => {
    shader.uniforms.mirrorLights = { value: GALLERY_SLOTS.map(({ light: [x, y, z] }) => new THREE.Vector3(x, -y, z)) };
    shader.vertexShader = 'varying vec3 vFloor, vEye;\n' + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      vFloor = position;
      vEye = mvPosition.xyz * mat3(modelViewMatrix);
    `);
    shader.fragmentShader = `varying vec3 vFloor, vEye; uniform vec3 mirrorLights[${GALLERY_SLOTS.length}];\n` + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 sight = normalize(vEye);
      float shine = 0.;
      for (int i = 0; i < ${GALLERY_SLOTS.length}; ++i) {
        vec3 beam = mirrorLights[i] - vFloor;
        float delta = 1. - clamp(dot(sight,normalize(beam)),0.,1.);
        shine += (exp(-71.*delta)+.32*exp(-280.*delta))/(1.+dot(beam,beam)*.07);
      }
      float edge = pow(1. - abs(sight.y), 3.);
      outgoingLight += vec3(1.,.57,.19)*shine*.57*(.49+.8*diffuseColor.r);
      outgoingLight += vec3(.125,.126,.21)*edge;
      #include <opaque_fragment>
    `);
  };
  ownMap(material, parquetMap());
  const floor = new THREE.Mesh(geometry, material);
  floor.name = 'gallery-parquet'; floor.receiveShadow = true;
  return floor;
}
