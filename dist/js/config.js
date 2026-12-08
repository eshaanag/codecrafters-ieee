// Shared constants and pure helpers (no THREE dependency).
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const ease = (t) => t * t * (3 - 2 * t);

// World landmarks
export const Z_WALL = -149;      // front face of the climbing wall
export const Z_PIT = -213;       // centre of the pit under the plank bridge
export const Z_CAVE0 = -222;     // cave landing
export const CAVE_X = 70;        // the cavern lives far to the side of the surface strip
export const SURFACE_END = -238;

// Centres of the set pieces (also used to place props)
const ZS = [0, -36, -81, -126, -180, -231, -267, -300];
export const zOf = (i) => ZS[i];

// Sections: `from/to` = scroll range where the panel is visible, `at` = where the hotbar jumps.
export const CHAPTERS = [
  { id: 'spawn', name: 'Home', from: 0.0, to: 0.095, at: 0.03 },
  { id: 'village', name: 'About', from: 0.1, to: 0.215, at: 0.14 },
  { id: 'biomes', name: 'Tracks', from: 0.225, to: 0.335, at: 0.245 },
  { id: 'night', name: 'Experience', from: 0.345, to: 0.44, at: 0.355 },
  { id: 'raid', name: 'Schedule', from: 0.46, to: 0.655, at: 0.5 },
  { id: 'forge', name: 'Ideas', from: 0.775, to: 0.845, at: 0.79 },
  { id: 'camp', name: 'Venue', from: 0.85, to: 0.935, at: 0.865 },
  { id: 'portal', name: 'Register', from: 0.972, to: 1.001, at: 1.0 },
];
// nearest section (used for prop visibility, hotbar highlight)
export function chapterAt(p) {
  let best = 0, bd = 9;
  CHAPTERS.forEach((c, i) => { const d = Math.abs(p - (c.from + c.to) / 2); if (d < bd) { bd = d; best = i; } });
  return best;
}
// section whose panel is visible (or -1 during pure action)
export function panelAt(p) {
  for (let i = 0; i < CHAPTERS.length; i += 1) if (p >= CHAPTERS[i].from && p <= CHAPTERS[i].to) return i;
  return -1;
}

// The winding surface path and the cave path
export const surfaceX = (z) => Math.sin(z * 0.03) * 5 + (Math.sin(z * 0.0113 + 1) - Math.sin(1)) * 4;
export const caveX = (z) => CAVE_X + Math.sin((z - Z_CAVE0) * 0.045) * 4;
export const pathX = (z) => (z > Z_CAVE0 + 4 ? surfaceX(z) : caveX(z));

// Piecewise interpolation over keyframes [{p, ...numbers}] with smoothstep easing.
export function sampleKeys(keys, p, out) {
  let i = 0;
  while (i < keys.length - 2 && p > keys[i + 1].p) i += 1;
  const a = keys[i];
  const b = keys[Math.min(i + 1, keys.length - 1)];
  const t = a === b ? 0 : smoothstep(a.p, b.p, p);
  for (const k in a) {
    if (k === 'p') continue;
    if (Array.isArray(a[k])) {
      out[k] = out[k] || [0, 0, 0];
      for (let j = 0; j < a[k].length; j += 1) out[k][j] = lerp(a[k][j], b[k][j], t);
    } else out[k] = lerp(a[k], b[k], t);
  }
  return out;
}

// Lighting environment over the film (sRGB for sky colours, linear for lighting; HDR sun).
const K = (p, horizon, zenith, sunC, ambS, ambG, grade, cloudT, stars, fogD, exposure, bloom) => ({ p, horizon, zenith, sunC, ambS, ambG, grade, cloudT, stars, fogD, exposure, bloom });
export const SKY_KEYS = [
  K(0.0, [1.0, 0.72, 0.5], [0.34, 0.42, 0.74], [2.3, 1.4, 0.72], [0.36, 0.34, 0.46], [0.2, 0.14, 0.1], [1.06, 0.99, 0.93], [1.0, 0.82, 0.74], 0.25, 0.011, 1.0, 0.7),
  K(0.07, [0.6, 0.82, 0.98], [0.18, 0.42, 0.86], [2.0, 1.82, 1.5], [0.42, 0.5, 0.62], [0.2, 0.17, 0.12], [1, 1, 1], [1, 1, 1], 0, 0.0085, 1.0, 0.5),
  K(0.26, [0.6, 0.82, 0.98], [0.18, 0.42, 0.86], [2.0, 1.78, 1.45], [0.42, 0.5, 0.62], [0.2, 0.17, 0.12], [1, 1, 1], [1, 1, 1], 0, 0.0085, 1.0, 0.5),
  K(0.345, [0.98, 0.52, 0.34], [0.22, 0.2, 0.5], [2.3, 1.05, 0.48], [0.32, 0.26, 0.4], [0.16, 0.1, 0.08], [1.08, 0.96, 0.9], [1.0, 0.68, 0.6], 0.2, 0.011, 1.0, 0.8),
  K(0.43, [0.06, 0.09, 0.22], [0.012, 0.025, 0.09], [0.28, 0.4, 0.86], [0.1, 0.15, 0.3], [0.04, 0.05, 0.09], [0.94, 0.99, 1.12], [0.14, 0.18, 0.34], 1, 0.012, 1.25, 0.9),
  K(0.7, [0.06, 0.09, 0.22], [0.012, 0.025, 0.09], [0.28, 0.4, 0.86], [0.1, 0.15, 0.3], [0.04, 0.05, 0.09], [0.94, 0.99, 1.12], [0.14, 0.18, 0.34], 1, 0.012, 1.25, 0.9),
  K(0.732, [0.01, 0.015, 0.03], [0.01, 0.015, 0.03], [0.05, 0.08, 0.16], [0.03, 0.05, 0.1], [0.02, 0.03, 0.05], [0.9, 0.98, 1.1], [0.02, 0.03, 0.06], 0, 0.03, 1.0, 0.8),
  K(0.76, [0.02, 0.05, 0.08], [0.02, 0.05, 0.08], [0.06, 0.2, 0.34], [0.2, 0.34, 0.44], [0.07, 0.1, 0.12], [0.92, 1.02, 1.1], [0.1, 0.2, 0.3], 0, 0.016, 1.3, 1.15),
  K(1.0, [0.02, 0.05, 0.08], [0.02, 0.05, 0.08], [0.06, 0.2, 0.34], [0.2, 0.34, 0.44], [0.07, 0.1, 0.12], [0.92, 1.02, 1.1], [0.1, 0.2, 0.3], 0, 0.016, 1.3, 1.15),
];
