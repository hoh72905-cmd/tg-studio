// Khung thiết kế 3D: xoay / cuộn / phóng camera, bấm để chọn vật thể, tay nắm để di chuyển / xoay / co giãn,
// nhận vật thể kéo từ kho (đặt lên mặt đất hoặc lên vật thể khác).
import { fitModel, makeMaterial, shapeGeometry, shapeScale } from '/tg-runtime/shapes3d.js';
import { GLTFLoader, OrbitControls, THREE, TransformControls } from '../../vendor/three-editor.js';

const DEG = Math.PI / 180;
const round2 = (v) => Math.round(v * 100) / 100;

export function createCanvas3D({ host, store, assetUrl, prefs }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  const canvas = renderer.domElement;
  canvas.className = 'design-canvas';
  canvas.tabIndex = 0;
  host.append(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 1000);
  camera.position.set(14, 12, 18);
  scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x2a2f45, 1.3));
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(12, 25, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, far: 120 });
  scene.add(sun);
  let grid = null;
  const world = new THREE.Group();
  scene.add(world);

  const orbit = new OrbitControls(camera, canvas);
  orbit.enableDamping = false;
  orbit.screenSpacePanning = true;
  const transform = new TransformControls(camera, canvas);
  const helper = transform.getHelper();
  scene.add(helper);
  let selectionBox = null;
  let dragging = false;
  let mode = 'translate';

  const objects = new Map(); // id -> { group, sig }
  const loader = new GLTFLoader();
  const models = new Map(); // url -> Promise<THREE.Object3D|null>
  const raycaster = new THREE.Raycaster();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  // ---------- vẽ ----------
  let queued = false;
  function redraw() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(render);
  }
  function render() {
    queued = false;
    sync();
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const size = renderer.getSize(new THREE.Vector2());
    if (size.x !== w || size.y !== h) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    selectionBox?.update();
    renderer.render(scene, camera);
  }

  function signature(e) {
    const { x, y, z, rx, ry, rz, name, behaviors, tags, locked, ...rest } = e;
    return JSON.stringify(rest);
  }

  function loadModel(path) {
    const url = assetUrl(path);
    if (!models.has(url)) {
      models.set(url, loader.loadAsync(url).then((gltf) => gltf.scene).catch(() => null));
      models.get(url).then(() => {
        for (const entry of objects.values()) if (entry.modelUrl === url) entry.sig = null;
        redraw();
      });
    }
    return models.get(url);
  }

  function build(e) {
    const group = new THREE.Group();
    group.userData.entityId = e.id;
    const look = e.look ?? {};
    const w = Math.max(0.01, e.width ?? 1);
    const h = Math.max(0.01, e.height ?? 1);
    const d = Math.max(0.01, e.depth ?? 1);
    const ghost = e.hidden || e.template;
    let modelUrl = null;
    if (look.kind === 'model' && look.asset) {
      modelUrl = assetUrl(look.asset);
      const placeholder = new THREE.Mesh(shapeGeometry(THREE, 'box'), new THREE.MeshBasicMaterial({ color: 0x8899bb, wireframe: true }));
      placeholder.scale.set(w, h, d);
      placeholder.userData.entityId = e.id;
      group.add(placeholder);
      loadModel(look.asset).then((model) => {
        if (!model || !group.parent) return;
        group.remove(placeholder);
        const copy = fitModel(THREE, model.clone(true), w, h, d);
        copy.traverse((o) => {
          o.userData.entityId = e.id;
          if (o.isMesh) o.castShadow = o.receiveShadow = true;
        });
        group.add(copy);
        redraw();
      });
    } else {
      const geometry = shapeGeometry(THREE, look.shape ?? 'box');
      const material = makeMaterial(THREE, { ...look, opacity: ghost ? Math.min(0.4, look.opacity ?? 1) : look.opacity });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.scale.set(...shapeScale(geometry, w, h, d));
      mesh.castShadow = !ghost;
      mesh.receiveShadow = true;
      mesh.userData.entityId = e.id;
      group.add(mesh);
    }
    return { group, modelUrl };
  }

  function placeGroup(group, e) {
    group.position.set(e.x ?? 0, e.y ?? 0, e.z ?? 0);
    group.rotation.set((e.rx ?? 0) * DEG, (e.ry ?? 0) * DEG, (e.rz ?? 0) * DEG);
  }

  /** Đồng bộ cảnh 3D với dữ liệu: dựng lại vật thể nào đổi hình / kích thước, cập nhật vị trí. */
  function sync() {
    const doc = store.doc;
    const s = store.scene();
    if (!doc || !s) return;
    scene.background = new THREE.Color(s.background ?? '#0b1020');
    const step = prefs.grid || 1;
    if (!grid || grid.userData.step !== step || grid.visible !== prefs.showGrid) {
      if (grid) scene.remove(grid);
      const divisions = Math.round(60 / step);
      grid = new THREE.GridHelper(divisions * step, divisions, 0x4a5a8a, 0x2c3a5e);
      grid.userData.step = step;
      grid.position.y = 0.002;
      grid.visible = prefs.showGrid;
      scene.add(grid);
    }
    const seen = new Set();
    for (const e of s.entities) {
      seen.add(e.id);
      let entry = objects.get(e.id);
      const sig = signature(e);
      const isDragged = dragging && transform.object === entry?.group;
      if (!entry || (entry.sig !== sig && !isDragged)) {
        if (entry) world.remove(entry.group);
        const built = build(e);
        entry = { group: built.group, sig, modelUrl: built.modelUrl };
        objects.set(e.id, entry);
        world.add(entry.group);
      }
      if (!isDragged) placeGroup(entry.group, e);
    }
    for (const [id, entry] of objects) {
      if (!seen.has(id)) {
        world.remove(entry.group);
        objects.delete(id);
      }
    }
    // tay nắm + hộp chọn
    const selected = store.selected();
    const target = selected && !selected.locked && !store.locked ? objects.get(selected.id)?.group : null;
    if (transform.object !== target) {
      if (target) transform.attach(target);
      else transform.detach();
    }
    transform.setMode(mode);
    transform.setTranslationSnap(prefs.snap ? prefs.grid : null);
    transform.setRotationSnap(prefs.snap ? 15 * DEG : null);
    transform.setScaleSnap(prefs.snap ? 0.25 : null);
    const selectedGroup = selected ? objects.get(selected.id)?.group : null;
    if (selectionBox && selectionBox.userData.target !== selectedGroup) {
      scene.remove(selectionBox);
      selectionBox = null;
    }
    if (selectedGroup && !selectionBox) {
      selectionBox = new THREE.BoxHelper(selectedGroup, 0x6d8dff);
      selectionBox.userData.target = selectedGroup;
      scene.add(selectionBox);
    }
  }

  // ---------- kéo tay nắm ----------
  let gestureStart = null;
  transform.addEventListener('dragging-changed', (event) => {
    dragging = event.value;
    orbit.enabled = !dragging;
    const e = store.selected();
    if (dragging && e) {
      store.beginGesture();
      gestureStart = { w: e.width ?? 1, h: e.height ?? 1, d: e.depth ?? 1 };
    } else if (!dragging) {
      store.endGesture();
      gestureStart = null;
      redraw();
    }
  });
  transform.addEventListener('objectChange', () => {
    const group = transform.object;
    const id = group?.userData.entityId;
    if (!id || !gestureStart) return;
    store.live(() => {
      const e = store.entity(id);
      if (!e) return;
      if (mode === 'translate') {
        e.x = round2(group.position.x);
        e.y = round2(group.position.y);
        e.z = round2(group.position.z);
      } else if (mode === 'rotate') {
        e.rx = round2(group.rotation.x / DEG);
        e.ry = round2(group.rotation.y / DEG);
        e.rz = round2(group.rotation.z / DEG);
      } else if (mode === 'scale') {
        e.width = round2(Math.max(0.05, gestureStart.w * Math.abs(group.scale.x)));
        e.height = round2(Math.max(0.05, gestureStart.h * Math.abs(group.scale.y)));
        e.depth = round2(Math.max(0.05, gestureStart.d * Math.abs(group.scale.z)));
      }
    });
  });
  transform.addEventListener('change', redraw);
  orbit.addEventListener('change', redraw);

  // ---------- bấm để chọn ----------
  function pointerRay(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    return raycaster;
  }
  function pick(clientX, clientY) {
    const hits = pointerRay(clientX, clientY).intersectObjects(world.children, true);
    for (const hit of hits) {
      let o = hit.object;
      while (o && !o.userData.entityId) o = o.parent;
      if (o) return { id: o.userData.entityId, point: hit.point };
    }
    return null;
  }
  let down = null;
  canvas.addEventListener('pointerdown', (event) => {
    canvas.focus();
    down = { x: event.clientX, y: event.clientY, button: event.button, onGizmo: transform.axis !== null && transform.object };
  });
  canvas.addEventListener('pointerup', (event) => {
    if (!down || dragging || down.onGizmo) {
      down = null;
      return;
    }
    const moved = Math.hypot(event.clientX - down.x, event.clientY - down.y);
    if (moved < 4 && down.button === 0) {
      const hit = pick(event.clientX, event.clientY);
      store.select(hit?.id ?? null);
      redraw();
    }
    down = null;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  const resizeObserver = new ResizeObserver(redraw);
  resizeObserver.observe(canvas);

  function boundsOfWorld() {
    const box = new THREE.Box3();
    for (const { group } of objects.values()) box.expandByObject(group);
    return box;
  }

  function frameBox(box) {
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    const radius = Math.max(2, box.getSize(new THREE.Vector3()).length() / 2);
    const dir = camera.position.clone().sub(orbit.target).normalize();
    if (!Number.isFinite(dir.x) || dir.lengthSq() === 0) dir.set(0.55, 0.5, 0.67).normalize();
    const distance = radius / Math.sin((camera.fov * DEG) / 2);
    orbit.target.copy(center);
    camera.position.copy(center).add(dir.multiplyScalar(distance * 0.9));
    camera.near = Math.max(0.05, distance / 500);
    camera.far = distance * 20;
    camera.updateProjectionMatrix();
    orbit.update();
    redraw();
  }

  function snapXZ(v) {
    if (!prefs.snap) return v;
    const g = prefs.grid || 1;
    return Math.round(v / g) * g;
  }

  return {
    canvas,
    redraw,
    fit() {
      sync();
      frameBox(boundsOfWorld());
    },
    focusEntity(e) {
      const group = objects.get(e.id)?.group;
      if (group) frameBox(new THREE.Box3().setFromObject(group).expandByScalar(2));
    },
    setMode(next) {
      mode = next;
      for (const button of document.querySelectorAll('#design-mode-3d [data-mode]')) button.classList.toggle('active', button.dataset.mode === next);
      redraw();
    },
    /** Điểm đặt vật thể khi thả: trên bề mặt vật thể dưới con trỏ, hoặc trên mặt đất (y = 0). */
    dropPoint(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return null;
      const hit = pick(clientX, clientY);
      if (hit) {
        const top = new THREE.Box3().setFromObject(objects.get(hit.id).group).max.y;
        return { x: round2(snapXZ(hit.point.x)), y: round2(top), z: round2(snapXZ(hit.point.z)) };
      }
      const point = new THREE.Vector3();
      if (!pointerRay(clientX, clientY).ray.intersectPlane(ground, point)) return null;
      return { x: round2(snapXZ(point.x)), y: 0, z: round2(snapXZ(point.z)) };
    },
    center() {
      const rect = canvas.getBoundingClientRect();
      return this.dropPoint(rect.left + rect.width / 2, rect.top + rect.height / 2) ?? { x: 0, y: 0, z: 0 };
    },
    clearImages() {
      models.clear();
      for (const entry of objects.values()) if (entry.modelUrl) entry.sig = null;
      redraw();
    },
    dispose() {
      resizeObserver.disconnect();
      transform.dispose();
      orbit.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
