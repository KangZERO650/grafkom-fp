import * as THREE from 'three';
import { NOISE_GLSL } from '../shaders/noise.js';

// One flare plays for DURATION seconds of real time (it also plays while the speed slider is at "Stopped").
const DURATION = 10;
const FLARE_SIZE = 2 / 3; // flare size relative to the Sun's radius
const CME_PUFFS = 350;
const LOOPS = [
  { width: 0.22, height: 0.55, thickness: 0.07, delay: 0.0 },
  { width: 0.30, height: 0.75, thickness: 0.06, delay: 0.25 },
  { width: 0.16, height: 0.40, thickness: 0.05, delay: 0.5 },
  { width: 0.26, height: 0.62, thickness: 0.045, delay: 0.7 },
];

const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
// 0 before `start`, rises to 1, holds, then falls back to 0 by `end`.
const envelope = (t, start, peak, hold, end) => smooth(start, peak, t) * (1 - smooth(hold, end, t));

function glowSpriteTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,240,1)');
  grad.addColorStop(0.3, 'rgba(255,210,120,0.6)');
  grad.addColorStop(1, 'rgba(255,140,40,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Plasma along a magnetic loop, drawn as turbulent smoke: the tube sways and bulges, and its glow is
// eaten away by flowing noise so it reads as wisps of gas instead of a solid pipe. uv.x runs foot to foot.
function loopMaterial(thickness) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uReveal: { value: 0 },
      uThickness: { value: thickness },
      uSeed: { value: Math.random() },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uThickness;
      uniform float uSeed;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      ${NOISE_GLSL}
      void main() {
        vUv = uv;
        vec3 p = position;
        // The loop sways slowly, more at the top than at the feet (which are anchored in the surface).
        float arch = sin(uv.x * 3.14159);
        p.z += arch * uThickness * 3.0 * sin(uTime * 0.9 + uSeed * 6.0 + uv.x * 4.0);
        p.x += arch * uThickness * 1.5 * sin(uTime * 0.7 + uSeed * 3.0);
        // Lumpy tube: bulges travel along the loop like blobs of plasma.
        float lump = valueNoise(vec3(uv.x * 10.0 - uTime * 1.2, uSeed * 10.0, uTime * 0.4));
        p += normal * uThickness * (lump - 0.3) * 1.6;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vNormalV = normalMatrix * normal;
        vViewDir = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uReveal;
      uniform float uSeed;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      ${NOISE_GLSL}
      void main() {
        // Noise coordinates wrap around the tube (cos/sin), so there is no seam, and flow toward the far foot.
        float a = vUv.y * 6.28318;
        vec3 q = vec3(vUv.x * 18.0 - uTime * 1.4, cos(a) * 2.0, sin(a) * 2.0 + uSeed * 7.0);
        float smoke = fbm(q + vec3(0.0, 0.0, uTime * 0.25));
        float wisps = fbm(q * 2.7 + vec3(uTime * 0.8, smoke * 2.0, 0.0)); // warped by the first layer: curly strands

        // 1 on the tube's centre line, 0 at its outline. The tube is much fatter than the plasma,
        // so the plasma's edge is drawn by the noise, not by the geometry.
        float facing = abs(dot(normalize(vNormalV), normalize(vViewDir)));
        float density = smoothstep(0.45, 0.95, facing * facing * facing * 0.8 + smoke * 0.7) * smoothstep(0.2, 0.7, wisps);

        // Plasma climbs from one foot to the other with a ragged front.
        float front = uReveal * 1.1 + (smoke - 0.5) * 0.15;
        float shown = 1.0 - smoothstep(front - 0.1, front, vUv.x);
        float feet = smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.94, vUv.x);

        vec3 color = mix(vec3(0.55, 0.06, 0.02), vec3(1.0, 0.45, 0.12), density);
        color = mix(color, vec3(1.0, 0.85, 0.55), smoothstep(0.7, 1.0, density));
        gl_FragColor = vec4(color * density * shown * feet * uOpacity * 0.6, 1.0); // front and back faces both add up
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/** Loop shape in a local frame: x along the surface, y straight up, from one foot over the top to the other. */
function loopGeometry(width, height, thickness) {
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI;
    pts.push(new THREE.Vector3(-Math.cos(a) * width, Math.sin(a) * height, 0));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 96, thickness, 12, false);
}

// CME as a cloud of smoke puffs, all moved on the GPU: each puff leaves the surface at its own moment,
// slows down (drag), wanders sideways, grows, and cools from white-hot to dark red as it ages.
function cmeMaterial(radius) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 }, uRadius: { value: radius }, uViewHeight: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec3 velocity;
      attribute vec3 rand; // x: size, y: launch delay, z: turbulence seed
      uniform float uTime;
      uniform float uRadius;
      uniform float uViewHeight;
      varying float vAge;
      varying vec3 vRand;
      ${NOISE_GLSL}
      void main() {
        float age = uTime - rand.y * 1.8;
        float travel = (1.0 - exp(-0.6 * max(age, 0.0))) / 0.6; // distance factor with drag
        vec3 drift = vec3(
          valueNoise(vec3(rand.z * 20.0, age * 0.6, 0.0)),
          valueNoise(vec3(0.0, rand.z * 20.0, age * 0.6)),
          valueNoise(vec3(age * 0.6, 0.0, rand.z * 20.0))) - 0.5;
        vec3 p = velocity * travel + drift * uRadius * 0.4 * travel;
        vAge = age;
        vRand = rand;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        // Puff diameter in world units (grows as the cloud expands), turned into pixels with the camera's projection.
        float size = uRadius * (0.1 + 0.2 * rand.x) * (0.4 + 0.4 * travel);
        gl_PointSize = age > 0.0 ? size * projectionMatrix[1][1] * uViewHeight * 0.5 / -mv.z : 0.0;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying float vAge;
      varying vec3 vRand;
      ${NOISE_GLSL}
      void main() {
        vec2 pc = gl_PointCoord - 0.5;
        // A ragged, slowly churning puff instead of a round dot.
        float puff = fbm(vec3(pc * 3.0 + vRand.z * 13.0, vAge * 0.4));
        float shape = smoothstep(0.5, 0.05, length(pc) + (puff - 0.45) * 0.5);
        if (shape <= 0.0) discard;
        float life = smoothstep(0.0, 0.3, vAge) * (1.0 - smoothstep(3.0, 7.5, vAge));
        vec3 color = mix(vec3(1.0, 0.85, 0.6), vec3(1.0, 0.4, 0.1), smoothstep(0.0, 1.2, vAge));
        color = mix(color, vec3(0.45, 0.08, 0.03), smoothstep(2.0, 5.5, vAge));
        gl_FragColor = vec4(color * shape * puff * life * uOpacity * 0.18, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Solar flare, attached to the Sun:
 * 1. flash: a bright spot on the surface, and the Sun's light gets stronger for a moment (planets brighten too);
 * 2. prominence: loops of plasma rise along magnetic field lines, then fade;
 * 3. coronal mass ejection (CME): a cloud of charged particles billows out into space.
 */
export function createSolarFlare({ parent, radius, light }) {
  const size = radius * FLARE_SIZE; // every flare dimension (loops, flash, CME) scales with this; only its position uses the real radius
  const root = new THREE.Group();
  root.name = 'SolarFlare';
  root.visible = false;
  parent.add(root);

  // Everything is built in a frame standing on the surface: origin on the surface, +y = outward.
  const site = new THREE.Group();
  root.add(site);

  const flash = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowSpriteTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0,
  }));
  site.add(flash);

  const loops = LOOPS.map((cfg) => {
    const thickness = cfg.thickness * size;
    const mesh = new THREE.Mesh(loopGeometry(cfg.width * size, cfg.height * size, thickness), loopMaterial(thickness));
    mesh.rotation.y = (Math.random() - 0.5) * 0.8; // loops fan out a little instead of lying in one plane
    site.add(mesh);
    return { cfg, mesh };
  });

  const velocities = new Float32Array(CME_PUFFS * 3);
  const rands = new Float32Array(CME_PUFFS * 3);
  const cmeGeometry = new THREE.BufferGeometry();
  cmeGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(CME_PUFFS * 3), 3));
  cmeGeometry.setAttribute('velocity', new THREE.BufferAttribute(velocities, 3));
  cmeGeometry.setAttribute('rand', new THREE.BufferAttribute(rands, 3));
  const cme = new THREE.Points(cmeGeometry, cmeMaterial(size));
  cme.frustumCulled = false; // puffs move far from their starting bounding sphere
  const viewSize = new THREE.Vector2();
  cme.onBeforeRender = (renderer) => { cme.material.uniforms.uViewHeight.value = renderer.getDrawingBufferSize(viewSize).y; };
  site.add(cme);

  const baseLight = light.intensity;
  let t = -1; // < 0 = not playing

  function resetPuffs() {
    for (let i = 0; i < CME_PUFFS; i++) {
      // Random direction within ~35° of straight up, with a random speed.
      const theta = Math.acos(1 - Math.random() * (1 - Math.cos(0.6)));
      const phi = Math.random() * Math.PI * 2;
      const speed = size * (0.3 + Math.random() * 0.8); // short range: the cloud stays within about one Sun radius
      velocities.set([Math.sin(theta) * Math.cos(phi) * speed, Math.cos(theta) * speed, Math.sin(theta) * Math.sin(phi) * speed], i * 3);
      rands.set([Math.random(), Math.random(), Math.random()], i * 3);
    }
    cmeGeometry.attributes.velocity.needsUpdate = true;
    cmeGeometry.attributes.rand.needsUpdate = true;
  }

  return {
    get playing() { return t >= 0; },

    /** Start a flare on the side of the Sun facing `viewer` (a world position, usually the camera), near the edge of the disc so the loops are seen side-on. */
    trigger(viewer) {
      root.updateWorldMatrix(true, false);
      const toViewer = parent.worldToLocal(viewer.clone()).normalize();
      const side = new THREE.Vector3().randomDirection().cross(toViewer).normalize();
      const normal = toViewer.clone().applyAxisAngle(side, THREE.MathUtils.degToRad(55 + Math.random() * 15));

      site.position.copy(normal).multiplyScalar(radius);
      site.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, normal);
      resetPuffs();
      root.visible = true;
      t = 0;
    },

    update(dt) {
      if (t < 0) return;
      t += dt;

      const flashLevel = envelope(t, 0, 0.3, 0.8, 2.5);
      flash.material.opacity = flashLevel;
      flash.scale.setScalar(size * (0.3 + 0.5 * flashLevel));
      light.intensity = baseLight * (1 + 0.6 * flashLevel);

      for (const { cfg, mesh } of loops) {
        const rise = smooth(0.2 + cfg.delay, 2.5 + cfg.delay, t);
        const u = mesh.material.uniforms;
        u.uTime.value = t;
        u.uReveal.value = rise;
        u.uOpacity.value = envelope(t, 0.2 + cfg.delay, 1.0 + cfg.delay, 5.5, 8.0);
        mesh.scale.y = 0.6 + 0.4 * rise; // the arch swells upward as plasma fills it
      }

      const cu = cme.material.uniforms;
      cu.uTime.value = Math.max(t - 1.2, 0); // the CME leaves a moment after the flash
      cu.uOpacity.value = envelope(t, 1.2, 1.8, 7.0, DURATION);

      if (t >= DURATION) {
        t = -1;
        root.visible = false;
        light.intensity = baseLight;
      }
    },
  };
}
