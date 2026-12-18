# Astronomi 3D: Interactive Solar System Explorer

**Final Project, Grafika Komputer 2026**
**Theme:** *Memanfaatkan ilmu grafika komputer untuk meningkatkan kualitas pembelajaran siswa* (topic: **Tata Surya / Solar System**, IPA SMP–SMA)

---

## 1. Red Line (Benang Merah)

> **"From the whole system down to one footstep."**
> Students learn the Solar System by zooming in through three scales. Each scale answers one question.

| Scale | Student question | What they do | What they learn |
|-------|------------------|--------------|-----------------|
| **1. System view** | *Where is everything?* | Fly freely around the Sun and the 8 orbiting planets; switch between **Visual scale** and **Real scale** | Order, relative size, orbit and rotation, day vs. year, **why diagrams are never to scale** |
| **2. Planet view** | *What makes this planet different?* | Click a planet: camera flies to it, an info panel opens, and the gravity demo plays | Facts (mass, radius, distance, temperature), **gravity comparison** |
| **3. Surface view** | *What would it feel like to stand there?* | Walk a small, detailed patch of real terrain (calderas, basins) in first person and witness a **rare event** | Terrain, atmosphere, sky color, ecosystem (Earth) or uniqueness (others), **gravity felt through the jump height**, and the science behind each event |

The **gravity** thread ties all three scales together:
- Scale 1: gravity keeps the planets in orbit.
- Scale 2: a ball dropped side by side on Earth and on the chosen planet shows the difference in *g*.
- Scale 3: the player's jump and fall use that planet's *g* (a high jump on the Moon or Mars, a heavy one near Jupiter).

So the student does not only *read* that Mars has 38% of Earth's gravity. They *see* it at Scale 2 and *feel* it at Scale 3.

### How it maps to AMT (Amati, Tiru, Modifikasi)
- **Amati:** study Three.js scene, camera and lighting basics, plus references like NASA *Eyes on the Solar System* and Solar System Scope.
- **Tiru:** rebuild a basic textured solar system (Sun + orbiting planets + OrbitControls).
- **Modifikasi:** add the parts that make it ours: the planet info panel, the gravity simulation, the scale toggle, detailed Blender terrain, rare events and the education flow.

### How it maps to the mandatory requirements
| Requirement | Where it lives |
|-------------|----------------|
| Transformations & camera control | Orbit/rotation via the scene graph (pivot groups), animated scale transition (Visual ↔ Real), camera fly-to tween, OrbitControls (system) to PointerLockControls (surface) |
| Lighting & shading | Sun as `PointLight` (planets get a real day/night side), emissive Sun with glow, `MeshStandardMaterial`, custom atmosphere shader (Fresnel rim), shadows on surfaces, animated event lighting (blue Mars sunset, eclipse darkening, aurora) |
| Texture mapping | NASA albedo maps on the far planets, Earth normal/specular/cloud/night-light maps, Saturn ring alpha texture, starfield skybox, **baked normal and color maps on the Blender terrain** (level of detail: simple far, detailed near) |
| Interactive | Raycast click on planets, scale toggle, info panel, gravity demo controls (planet picker, play/reset), first-person walk and jump, **rare-event button**, quiz (optional) |

---

## 2. Tech Stack

Keep it small. Everything runs in the browser, and the deploy is static files.

| Layer | Choice | Why |
|-------|--------|-----|
| Language | **JavaScript (ES modules)** | Matches the Three.js docs and examples; no TS setup overhead |
| 3D engine | **Three.js** (r16x+) | Suggested by the course, huge example base |
| Build / dev server | **Vite** | Zero-config, fast HMR, `npm run build` gives static output |
| Camera controls | `OrbitControls`, `PointerLockControls` (three/addons) | Built into Three.js, nothing extra to install |
| Models | `GLTFLoader` + `DRACOLoader` (three/addons), `.glb` assets | Course-recommended format; Draco keeps terrain files small |
| Detailed terrain | **Blender** (displacement from NASA elevation data, decimate, bake normal map, export `.glb`) | Real calderas and basins in close-up, light enough for school laptops |
| Elevation data | NASA MOLA (Mars), LRO LOLA (Moon), MESSENGER (Mercury) height maps | Terrain is scientifically real, not invented |
| Camera tween | **GSAP** (or hand-written lerp) | Smooth fly-to-planet; the only extra dependency worth adding |
| Debug/tuning UI | **lil-gui** (dev only) | Tune light, orbit speed and *g* live while developing |
| Gravity physics | **Hand-written kinematics** (`v += g·dt; y += v·dt`) | One formula; a physics engine would be overkill |
| UI (panels, buttons) | Plain **HTML + CSS** overlay | No framework needed for a few panels |
| Planet data | One `planets.json` file | Single source of facts for the panel, the gravity demo and the surfaces |
| Textures | [Solar System Scope textures](https://www.solarsystemscope.com/textures/) (CC BY 4.0), NASA public domain | Free, credited in the README |
| Hosting | **GitHub Pages** or **Vercel** | Free public link (mandatory output) |
| Repo | GitHub, shared with the lecturer | Mandatory output |

**Not used on purpose:** React, TypeScript, physics engines (cannon/rapier), backend or database. None of them is needed for this scope, and each would add setup time the team should spend on graphics quality (40% of the grade).

---

## 3. Hierarchy Tree

### 3a. Project folder structure

```
astronomi-3d/
├── index.html                  # canvas + HTML overlay (panels, buttons)
├── package.json
├── vite.config.js
├── README.md                   # how to run, credits, AI-usage disclosure
├── PROJECT_PLAN.md             # this file
├── public/
│   ├── textures/
│   │   ├── sun.jpg
│   │   ├── mercury.jpg  venus.jpg  earth_day.jpg  earth_night.jpg
│   │   ├── earth_clouds.png  earth_normal.jpg  earth_specular.jpg
│   │   ├── mars.jpg  jupiter.jpg  saturn.jpg  saturn_ring.png
│   │   ├── uranus.jpg  neptune.jpg  moon.jpg
│   │   ├── stars_skybox/       # 6 cube faces
│   │   └── ground/             # tiling ground textures per surface
│   ├── models/                 # .glb: trees, rocks, rover, lander, etc.
│   │   └── terrain/            # Blender terrain per surface: mars_olympus.glb, moon_crater.glb, ...
│   └── audio/                  # optional narration
├── blender/                    # .blend source files for the terrain (not deployed)
└── src/
    ├── main.js                 # renderer, loop, scene switcher
    ├── data/
    │   └── planets.json        # name, radius, distance, period, g, temp, facts, visual + real scale values
    ├── scenes/
    │   ├── SystemScene.js      # Scale 1: Sun + orbits
    │   ├── PlanetFocus.js      # Scale 2: fly-to, info panel, gravity demo
    │   └── SurfaceScene.js     # Scale 3: first-person walk (one class, configured per planet)
    ├── objects/
    │   ├── Planet.js           # sphere + textures + optional atmosphere/rings/moons
    │   ├── Sun.js              # emissive sphere + light + glow sprite
    │   └── Atmosphere.js       # Fresnel rim shader material
    ├── surfaces/
    │   └── surfaceConfigs.js   # per-planet: terrain .glb, sky color, fog, props, g, events
    ├── sim/
    │   ├── gravity.js          # drop-ball / jump kinematics (+ small self-test)
    │   └── scale.js            # Visual ↔ Real scale interpolation
    ├── events/
    │   └── rareEvents.js       # event scheduler (timer + button) and the event effects
    ├── ui/
    │   ├── infoPanel.js
    │   └── hud.js              # back button, scale toggle, event button, controls hint
    └── style.css
```

### 3b. Scene graph (what is actually in the 3D scene)

The parent–child hierarchy *is* the transformation lesson: rotating a parent pivot moves everything under it.

```
Scene
├── Skybox (starfield cube texture)
├── AmbientLight (very low, so night sides are not pure black)
└── SunGroup
    ├── Sun mesh (emissive) + glow sprite
    ├── PointLight (the only real light source in the system)
    └── for each planet:
        OrbitPivot_<planet>        ← rotates around Sun (the year)
        └── Anchor                 ← sits at the orbit distance
            ├── TiltGroup_<planet> ← axial tilt (Earth 23.4°, Uranus 97.8°), cancels the orbit rotation so the axis stays fixed in space (seasons)
            │   └── Planet mesh    ← spins on own axis (the day)
            │       ├── Atmosphere mesh (Earth, Venus, gas giants)
            │       ├── Clouds mesh (Earth)
            │       └── Ring mesh (Saturn)
            └── MoonPivot          ← not under the planet mesh, so the Moon doesn't spin with Earth's day
                └── Moon mesh      (tidally locked: same side always faces the planet)
```

The surface scene is a **separate** `Scene` (swapped in, not hidden), so the system scene does not render while walking:

```
SurfaceScene
├── Sky (background color / gradient per planet)
├── Fog (thick on Venus/Titan, thin dust on Mars, none on Mercury)
├── DirectionalLight (Sun direction, casts shadows) + HemisphereLight
├── Terrain (Blender .glb: real caldera/basin, baked normal + color maps)
├── Props (instanced rocks, trees/animals on Earth, rover on Mars)
├── Sun disc + optional parent-planet in sky (e.g., Saturn seen from Titan)
├── EventLayer (particles, extra lights, sky tint; empty until an event plays)
└── Player (camera + PointerLockControls + gravity.js jump)
```

### 3c. User flow

```
Start screen
  └─► Scale 1: System view (free orbit, NASA textures)
        ├─ [Visual scale ⇄ Real scale] toggle
        └─ click planet ─► Scale 2: Planet focus
              ├─ Info panel (facts)
              ├─ Gravity demo (ball drop vs Earth)
              ├─ [Back] ─► Scale 1
              └─ [Land / Explore] ─► (fly-down hides the swap to the Blender terrain)
                    ─► Scale 3: Surface
                    ├─ Rare event: every 30–90 s at random, or [Trigger event] button
                    └─ [Esc / Back to orbit] ─► Scale 2
```

---

## 4. Surface Content per Planet

**Important:** only Earth has an *ecosystem*. The other planets show their **uniqueness**. Gas giants have no solid surface, so we explore **a moon or a floating platform** instead. This should be said in the app, because it is itself a learning point.

| Planet | Explorable area | Uniqueness to show | *g* (m/s²) |
|--------|-----------------|--------------------|-----------|
| Mercury | Cratered gray plain | Black sky in daylight (no atmosphere), huge Sun | 3.7 |
| Venus | Volcanic rock plain | Thick orange fog, crushing heat, acid clouds | 8.9 |
| **Earth** | Small tropical patch (forest, river, animals) | **Ecosystem**: plants, water, life, blue sky | 9.8 |
| Moon (bonus) | Regolith + lander | Earth in the sky, high jumps | 1.6 |
| Mars | Red dust desert + rover | Olympus Mons on the horizon, thin dusty air, butterscotch sky | 3.7 |
| Jupiter | Floating platform in the clouds **or** Europa ice surface | Great Red Spot overhead, no solid ground | 24.8 |
| Saturn | Titan surface | Methane lakes, orange haze, Saturn in the sky | 10.4 (Titan 1.35) |
| Uranus | Floating platform | Sideways rotation (97.8° tilt), cyan haze | 8.7 |
| Neptune | Floating platform | Supersonic winds (moving cloud particles), deep blue | 11.2 |

**MVP rule:** one `SurfaceScene` class driven by `surfaceConfigs.js`. Build **Earth + Mars + Moon** fully first, then the rest as config variants (texture, sky, fog, *g*, a few props).

---

## 5. Key Features

### 5a. Scale toggle: Visual scale ⇄ Real scale

The default **Visual scale** shrinks distances and enlarges planets so everything fits on screen. **Real scale** uses true proportions. Switching between them is itself the lesson: in real scale the planets almost disappear, which shows why every textbook diagram cheats.

- **Data:** each planet in `planets.json` stores both values: `visual: { radius, distance }` and `real: { radius, distance }`.
- **Transition:** `scale.js` interpolates (lerp) between the two sets over about 2 seconds, so students watch the planets shrink and drift outward.
- **Stay findable:** in Real scale every planet gets an always-visible label/icon (sprite), because true-size planets are smaller than one pixel.
- **Precision:** store distances in AU (1 AU = Earth–Sun distance, about 150 million km), turn on `logarithmicDepthBuffer`, and set the camera's far limit large enough. This prevents flickering and objects drawn in the wrong order.
- **Info line in the HUD:** e.g. *"Real scale: if the Sun were a football, Earth would be a peppercorn 25 m away."*

### 5b. Level of detail: NASA textures far, Blender terrain near

| View | What is rendered | Source |
|------|------------------|--------|
| Scale 1–2 (far) | Textured sphere | NASA / Solar System Scope albedo maps |
| Scale 3 (near) | Detailed terrain mesh of one small area | Blender, built from real NASA elevation data |

**Blender pipeline (per surface):**
1. Download the elevation map for one area (e.g. the Olympus Mons caldera).
2. In Blender: a subdivided plane + Displace modifier using the height map, then a matching color texture.
3. Decimate to a small polygon count, then bake the lost detail into a **normal map**.
4. Export `.glb` with Draco compression, with a 2K texture and a target of **5 MB or less** per terrain.
5. Keep the `.blend` source in `blender/` (not deployed).

**Hide the swap:** the sphere-to-terrain switch happens during the fly-down animation, so the student never sees it.

| Surface | Close-up feature |
|---------|------------------|
| Mars | Olympus Mons summit caldera, or the edge of the Hellas impact basin |
| Moon | A large crater (e.g. Tycho) with central peak |
| Mercury | Rim of the Caloris impact basin |
| Earth | Small tropical valley (props matter more than terrain here) |
| Venus | Volcanic plain (Magellan radar data) |
| Gas giants | No surface → use a moon: Io volcano (Jupiter), Titan shore (Saturn) |

### 5c. Rare events (first-person surface view)

A short, dramatic, **scientifically real** event that plays around the player. Each event ends with a pop-up explaining why it happens.

**Two ways to trigger, one shared event:**
- **Timer:** an event starts at a random moment 30–90 s after landing.
- **Button:** a *[Trigger event]* button in the HUD starts one at once. With several events on one planet, the button opens a small menu so a teacher can pick the one that fits the lesson.

**Rules so the two triggers don't clash:**
- Only **one event at a time**. The button is disabled while an event plays, and the timer waits.
- After any event ends, **the timer restarts**, so a random event never fires right after a button one.
- Both triggers run **the same code**: same visuals, same explanation pop-up.
- Each event has a **fixed length** (10–20 s) and ends cleanly, restoring the normal sky, light and fog.

| Place | Event | What the student sees | Graphics technique |
|-------|-------|-----------------------|--------------------|
| Mars | **Blue sunset** | Sky turns butterscotch → blue near the Sun | Animated sky gradient + light color |
| Mars | Dust devil | A spinning column of dust crosses the plain | Particle system (rotating points) |
| Earth | Total solar eclipse | Moon covers the Sun, daylight drops, corona appears | Light intensity animation + glow sprite |
| Earth | Aurora | Green curtains in the night sky | Animated shader on a transparent plane |
| Moon | Meteorite impact | Silent flash and a dust plume, no burning trail | Point light flash + particles |
| Mercury | Sun reverses in the sky | The Sun stops and moves backwards briefly | Animated sun position |
| Venus | Cloud lightning | Flashes inside the thick orange fog | Flickering light + fog color |
| Titan / Io | Methane rain / volcanic plume | Slow-falling drops / plume rising into space | Particles with that body's low *g* |

**Optional:** a "Discovered events" checklist that fills as the student sees each event, which turns exploring into a small game (*permainan sederhana*).

**Scope:** build the events for **Earth, Mars and the Moon** first, matching the MVP surfaces.

---

## 6. Build Order (Weekly Progress = 20% of the grade)

| Week | Deliverable |
|------|-------------|
| 1 | Vite + Three.js setup, Sun + 8 NASA-textured planets orbiting, OrbitControls, deploy to the public link (deploy early) |
| 2 | Scene graph with tilt and moons, Saturn ring, skybox, raycast click, camera fly-to, **Visual ⇄ Real scale toggle** |
| 3 | Info panel from `planets.json`, gravity drop demo; **start Blender terrain for Mars + Moon** |
| 4 | Surface scene: Earth + Mars + Moon with Blender terrain, first-person walk and jump using planet *g* |
| 5 | **Rare events (timer + button) for Earth, Mars, Moon**; remaining surfaces via config, atmosphere shader, Earth night lights and clouds, shadows |
| 6 | Polish, optional quiz/narration/event checklist, README, portfolio page, 60–90 s demo video (show the scale toggle and one event), report |

---

## 7. Optional Local-Wisdom Hook (Kearifan Lokal)

If the class expects a local angle: add a **"Langit Nusantara"** toggle in the system view that shows constellations used in traditional Javanese and Indonesian *pranata mangsa* (farming calendars), e.g. **Lintang Waluku** (Orion, marks the planting season) and **Gubug Penceng** (Crux, used for finding south when sailing). It is cheap to build (points + lines on the skybox) and links astronomy to local culture.

---

## 8. Mandatory Outputs Checklist

- [ ] Public demo link (GitHub Pages / Vercel)
- [ ] GitHub repo + README, shared with the lecturer
- [ ] Demo video, 60–90 seconds
- [ ] Portfolio page: problem, solution, role of each member
- [ ] Final report
- [ ] AI-usage disclosure (which AI, and where it was used) in the README and report
