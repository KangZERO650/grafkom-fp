// 3D noise shared by the Sun's surface, corona and the solar flare. Sampled from 3D positions, so there is no texture seam.
export const NOISE_GLSL = /* glsl */ `
  vec3 hash3(vec3 p) {
    p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
    return fract(sin(p) * 43758.5453123);
  }

  float valueNoise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash3(i).x,                     n100 = hash3(i + vec3(1, 0, 0)).x;
    float n010 = hash3(i + vec3(0, 1, 0)).x,     n110 = hash3(i + vec3(1, 1, 0)).x;
    float n001 = hash3(i + vec3(0, 0, 1)).x,     n101 = hash3(i + vec3(1, 0, 1)).x;
    float n011 = hash3(i + vec3(0, 1, 1)).x,     n111 = hash3(i + vec3(1, 1, 1)).x;
    return mix(mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
               mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y), f.z);
  }

  float fbm(vec3 p) {
    float sum = 0.0, amp = 0.5;
    for (int i = 0; i < 4; i++) { sum += amp * valueNoise(p); p *= 2.03; amp *= 0.5; }
    return sum;
  }

  // Cellular (Worley) noise: distance to the nearest moving cell center.
  // Small cell centers = hot rising gas (bright), cell edges = cooler sinking gas (dark lanes).
  float cells(vec3 p, float time) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    float nearest = 1.0;
    for (int x = -1; x <= 1; x++)
    for (int y = -1; y <= 1; y++)
    for (int z = -1; z <= 1; z++) {
      vec3 cell = vec3(float(x), float(y), float(z));
      vec3 center = 0.5 + 0.4 * sin(time + 6.2831 * hash3(i + cell));
      nearest = min(nearest, length(cell + center - f));
    }
    return nearest;
  }
`;
