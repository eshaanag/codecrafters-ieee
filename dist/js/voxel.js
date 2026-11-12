// Voxel storage + mesher: hidden-face culling, per-vertex AO, baked soft sun visibility (two
// reference suns, blended at runtime), baked block-light, wind flags, crossed-quad plants.
import { N, tileIndex } from './atlas.js';
const T = window.THREE;

// Face order: +x, -x, +y, -y, +z, -z
const FACES = [
  { n: [1, 0, 0], c: [[.5, -.5, .5], [.5, -.5, -.5], [.5, .5, -.5], [.5, .5, .5]] },
  { n: [-1, 0, 0], c: [[-.5, -.5, -.5], [-.5, -.5, .5], [-.5, .5, .5], [-.5, .5, -.5]] },
  { n: [0, 1, 0], c: [[-.5, .5, .5], [.5, .5, .5], [.5, .5, -.5], [-.5, .5, -.5]] },
  { n: [0, -1, 0], c: [[-.5, -.5, -.5], [.5, -.5, -.5], [.5, -.5, .5], [-.5, -.5, .5]] },
  { n: [0, 0, 1], c: [[-.5, -.5, .5], [.5, -.5, .5], [.5, .5, .5], [-.5, .5, .5]] },
  { n: [0, 0, -1], c: [[.5, -.5, -.5], [-.5, -.5, -.5], [-.5, .5, -.5], [.5, .5, -.5]] },
];
const UVC = [[0, 0], [1, 0], [1, 1], [0, 1]];

// Reference suns used for baked shadow visibility (left / right of the path).
const SUN_A = new T.Vector3(-0.72, 0.55, -0.42).normalize();
const SUN_B = new T.Vector3(0.72, 0.55, -0.42).normalize();

export const BLOCKS = {};
const def = (name, side, top = side, bottom = side, extra = {}) => {
  BLOCKS[name] = { id: Object.keys(BLOCKS).length + 1, faces: [side, side, top, bottom, side, side], ...extra };
};
def('grass', 'grassSide', 'grassTop', 'dirt');
def('dirt', 'dirt');
def('stone', 'stone');
def('path', 'path');
def('sand', 'sand');
def('log', 'trunkSide', 'trunkTop', 'trunkTop');
def('leaves', 'leaves', 'leaves', 'leaves', { clear: true, wind: 1, foliage: true });
def('planks', 'planks');
def('cobble', 'cobble');
def('obsidian', 'obsidian');
def('cryingObs', 'cryingObsidian', 'cryingObsidian', 'cryingObsidian', { glow: 0.55, light: 5, power: 0.9 });
def('glow', 'glow', 'glow', 'glow', { glow: 1, light: 8, power: 1.2 });
def('craft', 'craftSide', 'craftTop', 'planks');
def('woolWhite', 'woolWhite');
def('woolRed', 'woolRed');
def('woolBlue', 'woolBlue');
def('woolOrange', 'woolOrange');
def('woolGreen', 'woolGreen');
def('roof', 'roof');
def('glass', 'glass', 'glass', 'glass', { clear: true, noShadow: true });
def('lava', 'lava', 'lava', 'lava', { glow: 1, light: 9, power: 1.3 });
def('ore', 'ore');
def('hay', 'hay');
def('dark', 'dark');
def('lamp', 'lamp', 'lamp', 'lamp', { glow: 0.9, light: 7, power: 1 });
def('snow', 'snow');
def('cherryLog', 'cherryLogSide', 'cherryLogTop', 'cherryLogTop');
def('cherryLeaves', 'cherryLeaves', 'cherryLeaves', 'cherryLeaves', { clear: true, wind: 1, foliage: true });
def('spruceLeaves', 'spruceLeaves', 'spruceLeaves', 'spruceLeaves', { clear: true, wind: 0.7, foliage: true });
def('birchLog', 'birchSide', 'birchTop', 'birchTop');
def('crystalBlue', 'crystalBlue', 'crystalBlue', 'crystalBlue', { glow: 1, light: 6, power: 0.9 });
def('crystalPink', 'crystalPink', 'crystalPink', 'crystalPink', { glow: 1, light: 6, power: 0.9 });
const BY_ID = [null, ...Object.values(BLOCKS)];

export class VoxelMap {
  constructor() { this.m = new Map(); }
  static key(x, y, z) { return ((x + 160) * 1024 + (z + 640)) * 64 + (y + 8); }
  set(x, y, z, name) { this.m.set(VoxelMap.key(x, y, z), BLOCKS[name].id); }
  del(x, y, z) { this.m.delete(VoxelMap.key(x, y, z)); }
  get(x, y, z) { return this.m.get(VoxelMap.key(x, y, z)) || 0; }
  has(x, y, z) { return this.m.has(VoxelMap.key(x, y, z)); }
  solid(x, y, z) { const id = this.m.get(VoxelMap.key(x, y, z)); return id !== undefined && !BY_ID[id].clear; }
  fill(x0, y0, z0, x1, y1, z1, name) {
    for (let x = x0; x <= x1; x += 1) for (let y = y0; y <= y1; y += 1) for (let z = z0; z <= z1; z += 1) this.set(x, y, z, name);
  }
}

function hash3(x, y, z) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

// Transmittance toward a reference sun: solids block, foliage attenuates (soft canopy shadows).
function sunVisibility(map, x, y, z, dir) {
  let vis = 1;
  for (let s = 1; s <= 10; s += 1) {
    const d = s * 0.8;
    const id = map.get(Math.round(x + dir.x * d), Math.round(y + dir.y * d), Math.round(z + dir.z * d));
    if (!id) continue;
    const b = BY_ID[id];
    if (b.noShadow) continue;
    if (b.foliage) vis *= 0.62; else return 0;
    if (vis < 0.1) return 0;
  }
  return vis;
}

function lightGrid(lights) {
  const grid = new Map();
  for (const l of lights) {
    const cz = Math.floor(l.z / 12);
    for (let k = cz - 1; k <= cz + 1; k += 1) {
      let a = grid.get(k); if (!a) { a = []; grid.set(k, a); }
      a.push(l);
    }
  }
  return grid;
}
function blockLight(grid, x, y, z) {
  const a = grid.get(Math.floor(z / 12));
  if (!a) return 0;
  let sum = 0;
  for (const l of a) {
    const dx = x - l.x, dy = y - l.y, dz = z - l.z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d < l.r) { const t = 1 - d / l.r; sum += t * t * (l.power || 1); }
  }
  return Math.min(1, sum);
}

const u8 = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));

// Returns chunk descriptors; call .build() on each (lets the caller spread work over frames).
export function planChunks(map, plants, extraLights, chunkLen = 40, opts = {}) {
  const lights = [...extraLights];
  const buckets = new Map();
  for (const [key, id] of map.m) {
    const y = (key % 64) - 8;
    const t = Math.floor(key / 64);
    const z = (t % 1024) - 640;
    const x = Math.floor(t / 1024) - 160;
    const b = BY_ID[id];
    if (b.light) lights.push({ x, y, z, r: b.light, power: b.power || 1 });
    const c = Math.floor((-z + 64) / chunkLen);
    let bucket = buckets.get(c);
    if (!bucket) { bucket = { blocks: [], plants: [] }; buckets.set(c, bucket); }
    bucket.blocks.push(x, y, z, id);
  }
  for (const p of plants) {
    const c = Math.floor((-p.z + 64) / chunkLen);
    let bucket = buckets.get(c);
    if (!bucket) { bucket = { blocks: [], plants: [] }; buckets.set(c, bucket); }
    bucket.plants.push(p);
  }
  const grid = lightGrid(lights);
  const eps = 0.5 / (N * 32);
  const chunks = [];
  for (const [index, bucket] of [...buckets].sort((a, b) => a[0] - b[0])) {
    chunks.push({ index, build: () => buildChunk(map, bucket, grid, eps, !!opts.lite) });
  }
  return chunks;
}

function buildChunk(map, bucket, grid, eps, lite) {
  const list = bucket.blocks;
  const pos = [], shade = [], misc = [], uv = [], idx = [];
  let vert = 0;
  for (let i = 0; i < list.length; i += 4) {
    const x = list[i], y = list[i + 1], z = list[i + 2];
    const id = list[i + 3];
    const block = BY_ID[id];
    const jitter = 0.95 + hash3(x, y, z) * 0.08;
    for (let f = 0; f < 6; f += 1) {
      const face = FACES[f];
      const nx = x + face.n[0], ny = y + face.n[1], nz = z + face.n[2];
      if (f === 3 && y <= 0) continue;
      const nb = map.get(nx, ny, nz);
      if (nb) {
        if (!BY_ID[nb].clear) continue;
        if (nb === id) continue;
      }
      const tile = tileIndex[block.faces[f]];
      const u0 = (tile % N) / N, v0 = 1 - (Math.floor(tile / N) + 1) / N, span = 1 / N - eps * 2;
      const ox = x + face.n[0] * 0.6, oy = y + face.n[1] * 0.6, oz = z + face.n[2] * 0.6;
      const visA = block.noShadow ? 1 : sunVisibility(map, ox, oy, oz, SUN_A);
      const visB = block.noShadow ? 1 : lite ? visA : sunVisibility(map, ox, oy, oz, SUN_B);
      const bl = blockLight(grid, x + face.n[0] * 0.5, y + face.n[1] * 0.5, z + face.n[2] * 0.5);
      const axes = [0, 1, 2].filter((k) => face.n[k] === 0);
      const ao = [0, 0, 0, 0];
      for (let v = 0; v < 4; v += 1) {
        const c = face.c[v];
        const d1 = c[axes[0]] > 0 ? 1 : -1, d2 = c[axes[1]] > 0 ? 1 : -1;
        const e1 = [0, 0, 0], e2 = [0, 0, 0];
        e1[axes[0]] = d1; e2[axes[1]] = d2;
        const s1 = map.solid(nx + e1[0], ny + e1[1], nz + e1[2]) ? 1 : 0;
        const s2 = map.solid(nx + e2[0], ny + e2[1], nz + e2[2]) ? 1 : 0;
        const cr = map.solid(nx + e1[0] + e2[0], ny + e1[1] + e2[1], nz + e1[2] + e2[2]) ? 1 : 0;
        ao[v] = s1 && s2 ? 0 : 3 - (s1 + s2 + cr);
        pos.push(x + c[0], y + c[1], z + c[2]);
        const a = block.foliage ? 0.55 + 0.45 * (ao[v] / 3) : ao[v] / 3;
        shade.push(u8(a * jitter), u8(visA), u8(visB), u8(bl));
        misc.push(u8(block.wind || 0), f * 40, u8(block.glow || 0), 0);
        uv.push(u0 + eps + UVC[v][0] * span, v0 + eps + UVC[v][1] * span);
      }
      if (ao[0] + ao[2] < ao[1] + ao[3]) idx.push(vert + 1, vert + 2, vert + 3, vert + 1, vert + 3, vert);
      else idx.push(vert, vert + 1, vert + 2, vert, vert + 2, vert + 3);
      vert += 4;
    }
  }
  const out = { world: null, plants: null };
  if (vert) out.world = toMesh(pos, shade, misc, uv, idx, vert);

  // plants: crossed quads (or flat ground cover)
  const pp = [], ps = [], pm = [], pu = [], pi = [];
  let pv = 0;
  for (const p of bucket.plants) {
    const tile = tileIndex[p.tile];
    const u0 = (tile % N) / N, v0 = 1 - (Math.floor(tile / N) + 1) / N, span = 1 / N - eps * 2;
    const visA = sunVisibility(map, p.x, p.y + 0.4, p.z, SUN_A), visB = lite ? visA : sunVisibility(map, p.x, p.y + 0.4, p.z, SUN_B);
    const bl = blockLight(grid, p.x, p.y + 0.5, p.z);
    const quads = p.flat ? [[0, 1]] : [[hash3(p.x * 7, p.y, p.z * 3) * 3.14, 1], [hash3(p.x * 7, p.y, p.z * 3) * 3.14 + 1.5708, 1]];
    for (const [ang] of quads) {
      const w = p.w * 0.5;
      let corners;
      if (p.flat) {
        corners = [[-w, 0.03, w], [w, 0.03, w], [w, 0.03, -w], [-w, 0.03, -w]];
      } else {
        const cx = Math.cos(ang) * w, cz = Math.sin(ang) * w;
        corners = [[-cx, 0, -cz], [cx, 0, cz], [cx, p.h, cz], [-cx, p.h, -cz]];
      }
      for (let v = 0; v < 4; v += 1) {
        const c = corners[v];
        pp.push(p.x + c[0], p.y + c[1], p.z + c[2]);
        ps.push(u8(0.85 + 0.15 * hash3(p.x, p.z, v)), u8(visA), u8(visB), u8(bl));
        pm.push(p.flat ? 0 : (c[1] > 0.05 ? u8(p.wind ?? 1) : 0), 0, 0, 0);
        pu.push(u0 + eps + UVC[v][0] * span, v0 + eps + UVC[v][1] * span);
      }
      pi.push(pv, pv + 1, pv + 2, pv, pv + 2, pv + 3);
      pv += 4;
    }
  }
  if (pv) out.plants = toMesh(pp, ps, pm, pu, pi, pv);
  return out;
}

function toMesh(pos, shade, misc, uv, idx, vert) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('aShade', new T.BufferAttribute(new Uint8Array(shade), 4, true));
  g.setAttribute('aMisc', new T.BufferAttribute(new Uint8Array(misc), 4, true));
  g.setAttribute('uv', new T.BufferAttribute(new Uint16Array(uv.map((v) => Math.round(v * 65535))), 2, true));
  g.setIndex(vert > 65000 ? new T.Uint32BufferAttribute(idx, 1) : new T.Uint16BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  g.boundingSphere.radius += 1;
  return g;
}

// ---- Box rigs (actors) -------------------------------------------------------
export function boxesGeometry(boxes) {
  const pos = [], col = [], glow = [], nor = [], idx = [];
  const color = new T.Color();
  let vert = 0;
  for (const b of boxes) {
    color.set(b.c);
    const [w, h, d] = b.s, [px, py, pz] = b.p;
    for (let f = 0; f < 6; f += 1) {
      const face = FACES[f];
      for (let v = 0; v < 4; v += 1) {
        const c = face.c[v];
        pos.push(px + c[0] * w, py + c[1] * h, pz + c[2] * d);
        col.push(color.r, color.g, color.b);
        glow.push(b.g || 0);
        nor.push(face.n[0], face.n[1], face.n[2]);
      }
      idx.push(vert, vert + 1, vert + 2, vert, vert + 2, vert + 3);
      vert += 4;
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.setAttribute('aGlow', new T.Float32BufferAttribute(glow, 1));
  g.setIndex(vert > 65000 ? new T.Uint32BufferAttribute(idx, 1) : new T.Uint16BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}
