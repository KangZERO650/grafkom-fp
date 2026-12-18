import * as THREE from 'three';
import { NOISE_GLSL } from '../shaders/noise.js';

// ---- Settings ----
const DURATION = 18;   // seconds the storm lasts
const LAT_DEG = 22;    // dark spots form about 22° north or south of the equator
const WIDTH = 0.26;    // half-width of the storm, in radians (true size: about 13,000 km across)
const HEIGHT = 0.13;   // half-height
const DRIFT = -0.025;  // radians per second; negative = westward, the storm lags behind the planet's spin

// A shell just above the clouds: a dark oval with white clouds on its edge, lit by the Sun.
const material = () => new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 },
    uOpacity: { value: 0 },
    uCenter: { value: new THREE.Vector3(1, 0, 0) },
  },
  vertexShader: /* glsl */ `
    varying vec3 vPos;
    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;
    void main() {
      vPos = normalize(position);
      vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
      vWorldNormal = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * vec4(vWorldPos, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    uniform float uOpacity;
    uniform vec3 uCenter;
    varying vec3 vPos;
    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;
    ${NOISE_GLSL}
    void main() {
      // Position relative to the storm's centre: x = east, y = north, scaled so the oval's edge is at r = 1.
      vec3 east = normalize(cross(vec3(0.0, 1.0, 0.0), uCenter));
      vec3 north = cross(uCenter, east);
      vec2 p = vec2(dot(vPos - uCenter, east) / ${WIDTH.toFixed(3)}, dot(vPos - uCenter, north) / ${HEIGHT.toFixed(3)});
      float r = length(p);
      if (r > 1.6) discard;

      float noise = fbm(vec3(p * 2.0, uTime * 0.1));
      float dark = 1.0 - smoothstep(0.6, 1.0, r + (noise - 0.5) * 0.3);  // the dark oval
      float white = smoothstep(0.9, 1.05, r) * (1.0 - smoothstep(1.1, 1.5, r)) * smoothstep(0.5, 0.7, noise); // edge clouds

      vec3 color = mix(vec3(0.01, 0.03, 0.15), vec3(0.95), white);
      float sun = max(dot(normalize(vWorldNormal), normalize(-vWorldPos)), 0.0); // the Sun is at the origin
      gl_FragColor = vec4(color * (0.1 + sun), max(dark * 0.9, white) * uOpacity);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  transparent: true,
  depthWrite: false,
});

/** Point on the planet (in its own frame) for a latitude/longitude in radians. */
const pointAt = (lat, lon) => new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon));

/**
 * Great Dark Spot on Neptune: a storm forms, drifts west, and fades away.
 * Attached to the tilt group (not the spinning planet), so it stays on the side the student is looking at.
 */
export function createGreatDarkSpot({ parent, radius }) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.006, 128, 64), material());
  mesh.visible = false;
  parent.add(mesh);
  const u = mesh.material.uniforms;

  let t = -1; // -1 = not playing
  let lat = 0;
  let lon = 0;

  return {
    get playing() { return t >= 0; },

    // Start the storm on the side facing the camera, leaning toward the Sun so it is in daylight.
    trigger(cameraPosition) {
      const center = parent.getWorldPosition(new THREE.Vector3());
      const toCamera = cameraPosition.clone().sub(center).normalize();
      const toSun = center.clone().negate().normalize();
      const look = parent.worldToLocal(center.clone().add(toCamera).addScaledVector(toSun, 0.6)).normalize();
      lat = THREE.MathUtils.degToRad(look.y > 0 ? LAT_DEG : -LAT_DEG); // the hemisphere we can see best
      lon = Math.atan2(-look.z, look.x) - (DRIFT * DURATION) / 2;      // start a bit east, drift across the middle
      mesh.visible = true;
      t = 0;
    },

    update(dt) {
      if (t < 0) return;
      t += dt;
      u.uCenter.value.copy(pointAt(lat, lon + DRIFT * t));
      u.uTime.value = t;
      u.uOpacity.value = Math.min(t / 2, 1, (DURATION - t) / 3); // fade in 2 s, fade out over the last 3 s
      if (t >= DURATION) {
        t = -1;
        mesh.visible = false;
      }
    },
  };
}
