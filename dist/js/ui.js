// DOM layer: section panels, tabs, reveals, vault unlocks, forge, countdown, registration.
// Works without WebGL (panels simply stack) and mirrors every 3D interaction.
import { CHAPTERS } from './config.js';
import { pixelHeading, drawPixelText, textWidth } from './pixelfont.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
};

export function createUI({ reduced }) {
  const hooks = {};
  const panels = $$('.panel');
  const navButtons = $$('#hotbar button');
  const live = $('#live');
  const toastEl = $('#toast');
  const toastText = $('b', toastEl);
  let toastTimer = 0;
  let active = -2;
  let nearest = -1;
  const stats = { mobs: 0, blocks: 0, chests: 0 };

  panels.forEach((pn) => {
    [...pn.children].forEach((c, k) => c.style.setProperty('--i', k));
    const scan = document.createElement('i');
    scan.className = 'scan'; scan.setAttribute('aria-hidden', 'true');
    pn.append(scan);
  });
  // ---- oak texture (generated once) + sign labels + mobile menu --------------------------
  (function oak() {
    try {
      const W = 32, H = 24, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const c = cv.getContext('2d');
      let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      const rows = [[186, 130, 64], [172, 118, 56], [196, 140, 70]], seams = [11, 24, 4];
      for (let r = 0; r < 3; r += 1) {
        const base = rows[r];
        const streak = []; for (let i = 0; i < 40; i += 1) streak.push((rnd() - 0.5) * 16);
        for (let y = 0; y < 8; y += 1) for (let x = 0; x < W; x += 1) {
          let k = (rnd() - 0.5) * 8 + streak[(x * 3 + y * 7 + r * 5) % 40];
          if (y === 0) k = -46; else if (y === 1) k += 16; else if (y === 7) k -= 10;
          if (x === seams[r]) k = -52; else if (x === (seams[r] + 1) % W) k += 14;
          c.fillStyle = 'rgb(' + (Math.max(0, base[0] + k) | 0) + ',' + (Math.max(0, base[1] + k * 0.8) | 0) + ',' + (Math.max(0, base[2] + k * 0.5) | 0) + ')';
          c.fillRect(x, r * 8 + y, 1, 1);
        }
        c.fillStyle = 'rgba(90,52,18,.55)'; const kx = (seams[r] + 15) % W; c.fillRect(kx, r * 8 + 4, 2, 2);
      }
      document.documentElement.style.setProperty('--oak', 'url(' + cv.toDataURL() + ')');
    } catch (e) { /* plain colour fallback in CSS */ }
  }());
  const labelPair = (txt, px = 2) => {
    const mk = (cls, draw) => {
      const cv = document.createElement('canvas'); cv.className = cls;
      cv.width = textWidth(txt, px) + px; cv.height = 7 * px + px;
      draw(cv.getContext('2d')); return cv;
    };
    return [
      mk('lb-dark', (c) => { drawPixelText(c, txt, 0, 0, px, '#1a0f05'); drawPixelText(c, txt, 1, 0, px, '#1a0f05'); }),
      mk('lb-light', (c) => drawPixelText(c, txt, 0, 0, px, '#ffffff', { shadow: '#3b3b3b' })),
      (() => { const cv = document.createElement('canvas'); cv.className = 'lb-sm'; cv.width = textWidth(txt, 1) + 1; cv.height = 8; const c = cv.getContext('2d'); drawPixelText(c, txt, 0, 0, 1, '#1a0f05'); drawPixelText(c, txt, 1, 0, 1, '#1a0f05'); return cv; })(),
    ];
  };
  navButtons.forEach((b) => {
    const nm = $('.nm', b); if (!nm) return;
    const txt = nm.textContent.trim();
    nm.textContent = ''; nm.append(...labelPair(txt));
  });
  // phones: hanging MENU sign opens an oak menu panel
  const menuSign = document.createElement('button');
  menuSign.type = 'button'; menuSign.className = 'menu-sign'; menuSign.id = 'menu-sign';
  menuSign.setAttribute('aria-expanded', 'false'); menuSign.setAttribute('aria-controls', 'hotbar'); menuSign.setAttribute('aria-label', 'Menu');
  const msBoard = document.createElement('span'); msBoard.className = 'nm';
  const mOpen = labelPair('MENU', 2)[0]; const mClose = labelPair('X', 3)[0];
  mOpen.classList.add('when-closed'); mClose.classList.add('when-open'); msBoard.append(mOpen, mClose);
  const menuNav = $('#hotbar');
  menuSign.append(msBoard); document.body.insertBefore(menuSign, menuNav);
  const setMenu = (open, restoreFocus = true) => {
    document.body.classList.toggle('menu-open', open);
    menuSign.setAttribute('aria-expanded', String(open));
    if (open) requestAnimationFrame(() => navButtons[0]?.focus());
    else if (restoreFocus && menuNav.contains(document.activeElement)) menuSign.focus();
  };
  menuSign.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
  navButtons.forEach((b) => b.addEventListener('click', () => setMenu(false, false), true));
  addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
  document.addEventListener('pointerdown', (e) => { if (document.body.classList.contains('menu-open') && !e.target.closest('#hotbar, #menu-sign')) setMenu(false); });
  // sound / quality buttons live inside the menu panel on phones
  const tools = $('.tools'), hud = $('.hud-top'), hotbarEl = $('#hotbar'), mq = matchMedia('(max-width: 760px)');
  const placeTools = () => { if (!tools) return; if (mq.matches) hotbarEl.append(tools); else hud.append(tools); };
  placeTools(); mq.addEventListener('change', () => { placeTools(); setMenu(false); });
  const ui = {
    hooks,
    bind(h) { Object.assign(hooks, h); },

    toast(msg) {
      toastText.textContent = msg;
      toastEl.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2400);
    },
    setIcons(urls) {
      navButtons.forEach((b, i) => { const img = $('img', b); if (img && urls[i]) img.src = urls[i]; });
      panels.forEach((pn, i) => { if (urls[i]) pn.style.setProperty('--icon', 'url(' + urls[i] + ')'); });
    },

    // `i` = section whose panel is visible (-1 during pure action), `near` = nearest section (hotbar)
    setChapter(i, near = i) {
      if (near !== nearest) {
        nearest = near;
        navButtons.forEach((b, idx) => { if (idx === near) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
      }
      if (i === active) return;
      active = i;
      panels.forEach((p, idx) => {
        const on = idx === i;
        p.classList.toggle('active', on);
        if (document.body.classList.contains('no-gl')) { p.inert = false; return; }
        p.inert = !on;
      });
      const title = i >= 0 ? panels[i]?.querySelector('h1, h2') : null;
      if (title) live.textContent = `${CHAPTERS[i].name}: ${title.dataset.text || title.textContent}`;
    },

    // ----- tabs mirrored from 3D --------------------------------------------------
    setTrack(i) { setTab('[data-track]', 'track', '[data-track-card]', 'trackCard', i); },
    setPhase(i) { setTab('[data-phase]', 'phase', '[data-phase-card]', 'phaseCard', i); },
    setFaq(i) { setTab('[data-faq]', 'faq', '[data-faq-ans]', 'faqAns', i); },

    mobPopped() { stats.mobs += 1; },
    blockMined() { stats.blocks += 1; },
    unlock(i) {
      const vault = $(`[data-vault="${i}"]`);
      if (!vault || !vault.classList.contains('locked')) return;
      vault.classList.remove('locked');
      stats.chests += 1;
      const label = i === 0 ? 'Schedule' : 'Judging and perks';
      ui.toast(`${label} unlocked`);
      live.textContent = `${label} unlocked`;
    },
    focusForge() { $('#idea-form select')?.focus({ preventScroll: true }); },
    openRegister() { hooks.goTo?.(7); },
    get stats() { return stats; },
    setFallback() {
      document.body.classList.add('no-gl');
      panels.forEach((p) => { p.inert = false; });
      $$('.vault').forEach((v) => v.classList.remove('locked'));
    },
  };

  function setTab(btnSel, dataKey, cardSel, cardKey, i) {
    $$(btnSel).forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset[dataKey]) === i)));
    $$(cardSel).forEach((c) => { c.hidden = Number(c.dataset[cardKey]) !== i; });
  }

  // ----- navigation ---------------------------------------------------------------
  document.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]');
    if (go) { e.preventDefault(); hooks.goTo?.(Number(go.dataset.go)); }
    const reg = e.target.closest('[data-register]');
    if (reg) { e.preventDefault(); hooks.goTo?.(7); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest('input, select, textarea')) return;
    if (/^[1-8]$/.test(e.key)) { e.preventDefault(); hooks.goTo?.(Number(e.key) - 1); return; }
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const next = Math.max(0, Math.min(CHAPTERS.length - 1, nearest + (e.key === 'ArrowRight' ? 1 : -1)));
      if (next !== nearest) { e.preventDefault(); hooks.goTo?.(next); }
    }
  });

  // ----- tabs wired to 3D -----------------------------------------------------------
  $$('[data-track]').forEach((b) => b.addEventListener('click', () => { const i = Number(b.dataset.track); ui.setTrack(i); hooks.selectTrack?.(i, true); }));
  $$('[data-phase]').forEach((b) => b.addEventListener('click', () => { const i = Number(b.dataset.phase); ui.setPhase(i); hooks.selectPhase?.(i, true); }));
  $$('[data-faq]').forEach((b) => b.addEventListener('click', () => { const i = Number(b.dataset.faq); ui.setFaq(i); hooks.selectFaq?.(i, true); }));
  $('#btn-detonate').addEventListener('click', () => hooks.detonate?.());
  $('#btn-unlock-all').addEventListener('click', () => { [0, 1].forEach((i) => { hooks.chestOpen?.(i); ui.unlock(i); }); });

  // ----- tools ---------------------------------------------------------------------
  const soundBtn = $('#btn-sound');
  soundBtn.addEventListener('click', () => {
    const on = soundBtn.getAttribute('aria-pressed') !== 'true';
    soundBtn.setAttribute('aria-pressed', String(on));
    soundBtn.querySelector('em').textContent = on ? 'Sound on' : 'Sound off';
    hooks.sound?.(on);
  });
  const qualityBtn = $('#btn-quality');
  qualityBtn.addEventListener('click', () => {
    const low = qualityBtn.getAttribute('aria-pressed') !== 'true';
    qualityBtn.setAttribute('aria-pressed', String(low));
    qualityBtn.querySelector('em').textContent = low ? 'Quality: low' : 'Quality: auto';
    hooks.quality?.(low);
  });
  ui.setQualityLabel = (text) => { if (qualityBtn.getAttribute('aria-pressed') !== 'true') qualityBtn.querySelector('em').textContent = text; };

  // ----- countdown -----------------------------------------------------------------
  const countdown = $('.countdown');
  const target = new Date(countdown.dataset.eventDate).getTime();
  const tick = () => {
    const r = Math.max(0, target - Date.now());
    $('[data-days]', countdown).textContent = String(Math.floor(r / 86400000)).padStart(3, '0');
    $('[data-hours]', countdown).textContent = String(Math.floor((r % 86400000) / 3600000)).padStart(2, '0');
    $('[data-minutes]', countdown).textContent = String(Math.floor((r % 3600000) / 60000)).padStart(2, '0');
  };
  tick();
  setInterval(tick, 30000);

  // ----- idea forge ------------------------------------------------------------------
  const ideas = {
    'campus life': { names: ['Campus Pulse', 'QuietSpace', 'FlowFoundry'], users: 'For students and campus teams', actions: ['find underused spaces in real time', 'reduce queues and wasted trips', 'make shared facilities easier to navigate'] },
    'personal health': { names: ['Vital Pocket', 'NudgeNode', 'PulsePatch'], users: 'For people building healthier routines', actions: ['spot a useful pattern before it becomes a problem', 'turn passive signals into one clear action', 'make daily health feedback less overwhelming'] },
    accessibility: { names: ['OpenPath', 'SenseBridge', 'Access Beacon'], users: 'For people with diverse access needs', actions: ['translate an environmental barrier into a timely cue', 'make a common task possible through another sense', 'reduce dependence on inaccessible interfaces'] },
    'urban mobility': { names: ['RouteRoot', 'MoveSignal', 'StreetSense'], users: 'For everyday city commuters', actions: ['make the safest next move obvious', 'surface local mobility friction as it happens', 'help travelers adapt when routes change'] },
    'climate resilience': { names: ['TerraNode', 'ClimateCraft', 'GreenGrid'], users: 'For neighborhoods and resource-conscious teams', actions: ['make invisible waste measurable', 'detect a local environmental risk early', 'turn small resource decisions into visible feedback'] },
  };
  let brief = '';
  const form = $('#idea-form');
  const out = $('#idea-output');
  const hashSeed = (v) => [...v].reduce((s, c) => ((s << 5) - s + c.charCodeAt(0)) | 0, 0);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const { domain, tech, constraint } = form;
    const seed = Math.abs(hashSeed(`${domain.value}${tech.value}${constraint.value}${Date.now()}`));
    const bank = ideas[domain.value];
    const name = bank.names[seed % bank.names.length];
    const action = bank.actions[(seed >> 2) % bank.actions.length];
    const proof = ['Prototype proof: complete one real user journey', 'Prototype proof: compare before-and-after time', 'Prototype proof: validate with five users'][seed % 3];
    const description = `Create a ${tech.value} prototype that helps ${action}. It must ${constraint.value}, so the first version stays focused enough to build and test within 24 hours.`;
    $('#idea-seed').textContent = `#${String(seed).slice(0, 6).padStart(6, '0')}`;
    $('#idea-name').textContent = name;
    $('#idea-description').textContent = description;
    $('#idea-user').textContent = bank.users;
    $('#idea-proof').textContent = proof;
    brief = `${name}\n\n${description}\n${bank.users}\n${proof}`;
    out.hidden = false;
    hooks.forged?.(name);
  });
  $('#copy-idea').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    try { await navigator.clipboard.writeText(brief); btn.textContent = 'Copied ✓'; } catch { btn.textContent = 'Copy blocked'; }
    setTimeout(() => { btn.textContent = 'Copy brief'; }, 1600);
  });

  // ----- registration screen (the final section) -----------------------------------------
  const regForm = $('#reg-form');
  const regDone = $('#reg-done');
  $('#reg-again').addEventListener('click', () => { regForm.hidden = false; regDone.hidden = true; regForm.reset(); });
  regForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const saved = store.set('craftcircuit-registration', JSON.stringify(Object.fromEntries(new FormData(regForm))));
    if (!saved) {
      ui.toast('Registration could not be saved. Check browser storage permissions and try again.');
      live.textContent = 'Registration could not be saved on this device.';
      return;
    }
    regForm.hidden = true; regDone.hidden = false;
  });

  // ----- pixel-art headings (bitmap font; real text stays for screen readers) ---------------
  function pixelize() {
    const narrow = innerWidth < 520;
    $$('.panel h1, .panel h2').forEach((h) => {
      if (!h.dataset.text) h.dataset.text = h.textContent.replace(/\s+/g, ' ').trim();
      const logo = h.classList.contains('logo');
      const host = h.closest('.panel');
      const width = Math.max(160, (host ? host.clientWidth : 420) - (logo ? 60 : 112));
      const px = logo ? (narrow ? 3 : 4) : (narrow ? 2 : 3);
      const text = logo ? 'CRAFTCIRCUIT 24' : h.dataset.text;
      const { canvas } = pixelHeading(text, width, px, logo ? '#b9ff38' : '#ffffff', logo ? '#1d4a14' : '#2a1e44', logo ? 3 : 2);
      canvas.className = 'pix';
      canvas.setAttribute('aria-hidden', 'true');
      canvas.style.width = canvas.width + 'px';
      const sr = document.createElement('span');
      sr.className = 'sr-only';
      sr.textContent = h.dataset.text;
      h.replaceChildren(sr, canvas);
    });
  }
  let resizeTimer = 0;
  pixelize();
  addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(pixelize, 150); });

  void reduced;
  return ui;
}
