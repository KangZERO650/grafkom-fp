import * as THREE from 'three';
import data from '../data/planets.json';
import { createSun } from '../objects/Sun.js';
import { createPlanet } from '../objects/Planet.js';
import { createAurora } from '../phenomena/aurora.js';
import { createGreatRedSpot } from '../phenomena/greatRedSpot.js';
import { createSaturnHexagon } from '../phenomena/saturnHexagon.js';
import { createDustStorm } from '../phenomena/dustStorm.js';
import { createSodiumTail } from '../phenomena/sodiumTail.js';
import { createDoubleVortex } from '../phenomena/doubleVortex.js';
import { createUranusSeasons } from '../phenomena/uranusSeasons.js';
import { createGreatDarkSpot } from '../phenomena/greatDarkSpot.js';

function orbitLine(radius) {
  const pts = [];
  for (let i = 0; i < 256; i++) {
    const a = (i / 256) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, -Math.sin(a) * radius));
  }
  return new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: 0x6a7fc0, transparent: true, opacity: 0.7 })
  );
}

export function createSystemScene() {
  const scene = new THREE.Scene();
  const loader = new THREE.TextureLoader();

  const stars = loader.load('textures/eso_milkyway.jpg');
  stars.mapping = THREE.EquirectangularReflectionMapping;
  stars.colorSpace = THREE.SRGBColorSpace;
  scene.background = stars;
  scene.backgroundIntensity = 0.7;
  scene.backgroundRotation.set(THREE.MathUtils.degToRad(-28), THREE.MathUtils.degToRad(90), THREE.MathUtils.degToRad(20), 'YXZ'); // turns the bright galactic center into the default camera view, crossing the orbits diagonally

  scene.add(new THREE.AmbientLight(0xffffff, 0.06)); // keeps night sides from being pure black

  const sun = createSun(data.sun, loader);
  scene.add(sun.group);

  const planets = data.planets.map((p) => {
    const planet = createPlanet(p, loader);
    sun.group.add(planet.orbitPivot);
    planet.orbitLine = orbitLine(p.distance);
    sun.group.add(planet.orbitLine);
    return planet;
  });

  const mercury = planets.find((p) => p.data.id === 'mercury');
  const sodiumTail = createSodiumTail({ parent: mercury.tiltGroup, radius: mercury.data.radius });
  const venus = planets.find((p) => p.data.id === 'venus');
  const doubleVortex = createDoubleVortex({ parent: venus.tiltGroup, radius: venus.data.radius });
  const earth = planets.find((p) => p.data.id === 'earth');
  const aurora = createAurora({ parent: earth.tiltGroup, radius: earth.data.radius });
  const mars = planets.find((p) => p.data.id === 'mars');
  const dustStorm = createDustStorm({ parent: mars.mesh, radius: mars.data.radius });
  const greatRedSpot = createGreatRedSpot({ planet: planets.find((p) => p.data.id === 'jupiter') });
  const saturn = planets.find((p) => p.data.id === 'saturn');
  const saturnHexagon = createSaturnHexagon({ parent: saturn.mesh, radius: saturn.data.radius });
  const uranusSeasons = createUranusSeasons({ planet: planets.find((p) => p.data.id === 'uranus') });
  const neptune = planets.find((p) => p.data.id === 'neptune');
  const greatDarkSpot = createGreatDarkSpot({ parent: neptune.tiltGroup, radius: neptune.data.radius });

  return {
    scene,
    sun,
    planets,
    sodiumTail,
    doubleVortex,
    aurora,
    dustStorm,
    greatRedSpot,
    saturnHexagon,
    uranusSeasons,
    greatDarkSpot,
    update(days, dt) {
      sun.update(days, dt);
      for (const p of planets) p.update(days);
      sodiumTail.update(dt);
      doubleVortex.update(dt);
      aurora.update(dt);
      dustStorm.update(dt);
      greatRedSpot.update(dt);
      saturnHexagon.update(dt);
      uranusSeasons.update(dt); // after the planets: adds the sped-up orbit on top of Uranus's normal one
      greatDarkSpot.update(dt);
    },
  };
}
