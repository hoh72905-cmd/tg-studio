// Cơ chế bản đồ khi chơi: công tắc + khối, chìa khoá + cổng, dịch chuyển, bệ nhún, bục di chuyển,
// gạch vỡ, thang, nước, dung nham, biển báo, tim hồi máu, trang trí hình động. Dùng cho cả hai thể loại.
import { sfx } from './audio.js';
import { userSprite } from './custom.js';
import { input } from './input.js';
import { project } from './project.js';

const T = 16;

/** Vẽ các hình của cơ chế bằng code (không cần file ảnh). */
function ensureTextures(scene) {
  if (scene.textures.exists('m-key')) return;
  const make = (key, w, h, draw) => {
    const g = scene.make.graphics({ x: 0, y: 0, add: false });
    draw(g);
    g.generateTexture(key, w, h);
    g.destroy();
  };
  make('m-block', 16, 16, (g) => {
    g.fillStyle(0x1f6e55).fillRect(0, 0, 16, 16);
    g.fillStyle(0x3fae86).fillRect(1, 1, 14, 14);
    g.fillStyle(0x7fe3bf).fillRect(1, 1, 14, 2);
    g.lineStyle(1, 0x174f3e).strokeRect(4.5, 4.5, 7, 7);
  });
  make('m-block-off', 16, 16, (g) => {
    g.lineStyle(1, 0x3fae86, 0.6).strokeRect(0.5, 0.5, 15, 15);
  });
  make('m-lever0', 16, 16, (g) => {
    g.fillStyle(0x4a3f63).fillRect(3, 11, 10, 5);
    g.lineStyle(2, 0xc8c0dc).lineBetween(8, 12, 3, 4);
    g.fillStyle(0xff5a5a).fillCircle(3, 4, 2.5);
  });
  make('m-lever1', 16, 16, (g) => {
    g.fillStyle(0x4a3f63).fillRect(3, 11, 10, 5);
    g.lineStyle(2, 0xc8c0dc).lineBetween(8, 12, 13, 4);
    g.fillStyle(0x5ad1a0).fillCircle(13, 4, 2.5);
  });
  make('m-key', 12, 8, (g) => {
    g.fillStyle(0xffd84a).fillCircle(3, 4, 3);
    g.fillRect(5, 3, 7, 2);
    g.fillRect(9, 5, 2, 2);
    g.fillStyle(0x7a5a10).fillCircle(3, 4, 1);
  });
  make('m-gate', 16, 16, (g) => {
    g.fillStyle(0x5a3a14).fillRect(0, 0, 16, 16);
    g.fillStyle(0xc9902c).fillRect(1, 1, 14, 14);
    g.fillStyle(0x8a5e1c).fillRect(5, 1, 2, 14).fillRect(10, 1, 2, 14);
    g.fillStyle(0x2a1a08).fillCircle(8, 9, 2).fillRect(7, 9, 2, 4);
  });
  make('m-tele', 16, 16, (g) => {
    g.fillStyle(0x6a3fb0, 0.5).fillEllipse(8, 8, 15, 15);
    g.lineStyle(2, 0xd4b0ff).strokeEllipse(8, 8, 12, 12);
    g.lineStyle(1, 0xffffff).strokeEllipse(8, 8, 6, 6);
  });
  make('m-spring', 16, 8, (g) => {
    g.fillStyle(0x4a3f63).fillRect(1, 5, 14, 3);
    g.lineStyle(1, 0xc8c0dc).lineBetween(3, 5, 6, 2).lineBetween(6, 2, 10, 5).lineBetween(10, 5, 13, 2);
    g.fillStyle(0xff7ad9).fillRect(0, 0, 16, 2);
  });
  make('m-plat', 32, 6, (g) => {
    g.fillStyle(0x6b4423).fillRect(0, 0, 32, 6);
    g.fillStyle(0xe0a060).fillRect(0, 0, 32, 2);
    g.fillStyle(0x3a2412).fillRect(7, 2, 1, 4).fillRect(15, 2, 1, 4).fillRect(23, 2, 1, 4);
  });
  make('m-crumble', 16, 16, (g) => {
    g.fillStyle(0x5a3a22).fillRect(0, 0, 16, 16);
    g.fillStyle(0x9b6b43).fillRect(1, 1, 14, 14);
    g.lineStyle(1, 0x4a2a12).lineBetween(3, 2, 7, 8).lineBetween(7, 8, 5, 14).lineBetween(7, 8, 13, 10);
  });
  make('m-ladder', 16, 16, (g) => {
    g.fillStyle(0x8a6a3a).fillRect(3, 0, 2, 16).fillRect(11, 0, 2, 16);
    g.fillStyle(0xc8a26a).fillRect(3, 3, 10, 2).fillRect(3, 11, 10, 2);
  });
  make('m-water', 16, 16, (g) => {
    g.fillStyle(0x3a8de0, 0.45).fillRect(0, 0, 16, 16);
    g.fillStyle(0xbfe3ff, 0.5).fillRect(0, 0, 16, 1);
  });
  make('m-lava', 16, 16, (g) => {
    g.fillStyle(0xb02a00).fillRect(0, 0, 16, 16);
    g.fillStyle(0xff6a1a).fillRect(0, 2, 16, 14);
    g.fillStyle(0xffd060).fillRect(2, 1, 4, 2).fillRect(10, 4, 3, 2).fillRect(5, 9, 3, 2);
  });
  // ---- cơ chế mới
  make('m-conv', 16, 16, (g) => {
    g.fillStyle(0x3a3f4a).fillRect(0, 0, 16, 16);
    g.fillStyle(0x8a9ab0).fillRect(0, 0, 16, 3);
    g.fillStyle(0xffd166);
    for (const x of [1, 9]) g.fillTriangle(x, 6, x + 5, 9, x, 12);
  });
  make('m-ice', 16, 16, (g) => {
    g.fillStyle(0x6ab0e0).fillRect(0, 0, 16, 16);
    g.fillStyle(0xbfe6ff).fillRect(0, 0, 16, 4);
    g.fillStyle(0xffffff, 0.7).fillRect(3, 6, 5, 1).fillRect(9, 10, 4, 1);
  });
  make('m-spk-up', 16, 16, (g) => {
    g.fillStyle(0x4a4058).fillRect(0, 13, 16, 3);
    g.fillStyle(0xe0e0f0);
    for (const x of [0, 4, 8, 12]) g.fillTriangle(x, 13, x + 2, 3, x + 4, 13);
  });
  make('m-spk-down', 16, 16, (g) => {
    g.fillStyle(0x4a4058).fillRect(0, 13, 16, 3);
    g.fillStyle(0x8a8aa0);
    for (const x of [0, 4, 8, 12]) g.fillTriangle(x, 13, x + 2, 11, x + 4, 13);
  });
  make('m-flag0', 16, 24, (g) => {
    g.fillStyle(0x8a8aa0).fillRect(3, 2, 2, 22);
    g.fillStyle(0x6a6a7a).fillTriangle(5, 3, 15, 7, 5, 11);
  });
  make('m-flag1', 16, 24, (g) => {
    g.fillStyle(0xd0d0e0).fillRect(3, 2, 2, 22);
    g.fillStyle(0x5aff7a).fillTriangle(5, 3, 15, 7, 5, 11);
    g.fillStyle(0xffffff).fillCircle(4, 2, 2);
  });
  make('m-cannon', 16, 16, (g) => {
    g.fillStyle(0x3a2a22).fillRect(0, 0, 16, 16);
    g.fillStyle(0xa06a50).fillRect(1, 1, 14, 14);
    g.fillStyle(0x2a1a14).fillCircle(8, 8, 5);
    g.fillStyle(0x000000).fillCircle(8, 8, 3);
  });
  make('m-wind', 16, 16, (g) => {
    g.lineStyle(1, 0xc8fff0, 0.7).lineBetween(3, 14, 3, 4).lineBetween(8, 15, 8, 2).lineBetween(13, 13, 13, 5);
    g.fillStyle(0xc8fff0, 0.7).fillTriangle(1, 5, 3, 2, 5, 5).fillTriangle(6, 3, 8, 0, 10, 3).fillTriangle(11, 6, 13, 3, 15, 6);
  });
  make('m-mystery', 16, 16, (g) => {
    g.fillStyle(0x8a5a10).fillRect(0, 0, 16, 16);
    g.fillStyle(0xffd166).fillRect(1, 1, 14, 14);
    g.fillStyle(0x8a5a10).fillRect(6, 3, 5, 2).fillRect(10, 4, 2, 3).fillRect(7, 7, 3, 2).fillRect(7, 11, 2, 2);
  });
  make('m-mystery-used', 16, 16, (g) => {
    g.fillStyle(0x4a3a2a).fillRect(0, 0, 16, 16);
    g.fillStyle(0x7a6a5a).fillRect(1, 1, 14, 14);
  });
  make('m-crack', 16, 16, (g) => {
    g.fillStyle(0x4a3a2e).fillRect(0, 0, 16, 16);
    g.fillStyle(0x7a6a5a).fillRect(1, 1, 14, 14);
    g.lineStyle(1, 0x2a1a12).lineBetween(8, 1, 6, 6).lineBetween(6, 6, 10, 9).lineBetween(10, 9, 7, 15).lineBetween(6, 6, 2, 8);
  });
  make('m-sign', 16, 16, (g) => {
    g.fillStyle(0x6b4a2a).fillRect(7, 8, 2, 8);
    g.fillStyle(0xd8c39a).fillRect(1, 1, 14, 9);
    g.fillStyle(0x6b4a2a).fillRect(3, 3, 10, 1).fillRect(3, 6, 7, 1);
  });
}

/**
 * Dựng cơ chế từ danh sách { ch, x, y, props } (ô lưới). Trả về đối tượng có update(dt).
 * Gọi sau khi đã có lớp va chạm (scene.ground) và người chơi (nếu không phải màn giới thiệu).
 */
export function buildMechanics(scene, list) {
  if (!list?.length) return null;
  ensureTextures(scene);
  const td = Boolean(scene.topdown);
  const grid = scene.level.grid;
  const layer = scene.ground;
  const keep = (o) => (scene.objects.push(o), o);
  const cx = (x) => x * T + T / 2;
  const bottom = (y) => (y + 1) * T;
  const st = { channels: {}, keys: 0, blocks: [], crumbles: [], platforms: [], springs: [], lava: [], water: new Set(), ladders: new Set(), teleports: [], keyItems: [], gateCells: [], cool: 0, conveyors: new Map(), ice: new Set(), spikes: [], flags: [], cannons: [], winds: [], mysteries: [], cracks: [], t: 0, iceV: null };

  /** Bật / tắt ô đặc (khối, cổng, gạch vỡ) trên lớp va chạm. */
  const solid = (x, y, on) => {
    if (on) {
      const t = layer.putTileAt(1, x, y);
      t.setCollision(true, true, true, true);
      t.setVisible(false);
      grid[y][x] = '#';
    } else {
      layer.removeTileAt(x, y);
      grid[y][x] = '.';
    }
  };
  const refreshBlocks = () => {
    for (const b of st.blocks) {
      const open = Boolean(st.channels[b.ch]) !== b.invert;
      if (open === b.open) continue;
      // không đóng khối đè lên người chơi
      if (!open && scene.player && Phaser.Geom.Rectangle.Overlaps(scene.player.rect(), new Phaser.Geom.Rectangle(b.x * T, b.y * T, T, T))) continue;
      b.open = open;
      solid(b.x, b.y, !open);
      b.sprite.setTexture(open ? 'm-block-off' : 'm-block');
    }
  };

  for (const m of list) {
    const { ch, x, y } = m;
    const p = m.props ?? {};
    // ô tự tạo (1-9) hoặc cơ chế có sẵn đã viết lại bằng mã (tile/<ký hiệu>.js): mã điều khiển
    if (scene.scripts?.ownsTile(ch)) {
      scene.scripts.addTile(m);
      continue;
    }
    switch (ch) {
      case 's': {
        const sprite = keep(scene.add.image(cx(x), bottom(y), 'm-lever0').setOrigin(0.5, 1).setDepth(6));
        const lever = { x: cx(x), y: bottom(y) - 8, on: false, ch: Number(p.ch) || 1 };
        lever.label = 'Gạt công tắc';
        lever.use = () => {
          lever.on = !lever.on;
          st.channels[lever.ch] = lever.on;
          sprite.setTexture(lever.on ? 'm-lever1' : 'm-lever0');
          sfx('pickup');
          scene.fx.shake(0.003, 120);
          refreshBlocks();
          scene.fireRule?.('switch');
        };
        scene.interactables.push(lever);
        break;
      }
      case 'I': {
        const b = { x, y, ch: Number(p.ch) || 1, invert: Boolean(p.invert), open: true };
        b.sprite = keep(scene.add.image(cx(x), y * T + T / 2, 'm-block').setDepth(11));
        st.blocks.push(b);
        break;
      }
      case 'K': {
        const sprite = keep(scene.add.image(cx(x), y * T + 8, 'm-key').setDepth(20));
        scene.tweens.add({ targets: sprite, y: sprite.y - 3, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
        st.keyItems.push({ sprite });
        break;
      }
      case 'G':
        solid(x, y, true);
        st.gateCells.push({ x, y, sprite: keep(scene.add.image(cx(x), y * T + T / 2, 'm-gate').setDepth(11)) });
        break;
      case 'T': {
        const sprite = keep(scene.add.image(cx(x), y * T + 8, 'm-tele').setDepth(5).setBlendMode('ADD'));
        scene.tweens.add({ targets: sprite, angle: 360, duration: 2400, repeat: -1 });
        const tp = { x: cx(x), y: y * T + 8, cxCell: x, cyCell: y, ch: Number(p.ch) || 1, label: 'Dịch chuyển' };
        tp.use = () => {
          const same = st.teleports.filter((o) => o.ch === tp.ch);
          if (same.length < 2) return scene.toast('Cổng này chưa có cổng cặp (cần 2 cổng cùng kênh).');
          const to = same[(same.indexOf(tp) + 1) % same.length];
          const b = scene.player.body.body;
          scene.fx.burst('magic', scene.player.x, scene.player.y, 12);
          if (td) b.reset(to.x, to.y);
          else b.reset(to.x, bottom(to.cyCell) - 10);
          scene.fx.burst('magic', to.x, to.y, 12);
          sfx('roll');
        };
        st.teleports.push(tp);
        scene.interactables.push(tp);
        break;
      }
      case 'J': {
        const sprite = keep(scene.add.image(cx(x), bottom(y), 'm-spring').setOrigin(0.5, 1).setDepth(9));
        st.springs.push({ sprite, rect: new Phaser.Geom.Rectangle(x * T + 2, bottom(y) - 8, T - 4, 8), power: Number(p.power) || 560, cd: 0 });
        break;
      }
      case 'M': {
        if (td) break;
        const plat = scene.physics.add.image(cx(x), y * T + 3, 'm-plat').setDepth(9);
        plat.body.setAllowGravity(false).setImmovable(true);
        plat.body.checkCollision.down = false;
        plat.body.checkCollision.left = false;
        plat.body.checkCollision.right = false;
        keep(plat);
        const dist = Math.max(1, Number(p.dist) || 4) * T;
        const v = Number(p.speed) || 50;
        const horiz = (p.dir ?? 'h') !== 'v';
        st.platforms.push({ plat, ox: plat.x, oy: plat.y, dist, v, horiz, lx: plat.x, ly: plat.y });
        plat.body.setVelocity(horiz ? v : 0, horiz ? 0 : v);
        break;
      }
      case 'x': {
        if (td) break;
        solid(x, y, true);
        st.crumbles.push({ x, y, sprite: keep(scene.add.image(cx(x), y * T + 8, 'm-crumble').setDepth(11)), delay: Number(p.delay) || 0.5, t: -1, back: 0 });
        break;
      }
      case 'H':
        if (td) break;
        keep(scene.add.image(cx(x), y * T + 8, 'm-ladder').setDepth(4));
        st.ladders.add(`${x},${y}`);
        break;
      case '~': {
        const w = keep(scene.add.image(cx(x), y * T + 8, 'm-water').setDepth(35));
        scene.tweens.add({ targets: w, alpha: 0.75, duration: 900 + ((x * 37) % 400), yoyo: true, repeat: -1 });
        st.water.add(`${x},${y}`);
        break;
      }
      case 'L': {
        const l = keep(scene.add.image(cx(x), y * T + 8, 'm-lava').setDepth(12));
        scene.tweens.add({ targets: l, alpha: 0.8, duration: 500 + ((x * 53) % 300), yoyo: true, repeat: -1 });
        st.lava.push({ rect: new Phaser.Geom.Rectangle(x * T + 1, y * T + 4, T - 2, T - 4), dmg: Number(p.dmg) || 20 });
        break;
      }
      case 'N': {
        keep(scene.add.image(cx(x), bottom(y), 'm-sign').setOrigin(0.5, 1).setDepth(5));
        const text = String(p.text ?? '').trim() || '...';
        scene.interactables.push({ x: cx(x), y: bottom(y) - 8, label: 'Đọc biển báo', use: () => scene.toast(text) });
        break;
      }
      case 'h':
        scene.addPickup('food', cx(x), y * T + 8, { floating: true });
        break;
      case '<':
      case '>': {
        // màn hình ngang: mặt đất đẩy người đứng trên; nhìn từ trên: sàn đẩy
        if (!td) solid(x, y, true);
        const spr = keep(scene.add.tileSprite(cx(x), y * T + 8, 16, 16, 'm-conv').setDepth(td ? 1 : 11).setFlipX(ch === '<'));
        st.conveyors.set(`${x},${y}`, { dir: ch === '<' ? -1 : 1, speed: Number(p.speed) || 70, spr });
        break;
      }
      case '*':
        if (!td) solid(x, y, true);
        keep(scene.add.image(cx(x), y * T + 8, 'm-ice').setDepth(td ? 1 : 11).setAlpha(td ? 0.85 : 1));
        st.ice.add(`${x},${y}`);
        break;
      case '!': {
        const spr = keep(scene.add.image(cx(x), y * T + 8, 'm-spk-down').setDepth(9));
        st.spikes.push({ spr, rect: new Phaser.Geom.Rectangle(x * T + 2, y * T + 5, T - 4, T - 5), period: Math.max(0.6, Number(p.period) || 2.4), offset: Number(p.offset) || 0, dmg: Number(p.dmg) || 15, up: false });
        break;
      }
      case '@': {
        const spr = keep(scene.add.image(cx(x), bottom(y), 'm-flag0').setOrigin(0.5, 1).setDepth(6));
        st.flags.push({ spr, x: cx(x), y: bottom(y), cyCell: y, on: false });
        break;
      }
      case '%': {
        solid(x, y, true);
        const spr = keep(scene.add.image(cx(x), y * T + 8, 'm-cannon').setDepth(11));
        const dir = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[p.dir ?? 'left'] ?? [-1, 0];
        st.cannons.push({ spr, x: cx(x) + dir[0] * 10, y: y * T + 8 + dir[1] * 10, dir, every: Math.max(0.4, Number(p.every) || 2), dmg: Number(p.dmg) || 10, speed: Number(p.speed) || 140, t: ((x * 7 + y * 3) % 10) / 10 });
        break;
      }
      case '&': {
        const spr = keep(scene.add.image(cx(x), y * T + 8, 'm-wind').setDepth(34).setAlpha(0.6).setBlendMode('ADD'));
        const dir = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[p.dir ?? 'up'] ?? [0, -1];
        spr.setAngle(Math.atan2(dir[1], dir[0]) * (180 / Math.PI) + 90);
        scene.tweens.add({ targets: spr, alpha: 0.25, duration: 300 + ((x * 31) % 300), yoyo: true, repeat: -1 });
        st.winds.push({ rect: new Phaser.Geom.Rectangle(x * T, y * T, T, T), dir, power: Number(p.power) || 600 });
        break;
      }
      case '?': {
        solid(x, y, true);
        const spr = keep(scene.add.image(cx(x), y * T + 8, 'm-mystery').setDepth(11));
        const box = { x, y, spr, used: false, label: 'Mở khối bí ẩn' };
        box.x0 = cx(x);
        box.use = () => {
          if (box.used) return;
          box.used = true;
          spr.setTexture('m-mystery-used');
          scene.tweens.add({ targets: spr, y: spr.y - 4, duration: 80, yoyo: true });
          sfx('chest');
          const gx = cx(x);
          const gy = y * T - (td ? -14 : 6);
          const r = Math.random();
          if (r < 0.35) scene.dropGold(gx, gy, 20 + Math.floor(Math.random() * 30));
          else if (r < 0.55) scene.addPickup('food', gx, gy, { vy: -150 });
          else if (r < 0.75) scene.dropAsh(gx, gy, 3);
          else scene.spawnItem(gx, gy - (td ? 0 : 4));
          scene.interactables = scene.interactables.filter((i) => i !== box.it);
        };
        box.it = { x: cx(x), y: y * T + (td ? 18 : 22), label: 'Mở khối bí ẩn', use: box.use };
        scene.interactables.push(box.it);
        st.mysteries.push(box);
        break;
      }
      case '0':
        solid(x, y, true);
        st.cracks.push({ x, y, spr: keep(scene.add.image(cx(x), y * T + 8, 'm-crack').setDepth(11)), hits: Math.max(1, Number(p.hits) || 2), cd: 0 });
        break;
      case 'A': {
        if (!p.sprite) break;
        // "Chiều cao" đặt trên ô bản đồ được ưu tiên hơn chiều cao mặc định của hình
        const s = userSprite(scene, p.sprite, cx(x), bottom(y), 24, { min: 8, max: 96, height: Number(p.size) || 0 });
        if (!s) break;
        s.setOrigin(0.5, 1).setDepth(td ? 6 : 4).setFlipX(Boolean(p.flip) !== Boolean(s.flipInvert));
        keep(s);
        break;
      }
      default:
        break;
    }
  }
  // cổng khoá: các ô cổng liền nhau là một cổng, một chìa mở cả cổng
  const gateAt = new Map(st.gateCells.map((c) => [`${c.x},${c.y}`, c]));
  for (const c of st.gateCells) {
    if (c.group) continue;
    const group = { cells: [], open: false };
    const todo = [c];
    while (todo.length) {
      const g = todo.pop();
      if (g.group) continue;
      g.group = group;
      group.cells.push(g);
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = gateAt.get(`${g.x + ox},${g.y + oy}`);
        if (n && !n.group) todo.push(n);
      }
    }
    const open = () => {
      if (group.open) return;
      if (!st.keys) return scene.toast('Cần một chìa khoá để mở cổng này.');
      st.keys -= 1;
      group.open = true;
      for (const g of group.cells) {
        solid(g.x, g.y, false);
        scene.tweens.add({ targets: g.sprite, alpha: 0, y: g.sprite.y - 6, duration: 300, onComplete: () => g.sprite.setVisible(false) });
      }
      sfx('chest');
      scene.interactables = scene.interactables.filter((i) => i.gate !== group);
      scene.toast(st.keys ? `Đã mở cổng. Còn ${st.keys} chìa khoá.` : 'Đã mở cổng.');
    };
    for (const g of group.cells) {
      const it = { x: cx(g.x), y: g.y * T + 8, gate: group, use: open };
      Object.defineProperty(it, 'label', { get: () => (st.keys ? 'Mở cổng (dùng 1 chìa khoá)' : 'Cổng khoá - cần chìa khoá') });
      scene.interactables.push(it);
    }
  }
  // đóng các khối công tắc ban đầu (trừ khối "ngược lại")
  for (const b of st.blocks) {
    b.open = b.invert;
    if (!b.open) solid(b.x, b.y, true);
    else b.sprite.setTexture('m-block-off');
  }
  const player = scene.player;
  if (player && st.platforms.length) {
    const group = st.platforms.map((o) => o.plat);
    scene.colliders.push(scene.physics.add.collider(player.body, group));
  }

  const inSet = (set, px, py) => set.has(`${Math.floor(px / T)},${Math.floor(py / T)}`);

  /** Ô (x, y) dưới chân (màn hình ngang) hoặc dưới người (nhìn từ trên). */
  const underKey = (pl) => (td ? `${Math.floor(pl.x / T)},${Math.floor((pl.feet - 2) / T)}` : `${Math.floor(pl.x / T)},${Math.floor((pl.feet + 2) / T)}`);
  return {
    state: st,
    /** Cờ hồi sinh: gục ngã trong vùng thì đứng dậy tại cờ (một lần). Trả về true nếu đã hồi sinh. */
    revive() {
      const f = st.flags.find((x) => x.on && !x.used);
      const pl = scene.player;
      if (!f || !pl?.body?.body) return false;
      f.used = true;
      f.spr.setTexture('m-flag0').setAlpha(0.5);
      scene.tweens.killTweensOf(pl.sprite);
      pl.sprite.setAlpha(1).setAngle(0);
      pl.state = 'normal';
      pl.stateTime = 0;
      pl.iframes = 2;
      scene.run.hp = Math.max(1, Math.round(scene.run.maxHp * 0.5));
      if (scene.ruleState) scene.ruleState.lastHp = scene.run.hp;
      const b = pl.body.body;
      b.reset(f.x, td ? f.y - 8 : f.y - b.halfHeight - 1);
      b.setVelocity(0, 0);
      pl.play?.(td ? 'k-idle' : 'k-idle', true);
      scene.fx.burst('holy', f.x, f.y - 12, 20);
      scene.fx.burst('magic', f.x, f.y - 12, 20);
      sfx('heal');
      scene.toast('🚩 Hồi sinh tại cờ!');
      return true;
    },
    /** Các cơ chế mới: băng chuyền, băng trơn, gai bật thụt, cờ, pháo, gió, khối bí ẩn, tường nứt. */
    updateNew(dt, pl, body, rect) {
      for (const c of st.conveyors.values()) c.spr.tilePositionX -= c.dir * c.speed * dt * 0.25;
      const key = underKey(pl);
      const grounded = td || pl.grounded;
      // băng chuyền
      const conv = grounded ? st.conveyors.get(key) : null;
      if (conv) pl.body.x += conv.dir * conv.speed * dt;
      // băng trơn: vận tốc chỉ đổi dần (trượt)
      if (grounded && st.ice.has(key) && pl.state !== 'roll') {
        const prev = st.iceV ?? { x: body.velocity.x, y: body.velocity.y };
        const k = 0.045;
        const vx = prev.x + (body.velocity.x - prev.x) * k;
        const vy = td ? prev.y + (body.velocity.y - prev.y) * k : body.velocity.y;
        body.setVelocity(vx, vy);
        st.iceV = { x: vx, y: vy };
        if (Math.random() < 0.08 && Math.abs(vx) > 40) scene.fx.burst('ice', pl.x, pl.feet, 1);
      } else st.iceV = null;
      // gai bật thụt
      for (const sp of st.spikes) {
        const ph = ((st.t + sp.offset) % sp.period) / sp.period;
        const up = ph > 0.6;
        if (up !== sp.up) {
          sp.up = up;
          sp.spr.setTexture(up ? 'm-spk-up' : 'm-spk-down');
          if (up && Math.hypot(sp.rect.centerX - pl.x, sp.rect.centerY - pl.y) < 160) sfx('swing');
        }
        if (up && Phaser.Geom.Rectangle.Overlaps(rect, sp.rect) && pl.hurt(sp.dmg, sp.rect.centerX, { trap: true, fromY: sp.rect.bottom }) && !td) body.setVelocityY(-230);
      }
      // cờ hồi sinh
      for (const f of st.flags) {
        if (f.on || Math.abs(f.x - pl.x) > 12 || Math.abs(f.y - 10 - pl.y) > 20) continue;
        for (const o of st.flags) if (o.on && !o.used) { o.on = false; o.spr.setTexture('m-flag0'); }
        f.on = true;
        f.spr.setTexture('m-flag1');
        scene.fx.burst('holy', f.x, f.y - 16, 12);
        sfx('pickup');
        scene.toast('🚩 Đã cắm cờ - gục ngã sẽ hồi sinh ở đây (một lần).');
      }
      // pháo bắn
      for (const c of st.cannons) {
        c.t += dt;
        if (c.t < c.every) continue;
        c.t = 0;
        if (Math.hypot(c.x - pl.x, c.y - pl.y) > 300) continue;
        scene.spawnProjectile({ key: 'fireball', anim: 'fireball-spin', x: c.x, y: c.y, angle: Math.atan2(c.dir[1], c.dir[0]), speed: c.speed, owner: 'enemy', damage: c.dmg, life: 3 });
        scene.tweens.add({ targets: c.spr, scale: 1.2, duration: 70, yoyo: true });
        sfx('shoot');
      }
      // gió
      for (const w of st.winds) {
        if (!Phaser.Geom.Rectangle.Overlaps(rect, w.rect)) continue;
        if (w.dir[1] < 0 && !td) {
          body.setVelocityY(Math.max(-260, body.velocity.y - w.power * dt * 2.2));
          pl.jumps = 1;
        } else {
          body.velocity.x += w.dir[0] * w.power * dt;
          body.velocity.y += w.dir[1] * w.power * dt * (td ? 1 : 0.5);
          if (w.dir[0]) pl.body.x += w.dir[0] * w.power * dt * 0.08;
        }
      }
      // chém vào khối bí ẩn / tường nứt
      const swinging = pl.state === 'attack' && pl.hitDone;
      if (swinging && !st.swingSeen) {
        st.swingSeen = true;
        const reach = 30 * (pl.sc ?? 1);
        const facing = td ? Math.atan2(Math.sin(pl.aim ?? 0), Math.cos(pl.aim ?? 0)) : pl.facing > 0 ? 0 : Math.PI;
        const hitCell = (cxp, cyp) => {
          const d = Math.hypot(cxp - pl.x, cyp - pl.y);
          if (d > reach + 8) return false;
          const a = Math.atan2(cyp - pl.y, cxp - pl.x);
          return d < 14 || Math.abs(Math.atan2(Math.sin(a - facing), Math.cos(a - facing))) < 1.2;
        };
        for (const m of st.mysteries) if (!m.used && hitCell(cx(m.x), m.y * T + 8)) m.use();
        for (const c of st.cracks) {
          if (c.broken || !hitCell(cx(c.x), c.y * T + 8)) continue;
          c.hits -= 1;
          scene.fx.burst('dust', cx(c.x), c.y * T + 8, 6);
          scene.tweens.add({ targets: c.spr, x: c.spr.x + 1.5, duration: 40, yoyo: true, repeat: 2 });
          sfx('crate');
          if (c.hits <= 0) {
            c.broken = true;
            solid(c.x, c.y, false);
            c.spr.destroy();
            scene.fx.burst('dust', cx(c.x), c.y * T + 8, 16);
            scene.fx.shake(0.004, 100);
          }
        }
      } else if (!swinging) st.swingSeen = false;
    },
    update(dt) {
      const pl = scene.player;
      // bục di chuyển: qua lại trong quãng đường, chở người chơi đứng trên
      for (const o of st.platforms) {
        const b = o.plat.body;
        if (o.horiz) {
          if (o.plat.x > o.ox + o.dist) b.setVelocityX(-o.v);
          else if (o.plat.x < o.ox) b.setVelocityX(o.v);
        } else if (o.plat.y > o.oy + o.dist) b.setVelocityY(-o.v);
        else if (o.plat.y < o.oy) b.setVelocityY(o.v);
        const dx = o.plat.x - o.lx;
        o.lx = o.plat.x;
        o.ly = o.plat.y;
        if (pl?.body?.body && dx) {
          const pb = pl.body.body;
          if (Math.abs(pb.bottom - b.top) < 3 && pb.right > b.left && pb.left < b.right && pb.velocity.y >= 0) pl.body.x += dx;
        }
      }
      if (!pl?.body?.body || pl.state === 'dead') return;
      const body = pl.body.body;
      const rect = pl.rect();
      st.t += dt;
      this.updateNew(dt, pl, body, rect);
      // chìa khoá
      for (const k of st.keyItems) {
        if (!k.taken && Math.hypot(k.sprite.x - pl.x, k.sprite.y - pl.y) < 12) {
          k.taken = true;
          k.sprite.destroy();
          st.keys += 1;
          sfx('coin');
          scene.toast(`Nhặt được chìa khoá (đang có ${st.keys}).`);
          scene.fireRule?.('key');
        }
      }
      // bệ nhún
      for (const s of st.springs) {
        s.cd = Math.max(0, s.cd - dt);
        if (s.cd || !Phaser.Geom.Rectangle.Overlaps(rect, s.rect)) continue;
        if (td) {
          scene.ruleState && (scene.ruleState.speedUntil = performance.now() + 3000);
          scene.toast('Tăng tốc!');
          s.cd = 2;
        } else if (body.velocity.y >= 0) {
          body.setVelocityY(-s.power);
          pl.jumps = 1;
          s.cd = 0.3;
        } else continue;
        sfx('jump');
        scene.tweens.add({ targets: s.sprite, scaleY: 0.5, duration: 80, yoyo: true });
      }
      // dung nham
      for (const l of st.lava) {
        if (Phaser.Geom.Rectangle.Overlaps(rect, l.rect) && pl.hurt(l.dmg, l.rect.centerX, { trap: true, fromY: l.rect.centerY })) {
          if (!td) body.setVelocityY(-260);
          scene.fx.burst('embers', pl.x, pl.y, 8);
          break;
        }
      }
      // nước
      if (st.water.size && inSet(st.water, pl.x, pl.y)) {
        if (td) body.velocity.scale(0.55);
        else {
          if (body.velocity.y > 70) body.setVelocityY(70);
          if (input.pressed('jump')) body.setVelocityY(-190);
        }
      }
      // thang (màn hình ngang)
      if (st.ladders.size) {
        const on = inSet(st.ladders, pl.x, pl.y) || inSet(st.ladders, pl.x, pl.feet - 1);
        const up = input.down('up');
        const dn = input.down('down');
        const realJump = input.pressed('jumpkey'); // ↑ cũng là phím nhảy: chỉ phím nhảy thật (Space...) mới nhảy ra khỏi thang
        st.ladderCd = Math.max(0, (st.ladderCd ?? 0) - dt);
        if (on && !pl.climbing && !st.ladderCd && (up || (dn && !pl.grounded))) pl.climbing = true;
        if (pl.climbing && (!on || realJump || pl.state === 'roll')) {
          pl.climbing = false;
          body.setAllowGravity(true);
          if (!on && up) body.setVelocityY(-170); // lên tới đỉnh thang: bước lên mép
          else if (realJump && pl.state !== 'roll') {
            pl.jump?.(Number(project().hero.jump) || 300); // nhảy ra khỏi thang
            st.ladderCd = 0.4; // không bám lại ngay khi vẫn đang giữ ↑
          }
        }
        if (pl.climbing) {
          body.setAllowGravity(false);
          body.setVelocityY((Number(dn) - Number(up)) * 90);
          body.setVelocityX(body.velocity.x * 0.5);
          pl.coyote = up ? 0 : 0.12;
          if (up) pl.buffer = 0;
        }
      }
      // gạch vỡ
      for (const c of st.crumbles) {
        if (c.t < 0 && !c.broken && pl.grounded) {
          const ty = Math.floor((pl.feet + 2) / T);
          const xs = [Math.floor((pl.x - 4) / T), Math.floor((pl.x + 4) / T)];
          if (ty === c.y && xs.includes(c.x)) {
            c.t = c.delay;
            scene.tweens.add({ targets: c.sprite, x: c.sprite.x + 1, duration: 50, yoyo: true, repeat: Math.ceil(c.delay * 10) });
          }
        }
        if (c.t >= 0) {
          c.t -= dt;
          if (c.t < 0) {
            c.broken = true;
            c.back = 3;
            solid(c.x, c.y, false);
            c.sprite.setVisible(false);
            scene.fx.burst('dust', c.x * T + 8, c.y * T + 8, 6);
          }
        } else if (c.broken) {
          c.back -= dt;
          if (c.back <= 0 && !Phaser.Geom.Rectangle.Overlaps(rect, new Phaser.Geom.Rectangle(c.x * T, c.y * T, T, T))) {
            c.broken = false;
            solid(c.x, c.y, true);
            c.sprite.setVisible(true).setAlpha(0);
            scene.tweens.add({ targets: c.sprite, alpha: 1, duration: 200 });
          }
        }
      }
    },
  };
}
