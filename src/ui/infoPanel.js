import { createDropTest, DROP_HEIGHT } from './dropTest.js';
import { openVideo } from './videoViewer.js';

export function createInfoPanel({ onBack, onPrev, onNext, onPhenomenon }) {
  const el = document.createElement('aside');
  el.className = 'holo-panel';
  el.hidden = true;
  el.innerHTML = `
    <div class="holo-body">
      <div class="holo-head">
        <div class="holo-eyebrow">SCALE 02 // PLANET FOCUS</div>
        <div class="holo-counter"></div>
      </div>
      <h2 class="holo-title"></h2>
      <p class="holo-summary"></p>
      <dl class="holo-facts"></dl>
      <section class="holo-gravity">
        <div class="holo-eyebrow">GRAVITY TEST // DROP FROM ${DROP_HEIGHT} M</div>
        <canvas aria-label="Two balls dropped side by side"></canvas>
        <button class="holo-btn" data-act="drop">▶ Drop</button>
      </section>
      <section class="holo-phenomena" hidden>
        <div class="holo-eyebrow">PHENOMENA</div>
        <div class="holo-phenomena-list"></div>
        <p class="holo-phenomenon-status"></p>
        <p class="holo-phenomenon-text" aria-live="polite"></p>
      </section>
      <p class="holo-funfact"></p>
    </div>
    <div class="holo-footer">
      <nav class="holo-nav" aria-label="Navigate between planets">
        <button class="holo-btn holo-nav-btn" data-act="prev"><kbd>←</kbd><span class="holo-nav-label"></span></button>
        <button class="holo-btn holo-nav-btn" data-act="next"><span class="holo-nav-label"></span><kbd>→</kbd></button>
      </nav>
      <button class="holo-btn holo-back" data-act="back">← Back to system <kbd>Esc</kbd></button>
    </div>`;
  document.body.appendChild(el);

  const $ = (s) => el.querySelector(s);
  const dropTest = createDropTest($('canvas'));

  let phenomena = [];

  function applyBtnState(btn, item, active) {
    const next = String(Boolean(active));
    if (btn.getAttribute('aria-pressed') === next) return;
    btn.setAttribute('aria-pressed', next);
    btn.classList.toggle('is-active', Boolean(active));
    btn.textContent = `${active ? '●' : '○'} ${item.label}`;
  }

  function syncPhenomena(isActive, statusOf) {
    if (!phenomena.length || el.hidden) return;
    // Live status of the first phenomenon that has one (written only when it changes, so it is cheap every frame).
    const status = phenomena.map((p) => statusOf?.(p.id) ?? '').find(Boolean) ?? '';
    const statusEl = $('.holo-phenomenon-status');
    if (statusEl.textContent !== status) statusEl.textContent = status;
    for (const btn of el.querySelectorAll('.holo-phenomena-list [data-act="phenomenon"]')) {
      const item = phenomena.find((p) => p.id === btn.dataset.id);
      if (item) applyBtnState(btn, item, Boolean(isActive?.(item.id)));
    }
  }

  el.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    const act = btn?.dataset.act;
    if (act === 'phenomenon') {
      const item = phenomena.find((p) => p.id === btn.dataset.id);
      const result = onPhenomenon?.(item.id);
      const active = result === undefined ? true : Boolean(result);
      const textEl = $('.holo-phenomenon-text');
      applyBtnState(btn, item, active);
      if (active) {
        textEl.textContent = item.text;
        textEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); // it sits below the fold in the scrolling panel
      } else if (item.mode === 'toggle') {
        const otherBtn = el.querySelector('.holo-phenomena-list [data-act="phenomenon"].is-active');
        const otherItem = otherBtn ? phenomena.find((p) => p.id === otherBtn.dataset.id) : null;
        textEl.textContent = otherItem ? otherItem.text : '';
      }
    }
    if (act === 'video') openVideo(phenomena.find((p) => p.id === btn.dataset.id).video);
    if (act === 'drop') dropTest.drop();
    if (act === 'back') onBack();
    if (act === 'prev') onPrev?.();
    if (act === 'next') onNext?.();
  });

  return {
    show(planet, partner, nav = null) {
      $('.holo-title').textContent = planet.name;
      $('.holo-summary').textContent = planet.summary;
      $('.holo-facts').innerHTML = '';
      for (const [k, v] of planet.facts) {
        const dt = document.createElement('dt'); dt.textContent = k;
        const dd = document.createElement('dd'); dd.textContent = v;
        $('.holo-facts').append(dt, dd);
      }
      $('.holo-funfact').textContent = planet.funFact;
      phenomena = planet.phenomena ?? [];
      const list = $('.holo-phenomena-list');
      list.innerHTML = '';
      for (const item of phenomena) {
        const b = document.createElement('button');
        b.className = 'holo-btn';
        b.dataset.act = 'phenomenon';
        b.dataset.id = item.id;
        b.setAttribute('aria-pressed', 'false');
        b.textContent = `○ ${item.label}`;
        list.append(b);
        // Optional real footage of this phenomenon ("video" in planets.json).
        if (item.video) {
          const v = document.createElement('button');
          v.className = 'holo-btn holo-video-btn';
          v.dataset.act = 'video';
          v.dataset.id = item.id;
          v.textContent = '▶ Real footage';
          list.append(v);
        }
      }
      $('.holo-phenomenon-text').textContent = '';
      $('.holo-phenomenon-status').textContent = '';
      $('.holo-phenomena').hidden = phenomena.length === 0;
      const counter = $('.holo-counter');
      const navEl = $('.holo-nav');
      if (nav && nav.total > 1) {
        const pad = (n) => String(n).padStart(2, '0');
        counter.textContent = `${pad(nav.index)} / ${pad(nav.total)}`;
        const prevBtn = $('[data-act="prev"]');
        const nextBtn = $('[data-act="next"]');
        prevBtn.querySelector('.holo-nav-label').textContent = nav.prev;
        prevBtn.setAttribute('aria-label', `Previous planet: ${nav.prev}`);
        nextBtn.querySelector('.holo-nav-label').textContent = nav.next;
        nextBtn.setAttribute('aria-label', `Next planet: ${nav.next}`);
        navEl.hidden = false;
      } else {
        counter.textContent = '';
        navEl.hidden = true;
      }
      el.hidden = false;
      $('.holo-body').scrollTop = 0;
      el.classList.remove('holo-in'); void el.offsetWidth; el.classList.add('holo-in'); // restart the flicker-in
      dropTest.reset([
        { name: planet.name, g: planet.g, color: '#5ff4ff' },
        { name: partner.name, g: partner.g, color: '#ffd27a' },
      ]);
    },
    syncPhenomena,
    hide() {
      dropTest.stop();
      el.hidden = true;
    },
  };
}
