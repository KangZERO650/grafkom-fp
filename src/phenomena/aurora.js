import * as THREE from 'three';
import { NOISE_GLSL } from '../shaders/noise.js';

// One aurora show lasts DURATION seconds of real time (it also plays while the speed slider is at "Stopped").
const DURATION = 15;
const MAGNETIC_TILT_DEG = 10; // Earth's magnetic axis is about 10° off its spin axis
const FIELD_LINE_L = [1.5, 2.2]; // dipole shells, in Earth radii at the magnetic equator
const FIELD_LINE_LONGITUDES = 6;

const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
// 0 before `start`, rises to 1, holds, then falls back to 0 by `end`.
const envelope = (t, start, peak, hold, end) => smooth(start, peak, t) * (1 - smooth(hold, end, t));

/**
 * Dipole field line: r = L·sin²θ (θ = magnetic colatitude), from where it leaves the surface to where it comes back.
 * Returns points in the magnetic frame (+y = magnetic north) and `s` = 0..1 along the line.
 */
export function dipoleLine(L, phi, radius, steps = 64) {
  const theta0 = Math.asin(Math.sqrt(1 / L)); // r = 1 here
  const points = [];
  const s = [];
  for (let i = 0; i <= steps; i++) {
    const theta = theta0 + (Math.PI - 2 * theta0) * (i / steps);
    const r = L * Math.sin(theta) ** 2 * radius;
    points.push(new THREE.Vector3(r * Math.sin(theta) * Math.cos(phi), r * Math.cos(theta), r * Math.sin(theta) * Math.sin(phi)));
    s.push(i / steps);
  }
  return { points, s };
}

// Hologram field lines with bright pulses sliding from the equator toward both poles:
// charged particles are guided along the field down into the polar atmosphere.
function fieldLineMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float s;
      varying float vS;
      void main() {
        vS = s;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      varying float vS;
      void main() {
        float flow = fract(abs(vS - 0.5) * 5.0 - uTime * 0.7);
        float pulse = smoothstep(0.8, 1.0, flow);
        vec3 holo = vec3(0.11, 0.9, 1.0); // the panel's cyan (#5ff4ff) in linear space
        gl_FragColor = vec4(holo * (0.12 + 1.4 * pulse) * uOpacity, 1.0);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

// Curtain ring around one magnetic pole. The geometry is a plain strip (uv.x = around the pole, uv.y = height);
// the vertex shader bends it into an oval curtain standing on the atmosphere.
function curtainMaterial(radius, hemisphere) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 }, uRadius: { value: radius }, uHemi: { value: hemisphere } },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uRadius;
      uniform float uHemi;
      varying vec2 vUv;
      varying float vNight;
      ${NOISE_GLSL}
      vec3 dirAt(float colat, float phi) {
        return vec3(sin(colat) * cos(phi), cos(colat) * uHemi, sin(colat) * sin(phi));
      }
      void main() {
        vUv = uv;
        float phi = uv.x * 6.28318;
        vec3 center = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vec3 toSun = normalize(-center); // the Sun sits at the world origin
        float night = -dot(normalize(mat3(modelMatrix) * dirAt(radians(21.0), phi)), toSun);
        // The oval reaches closer to the equator on the night side, and slowly folds and sways.
        float sway = valueNoise(vec3(cos(phi) * 3.0, sin(phi) * 3.0, uTime * 0.3)) - 0.5;
        float colat = radians(19.0 + 4.0 * night + 6.0 * sway);
        // 100 km → ~400 km above the ground, exaggerated about 3× so it reads at planet scale.
        float r = uRadius * (1.016 + uv.y * 0.12);
        vec4 world = modelMatrix * vec4(dirAt(colat, phi) * r, 1.0);
        vNight = -dot(normalize(world.xyz - center), toSun);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      varying vec2 vUv;
      varying float vNight;
      ${NOISE_GLSL}
      void main() {
        float phi = vUv.x * 6.28318;
        float h = vUv.y;
        // Noise sampled on a circle, so there is no seam where the strip closes.
        vec2 ring = vec2(cos(phi), sin(phi));
        float rays = fbm(vec3(ring * 40.0, uTime * 0.8 + h * 1.5));      // thin vertical rays
        float patches = fbm(vec3(ring * 5.0, uTime * 0.2));              // brighter and darker stretches
        float glow = pow(rays, 2.0) * 3.0 * smoothstep(0.25, 0.6, patches);
        // Sharp lower edge, soft fade upward.
        float vertical = smoothstep(0.0, 0.05, h) * pow(1.0 - h, 1.6);
        // Oxygen: green low down (~100-150 km), red higher up (200+ km). Nitrogen adds a purple fringe at the very bottom.
        vec3 color = mix(vec3(0.15, 1.0, 0.4), vec3(0.9, 0.15, 0.35), smoothstep(0.35, 0.95, h));
        color = mix(vec3(0.6, 0.2, 1.0), color, smoothstep(0.0, 0.08, h));
        float dark = smoothstep(-0.1, 0.25, vNight); // too faint to see in daylight
        gl_FragColor = vec4(color * glow * vertical * dark * uOpacity * 3.0, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * Aurora, attached to Earth's TiltGroup (so it does not spin with the day: the ovals stay lined up with the Sun):
 * 1. hologram field lines appear and pulses flow toward the poles;
 * 2. green/red curtains light up around both magnetic poles, on the night side only;
 * 3. everything fades out.
 */
export function createAurora({ parent, radius }) {
  const root = new THREE.Group();
  root.name = 'Aurora';
  root.rotation.z = THREE.MathUtils.degToRad(MAGNETIC_TILT_DEG);
  root.visible = false;
  parent.add(root);

  const lineMaterial = fieldLineMaterial();
  for (const L of FIELD_LINE_L) {
    for (let i = 0; i < FIELD_LINE_LONGITUDES; i++) {
      const { points, s } = dipoleLine(L, (i / FIELD_LINE_LONGITUDES) * Math.PI * 2 + L, radius);
      const geometry = new THREE.BufferGeometry().setFromPoints(points);
      geometry.setAttribute('s', new THREE.Float32BufferAttribute(s, 1));
      root.add(new THREE.Line(geometry, lineMaterial));
    }
  }

  const curtains = [1, -1].map((hemisphere) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 360, 1), curtainMaterial(radius, hemisphere));
    mesh.frustumCulled = false; // the shader moves every vertex, so the plane's bounding sphere is meaningless
    root.add(mesh);
    return mesh;
  });

  let t = -1; // < 0 = not playing

  return {
    get playing() { return t >= 0; },

    trigger() {
      root.visible = true;
      t = 0;
    },

    update(dt) {
      if (t < 0) return;
      t += dt;
      lineMaterial.uniforms.uTime.value = t;
      lineMaterial.uniforms.uOpacity.value = envelope(t, 0, 1.5, 11, 14);
      for (const mesh of curtains) {
        mesh.material.uniforms.uTime.value = t;
        mesh.material.uniforms.uOpacity.value = envelope(t, 2.5, 5, 12, DURATION);
      }
      if (t >= DURATION) {
        t = -1;
        root.visible = false;
      }
    },
  };
}

// Self-check: a dipole field line starts and ends on the surface, and its top sits at L radii.
if (import.meta.env?.DEV) {
  const { points } = dipoleLine(2, 0, 1);
  console.assert(Math.abs(points[0].length() - 1) < 1e-6 && Math.abs(points.at(-1).length() - 1) < 1e-6, 'Field line must start and end on the surface');
  console.assert(Math.abs(points[32].length() - 2) < 1e-6, 'Field line apex must be at L');
}
