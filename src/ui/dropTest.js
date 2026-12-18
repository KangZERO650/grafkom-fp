import { fallTime, fallDistance } from '../sim/gravity.js';

export const DROP_HEIGHT = 10; // metres

/** Balls dropped side by side from DROP_HEIGHT, one lane per { name, g, color }, falling at true speed. */
export function createDropTest(canvas) {
  const ctx = canvas.getContext('2d');
  let lanes = [];
  let raf = 0;

  function draw(t) {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== w * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const top = 34, floor = h - 26, laneW = w / lanes.length;
    ctx.font = '11px "Share Tech Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    lanes.forEach((lane, i) => {
      const cx = laneW * (i + 0.5);
      const landed = fallTime(DROP_HEIGHT, lane.g);
      const y = top + (fallDistance(lane.g, t, DROP_HEIGHT) / DROP_HEIGHT) * (floor - top);
      ctx.fillStyle = lane.color;
      ctx.fillText(`${lane.name.toUpperCase()}  g = ${lane.g}`, cx, 14);
      ctx.strokeStyle = 'rgba(95,244,255,0.18)';
      ctx.setLineDash([2, 4]);
      ctx.beginPath(); ctx.moveTo(cx, top); ctx.lineTo(cx, floor); ctx.stroke();
      ctx.setLineDash([]);
      ctx.shadowColor = lane.color; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(cx, y, 7, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillText(t >= landed ? `landed ${landed.toFixed(2)} s` : `${t.toFixed(2)} s`, cx, h - 8);
    });
    ctx.strokeStyle = 'rgba(95,244,255,0.7)';
    ctx.beginPath(); ctx.moveTo(8, floor + 8); ctx.lineTo(w - 8, floor + 8); ctx.stroke();
  }

  return {
    /** Sets the lanes and shows the balls at the top. */
    reset(newLanes) {
      cancelAnimationFrame(raf);
      lanes = newLanes;
      draw(0);
    },
    drop() {
      cancelAnimationFrame(raf);
      const start = performance.now();
      const end = Math.max(...lanes.map((l) => fallTime(DROP_HEIGHT, l.g)));
      const tick = () => {
        const t = (performance.now() - start) / 1000; // real seconds: the balls fall at true speed
        draw(Math.min(t, end));
        if (t < end) raf = requestAnimationFrame(tick);
      };
      tick();
    },
    stop() { cancelAnimationFrame(raf); },
  };
}
