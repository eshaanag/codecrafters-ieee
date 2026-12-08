// Boot + render loop. Content (HTML) is usable immediately; three.js and the world load after
// first paint. The scroll position drives a directed film (see director.js).
import { createUI } from './ui.js';
import { CHAPTERS, chapterAt, panelAt, sampleKeys, SKY_KEYS, clamp, smoothstep, pathX } from './config.js';

const $ = (s) => document.querySelector(s);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const lite = coarse || innerWidth < 760 || (navigator.deviceMemory && navigator.deviceMemory <= 4); // phones / weak devices
const ui = createUI({ reduced });
const body = document.body;

let scrollP = 0;
let wake = () => {};
const maxScroll = () => Math.max(1, document.documentElement.scrollHeight - innerHeight);
const readScroll = () => { scrollP = clamp(scrollY / maxScroll(), 0, 1); };
const goToChapter = (i) => {
  if (body.classList.contains('no-gl')) {
    document.querySelectorAll('.panel')[i]?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
    return;
  }
  const destY = CHAPTERS[i].at * maxScroll();
  autoPokeDir(destY - scrollY);
  scrollTo({ top: destY, behavior: reduced ? 'auto' : 'smooth' });
  wake();
};
readScroll();
ui.setChapter(panelAt(scrollP), chapterAt(scrollP));

ui.bind({
  goTo: goToChapter,
});
addEventListener('scroll', () => { readScroll(); $('#hint')?.classList.add('gone'); wake(); }, { passive: true });

// ---- Auto-scroll -----------------------------------------------------------------
// One scroll nudge starts a gentle, continuous auto-scroll in that direction; scrolling
// (or arrowing) the other way flips it. Any active input pauses it and it resumes shortly
// after the input stops. It halts at the very top/bottom and is off for reduced-motion users.
const AUTO_SPEED = 85;        // px per second
const AUTO_RESUME = 1000;     // ms the input must be idle before auto-scroll resumes
let autoDir = 0;              // -1 up, +1 down, 0 idle
let autoPauseUntil = 0;       // paused while performance.now() < this
let autoAcc = 0, autoLast = 0, autoRunning = false;
function autoPokeDir(delta) {
  if (reduced) return;
  if (delta > 0) autoDir = 1; else if (delta < 0) autoDir = -1;
  autoPauseUntil = performance.now() + AUTO_RESUME;
  if (!autoRunning && autoDir !== 0) { autoRunning = true; autoLast = performance.now(); requestAnimationFrame(autoTick); }
}
function autoTick(now) {
  const dt = Math.min(0.05, (now - autoLast) / 1000); autoLast = now;
  if (autoDir === 0 || reduced) { autoRunning = false; return; }
  if (now >= autoPauseUntil && !document.hidden) {
    const y = scrollY, m = maxScroll();
    const canMove = (autoDir > 0 && y < m - 0.5) || (autoDir < 0 && y > 0.5);
    if (!canMove) { autoRunning = false; return; }   // reached an edge; wait for the next nudge
    autoAcc += AUTO_SPEED * dt * autoDir;
    const step = autoAcc | 0;                         // whole pixels, truncated toward zero
    if (step !== 0) { autoAcc -= step; scrollBy(0, step); wake(); }
  }
  requestAnimationFrame(autoTick);
}
addEventListener('wheel', (e) => { if (e.ctrlKey) return; autoPokeDir(e.deltaY); }, { passive: true });
let autoTouchY = null;
addEventListener('touchstart', (e) => { autoTouchY = e.touches[0] ? e.touches[0].clientY : null; autoPauseUntil = performance.now() + AUTO_RESUME; }, { passive: true });
addEventListener('touchmove', (e) => {
  if (!e.touches[0]) return;
  const y = e.touches[0].clientY;
  if (autoTouchY != null) { const d = autoTouchY - y; if (Math.abs(d) > 1) autoPokeDir(d); }
  autoTouchY = y;
}, { passive: true });
addEventListener('touchend', () => { autoTouchY = null; autoPauseUntil = performance.now() + AUTO_RESUME; }, { passive: true });
addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest && e.target.closest('input, select, textarea')) return;
  const k = e.key;
  if (k === 'ArrowDown' || k === 'PageDown' || k === ' ' || k === 'Spacebar' || k === 'End') autoPokeDir(1);
  else if (k === 'ArrowUp' || k === 'PageUp' || k === 'Home') autoPokeDir(-1);
});

const legacyHashes = new Map([
  ['#top', 0], ['#about', 1], ['#tracks', 2], ['#journey', 3],
  ['#timeline', 4], ['#forge', 5], ['#faq', 6], ['#register', 7],
]);
const followLegacyHash = () => {
  const chapter = legacyHashes.get(location.hash);
  if (chapter !== undefined) requestAnimationFrame(() => goToChapter(chapter));
};
addEventListener('hashchange', followLegacyHash);
followLegacyHash();

function fallback(reason) {
  console.info('3D world disabled:', reason);
  ui.setFallback();
  body.classList.remove('booting');
  body.classList.add('no-gl');
  $('#loader')?.remove();
}

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

function loadThree() {
  if (window.THREE) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const warn = console.warn;
    console.warn = () => {};
    const s = document.createElement('script');
    s.src = 'vendor/three.min.js?v=160';
    s.onload = () => { console.warn = warn; resolve(); };
    s.onerror = () => { console.warn = warn; reject(new Error('three.js failed to load')); };
    document.head.appendChild(s);
  });
}

async function init3D() {
  await loadThree();
  window.ccLoad?.set(30);
  const T = window.THREE;
  const [atlasMod, vox, terrainMod, actors, { createProps }, { createRaid }, { createInteract }, { sfx }, sh, heroMod, creatures, dir] = await Promise.all([
    import('./atlas.js'), import('./voxel.js'), import('./terrain.js'), import('./actors.js'),
    import('./props.js'), import('./raid.js'), import('./interact.js'), import('./sfx.js'), import('./shaders.js'),
    import('./hero.js'), import('./creatures.js'), import('./director.js'),
  ]);
  const { buildTerrain, cherryWeight } = terrainMod;

  const canvas = $('#gl');
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: lite ? 'default' : 'high-performance', stencil: false });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping; // used only by the direct (no post) path
  const isGL2 = renderer.capabilities.isWebGL2;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(54, 1, 0.1, lite ? 92 : 120);

  const env = sh.createEnv();
  if (lite) env.uFogFar.value = 82;
  const atlas = atlasMod.createAtlas();
  atlas.texture.anisotropy = lite ? 1 : Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const worldMat = sh.makeWorldMaterial(atlas.texture, env);
  const plantMat = sh.makePlantMaterial(atlas.texture, env);
  const actorMat = sh.makeActorMaterial(env);
  const flashMat = new T.MeshBasicMaterial({ color: 0xffffff });
  const skinMat = sh.makeSkinMaterial(env, heroMod.createHeroSkin());
  const skins = {
    shambler: sh.makeSkinMaterial(env, creatures.shamblerSkin()),
    boom: sh.makeSkinMaterial(env, creatures.boomSkin()),
    animals: { sheep: sh.makeSkinMaterial(env, creatures.animalSkin('sheep')), pig: sh.makeSkinMaterial(env, creatures.animalSkin('pig')), cow: sh.makeSkinMaterial(env, creatures.animalSkin('cow')) },
  };

  const icon = (t, l, r) => atlasMod.blockIcon(atlas.canvas, t, l, r, 52);
  ui.setIcons([
    icon('grassTop', 'grassSide', 'grassSide'), icon('planks', 'planks', 'planks'), icon('cryingObsidian', 'obsidian', 'obsidian'),
    icon('cobble', 'cobble', 'cobble'), icon('ore', 'ore', 'cobble'), icon('craftTop', 'craftSide', 'craftSide'),
    icon('crystalBlue', 'crystalPink', 'crystalBlue'), icon('obsidian', 'cryingObsidian', 'obsidian'),
  ]);

  window.ccLoad?.set(52);
  const terrain = buildTerrain({ lite });
  window.ccLoad?.set(66);
  const plan = vox.planChunks(terrain.map, terrain.plants, terrain.lights, 40, { lite });
  const terrainMeshes = [];
  const addChunk = (c) => {
    const built = c.build();
    if (built.world) { const m = new T.Mesh(built.world, worldMat); m.matrixAutoUpdate = false; scene.add(m); terrainMeshes.push(m); }
    if (built.plants) { const m = new T.Mesh(built.plants, plantMat); m.matrixAutoUpdate = false; scene.add(m); }
  };
  plan.slice(0, 3).forEach(addChunk);
  let nextChunk = 3;
  const buildRest = () => {
    if (nextChunk >= plan.length) return;
    addChunk(plan[nextChunk]); nextChunk += 1; wake();
    setTimeout(buildRest, 16);
  };
  setTimeout(buildRest, 60);

  const dome = sh.makeDome(env);
  if (lite) dome.uniforms.uOct.value = 3;
  scene.add(dome.dome);
  const hero = heroMod.createHero(actorMat, skinMat);
  scene.add(hero.root);
  const particles = actors.createParticles(scene);
  const blobs = actors.createBlobs(scene, 16);
  const petals = sh.makeAmbient({ count: lite ? 110 : 280, box: [46, 16, 46], size: 0.13, fall: 0.95, sway: 1.5, colorA: 0xff9fc4, colorB: 0xffd2e4, additive: false });
  const fireflies = sh.makeAmbient({ count: lite ? 50 : 120, box: [42, 8, 42], size: 0.12, fall: 0, sway: 0.9, colorA: 0xd6ff5a, colorB: 0xfff29a, additive: true });
  scene.add(petals.points, fireflies.points);

  let shakeAmt = 0, slowT = 0, fovKick = 0;
  const props = createProps({ scene, actorMat, particles, sfx, ui, terrain, env, reduced, pathX, skins });
  const raid = createRaid({ scene, flashMat, skins, terrain });
  const pr = { fighting: false, busy: false, spit: (x, y, z) => { if (Math.random() < 0.5) particles.emit(x, y, z, 1, [0xffd25a, 0xff8a2a, 0xffffff], 0.8, 0.07, 3.2); } };

  const heroTarget = { hit: hero.hit, label: 'Builder', ch: -1, onTap: () => { hero.wave(); sfx.play('pop'); } };
  const allTargets = [heroTarget, ...props.targets, ...raid.targets];
  let activeTargets = allTargets;
  let active = -1;

  const interact = createInteract({
    canvas, camera, scene, tipEl: $('#tip'), wake: () => wake(),
    getTargets: () => activeTargets,
    getTerrain: () => terrainMeshes.filter((m) => Math.abs(m.geometry.boundingSphere.center.z - hero.root.position.z) < 130),
    onTerrainHit: (pt) => { particles.emit(pt.x, pt.y + 0.2, pt.z, 10, [0x5ca842, 0x806040, 0x9a7a52], 2.2, 0.14, 3); sfx.play('pop'); },
    onLook: (dx, release) => { if (release) lookRelease = true; else { lookDrag = clamp(lookDrag - dx * 6, -0.9, 0.9); lookRelease = false; } },
  });

  const revealAll = () => { [0, 1].forEach((i) => { props.api.chestOpen(i); ui.unlock(i); }); };
  ui.bind({
    selectTrack: props.api.selectTrack, selectPhase: props.api.selectPhase, selectFaq: props.api.selectFaq,
    chestOpen: props.api.chestOpen, forged: props.api.forged,
    detonate: revealAll,
    sound: (on) => { sfx.set(on); if (on) sfx.play('chime'); },
    quality: (low) => { lowMode = low; applyQuality(); },
  });

  // ---- Post pipeline ---------------------------------------------------------------
  const hdr = isGL2 && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
  let rt = null, postMat = null;
  const postScene = new T.Scene();
  const postCam = new T.Camera();
  const tri = new T.BufferGeometry();
  tri.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const postMesh = new T.Mesh(tri, new T.MeshBasicMaterial());
  postMesh.frustumCulled = false;
  postScene.add(postMesh);
  function buildPost() {
    if (rt) { rt.dispose(); rt = null; }
    if (!isGL2 || lowMode) return;
    const size = renderer.getDrawingBufferSize(new T.Vector2());
    if (size.x < 2 || size.y < 2) return; // hidden tab / zero-sized window: no render target yet
    rt = new T.WebGLRenderTarget(size.x, size.y, {
      type: hdr ? T.HalfFloatType : T.UnsignedByteType, format: T.RGBAFormat,
      minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true,
      depthBuffer: true, samples: coarse ? 0 : 4,
    });
    if (!postMat) { postMat = sh.makePostMaterial(rt.texture); postMesh.material = postMat; postMat.uniforms.uLite.value = lite ? 1 : 0; }
    postMat.uniforms.tScene.value = rt.texture;
    postMat.uniforms.uRes.value.set(size.x, size.y);
  }

  // ---- Quality / sizing ----------------------------------------------------------
  const levels = lite ? [Math.min(devicePixelRatio, 0.9), 0.75, 0.62, 0.5] : [Math.min(devicePixelRatio, 1.25), 1, 0.8, 0.65];
  let level = 0, lowMode = false, slow = 0, frames = 0;
  let viewOx = 0.13, viewOy = 0;
  const dprNow = () => (lowMode ? 0.65 : levels[level]);
  function applyQuality() {
    renderer.setPixelRatio(dprNow());
    particles.setScale(lowMode || level > 1 ? 0.5 : 1);
    resize();
    wake();
  }
  function applyView() {
    const w = innerWidth, h = innerHeight;
    if (w / h < 0.9) camera.setViewOffset(w, h, 0, h * viewOy, w, h);
    else if (w > 900) camera.setViewOffset(w, h, -w * viewOx, 0, w, h);
    else camera.clearViewOffset();
  }
  function resize() {
    const w = innerWidth, h = innerHeight;
    if (w < 2 || h < 2) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    applyView();
    camera.updateProjectionMatrix();
    buildPost();
  }
  let lastW = innerWidth, lastH = innerHeight;
  addEventListener('resize', () => {
    // phones fire resize when the URL bar slides in/out; ignore those small height-only changes
    if (Math.abs(innerWidth - lastW) < 2 && Math.abs(innerHeight - lastH) < 160) { readScroll(); return; }
    lastW = innerWidth; lastH = innerHeight;
    resize(); readScroll(); wake();
  });
  renderer.setPixelRatio(dprNow());
  resize();

  // ---- Per-frame state ---------------------------------------------------------------
  const skyCur = {};
  const sd = new T.Vector3(), md = new T.Vector3(), ndc = new T.Vector3(), tmp = new T.Vector3();
  let p = scrollP, lastP = p, lastEventP = p, lookDrag = 0, lookRelease = false, lookYaw = 0, pointerYaw = 0;
  let walkAmp = 0, prevX = 0, prevY = 0, prevZ = 0, firstFrame = true, fovCur = 54;
  let flashEl = $('#fx-flash');
  addEventListener('pointermove', (e) => { if (coarse) return; pointerYaw = (e.clientX / innerWidth - 0.5) * 0.28; wake(); }, { passive: true });

  function timeOfDay(H, fx) {
    sampleKeys(SKY_KEYS, p, skyCur);
    const e = env;
    e.uFogColor.value.setRGB(skyCur.horizon[0], skyCur.horizon[1], skyCur.horizon[2], T.SRGBColorSpace);
    e.uZenith.value.setRGB(skyCur.zenith[0], skyCur.zenith[1], skyCur.zenith[2], T.SRGBColorSpace);
    e.uAmbSky.value.setRGB(skyCur.ambS[0], skyCur.ambS[1], skyCur.ambS[2]);
    e.uAmbGround.value.setRGB(skyCur.ambG[0], skyCur.ambG[1], skyCur.ambG[2]);
    e.uSunColor.value.setRGB(skyCur.sunC[0], skyCur.sunC[1], skyCur.sunC[2]);
    e.uFogDensity.value = skyCur.fogD;
    e.uHeroGlow.value = H.mode.endsWith('fall') ? 1 : 0;
    dome.uniforms.uNight.value = skyCur.stars;
    dome.uniforms.uCloudTint.value.setRGB(skyCur.cloudT[0], skyCur.cloudT[1], skyCur.cloudT[2]);
    const sunUp = p < 0.4;
    const a = clamp(p / 0.4, 0, 1) * Math.PI;
    sd.set(-Math.cos(a) * 0.9, Math.sin(a) * 0.8 + 0.03, -0.75).normalize();
    const mp = clamp((p - 0.33) / 0.4, 0, 1) * Math.PI;
    md.set(-Math.cos(mp) * 0.9, Math.sin(mp) * 0.75 + 0.05, -0.7).normalize();
    if (fx.under) e.uSunDir.value.set(0.2, 1, 0.1).normalize(); else e.uSunDir.value.copy(sunUp ? sd : md);
    dome.uniforms.uMoonDir.value.copy(md);
    e.uSunSide.value = smoothstep(-0.55, 0.55, e.uSunDir.value.x);
    dome.dome.visible = !fx.under; sfx.mood(fx.under);
    dome.dome.position.copy(camera.position);
    if (postMat) {
      const u = postMat.uniforms;
      u.uExposure.value = skyCur.exposure; u.uBloom.value = skyCur.bloom;
      u.uGrade.value.set(skyCur.grade[0], skyCur.grade[1], skyCur.grade[2]);
      u.uSunColor.value.copy(e.uSunColor.value).multiplyScalar(0.5);
      ndc.copy(camera.position).addScaledVector(sd, 100).project(camera);
      const onScreen = sunUp && !fx.under && ndc.z < 1 && Math.abs(ndc.x) < 1.6 && Math.abs(ndc.y) < 1.6;
      u.uSunUV.value.set(ndc.x * 0.5 + 0.5, ndc.y * 0.5 + 0.5);
      u.uRays.value = onScreen ? clamp(sd.y * 3, 0, 1) * (level >= 2 || lite ? 0 : 0.85) : 0;
      u.uQuality.value = level >= 2 ? 0 : 1;
      u.uWarp.value = fx.warp; u.uFlash.value = fx.flash; u.uFlashColor.value.setRGB(fx.flashColor[0], fx.flashColor[1], fx.flashColor[2]);
      u.uVignette.value = 0.32 + (fx.under ? 0.12 : 0) + fx.bars * 0.1;
    } else if (flashEl) flashEl.style.opacity = String(fx.flash);
    const night = skyCur.stars > 0.5;
    const cw = cherryWeight(H.z);
    petals.uniforms.uAmount.value = !night && !fx.under && p < 0.34 ? clamp(cw * 1.1, 0, 0.95) * (lowMode ? 0.4 : 1) : 0;
    fireflies.uniforms.uAmount.value = (night || fx.under) ? (fx.under ? 0.55 : 0.85) * (lowMode ? 0.4 : 1) : 0;
    petals.points.visible = petals.uniforms.uAmount.value > 0.02;
    fireflies.points.visible = fireflies.uniforms.uAmount.value > 0.02;
  }

  // Keep the camera (and a small radius around it) out of solid voxels by sliding it toward its target.
  const solidAt = (x, y, z) => terrain.map.solid(Math.round(x), Math.round(y), Math.round(z));
  const blocked = (v) => solidAt(v.x, v.y, v.z) || solidAt(v.x + 0.45, v.y, v.z) || solidAt(v.x - 0.45, v.y, v.z) || solidAt(v.x, v.y + 0.45, v.z) || solidAt(v.x, v.y - 0.45, v.z) || solidAt(v.x, v.y, v.z + 0.45) || solidAt(v.x, v.y, v.z - 0.45);
  function pushOutOfBlocks(pos, target) {
    for (let i = 0; i < 28 && blocked(pos); i += 1) pos.lerp(target, 0.07);
  }

  // ---- Film events (edge-triggered while scrolling forward) -----------------------------
  const kick = (shake, slow = 0, fov = 0) => { if (reduced) return; shakeAmt = Math.max(shakeAmt, shake); if (slow) slowT = Math.max(slowT, slow); fovKick = Math.max(fovKick, fov); };
  const dust = (x, y, z, n = 18) => particles.emit(x, y, z, n, [0xb59a78, 0xd8c4a0, 0x8a7458], 3.2, 0.18, 2.2);
  function runEvent(ev, H) {
    switch (ev.type) {
      case 'draw': particles.emit(H.x, H.y + 1.2, H.z, 24, [0x61e7cf, 0xffffff, 0xb9ff38], 3, 0.1, 3); sfx.play('chime'); break;
      case 'strike': {
        hero.strike(ev.kind); sfx.play('hit');
        if (ev.i >= 0) {
          raid.hitShambler(ev.i);
          const pos = raid.posOf('shambler', ev.i);
          particles.emit(pos.x, pos.y + 1.4, pos.z, 12, [0x6c926a, 0xffffff, 0xb8f4ff], 2.6, 0.12, 3);
          kick(0.1, 0.12, 2);
        } else {
          raid.shamblers.forEach((m, i) => { if (!m.dead) { raid.hitShambler(i); particles.emit(m.g.position.x, 2.4, m.g.position.z, 12, [0x6c926a, 0xffffff, 0xb8f4ff], 2.8, 0.12, 3); } });
          kick(0.22, 0.2, 4);
        }
        break;
      }
      case 'defeat': { const pos = raid.posOf('shambler', ev.i); particles.emit(pos.x, pos.y + 1.2, pos.z, 30, [0x6c926a, 0x4e386f, 0xff3232, 0xb9ff38, 0x1e7048], 3.8, 0.17, 4.4); sfx.play('pop'); break; }
      case 'dodge': hero.dodge(); sfx.play('door'); break;
      case 'fuse': sfx.play('fuse'); break;
      case 'boom': {
        const pos = raid.posOf('boom', ev.i);
        particles.emit(pos.x, pos.y + 0.9, pos.z, 60, [0xd66828, 0xffd25a, 0xffffff, 0x3a3840], 6.5, 0.2, 5.5);
        sfx.play('boom'); kick(0.5, 0.2, 6); hero.hop();
        props.api.chestOpen(ev.i); ui.unlock(ev.i);
        break;
      }
      case 'plank': { const z = terrain.out.pit.z1 - ev.k; dust(terrain.out.pit.x, 1.6, z, 10); sfx.play('door'); kick(0.04); break; }
      case 'leap': sfx.play('pop'); break;
      case 'thud': dust(H.x, 1.7, H.z, 22); sfx.play('boom'); kick(0.28); break;
      case 'drop': sfx.play('fuse'); kick(0.1); break;
      case 'cut': kick(0.2); break;
      case 'impact': dust(H.x, 1.7, H.z, 40); particles.emit(H.x, 1.8, H.z, 20, [0x61e7cf, 0xffffff, 0xff6ed6], 5, 0.14, 4); sfx.play('boom'); kick(0.55, 0.14, 5); break;
      case 'portal': sfx.play('chime'); break;
      default:
    }
  }

  // ---- Loop ---------------------------------------------------------------------------
  let running = false, lastActive = performance.now(), lastT = 0, elapsed = 0, stepPhase = 0;
  wake = () => {
    lastActive = performance.now();
    if (!running && !document.hidden) { running = true; requestAnimationFrame(frame); }
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { lastT = 0; wake(); } });

  function frame(now) {
    if (document.hidden) { running = false; return; }
    const dtReal = lastT ? Math.min(0.05, (now - lastT) / 1000) : 0.016;
    const raw = lastT ? now - lastT : 16;
    lastT = now;
    if (slowT > 0) slowT -= dtReal;
    const dt = dtReal * (slowT > 0 ? 0.28 : 1);
    elapsed += dt;

    p = reduced ? scrollP : p + (scrollP - p) * (1 - Math.exp(-dtReal * 5.5));
    if (Math.abs(scrollP - p) < 0.00005) p = scrollP;

    const H = dir.heroAt(p);
    const fx = dir.fxAt(p);
    // hero motion -> walk amplitude
    const moved = Math.hypot(H.x - prevX, H.y - prevY, H.z - prevZ);
    if (firstFrame) { prevX = H.x; prevY = H.y; prevZ = H.z; firstFrame = false; }
    const speed = Math.min(40, moved / Math.max(dtReal, 0.001));
    prevX = H.x; prevY = H.y; prevZ = H.z;
    walkAmp += (clamp(speed / 3.5, 0, 1.2) - walkAmp) * (1 - Math.exp(-dtReal * 9));
    if (walkAmp > 0.3 && (H.mode === 'walk' || H.mode === 'run')) { const sp = Math.floor(H.phase / Math.PI); if (sp !== stepPhase) { stepPhase = sp; sfx.play('step'); } }

    for (const ev of dir.eventsBetween(lastEventP, p)) runEvent(ev, H);
    lastEventP = p;
    if (p >= dir.FIGHT.p0 + (dir.FIGHT.p1 - dir.FIGHT.p0) * dir.FIGHT.booms[0].boom) { props.api.chestOpen(0); ui.unlock(0); }
    if (p >= dir.FIGHT.p0 + (dir.FIGHT.p1 - dir.FIGHT.p0) * dir.FIGHT.booms[1].boom) { props.api.chestOpen(1); ui.unlock(1); }

    hero.root.position.set(H.x, H.y, H.z);
    hero.root.rotation.y = H.yaw;
    hero.root.visible = H.visible;
    hero.pose({ mode: H.mode, phase: H.phase, amp: walkAmp, t: elapsed, dt, reduced, look: lookYaw, spinX: H.spinX, spinZ: H.spinZ, roll: H.roll, crouch: H.crouch, u: H.t, sword: H.sword });

    const ch = chapterAt(p);
    const pc = panelAt(p);
    if (ch !== active) {
      active = ch;
      activeTargets = allTargets.filter((t) => t.ch === -1 || Math.abs(t.ch - ch) <= 1);
    }
    ui.setChapter(pc, ch);

    props.update(dt, elapsed, ch, p);
    raid.update(dt, elapsed, H, p, pr);
    particles.update(dt);

    // camera: the shot for this moment + handheld + hit punch
    const c = dir.cameraAt(p, H);
    if (lookRelease) { lookDrag *= Math.exp(-dtReal * 2.2); if (Math.abs(lookDrag) < 0.005) { lookDrag = 0; lookRelease = false; } }
    lookYaw += ((pointerYaw + lookDrag) - lookYaw) * (1 - Math.exp(-dtReal * 6));
    const hand = reduced ? 0 : c.shake;
    const n1 = Math.sin(now * 0.0013) + Math.sin(now * 0.0027 + 1.3), n2 = Math.sin(now * 0.0011 + 2.1) + Math.sin(now * 0.0031), n3 = Math.sin(now * 0.0017 + 4);
    let sx = n1 * hand * 0.5, sy = n2 * hand * 0.5, sz = n3 * hand * 0.5;
    if (shakeAmt > 0.01) { sx += (Math.random() - 0.5) * shakeAmt; sy += (Math.random() - 0.5) * shakeAmt; sz += (Math.random() - 0.5) * shakeAmt; shakeAmt *= Math.exp(-dtReal * 6); }
    camera.position.set(c.px + sx, c.py + sy, c.pz + sz);
    tmp.set(c.lx, c.ly, c.lz);
    pushOutOfBlocks(camera.position, tmp);
    const free = pc >= 0 && fx.bars < 0.1 ? 1 : 0;
    if (free) tmp.x += lookYaw * 6;
    camera.lookAt(tmp);
    fovKick *= Math.exp(-dtReal * 7);
    const wantFov = c.fov * (camera.aspect < 0.9 ? 1.16 : 1) + fovKick;
    fovCur += (wantFov - fovCur) * (1 - Math.exp(-dtReal * 9));
    const wantOx = pc >= 0 ? c.ox : c.ox * 0.25;
    const wantOy = pc >= 0 ? 0.17 : 0.06;
    viewOx += (wantOx - viewOx) * (1 - Math.exp(-dtReal * 5));
    viewOy += (wantOy - viewOy) * (1 - Math.exp(-dtReal * 5));
    if (Math.abs(camera.fov - fovCur) > 0.01) camera.fov = fovCur;
    applyView();
    camera.updateProjectionMatrix();

    // contact shadows
    blobs.begin();
    if (H.visible && (H.mode === 'walk' || H.mode === 'run' || H.mode === 'idle' || H.mode === 'fight' || H.mode === 'roll' || H.mode === 'land')) blobs.add(H.x, H.y, H.z, 0.62);
    if (raid.root.visible) for (const m of raid.mobs) if (!m.dead && m.g.visible) blobs.add(m.g.position.x, 1.5, m.g.position.z, m.type === 'boom' ? 0.8 : 0.68);
    if (props.animals && !fx.under) for (const a of props.animals) if (a.parent && a.parent.visible) blobs.add(a.position.x, 1.5, a.position.z, 0.7);
    blobs.end();

    env.uTime.value = elapsed;
    const px = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    petals.uniforms.uTime.value = elapsed; petals.uniforms.uPx.value = px;
    fireflies.uniforms.uTime.value = elapsed; fireflies.uniforms.uPx.value = px;
    timeOfDay(H, fx);
    document.documentElement.style.setProperty('--bars', fx.bars.toFixed(3));
    body.classList.toggle('register-view', pc === 7);
    interact.update();

    if (renderer.domElement.width < 2 || renderer.domElement.height < 2) { requestAnimationFrame(frame); return; }
    if (rt && postMat) {
      postMat.uniforms.uTime.value = elapsed;
      renderer.setRenderTarget(rt);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCam);
    } else {
      renderer.toneMappingExposure = skyCur.exposure;
      renderer.render(scene, camera);
    }

    document.documentElement.style.setProperty('--p', p.toFixed(4));
    if (nextChunk < plan.length) window.ccLoad?.set(72 + 26 * nextChunk / plan.length);
    if (body.classList.contains('booting') && frames > 1 && (nextChunk >= plan.length || performance.now() > 9000)) { body.classList.remove('booting'); window.ccLoad ? window.ccLoad.done() : $('#loader')?.remove(); }

    frames += 1;
    const idleFor = now - lastActive;
    if (frames > 40 && idleFor < 1500 && !lowMode) {
      slow = raw > (lite ? 40 : 48) ? slow + 1 : Math.max(0, slow - 1);
      if (slow > (lite ? 24 : 40) && level < levels.length - 1) { level += 1; slow = 0; applyQuality(); }
    }

    const busy = Math.abs(scrollP - p) > 0.00005 || particles.active > 0 || pr.busy || interact.hovering || walkAmp > 0.02 || nextChunk < plan.length || pr.fighting || slowT > 0;
    if (busy) lastActive = Math.max(lastActive, now - 3000);
    lastP = p;
    if (idleFor > 4000 && !pr.fighting) setTimeout(() => requestAnimationFrame(frame), lite ? 160 : 90);
    else requestAnimationFrame(frame);
  }

  window.__cc = {
    renderer, scene, camera, props, raid, hero, ui, interact, env, director: dir,
    get p() { return p; }, get active() { return active; }, get post() { return !!rt; },
    snap() { readScroll(); p = scrollP; lastP = p; lastEventP = p; wake(); },
    // debug: jump the film to a position and render it
    seek(v) { scrollTo(0, v * maxScroll()); readScroll(); p = scrollP; lastP = p; lastEventP = p; wake(); },
    sim(sec) { for (let t = 0; t < sec; t += 1 / 30) { elapsed += 1 / 30; particles.update(1 / 30); } wake(); },
  };
  body.classList.add('gl-ready');
  wake();
}

if (!hasWebGL() || navigator.connection?.saveData || /[?&]nogl\b/.test(location.search)) {
  fallback(navigator.connection?.saveData ? 'save-data' : 'no webgl');
} else {
  const start = () => init3D().catch((err) => { console.error(err); fallback(String(err && err.message || err)); });
  if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 400 });
  else setTimeout(start, 60);
}
