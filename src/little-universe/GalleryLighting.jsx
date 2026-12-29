import { useMemo } from 'react';
import { Object3D } from 'three';
import { GALLERY_SLOTS } from './gallery-plan.js';

// Positions are in metres. Distances and photometric falloff must follow
// the size of the model when the planet camera is looking through the glass.
export function GalleryLighting({ scale, sun }) {
  const targets = useMemo(() => GALLERY_SLOTS.map(slot => {
    const target = new Object3D(); target.position.set(...slot.position); return target;
  }), []);
  const centre = useMemo(() => new Object3D(), []);
  return <>
    <primitive object={centre} />
    <ambientLight intensity={.52} color="#ffe7de" />
    <hemisphereLight args={['#ffe8e4', '#dea997', 1.04]} />
    <directionalLight ref={sun} key={scale} position={[-9, 16, 9]} target={centre} intensity={1.82} color="#ffdfb1"
      castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-13 * scale} shadow-camera-right={13 * scale}
      shadow-camera-bottom={-13 * scale} shadow-camera-top={13 * scale} shadow-camera-near={.1 * scale}
      shadow-camera-far={44 * scale} shadow-normalBias={.02 * scale} shadow-bias={-.0001}
      shadow-autoUpdate={false} shadow-needsUpdate={true} shadow-radius={3} />
    <directionalLight position={[4, 3, -4]} target={centre} intensity={.78} color="#c9d2ff" />
    {[-1, 1].map(side => <pointLight key={side} position={[side * 1.6, 2.45, 9.62]}
      color="#ffca7d" intensity={5 * scale ** 2} distance={4.2 * scale} decay={2} />)}
    {[-1, 1].flatMap(side => [-4, 4].map(z => <pointLight key={side + ':' + z}
      position={[side * 2.75, 3.79, z]} color="#ffbc65" intensity={13 * scale ** 2} decay={2} distance={6 * scale} />))}
    {GALLERY_SLOTS.map((slot, index) => <group key={index}>
      <primitive object={targets[index]} />
      <spotLight position={slot.light} target={targets[index]} intensity={8.4 * scale ** 1.4} angle={1.13}
        penumbra={1} distance={3.45 * scale} decay={1.4} color="#ffd593" />
    </group>)}
  </>;
}
