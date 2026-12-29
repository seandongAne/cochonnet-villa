// Node-pure gestures: rotate the whole viewing pose around the planet, never
// orbit a tiny cabin pivot or move through the globe while browsing.
import { Quaternion, Vector3 } from 'three';
import { copyPose, PLANET_TILT } from './focus-camera.js';

export const PLANET_MIN_DISTANCE = 4.25;
export const PLANET_MAX_DISTANCE = 19;
export const PLANET_OVERVIEW_DISTANCE = 8.5;
export const DRAG_THRESHOLD = 6;
export const CAMP_VIEW_BOUNDS = Object.freeze({ yaw: .6, minElevation: .16, maxElevation: .75, minDistance: 1.9, exitDistance: 6.5 });

export const GALLERY_VIEW_BOUNDS = Object.freeze({ minElevation: -.018, maxElevation: 1.52, minDistance: 1.38, exitDistance: 8.2 });

// Use each landmark's own ground normal. The campsite keeps its frontal
// sector so the faces stay visible. The gallery allows unrestricted yaw.
export function landmarkViewCoordinates(pose, reference) {
  const up = reference.up.clone().normalize();
  const front = reference.position.clone().sub(reference.target).projectOnPlane(up).normalize();
  const right = up.clone().cross(front).normalize();
  const offset = pose.position.clone().sub(reference.target);
  const distance = offset.length();
  return { up, front, right, distance, yaw: Math.atan2(offset.dot(right), offset.dot(front)), elevation: Math.asin(Math.max(-1, Math.min(1, offset.dot(up) / distance))) };
}

export const campingViewCoordinates = landmarkViewCoordinates;

function orbitLandmark(pose, reference, bounds, { dx = 0, dy = 0, height = 720, zoom = 0 } = {}) {
  const view = landmarkViewCoordinates(pose, reference);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const scale = (bounds.yaw ? 1.8 : Math.PI) / Math.max(240, height);
  const yaw = bounds.yaw ? clamp(view.yaw - dx * scale, -bounds.yaw, bounds.yaw) : view.yaw - dx * scale;
  const elevation = clamp(view.elevation + dy * scale, bounds.minElevation, bounds.maxElevation);
  const distance = clamp(view.distance * Math.exp(zoom * .0012), bounds.minDistance, bounds.exitDistance);
  const offset = view.front.multiplyScalar(Math.cos(yaw) * Math.cos(elevation))
    .addScaledVector(view.right, Math.sin(yaw) * Math.cos(elevation)).addScaledVector(view.up, Math.sin(elevation));
  return { position: reference.target.clone().addScaledVector(offset, distance), target: reference.target.clone(), up: view.up };
}

export function moveCampingPose(pose, reference, delta) {
  return orbitLandmark(pose, reference, CAMP_VIEW_BOUNDS, delta);
}

export function moveGalleryPose(pose, reference, delta) {
  return orbitLandmark(pose, reference, GALLERY_VIEW_BOUNDS, delta);
}

export function rotatePlanetPose(pose, dx, dy, height) {
  const next = copyPose(pose);
  const forward = pose.target.clone().sub(pose.position).normalize();
  const right = forward.clone().cross(pose.up).normalize();
  const up = right.clone().cross(forward).normalize();
  const scale = Math.PI / Math.max(240, height);
  const rotation = new Quaternion().setFromAxisAngle(up, -dx * scale)
    .multiply(new Quaternion().setFromAxisAngle(right, -dy * scale));
  for (const value of Object.values(next)) value.applyQuaternion(rotation);
  return next;
}

export function zoomPlanetPose(pose, delta) {
  const next = copyPose(pose);
  if (!delta) return next;
  const radius = pose.position.length();
  const distance = Math.max(PLANET_MIN_DISTANCE, Math.min(PLANET_MAX_DISTANCE, radius * Math.exp(delta * .0012)));
  next.position.setLength(distance);
  // Pull the aim gradually toward the centre when zooming out. Zooming in
  // retains the current aim; only an explicit click selects a cabin.
  if (distance > radius) next.target.multiplyScalar(Math.max(0, 1 - (distance - radius) / Math.max(.1, PLANET_OVERVIEW_DISTANCE - radius)));
  return next;
}

export function wheelPixels(event) {
  return Math.max(-160, Math.min(160, event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 600 : 1)));
}

// The highlighted candidate is advisory: it never starts a camera flight.
export function planetCandidate(places, pose) {
  const forward = pose.target.clone().sub(pose.position).normalize();
  const tilt = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), PLANET_TILT);
  let best = null; let score = .94;
  for (const place of places) {
    const normal = new Vector3(...place.direction).normalize().applyQuaternion(tilt);
    const point = normal.clone().multiplyScalar(2.9);
    if (normal.dot(pose.position.clone().sub(point)) <= 0) continue;
    const alignment = point.sub(pose.position).normalize().dot(forward);
    if (alignment > score) { score = alignment; best = place.id; }
  }
  return best;
}

// A viewport-fitted base above 78 degrees (portrait Hangar) stays the widest
// rest value instead of snapping narrower on the first wheel gesture.
export function createRoomZoom(baseFov = 62) {
  return { fov: baseFov, max: Math.max(78, baseFov) };
}

// Zoom never changes rooms, even after repeated outward gestures at the limit.
export function advanceRoomZoom(state, delta) {
  const max = state.max ?? 78;
  return { fov: Math.max(38, Math.min(max, state.fov + delta * .045)), max };
}

export function createRoomPointer(event) {
  return { id: event.pointerId, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, dragged: false };
}

export function moveRoomPointer(pointer, event) {
  return { ...pointer, x: event.clientX, y: event.clientY,
    dragged: pointer.dragged || Math.hypot(event.clientX - pointer.startX, event.clientY - pointer.startY) >= DRAG_THRESHOLD };
}
