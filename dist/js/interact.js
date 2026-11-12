// Pointer interaction: hover highlight, tap actions, drag-to-look, tap-to-mine terrain.
const T = window.THREE;

export function createInteract({ canvas, camera, scene, getTargets, getTerrain, onTerrainHit, onLook, wake, tipEl }) {
  const raycaster = new T.Raycaster();
  raycaster.far = 90;
  const ndc = new T.Vector2();
  const box = new T.Box3();
  const size = new T.Vector3();
  const center = new T.Vector3();
  const outline = new T.LineSegments(
    new T.EdgesGeometry(new T.BoxGeometry(1, 1, 1)),
    new T.LineBasicMaterial({ color: 0xb9ff38, fog: false, depthTest: false, transparent: true, opacity: 0.95 }),
  );
  outline.visible = false; outline.renderOrder = 20; outline.frustumCulled = false;
  scene.add(outline);

  let hovered = null;
  let down = null;
  let hoverQueued = false;
  let pointer = { x: -1, y: -1 };
  let tipTimer = 0;
  const finePointer = matchMedia('(pointer: fine)');

  function pick(x, y, mask) {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const list = getTargets().filter((t) => !t.dead);
    const hits = raycaster.intersectObjects(list.map((t) => t.hit), false);
    void mask;
    if (!hits.length) return null;
    const target = list.find((t) => t.hit === hits[0].object);
    return target ? { target, point: hits[0].point } : null;
  }

  function showTip(text, x, y, ms = 0) {
    tipEl.textContent = text; tipEl.hidden = false;
    tipEl.style.transform = `translate(${Math.round(x + 14)}px, ${Math.round(y - 34)}px)`;
    clearTimeout(tipTimer);
    if (ms) tipTimer = setTimeout(() => { tipEl.hidden = true; }, ms);
  }
  function hideTip() { tipEl.hidden = true; }

  function setHover(t) {
    if (t === hovered) return;
    hovered = t;
    canvas.style.cursor = t ? 'pointer' : 'grab';
    if (!t) { outline.visible = false; hideTip(); }
  }

  function updateOutline() {
    if (!hovered) return;
    box.setFromObject(hovered.hit);
    box.getSize(size); box.getCenter(center);
    outline.position.copy(center);
    outline.scale.copy(size).addScalar(0.12);
    outline.visible = true;
  }

  function runHover() {
    hoverQueued = false;
    if (down && down.dragging) return;
    const hit = pick(pointer.x, pointer.y);
    setHover(hit ? hit.target : null);
    if (hit) { showTip(hit.target.label, pointer.x, pointer.y); updateOutline(); }
    wake();
  }

  canvas.addEventListener('pointerdown', (e) => {
    down = { x: e.clientX, y: e.clientY, lx: e.clientX, t: performance.now(), dragging: false, id: e.pointerId };
    pointer = { x: e.clientX, y: e.clientY };
    wake();
  });
  canvas.addEventListener('pointermove', (e) => {
    pointer = { x: e.clientX, y: e.clientY };
    if (down && down.id === e.pointerId) {
      const dx = e.clientX - down.x;
      if (!down.dragging && Math.abs(dx) > 10) { down.dragging = true; canvas.setPointerCapture?.(e.pointerId); canvas.style.cursor = 'grabbing'; setHover(null); }
      if (down.dragging) { onLook((e.clientX - down.lx) * 0.0035); down.lx = e.clientX; wake(); return; }
    }
    if (finePointer.matches && !hoverQueued) { hoverQueued = true; requestAnimationFrame(runHover); }
  });
  const end = (e) => {
    if (!down) return;
    const d = down; down = null;
    if (d.dragging) { canvas.style.cursor = 'grab'; canvas.releasePointerCapture?.(e.pointerId); onLook(0, true); return; }
    if (e.type === 'pointercancel') return;
    if (performance.now() - d.t > 600) return;
    tap(e.clientX, e.clientY);
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', () => { if (!down) { setHover(null); } });

  function tap(x, y) {
    const hit = pick(x, y);
    if (hit) {
      if (!finePointer.matches) showTip(hit.target.label, x, y, 1400);
      hit.target.onTap(hit.point);
      wake();
      return;
    }
    const rect = canvas.getBoundingClientRect();
    ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const terrainHit = raycaster.intersectObjects(getTerrain(), false)[0];
    if (terrainHit) onTerrainHit(terrainHit.point);
    wake();
  }

  return { update: updateOutline, get hovering() { return !!hovered; } };
}
