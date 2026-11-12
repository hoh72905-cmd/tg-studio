// TG Studio - runtime 2D (dựa trên Phaser 3).
// Đọc game.json (do trình thiết kế kéo thả tạo ra) và dựng game từ các vật thể + hành vi.
// File này thuộc engine (lib/ chỉ đọc). Logic riêng của từng game nằm trong src/scripts.js.
import { BEHAVIORS, behaviorParams } from './catalog.js';

const Phaser = window.Phaser;
const KEYS = 'W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE,X,Z,J,K,ENTER,SHIFT';
const state = { score: 0, lives: 3, data: {} };
let GAME = null;
let SCRIPTS = {};

const colorInt = (hex, fallback = 0xffffff) => {
  const match = /^#?([0-9a-f]{6})$/i.exec(String(hex ?? ''));
  return match ? parseInt(match[1], 16) : fallback;
};
const tagsOf = (e) => e?.tg?.tags ?? new Set();
const hasTag = (e, tag) => Boolean(tag) && tagsOf(e).has(tag);

function shapeTexture(scene, shape, width, height, color) {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const key = `tg-shape:${shape}:${w}x${h}:${color}`;
  if (scene.textures.exists(key)) return key;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(colorInt(color));
  switch (shape) {
    case 'ellipse':
      g.fillEllipse(w / 2, h / 2, w, h);
      break;
    case 'triangle':
      g.fillTriangle(w / 2, 0, w, h, 0, h);
      break;
    case 'roundrect':
      g.fillRoundedRect(0, 0, w, h, Math.min(w, h) * 0.25);
      break;
    case 'star': {
      const points = [];
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 0.5 : 0.22;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        points.push(new Phaser.Geom.Point(w / 2 + Math.cos(a) * r * w, h / 2 + Math.sin(a) * r * h));
      }
      g.fillPoints(points, true);
      break;
    }
    default:
      g.fillRect(0, 0, w, h);
  }
  g.generateTexture(key, w, h);
  g.destroy();
  return key;
}

const isStatic = (body) => body && body.physicsType === Phaser.Physics.Arcade.STATIC_BODY;

/** Đặt vận tốc cho vật thể, dù nó có thân vật lý động, tĩnh, hay không có thân. */
function setVelocity(e, vx, vy, dt) {
  const body = e.body;
  if (body && !isStatic(body)) {
    body.moves = true;
    if (vx !== null) body.setVelocityX(vx);
    if (vy !== null) body.setVelocityY(vy);
    return;
  }
  if (vx) e.x += vx * dt;
  if (vy) e.y += vy * dt;
  if (body) body.updateFromGameObject();
}
function velocityOf(e) {
  if (e.body && !isStatic(e.body)) return { x: e.body.velocity.x, y: e.body.velocity.y };
  return e.tg?.lastVelocity ?? { x: 0, y: 0 };
}

// ---------------------------------------------------------------- hành vi
const IMPL = {
  platformer: {
    create(e) {
      e.tg.controlled = true;
    },
    update(e, p, ctx, s) {
      const left = ctx.isDown('LEFT') || ctx.isDown('A');
      const right = ctx.isDown('RIGHT') || ctx.isDown('D');
      const dir = Number(right) - Number(left);
      setVelocity(e, dir * p.speed, null, ctx.dt);
      if (dir) e.setFlipX?.(dir < 0);
      const body = e.body;
      const onGround = body && (body.blocked.down || body.touching.down);
      if (onGround) s.jumps = 0;
      if (ctx.pressed('UP') || ctx.pressed('W') || ctx.pressed('SPACE')) {
        if (onGround || (p.doubleJump && s.jumps < 2)) {
          setVelocity(e, null, -p.jump, ctx.dt);
          s.jumps = onGround ? 1 : s.jumps + 1;
        }
      }
    },
  },
  topdown: {
    create(e) {
      e.tg.controlled = true;
      e.body?.setAllowGravity?.(false);
    },
    update(e, p, ctx) {
      let x = Number(ctx.isDown('RIGHT') || ctx.isDown('D')) - Number(ctx.isDown('LEFT') || ctx.isDown('A'));
      let y = Number(ctx.isDown('DOWN') || ctx.isDown('S')) - Number(ctx.isDown('UP') || ctx.isDown('W'));
      if (x && y) {
        x *= Math.SQRT1_2;
        y *= Math.SQRT1_2;
      }
      setVelocity(e, x * p.speed, y * p.speed, ctx.dt);
      if (x) e.tg.facing = x < 0 ? -1 : 1;
    },
  },
  patrol: {
    create(e, p, ctx, s) {
      s.origin = { x: e.x, y: e.y };
      s.dir = 1;
      if (p.axis === 'y') e.body?.setAllowGravity?.(false);
    },
    update(e, p, ctx, s) {
      const axis = p.axis === 'y' ? 'y' : 'x';
      const half = p.distance / 2;
      const pos = e[axis];
      const blocked = e.body?.blocked;
      if (pos > s.origin[axis] + half || (axis === 'x' ? blocked?.right : blocked?.down)) s.dir = -1;
      else if (pos < s.origin[axis] - half || (axis === 'x' ? blocked?.left : blocked?.up)) s.dir = 1;
      if (axis === 'x') {
        setVelocity(e, s.dir * p.speed, null, ctx.dt);
        e.setFlipX?.(s.dir < 0);
      } else {
        setVelocity(e, null, s.dir * p.speed, ctx.dt);
      }
    },
  },
  chase: {
    update(e, p, ctx) {
      let best = null;
      let bestDistance = p.range;
      for (const other of ctx.findAll(p.target)) {
        if (other === e) continue;
        const d = Phaser.Math.Distance.Between(e.x, e.y, other.x, other.y);
        if (d <= bestDistance) {
          best = other;
          bestDistance = d;
        }
      }
      const usesGravity = e.body && !isStatic(e.body) && e.body.allowGravity && ctx.scene.physics.world.gravity.y > 0;
      if (!best || bestDistance < 2) {
        setVelocity(e, 0, usesGravity ? null : 0, ctx.dt);
        return;
      }
      const angle = Phaser.Math.Angle.Between(e.x, e.y, best.x, best.y);
      if (usesGravity) {
        setVelocity(e, Math.sign(best.x - e.x) * p.speed, null, ctx.dt);
      } else {
        setVelocity(e, Math.cos(angle) * p.speed, Math.sin(angle) * p.speed, ctx.dt);
      }
      e.setFlipX?.(best.x < e.x);
    },
  },
  move: {
    create(e, p) {
      if (e.body && !isStatic(e.body)) {
        e.body.setAllowGravity(false);
        if (p.destroyOutside) e.body.setCollideWorldBounds(false);
      }
    },
    update(e, p, ctx) {
      setVelocity(e, p.vx, p.vy, ctx.dt);
      if (p.destroyOutside) {
        const bounds = ctx.scene.physics.world.bounds;
        const m = 200;
        if (e.x < bounds.x - m || e.x > bounds.right + m || e.y < bounds.y - m || e.y > bounds.bottom + m) ctx.destroy(e);
      }
    },
  },
  rotate: {
    update(e, p, ctx) {
      e.angle += p.speed * ctx.dt;
    },
  },
  float: {
    create(e, p, ctx) {
      ctx.scene.tweens.add({ targets: e, y: e.y - p.distance, duration: p.duration, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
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
      if (!hasTag(other, p.by) || e.tg.dead) return;
      if (p.stompable && other.body && e.body) {
        const falling = other.body.velocity.y > 0;
        const above = other.body.bottom <= e.body.top + Math.max(10, e.body.height * 0.35);
        if (falling && above) {
          ctx.destroy(e, { effect: true });
          ctx.addScore(p.stompScore);
          other.body.setVelocityY(-380);
          return;
        }
      }
      ctx.hurt(other);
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
  shooter: {
    create(e, p, ctx, s) {
      s.last = -Infinity;
    },
    update(e, p, ctx, s) {
      if (!ctx.isDown(p.key) || ctx.time - s.last < p.cooldown) return;
      s.last = ctx.time;
      let dx = 0;
      let dy = 0;
      if (p.direction === 'up') dy = -1;
      else if (p.direction === 'down') dy = 1;
      else if (p.direction === 'left') dx = -1;
      else if (p.direction === 'right') dx = 1;
      else dx = (e.flipX || e.tg.facing === -1) ? -1 : 1;
      ctx.scene.fireBullet(e, dx, dy, p);
    },
  },
  spawner: {
    create(e, p, ctx, s) {
      s.alive = [];
      if (!p.template) console.warn(`[TG] Bộ sinh "${e.tg.def.name}" chưa chọn vật thể mẫu.`);
      else if (!ctx.scene.defs.has(p.template)) console.error(`[TG] Bộ sinh "${e.tg.def.name}": không tìm thấy vật thể mẫu "${p.template}".`);
      s.timer = ctx.scene.time.addEvent({
        delay: p.interval,
        loop: true,
        callback: () => {
          s.alive = s.alive.filter((x) => x.active && !x.tg.dead);
          if (!p.template || s.alive.length >= p.max || e.tg.dead) return;
          const spread = p.spread || 0;
          const x = e.x + (Math.random() - 0.5) * spread;
          const spawned = ctx.spawn(p.template, x, e.y);
          if (spawned) s.alive.push(spawned);
        },
      });
    },
  },
  script: {
    resolve(p, e) {
      const impl = SCRIPTS.behaviors?.[p.name];
      if (!impl) console.error(`[TG] Vật thể "${e.tg.def.name}": không có hành vi "${p.name}" trong src/scripts.js (export const behaviors = { ${p.name}: {...} }).`);
      return impl;
    },
  },
};

// ---------------------------------------------------------------- màn chơi
class Play extends Phaser.Scene {
  constructor() {
    super('play');
  }

  init(data) {
    this.def = GAME.scenes.find((s) => s.id === data?.sceneId) ?? GAME.scenes[0];
    this.ending = false;
  }

  preload() {
    const images = new Set();
    const sheets = new Map();
    const sounds = new Set();
    for (const e of this.def.entities ?? []) {
      const look = e.look ?? {};
      if (look.kind === 'image' && look.asset) images.add(look.asset);
      if (look.kind === 'sprite' && look.asset) sheets.set(look.asset, look);
      for (const behavior of e.behaviors ?? []) {
        const spec = BEHAVIORS[behavior.type];
        for (const [key, param] of Object.entries(spec?.params ?? {})) {
          if (param.type === 'sound' && behavior[key]) sounds.add(behavior[key]);
        }
      }
    }
    for (const path of images) if (!this.textures.exists(path)) this.load.image(path, path);
    for (const [path, look] of sheets) {
      if (!this.textures.exists(path)) this.load.spritesheet(path, path, { frameWidth: look.frameWidth, frameHeight: look.frameHeight });
    }
    for (const path of sounds) if (!this.cache.audio.exists(path)) this.load.audio(path, path);
    this.load.on('loaderror', (file) => console.error(`[TG] Không tải được file "${file.src}"`));
  }

  create() {
    const def = this.def;
    const width = def.width ?? GAME.settings.width;
    const height = def.height ?? GAME.settings.height;
    const gravity = def.gravity ?? 0;
    this.physics.resume();
    this.physics.world.setBounds(0, 0, width, height);
    // Có trọng lực thì đáy màn để mở: rơi xuống vực là mất mạng.
    this.physics.world.setBoundsCollision(true, true, true, gravity <= 0);
    this.physics.world.gravity.y = gravity;
    this.cameras.main.setBounds(0, 0, width, height);
    this.cameras.main.setBackgroundColor(def.background ?? '#000000');

    this.solids = this.physics.add.staticGroup();
    this.movers = this.physics.add.group();
    this.sensors = this.physics.add.group();
    this.bullets = this.physics.add.group();
    this.entities = [];
    this.defs = new Map();
    for (const e of def.entities ?? []) {
      this.defs.set(e.id, e);
      if (e.name && !this.defs.has(e.name)) this.defs.set(e.name, e);
    }
    this.prevKeys = new Map();
    this.keys = this.input.keyboard.addKeys(KEYS);
    this.ctx = this.makeContext();

    (def.entities ?? []).forEach((e, index) => {
      if (!e.template) this.spawn(e, undefined, undefined, index);
    });

    this.physics.add.collider(this.movers, this.solids);
    this.physics.add.overlap(this.movers, this.sensors, (a, b) => this.touch(a, b));
    this.physics.add.overlap(this.movers, this.movers, (a, b) => this.touch(a, b));
    this.physics.add.collider(this.bullets, this.solids, (bullet) => bullet.destroy());
    const hit = (bullet, target) => {
      if (!bullet.active || !target.active || target.tg?.dead || target === bullet.tg.owner) return;
      if (!hasTag(target, bullet.tg.target)) return;
      bullet.destroy();
      this.ctx.destroy(target, { effect: true });
      this.ctx.addScore(bullet.tg.score);
    };
    this.physics.add.overlap(this.bullets, this.movers, hit);
    this.physics.add.overlap(this.bullets, this.sensors, hit);

    const follow = def.cameraFollow === 'none' ? null
      : (def.cameraFollow && def.cameraFollow !== 'auto' ? this.entities.find((e) => e.tg.def.id === def.cameraFollow)
        : this.entities.find((e) => hasTag(e, 'player')));
    if (follow) this.cameras.main.startFollow(follow, true, 0.12, 0.12);

    const hudStyle = { fontFamily: 'system-ui, sans-serif', fontSize: '24px', color: '#ffffff', stroke: '#000000', strokeThickness: 4 };
    this.hud = this.add.text(16, 12, '', hudStyle).setScrollFactor(0).setDepth(1e6);
    this.updateHud();

    try {
      SCRIPTS.onSceneStart?.(this.ctx);
    } catch (err) {
      console.error(err);
    }
  }

  makeContext() {
    const scene = this;
    return {
      scene,
      game: GAME,
      state,
      dt: 0,
      time: 0,
      isDown: (name) => Boolean(scene.keys[name]?.isDown),
      pressed: (name) => Boolean(scene.keys[name]?.isDown) && !scene.prevKeys.get(name),
      find: (query) => scene.entities.find((e) => !e.tg.dead && (e.tg.def.id === query || e.tg.def.name === query || hasTag(e, query))) ?? null,
      findAll: (tag) => scene.entities.filter((e) => !e.tg.dead && hasTag(e, tag)),
      spawn: (idOrName, x, y) => {
        const def = scene.defs.get(idOrName);
        if (!def) {
          console.error(`[TG] Không tìm thấy vật thể "${idOrName}" để tạo.`);
          return null;
        }
        return scene.spawn(def, x, y);
      },
      destroy: (e, options) => scene.kill(e, options),
      addScore: (n) => {
        state.score += Number(n) || 0;
        scene.updateHud();
      },
      hurt: (e) => scene.hurt(e),
      goToScene: (id) => scene.goToScene(id),
      nextScene: () => scene.nextScene(),
      win: () => scene.endGame('win'),
      lose: () => scene.endGame('lose'),
      playSound: (path) => {
        if (scene.cache.audio.exists(path)) scene.sound.play(path);
      },
      random: (min, max) => Phaser.Math.FloatBetween(min, max),
    };
  }

  /** Tạo một vật thể trong game từ định nghĩa trong game.json. */
  spawn(def, x = def.x, y = def.y, depth) {
    const look = def.look ?? { kind: 'shape', shape: 'rect', color: '#ffffff' };
    const width = Math.max(1, def.width ?? 32);
    const height = Math.max(1, def.height ?? 32);
    let obj;
    if (look.kind === 'text') {
      obj = this.add.text(x, y, String(look.text ?? ''), {
        fontFamily: look.font ?? 'system-ui, sans-serif',
        fontSize: `${look.fontSize ?? 24}px`,
        color: look.color ?? '#ffffff',
        align: 'center',
      }).setOrigin(0.5);
    } else if ((look.kind === 'image' || look.kind === 'sprite') && look.asset && this.textures.exists(look.asset)) {
      obj = look.kind === 'sprite' ? this.add.sprite(x, y, look.asset, look.startFrame ?? 0) : this.add.image(x, y, look.asset);
      if (look.kind === 'sprite') this.setupAnimation(obj, look);
      if (look.kind === 'sprite' && look.directions) obj.tg_dirs = look.directions; // khung cho từng hướng: up/down/left/right
      if (look.pixelated !== false && look.kind === 'sprite') this.textures.get(look.asset).setFilter(Phaser.Textures.FilterMode.NEAREST);
      obj.setDisplaySize(width, height);
      obj.setFlipX(Boolean(look.flipX));
    } else {
      if (look.kind === 'image' || look.kind === 'sprite') console.error(`[TG] Vật thể "${def.name}": thiếu ảnh "${look.asset}".`);
      obj = this.add.image(x, y, shapeTexture(this, look.shape ?? 'rect', width, height, look.color ?? '#ffffff'));
    }
    obj.setAngle(def.rotation ?? 0);
    obj.setAlpha(look.opacity ?? 1);
    if (def.hidden) obj.setVisible(false);
    obj.setDepth(depth ?? (this.defIndex(def) ?? this.entities.length));

    obj.tg = {
      def,
      tags: new Set(def.tags ?? []),
      start: { x, y },
      behaviors: [],
      dead: false,
      invulnerableUntil: 0,
      facing: 1,
    };

    const body = def.body ?? 'none';
    if (body === 'static') {
      this.solids.add(obj);
      obj.body.updateFromGameObject();
    } else if (body === 'dynamic') {
      this.movers.add(obj);
      obj.body.setAllowGravity(def.gravity !== false);
      obj.body.setBounce(def.bounce ?? 0);
      obj.body.setCollideWorldBounds(def.stayInWorld !== false);
    } else if (body === 'sensor') {
      this.sensors.add(obj);
      obj.body.setAllowGravity(false);
      obj.body.setImmovable(true);
      obj.body.moves = false;
    }

    this.entities.push(obj);
    obj.once('destroy', () => {
      const index = this.entities.indexOf(obj);
      if (index >= 0) this.entities.splice(index, 1);
    });

    for (const behavior of def.behaviors ?? []) {
      if (!BEHAVIORS[behavior.type]) {
        console.warn(`[TG] Vật thể "${def.name}": không có hành vi "${behavior.type}".`);
        continue;
      }
      const p = behaviorParams(behavior, '2d');
      const impl = behavior.type === 'script' ? IMPL.script.resolve(p, obj) : IMPL[behavior.type];
      if (!impl) continue;
      const entry = { type: behavior.type, p, impl, s: {} };
      obj.tg.behaviors.push(entry);
      try {
        impl.create?.(obj, p, this.ctx, entry.s);
      } catch (err) {
        console.error(err);
      }
    }
    return obj;
  }

  defIndex(def) {
    const index = (this.def.entities ?? []).indexOf(def);
    return index >= 0 ? index : null;
  }

  setupAnimation(sprite, look) {
    const start = look.startFrame ?? 0;
    const frames = Math.max(1, look.frames ?? 1);
    const key = `${look.asset}#${start}+${frames}@${look.fps ?? 8}`;
    if (frames > 1 && !this.anims.exists(key)) {
      this.anims.create({ key, frames: this.anims.generateFrameNumbers(look.asset, { start, end: start + frames - 1 }), frameRate: look.fps ?? 8, repeat: -1 });
    }
    sprite.tg_anim = frames > 1 ? { key, mode: look.animate ?? 'moving', start } : null;
    if (sprite.tg_anim?.mode === 'always') sprite.play(key);
  }

  touch(a, b) {
    this.dispatchTouch(a, b);
    this.dispatchTouch(b, a);
  }

  dispatchTouch(e, other) {
    if (!e.active || e.tg?.dead || !other.active || other.tg?.dead) return;
    for (const entry of e.tg.behaviors) {
      if (!entry.impl.touch) continue;
      try {
        entry.impl.touch(e, other, entry.p, this.ctx, entry.s);
      } catch (err) {
        console.error(err);
      }
      if (!e.active || e.tg.dead) return;
    }
  }

  fireBullet(owner, dx, dy, p) {
    const bullet = this.add.image(owner.x + dx * (owner.displayWidth / 2), owner.y + dy * (owner.displayHeight / 2), shapeTexture(this, 'ellipse', 10, 10, p.color));
    bullet.setDepth(owner.depth);
    this.bullets.add(bullet);
    bullet.body.setAllowGravity(false);
    bullet.body.setVelocity(dx * p.speed, dy * p.speed);
    bullet.tg = { owner, target: p.target, score: p.score, tags: new Set(['bullet']) };
  }

  kill(e, { effect = false } = {}) {
    if (!e?.active || e.tg?.dead) return;
    e.tg.dead = true;
    if (e.body) e.body.enable = false;
    for (const entry of e.tg.behaviors) entry.s.timer?.remove();
    if (!effect) {
      e.destroy();
      return;
    }
    this.tweens.killTweensOf(e);
    this.tweens.add({ targets: e, scale: e.scale * 1.6, alpha: 0, duration: 180, onComplete: () => e.destroy() });
  }

  hurt(e) {
    if (!e?.active || e.tg.dead || e.tg.invulnerableUntil > this.time.now || this.ending) return;
    if (!hasTag(e, 'player')) {
      this.kill(e, { effect: true });
      return;
    }
    state.lives -= 1;
    this.updateHud();
    this.cameras.main.shake(160, 0.01);
    if (state.lives <= 0) {
      this.endGame('lose');
      return;
    }
    const { x, y } = e.tg.start;
    if (e.body && !isStatic(e.body)) e.body.reset(x, y);
    else e.setPosition(x, y);
    e.tg.invulnerableUntil = this.time.now + 1500;
    this.tweens.add({ targets: e, alpha: 0.25, yoyo: true, repeat: 5, duration: 120, onComplete: () => e.active && e.setAlpha(e.tg.def.look?.opacity ?? 1) });
  }

  goToScene(id) {
    if (this.ending) return;
    if (!GAME.scenes.some((s) => s.id === id)) {
      console.error(`[TG] Không có màn chơi "${id}".`);
      return;
    }
    this.ending = true;
    this.cameras.main.fadeOut(250);
    this.time.delayedCall(260, () => this.scene.restart({ sceneId: id }));
  }

  nextScene() {
    const index = GAME.scenes.indexOf(this.def);
    const next = GAME.scenes[index + 1];
    if (next) this.goToScene(next.id);
    else this.endGame('win');
  }

  endGame(kind) {
    if (this.ending) return;
    this.ending = true;
    this.physics.pause();
    this.scene.launch('message', { kind });
  }

  updateHud() {
    const parts = [];
    if (GAME.settings.showScore !== false) parts.push(`Điểm: ${state.score}`);
    if (GAME.settings.showLives !== false && GAME.settings.lives > 0) parts.push(`Mạng: ${'♥'.repeat(Math.max(0, state.lives))}`);
    this.hud?.setText(parts.join('    '));
  }

  update(time, delta) {
    if (this.ending) return;
    const ctx = this.ctx;
    ctx.dt = Math.min(delta, 50) / 1000;
    ctx.time = time;
    const worldBottom = this.physics.world.bounds.bottom;
    for (const e of [...this.entities]) {
      if (!e.active || e.tg.dead) continue;
      for (const entry of e.tg.behaviors) {
        if (!entry.impl.update) continue;
        try {
          entry.impl.update(e, entry.p, ctx, entry.s);
        } catch (err) {
          console.error(err);
          entry.impl = { ...entry.impl, update: null }; // tránh báo cùng một lỗi mỗi khung hình
        }
        if (!e.active || e.tg.dead) break;
      }
      if (!e.active || e.tg.dead) continue;
      if (e.y > worldBottom + 150) this.hurt(e);
      if (e.tg_dirs) {
        // Nhân vật 4 hướng: đổi khung theo hướng đang đi, đứng yên thì giữ hướng cuối.
        const v = velocityOf(e);
        if (Math.abs(v.x) > 5 || Math.abs(v.y) > 5) {
          const dir = Math.abs(v.x) > Math.abs(v.y) ? (v.x < 0 ? 'left' : 'right') : v.y < 0 ? 'up' : 'down';
          if (e.tg_dirs[dir] !== undefined) e.setFrame(e.tg_dirs[dir]);
        }
        e.setFlipX(false);
      } else if (e.tg_anim?.mode === 'moving') {
        const v = velocityOf(e);
        const moving = Math.abs(v.x) > 5 || Math.abs(v.y) > 5;
        if (moving && !e.anims.isPlaying) e.play(e.tg_anim.key);
        else if (!moving && e.anims.isPlaying) {
          e.anims.stop();
          e.setFrame(e.tg_anim.start);
        }
      }
    }
    for (const bullet of this.bullets.getChildren().slice()) {
      const bounds = this.physics.world.bounds;
      if (bullet.x < bounds.x - 50 || bullet.x > bounds.right + 50 || bullet.y < bounds.y - 50 || bullet.y > bounds.bottom + 50) bullet.destroy();
    }
    try {
      SCRIPTS.onUpdate?.(ctx, ctx.dt);
    } catch (err) {
      console.error(err);
    }
    for (const name of KEYS.split(',')) this.prevKeys.set(name, Boolean(this.keys[name]?.isDown));
  }
}

class Message extends Phaser.Scene {
  constructor() {
    super('message');
  }

  create(data) {
    const { width, height } = this.scale;
    this.add.rectangle(0, 0, width, height, 0x000000, 0.65).setOrigin(0);
    const won = data?.kind === 'win';
    this.add.text(width / 2, height / 2 - 60, won ? 'Chiến thắng!' : 'Thua rồi!', { fontFamily: 'system-ui, sans-serif', fontSize: '56px', color: won ? '#ffd166' : '#ff6b6b', stroke: '#000', strokeThickness: 6 }).setOrigin(0.5);
    this.add.text(width / 2, height / 2 + 10, `Điểm: ${state.score}`, { fontFamily: 'system-ui, sans-serif', fontSize: '30px', color: '#ffffff' }).setOrigin(0.5);
    this.add.text(width / 2, height / 2 + 70, 'Bấm chuột hoặc phím bất kỳ để chơi lại', { fontFamily: 'system-ui, sans-serif', fontSize: '20px', color: '#c7d3e3' }).setOrigin(0.5);
    const restart = () => {
      state.score = 0;
      state.lives = GAME.settings.lives ?? 3;
      state.data = {};
      this.scene.stop();
      this.scene.get('play').scene.restart({ sceneId: GAME.settings.startScene });
    };
    this.time.delayedCall(500, () => {
      this.input.once('pointerdown', restart);
      this.input.keyboard.once('keydown', restart);
    });
  }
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

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: GAME.settings.width ?? 960,
    height: GAME.settings.height ?? 540,
    backgroundColor: '#000000',
    pixelArt: Boolean(GAME.settings.pixelArt),
    banner: false,
    physics: { default: 'arcade', arcade: { debug: Boolean(GAME.settings.debugPhysics) } },
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: [],
  });
  // Để soi trạng thái game trong console khi gỡ lỗi: TG_DEBUG.scene.entities, TG_DEBUG.state...
  window.TG_DEBUG = { game, state, get scene() { return game.scene.getScene('play'); } };
  game.scene.add('play', Play, false);
  game.scene.add('message', Message, false);
  const start = GAME.scenes.some((s) => s.id === GAME.settings.startScene) ? GAME.settings.startScene : GAME.scenes[0].id;
  GAME.settings.startScene = start;
  game.scene.start('play', { sceneId: start });
}

boot().catch((err) => console.error('[TG] Không khởi động được game:', err));
