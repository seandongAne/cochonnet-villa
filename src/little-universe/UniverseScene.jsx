import { GalleryBuilding } from './GalleryBuilding.jsx';
import { PAVILION_SIGN } from './gallery-pavilion.js';
import { measureStartup, markStartup } from '../startup-metrics.js';
import BirthdaySky, { useBirthday } from '../components/BirthdaySky.jsx';
import { CABIN_SIGN_POSITION } from './destination-buildings.js';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { landmarks } from './content.js';
import { PLANET_TILT } from './focus-camera.js';
import PlanetCamera from './PlanetCamera.jsx';
import { createFlowers, createGarden, createLandmark, disposeMiniature, surfaceFrame } from './planet.js';
import CampingVignette from './CampingVignette.jsx';
import RoomInterior from './RoomInterior.jsx';
import { EXTERIOR_DOORS } from './rooms.js';
import { CinemaSign } from './MovieNight.jsx';

function Miniature({ factory, label, ...props }) {
  const object = useMemo(() => measureStartup(`universe.${label || factory.name}`, factory), [factory, label]);
  useEffect(() => () => disposeMiniature(object), [object]);
  return <primitive object={object} dispose={null} {...props} />;
}

function LandmarkDoor({ id, opening, reducedMotion, onEnter, interactive }) {
  const hinge = useRef(); const door = EXTERIOR_DOORS[id];
  useFrame((_, delta) => { if (hinge.current) hinge.current.rotation.y = reducedMotion ? (opening ? -1.45 : 0) : THREE.MathUtils.damp(hinge.current.rotation.y, opening ? -1.45 : 0, 6, Math.min(delta, .05)); });
  if (!door) return null;
  return <group position={door.position} onClick={event => { if (interactive && event.delta < 6) { event.stopPropagation(); onEnter(); } }}>
    <group ref={hinge}>
      <mesh position={[door.width / 2, door.height / 2, 0]}><boxGeometry args={[door.width, door.height, .025]} /><meshStandardMaterial color={door.color} roughness={.8} /></mesh>
      <mesh position={[door.width * .8, door.height / 2, .025]}><sphereGeometry args={[.012, 10, 8]} /><meshStandardMaterial color="#ddbc85" /></mesh>
    </group>
  </group>;
}

function Landmark({ place, visited, onVisit, reducedMotion, labels, selected, candidate, moving, opening, onEnter }) {
  const frame = useMemo(() => surfaceFrame(place.direction), [place]);
  const factory = useMemo(() => () => createLandmark(place.id), [place.id]);
  const flowerFactory = useMemo(() => () => createFlowers(place.id), [place.id]);
  const flowers = useRef();
  const light = useRef();
  const [hover, setHover] = useState(false);
  const { gl } = useThree();
  const interactive = !moving && !opening;
  const ringRadius = place.id === 'camping' ? .78 : place.id === 'gallery' ? .88 : .65;
  const ringWidth = hover || candidate === place.id ? (place.id === 'camping' ? .04 : .06) : .01;
  useEffect(() => {
    if (!hover || !interactive) return;
    const previous = gl.domElement.style.cursor;
    gl.domElement.style.cursor = 'pointer';
    return () => { gl.domElement.style.cursor = previous; };
  }, [gl, hover, interactive]);
  useFrame((_, delta) => {
    const target = visited ? 1 : 0.001;
    if (flowers.current) flowers.current.scale.setScalar(reducedMotion ? target : THREE.MathUtils.damp(flowers.current.scale.x, target, 2.8, Math.min(delta, 0.05)));
    const glow = place.id === 'camping' || place.id === 'gallery' ? 0 : selected ? (selected === place.id ? 0.55 : 0) : visited ? 2 : 0;
    if (light.current) light.current.intensity = reducedMotion ? glow : THREE.MathUtils.damp(light.current.intensity, glow, 2, Math.max(0, delta));
  });
  return <group position={frame.position} quaternion={frame.quaternion} userData={{ location: place.id }}>
    <group onClick={(event) => { event.stopPropagation(); if (!interactive || event.delta >= 6) return; if (selected !== place.id) onVisit(place.id); }} onPointerOver={(event) => { event.stopPropagation(); setHover(true); }} onPointerOut={() => setHover(false)}>
      {place.id === 'camping' ? <CampingVignette active={selected === 'camping'} showCaptions={selected === 'camping' && !moving} reducedMotion={reducedMotion} dialogue={place.dialogue} /> : <Miniature factory={factory} label={place.id} />}
      {place.id === 'movie-night' && <><CinemaSign position={[-.07, .61, .5]} size={[1, .12]} background="#edd16c" color="#9e4936" /><CinemaSign title="CINEMA" vertical background="#42b5ac" color="#b65337" size={[.19, .55]} position={[-.19, 1.04, .315]} /></>}
      {place.id === 'game-room' && <CinemaSign title="PLAYER TWO" size={[.75, .09]} position={[0, .58, .49]} background="#e1cfad" color="#344850" />}
      {place.id === 'gallery' && <CinemaSign title="LITTLE GALLERY" {...PAVILION_SIGN} background="#eee5d6" color="#5d705c" />}
      {place.id === 'music' && <CinemaSign title="THE ENCORE" size={[.86, .14]} position={[0, 1.2, .09]} />}
      {['museum', 'one-more-episode'].includes(place.id) && <CinemaSign title={place.name.toUpperCase()} size={[.72, .09]} position={CABIN_SIGN_POSITION} />}
      {place.id !== 'gallery' && <LandmarkDoor onEnter={onEnter} interactive={interactive && selected === place.id} id={place.id} opening={opening && selected === place.id} reducedMotion={reducedMotion} />}
      <mesh position={[0, place.id === 'camping' ? .067 : .06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[ringRadius, ringRadius + ringWidth, 48]} /><meshBasicMaterial color={visited ? '#ffe3a0' : '#efdfc6'} transparent opacity={hover || visited || candidate === place.id ? 0.9 : 0.3} side={THREE.DoubleSide} />
      </mesh>
    </group>
    <group ref={flowers} scale={0.001}>{visited && <Miniature factory={flowerFactory} label="flowers" />}</group>
    <pointLight ref={light} position={[0, 0.55, 0.38]} color="#ffd195" distance={2} decay={2} intensity={0} />
    {labels && selected !== place.id && <Html position={place.label} center occlude zIndexRange={[12, 0]}>
      <button className={`lu-pin ${visited ? 'is-visited' : ''} ${candidate === place.id ? 'is-candidate' : ''}`} disabled={moving || opening} onClick={() => onVisit(place.id)} aria-label={`Visit ${place.name}`}><span>{visited ? '✦' : '✧'}</span>{place.name}</button>
    </Html>}
  </group>;
}

function Starfield({ finale, reducedMotion, campNight }) {
  const points = useRef();
  const positions = useMemo(() => {
    const data = new Float32Array(360 * 3);
    for (let i = 0; i < 360; i++) {
      const a = i * 2.39996; const y = 1 - (i + 0.5) / 360 * 2; const r = 15 + (i % 7);
      data.set([Math.cos(a) * Math.sqrt(1 - y * y) * r, y * r, Math.sin(a) * Math.sqrt(1 - y * y) * r], i * 3);
    }
    return data;
  }, []);
  useFrame((_, delta) => { if (!reducedMotion) points.current.rotation.y += Math.min(delta, 0.05) * (finale ? 0.016 : 0.002); });
  return <points ref={points}>
    <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
    <pointsMaterial color={campNight ? "#dbe6ff" : "#f7d8b8"} size={finale ? 0.065 : campNight ? .052 : 0.035} transparent opacity={campNight ? .9 : .7} sizeAttenuation depthWrite={false} />
  </points>;
}

function BirthdayStar({ onWish, reducedMotion, visible }) {
  const ref = useRef();
  const shape = useMemo(() => {
    const result = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5 + Math.PI / 2; const r = i % 2 ? 0.13 : 0.28;
      if (i === 0) result.moveTo(Math.cos(a) * r, Math.sin(a) * r); else result.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    result.closePath(); return result;
  }, []);
  useFrame(({ clock }) => {
    if (ref.current && !reducedMotion) { ref.current.position.y = 3.5 + Math.sin(clock.elapsedTime * 0.7) * 0.09; ref.current.rotation.z = Math.sin(clock.elapsedTime * 0.4) * 0.1; }
  });
  return <group ref={ref} position={[2.8, 3.5, 0]} visible={visible}>
    <mesh onClick={(e) => { e.stopPropagation(); if (e.delta < 6) onWish(); }}>
      <extrudeGeometry args={[shape, { depth: 0.1, bevelEnabled: true, bevelSegments: 3, steps: 1, bevelSize: 0.035, bevelThickness: 0.035 }]} />
      <meshStandardMaterial color="#ffe3a1" emissive="#efbd6d" emissiveIntensity={1} roughness={0.35} />
    </mesh>
    {visible && <Html position={[0, 0.55, 0]} center zIndexRange={[12, 0]}><button className="lu-star-pin" onClick={onWish}>Make a wish <span>↗</span></button></Html>}
  </group>;
}

function WorldFocus({ selected, reducedMotion, children }) {
  const root = useRef();
  const originals = useRef(new WeakMap());
  const materials = useRef([]);
  const tint = useMemo(() => new THREE.Color(), []);
  useLayoutEffect(() => {
    const entries = [];
    function collect(object, location = null) {
      const id = object.userData.location || location;
      if (object.material?.color) {
        const material = object.material;
        if (!originals.current.has(material)) originals.current.set(material, { color: material.color.clone(), glow: material.emissiveIntensity || 0 });
        entries.push({ material, original: originals.current.get(material), dim: !!selected && id !== selected });
      }
      object.children.forEach((child) => collect(child, id));
    }
    collect(root.current); materials.current = entries;
  }, [selected]);
  useFrame((_, delta) => {
    const blend = reducedMotion ? 1 : 1 - Math.exp(-Math.max(0, delta) * 3);
    for (const { material, original, dim } of materials.current) {
      tint.copy(original.color).multiplyScalar(dim ? 0.42 : 1);
      material.color.lerp(tint, blend);
      if ('emissiveIntensity' in material && !material.userData.animatedGlow) material.emissiveIntensity = THREE.MathUtils.lerp(material.emissiveIntensity, original.glow * (dim ? 0.2 : 1), blend);
    }
  });
  return <group ref={root}>{children}</group>;
}

function ContextEvents({ onReady, onFailure }) {
  const { gl } = useThree();
  const didRender = useRef(false);
  useFrame(() => { if (!didRender.current) { didRender.current = true; markStartup('canvas-frame'); requestAnimationFrame(() => markStartup('ready')); onReady(); } });
  useEffect(() => {
    const lost = (event) => { event.preventDefault(); onFailure(); };
    gl.domElement.addEventListener('webglcontextlost', lost);
    return () => gl.domElement.removeEventListener('webglcontextlost', lost);
  }, [gl, onFailure]);
  return null;
}

function SceneLighting({ campNight, reducedMotion }) {
  const ambient = useRef(); const sky = useRef(); const sun = useRef(); const rim = useRef();
  useFrame((_, delta) => {
    const blend = reducedMotion ? 1 : 1 - Math.exp(-Math.max(0, delta) * 2);
    for (const [ref, day, night] of [[ambient, 1.1, 0.32], [sky, 2, 0.65], [sun, 3.3, 0.4], [rim, 1.7, 0.7]]) {
      ref.current.intensity = THREE.MathUtils.lerp(ref.current.intensity, campNight ? night : day, blend);
    }
  });
  return <>
    <ambientLight ref={ambient} intensity={1.1} color="#e9d9ed" />
    <hemisphereLight ref={sky} args={['#ffebd2', '#718a82', 2]} />
    <directionalLight ref={sun} position={[-4, 8, 5]} intensity={3.3} color="#ffe4bc" castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-5} shadow-camera-right={5} shadow-camera-top={5} shadow-camera-bottom={-5} shadow-normalBias={0.035} />
    <directionalLight ref={rim} position={[5, 1, -3]} intensity={1.7} color="#cdbce5" />
  </>;
}

export default function UniverseScene({ visited, onVisit, onWish, reducedMotion, finale, selected, resetKey, onReady, onFailure, roomPhase, onEnter, onExitRoom, roomInput, spinning, onSpin, onPoster, posterOpen, galleryWeek, gameConsole, gameId, onBrowse, candidate, onCandidate, onMoving, moving }) {
  const inside = roomPhase === 'inside' || roomPhase === 'closing';
  const birthday = useBirthday();
  const gallery = selected === 'gallery';
  const atGallery = gallery && !moving;
  return <>
    <ContextEvents onReady={onReady} onFailure={onFailure} />
    {!gallery && !inside && <SceneLighting campNight={selected === 'camping'} reducedMotion={reducedMotion} />}
    {!gallery && !(inside && selected === 'workshop') && <Starfield finale={finale} reducedMotion={reducedMotion} campNight={selected === 'camping'} />}
    <BirthdaySky active={birthday} scene="planet" visible={!inside && !selected && !finale} />
    <group visible={!inside}>
    <WorldFocus selected={selected} reducedMotion={reducedMotion}><group rotation={[0, 0, PLANET_TILT]}>
      <mesh receiveShadow><sphereGeometry args={[2.5, 80, 64]} /><meshStandardMaterial key={gallery ? 'meadow' : 'globe'} color={gallery ? '#788e50' : '#a9c6ae'} roughness={0.96} /></mesh>
      <group visible={!atGallery}>
        <Miniature factory={createGarden} label="garden" />
        {/* A small, inset-looking blue pond on the lower left hemisphere. */}
        <group {...surfaceFrame([-0.62, -0.04, 0.78], 2.475)}>
          <mesh scale={[0.43, 0.075, 0.7]}><sphereGeometry args={[1, 32, 24]} /><meshStandardMaterial color="#91bfc0" roughness={0.3} metalness={0.12} /></mesh>
          <mesh position={[0.03, 0.077, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.7, 1, 1]}><ringGeometry args={[0.23, 0.236, 40]} /><meshBasicMaterial color="#deeee0" transparent opacity={0.5} /></mesh>
        </group>
        {landmarks.map((place) => !(gallery && place.id === 'gallery') && <Landmark key={place.id} place={place} visited={finale || visited.includes(place.id)} onVisit={onVisit} reducedMotion={reducedMotion} labels={!finale && !moving && !inside && !gallery} selected={selected} candidate={candidate} moving={moving || inside || gallery} opening={roomPhase === 'opening'} onEnter={onEnter} />)}
      </group>
    </group></WorldFocus>
    <mesh rotation={[1.2, 0.18, -0.4]} visible={!selected}><torusGeometry args={[3.65, 0.009, 6, 160]} /><meshBasicMaterial color="#d5b991" transparent opacity={0.22} /></mesh>
    <mesh position={[-3.8, 1.6, -1.4]} visible={!selected}><sphereGeometry args={[0.19, 24, 16]} /><meshStandardMaterial color="#e8cabc" roughness={1} /></mesh>
    <BirthdayStar onWish={onWish} reducedMotion={reducedMotion} visible={!finale && !selected} />
    </group>
    {(!inside || gallery) && <GalleryBuilding place={landmarks.find(place => place.id === 'gallery')}
      focused={gallery} inside={inside} week={galleryWeek} reducedMotion={reducedMotion}
      opening={roomPhase === 'opening'} onPoster={onPoster}
      onEnter={!inside && !moving && roomPhase === 'outside' ? event => {
        event.stopPropagation();
        if (event.delta < 6) onEnter();
      } : undefined} />}
    <PlanetCamera selected={selected} finale={finale} reducedMotion={reducedMotion} resetKey={resetKey} birthday={birthday} inside={inside} blocked={posterOpen || roomPhase === 'opening'} onMoving={onMoving} onBrowse={onBrowse} onCandidate={onCandidate} />
    {inside && <RoomInterior key={selected} id={selected} reducedMotion={reducedMotion} input={roomInput} spinning={spinning} onSpin={onSpin} onExit={onExitRoom} onPoster={onPoster} paused={posterOpen || roomPhase === 'closing'} gameConsole={gameConsole} gameId={gameId} />}
  </>;
}
