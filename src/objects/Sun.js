import * as THREE from 'three';
import { createSolarFlare } from '../phenomena/solarFlare.js';
import { NOISE_GLSL } from '../shaders/noise.js';

const SUN_TILT_DEG = 7.25; // the Sun's axis is tilted 7.25° from the plane of Earth's orbit

const SURFACE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    vLocalPos = position;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const SURFACE_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uBrightness;

  varying vec2 vUv;
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  ${NOISE_GLSL}

  void main() {
    vec3 color = texture2D(uMap, vUv).rgb;
    vec3 dir = normalize(vLocalPos);

    // Granulation: small convection cells that slowly change shape.
    float scale = 38.0;
    float g = cells(dir * scale, uTime * 0.6);
    float granules = 1.0 - smoothstep(0.15, 0.75, g);
    // Fade the cells out when they become smaller than a pixel, otherwise they shimmer from far away.
    float detail = 1.0 - smoothstep(0.35, 0.9, fwidth(g) * 3.0);
    // Larger, slower brightness patches (supergranulation) on top.
    float patches = fbm(dir * 5.0 + vec3(0.0, uTime * 0.05, 0.0));
    color *= mix(1.0, 0.78 + 0.44 * granules, detail) * (0.85 + 0.3 * patches);

    // Limb darkening: the edge of the disc is darker and redder, because there we only see the cooler outer layer.
    // Linear law I = 1 - u(1 - mu), with a stronger u for blue light than for red.
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float mu = clamp(dot(normalize(vWorldNormal), viewDir), 0.0, 1.0);
    color *= vec3(1.0) - vec3(0.45, 0.62, 0.85) * (1.0 - mu);

    gl_FragColor = vec4(color * uBrightness, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const CORONA_VERTEX = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vCenter;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vCenter = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

// Drawn on the inside of a larger shell. For each pixel, find how close the view ray passes to the Sun's center:
// the glow depends on that height above the surface, so it looks the same from every side.
const CORONA_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uRadius;
  uniform float uShell;
  uniform float uIntensity;
  uniform vec3 uColor;

  varying vec3 vWorldPos;
  varying vec3 vCenter;

  ${NOISE_GLSL}

  void main() {
    vec3 rayDir = normalize(vWorldPos - cameraPosition);
    vec3 closest = cameraPosition + rayDir * dot(vCenter - cameraPosition, rayDir);
    vec3 offset = closest - vCenter;
    float height = length(offset) / uRadius; // 1.0 = at the surface, uShell = at the outer edge

    // Bright right at the surface, fading fast with height; the last factor brings it to exactly 0 at the shell edge.
    float h = max(height - 1.0, 0.0);
    float falloff = exp(-h * 4.0) * smoothstep(uShell, uShell - 0.4, height);
    // Streamers: noise that depends only on the direction from the center, so it is stretched outward into rays.
    vec3 around = normalize(offset);
    float streamers = fbm(around * 3.0 + vec3(uTime * 0.03, 0.0, uTime * 0.02));
    streamers *= streamers;
    float flicker = 0.92 + 0.08 * sin(uTime * 1.7 + streamers * 6.0);
    float glow = falloff * (0.35 + 2.2 * streamers) * flicker * uIntensity;

    gl_FragColor = vec4(uColor * glow, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const CORONA_SHELL = 2.6; // corona reaches 2.6 Sun radii (from the center)

export function createSun(data, loader) {
  const group = new THREE.Group();
  group.name = 'SunGroup';

  const map = loader.load(`textures/${data.texture}`);
  map.colorSpace = THREE.SRGBColorSpace;
  // Custom shader, not a lit material: the Sun is the light source, so nothing lights it.
  const surfaceMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uTime: { value: 0 },
      uBrightness: { value: 1.6 },
    },
    vertexShader: SURFACE_VERTEX,
    fragmentShader: SURFACE_FRAGMENT,
  });
  // Same role as a planet's TiltGroup, so the planet view (hologram grid, spin axis, click target) works for the Sun too.
  const tiltGroup = new THREE.Group();
  tiltGroup.name = 'TiltGroup_sun';
  tiltGroup.rotation.z = THREE.MathUtils.degToRad(SUN_TILT_DEG);
  group.add(tiltGroup);

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(data.radius, 128, 64), surfaceMaterial);
  mesh.name = data.name;
  tiltGroup.add(mesh);

  const coronaMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uRadius: { value: data.radius },
      uShell: { value: CORONA_SHELL },
      uIntensity: { value: 0.8 },
      uColor: { value: new THREE.Color(1.0, 0.6, 0.25) },
    },
    vertexShader: CORONA_VERTEX,
    fragmentShader: CORONA_FRAGMENT,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const corona = new THREE.Mesh(new THREE.SphereGeometry(data.radius * CORONA_SHELL, 64, 32), coronaMaterial);
  corona.name = 'Corona';
  group.add(corona);

  // decay 0: in visual scale, distant planets would otherwise be almost black.
  const light = new THREE.PointLight(0xffffff, 3, 0, 0);
  light.name = 'SunLight';
  group.add(light);

  const flare = createSolarFlare({ parent: tiltGroup, radius: data.radius, light });

  /** days: simulation clock (follows the speed slider). dt: real seconds since the last frame (for the flare). */
  function update(days, dt) {
    mesh.rotation.y = days * 0.01;
    const t = days * 0.1;
    surfaceMaterial.uniforms.uTime.value = t;
    coronaMaterial.uniforms.uTime.value = t;
    flare.update(dt);
  }

  /** Size factor for the scale toggle. The corona works in world space, so its radius uniform follows too. */
  function setScale(k) {
    tiltGroup.scale.setScalar(k);
    corona.scale.setScalar(k);
    coronaMaterial.uniforms.uRadius.value = data.radius * k;
  }

  return { data, group, tiltGroup, mesh, flare, update, setScale };
}
