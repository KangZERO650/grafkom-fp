import * as THREE from 'three';
import { NOISE_GLSL } from '../shaders/noise.js';

const FADE_IN_SECONDS = 0.9;
const FADE_OUT_SECONDS = 0.7;
const PARTICLE_COUNT = 160;
const PLUS_X = new THREE.Vector3(1, 0, 0);

const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);

/**
 * Unit vector pointing directly away from the Sun (world origin) expressed in `parent`'s local frame.
 * Used so the sodium tail stays attached under Mercury's TiltGroup (inheriting Real-scale shrinking)
 * while always streaming anti-solar as Mercury orbits.
 */
export function antiSolarLocalDirection(worldPos, parentWorldQuat) {
  if (worldPos.lengthSq() < 1e-8) return new THREE.Vector3(1, 0, 0);
  return worldPos.clone().normalize().applyQuaternion(parentWorldQuat.clone().invert()).normalize();
}

// Dayside sodium exosphere coma: faint 589 nm sodium-gold glow hugging the sunlit limb (-X in root frame).
function comaMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vLocalNormal;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vLocalNormal = normalize(position);
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorldPos = world.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying vec3 vLocalNormal;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec3 n = normalize(vWorldNormal);
        vec3 v = normalize(cameraPosition - vWorldPos);
        float rimBase = 1.0 - clamp(dot(n, v), 0.0, 1.0);
        float rim = rimBase > 0.0 ? pow(rimBase, 2.2) : 0.0;
        // +X is anti-solar in root space, so -X faces the Sun where solar radiation sputters sodium off the crust.
        float sunSide = smoothstep(-0.45, 0.85, -vLocalNormal.x);
        vec3 sodium = vec3(1.0, 0.72, 0.16);
        float alpha = rim * (0.25 + 0.75 * sunSide) * uOpacity * 0.72;
        gl_FragColor = vec4(sodium, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

// Open tapered plume extending along +X (anti-solar). Noise is sampled on a ring around the cylinder so there is no UV seam.
function plumeMaterial(intensity, speed) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uReveal: { value: 0 },
      uIntensity: { value: intensity },
      uSpeed: { value: speed },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorldPos = world.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uReveal;
      uniform float uIntensity;
      uniform float uSpeed;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      ${NOISE_GLSL}
      void main() {
        float u = vUv.y; // 0 near Mercury, 1 at far tail tip
        float phi = vUv.x * 6.2831853;
        vec3 n = normalize(vWorldNormal);
        vec3 v = normalize(cameraPosition - vWorldPos);

        // Soft volumetric limb fade so the open cone reads as gas rather than hard geometry.
        float edgeDot = abs(dot(n, v));
        float softEdge = edgeDot > 0.0 ? pow(edgeDot, 1.35) : 0.0;

        vec2 ring = vec2(cos(phi), sin(phi));
        float streaks = fbm(vec3(ring * 2.4, u * 4.2 - uTime * uSpeed));
        float fine = fbm(vec3(ring * 5.0, u * 8.0 - uTime * (uSpeed * 1.4)));
        float wisp = smoothstep(0.22, 0.82, streaks * 0.65 + fine * 0.35);

        float reveal = 1.0 - smoothstep(max(uReveal - 0.22, 0.0), uReveal + 0.001, u);
        float tailRem = max(1.0 - u, 0.0);
        float tailFade = smoothstep(0.0, 0.14, u) * (tailRem > 0.0 ? pow(tailRem, 1.65) : 0.0);

        // Sodium D-line golden yellow near Mercury cooling to warm amber toward the tail tip.
        vec3 color = mix(vec3(1.0, 0.82, 0.28), vec3(1.0, 0.44, 0.08), smoothstep(0.05, 0.85, u));
        float alpha = softEdge * tailFade * reveal * (0.35 + 0.85 * wisp) * uOpacity * uIntensity;
        gl_FragColor = vec4(color, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

function makeTailGeometry(rBase, rTip, length, startX) {
  // CylinderGeometry axis is +Y (bottom y=-len/2 -> uv.y=0, top y=+len/2 -> uv.y=1).
  // Rotating -PI/2 around Z maps +Y to +X (anti-solar).
  const geo = new THREE.CylinderGeometry(rTip, rBase, length, 48, 32, true);
  geo.rotateZ(-Math.PI / 2);
  geo.translate(startX + length * 0.5, 0, 0);
  return geo;
}

// GPU-animated streaming sodium atoms drifting anti-solar along +X.
function particlesMaterial(radius) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uReveal: { value: 0 },
      uRadius: { value: radius },
      uViewHeight: { value: 800 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      attribute float aSpeed;
      uniform float uTime;
      uniform float uReveal;
      uniform float uRadius;
      uniform float uViewHeight;
      varying float vLife;
      varying float vVisible;
      void main() {
        float life = fract(aSeed.x + uTime * aSpeed);
        vLife = life;
        vVisible = 1.0 - smoothstep(max(uReveal - 0.18, 0.0), uReveal + 0.001, life);

        float angle = aSeed.y * 6.2831853 + uTime * 0.25 * (aSeed.z - 0.5);
        float spread = uRadius * (0.68 + life * 1.1) * (0.35 + 0.65 * aSeed.z);
        vec3 localPos = vec3(
          uRadius * (0.3 + life * 5.4),
          cos(angle) * spread,
          sin(angle) * spread
        );

        vec4 mvPos = modelViewMatrix * vec4(localPos, 1.0);
        gl_Position = projectionMatrix * mvPos;
        float sizeScale = uRadius * (0.095 - 0.04 * life);
        gl_PointSize = clamp((uViewHeight * sizeScale) / max(-mvPos.z, 0.1), 1.5, 13.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying float vLife;
      varying float vVisible;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float dotGlow = smoothstep(0.5, 0.0, d);
        float lifeRem = max(1.0 - vLife, 0.0);
        float env = smoothstep(0.0, 0.12, vLife) * (lifeRem > 0.0 ? pow(lifeRem, 1.2) : 0.0);
        vec3 color = mix(vec3(1.0, 0.86, 0.36), vec3(1.0, 0.52, 0.12), vLife);
        gl_FragColor = vec4(color, dotGlow * env * vVisible * uOpacity * 0.85);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Mercury's comet-like sodium tail (toggleable).
 * Attached to Mercury's TiltGroup so it scales cleanly in Real scale, while aligning its local +X
 * directly away from the Sun every frame.
 */
export function createSodiumTail({ parent, radius }) {
  const root = new THREE.Group();
  root.name = 'SodiumTail';
  root.visible = false;
  parent.add(root);

  const coma = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.07, 48, 24), comaMaterial());
  coma.name = 'SodiumComa';
  root.add(coma);

  const outerPlume = new THREE.Mesh(
    makeTailGeometry(radius * 0.96, radius * 1.92, radius * 5.55, radius * 0.25),
    plumeMaterial(0.46, 1.35)
  );
  outerPlume.name = 'SodiumTailOuter';
  root.add(outerPlume);

  const innerPlume = new THREE.Mesh(
    makeTailGeometry(radius * 0.72, radius * 0.92, radius * 4.5, radius * 0.25),
    plumeMaterial(0.62, 1.85)
  );
  innerPlume.name = 'SodiumTailInner';
  root.add(innerPlume);

  const seeds = new Float32Array(PARTICLE_COUNT * 3);
  const speeds = new Float32Array(PARTICLE_COUNT);
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    // Deterministic distribution so snapshots and reloads look clean and consistent.
    const h1 = ((i * 2654435761) >>> 0) / 4294967296;
    const h2 = (((i + 17) * 2246822519) >>> 0) / 4294967296;
    const h3 = (((i + 53) * 3266489917) >>> 0) / 4294967296;
    seeds.set([h1, h2, h3], i * 3);
    speeds[i] = 0.22 + h3 * 0.26;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PARTICLE_COUNT * 3), 3));
  pGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
  pGeo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  const particles = new THREE.Points(pGeo, particlesMaterial(radius));
  particles.name = 'SodiumParticles';
  particles.frustumCulled = false;
  const viewSize = new THREE.Vector2();
  particles.onBeforeRender = (renderer) => {
    particles.material.uniforms.uViewHeight.value = renderer.getDrawingBufferSize(viewSize).y;
  };
  root.add(particles);

  const worldPos = new THREE.Vector3();
  const parentQuat = new THREE.Quaternion();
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

    update(dt) {
      if (fade === 0 && target === 0) return;

      if (fade < target) fade = Math.min(target, fade + dt / FADE_IN_SECONDS);
      else if (fade > target) fade = Math.max(target, fade - dt / FADE_OUT_SECONDS);
      elapsed += dt;

      parent.updateWorldMatrix(true, false);
      parent.getWorldPosition(worldPos);
      parent.getWorldQuaternion(parentQuat);
      root.quaternion.setFromUnitVectors(PLUS_X, antiSolarLocalDirection(worldPos, parentQuat));

      const opacity = smooth(0, 1, fade);
      const reveal = smooth(0, 0.85, fade);
      coma.material.uniforms.uOpacity.value = opacity;
      for (const plume of [outerPlume, innerPlume]) {
        plume.material.uniforms.uTime.value = elapsed;
        plume.material.uniforms.uOpacity.value = opacity;
        plume.material.uniforms.uReveal.value = reveal;
      }
      particles.material.uniforms.uTime.value = elapsed;
      particles.material.uniforms.uOpacity.value = opacity;
      particles.material.uniforms.uReveal.value = reveal;

      if (fade === 0 && target === 0) {
        root.visible = false;
        elapsed = 0;
      }
    },
  };
}

if (import.meta.env?.DEV) {
  const idQuat = new THREE.Quaternion();
  const d1 = antiSolarLocalDirection(new THREE.Vector3(10, 0, 0), idQuat);
  console.assert(d1.distanceTo(new THREE.Vector3(1, 0, 0)) < 1e-6, 'antiSolarLocalDirection(+x) should point +x');
  const rot90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  const d2 = antiSolarLocalDirection(new THREE.Vector3(0, 0, -10), rot90);
  console.assert(d2.distanceTo(new THREE.Vector3(1, 0, 0)) < 1e-6, 'antiSolarLocalDirection must transform into parent local frame');
}
