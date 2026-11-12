// TG Studio - runtime 3D (Three.js để vẽ, cannon-es cho vật lý).
// Đọc game.json (do trình thiết kế kéo thả tạo ra) và dựng game từ các vật thể + hành vi.
// File này thuộc engine (lib/ chỉ đọc). Logic riêng của từng game nằm trong src/scripts.js.
import * as CANNON from 'cannon-es';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BEHAVIORS, behaviorParams } from './catalog.js';
import { fitModel, makeMaterial, shapeGeometry, shapeScale } from './shapes3d.js';

const KEY_CODES = {
  W: 'KeyW', A: 'KeyA', S: 'KeyS', D: 'KeyD', UP: 'ArrowUp', DOWN: 'ArrowDown', LEFT: 'ArrowLeft', RIGHT: 'ArrowRight',
  SPACE: 'Space', X: 'KeyX', Z: 'KeyZ', J: 'KeyJ', K: 'KeyK', ENTER: 'Enter', SHIFT: 'ShiftLeft',
};
const CONTROL = new Set(['player3d']);
const MOVERS = new Set(['patrol', 'chase', 'move']);
const DEG = Math.PI / 180;
const state = { score: 0, lives: 3, data: {} };
const keysDown = new Set();
const keysPrev = new Set();
let GAME = null;
let SCRIPTS = {};

const hasTag = (e, tag) => Boolean(tag) && Boolean(e?.tg?.tags.has(tag));

// ---------------------------------------------------------------- hành vi
const IMPL = {
  player3d: {
    create(e) {
      e.tg.controlled = true;
    },
    update(e, p, ctx, s) {
      const body = e.tg.body;
      if (!body) return;
      let x = Number(ctx.isDown('RIGHT') || ctx.isDown('D')) - Number(ctx.isDown('LEFT') || ctx.isDown('A'));
      let z = Number(ctx.isDown('DOWN') || ctx.isDown('S')) - Number(ctx.isDown('UP') || ctx.isDown('W'));
      const len = Math.hypot(x, z);
      if (len) {
        x /= len;
        z /= len;
        s.facing = Math.atan2(x, z);
      }
      body.velocity.x = x * p.speed;
      body.velocity.z = z * p.speed;
      if (s.facing !== undefined) e.tg.visual.rotation.y = THREE.MathUtils.lerp(e.tg.visual.rotation.y, s.facing, 0.25);
      if (ctx.pressed('SPACE') && ctx.scene3d.isGrounded(e)) body.velocity.y = p.jump;
      const cam = ctx.camera;
      const target = new THREE.Vector3(e.position.x, e.position.y + p.cameraHeight, e.position.z + p.cameraDistance);
      cam.position.lerp(target, 0.12);
      cam.lookAt(e.position.x, e.position.y + 0.5, e.position.z);
      ctx.scene3d.cameraControlled = true;
    },
  },
  patrol: {
    create(e, p, ctx, s) {
      s.origin = e.position.clone();
      s.dir = 1;
    },
    update(e, p, ctx, s) {
      const axis = p.axis === 'z' ? 'z' : p.axis === 'y' ? 'y' : 'x';
      const offset = e.position[axis] - s.origin[axis];
      if (offset > p.distance / 2) s.dir = -1;
      else if (offset < -p.distance / 2) s.dir = 1;
      ctx.scene3d.setVelocity(e, { [axis]: s.dir * p.speed });
      if (axis !== 'y') e.tg.visual.rotation.y = axis === 'x' ? (s.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (s.dir > 0 ? 0 : Math.PI);
    },
  },
  chase: {
    update(e, p, ctx) {
      let best = null;
      let bestDistance = p.range;
      for (const other of ctx.findAll(p.target)) {
        if (other === e) continue;
        const d = other.position.distanceTo(e.position);
        if (d <= bestDistance) {
          best = other;
          bestDistance = d;
        }
      }
      if (!best || bestDistance < 0.1) {
        ctx.scene3d.setVelocity(e, { x: 0, z: 0 });
        return;
      }
      const dir = best.position.clone().sub(e.position);
      const flying = e.tg.def.gravity === false || !e.tg.body || e.tg.body.type !== CANNON.Body.DYNAMIC;
      if (!flying) dir.y = 0;
      dir.normalize().multiplyScalar(p.speed);
      ctx.scene3d.setVelocity(e, flying ? { x: dir.x, y: dir.y, z: dir.z } : { x: dir.x, z: dir.z });
      e.tg.visual.rotation.y = Math.atan2(dir.x, dir.z);
    },
  },
  move: {
    create(e, p, ctx, s) {
      s.origin = e.position.clone();
    },
    update(e, p, ctx, s) {
      ctx.scene3d.setVelocity(e, { x: p.vx, y: p.vy, z: p.vz });
      if (p.destroyOutside && e.position.distanceTo(s.origin) > 150) ctx.destroy(e);
    },
  },
  rotate: {
    update(e, p, ctx) {
      e.tg.spin.rotation.y += p.speed * DEG * ctx.dt;
    },
  },
  float: {
    create(e, p, ctx, s) {
      s.t = Math.random() * Math.PI * 2;
    },
    update(e, p, ctx, s) {
      s.t += (ctx.dt * Math.PI * 2) / (p.duration / 1000) / 2;
      e.tg.spin.position.y = Math.sin(s.t) * p.distance;
    },
  },
  collectible: {
    touch(e, other, p, ctx) {
      if (!hasTag(other, p.by)) return;
      ctx.addScore(p.score);
      if (p.sound) ctx.playSound(p.sound);
      ctx.destroy(e, { effect: true });
    },
  },
  hazard: {
    touch(e, other, p, ctx) {
      if (hasTag(other, p.by) && !e.tg.dead) ctx.hurt(other);
    },
  },
  goal: {
    touch(e, other, p, ctx) {
      if (!hasTag(other, p.by)) return;
      if (p.action === 'win') ctx.win();
      else if (p.action === 'scene' && p.scene) ctx.goToScene(p.scene);
      else ctx.nextScene();
    },
  },
  spawner: {
    create(e, p, ctx, s) {
      s.alive = [];
      s.elapsed = 0;
      if (!p.template) console.warn(`[TG] Bộ sinh "${e.tg.def.name}" chưa chọn vật thể mẫu.`);
      else if (!ctx.scene3d.defs.has(p.template)) console.error(`[TG] Bộ sinh "${e.tg.def.name}": không tìm thấy vật thể mẫu "${p.template}".`);
    },
    update(e, p, ctx, s) {
      s.elapsed += ctx.dt * 1000;
      if (s.elapsed < p.interval || !p.template) return;
      s.elapsed = 0;
      s.alive = s.alive.filter((x) => !x.tg.dead);
      if (s.alive.length >= p.max) return;
      const spread = p.spread || 0;
      const spawned = ctx.spawn(p.template, e.position.x + (Math.random() - 0.5) * spread, e.position.y, e.position.z + (Math.random() - 0.5) * spread);
      if (spawned) s.alive.push(spawned);
    },
  },
  script: {
    resolve(p, e) {
      const impl = SCRIPTS.behaviors?.[p.name];
      if (!impl) console.error(`[TG] Vật thể "${e.tg.def.name}": không có hành vi "${p.name}" trong src/scripts.js.`);
      return impl;
    },
  },
};

// ---------------------------------------------------------------- màn chơi
class Scene3D {
  constructor(renderer, def) {
    this.renderer = renderer;
    this.def = def;
    this.ending = false;
    this.entities = [];
    this.defs = new Map();
    for (const e of def.entities ?? []) {
      this.defs.set(e.id, e);
      if (e.name && !this.defs.has(e.name)) this.defs.set(e.name, e);
    }
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(def.background ?? '#0b1020');
    if (def.fog !== false) this.scene.fog = new THREE.Fog(def.background ?? '#0b1020', 35, 90);
    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 500);
    this.camera.position.set(0, 12, 18);
    this.camera.lookAt(0, 0, 0);
    this.scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x2a2f45, 1.3));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(12, 25, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, far: 120 });
    this.sun = sun;
    this.scene.add(sun, sun.target);

    this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, -(def.gravity ?? 20), 0) });
    this.world.allowSleep = false;
    const slippery = new CANNON.Material('slippery');
    this.world.defaultContactMaterial.friction = 0.3;
    this.world.addContactMaterial(new CANNON.ContactMaterial(slippery, this.world.defaultMaterial, { friction: 0, restitution: 0 }));
    this.slippery = slippery;
    this.ctx = this.makeContext();
    this.cameraControlled = false;

    (def.entities ?? []).forEach((e) => {
      if (!e.template) this.spawn(e);
    });
    if (def.cameraFollow && def.cameraFollow !== 'auto' && def.cameraFollow !== 'none') this.follow = this.entities.find((e) => e.tg.def.id === def.cameraFollow);
    this.fitStaticCamera();
    try {
      SCRIPTS.onSceneStart?.(this.ctx);
    } catch (err) {
      console.error(err);
    }
  }

  fitStaticCamera() {
    const box = new THREE.Box3();
    for (const e of this.entities) box.expandByObject(e);
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3()).length();
    this.camera.position.set(center.x, center.y + size * 0.55, center.z + size * 0.75);
    this.camera.lookAt(center);
  }

  makeContext() {
    const self = this;
    return {
      scene3d: self,
      scene: self.scene,
      world: self.world,
      camera: self.camera,
      game: GAME,
      state,
      dt: 0,
      time: 0,
      THREE,
      CANNON,
      isDown: (name) => keysDown.has(KEY_CODES[name] ?? name) || (name === 'SHIFT' && keysDown.has('ShiftRight')),
      pressed: (name) => keysDown.has(KEY_CODES[name] ?? name) && !keysPrev.has(KEY_CODES[name] ?? name),
      find: (q) => self.entities.find((e) => !e.tg.dead && (e.tg.def.id === q || e.tg.def.name === q || hasTag(e, q))) ?? null,
      findAll: (tag) => self.entities.filter((e) => !e.tg.dead && hasTag(e, tag)),
      spawn: (idOrName, x, y, z) => {
        const def = self.defs.get(idOrName);
        if (!def) {
          console.error(`[TG] Không tìm thấy vật thể "${idOrName}" để tạo.`);
          return null;
        }
        return self.spawn(def, x, y, z);
      },
      destroy: (e, options) => self.kill(e, options),
      addScore: (n) => {
        state.score += Number(n) || 0;
        updateHud();
      },
      hurt: (e) => self.hurt(e),
      goToScene: (id) => goToScene(id),
      nextScene: () => nextScene(self.def),
      win: () => endGame('win'),
      lose: () => endGame('lose'),
      playSound: (path) => playSound(path),
      random: (min, max) => min + Math.random() * (max - min),
    };
  }

  spawn(def, x = def.x ?? 0, y = def.y ?? 0, z = def.z ?? 0) {
    const look = def.look ?? { kind: 'shape', shape: 'box', color: '#ffffff' };
    const w = Math.max(0.01, def.width ?? 1);
    const h = Math.max(0.01, def.height ?? 1);
    const d = Math.max(0.01, def.depth ?? 1);
    const root = new THREE.Group(); // vị trí (theo vật lý)
    const visual = new THREE.Group(); // hướng nhìn (do hành vi điều khiển)
    const spin = new THREE.Group(); // hiệu ứng xoay / nhấp nhô
    const shaped = new THREE.Group(); // góc xoay đặt trong trình thiết kế
    root.add(visual);
    visual.add(spin);
    spin.add(shaped);
    shaped.rotation.set((def.rx ?? 0) * DEG, (def.ry ?? 0) * DEG, (def.rz ?? 0) * DEG);
    if (look.kind === 'model' && look.asset) {
      loadModel(look.asset).then((model) => {
        if (!model) return;
        const copy = model.clone(true);
        copy.traverse((o) => {
          if (o.isMesh) o.castShadow = o.receiveShadow = true;
        });
        shaped.add(fitModel(THREE, copy, w, h, d));
      });
    } else {
      const geometry = shapeGeometry(THREE, look.shape ?? 'box');
      const mesh = new THREE.Mesh(geometry, makeMaterial(THREE, look));
      mesh.scale.set(...shapeScale(geometry, w, h, d));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      shaped.add(mesh);
    }
    root.position.set(x, y, z);
    root.visible = !def.hidden;
    root.tg = { def, tags: new Set(def.tags ?? []), start: new THREE.Vector3(x, y, z), behaviors: [], dead: false, invulnerableUntil: 0, visual, spin, body: null };
    this.scene.add(root);

    const bodyType = def.body ?? 'none';
    if (bodyType !== 'none') {
      const behaviorTypes = new Set((def.behaviors ?? []).map((b) => b.type));
      const moving = [...behaviorTypes].some((t) => MOVERS.has(t));
      const character = [...behaviorTypes].some((t) => CONTROL.has(t) || MOVERS.has(t));
      const body = new CANNON.Body({
        mass: bodyType === 'dynamic' ? 1 : 0,
        type: bodyType === 'dynamic' ? CANNON.Body.DYNAMIC : moving ? CANNON.Body.KINEMATIC : CANNON.Body.STATIC,
        position: new CANNON.Vec3(x, y, z),
        fixedRotation: bodyType === 'dynamic' && character,
        // Mọi thân phải có vật liệu: thân không có vật liệu khiến cannon-es dùng ma sát mặc định với nhân vật,
        // và nhân vật gần như không đi được.
        material: character ? this.slippery : this.world.defaultMaterial,
        linearDamping: 0.01,
      });
      const shape = look.shape === 'sphere' && Math.abs(w - h) < 0.01 && Math.abs(w - d) < 0.01 ? new CANNON.Sphere(w / 2) : new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2));
      body.addShape(shape);
      if (!character) body.quaternion.setFromEuler((def.rx ?? 0) * DEG, (def.ry ?? 0) * DEG, (def.rz ?? 0) * DEG);
      if (character) shaped.rotation.set(0, 0, 0); // nhân vật luôn đứng thẳng; hướng nhìn do hành vi đặt
      else if (bodyType === 'dynamic') {
        // vật thể lăn tự do (bóng...): góc xoay lấy từ vật lý
        shaped.rotation.set(0, 0, 0);
        root.quaternion.copy(body.quaternion);
      }
      if (bodyType === 'sensor') body.collisionResponse = false;
      if (bodyType === 'dynamic') {
        const bounce = def.bounce ?? 0;
        if (bounce > 0 && !character) {
          body.material = new CANNON.Material(`bounce-${bounce}`);
          this.world.addContactMaterial(new CANNON.ContactMaterial(body.material, this.world.defaultMaterial, { friction: 0.3, restitution: bounce }));
        }
        if (def.gravity === false) body.tg_antiGravity = true;
      }
      body.tg_entity = root;
      this.world.addBody(body);
      root.tg.body = body;
    }

    this.entities.push(root);
    for (const behavior of def.behaviors ?? []) {
      if (!BEHAVIORS[behavior.type]) {
        console.warn(`[TG] Vật thể "${def.name}": không có hành vi "${behavior.type}".`);
        continue;
      }
      const p = behaviorParams(behavior, '3d');
      const impl = behavior.type === 'script' ? IMPL.script.resolve(p, root) : IMPL[behavior.type];
      if (!impl) continue;
      const entry = { type: behavior.type, p, impl, s: {} };
      root.tg.behaviors.push(entry);
      try {
        impl.create?.(root, p, this.ctx, entry.s);
      } catch (err) {
        console.error(err);
      }
    }
    return root;
  }

  setVelocity(e, v) {
    const body = e.tg.body;
    if (body) {
      for (const axis of ['x', 'y', 'z']) if (v[axis] !== undefined) body.velocity[axis] = v[axis];
      return;
    }
    for (const axis of ['x', 'y', 'z']) if (v[axis]) e.position[axis] += v[axis] * this.ctx.dt;
  }

  isGrounded(e) {
    const body = e.tg.body;
    if (!body) return false;
    for (const c of this.world.contacts) {
      if (!c.enabled) continue;
      if (c.bi === body && c.ni.y < -0.5) return true;
      if (c.bj === body && c.ni.y > 0.5) return true;
    }
    return false;
  }

  kill(e, { effect = false } = {}) {
    if (!e || e.tg.dead) return;
    e.tg.dead = true;
    if (e.tg.body) this.world.removeBody(e.tg.body);
    const remove = () => {
      this.scene.remove(e);
      const index = this.entities.indexOf(e);
      if (index >= 0) this.entities.splice(index, 1);
    };
    if (!effect) return remove();
    const start = performance.now();
    const grow = () => {
      const t = (performance.now() - start) / 200;
      if (t >= 1) return remove();
      e.scale.setScalar(1 + t * 0.8);
      requestAnimationFrame(grow);
    };
    grow();
  }

  hurt(e) {
    if (!e || e.tg.dead || e.tg.invulnerableUntil > performance.now() || this.ending) return;
    if (!hasTag(e, 'player')) return this.kill(e, { effect: true });
    state.lives -= 1;
    updateHud();
    if (state.lives <= 0) return endGame('lose');
    const body = e.tg.body;
    const { x, y, z } = e.tg.start;
    if (body) {
      body.position.set(x, y, z);
      body.velocity.set(0, 0, 0);
    }
    e.position.set(x, y, z);
    e.tg.invulnerableUntil = performance.now() + 1500;
  }

  step(dt, time) {
    const ctx = this.ctx;
    ctx.dt = dt;
    ctx.time = time;
    const g = this.world.gravity.y;
    for (const body of this.world.bodies) if (body.tg_antiGravity) body.force.y -= body.mass * g;
    this.world.step(1 / 60, dt, 4);

    for (const e of this.entities) {
      const body = e.tg.body;
      if (!body) continue;
      e.position.copy(body.position);
      if (!body.fixedRotation && body.type === CANNON.Body.DYNAMIC) e.quaternion.copy(body.quaternion);
    }
    // va chạm: mỗi cặp vật thể đang chạm nhau
    const seen = new Set();
    for (const c of this.world.contacts) {
      const a = c.bi.tg_entity;
      const b = c.bj.tg_entity;
      if (!a || !b) continue;
      const key = a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      this.dispatchTouch(a, b);
      this.dispatchTouch(b, a);
    }
    for (const e of [...this.entities]) {
      if (e.tg.dead) continue;
      for (const entry of e.tg.behaviors) {
        if (!entry.impl.update) continue;
        try {
          entry.impl.update(e, entry.p, ctx, entry.s);
        } catch (err) {
          console.error(err);
          entry.impl = { ...entry.impl, update: null };
        }
        if (e.tg.dead) break;
      }
      if (!e.tg.dead && e.position.y < -30) this.hurt(e);
      if (e.tg.invulnerableUntil > performance.now()) e.visible = Math.floor(time / 100) % 2 === 0;
      else if (!e.tg.def.hidden) e.visible = true;
    }
    if (this.follow && !this.cameraControlled) {
      this.camera.position.lerp(new THREE.Vector3(this.follow.position.x, this.follow.position.y + 6, this.follow.position.z + 10), 0.1);
      this.camera.lookAt(this.follow.position);
    }
    const focus = this.follow ?? this.entities.find((e) => hasTag(e, 'player'));
    if (focus) {
      this.sun.position.set(focus.position.x + 12, focus.position.y + 25, focus.position.z + 10);
      this.sun.target.position.copy(focus.position);
    }
    try {
      SCRIPTS.onUpdate?.(ctx, dt);
    } catch (err) {
      console.error(err);
    }
  }

  dispatchTouch(e, other) {
    if (e.tg.dead || other.tg.dead) return;
    for (const entry of e.tg.behaviors) {
      if (!entry.impl.touch) continue;
      try {
        entry.impl.touch(e, other, entry.p, this.ctx, entry.s);
      } catch (err) {
        console.error(err);
      }
      if (e.tg.dead) return;
    }
  }

  dispose() {
    this.scene.traverse((o) => {
      if (o.isMesh) o.material.dispose?.();
    });
  }
}

// ---------------------------------------------------------------- khung game
let renderer;
let current = null;
let hud;
let overlay;
const loader = new GLTFLoader();
const models = new Map();
const audioCache = new Map();

function loadModel(path) {
  if (!models.has(path)) {
    models.set(path, loader.loadAsync(path).then((gltf) => gltf.scene).catch((err) => {
      console.error(`[TG] Không tải được model "${path}": ${err.message ?? err}`);
      return null;
    }));
  }
  return models.get(path);
}

function playSound(path) {
  let audio = audioCache.get(path);
  if (!audio) {
    audio = new Audio(path);
    audioCache.set(path, audio);
  }
  audio.currentTime = 0;
  audio.play().catch(() => {});
}

function updateHud() {
  const parts = [];
  if (GAME.settings.showScore !== false) parts.push(`Điểm: ${state.score}`);
  if (GAME.settings.showLives !== false && GAME.settings.lives > 0) parts.push(`Mạng: ${'♥'.repeat(Math.max(0, state.lives))}`);
  hud.textContent = parts.join('    ');
}

function startScene(id) {
  current?.dispose();
  const def = GAME.scenes.find((s) => s.id === id) ?? GAME.scenes[0];
  current = new Scene3D(renderer, def);
  window.TG_DEBUG.scene = current;
  updateHud();
}

function goToScene(id) {
  if (!current || current.ending) return;
  if (!GAME.scenes.some((s) => s.id === id)) {
    console.error(`[TG] Không có màn chơi "${id}".`);
    return;
  }
  current.ending = true;
  setTimeout(() => startScene(id), 250);
}

function nextScene(def) {
  const next = GAME.scenes[GAME.scenes.indexOf(def) + 1];
  if (next) goToScene(next.id);
  else endGame('win');
}

function endGame(kind) {
  if (!current || current.ending) return;
  current.ending = true;
  const won = kind === 'win';
  overlay.innerHTML = '';
  const title = document.createElement('div');
  title.className = 'tg-title';
  title.textContent = won ? 'Chiến thắng!' : 'Thua rồi!';
  title.style.color = won ? '#ffd166' : '#ff6b6b';
  const score = document.createElement('div');
  score.textContent = `Điểm: ${state.score}`;
  const hint = document.createElement('div');
  hint.className = 'tg-hint';
  hint.textContent = 'Bấm chuột hoặc phím bất kỳ để chơi lại';
  overlay.append(title, score, hint);
  overlay.style.display = 'flex';
  const restart = () => {
    window.removeEventListener('keydown', restart);
    overlay.removeEventListener('pointerdown', restart);
    overlay.style.display = 'none';
    state.score = 0;
    state.lives = GAME.settings.lives ?? 3;
    state.data = {};
    startScene(GAME.settings.startScene);
  };
  setTimeout(() => {
    window.addEventListener('keydown', restart);
    overlay.addEventListener('pointerdown', restart);
  }, 500);
}

async function boot() {
  const response = await fetch(new URL('game.json', document.baseURI), { cache: 'no-store' });
  if (!response.ok) throw new Error('Không tải được game.json');
  GAME = await response.json();
  GAME.settings ??= {};
  GAME.scenes ??= [];
  if (!GAME.scenes.length) throw new Error('game.json chưa có màn chơi nào');
  SCRIPTS = await import(new URL('src/scripts.js', document.baseURI).href).catch((err) => {
    console.error('[TG] Lỗi trong src/scripts.js:', err);
    return {};
  });
  state.lives = GAME.settings.lives ?? 3;
  document.title = GAME.settings.title || document.title;
  if (!GAME.scenes.some((s) => s.id === GAME.settings.startScene)) GAME.settings.startScene = GAME.scenes[0].id;

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  document.body.appendChild(renderer.domElement);
  const style = document.createElement('style');
  style.textContent = `
    .tg-hud { position: fixed; left: 18px; top: 12px; color: #fff; font: 600 24px system-ui, sans-serif; text-shadow: 0 2px 4px #000, 0 0 2px #000; pointer-events: none; }
    .tg-overlay { position: fixed; inset: 0; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 14px; background: rgba(0,0,0,.6); color: #fff; font: 30px system-ui, sans-serif; cursor: pointer; }
    .tg-title { font-size: 56px; font-weight: 700; text-shadow: 0 3px 6px #000; }
    .tg-hint { font-size: 20px; color: #c7d3e3; }`;
  document.head.append(style);
  hud = Object.assign(document.createElement('div'), { className: 'tg-hud' });
  overlay = Object.assign(document.createElement('div'), { className: 'tg-overlay' });
  document.body.append(hud, overlay);

  window.addEventListener('keydown', (e) => {
    keysDown.add(e.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => keysDown.delete(e.code));
  window.addEventListener('blur', () => keysDown.clear());
  window.addEventListener('resize', () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (current) {
      current.camera.aspect = window.innerWidth / window.innerHeight;
      current.camera.updateProjectionMatrix();
    }
  });

  window.TG_DEBUG = { state, scene: null, THREE, CANNON };
  startScene(GAME.settings.startScene);
  const timer = new THREE.Timer();
  renderer.setAnimationLoop((time) => {
    timer.update(time);
    const dt = Math.min(timer.getDelta(), 0.05);
    if (current && !current.ending) current.step(dt, time);
    if (current) {
      current.camera.aspect = window.innerWidth / window.innerHeight;
      current.camera.updateProjectionMatrix();
      renderer.render(current.scene, current.camera);
    }
    keysPrev.clear();
    for (const code of keysDown) keysPrev.add(code);
  });
}

boot().catch((err) => console.error('[TG] Không khởi động được game:', err));
