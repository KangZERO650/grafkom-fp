import * as THREE from 'three';
import data from '../data/planets.json';
import { createRing } from '../objects/Planet.js';
import { createAtmosphere } from '../objects/Atmosphere.js';
import { createDropTest } from '../ui/dropTest.js';

const EARTH_KM = 6371;
const COLORS = ['#5ff4ff', '#ffd27a'];
const BODIES = [data.sun, ...data.planets.flatMap((p) => [p, ...p.moons])];
const byId = (id) => BODIES.find((b) => b.id === id);

// One sun-like light from the front-left for both bodies, so they show the same phase and are fair to compare.
const LIGHT_DIR = new THREE.Vector3(-1, 0.25, 0.6).normalize();
const SUN_FAR = LIGHT_DIR.clone().multiplyScalar(1e6); // atmosphere shaders take a sun position, not a direction
// Earth has no atmosphere entry in planets.json (the system view leaves its limb plain); up close a blue limb reads as Earth.
const EXTRA_ATMOSPHERE = { earth: { color: '#6fb6ff', intensity: 0.9, power: 2.5, scale: 1.05 } };

/** Soft radial glow for the Sun, as a camera-facing sprite. */
function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  // The sphere covers the inner 1/1.7 of the sprite; outside it the glow fades roughly exponentially to exactly 0.
  for (let i = 0; i <= 10; i++) {
    const r = 0.55 + 0.45 * (i / 10);
    const a = 0.7 * Math.exp(-6 * (i / 10)) * (1 - i / 10);
    grad.addColorStop(r, `rgba(255, 150, 60, ${a.toFixed(3)})`);
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const fmt = (x) => (x < 100 ? x.toFixed(1) : Math.round(x).toLocaleString('en-US'));

/** The sentences under the pickers: how much wider, how many fit inside, how much heavier you would be. */
export function compareText(a, b) {
  const [big, small] = a.real.radius >= b.real.radius ? [a, b] : [b, a];
  const ratio = big.real.radius / small.real.radius;
  const size = ratio < 1.05
    ? `${a.name} and ${b.name} are almost the same size.`
    : `${big.name} is ${fmt(ratio)}× as wide as ${small.name}: ${small.name} would fit inside it about ${fmt(ratio ** 3)} times.`;
  const [heavy, light] = a.g >= b.g ? [a, b] : [b, a];
  const gRatio = heavy.g / light.g;
  const weight = gRatio < 1.05
    ? `You would weigh about the same on both.`
    : `You would weigh ${fmt(gRatio)}× as much on ${heavy.name} as on ${light.name}.`;
  return { size, weight };
}

/** One body at radius 1 (the group is scaled to its true size), plus a marker ring that keeps a tiny body findable. */
function buildBody(body, loader, color, anisotropy, glow) {
  const group = new THREE.Group();
  const load = (file) => {
    const t = loader.load(`textures/${file}`);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = anisotropy; // keeps the texture sharp toward the limb, where it is seen at a grazing angle
    return t;
  };
  const isSun = body.id === 'sun';
  const material = isSun
    ? new THREE.MeshBasicMaterial({ map: load(body.texture), color: new THREE.Color(1.4, 1.25, 1.1) }) // self-lit, a little over-bright
    : new THREE.MeshStandardMaterial({ map: load(body.texture), roughness: 1, metalness: 0 });
  const spinner = new THREE.Group();
  spinner.add(new THREE.Mesh(new THREE.SphereGeometry(1, 128, 64), material));
  if (body.ring) spinner.add(createRing(loader, body.ring, 1));
  if (body.clouds) {
    spinner.add(new THREE.Mesh(
      new THREE.SphereGeometry(1.008, 128, 64),
      new THREE.MeshStandardMaterial({ color: 0xffffff, alphaMap: load(body.clouds), transparent: true, depthWrite: false, roughness: 1 })
    ));
  }
  const atmosphere = body.atmosphere ?? EXTRA_ATMOSPHERE[body.id];
  if (atmosphere) spinner.add(createAtmosphere(1, { ...atmosphere, sunPosition: SUN_FAR }));
  if (isSun) {
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    halo.scale.setScalar(3.4);
    group.add(halo);
  }
  spinner.rotation.z = THREE.MathUtils.degToRad(body.tiltDeg ?? 0);
  const turn = new THREE.Group(); // the student's drag rotation, applied on top of tilt and spin
  turn.add(spinner);
  group.add(turn);

  const marker = new THREE.Mesh(
    new THREE.RingGeometry(1, 1.04, 96),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, toneMapped: false })
  );
  return { group, turn, spinner, marker };
}

function dispose(obj) {
  obj.traverse((o) => {
    o.geometry?.dispose();
    if (o.material) { if (!o.isSprite) o.material.map?.dispose(); o.material.alphaMap?.dispose(); o.material.dispose(); }
  });
}

/**
 * Compare two bodies: true relative size side by side (orthographic, so nothing looks bigger for being closer)
 * and the gravity drop test with the same two bodies.
 */
export function createCompareView({ renderer, onClose }) {
  const domElement = renderer.domElement;
  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  const glow = glowTexture();
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, 0.02)); // space has almost no fill light: the night side goes dark
  const sunLight = new THREE.DirectionalLight(0xfff3e0, 2.8); // slightly warm, like sunlight
  sunLight.position.copy(LIGHT_DIR);
  scene.add(sunLight);
  // Faint cool backlight: not physical, but it separates the dark limb from the black sky.
  const rimLight = new THREE.DirectionalLight(0x7f9cff, 0.12);
  rimLight.position.set(1, 0.1, -0.8);
  scene.add(rimLight);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10000);
  camera.position.z = 5000;
  const loader = new THREE.TextureLoader();
  // Same Milky Way photo as the system view, but as a flat backdrop: an equirect sky needs a perspective camera.
  const sky = loader.load('textures/eso_milkyway.jpg');
  sky.colorSpace = THREE.SRGBColorSpace;
  scene.background = sky;
  scene.backgroundIntensity = 0.45; // dim enough that the bodies stay the subject

  const el = document.createElement('section');
  el.className = 'compare-panel';
  el.hidden = true;
  el.setAttribute('aria-label', 'Compare two planets');
  const options = BODIES.map((b) => `<option value="${b.id}">${b.name}</option>`).join('');
  el.innerHTML = `
    <div class="compare-col">
      <div class="holo-eyebrow">COMPARE // TRUE RELATIVE SIZE</div>
      <div class="compare-picks">
        <select class="compare-pick" data-slot="0" aria-label="First planet" style="--c:${COLORS[0]}">${options}</select>
        <span>vs</span>
        <select class="compare-pick" data-slot="1" aria-label="Second planet" style="--c:${COLORS[1]}">${options}</select>
      </div>
      <dl class="compare-dims"></dl>
      <p class="compare-size"></p>
      <p class="compare-weight"></p>
      <button class="holo-btn" data-act="close">← Back to system <kbd>Esc</kbd></button>
    </div>
    <div class="compare-col">
      <div class="holo-eyebrow">GRAVITY TEST // DROP FROM 10 M</div>
      <canvas aria-label="Two balls dropped side by side"></canvas>
      <button class="holo-btn" data-act="drop">▶ Drop</button>
    </div>`;
  document.body.appendChild(el);
  // Divider between the two halves and the drag hint; sized to the area above the panel in frame().
  const stage = document.createElement('div');
  stage.className = 'compare-stage';
  stage.innerHTML = '<p class="compare-hint">Drag a planet to rotate it · double-click to reset</p>';
  document.body.appendChild(stage);
  const $ = (s) => el.querySelector(s);
  const picks = [...el.querySelectorAll('.compare-pick')];
  const dropTest = createDropTest($('canvas'));

  const slots = [null, null]; // { body, group, spinner, marker, radius (shown, eases toward body.real.radius) }
  let active = false;

  function choose(i, id) {
    const old = slots[i];
    if (old) { scene.remove(old.group, old.marker); dispose(old.group); dispose(old.marker); }
    const body = byId(id);
    const built = buildBody(body, loader, COLORS[i], anisotropy, glow);
    scene.add(built.group, built.marker);
    slots[i] = { body, ...built, radius: old?.radius ?? body.real.radius };
    picks[i].value = id;
    // Comparing a body with itself says nothing, so each list greys out what the other side has picked.
    picks.forEach((pick, k) => {
      for (const opt of pick.options) opt.disabled = opt.value === picks[1 - k].value;
    });
    if (slots[1 - i]) refresh(); // on open, wait until both slots are filled
  }

  function refresh() {
    const [a, b] = slots.map((s) => s.body);
    const { size, weight } = compareText(a, b);
    $('.compare-size').textContent = size;
    $('.compare-weight').textContent = weight;
    $('.compare-dims').innerHTML = '';
    slots.forEach(({ body }, i) => {
      const dt = document.createElement('dt'); dt.textContent = body.name; dt.style.color = COLORS[i];
      const dd = document.createElement('dd');
      dd.textContent = `⌀ ${Math.round(body.real.radius * EARTH_KM * 2).toLocaleString('en-US')} km · g ${body.g} m/s²`;
      $('.compare-dims').append(dt, dd);
    });
    dropTest.reset(slots.map(({ body }, i) => ({ name: body.name, g: body.g, color: COLORS[i] })));
  }

  el.addEventListener('change', (e) => {
    const slot = e.target.dataset.slot;
    if (slot !== undefined) choose(Number(slot), e.target.value);
  });
  el.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'drop') dropTest.drop();
    if (act === 'close') close();
  });
  window.addEventListener('keydown', (e) => { if (active && e.key === 'Escape') close(); });

  // Drag rotates the body in the half where the drag started.
  let drag = null; // { slot, x, y }
  const q = new THREE.Quaternion();
  const slotAt = (e) => slots[e.clientX < domElement.getBoundingClientRect().width / 2 ? 0 : 1];
  domElement.addEventListener('pointerdown', (e) => {
    if (!active) return;
    drag = { slot: slotAt(e), x: e.clientX, y: e.clientY };
    domElement.setPointerCapture(e.pointerId);
    domElement.style.cursor = 'grabbing';
  });
  domElement.addEventListener('pointermove', (e) => {
    if (!active) return;
    if (!drag) { domElement.style.cursor = 'grab'; return; }
    const turn = drag.slot.turn;
    turn.quaternion.premultiply(q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, (e.clientX - drag.x) * 0.01));
    turn.quaternion.premultiply(q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), (e.clientY - drag.y) * 0.01));
    drag.x = e.clientX; drag.y = e.clientY;
  });
  const endDrag = () => { if (drag) { drag = null; domElement.style.cursor = active ? 'grab' : ''; } };
  domElement.addEventListener('pointerup', endDrag);
  domElement.addEventListener('pointercancel', endDrag);
  domElement.addEventListener('dblclick', (e) => { if (active) slotAt(e).turn.quaternion.identity(); });

  function close() {
    if (!active) return;
    active = false;
    dropTest.stop();
    el.hidden = true;
    drag = null;
    domElement.style.cursor = '';
    document.body.classList.remove('comparing');
    onClose?.();
  }

  /** Fits both bodies (side by side, centred on y = 0) into the screen area above the panel. */
  function frame() {
    const w = window.innerWidth, h = window.innerHeight;
    const panelTop = el.getBoundingClientRect().top;
    const availH = Math.max(120, panelTop - 40);
    stage.style.height = `${panelTop}px`;
    // Each body is centred in its own half of a stage no wider than two squares of the free height,
    // so on wide screens the pair stays near the middle. One shared scale keeps the true size ratio.
    const stageW = Math.min(w, 2 * availH);
    const halfWidth = Math.max(...slots.map((s) => s.radius * (s.body.ring?.outer ?? 1))); // Saturn's ring included
    // A body can be turned any way, so its ring may stand face-on: fit the full ring both ways.
    const unitsPerPx = Math.max((2 * halfWidth * 1.15) / (stageW / 2), (2 * halfWidth * 1.1) / availH);
    slots[0].group.position.x = (-stageW / 4) * unitsPerPx;
    slots[1].group.position.x = (stageW / 4) * unitsPerPx;
    camera.left = (-w / 2) * unitsPerPx;
    camera.right = (w / 2) * unitsPerPx;
    camera.top = (20 + availH / 2) * unitsPerPx;
    camera.bottom = camera.top - h * unitsPerPx;
    camera.updateProjectionMatrix();
    // Crop the 2:1 photo to cover the screen without stretching it.
    if (sky.image) {
      const k = (w / h) / (sky.image.width / sky.image.height);
      sky.repeat.set(Math.min(1, k), Math.min(1, 1 / k));
      sky.offset.set((1 - sky.repeat.x) / 2, (1 - sky.repeat.y) / 2);
    }
    for (const s of slots) {
      s.marker.position.copy(s.group.position);
      s.marker.visible = s.radius / unitsPerPx < 10; // only for bodies too small to see
      s.marker.scale.setScalar(14 * unitsPerPx);
    }
  }

  return {
    scene, camera,
    get active() { return active; },
    open(idA = 'earth', idB = 'jupiter') {
      active = true;
      el.hidden = false;
      document.body.classList.add('comparing');
      choose(0, idA);
      choose(1, idB);
      for (const s of slots) s.radius = s.body.real.radius;
    },
    update(dt) {
      if (!active) return;
      const k = 1 - Math.exp(-dt * 5); // eases sizes after a new pick, so the switch reads as grow/shrink
      for (const s of slots) {
        s.radius += (s.body.real.radius - s.radius) * k;
        s.group.scale.setScalar(s.radius);
        if (drag?.slot !== s) s.spinner.rotation.y += dt * 0.15;
      }
      frame();
    },
  };
}

if (import.meta.env?.DEV) {
  const t = compareText(byId('earth'), byId('jupiter'));
  console.assert(t.size.startsWith('Jupiter is 11.2× as wide as Earth'), `compareText size: ${t.size}`);
  console.assert(t.weight.includes('2.5× as much on Jupiter'), `compareText weight: ${t.weight}`);
  console.assert(compareText(byId('earth'), byId('earth')).size.includes('almost the same size'), 'compareText: same body');
}
