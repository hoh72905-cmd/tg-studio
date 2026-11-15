// Màn chơi chính: dựng bản đồ, sinh vật thể, xử lý chiến đấu, đạn, vật phẩm, lượt chơi (chết là chơi lại).
// Giao diện (HUD, menu) là HTML, nói chuyện với scene qua this.game.events.
import { playMusic, sfx } from './audio.js';
import { BOONS, GRAVITY, VIEW_H, VIEW_W, systemsOf, upgradeCost } from './defaults.js';
import { Enemy } from './enemies.js';
import { themeOf } from './themes.js';
import { biomeIndexOf, levelBonus, levelInfo, nextStage, stageById, starsFor, starsOf, xpFor } from './campaign.js';
import { goalText, rules } from './rules.js';
import { Fx } from './fx.js';
import { input } from './input.js';
import { CH, CW, ONE_WAY, SOLID, generateLevel, makeRng, toTiles } from './levelgen.js';
import { CORE, Player } from './player.js';
import { SLOT_ACTION, SLOT_DEFAULTS, biomeGenre } from './project.js';
import { createScripts, resetCore } from './scripting.js';
import { buildMechanics } from './mechanics.js';
import { project } from './project.js';
import { persist, save, unlockedPool, upgradeLevel } from './save.js';

const ONE_WAY_SET = new Set(ONE_WAY);
const COIN_FRAME = 15;
const CRATE_FRAME = 41;
const SPIKE_UP = 38;
const SPIKE_DOWN = 51;

/** Người chơi "ảo" ở rất xa: đưa cho kẻ địch khi nhân vật đang tàng hình. */
/** "Người chơi" đưa cho kẻ địch đang bị khống chế: coi như không có ai để đánh. */
const CC_PROXY = { x: 0, y: 0, feet: 0, state: 'dead', facing: 1, rect: () => new Phaser.Geom.Rectangle(-1e6, -1e6, 1, 1), hurt: () => false };
const HIDDEN = { x: -1e6, y: -1e6, feet: -1e6, state: 'normal', facing: 1, rect: () => new Phaser.Geom.Rectangle(-1e6, -1e6, 1, 1), hurt: () => false };

export class GameScene extends Phaser.Scene {
  constructor() {
    super('game');
  }

  create() {
    // Bảo vệ vòng lặp game: một lỗi lạ (ví dụ dữ liệu dự án bất thường) chỉ được ghi lại, game vẫn chạy tiếp thay vì đứng hình.
    const seen = new Set();
    this.sys.sceneUpdate = (time, delta) => {
      try {
        this.update(time, delta);
      } catch (err) {
        const key = String(err?.stack ?? err).split('\n').slice(0, 2).join('|');
        if (seen.has(key)) return;
        seen.add(key);
        console.error('Lỗi trong game (game vẫn chạy tiếp):', err);
        window.TG_ERRORS = [...(window.TG_ERRORS ?? []), String(err?.stack ?? err)];
      }
    };
    this.fx = new Fx(this);
    this.mode = 'menu';
    this.objects = [];
    this.colliders = [];
    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];
    this.interactables = [];
    this.hazards = [];
    this.crates = null;
    this.player = null;
    this.run = null;
    // viền tối quanh màn hình cho không khí hầm ngục
    const v = document.createElement('canvas');
    v.width = 480;
    v.height = 270;
    const g = v.getContext('2d');
    const grad = g.createRadialGradient(240, 135, 90, 240, 135, 300);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.75)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 480, 270);
    if (!this.textures.exists('vignette')) this.textures.addCanvas('vignette', v);
    this.add.image(0, 0, 'vignette').setOrigin(0).setScrollFactor(0).setDepth(90);
    // đổi kiểu bản đồ giữa lượt chơi (vùng đất khác thể loại): nhận lại lượt chơi đang dở, dựng tiếp vùng đó
    const swap = this.sys.settings.data?.swap;
    if (this.sys.settings.data?.menu) {
      this.attract();
      this.game.events.emit('scene-swap', this);
      return;
    }
    if (swap) {
      this.run = swap.run;
      this.mode = 'playing';
      resetCore();
      this.scripts = createScripts(this);
      this.buildLevel(this.run.biome);
      this.game.events.emit('scene-swap', this);
      if (swap.after === 'run-start') this.emit('run-start', this.run);
      return;
    }
    this.attract();
    this.game.events.emit('scene-ready', this);
  }

  emit(name, data) {
    this.game.events.emit(name, data);
  }
  toast(text) {
    this.emit('toast', text);
  }

  // ================================================================ lượt chơi
  newRun() {
    const hero = project().hero;
    const maxHp = hero.hp + 20 * upgradeLevel('vigor') + levelBonus().hp;
    return {
      biome: 0,
      hp: maxHp,
      maxHp,
      flasks: rules().hardcore ? 0 : hero.flasks + upgradeLevel('flask'),
      maxFlasks: rules().hardcore ? 0 : hero.flasks + upgradeLevel('flask'),
      gold: 0,
      ash: 0,
      banked: 0,
      kills: 0,
      weapon: hero.startWeapon,
      skill: hero.startSkill,
      boons: {},
      flasksUsed: 0,
      started: performance.now(),
      seed: Math.floor(Math.random() * 1e9),
      xp: 0,
      stage: null,
    };
  }

  /** Vùng index có kiểu bản đồ khác cảnh đang chạy: chuyển sang cảnh hợp kiểu (giữ nguyên lượt chơi). Trả về true nếu đã chuyển. */
  swapIfNeeded(index, after = null) {
    const want = biomeGenre(project(), index);
    if (want === (this.topdown ? 'topdown' : 'platformer')) return false;
    this.clearLevel();
    this.mode = 'swap';
    this.game.events.emit('swap-genre', { genre: want, data: { swap: { run: this.run, after } } });
    return true;
  }

  /** Bắt đầu lượt chơi: tự do (đi qua mọi vùng) hoặc một màn của chiến dịch (stageId). */
  startRun(stageId = null, { biome = 0 } = {}) {
    this.run = this.newRun();
    if (!stageId && biome > 0 && biome < project().biomes.length) this.run.biome = biome; // chơi tự do từ một vùng (bot thử, chơi thử vùng)
    // cơ chế trong game: thư viện kỹ năng (chọn đồ mang theo) + đền ước nguyện (phúc lành đã cầu)
    const sys = systemsOf(project());
    const pool = unlockedPool();
    if (sys.skillbook && save.start.skill && pool.skills.includes(save.start.skill)) this.run.skill = save.start.skill;
    if (sys.skillbook && save.start.weapon && pool.weapons.includes(save.start.weapon)) this.run.weapon = save.start.weapon;
    if (save.pendingBoon && BOONS.some((b) => b.id === save.pendingBoon)) {
      this.applyBoon(save.pendingBoon);
      this.run.hp = this.run.maxHp;
      this.run.flasks = this.run.maxFlasks;
      save.pendingBoon = null;
    }
    const stage = stageId ? stageById(stageId) : null;
    this.run.stage = stage;
    if (stage) this.run.biome = biomeIndexOf(stage);
    this.mode = 'playing';
    // mã tự viết (Xưởng mã): dịch lại mỗi lượt chơi, thông số lõi về mặc định trước
    resetCore();
    this.scripts = createScripts(this);
    save.best.runs++;
    persist();
    if (this.swapIfNeeded(this.run.biome, 'run-start')) return;
    this.buildLevel(this.run.biome);
    this.emit('run-start', this.run);
  }

  attract() {
    this.mode = 'menu';
    this.run = this.newRun();
    this.scripts = null; // màn nền của menu không chạy mã
    resetCore();
    this.buildLevel(0, { attract: true });
  }

  damageMul() {
    return (1 + 0.08 * upgradeLevel('might')) * (1 + 0.15 * (this.run.boons.brutality ?? 0)) * levelBonus().dmg;
  }
  skillMul() {
    return (1 + 0.08 * upgradeLevel('might')) * (1 + 0.2 * (this.run.boons.tactics ?? 0)) * levelBonus().dmg;
  }

  // ---------------------------------------------------------------- mục tiêu màn (chiến dịch)
  /** Gọi cuối buildLevel: mục tiêu "hạ N kẻ địch" khoá cổng tới khi đạt (không vượt quá số kẻ địch có trong màn). */
  setupObjective() {
    const R = rules();
    // mục tiêu: của màn chiến dịch, hoặc kiểu chơi trong Luật chơi (chơi tự do)
    const o = this.run?.stage?.objective ?? (R.goal && R.goal !== 'exit' ? { type: R.goal, count: R.goalValue } : null);
    const pool = this.enemies.filter((e) => !e.boss).length;
    this.objective = null;
    if (o?.type === 'kills' && pool > 0) this.objective = { type: 'kills', need: Math.max(1, Math.min(o.count ?? 10, pool)), have: 0 };
    else if (o?.type === 'survive') this.objective = { type: 'survive', need: Math.max(5, o.count ?? 60), have: 0, wave: 0 };
    else if (o?.type === 'collect') this.objective = { type: 'collect', need: Math.max(1, o.count ?? 50), have: 0, start: this.run.gold };
    else if (o?.type === 'timeattack') this.objective = { type: 'timeattack', need: Math.max(10, o.count ?? 90), have: 0 };
    this.objectiveType = o?.type ?? 'exit';
    this.emitObjective();
    // luật chơi sáng tạo
    if (!this.topdown) this.physics.world.gravity.y = (CORE.gravity || GRAVITY) * (R.gravity || 1);
    this.ruleState = { counters: {}, clock: 0, lowFired: false, lastHp: this.run.hp, speedUntil: 0, slowUntil: 0, second: 0 };
    this.setDarkness(R.darkness);
    this.fireRule('area');
  }
  emitObjective() {
    const o = this.objective;
    if (!o) return this.emit('objective', this.run?.stage || this.objectiveType === 'boss' ? goalText(this.run?.stage?.objective ?? { type: this.objectiveType }) : null);
    const v = Math.min(Math.floor(o.have), o.need);
    const text = {
      kills: `Hạ kẻ địch: ${v}/${o.need}`,
      survive: v >= o.need ? 'Đã sống sót! Tới cổng ra' : `Sống sót: ${o.need - v} giây`,
      collect: `Vàng: ${v}/${o.need}`,
      timeattack: `Còn ${Math.max(0, o.need - v)} giây`,
    }[o.type];
    this.emit('objective', text);
  }
  /** Lý do cổng ra đang khoá (null = mở). */
  lockReason() {
    if (this.door?.locked) return this.topdown ? 'Cửa bị khoá - hạ trùm trước' : 'Cổng bị khoá - hạ trùm trước';
    const o = this.objective;
    if (!o || o.have >= o.need || o.type === 'timeattack') return null;
    if (o.type === 'kills') return `Cổng khoá - hạ thêm ${o.need - o.have} kẻ địch`;
    if (o.type === 'survive') return `Cổng khoá - cố sống thêm ${Math.ceil(o.need - o.have)} giây`;
    if (o.type === 'collect') return `Cổng khoá - nhặt thêm ${o.need - Math.floor(o.have)} vàng`;
    return null;
  }

  // ---------------------------------------------------------------- luật chơi sáng tạo (rules.js)
  /** Gọi mỗi khung hình: đồng hồ mục tiêu, đợt quái, hồi máu, sự kiện bị đánh / máu thấp, quy tắc theo giờ. */
  tickRules(dt) {
    const R = rules();
    const st = this.ruleState;
    if (!st) return;
    const run = this.run;
    const o = this.objective;
    if (o?.type === 'survive' && o.have < o.need) {
      o.have += dt;
      if (o.have >= (o.wave + 1) * 7 && this.enemies.filter((e) => !e.dead).length < 25) {
        o.wave++;
        this.spawnExtra(1 + Math.floor(o.wave / 3));
      }
      if (o.have >= o.need) {
        this.toast('Đã sống sót! Cổng ra đã mở.');
        sfx('chest');
      }
    } else if (o?.type === 'collect') {
      const had = o.have;
      o.have = run.gold - o.start;
      if (had < o.need && o.have >= o.need) {
        this.toast('Đã đủ vàng! Cổng ra đã mở.');
        sfx('chest');
      }
    } else if (o?.type === 'timeattack') {
      o.have += dt;
      if (o.have >= o.need && this.mode === 'playing') {
        this.toast('Hết giờ!');
        this.finish(false);
        return;
      }
    }
    st.second += dt;
    if (st.second >= 0.5 && o) {
      st.second = 0;
      this.emitObjective();
    }
    if (R.regen > 0 && run.hp > 0) run.hp = Math.min(run.maxHp, run.hp + R.regen * dt);
    // bị đánh / máu thấp
    if (run.hp < st.lastHp - 0.5) this.fireRule('hurt');
    if (!st.lowFired && run.hp > 0 && run.hp < run.maxHp * 0.3) {
      st.lowFired = true;
      this.fireRule('lowhp');
    }
    st.lastHp = run.hp;
    // quy tắc "mỗi N giây"
    st.clock += dt;
    for (const [i, t] of (R.triggers ?? []).entries()) {
      if (t.when !== 'timer') continue;
      const every = Math.max(1, t.every || 10);
      const key = `t${i}`;
      st.counters[key] = (st.counters[key] ?? 0) + dt;
      if (st.counters[key] >= every) {
        st.counters[key] = 0;
        this.runAction(t);
      }
    }
    if (st.slowUntil && performance.now() > st.slowUntil) {
      st.slowUntil = 0;
      this.physics.world.timeScale = 1;
      this.anims.globalTimeScale = 1;
    }
    if (this.darkness) {
      const cam = this.cameras.main;
      this.darkness.setPosition(this.player.x - cam.scrollX, this.player.y - 6 - cam.scrollY);
    }
  }
  /** Một sự kiện xảy ra: chạy các quy tắc "Khi ... thì ..." khớp (mỗi N lần). */
  fireRule(event) {
    if (['gold', 'lowhp', 'boss', 'switch', 'key'].includes(event)) this.scripts?.emit(event === 'switch' ? 'lever' : event); // 'switch' là từ khoá JS: hàm mã tên lever
    const st = this.ruleState;
    if (!st) return;
    for (const [i, t] of (rules().triggers ?? []).entries()) {
      if (t.when !== event) continue;
      const key = `e${i}`;
      st.counters[key] = (st.counters[key] ?? 0) + 1;
      if (st.counters[key] >= Math.max(1, t.every || 1)) {
        st.counters[key] = 0;
        this.runAction(t);
      }
    }
  }
  runAction(t) {
    const run = this.run;
    const p = this.player;
    if (!p || this.mode !== 'playing') return;
    const v = Number(t.value) || 0;
    switch (t.do) {
      case 'heal':
        run.hp = Math.min(run.maxHp, run.hp + (v || 10));
        this.fx.burst('magic', p.x, p.y - 8, 12);
        sfx('heal');
        break;
      case 'gold':
        run.gold += v || 10;
        sfx('coin');
        break;
      case 'spawn':
        this.spawnExtra(Math.min(6, v || 1));
        break;
      case 'speed':
        this.ruleState.speedUntil = performance.now() + 5000;
        this.fx.burst('magic', p.x, p.y, 10);
        break;
      case 'shield':
        p.iframes = Math.max(p.iframes ?? 0, 3);
        this.fx.burst('magic', p.x, p.y - 8, 20);
        break;
      case 'slowmo':
        this.ruleState.slowUntil = performance.now() + 3000;
        this.physics.world.timeScale = 2;
        this.anims.globalTimeScale = 0.5;
        break;
      case 'bomb':
        this.explode(p.x, p.y - 6, v || 25);
        break;
      case 'damage':
        p.hurt(v || 10, p.x, { trap: true });
        break;
      case 'toast':
        if (t.text) this.toast(t.text);
        break;
      case 'win':
        this.completeBiome();
        return;
      default:
    }
    this.ruleState.lastHp = run.hp; // hành động tự gây mất máu không tính là "bị đánh"
  }
  /** Tốc độ chạy của nhân vật theo luật (và hiệu ứng chạy nhanh). */
  heroSpeedMul() {
    const st = this.ruleState;
    return (rules().heroSpeed || 1) * (st && performance.now() < st.speedUntil ? 1.5 : 1) * (this.scripts?.speedMul ?? 1);
  }
  /** Gọi thêm kẻ địch ở các chỗ đặt kẻ địch ban đầu, xa nhân vật (đợt quái / quy tắc). */
  spawnExtra(count) {
    const biome = project().biomes[this.run.biome];
    const ids = Object.entries(biome?.enemies ?? {}).filter(([id, w]) => w > 0 && project().enemies[id]).map(([id]) => id);
    const spots = (this.spawnSpots ?? []).filter((s) => Math.hypot(s.x - this.player.x, s.y - this.player.y) > 110);
    if (!ids.length || !spots.length) return;
    for (let i = 0; i < count; i++) {
      const s = spots[Math.floor(Math.random() * spots.length)];
      const enemy = this.createEnemy(ids[Math.floor(Math.random() * ids.length)], s.x, s.y, biome.scale ?? 1);
      if (!enemy) continue;
      enemy.active = true;
      this.fx.burst('embers', enemy.x, enemy.y, 8);
    }
  }
  /** Tạo một kẻ địch giữa màn (va chạm với đất). Thể loại nhìn từ trên ghi đè. */
  createEnemy(id, x, y, scale) {
    const enemy = new Enemy(this, id, x, y, scale);
    this.colliders.push(this.physics.add.collider(enemy.body, this.ground));
    if (this.crates) this.colliders.push(this.physics.add.collider(enemy.body, this.crates));
    this.enemies.push(enemy);
    return enemy;
  }
  /** Chế độ bóng tối: chỉ thấy vòng sáng quanh nhân vật. */
  setDarkness(on) {
    if (!on) {
      this.darkness?.setVisible(false);
      return;
    }
    if (!this.textures.exists('darkness')) {
      const c = document.createElement('canvas');
      c.width = VIEW_W * 2;
      c.height = VIEW_H * 2;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(VIEW_W, VIEW_H, 40, VIEW_W, VIEW_H, 120);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.94)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, c.width, c.height);
      this.textures.addCanvas('darkness', c);
    }
    this.darkness ??= this.add.image(0, 0, 'darkness').setScrollFactor(0).setDepth(70);
    this.darkness.setVisible(true);
  }

  completeBiome() {
    const biomes = project().biomes;
    this.run.banked += this.run.ash;
    save.ash += this.run.ash;
    this.run.ash = 0;
    save.best.biome = Math.max(save.best.biome, this.run.biome + 1);
    persist();
    sfx('door');
    if (this.run.stage) return this.finish(true);
    if (this.run.biome + 1 >= biomes.length) return this.finish(true);
    this.mode = 'rest';
    this.scene.pause();
    const rng = makeRng(this.run.seed + this.run.biome * 97);
    const offers = [...BOONS].sort(() => rng.float() - 0.5).slice(0, 3);
    this.emit('rest', { run: this.run, offers, next: biomes[this.run.biome + 1] });
  }

  /** Gọi từ trạm nghỉ: áp dụng phúc lành rồi sang vùng tiếp theo. */
  continueRun(boonId) {
    const run = this.run;
    if (boonId) this.applyBoon(boonId);
    run.hp = run.maxHp;
    run.flasks = run.maxFlasks;
    run.biome++;
    this.mode = 'playing';
    this.scene.resume();
    input.flush();
    if (this.swapIfNeeded(run.biome)) return;
    this.buildLevel(run.biome);
  }

  applyBoon(boonId) {
    const run = this.run;
    run.boons[boonId] = (run.boons[boonId] ?? 0) + 1;
    if (boonId === 'survival') run.maxHp += 30;
    if (boonId === 'flaskplus') run.maxFlasks += 1;
  }

  /** Rương may rủi ở trạm nghỉ: trả vàng, nhận ngẫu nhiên. Trả về chữ mô tả kết quả (hoặc null nếu không đủ vàng). */
  gambleAtRest() {
    const run = this.run;
    const cost = systemsOf(project()).gambleCost;
    if (run.gold < cost) return null;
    run.gold -= cost;
    const r = Math.random();
    if (r < 0.25) { const b = BOONS[Math.floor(Math.random() * BOONS.length)]; this.applyBoon(b.id); sfx('pickup'); return `✨ Phúc lành: ${b.name}!`; }
    if (r < 0.45) { run.gold += cost * 2; sfx('coin'); return `💰 Trúng ${cost * 2} vàng!`; }
    if (r < 0.65) { run.maxHp += 10; run.hp = run.maxHp; sfx('pickup'); return '❤ +10 máu tối đa!'; }
    if (r < 0.75) { run.maxFlasks += 1; run.flasks += 1; sfx('pickup'); return '🧪 +1 bình máu!'; }
    sfx('warn');
    return '🕸 Rương trống rỗng…';
  }

  buyAtRest(item) {
    const run = this.run;
    const prices = { reroll: 120, flask: 200, heal: 60 };
    if (run.gold < prices[item]) return false;
    if (item === 'reroll') {
      const pool = unlockedPool().weapons.filter((w) => w !== run.weapon);
      if (!pool.length) return false;
      run.weapon = pool[Math.floor(Math.random() * pool.length)];
    } else if (item === 'flask') {
      run.maxFlasks += 1;
      run.flasks += 1;
    } else if (item === 'heal') {
      run.hp = run.maxHp;
    }
    run.gold -= prices[item];
    sfx('pickup');
    return true;
  }

  finish(victory) {
    this.scripts?.emit('finish', victory);
    this.mode = victory ? 'victory' : 'dead';
    const run = this.run;
    if (victory) save.best.wins++;
    save.best.kills = Math.max(save.best.kills, run.kills);
    const time = Math.round((performance.now() - run.started) / 1000);
    let campaignResult = null;
    if (run.stage) {
      // kinh nghiệm luôn được giữ (thua cũng mạnh lên dần); sao + phần thưởng khi qua màn
      const before = levelInfo();
      save.campaign.xp += run.xp;
      const after = levelInfo();
      const prevStars = starsOf(run.stage.id);
      const stars = victory ? starsFor(run.stage, { flasksUsed: run.maxFlasks - run.flasks, time }) : 0;
      const firstClear = victory && prevStars === 0;
      const rewardAsh = firstClear ? run.stage.reward?.ash ?? 0 : 0;
      if (victory) save.campaign.stars[run.stage.id] = Math.max(prevStars, stars);
      save.ash += rewardAsh;
      campaignResult = { stage: run.stage, stars, prevStars, xp: run.xp, levelBefore: before.level, levelAfter: after.level, rewardAsh, next: victory ? nextStage(run.stage.id) : null };
    }
    // bảng nhiệm vụ: xong nhiệm vụ đang nhận → thưởng Tro
    let questDone = null;
    const q = save.quest;
    if (q && systemsOf(project()).quests) {
      const reached = run.biome + (victory ? 1 : 0);
      const ok = { kills: run.kills >= q.n, biome: reached >= q.n, win: victory, noflask: victory && !(run.flasksUsed > 0), gold: run.gold >= q.n }[q.kind];
      if (ok) { save.ash += q.reward; questDone = q; save.quest = null; }
    }
    persist();
    this.emit('results', {
      questDone,
      campaign: campaignResult,
      victory,
      kills: run.kills,
      gold: run.gold,
      banked: run.banked,
      lost: victory ? 0 : run.ash,
      biome: run.biome,
      biomeName: project().biomes[run.biome]?.name,
      time,
    });
  }

  onPlayerDead() {
    if (this.arena && this.mode === 'playing') return this.arena.onDeath(); // đấu trường: hồi sinh, đối thủ được 1 điểm
    if (this.mode === 'playing' && this.mech?.revive?.()) return; // cờ hồi sinh trên bản đồ
    if (this.mode === 'playing') this.finish(false);
  }

  pauseGame() {
    if (this.mode !== 'playing' || this.scene.isPaused()) return false;
    this.scene.pause();
    return true;
  }
  resumeGame() {
    if (this.mode !== 'playing') return;
    input.flush();
    this.scene.resume();
  }
  quitToMenu() {
    if (this.scene.isPaused()) this.scene.resume();
    this.arena = null;
    // màn nền của menu ở vùng 1: đổi cảnh nếu vùng 1 khác kiểu bản đồ
    if (biomeGenre(project(), 0) !== (this.topdown ? 'topdown' : 'platformer')) {
      this.clearLevel();
      this.mode = 'swap';
      this.game.events.emit('swap-genre', { genre: biomeGenre(project(), 0), data: { menu: true } });
      return;
    }
    this.attract();
  }

  // ================================================================ dựng màn chơi
  clearLevel() {
    this.scripts?.clearLevel();
    this.tweens.killAll();
    this.time.removeAllEvents();
    for (const c of this.colliders) c.destroy();
    this.colliders = [];
    this.player?.destroy();
    this.player = null;
    for (const e of this.enemies) e.destroy();
    for (const p of this.projectiles) {
      p.sprite.glow?.destroy();
      p.sprite.destroy();
    }
    for (const p of this.pickups) p.sprite.destroy();
    for (const o of this.objects) o.destroy();
    this.crates?.destroy(true);
    this.map?.destroy();
    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];
    this.interactables = [];
    this.hazards = [];
    this.objects = [];
    this.crates = null;
    this.boss = null;
    this.mech = null;
    this.safeSpot = null;
    this.cameras.main.stopFollow();
  }

  buildLevel(index, { attract = false } = {}) {
    this.clearLevel();
    const biome = project().biomes[index];
    const seed = attract ? Math.floor(Math.random() * 1e9) : this.run.seed + index * 1013;
    const level = generateLevel(index, seed);
    const theme = themeOf(biome);
    const tiles = toTiles(level, theme);
    this.spawnSpots = [];
    this.level = level;
    this.levelRng = makeRng(seed + 7);
    const map = this.make.tilemap({ width: level.width, height: level.height, tileWidth: 16, tileHeight: 16 });
    const tileset = map.addTilesetImage('tiles', `tiles-${index}`, 16, 16, 0, 0);
    const bg = map.createBlankLayer('bg', tileset).setDepth(0);
    bg.putTilesAt(tiles.bg, 0, 0);
    bg.setAlpha(0.85);
    const ground = map.createBlankLayer('ground', tileset).setDepth(10);
    ground.putTilesAt(tiles.ground, 0, 0);
    ground.setCollision([...SOLID, ...ONE_WAY]);
    ground.forEachTile((t) => {
      if (ONE_WAY_SET.has(t.index)) t.setCollision(false, false, true, false, false);
    });
    this.map = map;
    this.ground = ground;
    const W = level.width * 16;
    const H = level.height * 16;
    this.physics.world.setBounds(0, 0, W, H);
    const cam = this.cameras.main;
    cam.setBounds(0, 0, W, H);
    cam.setBackgroundColor(biome.sky ?? '#000000');
    // cảnh nền nhiều lớp cuộn lệch tốc độ (parallax) của bộ chủ đề
    for (const layer of this.parallax ?? []) layer.destroy();
    this.parallax = (theme.parallax ?? []).map((layer, j) => {
      const key = `px-${index}-${j}`;
      if (!this.textures.exists(key)) return null;
      const h = this.textures.get(key).getSourceImage().height;
      const y = layer.align === 'top' ? 0 : VIEW_H - h + (layer.offset ?? 0);
      const sprite = this.add.tileSprite(0, y, VIEW_W, h, key).setOrigin(0, 0).setScrollFactor(0).setDepth(-20 + j);
      sprite.factor = layer.factor;
      return sprite;
    }).filter(Boolean);
    this.crates = this.physics.add.staticGroup();
    this.visited = new Set();
    this.currentRoom = null;

    for (const e of level.entities) this.spawnEntity(e, index, attract);
    this.mech = buildMechanics(this, level.mech);

    if (attract) {
      cam.setScroll(0, Math.max(0, (level.entities.find((e) => e.type === 'player')?.y ?? 100) - 170));
      this.tweens.add({ targets: cam, scrollX: W - 480, duration: 60000, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      for (const e of this.enemies) e.active = false;
      return;
    }

    const player = this.player;
    const oneWayProcess = (body, tile) => !(ONE_WAY_SET.has(tile.index) && (player.dropping || body.body.velocity.y < 0));
    this.colliders.push(this.physics.add.collider(player.body, ground, null, oneWayProcess));
    this.colliders.push(this.physics.add.collider(player.body, this.crates));
    for (const enemy of this.enemies) {
      this.colliders.push(this.physics.add.collider(enemy.body, ground));
      this.colliders.push(this.physics.add.collider(enemy.body, this.crates));
    }
    cam.startFollow(player.body, true, 0.14, 0.14);
    cam.setDeadzone(30, 36);
    cam.setFollowOffset(0, 18);
    playMusic(biome.music);
    this.emit('biome', { index, name: biome.name, total: project().biomes.length });
    this.setupObjective();
    this.updateRoom(true);
    this.scripts?.levelStart();
  }

  spawnEntity(e, biomeIndex, attract) {
    const biome = project().biomes[biomeIndex];
    const tilesKey = `tiles-${biomeIndex}`;
    switch (e.type) {
      case 'player':
        if (!attract) this.player = new Player(this, e.x, e.y);
        break;
      case 'enemy': {
        if (!project().enemies[e.kind]) break;
        const enemy = new Enemy(this, e.kind, e.x, e.y, biome.scale);
        if (enemy.boss) {
          this.boss = enemy;
          enemy.room = e.room;
        } else (this.spawnSpots ??= []).push({ x: e.x, y: e.y });
        this.enemies.push(enemy);
        break;
      }
      case 'door': {
        const sprite = this.add.sprite(e.x, e.y, 'door', e.boss && biome.boss ? 0 : 1).setOrigin(0.5, 1).setDepth(5);
        this.objects.push(sprite);
        const glow = this.add.image(e.x, e.y - 18, 'glow').setScale(3).setAlpha(0.25).setTint(0xffbf5a).setDepth(4).setBlendMode('ADD');
        this.objects.push(glow);
        this.door = { sprite, locked: Boolean(e.boss && biome.boss) };
        const sceneRef = this;
        this.interactables.push({
          x: e.x,
          y: e.y - 16,
          get label() {
            return sceneRef.lockReason() ?? 'Đi tiếp';
          },
          door: this.door,
          use: () => {
            const why = this.lockReason();
            if (why) return this.toast(why);
            this.completeBiome();
          },
        });
        break;
      }
      case 'shrine': {
        const sprite = this.add.sprite(e.x, e.y, 'shrine', 1).setOrigin(0.5, 1).setDepth(5);
        this.objects.push(sprite);
        const glow = this.add.image(e.x, e.y - 20, 'glow').setScale(2).setAlpha(0.35).setTint(0x7ae0ff).setDepth(4).setBlendMode('ADD');
        this.objects.push(glow);
        this.tweens.add({ targets: glow, alpha: 0.15, duration: 900, yoyo: true, repeat: -1 });
        this.interactables.push({ x: e.x, y: e.y - 12, label: 'Đọc lời dặn', use: () => this.toast('Chết là bắt đầu lại. Tro chỉ được giữ khi tới cổng ra - hãy tới cổng!') });
        break;
      }
      case 'chest': {
        const sprite = this.add.sprite(e.x, e.y, 'chest', 0).setOrigin(0.5, 1).setDepth(6);
        this.objects.push(sprite);
        const item = { x: e.x, y: e.y - 8, label: 'Mở rương', opened: false };
        item.use = () => {
          if (item.opened) return;
          item.opened = true;
          sprite.setFrame(1);
          sfx('chest');
          this.fx.burst('sparks', e.x, e.y - 10, 16);
          this.dropGold(e.x, e.y - 12, this.levelRng.int(12, 30));
          this.dropAsh(e.x, e.y - 12, this.levelRng.int(1, 3));
          if (this.levelRng.chance(0.35)) this.spawnItem(e.x + 18, e.y);
          this.interactables = this.interactables.filter((i) => i !== item);
        };
        this.interactables.push(item);
        break;
      }
      case 'altar': {
        const sprite = this.add.image(e.x, e.y, 'altar').setOrigin(0.5, 1).setDepth(5);
        this.objects.push(sprite);
        this.spawnItem(e.x, e.y - 12);
        break;
      }
      case 'crate': {
        const crate = this.crates.create(e.x, e.y - 8, tilesKey, CRATE_FRAME);
        crate.setDepth(8);
        crate.refreshBody();
        break;
      }
      case 'coin':
        this.addPickup('gold', e.x, e.y, { value: 3, floating: true });
        break;
      case 'spike': {
        const up = e.dir === 'up';
        const sprite = this.add.image(e.x, up ? e.y - 8 : e.y + 8, tilesKey, up ? SPIKE_UP : SPIKE_DOWN).setDepth(9);
        this.objects.push(sprite);
        this.hazards.push(new Phaser.Geom.Rectangle(e.x - 6, up ? e.y - 7 : e.y, 12, 7));
        break;
      }
      default:
        break;
    }
  }

  /** Vũ khí hoặc kỹ năng ngẫu nhiên (chưa có) nằm trên bệ / rơi từ rương. */
  spawnItem(x, y, forced) {
    const pool = unlockedPool();
    const rng = this.levelRng;
    let kind = forced?.kind ?? (rng.chance(0.55) ? 'weapon' : 'skill');
    let options = (kind === 'weapon' ? pool.weapons : pool.skills).filter((id) => id !== (kind === 'weapon' ? this.run.weapon : this.run.skill));
    if (!options.length && !forced) {
      kind = kind === 'weapon' ? 'skill' : 'weapon';
      options = (kind === 'weapon' ? pool.weapons : pool.skills).filter((id) => id !== (kind === 'weapon' ? this.run.weapon : this.run.skill));
    }
    const id = forced?.id ?? rng.pick(options);
    if (!id) {
      this.dropGold(x, y, 25);
      return;
    }
    const def = kind === 'weapon' ? project().weapons[id] : project().skills[id];
    const icon = this.add.image(x, y - 4, `icon-${def.icon ?? id}`).setDepth(12);
    const glow = this.add.image(x, y - 4, 'glow').setScale(1.6).setAlpha(0.5).setTint(0xffe08a).setDepth(11).setBlendMode('ADD');
    this.tweens.add({ targets: [icon, glow], y: y - 8, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.objects.push(icon, glow);
    const item = {
      x,
      y: y - 4,
      label: `Lấy ${def.name}${kind === 'weapon' ? ' (vũ khí)' : ' (kỹ năng)'}`,
      use: () => {
        const previous = kind === 'weapon' ? this.run.weapon : this.run.skill;
        if (kind === 'weapon') this.run.weapon = id;
        else this.run.skill = id;
        icon.destroy();
        glow.destroy();
        this.interactables = this.interactables.filter((i) => i !== item);
        sfx('pickup');
        this.toast(`Đã lấy ${def.name}: ${def.desc}`);
        // đặt món cũ xuống bên cạnh (phía xa người chơi) để có thể đổi ý - không hiện lại đúng chỗ vừa lấy
        if (previous && previous !== id) {
          const side = Math.sign(x - (this.player?.x ?? x)) || 1;
          const nx = [x + side * 22, x - side * 22, x].find((px) => !this.solidAt(px, y - 6)) ?? x;
          const old = this.spawnItem(nx, y + 4, { kind, id: previous });
          if (old) old.readyAt = this.time.now + 700;
        }
      },
    };
    this.interactables.push(item);
    return item;
  }

  // ================================================================ vật phẩm rơi
  addPickup(type, x, y, { value = 1, floating = false, vx = 0, vy = 0 } = {}) {
    const key = type === 'gold' ? `tiles-${this.run.biome}` : type === 'ash' ? 'ash' : 'icon-flask';
    const sprite = this.add.sprite(x, y, key, type === 'gold' ? COIN_FRAME : 0).setDepth(20);
    if (type === 'gold') sprite.setScale(0.6);
    if (type === 'ash') sprite.play('ash-glow');
    this.pickups.push({ type, sprite, value, vx, vy, floating, age: 0 });
  }

  dropGold(x, y, amount) {
    amount = Math.max(1, Math.round(amount * (rules().goldMul || 1)));
    const coins = Math.min(8, Math.max(1, Math.ceil(amount / 5)));
    for (let i = 0; i < coins; i++) {
      this.addPickup('gold', x, y, { value: Math.ceil(amount / coins), vx: (Math.random() - 0.5) * 160, vy: -120 - Math.random() * 120 });
    }
  }

  dropAsh(x, y, count) {
    for (let i = 0; i < count; i++) this.addPickup('ash', x, y, { floating: true, vx: (Math.random() - 0.5) * 80, vy: -60 - Math.random() * 60 });
  }

  updatePickups(dt) {
    const p = this.player;
    for (const item of this.pickups) {
      item.age += dt;
      const s = item.sprite;
      const dx = p.x - s.x;
      const dy = p.y - s.y;
      const dist = Math.hypot(dx, dy);
      const magnet = item.type === 'ash' ? 80 : 40;
      if (item.age > 0.35 && dist < magnet) {
        const pull = 260 + (magnet - dist) * 6;
        item.vx = (dx / dist) * pull;
        item.vy = (dy / dist) * pull;
      } else if (item.floating) {
        item.vx *= 0.9;
        item.vy *= 0.9;
        s.y += Math.sin(item.age * 4) * 0.1;
      } else {
        item.vy = Math.min(item.vy + 700 * dt, 400);
        if (this.solidAt(s.x, s.y + 4 + item.vy * dt) && item.vy > 0) {
          item.vy *= -0.35;
          item.vx *= 0.6;
          if (Math.abs(item.vy) < 30) item.vy = 0;
        }
        if (this.solidAt(s.x + item.vx * dt, s.y)) item.vx *= -0.5;
      }
      s.x += item.vx * dt;
      s.y += item.vy * dt;
      if (dist < 9 && item.age > 0.2) {
        item.collected = true;
        if (item.type === 'gold') {
          this.run.gold += item.value;
          sfx('coin');
          this.fireRule('gold');
        } else if (item.type === 'ash') {
          this.run.ash += 1;
          sfx('ash');
          this.fx.burst('magic', s.x, s.y, 4);
        } else if (item.type === 'food') {
          const heal = Math.round(this.run.maxHp * 0.15);
          this.run.hp = Math.min(this.run.maxHp, this.run.hp + heal);
          this.fx.number(p.x, p.y - 14, heal, 'green');
          sfx('heal');
        }
        s.destroy();
      }
    }
    this.pickups = this.pickups.filter((i) => !i.collected);
  }

  // ================================================================ chiến đấu
  playerHit(player, step) {
    const k = player.sc ?? 1; // nhân vật to hơn thì tầm chém dài hơn tương ứng
    const reach = step.range * k;
    const left = player.facing > 0 ? player.x - 4 : player.x - reach + 4;
    const zone = new Phaser.Geom.Rectangle(left, player.feet - step.height * k - 2, reach, step.height * k + 2);
    const mul = this.damageMul();
    let hits = 0;
    for (const enemy of this.enemies) {
      if (enemy.dead || !Phaser.Geom.Rectangle.Overlaps(zone, enemy.rect())) continue;
      const behind = Math.sign(player.x - enemy.x) !== enemy.facing;
      const crit = Boolean(step.backstab && behind);
      const base = step.damage * mul * (crit ? step.backstab : 1) * (0.92 + Math.random() * 0.16);
      const applied = enemy.takeHit(Math.round(base), { fromX: player.x, knock: step.knock, stun: step.stun ?? 0, crit });
      this.fx.number(enemy.x, enemy.y - enemy.height / 2 - 2, applied, crit ? 'gold' : 'white');
      this.fx.burst('sparks', enemy.x - player.facing * 2, enemy.y - 2, crit ? 14 : 7);
      player.onDealDamage(applied);
      this.scripts?.attackHit(enemy);
      hits++;
    }
    this.scripts?.attackDone();
    for (const crate of [...this.crates.getChildren()]) {
      if (Phaser.Geom.Rectangle.Overlaps(zone, crate.getBounds())) this.breakCrate(crate);
    }
    if (hits) {
      sfx(step.damage >= 25 ? 'crit' : 'hit');
      this.fx.hitstop(step.damage >= 25 ? 85 : 50);
      this.fx.shake(step.shake ?? 0.004, step.shake ? 200 : 90);
    }
  }

  breakCrate(crate) {
    this.fx.burst('dust', crate.x, crate.y, 12);
    this.fx.burst('sparks', crate.x, crate.y, 6);
    sfx('crate');
    if (Math.random() < 0.6) this.dropGold(crate.x, crate.y, 5 + Math.floor(Math.random() * 8));
    if (Math.random() < 0.12) this.addPickup('food', crate.x, crate.y, { vy: -150 });
    crate.destroy();
  }

  useSkill(player, skill, id = this.run.skill) {
    if (this.scripts?.useSkill(id, skill)) return; // kỹ năng viết bằng mã (skill/<mã>.js)
    const dmg = Math.round(skill.damage * this.skillMul());
    const dir = player.facing;
    const angle = dir > 0 ? 0 : Math.PI;
    if (skill.kind === 'knives') {
      for (const spread of [-0.13, 0, 0.13]) this.spawnProjectile({ key: 'knife', x: player.x + dir * 8, y: player.y - 2, angle: angle + spread * dir, speed: 330, owner: 'player', damage: dmg });
      sfx('arrow');
    } else if (skill.kind === 'bomb') {
      this.spawnProjectile({ key: 'bomb', x: player.x + dir * 6, y: player.y - 6, vx: dir * 170 + player.body.body.velocity.x * 0.3, vy: -230, gravity: 650, owner: 'player', damage: dmg, bomb: true, life: 1.4 });
      sfx('swing');
    } else {
      this.spawnProjectile({ key: 'arrow', x: player.x + dir * 8, y: player.y - 2, angle, speed: 360, owner: 'player', damage: dmg });
      sfx('arrow');
    }
  }

  /**
   * Bắn đạn. Ngoài đạn có sẵn (arrow, knife, bomb, fireball) còn nhận (cho kỹ năng tự tạo):
   * scale, tint, pierce (số mục tiêu xuyên thêm), onHit(mục tiêu), trail (hiệu ứng hạt kéo theo), homing (độ bám mục tiêu),
   * radius (cỡ vùng trúng), ghost (xuyên tường), spin (tự xoay), glow (màu phát sáng).
   */
  spawnProjectile({ key, anim, x, y, angle = 0, speed = 200, vx, vy, gravity = 0, owner, damage, life = 2.2, bomb = false, scale = 1, tint = null, pierce = 0, onHit = null, onEnd = null, onFly = null, flyEvery = 0.08, trail = null, homing = 0, radius = 4, ghost = false, spin = false, glow = null }) {
    const sprite = this.add.sprite(x, y, key, 0).setDepth(35).setScale(scale);
    if (anim) sprite.play(anim);
    else if (this.anims.exists(key) && key.startsWith('user-')) sprite.play(key);
    if (tint != null) sprite.setTint(tint);
    if (key === 'fireball' || glow != null) {
      sprite.glow = this.add.image(x, y, 'glow').setTint(glow ?? 0xff7a3d).setAlpha(0.6).setBlendMode('ADD').setDepth(34).setScale(Math.max(0.6, scale * 0.9));
    }
    const p = { sprite, key, vx: vx ?? Math.cos(angle) * speed, vy: vy ?? Math.sin(angle) * speed, gravity, owner, damage, life, bomb, hit: new Set(), pierce, onHit, onEnd, onFly, flyEvery, flyT: 0, trail, homing, radius, ghost, spin };
    this.projectiles.push(p);
    return p;
  }

  updateProjectiles(dt) {
    for (const p of this.projectiles) {
      const s = p.sprite;
      p.life -= dt;
      p.vy += p.gravity * dt;
      // bám mục tiêu: xoay dần vận tốc về phía kẻ địch gần nhất (hoặc người chơi nếu là đạn của kẻ địch)
      if (p.homing) {
        let target = null;
        if (p.owner === 'player') {
          let best = 240;
          for (const e of this.enemies) {
            if (e.dead || p.hit.has(e)) continue;
            const d = Math.hypot(e.x - s.x, e.y - s.y);
            if (d < best) { best = d; target = e; }
          }
        } else target = this.player;
        if (target) {
          const sp = Math.hypot(p.vx, p.vy) || 1;
          const cur = Math.atan2(p.vy, p.vx);
          const want = Math.atan2(target.y - 4 - s.y, target.x - s.x);
          const diff = Math.atan2(Math.sin(want - cur), Math.cos(want - cur));
          const a = cur + Phaser.Math.Clamp(diff, -p.homing * dt, p.homing * dt);
          p.vx = Math.cos(a) * sp;
          p.vy = Math.sin(a) * sp;
        }
      }
      s.x += p.vx * dt;
      s.y += p.vy * dt;
      if (p.spin) s.rotation += dt * 14;
      else if (p.key !== 'fireball' && p.key !== 'bomb') s.setRotation(Math.atan2(p.vy, p.vx));
      else if (p.key === 'bomb') s.rotation += p.vx * dt * 0.08;
      if (s.glow) s.glow.setPosition(s.x, s.y);
      if (p.trail && Math.random() < 0.6) this.fx.burst(p.trail, s.x, s.y, 1);
      // kỹ năng tự tạo - GĐ1 "trước va chạm": chạy lặp lại khi đạn đang bay
      if (p.onFly && (p.flyT += dt) >= p.flyEvery) {
        p.flyT = 0;
        try {
          p.onFly(s.x, s.y, Math.atan2(p.vy, p.vx));
        } catch (err) {
          console.warn('Lỗi hiệu ứng khi đạn bay', err);
        }
      }
      let done = p.life <= 0;
      if (!done && !p.ghost && this.solidAt(s.x, s.y)) {
        done = true;
        this.fx.burst(p.key === 'fireball' ? 'embers' : 'sparks', s.x, s.y, 6);
      }
      if (!done && p.owner === 'player') {
        const r = p.radius;
        const box = new Phaser.Geom.Rectangle(s.x - r, s.y - r * 0.75, r * 2, r * 1.5);
        for (const enemy of this.enemies) {
          if (enemy.dead || p.hit.has(enemy) || !Phaser.Geom.Rectangle.Overlaps(box, enemy.rect())) continue;
          if (p.bomb) {
            done = true;
            break;
          }
          p.hit.add(enemy);
          const applied = enemy.takeHit(p.damage, { fromX: s.x - Math.sign(p.vx) * 10, fromY: s.y - Math.sign(p.vy) * 10, knock: 60 });
          this.fx.number(enemy.x, enemy.y - enemy.height / 2 - 2, applied, 'white');
          this.fx.burst('sparks', s.x, s.y, 5);
          this.player.onDealDamage(applied);
          sfx('hit');
          if (p.onHit) {
            try {
              p.onHit(enemy);
            } catch (err) {
              console.warn('Lỗi hiệu ứng khi trúng', err);
            }
          }
          if (p.pierce > 0) p.pierce--;
          else {
            done = true;
            break;
          }
        }
      } else if (!done && p.owner === 'ghost' && this.player) {
        // đạn của chiêu đối thủ online diễn lại: chỉ dừng lại + hiệu ứng khi chạm mình (sát thương do máy đối thủ tính)
        const r = Math.max(3, p.radius - 1);
        if (Phaser.Geom.Rectangle.Overlaps(new Phaser.Geom.Rectangle(s.x - r, s.y - r, r * 2, r * 2), this.player.rect())) {
          done = true;
          try { p.onHit?.(this.player); } catch (err) { console.warn('Lỗi hiệu ứng khi trúng', err); }
        }
      } else if (!done && p.owner === 'enemy' && this.player) {
        const r = Math.max(3, p.radius - 1);
        const box = new Phaser.Geom.Rectangle(s.x - r, s.y - r, r * 2, r * 2);
        if (Phaser.Geom.Rectangle.Overlaps(box, this.player.rect()) && this.player.hurt(p.damage, s.x - p.vx * 0.1, { fromY: s.y - p.vy * 0.1 })) {
          done = true;
          if (p.onHit) {
            try {
              p.onHit(this.player);
            } catch (err) {
              console.warn('Lỗi hiệu ứng khi trúng', err);
            }
          }
        }
      }
      if (done) {
        if (p.bomb) this.explode(s.x, s.y, p.damage);
        if (p.onEnd) {
          try {
            p.onEnd(s.x, s.y); // kỹ năng tự tạo: "khi đạn biến mất"
          } catch (err) {
            console.warn('Lỗi hiệu ứng khi đạn biến mất', err);
          }
        }
        s.glow?.destroy();
        s.destroy();
        p.dead = true;
      }
    }
    this.projectiles = this.projectiles.filter((p) => !p.dead);
  }

  explode(x, y, damage) {
    sfx('explode');
    this.fx.burst('embers', x, y, 40);
    this.fx.burst('dust', x, y, 16);
    this.fx.shake(0.012, 220);
    const flash = this.add.image(x, y, 'glow').setScale(6).setTint(0xff9a3d).setBlendMode('ADD').setDepth(36);
    this.tweens.add({ targets: flash, alpha: 0, scale: 8, duration: 260, onComplete: () => flash.destroy() });
    for (const enemy of this.enemies) {
      if (enemy.dead || Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y) > 46) continue;
      const applied = enemy.takeHit(damage, { fromX: x, knock: 220 });
      this.fx.number(enemy.x, enemy.y - 14, applied, 'gold');
      this.player.onDealDamage(applied);
    }
    for (const crate of [...(this.crates?.getChildren() ?? [])]) if (Phaser.Math.Distance.Between(x, y, crate.x, crate.y) < 46) this.breakCrate(crate);
  }

  onEnemyKilled(enemy) {
    const run = this.run;
    if (this.arena && enemy.id === '__rival') this.arena.onRivalDown();
    run.kills++;
    run.xp = (run.xp ?? 0) + xpFor(enemy.def, enemy.boss);
    this.scripts?.enemyDie(enemy);
    const R = rules();
    if (R.lifesteal > 0) run.hp = Math.min(run.maxHp, run.hp + R.lifesteal);
    if (R.explode && !enemy.boss) this.time.delayedCall(120, () => this.mode === 'playing' && this.explode(enemy.x, enemy.y, 18));
    this.fireRule('kill');
    if (enemy.boss) this.fireRule('boss');
    if (this.objective?.type === 'kills' && !enemy.boss && this.objective.have < this.objective.need) {
      this.objective.have++;
      if (this.objective.have >= this.objective.need) {
        this.toast('Mục tiêu hoàn thành! Cổng ra đã mở.');
        sfx('chest');
      }
      this.emitObjective();
    }
    const [gMin, gMax] = enemy.def.gold ?? [1, 3];
    this.dropGold(enemy.x, enemy.y, Math.round(gMin + Math.random() * (gMax - gMin)));
    this.dropAsh(enemy.x, enemy.y, enemy.def.ash ?? 1);
    if (run.boons.vampire) {
      run.hp = Math.min(run.maxHp, run.hp + 4 * run.boons.vampire);
    }
    if (enemy.boss) {
      this.fx.shake(0.02, 600);
      this.fx.hitstop(220);
      if (this.door) {
        this.door.locked = false;
        if (!this.topdown) this.door.sprite.setFrame(1);
      }
      this.toast(`Đã hạ ${enemy.def.name}! Cổng đã mở.`);
      this.emit('boss', null);
    }
  }

  summonMinions(boss, count) {
    const id = Object.keys(project().enemies).find((k) => project().enemies[k].archetype === 'bat') ?? Object.keys(project().enemies).find((k) => ['td-chaser', 'shambler'].includes(project().enemies[k].archetype));
    if (!id) return;
    for (let i = 0; i < count; i++) {
      const minion = new Enemy(this, id, boss.x + (i ? 40 : -40), boss.y - 30, 1);
      minion.active = true;
      this.colliders.push(this.physics.add.collider(minion.body, this.ground));
      this.enemies.push(minion);
      this.fx.burst('embers', minion.x, minion.y, 10);
    }
  }

  // ================================================================ tra cứu bản đồ
  solidAt(x, y) {
    if (!this.level) return false;
    const tx = Math.floor(x / 16);
    const ty = Math.floor(y / 16);
    if (tx < 0 || ty < 0 || tx >= this.level.width || ty >= this.level.height) return true;
    const ch = this.level.grid[ty][tx];
    return ch === '#' || (ch === '=' && y % 16 < 4);
  }

  /** Không có tường chắn giữa hai điểm (dùng cho tầm nhìn của kẻ địch). */
  lineClear(x0, y0, x1, y1) {
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 8);
    for (let i = 1; i < steps; i++) {
      const x = x0 + ((x1 - x0) * i) / steps;
      const y = y0 + ((y1 - y0) * i) / steps;
      const ch = this.level.grid[Math.floor(y / 16)]?.[Math.floor(x / 16)];
      if (ch === '#') return false;
    }
    return true;
  }

  standingOnOneWay(player) {
    const y = Math.floor((player.feet + 2) / 16);
    const xs = [player.x - 4, player.x + 4].map((x) => Math.floor(x / 16));
    return xs.every((x) => this.level.grid[y]?.[x] === '=' || this.level.grid[y]?.[x] === '.') && xs.some((x) => this.level.grid[y]?.[x] === '=');
  }

  updateRoom(force = false) {
    const p = this.player;
    const c = Math.floor(p.x / (CW * 16));
    const r = Math.floor(p.y / (CH * 16));
    const key = `${c},${r}`;
    if (key === this.currentRoom && !force) return;
    this.currentRoom = key;
    this.visited.add(key);
    const room = this.level.rooms.find((rm) => rm.c === c && rm.r === r);
    if (room?.kind === 'boss' && this.boss && !this.boss.dead && !this.boss.active) {
      this.boss.active = true;
      sfx('roar');
      this.fx.shake(0.01, 500);
      this.toast(`${this.boss.def.name} thức giấc!`);
    }
    this.emit('minimap', {
      cols: this.level.cols,
      rows: this.level.rows,
      rooms: this.level.rooms.map((rm) => ({ c: rm.c, r: rm.r, kind: rm.kind, conn: rm.conn, seen: this.visited.has(`${rm.c},${rm.r}`), here: `${rm.c},${rm.r}` === key })),
    });
  }

  /**
   * Bản đồ vẽ tay có thể có hố ở đáy hoặc thiếu tường hai bên: không cho người chơi ra khỏi bản đồ,
   * rơi xuống hố thì mất máu và quay lại chỗ đứng an toàn gần nhất; kẻ địch rơi khỏi bản đồ thì chết.
   */
  keepInWorld(player) {
    const W = this.level.width * 16;
    const H = this.level.height * 16;
    const b = player.body?.body;
    if (b && player.state !== 'dead') {
      // thân vật lý nằm giữa hình (setSize căn giữa) nên reset(x, y) đặt tâm thân tại x, y
      if (b.left < 0 || b.right > W) {
        b.reset(Math.max(b.halfWidth, Math.min(W - b.halfWidth, b.center.x)), b.center.y);
        b.setVelocityX(0);
      }
      if (player.grounded && !player.climbing && b.bottom <= H) {
        // chỉ nhớ chỗ đứng trên nền cố định (không phải gạch vỡ / bục di chuyển)
        const tx = Math.floor(b.center.x / 16);
        const ty = Math.floor((b.bottom + 1) / 16);
        const fixed = ['#', '='].includes(this.level.grid?.[ty]?.[tx]) && !this.mech?.state.crumbles.some((c) => c.x === tx && c.y === ty);
        if (fixed) this.safeSpot = { x: b.center.x, y: b.bottom };
      }
      if (b.top > H + 8) {
        const start = this.level.entities?.find((e) => e.type === 'player');
        const spot = this.safeSpot ?? { x: start?.x ?? 48, y: start?.y ?? 48 };
        const dmg = Math.max(5, Math.round(this.run.maxHp * 0.15));
        b.reset(spot.x, spot.y - b.halfHeight - 1);
        b.setVelocity(0, 0);
        this.run.hp -= dmg;
        this.fx.number(player.x, player.y - 14, dmg, 'red');
        this.toast('Rơi xuống vực!');
        if (this.run.hp <= 0) {
          this.run.hp = 0;
          player.die();
        } else player.iframes = Math.max(player.iframes, 1);
      }
    }
    for (const e of this.enemies) {
      if (!e.dead && e.body?.body && e.body.body.top > H + 16) {
        e.hp = 0;
        e.die();
      }
    }
  }

  /**
   * Bàn phím kỹ năng: nút gắn kỹ năng riêng (J K L U I O), tổ hợp 2-3 phím, bật / tắt theo vùng đất.
   * Nút đã xử lý thì "tiêu" cú bấm để hành động mặc định (chém / kỹ năng / lăn) không chạy nữa.
   */
  handleSlots(pl) {
    const hero = project().hero;
    const biome = project().biomes[this.run.biome] ?? {};
    const slots = { ...SLOT_DEFAULTS, ...(hero.slots ?? {}) };
    const off = new Set(biome.skillsOff ?? []);
    this.slotCd ??= {};
    if (pl.state === 'dead') return;
    // câm lặng (bị kỹ năng đối thủ khoá): không dùng được kỹ năng, chỉ đánh thường / lăn
    if (this.silenceUntil > this.time.now) for (const act of ['skill', 's4', 's5', 's6']) if (input.pressed(act)) { input.consume(act); this.scripts?.tg.say(pl.x, pl.y - 20, '🔇', 500, '#ff8080'); }
    if (!biome.combosOff) {
      for (const cb of hero.combos ?? []) {
        const acts = cb.keys.map((k) => SLOT_ACTION[k]);
        if (acts.length < 2 || cb.keys.some((k) => off.has(k)) || !acts.every((a) => input.down(a)) || !acts.some((a) => input.pressed(a))) continue;
        acts.forEach((a) => input.consume(a));
        this.castSlot(`combo:${cb.keys.join('+')}`, `ability:${cb.ability}`, pl, cb.name);
        return;
      }
    }
    for (const [k, act] of Object.entries(SLOT_ACTION)) {
      if (!input.pressed(act)) continue;
      if (off.has(k)) {
        input.consume(act);
        continue;
      }
      const b = slots[k] ?? '';
      if (b.startsWith('ability:') || b.startsWith('skill:')) {
        input.consume(act);
        this.castSlot(k, b, pl);
      } else if (b === 'attack' && act !== 'attack') {
        input.consume(act);
        if (pl.state === 'normal') pl.startAttack();
      } else if (b === 'roll' && act !== 'roll') {
        input.consume(act);
        input.tap('roll');
      } else if (b === 'skill' && act !== 'skill') {
        input.consume(act);
        pl.useSkill();
      }
    }
  }
  /** Tung kỹ năng gắn ở một nút (hồi chiêu riêng từng nút). */
  castSlot(key, binding, pl, name) {
    const now = this.time.now;
    if ((this.slotCd[key] ?? 0) > now) return false;
    let cd = 1;
    if (binding.startsWith('ability:')) {
      const id = binding.slice(8);
      const ab = project().abilities?.[id];
      if (!ab || !this.scripts?.castAbility(id)) return false;
      cd = ab.cooldown ?? 1;
    } else {
      const id = binding.slice(6);
      const sk = project().skills[id];
      if (!sk) return false;
      this.useSkill(pl, sk, id);
      cd = sk.cooldown ?? 1;
    }
    this.slotCd[key] = now + cd * 1000 * (this.run.boons.tactics ? 0.85 : 1);
    this.slotCdLen ??= {};
    this.slotCdLen[key] = cd * 1000;
    if (name) this.toast(`⚡ ${name}`);
    return true;
  }
  /** Ô kỹ năng thêm trên HUD (nút gắn kỹ năng riêng + tổ hợp phím). */
  hudSlots() {
    const hero = project().hero;
    const p = project();
    const off = new Set(p.biomes[this.run.biome]?.skillsOff ?? []);
    const nameOf = (b) => (b.startsWith('ability:') ? p.abilities?.[b.slice(8)]?.name : b.startsWith('skill:') ? p.skills[b.slice(6)]?.name : null);
    const now = this.time.now;
    const ready = (k) => ((this.slotCd?.[k] ?? 0) > now ? 1 - ((this.slotCd[k] - now) / (this.slotCdLen?.[k] || 1000)) : 1);
    return Object.entries({ ...SLOT_DEFAULTS, ...(hero.slots ?? {}) }).filter(([k, b]) => (['U', 'I', 'O'].includes(k) && b) || nameOf(b) && !['K'].includes(k) && (b.startsWith('ability:') || k !== 'J'))
      .map(([k, b]) => ({ key: k, name: nameOf(b) ?? { attack: 'Chém', roll: 'Lăn', skill: 'Kỹ năng K' }[b] ?? '', icon: b.startsWith('ability:') ? p.abilities?.[b.slice(8)]?.icon : null, ready: ready(k), off: off.has(k) }));
  }

  // ================================================================ vòng lặp
  update(time, delta) {
    for (const layer of this.parallax ?? []) layer.tilePositionX = Math.round(this.cameras.main.scrollX * layer.factor);
    if (this.mode !== 'playing' || !this.player) {
      input.update();
      return;
    }
    // khựng hình khi trúng đòn (không đọc input lúc này để cú bấm không bị mất)
    if (this.fx.frozen) {
      if (!this.isFrozen) {
        this.isFrozen = true;
        this.physics.world.pause();
        this.anims.pauseAll();
      }
      return;
    }
    if (this.isFrozen) {
      this.isFrozen = false;
      this.physics.world.resume();
      this.anims.resumeAll();
    }
    input.update();
    if (input.pressed('pause')) {
      this.emit('request-pause');
      return;
    }
    const dt = Math.min(delta, 50) / 1000;
    const player = this.player;
    this.handleSlots(player);
    player.update(dt);
    this.mech?.update(dt);
    this.keepInWorld(player);
    this.scripts?.update(dt);
    if (this.mode !== 'playing' || !this.player) return;
    const cam = this.cameras.main;
    const view = new Phaser.Geom.Rectangle(cam.scrollX - 160, cam.scrollY - 120, 480 + 320, 270 + 240);
    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      if (!enemy.boss && !view.contains(enemy.x, enemy.y)) {
        if (enemy.idleOffscreen) enemy.idleOffscreen();
        else enemy.body.body.setVelocityX(0);
        continue;
      }
      // hoảng sợ / bị mê hoặc (kỹ năng): tự chạy ra xa / lại gần, không ra đòn
      if (enemy.ccUntil > this.time.now) {
        const dir = (Math.sign(player.x - enemy.x) || 1) * (enemy.ccKind === 'fear' ? -1 : 1);
        const b = enemy.body.body;
        const sp = (enemy.speed || 40) * (enemy.ccKind === 'fear' ? 1.3 : 0.6);
        if (this.topdown) {
          const a = Math.atan2(player.y - enemy.y, player.x - enemy.x) + (enemy.ccKind === 'fear' ? Math.PI : 0);
          b.setVelocity(Math.cos(a) * sp, Math.sin(a) * sp);
        } else b.setVelocityX(enemy.groundAhead?.(dir) === false || enemy.wallAhead?.(dir) ? 0 : dir * sp);
        enemy.facing = dir;
        enemy.update(dt, CC_PROXY);
        continue;
      }
      if (this.scripts?.enemyUpdate(enemy, dt)) continue; // mã của kẻ địch tự điều khiển khung này
      enemy.update(dt, this.decoy?.until > this.time.now ? this.decoy : this.hiddenUntil > this.time.now ? HIDDEN : player); // mồi nhử / tàng hình: kẻ địch không thấy người chơi
    }
    this.enemies = this.enemies.filter((e) => !e.dead || e.sprite.active);
    this.updateProjectiles(dt);
    this.updatePickups(dt);
    this.tickRules(dt);
    if (this.mode !== 'playing') return;

    // gai
    if (player.state !== 'dead') {
      const rect = player.rect();
      for (const spike of this.hazards) {
        if (Phaser.Geom.Rectangle.Overlaps(spike, rect) && player.hurt(14, spike.centerX, { trap: true })) {
          player.body.body.setVelocityY(-230);
          break;
        }
      }
    }

    // tương tác (rương, bệ vũ khí, cổng)
    let nearest = null;
    let best = 28;
    for (const it of this.interactables) {
      if (it.readyAt && this.time.now < it.readyAt) continue; // món vừa đặt xuống: chờ chút mới nhặt lại được
      const d = Math.hypot(it.x - player.x, it.y - player.y);
      if (d < best) {
        best = d;
        nearest = it;
      }
    }
    if (nearest !== this.prompted) {
      this.prompted = nearest;
      this.emit('prompt', nearest ? nearest.label : null);
    }
    if (nearest && input.pressed('interact')) {
      nearest.use();
      this.scripts?.emit('interact', nearest.label ?? '');
    }

    // nhìn trước theo hướng chạy
    if (!this.topdown) cam.followOffset.x = Phaser.Math.Linear(cam.followOffset.x, -player.facing * 34, 0.04);
    this.updateRoom();

    const skill = project().skills[this.run.skill];
    this.emit('hud', {
      hp: this.run.hp,
      maxHp: this.run.maxHp,
      rally: player.rally,
      flasks: this.run.flasks,
      maxFlasks: this.run.maxFlasks,
      gold: this.run.gold,
      ash: this.run.ash,
      weapon: this.run.weapon,
      skill: this.run.skill,
      skillReady: skill ? 1 - player.skillCd / (skill.cooldown * (this.run.boons.tactics ? 0.85 : 1)) : 1,
      slots: this.hudSlots(),
      boss: this.boss && this.boss.active && !this.boss.dead ? { name: this.boss.def.name, hp: this.boss.hp, max: this.boss.maxHp } : null,
    });
  }
}

export { upgradeCost };
