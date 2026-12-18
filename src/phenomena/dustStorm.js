import * as THREE from 'three';
import { NOISE_GLSL } from '../shaders/noise.js';

// One storm lasts DURATION seconds of real time (it also plays while the speed slider is at "Stopped").
const DURATION = 16;
// Global storms often start in the southern hemisphere; Hellas Planitia (42°S, 70°E) is a classic birthplace.
const ORIGIN = { latDeg: -42, lonDeg: 70 };

const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);

/**
 * Unit vector, in the planet mesh's local frame, for a latitude/longitude on its texture.
 * Matches three's SphereGeometry UVs with an equirectangular map whose centre (u = 0.5) is longitude 0.
 */
export function surfaceDirection(latDeg, lonDeg) {
  const phi = (0.5 + lonDeg / 360) * Math.PI * 2; // SphereGeometry's phi = u · 2π
  const theta = THREE.MathUtils.degToRad(90 - latDeg); // colatitude
  return new THREE.Vector3(-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta));
}

// A dust shell just above the ground. Dust spreads outward from the origin with a ragged, swirling front,
// churns while it covers the planet, and is lit by the Sun so the night side stays dark.
function dustMaterial(origin) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uGrow: { value: 0 }, uOpacity: { value: 0 }, uOrigin: { value: origin } },
    vertexShader: /* glsl */ `
      varying vec3 vLocal;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vLocal = normalize(position);
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorldPos = world.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uGrow;
      uniform float uOpacity;
      uniform vec3 uOrigin;
      varying vec3 vLocal;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      ${NOISE_GLSL}
      void main() {
        vec3 n = normalize(vLocal);
        // Domain-warped noise: billowing clouds of dust that drift and curl.
        float warp = fbm(n * 3.0 + vec3(uTime * 0.05, 0.0, uTime * 0.03));
        float dust = fbm(n * 7.0 + warp * 1.8 + vec3(0.0, uTime * 0.08, 0.0));

        // Angle from the storm's birthplace; the front is ragged and moves outward as uGrow rises (radians).
        float dist = acos(clamp(dot(n, uOrigin), -1.0, 1.0));
        float front = uGrow + (warp - 0.5) * 0.9;
        float cover = 1.0 - smoothstep(front - 0.4, front, dist);
        float density = cover * smoothstep(0.2, 0.6, dust * 0.7 + cover * 0.35);

        vec3 color = mix(vec3(0.42, 0.2, 0.09), vec3(0.92, 0.58, 0.3), smoothstep(0.2, 0.75, dust)); // butterscotch haze, like photos of the 2018 storm
        float sun = max(dot(normalize(vWorldNormal), normalize(-vWorldPos)), 0.0); // the Sun sits at the world origin
        color *= 0.06 + 1.1 * sun;
        gl_FragColor = vec4(color, density * uOpacity * 0.95);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
  });
}

/**
 * Global dust storm on Mars, attached to the planet mesh (so it turns with the ground it covers):
 * 1. a local storm appears over Hellas Planitia;
 * 2. it spreads until it wraps the whole planet and hides the surface;
 * 3. the dust settles and the surface shows again.
 */
export function createDustStorm({ parent, radius }) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.015, 96, 48),
    dustMaterial(surfaceDirection(ORIGIN.latDeg, ORIGIN.lonDeg))
  );
  mesh.name = 'DustStorm';
  mesh.visible = false;
  parent.add(mesh);
  const u = mesh.material.uniforms;

  let t = -1; // < 0 = not playing

  return {
    get playing() { return t >= 0; },

    trigger() {
      mesh.visible = true;
      t = 0;
    },

    update(dt) {
      if (t < 0) return;
      t += dt;
      u.uTime.value = t;
      u.uGrow.value = 0.15 + 3.6 * smooth(0, 8, t); // from a local storm to past the far side (π ≈ 3.14)
      u.uOpacity.value = smooth(0, 1, t) * (1 - smooth(11, DURATION, t));
      if (t >= DURATION) {
        t = -1;
        mesh.visible = false;
      }
    },
  };
}

// Self-check: longitude 0 on the equator is the texture centre (u = 0.5 → phi = π), which three's sphere puts at +x.
if (import.meta.env?.DEV) {
  const d = surfaceDirection(0, 0);
  console.assert(Math.abs(d.x - 1) < 1e-6 && Math.abs(d.y) < 1e-6, 'surfaceDirection(0, 0) should be +x');
  console.assert(surfaceDirection(-42, 70).y < 0, 'Southern latitudes must point to -y');
}
