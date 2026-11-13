// Mã tự viết của người làm game (project.code) - "Xưởng mã" trong trình biên tập.
// Mỗi phần của game có một file mã: game, nhân vật, vùng đất, kẻ địch, kỹ năng, ô cơ chế bản đồ, hiệu ứng, thông số lõi.
// File khai báo các hàm "móc sự kiện" (start, update, kill, hurt...) - game gọi chúng kèm đối tượng `tg` để điều khiển game.
import { sfx } from './audio.js';
import { userSprite } from './custom.js';
import { input } from './input.js';
import { CORE, CORE_DEFAULTS } from './player.js';
import { project } from './project.js';
import { CUSTOM_TILES, CUSTOM_TILE_PROPS, MECHANICS } from './mapmech.js';

const T = 16;
/** Ký hiệu ô cơ chế tự tạo trên bản đồ (người làm game đặt tên, màu, viết mã cho từng ô). */
export const CUSTOM_TILE_CHARS = CUSTOM_TILES;

/** Loại file theo đường dẫn. */
export function kindOf(path) {
  if (path === 'core.js') return 'core';
  if (path === 'hero.js') return 'hero';
  const m = /^(game|biome|enemy|skill|tile|fx)\//.exec(path);
  return m ? m[1] : 'game';
}
/** Các hàm móc sự kiện mỗi loại file dùng được. */
export const HOOKS = {
  game: ['start', 'update', 'kill', 'hurt', 'jump', 'attack', 'skill', 'gold', 'lowhp', 'boss', 'lever', 'key', 'interact', 'finish', 'event'],
  hero: ['start', 'update', 'kill', 'hurt', 'jump', 'attack', 'skill', 'gold', 'lowhp', 'interact', 'finish'],
  biome: ['start', 'update', 'kill', 'hurt', 'gold', 'lever', 'key', 'interact', 'finish', 'event'],
  enemy: ['spawn', 'update', 'hit', 'die'],
  skill: ['use'],
  tile: ['start', 'touch', 'leave', 'update', 'use'],
  fx: ['effect'],
  core: ['core'],
};
const NAMES = [...new Set(Object.values(HOOKS).flat())];

/** Các file đang bật. */
export function codeFiles(p = project()) {
  return Object.entries(p.code?.files ?? {}).filter(([, f]) => f && f.on !== false && typeof f.code === 'string' && f.code.trim()).map(([path, f]) => ({ path, code: f.code }));
}

// ---- dịch mã: chặn vòng lặp vô hạn, số dòng báo lỗi đúng với trình soạn
const LOOP_LIMIT = 2_000_000;
/** Chèn bộ đếm vào đầu thân vòng lặp (giữ nguyên số dòng). */
export const guardLoops = (code) => code.replace(/\b(while|for)(\s*\([^()]*(?:\([^()]*\)[^()]*)*\))\s*\{/g, '$1$2 { __g();').replace(/\bdo\s*\{/g, 'do { __g();');
let lineOffset = null;
function getLineOffset() {
  if (lineOffset !== null) return lineOffset;
  try {
    new Function('tg', 'Phaser', '__g', 'throw new Error("x")\n//# sourceURL=tg-code/__probe.js')();
  } catch (e) {
    const m = String(e.stack).match(/__probe\.js:(\d+)/);
    lineOffset = m ? Number(m[1]) - 1 : 2;
  }
  return lineOffset;
}
/** Dòng lỗi trong file (đếm từ 1) lấy từ stack. */
export function errorLine(err, path) {
  const esc = path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = String(err?.stack ?? '').match(new RegExp(`tg-code/${esc}:(\\d+):(\\d+)`));
  return m ? { line: Number(m[1]) - getLineOffset(), col: Number(m[2]) } : null;
}

/** Gửi lỗi / dòng in ra về trình biên tập (khung chơi thử) để hiện trong Xưởng mã. */
function post(msg) {
  try {
    if (window.parent !== window) window.parent.postMessage({ type: 'tg-code', ...msg }, '*');
  } catch {
    // không có trình biên tập
  }
}

/** Đặt lại thông số lõi về mặc định (gọi đầu mỗi lượt chơi). */
export function resetCore() {
  Object.assign(CORE, CORE_DEFAULTS);
}

const hex = (c) => (typeof c === 'number' ? c : parseInt(String(c ?? '#ffffff').replace('#', '').padEnd(6, '0').slice(0, 6), 16) || 0);

/** Bật / tắt ô đặc trên lớp va chạm (giống cơ chế khối công tắc). */
export function setSolid(scene, x, y, on) {
  const grid = scene.level?.grid;
  if (!grid?.[y] || x < 0 || x >= (grid[y].length ?? 0)) return;
  const set = (ch) => {
    if (Array.isArray(grid[y])) grid[y][x] = ch;
    else grid[y] = grid[y].slice(0, x) + ch + grid[y].slice(x + 1);
  };
  if (on) {
    const t = scene.ground.putTileAt(1, x, y);
    t.setCollision(true, true, true, true);
    t.setVisible(false);
    set('#');
  } else {
    scene.ground.removeTileAt(x, y);
    set('.');
  }
}

/**
 * Tạo bộ chạy mã cho một lượt chơi. Trả về null nếu dự án không có mã.
 * scene: GameScene / TopdownScene.
 */
export function createScripts(scene) {
  const files = codeFiles();
  if (!files.length && !Object.keys(project().code?.tiles ?? {}).length) return null;
  const errors = new Set();
  let shownErrors = 0;
  let loopCount = 0;
  const guard = () => {
    if (++loopCount > LOOP_LIMIT) throw new Error('Vòng lặp chạy quá lâu (có thể lặp vô hạn) - kiểm tra điều kiện dừng của while / for.');
  };
  const report = (path, err, hook) => {
    const loc = errorLine(err, path);
    const message = String(err?.message ?? err);
    const key = `${path}|${loc?.line}|${message}`;
    if (errors.has(key)) return;
    errors.add(key);
    console.warn(`Lỗi mã ${path}${loc ? ` dòng ${loc.line}` : ''}${hook ? ` (hàm ${hook})` : ''}:`, err);
    window.TG_CODE_ERRORS = [...(window.TG_CODE_ERRORS ?? []), { path, line: loc?.line ?? null, message, hook }];
    post({ kind: 'error', path, line: loc?.line ?? null, col: loc?.col ?? null, message, hook });
    if (shownErrors++ < 3) scene.toast?.(`⚠ Lỗi mã ${path}${loc ? ` dòng ${loc.line}` : ''}: ${message}`);
  };

  // ---------------------------------------------------------------- đối tượng tg (API cho mã)
  const st = { time: 0, dt: 0, timers: [], speedMul: 1, cells: [], wraps: new WeakMap() };
  const pl = () => scene.player;
  const wrapEnemy = (e) => {
    if (!e) return null;
    if (st.wraps.has(e)) return st.wraps.get(e);
    const b = () => e.body?.body;
    const w = {
      raw: e,
      data: {},
      get id() { return e.id; },
      get name() { return e.def?.name ?? e.id; },
      get boss() { return Boolean(e.boss); },
      get dead() { return Boolean(e.dead); },
      get x() { return e.x; },
      get y() { return e.y; },
      set x(v) { b()?.reset(v, e.y); },
      set y(v) { b()?.reset(e.x, v); },
      get vx() { return b()?.velocity.x ?? 0; },
      get vy() { return b()?.velocity.y ?? 0; },
      set vx(v) { b()?.setVelocityX(v); },
      set vy(v) { b()?.setVelocityY(v); },
      get hp() { return e.hp; },
      set hp(v) { e.hp = Math.min(e.maxHp ?? v, v); if (e.hp <= 0 && !e.dead) e.die(); },
      get maxHp() { return e.maxHp; },
      set maxHp(v) { e.maxHp = Math.max(1, v); },
      get damage() { return e.damage; },
      set damage(v) { e.damage = Math.max(0, v); },
      get speed() { return e.speed; },
      set speed(v) { e.speed = Math.max(0, v); },
      get active() { return e.active; },
      set active(v) { e.active = Boolean(v); },
      get facing() { return e.facing; },
      get sprite() { return e.sprite; },
      hit(dmg, knock = 80) { return e.dead ? 0 : e.takeHit(dmg, { fromX: pl()?.x ?? e.x - 1, fromY: pl()?.y, knock }); },
      kill() { if (!e.dead) { e.hp = 0; e.die(); } },
      stun(sec = 1) { e.stun = Math.max(e.stun ?? 0, sec); },
      push(vx = 0, vy = 0) { b()?.setVelocity(vx, vy); },
      tint(color) { if (color == null) e.restoreTint?.(); else e.sprite.setTint(hex(color)); },
      scale(k = 1) { e.sprite.setScale(k); },
    };
    st.wraps.set(e, w);
    return w;
  };
  const playerApi = {
    get raw() { return pl(); },
    get x() { return pl()?.x ?? 0; },
    get y() { return pl()?.y ?? 0; },
    set x(v) { pl()?.body.body.reset(v, pl().y); },
    set y(v) { pl()?.body.body.reset(pl().x, v); },
    moveTo(x, y) { pl()?.body.body.reset(x, y); },
    get vx() { return pl()?.body.body.velocity.x ?? 0; },
    get vy() { return pl()?.body.body.velocity.y ?? 0; },
    set vx(v) { pl()?.body.body.setVelocityX(v); },
    set vy(v) { pl()?.body.body.setVelocityY(v); },
    get hp() { return scene.run?.hp ?? 0; },
    set hp(v) {
      if (!scene.run) return;
      scene.run.hp = Math.max(0, Math.min(scene.run.maxHp, v));
      if (scene.ruleState) scene.ruleState.lastHp = scene.run.hp;
      if (scene.run.hp <= 0 && pl()?.state !== 'dead') pl()?.die();
    },
    get maxHp() { return scene.run?.maxHp ?? 0; },
    set maxHp(v) { if (scene.run) scene.run.maxHp = Math.max(1, Math.round(v)); },
    get gold() { return scene.run?.gold ?? 0; },
    set gold(v) { if (scene.run) scene.run.gold = Math.max(0, Math.round(v)); },
    get flasks() { return scene.run?.flasks ?? 0; },
    set flasks(v) { if (scene.run) scene.run.flasks = Math.max(0, Math.round(v)); },
    get facing() { return pl()?.facing ?? 1; },
    get aim() { const p = pl(); return p?.aim ?? (p?.facing < 0 ? Math.PI : 0); },
    get grounded() { const p = pl(); return scene.topdown ? true : Boolean(p?.grounded); },
    get state() { return pl()?.state; },
    get weapon() { return scene.run?.weapon; },
    set weapon(id) { if (project().weapons[id]) scene.run.weapon = id; },
    get skill() { return scene.run?.skill; },
    set skill(id) { if (project().skills[id]) scene.run.skill = id; },
    get speedMul() { return st.speedMul; },
    set speedMul(v) { st.speedMul = Math.max(0, Number(v) || 0); },
    get sprite() { return pl()?.sprite; },
    invincible(sec = 1) { const p = pl(); if (p) p.iframes = Math.max(p.iframes ?? 0, sec); },
    heal(n = 10) { this.hp = this.hp + n; scene.fx.number(this.x, this.y - 16, n, 'gold'); },
    hurt(n = 10) { return pl()?.hurt(n, this.x - this.facing, { trap: true }); },
    jump(power = 300) { const p = pl(); if (p && !scene.topdown) p.jump(power); },
  };
  const keep = (o) => (scene.objects.push(o), o);
  const level = {
    get width() { return scene.level?.grid?.[0]?.length ?? 0; },
    get height() { return scene.level?.grid?.length ?? 0; },
    get biome() { return scene.run?.biome ?? 0; },
    get biomeId() { return project().biomes[scene.run?.biome ?? 0]?.id; },
    get biomeName() { return project().biomes[scene.run?.biome ?? 0]?.name; },
    get genre() { return scene.topdown ? 'topdown' : 'platformer'; },
    get stage() { return scene.run?.stage?.name ?? null; },
    /** Mã các loại kẻ địch của vùng đang chơi. */
    get enemyIds() { return Object.keys(project().biomes[scene.run?.biome ?? 0]?.enemies ?? {}).filter((id) => project().enemies[id]); },
  };
  const tg = {
    get scene() { return scene; },
    Phaser: window.Phaser,
    vars: {},
    get time() { return st.time; },
    get dt() { return st.dt; },
    player: playerApi,
    level,
    get enemies() { return scene.enemies.filter((e) => !e.dead).map(wrapEnemy); },
    enemy: wrapEnemy,
    nearestEnemy(x = playerApi.x, y = playerApi.y, max = Infinity) {
      let best = null;
      let bd = max;
      for (const e of scene.enemies) {
        if (e.dead) continue;
        const d = Math.hypot(e.x - x, e.y - y);
        if (d < bd) { bd = d; best = e; }
      }
      return wrapEnemy(best);
    },
    toast(text) { scene.toast(String(text)); },
    say(x, y, text, ms = 1400, color = '#ffffff') {
      const t = keep(scene.add.text(x, y, String(text), { fontFamily: 'monospace', fontSize: '8px', color, stroke: '#000000', strokeThickness: 2, resolution: 3 }).setOrigin(0.5, 1).setDepth(62));
      scene.tweens.add({ targets: t, y: y - 10, alpha: { from: 1, to: 0 }, delay: ms * 0.6, duration: ms * 0.4, onComplete: () => t.destroy() });
      return t;
    },
    number(x, y, value, color = 'white') { scene.fx.number(x, y, value, ['white', 'red', 'gold'].includes(color) ? color : 'white'); },
    sound(name) { sfx(name); },
    shake(intensity = 0.008, ms = 160) { scene.fx.shake(intensity, ms); },
    flash(color = '#ffffff', ms = 120) { const c = hex(color); scene.cameras.main.flash(ms, (c >> 16) & 255, (c >> 8) & 255, c & 255); },
    fx(name, x = playerApi.x, y = playerApi.y, count = 10) { scene.fx.burst(name, x, y, count); },
    shoot(o = {}) {
      const angle = o.angle ?? playerApi.aim;
      const from = o.from === 'enemy' ? 'enemy' : 'player';
      const key = ['arrow', 'knife', 'bomb', 'fireball'].includes(o.sprite) ? o.sprite : 'arrow';
      scene.spawnProjectile({
        key, anim: key === 'fireball' ? 'fireball-spin' : undefined,
        x: o.x ?? playerApi.x + Math.cos(angle) * 8, y: o.y ?? playerApi.y - (scene.topdown ? 6 : 2) + Math.sin(angle) * 8,
        angle, speed: o.speed ?? 320, vx: o.vx, vy: o.vy, gravity: o.gravity ?? 0, owner: from,
        damage: Math.max(0, Math.round(o.damage ?? 10)), life: o.life ?? 2.2, bomb: Boolean(o.bomb || key === 'bomb'),
      });
    },
    explode(x = playerApi.x, y = playerApi.y, damage = 25) { scene.explode(x, y, damage); },
    spawn(id, x = playerApi.x + 60, y = playerApi.y) {
      if (!project().enemies[id]) throw new Error(`Không có kẻ địch mã "${id}". Có: ${Object.keys(project().enemies).join(', ')}`);
      const e = scene.createEnemy(id, x, y, project().biomes[scene.run.biome]?.scale ?? 1);
      if (!e) return null;
      e.active = true;
      return wrapEnemy(e);
    },
    /** Gọi thêm n kẻ địch của vùng ở các chỗ đặt quái xa người chơi (như đợt quái). */
    wave(n = 2) { scene.spawnExtra(Math.max(1, Math.min(12, n | 0))); },
    heal(n = 10) { playerApi.heal(n); },
    damage(n = 10) { return playerApi.hurt(n); },
    get gold() { return playerApi.gold; },
    set gold(v) { playerApi.gold = v; },
    tile(cx, cy) { const r = scene.level?.grid?.[cy]; return r ? r[cx] ?? '#' : '#'; },
    setTile(cx, cy, ch) { setSolid(scene, cx, cy, ch === '#' || ch === true); },
    solidAt(x, y) { return scene.solidAt(x, y); },
    cell(px) { return Math.floor(px / T); },
    px(cell) { return cell * T + T / 2; },
    win() { if (scene.mode === 'playing') scene.completeBiome(); },
    lose() { if (scene.mode === 'playing') scene.finish(false); },
    after(sec, fn) { st.timers.push({ at: st.time + Math.max(0, sec), fn }); },
    every(sec, fn) { st.timers.push({ at: st.time + Math.max(0.05, sec), every: Math.max(0.05, sec), fn }); },
    input: { down: (a) => input.down(a), pressed: (a) => input.pressed(a) },
    random(a = 0, b = 1) { return a + Math.random() * (b - a); },
    chance(p = 0.5) { return Math.random() < p; },
    pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; },
    distance(a, b) { return Math.hypot((a?.x ?? 0) - (b?.x ?? 0), (a?.y ?? 0) - (b?.y ?? 0)); },
    angle(a, b) { return Math.atan2((b?.y ?? 0) - (a?.y ?? 0), (b?.x ?? 0) - (a?.x ?? 0)); },
    image(x, y, key, frame) { return keep(scene.add.image(x, y, key, frame).setDepth(8)); },
    box(x, y, w = 16, h = 16, color = '#ffffff', alpha = 1) { return keep(scene.add.rectangle(x, y, w, h, hex(color), alpha).setDepth(8)); },
    sprite(asset, x, y, height = 24) { const s = userSprite(scene, asset, x, y, height); if (s) keep(s.setOrigin(0.5, 1).setDepth(8)); return s; },
    slowmo(sec = 2) {
      scene.physics.world.timeScale = 2;
      scene.anims.globalTimeScale = 0.5;
      if (scene.ruleState) scene.ruleState.slowUntil = performance.now() + sec * 1000;
    },
    rule(event) { scene.fireRule?.(event); },
    /** Các ô cơ chế do mã điều khiển trong màn này (lọc theo ký hiệu). */
    cells(ch) { return st.cells.filter((c) => !c.removed && (ch == null || c.ch === ch)); },
    log(...args) {
      const text = args.map((a) => (typeof a === 'string' ? a : (() => { try { return JSON.stringify(a); } catch { return String(a); } })())).join(' ');
      console.log('[mã]', text);
      post({ kind: 'log', text });
    },
  };

  // ---------------------------------------------------------------- dịch các file
  const mods = [];
  for (const f of files) {
    const kind = kindOf(f.path);
    let fn;
    try {
      fn = new Function('tg', 'Phaser', '__g', `${guardLoops(f.code)}\n;return {${NAMES.map((n) => `${n}: typeof ${n} !== 'undefined' ? ${n} : undefined`).join(', ')}};\n//# sourceURL=tg-code/${f.path}`);
    } catch (err) {
      report(f.path, err, null);
      continue;
    }
    let api;
    try {
      loopCount = 0;
      api = fn(tg, window.Phaser, guard) ?? {};
    } catch (err) {
      report(f.path, err, null);
      continue;
    }
    const id = f.path.replace(/^[a-z]+\//, '').replace(/\.js$/, '');
    mods.push({ path: f.path, kind, id, api });
  }
  const call = (m, hook, ...args) => {
    const fn = m.api[hook];
    if (typeof fn !== 'function') return undefined;
    try {
      loopCount = 0;
      return fn(tg, ...args);
    } catch (err) {
      report(m.path, err, hook);
      return undefined;
    }
  };
  const listeners = () => {
    const biomeId = project().biomes[scene.run?.biome ?? 0]?.id;
    return mods.filter((m) => m.kind === 'game' || m.kind === 'hero' || (m.kind === 'biome' && m.id === biomeId));
  };
  const byKind = (kind, id) => mods.find((m) => m.kind === kind && m.id === id);

  // thông số lõi + hiệu ứng tự tạo (một lần mỗi lượt)
  for (const m of mods.filter((x) => x.kind === 'core')) {
    const cfg = typeof m.api.core === 'function' ? call(m, 'core') : m.api.core;
    if (cfg && typeof cfg === 'object') for (const [k, v] of Object.entries(cfg)) if (k in CORE_DEFAULTS && Number.isFinite(Number(v))) CORE[k] = Number(v);
  }
  for (const m of mods.filter((x) => x.kind === 'fx')) {
    const cfg = typeof m.api.effect === 'function' ? call(m, 'effect') : m.api.effect;
    if (cfg && typeof cfg === 'object') {
      try {
        scene.fx.define(m.id, cfg);
      } catch (err) {
        report(m.path, err, 'effect');
      }
    }
  }

  const tileMeta = (ch) => project().code?.tiles?.[ch] ?? null;

  return {
    tg,
    mods,
    get speedMul() { return st.speedMul; },
    /** Phát sự kiện tới file game / nhân vật / vùng đất đang chơi. Trả về giá trị cuối cùng khác undefined. */
    emit(hook, ...args) {
      if (scene.mode !== 'playing') return undefined;
      let out;
      for (const m of listeners()) {
        const r = call(m, hook, ...args);
        if (r !== undefined) out = r;
      }
      if (hook !== 'event' && hook !== 'update' && hook !== 'start') for (const m of listeners()) call(m, 'event', hook, ...args);
      return out;
    },
    /** Gọi khi dọn màn cũ (trước khi dựng màn mới): xoá ô, hẹn giờ của màn cũ. */
    clearLevel() {
      st.time = 0;
      st.timers = [];
      st.cells = [];
    },
    /** Cuối khi dựng xong một vùng: gọi start. */
    levelStart() {
      this.emit('start');
    },
    update(dt) {
      st.dt = dt;
      st.time += dt;
      if (st.timers.length) {
        const due = st.timers.filter((t) => t.at <= st.time);
        for (const t of due) {
          try {
            loopCount = 0;
            t.fn(tg);
          } catch (err) {
            const m = mods.find((x) => errorLine(err, x.path)) ?? mods[0];
            report(m.path, err, 'hẹn giờ');
          }
          if (t.every) t.at += t.every;
          else t.dead = true;
        }
        st.timers = st.timers.filter((t) => !t.dead);
      }
      this.emit('update', dt);
      // ô cơ chế viết bằng mã
      const p = pl();
      const r = p && p.state !== 'dead' ? p.rect() : null;
      for (const c of st.cells) {
        if (c.removed) continue;
        if (c.mod?.api.update) call(c.mod, 'update', c, dt);
        if (!r || !c.mod || (!c.mod.api.touch && !c.mod.api.leave)) continue;
        const over = r.right > c.left && r.left < c.left + T && r.bottom > c.top && r.top < c.top + T;
        if (over) {
          c.firstTouch = !c.touching;
          c.touching = true;
          call(c.mod, 'touch', c);
        } else if (c.touching) {
          c.touching = false;
          call(c.mod, 'leave', c);
        }
      }
    },
    enemySpawn(e) {
      const m = byKind('enemy', e.id);
      if (m) call(m, 'spawn', wrapEnemy(e));
    },
    /** true = mã đã điều khiển kẻ địch khung này (bỏ qua hành vi có sẵn). */
    enemyUpdate(e, dt) {
      const m = byKind('enemy', e.id);
      return m ? call(m, 'update', wrapEnemy(e), dt) === true : false;
    },
    enemyHit(e, dmg) {
      const m = byKind('enemy', e.id);
      if (!m) return dmg;
      const r = call(m, 'hit', wrapEnemy(e), dmg);
      return Number.isFinite(r) ? Math.max(0, r) : dmg;
    },
    enemyDie(e) {
      const m = byKind('enemy', e.id);
      if (m) call(m, 'die', wrapEnemy(e));
      this.emit('kill', wrapEnemy(e));
    },
    /** Sửa sát thương người chơi nhận (hàm hurt trả về số mới). */
    hurtAmount(dmg) {
      const r = this.emit('hurt', dmg);
      return Number.isFinite(r) ? Math.max(0, r) : dmg;
    },
    /** true = kỹ năng do mã xử lý. */
    useSkill(id, skill) {
      const m = byKind('skill', id);
      this.emit('skill', id);
      if (!m?.api.use) return false;
      call(m, 'use', { id, ...skill, damage: Math.round((skill.damage ?? 10) * (scene.skillMul?.() ?? 1)) });
      return true;
    },
    /** Ô bản đồ do mã điều khiển: ô tự tạo (1-9) hoặc cơ chế có sẵn đã có file tile/<ký hiệu>.js. */
    ownsTile(ch) {
      return CUSTOM_TILE_CHARS.includes(ch) || Boolean(byKind('tile', ch)?.api);
    },
    addTile({ ch, x, y, props = {} }) {
      const mod = byKind('tile', ch) ?? null;
      const meta = tileMeta(ch);
      const defaults = Object.fromEntries((MECHANICS[ch]?.props ?? (CUSTOM_TILES.includes(ch) ? CUSTOM_TILE_PROPS : [])).map(([k, , , d]) => [k, d]));
      const cell = { ch, x, y, px: x * T + T / 2, py: y * T + T / 2, left: x * T, top: y * T, props: { ...defaults, ...props }, data: {}, mod, touching: false, sprite: null,
        remove() { cell.removed = true; cell.sprite?.destroy(); if (cell.solid) setSolid(scene, x, y, false); },
        setSolid(on) { cell.solid = Boolean(on); setSolid(scene, x, y, cell.solid); } };
      if (meta?.solid) cell.setSolid(true);
      if (mod?.api.start) call(mod, 'start', cell);
      if (!cell.sprite && !cell.hidden && CUSTOM_TILE_CHARS.includes(ch)) {
        // ô tự tạo chưa có hình: ô màu theo thiết lập
        const color = hex(meta?.color ?? '#8affc1');
        cell.sprite = keep(scene.add.rectangle(cell.px, cell.py, 14, 14, color, meta?.solid ? 1 : 0.55).setStrokeStyle(1, 0xffffff, 0.5).setDepth(meta?.solid ? 11 : 6));
      }
      if (mod?.api.use) scene.interactables.push({ x: cell.px, y: cell.py, label: meta?.label || meta?.name || MECHANICS[ch]?.name || 'Dùng', use: () => !cell.removed && call(mod, 'use', cell) });
      st.cells.push(cell);
      return cell;
    },
  };
}
