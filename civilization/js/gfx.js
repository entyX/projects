// Rendering: terrain/water/sky shaders, instanced pools, building models, picking.
import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G } from './state.js';
import { T, idx, tw, wt, ch, inB, groundY, standY, makeNoise, mulberry32 } from './world.js';
import { SEASONS, JOBS, ITEMS, BLD, SEASON_DAYS } from './data.js';

export let renderer, scene, camera, controls, sun, hemi;
export const Q = { shadows: true, pr: 1.75 };
const U = {
  time: { value: 0 }, fog: { value: null }, depth: { value: null }, map: { value: 1 },
  snow: { value: 0 }, tint: { value: new THREE.Color(1, 1, 1) }, glow: { value: 0 },
  fogCol: { value: new THREE.Color('#1d2635') },
};
const C = c => new THREE.Color(c);
let terrainGeo, waterMat, skyMat, sky, fogData, fogTex;
export const pools = {};
const bGeoCache = new Map();
let bMat;

// ───────────── setup
export function initGfx() {
  const N = G.N;
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, Q.pr));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = Q.shadows; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.prepend(renderer.domElement);
  scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xa8d8ef, 80, 240);
  camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 1200);
  const cx = tw(G.start.x), cz = tw(G.start.z);
  camera.position.set(cx, 22, cz + 19);
  controls = new MapControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.12;
  controls.minDistance = 5; controls.maxDistance = 95; controls.maxPolarAngle = 1.3; controls.minPolarAngle = 0.25;
  controls.zoomSpeed = 1.2; controls.screenSpacePanning = false;
  controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  controls.target.set(cx, 0, cz);

  hemi = new THREE.HemisphereLight(0xdff1ff, 0x7d8f63, 1.1); scene.add(hemi);
  sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.castShadow = Q.shadows; sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  U.map.value = N;
  fogData = new Uint8Array(N * N);
  fogTex = new THREE.DataTexture(fogData, N, N, THREE.RedFormat, THREE.UnsignedByteType);
  fogTex.magFilter = fogTex.minFilter = THREE.LinearFilter; fogTex.unpackAlignment = 1; fogTex.needsUpdate = true;
  U.fog.value = fogTex;
  const dd = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) dd[i] = Math.min(255, G.waterDist[i] * 30);
  const depthTex = new THREE.DataTexture(dd, N, N, THREE.RedFormat, THREE.UnsignedByteType);
  depthTex.magFilter = depthTex.minFilter = THREE.LinearFilter; depthTex.unpackAlignment = 1; depthTex.needsUpdate = true;
  U.depth.value = depthTex;

  buildSky(); buildTerrain(); buildWater(); buildPools(); buildAmbient(); buildMarkers();
  addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
}
export function setQuality(high) {
  Q.shadows = high; Q.pr = high ? 1.75 : 1;
  renderer.setPixelRatio(Math.min(devicePixelRatio, Q.pr));
  renderer.shadowMap.enabled = high; sun.castShadow = high;
  scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
}
export function fogReveal(i) { fogData[i] = 255; }
export function fogUpload() { fogTex.needsUpdate = true; }

// ───────────── sky
function buildSky() {
  skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTop: { value: C('#5aa8e0') }, uHor: { value: C('#cfe9f5') }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: C('#fff3d6') }, uNight: { value: 0 }, uTime: U.time },
    vertexShader: `varying vec3 vDir; void main(){ vDir=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }`,
    fragmentShader: `uniform vec3 uTop,uHor,uSunDir,uSunCol; uniform float uNight,uTime; varying vec3 vDir;
      float h3(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
      void main(){ vec3 d=normalize(vDir); float h=d.y;
        vec3 col=mix(uHor,uTop,smoothstep(-0.02,0.5,h));
        float s=max(dot(d,uSunDir),0.);
        col+=uSunCol*(pow(s,900.)*5.+pow(s,10.)*.22);
        if(uNight>0.01){ vec3 c=floor(d*260.); float st=step(.9978,h3(c)); float tw=.55+.45*sin(uTime*2.5+h3(c+3.)*40.);
          col+=vec3(.9,.95,1.)*st*tw*uNight*smoothstep(0.,.25,h); }
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), skyMat); sky.renderOrder = -10; sky.frustumCulled = false;
  scene.add(sky);
}

// ───────────── terrain
let baseCol, kindArr, tnoise;
function tileStyle(i) {
  const N = G.N, t = G.tile[i], x = i % N, z = (i / N) | 0, n = tnoise(x * 0.18, z * 0.18), j = hash(x, z) * 0.06 - 0.03;
  const b = G.islands[G.island[i]]?.biome;
  let c, k;
  if (t === T.SAND) { c = C('#e8d4a0').lerp(C('#f2e3b6'), n); k = 0; }
  else if (t === T.GRASS) {
    const pal = { tropical: ['#5fb954', '#8ccf5f'], highland: ['#6f9f55', '#90b468'], meadow: ['#93c85c', '#b9d86f'], islet: ['#63bd56', '#8fd162'] }[b] || ['#79b85a', '#9dcc66'];
    c = C(pal[0]).lerp(C(pal[1]), n); k = 1;
  } else if (t === T.HILL) { c = C('#93a06a').lerp(C('#a89f86'), n); k = 2; }
  else if (t === T.MOUNT) { c = C('#8b8781').lerp(C('#aaa59d'), n); k = 3; }
  else if (t === T.SHALLOW) { c = C('#d5c08e').lerp(C('#b9ab84'), Math.min(1, G.waterDist[i] / 4)); k = 4; }
  else { c = C('#7f8a78'); k = 4; }
  c.offsetHSL(0, 0, j);
  return [c, k];
}
function hash(x, z) { let h = (x * 374761393 + z * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function buildTerrain() {
  const N = G.N, NN = N * N;
  tnoise = makeNoise(mulberry32(G.seed + 7));
  terrainGeo = new THREE.BufferGeometry();
  terrainGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NN * 18), 3));
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NN * 18), 3));
  terrainGeo.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(NN * 6), 1));
  baseCol = new Float32Array(NN * 3); kindArr = new Uint8Array(NN);
  for (let i = 0; i < NN; i++) { const [c, k] = tileStyle(i); baseCol[i * 3] = c.r; baseCol[i * 3 + 1] = c.g; baseCol[i * 3 + 2] = c.b; kindArr[i] = k; }
  updateTerrain(0, 0, N - 1, N - 1);
  for (let i = 0; i < NN; i++) repaintTile(i, true);
  terrainGeo.attributes.color.needsUpdate = true; terrainGeo.attributes.aKind.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uFog: U.fog, uSnow: U.snow, uTint: U.tint, uMap: U.map, uFogCol: U.fogCol });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aKind; varying float vKind; varying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind=aKind; vW=(modelMatrix*vec4(transformed,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D uFog; uniform float uSnow, uMap; uniform vec3 uTint, uFogCol; varying float vKind; varying vec3 vW;
      float th2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float gk = 1.-step(.5,abs(vKind-1.));
        diffuseColor.rgb *= mix(vec3(1.), uTint, gk);
        diffuseColor.rgb *= .965 + th2(floor(vW.xz*3.))*.07;
        float sk = uSnow*step(.06,vW.y)*(vKind<4.5 ? (vKind>3.5 ? 0. : .88) : .45);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.92,.95,.99), sk);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.95,.97,1.), smoothstep(2.3,2.9,vW.y));`)
      .replace('#include <fog_fragment>', `float fv=smoothstep(.12,.88,texture2D(uFog,(vW.xz+uMap*.5)/uMap).r);
        gl_FragColor.rgb=mix(uFogCol*(.9+.1*th2(floor(vW.xz*.4))), gl_FragColor.rgb, fv);
        #include <fog_fragment>`);
  };
  const mesh = new THREE.Mesh(terrainGeo, mat); mesh.receiveShadow = true; mesh.castShadow = true; scene.add(mesh);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(N + 600, N + 600), new THREE.MeshBasicMaterial({ color: '#16303f' }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -1.7; scene.add(floor);
}
export function updateTerrain(x0, z0, x1, z1) {
  const N = G.N, H = G.H, p = terrainGeo.attributes.position.array;
  x0 = Math.max(0, x0); z0 = Math.max(0, z0); x1 = Math.min(N - 1, x1); z1 = Math.min(N - 1, z1);
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const k = (z * N + x) * 18, a = x - H, b = a + 1, c = z - H, d = c + 1;
    const h00 = ch(x, z), h10 = ch(x + 1, z), h01 = ch(x, z + 1), h11 = ch(x + 1, z + 1);
    p[k] = a; p[k + 1] = h00; p[k + 2] = c; p[k + 3] = a; p[k + 4] = h01; p[k + 5] = d; p[k + 6] = b; p[k + 7] = h10; p[k + 8] = c;
    p[k + 9] = b; p[k + 10] = h10; p[k + 11] = c; p[k + 12] = a; p[k + 13] = h01; p[k + 14] = d; p[k + 15] = b; p[k + 16] = h11; p[k + 17] = d;
  }
  terrainGeo.attributes.position.needsUpdate = true;
  terrainGeo.computeVertexNormals(); terrainGeo.computeBoundingSphere();
}
const PATH_C = C('#d6bf8c'), ROAD_C = C('#b8b3a9');
export function repaintTile(i, quiet) {
  const col = terrainGeo.attributes.color.array, kd = terrainGeo.attributes.aKind.array;
  let r = baseCol[i * 3], g = baseCol[i * 3 + 1], b = baseCol[i * 3 + 2], k = kindArr[i];
  if (G.road[i]) { const c = G.road[i] === 2 ? ROAD_C : PATH_C; const j = hash(i, 3) * 0.04; r = c.r + j; g = c.g + j; b = c.b + j; k = 5; }
  for (let v = 0; v < 6; v++) { col[i * 18 + v * 3] = r; col[i * 18 + v * 3 + 1] = g; col[i * 18 + v * 3 + 2] = b; kd[i * 6 + v] = k; }
  if (!quiet) { terrainGeo.attributes.color.needsUpdate = true; terrainGeo.attributes.aKind.needsUpdate = true; }
}
export function tileColorHex(i) { return [baseCol[i * 3], baseCol[i * 3 + 1], baseCol[i * 3 + 2]]; }

// ───────────── water
function buildWater() {
  const N = G.N, geo = new THREE.PlaneGeometry(N + 300, N + 300, 230, 230); geo.rotateX(-Math.PI / 2);
  waterMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: U.time, uDepth: U.depth, uFog: U.fog, uMap: U.map, uFogCol: U.fogCol,
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: C('#ffffff') }, uSky: { value: C('#bfe3f5') },
      uShallow: { value: C('#4fd0c4') }, uDeep: { value: C('#1a5f93') }, uLight: { value: 1 },
      uFogColor: { value: C('#a8d8ef') }, uFogNear: { value: 80 }, uFogFar: { value: 240 }, uRain: { value: 0 } },
    vertexShader: `uniform float uTime,uMap; uniform sampler2D uDepth; varying vec3 vW; varying float vFD; varying vec2 vUv;
      void main(){ vec4 w=modelMatrix*vec4(position,1.); vUv=(w.xz+uMap*.5)/uMap;
        float d=texture2D(uDepth,vUv).r; float a=.045*(.35+.65*d);
        w.y+=(sin(w.x*.7+uTime*1.2)+sin(w.z*.83-uTime*1.05)*.8+sin((w.x+w.z)*1.6+uTime*2.2)*.35)*a;
        vW=w.xyz; vec4 mv=viewMatrix*w; vFD=-mv.z; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform float uTime,uLight,uFogNear,uFogFar,uRain; uniform sampler2D uDepth,uFog; uniform vec3 uSunDir,uSunCol,uSky,uShallow,uDeep,uFogColor,uFogCol;
      varying vec3 vW; varying float vFD; varying vec2 vUv;
      void main(){
        vec3 n=normalize(cross(dFdx(vW),dFdy(vW))); if(n.y<0.) n=-n;
        n=normalize(n+vec3(sin(vW.x*3.3+uTime*2.1)*cos(vW.z*2.9-uTime*1.6)*.07,0.,cos(vW.x*2.1-uTime*1.4+vW.z*1.3)*.06));
        float d=texture2D(uDepth,vUv).r;
        vec3 col=mix(uShallow,uDeep,smoothstep(.04,.75,d));
        float edge=1.-smoothstep(.0,.1,d);
        float bands=smoothstep(.82,1.,sin(d*55.-uTime*1.7)*.5+.5)*(1.-smoothstep(.06,.22,d));
        float foam=clamp(edge*.85+bands*.55,0.,1.);
        vec3 V=normalize(cameraPosition-vW);
        float diff=.62+.38*max(dot(n,uSunDir),0.);
        float spec=pow(max(dot(reflect(-uSunDir,n),V),0.),70.)*1.4*(1.-uRain);
        float fres=pow(1.-max(dot(n,V),0.),3.);
        col=col*diff*uLight+uSky*fres*.4*uLight+uSunCol*spec;
        col=mix(col,vec3(.97)*uLight,foam*.8);
        float alpha=mix(.5,.93,smoothstep(0.,.45,d)); alpha=max(alpha,foam*.9);
        float fv=smoothstep(.12,.88,texture2D(uFog,vUv).r);
        col=mix(uFogCol,col,fv); alpha=mix(1.,alpha,fv);
        col=mix(col,uFogColor,smoothstep(uFogNear,uFogFar,vFD));
        gl_FragColor=vec4(col,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const w = new THREE.Mesh(geo, waterMat); w.renderOrder = 1; scene.add(w);
}

// ───────────── geometry helpers
function part(geo, color, o = {}) {
  let g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...(o.p || [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.r || [0, 0, 0]))), new THREE.Vector3(...(o.s || [1, 1, 1])));
  g.applyMatrix4(m);
  const n = g.attributes.position.count, col = new Float32Array(n * 3), gl = new Float32Array(n), c = C(color);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; gl[i] = o.glow || 0; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('glow', new THREE.BufferAttribute(gl, 1));
  return g;
}
const merge = parts => { const g = mergeGeometries(parts); g.computeBoundingBox(); g.computeBoundingSphere(); return g; };
function prismGeo(w, h, d) {
  const x0 = -w / 2, x1 = w / 2, z0 = -d / 2, z1 = d / 2;
  const A = [x0, 0, z0], B = [x0, 0, z1], Cc = [x0, h, 0], D = [x1, 0, z0], E = [x1, 0, z1], F = [x1, h, 0];
  const t = [A, B, Cc, D, F, E, A, Cc, F, A, F, D, B, E, F, B, F, Cc, A, D, E, A, E, B].flat();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3)); g.computeVertexNormals(); return g;
}
// building-part shorthands, y is the bottom of the part
const box = (w, h, d, x, y, z, c, o = {}) => part(new THREE.BoxGeometry(w, h, d), c, { p: [x, y + h / 2, z], r: o.r, glow: o.glow });
const cyl = (rt, rb, h, seg, x, y, z, c, o = {}) => part(new THREE.CylinderGeometry(rt, rb, h, seg), c, { p: [x, y + h / 2, z], r: o.r, glow: o.glow });
const cone = (r, h, seg, x, y, z, c, o = {}) => part(new THREE.ConeGeometry(r, h, seg), c, { p: [x, y + h / 2, z], r: o.r || [0, seg === 4 ? Math.PI / 4 : 0, 0], glow: o.glow });
const prism = (w, h, d, x, y, z, c, ry = 0) => part(prismGeo(w, h, d), c, { p: [x, y, z], r: [0, ry, 0] });
const ico = (r, x, y, z, c, s = [1, 1, 1], det = 0) => part(new THREE.IcosahedronGeometry(r, det), c, { p: [x, y, z], s });
const win = (w, h, x, y, z, ry = 0) => box(w, h, 0.03, x, y, z, '#3a3022', { glow: 1, r: [0, ry, 0] });
const COL = { wall: '#dcc59b', straw: '#cfa548', dark: '#5b4330', wood: '#a9764a', woodD: '#7e5634', roof: '#b5573e', slate: '#5f6672', stone: '#a8a196', stoneD: '#8d8780', plaster: '#efe4cf', gold: '#e3b53b' };

// ───────────── building models (front faces +z)
const MODELS = {
  house(l) {
    if (l === 0) return [cyl(0.3, 0.33, 0.3, 8, 0, 0, 0, COL.wall), cone(0.44, 0.38, 8, 0, 0.3, 0, COL.straw), box(0.12, 0.2, 0.04, 0, 0, 0.31, COL.dark), win(0.1, 0.08, 0.3, 0.13, 0, Math.PI / 2)];
    if (l === 1) return [box(0.7, 0.06, 0.6, 0, 0, 0, COL.stone), box(0.66, 0.36, 0.56, 0, 0.06, 0, COL.plaster), prism(0.76, 0.3, 0.66, 0, 0.42, 0, COL.roof),
      box(0.1, 0.26, 0.1, 0.22, 0.5, -0.12, COL.stoneD), box(0.12, 0.22, 0.03, 0, 0.06, 0.28, COL.dark), win(0.12, 0.1, -0.2, 0.2, 0.285), win(0.12, 0.1, 0.2, 0.2, 0.285),
      box(0.68, 0.03, 0.58, 0, 0.42, 0, COL.woodD)];
    return [box(0.78, 0.1, 0.66, 0, 0, 0, COL.stone), box(0.72, 0.72, 0.6, 0, 0.1, 0, '#e8dcc4'), box(0.74, 0.04, 0.62, 0, 0.45, 0, COL.woodD), prism(0.82, 0.34, 0.7, 0, 0.82, 0, COL.slate),
      box(0.1, 0.3, 0.1, -0.25, 0.92, -0.1, COL.stoneD), box(0.1, 0.3, 0.1, 0.25, 0.92, -0.1, COL.stoneD), box(0.14, 0.26, 0.03, 0, 0.1, 0.305, COL.dark),
      win(0.12, 0.12, -0.2, 0.2, 0.305), win(0.12, 0.12, 0.2, 0.2, 0.305), win(0.12, 0.12, -0.2, 0.56, 0.305), win(0.12, 0.12, 0.2, 0.56, 0.305), win(0.12, 0.12, 0, 0.56, 0.305)];
  },
  center(l) {
    if (l === 0) {
      const p = [];
      for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; p.push(box(0.12, 0.08, 0.12, Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3, '#8d9096', { r: [0, a, 0] })); }
      p.push(cyl(0.04, 0.04, 0.42, 6, 0, 0.04, 0, '#6b4a32', { r: [Math.PI / 2, 0, 0.6] }), cyl(0.04, 0.04, 0.42, 6, 0, 0.04, 0, '#6b4a32', { r: [Math.PI / 2, 0, -0.6] }));
      p.push(cone(0.46, 0.62, 4, -0.45, 0, -0.42, '#cdb88c'), box(0.12, 0.3, 0.02, -0.45, 0, -0.08, COL.dark));
      p.push(box(0.2, 0.2, 0.2, 0.55, 0, -0.5, '#b0875a'), box(0.18, 0.18, 0.18, 0.55, 0.2, -0.5, '#c49565'), box(0.2, 0.2, 0.2, 0.3, 0, -0.62, '#b0875a'));
      for (let k = 0; k < 5; k++) p.push(cyl(0.05, 0.05, 0.5, 6, -0.55, k > 2 ? 0.08 : 0, 0.35 + (k % 3) * 0.1, '#8a5a36', { r: [0, 0, Math.PI / 2] }));
      return p;
    }
    if (l === 1) return [box(1.62, 0.08, 1.32, 0, 0, 0, COL.stone), box(1.42, 0.55, 1.1, 0, 0.08, 0, '#b08254'), box(1.46, 0.05, 1.14, 0, 0.4, 0, COL.woodD),
      prism(1.58, 0.46, 1.3, 0, 0.63, 0, '#9b4b35'), box(0.24, 0.34, 0.04, 0, 0.08, 0.56, COL.dark), win(0.16, 0.12, -0.45, 0.25, 0.555), win(0.16, 0.12, 0.45, 0.25, 0.555),
      cyl(0.02, 0.02, 1.1, 6, 0.62, 0.1, 0.5, '#6b4a32'), box(0.28, 0.16, 0.02, 0.77, 0.98, 0.5, '#c0533f')];
    return [box(1.86, 0.1, 1.56, 0, 0, 0, '#b9b2a6'), box(1.52, 0.72, 1.16, 0, 0.1, 0, '#e6dccb'), prism(1.62, 0.36, 1.26, 0, 0.82, 0, COL.slate),
      box(0.46, 1.35, 0.46, 0, 0.1, -0.2, '#e6dccb'), cone(0.4, 0.5, 4, 0, 1.45, -0.2, COL.slate), box(0.2, 0.2, 0.02, 0, 1.12, 0.035, '#f6f0df', { glow: 0.6 }),
      ...[-0.55, -0.2, 0.2, 0.55].map(x => cyl(0.05, 0.05, 0.62, 8, x, 0.1, 0.66, '#f3ecdc')), box(1.3, 0.06, 0.2, 0, 0.72, 0.66, '#e6dccb'),
      box(0.26, 0.38, 0.04, 0, 0.1, 0.585, COL.dark), win(0.14, 0.14, -0.52, 0.42, 0.585), win(0.14, 0.14, 0.52, 0.42, 0.585), win(0.14, 0.14, -0.25, 0.42, 0.585), win(0.14, 0.14, 0.25, 0.42, 0.585)];
  },
  storehouse(l) {
    if (l === 0) return [box(1.5, 0.6, 1.15, 0, 0, 0, COL.wood), prism(1.62, 0.42, 1.3, 0, 0.6, 0, '#8a5236'), box(0.42, 0.42, 0.04, 0, 0, 0.58, COL.dark),
      box(0.2, 0.2, 0.2, 0.6, 0, 0.75, '#c49565'), box(0.2, 0.2, 0.2, -0.62, 0, 0.72, '#b0875a'), box(0.16, 0.16, 0.16, -0.62, 0.2, 0.72, '#c49565')];
    return [box(1.76, 0.12, 1.46, 0, 0, 0, COL.stone), box(1.62, 0.82, 1.32, 0, 0.12, 0, '#c49565'), box(1.66, 0.05, 1.36, 0, 0.5, 0, COL.woodD), prism(1.74, 0.5, 1.44, 0, 0.94, 0, '#6b4a3a'),
      box(0.4, 0.5, 0.04, -0.35, 0.12, 0.67, COL.dark), box(0.4, 0.5, 0.04, 0.35, 0.12, 0.67, COL.dark),
      cyl(0.1, 0.1, 0.24, 8, 0.75, 0, 0.82, '#8a5a36'), cyl(0.1, 0.1, 0.24, 8, 0.55, 0, 0.85, '#8a5a36'), box(0.22, 0.22, 0.22, -0.75, 0, 0.8, '#b0875a')];
  },
  farm(l) {
    const p = [box(2.86, 0.12, 2.86, 0, -0.08, 0, '#87633f')];
    for (let r = 0; r < 5; r++) p.push(box(2.7, 0.03, 0.12, 0, 0.02, -1.04 + r * 0.52, '#6f5034'));
    const posts = l === 0 ? [[-1.42, -1.42], [1.42, -1.42], [-1.42, 1.42], [1.42, 1.42]] : [];
    if (l >= 1) { for (let k = -1.4; k <= 1.41; k += 0.35) posts.push([k, -1.42], [k, 1.42], [-1.42, k], [1.42, k]); p.push(box(0.1, 0.03, 2.8, 1.25, 0.03, 0, '#6fb6d8')); }
    for (const [x, z] of posts) p.push(box(0.05, 0.22, 0.05, x, 0, z, '#b0875a'));
    if (l >= 1) for (const s of [-1, 1]) { p.push(box(2.86, 0.03, 0.03, 0, 0.15, s * 1.42, '#c49565'), box(0.03, 0.03, 2.86, s * 1.42, 0.15, 0, '#c49565')); }
    if (l >= 2) p.push(cyl(0.17, 0.27, 1.25, 8, -1.12, 0, -1.12, '#ece3d2'), cone(0.25, 0.32, 8, -1.12, 1.25, -1.12, '#9b4b35'), box(0.1, 0.18, 0.03, -1.12, 0, -0.85, COL.dark));
    return p;
  },
  fishery(l) {
    const p = [box(0.5, 0.36, 0.42, 0, 0, -0.16, COL.wood), prism(0.6, 0.22, 0.52, 0, 0.36, -0.16, '#6f8f9a'), box(0.1, 0.18, 0.03, 0, 0, 0.055, COL.dark),
      box(0.3, 0.05, l ? 1.3 : 0.95, 0.12, 0.1, l ? 0.6 : 0.42, '#b08a5c'), cyl(0.03, 0.03, 0.6, 6, 0.0, -0.45, l ? 1.2 : 0.85, COL.woodD), cyl(0.03, 0.03, 0.6, 6, 0.25, -0.45, l ? 1.2 : 0.85, COL.woodD),
      box(0.02, 0.3, 0.02, -0.33, 0, 0.12, COL.woodD), box(0.02, 0.3, 0.02, -0.33, 0, -0.12, COL.woodD), box(0.02, 0.02, 0.26, -0.33, 0.28, 0, COL.woodD),
      box(0.04, 0.08, 0.02, -0.33, 0.2, 0.05, '#7aa6c2'), box(0.04, 0.08, 0.02, -0.33, 0.2, -0.05, '#7aa6c2')];
    if (l) p.push(box(0.6, 0.05, 0.3, 0.12, 0.1, 1.15, '#b08a5c'), prism(0.5, 0.12, 0.2, -0.3, 0.0, 0.9, '#c0533f', Math.PI / 2), box(0.18, 0.18, 0.18, 0.2, 0.15, 0.15, '#c49565'));
    return p;
  },
  sawmill(l) {
    const p = [];
    if (l === 0) { for (const [x, z] of [[-0.6, -0.45], [0.6, -0.45], [-0.6, 0.45], [0.6, 0.45]]) p.push(box(0.07, 0.55, 0.07, x, 0, z, COL.woodD));
      p.push(prism(1.45, 0.3, 1.1, 0, 0.55, 0, '#8a5236'), box(0.9, 0.12, 0.3, 0, 0.2, 0, '#c49565'), box(0.06, 0.3, 0.06, 0, 0.3, 0, '#8d9096')); }
    else p.push(box(1.4, 0.62, 1.05, 0, 0, -0.1, COL.wood), prism(1.52, 0.38, 1.2, 0, 0.62, -0.1, '#6b4a3a'), box(0.4, 0.4, 0.04, 0, 0, 0.43, COL.dark), win(0.15, 0.12, -0.45, 0.3, 0.435), win(0.15, 0.12, 0.45, 0.3, 0.435),
      cyl(0.32, 0.32, 0.08, 10, 0.75, 0.05, -0.1, COL.woodD, { r: [0, 0, Math.PI / 2] }));
    for (let k = 0; k < 4; k++) p.push(cyl(0.06, 0.06, 0.6, 6, -0.75, k > 1 ? 0.1 : 0, 0.65 + (k % 2) * 0.13, '#8a5a36', { r: [Math.PI / 2, 0, 0] }));
    p.push(box(0.4, 0.06, 0.2, 0.55, 0, 0.72, '#d2a26b'), box(0.4, 0.06, 0.2, 0.55, 0.06, 0.72, '#dcb07a'));
    return p;
  },
  smithy(l) {
    const p = [box(1.25, 0.55, 1.0, 0, 0, -0.1, '#9b958c'), prism(1.36, 0.34, 1.12, 0, 0.55, -0.1, '#5a4a42'), box(0.26, 0.85, 0.26, -0.4, 0.2, -0.35, '#7d7670'),
      box(0.32, 0.2, 0.03, 0.15, 0.06, 0.405, '#3a2a20', { glow: 2 }), box(0.2, 0.12, 0.1, 0.55, 0, 0.65, '#3d4047'), box(0.08, 0.08, 0.06, 0.55, 0.12, 0.65, '#3d4047')];
    if (l) p.push(box(0.26, 0.85, 0.26, 0.4, 0.2, -0.35, '#7d7670'), box(1.0, 0.04, 0.4, 0, 0.42, 0.55, '#6b4a3a'), box(0.05, 0.42, 0.05, -0.45, 0, 0.72, COL.woodD), box(0.05, 0.42, 0.05, 0.45, 0, 0.72, COL.woodD));
    return p;
  },
  bakery(l) {
    const p = [box(0.6, 0.4, 0.52, 0, 0, -0.05, '#e7d6bb'), prism(0.68, 0.25, 0.6, 0, 0.4, -0.05, COL.roof), box(0.1, 0.28, 0.1, -0.2, 0.45, -0.15, COL.stoneD),
      box(0.12, 0.2, 0.03, -0.12, 0, 0.215, COL.dark), cyl(0.12, 0.16, 0.2, 8, 0.2, 0, 0.32, '#b0675a'), box(0.08, 0.07, 0.02, 0.2, 0.04, 0.44, '#2a1a10', { glow: 2 }), win(0.1, 0.08, 0.13, 0.22, 0.215)];
    if (l) p.push(box(0.3, 0.3, 0.3, -0.32, 0, 0.25, '#e7d6bb'), prism(0.34, 0.14, 0.34, -0.32, 0.3, 0.25, COL.roof, Math.PI / 2));
    return p;
  },
  school(l) {
    if (l === 0) return [box(1.32, 0.5, 0.9, 0, 0, -0.1, '#d9c8a6'), prism(1.42, 0.36, 1.02, 0, 0.5, -0.1, '#6b5a8c'), box(0.26, 0.45, 0.26, 0, 0.6, -0.1, '#d9c8a6'),
      cone(0.24, 0.3, 4, 0, 1.05, -0.1, '#6b5a8c'), box(0.2, 0.3, 0.04, 0, 0, 0.36, COL.dark), win(0.16, 0.14, -0.4, 0.2, 0.355), win(0.16, 0.14, 0.4, 0.2, 0.355),
      box(0.04, 0.25, 0.04, -0.75, 0, 0.6, COL.woodD), box(0.04, 0.25, 0.04, -0.45, 0, 0.6, COL.woodD), box(0.36, 0.04, 0.04, -0.6, 0.2, 0.6, COL.woodD)];
    return [box(1.6, 0.1, 1.3, 0, 0, 0, COL.stone), box(1.4, 0.65, 0.95, 0, 0.1, -0.1, '#e6dccb'), prism(1.5, 0.3, 1.05, 0, 0.75, -0.1, COL.slate),
      cyl(0.32, 0.36, 0.3, 10, 0, 0.75, -0.1, '#e6dccb'), part(new THREE.SphereGeometry(0.33, 10, 6, 0, 6.283, 0, 1.57), '#7f8fa6', { p: [0, 1.05, -0.1] }),
      ...[-0.5, -0.17, 0.17, 0.5].map(x => cyl(0.045, 0.045, 0.55, 8, x, 0.1, 0.5, '#f3ecdc')), box(1.2, 0.06, 0.16, 0, 0.65, 0.5, '#e6dccb'),
      box(0.22, 0.32, 0.04, 0, 0.1, 0.385, COL.dark), win(0.12, 0.16, -0.35, 0.3, 0.385), win(0.12, 0.16, 0.35, 0.3, 0.385)];
  },
  temple(l) {
    if (l === 0) return [box(1.4, 0.14, 1.4, 0, 0, 0, '#b9b2a6'), box(1.1, 0.1, 1.1, 0, 0.14, 0, '#c9c2b6'), box(0.26, 1.0, 0.26, 0, 0.24, 0, '#ddd5c6'),
      cone(0.2, 0.25, 4, 0, 1.24, 0, COL.gold), ...[[-0.45, 0.45], [0.45, 0.45], [-0.45, -0.45], [0.45, -0.45]].flatMap(([x, z]) => [cyl(0.06, 0.08, 0.28, 8, x, 0.24, z, '#8d8780'), box(0.08, 0.08, 0.08, x, 0.52, z, '#ff9a40', { glow: 2.5 })])];
    const p = [box(1.8, 0.14, 1.8, 0, 0, 0, '#b9b2a6'), box(1.6, 0.12, 1.6, 0, 0.14, 0, '#d4cdc0'), box(1.1, 0.7, 1.0, 0, 0.26, -0.1, '#efe8da'),
      box(1.5, 0.08, 1.4, 0, 0.96, 0, '#e6dccb'), prism(1.5, 0.35, 1.4, 0, 1.04, 0, '#c9c0ae', Math.PI / 2), box(0.24, 0.4, 0.04, 0, 0.26, 0.405, '#3a2a20', { glow: 1 })];
    for (const x of [-0.65, -0.22, 0.22, 0.65]) for (const z of [0.6, -0.6]) p.push(cyl(0.06, 0.07, 0.7, 8, x, 0.26, z, '#f3ecdc'));
    p.push(box(0.12, 0.12, 0.12, 0, 1.36, 0, COL.gold));
    return p;
  },
  tavern() {
    return [box(1.3, 0.48, 1.0, 0, 0, -0.1, '#c9a77a'), box(1.42, 0.42, 1.12, 0, 0.48, -0.1, '#ece0c8'), box(1.46, 0.04, 1.16, 0, 0.48, -0.1, COL.woodD), prism(1.52, 0.42, 1.22, 0, 0.9, -0.1, '#7b3f2f'),
      box(0.1, 0.3, 0.1, 0.45, 1.0, -0.3, COL.stoneD), box(0.22, 0.32, 0.04, -0.2, 0, 0.41, COL.dark), win(0.18, 0.14, 0.3, 0.18, 0.405), win(0.14, 0.12, -0.4, 0.62, 0.465), win(0.14, 0.12, 0.05, 0.62, 0.465), win(0.14, 0.12, 0.45, 0.62, 0.465),
      box(0.04, 0.5, 0.04, 0.68, 0, 0.6, COL.woodD), box(0.3, 0.04, 0.04, 0.55, 0.48, 0.6, COL.woodD), box(0.22, 0.16, 0.03, 0.55, 0.3, 0.6, '#d9a92e'),
      cyl(0.09, 0.09, 0.2, 8, -0.6, 0, 0.62, '#8a5a36'), cyl(0.09, 0.09, 0.2, 8, -0.4, 0, 0.7, '#8a5a36')];
  },
  market(l) {
    const p = [], cols = ['#d4564a', '#e3b53b', '#3f8fbf', '#5fbf8a'];
    const stall = (x, z, c, ry) => { const cs = Math.cos(ry), sn = Math.sin(ry), q = (a, b) => [x + a * cs + b * sn, z - a * sn + b * cs];
      for (const [a, b] of [[-0.25, -0.2], [0.25, -0.2], [-0.25, 0.2], [0.25, 0.2]]) { const [px, pz] = q(a, b); p.push(box(0.04, 0.48, 0.04, px, 0, pz, COL.woodD)); }
      p.push(part(new THREE.BoxGeometry(0.62, 0.03, 0.55), c, { p: [x, 0.5, z], r: [0.15, ry, 0] }), part(new THREE.BoxGeometry(0.5, 0.18, 0.14), COL.wood, { p: [q(0, 0.17)[0], 0.09, q(0, 0.17)[1]], r: [0, ry, 0] })); };
    stall(-0.45, -0.4, cols[0], 0); stall(0.45, -0.4, cols[1], 0); stall(-0.45, 0.45, cols[2], Math.PI); if (l) stall(0.45, 0.45, cols[3], Math.PI);
    p.push(box(0.2, 0.2, 0.2, 0.5, 0, 0.5, '#c49565'), cyl(0.09, 0.09, 0.2, 8, 0.2, 0, 0.05, '#8a5a36'));
    if (l) p.push(cyl(0.04, 0.04, 0.9, 6, 0, 0, 0, COL.woodD), cone(0.5, 0.3, 8, 0, 0.8, 0, '#f0ead8'));
    return p;
  },
  healer() {
    return [box(0.55, 0.38, 0.48, 0, 0, -0.08, '#e7e0cf'), prism(0.64, 0.24, 0.56, 0, 0.38, -0.08, '#5fa77a'), box(0.12, 0.2, 0.03, 0, 0, 0.165, COL.dark), win(0.1, 0.08, -0.17, 0.2, 0.165),
      box(0.22, 0.05, 0.14, -0.22, 0, 0.32, '#6f5034'), box(0.22, 0.05, 0.14, 0.22, 0, 0.32, '#6f5034'), ico(0.05, -0.27, 0.08, 0.32, '#5fbf8a'), ico(0.05, -0.17, 0.08, 0.32, '#8fd16a'), ico(0.05, 0.22, 0.08, 0.32, '#c08ad0')];
  },
  well() {
    return [cyl(0.22, 0.24, 0.25, 10, 0, 0, 0, '#9c968c'), cyl(0.18, 0.18, 0.02, 10, 0, 0.2, 0, '#4aa6d4'), box(0.04, 0.5, 0.04, -0.2, 0.05, 0, COL.woodD), box(0.04, 0.5, 0.04, 0.2, 0.05, 0, COL.woodD),
      prism(0.5, 0.16, 0.34, 0, 0.55, 0, '#9b4b35', Math.PI / 2), box(0.42, 0.02, 0.02, 0, 0.45, 0, COL.woodD), cyl(0.04, 0.035, 0.07, 6, 0.05, 0.3, 0, '#8a5a36')];
  },
  watchtower() {
    const p = [];
    for (const [x, z] of [[-0.24, -0.24], [0.24, -0.24], [-0.24, 0.24], [0.24, 0.24]]) p.push(box(0.06, 1.6, 0.06, x, 0, z, COL.woodD));
    p.push(box(0.64, 0.06, 0.64, 0, 1.6, 0, COL.wood), box(0.64, 0.14, 0.03, 0, 1.66, 0.31, COL.wood), box(0.64, 0.14, 0.03, 0, 1.66, -0.31, COL.wood), box(0.03, 0.14, 0.64, 0.31, 1.66, 0, COL.wood), box(0.03, 0.14, 0.64, -0.31, 1.66, 0, COL.wood),
      box(0.04, 0.3, 0.04, -0.28, 1.66, -0.28, COL.woodD), box(0.04, 0.3, 0.04, 0.28, 1.66, 0.28, COL.woodD), box(0.04, 0.3, 0.04, -0.28, 1.66, 0.28, COL.woodD), box(0.04, 0.3, 0.04, 0.28, 1.66, -0.28, COL.woodD),
      cone(0.52, 0.42, 4, 0, 1.96, 0, '#9b4b35'), box(0.06, 0.08, 0.06, 0.22, 1.72, 0.22, '#ff9a40', { glow: 2.5 }), box(0.5, 0.04, 0.04, 0, 0.6, 0.24, COL.woodD), box(0.5, 0.04, 0.04, 0, 0.6, -0.24, COL.woodD));
    return p;
  },
  dock() {
    const p = [box(0.7, 0.07, 1.95, -0.2, 0.12, 0.1, '#b08a5c'), box(1.2, 0.07, 0.5, 0.15, 0.12, 0.85, '#b08a5c')];
    for (const [x, z] of [[-0.5, -0.8], [0.1, -0.8], [-0.5, 0.2], [0.1, 0.2], [-0.5, 1.05], [0.7, 1.05], [0.7, 0.65]]) p.push(cyl(0.04, 0.04, 0.9, 6, x, -0.7, z, COL.woodD));
    p.push(box(0.2, 0.2, 0.2, -0.3, 0.19, -0.6, '#c49565'), cyl(0.08, 0.08, 0.2, 8, -0.05, 0.19, -0.35, '#8a5a36'), box(0.05, 0.9, 0.05, 0.6, 0.19, -0.5, COL.woodD), box(0.5, 0.05, 0.05, 0.4, 1.05, -0.5, COL.woodD));
    return p;
  },
  garden() {
    const p = [box(0.86, 0.04, 0.86, 0, 0, 0, '#7a5a3c')];
    for (const s of [-1, 1]) { p.push(box(0.86, 0.14, 0.1, 0, 0.02, s * 0.38, '#4f8a45'), box(0.1, 0.14, 0.66, s * 0.38, 0.02, 0, '#4f8a45')); }
    const fl = ['#e86a8a', '#f2c94c', '#ffffff', '#b07ad0', '#ef8d4c'];
    for (let k = 0; k < 9; k++) p.push(box(0.06, 0.06, 0.06, -0.2 + (k % 3) * 0.2, 0.05, -0.2 + Math.floor(k / 3) * 0.2, fl[k % 5]));
    p.push(cyl(0.025, 0.03, 0.25, 6, 0.0, 0.04, 0.0, '#7a5233'), ico(0.13, 0, 0.36, 0, '#5fae55'));
    return p;
  },
  statue() {
    return [box(0.5, 0.32, 0.5, 0, 0, 0, '#b9b2a6'), box(0.56, 0.05, 0.56, 0, 0.32, 0, '#cfc8bb'), cyl(0.08, 0.12, 0.42, 8, 0, 0.37, 0, '#b08d57'),
      ico(0.075, 0, 0.87, 0, '#b08d57', [1, 1, 1], 1), part(new THREE.BoxGeometry(0.04, 0.28, 0.04), '#b08d57', { p: [0.12, 0.85, 0], r: [0, 0, -0.4] }), box(0.03, 0.18, 0.03, 0.19, 0.95, 0, COL.gold)];
  },
};
const SCAFFOLD = new Map();
function scaffoldGeo(w) {
  if (SCAFFOLD.has(w)) return SCAFFOLD.get(w);
  const p = [], e = w * 0.46, h = 0.55 + w * 0.2;
  for (const [x, z] of [[-e, -e], [e, -e], [-e, e], [e, e]]) p.push(box(0.05, h, 0.05, x, 0, z, '#c49565'));
  p.push(box(w * 0.94, 0.03, w * 0.94, 0, 0, 0, '#b89a6a'));
  for (const s of [-1, 1]) { p.push(box(w * 0.94, 0.04, 0.04, 0, h * 0.6, s * e, '#c49565'), box(0.04, 0.04, w * 0.94, s * e, h * 0.6, 0, '#c49565')); }
  const g = merge(p); SCAFFOLD.set(w, g); return g;
}
export function buildingGeo(type, level) {
  const k = type + level; if (bGeoCache.has(k)) return bGeoCache.get(k);
  const g = merge(MODELS[type](level)); bGeoCache.set(k, g); return g;
}

// ───────────── building visuals
let flameMat;
export function buildingVisual(b) {
  if (b.mesh) scene.remove(b.mesh);
  const grp = new THREE.Group(), geo = buildingGeo(b.type, b.level);
  const body = new THREE.Mesh(geo, bMat); body.castShadow = body.receiveShadow = true; grp.add(body);
  const cx = tw(b.x + (b.w - 1) / 2), cz = tw(b.z + (b.h - 1) / 2);
  grp.position.set(cx, b.y, cz); grp.rotation.y = b.rot * Math.PI / 2;
  b.mesh = grp; b.body = body; b.height = geo.boundingBox.max.y;
  if (!b.built) body.scale.y = Math.max(0.03, b.progress);
  setScaffold(b, !b.built || b.upgrading);
  if (b.type === 'center' && b.level === 0) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.34, 6), flameMat); f.position.y = 0.2; grp.add(f); b.flame = f;
    const L = new THREE.PointLight(0xff9a40, 2, 10, 1.6); L.position.y = 0.7; grp.add(L); b.light = L;
  }
  if (b.type === 'farm' && b.level >= 2) {
    const bl = new THREE.Mesh(merge([box(0.06, 1.1, 0.02, 0, -0.55, 0, '#efe6d4'), box(1.1, 0.06, 0.02, -0.55, -0.03, 0, '#efe6d4')].map(g => g)), bMat);
    bl.position.set(-1.12, 1.18, -0.82); grp.add(bl); b.blades = bl;
  }
  scene.add(grp);
}
export function setScaffold(b, on) {
  if (on && !b.scaffold) { const s = new THREE.Mesh(scaffoldGeo(Math.max(b.w, b.h)), bMat); s.castShadow = true; b.mesh.add(s); b.scaffold = s; }
  if (!on && b.scaffold) { b.mesh.remove(b.scaffold); b.scaffold = null; }
}
export function removeBuildingVisual(b) { if (b.mesh) scene.remove(b.mesh); if (b.crops) { for (const s of b.crops) pools.crop.remove(s.slot); b.crops = null; } }

// farm crops: instanced stalks that grow with the crop
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();
export function farmCrops(b) {
  if (!b.crops) {
    b.crops = [];
    for (let r = 0; r < 5; r++) for (let c = 0; c < 7; c++) { const o = { slot: 0, x: -1.05 + c * 0.35, z: -1.04 + r * 0.52, k: 0.8 + hash(r + b.id, c) * 0.4 }; o.slot = pools.crop.add(o); o.slots = { crop: o.slot }; b.crops.push(o); }
  }
  const cx = b.mesh.position.x, cz = b.mesh.position.z, y = b.y, gr = b.crop, winter = seasonIdx() === 3;
  _c.set('#86c24b').lerp(C('#e2c06a'), Math.max(0, (gr - 0.55) / 0.45));
  for (const o of b.crops) {
    const h = winter && gr < 0.05 ? 0.001 : (0.04 + gr * 0.4) * o.k;
    _m.compose(_v.set(cx + o.x, y + 0.04, cz + o.z), _q.identity(), _s.set(0.13, h, 0.17));
    pools.crop.set(o.slot, _m); pools.crop.setColor(o.slot, _c);
  }
}

// ───────────── instanced pools
class Pool {
  constructor(key, geo, mat, max, shadow = true) {
    this.key = key; this.max = max; this.owner = [];
    const m = this.mesh = new THREE.InstancedMesh(geo, mat, max);
    m.count = 0; m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
    scene.add(m);
  }
  add(owner) { if (this.mesh.count >= this.max) return -1; const i = this.mesh.count++; this.owner[i] = owner; this.mesh.setMatrixAt(i, ZERO); this.setColor(i, WHITE); this.dirty = true; return i; }
  set(i, m) { if (i < 0) return; this.mesh.setMatrixAt(i, m); this.dirty = true; }
  setColor(i, c) { if (i < 0) return; this.mesh.setColorAt(i, c); this.cdirty = true; }
  remove(i) {
    if (i < 0) return; const last = --this.mesh.count;
    if (i !== last) {
      this.mesh.getMatrixAt(last, _m); this.mesh.setMatrixAt(i, _m); this.mesh.getColorAt(last, _c); this.mesh.setColorAt(i, _c);
      const o = this.owner[last]; this.owner[i] = o; if (o && o.slots) o.slots[this.key] = i; if (o && o.slot === last && o.slots && o.slots[this.key] === i) o.slot = i;
    }
    this.owner.length = last; this.dirty = this.cdirty = true;
  }
  flush() { if (this.dirty) { this.mesh.instanceMatrix.needsUpdate = true; this.dirty = false; } if (this.cdirty) { this.mesh.instanceColor.needsUpdate = true; this.cdirty = false; } }
}
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0), WHITE = C('#ffffff');
const leafMats = {};
function buildPools() {
  const mv = (o = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, ...o });
  bMat = mv({ side: THREE.DoubleSide });
  bMat.onBeforeCompile = sh => {
    sh.uniforms.uGlow = U.glow;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlowA;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlowA=glow;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow; varying float vGlowA;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.,.66,.32)*vGlowA*max(uGlow, step(1.5,vGlowA)*.8)*1.6;');
  };
  flameMat = new THREE.MeshStandardMaterial({ color: '#ffb347', emissive: '#ff7a1a', emissiveIntensity: 2.4 });
  const plain = mv();
  leafMats.pine = mv({ color: '#ffffff' }); leafMats.broad = mv({ color: '#ffffff' }); leafMats.palm = mv({ color: '#ffffff' });
  const P = (k, parts, mat, max, sh = true) => { pools[k] = new Pool(k, merge(parts), mat, max, sh); };
  const N = G.N, cap = Math.max(4000, Math.round(N * N * 0.16));
  P('trunk', [cyl(0.045, 0.07, 0.3, 6, 0, 0, 0, '#7a5233')], plain, cap);
  P('pine', [cone(0.34, 0.55, 7, 0, 0.22, 0, '#4f9a48'), cone(0.26, 0.45, 7, 0, 0.55, 0, '#58a650'), cone(0.16, 0.32, 7, 0, 0.86, 0, '#63b05a')], leafMats.pine, cap);
  P('broad', [ico(0.34, 0, 0.62, 0, '#ffffff', [1, 1.05, 1]), ico(0.22, 0.13, 0.86, 0.05, '#f2f2f2'), ico(0.2, -0.14, 0.78, -0.08, '#e8e8e8')], leafMats.broad, cap);
  const palmT = [], palmL = [];
  for (let k = 0; k < 4; k++) palmT.push(cyl(0.04 - k * 0.004, 0.05 - k * 0.004, 0.26, 6, k * 0.03, k * 0.25, 0, '#a98a5e', { r: [0, 0, -0.12] }));
  for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283; palmL.push(part(new THREE.BoxGeometry(0.5, 0.02, 0.13), '#ffffff', { p: [0.12 + Math.cos(a) * 0.22, 1.0, Math.sin(a) * 0.22], r: [0, -a, -0.35] })); }
  palmL.push(ico(0.06, 0.12, 1.0, 0, '#6b4a32'));
  P('palmTrunk', palmT, plain, cap / 4); P('palmLeaf', palmL, leafMats.palm, cap / 4);
  P('rock', [ico(0.3, 0, 0.12, 0, '#a3a8ad', [1.1, 0.72, 1]), ico(0.16, 0.22, 0.06, 0.14, '#8a9096')], plain, cap / 3);
  P('oreBits', [box(0.1, 0.12, 0.1, 0.1, 0.22, 0.05, '#b5653a', { r: [0.4, 0.3, 0] }), box(0.08, 0.1, 0.08, -0.12, 0.18, -0.06, '#9c4e2e', { r: [0, 0.6, 0.3] }), box(0.07, 0.07, 0.07, 0.02, 0.28, -0.12, '#c2703f')], plain, cap / 6);
  P('goldBits', [box(0.09, 0.11, 0.09, 0.1, 0.22, 0.05, '#f2c94c', { r: [0.4, 0.3, 0], glow: 0.3 }), box(0.07, 0.09, 0.07, -0.12, 0.18, -0.06, '#e3b53b', { r: [0, 0.6, 0.3] }), box(0.06, 0.06, 0.06, 0.02, 0.28, -0.12, '#ffd970')], mv({ emissive: '#5a4000' }), cap / 8);
  P('bush', [ico(0.25, 0, 0.17, 0, '#3f8a45', [1.15, 0.8, 1.15]), ico(0.15, 0.14, 0.12, 0.08, '#4b9a50')], plain, cap / 3);
  const berries = []; for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283 + 0.3, y = 0.12 + (k % 3) * 0.07, r = 0.26 - (k % 3) * 0.04; berries.push(ico(0.045, Math.cos(a) * r, y, Math.sin(a) * r, '#d8453b')); }
  P('berries', berries, plain, cap / 3, false);
  P('crop', [box(1, 1, 1, 0, 0, 0, '#ffffff')], mv(), 6000);
  P('bridge', [box(1.02, 0.08, 1.02, 0, 0.12, 0, '#b08a5c'), box(1.02, 0.03, 0.06, 0, 0.2, 0.0, '#9b7448'), cyl(0.05, 0.05, 1.0, 6, 0.42, -0.85, 0.42, '#7e5634'), cyl(0.05, 0.05, 1.0, 6, -0.42, -0.85, -0.42, '#7e5634')], plain, 3000);
  // villagers
  const vm = mv();
  P('vBody', [cyl(0.075, 0.105, 0.24, 8, 0, -0.12, 0, '#ffffff')], vm, 600);
  P('vHead', [ico(0.075, 0, 0, 0, '#ffffff', [1, 1, 1], 1)], vm, 600);
  P('vHair', [part(new THREE.SphereGeometry(0.08, 8, 4, 0, 6.283, 0, 1.3), '#ffffff', { p: [0, 0.01, -0.005] })], vm, 600);
  P('vLeg', [box(0.05, 0.12, 0.05, 0, -0.12, 0, '#ffffff')], vm, 1200);
  P('vCarry', [box(0.15, 0.11, 0.11, 0, -0.055, 0, '#ffffff')], vm, 600, false);
  P('vTool', [box(0.022, 0.24, 0.022, 0, -0.12, 0, '#8a5a36'), box(0.08, 0.05, 0.03, 0.03, -0.01, 0, '#8d96a0')], plain, 600, false);
  P('deer', [box(0.13, 0.15, 0.32, 0, 0.2, 0, '#a8744a'), box(0.11, 0.05, 0.28, 0, 0.18, 0, '#d8b48a'), box(0.06, 0.16, 0.06, 0, 0.3, 0.15, '#a8744a', { r: [0.5, 0, 0] }),
    box(0.07, 0.08, 0.12, 0, 0.4, 0.21, '#a8744a'), ...[[-0.04, -0.11], [0.04, -0.11], [-0.04, 0.11], [0.04, 0.11]].map(([x, z]) => box(0.03, 0.2, 0.03, x, 0, z, '#7a5233')),
    box(0.02, 0.12, 0.02, -0.03, 0.46, 0.19, '#e8dcc4', { r: [0, 0, 0.4] }), box(0.02, 0.12, 0.02, 0.03, 0.46, 0.19, '#e8dcc4', { r: [0, 0, -0.4] })], plain, 500);
  P('bird', [part(new THREE.BoxGeometry(0.28, 0.01, 0.07), '#ffffff', { p: [0.13, 0, 0], r: [0, 0, 0.3] }), part(new THREE.BoxGeometry(0.28, 0.01, 0.07), '#ffffff', { p: [-0.13, 0, 0], r: [0, 0, -0.3] }), box(0.05, 0.04, 0.14, 0, -0.02, 0, '#f2f2f2')], plain, 40, false);
  P('ring', [part(new THREE.RingGeometry(0.2, 0.26, 24), '#ffffff', { r: [-Math.PI / 2, 0, 0] })], new THREE.MeshBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: 0.9 }), 400, false);
  pools.ring.mesh.renderOrder = 20;
}

// ───────────── node visuals
const NODE_PARTS = { tree: [['trunk', 'pine'], ['trunk', 'broad'], ['palmTrunk', 'palmLeaf']], rock: [['rock']], ore: [['rock', 'oreBits']], gold: [['rock', 'goldBits']], bush: [['bush', 'berries']] };
const ROCK_TINT = { rock: C('#ffffff'), ore: C('#c9a89a'), gold: C('#e8e0c8') };
export function nodeVisualAdd(n) {
  n.slots = {};
  const parts = NODE_PARTS[n.kind][n.kind === 'tree' ? n.v : 0];
  for (const k of parts) n.slots[k] = pools[k].add(n);
  if (n.slots.rock !== undefined) pools.rock.setColor(n.slots.rock, ROCK_TINT[n.kind]);
  const leaf = n.slots.pine ?? n.slots.broad ?? n.slots.palmLeaf;
  if (leaf !== undefined) { _c.setScalar(0.88 + hash(n.x, n.z) * 0.24); pools[parts[1]].setColor(leaf, _c); }
  nodeVisualUpdate(n);
}
export function nodeVisualUpdate(n) {
  const vis = G.explored[n.z * G.N + n.x] ? 1 : 0;
  const s = n.scale * (0.25 + 0.75 * n.grow) * vis, x = tw(n.x) + n.ox, z = tw(n.z) + n.oz;
  _e.set(0, n.rot, n.shake > 0 ? Math.sin(n.shake * 50) * 0.08 * n.shake : 0);
  _m.compose(_v.set(x, groundY(x, z) - 0.02, z), _q.setFromEuler(_e), _s.set(s, s, s));
  for (const k in n.slots) {
    if (k === 'berries') {
      const f = n.amount >= 1 ? 0.45 + 0.55 * n.amount / n.max : 0;
      const m2 = _m.clone().multiply(new THREE.Matrix4().makeScale(f, f, f).setPosition(0, 0.17 * (1 - f), 0));
      pools.berries.set(n.slots[k], m2);
    } else pools[k].set(n.slots[k], _m);
  }
}
export function nodeVisualRemove(n) { for (const k in n.slots) pools[k].remove(n.slots[k]); n.slots = {}; }
// season look: blend into the next season over the last day of each one
const PINE_W = C('#ffffff'), PINE_S = C('#cfe0d8'), PALM = C('#8fd062');
function applySeason() {
  const days = G.time / 24, si = Math.floor(days / SEASON_DAYS) % 4, into = days % SEASON_DAYS;
  const f = smooth(SEASON_DAYS - 1, SEASON_DAYS, into), n = (si + 1) % 4;
  leafMats.broad.color.copy(C(SEASONS[si].leaf)).lerp(C(SEASONS[n].leaf), f);
  const snow = si === 3 ? Math.min(1, into / 0.6) * (1 - f) : n === 3 ? f : 0;
  U.snow.value = snow * 0.92;
  leafMats.pine.color.copy(PINE_W).lerp(PINE_S, snow);
  leafMats.palm.color.copy(PALM).lerp(C('#d8cf86'), si === 2 ? 0.4 : 0);
  const t1 = SEASONS[si].tint, t2 = SEASONS[n].tint;
  U.tint.value.setRGB(t1[0] + (t2[0] - t1[0]) * f, t1[1] + (t2[1] - t1[1]) * f, t1[2] + (t2[2] - t1[2]) * f);
}
export const seasonIdx = () => Math.floor((Math.floor(G.time / 24)) / SEASON_DAYS) % 4;

// bridges
export function bridgeAdd(i) { const o = { slots: {} }; o.slots.bridge = pools.bridge.add(o); bridgeObjs.set(i, o);
  const x = tw(i % G.N), z = tw((i / G.N) | 0); _m.compose(_v.set(x, 0, z), _q.identity(), _s.set(1, 1, 1)); pools.bridge.set(o.slots.bridge, _m); }
export function bridgeRemove(i) { const o = bridgeObjs.get(i); if (!o) return; pools.bridge.remove(o.slots.bridge); bridgeObjs.delete(i); }
const bridgeObjs = new Map();

// ───────────── villagers & deer drawing
const SKIN = ['#f1c9a5', '#e0ac85', '#c68b63', '#9b6a47', '#f3d4b8'].map(C), HAIR = ['#3b2a20', '#6b4a32', '#c9a061', '#1f1a17', '#a0522d', '#d8d0c4'].map(C);
export function villagerVisualAdd(v) {
  v.slots = {};
  for (const k of ['vBody', 'vHead', 'vHair', 'vCarry', 'vTool']) v.slots[k] = pools[k].add(v);
  v.legs = [{ slots: {} }, { slots: {} }];
  for (const l of v.legs) { l.slots.vLeg = pools.vLeg.add(l); pools.vLeg.setColor(l.slots.vLeg, C('#5b4a3c')); }
  pools.vHead.setColor(v.slots.vHead, SKIN[v.look % SKIN.length]);
  pools.vHair.setColor(v.slots.vHair, v.age > 58 ? C('#e6e1d8') : HAIR[(v.look >> 3) % HAIR.length]);
  villagerColor(v);
}
export function villagerColor(v) { pools.vBody.setColor(v.slots.vBody, C(JOBS[v.child ? 'idle' : v.job].color)); }
export function villagerHair(v) { pools.vHair.setColor(v.slots.vHair, C('#e6e1d8')); }
export function villagerVisualRemove(v) {
  for (const k in v.slots) pools[k].remove(v.slots[k]);
  for (const l of v.legs) pools.vLeg.remove(l.slots.vLeg);
}
const root = new THREE.Matrix4(), loc = new THREE.Matrix4(), tmp = new THREE.Matrix4(), rotX = new THREE.Matrix4();
function setPart(pool, slot, ox, oy, oz, ax = 0, az = 0, sc = 1) {
  _e.set(ax, 0, az); loc.compose(_v.set(ox, oy, oz), _q.setFromEuler(_e), _s.set(sc, sc, sc));
  tmp.multiplyMatrices(root, loc); pools[pool].set(slot, tmp);
}
export function drawVillagers(dt) {
  for (const v of G.villagers) {
    const vis = v.visible && G.explored[v.ti] !== 0;
    if (!vis) { for (const k in v.slots) pools[k].set(v.slots[k], ZERO); for (const l of v.legs) pools.vLeg.set(l.slots.vLeg, ZERO); continue; }
    let dr = v.face - v.yaw; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); v.yaw += dr * Math.min(1, dt * 10);
    const s = v.child ? 0.62 : v.age > 60 ? 0.94 : 1, y = standY(v.x, v.z);
    const walking = v.state === 'walk', working = v.state === 'working' || v.state === 'building';
    const ph = v.anim, swing = walking ? Math.sin(ph * 11) * 0.6 : 0, bob = walking ? Math.abs(Math.sin(ph * 11)) * 0.025 : 0;
    if (v.lying) { _e.set(0, v.yaw, Math.PI / 2); root.compose(_v.set(v.x, y + 0.08, v.z), _q.setFromEuler(_e), _s.set(s, s, s)); root.multiply(loc.makeTranslation(-0.22, 0, 0)); }
    else { _e.set(0, v.yaw, 0); root.compose(_v.set(v.x, y + bob, v.z), _q.setFromEuler(_e), _s.set(s, s, s)); }
    const bend = working ? Math.max(0, Math.sin(ph * 8)) * 0.45 : v.state === 'celebrate' ? 0 : 0;
    const hop = v.state === 'celebrate' ? Math.abs(Math.sin(ph * 9)) * 0.08 : 0;
    if (hop) root.multiply(loc.makeTranslation(0, hop, 0));
    // pivot body+head around the hips when bending
    rotX.makeRotationX(bend); const hip = 0.12;
    const bodyM = (oy, slot, pool, sc = 1, ex = 0) => { loc.compose(_v.set(0, oy - hip, ex), _q.identity(), _s.set(sc, sc, sc)); tmp.makeTranslation(0, hip, 0).multiply(rotX).multiply(loc); tmp.premultiply(root); pools[pool].set(slot, tmp); };
    bodyM(0.36, v.slots.vBody, 'vBody');
    bodyM(0.44, v.slots.vHead, 'vHead');
    bodyM(0.452, v.slots.vHair, 'vHair');
    if (v.carry.amt > 0) { bodyM(0.4, v.slots.vCarry, 'vCarry', 1, 0.11); if (v.carryCol !== v.carry.type) { v.carryCol = v.carry.type; pools.vCarry.setColor(v.slots.vCarry, C(ITEMS[v.carry.type]?.color || '#fff')); } }
    else pools.vCarry.set(v.slots.vCarry, ZERO);
    if (v.tool > 0 && !v.child) { const sw = working ? -0.4 - Math.sin(ph * 8) * 0.9 : 0.25; setPart('vTool', v.slots.vTool, 0.11, 0.33, 0.04, sw, 0); }
    else pools.vTool.set(v.slots.vTool, ZERO);
    setPart('vLeg', v.legs[0].slots.vLeg, -0.04, 0.125, 0, swing);
    setPart('vLeg', v.legs[1].slots.vLeg, 0.04, 0.125, 0, -swing);
  }
}
export function deerVisualAdd(d) { d.slots = { deer: pools.deer.add(d) }; }
export function deerVisualRemove(d) { pools.deer.remove(d.slots.deer); }
export function drawDeer(dt) {
  for (const d of G.deer) {
    if (!G.explored[d.ti]) { pools.deer.set(d.slots.deer, ZERO); continue; }
    let dr = d.face - d.yaw; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); d.yaw += dr * Math.min(1, dt * 6);
    const bob = d.moving ? Math.abs(Math.sin(d.anim * 9)) * 0.06 : 0;
    _e.set(d.moving ? 0 : Math.sin(d.anim * 0.7) * 0.05, d.yaw, 0);
    _m.compose(_v.set(d.x, groundY(d.x, d.z) + bob, d.z), _q.setFromEuler(_e), _s.setScalar(d.s));
    pools.deer.set(d.slots.deer, _m);
  }
}

// ───────────── ambient: clouds, birds, rain, ship
let clouds = [], birds = [], rain, rainGeo, ship;
function buildAmbient() {
  const cm = new THREE.MeshStandardMaterial({ color: '#ffffff', flatShading: true, roughness: 1, transparent: true, opacity: 0.88 });
  const N = G.N, r = mulberry32(G.seed + 99);
  for (let k = 0; k < 14; k++) {
    const p = []; const n = 3 + ((r() * 4) | 0);
    for (let j = 0; j < n; j++) p.push(ico(1 + r() * 1.3, j * 1.3 - n * 0.6, r() * 0.6, (r() - 0.5) * 1.6, '#ffffff', [1, 0.6, 1], 1));
    const m = new THREE.Mesh(merge(p), cm); m.castShadow = true;
    m.position.set((r() - 0.5) * (N + 60), 16 + r() * 6, (r() - 0.5) * (N + 60)); m.userData.v = 0.6 + r() * 0.6;
    scene.add(m); clouds.push(m);
  }
  for (let k = 0; k < 14; k++) { const b = { slots: {}, cx: (r() - 0.5) * N, cz: (r() - 0.5) * N, r: 4 + r() * 8, a: r() * 6.28, sp: 0.25 + r() * 0.2, h: 3 + r() * 3, ph: r() * 6 }; b.slots.bird = pools.bird.add(b); birds.push(b); }
  const RN = 1400, pos = new Float32Array(RN * 6);
  rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  for (let i = 0; i < RN; i++) { const x = (r() - 0.5) * 50, y = r() * 18, z = (r() - 0.5) * 50; pos.set([x, y, z, x + 0.05, y + 0.45, z], i * 6); }
  rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: '#cfe2f0', transparent: true, opacity: 0 })); rain.frustumCulled = false; scene.add(rain);
  const sp = [prism(0.9, 0.4, 2.2, 0, 0, 0, '#6b4a32', Math.PI / 2), box(0.8, 0.05, 2.0, 0, 0.3, 0, '#b08a5c'), cyl(0.04, 0.05, 2.2, 6, 0, 0.3, 0, '#7e5634'),
    part(new THREE.BoxGeometry(0.03, 1.3, 1.2), '#f3ece0', { p: [0, 1.4, 0.05], r: [0, Math.PI / 2, 0] }), part(new THREE.BoxGeometry(0.03, 0.5, 0.6), '#d4564a', { p: [0, 2.35, 0], r: [0, Math.PI / 2, 0] })];
  const sg = merge(sp); sg.rotateZ(Math.PI); sg.translate(0, 0.4, 0);
  const fix = merge([part(prismGeo(0.9, 0.4, 2.2), '#6b4a32', { p: [0, 0.35, 0], r: [Math.PI, Math.PI / 2, 0] }), box(0.8, 0.05, 2.0, 0, 0.3, 0, '#b08a5c'), cyl(0.04, 0.05, 2.2, 6, 0, 0.3, 0, '#7e5634'),
    part(new THREE.BoxGeometry(1.2, 1.3, 0.03), '#f3ece0', { p: [0, 1.4, 0.1] }), part(new THREE.BoxGeometry(0.6, 0.4, 0.03), '#d4564a', { p: [0, 2.3, 0] })]);
  ship = new THREE.Mesh(fix, bMat); ship.castShadow = true; ship.visible = false; scene.add(ship);
}
export function setShip(s) { if (!s) { ship.visible = false; return; } ship.visible = !!G.explored[Math.min(G.N * G.N - 1, Math.max(0, wt(s.z) * G.N + wt(s.x)))] || true; ship.position.set(s.x, Math.sin(U.time.value * 1.3) * 0.05, s.z); ship.rotation.set(Math.sin(U.time.value) * 0.04, s.yaw, 0); }

// ───────────── markers: selection, ghost, aura ring
let selSquare, auraRing, ghost, ghostTiles, ghostMat;
function buildMarkers() {
  selSquare = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([x, z]) => new THREE.Vector3(x, 0, z))), new THREE.LineBasicMaterial({ color: '#ffffff', depthTest: false, transparent: true }));
  selSquare.renderOrder = 20; selSquare.visible = false; scene.add(selSquare);
  const pts = []; for (let k = 0; k <= 64; k++) pts.push(new THREE.Vector3(Math.cos(k / 64 * 6.283), 0, Math.sin(k / 64 * 6.283)));
  auraRing = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: '#fff3c4', dashSize: 0.4, gapSize: 0.25, depthTest: false, transparent: true, opacity: 0.85 }));
  auraRing.computeLineDistances(); auraRing.renderOrder = 20; auraRing.visible = false; scene.add(auraRing);
  ghostMat = new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false, flatShading: true });
  ghostTiles = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#5fd38a', transparent: true, opacity: 0.4, depthWrite: false, depthTest: false }));
  ghostTiles.renderOrder = 19; ghostTiles.visible = false; scene.add(ghostTiles);
}
export function showSelection(sel) {
  for (let i = pools.ring.mesh.count - 1; i >= 0; i--) pools.ring.remove(i);
  selSquare.visible = false; auraRing.visible = false;
  if (!sel || !sel.length) return;
  const e = sel[0];
  if (e.cls === 'bld' || e.cls === 'node') {
    const cx = tw(e.x + (e.w - 1) / 2), cz = tw(e.z + (e.h - 1) / 2);
    selSquare.scale.set(e.w + 0.15, 1, e.h + 0.15); selSquare.position.set(cx, (e.y ?? groundY(cx, cz)) + 0.06, cz); selSquare.visible = true;
    const a = e.cls === 'bld' && (BLD[e.type].levels[e.level].aura || BLD[e.type].aura);
    const rr = a ? a.r : e.type === 'watchtower' ? BLD.watchtower.levels[0].reveal : 0;
    if (rr) { auraRing.scale.setScalar(rr); auraRing.position.set(cx, e.y + 0.1, cz); auraRing.visible = true; }
  } else for (const v of sel) if (v.cls === 'vil' || v.cls === 'deer') { const o = { slots: {} }; o.slots.ring = pools.ring.add(o); v._ring = o; }
}
export function updateSelectionMarkers(sel) {
  if (!sel) return;
  for (const v of sel) if (v._ring && v._ring.slots.ring >= 0) {
    const s = (v.child ? 0.7 : 1) * (v.visible === false ? 0 : 1);
    _m.compose(_v.set(v.x, standY(v.x, v.z) + 0.03, v.z), _q.identity(), _s.set(s, s, s)); pools.ring.set(v._ring.slots.ring, _m);
  }
}
export function setGhost(type, level, rot) {
  if (ghost) { scene.remove(ghost); ghost = null; }
  ghostTiles.visible = false; auraRing.visible = false;
  if (!type) return;
  if (MODELS[type]) { ghost = new THREE.Mesh(buildingGeo(type, level), ghostMat); ghost.rotation.y = rot * Math.PI / 2; ghost.visible = false; scene.add(ghost); }
}
export function placeGhost(type, x, z, w, h, ok, rot, aura) {
  const cx = tw(x + (w - 1) / 2), cz = tw(z + (h - 1) / 2), y = groundY(cx, cz);
  ghostTiles.scale.set(w, 1, h); ghostTiles.position.set(cx, Math.max(y, 0.02) + 0.05, cz); ghostTiles.visible = true;
  ghostTiles.material.color.set(ok ? '#5fd38a' : '#e0604a');
  if (ghost) { ghost.visible = true; ghost.position.set(cx, Math.max(y, 0.05), cz); ghost.rotation.y = rot * Math.PI / 2; ghostMat.color.set(ok ? '#ffffff' : '#ff9a8a'); }
  if (aura) { auraRing.scale.setScalar(aura); auraRing.position.set(cx, y + 0.1, cz); auraRing.visible = true; } else auraRing.visible = false;
}
export function hideGhost() { ghostTiles.visible = false; if (ghost) ghost.visible = false; }

// ───────────── picking by ray-marching the heightfield (no mesh raycasts needed)
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
export function pick(cx, cy, opts = {}) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set((cx - r.left) / r.width * 2 - 1, -(cy - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, camera);
  const o = ray.ray.origin, d = ray.ray.direction;
  let unit = null, ut = 1e9;
  if (opts.units !== false) {
    const test = (e, s, h) => { const py = standY(e.x, e.z) + h * s, dx = e.x - o.x, dy = py - o.y, dz = e.z - o.z, t = dx * d.x + dy * d.y + dz * d.z; if (t < 0) return;
      const ex = o.x + d.x * t - e.x, ey = o.y + d.y * t - py, ez = o.z + d.z * t - e.z; if (ex * ex + ey * ey + ez * ez < (0.26 * s) ** 2 && t < ut) { ut = t; unit = e; } };
    for (const v of G.villagers) if (v.visible && G.explored[v.ti]) test(v, v.child ? 0.62 : 1, 0.25);
    for (const dd of G.deer) if (G.explored[dd.ti]) test(dd, 1.2, 0.25);
  }
  let t = 0, hit = null, ent = null;
  for (let k = 0; k < 2500; k++) {
    const px = o.x + d.x * t, py = o.y + d.y * t, pz = o.z + d.z * t;
    const x = wt(px), z = wt(pz);
    if (inB(x, z)) {
      const i = z * G.N + x, e = G.occ[i];
      if (e && G.explored[i] && !e.passable) { const top = (e.cls === 'bld' ? e.y + (e.height || 0.6) : groundY(px, pz) + (e.kind === 'tree' ? 1.05 * e.scale : 0.42)); if (py < top) { ent = e; hit = { x: px, y: py, z: pz }; break; } }
      const gy = Math.max(groundY(px, pz), G.bridge[i] ? 0.2 : -0.02);
      if (py <= gy) { hit = { x: px, y: gy, z: pz }; ent = e && G.explored[i] ? e : null; break; }
    } else if (py <= 0) { hit = { x: px, y: 0, z: pz }; break; }
    t += 0.08 + t * 0.004; if (t > 500) break;
  }
  if (unit && (!hit || ut <= t + 0.3)) return { ent: unit, point: { x: unit.x, y: 0, z: unit.z }, tx: wt(unit.x), tz: wt(unit.z) };
  if (!hit) return null;
  return { ent, point: hit, tx: wt(hit.x), tz: wt(hit.z) };
}
export function worldToScreen(x, y, z) { _v.set(x, y, z).project(camera); return { x: (_v.x + 1) / 2 * innerWidth, y: (1 - _v.y) / 2 * innerHeight, front: _v.z < 1 }; }

// ───────────── per-frame
const cDay = C('#6cb4e6'), cDayH = C('#cdeaf6'), cDusk = C('#f0a46e'), cDuskT = C('#6b6fa8'), cNight = C('#0c1428'), cNightH = C('#1d2a45'), cRain = C('#8d9aa5');
const sunDay = C('#fff4e2'), sunDusk = C('#ffae6a'), moon = C('#8fa6d8');
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const skyState = { dayF: 1 };
export function renderFrame(dt, simDt) {
  U.time.value += dt;
  const h = G.time % 24, rainK = G.weather.rain;
  const dayF = smooth(4.8, 7.2, h) * (1 - smooth(18.8, 21.2, h));
  const duskF = Math.min(1, Math.exp(-((h - 6.3) ** 2) / 0.9) + Math.exp(-((h - 19.9) ** 2) / 0.9));
  skyState.dayF = dayF;
  const top = cNight.clone().lerp(cDay, dayF).lerp(cDuskT, duskF * 0.5).lerp(cRain.clone().multiplyScalar(0.5 + dayF * 0.5), rainK * 0.6);
  const hor = cNightH.clone().lerp(cDayH, dayF).lerp(cDusk, duskF * 0.7).lerp(cRain.clone().multiplyScalar(0.4 + dayF * 0.6), rainK * 0.7);
  skyMat.uniforms.uTop.value.copy(top); skyMat.uniforms.uHor.value.copy(hor); skyMat.uniforms.uNight.value = 1 - dayF;
  scene.fog.color.copy(hor);
  const a = (h - 6) / 12 * Math.PI, up = dayF > 0.02;
  const sd = up ? new THREE.Vector3(-Math.cos(a), Math.max(0.18, Math.sin(a)), 0.35).normalize() : new THREE.Vector3(0.35, 0.85, -0.3).normalize();
  skyMat.uniforms.uSunDir.value.copy(sd); skyMat.uniforms.uSunCol.value.copy(up ? sunDay.clone().lerp(sunDusk, duskF) : moon).multiplyScalar((up ? 1 : 0.4) * (1 - rainK * 0.8));
  const tgt = controls.target, dist = camera.position.distanceTo(tgt);
  sun.position.copy(tgt).addScaledVector(sd, 70); sun.target.position.copy(tgt);
  const ext = Math.min(60, Math.max(18, dist * 0.95));
  const sc = sun.shadow.camera; if (sc.right !== ext) { sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = 180; sc.updateProjectionMatrix(); }
  sun.intensity = (0.3 + 2.3 * dayF) * (1 - rainK * 0.45);
  sun.color.copy(moon).lerp(sunDay, dayF).lerp(sunDusk, duskF * 0.65);
  hemi.intensity = (0.32 + 0.85 * dayF) * (1 - rainK * 0.25);
  hemi.color.copy(C('#9fb6e8')).lerp(C('#dff1ff'), dayF);
  scene.fog.near = dist * 1.4 + 15; scene.fog.far = dist * 3.2 + 90;
  const wu = waterMat.uniforms;
  wu.uSunDir.value.copy(sd); wu.uSunCol.value.copy(sun.color).multiplyScalar(up ? 1 : 0.35); wu.uSky.value.copy(hor);
  wu.uLight.value = 0.3 + 0.7 * dayF; wu.uFogColor.value.copy(hor); wu.uFogNear.value = scene.fog.near; wu.uFogFar.value = scene.fog.far; wu.uRain.value = rainK;
  U.fogCol.value.copy(C('#1b2433')).lerp(C('#0b111c'), 1 - dayF);
  U.glow.value = 1 - smooth(5.5, 7.5, h) * (1 - smooth(18, 20, h));
  sky.position.copy(camera.position);
  applySeason();
  // buildings: flames, windmills, bounce-in
  for (const b of G.buildings) {
    if (b.flame) { const s = 1 + Math.sin(U.time.value * 13) * 0.12 + Math.sin(U.time.value * 7.3) * 0.08; b.flame.scale.set(1, s, 1); b.light.intensity = 1.5 + 5 * (1 - dayF) + Math.sin(U.time.value * 11) * 0.5; }
    if (b.blades) b.blades.rotation.z += simDt * 1.5;
    if (b.bounce > 0) { b.bounce = Math.max(0, b.bounce - dt * 2.2); const k = Math.sin(b.bounce * Math.PI) * 0.12; b.body.scale.set(1 + k * 0.5, 1 + k, 1 + k * 0.5); }
  }
  // clouds & birds
  const N = G.N, lim = N / 2 + 40;
  for (const c of clouds) { c.position.x += c.userData.v * dt * 0.6; if (c.position.x > lim) c.position.x = -lim; c.material.opacity = 0.55 + 0.33 * dayF; }
  for (const b of birds) {
    b.a += b.sp * dt; const x = b.cx + Math.cos(b.a) * b.r, z = b.cz + Math.sin(b.a) * b.r, f = Math.sin(U.time.value * 9 + b.ph) * 0.5;
    _e.set(0, -b.a, 0); _m.compose(_v.set(x, b.h + Math.sin(b.a * 3) * 0.3, z), _q.setFromEuler(_e), _s.set(1, 1 + f, 1)); pools.bird.set(b.slots.bird, dayF > 0.3 ? _m : ZERO);
  }
  rain.material.opacity = rainK * 0.55;
  if (rainK > 0) { rain.position.set(tgt.x, 0, tgt.z); const p = rainGeo.attributes.position.array; const fall = dt * 22;
    for (let i = 0; i < p.length; i += 6) { p[i + 1] -= fall; p[i + 4] -= fall; if (p[i + 1] < -1) { p[i + 1] += 19; p[i + 4] += 19; } } rainGeo.attributes.position.needsUpdate = true; }
  for (const k in pools) pools[k].flush();
  renderer.render(scene, camera);
}
