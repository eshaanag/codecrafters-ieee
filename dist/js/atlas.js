// Procedural 32px block atlas: tileable multi-octave noise, cutout leaves/plants, original art.
const T = window.THREE;
export const N = 8;
export const S = 32;
export const TILES = [
  'grassTop', 'grassSide', 'dirt', 'stone', 'path', 'sand', 'trunkSide', 'trunkTop',
  'leaves', 'planks', 'cobble', 'obsidian', 'glow', 'craftTop', 'craftSide', 'woolWhite',
  'woolRed', 'woolBlue', 'woolOrange', 'roof', 'glass', 'lava', 'ore', 'hay',
  'dark', 'lamp', 'woolGreen', 'snow', 'cherryLeaves', 'spruceLeaves', 'cherryLogSide', 'cherryLogTop',
  'birchSide', 'birchTop', 'cryingObsidian', 'tuft', 'tallTuft', 'poppy', 'dandelion', 'cornflower',
  'allium', 'petals', 'fern', 'white', 'crystalBlue', 'crystalPink',
];
export const tileIndex = Object.fromEntries(TILES.map((name, i) => [name, i]));

export function createAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = N * S;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  // ---- noise helpers (tileable) ----
  const hash = (x, y, s) => {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 2147483647)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  const wrap = (v, n) => ((v % n) + n) % n;
  const vnoise = (x, y, cell, seed, cellY = cell) => {
    const nx = Math.max(1, Math.round(S / cell)), ny = Math.max(1, Math.round(S / cellY));
    const fx = x / cell, fy = y / cellY;
    const ix = Math.floor(fx), iy = Math.floor(fy);
    const tx = fx - ix, ty = fy - iy;
    const u = tx * tx * (3 - 2 * tx), v = ty * ty * (3 - 2 * ty);
    const a = hash(wrap(ix, nx), wrap(iy, ny), seed), b = hash(wrap(ix + 1, nx), wrap(iy, ny), seed);
    const c = hash(wrap(ix, nx), wrap(iy + 1, ny), seed), d = hash(wrap(ix + 1, nx), wrap(iy + 1, ny), seed);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const fbm = (x, y, seed, base = 16, cellY) => {
    let sum = 0, amp = 0.5, tot = 0;
    for (let o = 0; o < 4; o += 1) {
      const cell = Math.max(2, base / (1 << o));
      sum += vnoise(x, y, cell, seed + o * 17, cellY ? Math.max(2, cellY / (1 << o)) : cell) * amp;
      tot += amp; amp *= 0.5;
    }
    return sum / tot;
  };
  // Voronoi (wrapped): returns [d1, d2, cellId]
  const voronoi = (x, y, cells, seed) => {
    const size = S / cells;
    const cx = Math.floor(x / size), cy = Math.floor(y / size);
    let d1 = 9, d2 = 9, id = 0;
    for (let j = -1; j <= 1; j += 1) {
      for (let i = -1; i <= 1; i += 1) {
        const gx = cx + i, gy = cy + j;
        const wx = wrap(gx, cells), wy = wrap(gy, cells);
        const px = (gx + hash(wx, wy, seed)) * size, py = (gy + hash(wx, wy, seed + 5)) * size;
        const d = Math.hypot(x - px, y - py) / size;
        if (d < d1) { d2 = d1; d1 = d; id = hash(wx, wy, seed + 9); } else if (d < d2) d2 = d;
      }
    }
    return [d1, d2, id];
  };
  const cl = (v) => (v < 0 ? 0 : v > 255 ? 255 : v | 0);
  const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const ramp = (stops, t) => {
    t = Math.min(0.9999, Math.max(0, t)) * (stops.length - 1);
    const i = Math.floor(t);
    return mixc(stops[i], stops[i + 1], t - i);
  };
  const scale = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const rgb = (c, a = 255) => [cl(c[0]), cl(c[1]), cl(c[2]), a];
  const paint = (name, fn) => {
    const i = tileIndex[name];
    const img = ctx.createImageData(S, S);
    for (let y = 0; y < S; y += 1) {
      for (let x = 0; x < S; x += 1) {
        const c = fn(x, y);
        const o = (y * S + x) * 4;
        img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = c.length > 3 ? c[3] : 255;
      }
    }
    ctx.putImageData(img, (i % N) * S, Math.floor(i / N) * S);
  };

  // ---- ground ----
  const grassRamp = [[44, 92, 32], [70, 128, 42], [104, 160, 56], [146, 188, 74]];
  const grassAt = (x, y, seed = 1) => {
    const n = fbm(x, y, seed, 16) * 0.7 + hash(x, y, seed + 3) * 0.3;
    let c = ramp(grassRamp, n);
    if (hash(x, y, seed + 7) < 0.07) c = scale(c, 0.78);
    return c;
  };
  paint('grassTop', (x, y) => rgb(grassAt(x, y)));
  const dirtRamp = [[74, 50, 32], [108, 76, 48], [140, 100, 64], [158, 118, 78]];
  const dirtAt = (x, y, seed = 2) => {
    const n = fbm(x, y, seed, 16) * 0.6 + hash(x, y, seed + 3) * 0.4;
    let c = ramp(dirtRamp, n);
    const pebble = voronoi(x, y, 6, seed + 11);
    if (pebble[0] < 0.18 && pebble[2] > 0.55) c = mixc(c, [150, 140, 128], 0.55);
    return c;
  };
  paint('dirt', (x, y) => rgb(dirtAt(x, y)));
  paint('grassSide', (x, y) => {
    const edge = 6 + Math.floor(fbm(x, 0, 41, 8) * 6) + (hash(x, 3, 9) < 0.35 ? 2 : 0);
    if (y < edge) { const fringe = y > edge - 3 ? 0.82 : 1; return rgb(scale(grassAt(x, y, 5), fringe)); }
    const c = dirtAt(x, y, 2);
    return rgb(y < edge + 2 ? scale(c, 0.78) : c);
  });
  const stoneRamp = [[96, 98, 104], [124, 126, 132], [148, 150, 154], [168, 170, 172]];
  paint('stone', (x, y) => {
    let c = ramp(stoneRamp, fbm(x, y, 21, 16) * 0.75 + hash(x, y, 22) * 0.25);
    const v = voronoi(x, y, 5, 23);
    const crack = v[1] - v[0] < 0.07 ? 0.72 : 1;
    return rgb(scale(c, crack));
  });
  paint('cobble', (x, y) => {
    const [d1, d2, id] = voronoi(x, y, 5, 31);
    const edge = d2 - d1;
    let c = scale(ramp(stoneRamp, 0.25 + id * 0.6), 0.85 + hash(x, y, 33) * 0.2);
    if (id > 0.82) c = mixc(c, [74, 110, 62], 0.35); // moss
    c = scale(c, edge < 0.09 ? 0.52 : 0.9 + Math.min(0.2, edge * 0.5));
    return rgb(c);
  });
  paint('path', (x, y) => {
    const base = ramp([[136, 112, 80], [168, 142, 100], [190, 166, 122]], fbm(x, y, 51, 16) * 0.7 + hash(x, y, 52) * 0.3);
    const [d1, , id] = voronoi(x, y, 7, 53);
    return rgb(d1 < 0.2 ? mixc(base, ramp(stoneRamp, id), 0.5) : base);
  });
  paint('sand', (x, y) => rgb(ramp([[200, 180, 124], [226, 208, 152], [238, 224, 172]], fbm(x, y, 61, 8, 16) * 0.8 + hash(x, y, 62) * 0.2)));
  paint('snow', (x, y) => rgb(ramp([[226, 234, 244], [244, 248, 252], [255, 255, 255]], fbm(x, y, 71, 16) * 0.7 + hash(x, y, 72) * 0.3)));
  paint('hay', (x, y) => rgb(ramp([[170, 130, 36], [214, 176, 62], [236, 204, 96]], fbm(x, y, 81, 32, 4) * 0.7 + hash(x, y, 82) * 0.3)));
  paint('dark', (x, y) => rgb(ramp([[16, 20, 20], [34, 40, 40]], hash(x, y, 91))));
  paint('ore', (x, y) => {
    let c = ramp(stoneRamp, fbm(x, y, 21, 16) * 0.75 + hash(x, y, 22) * 0.25);
    const [d1, , id] = voronoi(x, y, 4, 95);
    if (d1 < 0.2 && id > 0.35) c = mixc([48, 220, 200], [190, 255, 245], hash(x, y, 96));
    return rgb(c);
  });

  // ---- wood ----
  const bark = [[58, 40, 24], [88, 62, 36], [116, 84, 50], [136, 100, 60]];
  paint('trunkSide', (x, y) => {
    let n = fbm(x, y, 101, 4, 32) * 0.8 + hash(x, y, 102) * 0.2;
    n = n * (0.8 + 0.2 * Math.abs(Math.sin(x * 1.6 + fbm(x, y, 103, 8, 32) * 5)));
    return rgb(ramp(bark, n));
  });
  const ringTop = (palette, seed) => (x, y) => {
    const d = Math.hypot(x - 15.5, y - 15.5) + fbm(x, y, seed, 8) * 2.4;
    if (Math.max(Math.abs(x - 15.5), Math.abs(y - 15.5)) > 14) return rgb(ramp(bark, fbm(x, y, seed + 1, 8)));
    return rgb(ramp(palette, 0.5 + 0.5 * Math.sin(d * 1.2)));
  };
  paint('trunkTop', ringTop([[132, 98, 58], [176, 138, 84], [196, 160, 100]], 111));
  paint('planks', (x, y) => {
    const row = Math.floor(y / 8);
    const off = (row % 2) * 16 + hash(row, 1, 121) * 8;
    let c = ramp([[150, 108, 62], [182, 138, 82], [204, 160, 100]], fbm(wrap(x + off, S), y, 122 + row, 4, 32) * 0.7 + hash(x, y, 123) * 0.3);
    if (y % 8 === 7) c = scale(c, 0.55); else if (y % 8 === 0) c = scale(c, 1.08);
    if (wrap(x + off, S) === 0) c = scale(c, 0.6);
    if (wrap(x + off, S) === 2 && (y % 8 === 2 || y % 8 === 5)) c = scale(c, 0.55);
    return rgb(c);
  });
  paint('craftTop', (x, y) => {
    let c = ramp([[150, 108, 62], [182, 138, 82], [204, 160, 100]], fbm(x, y, 131, 8) * 0.8 + hash(x, y, 132) * 0.2);
    if (x % 10 < 1 || y % 10 < 1) c = scale(c, 0.5);
    return rgb(c);
  });
  paint('craftSide', (x, y) => {
    let c = ramp([[140, 98, 56], [176, 132, 78], [198, 154, 94]], fbm(x, y, 141, 4, 32) * 0.8 + hash(x, y, 142) * 0.2);
    if (y < 5) c = scale(c, 0.6);
    const saw = x > 6 && x < 14 && y > 10 && y < 24 && (x + y) % 5 < 3;
    const axe = x > 18 && x < 26 && y > 8 && y < 22;
    if (saw) c = [120, 128, 136];
    if (axe && (x < 21 || y < 12)) c = x < 21 ? [110, 80, 46] : [150, 156, 164];
    return rgb(c);
  });
  paint('cherryLogSide', (x, y) => {
    const n = fbm(x, y, 151, 4, 32) * 0.8 + hash(x, y, 152) * 0.2;
    let c = ramp([[70, 44, 52], [104, 68, 74], [138, 96, 98], [160, 118, 116]], n * (0.8 + 0.2 * Math.abs(Math.sin(x * 1.5))));
    if (hash(Math.floor(x / 3), y, 153) > 0.93) c = mixc(c, [214, 176, 170], 0.7);
    return rgb(c);
  });
  paint('cherryLogTop', ringTop([[182, 124, 124], [216, 160, 156], [232, 184, 176]], 161));
  paint('birchSide', (x, y) => {
    let c = ramp([[200, 198, 186], [226, 224, 214], [240, 238, 230]], fbm(x, y, 171, 8, 16) * 0.8 + hash(x, y, 172) * 0.2);
    const mark = hash(Math.floor(x / 6), Math.floor(y / 5), 173);
    if (mark > 0.78 && y % 5 < 2) c = [40, 38, 34];
    return rgb(c);
  });
  paint('birchTop', ringTop([[168, 142, 96], [200, 176, 124], [216, 194, 142]], 181));

  // ---- foliage (cutout) ----
  const leafTile = (stops, seed, hole, hi) => (x, y) => {
    const n = fbm(x, y, seed, 8) * 0.6 + hash(x, y, seed + 1) * 0.4;
    const [d1, , id] = voronoi(x, y, 7, seed + 2);
    if (n < hole || (d1 > 0.6 && id > 0.5)) return [0, 0, 0, 0];
    let c = ramp(stops, hash(x, y, seed + 3) * 0.55 + fbm(x, y, seed + 4, 16) * 0.55);
    if (hash(x, y, seed + 5) < hi) c = scale(c, 1.25);
    return rgb(c);
  };
  paint('leaves', leafTile([[28, 78, 28], [46, 110, 36], [74, 146, 48], [112, 176, 62]], 201, 0.3, 0.1));
  paint('cherryLeaves', leafTile([[206, 112, 152], [232, 144, 182], [248, 178, 208], [255, 214, 228]], 211, 0.3, 0.16));
  paint('spruceLeaves', leafTile([[16, 54, 40], [26, 82, 56], [42, 112, 72], [66, 140, 88]], 221, 0.26, 0.08));

  // ---- decorative / building ----
  const wool = (base, seed) => (x, y) => rgb(scale(base, 0.86 + fbm(x, y, seed, 4) * 0.3 + ((x + y) % 2 ? 0.04 : -0.02)));
  paint('woolWhite', wool([236, 236, 230], 231));
  paint('woolRed', wool([176, 48, 46], 232));
  paint('woolBlue', wool([62, 76, 176], 233));
  paint('woolOrange', wool([224, 116, 40], 234));
  paint('woolGreen', wool([60, 142, 68], 235));
  paint('roof', (x, y) => {
    const row = Math.floor(y / 8);
    const off = (row % 2) * 8;
    const lx = wrap(x + off, 16);
    const round = Math.abs(lx - 8) / 8;
    let c = ramp([[130, 44, 38], [168, 62, 50], [196, 84, 62]], fbm(x, y, 241, 8) * 0.8 + hash(x, y, 242) * 0.2);
    const ly = y % 8;
    if (ly > 5 + (1 - round) * 1.5) c = scale(c, 0.55);
    if (ly < 1) c = scale(c, 1.15);
    return rgb(c);
  });
  paint('glass', (x, y) => {
    const border = x < 3 || y < 3 || x > 28 || y > 28 || x === 15 || x === 16 || y === 15 || y === 16;
    if (border) return rgb(ramp([[88, 60, 34], [126, 92, 52]], fbm(x, y, 251, 4, 32)));
    const hl = (x + y) % 11 < 2 && x < 14 && y < 14;
    return hl ? [220, 244, 255, 255] : [150, 205, 235, 0];
  });
  paint('lava', (x, y) => {
    const n = fbm(x, y, 261, 8) + fbm(x + 9, y + 3, 262, 4) * 0.5;
    return rgb(ramp([[120, 22, 6], [214, 64, 12], [255, 132, 24], [255, 214, 90]], n * 0.9));
  });
  paint('glow', (x, y) => {
    const [d1, d2] = voronoi(x, y, 4, 271);
    const edge = d2 - d1 < 0.1;
    return rgb(edge ? [176, 120, 40] : ramp([[255, 214, 110], [255, 236, 160], [255, 250, 214]], 1 - d1));
  });
  paint('lamp', (x, y) => {
    const border = x < 3 || y < 3 || x > 28 || y > 28;
    return border ? rgb([90, 120, 100]) : rgb(ramp([[170, 255, 214], [214, 255, 236], [244, 255, 250]], fbm(x, y, 281, 8)));
  });
  paint('obsidian', (x, y) => {
    let c = ramp([[14, 8, 26], [26, 14, 44], [44, 24, 74]], fbm(x, y, 291, 8) * 0.8 + hash(x, y, 292) * 0.2);
    const streak = Math.abs(((x * 0.8 + y * 0.6 + fbm(x, y, 293, 16) * 8) % 13) - 6.5) < 0.9;
    if (streak) c = mixc(c, [92, 56, 150], 0.5);
    return rgb(c);
  });
  paint('cryingObsidian', (x, y) => {
    let c = ramp([[14, 8, 26], [26, 14, 44], [44, 24, 74]], fbm(x, y, 291, 8) * 0.8 + hash(x, y, 292) * 0.2);
    const v = voronoi(x, y, 4, 301);
    if (v[1] - v[0] < 0.2) c = mixc([120, 40, 220], [214, 140, 255], hash(x, y, 302));
    return rgb(c);
  });
  paint('white', () => [255, 255, 255, 255]);
  const crystal = (seed, a, b, c) => (x, y) => {
    const [d1, d2, id] = voronoi(x, y, 4, seed);
    const edge = d2 - d1 < 0.12;
    const k = 0.35 + id * 0.65;
    return rgb(edge ? mixc(a, [8, 8, 24], 0.55) : mixc(mixc(a, b, k), c, Math.max(0, 0.5 - d1) * 1.6));
  };
  paint('crystalBlue', crystal(401, [34, 120, 255], [110, 210, 255], [225, 250, 255]));
  paint('crystalPink', crystal(411, [214, 40, 168], [255, 110, 214], [255, 224, 246]));

  // ---- plants (cutout) ----
  const blades = (seed, count, minH, maxH, tall) => {
    const mask = new Uint8Array(S * S * 4);
    for (let b = 0; b < count; b += 1) {
      const bx = 2 + hash(b, 1, seed) * (S - 4);
      const h = minH + hash(b, 2, seed) * (maxH - minH);
      const lean = (hash(b, 3, seed) - 0.5) * (tall ? 7 : 9);
      const w = 1 + (hash(b, 4, seed) > 0.6 ? 1 : 0);
      for (let k = 0; k < h; k += 1) {
        const t = k / h;
        const px = Math.round(bx + lean * t * t);
        const py = S - 1 - k;
        for (let dx = 0; dx < Math.max(1, Math.round(w * (1 - t * 0.7))); dx += 1) {
          const x = px + dx;
          if (x < 0 || x >= S || py < 0) continue;
          const o = (py * S + x) * 4;
          const c = mixc([34, 82, 30], [136, 190, 70], t * 0.9 + hash(b, k, seed + 5) * 0.2);
          mask[o] = c[0]; mask[o + 1] = c[1]; mask[o + 2] = c[2]; mask[o + 3] = 255;
        }
      }
    }
    return mask;
  };
  const maskPaint = (name, mask) => paint(name, (x, y) => { const o = (y * S + x) * 4; return [mask[o], mask[o + 1], mask[o + 2], mask[o + 3]]; });
  maskPaint('tuft', blades(311, 9, 10, 20, false));
  maskPaint('tallTuft', blades(321, 11, 18, 30, true));
  maskPaint('fern', blades(331, 7, 12, 24, false));
  const flower = (name, petal, center, seed, taller) => {
    const mask = blades(seed, 3, 6, 10, false);
    const cx = 16, cy = taller ? 8 : 12;
    for (let k = cy; k < S; k += 1) { const o = (k * S + cx) * 4; mask[o] = 40; mask[o + 1] = 110; mask[o + 2] = 40; mask[o + 3] = 255; mask[o + 4] = 56; mask[o + 5] = 130; mask[o + 6] = 52; mask[o + 7] = 255; }
    for (let y = cy - 5; y <= cy + 5; y += 1) {
      for (let x = cx - 5; x <= cx + 5; x += 1) {
        const d = Math.hypot(x - cx, y - cy);
        if (d > 5.2) continue;
        const o = (y * S + x) * 4;
        const c = d < 2 ? center : mixc(petal, scale(petal, 1.25), hash(x, y, seed));
        mask[o] = c[0]; mask[o + 1] = c[1]; mask[o + 2] = c[2]; mask[o + 3] = 255;
      }
    }
    maskPaint(name, mask);
  };
  flower('poppy', [214, 36, 40], [30, 20, 20], 341, false);
  flower('dandelion', [250, 214, 40], [240, 170, 20], 351, false);
  flower('cornflower', [76, 108, 230], [220, 230, 255], 361, false);
  flower('allium', [176, 96, 220], [230, 190, 250], 371, true);
  paint('petals', (x, y) => {
    const [d1, , id] = voronoi(x, y, 8, 381);
    const on = d1 < 0.2 && id > 0.3;
    return on ? rgb(mixc([240, 150, 186], [255, 214, 228], hash(x, y, 382))) : [0, 0, 0, 0];
  });

  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.magFilter = T.NearestFilter;
  texture.minFilter = T.NearestMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  return { texture, canvas };
}

// Isometric block icon (hotbar) drawn from atlas tiles.
export function blockIcon(atlasCanvas, top, left, right, size = 48) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const src = (name) => { const i = tileIndex[name]; return [(i % N) * S, Math.floor(i / N) * S]; };
  const W = size, k = W / S;
  const face = (name, m, shade) => {
    const [sx, sy] = src(name);
    g.save();
    g.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
    g.drawImage(atlasCanvas, sx, sy, S, S, 0, 0, S, S);
    if (shade) { g.fillStyle = `rgba(0,0,0,${shade})`; g.fillRect(0, 0, S, S); }
    g.restore();
  };
  face(top, [W / 2 / S, W / 4 / S, -W / 2 / S, W / 4 / S, W / 2, 0], 0);
  face(left, [W / 2 / S, W / 4 / S, 0, W / 2 / S, 0, W / 4], 0.22);
  face(right, [W / 2 / S, -W / 4 / S, 0, W / 2 / S, W / 2, W / 2], 0.42);
  void k;
  return c.toDataURL();
}
