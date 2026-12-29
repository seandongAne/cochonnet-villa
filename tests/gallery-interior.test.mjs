import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Raycaster, Vector3, Quaternion } from 'three';
import { GALLERY_BOUNDS, GALLERY_SPAWN, GALLERY_SLOTS, GALLERY_OBSTACLES, GALLERY_FRAME, createGalleryRoom } from '../src/little-universe/gallery-interior.js';
import { moveInRoom, ROOM_CAMERA_NEAR, EXTERIOR_DOORS, ROOM_EXITS } from '../src/little-universe/rooms.js';
import { createGalleryMiniature, PAVILION_SIGN } from '../src/little-universe/gallery-pavilion.js';
import { HALL, SPINE, FLOOR_LEVEL, MODEL_SCALE } from '../src/little-universe/gallery-plan.js';
import { createGalleryGarden } from '../src/little-universe/gallery-garden.js';
import { focusPose, PLANET_TILT } from '../src/little-universe/focus-camera.js';
import { landmarkLayout } from '../src/little-universe/landmark-layout.js';
import { moveGalleryPose, GALLERY_VIEW_BOUNDS } from '../src/little-universe/planet-navigation.js';
import { createFlowers, surfaceFrame } from '../src/little-universe/planet.js';
import { fitPoster } from '../src/little-universe/movie-night.js';
import { galleryWorks } from '../src/little-universe/gallery.js';
import { disposeMiniature } from '../src/little-universe/miniature.js';

const blocked = (x, z) => GALLERY_OBSTACLES.some(([x0, x1, z0, z1]) => x > x0 - .18 && x < x1 + .18 && z > z0 - .18 && z < z1 + .18);
function walk(p, x, z) {
  const next = moveInRoom(p, x - p[0], z - p[2], 'gallery');
  assert.ok(Math.abs(next[0] - x) < 1e-7 && Math.abs(next[2] - z) < 1e-7, 'walk to ' + [x, z]);
  return next;
}

test('both aisles connect around the two ends, but the spine stops even a long step', () => {
  const y = GALLERY_SPAWN[1];
  assert.ok(!blocked(GALLERY_SPAWN[0], GALLERY_SPAWN[2]));
  for (const side of [1, -1]) {
    let p = walk(GALLERY_SPAWN, 0, 7.43);
    for (const [x, z] of [[side * 2.65, 7.43], [side * 2.65, -7.43], [-side * 2.65, -7.43],
      [-side * 2.65, 7.43], [0, 7.43]]) p = walk(p, x, z);
    const stop = moveInRoom([0, y, side * 7.43], 0, -side * 50, 'gallery');
    assert.ok(side * stop[2] >= SPINE.halfLength + .31);
    const across = moveInRoom([side * 2.65, y, 0], -side * 40, 0, 'gallery');
    assert.ok(side * across[0] >= SPINE.halfWidth + .31);
    const outside = moveInRoom([side * 2.65, y, 2], side * 50, 0, 'gallery');
    assert.equal(outside[0], side * GALLERY_BOUNDS.maxX);
    const end = moveInRoom([side * 2, y, 0], 0, side * 50, 'gallery');
    assert.equal(end[2], side * GALLERY_BOUNDS.maxZ);
  }
});

test('gallery furniture cannot be crossed, including long moves, and visitors can slide past', () => {
  for (const [x0, x1, z0, z1] of GALLERY_OBSTACLES.slice(1)) {
    const x = (x0 + x1) / 2;
    const side = z1 > 6 ? 1 : -1;
    const z = side > 0 ? z0 - .6 : z1 + .6;
    const stopped = moveInRoom([x, 1.65, z], 0, side * 5, 'gallery');
    assert.ok(side > 0 ? stopped[2] <= z0 - .18 + 1e-8 : stopped[2] >= z1 + .18 - 1e-8);
  }
  const stopped = moveInRoom([4, 1.65, 2.5], 0, -5, 'gallery');
  const slide = moveInRoom(stopped, -1.5, -.3, 'gallery');
  assert.ok(slide[0] < 2.6 && slide[2] < stopped[2]);
  let p = [...GALLERY_SPAWN];
  for (let i = 0; i < 2000; i++) {
    p = moveInRoom(p, Math.sin(i * .7) * .35, Math.cos(i * .19) * .35, 'gallery');
    assert.ok(!blocked(p[0], p[2]));
    assert.ok(p[0] >= GALLERY_BOUNDS.minX && p[0] <= GALLERY_BOUNDS.maxX);
    assert.ok(p[2] >= GALLERY_BOUNDS.minZ && p[2] <= GALLERY_BOUNDS.maxZ);
  }
});

test('every gallery frame has a reachable, unobstructed approach and all image shapes fit', () => {
  for (const slot of GALLERY_SLOTS) {
    const x = slot.position[0] + Math.sin(slot.rotation) * 1.1;
    const z = slot.position[2] + Math.cos(slot.rotation) * 1.1;
    assert.ok(!blocked(x, z));
    assert.ok(x >= GALLERY_BOUNDS.minX && x <= GALLERY_BOUNDS.maxX && z >= GALLERY_BOUNDS.minZ && z <= GALLERY_BOUNDS.maxZ);
    let p = walk(GALLERY_SPAWN, Math.abs(x) < .01 ? 2.5 : x, GALLERY_SPAWN[2]);
    p = walk(p, p[0], z);
    walk(p, x, z);
    for (const work of galleryWorks) {
      const [w, h] = fitPoster(work.width, work.height, slot.size);
      assert.ok(w <= slot.size[0] && h <= slot.size[1]);
      assert.ok(Math.abs(w / h - work.width / work.height) < 1e-8);
    }
  }
});

test('gallery architecture stays batched and under its desktop geometry budget', () => {
  const room = createGalleryRoom(); let draws = 0, triangles = 0;
  room.add(createGalleryGarden());
  room.traverse(mesh => {
    if (!mesh.isMesh) return;
    draws++;
    triangles += (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3;
  });
  assert.ok(draws <= 40, String(draws));
  assert.ok(triangles < 160000, String(triangles));
  disposeMiniature(room);
});

test('all twelve paintings and captions sit in front of their mounts, inside the returns and clear of the camera', t => {
  const room = createGalleryRoom();
  t.after(() => disposeMiniature(room));
  room.updateMatrixWorld(true);
  for (const slot of GALLERY_SLOTS) {
    const center = new Vector3(...slot.position);
    const normal = new Vector3(Math.sin(slot.rotation), 0, Math.cos(slot.rotation));
    const across = new Vector3(normal.z, 0, -normal.x);
    const depth = (x, y) => {
      const origin = center.clone().addScaledVector(across, x).addScaledVector(normal, .6);
      origin.y += y;
      const ray = new Raycaster(origin, normal.clone().negate());
      return .6 - ray.intersectObject(room)[0].distance;
    };
    // WallPoster places the image and caption at +65 mm and +40 mm.
    for (const dx of [-.49, 0, .49]) {
      for (const dy of [-.49, 0, .49]) {
        const gap = .065 - depth(slot.size[0] * dx, slot.size[1] * dy);
        assert.ok(gap > .001 && gap < .006, 'the mat backs the entire image');
      }
      const gap = .04 - depth(GALLERY_FRAME.label[0] * dx, slot.labelOffset);
      assert.ok(gap > .0005 && gap < .002, 'caption is flush with its brass plate');
    }
    const lip = depth(slot.size[0] / 2 + GALLERY_FRAME.border - .011, 0);
    assert.ok(Math.abs(lip - GALLERY_FRAME.lip) < .0001);
    const reach = moveInRoom(center.clone().addScaledVector(normal, 1).toArray(), -normal.x * 3, -normal.z * 3, 'gallery');
    assert.ok(new Vector3(...reach).distanceTo(center) - lip > ROOM_CAMERA_NEAR * 4);
  }
});

const gallery = landmarkLayout.find(item => item.id === 'gallery');

function localPosition(world) {
  const frame = surfaceFrame(gallery.direction, 2.5 + FLOOR_LEVEL);
  const tilt = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -PLANET_TILT);
  return world.clone().applyQuaternion(tilt).sub(frame.position)
    .applyQuaternion(frame.quaternion.invert()).divideScalar(MODEL_SCALE);
}

test('the orbit has a full turn, safe zoom and a plan view without drifting off the gallery', () => {
  const home = focusPose(gallery, 1.6);
  const reversed = moveGalleryPose(home, home, { dx: 900, height: 900 });
  const round = moveGalleryPose(reversed, home, { dx: 900, height: 900 });
  assert.ok(round.position.distanceTo(home.position) < 1e-7);
  assert.ok(reversed.target.distanceTo(home.target) < 1e-7);
  assert.ok(localPosition(reversed.position).z < -HALL.halfLength);
  const top = moveGalleryPose(home, home, { dy: 9000, zoom: -10000 });
  assert.ok(localPosition(top.position).y > HALL.ridge + 1);
  assert.ok(Math.abs(top.position.distanceTo(top.target) - GALLERY_VIEW_BOUNDS.minDistance) < 1e-7);
  const low = moveGalleryPose(home, home, { dy: -9000, zoom: -10000 });
  assert.ok(localPosition(low.position).y > 1);
});

test('each real pane transmits the same 12 mounts approached on foot, with no second picture wall', t => {
  const room = createGalleryRoom();
  const miniature = createGalleryMiniature();
  t.after(() => { disposeMiniature(room); disposeMiniature(miniature); });
  room.updateMatrixWorld(true); miniature.updateMatrixWorld(true);
  assert.equal(GALLERY_SLOTS.length, 12);
  const glass = room.getObjectByName('gallery-glass');
  assert.ok(glass.material.transparent && !glass.material.depthWrite && !glass.castShadow);
  const home = focusPose(gallery, 1.6);
  const back = moveGalleryPose(home, home, { dx: 900, height: 900 });
  for (const [i, slot] of GALLERY_SLOTS.entries()) {
    const normal = new Vector3(Math.sin(slot.rotation), 0, Math.cos(slot.rotation));
    const centre = new Vector3(...slot.position);
    const plane = centre.clone().addScaledVector(normal, .065);
    const outside = centre.clone().addScaledVector(normal, 8);
    const behindGlass = new Raycaster(outside, normal.clone().negate()).intersectObject(room);
    const firstSolid = behindGlass.find(hit => !hit.object.material.transparent);
    assert.ok(Math.abs(firstSolid.point.distanceTo(plane) - .004) < .0001);
    if (i !== 0) assert.equal(behindGlass[0].object, glass);
    const small = outside.clone().multiplyScalar(MODEL_SCALE); small.y += FLOOR_LEVEL;
    const hits = new Raycaster(small, normal.clone().negate()).intersectObject(miniature);
    const mount = hits.find(hit => !hit.object.material.transparent);
    assert.ok(Math.abs(mount.distance / MODEL_SCALE - (8 - .0615)) < .0001);
    // A glancing exterior sightline also clears the metalwork at both
    // authored three-quarter angles, including either end of the island.
    const eye = localPosition((i < 6 ? home : back).position);
    const across = new Vector3(normal.z, 0, -normal.x);
    for (const x of [-.81, 0, .81]) for (const y of [-.48, 0, .48]) {
      const dir = plane.clone().addScaledVector(across, x).sub(eye);
      dir.y += y;
      const ray = new Raycaster(eye, dir.clone().normalize(), 0, dir.length());
      const blockers = ray.intersectObject(room).filter(hit => !hit.object.material.transparent);
      assert.deepEqual(blockers.map(hit => hit.object.name), [], 'blocked work ' + i + ' at ' + [x, y]);
    }
  }
  const up = new Raycaster(new Vector3(2.09, 1.65, 1.5), new Vector3(0, 1, 0));
  const roof = up.intersectObject(room)[0];
  assert.equal(roof.object.name, 'gallery-glass');
  assert.ok(roof.object.material.transparent && !roof.object.material.depthWrite);
  const down = new Raycaster(new Vector3(2.09, 1.65, 1.5), new Vector3(0, -1, 0));
  assert.ok(Math.abs(down.intersectObject(room)[0].point.y) < .0001);
});

test('the double doors, garden landing, sign and interior exit share the same opening', t => {
  const room = createGalleryRoom(), garden = createGalleryGarden();
  t.after(() => { disposeMiniature(room); disposeMiniature(garden); });
  room.updateMatrixWorld(true); garden.updateMatrixWorld(true);
  const door = EXTERIOR_DOORS.gallery, exit = ROOM_EXITS.gallery;
  const [hinge, sill, z] = door.position;
  assert.equal(door.width, exit.size[0] * MODEL_SCALE);
  assert.equal(door.height, exit.size[1] * MODEL_SCALE);
  assert.ok(Math.abs(z / MODEL_SCALE - exit.position[2]) < .14);
  for (const x of [hinge + .01, 0, hinge + door.width - .01]) {
    const ray = new Raycaster(new Vector3(x / MODEL_SCALE, 1.62, 11), new Vector3(0, 0, -1));
    assert.ok(ray.intersectObject(room)[0].point.z < HALL.halfLength - 1);
  }
  const step = new Raycaster(new Vector3(0, 1, HALL.halfLength + .88), new Vector3(0, -1, 0)).intersectObject(garden)[0];
  assert.ok(step.point.y < 0 && step.point.y > -.05);
  assert.ok(PAVILION_SIGN.position[1] - PAVILION_SIGN.size[1] / 2 > sill + door.height);
  assert.equal(createFlowers('gallery').children.length, 0);
});

test('room-local timber and plaster maps are released with their owning materials', () => {
  const room = createGalleryRoom();
  const textures = new Set();
  room.traverse(o => { if (o.material?.map) textures.add(o.material.map); });
  assert.ok(textures.size > 0);
  const disposed = new Set();
  for (const texture of textures) texture.addEventListener('dispose', () => disposed.add(texture));
  disposeMiniature(room);
  assert.deepEqual(disposed, textures);
});
