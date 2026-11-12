const voxelGame = document.querySelector('#voxel-game');
const voxelGameCanvas = document.querySelector('#voxel-game-canvas');
const openVoxelGame = document.querySelector('#open-voxel-game');
const startVoxelGame = document.querySelector('#voxel-game-start');
const exitVoxelGame = document.querySelector('#voxel-game-exit');

if (voxelGame && voxelGameCanvas && window.THREE) {
  const renderer = new THREE.WebGLRenderer({ canvas: voxelGameCanvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = window.innerWidth > 700;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8bc8e8);
  scene.fog = new THREE.Fog(0x8bc8e8, 16, 38);
  const camera = new THREE.PerspectiveCamera(72, 1, .08, 70);
  camera.rotation.order = 'YXZ';
  const blockGroup = new THREE.Group();
  scene.add(blockGroup);

  scene.add(new THREE.HemisphereLight(0xe7f8ff, 0x354a30, 2.15));
  const sun = new THREE.DirectionalLight(0xfff4d5, 2.65);
  sun.position.set(10, 18, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -18;
  sun.shadow.camera.right = 18;
  sun.shadow.camera.top = 18;
  sun.shadow.camera.bottom = -18;
  scene.add(sun);

  const textureLoader = new THREE.TextureLoader();
  function texture(path) {
    const loaded = textureLoader.load(path);
    loaded.colorSpace = THREE.SRGBColorSpace;
    loaded.magFilter = THREE.NearestFilter;
    loaded.minFilter = THREE.NearestMipmapNearestFilter;
    return loaded;
  }

  function blockMaterial(path, options = {}) {
    return new THREE.MeshLambertMaterial({ map: texture(path), ...options });
  }

  const grassSide = blockMaterial('assets/kenney/tiles/dirt_grass.png');
  const grassTop = blockMaterial('assets/kenney/tiles/grass_top.png');
  const dirt = blockMaterial('assets/kenney/tiles/dirt.png');
  const stone = blockMaterial('assets/kenney/tiles/stone.png');
  const trunkSide = blockMaterial('assets/kenney/tiles/trunk_side.png');
  const trunkTop = blockMaterial('assets/kenney/tiles/trunk_top.png');
  const leaves = blockMaterial('assets/kenney/tiles/leaves.png', { alphaTest: .18 });
  const diamond = blockMaterial('assets/kenney/tiles/stone_diamond.png');
  const grass = [grassSide, grassSide, grassTop, dirt, grassSide, grassSide];
  const wood = [trunkSide, trunkSide, trunkTop, trunkTop, trunkSide, trunkSide];
  const materials = { grass, dirt, stone, wood, leaves, diamond };
  const blockGeometry = new THREE.BoxGeometry(1, 1, 1);
  const blocks = new Map();

  function blockKey(x, y, z) {
    return `${x},${y},${z}`;
  }

  function addBlock(x, y, z, type, permanent = false) {
    const key = blockKey(x, y, z);
    if (blocks.has(key)) return null;
    const mesh = new THREE.Mesh(blockGeometry, materials[type] ?? grass);
    mesh.position.set(x, y, z);
    mesh.castShadow = type !== 'leaves';
    mesh.receiveShadow = true;
    mesh.userData = { type, permanent, key };
    blockGroup.add(mesh);
    blocks.set(key, mesh);
    return mesh;
  }

  function removeBlock(mesh) {
    if (!mesh || mesh.userData.permanent) return false;
    blocks.delete(mesh.userData.key);
    blockGroup.remove(mesh);
    return true;
  }

  function terrainHeight(x, z) {
    const swell = Math.sin(x * .48) + Math.cos(z * .41) + Math.sin((x + z) * .24);
    return Math.max(1, Math.min(3, 1 + Math.floor((swell + 1.1) / 2.2)));
  }

  for (let x = -10; x <= 10; x += 1) {
    for (let z = -10; z <= 10; z += 1) {
      const edge = Math.hypot(x, z);
      if (edge > 12.7 + Math.sin(x * 2.1) * .3) continue;
      const height = Math.abs(x) < 2 && z > 4 && z < 9 ? 1 : terrainHeight(x, z);
      addBlock(x, -1, z, 'stone', true);
      for (let y = 0; y < height; y += 1) addBlock(x, y, z, y === height - 1 ? 'grass' : 'dirt');
      if ((x * 17 + z * 31) % 79 === 0 && edge > 4) addBlock(x, height - 2, z, 'diamond');
    }
  }

  function addTree(x, z) {
    const base = terrainHeight(x, z);
    addBlock(x, base, z, 'wood');
    addBlock(x, base + 1, z, 'wood');
    addBlock(x, base + 2, z, 'wood');
    for (let lx = -1; lx <= 1; lx += 1) {
      for (let lz = -1; lz <= 1; lz += 1) addBlock(x + lx, base + 3, z + lz, 'leaves');
    }
    addBlock(x, base + 4, z, 'leaves');
    addBlock(x + 1, base + 4, z, 'leaves');
    addBlock(x - 1, base + 4, z, 'leaves');
    addBlock(x, base + 4, z + 1, 'leaves');
    addBlock(x, base + 4, z - 1, 'leaves');
  }

  [[-7, -5], [7, -4], [-6, 5], [6, 6], [1, -8]].forEach(([x, z]) => addTree(x, z));
  addBlock(0, 3, 3, 'diamond');

  const waterTexture = texture('assets/kenney/tiles/water.png');
  waterTexture.wrapS = THREE.RepeatWrapping;
  waterTexture.wrapT = THREE.RepeatWrapping;
  waterTexture.repeat.set(18, 18);
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.MeshLambertMaterial({ map: waterTexture, color: 0x7dc8df, transparent: true, opacity: .72 })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = -.42;
  scene.add(water);

  const clouds = [];
  for (let index = 0; index < 7; index += 1) {
    const cloud = new THREE.Group();
    for (let part = 0; part < 4; part += 1) {
      const puff = new THREE.Mesh(new THREE.BoxGeometry(2.8, .7, 1.1), new THREE.MeshLambertMaterial({ color: 0xffffff }));
      puff.position.set(part * 1.8, Math.sin(part) * .25, (part % 2) * .55);
      cloud.add(puff);
    }
    cloud.position.set(-24 + index * 7, 11 + (index % 3), -15 + (index % 4) * 8);
    scene.add(cloud);
    clouds.push(cloud);
  }

  const player = {
    position: new THREE.Vector3(0, 3.2, 7),
    velocity: new THREE.Vector3(),
    yaw: 0,
    pitch: -.08,
    grounded: false,
  };
  const keys = new Set();
  const raycaster = new THREE.Raycaster();
  const clock = new THREE.Clock();
  const score = document.querySelector('#voxel-game-score');
  const hotbar = [...document.querySelectorAll('#voxel-game-hotbar button')];
  const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
  let selectedType = 'grass';
  let mined = 0;
  let running = false;
  let touchLook = null;

  function selectBlock(index) {
    if (!hotbar[index]) return;
    selectedType = hotbar[index].dataset.block;
    hotbar.forEach((button, buttonIndex) => button.classList.toggle('active', index === buttonIndex));
  }

  hotbar.forEach((button, index) => button.addEventListener('click', () => selectBlock(index)));

  function playerCollides(position) {
    const radius = .29;
    const min = { x: position.x - radius, y: position.y - 1.62, z: position.z - radius };
    const max = { x: position.x + radius, y: position.y + .12, z: position.z + radius };
    for (let x = Math.floor(min.x - .5); x <= Math.ceil(max.x + .5); x += 1) {
      for (let y = Math.floor(min.y - .5); y <= Math.ceil(max.y + .5); y += 1) {
        for (let z = Math.floor(min.z - .5); z <= Math.ceil(max.z + .5); z += 1) {
          if (!blocks.has(blockKey(x, y, z))) continue;
          if (max.x > x - .5 && min.x < x + .5 && max.y > y - .5 && min.y < y + .5 && max.z > z - .5 && min.z < z + .5) return true;
        }
      }
    }
    return false;
  }

  function movePlayer(delta) {
    const input = new THREE.Vector3();
    if (keys.has('KeyW')) input.z -= 1;
    if (keys.has('KeyS')) input.z += 1;
    if (keys.has('KeyA')) input.x -= 1;
    if (keys.has('KeyD')) input.x += 1;
    if (input.lengthSq()) input.normalize();
    const speed = keys.has('ShiftLeft') ? 6.4 : 4.6;
    const sin = Math.sin(player.yaw);
    const cos = Math.cos(player.yaw);
    const desiredX = (input.x * cos - input.z * sin) * speed;
    const desiredZ = (input.x * sin + input.z * cos) * speed;
    const acceleration = 1 - Math.exp(-delta * (player.grounded ? 16 : 5));
    player.velocity.x = THREE.MathUtils.lerp(player.velocity.x, desiredX, acceleration);
    player.velocity.z = THREE.MathUtils.lerp(player.velocity.z, desiredZ, acceleration);
    player.velocity.y -= 17 * delta;

    const nextX = player.position.clone();
    nextX.x += player.velocity.x * delta;
    if (!playerCollides(nextX)) player.position.x = nextX.x;
    else player.velocity.x = 0;

    const nextZ = player.position.clone();
    nextZ.z += player.velocity.z * delta;
    if (!playerCollides(nextZ)) player.position.z = nextZ.z;
    else player.velocity.z = 0;

    const nextY = player.position.clone();
    nextY.y += player.velocity.y * delta;
    player.grounded = false;
    if (!playerCollides(nextY)) player.position.y = nextY.y;
    else {
      if (player.velocity.y < 0) player.grounded = true;
      player.velocity.y = 0;
    }

    if (player.position.y < -8) {
      player.position.set(0, 4, 7);
      player.velocity.set(0, 0, 0);
    }
  }

  function jump() {
    if (!player.grounded) return;
    player.velocity.y = 6.4;
    player.grounded = false;
  }

  function targetedBlock() {
    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    raycaster.far = 10;
    return raycaster.intersectObjects(blockGroup.children, false)[0] ?? null;
  }

  function mineBlock() {
    const hit = targetedBlock();
    if (!hit || !removeBlock(hit.object)) return;
    mined += 1;
    score.textContent = String(mined).padStart(3, '0');
  }

  function placeBlock() {
    const hit = targetedBlock();
    if (!hit?.face) return;
    const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    const position = hit.object.position.clone().add(normal).round();
    const testBlock = addBlock(position.x, position.y, position.z, selectedType);
    if (testBlock && playerCollides(player.position)) removeBlock(testBlock);
  }

  function setPlaying(playing) {
    voxelGame.classList.toggle('playing', playing);
  }

  function requestPlay() {
    setPlaying(true);
    if (coarsePointer) {
      return;
    }
    try {
      const lockRequest = voxelGameCanvas.requestPointerLock();
      lockRequest?.catch(() => {});
    } catch {
      // Embedded previews can disallow pointer lock; drag-to-look remains available.
    }
  }

  function resizeGame() {
    if (voxelGame.hidden) return;
    const width = voxelGame.clientWidth;
    const height = voxelGame.clientHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function openGame() {
    voxelGame.hidden = false;
    document.body.classList.add('voxel-game-open');
    running = true;
    resizeGame();
    clock.start();
    voxelGame.focus();
  }

  function closeGame() {
    if (document.pointerLockElement === voxelGameCanvas) document.exitPointerLock();
    running = false;
    keys.clear();
    setPlaying(false);
    voxelGame.hidden = true;
    document.body.classList.remove('voxel-game-open');
    openVoxelGame.focus();
  }

  openVoxelGame?.addEventListener('click', openGame);
  startVoxelGame?.addEventListener('click', requestPlay);
  exitVoxelGame?.addEventListener('click', closeGame);
  voxelGameCanvas.addEventListener('click', () => {
    if (!coarsePointer && !voxelGame.classList.contains('playing')) requestPlay();
  });
  voxelGameCanvas.addEventListener('contextmenu', (event) => event.preventDefault());
  voxelGameCanvas.addEventListener('mousedown', (event) => {
    if (document.pointerLockElement !== voxelGameCanvas) return;
    if (event.button === 0) mineBlock();
    if (event.button === 2) placeBlock();
  });

  document.addEventListener('pointerlockchange', () => setPlaying(document.pointerLockElement === voxelGameCanvas));
  document.addEventListener('mousemove', (event) => {
    if (document.pointerLockElement !== voxelGameCanvas) return;
    player.yaw -= event.movementX * .0022;
    player.pitch = THREE.MathUtils.clamp(player.pitch - event.movementY * .0022, -1.52, 1.52);
  });

  document.addEventListener('keydown', (event) => {
    if (voxelGame.hidden) return;
    if (event.code === 'Escape' && document.pointerLockElement !== voxelGameCanvas) setPlaying(false);
    if (event.code === 'KeyQ') mineBlock();
    if (event.code === 'KeyE') placeBlock();
    if (/^Digit[1-5]$/.test(event.code)) selectBlock(Number(event.code.slice(-1)) - 1);
    if (event.code === 'Space') {
      event.preventDefault();
      jump();
    }
    keys.add(event.code);
  });
  document.addEventListener('keyup', (event) => keys.delete(event.code));

  voxelGameCanvas.addEventListener('pointerdown', (event) => {
    if (!coarsePointer && document.pointerLockElement === voxelGameCanvas) return;
    touchLook = { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, button: event.button };
  });
  voxelGameCanvas.addEventListener('pointermove', (event) => {
    if (!touchLook) return;
    player.yaw -= (event.clientX - touchLook.x) * .007;
    player.pitch = THREE.MathUtils.clamp(player.pitch - (event.clientY - touchLook.y) * .007, -1.52, 1.52);
    touchLook.x = event.clientX;
    touchLook.y = event.clientY;
  });
  voxelGameCanvas.addEventListener('pointerup', (event) => {
    if (touchLook && !coarsePointer && document.pointerLockElement !== voxelGameCanvas) {
      const travel = Math.hypot(event.clientX - touchLook.startX, event.clientY - touchLook.startY);
      if (travel < 6 && touchLook.button === 0) mineBlock();
      if (travel < 6 && touchLook.button === 2) placeBlock();
    }
    touchLook = null;
  });

  document.querySelectorAll('[data-touch]').forEach((button) => {
    const code = button.dataset.touch;
    const press = (event) => { event.preventDefault(); keys.add(code); };
    const release = (event) => { event.preventDefault(); keys.delete(code); };
    button.addEventListener('pointerdown', press);
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('pointerleave', release);
  });
  document.querySelector('[data-action="jump"]')?.addEventListener('click', jump);
  document.querySelector('[data-action="break"]')?.addEventListener('click', mineBlock);
  document.querySelector('[data-action="place"]')?.addEventListener('click', placeBlock);
  window.addEventListener('resize', resizeGame);

  function renderGame() {
    requestAnimationFrame(renderGame);
    if (!running) return;
    const delta = Math.min(clock.getDelta(), .04);
    if (voxelGame.classList.contains('playing')) movePlayer(delta);
    camera.position.copy(player.position);
    camera.rotation.set(player.pitch, player.yaw, 0);
    waterTexture.offset.x = (waterTexture.offset.x + delta * .012) % 1;
    waterTexture.offset.y = (waterTexture.offset.y + delta * .008) % 1;
    clouds.forEach((cloud, index) => {
      cloud.position.x += delta * (.12 + index * .01);
      if (cloud.position.x > 26) cloud.position.x = -28;
    });
    renderer.render(scene, camera);
  }

  renderGame();
}
