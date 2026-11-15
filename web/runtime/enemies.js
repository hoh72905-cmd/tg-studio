// Kẻ địch theo 5 kiểu hành vi (archetype). Mọi đòn đánh đều có báo trước (dấu "!" + chớp đỏ) để người chơi né được.
import { sfx } from './audio.js';
import { project } from './project.js';
import { faceTo, userSprite } from './custom.js';
import { rules } from './rules.js';
import { bodyScale, enemyScale, newFx } from './actor.js';

const SIZE = {
  shambler: [12, 20],
  archer: [10, 20],
  bat: [12, 10],
  brute: [18, 26],
  warden: [30, 40],
};
const rand = (a, b) => a + Math.random() * (b - a);
const PF_ARCH = { 'td-chaser': 'shambler', 'td-shooter': 'archer', 'td-tank': 'brute', 'td-boss': 'warden' };

export class Enemy {
  constructor(scene, id, x, y, scale = 1) {
    const def = project().enemies[id];
    this.scene = scene;
    this.id = id;
    this.def = def;
    // kẻ địch của bản đồ đi tự do dùng ở vùng màn hình ngang: đổi sang kiểu hành vi tương ứng
    this.arch = SIZE[def.archetype] ? def.archetype : PF_ARCH[def.archetype] ?? 'shambler';
    this.boss = this.arch === 'warden';
    // kích thước chỉnh được (ô "Kích thước" của kẻ địch): hình to theo, thân va chạm to tối đa 1.5 lần
    const sc = (this.sc = enemyScale(def));
    const bs = bodyScale(sc);
    const [w, h] = SIZE[this.arch].map((v) => Math.round(v * bs));
    const R = rules(); // luật chơi: hệ số máu / sát thương / tốc độ kẻ địch
    this.maxHp = Math.max(1, Math.round(def.hp * scale * (R.enemyHp || 1)));
    this.hp = this.maxHp;
    this.damage = Math.round(def.damage * (1 + (scale - 1) * 0.6) * (R.enemyDamage ?? 1));
    this.speed = def.speed * (R.enemySpeed || 1);
    this.body = scene.physics.add.image(x, y - h / 2, 'px').setVisible(false);
    this.body.body.setSize(w, h);
    this.body.body.setMaxVelocityY(600);
    if (this.arch === 'bat') this.body.body.setAllowGravity(false);
    const custom = userSprite(scene, def.asset, x, y, h * 1.25, { min: h * (this.boss ? 1.2 : 0.9), max: h * 2.3 });
    this.custom = Boolean(custom); // hình nhập vào: một hoạt ảnh lặp cho mọi trạng thái
    this.sprite = (custom ?? scene.add.sprite(x, y, this.arch, 0)).setOrigin(0.5, 1).setDepth(this.boss ? 26 : 25);
    this.sprite.setScale(this.sprite.scaleX * (custom ? sc / bs : sc), this.sprite.scaleY * (custom ? sc / bs : sc)); // hình nhập vào đã tính theo chiều cao thân
    this.baseSX = this.sprite.scaleX;
    this.baseSY = this.sprite.scaleY;
    this.fx = newFx(); // biến đổi tạm của động tác kỹ năng (tg.pose)
    this.baseTint = def.tint && def.tint.toLowerCase() !== '#ffffff' ? parseInt(def.tint.slice(1), 16) : null;
    this.restoreTint();
    this.facing = Math.random() < 0.5 ? -1 : 1;
    this.state = 'idle';
    this.timer = rand(0.2, 1.2);
    this.cooldown = rand(0.3, 1.2);
    this.home = { x, y: y - h / 2 };
    this.dead = false;
    this.stun = 0;
    this.active = !this.boss;
    this.cycle = 0;
    this.hitThisAttack = false;
    if (this.custom) {
      // giữ hoạt ảnh của hình nhập vào
    } else if (this.arch === 'bat') this.sprite.play('bat-fly');
    else if (!this.boss) this.sprite.play(`${this.arch}-idle`);
    else this.sprite.play('warden-idle');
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
  get grounded() {
    return Boolean(this.body?.body?.blocked.down);
  }
  rect() {
    const b = this.body?.body;
    if (!b) return new Phaser.Geom.Rectangle(this.x, this.y, 0, 0); // đã chết
    return new Phaser.Geom.Rectangle(b.x, b.y, b.width, b.height);
  }
  restoreTint() {
    if (this.baseTint !== null) this.sprite.setTint(this.baseTint);
    else this.sprite.clearTint();
  }
  setState(state, time = 0) {
    this.state = state;
    this.timer = time;
    this.hitThisAttack = false;
  }
  anim(key) {
    if (this.custom) return;
    if (this.sprite.anims.currentAnim?.key !== key || !this.sprite.anims.isPlaying) this.sprite.play(key, true);
  }
  frame(i) {
    if (this.custom) return;
    this.sprite.anims.stop();
    this.sprite.setFrame(i);
  }
  canSee(player, range = this.def.aggro) {
    const dx = player.x - this.x;
    const dy = player.y - this.y;
    if (dx * dx + dy * dy > range * range) return false;
    return this.scene.lineClear(this.x, this.y - 4, player.x, player.y - 4);
  }
  /** Còn đất phía trước chân không (để không đi rơi xuống vực). */
  groundAhead(dir) {
    return this.scene.solidAt(this.x + dir * ((this.body?.body?.width ?? 12) / 2 + 3), this.feet + 4);
  }
  wallAhead(dir) {
    return this.scene.solidAt(this.x + dir * ((this.body?.body?.width ?? 12) / 2 + 3), this.feet - 6);
  }
  telegraph(offset = 28) {
    this.scene.fx.warn({ x: this.x, y: this.feet }, offset);
    sfx('warn');
  }
  flashWarn() {
    const on = Math.floor(this.scene.time.now / 70) % 2 === 0;
    if (on) this.sprite.setTint(0xff5a5a);
    else this.restoreTint();
  }
  /** Vùng đánh phía trước: chạm người chơi thì gây sát thương (mỗi đòn một lần). */
  strike(reach, height, dmg = this.damage) {
    if (this.hitThisAttack) return;
    reach *= this.sc;
    height *= this.sc;
    const left = this.facing > 0 ? this.x : this.x - reach;
    const zone = new Phaser.Geom.Rectangle(left, this.feet - height, reach, height);
    const player = this.scene.player;
    if (player && Phaser.Geom.Rectangle.Overlaps(zone, player.rect())) {
      if (player.hurt(dmg, this.x)) this.hitThisAttack = true;
    }
  }
  touch(dmg = this.damage) {
    if (this.hitThisAttack) return;
    const player = this.scene.player;
    if (player && Phaser.Geom.Rectangle.Overlaps(this.rect(), player.rect())) {
      if (player.hurt(dmg, this.x)) this.hitThisAttack = true;
    }
  }

  update(dt, player) {
    if (this.dead) return;
    let wobble = 0;
    if (this.stun > 0) {
      this.stun -= dt;
      this.body.body.setVelocityX(this.body.body.velocity.x * 0.85);
      wobble = Math.sin(this.scene.time.now / 40) * 3;
      if (this.stun <= 0) {
        wobble = 0;
        this.setState('recover', 0.3);
      }
    } else if (player && player.state !== 'dead' && this.active) {
      AI[this.arch](this, dt, player);
    }
    const f = this.fx;
    const k = this.fxScale ?? 1;
    this.sprite.setPosition(Math.round(this.x + f.dx), Math.round(this.feet + (this.arch === 'bat' ? 2 : 0) + f.dy)).setAngle(wobble + f.angle).setScale(this.baseSX * k * f.sx, this.baseSY * k * f.sy);
    if (f.alpha !== 1 || this.sprite.alpha !== 1) this.sprite.setAlpha(f.alpha);
    faceTo(this.sprite, this.facing);
  }

  /** Nhận sát thương. Trả về sát thương thực sự (khiên có thể chặn bớt). */
  takeHit(amount, { fromX, knock = 100, stun = 0, crit = false } = {}) {
    if (this.dead) return 0;
    amount = this.scene.scripts?.enemyHit(this, amount) ?? amount; // mã của kẻ địch: hàm hit đổi sát thương
    let dmg = amount;
    const fromFront = Math.sign(fromX - this.x) === this.facing;
    if (this.arch === 'brute' && fromFront && ['idle', 'walk', 'recover', 'chase'].includes(this.state) && this.stun <= 0) {
      dmg = Math.round(amount * 0.2);
      sfx('clank');
      this.scene.fx.burst('sparks', this.x + this.facing * 10, this.y - 4, 8);
      knock *= 0.3;
    }
    this.hp -= dmg;
    const dir = Math.sign(this.x - fromX) || 1;
    const weight = this.boss ? 0.08 : this.arch === 'brute' ? 0.4 : 1;
    this.body.body.setVelocityX(dir * knock * weight);
    if (this.arch !== 'bat' && !this.boss && knock > 150) this.body.body.setVelocityY(-120);
    if (stun > 0 && !this.boss) {
      this.stun = Math.max(this.stun, stun);
    }
    // bị đánh từ sau thì quay lại
    if (!this.boss && !['windup', 'strike', 'charge', 'swoop'].includes(this.state)) this.facing = -dir;
    this.active = true;
    this.sprite.setTintFill(0xffffff);
    this.scene.time.delayedCall(70, () => !this.dead && this.restoreTint());
    if (this.hp <= 0) this.die();
    return dmg;
  }

  die() {
    this.dead = true;
    this.lastX = this.x; // nhớ vị trí trước khi huỷ thân vật lý
    this.lastY = this.y;
    this.lastFeet = this.feet;
    this.body.destroy();
    this.laser?.destroy(); // xoá đường ngắm đỏ của cung thủ
    this.laser = null;
    this.scene.fx.burst('blood', this.x, this.y, this.boss ? 40 : 14);
    this.scene.fx.burst('embers', this.x, this.y, this.boss ? 60 : 10);
    sfx(this.boss ? 'roar' : 'die');
    this.scene.tweens.add({ targets: this.sprite, alpha: 0, scaleY: 0.3, duration: 260, onComplete: () => this.sprite.destroy() });
    this.scene.onEnemyKilled(this);
  }

  destroy() {
    if (!this.dead) this.body.destroy();
    this.sprite.destroy();
    this.laser?.destroy();
  }
}

// ---------------------------------------------------------------- hành vi
function patrol(e, dt, walkAnim) {
  const body = e.body.body;
  e.timer -= dt;
  if (e.state !== 'walk' && e.timer <= 0) {
    e.setState('walk', rand(1, 2.5));
    if (Math.abs(e.x - e.home.x) > 40) e.facing = Math.sign(e.home.x - e.x);
    else e.facing = Math.random() < 0.5 ? -1 : 1;
  }
  if (e.state === 'walk') {
    if (!e.groundAhead(e.facing) || e.wallAhead(e.facing)) e.facing *= -1;
    body.setVelocityX(e.facing * e.speed * 0.5);
    e.anim(walkAnim);
    if (e.timer <= 0) e.setState('idle', rand(0.6, 1.6));
  } else {
    body.setVelocityX(0);
    e.anim(walkAnim.replace('walk', 'idle'));
  }
}

const AI = {
  shambler(e, dt, p) {
    const body = e.body.body;
    const dx = p.x - e.x;
    const sameLevel = Math.abs(p.feet - e.feet) < 40;
    switch (e.state) {
      case 'windup':
        body.setVelocityX(0);
        e.frame(6);
        e.flashWarn();
        if ((e.timer -= dt) <= 0) {
          e.restoreTint();
          e.setState('strike', 0.2);
          body.setVelocityX(e.facing * 140);
          sfx('swing');
        }
        return;
      case 'strike':
        e.frame(7);
        e.strike(26, 18);
        if ((e.timer -= dt) <= 0) e.setState('recover', 0.6);
        return;
      case 'recover':
        body.setVelocityX(body.velocity.x * 0.8);
        e.frame(0);
        if ((e.timer -= dt) <= 0) e.setState('idle', 0.2);
        return;
      default:
        break;
    }
    if (sameLevel && e.canSee(p)) {
      e.facing = Math.sign(dx) || e.facing;
      if (Math.abs(dx) < 24) {
        e.setState('windup', 0.5);
        e.telegraph();
        return;
      }
      e.state = 'chase';
      if (e.groundAhead(e.facing) && !e.wallAhead(e.facing)) body.setVelocityX(e.facing * e.speed);
      else body.setVelocityX(0);
      e.anim('shambler-walk');
    } else {
      if (e.state === 'chase') e.setState('idle', 0.5);
      patrol(e, dt, 'shambler-walk');
    }
  },

  archer(e, dt, p) {
    const body = e.body.body;
    const dx = p.x - e.x;
    e.cooldown -= dt;
    if (e.state === 'aim') {
      body.setVelocityX(0);
      e.facing = Math.sign(dx) || e.facing;
      e.frame(6);
      if (e.timer > 0.2) e.target = { x: p.x, y: p.y - 2 };
      const sx = e.x + e.facing * 6;
      const sy = e.y - 3;
      e.laser ??= e.scene.add.graphics().setDepth(24);
      e.laser.clear();
      e.laser.lineStyle(1, 0xff4a4a, e.timer > 0.2 ? 0.35 : 0.9);
      e.laser.lineBetween(sx, sy, e.target.x, e.target.y);
      if ((e.timer -= dt) <= 0) {
        e.laser.clear();
        const angle = Math.atan2(e.target.y - sy, e.target.x - sx);
        e.scene.spawnProjectile({ key: 'arrow', x: sx, y: sy, angle, speed: 240, owner: 'enemy', damage: e.damage });
        sfx('arrow');
        e.setState('release', 0.35);
        e.cooldown = rand(1.4, 2);
      }
      return;
    }
    if (e.state === 'release') {
      e.frame(7);
      if ((e.timer -= dt) <= 0) e.setState('idle', 0.3);
      return;
    }
    if (e.canSee(p)) {
      e.facing = Math.sign(dx) || e.facing;
      if (Math.abs(dx) < 70 && e.groundAhead(-e.facing) && !e.wallAhead(-e.facing)) {
        body.setVelocityX(-e.facing * e.speed);
        e.anim('archer-walk');
        faceTo(e.sprite, e.facing);
      } else if (e.cooldown <= 0) {
        e.setState('aim', 0.75);
        e.telegraph(30);
      } else {
        body.setVelocityX(0);
        e.anim('archer-idle');
      }
    } else patrol(e, dt, 'archer-walk');
  },

  bat(e, dt, p) {
    const body = e.body.body;
    e.cooldown -= dt;
    const t = e.scene.time.now / 1000;
    switch (e.state) {
      case 'windup':
        body.setVelocity(Math.sin(t * 60) * 30, 0);
        e.flashWarn();
        if ((e.timer -= dt) <= 0) {
          e.restoreTint();
          const angle = Math.atan2(p.y - e.y, p.x - e.x);
          body.setVelocity(Math.cos(angle) * 220, Math.sin(angle) * 220);
          e.setState('swoop', 0.55);
          sfx('swing');
        }
        return;
      case 'swoop':
        e.touch();
        if ((e.timer -= dt) <= 0 || body.blocked.down || body.blocked.left || body.blocked.right) {
          e.setState('recover', 0.7);
          e.cooldown = rand(1, 1.8);
        }
        return;
      case 'recover':
        body.setVelocity(body.velocity.x * 0.9, -50);
        if ((e.timer -= dt) <= 0) e.setState('idle', 0);
        return;
      default:
        break;
    }
    if (e.canSee(p)) {
      const tx = p.x - Math.sign(p.x - e.x || 1) * 36;
      const ty = p.y - 46;
      const dx = tx - e.x;
      const dy = ty - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      body.setVelocity((dx / dist) * e.speed, (dy / dist) * e.speed + Math.sin(t * 6) * 20);
      e.facing = Math.sign(p.x - e.x) || e.facing;
      if (dist < 24 && e.cooldown <= 0) {
        e.setState('windup', 0.4);
        e.telegraph(18);
      }
    } else {
      body.setVelocity((e.home.x - e.x) * 0.8 + Math.sin(t * 1.5) * 20, (e.home.y - e.y) * 0.8 + Math.sin(t * 3) * 14);
    }
  },

  brute(e, dt, p) {
    const body = e.body.body;
    const dx = p.x - e.x;
    e.cooldown -= dt;
    switch (e.state) {
      case 'windup':
        body.setVelocityX(0);
        e.frame(6);
        e.flashWarn();
        if ((e.timer -= dt) <= 0) {
          e.restoreTint();
          e.setState('charge', 0.75);
          sfx('heavy');
        }
        return;
      case 'charge':
        e.frame(7);
        body.setVelocityX(e.facing * 215);
        e.touch(e.damage);
        if (Math.random() < 0.5) e.scene.fx.burst('dust', e.x - e.facing * 8, e.feet, 1);
        if (body.blocked.left || body.blocked.right) {
          // húc vào tường: choáng, lộ sơ hở
          e.scene.fx.shake(0.008, 140);
          e.scene.fx.burst('sparks', e.x + e.facing * 12, e.y, 10);
          sfx('clank');
          e.setState('recover', 0);
          e.stun = 1.2;
          return;
        }
        if ((e.timer -= dt) <= 0 || !e.groundAhead(e.facing)) {
          body.setVelocityX(0);
          e.setState('recover', 0.7);
          e.cooldown = rand(1.5, 2.5);
        }
        return;
      case 'recover':
        body.setVelocityX(body.velocity.x * 0.8);
        e.frame(0);
        if ((e.timer -= dt) <= 0) e.setState('idle', 0.2);
        return;
      default:
        break;
    }
    const sameLevel = Math.abs(p.feet - e.feet) < 36;
    if (sameLevel && e.canSee(p)) {
      e.facing = Math.sign(dx) || e.facing;
      if (Math.abs(dx) < 150 && e.cooldown <= 0) {
        e.setState('windup', 0.65);
        e.telegraph(36);
        return;
      }
      e.state = 'chase';
      if (Math.abs(dx) > 30 && e.groundAhead(e.facing)) {
        body.setVelocityX(e.facing * e.speed);
        e.anim('brute-walk');
      } else {
        body.setVelocityX(0);
        e.anim('brute-idle');
      }
    } else {
      if (e.state === 'chase') e.setState('idle', 0.5);
      patrol(e, dt, 'brute-walk');
    }
  },

  warden(e, dt, p) {
    const body = e.body.body;
    const phase2 = e.hp < e.maxHp * 0.5;
    const quick = phase2 ? 0.75 : 1;
    const dx = p.x - e.x;
    e.timer -= dt;
    switch (e.state) {
      case 'idle':
        e.facing = Math.sign(dx) || e.facing;
        body.setVelocityX(Math.abs(dx) > 50 ? e.facing * e.speed : 0);
        e.anim('warden-idle');
        if (e.timer <= 0) {
          e.cycle++;
          if (phase2 && e.cycle % 3 === 0) e.scene.summonMinions(e, 2);
          const pick = Math.random();
          const next = Math.abs(dx) > 140 ? (pick < 0.55 ? 'dash' : 'spread') : pick < 0.45 ? 'slam' : pick < 0.75 ? 'spread' : 'dash';
          e.next = next;
          e.setState('windup', (next === 'slam' ? 0.5 : 0.6) * quick);
          e.telegraph(48);
        }
        return;
      case 'windup':
        body.setVelocityX(0);
        e.frame(2);
        e.flashWarn();
        if (e.timer <= 0) {
          e.restoreTint();
          if (e.next === 'slam') {
            body.setVelocity(Phaser.Math.Clamp(dx * 1.3, -270, 270), -470);
            e.setState('slam', 1.6);
            e.airborne = false;
          } else if (e.next === 'dash') {
            e.facing = Math.sign(dx) || e.facing;
            e.setState('dash', 0.75);
            sfx('heavy');
          } else {
            e.facing = Math.sign(dx) || e.facing;
            const count = phase2 ? 7 : 5;
            const base = Math.atan2(p.y - (e.y - 8), p.x - e.x);
            for (let i = 0; i < count; i++) {
              const angle = base + (i - (count - 1) / 2) * 0.22;
              e.scene.spawnProjectile({ key: 'fireball', anim: 'fireball-spin', x: e.x + e.facing * 14, y: e.y - 8, angle, speed: 165, owner: 'enemy', damage: Math.round(e.damage * 0.7) });
            }
            sfx('shoot');
            e.setState('recover', 0.9 * quick);
          }
        }
        return;
      case 'slam':
        e.frame(4);
        if (!body.blocked.down) e.airborne = true;
        if (e.airborne && body.blocked.down) {
          body.setVelocityX(0);
          e.frame(3);
          e.scene.fx.shake(0.02, 260);
          e.scene.fx.burst('dust', e.x, e.feet, 24);
          sfx('explode');
          // vùng dậm + sóng lửa hai bên
          const zone = new Phaser.Geom.Rectangle(e.x - 40, e.feet - 26, 80, 26);
          if (Phaser.Geom.Rectangle.Overlaps(zone, p.rect())) p.hurt(e.damage * 1.2, e.x);
          for (const dir of [-1, 1]) e.scene.spawnProjectile({ key: 'fireball', anim: 'fireball-spin', x: e.x + dir * 18, y: e.feet - 6, angle: dir > 0 ? 0 : Math.PI, speed: 190, owner: 'enemy', damage: Math.round(e.damage * 0.6), life: 1.6 });
          e.setState('recover', 0.8 * quick);
        } else if (e.timer <= 0) e.setState('recover', 0.5);
        return;
      case 'dash':
        e.frame(4);
        body.setVelocityX(e.facing * 330);
        e.touch(e.damage);
        e.scene.fx.burst('embers', e.x - e.facing * 12, e.y, 2);
        if (e.timer <= 0 || body.blocked.left || body.blocked.right) {
          body.setVelocityX(0);
          if (body.blocked.left || body.blocked.right) e.scene.fx.shake(0.01, 160);
          e.setState('recover', 0.7 * quick);
        }
        return;
      case 'recover':
        body.setVelocityX(body.velocity.x * 0.85);
        e.frame(0);
        if (e.timer <= 0) e.setState('idle', rand(0.5, 1) * quick);
        return;
      default:
        e.setState('idle', 1);
    }
  },
};
