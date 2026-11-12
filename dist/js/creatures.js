// Textured creatures (original designs): Shambler, Boomling and village animals.
// Each uses a painted 64x64 skin and box rigs with separately animated limbs.
import { texBox, mergeGeos } from './skin.js';
const T = window.THREE;

function painter(seed = 11) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.createImageData(64, 64);
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const put = (x, y, c, a = 255) => {
    if (x < 0 || y < 0 || x >= 64 || y >= 64) return;
    const o = (y * 64 + x) * 4;
    img.data[o] = Math.max(0, Math.min(255, c[0])); img.data[o + 1] = Math.max(0, Math.min(255, c[1])); img.data[o + 2] = Math.max(0, Math.min(255, c[2])); img.data[o + 3] = a;
  };
  const noisy = (c, v = 10) => { const d = (rnd() - 0.5) * v; return [c[0] + d, c[1] + d, c[2] + d]; };
  const sh = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const net = (u, v, w, h, d) => ({
    right: [u, v + d, d, h], front: [u + d, v + d, w, h], left: [u + d + w, v + d, d, h], back: [u + 2 * d + w, v + d, w, h],
    top: [u + d, v, w, d], bottom: [u + d + w, v, w, d],
  });
  const face = (rect, fn) => {
    const [x, y, w, h] = rect;
    for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) { const r = fn(i, j, w, h); if (r) put(x + i, y + j, r[0], r[1] === undefined ? 255 : r[1]); }
  };
  const done = () => {
    ctx.putImageData(img, 0, 0);
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace; tex.magFilter = T.NearestFilter; tex.minFilter = T.NearestFilter; tex.generateMipmaps = false;
    return tex;
  };
  return { put, noisy, sh, mix, net, face, rnd, done };
}

const mesh = (geo, mat) => { const m = new T.Mesh(geo, mat); return m; };

// ===================================================================== Shambler
export function shamblerSkin() {
  const P = painter(31);
  const { noisy, sh, mix, net, face, rnd } = P;
  const skin = [108, 146, 104], skinD = [78, 112, 80], rot = [132, 142, 92], hood = [78, 56, 112], hoodD = [52, 38, 82];
  const pcb = [30, 112, 72], gold = [228, 192, 72], led = [255, 50, 50], wrap = [206, 196, 172], pants = [40, 42, 56];
  // head
  let f = net(0, 0, 8, 8, 8);
  face(f.front, (i, j) => {
    let c = noisy(rnd() < 0.18 ? rot : skin, 12);
    if (j === 3 && (i <= 3)) c = [30, 32, 30];
    if (j === 3 && i >= 4) c = [30, 32, 30];
    if (j === 2 && (i === 1 || i === 6)) c = [30, 32, 30];
    if (j === 4 && (i === 1 || i === 2)) c = [255, 70, 60];            // glowing eye
    if (j === 5 && (i === 1 || i === 2)) c = [200, 20, 20];
    if (j === 4 && i === 1) c = [255, 190, 170];
    if ((j === 4 || j === 5) && (i === 5 || i === 6)) c = [20, 22, 22]; // empty socket
    if (j === 5 && i === 6) c = [150, 24, 24];
    if (j === 5 && (i === 3 || i === 4)) c = sh(skinD, 0.9);
    if (j === 6 && i >= 2 && i <= 5) c = [26, 18, 20];                  // mouth
    if (j === 6 && (i === 2 || i === 4)) c = [236, 230, 210];           // teeth
    if (j === 7 && (i === 3 || i === 5)) c = [236, 230, 210];
    if (j <= 1 && i >= 4) c = pcb;                                      // circuit patch on forehead
    if (j === 1 && (i === 5 || i === 7)) c = gold;
    if (j === 0 && i === 6) c = gold;
    if (j === 2 && i >= 5 && i <= 6 && false) c = pcb;
    if (i === 0 && j >= 4) c = sh(c, 0.85);
    return [c];
  });
  for (const key of ['right', 'left']) face(f[key], (i, j) => [noisy(j === 3 && i === 2 ? skinD : skin, 12)]);
  face(f.back, () => [noisy(skinD, 12)]);
  face(f.top, () => [noisy(skinD, 12)]);
  face(f.bottom, () => [noisy(skinD, 10)]);
  // torn hood layer
  f = net(32, 0, 8, 8, 8);
  face(f.front, (i, j) => (j <= 0 || (j === 1 && (i < 3 || i > 5 && rnd() > 0.4)) ? [noisy(hood, 10)] : null));
  face(f.top, () => [noisy(hood, 10)]);
  face(f.back, (i, j) => (j < 7 + (rnd() > 0.5 ? 1 : 0) ? [noisy(j < 1 ? sh(hood, 1.1) : hood, 10)] : null));
  for (const key of ['right', 'left']) face(f[key], (i, j) => (j < 4 + Math.floor(rnd() * 3) ? [noisy(hood, 10)] : null));
  // body: torn hoodie with circuit plate
  f = net(16, 16, 8, 12, 4);
  face(f.front, (i, j) => {
    let c = noisy(hood, 12);
    if (j >= 10) c = noisy(hoodD, 10);
    if (j === 0) c = sh(c, 1.15);
    if (i === 2 && j <= 4) c = [226, 220, 210];              // drawstrings
    if (i === 5 && j <= 3) c = [226, 220, 210];
    if (i >= 5 && j >= 5 && j <= 8) c = noisy(skin, 10);       // rip showing skin
    if (i === 5 && j === 6) c = skinD;
    if (i >= 2 && i <= 4 && j >= 5 && j <= 8) c = pcb;         // chest plate
    if (i === 3 && j === 6) c = led;
    if ((i === 2 || i === 4) && (j === 5 || j === 8)) c = gold;
    if (j === 11 && (i === 1 || i === 4 || i === 6)) c = sh(skin, 0.6);
    return [c];
  });
  face(f.back, (i, j) => [j >= 10 ? noisy(hoodD, 8) : noisy(i === 3 || i === 4 ? hoodD : hood, 12)]);
  for (const key of ['right', 'left']) face(f[key], (i, j) => [noisy(j >= 10 ? hoodD : hood, 12)]);
  face(f.top, () => [noisy(hood, 10)]);
  face(f.bottom, () => [noisy(hoodD, 10)]);
  // arms (both at (40,16) and (32,48)): sleeves torn, bandaged forearms, claws
  for (const [u, v] of [[40, 16], [32, 48]]) {
    f = net(u, v, 4, 12, 4);
    for (const key of ['right', 'front', 'left', 'back']) {
      face(f[key], (i, j) => {
        let c = noisy(hood, 12);
        const tear = 5 + (i % 2) + (rnd() > 0.6 ? 1 : 0);
        if (j >= tear) c = noisy(skin, 12);
        if (j === 8 || j === 9) c = j === 8 ? wrap : noisy(sh(wrap, 0.88), 8);
        if (j >= 10) c = noisy(skinD, 10);
        if (j === 11 && (i === 0 || i === 2)) c = [32, 32, 30];
        return [c];
      });
    }
    face(f.top, () => [noisy(hood, 8)]);
    face(f.bottom, () => [noisy(skinD, 8)]);
  }
  // legs
  for (const [u, v] of [[0, 16], [16, 48]]) {
    f = net(u, v, 4, 12, 4);
    for (const key of ['right', 'front', 'left', 'back']) {
      face(f[key], (i, j) => {
        let c = noisy(pants, 8);
        if (key === 'front' && j >= 4 && j <= 5 && i >= 1) c = noisy(skin, 10); // ripped knee
        if (j >= 9) c = noisy(j === 9 ? wrap : skinD, 8);
        if (j === 11) c = mix(c, [24, 24, 22], 0.5);
        return [c];
      });
    }
    face(f.top, () => [noisy(pants, 6)]);
    face(f.bottom, () => [noisy(skinD, 6)]);
  }
  return P.done();
}

export function buildShambler(skinMat) {
  const group = new T.Group();
  const body = new T.Group();
  group.add(body);
  const lean = new T.Group(); // hunch
  body.add(lean);
  const torso = mesh(texBox(8, 12, 4, 16, 16, { center: [0, 1.125, 0] }), skinMat);
  const headGroup = new T.Group();
  headGroup.position.set(0, 1.5, 0);
  const headGeo = mergeGeos([texBox(8, 8, 8, 0, 0, { center: [0, 0.25, -0.02] }), texBox(8, 8, 8, 32, 0, { grow: 0.7, center: [0, 0.25, -0.02] })]);
  const head = mesh(headGeo, skinMat);
  headGroup.add(head);
  // both arms reach forward together
  const armsGeo = mergeGeos([texBox(4, 12, 4, 40, 16, { center: [0.375, -0.375, 0] }), texBox(4, 12, 4, 32, 48, { center: [-0.375, -0.375, 0] })]);
  const arms = mesh(armsGeo, skinMat);
  arms.position.set(0, 1.45, 0);
  const legGeoR = texBox(4, 12, 4, 0, 16, { center: [0, -0.375, 0] });
  const legGeoL = texBox(4, 12, 4, 16, 48, { center: [0, -0.375, 0] });
  const legL = mesh(legGeoL, skinMat), legR = mesh(legGeoR, skinMat);
  legL.position.set(-0.125, 0.75, 0); legR.position.set(0.125, 0.75, 0);
  lean.add(torso, headGroup, arms);
  body.add(legL, legR);
  return { group, body, lean, headGroup, head, torso, arms, legL, legR, parts: [torso, head, arms, legL, legR] };
}

// ===================================================================== Boomling
export function boomSkin() {
  const P = painter(47);
  const { noisy, sh, mix, net, face, rnd } = P;
  const orange = [214, 104, 40], orangeD = [160, 70, 28], orangeL = [240, 140, 64], iron = [58, 56, 62], ironL = [96, 94, 104], yellow = [250, 206, 40], black = [28, 24, 24];
  const f = net(0, 0, 12, 12, 12);
  const plate = (i, j, w, h) => {
    let c = noisy(orange, 14);
    if (i === 0 || j === 0) c = sh(orangeL, 1.0);
    if (i === w - 1 || j === h - 1) c = sh(orangeD, 0.9);
    if ((i === 1 || i === w - 2) && (j === 1 || j === h - 2)) c = [210, 200, 190]; // rivets
    return c;
  };
  face(f.front, (i, j, w, h) => {
    let c = plate(i, j, w, h);
    // big single eye
    const dx = i - 5.5, dy = j - 4.5, d = Math.hypot(dx, dy);
    if (d < 3.6) c = [248, 246, 240];
    if (d < 3.7 && d >= 3.0) c = sh(c, 0.82);
    if (d < 2.1) c = [236, 110, 40];
    if (d < 1.3) c = black;
    if (i === 4 && j === 3) c = [255, 255, 255];
    if (j === 1 && i >= 3 && i <= 8) c = black;                        // brow plate
    // hazard band
    if (j === 8) c = ((i + j) % 4 < 2) ? yellow : black;
    // grille mouth
    if (j >= 9 && j <= 10 && i >= 3 && i <= 8) c = (i % 2) ? black : [90, 40, 24];
    return [c];
  });
  face(f.back, (i, j, w, h) => { let c = plate(i, j, w, h); if (j === 8) c = ((i + j) % 4 < 2) ? yellow : black; if (i >= 4 && i <= 7 && j >= 3 && j <= 6) c = (j % 2) ? ironL : iron; return [c]; });
  for (const key of ['right', 'left']) face(f[key], (i, j, w, h) => { let c = plate(i, j, w, h); if (j === 8) c = ((i + j) % 4 < 2) ? yellow : black; if (i >= 3 && i <= 8 && j >= 3 && j <= 5) c = [60, 58, 64]; return [c]; });
  face(f.top, (i, j, w, h) => { let c = plate(i, j, w, h); if (Math.hypot(i - 5.5, j - 5.5) < 3) c = noisy(iron, 8); return [c]; });
  face(f.bottom, () => [noisy(orangeD, 10)]);
  // legs
  for (const [u, v] of [[0, 24], [16, 24]]) {
    const g = net(u, v, 4, 4, 4);
    for (const key of ['right', 'front', 'left', 'back', 'top', 'bottom']) face(g[key], (i, j) => [noisy(j === 3 ? black : iron, 10)]);
  }
  // cap (cork-like lid for the fuse) at (32,24)
  const c = net(32, 24, 4, 2, 4);
  for (const key of ['right', 'front', 'left', 'back', 'top', 'bottom']) face(c[key], (i, j) => [noisy(j === 0 ? ironL : iron, 10)]);
  // arm nubs at (0,36)
  const a = net(0, 36, 3, 5, 3);
  for (const key of ['right', 'front', 'left', 'back', 'top', 'bottom']) face(a[key], (i, j) => [noisy(j > 3 ? black : orangeD, 12)]);
  void mix; void rnd;
  return P.done();
}

export function buildBoomling(skinMat, sparkMat) {
  const group = new T.Group();
  const body = new T.Group();
  group.add(body);
  const core = mesh(texBox(12, 12, 12, 0, 0, { center: [0, 0.72, 0] }), skinMat);
  const cap = mesh(texBox(4, 2, 4, 32, 24, { center: [0, 1.5, 0] }), skinMat);
  const nubGeo = texBox(3, 5, 3, 0, 36, { center: [0, -0.15, 0] });
  const armL = mesh(nubGeo, skinMat), armR = mesh(nubGeo, skinMat);
  armL.position.set(-0.47, 0.8, 0); armR.position.set(0.47, 0.8, 0);
  const legGeoA = texBox(4, 4, 4, 0, 24, { center: [0, -0.125, 0] });
  const legGeoB = texBox(4, 4, 4, 16, 24, { center: [0, -0.125, 0] });
  const legL = mesh(legGeoA, skinMat), legR = mesh(legGeoB, skinMat);
  legL.position.set(-0.22, 0.34, 0); legR.position.set(0.22, 0.34, 0);
  const spark = new T.Mesh(new T.BoxGeometry(0.17, 0.17, 0.17), sparkMat);
  spark.position.set(0, 1.68, 0);
  body.add(core, cap, armL, armR, legL, legR, spark);
  return { group, body, core, legL, legR, armL, armR, spark, parts: [core, cap, armL, armR, legL, legR] };
}

// ===================================================================== Animals
export function animalSkin(kind) {
  const P = painter(60 + kind.length * 7);
  const { noisy, sh, mix, net, face, rnd } = P;
  const pal = {
    sheep: { skin: [212, 188, 166], face: [74, 70, 74], wool: [244, 242, 234], woolD: [214, 210, 202], hoof: [60, 54, 52] },
    pig: { skin: [236, 150, 164], face: [236, 150, 164], wool: [236, 150, 164], woolD: [214, 124, 140], hoof: [120, 70, 76] },
    cow: { skin: [112, 74, 50], face: [112, 74, 50], wool: [112, 74, 50], woolD: [86, 56, 38], hoof: [48, 40, 36] },
  }[kind];
  const patch = (i, j, seed) => { const n = Math.sin(i * 0.9 + seed) + Math.cos(j * 0.8 - seed * 1.7) + Math.sin((i + j) * 0.5 + seed * 3); return n > 0.9; };
  // head
  let f = net(0, 0, 6, 6, 6);
  face(f.front, (i, j) => {
    let c = noisy(pal.face, 10);
    if (kind === 'cow' && i >= 1 && i <= 4 && j >= 3) c = noisy([236, 226, 214], 8);
    if (j === 2 && (i === 1 || i === 4)) c = [250, 250, 250];
    if (j === 2 && (i === 1 || i === 4)) c = [250, 250, 250];
    if (j === 3 && (i === 1 || i === 4)) c = [20, 18, 20];
    if (kind === 'cow' && j === 5 && (i === 2 || i === 3)) c = [214, 150, 150];
    if (kind === 'sheep' && j === 0) c = noisy(pal.wool, 6);
    return [c];
  });
  for (const key of ['right', 'left', 'back', 'top', 'bottom']) face(f[key], (i, j) => [noisy(key === 'top' && kind === 'sheep' ? pal.wool : pal.face, 10)]);
  // snout (4x3x2) at (24,0)
  f = net(24, 0, 4, 3, 2);
  for (const key of ['right', 'front', 'left', 'back', 'top', 'bottom']) {
    face(f[key], (i, j) => {
      let c = noisy(kind === 'pig' ? [248, 182, 192] : sh(pal.face, 0.9), 8);
      if (key === 'front' && kind === 'pig' && j === 1 && (i === 1 || i === 2)) c = [150, 70, 80];
      return [c];
    });
  }
  // ears (2x3x1) at (36,0)
  f = net(36, 0, 2, 3, 1);
  for (const key of ['right', 'front', 'left', 'back', 'top', 'bottom']) face(f[key], () => [noisy(kind === 'sheep' ? sh(pal.face, 1.1) : kind === 'cow' ? pal.woolD : [244, 170, 182], 10)]);
  // body (8x6x12) at (0,12); sheep wool layer (grown) at (0,42)
  f = net(0, 12, 8, 6, 12);
  for (const key of ['right', 'front', 'left', 'back', 'top', 'bottom']) {
    face(f[key], (i, j) => {
      let c = noisy(pal.wool, 10);
      if (kind === 'sheep') c = noisy(pal.skin, 8);
      if (kind === 'cow' && patch(i + (key === 'left' ? 9 : 0), j, key === 'top' ? 2 : 5)) c = noisy([240, 232, 220], 8);
      if (kind === 'pig' && key !== 'bottom') c = noisy(mix(pal.skin, pal.woolD, (i + j) % 5 === 0 ? 0.35 : 0), 8);
      if (key === 'bottom') c = sh(c, 0.8);
      return [c];
    });
  }
  if (kind === 'sheep') {
    f = net(0, 42, 8, 6, 12);
    for (const key of ['right', 'front', 'left', 'back', 'top', 'bottom']) {
      face(f[key], (i, j) => {
        const bump = (Math.sin(i * 1.7) + Math.cos(j * 1.9) + Math.sin((i + j) * 1.1)) > 0.8;
        const c = noisy(bump ? pal.wool : pal.woolD, 8);
        return key === 'bottom' && j > 3 ? null : [c];
      });
    }
  }
  // legs (3x6x3) at (0,32)
  f = net(0, 32, 3, 6, 3);
  for (const key of ['right', 'front', 'left', 'back', 'top', 'bottom']) face(f[key], (i, j) => [noisy(j >= 5 ? pal.hoof : kind === 'sheep' ? pal.face : pal.wool, 10)]);
  void rnd;
  return P.done();
}

export function buildAnimal(kind, skinMat) {
  const group = new T.Group();
  const inner = new T.Group();
  inner.scale.setScalar(kind === 'cow' ? 1.9 : kind === 'sheep' ? 1.75 : 1.55);
  group.add(inner);
  const bodyParts = [texBox(8, 6, 12, 0, 12, { center: [0, 0.56, 0] })];
  if (kind === 'sheep') bodyParts.push(texBox(8, 6, 12, 0, 42, { grow: 1.3, center: [0, 0.56, 0] }));
  if (kind === 'pig') bodyParts.push(texBox(1, 1, 1, 24, 0, { center: [0, 0.63, 0.4] }));
  const body = mesh(mergeGeos(bodyParts), skinMat);
  const headGeos = [texBox(6, 6, 6, 0, 0, { center: [0, 0, -0.17] })];
  if (kind === 'sheep') headGeos.push(texBox(6, 6, 6, 0, 0, { grow: 0.6, center: [0, 0.03, -0.17] }));
  headGeos.push(texBox(4, 3, 2, 24, 0, { center: [0, -0.06, -0.44] }));
  headGeos.push(texBox(2, 3, 1, 36, 0, { center: [-0.2, 0.2, -0.05] }), texBox(2, 3, 1, 36, 0, { center: [0.2, 0.2, -0.05] }));
  const head = mesh(mergeGeos(headGeos), skinMat);
  head.position.set(0, 0.68, -0.4);
  const leg = (x, z) => texBox(3, 6, 3, 0, 32, { center: [x, -0.1875, z] });
  const legsA = mesh(mergeGeos([leg(-0.17, -0.27), leg(0.17, 0.27)]), skinMat);
  const legsB = mesh(mergeGeos([leg(0.17, -0.27), leg(-0.17, 0.27)]), skinMat);
  legsA.position.y = 0.375; legsB.position.y = 0.375;
  inner.add(body, head, legsA, legsB);
  return { group, inner, body, head, legsA, legsB, parts: [body, head, legsA, legsB] };
}
