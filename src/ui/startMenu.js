import { ABOUT } from '../data/about.js';

// Start menu (shown first) and the About page. The text lives in src/data/about.js.

// Text starting with "TODO:" is not filled in yet: show it with a yellow "BELUM DIISI" mark.
function text(value) {
  const span = document.createElement('span');
  if (value.startsWith('TODO:')) {
    span.className = 'todo';
    span.textContent = value.slice(5).trim();
  } else {
    span.textContent = value;
  }
  return span.outerHTML;
}

const list = (items) => `<ul>${items.map((item) => `<li>${text(item)}</li>`).join('')}</ul>`;

export function createStartMenu({ onStart } = {}) {
  const menu = document.createElement('div');
  menu.className = 'start-menu';
  menu.innerHTML = `
    <div class="start-card">
      <h1>${text(ABOUT.title)}</h1>
      <p class="start-tagline">${text(ABOUT.tagline)}</p>
      <button class="holo-btn start-btn" data-act="start">▶ Mulai jelajah</button>
      <button class="holo-btn" data-act="about">About</button>
      <p class="start-course">${text(ABOUT.course)}</p>
    </div>`;

  const about = document.createElement('div');
  about.className = 'about-page';
  about.hidden = true;
  about.innerHTML = `
    <article class="about-card" role="dialog" aria-modal="true" aria-label="About">
      <div class="holo-eyebrow">ABOUT // ${text(ABOUT.course)}</div>
      <h2>${text(ABOUT.title)}</h2>

      <section>
        <h3>Masalah mitra</h3>
        <p class="about-partner">${text(ABOUT.partner.name)}</p>
        ${list(ABOUT.partner.problem)}
      </section>

      <section>
        <h3>Solusi kami</h3>
        <p>${text(ABOUT.solution.summary)}</p>
        ${list(ABOUT.solution.points)}
        <p class="about-meta">${text(ABOUT.credits)}</p>
      </section>

      <section>
        <h3>Pembagian kerja</h3>
        <div class="about-team">
          ${ABOUT.team.map((m) => `
            <div class="about-member${m.shared ? ' is-shared' : ''}">
              <strong>${text(m.name)}</strong>
              ${m.nrp ? `<span class="about-nrp">NRP ${text(m.nrp)}</span>` : ''}
              <span class="about-role">${text(m.role)}</span>
              ${list(m.work)}
            </div>`).join('')}
        </div>
      </section>

      <button class="holo-btn" data-act="close-about">← Kembali <kbd>Esc</kbd></button>
    </article>`;

  document.body.append(menu, about);
  document.body.classList.add('in-menu'); // hides the toolbar and hints while the menu is up

  let menuOpen = true;

  function start() {
    menuOpen = false;
    menu.hidden = true;
    document.body.classList.remove('in-menu');
    onStart?.();
  }
  const openAbout = () => {
    about.hidden = false;
    about.querySelector('.about-card').scrollTop = 0; // always start at the top
    about.querySelector('[data-act="close-about"]').focus({ preventScroll: true });
  };
  const closeAbout = () => { about.hidden = true; };

  menu.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'start') start();
    if (act === 'about') openAbout();
  });
  about.addEventListener('click', (e) => {
    if (e.target === about || e.target.closest('[data-act="close-about"]')) closeAbout();
  });
  // Esc closes the About page only (capture phase: it must not also leave a focused planet).
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !about.hidden) { e.stopImmediatePropagation(); closeAbout(); }
  }, true);

  return {
    get open() { return menuOpen || !about.hidden; }, // the app ignores clicks and keys while true
    get inMenu() { return menuOpen; },
    openAbout,
  };
}
