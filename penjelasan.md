# Penjelasan Kode — PJ Aminudin Wijaya (`@KangZERO650`, NRP 5025241242)

Dokumen ini membedah **file per file** dan **baris per baris (line by line)** seluruh kode pada repositori **`Astronomi-3d-Learning`** (sinkron dengan `HEAD 3c6a66c`) yang menjadi tanggung jawab / kontribusi **Aminudin Wijaya**.

---

## Ringkasan Peta File & Tanggung Jawab

| No | File | Cakupan Baris PJ | Peran Utama |
| :-: | :--- | :--- | :--- |
| 1 | `src/objects/Atmosphere.js` | **Seluruh file (1–135)** | Shader GLSL atmosfer Fresnel 2 lapis (rim + halo) peka siang–malam Matahari |
| 2 | `src/phenomena/sodiumTail.js` | **Seluruh file (1–299)** | Fenomena ekor natrium Merkurius (anti-solar dinamis, koma, 2 kerucut plasma, 160 partikel GPU) |
| 3 | `src/phenomena/doubleVortex.js` | **Seluruh file (1–188)** | Fenomena pusaran ganda kutub Venus (kubah Utara & Selatan, dipol inframerah "S", `viewDirection`) |
| 4 | `src/data/planets.json` | **56–191** | Data visual/real scale, fakta, atmosfer, fenomena, & real footage Merkurius & Venus |
| 5 | `src/objects/Planet.js` | **2, 46, 77, 120–129** | Integrasi opt-in `createAtmosphere` pada `createPlanet` + unit assertion DEV |
| 6 | `src/scenes/SystemScene.js` | **9–10, 50–53, 69–70, 80–81** | Inisialisasi, ekspor, dan update frame-by-frame `sodiumTail` & `doubleVortex` |
| 7 | `src/scenes/PlanetFocus.js` | **6–7, 11–28, 74–83, 95, 110–125, 137–139, 149–204, 207–213, 226–231, 241–247, 252, 260, 270–295, 304–305, 311–315** | Navigasi seamless Prev/Next antar-planet (busur anti-Matahari, `dispose()` GPU, `panelFade`/`holoFade`), `resetView()` kamera Venus, & sinkronisasi fenomena |
| 8 | `src/ui/infoPanel.js` | **9–21, 28–36, 44–62, 67–87, 90, 108–109, 124–141, 148** | Layout panel scroll + footer navigasi tetap & penyeragaman tombol fenomena (`○` ↔ `●`) |
| 9 | `src/main.js` | **34–44, 58–60, 64** | Registry seragam `{ run, isActive }` untuk semua fenomena & auto-reset saat pindah planet |
| 10 | `src/style.css` | **43, 57–58, 73, 87–97, 133–144, 151–157** | Layout flex hologram, custom scrollbar cyan `5px`, gaya navigasi, & tombol aktif amber `.is-active` |

**Aset biner terkait:**
- `public/textures/2k_mercury.jpg` — tekstur permukaan Merkurius 2K (Solar System Scope, CC BY 4.0)
- `public/textures/venus_surface.jpg` — peta permukaan radar Magellan Venus (NASA Science 3D Resources, Domain publik)
- `public/videos/mercury_sodium_tail_stereo.mp4` — real footage NASA STEREO HI-1
- `public/videos/venus_double_vortex_express.mp4` — real footage ESA Venus Express VIRTIS

---

## Alur Kerja Arsitektur (Gambaran Besar)

```text
src/data/planets.json (mercury & venus + atmosphere + phenomena + video)
   │
   ├─► src/objects/Planet.js ──► src/objects/Atmosphere.js (Fresnel 2 lapis di Venus)
   │
   ├─► src/scenes/SystemScene.js
   │     ├─► src/phenomena/sodiumTail.js    (child dari mercury.tiltGroup)
   │     └─► src/phenomena/doubleVortex.js  (child dari venus.tiltGroup)
   │
   └─► src/main.js (registry phenomena { run, isActive } + onResetPhenomena)
         └─► src/scenes/PlanetFocus.js (navigasi Prev/Next, resetView, syncPhenomena)
               └─► src/ui/infoPanel.js + src/style.css (tombol ○/●, footer nav, scrollbar)
```

---

## 1. `src/objects/Atmosphere.js` (Baris 1–135 — 100% PJ)

**Fungsi:** Membuat efek pendaran atmosfer planet secara prosedural dengan **2 lapis custom GLSL shader**:
1. **Layer 1 (`AtmosphereRim`, `FrontSide`, `1.015r`)**: Pendaran Fresnel tepat di atas tepi permukaan planet.
2. **Layer 2 (`AtmosphereHalo`, `BackSide`, `1.14r`)**: Halo lembut di luar siluet bola yang memudar mulus ke `0` pada tepi luar (mencegah garis cincin keras).

### Bedah Baris per Baris

- **Baris 1:** `import * as THREE from 'three';` — mengimpor library Three.js.
- **Baris 3–13 (`SHARED_VERTEX_SHADER`):** Vertex shader bersama untuk kedua lapis atmosfer.
  - **Baris 4–5:** Deklarasi `varying vec3 vWorldNormal` dan `vWorldPos` untuk meneruskan normal & posisi dalam *world space* ke fragment shader.
  - **Baris 7–8:** `vec4 worldPos = modelMatrix * vec4(position, 1.0);` — mengubah posisi vertex dari ruang lokal bola ke ruang dunia (penting agar arah Matahari `(0,0,0)` akurat meskipun planet sedang mengorbit/berotasi).
  - **Baris 9:** Menyimpan koordinat XYZ dunia ke `vWorldPos`.
  - **Baris 10:** `vWorldNormal = normalize(mat3(modelMatrix) * normal);` — mengubah vektor normal permukaan ke ruang dunia lalu menormalisasinya (aman karena skala bola seragam).
  - **Baris 11–12:** Memproyeksikan posisi dunia ke *clip space* (`projectionMatrix * viewMatrix * worldPos`).
- **Baris 15–40 (`RIM_FRAGMENT_SHADER`):** Fragment shader lapisan dalam (`FrontSide`).
  - **Baris 17–21:** Uniform dari JS: `uColor` (warna atmosfer), `uSunPosition` (posisi Matahari), `uIntensity` (kecerahan), `uPower` (ketajaman tepi Fresnel), `uNightMin` (kecerahan minimum sisi malam).
  - **Baris 23–24:** Menerima `vWorldNormal` dan `vWorldPos` hasil interpolasi rasterizer.
  - **Baris 27:** Normalisasi ulang `vWorldNormal` (hasil interpolasi linear antar-vertex bisa memiliki panjang `< 1`).
  - **Baris 28:** `viewDir = normalize(cameraPosition - vWorldPos);` — vektor satuan dari titik permukaan menuju kamera.
  - **Baris 29:** `sunDir = normalize(uSunPosition - vWorldPos);` — vektor satuan dari titik permukaan menuju Matahari.
  - **Baris 31:** `rimBase = 1.0 - clamp(dot(normal, viewDir), 0.0, 1.0);` — inti **efek Fresnel**: di tengah bola `dot(N, V) ≈ 1` sehingga `rimBase ≈ 0` (transparan, tekstur planet tetap jernih); di tepi lengkungan bola `dot(N, V) → 0` sehingga `rimBase → 1` (terang).
  - **Baris 32:** `fresnel = rimBase > 0.0 ? pow(rimBase, uPower) : 0.0;` — menajamkan kurva jatuh pendaran ke tepi; guard `> 0.0` mencegah `NaN` pada GLSL `pow(0.0, p)`.
  - **Baris 33:** `dayFactor = mix(uNightMin, 1.0, smoothstep(-0.28, 0.45, dot(normal, sunDir)));` — pencahayaan siang–malam: sisi siang penuh (`1.0`), transisi senja halus di sekitar garis terminator (`-0.28..0.45`), dan sisi malam meredup ke `uNightMin` (`0.05`).
  - **Baris 34:** Mengalikan kurva Fresnel, faktor siang–malam, dan intensitas menjadi `alpha`.
  - **Baris 36:** Output warna RGBA (`gl_FragColor`).
  - **Baris 37–38:** `#include <tonemapping_fragment>` dan `#include <colorspace_fragment>` — chunk bawaan Three.js agar output shader mengikuti `ACESFilmicToneMapping` dan encoding sRGB milik renderer.
- **Baris 42–68 (`HALO_FRAGMENT_SHADER`):** Fragment shader lapisan halo luar (`BackSide`).
  - **Baris 44–53:** Uniform (ditambah `uMaxDot` untuk normalisasi ketebalan tepi bola luar) dan varying.
  - **Baris 55–57:** Menghitung ulang `normal`, `viewDir`, dan `sunDir`.
  - **Baris 59:** `edge = clamp(dot(-normal, viewDir) / uMaxDot, 0.0, 1.0);` — karena bola halo dirender sisi dalamnya (`BackSide`), normal menghadap keluar berlawanan dengan `viewDir`, sehingga `dot(-normal, viewDir)` bernilai `0` tepat di batas siluet terluar dan membesar ke arah dalam. Dibagi `uMaxDot` (nilai maksimum `dot` pada tepi planet dalam) agar memudar sempurna dari `1` di tepi planet ke `0` di batas bola halo.
  - **Baris 60–62:** Menghitung falloff pangkat `uPower`, `dayFactor` terhadap Matahari, dan `alpha`.
  - **Baris 64–66:** Output warna + chunk tonemapping & colorspace Three.js.
- **Baris 70–80 (`createAtmosphere`):** Deklarasi factory dengan nilai default konfigurasi (`color = '#f4c56a'`, `intensity = 0.75`, `power = 3.0`, `scale = 1.14`, `rimScale = 1.015`, `haloPower = 3.2`, `nightMin = 0.05`, `sunPosition`).
- **Baris 82–83:** Membuat `THREE.Group` bernama `'Atmosphere'` sebagai wadah kedua lapis.
- **Baris 85–88:** Mengonversi warna hex ke `THREE.Color`, dan menormalisasi `sunPosition` (mendukung `Vector3`, array `[x,y,z]`, atau default origin `[0, 0, 0]` tempat Matahari berada; juga dipakai `CompareView.js` dengan `SUN_FAR`).
- **Baris 90–104 (`rimMat`):** Membuat `ShaderMaterial` untuk lapisan dalam dengan `side: THREE.FrontSide`, `transparent: true`, `depthWrite: false` (agar tidak menutup objek transparan lain di belakangnya), dan `blending: THREE.AdditiveBlending` (cahaya pendaran menjumlah ke warna latar, seperti hamburan cahaya atmosfer nyata).
- **Baris 106–108:** Membuat mesh bola `SphereGeometry(radius * rimScale, 64, 32)` bernama `'AtmosphereRim'` dan menambahkannya ke `group`.
- **Baris 110–111:**
  - `clampedScale = Math.max(scale, rimScale + 0.02);` — menjamin bola halo selalu lebih besar dari bola rim (anti *z-fighting*).
  - `maxDot = Math.sqrt(1 - 1 / (clampedScale * clampedScale));` — rumus trigonometri sudut garis singgung bola dalam dari titik pada bola luar ($\cos \theta = \sqrt{1 - (1/s)^2}$), sehingga kurva halo mencapai puncak tepat di tepi planet.
- **Baris 113–128 (`haloMat`):** Membuat `ShaderMaterial` lapisan luar dengan `side: THREE.BackSide`, `AdditiveBlending`, `depthWrite: false`.
- **Baris 130–132:** Membuat mesh bola `'AtmosphereHalo'` dengan radius `radius * clampedScale` dan menambahkannya ke `group`.
- **Baris 134–135:** Mengembalikan `group` agar bisa dipasang sebagai child dari mesh planet.

---

## 2. `src/phenomena/sodiumTail.js` (Baris 1–299 — 100% PJ)

**Fungsi:** Mensimulasikan **ekor gas natrium (589 nm)** milik Merkurius yang selalu mengarah lurus menjauhi Matahari (*anti-solar*) akibat tekanan radiasi Matahari. Ditempelkan di `mercury.tiltGroup` sehingga otomatis ikut mengecil saat *Real scale*, terdiri dari **3 lapisan visual**:
1. Koma eksosfer sisi siang (`1.07r`).
2. Dua kerucut plasma terbuka (`outerPlume` + `innerPlume`) dengan noise prosedural `fbm` tanpa jahitan UV.
3. 160 partikel ion natrium yang dianimasikan penuh di GPU (vertex shader).

### Bedah Baris per Baris

- **Baris 1–2:** Impor `THREE` dan `NOISE_GLSL` (berisi fungsi `fbm` 3D dari `src/shaders/noise.js`).
- **Baris 4–9:** Konstanta konfigurasi: durasi fade-in (`0.9` dtk), fade-out (`0.7` dtk), jumlah partikel (`160`), vektor referensi sumbu lokal `+X` (`PLUS_X`), dan helper `smooth(a, b, x)` memakai `THREE.MathUtils.smoothstep`.
- **Baris 11–19 (`antiSolarLocalDirection`):** Fungsi murni (diekspor untuk pengujian) menghitung vektor satuan arah menjauhi Matahari `(0,0,0)` dalam ruang koordinat lokal `parent`:
  - **Baris 17:** Guard jika `worldPos` sangat dekat nol, kembalikan `(1, 0, 0)`.
  - **Baris 18:** Menormalisasi `worldPos` (vektor dunia dari Matahari → Merkurius = arah *anti-solar*), lalu memutarnya dengan **invers quaternion dunia milik parent** (`parentWorldQuat.clone().invert()`) agar hasilnya ada di koordinat lokal `tiltGroup`.
- **Baris 21–58 (`comaMaterial`):** Shader koma eksosfer natrium di sekitar bola Merkurius.
  - **Baris 24:** Uniform `uOpacity` untuk fade-in/out.
  - **Baris 25–35 (Vertex):** Meneruskan normal lokal (`vLocalNormal`), normal dunia (`vWorldNormal`), dan posisi dunia (`vWorldPos`).
  - **Baris 36–53 (Fragment):**
    - **Baris 42–45:** Efek Fresnel tepi (`pow(1 - dot(n, v), 2.2)`).
    - **Baris 47:** `sunSide = smoothstep(-0.45, 0.85, -vLocalNormal.x);` — karena `+X` adalah arah menjauhi Matahari, maka `-X` adalah sisi siang tempat radiasi Matahari melepaskan atom natrium dari kerak.
    - **Baris 48–50:** Warna kuning-emas garis spektrum D natrium `vec3(1.0, 0.72, 0.16)` dengan alpha yang menguat di sisi siang.
    - **Baris 51–52:** Tonemapping & colorspace.
  - **Baris 54–57:** `transparent: true`, `depthWrite: false`, `blending: THREE.AdditiveBlending`.
- **Baris 60–122 (`plumeMaterial`):** Shader kerucut gas ekor yang mengalir ke `+X`.
  - **Baris 63–69:** Uniform: `uTime`, `uOpacity`, `uReveal` (animasi ekor memanjang dari pangkal ke ujung saat dinyalakan), `uIntensity`, dan `uSpeed` (kecepatan aliran gas).
  - **Baris 70–80 (Vertex):** Meneruskan `vUv`, `vWorldNormal`, `vWorldPos`.
  - **Baris 81–116 (Fragment):**
    - **Baris 90:** Menyisipkan `${NOISE_GLSL}` (`fbm`, `valueNoise`, `hash3`).
    - **Baris 92–93:** `u = vUv.y` (`0` di dekat Merkurius → `1` di ujung ekor), `phi = vUv.x * 2π` (sudut keliling tabung).
    - **Baris 98–99:** `softEdge = pow(abs(dot(n, v)), 1.35);` — kebalikan Fresnel: tepi siluet kerucut memudar ke `0` agar terlihat seperti awan gas volumetrik, bukan kerucut geometris keras.
    - **Baris 101–104:** `vec2 ring = vec2(cos(phi), sin(phi));` — trik sampling noise 3D pada lingkaran `(cos φ, sin φ, u - t)` supaya **tidak ada garis sambungan (UV seam)** pada keliling silinder! Menggabungkan dua frekuensi `fbm` (`streaks` kasar + `fine` halus) yang mengalir menjauhi planet (`- uTime * uSpeed`).
    - **Baris 106:** `reveal` — masker memanjang progresif mengikuti `uReveal`.
    - **Baris 107–108:** `tailFade` — memudar lembut di pangkal (`u: 0..0.14`) dan mengecil eksponensial menuju ujung ekor (`pow(1 - u, 1.65)`).
    - **Baris 111–115:** Gradasi warna dari kuning-emas natrium ke oranye-amber hangat di ujung ekor, dikalikan seluruh faktor menjadi `alpha`.
  - **Baris 117–121:** `AdditiveBlending`, `depthWrite: false`, `side: THREE.DoubleSide` (agar dinding dalam & luar kerucut sama-sama terlihat memberi kedalaman volumetrik).
- **Baris 124–131 (`makeTailGeometry`):**
  - **Baris 127:** Membuat `CylinderGeometry(rTip, rBase, length, 48, 32, true)` tanpa tutup (`openEnded = true`).
  - **Baris 128:** `geo.rotateZ(-Math.PI / 2);` — memutar sumbu default silinder `+Y` menjadi `+X` (arah anti-solar).
  - **Baris 129:** Menggeser pangkal kerucut mulai dari `startX`.
- **Baris 134–188 (`particlesMaterial`):** Shader GPU untuk 160 partikel ion natrium.
  - **Baris 136–142:** Uniform termasuk `uRadius` (radius Merkurius) dan `uViewHeight` (tinggi viewport dalam piksel agar ukuran titik konsisten di semua resolusi/DPI).
  - **Baris 143–169 (Vertex):**
    - **Baris 144–145:** Atribut per-partikel `aSeed` (3 angka acak deterministik) dan `aSpeed`.
    - **Baris 153–155:** `life = fract(aSeed.x + uTime * aSpeed);` — siklus hidup tak terbatas `0..1` langsung di GPU tanpa update buffer CPU tiap frame; `vVisible` menyembunyikan partikel di luar jangkauan `uReveal`.
    - **Baris 157–163:** Menghitung posisi lokal tiap partikel yang melayang sepanjang `+X` (`0.3r` sampai `5.7r`) dengan sedikit spiral dan pelebaran radial (`spread`).
    - **Baris 165–168:** Memproyeksikan ke clip space dan menghitung `gl_PointSize` dengan perspektif terbalik (`1 / -mvPos.z`) di-clamp antara `1.5` hingga `13.0` px.
  - **Baris 170–183 (Fragment):** Menggambar tiap titik menjadi bulatan berpendar lembut (`smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5))`), dengan amplop fade-in/out siklus hidup dan gradasi kuning → oranye.
- **Baris 195–290 (`createSodiumTail`):** Factory utama.
  - **Baris 196–199:** Membuat `THREE.Group` `'SodiumTail'`, awal `visible = false`, ditempel ke `parent` (`mercury.tiltGroup`).
  - **Baris 201–203:** Membuat mesh `SodiumComa` (`1.07r`).
  - **Baris 205–217:** Membuat 2 lapis kerucut: `outerPlume` (lebih lebar & panjang hingga `5.8r`, total jarak terjauh `10 + 2.20 = 12.20` — aman di bawah halo Venus `13.42`) dan `innerPlume` (inti lebih rapat & lebih terang/cepat).
  - **Baris 219–228:** Menghasilkan `seeds` dan `speeds` menggunakan hash integer deterministik (angka prima Knuth/xxHash) agar sebaran partikel selalu rapi & konsisten setiap reload.
  - **Baris 229–240:** Membangun `BufferGeometry` + `THREE.Points`, menonaktifkan `frustumCulled` (karena posisi partikel dihitung di vertex shader, bukan dari array `position` yang bernilai nol), dan memasang hook `onBeforeRender` untuk memperbarui `uViewHeight` sesuai tinggi buffer renderer.
  - **Baris 242–246:** Scratch vector/quaternion (menghindari alokasi objek baru tiap frame / bebas GC pause) serta state `target` (`0`/`1`), `fade` (`0..1`), dan `elapsed`.
  - **Baris 248–252 (`setActive`):** Mengubah `target` ON/OFF dan langsung menyalakan `root.visible = true` saat dinyalakan.
  - **Baris 254–258:** API publik: getter `active`, `playing`, metode `setActive`, dan `toggle()`.
  - **Baris 260–288 (`update(dt)`):**
    - **Baris 261:** Early-return jika sudah mati total (`fade === 0 && target === 0`) → nol beban GPU/CPU saat idle.
    - **Baris 263–265:** Transisi halus `fade` menuju `target` dan akumulasi waktu `elapsed` (menggunakan `dt` nyata, tetap mengalir walau slider `Speed = Stopped`).
    - **Baris 267–270:** Memperbarui world matrix `parent`, mengambil posisi & rotasi dunia Merkurius, lalu memutar `root.quaternion` sehingga sumbu lokal `+X` selalu sejajar dengan `antiSolarLocalDirection(...)`.
    - **Baris 272–282:** Menghitung kurva `opacity` dan `reveal`, lalu mengirimkannya ke semua uniform koma, 2 kerucut, dan partikel.
    - **Baris 284–287:** Saat selesai fade-out (`fade === 0 && target === 0`), menyembunyikan `root` dan mereset `elapsed = 0`.
- **Baris 292–299 (`import.meta.env?.DEV`):** Unit assertion otomatis di mode development untuk memverifikasi `antiSolarLocalDirection` pada posisi `(+10, 0, 0)` dan kasus parent terputar `90°`.

---

## 3. `src/phenomena/doubleVortex.js` (Baris 1–188 — 100% PJ)

**Fungsi:** Mensimulasikan **Polar Double Vortex** Venus — siklon kutub bermata dua berbentuk huruf **"S"** yang berputar retrograde (berdasarkan pengamatan inframerah ESA *Venus Express* VIRTIS). Dipasang di **Kutub Utara dan Kutub Selatan** pada `1.008r` (tepat di antara permukaan `1.000r` dan `AtmosphereRim` `1.015r`).

### Bedah Baris per Baris

- **Baris 1–2:** Impor `THREE` dan `NOISE_GLSL`.
- **Baris 4–10:** Konstanta: `FADE_IN_SECONDS = 1.0`, `FADE_OUT_SECONDS = 0.75`, sudut kubah kutub `CAP_DEG = 28°` (menutup lintang `90°` hingga `62°`), konversi radian `CAP_RAD`, proyeksi jari-jari cakram kutub `CAP_SIN = sin(28°)`, serta helper `smooth`.
- **Baris 14–111 (`vortexMaterial(hemisphere)`):** Membuat `ShaderMaterial` untuk kubah kutub (`hemisphere = +1` Utara, `-1` Selatan).
  - **Baris 16–21:** Uniform: `uTime`, `uOpacity`, `uHemi` (membalik arah putar antara Utara & Selatan), `uCapSin`.
  - **Baris 22–32 (Vertex):** Menyimpan `vLocal = normalize(position)` (vektor satuan pada bola lokal), `vWorldPos`, dan `vWorldNormal`.
  - **Baris 33–107 (Fragment):**
    - **Baris 43–46 (`rot2`):** Helper matriks rotasi 2×2 untuk memutar koordinat polar.
    - **Baris 50–51:** `vec2 u = normalize(vLocal).xz / uCapSin;` — memproyeksikan titik kubah bola ke cakram polar 2D di bidang XZ yang ternormalisasi (`r = 0` di kutub, `r = 1` tepat di pinggir kubah `62°`).
    - **Baris 54–56:** Rotasi dipol retrograde (`uTime * 0.95 * uHemi`) + puntiran spiral eksponensial ke pusat (`twist = 1.65 * exp(-r * 1.5) * uHemi`).
    - **Baris 59–61:** *Domain warping* berbasis 2 sampel `fbm` untuk memberi turbulensi awan organik pada mata pusaran dan jembatan "S" (diredam di pusat `smoothstep(0.05, 0.45, r)`).
    - **Baris 64–73 (Mata Kembar / Dipole):**
      - `sep = 0.23 + 0.025 * sin(uTime * 0.65);` — jarak antar-kedua mata pusaran yang sedikit berdenyut.
      - Menempatkan dua pusat pusaran `c1`, `c2` berlawanan arah, lalu menghitung pendaran Gaussian (`exp(-d² * 34.0)`) untuk kedua mata (`eyes`) dan inti gelap terdalam (`eyeCores`, `exp(-d² * 180.0)`).
    - **Baris 76–77 (Jembatan "S"):** Kurva sinus `sCurve = q.y - 0.12 * sin(q.x * 5.8)` dibentuk menjadi pita Gaussian yang menghubungkan kedua mata pusaran.
    - **Baris 80–83 (Lengan Spiral Luar):** Dua lengan spiral simetris (`cos(2.0 * armAngle + ...)`) dimodulasi dengan `fbm` agar tampak seperti pita awan siklon yang tergulung masuk.
    - **Baris 86–87:** `collar` membentuk cincin dingin gelap (*polar collar*) di sekeliling dipol; `heat` menggabungkan intensitas mata, jembatan "S", dan lengan spiral.
    - **Baris 89–94 (Palet Inframerah VIRTIS):** Pencampuran warna dari cokelat gelap collar (`0.20, 0.09, 0.03`) → oranye-emas lengan (`0.90, 0.50, 0.12`) → kuning-putih panas di kedua mata (`1.0, 0.90, 0.45`), dengan sedikit kontras gelap di pusat inti mata (`eyeCores`).
    - **Baris 97–99 (Pencahayaan + Emisi Termal):** Menggabungkan pencahayaan Matahari (`ndotl`) dengan pendaran emisi inframerah mandiri dari kedua mata dan jembatan sehingga struktur dipol tetap terbaca jelas bahkan di belahan gelap kutub.
    - **Baris 101–102:** `capFade = smoothstep(1.0, 0.74, r);` memudarkan tepi kubah dengan mulus ke tekstur Venus tanpa batas potong.
    - **Baris 104–106:** Output RGBA + tonemapping & colorspace.
  - **Baris 108–110:** `transparent: true`, `depthWrite: false` (normal alpha blending, bukan additive, agar *polar collar* gelap tetap bisa menggelapkan latar).
- **Baris 118–181 (`createDoubleVortex`):** Factory utama.
  - **Baris 119–122:** Membuat grup `'VenusDoubleVortex'` (awal tersembunyi) di bawah `venus.tiltGroup`.
  - **Baris 124–128:** Geometri kubah Kutub Utara (`thetaStart = 0`, `thetaLength = CAP_RAD`) di `radius * 1.008`.
  - **Baris 130–134:** Geometri kubah Kutub Selatan (`thetaStart = Math.PI - CAP_RAD`, `thetaLength = CAP_RAD`) di `radius * 1.008` — normal tetap menghadap keluar (`FrontSide`).
  - **Baris 136–137:** Menambahkan kedua kubah ke `root` dan menyimpan kedua material di array `mats`.
  - **Baris 139–153:** State `target`, `fade`, `elapsed`, plus API `active`, `playing`, `setActive`, `toggle()`.
  - **Baris 156–161 (`viewDirection`):** Menghitung vektor arah kamera ideal untuk melihat kutub Utara Venus: mengambil vektor sumbu kutub Utara dunia Venus (`(0, 1, 0)` ditransformasikan oleh `parent.matrixWorld`), lalu memiringkannya sedikit (`0.45`) ke arah posisi kamera saat ini agar transisi *panning* terasa natural dan tidak tegak lurus kaku (*gimbal-lock free*).
  - **Baris 163–179 (`update(dt)`):** Menggerakkan fade-in/out, memperbarui `uTime` & `uOpacity` pada kedua kubah, lalu menyembunyikan grup ketika selesai fade-out.
- **Baris 183–188 (`import.meta.env?.DEV`):** Unit assertion memastikan `viewDirection(...)` mengembalikan vektor satuan yang menghadap ke atas kutub Utara (`dir.y > 0.7`).

---

## 4. `src/data/planets.json` (Baris 56–191 — Bagian PJ Merkurius & Venus)

**Fungsi:** *Single source of truth* untuk seluruh properti fisika, visual, real scale, fakta edukatif, fenomena, dan video real footage.

### Bedah Baris per Baris

- **Baris 56–120 (Objek `mercury`):**
  - **Baris 57–65:** Identitas (`id`, `name`), tekstur (`2k_mercury.jpg`), parameter skala visual (`radius: 0.38`, `distance: 10`), periode orbit (`orbitDays: 87.97`), periode rotasi sideris (`dayHours: 1407.6` ≈ 58 hari 15 jam), kemiringan sumbu hampir tegak (`tiltDeg: 0.03°`), dan `moons: []`.
  - **Baris 66–67:** Percepatan gravitasi `g: 3.7` m/s² (dipakai simulasi drop test & Compare) dan ringkasan `summary`.
  - **Baris 68–101:** Array 8 pasang `[label, value]` pada `facts` (`Diameter`, `Mass`, `Distance from Sun`, `Day length`, `Year length`, `Average temp`, `Moons`, `Atmosphere`) bersumber dari NASA Planetary Fact Sheet, format tipografi seragam dengan Bumi & Mars.
  - **Baris 102:** `funFact` (satu hari matahari terbit-ke-terbit = 176 hari Bumi, 2× tahunnya).
  - **Baris 103–115:** Array `phenomena` berisi 1 fenomena `sodiumTail` (`mode: "toggle"`), penjelasan ilmiah `text`, dan objek `video` menunjuk ke `videos/mercury_sodium_tail_stereo.mp4` lengkap dengan `caption` & `credit` NASA/NRL/STEREO.
  - **Baris 116–119:** Parameter `real` scale (`radius: 0.383` jari-jari Bumi, `distance: 0.387` AU).
- **Baris 121–191 (Objek `venus`):**
  - **Baris 122–124:** Identitas & tekstur permukaan radar Magellan (`venus_surface.jpg`).
  - **Baris 125–130:** Blok opt-in `atmosphere` (`color: "#f4c56a"`, `intensity: 0.75`, `power: 3`, `scale: 1.14`) yang otomatis dibaca `Planet.js` untuk memasang shader `Atmosphere.js`.
  - **Baris 131–136:** Skala visual (`radius: 0.95`, `distance: 14.5` — aman dari Merkurius dan orbit Bulan Bumi), `orbitDays: 224.7`, **`dayHours: -5832.5` (tanda negatif menghasilkan rotasi retrograde berlawanan arah secara otomatis di `Planet.js` tanpa mengubah rumus JS)**, `tiltDeg: 2.64`, `moons: []`.
  - **Baris 137–173:** Gravitasi `g: 8.87` m/s², `summary`, 8 baris `facts` (menonjolkan rotasi retrograde & suhu ekstrem `464 °C`), dan `funFact` efek rumah kaca tak terkendali.
  - **Baris 174–186:** Array `phenomena` berisi `doubleVortex` (`label: "Polar double vortex"`, `mode: "toggle"`), teks ilmiah tentang dipol siklon kutub ~2.000 km, dan objek `video` menunjuk ke `videos/venus_double_vortex_express.mp4` lengkap dengan `caption` & `credit` ESA Venus Express VIRTIS.
  - **Baris 187–190:** Parameter `real` scale (`radius: 0.949` jari-jari Bumi, `distance: 0.723` AU).

---

## 5. `src/objects/Planet.js` (Baris 2, 46, 77, 120–129 — Bagian PJ)

**Fungsi:** Menghubungkan modul `Atmosphere.js` secara *opt-in* agar hanya planet yang memiliki properti `atmosphere` di `planets.json` yang mendapatkan pendaran Fresnel (tidak mengganggu planet milik anggota tim lain).

### Bedah Baris per Baris

- **Baris 2:** `import { createAtmosphere } from './Atmosphere.js';` — mengimpor factory atmosfer Fresnel.
- **Baris 46:** Dokumentasi JSDoc hierarki scene graph diperbarui menambahkan `Atmosphere` sebagai child dari `Planet mesh`.
- **Baris 77:** `if (data.atmosphere) mesh.add(createAtmosphere(data.radius, data.atmosphere));` — pemasangan kondisional *opt-in* (mengikuti pola `if (data.ring)` milik Saturnus).
- **Baris 120–129:** Penambahan *dev self-check* di blok `if (import.meta.env?.DEV)`:
  - **Baris 127:** Memastikan planet tanpa field `atmosphere` **tidak** memiliki child `'Atmosphere'`.
  - **Baris 128–129:** Memastikan planet dengan field `atmosphere` benar-benar menempelkan child `'Atmosphere'` di bawah `mesh`.

---

## 6. `src/scenes/SystemScene.js` (Baris 9–10, 50–53, 69–70, 80–81 — Bagian PJ)

**Fungsi:** Mendaftarkan dan memperbarui fenomena Merkurius (`sodiumTail`) dan Venus (`doubleVortex`) di dalam loop utama System Scene.

### Bedah Baris per Baris

- **Baris 9–10:** Mengimpor `createSodiumTail` dan `createDoubleVortex`.
- **Baris 50–51:** Mencari objek planet `mercury`, lalu menempelkan `sodiumTail` ke `mercury.tiltGroup` (bukan `anchor` agar otomatis ikut mengecil saat *Real scale*, dan bukan `mercury.mesh` agar ekor tidak ikut berputar dengan rotasi harian Merkurius).
- **Baris 52–53:** Mencari objek planet `venus`, lalu menempelkan `doubleVortex` ke `venus.tiltGroup` (agar putaran pusaran kutub bersifat independen dari rotasi lambat kerak Venus dan tetap ikut *Real scale*).
- **Baris 69–70:** Mengekspor `sodiumTail` dan `doubleVortex` pada objek return `createSystemScene()` supaya dapat dikendalikan oleh `src/main.js`.
- **Baris 80–81:** Memanggil `sodiumTail.update(dt)` dan `doubleVortex.update(dt)` di dalam `update(days, dt)` setiap frame menggunakan `dt` waktu nyata (tetap halus walau slider `Speed = Stopped`).

---

## 7. `src/scenes/PlanetFocus.js` (Bagian PJ: Navigasi Prev/Next, `resetView`, & Sync Fenomena)

**Fungsi:** Menangani fokus kamera Scale 2. Kontribusi PJ mencakup:
1. Navigasi **Previous / Next** langsung antar-planet (tombol UI & panah keyboard) dengan lengkungan lintasan anti-tembus Matahari.
2. Pemisahan `panelFade` vs `holoFade` (menghilangkan sentakan layar saat pindah planet) dan pembersihan memori GPU (`dispose()`).
3. Helper `defaultFocusDir` + `resetView()` agar saat toggle `Polar double vortex` Venus dilepas, kamera melayang kembali ke sudut framing awal (`80°` dari garis Matahari, jarak `4.2r`).
4. Sinkronisasi status aktif tombol fenomena seragam dan auto-reset toggle saat berpindah planet atau keluar.

### Bedah Baris per Baris

- **Baris 6–7:** Konstanta `SWITCH_SECONDS = 1.2` (durasi transisi antar-planet lebih gesit dari fly-in `1.6` dtk) dan `SUN_CLEARANCE = 9` (radius Matahari `5` + margin `4` agar kamera tidak menembus Matahari).
- **Baris 11–13 (`wrapIndex`):** Fungsi modulo aman (termasuk untuk nilai negatif) agar navigasi melingkar penuh: Prev di Sun → Neptune, Next di Neptune → Sun.
- **Baris 15–21 (`minDistanceToOrigin`):** Menghitung jarak terdekat antara segmen garis `a → b` terhadap origin `(0, 0, 0)` (posisi Matahari) dengan proyeksi vektor $t = \text{clamp}\left(-\frac{\mathbf{a}\cdot(\mathbf{b}-\mathbf{a})}{\|\mathbf{b}-\mathbf{a}\|^2},\, 0,\, 1\right)$.
- **Baris 23–28 (`computeSwitchArc`):** Menentukan tinggi busur vertikal (`arcHeight`) saat pindah antar-planet: proporsional `min(20, dist * 0.2)`, dan otomatis diangkat minimal `12` unit jika garis lurus antar-planet melewati radius `SUN_CLEARANCE`.
- **Baris 74–83 (`buildHologram().detach`):** Melepas reticle & grid dari scene lalu memanggil `.geometry?.dispose()` dan `.material?.dispose()` pada setiap node agar navigasi bolak-balik antar-planet tidak membocorkan memori WebGL/GPU.
- **Baris 95:** Penambahan parameter `onResetPhenomena` pada `createPlanetFocus(...)`.
- **Baris 110–118:** Registry fenomena seragam:
  - **Baris 110:** `isPhenomenonActive(id)` membaca status aktif (`boolean`) dari controller fenomena.
  - **Baris 113–118:** `runPhenomenon(id)` menjalankan `entry.run()` (tetap kompatibel dengan fungsi polos) lalu mengembalikan state aktif terbarunya.
- **Baris 120–125:** Meneruskan callback `onPrev: () => step(-1)`, `onNext: () => step(1)`, dan `onPhenomenon: runPhenomenon` ke `createInfoPanel`.
- **Baris 137–139:** Memisahkan state `panelFade` (tetap `1` saat berpindah planet supaya `setViewOffset` kamera tidak menyentak) dan `holoFade` (fade-in `0 → 1` khusus hologram planet tujuan), serta dukungan tipe flight `'switch'`.
- **Baris 149–157 (`defaultFocusDir`):** Helper yang diekstrak dari `focus()` untuk menghitung arah framing standar: `80°` dari garis Matahari pada bidang ekliptika + elevasi `y = 0.3` (memperlihatkan sisi siang, garis terminator, dan sisi malam sekaligus; khusus Matahari tetap dari sisi kamera saat ini).
- **Baris 159–197 (`focus`):**
  - **Baris 160–162:** Guard jika sedang fly-out atau mengklik planet yang sama; jika sebelumnya sudah fokus ke planet lain (`wasFocused`), panggil `onResetPhenomena?.()` agar toggle sebelumnya mati bersih.
  - **Baris 170:** Menggunakan `defaultFocusDir(planet, pos)` dengan jarak `radius * 4.2`.
  - **Baris 175–183:** Menentukan `dir: wasFocused ? 'switch' : 'in'`, menghitung `arcHeight` lewat `computeSwitchArc`, mempertahankan `startPanelFade: panelFade`, dan mereset `holoFade = 0`.
  - **Baris 187–196:** Menyusun objek `nav` (`index`, `total`, nama `prev` & `next` via `wrapIndex`), mengirimkannya ke `panel.show(d, partner, nav)`, dan langsung menyinkronkan status tombol fenomena (`panel.syncPhenomena`).
- **Baris 199–204 (`step(delta)`):** Melompat `+1` / `-1` di array `clickable` (bisa diklik berulang bahkan saat kamera masih mid-flight `'in'`/`'switch'`).
- **Baris 207–212 (`unfocus`):** Memanggil `onResetPhenomena?.()` saat keluar ke System View dan menyimpan `startPanelFade` serta `startHoloFade` agar fade-out mulus walau `Esc` ditekan di tengah transisi.
- **Baris 226–231 (`resetView`):** Mengambil posisi orbit terbaru planet yang sedang difokuskan lalu memanggil `viewFrom(defaultFocusDir(current, pos), 4.2)` — mengembalikan kamera dengan mulus (`1.2` dtk) ke sudut framing awal tanpa loncatan panel.
- **Baris 241–247 (Shortcut Keyboard):** Menangani `Escape` (unfocus) serta `ArrowRight` / `ArrowLeft` untuk navigasi Next/Prev, dengan guard `!e.target.closest('input, textarea, select')` agar tidak bentrok dengan slider `#animation-speed`.
- **Baris 252:** Menggunakan `panelFade` (bukan `holoFade`) untuk `camera.setViewOffset(...)`.
- **Baris 260:** Mengekspor `resetView` bersama `viewFrom`.
- **Baris 270–295 (Loop `flight` di `update(dt)`):**
  - **Baris 270:** Memilih durasi `FLY_SECONDS` (`'in'`/`'out'`) vs `SWITCH_SECONDS` (`'switch'`/`'view'`).
  - **Baris 275:** Menambahkan lengkungan vertikal `Math.sin(Math.PI * e) * flight.arcHeight` agar lintasan membentuk busur halus di atas ekliptika.
  - **Baris 277–283:** Menginterpolasi `panelFade` dan `holoFade` secara terpisah.
  - **Baris 293:** Mereset `panelFade = holoFade = 0` saat kembali ke System View.
- **Baris 304–305:** Memperbarui hologram dengan `holoFade` dan memanggil `panel.syncPhenomena(...)` tiap frame (mengembalikan tombol fenomena berdurasi ke `○` tepat ketika durasinya habis).
- **Baris 311–315 (`import.meta.env?.DEV`):** Unit assertion untuk `wrapIndex` (ujung-ke-ujung) dan `minDistanceToOrigin` (mendeteksi lintasan yang memotong Matahari).

---

## 8. `src/ui/infoPanel.js` (Bagian PJ: Layout Footer Navigasi & Tombol Fenomena Seragam)

**Fungsi:** Menyediakan struktur scrollable `.holo-body` + footer tetap `.holo-footer` (navigasi `Prev`/`Next` selalu terlihat di atas `← Back to system`) dan menyeragamkan seluruh tombol fenomena di semua objek tata surya (`○` idle cyan ↔ `●` aktif amber).

### Bedah Baris per Baris

- **Baris 9–13:** Membungkus konten panel dalam `.holo-body` (area scrollable) serta header `.holo-head` berisi eyebrow `SCALE 02 // PLANET FOCUS` dan indikator posisi `.holo-counter` (misal `02 / 09`).
- **Baris 14–21 & 28–29:** Bagian judul, ringkasan, tabel fakta, blok drop test, dan fun fact di dalam `.holo-body`.
- **Baris 30–36:** Footer tetap `.holo-footer` (tidak ikut tergulir) berisi `<nav class="holo-nav">` dengan tombol `data-act="prev"` dan `data-act="next"` (lengkap `<kbd>←</kbd>` / `<kbd>→</kbd>` dan `.holo-nav-label`) tepat di atas tombol `← Back to system`.
- **Baris 44–50 (`applyBtnState`):**
  - **Baris 45–46:** Guard `if (btn.getAttribute('aria-pressed') === next) return;` — mencegah penulisan DOM berulang di 60 FPS (*zero DOM thrashing*).
  - **Baris 47–49:** Memperbarui atribut aksesibilitas `aria-pressed`, class `.is-active`, dan teks tombol `● Label` (aktif) atau `○ Label` (idle).
- **Baris 52–62 (`syncPhenomena`):** Dipanggil dari loop `PlanetFocus.update`: bila panel terbuka dan punya fenomena, menyinkronkan status aktif seluruh tombol fenomena secara real-time melalui `applyBtnState`.
- **Baris 67–81 (Handler klik `phenomenon`):**
  - **Baris 69–72:** Memanggil callback `onPhenomenon(item.id)`, membaca hasil boolean `active`, dan memperbarui state tombol.
  - **Baris 73–75:** Jika aktif, menampilkan teks edukasi `item.text` dan melakukan `scrollIntoView({ block: 'nearest', behavior: 'smooth' })` agar teks langsung terlihat bila berada di bawah lipatan scroll.
  - **Baris 76–80:** Jika toggle dimatikan (`active === false`), memeriksa apakah ada tombol toggle lain yang masih aktif; jika ada tampilkan teksnya, jika tidak kosongkan kotak teks.
- **Baris 85–86:** Delegasi klik tombol `prev` → `onPrev?.()` dan `next` → `onNext?.()`.
- **Baris 90:** Menambahkan parameter `nav = null` pada `show(planet, partner, nav)`.
- **Baris 108–109:** Semua tombol fenomena diinisialisasi seragam dengan `aria-pressed="false"` dan label awal `○ ${item.label}`.
- **Baris 124–139:** Mengisi `.holo-counter` (dengan `padStart(2, '0')`), label nama planet sebelumnya & berikutnya, serta `aria-label` aksesibel pada tombol Prev/Next; menyembunyikan `.holo-nav` jika hanya ada `< 2` objek.
- **Baris 141:** Mereset posisi gulir `.holo-body.scrollTop = 0` setiap kali berpindah planet.
- **Baris 148:** Mengekspor `syncPhenomena`.

---

## 9. `src/main.js` (Baris 34–44, 58–60, 64 — Bagian PJ)

**Fungsi:** Menghubungkan modul fenomena di `SystemScene` dengan UI/kamera `PlanetFocus` dalam kontrak seragam `{ run, isActive }`.

### Bedah Baris per Baris

- **Baris 34:** Menyeragamkan `solarFlare` (Matahari) ke objek `{ run, isActive }` membaca `system.sun.flare.playing`.
- **Baris 35:** Mendaftarkan `sodiumTail` (Merkurius) dengan `{ run: () => system.sodiumTail.toggle(), isActive: () => system.sodiumTail.active }`.
- **Baris 36–42 (`doubleVortex` Venus):**
  - **Baris 38:** Ketika `toggle()` mengembalikan `true` (ON), kamera otomatis diputar ke kutub Utara lewat `focus.viewFrom(system.doubleVortex.viewDirection(camera.position))`.
  - **Baris 39:** Ketika `toggle()` mengembalikan `false` (OFF), kamera otomatis melayang kembali ke sudut framing awal Venus lewat `focus.resetView()`.
  - **Baris 41:** `isActive` membaca `system.doubleVortex.active`.
- **Baris 43–44:** Menyeragamkan `aurora` (Bumi) dan `dustStorm` (Mars) ke `{ run, isActive }` membaca `.playing` (tanpa mengubah file shader milik tim).
- **Baris 58–60 & 64 (`onResetPhenomena`):** Callback pembersih yang dipanggil `PlanetFocus` setiap kali berpindah planet atau keluar ke System View — mematikan `sodiumTail` dan `doubleVortex` dengan `setActive(false)` (tanpa memanggil `resetView()` agar tidak bentrok dengan animasi perpindahan kamera).

---

## 10. `src/style.css` (Baris 43, 57–58, 73, 87–97, 133–144, 151–157 — Bagian PJ)

**Fungsi:** Menata layout panel hologram agar footer tetap diam saat isi digulir, mengganti scrollbar bawaan Windows dengan scrollbar cyan hologram, menata tombol navigasi, serta memberi highlight amber pada tombol fenomena aktif.

### Bedah Baris per Baris

- **Baris 43:** `color-scheme: dark;` — memberi tahu browser agar elemen native (seperti scrollbar/dialog) memakai skema gelap.
- **Baris 57–58:** Mengubah `.holo-panel` menjadi `display: flex; flex-direction: column;` dengan `overflow: hidden` supaya hanya `.holo-body` yang bergulir sementara `.holo-footer` selalu menempel di bawah.
- **Baris 73:** Menambahkan `.holo-nav[hidden] { display: none; }` agar atribut `hidden` tidak tertimpa oleh `display: grid`.
- **Baris 87:** `.holo-body { flex: 1; min-height: 0; overflow-y: auto; padding-right: 10px; margin-right: -10px; }` — `min-height: 0` wajib pada flex child agar area bisa mengecil dan memunculkan scrollbar; padding/margin negatif menjaga jarak teks dari rel scrollbar tanpa mengecilkan lebar konten.
- **Baris 88–95 (Custom Scrollbar Hologram):**
  - **Baris 88–92:** Gaya WebKit/Chromium (`width: 5px`, track cyan sangat tipis, thumb cyan `0.42` → penuh saat hover, dan menyembunyikan tombol panah atas/bawah bawaan Windows lewat `::-webkit-scrollbar-button { display: none }`).
  - **Baris 93–95:** Fallback Firefox (`@supports not selector(::-webkit-scrollbar)`) memakai `scrollbar-width: thin` dan `scrollbar-color`.
- **Baris 96–97:** Layout header `.holo-head` (flex `space-between`) dan styling `.holo-counter` berwarna aksen amber `--holo-accent`.
- **Baris 134–144 (Footer & Tombol Navigasi):**
  - **Baris 134–137:** `.holo-footer` (`flex-shrink: 0`) dengan garis pemisah atas `--holo-line`.
  - **Baris 138:** `.holo-nav` grid 2 kolom sama lebar (`1fr 1fr`, `gap: 8px`).
  - **Baris 139–144:** `.holo-nav-btn` dan `.holo-nav-label` memakai `min-width: 0` + `text-overflow: ellipsis` agar nama planet tidak meluber pada layar sempit, serta `<kbd>` ber-`flex-shrink: 0`.
- **Baris 151–157 (Tombol Fenomena Aktif `.is-active`):**
  - **Baris 151–154:** Saat aktif (`●`), tombol berubah ke warna aksen amber `--holo-accent` dengan border, latar, dan pendaran `box-shadow` amber yang kontras dari tombol cyan idle.
  - **Baris 155–157:** State `:hover` dan `:focus-visible` khusus `.holo-btn.is-active` (mengatasi spesifisitas `.holo-btn:hover`) agar feedback interaktif tetap bernuansa amber terang.

---

## Ringkasan Konsep Grafika Komputer untuk Presentasi

1. **Transformasi Hierarkis & Scene Graph:** Merkurius & Venus mengikuti hierarki `SunGroup → OrbitPivot → Anchor → TiltGroup (YXZ, -orbitAngle) → Planet mesh`. Penempelan `sodiumTail` & `doubleVortex` di `tiltGroup` membuat keduanya otomatis mengikuti skala *Real scale* tanpa ikut berputar dengan rotasi permukaan planet.
2. **Custom GLSL Shaders & Pencahayaan:**
   - **Fresnel Scattering (`Atmosphere.js`):** $F = (1 - \max(\mathbf{N}\cdot\mathbf{V}, 0))^p$, dipadukan dengan *day–night terminator* $\mathbf{N}\cdot\mathbf{L}$ dan *BackSide soft halo* dengan normalisasi sudut singgung $\sqrt{1 - 1/s^2}$.
   - **Procedural Noise & Volumetric Gas (`sodiumTail.js`):** Sampling 3D `fbm` pada lintasan silinder melingkar $(\cos\phi, \sin\phi, u - vt)$ tanpa jahitan UV + partikel GPU (`gl_PointSize` berskala perspektif) + orientasi *anti-solar* dinamis menggunakan invers quaternion dunia.
   - **Polar Projection & Thermal Emission (`doubleVortex.js`):** Proyeksi cakram kutub $\mathbf{u} = \mathbf{p}_{xz} / \sin(28^\circ)$, rotasi retrograde + puntiran spiral eksponensial + *domain-warped* `fbm`, dipadukan dengan emisi inframerah mandiri dan `AdditiveBlending` / alpha blending bebas *z-fighting* (`1.000r` permukaan → `1.008r` vortex → `1.015r` rim → `1.140r` halo).
3. **Animasi Kamera & Interaktivitas (`PlanetFocus.js`):** Interpolasi kubik `easeInOut`, deteksi jarak segmen ke Matahari (`minDistanceToOrigin`) untuk membentuk busur kamera anti-tabrakan, pemisahan `panelFade`/`holoFade` untuk `setViewOffset` bebas sentakan, serta pembersihan resource WebGL (`dispose()`).
