import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Raycaster, Vector3 } from 'three';
import { GALLERY_BOUNDS, GALLERY_SPAWN, GALLERY_SLOTS, GALLERY_OBSTACLES, GALLERY_WINDOWS, GALLERY_FRAME, createGalleryRoom } from '../src/little-universe/gallery-interior.js';
import { moveInRoom, ROOM_CAMERA_NEAR, EXTERIOR_DOORS } from '../src/little-universe/rooms.js';
import { createGalleryMiniature, PAVILION_SIGN } from '../src/little-universe/gallery-pavilion.js';
import { createFlowers } from '../src/little-universe/planet.js';
import { fitPoster } from '../src/little-universe/movie-night.js';
import { galleryWorks } from '../src/little-universe/gallery.js';
import { disposeMiniature } from '../src/little-universe/miniature.js';

const blocked = (x, z) => GALLERY_OBSTACLES.some(([x0, x1, z0, z1]) => x > x0 - .18 && x < x1 + .18 && z > z0 - .18 && z < z1 + .18);
test('gallery central aisle stays clear from entrance to rear wall and stops at its own bounds', () => {
  for (const x of [-1, 0, 1]) {
    const p = moveInRoom([x, GALLERY_SPAWN[1], GALLERY_SPAWN[2]], 0, -50, 'gallery');
    assert.deepEqual(p, [x, GALLERY_SPAWN[1], GALLERY_BOUNDS.minZ]);
    assert.equal(moveInRoom(p, 0, 50, 'gallery')[2], GALLERY_BOUNDS.maxZ);
  }
  assert.equal(moveInRoom([0, 1.65, 0], 50, 0, 'gallery')[0], GALLERY_BOUNDS.maxX);
  assert.equal(moveInRoom([0, 1.65, 0], -50, 0, 'gallery')[0], GALLERY_BOUNDS.minX);
});

test('gallery furniture and arch feet cannot be crossed, including long moves; visitors can slide past', () => {
  for (const [x0, x1, z0, z1] of GALLERY_OBSTACLES) {
    const x = (x0 + x1) / 2;
    const startZ = Math.min(GALLERY_BOUNDS.maxZ, z1 + .5);
    const stopped = moveInRoom([x, 1.65, startZ], 0, -3, 'gallery');
    assert.ok(stopped[2] >= z1 + .18 - 1e-8, 'padded furniture edge');
  }
  const stopped = moveInRoom([3.8, 1.65, 5.6], 0, -2, 'gallery');
  const slide = moveInRoom(stopped, -2.5, -.3, 'gallery');
  assert.ok(slide[0] < 1.5);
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
    // Walk along the center, then sideways into the viewing area.
    let p = moveInRoom(GALLERY_SPAWN, 0, z - GALLERY_SPAWN[2], 'gallery');
    p = moveInRoom(p, x, 0, 'gallery');
    assert.ok(Math.abs(p[0] - x) < 1e-8 && Math.abs(p[2] - z) < 1e-8);
    for (const work of galleryWorks) {
      const [w, h] = fitPoster(work.width, work.height, slot.size);
      assert.ok(w <= slot.size[0] && h <= slot.size[1]);
      assert.ok(Math.abs(w / h - work.width / work.height) < 1e-8);
    }
  }
});

test('gallery architecture stays batched and under its desktop geometry budget', () => {
  const room = createGalleryRoom(); let draws = 0, triangles = 0;
  room.traverse(mesh => {
    if (!mesh.isMesh) return;
    draws++;
    triangles += (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3;
  });
  assert.ok(draws <= 40, String(draws));
  assert.ok(triangles < 160000, String(triangles));
  disposeMiniature(room);
});

test('all nine paintings and captions sit in front of their mounts, inside the returns and clear of the camera', t => {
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
    const clearance = Math.abs(slot.rotation) ? Math.abs(center.x) - GALLERY_BOUNDS.maxX : GALLERY_BOUNDS.minZ - center.z;
    assert.ok(clearance - lip > ROOM_CAMERA_NEAR * 4);
  }
});

test('arched windows and skylights admit light without gaps or exposed outer scenery', t => {
  const room = createGalleryRoom();
  t.after(() => disposeMiniature(room));
  room.updateMatrixWorld(true);
  for (const side of [-1, 1]) for (const z of GALLERY_WINDOWS) {
    const ray = new Raycaster(new Vector3(side * 4.5, 2.57, z), new Vector3(side, 0, 0));
    const hit = ray.intersectObject(room)[0];
    assert.equal(hit.object.name, 'gallery-sky');
    assert.ok(hit.distance > .5 && hit.distance < .66, 'glass is recessed into a real opening');
    assert.equal(hit.object.castShadow, false);
  }
  const up = new Raycaster(new Vector3(.46, 1.65, 1.5), new Vector3(0, 1, 0));
  assert.equal(up.intersectObject(room)[0].object.name, 'gallery-sky');
  const down = new Raycaster(new Vector3(0, 1.65, 1.5), new Vector3(0, -1, 0));
  assert.ok(Math.abs(down.intersectObject(room)[0].point.y) < .0001, 'floor at walking datum');
});

test('the exterior landing is clear of the moving door, sign, reward flowers and both windows', t => {
  const pavilion = createGalleryMiniature();
  t.after(() => disposeMiniature(pavilion));
  pavilion.updateMatrixWorld(true);
  const door = EXTERIOR_DOORS.gallery;
  const [hinge, sill, z] = door.position;
  const across = x => new Raycaster(new Vector3(x, .32, 1), new Vector3(0, 0, -1)).intersectObject(pavilion)[0];
  for (const x of [hinge + .01, 0, hinge + door.width - .01]) assert.ok(across(x).point.z < z - .0125);
  for (const side of [-1, 1]) {
    for (const y of [.24, .39, .48]) {
      // Sample between the window and the potted topiary on the terrace.
      const ray = new Raycaster(new Vector3(.389 * side, y, .46), new Vector3(0, 0, -1));
      const front = ray.intersectObject(pavilion)[0].point.z;
      assert.ok(front > .42 && front < .445, 'window stays upright and flush with the facade');
    }
  }
  const step = new Raycaster(new Vector3(0, 1, z + .08), new Vector3(0, -1, 0)).intersectObject(pavilion)[0];
  assert.ok(step.point.y < sill && sill - step.point.y < .01);
  assert.ok(PAVILION_SIGN.position[1] - PAVILION_SIGN.size[1] / 2 > sill + door.height);
  assert.equal(createFlowers('gallery').children.length, 0);
});

test('room-local timber and plaster maps are released with their owning materials', () => {
  const room = createGalleryRoom();
  const textures = new Set(room.children.map(o => o.material.map).filter(Boolean));
  assert.ok(textures.size > 0);
  const disposed = new Set();
  for (const texture of textures) texture.addEventListener('dispose', () => disposed.add(texture));
  disposeMiniature(room);
  assert.deepEqual(disposed, textures);
});
