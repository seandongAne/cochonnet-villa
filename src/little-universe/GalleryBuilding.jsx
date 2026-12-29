import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { DoubleSide, MathUtils, Quaternion, Vector3 } from 'three';
import { surfaceFrame } from './planet.js';
import { PLANET_TILT } from './focus-camera.js';
import { ENTRY, FLOOR_LEVEL, HALL, MODEL_SCALE, SPINE } from './gallery-plan.js';
import { createGalleryRoom } from './gallery-interior.js';
import { createGalleryGarden } from './gallery-garden.js';
import { disposeMiniature } from './miniature.js';
import { GalleryWall } from './Gallery.jsx';
import { GalleryLighting } from './GalleryLighting.jsx';
import { GallerySky } from './GallerySky.jsx';
import { CinemaSign } from './MovieNight.jsx';

function GalleryDoors({ opening, reducedMotion, onEnter }) {
  const hinges = useRef([]);
  const { halfWidth: width, height } = ENTRY;
  useFrame((_, delta) => {
    const angle = opening ? 1.56 : 1.17;
    for (const [i, hinge] of hinges.current.entries()) {
      const target = i ? angle : -angle;
      hinge.rotation.y = reducedMotion ? target : MathUtils.damp(hinge.rotation.y, target, 7, Math.min(.05, delta));
    }
  });
  return <group position={[0, 0, HALL.halfLength + .09]} onClick={onEnter}>
    {[-1, 1].map((side, i) => <group key={side} ref={node => { hinges.current[i] = node; }}
      position={[side * width, 0, 0]} rotation={[0, side * 1.17, 0]}>
      <group position={[-side * width / 2, height / 2, 0]}>
        <mesh><planeGeometry args={[width - .1, height - .16]} /><meshBasicMaterial color="#b1d7ed" transparent opacity={.15} depthWrite={false} side={DoubleSide} /></mesh>
        {[-1, 1].map(d => <group key={d}>
          <mesh position={[d * (width / 2 - .063), 0, 0]}>
            <boxGeometry args={[.12, height, .106]} /><meshStandardMaterial color="#1a4038" />
          </mesh>
          <mesh position={[0, d * (height / 2 - .091), 0]}>
            <boxGeometry args={[width - .24, .18, .105]} /><meshStandardMaterial color="#224d42" />
          </mesh>
        </group>)}
        <mesh position={[-side * (width / 2 - .074), -.143, .071]}>
          <capsuleGeometry args={[.032, .346, 4, 10]} /><meshStandardMaterial color="#ffd38d" metalness={.26} />
        </mesh>
      </group>
    </group>)}
    {onEnter && <mesh position={[0, height / 2, 0]}>
      <planeGeometry args={[width * 2, height]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>}
  </group>;
}

function DetailedPavilion({ scale, opening, reducedMotion, onEnter }) {
  const room = useMemo(createGalleryRoom, []);
  const garden = useMemo(createGalleryGarden, []);
  const roof = useMemo(() => room.getObjectByName('gallery-canopy'), [room]);
  const sun = useRef();
  const eye = useMemo(() => new Vector3(), []);
  useFrame(({ camera }) => {
    // At plan-view elevation lift the roof as a unit. Hysteresis avoids
    // toggling at the boundary during a slow drag.
    room.worldToLocal(eye.copy(camera.position));
    const elevation = Math.atan2(eye.y - 2.35, Math.hypot(eye.x, eye.z));
    const show = scale === 1 || elevation < (roof.visible ? 1.08 : 1.02);
    if (roof.visible !== show) {
      roof.visible = show;
      sun.current.shadow.needsUpdate = true;
    }
  });
  useEffect(() => () => { disposeMiniature(room); disposeMiniature(garden); }, [room, garden]);
  return <>
    <GallerySky />
    <GalleryLighting scale={scale} sun={sun} />
    <primitive object={garden} dispose={null} />
    <primitive object={room} dispose={null} />
    {/* The opaque wall must also occlude the opposite doorway's hit surface. */}
    <mesh position={[0, SPINE.height / 2, 0]} visible={false} onClick={event => event.stopPropagation()}>
      <boxGeometry args={[2 * SPINE.halfWidth, SPINE.height, 2 * SPINE.halfLength]} />
    </mesh>
    <CinemaSign anisotropy={8} title="LITTLE GALLERY" position={[0, 3.91, HALL.halfLength + .237]} size={[3.4, .618]} background="#ffe7bd" color="#203931" />
    <GalleryDoors opening={opening} reducedMotion={reducedMotion} onEnter={onEnter} />
  </>;
}

// Keep the same mesh, image, label and texture instances across the threshold.
// Room controls run in metres. Only the enclosing transform changes on entry.
export function GalleryBuilding({ place, focused, inside, week, opening, onEnter, onPoster, reducedMotion }) {
  const outside = useMemo(() => {
    const frame = surfaceFrame(place.direction, 2.5 + FLOOR_LEVEL);
    const tilt = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), PLANET_TILT);
    frame.position.applyQuaternion(tilt);
    frame.quaternion.premultiply(tilt);
    return frame;
  }, [place]);
  const [near, setNear] = useState(false);
  useFrame(({ camera }) => {
    // The building starts behind the planet. Hang the art as its horizon
    // comes into view, even in free orbit without an explicit selection.
    if (!near && !inside && (focused || camera.position.dot(outside.position) > 0)) setNear(true);
  });
  if (!near && !focused) return null;
  const scale = inside ? 1 : MODEL_SCALE;
  return <group position={inside ? [0, 0, 0] : outside.position} quaternion={inside ? [0, 0, 0, 1] : outside.quaternion} scale={scale}>
    {focused && <DetailedPavilion scale={scale} opening={opening} reducedMotion={reducedMotion} onEnter={onEnter} />}
    <GalleryWall week={week} onSelect={inside ? onPoster : undefined} />
  </group>;
}
