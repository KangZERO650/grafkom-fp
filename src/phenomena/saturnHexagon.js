import * as THREE from 'three';
import { NOISE_GLSL } from '../shaders/noise.js';

const FADE_SECONDS = 1.0;
const CAP_DEG = 20; // the overlay covers the planet from the north pole down to 70°N
// The hexagon's jet stream runs at about 78°N: corners sin(12°) ≈ 0.21 radii from the spin axis.
const HEX_CORNER = Math.sin(THREE.MathUtils.degToRad(12));

const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);

function hexagonMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 } },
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
      varying vec3 vLocal;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      ${NOISE_GLSL}

      // Signed distance to a hexagon with inradius r (negative inside).
      float sdHexagon(vec2 p, float r) {
        const vec3 k = vec3(-0.866025404, 0.5, 0.577350269);
        p = abs(p);
        p -= 2.0 * min(dot(k.xy, p), 0.0) * k.xy;
        p -= vec2(clamp(p.x, -k.z * r, k.z * r), r);
        return length(p) * sign(p.y);
      }

      void main() {
        vec2 p = normalize(vLocal).xz; // looking straight down on the north pole
        float r = length(p);
        float d = sdHexagon(p, ${(HEX_CORNER * Math.cos(Math.PI / 6)).toFixed(4)});

        // Jet stream: a bright band of clouds racing along the six edges (~320 km/h).
        float c = cos(uTime * 0.35), s = sin(uTime * 0.35);
        vec2 q = mat2(c, -s, s, c) * p;
        float streaks = fbm(vec3(q * 28.0, d * 50.0));
        float jet = smoothstep(0.014, 0.0, abs(d)) * (0.3 + 0.9 * streaks);

        // Inside: calmer blue-grey air, and a polar vortex spinning in the middle.
        float a = atan(p.y, p.x) + r * 45.0 - uTime * 0.9;
        float swirl = fbm(vec3(cos(a) * 3.0, sin(a) * 3.0, r * 30.0));
        float inside = smoothstep(0.01, -0.02, d);
        float eye = smoothstep(0.035, 0.0, r);

        vec3 color = vec3(0.16, 0.27, 0.36) * (0.4 + 1.2 * swirl * swirl);
        color = mix(color, vec3(0.05, 0.07, 0.09), eye);
        color = mix(color, vec3(1.0, 0.88, 0.6), clamp(jet, 0.0, 1.0));
        // Half see-through inside, so Saturn's own clouds still show under the tint.
        float alpha = max(inside * (0.45 + 0.4 * eye), jet);

        // Lit by the Sun at the origin, never fully black so the shape still reads in polar winter.
        float ndotl = dot(normalize(vWorldNormal), normalize(-vWorldPos));
        color *= 0.3 + 0.9 * smoothstep(-0.1, 0.6, ndotl);

        gl_FragColor = vec4(color, alpha * uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
  });
}

/**
 * Saturn's north-pole hexagon (toggleable). Attached to Saturn's mesh so it turns with the planet,
 * like the real hexagon, which rotates at Saturn's 10.7-hour period.
 */
export function createSaturnHexagon({ parent, radius }) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.003, 96, 12, 0, Math.PI * 2, 0, THREE.MathUtils.degToRad(CAP_DEG)),
    hexagonMaterial(),
  );
  mesh.name = 'SaturnHexagon';
  mesh.visible = false;
  parent.add(mesh);
  const u = mesh.material.uniforms;

  let target = 0;
  let fade = 0;

  function setActive(on) {
    target = on ? 1 : 0;
    if (on) mesh.visible = true;
    return on;
  }

  return {
    get active() { return target > 0; },
    setActive,
    toggle() { return setActive(target === 0); },

    /** World direction to look down on the north pole from, leaning a little toward where the camera already is. */
    viewDirection(cameraPosition) {
      const pole = new THREE.Vector3(0, 1, 0).transformDirection(parent.matrixWorld);
      const center = parent.getWorldPosition(new THREE.Vector3());
      return pole.add(cameraPosition.clone().sub(center).normalize().multiplyScalar(0.5)).normalize();
    },

    update(dt) {
      if (fade === 0 && target === 0) return;
      fade = target > fade ? Math.min(1, fade + dt / FADE_SECONDS) : Math.max(target, fade - dt / FADE_SECONDS);
      u.uTime.value += dt;
      u.uOpacity.value = smooth(0, 1, fade);
      if (fade === 0) mesh.visible = false;
    },
  };
}
