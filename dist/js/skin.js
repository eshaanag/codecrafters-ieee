// Original hero skin: a 64x64 painted texture + UV box builder (classic 64x64 net layout).
const T = window.THREE;
const PX = 1 / 16;

export function createHeroSkin() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const sh = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const skin = [232, 180, 144], skinD = [206, 148, 116], hair = [52, 34, 24], hairL = [92, 62, 40];
  const jacket = [34, 92, 62], jacketL = [52, 124, 84], lime = [185, 255, 56];
  const pants = [46, 58, 90], pantsL = [66, 82, 120], boot = [58, 38, 28], bootD = [38, 26, 20];
  const strap = [26, 26, 36], lens = [97, 231, 207];
  const img = ctx.createImageData(64, 64);
  const put = (x, y, c, a = 255) => {
    if (x < 0 || y < 0 || x >= 64 || y >= 64) return;
    const o = (y * 64 + x) * 4;
    img.data[o] = Math.max(0, Math.min(255, c[0])); img.data[o + 1] = Math.max(0, Math.min(255, c[1])); img.data[o + 2] = Math.max(0, Math.min(255, c[2])); img.data[o + 3] = a;
  };
  const noisy = (c, v = 10) => { const d = (rnd() - 0.5) * v; return [c[0] + d, c[1] + d, c[2] + d]; };

  // faces of a classic box net at (u,v) with size (w,h,d)
  const net = (u, v, w, h, d) => ({
    right: [u, v + d, d, h], front: [u + d, v + d, w, h], left: [u + d + w, v + d, d, h], back: [u + 2 * d + w, v + d, w, h],
    top: [u + d, v, w, d], bottom: [u + d + w, v, w, d],
  });
  const paintFace = (rect, fn) => {
    const [x, y, w, h] = rect;
    for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) { const r = fn(i, j, w, h); if (r) put(x + i, y + j, r[0], r[1]); }
  };

  // ---------------- head ----------------
  {
    const f = net(0, 0, 8, 8, 8);
    paintFace(f.front, (i, j) => {
      let c = noisy(skin, 8);
      if (j <= 1 || (j === 2 && (i < 2 || i > 5 || (i === 3 && false)))) c = noisy(j === 0 ? hair : hairL, 8); // fringe
      if (j === 2 && (i === 3 || i === 4)) c = noisy(hair, 8);
      if (j === 3 && ((i >= 1 && i <= 2) || (i >= 5 && i <= 6))) c = hair; // brows
      if (j === 4 || j === 5) {
        if (i === 1 || i === 6) c = [250, 250, 250];
        if (i === 2 || i === 5) c = j === 4 ? [46, 92, 96] : [24, 52, 60];
        if (j === 4 && (i === 2 || i === 5)) c = [70, 130, 130];
      }
      if (j === 5 && (i === 3 || i === 4)) c = sh(skin, 0.88);
      if (j === 6 && (i === 3 || i === 4)) c = [186, 92, 88];
      if (j === 6 && (i === 2 || i === 5)) c = sh(skin, 0.94);
      if (j === 7) c = sh(c, 0.94);
      return [c, 255];
    });
    const side = (rect, back) => paintFace(rect, (i, j, w) => {
      let c = noisy(skin, 8);
      const nearBack = back ? i < 4 : i > 3;
      if (j <= 2 || nearBack) c = noisy(j < 4 ? hairL : hair, 10);
      if (!nearBack && j >= 4 && j <= 5 && (back ? i === 4 : i === 3)) c = sh(skin, 0.86); // ear
      void w;
      return [c, 255];
    });
    side(f.right, true); side(f.left, false);
    paintFace(f.back, (i, j) => [noisy(j % 3 === 2 ? hairL : hair, 12), 255]);
    paintFace(f.top, () => [noisy(hairL, 14), 255]);
    paintFace(f.bottom, () => [noisy(skinD, 8), 255]);

    // hat layer: goggles pushed up on the forehead
    const g = net(32, 0, 8, 8, 8);
    paintFace(g.front, (i, j) => {
      if (j === 1 || j === 3) return [strap, 255];
      if (j === 2) {
        if ((i >= 1 && i <= 3) || (i >= 4 && i <= 6)) return [i === 2 || i === 5 ? mix(lens, [255, 255, 255], 0.5) : lens, 255];
        return [strap, 255];
      }
      return null;
    });
    for (const face of [g.right, g.left, g.back]) paintFace(face, (i, j) => (j >= 1 && j <= 3 ? [j === 2 ? mix(strap, [90, 90, 110], 0.25) : strap, 255] : null));
  }

  // ---------------- body ----------------
  {
    const f = net(16, 16, 8, 12, 4);
    paintFace(f.front, (i, j) => {
      let c = noisy(jacket, 10);
      if (j >= 10) c = noisy([84, 58, 38], 8); // belt
      if (j === 10 && (i === 3 || i === 4)) c = [196, 200, 210]; // buckle
      if (j === 11 && (i === 3 || i === 4)) c = [150, 154, 164];
      if (j >= 10 && (i === 1 || i === 6)) c = noisy([62, 42, 28], 6); // pouches
      if (i === 3 && j < 10) c = sh(jacket, 0.7); // zipper seam
      if (i === 4 && j < 10) c = lime;
      if (j === 0) c = sh(jacketL, 1.05); // collar
      if (j >= 3 && j <= 5 && i >= 5 && i <= 7) c = j === 3 || i === 7 || j === 5 ? sh(jacket, 0.65) : noisy(sh(jacket, 0.82), 6); // pocket
      if (j === 3 && i >= 5 && i <= 7) c = lime;
      // glowing circuit trace on the left chest
      if (j === 4 && i >= 0 && i <= 2) c = lime;
      if (i === 2 && j >= 4 && j <= 6) c = lime;
      if (j === 6 && i === 1) c = lime;
      return [c, 255];
    });
    paintFace(f.back, (i, j) => {
      let c = noisy(jacket, 10);
      if (j >= 10) c = noisy([84, 58, 38], 8);
      if (j === 4 || j === 5) c = i % 2 ? lime : noisy(jacketL, 6);
      return [c, 255];
    });
    for (const face of [f.right, f.left]) paintFace(face, (i, j) => [j >= 10 ? noisy([84, 58, 38], 8) : noisy(i === 0 || i === 3 ? sh(jacket, 0.88) : jacket, 10), 255]);
    paintFace(f.top, () => [noisy(jacketL, 8), 255]);
    paintFace(f.bottom, () => [noisy(sh(jacket, 0.6), 6), 255]);
  }

  // ---------------- arms ----------------
  const arm = (u, v) => {
    const f = net(u, v, 4, 12, 4);
    for (const key of ['right', 'front', 'left', 'back']) {
      paintFace(f[key], (i, j) => {
        let c = noisy(i === 0 || i === 3 ? sh(jacket, 0.88) : jacket, 8);
        if (j === 0) c = noisy(jacketL, 6);
        if (j === 8) c = lime; // cuff
        if (j > 8) c = noisy(skin, 8);
        if (key === 'front' && j === 4 && i === 1) c = lime;
        return [c, 255];
      });
    }
    paintFace(f.top, () => [noisy(jacketL, 6), 255]);
    paintFace(f.bottom, () => [noisy(skinD, 6), 255]);
  };
  arm(40, 16); arm(32, 48);

  // ---------------- legs ----------------
  const leg = (u, v) => {
    const f = net(u, v, 4, 12, 4);
    for (const key of ['right', 'front', 'left', 'back']) {
      paintFace(f[key], (i, j) => {
        let c = noisy(i === 0 || i === 3 ? sh(pants, 0.88) : pants, 8);
        if (j >= 4 && j <= 6 && key === 'front') c = noisy(pantsL, 6); // knee patch
        if (j === 0) c = sh(c, 0.82);
        if (j >= 9) c = noisy(j === 9 ? sh(boot, 1.25) : boot, 6);
        if (j === 11) c = lime;
        if (j === 10 && key === 'front') c = bootD;
        return [c, 255];
      });
    }
    paintFace(f.top, () => [noisy(pants, 6), 255]);
    paintFace(f.bottom, () => [noisy(bootD, 6), 255]);
  };
  leg(0, 16); leg(16, 48);

  ctx.putImageData(img, 0, 0);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.magFilter = T.NearestFilter;
  texture.minFilter = T.NearestFilter;
  texture.generateMipmaps = false;
  return texture;
}

// Box with classic-skin UVs. Sizes in pixels (1px = 1/16 block). Front is -z.
const FACE_DEFS = [
  { n: [1, 0, 0], key: 'right', c: [[.5, -.5, .5], [.5, -.5, -.5], [.5, .5, -.5], [.5, .5, .5]] },
  { n: [-1, 0, 0], key: 'left', c: [[-.5, -.5, -.5], [-.5, -.5, .5], [-.5, .5, .5], [-.5, .5, -.5]] },
  { n: [0, 1, 0], key: 'top', flip: true, c: [[-.5, .5, .5], [.5, .5, .5], [.5, .5, -.5], [-.5, .5, -.5]] },
  { n: [0, -1, 0], key: 'bottom', c: [[-.5, -.5, -.5], [.5, -.5, -.5], [.5, -.5, .5], [-.5, -.5, .5]] },
  { n: [0, 0, 1], key: 'back', c: [[-.5, -.5, .5], [.5, -.5, .5], [.5, .5, .5], [-.5, .5, .5]] },
  { n: [0, 0, -1], key: 'front', c: [[.5, -.5, -.5], [-.5, -.5, -.5], [-.5, .5, -.5], [.5, .5, -.5]] },
];

export function texBox(w, h, d, u, v, { grow = 0, center = [0, 0, 0] } = {}) {
  const pos = [], nor = [], uv = [], idx = [];
  const sx = (w + grow * 2) * PX, sy = (h + grow * 2) * PX, sz = (d + grow * 2) * PX;
  const rects = {
    right: [u, v + d, d, h], front: [u + d, v + d, w, h], left: [u + d + w, v + d, d, h], back: [u + 2 * d + w, v + d, w, h],
    top: [u + d, v, w, d], bottom: [u + d + w, v, w, d],
  };
  let vert = 0;
  for (const f of FACE_DEFS) {
    const [rx, ry, rw, rh] = rects[f.key];
    const u0 = rx / 64, u1 = (rx + rw) / 64, vt = 1 - ry / 64, vb = 1 - (ry + rh) / 64;
    const uvs = f.flip ? [[u0, vt], [u1, vt], [u1, vb], [u0, vb]] : [[u0, vb], [u1, vb], [u1, vt], [u0, vt]];
    for (let k = 0; k < 4; k += 1) {
      const c = f.c[k];
      pos.push(center[0] + c[0] * sx, center[1] + c[1] * sy, center[2] + c[2] * sz);
      nor.push(f.n[0], f.n[1], f.n[2]);
      uv.push(uvs[k][0], uvs[k][1]);
    }
    idx.push(vert, vert + 1, vert + 2, vert, vert + 2, vert + 3);
    vert += 4;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export function mergeGeos(list) {
  const pos = [], nor = [], uv = [], idx = [];
  let off = 0;
  for (const g of list) {
    const p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv;
    for (let i = 0; i < p.count; i += 1) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); uv.push(t.getX(i), t.getY(i));
    }
    for (let i = 0; i < g.index.count; i += 1) idx.push(g.index.getX(i) + off);
    off += p.count;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}
