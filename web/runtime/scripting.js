// Mã tự viết của người làm game (project.code) - "Xưởng mã" trong trình biên tập.
// Mỗi phần của game có một file mã: game, nhân vật, vùng đất, kẻ địch, kỹ năng, ô cơ chế bản đồ, hiệu ứng, thông số lõi.
// File khai báo các hàm "móc sự kiện" (start, update, kill, hurt...) - game gọi chúng kèm đối tượng `tg` để điều khiển game.
import { sfx } from './audio.js';
import { userSprite } from './custom.js';
import { input } from './input.js';
import { CORE, CORE_DEFAULTS } from './player.js';
import { project } from './project.js';
import { CUSTOM_TILES, CUSTOM_TILE_PROPS, MECHANICS } from './mapmech.js';
import { FX_PRESETS, compiledAbilities } from './abilities.js';
import { userKey } from './custom.js';
import { STICKER_SHAPES, drawSticker, emojiKey } from './stickers.js';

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
  game: ['start', 'update', 'kill', 'hurt', 'jump', 'attack', 'skill', 'roll', 'gold', 'lowhp', 'boss', 'lever', 'key', 'interact', 'finish', 'event'],
  hero: ['start', 'update', 'kill', 'hurt', 'jump', 'attack', 'skill', 'roll', 'gold', 'lowhp', 'interact', 'finish'],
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

/** Vẽ (một lần) các hình hiệu ứng để "dán" (st-*) và hình hạt (fx-*), màu trắng để tô màu được. */
function ensureFxTextures(scene) {
  if (scene.textures.exists('st-ring')) return;
  const make = (key, w, hgt, draw) => {
    const g = scene.make.graphics({ x: 0, y: 0, add: false });
    draw(g, w, hgt);
    g.generateTexture(key, w, hgt);
    g.destroy();
  };
  const star = (g, cx, cy, r1, r2, n = 5) => {
    const pts = [];
    for (let i = 0; i < n * 2; i++) {
      const r = i % 2 ? r2 : r1;
      const a = -Math.PI / 2 + (i * Math.PI) / n;
      pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    }
    g.fillPoints(pts, true);
  };
  make('st-ring', 32, 32, (g) => { g.lineStyle(3, 0xffffff, 1).strokeCircle(16, 16, 14); g.lineStyle(1, 0xffffff, 0.5).strokeCircle(16, 16, 10); });
  make('st-flash', 32, 32, (g) => { for (let r = 15; r > 0; r -= 3) g.fillStyle(0xffffff, 0.12 + (15 - r) * 0.04).fillCircle(16, 16, r); });
  make('st-slash', 32, 32, (g) => { g.lineStyle(4, 0xffffff, 1).beginPath().arc(8, 24, 20, -1.35, -0.1).strokePath(); g.lineStyle(1, 0xffffff, 0.5).beginPath().arc(8, 24, 15, -1.3, -0.15).strokePath(); });
  make('st-cross', 32, 32, (g) => { g.lineStyle(3, 0xffffff, 1).lineBetween(5, 5, 27, 27).lineBetween(27, 5, 5, 27); });
  make('st-bolt', 16, 32, (g) => g.fillStyle(0xffffff).fillPoints([{ x: 10, y: 0 }, { x: 3, y: 17 }, { x: 8, y: 17 }, { x: 5, y: 32 }, { x: 14, y: 12 }, { x: 9, y: 12 }, { x: 13, y: 0 }], true));
  make('st-star', 32, 32, (g) => { g.fillStyle(0xffffff); star(g, 16, 16, 15, 6); });
  make('st-burst', 32, 32, (g) => { g.fillStyle(0xffffff); star(g, 16, 16, 15, 7, 9); g.fillStyle(0xffffff, 0.6).fillCircle(16, 16, 5); });
  make('st-puff', 32, 32, (g) => { g.fillStyle(0xffffff, 0.8).fillCircle(12, 18, 9).fillCircle(20, 14, 9).fillCircle(18, 22, 8); });
  make('st-heart', 32, 32, (g) => { g.fillStyle(0xffffff).fillCircle(11, 12, 7).fillCircle(21, 12, 7).fillTriangle(4, 15, 28, 15, 16, 28); });
  make('st-snow', 32, 32, (g) => { g.lineStyle(2, 0xffffff, 1); for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3; g.lineBetween(16 - Math.cos(a) * 14, 16 - Math.sin(a) * 14, 16 + Math.cos(a) * 14, 16 + Math.sin(a) * 14); } });
  make('st-leaf', 32, 32, (g) => { g.fillStyle(0xffffff).fillEllipse(16, 16, 12, 26); g.lineStyle(1, 0x000000, 0.4).lineBetween(16, 4, 16, 28); });
  make('st-rune', 32, 32, (g) => { g.lineStyle(2, 0xffffff, 1).strokeCircle(16, 16, 14).strokeCircle(16, 16, 9); g.lineStyle(1, 0xffffff, 0.8); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; g.lineBetween(16 + Math.cos(a) * 9, 16 + Math.sin(a) * 9, 16 + Math.cos(a) * 14, 16 + Math.sin(a) * 14); } });
  // hình hạt nhỏ
  make('fx-star', 8, 8, (g) => { g.fillStyle(0xffffff); star(g, 4, 4, 4, 1.6); });
  make('fx-snow', 7, 7, (g) => g.fillStyle(0xffffff).fillRect(3, 0, 1, 7).fillRect(0, 3, 7, 1).fillRect(1, 1, 1, 1).fillRect(5, 5, 1, 1).fillRect(5, 1, 1, 1).fillRect(1, 5, 1, 1));
  make('fx-leaf', 6, 8, (g) => g.fillStyle(0xffffff).fillEllipse(3, 4, 5, 8));
  make('fx-bubble', 8, 8, (g) => { g.lineStyle(1, 0xffffff, 1).strokeCircle(4, 4, 3); g.fillStyle(0xffffff, 0.8).fillRect(2, 2, 1, 1); });
  make('fx-heart', 8, 7, (g) => g.fillStyle(0xffffff).fillCircle(2.5, 2.5, 2.2).fillCircle(5.5, 2.5, 2.2).fillTriangle(0.4, 3.2, 7.6, 3.2, 4, 7));
  make('fx-spark', 6, 6, (g) => g.fillStyle(0xffffff).fillPoints([{ x: 3, y: 0 }, { x: 4, y: 2 }, { x: 6, y: 3 }, { x: 4, y: 4 }, { x: 3, y: 6 }, { x: 2, y: 4 }, { x: 0, y: 3 }, { x: 2, y: 2 }], true));
  make('fx-puff', 8, 8, (g) => { g.fillStyle(0xffffff, 0.5).fillCircle(4, 4, 4); g.fillStyle(0xffffff, 0.6).fillCircle(4, 4, 2.5); });
  // các hình vector còn lại: vẽ bằng Canvas 2D (cùng hàm với ô xem trước ở trình chỉnh sửa)
  for (const k of Object.keys(STICKER_SHAPES)) canvasSticker(scene, k);
}
/** Tạo (một lần) hình dán st:* / em:* bằng Canvas 2D. Trả về mã hình. */
function canvasSticker(scene, sprite) {
  const key = sprite.startsWith('em:') ? emojiKey(sprite.slice(3)) : `st-${sprite.slice(3)}`;
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, 32, 32);
  if (!tex) return 'glow';
  drawSticker(tex.getContext(), sprite, 16, 16, 14, '#ffffff');
  tex.refresh();
  return key;
}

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
  const abilities = compiledAbilities(project()); // kỹ năng ghép ở Xưởng kỹ năng (đã dịch thành mã)
  if (!files.length && !abilities.length && !Object.keys(project().code?.tiles ?? {}).length) return null;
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
  const st = { time: 0, dt: 0, timers: [], speedMul: 1, cells: [], wraps: new WeakMap(), status: [], orbits: [] };
  const pl = () => scene.player;
  // ---- trạng thái: chậm / choáng / đốt / tăng tốc (kỹ năng tự tạo)
  const addStatus = (raw, isPlayer, kind, sec, value) => {
    if (!raw || sec <= 0) return;
    const old = st.status.find((x) => x.raw === raw && x.kind === kind);
    if (old) {
      old.until = Math.max(old.until, st.time + sec);
      old.value = kind === 'burn' ? Math.max(old.value, value) : kind === 'haste' ? Math.max(old.value, value) : Math.min(old.value, value);
      return;
    }
    st.status.push({ raw, isPlayer, kind, until: st.time + sec, value, acc: 0 });
    if (!isPlayer && (kind === 'slow' || kind === 'burn')) raw.sprite?.setTint(kind === 'slow' ? 0x8fc4ff : 0xffa060);
  };
  const playerFactor = () => st.status.filter((x) => x.isPlayer && (x.kind === 'slow' || x.kind === 'haste')).reduce((k, x) => k * x.value, 1);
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
      knock(power = 120, fromX = pl()?.x ?? e.x, fromY = pl()?.y ?? e.y) {
        const a = Math.atan2(e.y - fromY, e.x - fromX);
        const w = e.boss ? 0.15 : 1;
        if (scene.topdown) b()?.setVelocity(Math.cos(a) * power * w, Math.sin(a) * power * w);
        else b()?.setVelocity(Math.sign(Math.cos(a) || 1) * Math.abs(power) * w * Math.sign(power), -Math.abs(power) * 0.4 * w);
      },
      slow(factor = 0.5, sec = 2) { addStatus(e, false, 'slow', sec, Math.max(0.05, factor)); },
      burn(dps = 5, sec = 3) { addStatus(e, false, 'burn', sec, dps); },
      haste(mul = 1.5, sec = 3) { addStatus(e, false, 'haste', sec, mul); },
      heal(n = 10) { e.hp = Math.min(e.maxHp, e.hp + n); scene.fx.number(e.x, e.y - 14, n, 'gold'); },
      invincible(sec = 1) { e.invUntil = st.time + sec; },
      tint(color) { if (color == null) e.restoreTint?.(); else e.sprite.setTint(hex(color)); },
      scale(k = 1) { e.fxScale = Math.max(0.1, Number(k) || 1); },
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
    get speedMul() { return st.speedMul * playerFactor(); },
    set speedMul(v) { st.speedMul = Math.max(0, Number(v) || 0); },
    get sprite() { return pl()?.sprite; },
    invincible(sec = 1) { const p = pl(); if (p) p.iframes = Math.max(p.iframes ?? 0, sec); },
    /** Tàng hình: kẻ địch không thấy (không đuổi, không đánh) trong sec giây. */
    invisible(sec = 3) {
      const p = pl();
      if (!p) return;
      scene.hiddenUntil = Math.max(scene.hiddenUntil ?? 0, scene.time.now + sec * 1000);
      p.sprite.setAlpha(0.3);
      scene.fx.burst('magic', p.x, p.y, 12);
      scene.time.delayedCall(sec * 1000 + 20, () => { if (!(scene.hiddenUntil > scene.time.now)) p.sprite?.setAlpha(1); });
    },
    get hidden() { return scene.hiddenUntil > scene.time.now; },
    knock(power = 160, fromX = this.x - this.facing, fromY = this.y) {
      const b = pl()?.body?.body;
      if (!b) return;
      const a = Math.atan2(this.y - fromY, this.x - fromX);
      if (scene.topdown) b.setVelocity(Math.cos(a) * power, Math.sin(a) * power);
      else b.setVelocity(Math.sign(Math.cos(a) || 1) * power * Math.sign(power), -Math.abs(power) * 0.5);
    },
    stun(sec = 0.6) { addStatus(pl(), true, 'slow', sec, 0.15); },
    slow(factor = 0.5, sec = 2) { addStatus(pl(), true, 'slow', sec, Math.max(0.05, factor)); },
    burn(dps = 5, sec = 3) { addStatus(pl(), true, 'burn', sec, dps); },
    haste(mul = 1.5, sec = 3) { addStatus(pl(), true, 'haste', sec, mul); },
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


  // ---------------------------------------------------------------- khối tung chiêu (Xưởng kỹ năng dùng; mã tự viết cũng gọi được)
  // o: { side: 'player' (trúng kẻ địch) | 'enemy' (trúng người chơi), x, y, angle, damage, sprite, color, size, trail, hitFx, hitSound, onHit(t) }
  const targetsOf = (o) => (o.side === 'enemy' ? (pl() && pl().state !== 'dead' ? [pl()] : []) : scene.enemies.filter((e) => !e.dead));
  const onHitOf = (o) => (raw) => {
    if (o.hitFx) scene.fx.burst(o.hitFx, raw.x, raw.y - 4, 8);
    if (o.hitSound) sfx(o.hitSound);
    o.onHit?.(raw === pl() ? playerApi : wrapEnemy(raw));
  };
  /** Gây sát thương trực tiếp (vùng nổ, tia, sét...). */
  const strike = (o, raw, dmg = o.damage) => {
    if (raw === pl()) {
      if (!pl().hurt(dmg, o.x ?? raw.x, { trap: true, fromY: o.y })) return false;
    } else {
      if (raw.invUntil > st.time) return false;
      dmg = Math.round(dmg * (scene.rageUntil > scene.time.now ? scene.rageMul ?? 1 : 1) * (raw.markUntil > scene.time.now ? raw.markMul ?? 1 : 1));
      const applied = raw.takeHit(dmg, { fromX: o.x ?? raw.x - 1, fromY: o.y, knock: 70 });
      scene.fx.number(raw.x, raw.y - 14, applied, 'white');
      pl()?.onDealDamage?.(applied);
    }
    onHitOf(o)(raw);
    return true;
  };
  const spriteKey = (sprite) => {
    if (sprite === 'orb') return 'glow';
    if (String(sprite).startsWith('st:') && scene.textures.exists(`st-${sprite.slice(3)}`)) return `st-${sprite.slice(3)}`;
    if (String(sprite).startsWith('em:')) return canvasSticker(scene, sprite);
    if (['arrow', 'knife', 'bomb', 'fireball'].includes(sprite)) return sprite;
    const k = userKey(sprite);
    return sprite && scene.textures.exists(k) ? k : 'glow';
  };
  const projectile = (o, angle, extra = {}) => {
    const key = spriteKey(o.sprite);
    const custom = key.startsWith('user-');
    const color = o.color ? hex(o.color) : null;
    return scene.spawnProjectile({
      key, anim: key === 'fireball' ? 'fireball-spin' : undefined,
      x: (o.x ?? playerApi.x) + Math.cos(angle) * 6, y: (o.y ?? playerApi.y) + Math.sin(angle) * 6,
      angle, speed: o.speed ?? 300, owner: o.side === 'enemy' ? 'enemy' : 'player', damage: Math.max(0, Math.round((o.damage ?? 10) * (o.side !== 'enemy' && scene.rageUntil > scene.time.now ? scene.rageMul ?? 1 : 1))),
      life: o.life ?? 1.6, scale: (o.size ?? 1) * (key === 'glow' ? 0.5 : 1), tint: custom || key === 'fireball' ? null : color,
      glow: key === 'glow' || key === 'fireball' ? color : null, pierce: o.pierce ?? 0, homing: o.homing ?? 0, trail: o.trail || null,
      radius: 4 * (o.size ?? 1), onHit: onHitOf(o), ...extra,
    });
  };
  const ringFx = (x, y, radius, color, ms = 260) => {
    const c = keep(scene.add.circle(x, y, radius, hex(color), 0.35).setStrokeStyle(2, hex(color), 0.9).setDepth(36).setBlendMode('ADD'));
    c.setScale(0.2);
    scene.tweens.add({ targets: c, scale: 1, alpha: 0, duration: ms, onComplete: () => c.destroy() });
  };
  const bolt = (x1, y1, x2, y2, color) => {
    const g = keep(scene.add.graphics().setDepth(37).setBlendMode('ADD'));
    g.lineStyle(2, hex(color), 1).beginPath().moveTo(x1, y1);
    const n = 6;
    for (let i = 1; i < n; i++) g.lineTo(x1 + ((x2 - x1) * i) / n + (Math.random() - 0.5) * 10, y1 + ((y2 - y1) * i) / n + (Math.random() - 0.5) * 10);
    g.lineTo(x2, y2).strokePath();
    scene.tweens.add({ targets: g, alpha: 0, duration: 220, onComplete: () => g.destroy() });
  };
  const aimPoint = (o) => {
    if (o.side === 'enemy') return { x: playerApi.x, y: playerApi.y };
    const e = tg.nearestEnemy(o.x, o.y, 260);
    return e ? { x: e.x, y: e.y } : { x: (o.x ?? 0) + Math.cos(o.angle ?? 0) * 90, y: o.y ?? 0 };
  };
  Object.assign(tg, {
    /** Bắn count viên toả đều trong góc spread (radian) quanh hướng angle. */
    fan(o = {}) {
      const n = Math.max(1, o.count ?? 1);
      const sp = n > 1 ? o.spread ?? 0.6 : 0;
      for (let i = 0; i < n; i++) projectile(o, (o.angle ?? playerApi.aim) - sp / 2 + (n > 1 ? (sp * i) / (n - 1) : 0));
    },
    /** Bắn count viên ra mọi hướng. */
    ringShot(o = {}) {
      const n = Math.max(1, o.count ?? 8);
      for (let i = 0; i < n; i++) projectile(o, (Math.PI * 2 * i) / n);
    },
    /** Đạn rơi từ trên xuống quanh mục tiêu. */
    rain(o = {}) {
      const c = aimPoint(o);
      const n = Math.max(1, o.count ?? 6);
      for (let i = 0; i < n; i++) {
        tg.after(i * 0.08, () => {
          const x = c.x + (Math.random() - 0.5) * (o.area ?? 140);
          projectile({ ...o, x, y: c.y - 150 }, Math.PI / 2 + (Math.random() - 0.5) * 0.15, { ghost: true, life: 170 / (o.speed ?? 300) + 0.15 });
        });
      }
    },
    /** Kiếm khí: một luồng lớn bay xa, xuyên mọi mục tiêu. */
    wave(o = {}) {
      const scale = o.scale ?? 2;
      projectile({ ...o, size: scale }, o.angle ?? playerApi.aim, { pierce: 99, radius: 6 * scale, life: (o.range ?? 240) / (o.speed ?? 380), speed: o.speed ?? 380 });
    },
    /** Tia tức thì: trúng mọi mục tiêu trên đường thẳng (dừng ở tường). */
    beam(o = {}) {
      const a = o.angle ?? playerApi.aim;
      let len = o.length ?? 200;
      for (let d = 8; d < len; d += 8) if (scene.solidAt(o.x + Math.cos(a) * d, o.y + Math.sin(a) * d)) { len = d; break; }
      const w = o.width ?? 10;
      const r = keep(scene.add.rectangle(o.x + (Math.cos(a) * len) / 2, o.y + (Math.sin(a) * len) / 2, len, w, hex(o.color ?? '#7ae0ff'), 0.85).setRotation(a).setDepth(37).setBlendMode('ADD'));
      scene.tweens.add({ targets: r, alpha: 0, scaleY: 0.2, duration: 240, onComplete: () => r.destroy() });
      for (const t of targetsOf(o)) {
        const dx = t.x - o.x;
        const dy = t.y - o.y;
        const along = dx * Math.cos(a) + dy * Math.sin(a);
        const side = Math.abs(-dx * Math.sin(a) + dy * Math.cos(a));
        if (along > -6 && along < len + 6 && side < w / 2 + 8) strike(o, t);
      }
    },
    /** Vùng nổ quanh (x, y), có thể báo trước (delay giây). */
    nova(o = {}) {
      const go = () => {
        ringFx(o.x, o.y, o.radius ?? 56, o.color ?? '#ffb060');
        for (const t of targetsOf(o)) if (Math.hypot(t.x - o.x, t.y - o.y) < (o.radius ?? 56)) strike(o, t);
      };
      if (!(o.delay > 0)) return go();
      const warn = keep(scene.add.circle(o.x, o.y, o.radius ?? 56, hex(o.color ?? '#ff5050'), 0.12).setStrokeStyle(1, hex(o.color ?? '#ff5050'), 0.8).setDepth(7));
      scene.tweens.add({ targets: warn, alpha: 0.4, duration: 150, yoyo: true, repeat: -1 });
      tg.after(o.delay, () => { warn.destroy(); go(); });
    },
    /** Sét dây chuyền: nảy qua các mục tiêu gần nhau. */
    chain(o = {}) {
      let from = { x: o.x, y: o.y };
      const hit = new Set();
      for (let i = 0; i < Math.max(1, o.count ?? 3); i++) {
        let best = null;
        let bd = (o.range ?? 140) * (i === 0 ? 1.5 : 1);
        for (const t of targetsOf(o)) {
          if (hit.has(t)) continue;
          const d = Math.hypot(t.x - from.x, t.y - from.y);
          if (d < bd) { bd = d; best = t; }
        }
        if (!best) break;
        hit.add(best);
        bolt(from.x, from.y, best.x, best.y - 4, o.color ?? '#bfe6ff');
        strike({ ...o, x: from.x, y: from.y }, best);
        from = { x: best.x, y: best.y - 4 };
      }
    },
    /** Lướt chém về hướng angle, gây sát thương trên đường. */
    dash(o = {}) {
      const a = o.angle ?? playerApi.aim;
      const dist = o.distance ?? 110;
      const hit = new Set();
      if (o.side === 'enemy' && o.caster?.raw) {
        const e = o.caster;
        e.push(Math.cos(a) * dist * 4, scene.topdown ? Math.sin(a) * dist * 4 : -60);
        for (let k = 1; k <= 6; k++) tg.after(k * 0.05, () => { if (!e.dead && !hit.has(pl()) && tg.distance(e, playerApi) < 16) { hit.add(pl()); strike({ ...o, x: e.x, y: e.y }, pl()); } });
        return;
      }
      if (o.side === 'enemy') return;
      const dir = scene.topdown ? a : Math.cos(a) < 0 ? Math.PI : 0;
      playerApi.vx = Math.cos(dir) * dist * 5;
      if (scene.topdown) playerApi.vy = Math.sin(dir) * dist * 5;
      playerApi.invincible(0.35);
      scene.fx.burst('dust', playerApi.x, playerApi.y, 10);
      for (let k = 1; k <= 6; k++) {
        tg.after(k * 0.04, () => {
          scene.fx.burst(o.trail || 'magic', playerApi.x, playerApi.y, 2);
          for (const t of targetsOf(o)) if (!hit.has(t) && Math.hypot(t.x - playerApi.x, t.y - playerApi.y) < 20) { hit.add(t); strike({ ...o, x: playerApi.x - Math.cos(dir) * 10, y: playerApi.y }, t); }
        });
      }
    },
    /** Vệ tinh xoay quanh người tung chiêu trong duration giây. */
    orbit(o = {}) {
      const n = Math.max(1, o.count ?? 3);
      const sprites = [...Array(n)].map(() => {
        const key = spriteKey(o.sprite);
        const sp = keep(scene.add.sprite(o.x, o.y, key, 0).setDepth(36).setScale((o.size ?? 1) * (key === 'glow' ? 0.45 : 1)));
        if (key === 'fireball') sp.play('fireball-spin');
        else if (key.startsWith('user-') && scene.anims.exists(key)) sp.play(key);
        if (key === 'glow' && o.color) sp.setTint(hex(o.color)).setBlendMode('ADD');
        return sp;
      });
      st.orbits.push({ o, sprites, until: st.time + (o.duration ?? 5), radius: o.radius ?? 28, a: 0, cd: new Map(), caster: o.caster ?? null });
    },
    /** Đặt bẫy: nhấp nháy rồi nổ sau delay giây. */
    trap(o = {}) {
      const x = o.side === 'player' ? playerApi.x + playerApi.facing * 14 : o.x;
      const y = o.side === 'player' ? playerApi.y + (scene.topdown ? 0 : 6) : o.y;
      const mine = keep(scene.add.circle(x, y, 4, hex(o.color ?? '#ff5050'), 1).setDepth(9));
      scene.tweens.add({ targets: mine, alpha: 0.2, duration: 120, yoyo: true, repeat: -1 });
      o.onPlace?.(x, y); // GĐ1: lúc đặt bẫy
      tg.after(o.delay ?? 1.2, () => {
        mine.destroy();
        tg.nova({ ...o, x, y, delay: 0 });
        scene.fx.shake(0.008, 160);
        sfx('explode');
        o.onEnd?.(x, y); // GĐ3: sau khi nổ
      });
    },
    /** Bắn theo kiểu: single | fan | ring | rain | wave (Xưởng kỹ năng). range = tầm bay, onEnd(x, y) = khi đạn biến mất. */
    shot(o = {}) {
      const speed = o.speed ?? 320;
      const extra = { life: (o.range ?? 260) / speed, gravity: o.gravity ?? 0, onEnd: o.onEnd ?? null, onFly: o.onFly ?? null, flyEvery: o.flyEvery ?? 0.08 };
      const a0 = o.angle ?? playerApi.aim;
      const n = Math.max(1, o.count ?? 1);
      if (o.pattern === 'ring') for (let i = 0; i < n; i++) projectile(o, a0 + (Math.PI * 2 * i) / n, extra);
      else if (o.pattern === 'rain') {
        const c = aimPoint(o);
        for (let i = 0; i < n; i++) {
          tg.after(i * 0.08, () => projectile({ ...o, x: c.x + (Math.random() - 0.5) * Math.max(40, (o.spread ?? 0.7) * 160), y: c.y - 150 }, Math.PI / 2 + (Math.random() - 0.5) * 0.15, { ...extra, ghost: true, life: 165 / speed + 0.1 }));
        }
      } else if (o.pattern === 'wave') {
        for (let i = 0; i < n; i++) projectile({ ...o, size: (o.size ?? 1) * 2 }, a0 + (n > 1 ? (i - (n - 1) / 2) * 0.15 : 0), { ...extra, pierce: 99, radius: 12 * (o.size ?? 1) });
      } else {
        const sp = n > 1 ? (o.pattern === 'fan' ? o.spread ?? 0.7 : 0.1 * (n - 1)) : 0;
        for (let i = 0; i < n; i++) projectile(o, a0 - sp / 2 + (n > 1 ? (sp * i) / (n - 1) : 0), extra);
      }
    },
    /** Gây sát thương lên một mục tiêu (kẻ địch hoặc người chơi). */
    damageTarget(side, t, amount, fromX, fromY) {
      const raw = t === playerApi ? pl() : t?.raw;
      if (raw && !raw.dead) strike({ side, x: fromX, y: fromY, damage: amount }, raw, amount);
    },
    /** Số mục tiêu (theo phe) trong bán kính r quanh (x, y). */
    countNear(side, x, y, r = 120) {
      return targetsOf({ side }).filter((t) => Math.hypot(t.x - x, t.y - y) < r).length;
    },
    /** Hướng từ ngữ cảnh c tới mục tiêu gần nhất. */
    aimAt(side, c) {
      const p = aimPoint({ side, x: c.x, y: c.y, angle: c.angle });
      return Math.atan2(p.y - c.y, p.x - c.x);
    },
    /** Dịch chuyển tức thời theo hướng (dừng trước tường). */
    blink(who, dist, angle) {
      const raw = who === playerApi ? pl() : who?.raw;
      if (!raw?.body?.body) return;
      const a = scene.topdown ? angle : Math.cos(angle) < 0 ? Math.PI : 0;
      let d = 0;
      while (d + 8 <= dist && !scene.solidAt(raw.x + Math.cos(a) * (d + 8), raw.y + Math.sin(a) * (d + 8))) d += 8;
      scene.fx.burst('magic', raw.x, raw.y, 10);
      raw.body.body.reset(raw.x + Math.cos(a) * d, raw.body.body.center.y + Math.sin(a) * d);
      scene.fx.burst('magic', raw.x, raw.y, 10);
    },
    /** Bật nhảy. */
    leap(who, power = 420) {
      if (who === playerApi) { if (scene.topdown) playerApi.invincible(0.3); else playerApi.vy = -power; return; }
      who?.push?.(who.vx ?? 0, -power);
    },
    /** Dựng tường tạm trước mặt (length ô, tồn tại duration giây). */
    wall(x, y, angle, length = 3, duration = 4, color = '#9fd8ff') {
      const cells = [];
      const fx = Math.cos(angle);
      const fy = Math.sin(angle);
      const cx0 = Math.floor((x + fx * 24) / T);
      const cy0 = Math.floor((y + (scene.topdown ? fy * 24 : 0)) / T);
      for (let i = 0; i < length; i++) {
        // màn hình ngang: cột dựng từ dưới chân lên; nhìn từ trên: hàng vuông góc với hướng
        const cx = scene.topdown ? cx0 + Math.round(-fy * (i - (length - 1) / 2)) : cx0;
        const cy = scene.topdown ? cy0 + Math.round(fx * (i - (length - 1) / 2)) : cy0 - i;
        if (tg.tile(cx, cy) !== '.') continue;
        const r = pl()?.rect();
        if (r && r.right > cx * T && r.left < cx * T + T && r.bottom > cy * T && r.top < cy * T + T) continue;
        setSolid(scene, cx, cy, true);
        const box = keep(scene.add.rectangle(cx * T + 8, cy * T + 8, 16, 16, hex(color), 0.85).setStrokeStyle(1, 0xffffff, 0.6).setDepth(11));
        cells.push({ cx, cy, box });
      }
      tg.after(duration, () => {
        for (const c of cells) {
          setSolid(scene, c.cx, c.cy, false);
          scene.tweens.add({ targets: c.box, alpha: 0, duration: 200, onComplete: () => c.box.destroy() });
        }
      });
    },
    /** Vùng nguy hiểm: gây sát thương mỗi 0.5 giây cho mục tiêu đứng trong. */
    hazard(o = {}) {
      const zone = keep(scene.add.circle(o.x, o.y, o.radius ?? 32, hex(o.color ?? '#7dff6a'), 0.28).setStrokeStyle(1, hex(o.color ?? '#7dff6a'), 0.7).setDepth(7));
      scene.tweens.add({ targets: zone, alpha: 0.45, duration: 400, yoyo: true, repeat: -1 });
      const ticks = Math.max(1, Math.round((o.duration ?? 4) / 0.5));
      for (let i = 1; i <= ticks; i++) {
        tg.after(i * 0.5, () => {
          for (const t of targetsOf(o)) if (Math.hypot(t.x - o.x, t.y - o.y) < (o.radius ?? 32)) strike({ ...o, onHit: null }, t, Math.max(1, Math.round((o.dps ?? 8) * 0.5)));
          if (Math.random() < 0.7) scene.fx.burst('magic', o.x + (Math.random() - 0.5) * (o.radius ?? 32), o.y, 2);
          if (i === ticks) zone.destroy();
        });
      }
    },
    /**
     * Dán một hình / hoạt ảnh tại (x, y): sprite = 'st:ring' (hình vẽ sẵn) | mã hình tự vẽ / thư viện | fireball | orb...
     * anim: grow | shrink | spin | pulse | rise | shake | none; fade: mờ dần cuối đời; blend 'add' = phát sáng.
     */
    sticker(o = {}) {
      const key = spriteKey(o.sprite ?? 'st:ring');
      const sp = keep(scene.add.sprite(o.x ?? playerApi.x, o.y ?? playerApi.y, key, 0).setDepth(38).setRotation(o.angle ?? 0));
      if (key === 'fireball') sp.play('fireball-spin');
      else if (key.startsWith('user-') && scene.anims.exists(key)) sp.play(key);
      const base = (o.size ?? 1) * (key === 'glow' ? 0.5 : key.startsWith('st-') || key.startsWith('em-') ? 0.5 : 1);
      sp.setScale(base).setAlpha(o.alpha ?? 0.9);
      if (o.color && !key.startsWith('user-')) sp.setTint(hex(o.color));
      if ((o.blend ?? 'add') === 'add') sp.setBlendMode('ADD');
      const ms = Math.max(50, (o.duration ?? 0.5) * 1000);
      const anim = o.anim ?? 'grow';
      if (anim === 'grow') { sp.setScale(base * 0.3); scene.tweens.add({ targets: sp, scale: base * 1.3, duration: ms, ease: 'Cubic.out' }); }
      else if (anim === 'shrink') scene.tweens.add({ targets: sp, scale: base * 0.1, duration: ms, ease: 'Cubic.in' });
      else if (anim === 'spin') scene.tweens.add({ targets: sp, angle: sp.angle + 360, duration: Math.min(ms, 700), repeat: -1 });
      else if (anim === 'pulse') scene.tweens.add({ targets: sp, scale: base * 1.25, duration: 180, yoyo: true, repeat: -1 });
      else if (anim === 'rise') scene.tweens.add({ targets: sp, y: sp.y - 24, duration: ms });
      else if (anim === 'shake') scene.tweens.add({ targets: sp, x: sp.x + 2, duration: 40, yoyo: true, repeat: -1 });
      if (o.fade !== false) scene.tweens.add({ targets: sp, alpha: 0, delay: ms * 0.55, duration: ms * 0.45 });
      scene.time.delayedCall(ms, () => sp.destroy());
      return sp;
    },
    /**
     * Động tác của người tung chiêu. kind: attack | heavy | stab | cast | guard | spin | hop | flash | grow | crouch | flip | lunge | recoil
     * | stomp | tremble | squash | stretch | shrink | ghost | vanish | glow | wobble | custom (o.sprite: hình / hoạt ảnh tự vẽ phủ lên người,
     * o.hide: ẩn người thật). Động tác cộng thêm vào tư thế đang có (raw.fx) nên chạy được ở mọi kiểu bản đồ, mọi loại hình.
     */
    pose(who, kind = 'attack', o = {}) {
      const raw = who === playerApi ? pl() : who?.raw;
      const sp = raw?.sprite;
      if (!sp || raw.dead || raw.state === 'dead') return;
      const f = (raw.fx ??= { angle: 0, sx: 1, sy: 1, dy: 0, dx: 0, alpha: 1 });
      const face = raw.facing ?? (sp.flipX ? -1 : 1);
      const sec = Math.max(0.1, o.sec ?? 0.5);
      const restore = () => (raw.restoreTint ? raw.restoreTint() : sp.clearTint());
      const tw = (cfg) => scene.tweens.add({ targets: f, ...cfg });
      const back = (keys) => () => { for (const k of keys) f[k] = k === 'sx' || k === 'sy' || k === 'alpha' ? 1 : 0; };
      // hiệp sĩ có sẵn hoạt ảnh thật cho vài động tác
      const KNIGHT = { attack: 'k-attack-2', heavy: 'k-attack-3', stab: 'k-attack-1', cast: 'k-channel', guard: 'k-shield' };
      if (KNIGHT[kind] && raw.playPose?.(KNIGHT[kind])) {
        if (kind === 'stab' && raw.body?.body) raw.body.body.setVelocityX(face * 160);
        return;
      }
      switch (kind) {
        case 'attack': tw({ angle: face * 28, duration: 110, yoyo: true, onComplete: back(['angle']) }); break;
        case 'heavy': scene.tweens.chain({ targets: f, tweens: [{ angle: -face * 30, sy: 1.12, duration: 150 }, { angle: face * 55, sy: 0.92, sx: 1.1, duration: 90 }, { angle: 0, sx: 1, sy: 1, duration: 160 }] }); break;
        case 'stab': tw({ dx: face * 7, sx: 1.2, sy: 0.9, duration: 80, yoyo: true, onComplete: back(['dx', 'sx', 'sy']) }); break;
        case 'cast': tw({ sy: 1.18, sx: 0.9, dy: -2, duration: 160, yoyo: true, hold: sec * 400, onComplete: back(['sx', 'sy', 'dy']) }); scene.fx.burst('magic', raw.x, raw.y - 12, 8); break;
        case 'guard': tw({ sx: 1.15, sy: 0.88, duration: 90, yoyo: true, hold: sec * 500, onComplete: back(['sx', 'sy']) }); sp.setTintFill(0xbfe6ff); scene.time.delayedCall(90, restore); break;
        case 'spin': tw({ angle: face * 360, duration: 260, onComplete: back(['angle']) }); break;
        case 'flip': tw({ angle: -face * 360, duration: 380, ease: 'Cubic.out', onComplete: back(['angle']) }); if (raw === pl()) tg.leap(playerApi, 260); if (scene.topdown) tw({ dy: -10, duration: 190, yoyo: true, onComplete: back(['dy']) }); break;
        case 'hop': tw({ dy: -8, duration: 110, yoyo: true, onComplete: back(['dy']) }); break;
        case 'flash': sp.setTintFill(0xffffff); scene.time.delayedCall(90, restore); break;
        case 'glow': { const c = hex(o.color ?? '#ffd166'); let n = 0; const t = scene.time.addEvent({ delay: 80, repeat: Math.round(sec / 0.08), callback: () => { if (!sp.active) return; if (++n % 2) sp.setTint(c); else restore(); } }); scene.time.delayedCall(sec * 1000 + 100, () => { t.remove(); if (sp.active) restore(); }); break; }
        case 'grow': tw({ sx: 1.3, sy: 1.3, duration: 140, yoyo: true, onComplete: back(['sx', 'sy']) }); break;
        case 'shrink': tw({ sx: 0.6, sy: 0.6, duration: 160, yoyo: true, hold: sec * 500, onComplete: back(['sx', 'sy']) }); break;
        case 'crouch': tw({ sy: 0.75, duration: 140, yoyo: true, onComplete: back(['sy']) }); break;
        case 'squash': tw({ sx: 1.35, sy: 0.65, duration: 90, yoyo: true, onComplete: back(['sx', 'sy']) }); break;
        case 'stretch': tw({ sx: 0.75, sy: 1.35, duration: 120, yoyo: true, onComplete: back(['sx', 'sy']) }); break;
        case 'stomp': scene.tweens.chain({ targets: f, tweens: [{ sx: 0.8, sy: 1.25, dy: -5, duration: 110 }, { sx: 1.4, sy: 0.6, dy: 0, duration: 70 }, { sx: 1, sy: 1, duration: 140 }] }); scene.time.delayedCall(180, () => { tg.shake(0.006, 120); scene.fx.burst('dust', raw.x, (raw.feet ?? raw.y + 6), 10); }); break;
        case 'tremble': tw({ angle: { from: -6, to: 6 }, duration: 45, yoyo: true, repeat: Math.round(sec / 0.09), onComplete: back(['angle']) }); break;
        case 'wobble': tw({ sx: { from: 1.15, to: 0.9 }, duration: 90, yoyo: true, repeat: 3, onComplete: back(['sx']) }); break;
        case 'lunge': case 'recoil': {
          const d = (kind === 'lunge' ? 1 : -1) * face;
          if (raw.body?.body) raw.body.body.setVelocityX(d * (kind === 'lunge' ? 260 : 180));
          tw({ angle: d * 12, duration: 90, yoyo: true, onComplete: back(['angle']) });
          break;
        }
        case 'ghost': {
          const ev = scene.time.addEvent({ delay: 45, repeat: Math.round(sec / 0.045), callback: () => {
            if (!sp.active) return;
            const g = keep(scene.add.image(sp.x, sp.y, sp.texture.key, sp.frame.name).setOrigin(sp.originX, sp.originY).setScale(sp.scaleX, sp.scaleY).setFlipX(sp.flipX).setAngle(sp.angle).setDepth(sp.depth - 0.01).setAlpha(0.55).setTint(hex(o.color ?? '#b07aff')).setBlendMode('ADD'));
            scene.tweens.add({ targets: g, alpha: 0, duration: 260, onComplete: () => g.destroy() });
          } });
          scene.time.delayedCall(sec * 1000 + 60, () => ev.remove());
          break;
        }
        case 'vanish': tw({ alpha: 0.05, duration: 80, yoyo: true, hold: sec * 1000, onComplete: back(['alpha']) }); scene.fx.burst('magic', raw.x, raw.y, 10); break;
        case 'custom': {
          if (!o.sprite) return;
          const key = spriteKey(o.sprite);
          const h0 = sp.displayHeight || 24;
          const ov = keep(scene.add.sprite(raw.x, raw.y, key, 0).setDepth((sp.depth ?? 20) + 1));
          if (key.startsWith('user-') && scene.anims.exists(key)) ov.play(key);
          ov.setScale((h0 * (o.size ?? 1.2)) / Math.max(1, ov.height)).setFlipX(face < 0);
          if (o.color && !key.startsWith('user-')) ov.setTint(hex(o.color));
          if (o.hide) f.alpha = 0;
          const follow = () => { if (ov.active) ov.setPosition(raw.x, raw.y - 2).setFlipX((raw.facing ?? 1) < 0); };
          scene.events.on('update', follow);
          scene.time.delayedCall(sec * 1000, () => { scene.events.off('update', follow); ov.destroy(); if (o.hide) f.alpha = 1; });
          break;
        }
        default: break;
      }
    },
    // ---------------------------------------------------------------- cơ chế mới (Xưởng kỹ năng)
    /** Mục tiêu (theo phe) trong bán kính r quanh (x, y), gần nhất trước. */
    targetsNear(side, x, y, r = 200) {
      return targetsOf({ side }).filter((t) => Math.hypot(t.x - x, t.y - y) < r).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)).map((t) => (t === pl() ? playerApi : wrapEnemy(t)));
    },
    /** Thiên thạch: bóng báo trước ở chỗ mục tiêu, rơi chéo từ trời xuống rồi nổ. */
    meteor(o = {}) {
      const n = Math.max(1, o.count ?? 1);
      const list = tg.targetsNear(o.side, o.x, o.y, 320);
      for (let i = 0; i < n; i++) {
        const t = list[i % Math.max(1, list.length)];
        const px = t ? t.x + (i >= list.length ? (Math.random() - 0.5) * 60 : 0) : o.x + Math.cos(o.angle ?? 0) * (60 + i * 30);
        const py = t ? t.y : o.y;
        tg.after(i * (o.every ?? 0.2), () => {
          const fall = Math.max(0.15, o.delay ?? 0.6);
          const shadow = keep(scene.add.ellipse(px, py + 4, (o.radius ?? 40) * 1.2, (o.radius ?? 40) * 0.4, 0x000000, 0.35).setDepth(6));
          scene.tweens.add({ targets: shadow, scaleX: { from: 0.3, to: 1 }, scaleY: { from: 0.3, to: 1 }, duration: fall * 1000 });
          const key = spriteKey(o.sprite ?? 'fireball');
          const rock = keep(scene.add.sprite(px - 90, py - 200, key, 0).setDepth(39).setScale((o.size ?? 2) * (key === 'glow' || key.startsWith('st-') || key.startsWith('em-') ? 0.5 : 1)));
          if (key === 'fireball') rock.play('fireball-spin');
          if (o.color && key !== 'fireball' && !key.startsWith('user-')) rock.setTint(hex(o.color));
          rock.setRotation(Math.atan2(200, 90));
          scene.tweens.add({ targets: rock, x: px, y: py, duration: fall * 1000, ease: 'Quad.in', onUpdate: () => { if (Math.random() < 0.5) scene.fx.burst('embers', rock.x, rock.y, 1); }, onComplete: () => {
            rock.destroy();
            shadow.destroy();
            tg.nova({ ...o, x: px, y: py, delay: 0, onHit: o.onHit });
            tg.shake(0.006, 160);
            o.onEnd?.(px, py, o.angle);
          } });
        });
      }
    },
    /** Sét giáng từ trời xuống tối đa count mục tiêu gần nhất. */
    strike(o = {}) {
      const list = tg.targetsNear(o.side, o.x, o.y, o.range ?? 260).slice(0, Math.max(1, o.count ?? 3));
      if (!list.length) list.push({ x: o.x + Math.cos(o.angle ?? 0) * 70, y: o.y });
      list.forEach((t, i) => tg.after(i * 0.08, () => {
        bolt(t.x + (Math.random() - 0.5) * 16, t.y - 180, t.x, t.y, o.color ?? '#bfe6ff');
        bolt(t.x + (Math.random() - 0.5) * 16, t.y - 180, t.x, t.y, '#ffffff');
        tg.flash(o.color ?? '#bfe6ff', 50);
        tg.nova({ ...o, x: t.x, y: t.y, radius: o.radius ?? 22, delay: 0, onHit: o.onHit });
      }));
    },
    /** Hố đen / lốc xoáy: hút mục tiêu vào tâm và gây sát thương liên tục. */
    vortex(o = {}) {
      const r = o.radius ?? 70;
      const col = hex(o.color ?? '#b07aff');
      const ring = keep(scene.add.circle(o.x, o.y, r, col, 0.12).setStrokeStyle(2, col, 0.8).setDepth(7).setBlendMode('ADD'));
      const core = keep(scene.add.circle(o.x, o.y, 6, 0x000000, 0.9).setStrokeStyle(2, col, 1).setDepth(8));
      scene.tweens.add({ targets: ring, angle: 360, scale: { from: 1, to: 0.85 }, duration: 500, yoyo: true, repeat: -1 });
      const ticks = Math.max(1, Math.round((o.duration ?? 2.5) / 0.1));
      for (let i = 1; i <= ticks; i++) {
        tg.after(i * 0.1, () => {
          for (const t of targetsOf(o)) {
            const d = Math.hypot(t.x - o.x, t.y - o.y);
            if (d > r || d < 2) continue;
            const k = (o.power ?? 120) / Math.max(20, d);
            if (t === pl()) playerApi.knock(-(o.power ?? 120) * 0.4, o.x, o.y);
            else t.body?.body?.setVelocity((o.x - t.x) * k, (scene.topdown ? (o.y - t.y) * k : t.body.body.velocity.y));
            if (i % 5 === 0) strike({ ...o, onHit: o.onHit }, t, Math.max(1, Math.round((o.dps ?? 6) * 0.5)));
          }
          if (Math.random() < 0.6) { const a = Math.random() * 7; scene.fx.burst('magic', o.x + Math.cos(a) * r, o.y + Math.sin(a) * r * (scene.topdown ? 1 : 0.5), 1); }
          if (i === ticks) { ring.destroy(); core.destroy(); o.onEnd?.(o.x, o.y, o.angle); }
        });
      }
    },
    /** Phi tiêu hồi: bay ra rồi quay về người tung chiêu, trúng cả lượt đi lẫn lượt về. */
    boomerang(o = {}) {
      const a = o.angle ?? 0;
      const back = () => {
        const cx = o.caster?.x ?? playerApi.x;
        const cy = o.caster?.y ?? playerApi.y;
        return Math.atan2(cy - (o.y + Math.sin(a) * (o.distance ?? 140)), cx - (o.x + Math.cos(a) * (o.distance ?? 140)));
      };
      const life = (o.distance ?? 140) / Math.max(60, o.speed ?? 260);
      projectile({ ...o, life, pierce: 99 }, a, { spin: true, onEnd: (x, y) => projectile({ ...o, x, y, life: life * 1.2, pierce: 99 }, back(), { spin: true }) });
    },
    /** Sóng dậm đất: các cột sóng chạy ra hai bên (hoặc toả vòng khi nhìn từ trên). */
    slam(o = {}) {
      const n = Math.max(1, o.count ?? 5);
      const step = (o.distance ?? 120) / n;
      tg.shake(0.008, 200);
      for (let i = 1; i <= n; i++) {
        tg.after(i * 0.06, () => {
          const dirs = scene.topdown ? [0, 1, 2, 3, 4, 5, 6, 7].map((k) => (k * Math.PI) / 4) : [0, Math.PI];
          for (const d of dirs) {
            const x = o.x + Math.cos(d) * step * i;
            const y = o.y + (scene.topdown ? Math.sin(d) * step * i : 6);
            tg.sticker({ sprite: 'st:crack', x, y, size: 0.9, duration: 0.4, anim: 'none', color: o.color ?? '#ffb060' });
            scene.fx.burst('dust', x, y, 3);
            for (const t of targetsOf(o)) if (Math.hypot(t.x - x, t.y - y) < step * 0.8 + 6 && !t.__slam) { t.__slam = true; strike({ ...o, x: o.x, y: o.y }, t); tg.after(0.6, () => { t.__slam = false; }); }
          }
        });
      }
    },
    /** Gai mọc từ đất: một hàng gai lần lượt trồi lên theo hướng chiêu. */
    spikes(o = {}) {
      const n = Math.max(1, o.count ?? 6);
      const a = scene.topdown ? o.angle ?? 0 : Math.cos(o.angle ?? 0) < 0 ? Math.PI : 0;
      for (let i = 1; i <= n; i++) {
        tg.after(i * (o.every ?? 0.07), () => {
          const x = o.x + Math.cos(a) * (o.spacing ?? 18) * i;
          const y = o.y + Math.sin(a) * (o.spacing ?? 18) * i + (scene.topdown ? 0 : 6);
          if (scene.solidAt(x, y - 8)) return;
          const sp = keep(scene.add.triangle(x, y, 0, 14, 5, 0, 10, 14, hex(o.color ?? '#d8d0e8')).setOrigin(0.5, 1).setDepth(30));
          sp.setScale(1, 0.1);
          scene.tweens.add({ targets: sp, scaleY: 1, duration: 80, yoyo: true, hold: 220, onComplete: () => sp.destroy() });
          for (const t of targetsOf(o)) if (Math.abs(t.x - x) < 10 && Math.abs(t.y - y) < 18) strike({ ...o, x, y }, t);
        });
      }
    },
    /** Phân thân mồi nhử: để lại một bóng ở chỗ đứng, kẻ địch đuổi đánh bóng đó trong vài giây. */
    decoy(o = {}) {
      const raw = pl();
      if (!raw?.sprite) return;
      const sp = raw.sprite;
      const img = keep(scene.add.image(sp.x, sp.y, sp.texture.key, sp.frame.name).setOrigin(sp.originX, sp.originY).setScale(sp.scaleX, sp.scaleY).setFlipX(sp.flipX).setDepth(sp.depth - 1).setAlpha(0.75).setTint(hex(o.color ?? '#b07aff')));
      scene.tweens.add({ targets: img, alpha: 0.45, duration: 300, yoyo: true, repeat: -1 });
      const x = raw.x;
      const y = raw.y;
      scene.decoy = { x, y, feet: raw.feet ?? y + 8, state: 'normal', facing: 1, until: scene.time.now + (o.sec ?? 3) * 1000, rect: () => new Phaser.Geom.Rectangle(x - 5, y - 10, 10, 20), hurt: () => false };
      tg.after(o.sec ?? 3, () => { img.destroy(); scene.fx.burst('magic', x, y, 12); if (o.boom) tg.nova({ side: 'player', x, y, radius: 40, damage: o.boom, color: o.color ?? '#b07aff' }); });
    },
    /** Cuồng nộ: kỹ năng của người chơi gây thêm % sát thương trong vài giây. */
    rage(pct = 50, sec = 4) {
      scene.rageUntil = scene.time.now + sec * 1000;
      scene.rageMul = 1 + pct / 100;
      const sp = pl()?.sprite;
      if (sp) { sp.setTint(0xff6a6a); scene.time.delayedCall(sec * 1000, () => (pl().restoreTint ? pl().restoreTint() : sp.clearTint())); }
    },
    /** Đánh dấu mục tiêu: nhận thêm % sát thương từ kỹ năng. */
    mark(t, pct = 50, sec = 4) {
      const raw = t?.raw;
      if (!raw || raw.dead) return;
      raw.markUntil = scene.time.now + sec * 1000;
      raw.markMul = 1 + pct / 100;
      tg.sticker({ sprite: 'st:target', x: raw.x, y: raw.y - 18, size: 0.7, duration: sec, anim: 'pulse', color: '#ff5470' });
    },
    /** Dựng cầu / bục ngang dưới chân phía trước (màn hình ngang), tự biến mất. */
    bridge(x, y, angle, length = 4, duration = 4, color = '#c8a26a') {
      const dir = Math.cos(angle) < 0 ? -1 : 1;
      const cy = Math.floor((y + 12) / T);
      const cells = [];
      for (let i = 1; i <= length; i++) {
        const cx = Math.floor(x / T) + dir * i;
        if (tg.tile(cx, cy) !== '.') continue;
        setSolid(scene, cx, cy, true);
        cells.push({ cx, cy, box: keep(scene.add.rectangle(cx * T + 8, cy * T + 8, 16, 16, hex(color), 0.9).setStrokeStyle(1, 0xffffff, 0.5).setDepth(11)) });
      }
      tg.after(duration, () => { for (const c of cells) { setSolid(scene, c.cx, c.cy, false); c.box.destroy(); } });
    },
    /** Gọi thêm kẻ địch quanh (x, y). */
    summon(o = {}) {
      const ids = o.enemy && project().enemies[o.enemy] ? [o.enemy] : o.caster?.id ? [o.caster.id] : level.enemyIds;
      if (!ids.length) return;
      for (let i = 0; i < Math.max(1, o.count ?? 2); i++) {
        const e = tg.spawn(tg.pick(ids), o.x + (i % 2 ? 1 : -1) * (16 + i * 6), o.y - 4);
        if (e) scene.fx.burst('magic', e.x, e.y, 10);
      }
    },
  });

  // ---------------------------------------------------------------- dịch các file
  const mods = [];
  for (const f of [...files, ...abilities]) {
    const kind = f.kind ?? kindOf(f.path);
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
    const id = f.id ?? f.path.replace(/^[a-z]+\//, '').replace(/\.js$/, '');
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
  const enemyMods = (id) => mods.filter((m) => m.kind === 'enemy' && m.id === id);

  // hình hiệu ứng + hạt dựng sẵn (lửa, băng, độc, điện...) cho kỹ năng
  ensureFxTextures(scene);
  for (const [name, [, cfg]] of Object.entries(FX_PRESETS)) if (!scene.fx.custom?.[name]) scene.fx.define(name, cfg);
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
      st.status = [];
      st.orbits = [];
    },
    /** Cuối khi dựng xong một vùng: gọi start. */
    levelStart() {
      this.emit('start');
    },
    update(dt) {
      st.dt = dt;
      st.time += dt;
      // trạng thái
      if (st.status.length) {
        const slowOf = new Map();
        for (const x of st.status) {
          const alive = x.isPlayer ? x.raw === pl() && pl()?.state !== 'dead' : !x.raw.dead;
          if (!alive || st.time > x.until) { x.done = true; continue; }
          if (x.kind === 'burn') {
            x.acc += dt;
            while (x.acc >= 0.5) {
              x.acc -= 0.5;
              const d = Math.max(1, Math.round(x.value * 0.5));
              if (x.isPlayer) {
                scene.run.hp -= d;
                scene.fx.number(pl().x, pl().y - 14, d, 'red');
                if (scene.ruleState) scene.ruleState.lastHp = scene.run.hp;
                if (scene.run.hp <= 0) { scene.run.hp = 0; pl().die(); }
              } else {
                x.raw.hp -= d;
                scene.fx.number(x.raw.x, x.raw.y - 14, d, 'gold');
                if (x.raw.hp <= 0 && !x.raw.dead) x.raw.die();
              }
              scene.fx.burst('embers', x.raw.x, x.raw.y - 4, 3);
            }
          } else if (!x.isPlayer && (x.kind === 'slow' || x.kind === 'haste')) slowOf.set(x.raw, (slowOf.get(x.raw) ?? 1) * x.value);
        }
        for (const x of st.status.filter((y) => y.done && !y.isPlayer)) if (!x.raw.dead && !st.status.some((y) => !y.done && y.raw === x.raw && y.kind !== 'haste')) x.raw.restoreTint?.();
        st.status = st.status.filter((x) => !x.done);
        // tốc độ kẻ địch theo chậm / tăng tốc
        for (const e of scene.enemies) {
          const k = slowOf.get(e);
          if (k != null) { e.spd0 ??= e.speed; e.speed = e.spd0 * k; } else if (e.spd0 != null) { e.speed = e.spd0; e.spd0 = undefined; }
        }
      }
      // vệ tinh xoay quanh
      for (const ob of st.orbits) {
        const c = ob.caster?.raw ?? (ob.o.side === 'player' ? pl() : null);
        if (st.time > ob.until || (ob.caster && ob.caster.dead) || (!c && ob.o.side === 'player')) { ob.done = true; ob.sprites.forEach((sp) => sp.destroy()); continue; }
        const cx = c ? c.x : ob.o.x;
        const cy = c ? c.y - 4 : ob.o.y;
        ob.a += dt * 4;
        ob.sprites.forEach((sp, i) => {
          const a = ob.a + (Math.PI * 2 * i) / ob.sprites.length;
          sp.setPosition(cx + Math.cos(a) * ob.radius, cy + Math.sin(a) * ob.radius * (scene.topdown ? 1 : 0.8));
          for (const t of targetsOf(ob.o)) {
            if ((ob.cd.get(t) ?? -1) > st.time || Math.hypot(t.x - sp.x, t.y - 4 - sp.y) > 11) continue;
            ob.cd.set(t, st.time + 0.5);
            strike({ ...ob.o, x: cx, y: cy }, t);
          }
        });
        if (ob.o.trail && Math.random() < 0.3) scene.fx.burst(ob.o.trail, ob.sprites[0].x, ob.sprites[0].y, 1);
      }
      st.orbits = st.orbits.filter((x) => !x.done);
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
      for (const m of enemyMods(e.id)) call(m, 'spawn', wrapEnemy(e));
    },
    /** true = mã đã điều khiển kẻ địch khung này (bỏ qua hành vi có sẵn). */
    enemyUpdate(e, dt) {
      let own = false;
      for (const m of enemyMods(e.id)) if (call(m, 'update', wrapEnemy(e), dt) === true) own = true;
      return own;
    },
    enemyHit(e, dmg) {
      if (e.invUntil > st.time) return 0;
      for (const m of enemyMods(e.id)) {
        const r = call(m, 'hit', wrapEnemy(e), dmg);
        if (Number.isFinite(r)) dmg = Math.max(0, r);
      }
      return dmg;
    },
    enemyDie(e) {
      for (const m of enemyMods(e.id)) call(m, 'die', wrapEnemy(e));
      this.emit('kill', wrapEnemy(e));
    },
    /** Sửa sát thương người chơi nhận (hàm hurt trả về số mới). */
    hurtAmount(dmg) {
      const r = this.emit('hurt', dmg);
      return Number.isFinite(r) ? Math.max(0, r) : dmg;
    },
    /** Tung một kỹ năng của Xưởng kỹ năng theo mã (nút kỹ năng / tổ hợp phím). */
    castAbility(id) {
      const m = byKind('skill', id);
      if (!m?.api.use) return false;
      const ab = project().abilities?.[id];
      call(m, 'use', { id, name: ab?.name, cooldown: ab?.cooldown ?? 1, damage: 0 });
      return true;
    },
    /** true = kỹ năng do mã xử lý. */
    useSkill(id, skill) {
      const m = byKind('skill', id);
      this.emit('skill', id);
      if (!m?.api.use) return false;
      call(m, 'use', { id, ...skill, damage: Math.round((skill.damage ?? 10) * (scene.skillMul?.() ?? 1)) });
      return true;
    },
    /** Ô bản đồ do mã điều khiển: ô tự tạo (35 ký hiệu) hoặc cơ chế có sẵn đã có file tile/<ký hiệu>.js. */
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
