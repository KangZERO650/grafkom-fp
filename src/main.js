import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createSystemScene } from './scenes/SystemScene.js';
import { createPlanetFocus, HOME_CAMERA, easeInOut } from './scenes/PlanetFocus.js';
import { createScaleToggle, REAL_HOME } from './sim/scale.js';
import { createCompareView } from './scenes/CompareView.js';
import { createKeyboardMove } from './controls/keyboardMove.js';
import { createStartMenu } from './ui/startMenu.js';
import './style.css';

const DAYS_PER_SECOND = 10; // Earth year ≈ 36 s on screen

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 4000); // far enough for the whole real-scale system
camera.position.set(0, 28, 52);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.minDistance = 8;
controls.maxDistance = 200;

const system = createSystemScene();
const scale = createScaleToggle({ sun: system.sun, planets: system.planets });
const focus = createPlanetFocus({
  scene: system.scene, camera, controls, domElement: renderer.domElement,
  planets: [system.sun, ...system.planets],
  phenomena: {
    // Flare on the side of the Sun the student is looking at.
    solarFlare: { run: () => system.sun.flare.trigger(camera.position), isActive: () => system.sun.flare.playing },
    sodiumTail: { run: () => system.sodiumTail.toggle(), isActive: () => system.sodiumTail.active },
    doubleVortex: {
      run: () => {
        if (system.doubleVortex.toggle()) focus.viewFrom(system.doubleVortex.viewDirection(camera.position));
        else focus.resetView();
      },
      isActive: () => system.doubleVortex.active,
    },
    aurora: { run: () => system.aurora.trigger(), isActive: () => system.aurora.playing },
    dustStorm: { run: () => system.dustStorm.trigger(), isActive: () => system.dustStorm.playing },
    // Both are small and easy to miss, so turning one on also brings the camera to it.
    greatRedSpot: {
      run: () => { if (system.greatRedSpot.toggle()) focus.viewFrom(system.greatRedSpot.turnToward(camera.position)); },
      isActive: () => system.greatRedSpot.active,
    },
    saturnHexagon: {
      run: () => { if (system.saturnHexagon.toggle()) focus.viewFrom(system.saturnHexagon.viewDirection(camera.position)); },
      isActive: () => system.saturnHexagon.active,
    },
    uranusSeasons: { run: () => system.uranusSeasons.trigger(), isActive: () => system.uranusSeasons.playing, status: () => system.uranusSeasons.status },
    // Storm forms on the side of Neptune the student is looking at.
    greatDarkSpot: { run: () => system.greatDarkSpot.trigger(camera.position), isActive: () => system.greatDarkSpot.playing },
  },
  onResetPhenomena: () => {
    system.sodiumTail.setActive(false);
    system.doubleVortex.setActive(false);
    system.greatRedSpot.setActive(false);
    system.saturnHexagon.setActive(false);
    system.uranusSeasons.stop(); // Uranus is mid-orbit: leaving must not let it keep racing around the Sun
  },
  // Real-scale planets are sub-pixel and the planet view assumes visual sizes, so inspecting needs visual scale.
  canFocus: () => scale.value === 0 && !camFlight && !compare.active,
});
const compare = createCompareView({ renderer, onClose: () => { controls.enabled = true; } });
// While a planet is focused the camera follows it, so WASD is off until the student goes back to the system view.
// Start menu + About page (text in src/data/about.js). The solar system keeps turning behind the menu.
const menu = createStartMenu();
document.querySelector('#about-open').addEventListener('click', () => menu.openAbout());

const keyboardMove = createKeyboardMove({
  camera, controls,
  isBlocked: () => focus.active || compare.active || menu.open,
  maxRange: () => THREE.MathUtils.lerp(150, 700, scale.value),
});

// Camera flight back to the overview of the current scale (Re-center, and the scale toggle).
let camFlight = null;
function flyHome(seconds) {
  const home = scale.isReal ? REAL_HOME : HOME_CAMERA;
  camFlight = { t: 0, seconds, fromCam: camera.position.clone(), fromTarget: controls.target.clone(), home };
  controls.enabled = false;
}
function updateCamFlight(dt) {
  if (!camFlight) return;
  camFlight.t = Math.min(1, camFlight.t + dt / camFlight.seconds);
  const e = easeInOut(camFlight.t);
  camera.position.lerpVectors(camFlight.fromCam, camFlight.home, e);
  controls.target.lerpVectors(camFlight.fromTarget, new THREE.Vector3(), e);
  if (camFlight.t === 1) { camFlight = null; controls.enabled = true; }
}

const scaleBtn = document.querySelector('#scale-toggle');
const recenterBtn = document.querySelector('#recenter');
const scaleNote = document.querySelector('.scale-note');
scaleBtn.addEventListener('click', () => {
  if (focus.active || scale.moving) return;
  scale.toggle();
  scaleBtn.textContent = scale.isReal ? '⇄ Visual scale' : '⇄ Real scale';
  scaleBtn.setAttribute('aria-pressed', String(scale.isReal));
  scaleNote.hidden = !scale.isReal;
  flyHome(2); // same length as the scale tween: the camera pulls back while the planets drift outward
});
const compareBtn = document.querySelector('#compare');
compareBtn.addEventListener('click', () => {
  if (focus.active || camFlight) return;
  controls.enabled = false; // the system view is hidden: drags on the canvas must not move its camera
  compare.open();
});
recenterBtn.addEventListener('click',() => { if (!focus.active && !camFlight) flyHome(1.2); });

// Animation speed slider (0 = stopped). One speed drives both rotation and revolution,
// so every planet keeps the true ratio between its day and its year.
const speedInput = document.querySelector('#animation-speed');
const speedOutput = speedInput.parentElement.querySelector('output');
let speed = 1;
function syncSpeed() {
  speed = Number(speedInput.value);
  speedOutput.value = speed === 0 ? 'Stopped' : `${speed.toFixed(1)}×`;
  speedInput.closest('.speed').classList.toggle('is-stopped', speed === 0);
}
speedInput.addEventListener('input', syncSpeed);
syncSpeed();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
let days = 0;
renderer.setAnimationLoop(() => {
  const dt = clock.getDelta();
  days += dt * DAYS_PER_SECOND * speed; // accumulated, so changing the speed never makes the planets jump
  system.update(days, dt);
  scale.update(dt);
  controls.maxDistance = THREE.MathUtils.lerp(200, 1600, scale.value);
  updateCamFlight(dt);
  keyboardMove.update(dt);
  focus.update(dt);
  if (scaleBtn.disabled !== focus.active) scaleBtn.disabled = recenterBtn.disabled = compareBtn.disabled = focus.active; // Back already re-centers
  controls.update();
  if (compare.active) {
    compare.update(dt);
    renderer.render(compare.scene, compare.camera);
    return;
  }
  renderer.render(system.scene, camera);
});
