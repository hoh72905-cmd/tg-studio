// Thể loại "nhập vai hầm ngục nhìn từ trên xuống". Hầm ngục tạo bằng rot.js (mã nguồn mở, BSD-3),
// hình từ bộ Kenney Tiny Dungeon (CC0). Dùng lại phần lượt chơi / vật phẩm / đạn / giao diện của GameScene.
import { playMusic, sfx } from './audio.js';
import { GameScene } from './game.js';
import { input } from './input.js';
import { makeRng, usesHandMap } from './levelgen.js';
import { generateDungeon, handDungeon } from './dungeon.js';
import { buildMechanics } from './mechanics.js';
import { project } from './project.js';
import { faceTo, userSprite } from './custom.js';
import { bodyScale, enemyScale, heroLookKind, heroScale, newFx } from './actor.js';
import { rules } from './rules.js';

const FLOORS = [48, 48, 48, 48, 48, 49, 50, 51];
const WALL_FACE = [40, 40, 57, 58, 59];
const WALL_TOP = 0;
const DECOR = [63, 72, 73, 64, 65, 41];
const DOOR_TILE = 46;
const CHEST_CLOSED = 89;
const CHEST_OPEN = 91;
const BARREL = 82;
const FOUNTAIN = 32;
const TAU = Math.PI * 2;
/** Kiểu hành vi tương ứng khi kẻ địch màn hình ngang xuất hiện ở vùng đi tự do, và hình Kenney mặc định. */
const TD_ARCH = { shambler: 'td-chaser', bat: 'td-chaser', archer: 'td-shooter', brute: 'td-tank', warden: 'td-boss' };
const TD_TILE = { 'td-chaser': 123, 'td-shooter': 121, 'td-tank': 109, 'td-boss': 110 };
const angleDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

// ---------------------------------------------------------------- tạo hầm ngục
// ---------------------------------------------------------------- nhân vật chính
class TdPlayer {
  constructor(scene, x, y) {
    const hero = project().hero;
    this.scene = scene;
    this.run = scene.run;
    // kích thước chỉnh được (hero.scale): hình to theo, thân va chạm to tối đa 1.5 lần
    const sc = (this.sc = heroScale());
    const bs = bodyScale(sc);
    this.body = scene.physics.add.image(x, y, 'px').setVisible(false);
    this.body.body.setSize(Math.round(10 * bs), Math.round(8 * bs)).setAllowGravity(false);
    this.shadow = scene.add.ellipse(x, y + 4, 12 * sc, 5 * sc, 0x000000, 0.35).setDepth(18);
    // hình: hình tự vẽ / thư viện, ô Kenney (đứng yên - game tự làm nhún nhảy), hoặc hiệp sĩ đủ hoạt ảnh (chạy, chém, lăn...)
    this.look = heroLookKind(hero, true);
    const custom = this.look === 'asset' ? userSprite(scene, hero.asset, x, y, 16, { max: 26 }) : null;
    if (this.look === 'asset' && !custom) this.look = Number.isInteger(hero.sprite) ? 'tile' : 'knight';
    this.knight = this.look === 'knight';
    this.sprite = custom ?? (this.knight ? scene.add.sprite(x, y, 'k-idle').play('k-idle') : scene.add.sprite(x, y, `tdtiles-${scene.run.biome}`, hero.sprite));
    this.sprite.setOrigin(0.5, this.knight ? 1 : 0.92);
    const k = this.knight ? 0.85 : 1; // hiệp sĩ cao 24px, nhân vật Kenney cao 16px: thu bớt cho cân với thế giới ô 16px
    this.sprite.setScale(this.sprite.scaleX * sc * k, this.sprite.scaleY * sc * k);
    this.baseSX = this.sprite.scaleX;
    this.baseSY = this.sprite.scaleY;
    this.fx = newFx(); // biến đổi tạm của động tác kỹ năng (tg.pose)
    this.loopKey = custom ? this.sprite.anims.currentAnim?.key ?? null : null;
    this.weaponSprite = scene.add.image(x, y, 'icon-sword').setOrigin(0.2, 0.8).setScale(Math.min(1.4, sc));
    this.facing = 1;
    this.aim = 0;
    this.state = 'normal';
    this.stateTime = 0;
    this.iframes = 0;
    this.rollCd = 0;
    this.skillCd = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.rally = 0;
    this.rallyTimer = 0;
    this.moveDir = { x: 1, y: 0 };
    this.lastMouse = -Infinity;
    this.walk = 0;
    scene.input.on('pointermove', () => (this.lastMouse = scene.time.now));
  }
  // vị trí an toàn: sau khi thân vật lý bị huỷ (chết) vẫn trả về vị trí cuối cùng
  get x() {
    const b = this.body?.body;
    return b ? (this.lastX = b.center.x) : this.lastX ?? 0;
  }
  get y() {
    const b = this.body?.body;
    return b ? (this.lastY = b.center.y) : this.lastY ?? 0;
  }
  get feet() {
    const b = this.body?.body;
    return b ? (this.lastFeet = b.bottom) : this.lastFeet ?? 0;
  }
  get rolling() {
    return this.state === 'roll';
  }
  rect() {
    const b = this.body?.body;
    if (!b) return new Phaser.Geom.Rectangle(this.x, this.y, 0, 0); // đã chết
    return new Phaser.Geom.Rectangle(b.x - 1, b.y - 8 * this.sc, b.width + 2, b.height + 8 * this.sc);
  }
  weapon() {
    return project().weapons[this.run.weapon];
  }
  /** Động tác kỹ năng của hiệp sĩ: phát một hoạt ảnh có sẵn rồi về tư thế thường. Trả về false nếu hình không phải hiệp sĩ. */
  playPose(key) {
    if (!this.knight || !this.scene.anims.exists(key) || this.state === 'attack' || this.state === 'roll' || this.state === 'dead') return false;
    const a = this.scene.anims.get(key);
    this.sprite.play(key);
    this.poseUntil = this.scene.time.now + Math.min(700, (a.frames.length / a.frameRate) * 1000);
    return true;
  }
  /** Hiệp sĩ: chuyển hoạt ảnh theo trạng thái (hình khác: không làm gì). */
  play(key, restart = false) {
    if (!this.knight) return;
    if (restart || this.sprite.anims.currentAnim?.key !== key) this.sprite.play(key);
  }

  update(dt) {
    const body = this.body.body;
    const hero = project().hero;
    this.iframes = Math.max(0, this.iframes - dt);
    this.rollCd = Math.max(0, this.rollCd - dt);
    this.skillCd = Math.max(0, this.skillCd - dt);
    this.comboTimer = Math.max(0, this.comboTimer - dt);
    if (this.comboTimer === 0 && this.state !== 'attack') this.combo = 0;
    this.stateTime += dt;
    if (this.rallyTimer > 0 && (this.rallyTimer -= dt) <= 0) this.rally = 0;

    let dx = Number(input.down('right')) - Number(input.down('left'));
    let dy = Number(input.down('down')) - Number(input.down('up'));
    if (dx && dy) {
      dx *= Math.SQRT1_2;
      dy *= Math.SQRT1_2;
    }
    if (dx || dy) this.moveDir = { x: dx, y: dy };
    // ngắm: theo chuột nếu vừa dùng chuột, không thì theo hướng đi
    const pointer = this.scene.input.activePointer;
    if (this.scene.time.now - this.lastMouse < 2500 && input.lastDevice === 'keyboard') {
      pointer.updateWorldPoint(this.scene.cameras.main);
      this.aim = Math.atan2(pointer.worldY - this.y, pointer.worldX - this.x);
    } else if (dx || dy) this.aim = Math.atan2(dy, dx);
    if (Math.cos(this.aim) !== 0 && this.state !== 'roll') this.facing = Math.cos(this.aim) < 0 ? -1 : 1;

    if (this.state === 'dead') {
      body.setVelocity(0, 0);
      return this.sync(dt);
    }
    const dodge = input.pressed('roll') || input.pressed('jumpkey'); // Space lướt (kể cả khi đang giữ W / ↑ để đi lên)
    if (dodge && this.rollCd === 0 && (this.state === 'normal' || (this.state === 'attack' && this.hitDone) || (this.state === 'hurt' && this.stateTime > 0.12))) {
      this.state = 'roll';
      this.scene.scripts?.emit('roll');
      this.stateTime = 0;
      this.iframes = Math.max(this.iframes, 0.28);
      this.rollAngle = dx || dy ? Math.atan2(this.moveDir.y, this.moveDir.x) : this.aim;
      if (Math.cos(this.rollAngle) !== 0) this.facing = Math.cos(this.rollAngle) < 0 ? -1 : 1;
      this.play('k-roll', true);
      sfx('swing');
    }

    if (this.state === 'roll') {
      const speed = hero.rollSpeed * (this.run.boons.swift ? 1.15 : 1);
      body.setVelocity(Math.cos(this.rollAngle) * speed, Math.sin(this.rollAngle) * speed);
      if (Math.floor(this.stateTime / 0.04) !== Math.floor((this.stateTime - dt) / 0.04)) this.afterimage();
      if (this.stateTime > 0.22) {
        this.state = 'normal';
        this.rollCd = 0.3;
      }
    } else if (this.state === 'hurt') {
      body.setVelocity(body.velocity.x * 0.85, body.velocity.y * 0.85);
      if (this.stateTime > 0.25) this.state = 'normal';
    } else if (this.state === 'heal') {
      body.setVelocity(0, 0);
      if (this.stateTime > 0.5) this.finishHeal();
    } else if (this.state === 'attack') {
      body.setVelocity(body.velocity.x * 0.8, body.velocity.y * 0.8);
      if (input.pressed('attack')) this.queued = true;
      const dur = 0.3 / this.step.speed;
      if (!this.hitDone && this.stateTime >= dur * 0.45) {
        this.hitDone = true;
        this.scene.playerHit(this, this.step);
        body.setVelocity(Math.cos(this.aim) * 70, Math.sin(this.aim) * 70);
      }
      if (this.stateTime >= dur) {
        this.combo++;
        this.comboTimer = 0.45;
        if (this.queued) this.startAttack();
        else {
          this.state = 'normal';
          if (this.combo >= this.weapon().combo.length) this.combo = 0;
        }
      }
    } else {
      const speed = hero.speed * (this.run.boons.swift ? 1.12 : 1) * (this.scene.heroSpeedMul?.() ?? 1);
      body.setVelocity(Phaser.Math.Linear(body.velocity.x, dx * speed, 0.35), Phaser.Math.Linear(body.velocity.y, dy * speed, 0.35));
      if (input.pressed('attack')) this.startAttack();
      else if (input.pressed('skill')) this.useSkill();
      else if (input.pressed('heal')) this.startHeal();
    }
    if (this.state === 'attack' && this.hitDone && input.pressed('skill')) this.useSkill();
    this.sync(dt);
  }

  afterimage() {
    const ghost = this.scene.add.image(this.sprite.x, this.sprite.y, this.sprite.texture.key, this.sprite.frame.name).setOrigin(this.sprite.originX, this.sprite.originY).setFlipX(this.sprite.flipX).setScale(this.sprite.scaleX, this.sprite.scaleY).setAngle(this.sprite.angle).setTint(0x9fdcff).setAlpha(0.5).setDepth(this.sprite.depth - 0.01);
    this.scene.tweens.add({ targets: ghost, alpha: 0, duration: 220, onComplete: () => ghost.destroy() });
  }

  sync(dt) {
    const v = this.body.body.velocity;
    const moving = Math.hypot(v.x, v.y) > 15;
    this.walk += moving ? dt * 14 : dt * 3;
    const f = this.fx;
    const x = Math.round(this.x);
    const y = Math.round(this.feet);
    const st = this.state;
    // tư thế gốc theo trạng thái (hình đứng yên được game làm sống động: nhún bước, nghiêng người, lao tới khi chém...)
    let dy = 0, dx = 0, angle = 0, sx = 1, sy = 1;
    if (this.knight) {
      if (st === 'normal' && !(this.poseUntil > this.scene.time.now)) this.play(moving ? 'k-run' : 'k-idle');
      this.sprite.anims.timeScale = st === 'attack' ? this.attackScale ?? 1 : 1;
    } else {
      const anims = this.sprite.anims;
      if (this.loopKey) {
        if (st === 'dead') anims.isPlaying && anims.pause();
        else {
          if (!anims.isPlaying) anims.isPaused ? anims.resume() : this.sprite.play(this.loopKey);
          anims.timeScale = moving || st === 'roll' || st === 'attack' ? 1 : 0.35; // đứng yên: thở chậm
        }
      }
      if (st === 'roll') angle = this.stateTime * 1600 * (this.facing || 1);
      else if (st === 'attack') {
        // lao người về hướng chém rồi thu về
        const t = Math.min(1, this.stateTime / (0.3 / this.step.speed));
        const k = Math.sin(t * Math.PI);
        dx = Math.cos(this.aim) * 4 * k;
        dy = Math.sin(this.aim) * 3 * k;
        angle = (this.facing || 1) * 14 * k;
        sx = 1 + 0.12 * k;
        sy = 1 - 0.08 * k;
      } else if (st === 'hurt') {
        const k = 1 - Math.min(1, this.stateTime / 0.25);
        angle = -(this.facing || 1) * 18 * k;
        sy = 1 - 0.15 * k;
      } else if (st === 'heal') {
        sy = 1 + Math.sin(this.stateTime * 20) * 0.05;
      } else if (moving) {
        // bước đi: nhún lên xuống, lắc lư, co giãn nhẹ
        const sw = Math.sin(this.walk);
        dy = -Math.abs(sw) * 2 * this.sc;
        angle = Math.sin(this.walk * 0.5) * 6;
        sy = 1 + Math.abs(sw) * 0.07;
        sx = 1 - Math.abs(sw) * 0.05;
      } else sy = 1 + Math.sin(this.walk) * 0.03; // đứng yên: thở
    }
    faceTo(this.sprite.setPosition(x + dx + f.dx, y + dy + f.dy), this.facing).setDepth(20 + y * 0.001);
    if (st !== 'dead') {
      this.sprite.setAngle(angle + f.angle);
      // tàng hình (kỹ năng): mờ suốt thời gian ẩn; bất tử sau trúng đòn: nhấp nháy
      this.sprite.setAlpha((this.scene.hiddenUntil > this.scene.time.now ? 0.3 : this.iframes > 0 && st !== 'roll' && Math.floor(this.scene.time.now / 70) % 2 ? 0.35 : 1) * f.alpha);
    }
    this.sprite.setScale(this.baseSX * sx * f.sx, this.baseSY * sy * f.sy);
    this.shadow.setPosition(x, y);
    // vũ khí quay quanh người theo hướng ngắm / đường chém (hiệp sĩ đã cầm kiếm trong hình: chỉ hiện vũ khí khi chém)
    const w = this.weapon();
    this.weaponSprite.setTexture(`icon-${w?.icon ?? 'sword'}`);
    let wa = this.aim;
    if (st === 'attack') {
      const t = Math.min(1, this.stateTime / (0.3 / this.step.speed));
      const dir = this.combo % 2 ? -1 : 1;
      wa = this.aim + dir * (-1.3 + 2.6 * Phaser.Math.Easing.Cubic.Out(t));
    }
    const hand = 6 * this.sc;
    this.weaponSprite.setPosition(x + Math.cos(wa) * 5 * this.sc, y - hand + Math.sin(wa) * 5 * this.sc).setRotation(wa + Math.PI / 4).setDepth(20 + y * 0.001 + (Math.sin(wa) > 0 ? 0.0005 : -0.0005));
    this.weaponSprite.setVisible(st !== 'roll' && st !== 'dead' && (!this.knight || st === 'attack'));
  }

  startAttack() {
    const weapon = this.weapon();
    if (!weapon) return;
    this.step = weapon.combo[this.combo % weapon.combo.length];
    this.state = 'attack';
    this.stateTime = 0;
    this.hitDone = false;
    this.queued = false;
    this.scene.scripts?.emit('attack', this.combo % weapon.combo.length);
    if (Math.cos(this.aim) !== 0) this.facing = Math.cos(this.aim) < 0 ? -1 : 1;
    if (this.knight) {
      // hiệp sĩ: hoạt ảnh chém chạy vừa khít thời gian của đòn
      const key = this.scene.anims.exists(this.step.anim) ? this.step.anim : 'k-attack-1';
      this.sprite.play(key);
      const a = this.sprite.anims.currentAnim;
      this.attackScale = a ? (a.frames.length / a.frameRate) / (0.3 / this.step.speed) : 1;
      this.sprite.anims.timeScale = this.attackScale;
    }
    sfx(this.step.damage >= 25 ? 'heavy' : 'swing');
  }
  useSkill() {
    const skill = project().skills[this.run.skill];
    if (!skill || this.skillCd > 0) return;
    this.skillCd = skill.cooldown * (this.run.boons.tactics ? 0.85 : 1);
    this.scene.useSkill(this, skill);
  }
  startHeal() {
    if (this.run.flasks <= 0 || this.run.hp >= this.run.maxHp) {
      if (this.run.flasks <= 0) this.scene.toast('Hết bình máu');
      return;
    }
    this.state = 'heal';
    this.stateTime = 0;
    this.play('k-channel', true);
  }
  finishHeal() {
    this.state = 'normal';
    this.run.flasks--;
    this.run.flasksUsed = (this.run.flasksUsed ?? 0) + 1;
    const amount = Math.round(this.run.maxHp * 0.45);
    this.run.hp = Math.min(this.run.maxHp, this.run.hp + amount);
    this.rally = 0;
    this.scene.fx.number(this.x, this.y - 16, amount, 'green');
    this.scene.fx.burst('magic', this.x, this.y - 6, 16);
    sfx('heal');
  }
  onDealDamage(amount) {
    if (this.rally <= 0) return;
    const heal = Math.min(this.rally, Math.max(1, Math.round(amount * 0.4)));
    this.rally -= heal;
    this.run.hp = Math.min(this.run.maxHp, this.run.hp + heal);
  }
  hurt(amount, fromX, { trap = false, fromY } = {}) {
    if (this.state === 'dead' || this.iframes > 0 || (this.state === 'roll' && !trap)) return false;
    const dmg = Math.round(this.scene.scripts?.hurtAmount(Math.round(amount)) ?? amount); // mã: hàm hurt có thể đổi sát thương
    if (dmg <= 0) return false;
    this.run.hp -= dmg;
    this.rally = Math.min(this.rally + Math.round(dmg * 0.75), this.run.maxHp);
    this.rallyTimer = 2.5;
    this.iframes = 0.85;
    const a = Math.atan2(this.y - (fromY ?? this.y), this.x - fromX);
    this.body.body.setVelocity(Math.cos(a) * 180, Math.sin(a) * 180);
    this.scene.fx.number(this.x, this.y - 16, dmg, 'red');
    this.scene.fx.burst('blood', this.x, this.y - 6, 10);
    this.scene.fx.shake(0.01, 160);
    this.scene.fx.hitstop(60);
    this.sprite.setTintFill(0xffffff);
    this.scene.time.delayedCall(80, () => this.sprite.clearTint());
    sfx('hurt');
    if (this.run.hp <= 0) {
      this.run.hp = 0;
      this.state = 'dead';
      this.play('k-hurt', true);
      this.scene.tweens.add({ targets: this.sprite, alpha: 0.2, angle: this.knight ? 0 : 90, duration: 700 });
      this.scene.time.delayedCall(1100, () => this.scene.onPlayerDead());
      return true;
    }
    this.state = 'hurt';
    this.stateTime = 0;
    this.play('k-hurt', true);
    return true;
  }
  /** Gục ngã (mã / trạng thái gọi trực tiếp). */
  die() {
    if (this.state === 'dead') return;
    this.run.hp = 0;
    this.state = 'dead';
    this.play('k-hurt', true);
    this.scene.tweens.add({ targets: this.sprite, alpha: 0.2, angle: this.knight ? 0 : 90, duration: 700 });
    this.scene.time.delayedCall(1100, () => this.scene.onPlayerDead());
  }
  destroy() {
    this.body.destroy();
    this.sprite.destroy();
    this.shadow.destroy();
    this.weaponSprite.destroy();
  }
}

// ---------------------------------------------------------------- quái vật
class TdEnemy {
  constructor(scene, id, x, y, scale = 1) {
    const def = project().enemies[id];
    this.scene = scene;
    this.id = id;
    this.def = def;
    // kẻ địch của bản đồ màn hình ngang dùng ở vùng đi tự do: đổi sang kiểu hành vi tương ứng
    this.arch = BEHAVIOR[def.archetype] ? def.archetype : TD_ARCH[def.archetype] ?? 'td-chaser';
    this.boss = this.arch === 'td-boss';
    this.big = this.boss || this.arch === 'td-tank';
    const R = rules(); // luật chơi: hệ số máu / sát thương / tốc độ kẻ địch
    this.maxHp = Math.max(1, Math.round(def.hp * scale * (R.enemyHp || 1)));
    this.hp = this.maxHp;
    this.damage = Math.round(def.damage * (1 + (scale - 1) * 0.6) * (R.enemyDamage ?? 1));
    this.speed = def.speed * (R.enemySpeed || 1);
    // kích thước chỉnh được (ô "Kích thước" của kẻ địch): hình to theo, thân va chạm to tối đa 1.5 lần
    const sc = (this.sc = enemyScale(def));
    const bs = bodyScale(sc);
    this.body = scene.physics.add.image(x, y, 'px').setVisible(false);
    this.body.body.setSize(Math.round((this.boss ? 22 : this.big ? 14 : 10) * bs), Math.round((this.boss ? 14 : 8) * bs)).setAllowGravity(false);
    this.shadow = scene.add.ellipse(x, y, (this.boss ? 28 : this.big ? 18 : 12) * sc, (this.boss ? 9 : 5) * sc, 0x000000, 0.35).setDepth(18);
    const mul = this.boss ? 2.2 : this.big ? 1.4 : 1;
    this.sprite = userSprite(scene, def.asset, x, y, 16 * mul, { min: 12 * mul, max: 22 * mul }) ?? scene.add.sprite(x, y, `tdtiles-${scene.run.biome}`, Number.isInteger(def.sprite) ? def.sprite : TD_TILE[this.arch] ?? 123).setScale(mul);
    this.sprite.setOrigin(0.5, 0.92);
    this.sprite.setScale(this.sprite.scaleX * sc, this.sprite.scaleY * sc);
    this.baseScale = this.sprite.scaleX;
    this.swell = 1; // phình to khi tụ lực
    this.fx = newFx(); // biến đổi tạm của động tác kỹ năng (tg.pose)
    this.baseTint = def.tint && def.tint.toLowerCase() !== '#ffffff' ? parseInt(def.tint.slice(1), 16) : null;
    this.restoreTint();
    this.state = 'idle';
    this.timer = Math.random();
    this.cooldown = 0.5 + Math.random();
    this.facing = 1;
    this.dead = false;
    this.stun = 0;
    this.active = !this.boss;
    this.cycle = 0;
    this.wander = { x: 0, y: 0 };
    this.t = Math.random() * 10;
    scene.scripts?.enemySpawn(this);
  }
  // vị trí an toàn: sau khi thân vật lý bị huỷ (chết) vẫn trả về vị trí cuối cùng
  get x() {
    const b = this.body?.body;
    return b ? (this.lastX = b.center.x) : this.lastX ?? 0;
  }
  get y() {
    const b = this.body?.body;
    return b ? (this.lastY = b.center.y) : this.lastY ?? 0;
  }
  get feet() {
    const b = this.body?.body;
    return b ? (this.lastFeet = b.bottom) : this.lastFeet ?? 0;
  }
  get height() {
    const b = this.body?.body;
    return b ? (this.lastH = b.height) : this.lastH ?? 16;
  }
  rect() {
    const b = this.body?.body;
    if (!b) return new Phaser.Geom.Rectangle(this.x, this.y, 0, 0); // đã chết
    const h = (this.boss ? 30 : this.big ? 18 : 12) * this.sc;
    return new Phaser.Geom.Rectangle(b.x - 1, b.bottom - h, b.width + 2, h);
  }
  restoreTint() {
    if (this.baseTint !== null) this.sprite.setTint(this.baseTint);
    else this.sprite.clearTint();
  }
  flashWarn() {
    if (Math.floor(this.scene.time.now / 70) % 2 === 0) this.sprite.setTint(0xff5a5a);
    else this.restoreTint();
  }
  telegraph() {
    this.scene.fx.warn({ x: this.x, y: this.feet }, (this.boss ? 42 : this.big ? 26 : 20) * this.sc);
    sfx('warn');
  }
  idleOffscreen() {
    this.body.body.setVelocity(0, 0);
  }
  toward(p, speed) {
    const a = Math.atan2(p.y - this.y, p.x - this.x);
    this.body.body.setVelocity(Math.cos(a) * speed, Math.sin(a) * speed);
    this.facing = Math.cos(a) < 0 ? -1 : 1;
    return a;
  }
  touch() {
    if (this.hitThisAttack) return;
    const p = this.scene.player;
    if (p && Phaser.Geom.Rectangle.Overlaps(this.rect(), p.rect()) && p.hurt(this.damage, this.x, { fromY: this.y })) this.hitThisAttack = true;
  }
  shoot(angle, speed = 140, damage = this.damage) {
    this.scene.spawnProjectile({ key: 'fireball', anim: 'fireball-spin', x: this.x + Math.cos(angle) * 8, y: this.y - 6 + Math.sin(angle) * 8, angle, speed, owner: 'enemy', damage: Math.round(damage) });
  }
  set(state, time) {
    this.state = state;
    this.timer = time;
    this.hitThisAttack = false;
  }

  update(dt, p) {
    if (this.dead) return;
    this.t += dt;
    const body = this.body.body;
    if (this.stun > 0) {
      this.stun -= dt;
      body.setVelocity(body.velocity.x * 0.85, body.velocity.y * 0.85);
    } else if (this.active && p.state !== 'dead') {
      this.cooldown -= dt;
      this.timer -= dt;
      const dist = Math.hypot(p.x - this.x, p.y - this.y);
      const sees = dist < this.def.aggro && this.scene.lineClear(this.x, this.y - 4, p.x, p.y - 4);
      BEHAVIOR[this.arch](this, dt, p, dist, sees);
    }
    const x = Math.round(this.x);
    const y = Math.round(this.feet);
    // hình đứng yên được làm sống động: nhún bước + lắc lư khi đi, rung khi choáng, vươn dài khi lao tới
    const f = this.fx;
    const moving = Math.hypot(body.velocity.x, body.velocity.y) > 10;
    const sw = Math.sin(this.t * 12);
    let hop = 0, angle = 0, sx = 1, sy = 1;
    if (this.stun > 0) angle = Math.sin(this.scene.time.now / 40) * 8;
    else if (this.state === 'lunge' || this.state === 'charge') { sx = 1.15; sy = 0.9; angle = this.facing * 10; }
    else if (moving) { hop = Math.abs(sw) * 1.5 * this.sc; angle = Math.sin(this.t * 6) * 5; sy = 1 + Math.abs(sw) * 0.06; }
    else sy = 1 + Math.sin(this.t * 3) * 0.03;
    const k = this.baseScale * this.swell * (this.fxScale ?? 1);
    faceTo(this.sprite.setPosition(x + f.dx, y - hop + f.dy), this.facing).setDepth(20 + y * 0.001).setAngle(angle + f.angle).setScale(k * sx * f.sx, k * sy * f.sy);
    if (f.alpha !== 1 || this.sprite.alpha !== 1) this.sprite.setAlpha(f.alpha);
    this.shadow.setPosition(x, y);
  }

  takeHit(amount, { fromX, fromY, knock = 100, stun = 0 } = {}) {
    if (this.dead) return 0;
    amount = this.scene.scripts?.enemyHit(this, amount) ?? amount; // mã của kẻ địch: hàm hit đổi sát thương
    this.hp -= amount;
    const a = Math.atan2(this.y - (fromY ?? this.scene.player?.y ?? this.y), this.x - fromX);
    const weight = this.boss ? 0.08 : this.big ? 0.35 : 1;
    this.body.body.setVelocity(Math.cos(a) * knock * weight, Math.sin(a) * knock * weight);
    if (stun && !this.boss) this.stun = Math.max(this.stun, stun);
    else if (!this.boss && this.state !== 'lunge' && this.state !== 'charge') this.stun = Math.max(this.stun, 0.12);
    this.active = true;
    this.sprite.setTintFill(0xffffff);
    this.scene.time.delayedCall(70, () => !this.dead && this.restoreTint());
    if (this.hp <= 0) this.die();
    return amount;
  }

  die() {
    this.dead = true;
    this.lastX = this.x; // nhớ vị trí trước khi huỷ thân vật lý
    this.lastY = this.y;
    this.lastFeet = this.feet;
    this.body.destroy();
    this.shadow.destroy();
    this.scene.fx.burst('blood', this.x, this.y - 6, this.boss ? 40 : 12);
    this.scene.fx.burst('embers', this.x, this.y - 6, this.boss ? 60 : 8);
    sfx(this.boss ? 'roar' : 'die');
    this.scene.tweens.add({ targets: this.sprite, alpha: 0, scale: this.sprite.scale * 1.5, duration: 240, onComplete: () => this.sprite.destroy() });
    this.scene.onEnemyKilled(this);
  }
  destroy() {
    if (!this.dead) {
      this.body.destroy();
      this.shadow.destroy();
    }
    this.sprite.destroy();
  }
}

function wanderAround(e, dt) {
  if (e.timer <= 0) {
    const a = Math.random() * TAU;
    e.wander = Math.random() < 0.4 ? { x: 0, y: 0 } : { x: Math.cos(a), y: Math.sin(a) };
    e.timer = 0.8 + Math.random() * 1.5;
  }
  e.body.body.setVelocity(e.wander.x * e.speed * 0.4, e.wander.y * e.speed * 0.4);
  if (e.wander.x) e.facing = e.wander.x < 0 ? -1 : 1;
}

const BEHAVIOR = {
  'td-chaser'(e, dt, p, dist, sees) {
    const body = e.body.body;
    if (e.state === 'windup') {
      body.setVelocity(0, 0);
      e.flashWarn();
      if (e.timer <= 0) {
        e.restoreTint();
        e.set('lunge', 0.24);
        e.lungeAngle = Math.atan2(p.y - e.y, p.x - e.x);
        sfx('swing');
      }
      return;
    }
    if (e.state === 'lunge') {
      const s = Math.max(210, e.speed * 2.8);
      body.setVelocity(Math.cos(e.lungeAngle) * s, Math.sin(e.lungeAngle) * s);
      e.touch();
      if (e.timer <= 0) {
        e.set('recover', 0.5);
        e.cooldown = 0.6 + Math.random() * 0.6;
      }
      return;
    }
    if (e.state === 'recover') {
      body.setVelocity(body.velocity.x * 0.85, body.velocity.y * 0.85);
      if (e.timer <= 0) e.set('idle', 0);
      return;
    }
    if (sees) {
      if (dist < 34 && e.cooldown <= 0) {
        e.set('windup', 0.35);
        e.telegraph();
      } else e.toward(p, e.speed);
    } else wanderAround(e, dt);
  },
  'td-shooter'(e, dt, p, dist, sees) {
    const body = e.body.body;
    if (e.state === 'windup') {
      body.setVelocity(0, 0);
      e.flashWarn();
      if (e.timer <= 0) {
        e.restoreTint();
        const a = Math.atan2(p.y - e.y, p.x - e.x);
        for (const spread of [-0.18, 0, 0.18]) e.shoot(a + spread, 135);
        sfx('magic');
        e.set('idle', 0.3);
        e.cooldown = 1.5 + Math.random() * 0.8;
      }
      return;
    }
    if (!sees) return wanderAround(e, dt);
    const a = Math.atan2(p.y - e.y, p.x - e.x);
    e.facing = Math.cos(a) < 0 ? -1 : 1;
    const strafe = Math.sin(e.t * 1.3) > 0 ? 1 : -1;
    if (dist < 80) body.setVelocity(-Math.cos(a) * e.speed, -Math.sin(a) * e.speed);
    else if (dist > 150) body.setVelocity(Math.cos(a) * e.speed, Math.sin(a) * e.speed);
    else body.setVelocity(-Math.sin(a) * e.speed * 0.6 * strafe, Math.cos(a) * e.speed * 0.6 * strafe);
    if (e.cooldown <= 0) {
      e.set('windup', 0.5);
      e.telegraph();
    }
  },
  'td-tank'(e, dt, p, dist, sees) {
    const body = e.body.body;
    if (e.state === 'windup') {
      body.setVelocity(0, 0);
      e.flashWarn();
      e.swell = 1 + (0.6 - e.timer) * 0.2;
      if (e.timer <= 0) {
        e.restoreTint();
        e.swell = 1;
        e.scene.fx.shake(0.012, 200);
        e.scene.fx.burst('dust', e.x, e.feet, 20);
        sfx('heavy');
        if (dist < 36) p.hurt(e.damage, e.x, { fromY: e.y });
        for (let i = 0; i < 8; i++) e.shoot((i / 8) * TAU + e.t, 105, e.damage * 0.6);
        e.set('recover', 0.9);
        e.cooldown = 1.6 + Math.random();
      }
      return;
    }
    if (e.state === 'recover') {
      body.setVelocity(0, 0);
      if (e.timer <= 0) e.set('idle', 0);
      return;
    }
    if (sees) {
      if (dist < 44 && e.cooldown <= 0) {
        e.set('windup', 0.6);
        e.telegraph();
      } else e.toward(p, e.speed);
    } else wanderAround(e, dt);
  },
  'td-boss'(e, dt, p, dist) {
    const body = e.body.body;
    const phase2 = e.hp < e.maxHp * 0.5;
    const quick = phase2 ? 0.7 : 1;
    switch (e.state) {
      case 'idle':
        e.toward(p, e.speed * 0.6);
        if (e.timer <= 0) {
          e.cycle++;
          const roll = Math.random();
          e.next = e.cycle % 4 === 0 ? 'summon' : dist > 120 && roll < 0.5 ? 'charge' : roll < 0.6 ? 'spiral' : 'charge';
          e.set('windup', 0.6 * quick);
          e.telegraph();
        }
        return;
      case 'windup':
        body.setVelocity(0, 0);
        e.flashWarn();
        if (e.timer <= 0) {
          e.restoreTint();
          if (e.next === 'charge') {
            e.chargeAngle = Math.atan2(p.y - e.y, p.x - e.x);
            e.set('charge', 0.6);
            sfx('heavy');
          } else if (e.next === 'summon') {
            e.scene.summonMinions(e, phase2 ? 3 : 2);
            e.set('recover', 0.8);
          } else {
            e.set('spiral', phase2 ? 1.8 : 1.3);
            e.spin = 0;
            e.shotTimer = 0;
          }
        }
        return;
      case 'spiral':
        body.setVelocity(0, 0);
        e.shotTimer -= dt;
        if (e.shotTimer <= 0) {
          e.shotTimer = 0.16;
          const arms = phase2 ? 6 : 4;
          for (let i = 0; i < arms; i++) e.shoot(e.spin + (i / arms) * TAU, 115, e.damage * 0.7);
          e.spin += 0.28;
          sfx('shoot');
        }
        if (e.timer <= 0) e.set('recover', 0.7 * quick);
        return;
      case 'charge':
        body.setVelocity(Math.cos(e.chargeAngle) * 300, Math.sin(e.chargeAngle) * 300);
        e.touch();
        e.scene.fx.burst('embers', e.x, e.y - 8, 2);
        if (e.timer <= 0 || body.blocked.left || body.blocked.right || body.blocked.up || body.blocked.down) {
          if (body.blocked.left || body.blocked.right || body.blocked.up || body.blocked.down) e.scene.fx.shake(0.012, 180);
          e.set('recover', 0.7 * quick);
        }
        return;
      case 'recover':
        body.setVelocity(body.velocity.x * 0.85, body.velocity.y * 0.85);
        if (e.timer <= 0) e.set('idle', (0.6 + Math.random() * 0.6) * quick);
        return;
      default:
        e.set('idle', 1);
    }
  },
};

// ---------------------------------------------------------------- màn chơi
export class TopdownScene extends GameScene {
  create() {
    this.physics.world.gravity.y = 0;
    this.topdown = true;
    super.create();
  }

  addPickup(type, x, y, options = {}) {
    super.addPickup(type, x, y, { ...options, floating: true, vx: (options.vx ?? 0) * 0.8, vy: (options.vy ?? 0) * 0.5 });
  }

  buildLevel(index, { attract = false } = {}) {
    this.clearLevel();
    this.spawnSpots = [];
    const biome = project().biomes[index];
    const seed = attract ? Math.floor(Math.random() * 1e9) : this.run.seed + index * 1013;
    const level = usesHandMap(biome) ? handDungeon(biome) : generateDungeon(index, seed);
    this.level = level;
    this.levelRng = makeRng(seed + 7);
    const rng = this.levelRng;
    const { grid, width: W, height: H } = level;
    const floorAt = (x, y) => grid[y]?.[x] === '.';
    const floor = [];
    const walls = [];
    const decor = [];
    for (let y = 0; y < H; y++) {
      const f = [];
      const w = [];
      const d = [];
      for (let x = 0; x < W; x++) {
        if (grid[y][x] === '.') {
          f.push(rng.pick(FLOORS));
          w.push(-1);
          d.push(floorAt(x, y - 1) || !rng.chance(0.05) ? -1 : rng.pick(DECOR));
        } else {
          f.push(-1);
          w.push(floorAt(x, y + 1) ? rng.pick(WALL_FACE) : WALL_TOP);
          d.push(floorAt(x, y + 1) && rng.chance(0.06) ? 29 : -1);
        }
      }
      floor.push(f);
      walls.push(w);
      decor.push(d);
    }
    const map = this.make.tilemap({ width: W, height: H, tileWidth: 16, tileHeight: 16 });
    const tileset = map.addTilesetImage('td', `tdtiles-${index}`, 16, 16, 0, 0);
    map.createBlankLayer('floor', tileset).setDepth(0).putTilesAt(floor, 0, 0);
    const wallLayer = map.createBlankLayer('walls', tileset).setDepth(5);
    wallLayer.putTilesAt(walls, 0, 0);
    wallLayer.forEachTile((t) => {
      if (t.index === WALL_TOP) t.tint = 0x2a2236;
    });
    wallLayer.setCollisionByExclusion([-1]);
    map.createBlankLayer('decor', tileset).setDepth(6).putTilesAt(decor, 0, 0);
    this.map = map;
    this.ground = wallLayer;
    this.physics.world.setBounds(0, 0, W * 16, H * 16);
    const cam = this.cameras.main;
    cam.setBounds(0, 0, W * 16, H * 16);
    cam.setBackgroundColor(biome.sky ?? '#000000');
    this.crates = this.physics.add.staticGroup();
    this.seen = new Set();
    this.lastCell = null;

    const tilesKey = `tdtiles-${index}`;
    const px = (c) => c * 16 + 8;
    const freeCell = (room) => {
      for (let tries = 0; tries < 20; tries++) {
        const x = rng.int(room.x1, room.x2);
        const y = rng.int(room.y1 + 1, room.y2);
        if (floorAt(x, y)) return { x, y };
      }
      return { x: room.cx, y: room.cy };
    };
    const { start, exit } = level;

    // lối ra / trùm
    const bossId = biome.boss && project().enemies[biome.boss] ? biome.boss : null;
    const doorAt = level.door ?? exit;
    const door = this.add.image(px(doorAt.cx), px(doorAt.cy), tilesKey, DOOR_TILE).setDepth(7);
    const glow = this.add.image(door.x, door.y, 'glow').setScale(3).setAlpha(0.3).setTint(0xffbf5a).setBlendMode('ADD').setDepth(6);
    this.objects.push(door, glow);
    this.door = { sprite: door, locked: Boolean(bossId) };
    const doorRef = this.door;
    const sceneRef = this;
    this.interactables.push({
      x: door.x,
      y: door.y,
      get label() {
        return sceneRef.lockReason() ?? 'Xuống tầng tiếp theo';
      },
      use: () => {
        const why = this.lockReason();
        if (why) return this.toast(why);
        this.completeBiome();
      },
    });
    if (!doorRef.locked) door.setTint(0xffe0a0);

    // đài phun nước ở phòng đầu: lời dặn (bản đồ vẽ tay: không tự đặt)
    if (!level.hand) {
      const fountain = this.add.image(px(start.cx), px(start.y1) - 2, tilesKey, FOUNTAIN).setDepth(7);
      this.objects.push(fountain);
      this.interactables.push({ x: fountain.x, y: fountain.y + 8, label: 'Đọc lời dặn', use: () => this.toast('Chuột để ngắm, J/chuột trái chém, K/chuột phải bắn, Space/L lướt né. Tro chỉ giữ lại khi xuống tầng.') });
    }

    if (!attract) this.player = new TdPlayer(this, px(start.cx), px(start.cy));

    // quái vật theo trọng số của vùng đất
    const weights = Object.fromEntries(Object.entries(biome.enemies).filter(([id, w]) => w > 0 && project().enemies[id] && !['td-boss', 'warden'].includes(project().enemies[id].archetype)));
    let altarRoom = null;
    if (level.hand) {
      // bản đồ vẽ tay: đặt đúng chỗ người vẽ chọn; quái chọn theo vai trò của ký hiệu
      const ROLE_OF = { e: ['td-chaser', 'td-tank'], b: ['td-tank'], a: ['td-shooter'], f: ['td-chaser'] };
      const pickFor = (ch) => {
        const pool = Object.fromEntries(Object.entries(weights).filter(([id]) => ROLE_OF[ch].includes(TD_ARCH[project().enemies[id].archetype] ?? project().enemies[id].archetype)));
        const use = Object.keys(pool).length ? pool : weights;
        return Object.keys(use).length ? rng.weighted(use) : null;
      };
      for (const m of level.markers) {
        const x = px(m.x);
        const y = px(m.y);
        if (ROLE_OF[m.ch]) {
          const forced = project().enemies[m.props?.kind];
          const id = forced && !['td-boss', 'warden'].includes(forced.archetype) ? m.props.kind : pickFor(m.ch);
          if (!id) continue;
          this.enemies.push(new TdEnemy(this, id, x, y, biome.scale));
          this.spawnSpots.push({ x, y });
        } else if (m.ch === 'c') this.addChest(x, y, tilesKey);
        else if (m.ch === 'k') this.crates.create(x, y, tilesKey, BARREL).setDepth(8).refreshBody();
        else if (m.ch === 'W') this.spawnItem(x, y);
        else if (m.ch === 'o') this.addPickup('gold', x, y, { value: 3 });
      }
      if (bossId) {
        const boss = new TdEnemy(this, bossId, px(level.bossAt.x), px(level.bossAt.y) - (level.markers.some((m) => m.ch === 'B') ? 0 : 24), biome.scale);
        boss.room = exit;
        this.boss = boss;
        this.enemies.push(boss);
      }
    }
    level.rooms.forEach((room, i) => {
      if (room === start) return;
      const area = (room.x2 - room.x1 + 1) * (room.y2 - room.y1 + 1);
      if (room === exit && bossId) {
        const boss = new TdEnemy(this, bossId, px(room.cx), px(room.cy) - 16, biome.scale);
        boss.room = room;
        this.boss = boss;
        this.enemies.push(boss);
        return;
      }
      const count = Object.keys(weights).length ? Math.max(1, Math.round(area * biome.density * 0.07)) : 0;
      for (let n = 0; n < count; n++) {
        const c = freeCell(room);
        this.enemies.push(new TdEnemy(this, rng.weighted(weights), px(c.x), px(c.y), biome.scale));
        this.spawnSpots.push({ x: px(c.x), y: px(c.y) });
      }
      if (rng.chance(0.3) && room !== exit) {
        const c = freeCell(room);
        this.addChest(px(c.x), px(c.y), tilesKey);
      }
      for (let n = rng.int(0, 2); n > 0; n--) {
        const c = freeCell(room);
        const barrel = this.crates.create(px(c.x), px(c.y), tilesKey, BARREL).setDepth(8);
        barrel.refreshBody();
      }
      if (!altarRoom && room !== exit && i > 1) altarRoom = room;
    });
    if (altarRoom) this.spawnItem(px(altarRoom.cx), px(altarRoom.cy));
    this.mech = buildMechanics(this, level.mech);

    if (attract) {
      cam.centerOn(px(start.cx), px(start.cy));
      this.tweens.add({ targets: cam, scrollX: Math.max(0, W * 16 - 480), scrollY: Math.max(0, H * 16 - 270), duration: 60000, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      for (const e of this.enemies) e.active = false;
      return;
    }
    this.colliders.push(this.physics.add.collider(this.player.body, wallLayer));
    this.colliders.push(this.physics.add.collider(this.player.body, this.crates));
    for (const e of this.enemies) {
      this.colliders.push(this.physics.add.collider(e.body, wallLayer));
      this.colliders.push(this.physics.add.collider(e.body, this.crates));
    }
    cam.startFollow(this.player.body, true, 0.15, 0.15);
    cam.setDeadzone(24, 18);
    cam.setFollowOffset(0, 0);
    playMusic(biome.music);
    this.emit('biome', { index, name: biome.name, total: project().biomes.length });
    this.setupObjective();
    this.updateRoom(true);
    this.scripts?.levelStart();
  }

  addChest(x, y, tilesKey) {
    const sprite = this.add.image(x, y, tilesKey, CHEST_CLOSED).setDepth(7);
    this.objects.push(sprite);
    const item = { x, y, label: 'Mở rương', opened: false };
    item.use = () => {
      if (item.opened) return;
      item.opened = true;
      sprite.setFrame(CHEST_OPEN);
      sfx('chest');
      this.fx.burst('sparks', x, y - 6, 16);
      this.dropGold(x, y - 4, this.levelRng.int(12, 30));
      this.dropAsh(x, y - 4, this.levelRng.int(1, 3));
      if (this.levelRng.chance(0.35)) this.spawnItem(x + 18, y + 4);
      this.interactables = this.interactables.filter((i) => i !== item);
    };
    this.interactables.push(item);
  }

  /** Chém theo hình quạt trước hướng ngắm. */
  playerHit(player, step) {
    const reach = (step.range + 8) * (player.sc ?? 1); // nhân vật to hơn thì tầm chém dài hơn tương ứng
    const mul = this.damageMul();
    const arc = this.add.graphics().setDepth(40);
    arc.lineStyle(2, 0xffffff, 0.9);
    arc.beginPath();
    arc.arc(player.x, player.y - 6, reach * 0.8, player.aim - 1.1, player.aim + 1.1);
    arc.strokePath();
    this.tweens.add({ targets: arc, alpha: 0, duration: 160, onComplete: () => arc.destroy() });
    let hits = 0;
    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      const dx = enemy.x - player.x;
      const dy = enemy.y - player.y;
      const dist = Math.hypot(dx, dy);
      const size = (enemy.boss ? 14 : enemy.big ? 8 : 4) * (enemy.sc ?? 1);
      if (dist > reach + size || (dist > 10 && angleDiff(Math.atan2(dy, dx), player.aim) > 1.15)) continue;
      const crit = Boolean(step.backstab) && Math.sign(player.x - enemy.x) !== enemy.facing;
      const dmg = Math.round(step.damage * mul * (crit ? step.backstab : 1) * (0.92 + Math.random() * 0.16));
      const applied = enemy.takeHit(dmg, { fromX: player.x, fromY: player.y, knock: step.knock * 1.2, stun: step.stun ?? 0 });
      this.fx.number(enemy.x, enemy.y - 14, applied, crit ? 'gold' : 'white');
      this.fx.burst('sparks', enemy.x, enemy.y - 6, crit ? 14 : 7);
      player.onDealDamage(applied);
      this.scripts?.attackHit(enemy);
      hits++;
    }
    this.scripts?.attackDone();
    for (const crate of [...this.crates.getChildren()]) {
      if (Math.hypot(crate.x - player.x, crate.y - player.y) < reach + 6) this.breakCrate(crate);
    }
    if (hits) {
      sfx(step.damage >= 25 ? 'crit' : 'hit');
      this.fx.hitstop(step.damage >= 25 ? 80 : 45);
      this.fx.shake(step.shake ?? 0.004, step.shake ? 200 : 90);
    }
  }

  useSkill(player, skill, id = this.run.skill) {
    if (this.scripts?.useSkill(id, skill)) return; // kỹ năng viết bằng mã (skill/<mã>.js)
    const dmg = Math.round(skill.damage * this.skillMul());
    const a = player.aim;
    const x = player.x + Math.cos(a) * 8;
    const y = player.y - 6 + Math.sin(a) * 8;
    if (skill.kind === 'knives') {
      for (const spread of [-0.16, 0, 0.16]) this.spawnProjectile({ key: 'knife', x, y, angle: a + spread, speed: 330, owner: 'player', damage: dmg });
      sfx('arrow');
    } else if (skill.kind === 'bomb') {
      this.spawnProjectile({ key: 'bomb', x, y, angle: a, speed: 190, owner: 'player', damage: dmg, bomb: true, life: 0.9 });
      sfx('swing');
    } else {
      this.spawnProjectile({ key: 'arrow', x, y, angle: a, speed: 360, owner: 'player', damage: dmg });
      sfx('arrow');
    }
  }

  /** Tạo một kẻ địch giữa màn (đợt quái / quy tắc). */
  createEnemy(id, x, y, scale) {
    const enemy = new TdEnemy(this, id, x, y, scale);
    this.colliders.push(this.physics.add.collider(enemy.body, this.ground));
    if (this.crates) this.colliders.push(this.physics.add.collider(enemy.body, this.crates));
    this.enemies.push(enemy);
    return enemy;
  }

  summonMinions(boss, count) {
    const id = Object.keys(project().enemies).find((k) => ['td-chaser', 'shambler', 'bat'].includes(project().enemies[k].archetype));
    if (!id) return;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU;
      const m = new TdEnemy(this, id, boss.x + Math.cos(a) * 30, boss.y + Math.sin(a) * 30, 1);
      m.active = true;
      this.colliders.push(this.physics.add.collider(m.body, this.ground));
      this.enemies.push(m);
      this.fx.burst('embers', m.x, m.y, 10);
    }
  }

  /** Bản đồ nhỏ: lưới thô 6×6 ô, hiện phần đã khám phá. */
  updateRoom(force = false) {
    const p = this.player;
    const S = 6;
    const cx = Math.floor(p.x / 16 / S);
    const cy = Math.floor(p.y / 16 / S);
    const key = `${cx},${cy}`;
    if (key === this.lastCell && !force) return;
    this.lastCell = key;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) this.seen.add(`${cx + dx},${cy + dy}`);
    const { grid, width: W, height: H, start, exit } = this.level;
    const cols = Math.ceil(W / S);
    const rows = Math.ceil(H / S);
    const rooms = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!this.seen.has(`${c},${r}`)) continue;
        let hasFloor = false;
        for (let y = r * S; y < Math.min(H, r * S + S) && !hasFloor; y++) for (let x = c * S; x < Math.min(W, c * S + S); x++) if (grid[y][x] === '.') hasFloor = true;
        if (!hasFloor) continue;
        const kind = Math.floor(exit.cx / S) === c && Math.floor(exit.cy / S) === r ? (this.boss ? 'boss' : 'exit') : Math.floor(start.cx / S) === c && Math.floor(start.cy / S) === r ? 'start' : 'combat';
        rooms.push({ c, r, kind, conn: {}, seen: true, here: c === cx && r === cy });
      }
    }
    this.emit('minimap', { cols, rows, rooms });
    const room = exit;
    if (this.boss && !this.boss.active && !this.boss.dead && p.x / 16 >= room.x1 - 1 && p.x / 16 <= room.x2 + 1 && p.y / 16 >= room.y1 - 1 && p.y / 16 <= room.y2 + 1) {
      this.boss.active = true;
      sfx('roar');
      this.fx.shake(0.01, 500);
      this.toast(`${this.boss.def.name} thức giấc!`);
    }
  }

  update(time, delta) {
    super.update(time, delta);
    // khi trùm chết thì cửa sáng lên
    if (this.door && !this.door.locked && !this.door.lit) {
      this.door.lit = true;
      this.door.sprite.setTint(0xffe0a0);
    }
    if (this.player && this.mode === 'playing') this.updateRoom();
  }
}
