// The hero: textured builder with scarf, backpack, a sword, and a full action set
// (walk, run, climb, mantle, leap, roll, sword fight, tumbling fall, landing).
import { createHeroSkin, texBox, mergeGeos } from './skin.js';
import { boxesGeometry } from './voxel.js';
import { hitBox } from './actors.js';
const T = window.THREE;
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);

export function createHero(actorMat, skinMat) {
  const root = new T.Group();
  const spin = new T.Group(); // pivot at the hips so tumbles and rolls look right
  spin.position.y = 1;
  root.add(spin);
  const body = new T.Group();
  body.position.y = -1;
  spin.add(body);

  const torso = new T.Mesh(texBox(8, 12, 4, 16, 16, { center: [0, 1.125, 0] }), skinMat);
  const headGroup = new T.Group();
  headGroup.position.set(0, 1.5, 0);
  const head = new T.Mesh(mergeGeos([
    texBox(8, 8, 8, 0, 0, { center: [0, 0.25, 0] }),
    texBox(8, 8, 8, 32, 0, { grow: 0.6, center: [0, 0.25, 0] }),
  ]), skinMat);
  headGroup.add(head);

  const armR = new T.Mesh(texBox(4, 12, 4, 40, 16, { center: [0, -0.375, 0] }), skinMat);
  const armL = new T.Mesh(texBox(4, 12, 4, 32, 48, { center: [0, -0.375, 0] }), skinMat);
  armR.position.set(0.375, 1.5, 0); armL.position.set(-0.375, 1.5, 0);
  const legR = new T.Mesh(texBox(4, 12, 4, 0, 16, { center: [0, -0.375, 0] }), skinMat);
  const legL = new T.Mesh(texBox(4, 12, 4, 16, 48, { center: [0, -0.375, 0] }), skinMat);
  legR.position.set(0.125, 0.75, 0); legL.position.set(-0.125, 0.75, 0);

  const pack = new T.Mesh(boxesGeometry([
    { s: [0.36, 0.46, 0.18], p: [0, 1.15, 0.22], c: 0x8a5a2b },
    { s: [0.38, 0.14, 0.2], p: [0, 1.47, 0.22], c: 0xb9ff38 },
    { s: [0.3, 0.16, 0.06], p: [0, 1.08, 0.33], c: 0x5a3a1c },
    { s: [0.05, 0.05, 0.03], p: [0.1, 1.22, 0.335], c: 0xb9ff38, g: 1 },
    { s: [0.05, 0.4, 0.04], p: [-0.14, 1.2, -0.12], c: 0x5a3a1c },
    { s: [0.05, 0.4, 0.04], p: [0.14, 1.2, -0.12], c: 0x5a3a1c },
  ]), actorMat);
  const scarf = new T.Mesh(boxesGeometry([
    { s: [0.56, 0.1, 0.34], p: [0, 1.5, 0], c: 0xb9ff38 },
    { s: [0.58, 0.04, 0.36], p: [0, 1.46, 0], c: 0x7fb824 },
  ]), actorMat);
  const tail = new T.Mesh(boxesGeometry([
    { s: [0.15, 0.3, 0.05], p: [0, -0.15, 0], c: 0xb9ff38 },
    { s: [0.13, 0.22, 0.05], p: [0.01, -0.41, 0.01], c: 0x9fdc2c },
    { s: [0.11, 0.12, 0.05], p: [0.02, -0.58, 0.02], c: 0x7fb824 },
  ]), actorMat);
  tail.position.set(0.1, 1.5, 0.19);

  // sword held in the right hand (blade along the arm's local -z)
  const sword = new T.Group();
  sword.position.set(0, -0.7, 0);
  sword.add(new T.Mesh(boxesGeometry([
    { s: [0.07, 0.07, 0.22], p: [0, 0, -0.06], c: 0x4a2f18 },
    { s: [0.09, 0.09, 0.08], p: [0, 0, 0.08], c: 0xd9b44a },
    { s: [0.32, 0.06, 0.06], p: [0, 0, -0.2], c: 0xd9b44a, g: 0.25 },
    { s: [0.09, 0.13, 1.0], p: [0, 0, -0.74], c: 0xdfe8f2 },
    { s: [0.035, 0.14, 0.96], p: [0, 0, -0.74], c: 0x61e7cf, g: 1 },
  ]), actorMat));
  sword.visible = false;
  armR.add(sword);

  // slash trail
  const slashGeo = new T.RingGeometry(0.95, 1.7, 30, 1, 0, Math.PI * 0.85);
  slashGeo.rotateY(Math.PI / 2);
  const slashMat = new T.MeshBasicMaterial({ color: 0xb8f4ff, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false });
  const slash = new T.Mesh(slashGeo, slashMat);
  slash.position.set(0.2, 1.35, -0.25);
  slash.visible = false;
  body.add(slash);

  body.add(torso, headGroup, armL, armR, legL, legR, pack, scarf, tail);
  const hit = hitBox(1, 2.2, 0.9, 0, 1.1, 0);
  root.add(hit);

  let waveT = 0, hopT = 0, blinkT = 0, nextBlink = 2;
  let strikeT = 1, strikeKind = 'slash', strikeDur = 0.38, dodgeT = 1;
  let swordS = 0, strikeSide = 1;

  return {
    root, hit, sword,
    wave() { waveT = 1.4; },
    hop() { hopT = 0.5; },
    strike(kind = 'slash') { strikeKind = kind; strikeT = 0; strikeDur = kind === 'spin' ? 0.62 : 0.36; strikeSide = -strikeSide; slash.rotation.z = (kind === 'spin' ? 0 : strikeSide * 0.5); },
    dodge() { dodgeT = 0; },
    pose(o) {
      const { mode, phase, amp, t, dt, reduced, look = 0, sword: drawn = false } = o;
      const a = reduced ? amp * 0.4 : amp;
      let lift = 0;
      spin.rotation.set(0, 0, 0); spin.position.y = 1;
      body.rotation.set(0, 0, 0);
      const sw = Math.sin(phase), cw = Math.cos(phase);

      // base: walking / idle
      let lL = sw * 0.85 * a, lR = -sw * 0.85 * a, aL = -sw * 0.8 * a, aR = sw * 0.8 * a, azL = 0.06, azR = -0.06;
      lift = Math.abs(sw) * 0.07 * a + Math.sin(t * 1.6) * 0.008;
      body.rotation.x = 0.05 * a;

      if (mode === 'run') {
        lL = sw * 1.15; lR = -sw * 1.15; aL = -sw * 1.05; aR = sw * 1.05; lift = Math.abs(sw) * 0.14; body.rotation.x = 0.24;
        azL = 0.12; azR = -0.12;
      } else if (mode === 'climb') {
        aR = 2.55 + sw * 0.45; aL = 2.55 - sw * 0.45; azR = -0.15; azL = 0.15;
        lR = 0.55 - sw * 0.55; lL = 0.55 + sw * 0.55;
        body.rotation.x = -0.1; lift = 0; spin.rotation.z = Math.sin(phase * 0.5) * 0.04;
      } else if (mode === 'mantle') {
        aR = 0.7; aL = 0.7; azR = -0.25; azL = 0.25; lR = -0.35; lL = 0.9; body.rotation.x = 0.75; lift = 0;
      } else if (mode === 'leap') {
        const u = clamp01(o.u ?? 0);
        aR = 2.7; aL = 2.7; azR = -0.65; azL = 0.65; lR = lerp(0.9, 0.5, u); lL = lerp(-0.5, 0.6, u);
        body.rotation.x = lerp(-0.25, 0.35, u); lift = 0;
      } else if (mode === 'roll' || mode === 'land') {
        const crouch = o.crouch ?? 0, roll = o.roll ?? 0;
        const tuck = Math.sin(Math.PI * clamp01(roll)) ;
        spin.rotation.x = -roll * Math.PI * 2;
        spin.position.y = 1 - 0.45 * crouch - 0.15 * tuck;
        lR = lL = 1.15 * crouch + 1.7 * tuck; aR = aL = 0.6 * crouch + 1.2 * tuck; azR = -0.1; azL = 0.1;
        body.rotation.x = 0.3 * crouch; lift = 0;
      } else if (mode === 'fight') {
        const idle = Math.sin(t * 5) * 0.04;
        lR = 0.55 + idle; lL = -0.4 - idle; aL = 1.15; azL = 0.3; aR = 1.25 + Math.sin(t * 4) * 0.05; azR = -0.12;
        body.rotation.x = 0.16; spin.rotation.y = 0.35; lift = Math.sin(t * 5) * 0.015;
        if (strikeT < 1) {
          const s = strikeT;
          if (strikeKind === 'spin') {
            const e = ease(s);
            spin.rotation.y = -e * Math.PI * 2 + 0.35;
            aR = 1.57; azR = -1.45; aL = 1.57; azL = 1.45; lR = 0.7; lL = -0.5;
          } else {
            const wind = ease(clamp01(s / 0.38)), cut = ease(clamp01((s - 0.28) / 0.45));
            aR = lerp(1.25, 2.75, wind); aR = lerp(aR, 0.1, cut);
            spin.rotation.y = lerp(0.35, 0.95, wind); spin.rotation.y = lerp(spin.rotation.y, -0.75, cut);
            body.rotation.x = lerp(0.16, 0.42, cut);
            lR = lerp(0.55, 0.85, cut);
          }
        }
      } else if (mode === 'fall' || mode === 'cavefall') {
        spin.rotation.x = -o.spinX; spin.rotation.z = o.spinZ;
        aR = 2.5 + Math.sin(t * 15) * 0.5; aL = 2.5 + Math.cos(t * 13) * 0.5; azR = -0.9; azL = 0.9;
        lR = Math.sin(t * 12) * 0.9; lL = Math.cos(t * 11) * 0.9; lift = 0; body.rotation.x = 0;
      }

      // dodge roll overrides (time-based)
      if (dodgeT < 1) {
        dodgeT = Math.min(1, dodgeT + dt / 0.5);
        const r = ease(dodgeT);
        spin.rotation.x = -r * Math.PI * 2;
        spin.position.y = 1 - 0.3 * Math.sin(Math.PI * r);
        lR = lL = 1.6 * Math.sin(Math.PI * r); aR = aL = 1.2 * Math.sin(Math.PI * r);
      }

      legL.rotation.x = lL; legR.rotation.x = lR; armL.rotation.x = aL; armR.rotation.x = aR;
      armL.rotation.z = azL + (mode === 'walk' || mode === 'idle' ? Math.sin(t * 1.6) * 0.02 : 0);
      armR.rotation.z = azR - (mode === 'walk' || mode === 'idle' ? Math.sin(t * 1.6) * 0.02 : 0);

      if (waveT > 0 && (mode === 'idle' || mode === 'walk')) {
        waveT = Math.max(0, waveT - dt);
        armR.rotation.x = 2.9; armR.rotation.z = -0.3 + Math.sin(t * 16) * 0.35;
        headGroup.rotation.z = Math.sin(t * 9) * 0.05;
      } else headGroup.rotation.z = 0;
      if (hopT > 0) { hopT = Math.max(0, hopT - dt); lift += Math.sin((hopT / 0.5) * Math.PI) * 0.5; }
      body.position.y = -1 + lift;

      // sword draw / sheath
      swordS += ((drawn ? 1 : 0) - swordS) * Math.min(1, dt * 10);
      sword.visible = swordS > 0.03;
      sword.scale.setScalar(Math.max(0.01, swordS));

      // strike timer + slash trail
      if (strikeT < 1) {
        strikeT = Math.min(1, strikeT + dt / strikeDur);
        const s = strikeT;
        const vis = strikeKind === 'spin' ? Math.sin(Math.PI * clamp01((s - 0.1) / 0.8)) : Math.sin(Math.PI * clamp01((s - 0.28) / 0.4));
        slash.visible = vis > 0.02; slashMat.opacity = 0.9 * vis;
        slash.scale.setScalar(strikeKind === 'spin' ? 1.25 : 1);
        slash.rotation.y = strikeKind === 'spin' ? -s * Math.PI * 2 : 0;
      } else slash.visible = false;

      // head: follows gaze, nods, looks around when idle
      const idle = 1 - Math.min(1, a * 2);
      const gaze = (mode === 'walk' || mode === 'idle' || mode === 'run') ? look * 0.9 : 0;
      headGroup.rotation.y += ((Math.max(-0.7, Math.min(0.7, gaze)) + Math.sin(t * 0.55) * 0.18 * idle * (mode === 'idle' ? 1 : 0)) - headGroup.rotation.y) * Math.min(1, dt * 8);
      headGroup.rotation.x = (mode === 'climb' ? -0.5 : mode === 'fall' || mode === 'cavefall' ? -0.6 : Math.sin(phase * 2) * 0.03 * a - 0.02) + Math.sin(t * 0.8) * 0.02 * idle;

      // scarf tail
      const stream = mode === 'run' ? 1.1 : mode === 'fall' || mode === 'cavefall' ? 1.4 : mode === 'leap' ? 0.8 : a;
      tail.rotation.x = 0.12 + stream * 0.85 + Math.sin(t * 7 + phase) * 0.12 * (0.3 + stream);
      tail.rotation.z = Math.sin(t * 3.2) * 0.14 * (0.3 + stream);

      nextBlink -= dt;
      if (nextBlink < 0) { blinkT = 0.12; nextBlink = 2 + Math.random() * 3; }
      if (blinkT > 0) { blinkT -= dt; head.scale.y = 0.985; } else head.scale.y = 1;
    },
  };
}

export { createHeroSkin };
