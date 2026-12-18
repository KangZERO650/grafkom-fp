# Astronomi 3D — Workspace Rules

Interactive 3D Solar System Explorer for Indonesian SMP–SMA students (Grafika Komputer 2026 final project).
See `PROJECT_PLAN.md` for full design specs, roadmap, and deliverables.

## Tech Stack & Dependency Guardrails

- **Core stack:** Vanilla JavaScript (ES Modules, `"type": "module"`), **Three.js** (`^0.170.0`), **Vite** (`^5.4.11`), plain **HTML + CSS** overlay. Static build output only (GitHub Pages / Vercel).
- **Three.js addons:** Import from `three/addons/...` (`OrbitControls`, `PointerLockControls`, `GLTFLoader`, `DRACOLoader`).
- **Pre-approved optional deps only:** `gsap` (camera fly-to tween, or hand-written lerp) and `lil-gui` (dev-only tuning). Keep `package.json` minimal.
- **Explicitly excluded (do NOT introduce):**
  - No React, Vue, Svelte, or UI frameworks.
  - No TypeScript (keep `.js` ES modules matching Three.js examples).
  - No physics engines (`cannon`, `rapier`, etc.) — use hand-written kinematics (`v += g * dt; y += v * dt`) in `src/sim/gravity.js`.
  - No backend server or database.
- **Scripts:** `npm run dev`, `npm run build`, `npm run preview`.

## Code & Three.js Conventions

- **Module style:** Prefer clean factory functions (e.g., `createSystemScene()`, `createPlanet(data, loader)`, `createSun(data, loader)`) returning `{ scene/group, mesh, update(days) }`.
- **Single data source:** Store all celestial body facts and visual/real scale parameters in `src/data/planets.json`. Do not duplicate planet constants across UI, gravity demo, and scenes.
- **Renderer defaults (`src/main.js`):**
  - `WebGLRenderer({ antialias: true })`, pixel ratio capped at `Math.min(window.devicePixelRatio, 2)`, `THREE.ACESFilmicToneMapping`.
  - Use `renderer.setAnimationLoop(...)` with `THREE.Clock`.
  - Enable `logarithmicDepthBuffer: true` when implementing Real scale with AU distances.
- **Textures & Assets (`public/`):**
  - Always load assets with **relative paths** (e.g., `textures/2k_earth_daymap.jpg`, no leading `/`) so static subpath deploys (GitHub Pages) work cleanly.
  - Set `texture.colorSpace = THREE.SRGBColorSpace` on all color/albedo/skybox/emissive maps (do **not** set sRGB on data/alpha/normal/specular maps).
  - Blender terrain `.glb` files live in `public/models/terrain/`, Draco-compressed, 2K textures, baked normal maps, target `<= 5 MB` each. Keep raw `.blend` sources in `blender/` (not deployed).
- **Dev invariants:** Include lightweight `if (import.meta.env?.DEV)` `console.assert` checks for non-obvious math invariants (e.g., axial tilt stability in `src/objects/Planet.js`, kinematics in `src/sim/gravity.js`).

## Scene Graph & 3-Scale Architecture Invariants

- **System Scene (`src/scenes/SystemScene.js`):**
  - Keep the educational parent–child hierarchy:
    `SunGroup` → `OrbitPivot_<id>` (Y = orbit) → `Anchor` (`position.x = distance`) → `TiltGroup_<id>` (`rotation.order = 'YXZ'`, `rotation.set(0, -orbitAngle, tilt)` to cancel parent orbit so axial tilt stays fixed in world space) → `Planet mesh` (Y = spin) → `Clouds` / `Atmosphere` / `Ring`.
  - Attach `MoonPivot_<id>` under `Anchor` (never under `Planet mesh`), cancelling `-orbitAngle` so lunar orbit is sidereal; orient moon mesh (`rotation.y = Math.PI`) for tidal lock.
  - Sun uses `MeshBasicMaterial` + additive `Sprite` glow (`depthWrite: false`) + `PointLight(..., decay = 0)` so distant visual-scale planets stay lit, paired with low `AmbientLight(0xffffff, 0.06)`.
- **Three-Scale Flow:**
  1. **Scale 1 (System View):** `SystemScene.js`, `OrbitControls`, Visual ⇄ Real scale smooth lerp (~2s) with always-visible planet labels/sprites in Real scale.
  2. **Scale 2 (Planet Focus):** `PlanetFocus.js`, raycast click, fly-to camera, info panel from `planets.json`, side-by-side gravity drop demo vs. Earth.
  3. **Scale 3 (Surface View):** `SurfaceScene.js` MUST be a **separate `THREE.Scene`** swapped in during the fly-down transition (never merely hidden alongside `SystemScene`). Use one reusable `SurfaceScene` class configured by `src/surfaces/surfaceConfigs.js` (`PointerLockControls` + `gravity.js` jump). Prioritize **Earth + Mars + Moon** MVP before adding other bodies as config variants.
- **Rare Events (`src/events/rareEvents.js`):**
  - Timer (30–90 s) and HUD `[Trigger event]` button MUST execute the exact same event + educational pop-up code.
  - Enforce **one active event at a time** (disable button & pause timer while playing; clean teardown restoring sky/light/fog after 10–20 s; reset timer after every event).

## Educational & Course Constraints

- **Language & Audience:** Indonesian SMP–SMA IPA (`<html lang="id">` in `index.html`).
- **Scientific accuracy:** Only **Earth** depicts an ecosystem. Other bodies showcase planetary uniqueness. Gas giants have no solid ground — explore a moon (Europa, Titan, Io) or a floating platform and explicitly state this in the app.
- **Deliverables:** Maintain texture/data credits and an AI-usage disclosure in `README.md`.
