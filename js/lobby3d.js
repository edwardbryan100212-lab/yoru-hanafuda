// Lobby still life in Three.js: a deck, the five brights fanned out and a red lacquer sake cup
// on tatami, lit by one warm lantern from above. Renders on demand; disposed when the game starts.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const CARD_W = 0.55, CARD_H = 0.9, CARD_T = 0.012;
const BRIGHTS = [0, 8, 28, 40, 44];

let state = null;

function loadImage(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}

async function imageTexture(src, w, h, renderer) {
  const img = await loadImage(src);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(img, 0, 0, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}

// Layered paper edge for the side of the deck.
function edgeTexture() {
  const c = document.createElement('canvas');
  c.width = 8; c.height = 256;
  const g = c.getContext('2d');
  for (let y = 0; y < 256; y += 2) {
    g.fillStyle = '#231d1e'; g.fillRect(0, y, 8, 1.4);
    g.fillStyle = '#9b8f7c'; g.fillRect(0, y + 1.4, 8, 0.6);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

async function kotobukiTexture() {
  try { await document.fonts.load('700 170px "Shippori Mincho B1"', '寿'); } catch { /* fall back to system mincho */ }
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f0cf7a';
  g.font = '700 170px "Shippori Mincho B1", "Hiragino Mincho ProN", serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('寿', 128, 138);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeCard(faceTex, backTex) {
  const edge = new THREE.MeshStandardMaterial({ color: 0x1f1a1b, roughness: 0.7 });
  const face = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.55 });
  const back = new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.8 });
  // BoxGeometry face order: +x, -x, +y (top), -y (bottom), +z, -z
  const m = new THREE.Mesh(new THREE.BoxGeometry(CARD_W, CARD_T, CARD_H), [edge, edge, face, back, edge, edge]);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

function makeSakeCup(kotobuki) {
  // Shallow sakazuki: foot ring, flared bowl, lip, then back down the inside.
  const pts = [
    [0.0, 0.0], [0.13, 0.0], [0.135, 0.035], [0.12, 0.045], [0.2, 0.07], [0.32, 0.11], [0.43, 0.165],
    [0.455, 0.18], [0.45, 0.19], [0.42, 0.18], [0.3, 0.125], [0.22, 0.09], [0.0, 0.086],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const lacquer = new THREE.MeshPhysicalMaterial({ color: 0x8c1d17, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12 });
  const cup = new THREE.Mesh(new THREE.LatheGeometry(pts, 64), lacquer);
  cup.castShadow = true; cup.receiveShadow = true;
  const decal = new THREE.Mesh(
    new THREE.CircleGeometry(0.2, 48),
    new THREE.MeshStandardMaterial({ map: kotobuki, transparent: true, metalness: 0.75, roughness: 0.35 }),
  );
  decal.rotation.x = -Math.PI / 2;
  decal.position.y = 0.0885;
  const g = new THREE.Group();
  g.add(cup, decal);
  return g;
}

export async function mountLobby3D(host) {
  if (state) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch { return false; }
  const local = { disposed: false };
  state = local;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.85;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.className = 'lobby-3d';
  canvas.setAttribute('aria-hidden', 'true');
  host.prepend(canvas);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x14110c);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.16;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

  // lantern: one warm key light from above, a dim cool fill
  const key = new THREE.SpotLight(0xffd29a, 95, 30, 0.42, 0.95, 1.4);
  key.position.set(-1.2, 8.5, 2.2);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 6;
  key.shadow.bias = -0.0004;
  key.shadow.camera.near = 4; key.shadow.camera.far = 14;
  scene.add(key, key.target);
  scene.add(new THREE.HemisphereLight(0x9fb4e0, 0x2a1e10, 0.07));

  const [tatamiTex, backTex, ...faces] = await Promise.all([
    imageTexture('img/tatami.svg', 2048, 2048, renderer),
    imageTexture('cards/back-black.svg?v=1', 366, 600, renderer),
    ...BRIGHTS.map((id) => imageTexture(`cards/${id}.svg?v=1`, 366, 600, renderer)),
  ]);
  if (local.disposed) { renderer.dispose(); return false; }

  tatamiTex.wrapS = tatamiTex.wrapT = THREE.RepeatWrapping;
  tatamiTex.repeat.set(3, 3);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), new THREE.MeshStandardMaterial({ map: tatamiTex, color: 0x9ea488, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const still = new THREE.Group();
  scene.add(still);

  // deck: a squared stack of 43 cards
  const stackH = CARD_T * 12;
  const edgeMat = new THREE.MeshStandardMaterial({ map: edgeTexture(), roughness: 0.75 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(CARD_W, stackH, CARD_H), [edgeMat, edgeMat,
    new THREE.MeshStandardMaterial({ map: backTex, color: 0x6f6a6a, roughness: 0.6 }), edgeMat, edgeMat, edgeMat]);
  deck.position.set(0.85, stackH / 2, -0.45);
  deck.rotation.y = -0.18;
  deck.castShadow = deck.receiveShadow = true;
  still.add(deck);

  // the five brights fanned from a pivot near their bottom edge
  const fan = [];
  faces.forEach((tex, i) => {
    const card = makeCard(tex, backTex);
    const pivot = new THREE.Group();
    card.position.set(0, 0, -CARD_H * 0.42);
    pivot.add(card);
    const angle = (i - 2) * 0.24;
    pivot.userData.final = { x: -0.05, z: 0.7, ry: -angle, y: CARD_T * (i + 0.5) };
    pivot.userData.start = { x: 0.85, z: -0.45, ry: -0.18, y: stackH + CARD_T * (i + 1) };
    fan.push(pivot);
    still.add(pivot);
  });

  const cup = makeSakeCup(await kotobukiTexture());
  cup.position.set(-1.0, 0, -0.1);
  still.add(cup);

  // layout: objects sit left of the panels on wide screens, above them on phones
  const view = { px: 0, py: 0, tx: 0, ty: 0 };
  function layout() {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const wide = w / h > 1.05;
    camera.fov = wide ? 22 : 30;
    camera.updateProjectionMatrix();
    aim();
    // put the still life where the page leaves room for it: above the title card on wide screens,
    // at the top on narrow ones. Cast a ray through that screen point onto the floor.
    const ndc = wide ? new THREE.Vector2(-0.36, 0.34) : new THREE.Vector2(0, 0.62);
    const ray = new THREE.Raycaster();
    camera.updateMatrixWorld();
    ray.setFromCamera(ndc, camera);
    const hit = new THREE.Vector3();
    ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit);
    still.position.set(hit.x, 0, hit.z);
    key.target.position.copy(still.position);
    key.position.set(still.position.x - 0.8, 8, still.position.z + 1.6);
  }
  function place(t) {
    // t in 0..1 drives the deal into the fan, one card after another
    fan.forEach((p, i) => {
      const k = Math.min(1, Math.max(0, (t - i * 0.12) / 0.5));
      const e = 1 - Math.pow(1 - k, 3);
      const s = p.userData.start, f = p.userData.final;
      p.position.set(s.x + (f.x - s.x) * e, s.y + (f.y - s.y) * e + Math.sin(e * Math.PI) * 0.25, s.z + (f.z - s.z) * e);
      p.rotation.y = s.ry + (f.ry - s.ry) * e;
    });
  }
  function aim() {
    camera.position.set(view.px * 0.3, 10 + view.py * 0.2, 6.8);
    camera.lookAt(0, 0, 0.2);
  }

  layout(); aim(); place(reduce ? 1 : 0);
  let t0 = performance.now();
  let intro = !reduce;
  const loop = () => {
    let moving = false;
    if (intro) {
      const t = Math.min(1, (performance.now() - t0) / 1600);
      place(t);
      if (t >= 1) intro = false; else moving = true;
    }
    view.px += (view.tx - view.px) * 0.08;
    view.py += (view.ty - view.py) * 0.08;
    if (Math.abs(view.tx - view.px) > 0.001 || Math.abs(view.ty - view.py) > 0.001) moving = true;
    aim();
    renderer.render(scene, camera);
    if (!moving) renderer.setAnimationLoop(null);
  };
  const wake = () => renderer.setAnimationLoop(loop);
  t0 = performance.now() + 250;
  wake();

  const onMove = (e) => {
    if (reduce || e.pointerType !== 'mouse') return;
    view.tx = (e.clientX / innerWidth - 0.5) * 0.6;
    view.ty = (e.clientY / innerHeight - 0.5) * 0.6;
    wake();
  };
  const onResize = () => { layout(); wake(); };
  addEventListener('pointermove', onMove);
  addEventListener('resize', onResize);
  canvas.classList.add('ready');

  local.dispose = () => {
    renderer.setAnimationLoop(null);
    removeEventListener('pointermove', onMove);
    removeEventListener('resize', onResize);
    scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      mats.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
    });
    envRT.dispose(); pmrem.dispose();
    renderer.dispose();
    canvas.remove();
  };
  return true;
}

export function unmountLobby3D() {
  if (!state) return;
  state.disposed = true;
  state.dispose?.();
  state = null;
}
