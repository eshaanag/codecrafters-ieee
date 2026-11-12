// The film: scroll progress p (0..1) -> hero state, camera shot, effects and one-shot events.
// Everything is a pure function of p so scrolling backwards simply rewinds the film.
import { clamp, lerp, smoothstep, ease, pathX, surfaceX, caveX, Z_WALL, Z_PIT, Z_CAVE0 } from './config.js';

export const FIGHT = {
  p0: 0.455, p1: 0.66,
  shamblers: [
    { ang: -2.3, start: 0.0, arrive: 0.16, hits: [0.2, 0.29] },
    { ang: 1.3, start: 0.03, arrive: 0.19, hits: [0.245, 0.38] },
    { ang: -0.7, start: 0.08, arrive: 0.26, hits: [0.335, 0.56] },
    { ang: 2.6, start: 0.12, arrive: 0.3, hits: [0.47, 0.56] },
  ],
  booms: [{ start: 0.04, arrive: 0.27, fuse: 0.31, boom: 0.36 }, { start: 0.5, arrive: 0.7, fuse: 0.745, boom: 0.8 }],
  dodge: 0.42,
};
export const fightF = (p) => clamp((p - FIGHT.p0) / (FIGHT.p1 - FIGHT.p0), 0, 1);
const fightP = (f) => FIGHT.p0 + f * (FIGHT.p1 - FIGHT.p0);

// Shambler position relative to the hero (side = right, ahead = forward) at fight progress f.
export function shamblerOffset(i, f, out) {
  const e = FIGHT.shamblers[i];
  const k = smoothstep(e.start, e.arrive, f);
  let r = lerp(17, 2.7, k);
  for (const h of e.hits) if (f >= h) r += 2.4 * Math.exp(-(f - h) / 0.012);
  const ang = e.ang + Math.sin(f * 6 + i) * 0.18 + (1 - k) * 0.3;
  out.side = Math.sin(ang) * r; out.ahead = Math.cos(ang) * r; out.r = r;
  return out;
}
export const shamblerAlive = (i, f) => f < FIGHT.shamblers[i].hits[FIGHT.shamblers[i].hits.length - 1];
export const boomAlive = (i, f) => f < FIGHT.booms[i].boom;

// Strike beats the hero performs (enemy index, or -1 for the spin finisher).
export const BEATS = [
  { f: 0.2, i: 0, kind: 'slash' }, { f: 0.245, i: 1, kind: 'slash' }, { f: 0.29, i: 0, kind: 'slash' },
  { f: 0.335, i: 2, kind: 'slash' }, { f: 0.38, i: 1, kind: 'slash' }, { f: 0.47, i: 3, kind: 'slash' }, { f: 0.56, i: -1, kind: 'spin' },
];
const tmpOff = { side: 0, ahead: 0, r: 0 };
function fightYaw(f) {
  let best = 0;
  for (const b of BEATS) {
    if (b.i < 0) continue;
    const w = 1 - smoothstep(0.0, 0.05, Math.abs(f - (b.f - 0.012)));
    if (w <= 0) continue;
    shamblerOffset(b.i, b.f, tmpOff);
    best += -Math.atan2(tmpOff.side, tmpOff.ahead) * w;
  }
  return clamp(best, -2.4, 2.4);
}

// ---------------------------------------------------------------------------------- hero
const R = { x: 0, y: 1.5, z: 0, yaw: 0, mode: 'idle', t: 0, phase: 0, f: 0, spinX: 0, spinZ: 0, roll: 0, crouch: 0, sword: false, visible: true, speed: 1 };
const yawAt = (z) => Math.atan2(-(pathX(z - 3) - pathX(z + 1)), 4);
const HOLE_Z = Z_CAVE0 - 2;
const LADDER_X = Math.round(surfaceX(Z_WALL));
const PIT_X = surfaceX(Z_PIT);
const CAVE_HX = Math.round(caveX(HOLE_Z));
export const PORTAL = { z: -309, x: Math.round(caveX(-309)), y: 6 };
const LADDER_Z = Z_WALL + 1.0;

const segs = [];
const seg = (p0, p1, mode, fn, steps = 0) => segs.push({ p0, p1, mode, fn, steps });
const walkSeg = (za, zb) => (t) => { const z = lerp(za, zb, t); R.z = z; R.x = pathX(z); R.y = 1.5; R.yaw = yawAt(z); };
// cumulative walking distance (for the step cycle), filled lazily
let distAcc = 0;
const walkLen = (za, zb) => Math.abs(zb - za);

seg(0.0, 0.04, 'idle', (t) => { R.z = 0; R.x = pathX(0); R.y = 1.5; R.yaw = 0; });
seg(0.04, 0.1, 'walk', walkSeg(0, -34), walkLen(0, -34));
seg(0.1, 0.22, 'walk', walkSeg(-34, -72), walkLen(-34, -72));
seg(0.22, 0.345, 'run', walkSeg(-72, LADDER_Z), walkLen(-72, LADDER_Z));
seg(0.345, 0.393, 'climb', (t) => {
  R.z = LADDER_Z; R.x = lerp(pathX(LADDER_Z), LADDER_X, smoothstep(0, 0.2, t)); R.y = lerp(1.5, 12.4, t); R.yaw = 0;
}, 11);
seg(0.393, 0.402, 'mantle', (t) => {
  R.z = lerp(LADDER_Z, Z_WALL - 0.7, smoothstep(0.25, 1, t)); R.x = LADDER_X; R.y = lerp(12.4, 13.5, ease(t)); R.yaw = 0;
}, 3);
seg(0.402, 0.416, 'walk', (t) => { R.z = lerp(Z_WALL - 0.7, Z_WALL - 3.9, t); R.x = LADDER_X; R.y = 13.5; R.yaw = 0; }, 3.2);
seg(0.416, 0.442, 'leap', (t) => {
  R.z = lerp(Z_WALL - 3.9, Z_WALL - 10.6, t); R.x = LADDER_X + 0.4 * Math.sin(t * 3);
  R.y = lerp(13.5, 1.5, t * t) + 2.6 * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (1 - t * 0.6); R.yaw = 0; R.t = t;
}, 7);
seg(0.442, 0.455, 'roll', (t) => { R.z = lerp(Z_WALL - 10.6, -163.5, t); R.x = lerp(LADDER_X + 0.4 * Math.sin(3), pathX(-163.5), smoothstep(0, 1, t)); R.y = 1.5; R.yaw = 0; R.roll = smoothstep(0.05, 0.9, t); }, 4);
seg(FIGHT.p0, FIGHT.p1, 'fight', (t) => {
  const z = -163.5 - 34.5 * t;
  R.z = z; R.y = 1.5;
  const dodge = Math.exp(-(((t - FIGHT.dodge) / 0.02) ** 2));
  R.x = pathX(z) + Math.sin(t * 7) * 1.4 * smoothstep(0, 0.1, t) * (1 - smoothstep(0.88, 1, t)) + dodge * 2.6;
  R.yaw = fightYaw(t); R.f = t;
}, 34.5);
seg(FIGHT.p1, 0.69, 'walk', walkSeg(-198, -208.8), walkLen(-198, -208.8));
seg(0.69, 0.705, 'walk', walkSeg(-208.8, Z_PIT), walkLen(-208.8, Z_PIT));
seg(0.705, 0.735, 'fall', (t) => {
  R.x = PIT_X; R.z = Z_PIT - 0.2; R.y = 1.5 - 8.4 * t * t; R.yaw = 0;
  R.spinX = t * 11.5 + 0.4; R.spinZ = Math.sin(t * 6) * 0.8; R.t = t;
}, 8);
seg(0.735, 0.765, 'cavefall', (t) => {
  R.x = CAVE_HX; R.z = HOLE_Z; R.y = lerp(30, 1.5, t * t); R.yaw = 0;
  const calm = 1 - smoothstep(0.78, 0.97, t);
  R.spinX = (t * 9 + 0.6) * calm; R.spinZ = Math.sin(t * 5) * 0.7 * calm; R.t = t;
}, 28);
seg(0.765, 0.785, 'land', (t) => {
  R.z = lerp(HOLE_Z, HOLE_Z - 4.2, smoothstep(0.35, 1, t)); R.x = lerp(CAVE_HX, caveX(HOLE_Z - 4.2), smoothstep(0.35, 1, t)); R.y = 1.5; R.yaw = 0;
  R.crouch = Math.sin(Math.PI * Math.min(1, t / 0.55)) * (t < 0.55 ? 1 : 0); R.roll = smoothstep(0.35, 0.95, t); R.t = t;
}, 4);
seg(0.785, 0.935, 'walk', walkSeg(HOLE_Z - 4.2, -283), walkLen(HOLE_Z - 4.2, -283));
seg(0.935, 0.95, 'walk', walkSeg(-283, -292), walkLen(-283, -292));
seg(0.95, 0.972, 'walk', walkSeg(-292, -305.5), walkLen(-292, -305.5));
seg(0.972, 1.001, 'walk', (t) => { const z = lerp(-305.5, PORTAL.z + 0.6, smoothstep(0, 0.5, t)); R.z = z; R.x = pathX(z); R.y = 1.5; R.yaw = yawAt(z); }, 4.9);
// cumulative distance at segment starts
for (const s of segs) { s.d0 = distAcc; distAcc += s.steps; }

export function heroAt(p) {
  let s = segs[segs.length - 1];
  for (const c of segs) if (p < c.p1) { s = c; break; }
  const t = clamp((p - s.p0) / (s.p1 - s.p0), 0, 1);
  R.spinX = 0; R.spinZ = 0; R.roll = 0; R.crouch = 0; R.f = 0; R.t = t;
  s.fn(t);
  R.mode = s.mode;
  R.phase = s.mode === 'climb' ? (R.y - 1.5) * 2.4 : (s.d0 + t * s.steps) * 1.9;
  R.sword = p >= 0.452 && p <= 0.662;
  R.visible = p < 0.986;
  return R;
}

// ---------------------------------------------------------------------------------- camera
const C = { px: 0, py: 0, pz: 0, lx: 0, ly: 0, lz: 0, fov: 54, ox: 0.13, shake: 0.004 };
const rel = (H, side, up, back, out) => {
  const fx = -Math.sin(H.yaw), fz = -Math.cos(H.yaw);
  const rx = Math.cos(H.yaw), rz = -Math.sin(H.yaw);
  out.x = H.x + rx * side - fx * back; out.y = H.y + up; out.z = H.z + rz * side - fz * back;
  return out;
};
const fwdOf = (H) => [-Math.sin(H.yaw), -Math.cos(H.yaw)];
const A = { x: 0, y: 0, z: 0 };
const set = (c, px, py, pz, lx, ly, lz, fov, ox, shake = 0.004) => { c.px = px; c.py = py; c.pz = pz; c.lx = lx; c.ly = ly; c.lz = lz; c.fov = fov; c.ox = ox; c.shake = shake; return c; };
const lookAhead = (H, dist, up) => { const [fx, fz] = fwdOf(H); return [H.x + fx * dist, H.y + up, H.z + fz * dist]; };

// shot: { p0, p1, cut, fn(u, H, out) }
const shots = [
  { p0: 0, p1: 0.06, fn: (u, H, c) => { // crane down into the walk
    const a = rel(H, -5, 19, 15, { x: 0, y: 0, z: 0 }), b = rel(H, -2.2, 2.6, 6.5, { x: 0, y: 0, z: 0 }); const e = ease(u);
    const l = lookAhead(H, 6, 1.4);
    return set(c, lerp(a.x, b.x, e), lerp(a.y, b.y, e), lerp(a.z, b.z, e), l[0], l[1], l[2], lerp(42, 52, e), 0.1);
  } },
  { p0: 0.06, p1: 0.1, fn: (u, H, c) => { rel(H, -2.6, 3, 7.6, A); const l = lookAhead(H, 6, 1.7); return set(c, A.x, A.y, A.z, l[0], l[1], l[2], 52, 0.12); } },
  { p0: 0.1, p1: 0.17, fn: (u, H, c) => { rel(H, lerp(6.8, 5.2, u), 1.5, -1, A); const l = lookAhead(H, 0.6, 1.4); return set(c, A.x, A.y, A.z, l[0], l[1], l[2], 42, 0.1, 0.006); } },
  { p0: 0.17, p1: 0.215, fn: (u, H, c) => { rel(H, lerp(1.4, 0.6, u), 1.15, -lerp(5.4, 4.0, u), A); return set(c, A.x, A.y, A.z, H.x, H.y + 1.7, H.z, 50, 0.1, 0.006); } },
  { p0: 0.215, p1: 0.27, fn: (u, H, c) => { rel(H, -1.5, lerp(3.5, 11, ease(u)), lerp(8.5, 12.5, ease(u)), A); const l = lookAhead(H, 9, 2); return set(c, A.x, A.y, A.z, l[0], l[1], l[2], 54, 0.1); } },
  { p0: 0.27, p1: 0.31, fn: (u, H, c) => { rel(H, -2.1, 0.8, 4.2, A); const l = lookAhead(H, 3, 1.5); return set(c, A.x, A.y, A.z, l[0], l[1], l[2], lerp(62, 56, u), 0.12, 0.008); } },
  { p0: 0.31, p1: 0.345, fn: (u, H, c) => { // orbit from behind to the front
    const th = lerp(0.3, 2.9, ease(u)), R0 = 5.2; const fx = -Math.sin(H.yaw), fz = -Math.cos(H.yaw), rx = Math.cos(H.yaw), rz = -Math.sin(H.yaw);
    return set(c, H.x + rx * R0 * Math.sin(th) - fx * R0 * Math.cos(th), H.y + 1.4, H.z + rz * R0 * Math.sin(th) - fz * R0 * Math.cos(th), H.x, H.y + 1.5, H.z, 48, 0.1);
  } },
  { p0: 0.345, p1: 0.372, fn: (u, H, c) => set(c, LADDER_X + 1.6, 0.5 + 0.28 * (H.y - 1.5), Z_WALL + 7.5, H.x, H.y + 0.8, H.z, 64, 0.06, 0.01) },
  { p0: 0.372, p1: 0.393, fn: (u, H, c) => set(c, H.x + 2.6, H.y + 2.4, H.z + 7.5, H.x, H.y - 1.6, H.z - 0.6, 62, 0.04, 0.014) },
  { p0: 0.393, p1: 0.404, fn: (u, H, c) => set(c, H.x + 7.5, H.y + 0.4, Z_WALL + 3.5, H.x, H.y + 0.9, H.z, 46, 0.06, 0.008) },
  { p0: 0.404, p1: 0.418, fn: (u, H, c) => { rel(H, -1.5, 6, 11, A); const l = lookAhead(H, 14, -3); return set(c, A.x, A.y, A.z, l[0], l[1], l[2], 54, 0.04); } },
  { p0: 0.418, p1: 0.442, fn: (u, H, c) => set(c, H.x + 10, 1.5 + (H.y - 1.5) * 0.55 + 1.8, H.z - 3.5, H.x, H.y, H.z, 52, 0.04, 0.012 + 0.03 * smoothstep(0.85, 1, u)) },
  { p0: 0.442, p1: 0.455, fn: (u, H, c) => { rel(H, 2.2, 0.6, -3.2, A); return set(c, A.x, A.y, A.z, H.x, H.y + 0.7, H.z, 56, 0.04, 0.01); } },
  // ---- fight coverage
  { p0: 0.455, p1: 0.485, fn: (u, H, c) => { const th = lerp(0.2, 2.0, ease(u)), r = 11; return set(c, H.x + Math.sin(th) * r, lerp(17, 14, u), H.z - 2 + Math.cos(th) * r, H.x, H.y + 0.8, H.z, 48, 0.03, 0.006); } },
  { p0: 0.485, p1: 0.515, cut: true, fn: (u, H, c) => { rel(H, 1.1, 0.9, -4.8, A); return set(c, A.x, A.y, A.z, H.x, H.y + 1.4, H.z, 54, 0.03, 0.014); } },
  { p0: 0.515, p1: 0.55, cut: true, fn: (u, H, c) => { rel(H, -1.1, 2.0, 3.2, A); const l = lookAhead(H, 3.5, 1.4); return set(c, A.x, A.y, A.z, l[0], l[1], l[2], 48, 0.03, 0.016); } },
  { p0: 0.55, p1: 0.58, cut: true, fn: (u, H, c) => { rel(H, 4.8, 1.2, -0.3, A); return set(c, A.x, A.y, A.z, H.x, H.y + 1.3, H.z, 40, 0.03, 0.012); } },
  { p0: 0.58, p1: 0.61, cut: true, fn: (u, H, c) => set(c, H.x + 0.4, H.y + 17, H.z + 3.0, H.x, H.y, H.z - 0.2, 46, 0.03, 0.008) },
  { p0: 0.61, p1: 0.64, cut: true, fn: (u, H, c) => { rel(H, -2.8, 0.8, -lerp(4, 5.5, u), A); return set(c, A.x, A.y, A.z, H.x, H.y + 1.2, H.z, 58, 0.03, 0.014); } },
  { p0: 0.64, p1: 0.69, fn: (u, H, c) => { rel(H, -2.2, lerp(2.4, 3.2, u), lerp(6, 9, u), A); const l = lookAhead(H, 6, 1.5); return set(c, A.x, A.y, A.z, l[0], l[1], l[2], 52, lerp(0.05, 0.12, u)); } },
  // ---- bridge, fall
  { p0: 0.69, p1: 0.705, fn: (u, H, c) => set(c, PIT_X + 9.5, 3.4, Z_PIT + 0.5, PIT_X, 0.9, Z_PIT, 44, 0.04, 0.008) },
  { p0: 0.705, p1: 0.735, fn: (u, H, c) => set(c, H.x, H.y + 3.4, H.z + 1.2, H.x, H.y - 4, H.z - 0.2, lerp(58, 90, u), 0, 0.02) },
  { p0: 0.735, p1: 0.765, cut: true, fn: (u, H, c) => set(c, H.x, H.y + 3.4, H.z + 1.2, H.x, H.y - 4, H.z - 0.2, lerp(92, 66, u), 0, 0.02 + 0.05 * smoothstep(0.9, 1, u)) },
  { p0: 0.765, p1: 0.79, fn: (u, H, c) => { rel(H, 2.4, 0.7, -3.0, A); return set(c, A.x, A.y, A.z, H.x, H.y + 0.7, H.z, 58, 0.04, 0.01); } },
  { p0: 0.79, p1: 0.84, fn: (u, H, c) => { rel(H, -2.4, lerp(2.6, 8, ease(u)), lerp(7.5, 9.5, u), A); const l = lookAhead(H, 9, 2.5); return set(c, A.x, A.y, A.z, l[0], l[1], l[2], 56, 0.12); } },
  { p0: 0.84, p1: 0.915, fn: (u, H, c) => { rel(H, 6.2, 1.7, -0.8, A); const l = lookAhead(H, 0.8, 1.4); return set(c, A.x, A.y, A.z, l[0], l[1], l[2], 44, 0.1, 0.006); } },
  { p0: 0.915, p1: 0.947, fn: (u, H, c) => { rel(H, 0.4, 1.0, -5.0, A); return set(c, A.x, A.y, A.z, H.x, H.y + 1.5, H.z, 54, 0.02, 0.006); } },
  { p0: 0.947, p1: 0.975, fn: (u, H, c) => { rel(H, -1.6, 1.5, lerp(5.8, 4.4, u), A); return set(c, A.x, A.y, A.z, PORTAL.x, 5, PORTAL.z, 58, 0.02, 0.006); } },
  { p0: 0.975, p1: 1.001, fn: (u, H, c) => {
    const e = ease(clamp(u * 1.4, 0, 1));
    const sx = PORTAL.x, sz = PORTAL.z + 4.4;
    return set(c, lerp(sx, PORTAL.x, e), lerp(3.6, PORTAL.y, e), lerp(sz, PORTAL.z + 0.9, e), PORTAL.x, PORTAL.y, PORTAL.z - 5, lerp(62, 80, e), 0, 0.003);
  } },
];

const tmpA = { px: 0, py: 0, pz: 0, lx: 0, ly: 0, lz: 0, fov: 54, ox: 0, shake: 0 };
const cpy = (o, c) => { o.px = c.px; o.py = c.py; o.pz = c.pz; o.lx = c.lx; o.ly = c.ly; o.lz = c.lz; o.fov = c.fov; o.ox = c.ox; o.shake = c.shake; };
export function cameraAt(p, H) {
  let i = shots.length - 1;
  for (let k = 0; k < shots.length; k += 1) if (p < shots[k].p1) { i = k; break; }
  const s = shots[i];
  const u = clamp((p - s.p0) / (s.p1 - s.p0), 0, 1);
  s.fn(u, H, C);
  const prev = shots[i - 1];
  const BL = 0.012;
  if (prev && !s.cut && p - s.p0 < BL) {
    cpy(tmpA, C);
    prev.fn(1, H, C);
    const k = smoothstep(0, BL, p - s.p0);
    C.px = lerp(C.px, tmpA.px, k); C.py = lerp(C.py, tmpA.py, k); C.pz = lerp(C.pz, tmpA.pz, k);
    C.lx = lerp(C.lx, tmpA.lx, k); C.ly = lerp(C.ly, tmpA.ly, k); C.lz = lerp(C.lz, tmpA.lz, k);
    C.fov = lerp(C.fov, tmpA.fov, k); C.ox = lerp(C.ox, tmpA.ox, k); C.shake = lerp(C.shake, tmpA.shake, k);
  }
  return C;
}

// ---------------------------------------------------------------------------------- effects
const FX = { bars: 0, warp: 0, flash: 0, flashColor: [1, 1, 1], under: false, hold: 0 };
export function fxAt(p) {
  const ramp = (a, b, c, d) => smoothstep(a, b, p) * (1 - smoothstep(c, d, p));
  FX.bars = Math.max(ramp(0.34, 0.36, 0.45, 0.46) * 0.55, ramp(0.455, 0.47, 0.655, 0.67), ramp(0.685, 0.7, 0.775, 0.8), ramp(0.94, 0.955, 0.97, 0.985) * 0.5);
  FX.warp = Math.max(ramp(0.712, 0.73, 0.76, 0.768) * 0.85, smoothstep(0.962, 0.984, p) * (1 - smoothstep(0.99, 1.0, p)) * 1.0);
  const f1 = Math.exp(-(((p - 0.735) / 0.0035) ** 2));
  const f2 = Math.exp(-(((p - 0.985) / 0.006) ** 2));
  FX.flash = Math.max(f1, f2 * 0.95);
  FX.flashColor = f2 > f1 ? [0.82, 0.55, 1.0] : [1, 1, 1];
  FX.under = p >= 0.735;
  return FX;
}

// ---------------------------------------------------------------------------------- events
export const PLANK_COUNT = 7;
export const plankBreakP = (k) => 0.7 + k * 0.0009;
const EVENTS = [];
{
  const add = (p, type, data = {}) => EVENTS.push({ p, type, ...data });
  add(FIGHT.p0 + 0.002, 'draw');
  for (const b of BEATS) add(fightP(b.f), 'strike', b);
  FIGHT.shamblers.forEach((e, i) => add(fightP(e.hits[e.hits.length - 1]), 'defeat', { i }));
  add(fightP(FIGHT.dodge), 'dodge');
  FIGHT.booms.forEach((b, i) => { add(fightP(b.fuse), 'fuse', { i }); add(fightP(b.boom), 'boom', { i }); });
  for (let k = 0; k < PLANK_COUNT; k += 1) add(plankBreakP(k), 'plank', { k });
  add(0.416, 'leap'); add(0.442, 'thud'); add(0.7035, 'drop'); add(0.735, 'cut'); add(0.765, 'impact'); add(0.985, 'portal');
  EVENTS.sort((a, b) => a.p - b.p);
}
// events crossed moving forward from p0 to p1 (ignored for big jumps, e.g. hotbar navigation)
export function eventsBetween(p0, p1) {
  if (p1 <= p0 || p1 - p0 > 0.04) return [];
  return EVENTS.filter((e) => e.p > p0 && e.p <= p1);
}
export const isUnderground = (p) => p >= 0.735;
