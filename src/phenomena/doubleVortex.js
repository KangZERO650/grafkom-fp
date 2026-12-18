import * as THREE from 'three';
import { NOISE_GLSL } from '../shaders/noise.js';

const FADE_IN_SECONDS = 1.0;
const FADE_OUT_SECONDS = 0.75;
const CAP_DEG = 28; // covers each pole from 90° down to 62° latitude
const CAP_RAD = THREE.MathUtils.degToRad(CAP_DEG);
const CAP_SIN = Math.sin(CAP_RAD);

const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);

// Swirling twin-eyed ("S"-shaped dipole) polar vortex modeled after ESA Venus Express VIRTIS infrared imagery.
// Hot infrared glow shines up through the twin eyes from deeper atmospheric layers, surrounded by a dark polar collar.
function vortexMaterial(hemisphere) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uHemi: { value: hemisphere },
      uCapSin: { value: CAP_SIN },
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocal;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vLocal = normalize(position);
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorldPos = world.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uHemi;
      uniform float uCapSin;
      varying vec3 vLocal;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      ${NOISE_GLSL}

      mat2 rot2(float a) {
        float c = cos(a), s = sin(a);
        return mat2(c, -s, s, c);
      }

      void main() {
        // Polar disc coordinates normalized to |u| = 1 at the cap boundary.
        vec2 u = normalize(vLocal).xz / uCapSin;
        float r = length(u);

        // Retrograde dipole rotation (~2.5 Earth days in nature) + inward spiral twist.
        vec2 uRot = rot2(uTime * 0.95 * uHemi) * u;
        float twist = 1.65 * exp(-r * 1.5) * uHemi;
        vec2 uSwirl = rot2(twist) * uRot;

        // Turbulent cloud domain warp so the twin eyes and S-bridge churn organically.
        float w1 = fbm(vec3(uSwirl * 3.8, uTime * 0.25)) - 0.5;
        float w2 = fbm(vec3(uSwirl * 3.8 + vec2(4.2, -2.7), uTime * 0.25)) - 0.5;
        vec2 q = uSwirl + vec2(w1, w2) * 0.14 * smoothstep(0.05, 0.45, r);

        // Twin vortex eyes (dipole) with subtle breathing motion.
        float sep = 0.23 + 0.025 * sin(uTime * 0.65);
        vec2 c1 = vec2(sep, 0.03);
        vec2 c2 = vec2(-sep, -0.03);
        float d1 = length(q - c1);
        float d2 = length(q - c2);

        float eye1 = exp(-d1 * d1 * 34.0);
        float eye2 = exp(-d2 * d2 * 34.0);
        float eyes = clamp(eye1 + eye2, 0.0, 1.0);
        float eyeCores = clamp(exp(-d1 * d1 * 180.0) + exp(-d2 * d2 * 180.0), 0.0, 1.0);

        // Bright S-shaped connecting cloud bridge between the two eyes.
        float sCurve = q.y - 0.12 * sin(q.x * 5.8);
        float bridge = exp(-sCurve * sCurve * 42.0) * smoothstep(0.46, 0.18, abs(q.x));

        // Two-fold symmetric outer spiral arms wrapping around the dipole.
        float armAngle = atan(uRot.y, uRot.x) + r * 6.5 * uHemi;
        float twoArms = 0.5 + 0.5 * cos(2.0 * armAngle + w1 * 3.0);
        float swirlNoise = fbm(vec3(cos(armAngle) * 2.4, sin(armAngle) * 2.4, r * 7.0 - uTime * 0.3));
        float spiralBand = twoArms * (0.45 + 0.75 * swirlNoise) * smoothstep(0.86, 0.22, r) * smoothstep(0.06, 0.25, r);

        // Darker, cooler polar collar encircling the hot dipole before fading cleanly into Venus.
        float collar = smoothstep(0.36, 0.64, r) * smoothstep(0.98, 0.74, r);
        float heat = clamp(eyes * 0.95 + bridge * 0.65 + spiralBand * 0.48, 0.0, 1.0);

        vec3 collarColor = vec3(0.20, 0.09, 0.03);
        vec3 armColor = vec3(0.90, 0.50, 0.12);
        vec3 hotEyeColor = vec3(1.0, 0.90, 0.45);
        vec3 color = mix(collarColor, armColor, smoothstep(0.12, 0.62, heat));
        color = mix(color, hotEyeColor, smoothstep(0.55, 0.95, heat));
        color = mix(color, vec3(0.34, 0.11, 0.03), eyeCores * 0.52);

        // Sun shading plus warm infrared thermal emission from deeper layers so the twin eyes read even in polar shadow.
        float ndotl = dot(normalize(vWorldNormal), normalize(-vWorldPos));
        float sun = 0.35 + 0.78 * smoothstep(-0.15, 0.65, ndotl);
        vec3 lit = color * sun + hotEyeColor * (eyes * 0.42 + bridge * 0.20);

        float capFade = smoothstep(1.0, 0.74, r);
        float alpha = capFade * clamp(0.45 * collar + 0.85 * heat + 0.26 * smoothstep(0.82, 0.20, r), 0.0, 0.95) * uOpacity;

        gl_FragColor = vec4(lit, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
  });
}

/**
 * Venus's twin-eyed polar double vortices (toggleable), rendered on both North and South poles.
 * Attached to Venus's TiltGroup at 1.008r so they sit cleanly beneath AtmosphereRim (1.015r)
 * and scale automatically during Visual <-> Real scale transitions.
 */
export function createDoubleVortex({ parent, radius }) {
  const root = new THREE.Group();
  root.name = 'VenusDoubleVortex';
  root.visible = false;
  parent.add(root);

  const northMesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.008, 96, 20, 0, Math.PI * 2, 0, CAP_RAD),
    vortexMaterial(1),
  );
  northMesh.name = 'VenusNorthVortex';

  const southMesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.008, 96, 20, 0, Math.PI * 2, Math.PI - CAP_RAD, CAP_RAD),
    vortexMaterial(-1),
  );
  southMesh.name = 'VenusSouthVortex';

  root.add(northMesh, southMesh);
  const mats = [northMesh.material, southMesh.material];

  let target = 0;
  let fade = 0;
  let elapsed = 0;

  function setActive(on) {
    target = on ? 1 : 0;
    if (target > 0) root.visible = true;
    return target > 0;
  }

  return {
    get active() { return target > 0; },
    get playing() { return fade > 0 || target > 0; },
    setActive,
    toggle() { return setActive(target === 0); },

    /** World direction looking down on Venus's north pole, leaning slightly toward the current camera side. */
    viewDirection(cameraPosition) {
      parent.updateWorldMatrix(true, false);
      const pole = new THREE.Vector3(0, 1, 0).transformDirection(parent.matrixWorld);
      const center = parent.getWorldPosition(new THREE.Vector3());
      return pole.add(cameraPosition.clone().sub(center).normalize().multiplyScalar(0.45)).normalize();
    },

    update(dt) {
      if (fade === 0 && target === 0) return;
      if (fade < target) fade = Math.min(target, fade + dt / FADE_IN_SECONDS);
      else if (fade > target) fade = Math.max(target, fade - dt / FADE_OUT_SECONDS);
      elapsed += dt;

      const opacity = smooth(0, 1, fade);
      for (const m of mats) {
        m.uniforms.uTime.value = elapsed;
        m.uniforms.uOpacity.value = opacity;
      }

      if (fade === 0 && target === 0) {
        root.visible = false;
        elapsed = 0;
      }
    },
  };
}

if (import.meta.env?.DEV) {
  const g = new THREE.Group();
  const dv = createDoubleVortex({ parent: g, radius: 0.95 });
  const dir = dv.viewDirection(new THREE.Vector3(0, 1, 4));
  console.assert(Math.abs(dir.length() - 1) < 1e-6 && dir.y > 0.7, 'doubleVortex.viewDirection must be a unit vector pointing over the north pole');
}
