// Hero, animals, particles, sky dome and label sprites. Everything is built from a
// handful of merged box meshes so draw calls and triangles stay tiny.
import { drawPixelText, textWidth } from './pixelfont.js';
const T = window.THREE;

export const invisibleMat = new T.MeshBasicMaterial({ visible: false });
export function hitBox(w, h, d, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(new T.BoxGeometry(w, h, d), invisibleMat);
  m.position.set(x, y, z);
  return m;
}

export function createParticles(scene, max = 220) {
  const mesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ fog: false }), max);
  mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(max * 3), 3);
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.visible = false;
  scene.add(mesh);
  const px = new Float32Array(max), py = new Float32Array(max), pz = new Float32Array(max);
  const vx = new Float32Array(max), vy = new Float32Array(max), vz = new Float32Array(max);
  const life = new Float32Array(max), size = new Float32Array(max), total = new Float32Array(max);
  const rgb = new Float32Array(max * 3);
  const dummy = new T.Object3D();
  const color = new T.Color();
  let n = 0;
  let scale = 1;
  return {
    mesh,
    get active() { return n; },
    setScale(s) { scale = s; },
    emit(x, y, z, count, colors, speed = 4, sz = 0.16, up = 3) {
      count = Math.round(count * scale);
      for (let i = 0; i < count && n < max; i += 1) {
        const a = Math.random() * Math.PI * 2, r = Math.random() * speed;
        px[n] = x; py[n] = y; pz[n] = z;
        vx[n] = Math.cos(a) * r; vz[n] = Math.sin(a) * r; vy[n] = up * (0.4 + Math.random());
        life[n] = total[n] = 0.6 + Math.random() * 0.7;
        size[n] = sz * (0.6 + Math.random() * 0.8);
        color.set(colors[(Math.random() * colors.length) | 0]);
        rgb[n * 3] = color.r; rgb[n * 3 + 1] = color.g; rgb[n * 3 + 2] = color.b;
        n += 1;
      }
      mesh.visible = n > 0;
    },
    update(dt) {
      for (let i = 0; i < n;) {
        life[i] -= dt;
        if (life[i] <= 0) {
          n -= 1;
          if (i !== n) {
            px[i] = px[n]; py[i] = py[n]; pz[i] = pz[n]; vx[i] = vx[n]; vy[i] = vy[n]; vz[i] = vz[n];
            life[i] = life[n]; total[i] = total[n]; size[i] = size[n];
            rgb[i * 3] = rgb[n * 3]; rgb[i * 3 + 1] = rgb[n * 3 + 1]; rgb[i * 3 + 2] = rgb[n * 3 + 2];
          }
          continue;
        }
        vy[i] -= 13 * dt;
        px[i] += vx[i] * dt; py[i] += vy[i] * dt; pz[i] += vz[i] * dt;
        const s = size[i] * Math.min(1, life[i] / total[i] * 1.6);
        dummy.position.set(px[i], py[i], pz[i]);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        const o = i * 3;
        mesh.instanceColor.array[o] = rgb[o]; mesh.instanceColor.array[o + 1] = rgb[o + 1]; mesh.instanceColor.array[o + 2] = rgb[o + 2];
        i += 1;
      }
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    },
  };
}

// Pixel-font label sprite (bitmap font, no downloads).
export function createLabel(text, { color = '#b9ff38', scale = 1 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 96;
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.magFilter = T.NearestFilter; texture.minFilter = T.LinearFilter; texture.generateMipmaps = false;
  const mat = new T.SpriteMaterial({ map: texture, transparent: true, fog: false, depthWrite: false, toneMapped: false });
  const sprite = new T.Sprite(mat);
  sprite.scale.set(4.2 * scale, 0.79 * scale, 1);
  const set = (value) => {
    const c = canvas.getContext('2d');
    c.clearRect(0, 0, 512, 96);
    const str = String(value).toUpperCase().slice(0, 20);
    const px = 4;
    const w = textWidth(str, px);
    const bw = w + 40, x0 = (512 - bw) / 2;
    c.fillStyle = 'rgba(10,6,20,.78)'; c.fillRect(x0, 12, bw, 72);
    c.strokeStyle = color; c.lineWidth = 4; c.strokeRect(x0 + 2, 14, bw - 4, 68);
    c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 2; c.strokeRect(x0 + 8, 20, bw - 16, 56);
    drawPixelText(c, str, (512 - w) / 2, 48 - 14, px, color, { shadow: 'rgba(0,0,0,.65)' });
    texture.needsUpdate = true;
  };
  set(text);
  sprite.userData.setText = set;
  return sprite;
}

// Soft contact shadows for walkers (one instanced draw call).
export function createBlobs(scene, max = 12) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  grad.addColorStop(0, 'rgba(0,0,0,.62)'); grad.addColorStop(0.6, 'rgba(0,0,0,.28)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  const tex = new T.CanvasTexture(c);
  const geo = new T.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
  const mesh = new T.InstancedMesh(geo, new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false }), max);
  mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = 2;
  scene.add(mesh);
  const dummy = new T.Object3D();
  return {
    mesh,
    begin() { mesh.count = 0; },
    add(x, y, z, r) {
      if (mesh.count >= max) return;
      dummy.position.set(x, y + 0.03, z); dummy.scale.set(r * 2, 1, r * 2); dummy.updateMatrix();
      mesh.setMatrixAt(mesh.count, dummy.matrix); mesh.count += 1;
    },
    end() { mesh.instanceMatrix.needsUpdate = true; mesh.visible = mesh.count > 0; },
  };
}
