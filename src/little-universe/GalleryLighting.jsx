import { useMemo } from 'react';
import { Object3D } from 'three';
import { GALLERY_SLOTS } from './gallery-interior.js';

// The non-shadow-casting panes admit sunlight. Only the static shell writes
// this shadow map, so browsing or changing the weekly display never invalidates it.
export function GalleryLighting() {
  const targets = useMemo(() => GALLERY_SLOTS.map(slot => {
    const target = new Object3D(); target.position.set(...slot.position); return target;
  }), []);
  return <>
    <ambientLight intensity={.28} color="#fff1e2" />
    <hemisphereLight args={['#e1efff', '#f5cfa5', 1.48]} />
    <directionalLight position={[2, 5, -3]} intensity={.69} color="#fff4e4" />
    <directionalLight position={[-3.6, 10, 3.4]} intensity={3.05} color="#ffebc8"
      castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-8} shadow-camera-right={8}
      shadow-camera-top={8} shadow-camera-bottom={-8} shadow-camera-near={.1} shadow-camera-far={24}
      shadow-normalBias={.017} shadow-bias={-.00012} shadow-radius={3} shadow-autoUpdate={false} shadow-needsUpdate={true} />
    {[-1, 1].map(side => <pointLight key={side} position={[side * 1.55, 2.29, 5.69]}
      color="#ffdaa0" intensity={3.4} distance={3.85} decay={1.55} />)}
    {GALLERY_SLOTS.map((slot, index) => <group key={index}>
      <primitive object={targets[index]} />
      <spotLight position={slot.light} target={targets[index]} intensity={3.4} angle={1.15}
        penumbra={1} distance={3.45} decay={1.4} color="#ffe6b2" />
    </group>)}
  </>;
}
