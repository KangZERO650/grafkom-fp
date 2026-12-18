import * as THREE from 'three';

const SHARED_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

// Layer 1 (FrontSide): Fresnel limb scattering across the sunlit curve of the planet surface.
const RIM_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uSunPosition;
  uniform float uIntensity;
  uniform float uPower;
  uniform float uNightMin;

  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vec3 normal = normalize(vWorldNormal);
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    vec3 sunDir = normalize(uSunPosition - vWorldPos);

    float rimBase = 1.0 - clamp(dot(normal, viewDir), 0.0, 1.0);
    float fresnel = rimBase > 0.0 ? pow(rimBase, uPower) : 0.0;
    float dayFactor = mix(uNightMin, 1.0, smoothstep(-0.28, 0.45, dot(normal, sunDir)));
    float alpha = fresnel * dayFactor * uIntensity;

    gl_FragColor = vec4(uColor, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Layer 2 (BackSide): soft outer atmospheric halo fading smoothly to 0 at its outer edge.
const HALO_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uSunPosition;
  uniform float uIntensity;
  uniform float uPower;
  uniform float uMaxDot;
  uniform float uNightMin;

  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vec3 normal = normalize(vWorldNormal);
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    vec3 sunDir = normalize(uSunPosition - vWorldPos);

    float edge = clamp(dot(-normal, viewDir) / uMaxDot, 0.0, 1.0);
    float halo = edge > 0.0 ? pow(edge, uPower) : 0.0;
    float dayFactor = mix(uNightMin, 1.0, smoothstep(-0.32, 0.45, dot(normal, sunDir)));
    float alpha = halo * dayFactor * uIntensity;

    gl_FragColor = vec4(uColor, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createAtmosphere(radius, config = {}) {
  const {
    color = '#f4c56a',
    intensity = 0.75,
    power = 3.0,
    scale = 1.14,
    rimScale = 1.015,
    haloPower = 3.2,
    nightMin = 0.05,
    sunPosition,
  } = config;

  const group = new THREE.Group();
  group.name = 'Atmosphere';

  const baseColor = new THREE.Color(color);
  const sunPos = sunPosition instanceof THREE.Vector3
    ? sunPosition.clone()
    : new THREE.Vector3(...(Array.isArray(sunPosition) ? sunPosition : [0, 0, 0]));

  const rimMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: baseColor.clone() },
      uSunPosition: { value: sunPos.clone() },
      uIntensity: { value: intensity * 0.75 },
      uPower: { value: power },
      uNightMin: { value: nightMin },
    },
    vertexShader: SHARED_VERTEX_SHADER,
    fragmentShader: RIM_FRAGMENT_SHADER,
    side: THREE.FrontSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const rimMesh = new THREE.Mesh(new THREE.SphereGeometry(radius * rimScale, 64, 32), rimMat);
  rimMesh.name = 'AtmosphereRim';
  group.add(rimMesh);

  const clampedScale = Math.max(scale, rimScale + 0.02);
  const maxDot = Math.sqrt(1 - 1 / (clampedScale * clampedScale));

  const haloMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: baseColor.clone() },
      uSunPosition: { value: sunPos.clone() },
      uIntensity: { value: intensity * 0.65 },
      uPower: { value: haloPower },
      uMaxDot: { value: maxDot },
      uNightMin: { value: nightMin },
    },
    vertexShader: SHARED_VERTEX_SHADER,
    fragmentShader: HALO_FRAGMENT_SHADER,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const haloMesh = new THREE.Mesh(new THREE.SphereGeometry(radius * clampedScale, 64, 32), haloMat);
  haloMesh.name = 'AtmosphereHalo';
  group.add(haloMesh);

  return group;
}
