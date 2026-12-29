// Metres, with the entrance at +Z. The planet uses this same coordinate
// system at miniature scale. No collection data belongs in the Villa sky.
export const HALL = { halfWidth: 5, halfLength: 9, eaves: 4.5, ridge: 7.15 };
export const SPINE = { halfWidth: 1.22, halfLength: 6, height: 3.42 };
// Account for the parallax between glass and island. At the approach angle
// each column falls in a gap, including the near corner return.
export const SIDE_BAYS = [-9, -7.12, -5.15, -3.1, -1.03, 1.03, 3.1, 5.15, 7.12, 9];
export const ENTRY = { halfWidth: 1.31, height: 3.32 };
export const MODEL_SCALE = .098;
export const FLOOR_LEVEL = .106;
export const GALLERY_FRAME_SIZE = [1.86, 1.24];
export const GALLERY_FRAME = { border: .13, label: [.84, .14], inset: .043, lip: .091 };

function hanging(x, z, rotation) {
  const size = GALLERY_FRAME_SIZE;
  const position = [x, 1.94, z];
  const [width, height] = size;
  const rise = height / 2 + .35, reach = .41;
  const light = [x + Math.sin(rotation) * reach, position[1] + rise, z + Math.cos(rotation) * reach];
  return { position, rotation, size, light, rise, reach, labelOffset: -height / 2 - .28, lampWidth: width * .48 };
}

// One continuous walk, starting at the entrance and returning on the left.
const wallX = SPINE.halfWidth + GALLERY_FRAME.inset, wallZ = SPINE.halfLength + GALLERY_FRAME.inset;
export const GALLERY_SLOTS = [1, -1].flatMap(side => [
  hanging(0, side * wallZ, side === 1 ? 0 : Math.PI),
  ...[2, 1, 0, -1, -2].map(i => hanging(side * wallX, side * i * 2.4, side * Math.PI / 2)),
]);

export const GALLERY_SPAWN = [3.59, 1.54, 7.43];
export const GALLERY_LOOK = { yaw: .22, pitch: .108 };
export const GALLERY_SPEED = 2.6;
export const GALLERY_BOUNDS = {
  minX: -HALL.halfWidth + .32, maxX: HALL.halfWidth - .32,
  minZ: -HALL.halfLength + .32, maxZ: HALL.halfLength - .32,
};
export const GALLERY_BENCHES = [-1, 1].map(side => ({ x: side * 4.14, z: 0, width: .78, depth: 2.46 }));
export const GALLERY_PLINTHS = [{ x: -3.05, z: 8.15, width: .78 }, { x: 3.05, z: -8.15, width: .75 }];
export const GALLERY_PLANTERS = [-1, 1].flatMap(side => [-8.19, 8.19].map(z => ({ x: side * 4.21, z, width: .82 })));
const footprint = ({ x, z, width, depth = width }) => [x - width / 2, x + width / 2, z - depth / 2, z + depth / 2];
const rim = GALLERY_FRAME.inset + GALLERY_FRAME.lip;
export const GALLERY_OBSTACLES = [
  { x: 0, z: 0, width: 2 * (SPINE.halfWidth + rim), depth: 2 * (SPINE.halfLength + rim) },
  ...GALLERY_BENCHES, ...GALLERY_PLINTHS, ...GALLERY_PLANTERS,
].map(footprint);
