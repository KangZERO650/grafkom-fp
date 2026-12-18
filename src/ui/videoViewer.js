// A simple pop-up that plays a real video of a phenomenon (NASA footage in public/videos).
// Usage: openVideo({ src: 'videos/x.mp4', caption: '...', credit: '...' })

const box = document.createElement('div');
box.className = 'video-viewer';
box.hidden = true;
box.innerHTML = `
  <div class="video-viewer-card" role="dialog" aria-modal="true" aria-label="Real footage">
    <div class="holo-eyebrow">REAL FOOTAGE</div>
    <video controls autoplay loop muted playsinline></video>
    <img class="video-viewer-gif" alt="" hidden>
    <p class="video-viewer-caption"></p>
    <p class="video-viewer-credit"></p>
    <button class="holo-btn" data-act="close">Close <kbd>Esc</kbd></button>
  </div>`;
document.body.appendChild(box);

const video = box.querySelector('video');
const gif = box.querySelector('.video-viewer-gif'); // some NASA movies are only published as animated GIFs

export function openVideo({ src, caption, credit }) {
  const isGif = src.endsWith('.gif');
  video.hidden = isGif;
  gif.hidden = !isGif;
  if (isGif) {
    gif.src = src;
    gif.alt = caption;
  } else {
    video.src = src;
  }
  box.querySelector('.video-viewer-caption').textContent = caption;
  box.querySelector('.video-viewer-credit').textContent = credit;
  box.hidden = false;
  box.querySelector('[data-act="close"]').focus();
}

export function closeVideo() {
  video.pause();
  video.removeAttribute('src');
  gif.removeAttribute('src');
  box.hidden = true;
}

// Close with the button, by clicking outside the card, or with Esc.
box.addEventListener('click', (e) => {
  if (e.target === box || e.target.closest('[data-act="close"]')) closeVideo();
});
// While the video is open, Esc and ←/→ belong to it: they must not also leave or switch the planet view.
// (Capture phase, so this runs before the planet view's own key handling.)
window.addEventListener('keydown', (e) => {
  if (box.hidden) return;
  if (e.key === 'Escape') { e.stopImmediatePropagation(); closeVideo(); }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') e.stopImmediatePropagation();
}, true);
