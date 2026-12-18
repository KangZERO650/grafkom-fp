import * as THREE from 'three';
import { createInfoPanel } from '../ui/infoPanel.js';

const HOLO = 0x5ff4ff;
const FLY_SECONDS = 1.6;
const SWITCH_SECONDS = 1.2;
const SUN_CLEARANCE = 9; // Sun radius (5) + margin so planet-to-planet arcs never clip through the Sun
export const HOME_CAMERA = new THREE.Vector3(0, 28, 52);
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export function wrapIndex(index, delta, length) {
  return ((index + delta) % length + length) % length;
}

export function minDistanceToOrigin(a, b) {
  const ab = b.clone().sub(a);
  const lenSq = ab.lengthSq();
  if (lenSq < 1e-8) return a.length();
  const t = THREE.MathUtils.clamp(-a.dot(ab) / lenSq, 0, 1);
  return a.clone().addScaledVector(ab, t).length();
}

function computeSwitchArc(from, to) {
  const dist = from.distanceTo(to);
  let arc = Math.min(20, dist * 0.2);
  if (minDistanceToOrigin(from, to) < SUN_CLEARANCE) arc = Math.max(arc, 12);
  return arc;
}

function holoMaterial(opacity, Material = THREE.MeshBasicMaterial) {
  const m = new Material({ color: HOLO, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  m.userData.baseOpacity = opacity;
  return m;
}

/** Latitude circles every 30° and meridians every 30°, as line segments (no triangle diagonals). */
function latLongGrid(r) {
  const pts = [];
  const at = (lat, lon) => new THREE.Vector3().setFromSphericalCoords(r, Math.PI / 2 - lat, lon);
  const step = Math.PI / 48;
  for (let lat = -60; lat <= 60; lat += 30) {
    const la = THREE.MathUtils.degToRad(lat);
    for (let lon = 0; lon < Math.PI * 2; lon += step) pts.push(at(la, lon), at(la, lon + step));
  }
  for (let lon = 0; lon < 360; lon += 30) {
    const lo = THREE.MathUtils.degToRad(lon);
    for (let lat = -Math.PI / 2; lat < Math.PI / 2 - 1e-6; lat += step) pts.push(at(lat, lo), at(lat + step, lo));
  }
  return new THREE.BufferGeometry().setFromPoints(pts);
}

/** Hologram overlay for one planet: a camera-facing reticle, plus a lat/long grid and spin axis that follow the tilt. */
function buildHologram(planet) {
  const r = planet.data.radius;
  const reticle = new THREE.Group();
  reticle.add(new THREE.Mesh(new THREE.RingGeometry(r * 1.42, r * 1.44, 128), holoMaterial(0.6)));
  const arc = new THREE.Mesh(new THREE.RingGeometry(r * 1.5, r * 1.56, 96, 1, 0, Math.PI * 0.7), holoMaterial(0.8));
  const arc2 = new THREE.Mesh(new THREE.RingGeometry(r * 1.5, r * 1.56, 96, 1, Math.PI, Math.PI * 0.4), holoMaterial(0.5));
  reticle.add(arc, arc2);

  const grid = new THREE.LineSegments(
    latLongGrid(r * 1.03),
    holoMaterial(0.22, THREE.LineBasicMaterial)
  );
  const axis = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -r * 1.8, 0), new THREE.Vector3(0, r * 1.8, 0)]),
    holoMaterial(0.9, THREE.LineBasicMaterial)
  );
  const inTilt = new THREE.Group().add(grid, axis);
  const parts = [reticle, inTilt];

  return {
    attach(scene) { scene.add(reticle); planet.tiltGroup.add(inTilt); },
    detach() {
      reticle.removeFromParent();
      inTilt.removeFromParent();
      for (const part of parts) {
        part.traverse((o) => {
          o.geometry?.dispose();
          o.material?.dispose();
        });
      }
    },
    update(pos, camera, fade, dt) {
      reticle.position.copy(pos);
      reticle.quaternion.copy(camera.quaternion);
      arc.rotation.z += dt * 0.6;
      arc2.rotation.z -= dt * 0.35;
      for (const part of parts) part.traverse((o) => { if (o.material) o.material.opacity = o.material.userData.baseOpacity * fade; });
    },
  };
}

/** Scale 2: click a planet that has facts → fly to it, follow it, show the hologram and info panel. */
export function createPlanetFocus({ scene, camera, controls, domElement, planets, phenomena = {}, onResetPhenomena, canFocus = () => true }) {
  const clickable = planets.filter((p) => p.data.facts);
  const earth = planets.find((p) => p.data.id === 'earth').data;
  const isSun = (p) => p.data.id === 'sun';

  // Invisible, larger hit spheres: real planets are only a few pixels wide from the system view.
  // The Sun is big already; a 1.8× sphere would reach Mercury's orbit and steal its clicks.
  const hitTargets = clickable.map((p) => {
    const hitRadius = isSun(p) ? p.data.radius * 1.1 : Math.max(p.data.radius * 1.8, 1.4);
    const hit = new THREE.Mesh(new THREE.SphereGeometry(hitRadius, 16, 8), new THREE.MeshBasicMaterial({ visible: false }));
    hit.userData.planet = p;
    p.tiltGroup.add(hit);
    return hit;
  });

  const isPhenomenonActive = (id) => Boolean(phenomena[id]?.isActive?.());
  // Optional live line under the explanation (e.g. the year counter of Uranus's seasons); '' = none.
  const phenomenonStatus = (id) => phenomena[id]?.status?.() ?? '';
  const runPhenomenon = (id) => {
    const entry = phenomena[id];
    if (typeof entry === 'function') return entry();
    entry?.run?.();
    return isPhenomenonActive(id);
  };

  const panel = createInfoPanel({
    onBack: unfocus,
    onPrev: () => step(-1),
    onNext: () => step(1),
    onPhenomenon: runPhenomenon,
  });
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const pos = new THREE.Vector3();
  const lastPos = new THREE.Vector3();
  const startCam = new THREE.Vector3();
  const startTarget = new THREE.Vector3();
  const camOffset = new THREE.Vector3();
  const homeMinDistance = controls.minDistance;

  let current = null;   // focused planet
  let hologram = null;
  let flight = null;    // { dir: 'in' | 'switch' | 'out', t, arcHeight, startPanelFade, startHoloFade }
  let panelFade = 0;    // keeps panel view offset steady while switching between planets
  let holoFade = 0;     // hologram opacity on the active planet

  function pick(event) {
    if (!canFocus()) return null;
    const rect = domElement.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObjects(hitTargets, false)[0]?.object.userData.planet ?? null;
  }

  function defaultFocusDir(planet, planetPos) {
    // Camera sits ~80° off the Sun line: day side, night side and the terminator between them are all in view.
    // The Sun has no Sun line (it sits at the origin), so the camera keeps its current side and flies straight in.
    const dir = isSun(planet)
      ? camera.position.clone().setY(0).normalize()
      : planetPos.clone().negate().setY(0).normalize().applyAxisAngle(THREE.Object3D.DEFAULT_UP, THREE.MathUtils.degToRad(80));
    dir.y = 0.3;
    return dir.normalize();
  }

  function focus(planet) {
    if (flight?.dir === 'out' || planet === current) return;
    const wasFocused = current !== null;
    if (wasFocused) onResetPhenomena?.();
    hologram?.detach();
    current = planet;
    hologram = buildHologram(planet);
    hologram.attach(scene);

    planet.mesh.getWorldPosition(pos);
    lastPos.copy(pos);
    camOffset.copy(defaultFocusDir(planet, pos)).multiplyScalar(planet.data.radius * 4.2);

    startCam.copy(camera.position);
    startTarget.copy(controls.target);
    controls.enabled = false;
    const endCam = pos.clone().add(camOffset);
    flight = {
      dir: wasFocused ? 'switch' : 'in',
      t: 0,
      arcHeight: wasFocused ? computeSwitchArc(startCam, endCam) : 0,
      startPanelFade: panelFade,
      startHoloFade: 0,
    };
    holoFade = 0;

    const d = planet.data;
    const partner = d.id === 'earth' ? d.moons[0] : earth; // Earth compares with the Moon; others with Earth
    const idx = clickable.indexOf(planet);
    const n = clickable.length;
    const nav = idx >= 0 && n > 1 ? {
      index: idx + 1,
      total: n,
      prev: clickable[wrapIndex(idx, -1, n)].data.name,
      next: clickable[wrapIndex(idx, 1, n)].data.name,
    } : null;
    panel.show(d, partner, nav);
    panel.syncPhenomena(isPhenomenonActive);
  }

  function step(delta) {
    if (!current || flight?.dir === 'out' || clickable.length < 2) return;
    const idx = clickable.indexOf(current);
    if (idx === -1) return;
    focus(clickable[wrapIndex(idx, delta, clickable.length)]);
  }

  function unfocus() {
    if (!current || flight?.dir === 'out') return;
    onResetPhenomena?.();
    startCam.copy(camera.position);
    startTarget.copy(controls.target);
    controls.enabled = false;
    flight = { dir: 'out', t: 0, arcHeight: 0, startPanelFade: panelFade, startHoloFade: holoFade };
    panel.hide();
  }

  /** Fly the camera (still following the planet) to look at it from world direction `dir`, e.g. to show a phenomenon. */
  function viewFrom(dir, distance = 3.2) {
    if (!current || flight?.dir === 'out') return;
    camOffset.copy(dir).normalize().multiplyScalar(current.data.radius * distance);
    startCam.copy(camera.position);
    startTarget.copy(controls.target);
    controls.enabled = false;
    flight = { dir: 'view', t: 0, arcHeight: 0, startPanelFade: panelFade, startHoloFade: holoFade };
  }

  /** Smoothly return the camera to the planet's initial focus framing (80° off the Sun line, 4.2× radius). */
  function resetView() {
    if (!current || flight?.dir === 'out') return;
    current.mesh.getWorldPosition(pos);
    viewFrom(defaultFocusDir(current, pos), 4.2);
  }

  let downAt = null;
  domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
  domElement.addEventListener('pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return; // it was a drag, not a click
    const p = pick(e);
    if (p) focus(p);
  });
  domElement.addEventListener('pointermove', (e) => { domElement.style.cursor = pick(e) ? 'pointer' : ''; });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { unfocus(); return; }
    if (!current || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target instanceof Element && e.target.closest('input, textarea, select')) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
  });

  function applyViewOffset() {
    const w = window.innerWidth, h = window.innerHeight;
    // Shift the image left so the planet isn't hidden behind the panel (side panel only on wide screens).
    if (w > 800 && panelFade > 0) camera.setViewOffset(w, h, w * 0.16 * panelFade, 0, w, h);
    else camera.clearViewOffset();
  }

  return {
    /** True while a planet is focused (or the camera is flying to/from it): the camera then follows the planet. */
    get active() { return current !== null; },
    viewFrom,
    resetView,
    update(dt) {
      if (!current) return;
      current.mesh.getWorldPosition(pos);
      // How far the planet moved along its orbit since last frame. Turning the camera offset by the same angle
      // keeps the Sun at the same side of the view, so the day/night split doesn't drift while the student watches.
      const orbitStep = Math.atan2(-pos.z, pos.x) - Math.atan2(-lastPos.z, lastPos.x);
      camOffset.applyAxisAngle(THREE.Object3D.DEFAULT_UP, orbitStep);

      if (flight) {
        const duration = flight.dir === 'out' || flight.dir === 'in' ? FLY_SECONDS : SWITCH_SECONDS;
        flight.t = Math.min(1, flight.t + dt / duration);
        const e = easeInOut(flight.t);
        if (flight.dir !== 'out') {
          camera.position.lerpVectors(startCam, pos.clone().add(camOffset), e);
          if (flight.arcHeight > 0) camera.position.y += Math.sin(Math.PI * e) * flight.arcHeight;
          controls.target.lerpVectors(startTarget, pos, e);
          panelFade = THREE.MathUtils.lerp(flight.startPanelFade, 1, e);
          if (flight.dir !== 'view') holoFade = e;
        } else {
          camera.position.lerpVectors(startCam, HOME_CAMERA, e);
          controls.target.lerpVectors(startTarget, new THREE.Vector3(), e);
          panelFade = flight.startPanelFade * (1 - e);
          holoFade = flight.startHoloFade * (1 - e);
        }
        if (flight.t === 1) {
          controls.enabled = true;
          if (flight.dir !== 'out') {
            controls.minDistance = current.data.radius * 1.8;
          } else {
            controls.minDistance = homeMinDistance;
            hologram.detach();
            hologram = current = null;
            panelFade = holoFade = 0;
          }
          flight = null;
        }
      } else {
        // Follow the planet: keep the camera's offset (including the user's own rotation/zoom) and turn it with the orbit.
        const offset = camera.position.clone().sub(lastPos).applyAxisAngle(THREE.Object3D.DEFAULT_UP, orbitStep);
        camera.position.copy(pos).add(offset);
        controls.target.copy(pos);
      }
      lastPos.copy(pos);
      hologram?.update(pos, camera, holoFade, dt);
      panel.syncPhenomena(isPhenomenonActive, phenomenonStatus);
      applyViewOffset();
    },
  };
}

if (import.meta.env?.DEV) {
  console.assert(wrapIndex(0, -1, 8) === 7, 'wrapIndex: Mercury prev should wrap to Neptune');
  console.assert(wrapIndex(7, 1, 8) === 0, 'wrapIndex: Neptune next should wrap to Mercury');
  console.assert(minDistanceToOrigin(new THREE.Vector3(10, 0, 0), new THREE.Vector3(-30, 0, 0)) < 1e-6, 'minDistanceToOrigin should detect chord crossing origin');
}
