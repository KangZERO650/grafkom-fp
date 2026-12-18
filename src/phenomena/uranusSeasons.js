import * as THREE from 'three';

// ---- Settings ----
const DURATION = 20;    // seconds for one whole Uranus year (84 Earth years), sped up
const YEAR = 84;        // Earth years in one Uranus year
const EQUINOX_DEG = 12; // Sun this close to the equator counts as "equinox"

/** A floating "N" or "S" label for the poles. */
function poleLabel(letter, color, size) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.font = '48px "Share Tech Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(letter, 32, 34);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), depthTest: false }));
  sprite.scale.set(size, size, 1);
  return sprite;
}

/** Text for where the Sun stands over Uranus (subsolar latitude, in degrees). */
function seasonText(sunLatDeg) {
  const lat = Math.round(Math.abs(sunLatDeg));
  if (lat < EQUINOX_DEG) return 'Sun over the equator\nEquinox · day and night everywhere';
  if (sunLatDeg > 0) return `Sun over ${lat}°N\nNorthern summer · north pole never dark`;
  return `Sun over ${lat}°S\nNorthern winter · north pole never lit`;
}

/**
 * Sideways seasons: Uranus goes once around the Sun, sped up.
 * Its axis keeps pointing the same way in space, so the north pole faces the Sun, then the equator does,
 * then the south pole. One full extra orbit means Uranus ends where it started.
 */
export function createUranusSeasons({ planet }) {
  const r = planet.data.radius;

  const labels = new THREE.Group();
  const north = poleLabel('N', '#5ff4ff', r * 0.5);
  const south = poleLabel('S', '#ffd27a', r * 0.5);
  north.position.y = r * 2;
  south.position.y = -r * 2;
  labels.add(north, south);
  labels.visible = false;
  planet.tiltGroup.add(labels); // inside the tilt group, so the labels stay on the axis

  let t = -1; // -1 = not playing
  let status = '';

  function stop() {
    t = -1;
    status = '';
    labels.visible = false;
  }

  return {
    get playing() { return t >= 0; },
    get status() { return status; }, // shown live in the info panel

    trigger() {
      t = 0;
      labels.visible = true;
    },

    stop,

    // Runs after the planets' own update: adds the sped-up orbit on top of Uranus's normal one.
    update(dt) {
      if (t < 0) return;
      t += dt;
      const progress = Math.min(t / DURATION, 1);
      const extra = progress * Math.PI * 2;
      planet.orbitPivot.rotation.y += extra;
      planet.tiltGroup.rotation.y -= extra; // keeps the axis fixed in space

      // Where is the Sun over Uranus? Compare the spin axis with the direction to the Sun.
      planet.orbitPivot.updateMatrixWorld(true);
      const axis = new THREE.Vector3(0, 1, 0).transformDirection(planet.tiltGroup.matrixWorld);
      const toSun = planet.anchor.getWorldPosition(new THREE.Vector3()).negate().normalize();
      const sunLatDeg = THREE.MathUtils.radToDeg(Math.asin(axis.dot(toSun)));
      status = `Year ${Math.round(progress * YEAR)} of ${YEAR} · ${seasonText(sunLatDeg)}`;

      if (t >= DURATION) stop();
    },
  };
}
