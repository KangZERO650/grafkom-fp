import * as THREE from 'three';
import { createAtmosphere } from './Atmosphere.js';

const TAU = Math.PI * 2;
// shortcut: spin is slowed 100x so it is visible next to the orbit speed; use real ratio in a "true time" mode if added.
const SPIN_SLOWDOWN = 0.01;

function texturedSphere(loader, file, radius) {
  const map = loader.load(`textures/${file}`);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.SphereGeometry(radius, 64, 32),
    new THREE.MeshStandardMaterial({ map, roughness: 1, metalness: 0 })
  );
}

// ring.inner / ring.outer are in planet radii. The texture is a radial strip (inner edge left, outer edge right),
// so U is remapped to the distance from the center instead of RingGeometry's default planar UVs.
export function createRing(loader, ring, planetRadius) {
  const inner = planetRadius * ring.inner;
  const outer = planetRadius * ring.outer;
  const geometry = new THREE.RingGeometry(inner, outer, 128, 1);
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    uv.setXY(i, (v.length() - inner) / (outer - inner), 0.5);
  }

  const map = loader.load(`textures/${ring.texture}`);
  map.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, transparent: true, depthWrite: false, roughness: 1, metalness: 0 });
  // A flat ring is lit on one face only, so from the side away from the Sun it went black and vanished.
  // Turn the normal toward the light instead: sunlight shines through the thin ring, a bit dimmer on the far side.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      #if NUM_POINT_LIGHTS > 0
        vec3 toLight = pointLights[0].position + vViewPosition;
      #elif NUM_DIR_LIGHTS > 0
        vec3 toLight = directionalLights[0].direction;
      #else
        vec3 toLight = normal;
      #endif
      if (dot(normal, toLight) < 0.0) { normal = -normal; diffuseColor.rgb *= 0.6; }`);
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Ring';
  mesh.rotation.x = -Math.PI / 2; // RingGeometry lies in XY; lay it flat in the planet's equator
  return mesh;
}

/**
 * Scene graph per planet:
 * OrbitPivot (at Sun, rotates = year)
 * └── Anchor (at orbit distance)
 *     ├── TiltGroup (axial tilt, kept fixed in space) └── Planet mesh (spins = day) └── Clouds / Atmosphere / Ring
 *     └── MoonPivot (rotates = moon's month) └── Moon mesh (tidally locked)
 */
export function createPlanet(data, loader) {
  const orbitPivot = new THREE.Group();
  orbitPivot.name = `OrbitPivot_${data.id}`;

  const anchor = new THREE.Group();
  anchor.position.x = data.distance;
  orbitPivot.add(anchor);

  const tiltGroup = new THREE.Group();
  tiltGroup.name = `TiltGroup_${data.id}`;
  tiltGroup.rotation.order = 'YXZ'; // y cancels the orbit rotation, then z applies the tilt
  anchor.add(tiltGroup);

  const mesh = texturedSphere(loader, data.texture, data.radius);
  mesh.name = data.name;
  tiltGroup.add(mesh);

  let clouds = null;
  if (data.clouds) {
    const alphaMap = loader.load(`textures/${data.clouds}`);
    clouds = new THREE.Mesh(
      new THREE.SphereGeometry(data.radius * 1.012, 64, 32),
      new THREE.MeshStandardMaterial({ color: 0xffffff, alphaMap, transparent: true, depthWrite: false })
    );
    mesh.add(clouds);
  }

  if (data.ring) mesh.add(createRing(loader, data.ring, data.radius));
  if (data.atmosphere) mesh.add(createAtmosphere(data.radius, data.atmosphere));

  const moons = data.moons.map((m) => {
    const pivot = new THREE.Group();
    pivot.name = `MoonPivot_${m.id}`;
    const moonMesh = texturedSphere(loader, m.texture, m.radius);
    moonMesh.name = m.name;
    moonMesh.position.x = m.distance;
    moonMesh.rotation.y = Math.PI; // texture's near side (longitude 0) faces +x; turn it toward the planet
    pivot.add(moonMesh);
    anchor.add(pivot);
    return { data: m, pivot, mesh: moonMesh };
  });

  const tilt = THREE.MathUtils.degToRad(data.tiltDeg);
  const spinAt = (days) => ((TAU * days) / (data.dayHours / 24)) * SPIN_SLOWDOWN;
  let spinOffset = 0;  // added to the natural spin; keeps the planet from jumping when a hold is released
  let heldAngle = null; // while set, the planet turns to this angle and stays there (a phenomenon is being shown)

  /** Stop the day spin at `angle` (radians around the planet's axis), or pass null to let it spin again. */
  function holdSpin(angle) {
    // Pick the turn closest to where the planet is now, so it takes the short way round.
    heldAngle = angle === null ? null : mesh.rotation.y + THREE.MathUtils.euclideanModulo(angle - mesh.rotation.y + Math.PI, TAU) - Math.PI;
  }

  function update(days) {
    const orbitAngle = (TAU * days) / data.orbitDays;
    orbitPivot.rotation.y = orbitAngle;
    // Cancel the parent's orbit rotation so the axis keeps pointing the same way all year (that is what makes seasons).
    tiltGroup.rotation.set(0, -orbitAngle, tilt);
    if (heldAngle !== null) {
      const angle = THREE.MathUtils.lerp(mesh.rotation.y, heldAngle, 0.08); // ease there over about a second
      spinOffset = angle - spinAt(days);
    }
    mesh.rotation.y = spinAt(days) + spinOffset;
    if (clouds) clouds.rotation.y = mesh.rotation.y * 0.15;
    // Moon pivot also cancels the orbit rotation, so its month is measured against the stars.
    for (const m of moons) m.pivot.rotation.y = (TAU * days) / m.data.orbitDays - orbitAngle;
  }

  return { data, orbitPivot, anchor, tiltGroup, mesh, moons, update, holdSpin };
}

// Self-check: the axis must point the same way in world space at any point in the orbit,
// and opt-in atmosphere must attach only when configured.
if (import.meta.env?.DEV) {
  const stub = { load: () => new THREE.Texture() };
  const p = createPlanet({ id: 't', name: 't', texture: 'x', radius: 1, distance: 10, orbitDays: 100, dayHours: 24, tiltDeg: 23.44, moons: [] }, stub);
  const axisAt = (d) => { p.update(d); p.orbitPivot.updateMatrixWorld(true); return new THREE.Vector3(0, 1, 0).transformDirection(p.tiltGroup.matrixWorld); };
  console.assert(axisAt(0).distanceTo(axisAt(37)) < 1e-6, 'Planet axial tilt drifts with the orbit');
  console.assert(!p.mesh.getObjectByName('Atmosphere'), 'Planet without atmosphere config should not have Atmosphere child');
  const pAtmo = createPlanet({ id: 'a', name: 'a', texture: 'x', atmosphere: { color: '#f4c56a' }, radius: 1, distance: 10, orbitDays: 100, dayHours: 24, tiltDeg: 2.64, moons: [] }, stub);
  console.assert(Boolean(pAtmo.mesh.getObjectByName('Atmosphere')), 'Planet with atmosphere config should attach Atmosphere child');
}
