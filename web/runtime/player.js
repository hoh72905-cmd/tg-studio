// Nhân vật chính: di chuyển mượt (thời gian thỏ, nhớ nút nhảy, nhảy thấp/cao), nhảy hai lần, lăn né (bất tử),
// chuỗi chém, kỹ năng phụ, bình máu, và "hồi máu phản đòn": máu vừa mất hồi lại được nếu đánh trả ngay.
import { sfx } from './audio.js';
import { input } from './input.js';
import { project } from './project.js';
import { faceTo, userSprite } from './custom.js';
import { bodyScale, heroScale, newFx } from './actor.js';

/** Thông số lõi của nhân vật màn hình ngang. File "Thông số lõi" trong Xưởng mã đổi được (scripting.js đặt lại mỗi lượt chơi). */
export const CORE_DEFAULTS = { gravity: 1000, accelGround: 1600, accelAir: 1000, coyote: 0.1, jumpBuffer: 0.13, rollTime: 0.36, rollInvincible: 0.3, rollCooldown: 0.18, hurtInvincible: 0.9, maxFall: 520, rallyTime: 2.5, extraJumps: 1 };
export const CORE = { ...CORE_DEFAULTS };

export class Player {
  constructor(scene, x, y) {
    this.scene = scene;
    this.run = scene.run;
    // kích thước nhân vật chỉnh được (hero.scale): hình to theo, thân va chạm to tối đa 1.5 lần
    const sc = (this.sc = heroScale());
    const bs = bodyScale(sc);
    this.body = scene.physics.add.image(x, y - 9 * bs, 'px').setVisible(false);
    this.body.body.setSize(Math.round(10 * bs), Math.round(18 * bs));
    this.body.body.setMaxVelocityY(CORE.maxFall);
    // nhân vật chính: hiệp sĩ có sẵn (11 động tác) hoặc hình bất kỳ (thư viện / tự vẽ / AI) - "chế độ hình tuỳ chọn"
    const heroDef = project().hero;
    let custom = heroDef.asset ? userSprite(scene, heroDef.asset, x, y, 24, { min: 16, max: 44 }) : null;
    // nhân vật kiểu ô Kenney (game nhìn từ trên) mang sang bản đồ ngang: dùng như hình tuỳ chọn 1 khung
    if (!custom && Number.isInteger(heroDef.sprite) && scene.textures.exists(`tdtiles-${scene.run.biome}`)) custom = scene.add.sprite(x, y, `tdtiles-${scene.run.biome}`, heroDef.sprite).setScale(1.4);
    this.custom = Boolean(custom);
    this.sprite = (custom ?? scene.add.sprite(x, y, 'k-idle')).setOrigin(0.5, 1).setDepth(30);
    this.sprite.setScale(this.sprite.scaleX * sc, this.sprite.scaleY * sc);
    this.baseSX = this.sprite.scaleX;
    this.baseSY = this.sprite.scaleY;
    this.fx = newFx(); // biến đổi tạm của động tác kỹ năng (tg.pose)
    if (this.custom) {
      this.loopKey = this.sprite.anims.currentAnim?.key ?? null;
      this.pose = 'k-idle';
      this.weaponSprite = scene.add.image(x, y, 'icon-sword').setOrigin(0.15, 0.85).setDepth(31);
    } else this.sprite.play('k-idle');
    this.facing = 1;
    this.state = 'normal';
    this.coyote = 0;
    this.buffer = 0;
    this.jumps = 0;
    this.iframes = 0;
    this.rollCd = 0;
    this.stateTime = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.queued = false;
    this.skillCd = 0;
    this.rally = 0;
    this.rallyTimer = 0;
    this.dropUntil = 0;
    this.wasGrounded = true;
    this.sprite.on('animationcomplete', (anim) => this.onAnimComplete(anim.key));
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
  get grounded() {
    return this.body.body.blocked.down || this.body.body.touching.down;
  }
  get rolling() {
    return this.state === 'roll';
  }
  get dropping() {
    return this.scene.time.now < this.dropUntil;
  }
  get speed() {
    return project().hero.speed * (this.run.boons.swift ? 1.12 : 1) * (this.scene.heroSpeedMul?.() ?? 1);
  }
  rect() {
    const b = this.body.body;
    return new Phaser.Geom.Rectangle(b.x, b.y, b.width, b.height);
  }

  play(key, ignoreIfPlaying = true) {
    if (this.custom) {
      this.pose = key; // hình tuỳ chọn: tư thế được thể hiện trong syncSprite
      return;
    }
    if (this.sprite.anims.currentAnim?.key !== key || !ignoreIfPlaying) this.sprite.play(key, ignoreIfPlaying);
  }

  /** Động tác kỹ năng của hiệp sĩ: phát một hoạt ảnh có sẵn (chém, tụ phép, giơ khiên) rồi về tư thế thường. Trả về false nếu hình không phải hiệp sĩ. */
  playPose(key) {
    if (this.custom || !this.scene.anims.exists(key) || this.state === 'attack' || this.state === 'roll' || this.state === 'dead') return false;
    const a = this.scene.anims.get(key);
    this.sprite.play(key);
    this.sprite.anims.timeScale = 1;
    this.poseUntil = this.scene.time.now + Math.min(700, (a.frames.length / a.frameRate) * 1000);
    return true;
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
    if (this.rallyTimer > 0) {
      this.rallyTimer -= dt;
      if (this.rallyTimer <= 0) this.rally = 0;
    }

    const grounded = this.grounded;
    if (grounded) {
      this.coyote = CORE.coyote;
      this.jumps = 0;
      if (!this.wasGrounded && body.velocity.y >= 0) this.scene.fx.burst('dust', this.x, this.feet, 4);
    } else this.coyote = Math.max(0, this.coyote - dt);
    this.wasGrounded = grounded;
    if (input.pressed('jump')) this.buffer = CORE.jumpBuffer;
    else this.buffer = Math.max(0, this.buffer - dt);

    if (this.state === 'dead') {
      body.setVelocityX(body.velocity.x * 0.9);
      return this.syncSprite();
    }

    const dir = Number(input.down('right')) - Number(input.down('left'));

    // ---- lăn né: huỷ được đòn chém sau khi đòn đã ra
    const canRoll = this.state === 'normal' || this.state === 'heal' || (this.state === 'attack' && this.hitDone) || (this.state === 'hurt' && this.stateTime > 0.15);
    if (input.pressed('roll') && this.rollCd === 0 && canRoll) {
      if (dir) this.facing = dir;
      this.state = 'roll';
      this.scene.scripts?.emit('roll');
      this.stateTime = 0;
      this.iframes = Math.max(this.iframes, CORE.rollInvincible);
      this.play('k-roll', false);
      sfx('roll');
      this.scene.fx.burst('dust', this.x, this.feet, 6);
    }

    if (this.state === 'roll') {
      body.setVelocityX(this.facing * hero.rollSpeed * (this.run.boons.swift ? 1.15 : 1));
      if (this.stateTime >= CORE.rollTime) {
        this.state = 'normal';
        this.rollCd = CORE.rollCooldown;
      }
    } else if (this.state === 'hurt') {
      if (this.stateTime > 0.28) this.state = 'normal';
    } else if (this.state === 'heal') {
      body.setVelocityX(0);
      if (this.stateTime >= 0.55) this.finishHeal();
    } else if (this.state === 'attack') {
      this.updateAttack(dt, dir);
    } else {
      // ---- di chuyển bình thường
      const target = dir * this.speed;
      const accel = grounded ? CORE.accelGround : CORE.accelAir;
      const vx = body.velocity.x;
      body.setVelocityX(Math.abs(target - vx) <= accel * dt ? target : vx + Math.sign(target - vx) * accel * dt);
      if (dir) this.facing = dir;

      // giữ ↓ (S) khi đứng trên bục gỗ: nhảy xuống (không cần bấm thêm Space)
      if (grounded && input.down('down') && !this.climbing && this.scene.standingOnOneWay(this)) {
        this.downHeld = (this.downHeld ?? 0) + dt;
        if (this.downHeld >= 0.15) {
          this.dropUntil = this.scene.time.now + 250;
          this.downHeld = 0;
        }
      } else this.downHeld = 0;
      if (this.buffer > 0) {
        if (input.down('down') && grounded && this.scene.standingOnOneWay(this)) {
          this.dropUntil = this.scene.time.now + 250;
          this.buffer = 0;
        } else if (this.coyote > 0) {
          this.jump(hero.jump);
        } else if (hero.doubleJump && this.jumps < 1 + Math.max(0, CORE.extraJumps | 0)) {
          this.jumps = Math.max(2, this.jumps + 1); // CORE.extraJumps: số lần nhảy thêm trên không
          this.jump(hero.jump * 0.88);
          this.scene.fx.burst('magic', this.x, this.feet, 6);
        }
      }
      // thả nút nhảy sớm = nhảy thấp
      if (!input.down('jump') && body.velocity.y < -120) body.setVelocityY(body.velocity.y * 0.82);

      if (input.pressed('attack')) this.startAttack();
      else if (input.pressed('skill')) this.useSkill();
      else if (input.pressed('heal')) this.startHeal();

      // chỉ chọn hoạt ảnh di chuyển nếu vẫn ở trạng thái thường (không vừa bắt đầu chém / uống máu)
      if (this.state === 'normal' && !(this.poseUntil > this.scene.time.now)) {
        if (grounded) this.play(Math.abs(body.velocity.x) > 10 ? 'k-run' : 'k-idle');
        else this.play(body.velocity.y < 0 ? 'k-jump' : 'k-fall');
      }
    }
    // kỹ năng dùng được cả khi đang chém (sau khi đòn đã ra)
    if (this.state === 'attack' && this.hitDone && input.pressed('skill')) this.useSkill();
    this.syncSprite();
  }

  jump(velocity) {
    this.body.body.setVelocityY(-velocity);
    this.coyote = 0;
    this.buffer = 0;
    if (this.jumps === 0) this.jumps = 1;
    sfx('jump');
    this.scene.scripts?.emit('jump');
  }

  syncSprite() {
    const f = this.fx;
    this.sprite.setPosition(Math.round(this.x + f.dx), Math.round(this.feet + f.dy));
    this.sprite.setScale(this.baseSX * f.sx, this.baseSY * f.sy);
    // tàng hình (kỹ năng): mờ suốt thời gian ẩn; bất tử sau trúng đòn: nhấp nháy (đang gục: để hiệu ứng mờ dần tự chạy)
    if (this.state !== 'dead') this.sprite.setAlpha((this.scene.hiddenUntil > this.scene.time.now ? 0.3 : this.iframes > 0 && this.state !== 'roll' && Math.floor(this.scene.time.now / 70) % 2 ? 0.35 : 1) * f.alpha);
    if (!this.custom) return this.sprite.setFlipX(this.facing < 0).setAngle(f.angle);
    // hình tuỳ chọn: chạy = hoạt ảnh, đứng = thở chậm, trên không = đứng yên, lăn = lộn vòng
    faceTo(this.sprite, this.facing);
    const anims = this.sprite.anims;
    const airborne = this.pose === 'k-jump' || this.pose === 'k-fall';
    if (this.loopKey) {
      if (airborne || this.state === 'dead') anims.isPlaying && anims.pause();
      else {
        if (!anims.isPlaying) anims.isPaused ? anims.resume() : this.sprite.play(this.loopKey);
        anims.timeScale = this.pose === 'k-idle' || this.state === 'heal' ? 0.35 : 1;
      }
    }
    this.sprite.setAngle((this.state === 'roll' ? this.stateTime * 1500 * this.facing : 0) + f.angle);
    // vũ khí trên tay, vung theo đòn chém
    const w = this.weapon();
    const hgt = this.sprite.displayHeight;
    this.weaponSprite.setTexture(`icon-${w?.icon ?? 'sword'}`).setVisible(this.state !== 'roll' && this.state !== 'dead');
    let angle = 25;
    if (this.state === 'attack') angle = -110 + 160 * Math.min(1, this.stateTime / (this.attackDur * 0.6));
    this.weaponSprite.setPosition(Math.round(this.x + this.facing * 4), Math.round(this.feet - hgt * 0.42)).setFlipX(this.facing < 0).setAngle(this.facing < 0 ? -angle : angle);
  }

  // ---------------------------------------------------------------- chém
  weapon() {
    return project().weapons[this.run.weapon];
  }

  startAttack() {
    const weapon = this.weapon();
    if (!weapon) return;
    const step = weapon.combo[this.combo % weapon.combo.length];
    this.state = 'attack';
    this.stateTime = 0;
    this.step = step;
    this.scene.scripts?.emit('attack', this.combo % weapon.combo.length);
    this.hitDone = false;
    this.queued = false;
    if (this.custom) this.attackDur = 0.34 / Math.max(0.3, step.speed); // hình tuỳ chọn: đòn chém tính theo thời gian
    else {
      this.sprite.play(step.anim);
      this.sprite.anims.timeScale = step.speed;
    }
    sfx(step.damage >= 25 ? 'heavy' : 'swing');
  }

  updateAttack(dt, dir) {
    const body = this.body.body;
    const frame = (this.sprite.anims.currentFrame?.index ?? 1) - 1;
    const hitNow = this.custom ? this.stateTime >= this.attackDur * 0.45 : frame >= this.step.hitFrame;
    if (this.custom && this.hitDone && this.stateTime >= this.attackDur) return this.onAnimComplete('k-attack-custom');
    if (!this.hitDone && hitNow) {
      this.hitDone = true;
      if (this.custom) this.slash();
      this.scene.playerHit(this, this.step);
      body.setVelocityX(this.facing * 60);
    } else if (!this.hitDone) {
      if (dir) this.facing = dir; // đổi hướng trước khi đòn ra
      body.setVelocityX(body.velocity.x * 0.8);
    } else body.setVelocityX(body.velocity.x * 0.85);
    if (input.pressed('attack')) this.queued = true;
    if (input.pressed('jump') && this.hitDone && this.coyote > 0) {
      this.state = 'normal';
      this.sprite.anims.timeScale = 1;
      this.jump(project().hero.jump);
    }
  }

  /** Vệt chém (hình tuỳ chọn không có khung chém riêng). */
  slash() {
    const r = Math.max(14, this.step.range * 0.75);
    const cx = this.x + this.facing * 4;
    const cy = this.feet - this.sprite.displayHeight * 0.45;
    const g = this.scene.add.graphics().setDepth(32);
    g.lineStyle(3, 0xffffff, 0.95);
    g.beginPath();
    if (this.facing > 0) g.arc(cx, cy, r, -1.3, 0.9);
    else g.arc(cx, cy, r, Math.PI - 0.9, Math.PI + 1.3);
    g.strokePath();
    g.lineStyle(1, 0xffe08a, 0.8);
    g.beginPath();
    if (this.facing > 0) g.arc(cx, cy, r - 4, -1.1, 0.7);
    else g.arc(cx, cy, r - 4, Math.PI - 0.7, Math.PI + 1.1);
    g.strokePath();
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 160, onComplete: () => g.destroy() });
  }

  onAnimComplete(key) {
    if (this.state === 'attack' && key.startsWith('k-attack')) {
      this.sprite.anims.timeScale = 1;
      this.combo++;
      this.comboTimer = 0.4;
      if (this.queued) this.startAttack();
      else {
        this.state = 'normal';
        if (this.combo >= this.weapon().combo.length) this.combo = 0;
      }
    } else if (this.state === 'roll' && key === 'k-roll') {
      // hoạt ảnh xong trước thời gian lăn: giữ khung cuối
    }
  }

  // ---------------------------------------------------------------- kỹ năng & bình máu
  useSkill() {
    const skill = project().skills[this.run.skill];
    if (!skill || this.skillCd > 0) return;
    const cdMul = this.run.boons.tactics ? 0.85 : 1;
    this.skillCd = skill.cooldown * cdMul;
    this.scene.useSkill(this, skill);
  }

  startHeal() {
    if (this.run.flasks <= 0 || this.run.hp >= this.run.maxHp || !this.grounded) {
      if (this.run.flasks <= 0) this.scene.toast('Hết bình máu');
      return;
    }
    this.state = 'heal';
    this.stateTime = 0;
    this.play('k-channel', false);
  }

  finishHeal() {
    this.state = 'normal';
    this.run.flasks--;
    this.run.flasksUsed = (this.run.flasksUsed ?? 0) + 1;
    const amount = Math.round(this.run.maxHp * 0.45);
    this.run.hp = Math.min(this.run.maxHp, this.run.hp + amount);
    this.rally = 0;
    this.scene.fx.number(this.x, this.y - 14, amount, 'green');
    this.scene.fx.burst('magic', this.x, this.y, 16);
    sfx('heal');
  }

  /** Gọi khi gây sát thương: hồi lại một phần máu vừa mất. */
  onDealDamage(amount) {
    if (this.rally <= 0) return;
    const heal = Math.min(this.rally, Math.max(1, Math.round(amount * 0.4)));
    this.rally -= heal;
    this.run.hp = Math.min(this.run.maxHp, this.run.hp + heal);
  }

  hurt(amount, fromX, { trap = false } = {}) {
    if (this.state === 'dead' || this.iframes > 0) return false;
    if (this.state === 'roll' && !trap) return false;
    const dmg = Math.round(this.scene.scripts?.hurtAmount(Math.round(amount)) ?? amount); // mã: hàm hurt có thể đổi sát thương
    if (dmg <= 0) return false;
    this.run.hp -= dmg;
    this.rally = Math.min(this.rally + Math.round(dmg * 0.75), this.run.maxHp);
    this.rallyTimer = CORE.rallyTime;
    this.iframes = CORE.hurtInvincible;
    const dir = Math.sign(this.x - fromX) || -this.facing;
    this.body.body.setVelocity(dir * 170, -170);
    this.scene.fx.number(this.x, this.y - 14, dmg, 'red');
    this.scene.fx.burst('blood', this.x, this.y, 10);
    this.scene.fx.shake(0.012, 180);
    this.scene.fx.hitstop(70);
    this.sprite.setTintFill(0xffffff);
    this.scene.time.delayedCall(80, () => this.sprite.clearTint());
    sfx('hurt');
    if (this.run.hp <= 0) {
      this.run.hp = 0;
      this.die();
      return true;
    }
    this.state = 'hurt';
    this.stateTime = 0;
    this.sprite.anims.timeScale = 1;
    this.play('k-hurt', false);
    return true;
  }

  die() {
    this.state = 'dead';
    this.sprite.anims.timeScale = 1;
    this.play('k-hurt', false);
    this.scene.tweens.add({ targets: this.sprite, alpha: 0.2, duration: 900, delay: 300 });
    this.scene.time.delayedCall(1200, () => this.scene.onPlayerDead());
  }

  destroy() {
    this.body.destroy();
    this.sprite.destroy();
    this.weaponSprite?.destroy();
  }
}
