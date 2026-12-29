import { BackSide } from 'three';

// The sphere follows the camera's translation but retains the gallery axes.
// Spherical noise avoids seams at the ridge or as the visitor orbits the hall.
const vertex = `
varying vec3 direction;
void main() {
  direction = position;
  vec4 clip = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.);
  gl_Position = clip.xyww;
}`;
const fragment = `
varying vec3 direction;
float hash(vec3 p) {
  p = fract(p * vec3(.1031, .1030, .0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float dust(vec3 p) {
  vec3 q = floor(p), f = fract(p);
  f = f*f*(3.-2.*f);
  vec3 a = vec3(1,0,0), b = a.yxy, c = a.yyx;
  return mix(mix(mix(hash(q),hash(q+a),f.x),mix(hash(q+b),hash(q+a+b),f.x),f.y),
             mix(mix(hash(q+c),hash(q+a+c),f.x),mix(hash(q+b+c),hash(q+a+b+c),f.x),f.y),f.z);
}
float stars(vec3 v, float count, float radius) {
  vec3 p = v * count;
  vec3 cell = floor(p);
  float s = hash(cell);
  vec3 f = fract(p) - (.19 + .62 * vec3(fract(47.*s),fract(191.*s),fract(317.*s)));
  float d = dot(f,f);
  return smoothstep(.43,.96,s) * (exp(-d * radius) + .061 * exp(-d * 42.));
}
void main() {
  vec3 d = normalize(direction);
  float mist = .49*dust(d*7.)+.27*dust(d*18.)+.15*dust(d*46.)+.09*dust(d*123.);
  float band = dot(d, normalize(vec3(.67,-.62,-.27)))+.17*(mist-.5);
  float horizon = d.y + .115 * (mist - .5);
  vec3 sky = mix(vec3(.82,.31,.34),vec3(.105,.069,.343),smoothstep(-.29,-.136,horizon));
  sky = mix(sky,vec3(.006,.013,.114),smoothstep(-.16,.024,horizon));
  sky += vec3(.31,.089,.11)*smoothstep(.51,.76,mist)*exp(-215.*(horizon+.154)*(horizon+.154));
  float haze = max(0.,mist-.29);
  sky += vec3(1.3,.72,1.76)*exp(-band*band*41.)*haze*haze;
  sky += vec3(2.,1.3,1.57)*exp(-band*band*730.)*haze*haze;
  sky += stars(d,129.,530.)*vec3(1.4,1.29,1.13) + stars(d,338.,310.)*vec3(.65,.73,1.);
  gl_FragColor = vec4(sky,1.);
  #include <colorspace_fragment>
}`;

export function GallerySky() {
  return <mesh renderOrder={1000} frustumCulled={false} raycast={() => null}>
    <sphereGeometry args={[1, 36, 24]} />
    <shaderMaterial side={BackSide} vertexShader={vertex} fragmentShader={fragment} depthWrite={false} />
  </mesh>;
}
