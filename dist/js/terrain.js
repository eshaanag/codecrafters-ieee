// World generation: valley terrain around the winding path, biomes (meadow, cherry grove,
// spruce forest), river + bridge, and the chapter set pieces.
import { CHAPTERS, zOf, pathX, surfaceX, caveX, lerp, smoothstep, clamp, Z_WALL, Z_PIT, Z_CAVE0, CAVE_X, SURFACE_END } from './config.js';
import { VoxelMap } from './voxel.js';

function hash(x, z) {
  let h = (x * 374761393 + z * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v) * 2 - 1;
}
function rngFactory(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const Z_FINAL = -300;
export const Z_RIVER = -63;
const bump = (z, c, r) => 1 - smoothstep(0, r, Math.abs(z - c));
export const cherryWeight = (z) => Math.max(bump(z, zOf(2) + 8, 66), bump(z, zOf(1), 34) * 0.55);
export const spruceWeight = (z) => Math.max(bump(z, zOf(4) + 6, 58), bump(z, zOf(3), 42));

export const PIT = { z0: -216, z1: -210, halfW: 2 };
export const inPit = (x, z) => z <= PIT.z1 && z >= PIT.z0 && Math.abs(x - surfaceX(z)) <= PIT.halfW + 0.5;

export function heightAt(x, z) {
  if (x > 45) return 2; // the cavern floor
  const d = Math.abs(x - surfaceX(z));
  let h = 2 + vnoise(x * 0.09, z * 0.09) * 2.4 + vnoise(x * 0.27, z * 0.27) * 0.8 + smoothstep(7, 27, d) * 13;
  h = 2 + (h - 2) * smoothstep(2.6, 6.5, d);
  let w = 0;
  for (let i = 0; i < CHAPTERS.length; i += 1) {
    const dz = Math.abs(z - zOf(i));
    w = Math.max(w, (1 - smoothstep(12, 22, dz)) * (1 - smoothstep(11, 17, d)));
  }
  h = lerp(h, 2, w);
  if (z <= Z_RIVER + 1.6 && z >= Z_RIVER - 1.6 && d > 2.7) return 1;
  return Math.max(1, Math.round(h));
}
export const groundY = (z) => heightAt(Math.round(pathX(z)), Math.round(z)) - 0.5;

export function buildTerrain(opts = {}) {
  const lite = !!opts.lite;
  const SPAN = lite ? 22 : 27;
  const map = new VoxelMap();
  const rng = rngFactory(24);
  const zStart = 18, zEnd = SURFACE_END;
  const P = (ch, dx, dz) => { const z = zOf(ch) + dz; return { x: Math.round(pathX(z) + dx), z: Math.round(z) }; };
  const reserved = [];
  const reserve = (x0, z0, x1, z1) => reserved.push([Math.min(x0, x1) - 2, Math.min(z0, z1) - 2, Math.max(x0, x1) + 2, Math.max(z0, z1) + 2]);
  const isReserved = (x, z) => reserved.some((r) => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]);
  const plants = [];
  const lights = [];

  // ---- Base terrain ----
  for (let z = zStart; z >= zEnd; z -= 1) {
    const px = surfaceX(z);
    const inRiver = z <= Z_RIVER + 1.6 && z >= Z_RIVER - 1.6;
    for (let x = Math.floor(px - SPAN); x <= Math.ceil(px + SPAN); x += 1) {
      if (inPit(x, z)) continue;
      const h = heightAt(x, z);
      const d = Math.abs(x - px);
      for (let y = 0; y < h; y += 1) {
        let block = 'stone';
        if (y >= h - 3) block = 'dirt';
        if (y === h - 1) {
          block = d < 1.7 ? 'path' : h >= 12 ? (h >= 15 ? 'snow' : 'stone') : 'grass';
          if (block === 'grass' && d > 1.7 && d < 3 && hash(x, z) < 0.35) block = 'path';
        }
        map.set(x, y, z, block);
      }
      if (inRiver) {
        if (d > 2.7) { map.set(x, 0, z, 'sand'); if (map.has(x, 1, z)) map.del(x, 1, z); } else {
          // bridge deck over the river
          map.del(x, 1, z); map.del(x, 0, z); map.set(x, 0, z, 'sand'); map.set(x, 1, z, 'planks');
        }
      }
    }
  }
  // bridge rails
  for (let z = Z_RIVER + 2; z >= Z_RIVER - 2; z -= 1) {
    for (const side of [-2.5, 2.5]) {
      const x = Math.round(surfaceX(z) + side);
      map.set(x, 2, z, 'log');
      if (Math.abs(z - Z_RIVER) >= 2) { map.set(x, 3, z, 'log'); map.set(x, 4, z, 'lamp'); }
    }
  }
  const river = { z: Z_RIVER, x: surfaceX(Z_RIVER) };

  const carve = (cx, cz, r, liquid, rim) => {
    for (let x = cx - r - 2; x <= cx + r + 2; x += 1) {
      for (let z = cz - r - 2; z <= cz + r + 2; z += 1) {
        const dist = Math.hypot(x - cx, z - cz);
        if (dist < r) {
          for (let y = 1; y <= 12; y += 1) map.del(x, y, z);
          map.set(x, 0, z, liquid);
        } else if (dist < r + 1.4 && map.has(x, 1, z)) map.set(x, 1, z, rim);
      }
    }
  };

  const house = (x0, z0, w, d, doorSide) => {
    map.fill(x0, 1, z0, x0 + w - 1, 1, z0 + d - 1, 'planks');
    for (let y = 2; y <= 4; y += 1) {
      for (let i = 0; i < w; i += 1) {
        for (let k = 0; k < d; k += 1) {
          const edge = i === 0 || k === 0 || i === w - 1 || k === d - 1;
          if (!edge) continue;
          const corner = (i === 0 || i === w - 1) && (k === 0 || k === d - 1);
          let block = corner ? 'log' : y === 2 ? 'cobble' : 'planks';
          if (!corner && y === 3 && ((i === Math.floor(w / 2) && (k === 0 || k === d - 1)) || (k === Math.floor(d / 2) && (i === 0 || i === w - 1)))) block = 'glass';
          map.set(x0 + i, y, z0 + k, block);
        }
      }
    }
    const dk = Math.floor(d / 2);
    const dx = doorSide > 0 ? x0 + w - 1 : x0;
    map.del(dx, 2, z0 + dk); map.del(dx, 3, z0 + dk);
    for (let layer = 0; z0 + layer <= z0 + d - 1 - layer; layer += 1) {
      for (let i = -1; i <= w; i += 1) {
        map.set(x0 + i, 5 + layer, z0 + layer, 'roof');
        map.set(x0 + i, 5 + layer, z0 + d - 1 - layer, 'roof');
      }
    }
    map.set(x0 + Math.floor(w / 2), 4, z0 + dk, 'glow');
    reserve(x0, z0, x0 + w, z0 + d);
    return { x0, z0, w, d };
  };

  // ---- Trees ----
  const blob = (cx, cy, cz, rx, ry, rz, leaf, density = 0.93) => {
    for (let dx = -rx; dx <= rx; dx += 1) for (let dy = -ry; dy <= ry; dy += 1) for (let dz = -rz; dz <= rz; dz += 1) {
      const e = (dx * dx) / (rx * rx + 0.3) + (dy * dy) / (ry * ry + 0.3) + (dz * dz) / (rz * rz + 0.3);
      if (e > 1.05 || rng() > density) continue;
      if (!map.has(cx + dx, cy + dy, cz + dz)) map.set(cx + dx, cy + dy, cz + dz, leaf);
    }
  };
  const oak = (x, z, birch) => {
    const h = heightAt(x, z);
    const trunk = 4 + Math.floor(rng() * 3);
    for (let y = 0; y < trunk; y += 1) map.set(x, h + y, z, birch ? 'birchLog' : 'log');
    blob(x, h + trunk, z, 3, 2, 3, 'leaves');
    blob(x, h + trunk + 2, z, 2, 1, 2, 'leaves');
  };
  const cherry = (x, z) => {
    const h = heightAt(x, z);
    const trunk = 4 + Math.floor(rng() * 2);
    for (let y = 0; y < trunk; y += 1) map.set(x, h + y, z, 'cherryLog');
    const tips = [[x, h + trunk, z]];
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]];
    const branches = 2 + Math.floor(rng() * 2);
    for (let b = 0; b < branches; b += 1) {
      const [dx, dz] = dirs[Math.floor(rng() * dirs.length)];
      const len = 2 + Math.floor(rng() * 2);
      for (let s = 1; s <= len; s += 1) map.set(x + dx * s, h + trunk - 1 + s, z + dz * s, 'cherryLog');
      tips.push([x + dx * len, h + trunk - 1 + len, z + dz * len]);
    }
    for (const [tx, ty, tz] of tips) blob(tx, ty + 1, tz, 3, 2, 3, 'cherryLeaves', 0.92);
    blob(x, h + trunk + 2, z, 4, 2, 4, 'cherryLeaves', 0.88);
    // fallen petals on the ground beneath
    for (let i = 0; i < 9; i += 1) {
      const px = x + Math.round((rng() - 0.5) * 8), pz = z + Math.round((rng() - 0.5) * 8);
      if (map.has(px, heightAt(px, pz) - 1, pz) && Math.abs(px - surfaceX(pz)) > 2.4 && !map.has(px, heightAt(px, pz), pz)) plants.push({ x: px, y: heightAt(px, pz) - 0.5, z: pz, tile: 'petals', w: 1, h: 0, flat: true });
    }
  };
  const spruce = (x, z) => {
    const h = heightAt(x, z);
    const trunk = 7 + Math.floor(rng() * 4);
    for (let y = 0; y < trunk; y += 1) map.set(x, h + y, z, 'log');
    const radii = [0, 1, 1, 2, 2, 3, 3, 4, 3];
    for (let i = 0; i < radii.length + 1; i += 1) {
      const y = h + trunk + 1 - i;
      const r = i < radii.length ? radii[i] : 0;
      if (y < h + 2) continue;
      for (let dx = -r; dx <= r; dx += 1) for (let dz = -r; dz <= r; dz += 1) {
        if (Math.abs(dx) + Math.abs(dz) > r + (r > 2 ? 1 : 0)) continue;
        if (!map.has(x + dx, y, z + dz)) map.set(x + dx, y, z + dz, 'spruceLeaves');
      }
    }
  };

  const out = { houses: [], portals: [], pedestals: [], torches: [], lamps: [], signs: [], chests: [], table: null, camp: null, finalPortal: null, gate: null, river };

  // ---- Climbing wall across the valley ----
  const WALL = { z0: Z_WALL - 4, z1: Z_WALL, top: 13 };
  for (let z = WALL.z1; z >= WALL.z0; z -= 1) {
    const px = surfaceX(z);
    for (let x = Math.floor(px - SPAN); x <= Math.ceil(px + SPAN); x += 1) {
      const h = heightAt(x, z);
      for (let y = Math.max(0, h - 1); y <= WALL.top; y += 1) {
        const r = hash(x * 5 + y, z * 3);
        map.set(x, y, z, r > 0.86 ? 'dark' : r > 0.5 ? 'cobble' : 'stone');
      }
      if ((z === WALL.z0 || z === WALL.z1) && (x + z) % 2 === 0 && Math.abs(x - px) > 3.5) map.set(x, WALL.top + 1, z, 'cobble');
    }
  }
  {
    const px = Math.round(surfaceX(Z_WALL));
    const lz = Z_WALL + 1;
    map.set(px - 2, WALL.top + 1, Z_WALL, 'lamp'); map.set(px + 2, WALL.top + 1, Z_WALL, 'lamp');
    for (const side of [-4.5, 4.5]) out.torches.push({ x: px + side, y: 2.5, z: lz + 1 });
    reserve(px - SPAN, WALL.z0, px + SPAN, lz + 2);
    out.wall = { x: px, z: Z_WALL, top: WALL.top + 0.5, face: Z_WALL + 0.5, z0: WALL.z0, z1: WALL.z1 };
  }

  // ---- Pit (under the plank bridge) ----
  {
    const px = Math.round(surfaceX(Z_PIT));
    for (let x = px - 6; x <= px + 6; x += 1) for (let z = PIT.z0 - 3; z <= PIT.z1 + 3; z += 1) {
      for (let y = -8; y <= -1; y += 1) map.set(x, y, z, 'stone');
    }
    for (let z = PIT.z0; z <= PIT.z1; z += 1) for (let x = px - 3; x <= px + 3; x += 1) {
      if (!inPit(x, z)) continue;
      for (let y = -7; y <= -1; y += 1) map.del(x, y, z);
      map.set(x, -8, z, hash(x, z) > 0.6 ? 'cryingObs' : 'obsidian');
    }
    for (const [dx, dz] of [[-3, -1], [3, -1], [-3, 1], [3, 1]]) {
      const x = px + dx, z = dx && dz < 0 ? PIT.z0 + dz : PIT.z1 + dz;
      map.set(x, 2, z, 'log'); map.set(x, 3, z, 'log'); map.set(x, 4, z, 'glow');
    }
    reserve(px - 6, PIT.z0 - 3, px + 6, PIT.z1 + 3);
    out.pit = { x: surfaceX(Z_PIT), z0: PIT.z0, z1: PIT.z1, halfW: PIT.halfW };
  }

  // ---- Cavern (far to the side of the surface strip) ----
  {
    const bumpZ = (z, c, r) => Math.max(0, 1 - Math.abs(z - c) / r);
    const caveW = (z) => 7 + Math.sin(z * 0.07) * 1.4 + 6 * bumpZ(z, -238, 18) + 8 * bumpZ(z, -270, 19) + 3 * bumpZ(z, -312, 12);
    const holeZ = Z_CAVE0 - 2;
    const lavaZ0 = -289, lavaZ1 = -286;
    for (let z = -216; z >= -334; z -= 1) {
      const cx = Math.round(caveX(z)), w = caveW(z);
      const nearHole = Math.abs(z - holeZ) <= 2;
      for (let x = Math.floor(cx - w - 4); x <= Math.ceil(cx + w + 4); x += 1) {
        const d = Math.abs(x - cx);
        const r = hash(x * 7, z * 11);
        const floor = d < 1.8 ? 'path' : r > 0.78 ? 'dark' : r > 0.4 ? 'stone' : 'cobble';
        map.set(x, 0, z, 'stone'); map.set(x, 1, z, floor);
        const dome = 7 + w * 0.35;
        if (d < w) {
          const ceil = 3 + Math.round(Math.sqrt(Math.max(0, 1 - (d / w) ** 2)) * dome);
          if (!(nearHole && d <= 2)) for (let y = ceil; y <= ceil + 2; y += 1) map.set(x, y, z, hash(x, z + y) > 0.8 ? 'dark' : 'stone');
          if (!nearHole && d < w - 1 && rng() < 0.04) { const len = 1 + Math.floor(rng() * 3); for (let k = 1; k <= len; k += 1) map.set(x, ceil - k, z, 'stone'); }
          if (d > w - 2.6 && d < w - 0.4 && rng() < 0.085) {
            const tile = rng() < 0.5 ? 'crystalBlue' : 'crystalPink';
            const h = 1 + Math.floor(rng() * 3);
            for (let k = 0; k < h; k += 1) map.set(x, 2 + k, z, tile);
          }
        } else {
          const top = 8 + Math.round((d - w) * 1.2);
          for (let y = 2; y <= top; y += 1) map.set(x, y, z, hash(x + y, z * 3) > 0.84 ? 'dark' : hash(x * 3, z + y) > 0.5 ? 'stone' : 'cobble');
          if (d < w + 1.2 && rng() < 0.07) { const y = 2 + Math.floor(rng() * 5); map.set(x, y, z, rng() < 0.5 ? 'crystalBlue' : 'crystalPink'); }
        }
        if (z <= lavaZ1 + 0.5 && z >= lavaZ0 - 0.5 && d < w) { map.del(x, 1, z); map.set(x, 0, z, 'lava'); if (d <= 1.5) map.set(x, 1, z, 'planks'); }
      }
      if (z <= lavaZ1 + 1 && z >= lavaZ0 - 1) { for (const side of [-2, 2]) { const bx = cx + side; map.set(bx, 2, z, 'log'); if (z === lavaZ1 + 1 || z === lavaZ0 - 1) map.set(bx, 3, z, 'lamp'); } }
    }
    // the shaft the hero falls through (5x5 opening, walls rise to y=30)
    const hx = Math.round(caveX(holeZ));
    for (let y = 10; y <= 31; y += 1) {
      for (let dx = -3; dx <= 3; dx += 1) for (let dz = -3; dz <= 3; dz += 1) {
        const edge = Math.abs(dx) === 3 || Math.abs(dz) === 3;
        if (edge) map.set(hx + dx, y, holeZ + dz, hash(dx + y, dz) > 0.85 ? 'dark' : 'stone');
        else if (y >= 10) map.del(hx + dx, y, holeZ + dz);
      }
    }
    for (const [dx, dz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) map.set(hx + dx, 31, holeZ + dz, 'lamp');
    out.cave = { x: hx, z: holeZ, top: 31 };
    lights.push({ x: hx, y: 26, z: holeZ, r: 14, power: 1.6 });
  }

  // ---- Chapter 0: spawn gate ----
  {
    const a = P(0, -4, -7), b = P(0, 4, -7);
    for (let y = 2; y <= 8; y += 1) { map.set(a.x, y, a.z, y % 3 === 0 ? 'planks' : 'cobble'); map.set(b.x, y, b.z, y % 3 === 0 ? 'planks' : 'cobble'); }
    for (let x = a.x - 1; x <= b.x + 1; x += 1) { map.set(x, 9, a.z, 'planks'); map.set(x, 10, a.z, x % 2 ? 'lamp' : 'planks'); }
    for (let y = 6; y <= 8; y += 1) { map.set(a.x + 2, y, a.z, 'woolRed'); map.set(b.x - 2, y, a.z, 'woolRed'); }
    map.set(a.x, 9, a.z, 'glow'); map.set(b.x, 9, a.z, 'glow');
    out.gate = { x: (a.x + b.x) / 2, z: a.z, w: b.x - a.x + 1 };
    out.torches.push({ x: a.x + 1, y: 2.5, z: a.z + 1 }, { x: b.x - 1, y: 2.5, z: a.z + 1 });
    reserve(a.x, a.z, b.x, a.z);
  }

  // ---- Chapter 1: village ----
  {
    const a = P(1, -13, +8), b = P(1, 8, -9);
    out.houses.push(house(a.x, a.z, 6, 5, 1), house(b.x, b.z, 6, 5, -1));
    const w = P(1, 7, 8);
    for (let i = -1; i <= 1; i += 1) for (let k = -1; k <= 1; k += 1) if (i || k) map.set(w.x + i, 2, w.z + k, 'cobble');
    map.set(w.x, 1, w.z, 'dirt'); map.set(w.x, 0, w.z, 'dirt');
    for (const [i, k] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { map.set(w.x + i, 3, w.z + k, 'log'); map.set(w.x + i, 4, w.z + k, 'log'); }
    map.fill(w.x - 1, 5, w.z - 1, w.x + 1, 5, w.z + 1, 'roof');
    reserve(w.x - 2, w.z - 2, w.x + 2, w.z + 2);
    const pond = P(1, 15, -2);
    carve(pond.x, pond.z, 3.8, 'dirt', 'sand');
    out.pond = { x: pond.x, z: pond.z, r: 3.8 };
    reserve(pond.x - 5, pond.z - 5, pond.x + 5, pond.z + 5);
    const hay = P(1, -9, -3);
    map.set(hay.x, 2, hay.z, 'hay'); map.set(hay.x + 1, 2, hay.z, 'hay'); map.set(hay.x, 3, hay.z, 'hay');
    for (let dz = 18; dz >= -22; dz -= 10) {
      for (const side of [-5.2, 5.2]) {
        const q = P(1, side, dz);
        map.set(q.x, 2, q.z, 'log'); map.set(q.x, 3, q.z, 'log'); map.set(q.x, 4, q.z, 'log'); map.set(q.x, 5, q.z, 'lamp');
      }
    }
  }

  // ---- Chapter 2: three Nether-style portals ----
  {
    const defs = [[-11, +6], [11, -6], [-11, -16]];
    const caps = ['woolRed', 'woolOrange', 'woolBlue'];
    defs.forEach(([dx, dz], i) => {
      const p = P(2, dx, dz);
      for (let k = 0; k < 4; k += 1) {
        for (let y = 2; y <= 6; y += 1) {
          const inner = k >= 1 && k <= 2 && y >= 3 && y <= 5;
          if (!inner) map.set(p.x, y, p.z + k, hash(p.z + k, y + p.x) > 0.62 ? 'cryingObs' : 'obsidian');
        }
      }
      map.set(p.x, 7, p.z + 1, caps[i]); map.set(p.x, 7, p.z + 2, caps[i]);
      for (const k of [0, 3]) map.set(p.x + (dx > 0 ? -1 : 1), 2, p.z + k, 'cobble');
      out.portals.push({ x: p.x, y: 4, z: p.z + 1.5, i });
      reserve(p.x - 2, p.z, p.x + 2, p.z + 3);
    });
  }

  // ---- Chapter 3: pedestals, torches, lava ----
  {
    [[-5.5, +7], [5.5, 0], [-5.5, -7]].forEach(([dx, dz], i) => {
      const p = P(3, dx, dz);
      map.fill(p.x - 1, 2, p.z - 1, p.x + 1, 2, p.z + 1, 'cobble');
      map.set(p.x, 3, p.z, 'obsidian');
      out.pedestals.push({ x: p.x, y: 3.95, z: p.z, i });
      reserve(p.x - 1, p.z - 1, p.x + 1, p.z + 1);
    });
    for (let dz = 20; dz >= -24; dz -= 8) {
      const side = (dz / 8) % 2 ? 4.8 : -4.8;
      const q = P(3, side, dz);
      out.torches.push({ x: q.x, y: 2.5, z: q.z });
    }
    const lava = P(3, 14, -10);
    carve(lava.x, lava.z, 3.2, 'lava', 'cobble');
    out.lava = { x: lava.x, z: lava.z, r: 3.2 };
    reserve(lava.x - 5, lava.z - 5, lava.x + 5, lava.z + 5);
  }

  // ---- Chapter 4: ruins + chest pads ----
  {
    for (let i = 0; i < 10; i += 1) {
      const side = i % 2 ? 1 : -1;
      const p = P(4, side * (7 + rng() * 6), -22 + rng() * 44);
      const h = 2 + Math.floor(rng() * 3);
      for (let y = 2; y < 2 + h; y += 1) map.set(p.x, y, p.z, rng() < 0.2 ? 'ore' : 'cobble');
      reserve(p.x, p.z, p.x, p.z);
    }
    [[+5.5, +8], [-5.5, -12]].forEach(([dx, dz], i) => {
      const p = P(4, dx, dz);
      map.fill(p.x - 1, 1, p.z - 1, p.x + 1, 1, p.z + 1, 'cobble');
      out.chests.push({ x: p.x, y: 1.5, z: p.z, i, side: dx > 0 ? 1 : -1 });
      reserve(p.x - 2, p.z - 2, p.x + 2, p.z + 2);
    });
    for (const dz of [18, 6, -6, -18]) {
      const q = P(4, dz % 12 ? -4.8 : 4.8, dz);
      out.torches.push({ x: q.x, y: 2.5, z: q.z });
    }
  }

  // ---- Chapter 5: forge ----
  {
    const t = P(5, 6.5, 0);
    map.fill(t.x, 2, t.z, t.x + 1, 2, t.z + 1, 'craft');
    map.fill(t.x, 3, t.z, t.x + 1, 3, t.z + 1, 'craft');
    map.set(t.x + 2, 2, t.z, 'dark');
    for (const [i, k] of [[-1, -1], [3, -1], [-1, 2], [3, 2]]) { map.set(t.x + i, 2, t.z + k, 'log'); map.set(t.x + i, 3, t.z + k, 'log'); map.set(t.x + i, 4, t.z + k, 'lamp'); }
    out.table = { x: t.x + 1, y: 4, z: t.z + 1 };
    reserve(t.x - 2, t.z - 2, t.x + 4, t.z + 3);
    const f = P(5, -8, -8);
    map.fill(f.x, 2, f.z, f.x + 1, 3, f.z + 1, 'cobble'); map.set(f.x, 3, f.z, 'lava');
    reserve(f.x, f.z, f.x + 1, f.z + 1);
  }

  // ---- Chapter 6: camp ----
  {
    const c = P(6, 6, 0);
    for (let i = -1; i <= 1; i += 1) for (let k = -1; k <= 1; k += 1) if (i || k) map.set(c.x + i, 2, c.z + k, 'cobble');
    map.set(c.x, 2, c.z, 'log');
    out.camp = { x: c.x, y: 2.6, z: c.z };
    lights.push({ x: c.x, y: 3, z: c.z, r: 11, power: 1.4 });
    [-8, -4, 0, 4, 8].forEach((dz, i) => {
      const s = P(6, -7.5, dz);
      map.set(s.x, 2, s.z, 'log'); map.set(s.x, 3, s.z, 'log'); map.set(s.x, 4, s.z, 'planks');
      out.signs.push({ x: s.x, y: 4, z: s.z, i });
    });
    reserve(P(6, -9, -9).x, P(6, -9, -9).z, P(6, -6, 9).x, P(6, -6, 9).z);
    const tn = P(6, 12, +8);
    for (let layer = 0; layer < 3; layer += 1) {
      for (let k = layer; k < 5 - layer; k += 1) for (let i = -1; i <= 1; i += 1) {
        if (layer === 2 && i !== 0) continue;
        if (layer === 0 && k === 2 && i === 0) continue;
        map.set(tn.x + i, 2 + layer, tn.z + k, layer % 2 ? 'woolWhite' : 'woolGreen');
      }
    }
    reserve(tn.x - 2, tn.z - 1, tn.x + 2, tn.z + 6);
    for (const dz of [10, -10]) { const q = P(6, 4.8, dz); out.torches.push({ x: q.x, y: 2.5, z: q.z }); }
  }

  // ---- Chapter 7: portal chamber (cavern floor) ----
  {
    const cz = Z_FINAL - 9, cx = Math.round(caveX(cz));
    for (let x = cx - 3; x <= cx + 3; x += 1) for (let y = 2; y <= 10; y += 1) {
      const inner = x > cx - 3 && x < cx + 3 && y > 2 && y < 10;
      if (!inner) map.set(x, y, cz, hash(x * 3 + y, cz) > 0.58 ? 'cryingObs' : 'obsidian');
    }
    out.finalPortal = { x: cx, y: 6, z: cz };
    for (const dx of [-6, 6]) { for (let y = 2; y <= 6; y += 1) map.set(cx + dx, y, cz + 4, 'cobble'); map.set(cx + dx, 7, cz + 4, 'glow'); }
    for (const dz of [14, 8, 2]) { out.torches.push({ x: cx - 3.5, y: 2.5, z: cz + dz }, { x: cx + 3.5, y: 2.5, z: cz + dz }); }
  }

  // ---- Trees by biome ----
  for (let z = zStart; z >= zEnd; z -= 3) {
    const px = surfaceX(z);
    const cw = cherryWeight(z), sw = spruceWeight(z);
    const density = (0.17 + cw * 0.2 + sw * 0.12) * (lite ? 0.7 : 1);
    for (let x = Math.floor(px - 25); x <= Math.ceil(px + 25); x += 3) {
      const tx = x + Math.floor(rng() * 3), tz = z - Math.floor(rng() * 3);
      const d = Math.abs(tx - surfaceX(tz));
      if (d < 6 || isReserved(tx, tz) || rng() > density) continue;
      const h = heightAt(tx, tz);
      if (h >= 11 || !map.has(tx, h - 1, tz) || map.get(tx, h, tz)) continue;
      const r = rng();
      if (r < cw * 0.9) cherry(tx, tz);
      else if (r < cw * 0.9 + sw * 0.85) spruce(tx, tz);
      else oak(tx, tz, rng() < 0.28);
    }
  }

  // ---- Boulders ----
  for (let i = 0; i < 70; i += 1) {
    const z = Math.round(zStart - rng() * (zStart - zEnd));
    const x = Math.round(surfaceX(z) + (rng() < 0.5 ? -1 : 1) * (6 + rng() * 18));
    if (isReserved(x, z)) continue;
    const h = heightAt(x, z);
    if (h >= 11 || !map.has(x, h - 1, z) || map.get(x, h, z)) continue;
    map.set(x, h, z, rng() < 0.6 ? 'cobble' : 'stone');
    if (rng() < 0.6) map.set(x + 1, h, z, 'cobble');
    if (rng() < 0.3) map.set(x, h + 1, z, 'stone');
  }

  // ---- Ground cover: grass tufts, ferns, flowers, petals ----
  const flowerTiles = ['poppy', 'dandelion', 'cornflower', 'allium'];
  for (let z = zStart; z >= zEnd; z -= 1) {
    const px = surfaceX(z);
    const cw = cherryWeight(z), sw = spruceWeight(z);
    for (let x = Math.floor(px - 22); x <= Math.ceil(px + 22); x += 1) {
      const d = Math.abs(x - px);
      if (d < 2.6 || isReserved(x, z)) continue;
      const h = heightAt(x, z);
      if (h >= 11 || map.get(x, h - 1, z) !== 3 && !map.has(x, h - 1, z)) continue;
      const topId = map.get(x, h - 1, z);
      if (topId !== 1) continue; // grass block id
      if (map.has(x, h, z)) continue;
      const r = hash(x * 13 + 5, z * 7 + 11);
      if (lite && hash(x * 3 + 1, z * 5 + 7) > 0.5) continue;
      const fade = 1 - smoothstep(10, 22, d) * (lite ? 1.3 : 1);
      const y = h - 0.5;
      const jx = (hash(x, z * 3) - 0.5) * 0.6, jz = (hash(x * 3, z) - 0.5) * 0.6;
      const cluster = vnoise(x * 0.35, z * 0.35);
      if (r < 0.34 * fade) plants.push({ x: x + jx, y, z: z + jz, tile: sw > 0.5 && r < 0.12 ? 'fern' : r < 0.08 ? 'tallTuft' : 'tuft', w: 1.0, h: r < 0.08 ? 1.35 : sw > 0.5 && r < 0.12 ? 1.0 : 0.85 });
      else if (cluster > 0.38 && r < 0.5 * fade && sw < 0.6) plants.push({ x: x + jx, y, z: z + jz, tile: flowerTiles[Math.floor(hash(x >> 2, z >> 2) * 4)], w: 0.7, h: 0.72 });
      else if (cw > 0.2 && r < 0.62 * cw) plants.push({ x, y, z, tile: 'petals', w: 1, h: 0, flat: true });
    }
  }

  // ---- Light sources not represented as blocks ----
  for (const t of out.torches) lights.push({ x: t.x, y: t.y, z: t.z, r: 8, power: 1.1 });

  return { map, out, P, plants, lights };
}
