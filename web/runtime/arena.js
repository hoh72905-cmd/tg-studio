// ⚔ Đấu trường: người chơi chọn tướng (đội hình của game hoặc 126 tướng có sẵn), đổi chiêu / ghép chiêu tuỳ thích,
// chọn bản đồ (đấu trường ngang, đấu trường đi tự do, hoặc một vùng đất của game) rồi đấu với máy hoặc với một người
// khác qua mạng (PeerJS / WebRTC: hai máy nối thẳng với nhau, máy chủ công cộng chỉ dùng để "bắt tay").
//
// Mạng: mỗi máy tự chạy nhân vật của mình và gửi vị trí 20 lần / giây. Đòn của mình trúng "bóng" đối thủ thì gửi
// sát thương / hiệu ứng sang máy đối thủ áp dụng. Chiêu đối thủ tung được diễn lại trên máy mình chỉ bằng hình
// (phe 'ghost' của scripting.js) - không gây sát thương hai lần.
import { sfx } from './audio.js';
import { cleanAbility } from './abilities.js';
import { faceTo, userSprite } from './custom.js';
import { bodyScale, heroScale, newFx } from './actor.js';
import { ROLES, kitAbility, kitById, kitList } from './kits.js';
import { project, setProject } from './project.js';

const SLOTS = ['K', 'U', 'I', 'O', 'P'];
const SLOT_LABEL = { K: 'K', U: 'U', I: 'I', O: 'O (chiêu cuối)', P: 'Nội tại' };
const WIN_SCORE = 3;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');

// ---------------------------------------------------------------- bản đồ đấu trường
const PLAT_ARENA = (() => {
  const W = 46;
  const H = 17;
  const g = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (x === 0 || x === W - 1 || y === 0 || y >= H - 2 ? '#' : '.')));
  const plat = (x0, x1, y) => { for (let x = x0; x <= x1; x++) g[y][x] = '='; };
  plat(8, 13, 11); plat(32, 37, 11); plat(19, 26, 8); plat(3, 6, 7); plat(39, 42, 7); plat(14, 17, 4); plat(28, 31, 4);
  for (const x of [21, 22, 23, 24]) g[14][x] = '#';
  g[14][4] = 'P';
  return g.map((r) => r.join(''));
})();
const TD_ARENA = (() => {
  const W = 40;
  const H = 24;
  const g = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (x === 0 || x === W - 1 || y === 0 || y === H - 1 ? '#' : '.')));
  const block = (x0, y0, w, hh) => { for (let y = y0; y < y0 + hh; y++) for (let x = x0; x < x0 + w; x++) g[y][x] = '#'; };
  block(9, 5, 2, 3); block(29, 5, 2, 3); block(9, 16, 2, 3); block(29, 16, 2, 3); block(18, 10, 4, 4); block(15, 3, 1, 2); block(24, 19, 1, 2);
  g[12][4] = 'P';
  return g.map((r) => r.join(''));
})();
/** Bản đồ chọn được: 2 đấu trường dựng sẵn + mọi vùng đất của game. */
export function arenaMaps(p = project()) {
  return [
    { id: 'arena-plat', name: '🏃 Đấu trường ngang', desc: 'Màn hình ngang có trọng lực, nhiều bục nhảy.', genre: 'platformer' },
    { id: 'arena-td', name: '🧭 Đấu trường đi tự do', desc: 'Nhìn từ trên, đi 8 hướng, cột đá che chắn.', genre: 'topdown' },
    ...p.biomes.map((b, i) => ({ id: `biome-${i}`, name: `🗺 ${b.name}`, desc: `Vùng đất của game (${(b.genre ?? p.genre) === 'topdown' ? 'đi tự do' : 'màn hình ngang'}).`, genre: b.genre ?? p.genre, biome: i })),
  ];
}

// ---------------------------------------------------------------- tướng & bộ chiêu
/** Danh sách tướng: đội hình tự làm của game (project.roster) + 126 tướng có sẵn. */
export function champions(p = project()) {
  const own = (p.roster ?? []).map((r) => ({ id: `roster:${r.id}`, name: r.name, icon: r.icon || 'em:⭐', role: 'own', roleName: 'Tướng của game', hp: r.hp || p.hero.hp, speed: r.speed || p.hero.speed, look: { asset: p.hero.asset ?? null, sprite: p.hero.sprite, scale: p.hero.scale },
    slots: Object.fromEntries(SLOTS.map((k, i) => [k, (i < 4 ? r.skills?.[i] : r.passive) ? `ab:${i < 4 ? r.skills[i] : r.passive}` : null])) }));
  const kits = kitList().map((k) => ({ id: `kit:${k.id}`, name: k.name, icon: k.icon, role: k.role, roleName: k.roleName, color: k.color, hp: k.stats.hp, speed: k.stats.speed, look: { asset: ROLES[k.role]?.look ?? null, sprite: 'knight', scale: 1.25 },
    slots: Object.fromEntries(SLOTS.map((s, i) => [s, `kit:${k.id}:${i}`])) }));
  return [...own, ...kits];
}
/** Kỹ năng theo mã tham chiếu: 'kit:<tướng>:<i>' (thư viện) | 'ab:<mã>' (kỹ năng của game). */
export function skillFrom(ref, p = project()) {
  if (!ref) return null;
  if (ref.startsWith('ab:')) return p.abilities?.[ref.slice(3)] ? cleanAbility(structuredClone(p.abilities[ref.slice(3)])) : null;
  const [, kid, i] = ref.split(':');
  return kitAbility(kid, Number(i));
}
/** Mọi chiêu đổi được: chiêu của game (nhân vật dùng được) + 630 chiêu của 126 tướng. */
export function skillPool(p = project()) {
  const out = [];
  for (const [id, a] of Object.entries(p.abilities ?? {})) if (a.owner !== 'env' && a.users?.hero && !id.startsWith('ar-')) out.push({ ref: `ab:${id}`, name: a.name, desc: a.desc ?? '', icon: a.icon, from: 'Kỹ năng của game' });
  for (const k of kitList()) k.skills.forEach((s, i) => out.push({ ref: `kit:${k.id}:${i}`, name: s.n, desc: s.d, icon: s.ic, from: `${k.name} · ${['K', 'U', 'I', 'O', 'Nội tại'][i]}` }));
  return out;
}
/** 5 kỹ năng (đã làm sạch) của một bộ chiêu, theo ô K U I O P. */
function buildAbilities(build, p) {
  const out = {};
  for (const s of SLOTS) {
    const a = skillFrom(build.slots?.[s], p);
    if (!a) continue;
    out[s] = { ...a, owner: 'char', users: { hero: true, enemies: [] }, trigger: s === 'P' ? (a.trigger?.type === 'key' ? { type: 'timer', every: 8 } : a.trigger) : { ...a.trigger, type: 'key' }, on: true, ejected: false };
  }
  return out;
}

// ---------------------------------------------------------------- dự án trận đấu
/**
 * Dự án cho một trận: nhân vật mang bộ chiêu đã chọn, bản đồ đã chọn, không có quái (trừ "máy" khi đấu với máy).
 * mine / rival: { name, hp, speed, look, abilities: { K, U, I, O, P } }.
 */
export function arenaProject(base, { mine, rival, mapId, bot = false, side = 'host' }) {
  const p = structuredClone(base);
  const map = arenaMaps(base).find((m) => m.id === mapId) ?? arenaMaps(base)[0];
  p.campaign = { ...p.campaign, enabled: false };
  p.rules = { ...p.rules, goal: 'exit', triggers: [], darkness: false };
  p.code = { files: {}, tiles: p.code?.tiles ?? {} }; // mã tự viết của game không chạy trong đấu trường (tránh luật lạ)
  p.abilities = {};
  const slots = { J: 'attack', L: 'roll', K: '', U: '', I: '', O: '' };
  for (const [s, a] of Object.entries(mine.abilities)) {
    p.abilities[`ar-${s}`] = a;
    if (s !== 'P') slots[s] = `ability:ar-${s}`;
  }
  p.hero = { ...p.hero, name: mine.name, hp: mine.hp, speed: mine.speed, slots, combos: [], asset: mine.look?.asset ?? null, sprite: mine.look?.sprite ?? p.hero.sprite, scale: mine.look?.scale ?? p.hero.scale, flasks: 1 };
  let biomeIndex = 0;
  if (map.biome != null) {
    biomeIndex = map.biome;
    p.biomes = p.biomes.map((b) => ({ ...b, enemies: {}, boss: null }));
  } else {
    p.biomes = [{ ...p.biomes[0], id: 'arena', name: map.name.replace(/^\S+\s/, ''), enemies: {}, boss: null, genre: map.genre, useMap: true, map: { rows: map.genre === 'topdown' ? TD_ARENA : PLAT_ARENA } }];
  }
  const biome = p.biomes[biomeIndex];
  // máy: một kẻ địch mang bộ chiêu của tướng đối thủ (tự tung chiêu mỗi vài giây)
  if (bot && rival) {
    const td = map.genre === 'topdown';
    p.enemies.__rival = { archetype: td ? 'td-chaser' : 'shambler', name: rival.name, hp: Math.round(rival.hp * 1.6), damage: 9, speed: td ? 62 : 55, aggro: 600, ash: 0, gold: [0, 0], asset: rival.look?.asset ?? null, tint: '#ffffff', scale: 1.3 };
    let k = 0;
    for (const [s, a] of Object.entries(rival.abilities)) {
      if (s === 'P') continue;
      p.abilities[`bot-${s}`] = { ...a, users: { hero: false, enemies: ['__rival'] }, etrigger: { type: 'timer', every: 2.4 + k * 0.9, range: 260 } };
      k++;
    }
    biome.enemies = {};
  }
  // chiêu của người chơi kia: chỉ diễn lại hình ảnh
  p.arena = { mode: bot ? 'bot' : 'online', side, map: map.id, biome: biomeIndex, ghosts: bot ? {} : Object.fromEntries(Object.entries(rival?.abilities ?? {}).map(([s, a]) => [`g-${s}`, a])) };
  return { project: p, biome: biomeIndex, genre: map.genre };
}

// ---------------------------------------------------------------- kết nối
/** Kết nối trong cùng máy (2 tab / 2 khung): BroadcastChannel - để thử nhanh và kiểm thử tự động. */
class LocalNet {
  constructor(code) {
    this.id = Math.random().toString(36).slice(2);
    this.ch = new BroadcastChannel(`tg-arena-${code}`);
    this.ch.onmessage = (e) => e.data?.from !== this.id && this.onmsg?.(e.data.m);
  }
  send(m) { this.ch.postMessage({ from: this.id, m }); }
  close() { this.ch.close(); this.onclose = null; }
}
let peerLib = null;
function loadPeer() {
  if (window.Peer) return Promise.resolve();
  peerLib ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'vendor/peerjs.min.js';
    s.onload = resolve;
    s.onerror = () => reject(new Error('Không tải được thư viện kết nối (vendor/peerjs.min.js).'));
    document.head.append(s);
  });
  return peerLib;
}
/** Kết nối qua mạng: PeerJS (WebRTC). Chủ phòng giữ mã "tgarena-<mã phòng>", người vào nối tới mã đó. */
class PeerNet {
  static async open(code, role) {
    await loadPeer();
    const net = new PeerNet();
    return new Promise((resolve, reject) => {
      const peer = (net.peer = role === 'host' ? new window.Peer(`tgarena-${code}`) : new window.Peer());
      const fail = (err) => reject(new Error(err?.type === 'unavailable-id' ? 'Mã phòng đang bị dùng - tạo phòng khác.' : err?.type === 'peer-unavailable' ? 'Không thấy phòng này (sai mã hoặc chủ phòng đã thoát).' : err?.type === 'network' || err?.type === 'server-error' ? 'Không kết nối được máy chủ bắt tay - kiểm tra mạng.' : `Lỗi kết nối: ${err?.type ?? err}`));
      peer.on('error', (err) => (net.ready ? net.onclose?.(err) : fail(err)));
      peer.on('open', () => {
        if (role === 'host') {
          net.ready = true;
          resolve(net);
          peer.on('connection', (conn) => (net.conn ? conn.close() : net.attach(conn)));
        } else {
          const conn = peer.connect(`tgarena-${code}`, { reliable: true, serialization: 'json' });
          conn.on('open', () => { net.ready = true; resolve(net); });
          net.attach(conn);
          setTimeout(() => !net.ready && fail({ type: 'peer-unavailable' }), 12000);
        }
      });
    });
  }
  attach(conn) {
    this.conn = conn;
    conn.on('data', (m) => this.onmsg?.(m));
    conn.on('close', () => this.onclose?.());
    if (conn.open) this.onopen?.();
    else conn.on('open', () => this.onopen?.());
  }
  send(m) { if (this.conn?.open) this.conn.send(m); }
  close() { this.onclose = null; try { this.conn?.close(); this.peer?.destroy(); } catch { /* đã đóng */ } }
}
export async function openNet(code, role, { local = false } = {}) {
  return local ? new LocalNet(code) : PeerNet.open(code, role);
}

// ---------------------------------------------------------------- "bóng" của đối thủ trong màn chơi của mình
/** Nhân vật của người chơi kia: đứng ở vị trí họ gửi sang; đòn của mình trúng bóng thì gửi sát thương sang máy họ. */
class RemoteFighter {
  constructor(scene, info, send) {
    this.scene = scene;
    this.send = send;
    this.id = '__remote';
    this.remoteFighter = true;
    this.def = { name: info.name, gold: [0, 0], ash: 0, archetype: 'remote' };
    this.boss = false;
    this.dead = false;
    this.active = true;
    this.maxHp = info.hp;
    this.hp = info.hp;
    this.facing = -1;
    this.state = 'normal';
    this.fx = newFx();
    this.td = Boolean(scene.topdown);
    const sc = (this.sc = heroScale(info.look ?? {}));
    this.h = Math.round((this.td ? 14 : 18) * bodyScale(sc));
    const W = scene.level.width * 16;
    this.tx = this._x = W - 60;
    this.ty = this._y = scene.player?.y ?? 100;
    const look = info.look ?? {};
    const custom = look.asset ? userSprite(scene, look.asset, this._x, this._y, this.td ? 16 : 24, { min: 16, max: 44 }) : null;
    this.knight = !custom && !(this.td && Number.isInteger(look.sprite));
    this.sprite = custom ?? (this.knight ? scene.add.sprite(this._x, this._y, 'k-idle').play('k-idle') : scene.add.sprite(this._x, this._y, `tdtiles-${scene.run.biome}`, look.sprite));
    this.sprite.setOrigin(0.5, this.td && !this.knight ? 0.92 : 1).setDepth(29);
    const k = this.td && this.knight ? 0.85 : 1;
    this.sprite.setScale(this.sprite.scaleX * sc * k, this.sprite.scaleY * sc * k);
    this.baseSX = this.sprite.scaleX;
    this.baseSY = this.sprite.scaleY;
    this.tag = scene.add.text(this._x, this._y, info.name, { fontFamily: 'monospace', fontSize: '7px', color: '#ff9aa5', stroke: '#000000', strokeThickness: 2, resolution: 3 }).setOrigin(0.5, 1).setDepth(61);
    this.bar = scene.add.graphics().setDepth(61);
    this.t = 0;
  }
  get x() { return this._x; }
  get y() { return this._y; }
  get feet() { return this.td ? this._y + 4 : this._y + this.h / 2; }
  get height() { return this.h; }
  rect() {
    return this.td ? new Phaser.Geom.Rectangle(this._x - 6, this._y - 8 * this.sc, 12, 8 * this.sc + 6) : new Phaser.Geom.Rectangle(this._x - 5, this._y - this.h / 2, 10, this.h);
  }
  restoreTint() { this.sprite.clearTint(); }
  /** Bị đòn của mình trúng: gửi sát thương sang máy đối thủ (máy đó tự trừ máu, tự tính né / bất tử). */
  takeHit(amount, { fromX, fromY, knock = 80, stun = 0 } = {}) {
    if (this.dead || this.ghostly) return 0;
    const dmg = Math.max(1, Math.min(9999, Math.round(amount * (this.markUntil > this.scene.time.now ? this.markMul ?? 1 : 1))));
    this.send({ t: 'hit', d: dmg, x: Math.round(fromX ?? this._x), y: Math.round(fromY ?? this._y), k: Math.round(knock), s: stun });
    this.sprite.setTintFill(0xffffff);
    this.scene.time.delayedCall(70, () => this.sprite.active && this.sprite.clearTint());
    return dmg;
  }
  /** Hiệu ứng lên mục tiêu (choáng, chậm, đẩy...): máy đối thủ tự áp dụng lên nhân vật của họ. */
  remote(kind, args) { this.send({ t: 'fx', k: kind, a: args }); }
  die() {}
  idleOffscreen() { this.update(1 / 60); }
  apply(s) {
    if (!this.sprite?.active) return; // bóng cũ (màn đã dựng lại)
    this.tx = s.x;
    this.ty = s.y;
    if (Math.hypot(s.x - this._x, s.y - this._y) > 120) { this._x = s.x; this._y = s.y; } // dịch chuyển xa: nhảy thẳng tới
    this.facing = s.f || this.facing;
    this.hp = s.hp;
    this.maxHp = s.mh || this.maxHp;
    if (s.st === 'attack' && this.state !== 'attack') this.slash();
    this.state = s.st;
    this.hidden = Boolean(s.hid);
    this.ghostly = s.st === 'dead';
    if (this.knight && s.an && this.scene.anims.exists(s.an) && this.sprite.anims.currentAnim?.key !== s.an) this.sprite.play(s.an);
  }
  slash() {
    const g = this.scene.add.graphics().setDepth(32);
    const cx = this._x;
    const cy = this._y - (this.td ? 6 : 2);
    const r = 22 * this.sc;
    g.lineStyle(3, 0xffb0b0, 0.9).beginPath();
    if (this.facing > 0) g.arc(cx, cy, r, -1.3, 0.9); else g.arc(cx, cy, r, Math.PI - 0.9, Math.PI + 1.3);
    g.strokePath();
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 160, onComplete: () => g.destroy() });
  }
  update(dt) {
    if (!this.sprite?.active) return;
    this.t += dt;
    const k = Math.min(1, dt * 14);
    this._x += (this.tx - this._x) * k;
    this._y += (this.ty - this._y) * k;
    const f = this.fx;
    const moving = Math.abs(this.tx - this._x) + Math.abs(this.ty - this._y) > 0.6;
    const bob = !this.knight && moving ? Math.abs(Math.sin(this.t * 12)) * 1.5 : 0;
    const angle = this.state === 'roll' ? this.t * 1500 * (this.facing || 1) : 0;
    faceTo(this.sprite.setPosition(Math.round(this._x + f.dx), Math.round(this.feet - bob + f.dy)), this.facing).setAngle(angle + f.angle).setScale(this.baseSX * f.sx, this.baseSY * f.sy);
    this.sprite.setAlpha((this.ghostly ? 0.25 : this.hidden ? 0.12 : 1) * f.alpha);
    if (this.td) this.sprite.setDepth(20 + this.feet * 0.001);
    const top = this.feet - this.sprite.displayHeight - 3;
    this.tag.setPosition(this._x, top - 3).setAlpha(this.hidden ? 0.2 : 1);
    this.bar.clear().fillStyle(0x000000, 0.7).fillRect(this._x - 13, top - 2, 26, 3).fillStyle(0xff5470, 1).fillRect(this._x - 13, top - 2, 26 * Math.max(0, this.hp / Math.max(1, this.maxHp)), 3);
    if (this.hidden) this.bar.clear();
  }
  destroy() {
    this.sprite.destroy();
    this.tag.destroy();
    this.bar.destroy();
  }
}

// ---------------------------------------------------------------- trận đấu
export class ArenaMatch {
  /**
   * opts: { game, base (dự án gốc), mine, rival, mapId, bot, net, side: 'host' | 'guest', code, ui: { toast, onEnd(result) } }
   */
  constructor(opts) {
    Object.assign(this, opts);
    this.score = { me: 0, them: 0 };
    this.ended = false;
  }
  sc() { return this.game.scene.getScene('game'); }
  start() {
    const built = arenaProject(this.base, { mine: this.mine, rival: this.rival, mapId: this.mapId, bot: this.bot, side: this.side });
    this.biome = built.biome;
    window.TG_PROJECT = setProject(built.project);
    if (this.net) {
      this.net.onmsg = (m) => this.receive(m);
      this.net.onclose = () => this.end(this.score.me >= this.score.them ? 'win' : 'lose', 'Đối thủ đã rời trận.');
    }
    const s = this.sc();
    if (s.scene.isPaused()) s.scene.resume();
    s.startRun(null, { biome: this.biome });
    this.hud = document.createElement('div');
    this.hud.className = 'tt-arena';
    document.getElementById('ui')?.append(this.hud);
    this.paintHud();
    this.timer = setInterval(() => this.tick(), 50);
  }
  paintHud() {
    if (!this.hud) return;
    this.hud.textContent = `⚔ ${this.mine.name} ${this.score.me} : ${this.score.them} ${this.rival?.name ?? 'Đối thủ'}${this.code ? ` · phòng ${this.code}` : ''} · ai hạ đối thủ ${WIN_SCORE} lần trước thắng`;
  }
  /** Mỗi 50ms: gắn trận vào cảnh (cảnh có thể đổi khi đổi kiểu bản đồ), đặt chỗ xuất phát, gửi vị trí. */
  tick() {
    const s = this.sc();
    if (this.ended || !s || s.mode !== 'playing' || !s.player) return;
    s.arena = this;
    if (s.__arenaLevel !== s.level) {
      s.__arenaLevel = s.level;
      s.completeBiome = () => s.toast(`⚔ Hạ ${this.rival?.name ?? 'đối thủ'} ${WIN_SCORE} lần để thắng!`);
      s.interactables = s.interactables.filter((it) => !String(it.label ?? '').match(/tiếp|tầng|khoá|Đi tiếp/i));
      // chỗ xuất phát: chủ phòng ở điểm xuất phát, người vào ở phía bên kia (đấu trường đối xứng) / ở cổng ra (bản đồ vùng đất)
      if (this.side === 'guest') {
        const at = this.farSpot(s);
        const b = s.player.body.body;
        b.reset(at.x, s.topdown ? at.y : at.y - b.halfHeight - 1);
        s.player.facing = -1;
      }
      if (this.bot) this.spawnBot(s);
      this.remoteFighter = null;
    }
    if (this.net && this.rival && !this.remoteFighter?.sprite?.active) {
      this.remoteFighter = new RemoteFighter(s, this.rival, (m) => this.net.send(m));
      s.enemies.push(this.remoteFighter);
    }
    if (this.net) {
      const p = s.player;
      this.net.send({ t: 's', x: Math.round(p.x), y: Math.round(p.y), f: p.facing, st: p.state, an: p.sprite?.anims?.currentAnim?.key ?? null, hp: Math.round(s.run.hp), mh: s.run.maxHp, hid: s.hiddenUntil > s.time.now ? 1 : 0 });
    }
  }
  /** Chỗ đứng phía bên kia: đối xứng ở đấu trường dựng sẵn; ở bản đồ vùng đất: chỗ cổng ra (luôn đứng được). Trả về { x, y } (y = chân / tâm ô). */
  farSpot(s) {
    if (s.level.biome?.id === 'arena') {
      const W = s.level.width * 16;
      return { x: W - s.player.x, y: s.topdown ? s.player.y : s.player.feet };
    }
    if (s.topdown) {
      const d = s.level.door ?? s.level.exit;
      return d ? { x: d.cx * 16 + 8, y: d.cy * 16 + 8 } : { x: s.player.x + 60, y: s.player.y };
    }
    const door = s.level.entities?.find((e) => e.type === 'door');
    return door ? { x: door.x, y: door.y } : { x: s.player.x + 80, y: s.player.feet };
  }
  spawnBot(s) {
    if (s.enemies.some((e) => e.id === '__rival' && !e.dead)) return;
    const at = this.farSpot(s);
    const e = s.createEnemy('__rival', at.x, at.y, 1);
    if (e) { e.active = true; e.facing = -1; s.fx.burst('magic', e.x, e.y, 16); }
  }
  /** Mình vừa tung chiêu: báo máy đối thủ diễn lại hình ảnh. */
  onCast(id, x, y, a) {
    const slot = /^ar-([KUIOP])$/.exec(id)?.[1];
    if (slot && this.net) this.net.send({ t: 'c', s: slot, x: Math.round(x), y: Math.round(y), a: Math.round(a * 1000) / 1000 });
  }
  receive(m) {
    const s = this.sc();
    if (!m || this.ended) return;
    if (m.t === 'bye') return this.end('win', 'Đối thủ đã rời trận.');
    if (m.t === 'win') return this.end(m.me ? 'lose' : 'win'); // đối thủ báo kết thúc (đồng bộ tỉ số)
    if (!s || s.mode !== 'playing' || !s.player) return;
    const pl = s.player;
    const api = s.scripts?.tg.player;
    if (m.t === 's') this.remoteFighter?.apply(m);
    else if (m.t === 'c') {
      const r = this.remoteFighter;
      if (r && /^[KUIOP]$/.test(m.s)) s.scripts?.castGhost(`g-${m.s}`, m.x, m.y, m.a, r);
    } else if (m.t === 'hit') {
      if (pl.state === 'dead') return;
      const dmg = Math.max(1, Math.min(9999, Number(m.d) || 1));
      const ok = pl.hurt(dmg, Number(m.x) || pl.x - pl.facing, { fromY: Number(m.y) || pl.y });
      if (ok && m.s > 0) api?.stun(Math.min(3, m.s));
    } else if (m.t === 'fx') {
      const ALLOWED = ['stun', 'slow', 'burn', 'knock', 'launch', 'fear', 'charm', 'disarm', 'weaken', 'push'];
      if (!ALLOWED.includes(m.k) || !api || pl.state === 'dead' || (pl.iframes > 0 && pl.state === 'roll')) return;
      const args = (Array.isArray(m.a) ? m.a : []).slice(0, 3).map((v) => Math.max(-2000, Math.min(2000, Number(v) || 0)));
      api[m.k](...args);
    } else if (m.t === 'dead') {
      this.score.me++;
      this.paintHud();
      sfx('crit');
      s.toast(`💥 Hạ ${this.rival.name}! ${this.score.me} : ${this.score.them}`);
      if (this.score.me >= WIN_SCORE) { this.net?.send({ t: 'win', me: true }); this.end('win'); }
    }
  }
  /** Nhân vật của mình gục: báo đối thủ, hồi sinh sau 2 giây. */
  onDeath() {
    const s = this.sc();
    this.score.them++;
    this.paintHud();
    this.net?.send({ t: 'dead' });
    if (this.score.them >= WIN_SCORE) { this.net?.send({ t: 'win', me: false }); return this.end('lose'); }
    s?.toast(`☠ Bạn bị hạ! ${this.score.me} : ${this.score.them} - hồi sinh sau 2 giây`);
    setTimeout(() => this.respawn(), 2000);
  }
  /** Máy (đấu với máy) bị hạ. */
  onRivalDown() {
    const s = this.sc();
    this.score.me++;
    this.paintHud();
    if (this.score.me >= WIN_SCORE) return this.end('win');
    s?.toast(`💥 Hạ ${this.rival.name}! ${this.score.me} : ${this.score.them}`);
    setTimeout(() => { const s2 = this.sc(); if (!this.ended && s2?.player) this.spawnBot(s2); }, 1500);
  }
  respawn() {
    const s = this.sc();
    if (this.ended || !s) return;
    s.run.hp = s.run.maxHp;
    s.run.flasks = s.run.maxFlasks;
    s.buildLevel(this.biome); // dựng lại đấu trường: nhân vật mới ở chỗ xuất phát
  }
  end(result, why = '') {
    if (this.ended) return;
    this.ended = true;
    clearInterval(this.timer);
    this.hud?.remove();
    const s = this.sc();
    if (s) s.arena = null;
    this.net?.send({ t: 'bye' });
    setTimeout(() => this.net?.close(), 300);
    this.ui?.onEnd?.({ result, why, score: { ...this.score }, mine: this.mine, rival: this.rival });
  }
}

/** Thông tin một bộ chiêu để gửi / dùng: { name, hp, speed, look, abilities }. */
export function fighterOf(build, p = project()) {
  const champ = champions(p).find((c) => c.id === build.champ) ?? champions(p)[0];
  const slots = { ...champ.slots, ...(build.slots ?? {}) };
  return { name: build.name || champ.name, icon: champ.icon, hp: champ.hp, speed: champ.speed, look: champ.look, abilities: buildAbilities({ slots }, p), slots };
}
export { SLOTS, SLOT_LABEL, WIN_SCORE, kitById };
