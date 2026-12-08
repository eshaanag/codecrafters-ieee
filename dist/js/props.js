// Interactive set pieces: portals, torches, pedestals, chests, forge item, camp fire,
// signs, houses, animals, water. Each registers "targets" for pointer interaction.
import { zOf, CHAPTERS, clamp } from './config.js';
import { boxesGeometry } from './voxel.js';
import { hitBox, createLabel } from './actors.js';
import { buildAnimal } from './creatures.js';
import { PLANK_COUNT, plankBreakP } from './director.js';
import { makeWaterMaterial, makePortalMaterial, makeWisps } from './shaders.js';
const T = window.THREE;

const chapterNear = (z) => {
  let best = 0, bd = 1e9;
  CHAPTERS.forEach((c, i) => { const d = Math.abs(z - zOf(i)); if (d < bd) { bd = d; best = i; } });
  return best;
};
const TRACK_COLORS = [0xff66d9, 0x6699ff];
const PHASE_COLORS = [0xff8a4a, 0xb9ff38, 0x61e7cf, 0xffd34a];

export function createProps(ctx) {
  const { scene, actorMat, particles, sfx, ui, terrain, env, reduced, skins } = ctx;
  const out = terrain.out;
  const targets = [];
  const groups = [];
  const updaters = [];
  const addGroup = (ch) => { const g = new T.Group(); g.userData.ch = ch; scene.add(g); groups.push(g); return g; };
  const target = (hit, label, ch, onTap, extra = {}) => { const t = { hit, label, ch, onTap, ...extra }; hit.userData.target = t; targets.push(t); return t; };

  // Shared halo sprite texture (fake bloom).
  const haloCanvas = document.createElement('canvas');
  haloCanvas.width = haloCanvas.height = 64;
  const hc = haloCanvas.getContext('2d');
  const grad = hc.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.35, 'rgba(255,255,255,.35)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  hc.fillStyle = grad; hc.fillRect(0, 0, 64, 64);
  const haloTex = new T.CanvasTexture(haloCanvas);
  const halo = (parent, x, y, z, color, size, opacity = 0.7) => {
    const s = new T.Sprite(new T.SpriteMaterial({ map: haloTex, color, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity }));
    s.position.set(x, y, z); s.scale.set(size, size, 1);
    parent.add(s);
    return s;
  };

  // ---- Water (pond + river) -----------------------------------------------------
  const waterMat = makeWaterMaterial(env);
  if (out.pond) {
    const plane = new T.Mesh(new T.PlaneGeometry(out.pond.r * 2 + 4, out.pond.r * 2 + 4), waterMat);
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(out.pond.x, 1.05, out.pond.z);
    const g = addGroup(1); g.add(plane);
  }
  if (out.river) {
    const plane = new T.Mesh(new T.PlaneGeometry(64, 3.4), waterMat);
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(out.river.x, 1.05, out.river.z);
    scene.add(plane);
  }

  // ---- Torches -----------------------------------------------------------------
  const torches = out.torches;
  const stickBoxes = torches.map((q) => ({ s: [0.14, 0.9, 0.14], p: [q.x, q.y - 0.55, q.z], c: 0x6b4a28 }));
  const sticks = new T.Mesh(boxesGeometry(stickBoxes), actorMat);
  scene.add(sticks);
  const campIndex = torches.length;
  const flames = new T.InstancedMesh(new T.BoxGeometry(0.24, 0.32, 0.24), new T.MeshBasicMaterial({ fog: false, toneMapped: false }), torches.length + 2);
  flames.frustumCulled = false;
  flames.instanceColor = new T.InstancedBufferAttribute(new Float32Array((torches.length + 2) * 3), 3);
  const flameDummy = new T.Object3D();
  const col = new T.Color();
  const torchOn = torches.map(() => true);
  torches.forEach((q, i) => {
    col.set(i % 2 ? 0xffb43a : 0xff8a2a); flames.setColorAt(i, col);
    const hb = hitBox(0.9, 1.6, 0.9, q.x, q.y - 0.4, q.z);
    scene.add(hb);
    q.ch = chapterNear(q.z);
    target(hb, 'Torch', q.ch, () => {
      torchOn[i] = !torchOn[i];
      sfx.play(torchOn[i] ? 'chime' : 'hit');
      particles.emit(q.x, q.y + 0.2, q.z, 6, [0xffb43a, 0xff6a1a, 0xffe08a], 1.2, 0.1, 2.5);
    });
  });
  if (out.camp) {
    col.set(0xff8a2a); flames.setColorAt(campIndex, col);
    col.set(0xffd25a); flames.setColorAt(campIndex + 1, col);
  }
  scene.add(flames);
  const flameHalos = [];
  updaters.push((dt, t, active) => {
    let any = false;
    torches.forEach((q, i) => {
      const on = torchOn[i] && Math.abs(q.ch - active) <= 1;
      if (!on) { flameDummy.scale.setScalar(0.0001); flameDummy.position.set(q.x, q.y, q.z); }
      else {
        any = true;
        flameDummy.position.set(q.x, q.y + 0.1, q.z);
        flameDummy.scale.set(1, 0.85 + 0.35 * Math.sin(t * 9 + i * 1.7), 1);
      }
      flameDummy.updateMatrix(); flames.setMatrixAt(i, flameDummy.matrix);
    });
    if (out.camp) {
      const near = Math.abs(6 - active) <= 1;
      for (let k = 0; k < 2; k += 1) {
        flameDummy.position.set(out.camp.x, out.camp.y + 0.35 + k * 0.45, out.camp.z);
        const s = near ? (1.9 - k * 0.6) * (0.85 + 0.3 * Math.sin(t * 8 + k * 2)) : 0.0001;
        flameDummy.scale.setScalar(s);
        flameDummy.updateMatrix(); flames.setMatrixAt(campIndex + k, flameDummy.matrix);
      }
    }
    flames.instanceMatrix.needsUpdate = true;
    flames.visible = any || (out.camp && Math.abs(6 - active) <= 1);
    void flameHalos;
  });

  // ---- Houses ------------------------------------------------------------------
  const houseLabels = ['Cottage', 'Workshop', 'Smithy'];
  out.houses.forEach((h, i) => {
    const cx = h.x0 + (h.w - 1) / 2, cz = h.z0 + (h.d - 1) / 2;
    const hb = hitBox(h.w + 1, 7, h.d + 1, cx, 4, cz);
    scene.add(hb);
    const ch = chapterNear(cz);
    target(hb, houseLabels[i] || 'Hut', ch, () => {
      sfx.play('door');
      particles.emit(cx, 4.5, cz, 14, [0xf2c28a, 0xffe0a0, 0xb9ff38], 3, 0.16, 3.2);
    });
  });

  // ---- Gate --------------------------------------------------------------------
  if (out.gate) {
    const g = addGroup(0);
    const label = createLabel('BIOSPRINT 2027', { scale: 1.6 });
    label.position.set(out.gate.x, 12.6, out.gate.z);
    g.add(label);
    const hb = hitBox(out.gate.w + 1, 10, 1.4, out.gate.x, 6.5, out.gate.z);
    scene.add(hb);
    target(hb, 'Entrance', 0, () => {
      sfx.play('chime');
      particles.emit(out.gate.x, 8, out.gate.z + 1, 40, [0xb9ff38, 0xffffff, 0x61e7cf, 0xffb43a], 5, 0.16, 4);
    });
  }

  // ---- Portals (tracks): Nether-style --------------------------------------------
  const portalU = [];
  const wispSets = [];
  let selectedTrack = -1;
  const makePortal = (tint, power) => { const m = makePortalMaterial(tint, power); return { m, u: m.uniforms }; };
  const PORTAL_TINTS = [[1.35, 0.6, 1.15], [0.6, 0.78, 1.4]];
  const trackLabels = ['Hardware', 'Software'];
  out.portals.forEach((p) => {
    const g = addGroup(2);
    const { m, u } = makePortal(PORTAL_TINTS[p.i], 0.8);
    portalU.push(u);
    const wisps = makeWisps([p.x, p.y, p.z], 'z', 1.9, 3.1, TRACK_COLORS[p.i]);
    g.add(wisps.points); wispSets.push(wisps);
    const plane = new T.Mesh(new T.PlaneGeometry(2, 3), m);
    plane.rotation.y = Math.PI / 2;
    plane.position.set(p.x, p.y, p.z);
    g.add(plane);
    halo(g, p.x, p.y, p.z, TRACK_COLORS[p.i], 6.5, 0.45);
    const label = createLabel(trackLabels[p.i], { color: '#' + TRACK_COLORS[p.i].toString(16).padStart(6, '0') });
    label.position.set(p.x, 9, p.z);
    g.add(label);
    const hb = hitBox(2.4, 6, 4.4, p.x, 4.5, p.z);
    scene.add(hb);
    target(hb, trackLabels[p.i], 2, () => selectTrack(p.i));
  });
  function selectTrack(i, fromUI) {
    selectedTrack = i;
    sfx.play('chime');
    const p = out.portals[i];
    particles.emit(p.x, p.y, p.z, 22, [TRACK_COLORS[i], 0xffffff], 3, 0.14, 3);
    if (!fromUI) ui.setTrack(i);
  }

  // ---- Pedestals (build path) --------------------------------------------------
  const lamps = [];
  let lit = -1;
  const phaseNames = ['Discover', 'Design', 'Develop', 'Demonstrate'];
  out.pedestals.forEach((p) => {
    const g = addGroup(3);
    const mat = new T.MeshBasicMaterial({ color: 0x20302a, fog: true });
    const lamp = new T.Mesh(new T.BoxGeometry(0.8, 0.8, 0.8), mat);
    lamp.position.set(p.x, p.y, p.z);
    g.add(lamp);
    const h = halo(g, p.x, p.y, p.z, PHASE_COLORS[p.i], 5, 0);
    lamps.push({ mat, h, lamp });
    const label = createLabel(phaseNames[p.i], { color: '#' + PHASE_COLORS[p.i].toString(16).padStart(6, '0'), scale: 0.8 });
    label.position.set(p.x, p.y + 1.6, p.z);
    g.add(label);
    const hb = hitBox(2.2, 3.2, 2.2, p.x, 3.4, p.z);
    scene.add(hb);
    target(hb, `${phaseNames[p.i]} pedestal`, 3, () => selectPhase(p.i));
  });
  function selectPhase(i, fromUI) {
    lit = i;
    sfx.play('chime');
    const p = out.pedestals[i];
    particles.emit(p.x, p.y + 0.5, p.z, 18, [PHASE_COLORS[i], 0xffffff], 2.4, 0.13, 3.4);
    if (!fromUI) ui.setPhase(i);
  }
  updaters.push((dt) => {
    lamps.forEach((l, i) => {
      const on = i <= lit;
      l.mat.color.setHex(on ? PHASE_COLORS[i] : 0x20302a);
      l.h.material.opacity += ((on ? 0.8 : 0) - l.h.material.opacity) * Math.min(1, dt * 6);
    });
  });

  // ---- Chests ------------------------------------------------------------------
  const chests = out.chests.map((c) => {
    const g = addGroup(4);
    const pivot = new T.Group();
    pivot.position.set(c.x, c.y, c.z);
    pivot.rotation.y = c.side > 0 ? Math.PI / 2 : -Math.PI / 2;
    g.add(pivot);
    pivot.add(new T.Mesh(boxesGeometry([
      { s: [1, 0.6, 0.7], p: [0, 0.3, 0], c: 0x9a6a2e },
      { s: [1.03, 0.1, 0.73], p: [0, 0.22, 0], c: 0x4a2f14 },
      { s: [0.14, 0.2, 0.04], p: [0, 0.52, -0.36], c: 0xffd34a, g: 0.8 },
    ]), actorMat));
    const lidPivot = new T.Group();
    lidPivot.position.set(0, 0.6, 0.35);
    lidPivot.add(new T.Mesh(boxesGeometry([
      { s: [1, 0.3, 0.7], p: [0, 0.15, -0.35], c: 0xa8742f },
      { s: [1.03, 0.08, 0.73], p: [0, 0.12, -0.35], c: 0x4a2f14 },
    ]), actorMat));
    pivot.add(lidPivot);
    const beam = new T.Mesh(new T.CylinderGeometry(0.25, 0.4, 30, 8, 1, true), new T.MeshBasicMaterial({ color: 0xb9ff38, transparent: true, opacity: 0.28, blending: T.AdditiveBlending, depthWrite: false, fog: false, side: T.DoubleSide }));
    beam.position.set(c.x, c.y + 15, c.z);
    beam.visible = false;
    g.add(beam);
    const h = halo(g, c.x, c.y + 0.8, c.z, 0xb9ff38, 5, 0);
    const label = createLabel(c.i === 0 ? 'Schedule (locked)' : 'Judging (locked)', { color: '#ffd34a', scale: 0.85 });
    label.position.set(c.x, c.y + 2.2, c.z);
    g.add(label);
    const state = { open: 0, target: 0, lidPivot, beam, h, label, c };
    const hb = hitBox(1.6, 1.4, 1.6, c.x, c.y + 0.6, c.z);
    scene.add(hb);
    target(hb, state.target ? 'Chest' : 'Locked chest', 4, () => {
      if (state.target) { sfx.play('chime'); particles.emit(c.x, c.y + 1, c.z, 10, [0xffd34a, 0xb9ff38], 2, 0.12, 3); return; }
      ui.toast('Locked — reveal it with a Boomling');
      sfx.play('hit');
    });
    return state;
  });
  function chestOpen(i) {
    const s = chests[i]; if (!s || s.target) return;
    s.target = 1;
    s.label.userData.setText(i === 0 ? 'Schedule' : 'Judging');
    s.beam.visible = true;
    particles.emit(s.c.x, s.c.y + 1, s.c.z, 50, [0xffd34a, 0xb9ff38, 0xffffff], 5, 0.16, 5.5);
  }
  updaters.push((dt, t) => {
    chests.forEach((s) => {
      s.open += (s.target - s.open) * Math.min(1, dt * 5);
      s.lidPivot.rotation.x = s.open * 1.9;
      s.h.material.opacity = s.open * (0.6 + 0.2 * Math.sin(t * 3));
      s.beam.material.opacity = 0.2 + 0.08 * Math.sin(t * 4);
    });
  });

  // ---- Forge -------------------------------------------------------------------
  let item = null;
  /* TEMPORARILY DISABLED — idea generator 3D table/label (restore by removing these comment markers):
  if (out.table) {
    const g = addGroup(5);
    const label = createLabel('Idea generator', { color: '#ffd34a', scale: 0.9 });
    label.position.set(out.table.x, out.table.y + 3.4, out.table.z);
    g.add(label);
    item = new T.Group();
    item.add(new T.Mesh(boxesGeometry([
      { s: [0.6, 0.14, 0.46], p: [0, 0, 0], c: 0xb9ff38, g: 0.5 },
      { s: [0.54, 0.1, 0.4], p: [0, 0.12, 0], c: 0xfff4d6 },
      { s: [0.1, 0.16, 0.48], p: [-0.26, 0.04, 0], c: 0x1f6b40 },
    ]), actorMat));
    item.position.set(out.table.x, out.table.y + 1.3, out.table.z);
    item.visible = false;
    g.add(item);
    const itemHalo = halo(g, out.table.x, out.table.y + 1.3, out.table.z, 0xb9ff38, 4, 0);
    item.userData.halo = itemHalo;
    const itemLabel = createLabel('', { scale: 0.9 });
    itemLabel.position.set(out.table.x, out.table.y + 2.4, out.table.z);
    itemLabel.visible = false;
    g.add(itemLabel);
    item.userData.label = itemLabel;
    const hb = hitBox(3, 3.4, 3, out.table.x - 0.5, out.table.y - 1, out.table.z - 0.5);
    scene.add(hb);
    target(hb, 'Idea generator', 5, () => { sfx.play('door'); ui.focusForge(); });
  }
  */
  function forged(name) {
    if (!item) return;
    item.visible = true; item.userData.label.visible = true;
    item.userData.label.userData.setText(name);
    item.userData.halo.material.opacity = 0.8;
    sfx.play('chime');
    particles.emit(out.table.x, out.table.y + 1.4, out.table.z, 36, [0xb9ff38, 0xffd34a, 0xffffff], 3.4, 0.14, 4.2);
  }

  // ---- Camp --------------------------------------------------------------------
  if (out.camp) {
    const g = addGroup(6);
    halo(g, out.camp.x, out.camp.y + 1, out.camp.z, 0xff9a3a, 9, 0.5);
    const hb = hitBox(2.2, 2.2, 2.2, out.camp.x, out.camp.y + 0.6, out.camp.z);
    scene.add(hb);
    target(hb, 'Campfire', 6, () => {
      sfx.play('fuse');
      particles.emit(out.camp.x, out.camp.y + 1.2, out.camp.z, 26, [0xffb43a, 0xff6a1a, 0xffe08a], 1.8, 0.1, 5.5);
    });
  }
  const signWords = ['Who', 'Team', 'Tracks', 'Prize', 'Hours', 'Domains', 'Venue'];
  const signPulse = [];
  out.signs.forEach((s) => {
    const g = addGroup(6);
    const label = createLabel(signWords[s.i], { scale: 0.62 });
    label.position.set(s.x, s.y + 1.1, s.z);
    g.add(label);
    signPulse.push({ label, base: s.y + 1.1, t: 0 });
    const hb = hitBox(1.4, 1.2, 1.6, s.x, s.y, s.z);
    scene.add(hb);
    target(hb, `FAQ: ${signWords[s.i]}`, 6, () => { selectFaq(s.i); });
  });
  function selectFaq(i, fromUI) {
    sfx.play('door');
    const s = out.signs[i];
    particles.emit(s.x, s.y + 0.5, s.z, 10, [0xffd34a, 0xf2c28a], 2, 0.12, 2.8);
    if (signPulse[i]) signPulse[i].t = 0.5;
    if (!fromUI) ui.setFaq(i);
  }
  updaters.push((dt) => {
    signPulse.forEach((s) => { s.t = Math.max(0, s.t - dt); s.label.position.y = s.base + Math.sin((s.t / 0.5) * Math.PI) * 0.4; });
  });

  // ---- Final portal ------------------------------------------------------------
  if (out.finalPortal) {
    const g = addGroup(7);
    const { m, u } = makePortal([1, 1, 1], 1.15);
    portalU.push(u);
    const wisps = makeWisps([out.finalPortal.x, out.finalPortal.y, out.finalPortal.z], 'x', 4.6, 6.6, 0xc08cff, 90);
    g.add(wisps.points); wispSets.push(wisps);
    const plane = new T.Mesh(new T.PlaneGeometry(5, 7), m);
    plane.position.set(out.finalPortal.x, out.finalPortal.y, out.finalPortal.z);
    g.add(plane);
    halo(g, out.finalPortal.x, out.finalPortal.y, out.finalPortal.z + 0.5, 0xa066ff, 18, 0.5);
    const beam = new T.Mesh(new T.CylinderGeometry(0.7, 1.2, 12, 8, 1, true), new T.MeshBasicMaterial({ color: 0x9a5cff, transparent: true, opacity: 0.16, blending: T.AdditiveBlending, depthWrite: false, fog: false, side: T.DoubleSide }));
    beam.position.set(out.finalPortal.x, out.finalPortal.y + 6, out.finalPortal.z);
    g.add(beam);
    const label = createLabel('Register', { scale: 1.2 });
    label.position.set(out.finalPortal.x, out.finalPortal.y + 4.6, out.finalPortal.z + 0.5);
    g.add(label);
    const hb = hitBox(7, 9, 2.2, out.finalPortal.x, out.finalPortal.y, out.finalPortal.z);
    scene.add(hb);
    target(hb, 'Enter the portal', 7, () => {
      sfx.play('boom');
      particles.emit(out.finalPortal.x, out.finalPortal.y, out.finalPortal.z + 1, 60, [0xb9ff38, 0xffffff, 0x61e7cf], 6, 0.18, 5);
      ui.openRegister();
    });
  }

  // ---- Plank bridge over the pit (boards fall away as the hero steps on them) ----------
  const boards = [];
  if (out.pit) {
    const g = addGroup(4);
    const geo = boxesGeometry([
      { s: [2 * out.pit.halfW + 1.3, 0.14, 0.86], p: [0, 0, 0], c: 0xb08a52 },
      { s: [2 * out.pit.halfW + 1.3, 0.05, 0.3], p: [0, 0.075, 0], c: 0x8a6a3a },
    ]);
    for (let k = 0; k < PLANK_COUNT; k += 1) {
      const m = new T.Mesh(geo, actorMat);
      const z = out.pit.z1 - k;
      m.position.set(out.pit.x, 1.43, z);
      m.userData.z = z; m.userData.k = k;
      g.add(m);
      boards.push(m);
    }
    // warning glow around the rim
    halo(g, out.pit.x, 3, (out.pit.z0 + out.pit.z1) / 2, 0xff5a3a, 12, 0.35);
  }
  updaters.push((dt, t, active, p) => {
    if (p === undefined) return;
    boards.forEach((m) => {
      const k = m.userData.k, pb = plankBreakP(k);
      const tau = Math.max(0, (p - pb) / 0.004);
      const drop = Math.min(14, 18 * tau * tau);
      m.position.y = 1.43 - drop;
      m.rotation.x = tau * (k % 2 ? 2.4 : -2.0); m.rotation.z = tau * (k % 3 - 1) * 0.9;
      m.position.x = out.pit.x + tau * (k % 3 - 1) * 0.6;
      m.visible = drop < 9.5;
    });
  });

  // ---- Climbing ladder: thin rails and rungs mounted on the wall face --------------------
  if (out.wall) {
    const g = addGroup(3);
    const w = out.wall;
    const zf = w.face + 0.14, top = w.top + 1.0, h = top - 1.5;
    const boxes = [
      { s: [0.13, h, 0.15], p: [w.x - 0.52, 1.5 + h / 2, zf], c: 0x6b4a28 },
      { s: [0.13, h, 0.15], p: [w.x + 0.52, 1.5 + h / 2, zf], c: 0x6b4a28 },
    ];
    for (let y = 2.0; y < top - 0.3; y += 0.5) boxes.push({ s: [1.0, 0.1, 0.13], p: [w.x, y, zf + 0.07], c: 0xa27a46 });
    for (let y = 2.5; y < top; y += 3) boxes.push({ s: [1.3, 0.1, 0.3], p: [w.x, y, zf - 0.1], c: 0x4a3220 });
    g.add(new T.Mesh(boxesGeometry(boxes), actorMat));
  }

  // ---- Light shaft above the landing hole in the cavern -------------------------------
  if (out.cave) {
    const g = addGroup(5);
    const shaft = new T.Mesh(new T.CylinderGeometry(1.8, 2.2, 22, 12, 1, true), new T.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.12, blending: T.AdditiveBlending, depthWrite: false, fog: false, side: T.DoubleSide }));
    shaft.position.set(out.cave.x, 19, out.cave.z);
    g.add(shaft);
    halo(g, out.cave.x, 28, out.cave.z, 0x9fd8ff, 14, 0.5);
    halo(g, out.cave.x, 3, out.cave.z - 1, 0x9fd8ff, 9, 0.22);
  }

  // ---- Animals -----------------------------------------------------------------
  const animals = [];
  {
    const g = addGroup(1);
    const specs = [['sheep', -5.6, 6], ['pig', 5.8, -4], ['cow', -5.2, -10]];
    specs.forEach(([kind, dx, dz]) => {
      const rig = buildAnimal(kind, skins.animals[kind]);
      const b = { group: rig.group };
      const z = zOf(1) + dz, x = ctx.pathX(z) + dx;
      b.group.position.set(x, 1.5, z);
      const hit = hitBox(1.1, 1.3, 1.9, 0, 0.65, 0);
      b.group.add(hit);
      g.add(b.group);
      const a = { g: b.group, rig, kind, dx, dz, tx: x, tz: z, hop: 0, wait: Math.random() * 2, phase: Math.random() * 6, graze: 0 };
      animals.push(a);
      target(hit, kind === 'sheep' ? 'Sheep' : kind === 'pig' ? 'Pig' : 'Cow', 1, () => {
        a.hop = 0.5;
        sfx.play('pop');
        particles.emit(b.group.position.x, 2.4, b.group.position.z, 8, [0xff7aa8, 0xffb0c8], 1.2, 0.14, 3.2);
      });
    });
  }
  updaters.push((dt, t, active) => {
    if (Math.abs(active - 1) > 1) return;
    animals.forEach((a) => {
      a.wait -= dt;
      const dx = a.tx - a.g.position.x, dz = a.tz - a.g.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.15) {
        a.g.position.x += (dx / dist) * 0.7 * dt; a.g.position.z += (dz / dist) * 0.7 * dt;
        a.g.rotation.y = Math.atan2(-dx, -dz);
      } else if (a.wait <= 0) {
        const z = zOf(1) + a.dz + (Math.random() - 0.5) * 8;
        const side = a.dx > 0 ? 1 : -1;
        a.tz = z; a.tx = ctx.pathX(z) + side * (4.8 + Math.random() * 2);
        a.wait = 1 + Math.random() * 3;
      }
      a.hop = Math.max(0, a.hop - dt);
      const moving = dist > 0.15;
      a.phase += dt * (moving ? 7 : 0);
      const sw = moving ? Math.sin(a.phase) * 0.6 : 0;
      a.rig.legsA.rotation.x += (sw - a.rig.legsA.rotation.x) * Math.min(1, dt * 14);
      a.rig.legsB.rotation.x += (-sw - a.rig.legsB.rotation.x) * Math.min(1, dt * 14);
      // idle: graze (head down) now and then, ear-twitch bob while walking
      a.graze = !moving && a.wait > 0.5 ? Math.min(1, a.graze + dt * 2) : Math.max(0, a.graze - dt * 3);
      a.rig.head.rotation.x = a.graze * 0.55 + (moving ? Math.sin(a.phase * 2) * 0.05 : Math.sin(t * 1.3 + a.dz) * 0.03);
      a.rig.head.rotation.y = Math.sin(t * 0.4 + a.dz) * 0.18 * (moving ? 0.3 : 1);
      a.rig.inner.rotation.z = moving ? Math.sin(a.phase) * 0.03 : 0;
      a.g.position.y = 1.5 + Math.sin((a.hop / 0.5) * Math.PI) * 0.7 + (moving ? Math.abs(Math.sin(a.phase)) * 0.04 : 0);
    });
  });

  // ---- Frame update ------------------------------------------------------------
  function update(dt, t, active, p) {
    for (const g of groups) g.visible = Math.abs(g.userData.ch - active) <= 1;
    sticks.visible = true;
    wispSets.forEach((w) => { w.uniforms.uTime.value = t; });
    if (p !== undefined && portalU.length > 3) { // deepen the final portal as the camera pushes into it
      const k = Math.min(1, Math.max(0, (p - 0.965) / 0.025));
      portalU[portalU.length - 1].uPower.value = 1.15 - 0.62 * k * k * (3 - 2 * k);
    }
    portalU.forEach((u, i) => {
      u.uTime.value = t;
      if (i < 3) u.uPower.value += ((selectedTrack === i ? 1.3 : selectedTrack < 0 ? 0.85 : 0.55) - u.uPower.value) * Math.min(1, dt * 5);
    });
    if (item && item.visible) {
      item.rotation.y += dt * 1.6;
      item.position.y = out.table.y + 1.3 + Math.sin(t * 2) * 0.12;
      const h = item.userData.halo.material;
      h.opacity = clamp(0.55 + Math.sin(t * 3) * 0.2, 0, 1);
    }
    for (const u of updaters) u(dt, t, active, p);
  }

  return {
    targets, update, animals: animals.map((a) => a.g),
    api: { selectTrack, selectPhase, selectFaq, chestOpen, forged, torchCount: torches.length },
  };
}
