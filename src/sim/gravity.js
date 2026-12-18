// Free fall from rest, no air: d = ½·g·t², so landing time t = √(2h / g).
export const fallTime = (h, g) => Math.sqrt((2 * h) / g);
export const fallDistance = (g, t, h) => Math.min(h, 0.5 * g * t * t);

if (import.meta.env?.DEV) {
  console.assert(Math.abs(fallTime(10, 9.81) - 1.428) < 1e-3, 'fallTime: 10 m on Earth should take ~1.43 s');
  console.assert(fallDistance(3.71, 100, 10) === 10, 'fallDistance must stop at the ground');
}
