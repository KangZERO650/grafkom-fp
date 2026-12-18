import * as THREE from 'three';

const FADE_SECONDS = 1.0;
const SPIN_SPEED = 0.8; // radians/sec at the storm's core; the real storm turns once every ~6 days
// Where the storm sits on 2k_jupiter.jpg (2048×1024): centre at about (750, 622) px, ~120 × 68 px across.
// UV v counts from the bottom of the image, so v = 1 - 622/1024.
const CENTER = new THREE.Vector2(750 / 2048, 1 - 622 / 1024);
// Half size in units of the image height, so x and y use the same scale (the texture is twice as wide as tall).
const HALF_SIZE = new THREE.Vector2(60 / 1024, 34 / 1024);

// The storm's centre as a direction in the planet mesh's own frame (SphereGeometry: phi = u·2π, theta = (1 - v)·π).
const PHI = CENTER.x * Math.PI * 2;
const THETA = (1 - CENTER.y) * Math.PI;
const SPOT_DIR = new THREE.Vector3(-Math.cos(PHI) * Math.sin(THETA), Math.cos(THETA), Math.sin(PHI) * Math.sin(THETA));

const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);

/**
 * Great Red Spot (toggleable). A copy of Jupiter's surface, lit exactly the same, laid just above it.
 * Inside the oval its texture is turned around the storm's centre, so the storm visibly spins
 * counter-clockwise; a holo ring marks where it is.
 */
export function createGreatRedSpot({ planet }) {
  const uniforms = { uTime: { value: 0 }, uOpacity: { value: 0 } };
  const material = new THREE.MeshStandardMaterial({
    map: planet.mesh.material.map,
    roughness: 1,
    metalness: 0,
    transparent: true,
    depthWrite: false,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform float uTime;
        uniform float uOpacity;`)
      .replace('#include <map_fragment>', /* glsl */ `
        const vec2 center = vec2(${CENTER.x.toFixed(4)}, ${CENTER.y.toFixed(4)});
        const vec2 halfSize = vec2(${HALF_SIZE.x.toFixed(4)}, ${HALF_SIZE.y.toFixed(4)});
        vec2 e = (vMapUv - center) * vec2(2.0, 1.0) / halfSize; // 1.0 = on the storm's edge
        float rr = length(e);
        // The core turns as one piece (keeps its detail); only a thin band at the edge stretches.
        float a = uTime * ${SPIN_SPEED.toFixed(2)} * smoothstep(1.15, 0.85, rr);
        float c = cos(a), s = sin(a);
        vec2 swirled = center + mat2(c, s, -s, c) * e * halfSize / vec2(2.0, 1.0);
        diffuseColor *= texture2D(map, swirled);
        diffuseColor.a = smoothstep(1.4, 1.1, rr) * uOpacity;
        float grsRing = smoothstep(0.04, 0.0, abs(rr - 1.5)) * uOpacity;`)
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(0.05, 0.45, 0.55) * grsRing;
        diffuseColor.a = max(diffuseColor.a, grsRing);`);
  };

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(planet.data.radius * 1.002, 64, 32), material);
  mesh.name = 'GreatRedSpot';
  mesh.visible = false;
  planet.mesh.add(mesh); // turns with Jupiter

  let target = 0;
  let fade = 0;

  function setActive(on) {
    target = on ? 1 : 0;
    if (on) mesh.visible = true;
    else planet.holdSpin(null);
    return on;
  }

  return {
    get active() { return target > 0; },
    setActive,
    toggle() { return setActive(target === 0); },

    /**
     * Stop Jupiter's spin with the storm turned halfway between the camera and the Sun, so it is in daylight
     * and facing the student. Returns the world direction to look at the storm from.
     */
    turnToward(cameraPosition) {
      const center = planet.mesh.getWorldPosition(new THREE.Vector3());
      const want = cameraPosition.clone().sub(center).normalize().add(center.clone().negate().normalize());
      const toLocal = planet.tiltGroup.getWorldQuaternion(new THREE.Quaternion()).invert();
      want.applyQuaternion(toLocal);
      // Turning around the axis adds the turn angle to atan2(x, z).
      planet.holdSpin(Math.atan2(want.x, want.z) - Math.atan2(SPOT_DIR.x, SPOT_DIR.z));
      const ring = Math.hypot(SPOT_DIR.x, SPOT_DIR.z);
      const facing = new THREE.Vector3(want.x, 0, want.z).normalize().multiplyScalar(ring).setY(SPOT_DIR.y);
      return facing.applyQuaternion(toLocal.invert());
    },

    update(dt) {
      if (fade === 0 && target === 0) return;
      fade = target > fade ? Math.min(1, fade + dt / FADE_SECONDS) : Math.max(target, fade - dt / FADE_SECONDS);
      uniforms.uTime.value += dt;
      uniforms.uOpacity.value = smooth(0, 1, fade);
      if (fade === 0) {
        mesh.visible = false;
        uniforms.uTime.value = 0;
      }
    },
  };
}
