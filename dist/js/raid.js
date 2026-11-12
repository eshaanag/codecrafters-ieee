// Night arena. Enemy positions are pure functions of the fight progress f (see director.js),
// so the scripted fight rewinds and replays as you scroll. Taps only add a flash.
import { pathX } from './config.js';
import { hitBox } from './actors.js';
import { buildShambler, buildBoomling } from './creatures.js';
import { FIGHT, fightF, shamblerOffset, shamblerAlive, boomAlive } from './director.js';
const T = window.THREE;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export function createRaid(ctx) {
  const { scene, flashMat, skins, terrain } = ctx;
  const root = new T.Group();
  scene.add(root);
  const targets = [];
  const sparkMat = new T.MeshBasicMaterial({ color: 0xffd25a, toneMapped: false });
  const shamblers = [], booms = [];
  const off = { side: 0, ahead: 0, r: 0 };
  const REF = { x: pathX(-163.5), z: -163.5 };

  FIGHT.shamblers.forEach((e, i) => {
    const rig = buildShambler(skins.shambler);
    const g = rig.group;
    g.scale.setScalar(1.08);
    const hit = hitBox(1.1, 2.4, 0.9, 0, 1.2, 0);
    g.add(hit);
    root.add(g);
    const m = { type: 'shambler', i, rig, g, hit, flash: 0, flinch: 0, phase: i * 1.7, mat: skins.shambler, parts: rig.parts, dead: false };
    shamblers.push(m);
    targets.push({ hit, label: 'Shambler', ch: 4, onTap: () => { m.flash = 0.14; m.flinch = 0.35; }, get dead() { return m.dead; } });
  });

  FIGHT.booms.forEach((b, i) => {
    const c = terrain.out.chests[i];
    const rig = buildBoomling(skins.boom, sparkMat);
    const g = rig.group;
    const hit = hitBox(1.3, 1.9, 1.3, 0, 0.9, 0);
    g.add(hit);
    root.add(g);
    const guard = { x: c.x + c.side * 2.8, z: c.z + 0.5 };
    const spawn = { x: guard.x + c.side * 19, z: guard.z + (i ? -13 : 15) };
    const m = { type: 'boom', i, rig, g, hit, guard, spawn, flash: 0, phase: i * 2.1, mat: skins.boom, parts: rig.parts, dead: false, pos: { x: spawn.x, z: spawn.z } };
    booms.push(m);
    targets.push({ hit, label: 'Boomling', ch: 4, onTap: () => { m.flash = 0.14; }, get dead() { return m.dead; } });
  });

  const setMat = (m, mat) => m.parts.forEach((p) => { p.material = mat; });

  function update(dt, t, H, p, pr) {
    const near = p > 0.4 && p < 0.7;
    root.visible = near;
    if (!near) return;
    const f = fightF(p);
    const base = p < FIGHT.p0 ? REF : H;
    pr.fighting = p >= FIGHT.p0 && p <= FIGHT.p1;
    let fusing = 0;

    for (const m of shamblers) {
      const alive = p < 0.69 && shamblerAlive(m.i, f);
      m.dead = !alive;
      m.g.visible = alive;
      if (!alive) continue;
      const g = m.g, r = m.rig, e = FIGHT.shamblers[m.i];
      shamblerOffset(m.i, f, off);
      g.position.set(base.x + off.side, 1.5, base.z - off.ahead);
      g.rotation.y = Math.atan2(-(base.x - g.position.x), -(base.z - g.position.z));
      m.phase += dt * 6;
      if (m.flash > 0) { m.flash -= dt; setMat(m, m.flash > 0 ? flashMat : m.mat); }
      m.flinch = Math.max(0, m.flinch - dt);
      const k = smooth(e.start, e.arrive, f), approaching = k > 0.001 && k < 0.999;
      const swing = approaching ? Math.sin(m.phase * 1.4) : 0;
      const attack = !approaching && off.r < 4.2 ? Math.sin(m.phase * 0.9) : 0;
      r.legL.rotation.x = swing * 0.75; r.legR.rotation.x = -swing * 0.75;
      r.arms.rotation.x = -1.4 + Math.sin(m.phase * 0.7) * 0.14 + attack * 0.5 - m.flinch * 1.2;
      r.arms.rotation.z = Math.sin(m.phase * 0.5) * 0.06;
      r.lean.rotation.x = 0.22 + (approaching ? 0.06 : 0) + m.flinch * 0.7;
      r.headGroup.rotation.x = 0.18 + Math.sin(m.phase * 0.9) * 0.05;
      r.headGroup.rotation.z = Math.sin(m.phase * 0.45) * 0.14;
      r.headGroup.rotation.y = Math.sin(m.phase * 0.33) * 0.2;
      g.position.y = 1.5 + Math.abs(swing) * 0.05;
    }

    FIGHT.booms.forEach((b, i) => {
      const m = booms[i];
      const alive = p < 0.69 && boomAlive(i, f);
      m.dead = !alive;
      m.g.visible = alive;
      if (!alive) { m.rig.body.position.set(0, 0, 0); m.g.scale.setScalar(1); return; }
      const g = m.g, r = m.rig;
      const k = smooth(b.start, b.arrive, f);
      const x = lerp(m.spawn.x, m.guard.x, k), z = lerp(m.spawn.z, m.guard.z, k);
      const walking = k > 0.001 && k < 0.999;
      m.phase += dt * 6;
      const s = Math.sin(m.phase * 1.4);
      g.position.set(x, 1.5, z);
      const dxg = m.guard.x - x, dzg = m.guard.z - z;
      g.rotation.y = walking ? Math.atan2(-dxg, -dzg) : Math.atan2(-(base.x - x), -(base.z - z));
      r.legL.rotation.x = walking ? s * 0.7 : 0; r.legR.rotation.x = walking ? -s * 0.7 : 0;
      r.armL.rotation.x = walking ? -s * 0.8 : Math.sin(t * 2 + m.phase) * 0.08;
      r.armR.rotation.x = walking ? s * 0.8 : -Math.sin(t * 2 + m.phase) * 0.08;
      r.body.rotation.z = walking ? s * 0.12 : Math.sin(t * 1.5 + m.phase) * 0.03;
      const bob = walking ? Math.abs(s) : 0;
      r.core.scale.set(1 + bob * 0.05, 1 - bob * 0.07 + Math.sin(t * 2.2 + m.phase) * 0.012, 1 + bob * 0.05);
      g.position.y = 1.5 + bob * 0.07;
      if (m.flash > 0) { m.flash -= dt; setMat(m, m.flash > 0 ? flashMat : m.mat); }
      const kf = smooth(b.fuse, b.boom, f);
      if (f >= b.fuse) {
        fusing += 1;
        g.scale.setScalar(1 + kf * 0.55);
        r.body.position.x = (Math.random() - 0.5) * 0.06 * (0.4 + kf); r.body.position.z = (Math.random() - 0.5) * 0.06 * (0.4 + kf);
        setMat(m, Math.floor(t * (10 + kf * 14)) % 2 ? flashMat : m.mat);
        r.spark.scale.setScalar(1.2 + Math.sin(t * 40) * 0.6);
        if (pr.spit) pr.spit(g.position.x, g.position.y + 1.7 * g.scale.y, g.position.z);
      } else {
        g.scale.setScalar(1); r.body.position.set(0, 0, 0);
        if (m.flash <= 0) setMat(m, m.mat);
        r.spark.scale.setScalar(0.8 + Math.sin(t * 18 + m.phase) * 0.4);
      }
    });
    pr.busy = fusing > 0;
  }

  const posOf = (kind, i) => {
    const m = kind === 'boom' ? booms[i] : shamblers[i];
    return m.g.position;
  };
  return {
    targets, update, root, shamblers, booms, posOf,
    hitShambler(i) { const m = shamblers[i]; if (m) { m.flash = 0.14; m.flinch = 0.35; } },
    get mobs() { return [...shamblers, ...booms]; },
  };
}
