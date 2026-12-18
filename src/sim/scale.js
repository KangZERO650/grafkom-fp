import * as THREE from 'three';

// Real scale keeps Earth at its visual-scale distance (20 units = 1 AU) and shrinks everything else to true proportion.
export const AU = 20;
const EARTH_RADIUS_AU = 6371 / 149.6e6;
const SECONDS = 2;
export const REAL_HOME = new THREE.Vector3(0, 700, 1150); // frames Neptune's orbit (30 AU = 601 units)

/** Earth radii → scene units in real scale. */
export const realRadius = (earthRadii) => earthRadii * EARTH_RADIUS_AU * AU;

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
// Sizes shrink ~1000×: a geometric blend makes the shrink look steady instead of all happening at the very end.
const blendSize = (k, e) => k ** e;

/** A name tag that keeps its screen size, so sub-pixel planets can still be found. The dot marks the planet. */
function label(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.font = '600 26px "Share Tech Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#d8fbff';
  ctx.shadowColor = 'rgba(95, 244, 255, 0.8)';
  ctx.shadowBlur = 6;
  ctx.fillText(text, 128, 30);
  ctx.beginPath();
  ctx.arc(128, 52, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#5ff4ff';
  ctx.fill();

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, depthTest: false, transparent: true, opacity: 0 }));
  sprite.scale.set(0.16, 0.04, 1);
  sprite.center.set(0.5, 12 / 64); // anchor on the dot, not the middle of the tag
  sprite.renderOrder = 10;
  sprite.visible = false;
  return sprite;
}

/** Visual ⇄ Real scale: tweens planet sizes, orbit distances, moon distances and orbit lines over 2 s. */
export function createScaleToggle({ sun, planets }) {
  const items = planets.map((p) => {
    const tag = label(p.data.name);
    p.anchor.add(tag);
    return {
      p, tag,
      size: realRadius(p.data.real.radius) / p.data.radius,
      dist: p.data.real.distance * AU,
      moons: p.moons.map((m) => ({ m, size: realRadius(m.data.real.radius) / m.data.radius, dist: realRadius(m.data.real.distance) })),
    };
  });
  const sunTag = label(sun.data.name);
  sun.group.add(sunTag);
  const sunSize = realRadius(sun.data.real.radius) / sun.data.radius;

  let t = 0;       // 0 = visual, 1 = real
  let target = 0;

  function apply(e) {
    sun.setScale(blendSize(sunSize, e));
    for (const { p, tag, size, dist, moons } of items) {
      const d = THREE.MathUtils.lerp(p.data.distance, dist, e);
      p.anchor.position.x = d;
      p.orbitLine.scale.setScalar(d / p.data.distance);
      p.tiltGroup.scale.setScalar(blendSize(size, e));
      for (const { m, size: ms, dist: md } of moons) {
        m.mesh.position.x = THREE.MathUtils.lerp(m.data.distance, md, e);
        m.mesh.scale.setScalar(blendSize(ms, e));
      }
      tag.material.opacity = e;
      tag.visible = e > 0;
    }
    sunTag.material.opacity = e;
    sunTag.visible = e > 0;
  }

  return {
    /** Eased progress, 0 = visual … 1 = real. */
    get value() { return easeInOut(t); },
    get isReal() { return target === 1; },
    get moving() { return t !== target; },
    toggle() { target = 1 - target; },
    update(dt) {
      if (t === target) return;
      t = target > t ? Math.min(target, t + dt / SECONDS) : Math.max(target, t - dt / SECONDS);
      apply(easeInOut(t));
    },
  };
}

if (import.meta.env?.DEV) {
  console.assert(Math.abs(realRadius(109.2) - 0.0930) < 1e-3, 'scale: real Sun radius should be ~0.093 units');
  console.assert(Math.abs(realRadius(23481) - AU) < 0.01, 'scale: 1 AU should be ~23,481 Earth radii');
  console.assert(blendSize(0.001, 0) === 1 && Math.abs(blendSize(0.001, 1) - 0.001) < 1e-12, 'scale: size blend endpoints');
}
