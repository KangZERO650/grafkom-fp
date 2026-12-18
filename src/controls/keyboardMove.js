import * as THREE from 'three';

// [right, up, forward] in camera terms: W/S fly along the view direction, A/D strafe, E/Q rise/sink.
const KEYS = {
  KeyW: [0, 0, 1], KeyS: [0, 0, -1],
  KeyA: [-1, 0, 0], KeyD: [1, 0, 0],
  KeyE: [0, 1, 0], KeyQ: [0, -1, 0],
};
const SPEED = 0.6;       // per second, as a fraction of the camera's distance to its orbit target
const BOOST = 3;         // Shift

/**
 * WASD fly controls that work alongside OrbitControls: the camera and its orbit target move together,
 * so dragging still orbits around whatever is in front of you after you move.
 * Speed scales with zoom: slow when close to a planet, fast when looking at the whole system.
 */
// maxRange: the orbit target stays within this radius of the Sun, so nobody gets lost in empty space.
export function createKeyboardMove({ camera, controls, isBlocked = () => false, maxRange = () => 150 }) {
  const held = new Set();
  let boost = false;

  window.addEventListener('keydown', (e) => {
    boost = e.shiftKey;
    if (e.code in KEYS && !e.ctrlKey && !e.metaKey && !e.altKey) held.add(e.code);
  });
  window.addEventListener('keyup', (e) => { boost = e.shiftKey; held.delete(e.code); });
  window.addEventListener('blur', () => held.clear()); // otherwise a key released outside the window stays "held"

  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const move = new THREE.Vector3();

  return {
    update(dt) {
      if (!held.size || !controls.enabled || isBlocked()) return;
      camera.getWorldDirection(forward);
      right.crossVectors(forward, camera.up).normalize();
      move.set(0, 0, 0);
      for (const code of held) {
        const [x, y, z] = KEYS[code];
        move.addScaledVector(right, x).addScaledVector(camera.up, y).addScaledVector(forward, z);
      }
      if (move.lengthSq() === 0) return; // opposite keys cancel out

      const speed = camera.position.distanceTo(controls.target) * SPEED * (boost ? BOOST : 1);
      move.normalize().multiplyScalar(speed * dt);
      camera.position.add(move);
      controls.target.add(move);

      const range = maxRange();
      if (controls.target.length() > range) {
        move.copy(controls.target).setLength(range).sub(controls.target);
        camera.position.add(move);
        controls.target.add(move);
      }
    },
  };
}
