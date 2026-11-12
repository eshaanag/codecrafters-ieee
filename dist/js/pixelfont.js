// 5x7 bitmap font so labels and headings read as pixel art with no font download.
const G = {
  A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 10001 11110 10001 10001 11110',
  C: '01110 10001 10000 10000 10000 10001 01110', D: '11110 10001 10001 10001 10001 10001 11110',
  E: '11111 10000 10000 11110 10000 10000 11111', F: '11111 10000 10000 11110 10000 10000 10000',
  G: '01110 10001 10000 10111 10001 10001 01111', H: '10001 10001 10001 11111 10001 10001 10001',
  I: '01110 00100 00100 00100 00100 00100 01110', J: '00111 00010 00010 00010 00010 10010 01100',
  K: '10001 10010 10100 11000 10100 10010 10001', L: '10000 10000 10000 10000 10000 10000 11111',
  M: '10001 11011 10101 10101 10001 10001 10001', N: '10001 11001 10101 10011 10001 10001 10001',
  O: '01110 10001 10001 10001 10001 10001 01110', P: '11110 10001 10001 11110 10000 10000 10000',
  Q: '01110 10001 10001 10001 10101 10010 01101', R: '11110 10001 10001 11110 10100 10010 10001',
  S: '01111 10000 10000 01110 00001 00001 11110', T: '11111 00100 00100 00100 00100 00100 00100',
  U: '10001 10001 10001 10001 10001 10001 01110', V: '10001 10001 10001 10001 10001 01010 00100',
  W: '10001 10001 10001 10101 10101 11011 10001', X: '10001 10001 01010 00100 01010 10001 10001',
  Y: '10001 10001 01010 00100 00100 00100 00100', Z: '11111 00001 00010 00100 01000 10000 11111',
  0: '01110 10001 10011 10101 11001 10001 01110', 1: '00100 01100 00100 00100 00100 00100 01110',
  2: '01110 10001 00001 00010 00100 01000 11111', 3: '11110 00001 00001 01110 00001 00001 11110',
  4: '00010 00110 01010 10010 11111 00010 00010', 5: '11111 10000 11110 00001 00001 10001 01110',
  6: '00110 01000 10000 11110 10001 10001 01110', 7: '11111 00001 00010 00100 01000 01000 01000',
  8: '01110 10001 10001 01110 10001 10001 01110', 9: '01110 10001 10001 01111 00001 00010 01100',
  ' ': '00000 00000 00000 00000 00000 00000 00000', '.': '00000 00000 00000 00000 00000 01100 01100',
  ',': '00000 00000 00000 00000 01100 00100 01000', ':': '00000 01100 01100 00000 01100 01100 00000',
  '!': '00100 00100 00100 00100 00100 00000 00100', '?': '01110 10001 00001 00110 00100 00000 00100',
  '-': '00000 00000 00000 11111 00000 00000 00000', '+': '00000 00100 00100 11111 00100 00100 00000',
  '/': '00001 00010 00010 00100 01000 01000 10000', '&': '01100 10010 10100 01000 10101 10010 01101',
  "'": '00100 00100 01000 00000 00000 00000 00000', '’': '00100 00100 01000 00000 00000 00000 00000',
  '|': '00100 00100 00100 00100 00100 00100 00100', '↗': '00111 00011 00101 01000 10000 00000 00000',
  '(': '00010 00100 01000 01000 01000 00100 00010', ')': '01000 00100 00010 00010 00010 00100 01000',
  '·': '00000 00000 00100 01110 00100 00000 00000', '%': '11001 11010 00010 00100 01000 01011 10011',
};
const GLYPHS = Object.fromEntries(Object.entries(G).map(([k, v]) => [k, v.split(' ')]));

export const glyphWidth = (px) => 6 * px;
export const textWidth = (text, px) => Math.max(0, text.length * 6 * px - px);

// Draw text; `shadow` draws a dark offset copy, `extrude` stacks extra depth layers (3D look).
export function drawPixelText(ctx, text, x, y, px, color, { shadow = null, extrude = 0, highlight = null } = {}) {
  const str = text.toUpperCase();
  const pass = (ox, oy, c) => {
    ctx.fillStyle = c;
    for (let i = 0; i < str.length; i += 1) {
      const rows = GLYPHS[str[i]] || GLYPHS['?'];
      for (let r = 0; r < 7; r += 1) {
        for (let col = 0; col < 5; col += 1) {
          if (rows[r][col] === '1') ctx.fillRect(x + ox + (i * 6 + col) * px, y + oy + r * px, px, px);
        }
      }
    }
  };
  if (shadow) for (let e = extrude || 1; e >= 1; e -= 1) pass(e * px * 0.5 + px * 0.5, e * px * 0.5 + px * 0.5, shadow);
  pass(0, 0, color);
  if (highlight) { ctx.globalCompositeOperation = 'source-atop'; ctx.globalCompositeOperation = 'source-over'; }
}

// Heading canvas with word wrapping; returns { canvas, lines }.
export function pixelHeading(text, maxWidth, px, color, shadow, extrude = 2) {
  const words = text.split(/\s+/);
  const perLine = Math.max(4, Math.floor((maxWidth + px) / (6 * px)));
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length > perLine && cur) { lines.push(cur); cur = w; } else cur = next;
  }
  if (cur) lines.push(cur);
  const pad = Math.ceil(px * (extrude * 0.5 + 1));
  const lineH = 9 * px;
  const width = Math.min(maxWidth, Math.max(...lines.map((l) => textWidth(l, px)))) + pad;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width);
  canvas.height = lines.length * lineH + pad;
  const ctx = canvas.getContext('2d');
  lines.forEach((l, i) => drawPixelText(ctx, l, 0, i * lineH, px, color, { shadow, extrude }));
  return { canvas, lines };
}
