// Tài liệu lệnh `tg`, mã mẫu, thư viện ví dụ và mã tương đương của cơ chế có sẵn - dùng cho Xưởng mã, gợi ý lệnh và AI viết mã.
import { kindOf } from '../runtime/scripting.js';

/** Mô tả từng loại file. */
export const KINDS = {
  game: { icon: '🌐', name: 'Mã toàn game', desc: 'Chạy suốt lượt chơi, ở mọi vùng: luật chơi mới, sự kiện, đợt quái, phần thưởng...' },
  hero: { icon: '🧍', name: 'Mã nhân vật chính', desc: 'Kỹ năng bị động, giáp, hồi máu, chạy nhanh... của nhân vật chính.' },
  biome: { icon: '🌋', name: 'Mã vùng đất', desc: 'Chỉ chạy khi đang ở vùng đất này: thời tiết, bẫy, sự kiện riêng của vùng.' },
  enemy: { icon: '👹', name: 'Mã kẻ địch', desc: 'Hành vi riêng cho loại kẻ địch này: nổi giận, phân thân, bay bắn... Trả về true trong update để tự điều khiển hoàn toàn.' },
  skill: { icon: '✨', name: 'Mã kỹ năng (phím K)', desc: 'Thay hoàn toàn cách kỹ năng hoạt động khi bấm K.' },
  tile: { icon: '🧩', name: 'Mã ô cơ chế bản đồ', desc: 'Hành vi của một loại ô trên bản đồ: chạm vào, bấm E, mỗi khung hình...' },
  fx: { icon: '🎆', name: 'Hiệu ứng hạt', desc: 'Một kiểu hạt tự tạo (màu, tốc độ, trọng lực...). Gọi bằng tg.fx("tên", x, y, số hạt).' },
  core: { icon: '⚙', name: 'Thông số lõi', desc: 'Trọng lực, gia tốc, thời gian lăn, bất tử khi trúng đòn, số lần nhảy thêm... của nhân vật.' },
};

/** Hàm móc sự kiện: [tên, tham số, mô tả]. */
const GAME_HOOKS = [
  ['start', 'tg', 'Đầu mỗi vùng đất (màn) - đặt hẹn giờ, thông báo...'],
  ['update', 'tg, dt', 'Mỗi khung hình (dt = số giây từ khung trước, khoảng 0.016).'],
  ['kill', 'tg, enemy', 'Người chơi hạ một kẻ địch.'],
  ['hurt', 'tg, amount', 'Người chơi sắp mất `amount` máu. return số mới để đổi sát thương (0 = chặn).'],
  ['jump', 'tg', 'Người chơi nhảy.'],
  ['attack', 'tg, step', 'Người chơi vung vũ khí (step = đòn thứ mấy trong chuỗi, từ 0).'],
  ['skill', 'tg, id', 'Người chơi dùng kỹ năng (phím K).'],
  ['roll', 'tg', 'Người chơi lăn / lướt né.'],
  ['gold', 'tg', 'Nhặt vàng.'],
  ['lowhp', 'tg', 'Máu xuống dưới 30%.'],
  ['interact', 'tg, label', 'Bấm E vào một vật (rương, biển báo...).'],
  ['finish', 'tg, win', 'Kết thúc lượt (win = true nếu thắng).'],
];
export const HOOK_DOCS = {
  game: [...GAME_HOOKS, ['boss', 'tg', 'Hạ trùm.'], ['lever', 'tg', 'Gạt công tắc trên bản đồ.'], ['key', 'tg', 'Nhặt chìa khoá trên bản đồ.'], ['event', 'tg, name, ...args', 'Mọi sự kiện ở trên (name = tên sự kiện).']],
  hero: GAME_HOOKS,
  biome: [...GAME_HOOKS.filter(([n]) => !['jump', 'attack', 'skill', 'lowhp'].includes(n)), ['lever', 'tg', 'Gạt công tắc.'], ['key', 'tg', 'Nhặt chìa khoá.']],
  enemy: [
    ['spawn', 'tg, e', 'Kẻ địch xuất hiện (e.data để lưu trạng thái riêng).'],
    ['update', 'tg, e, dt', 'Mỗi khung hình khi kẻ địch ở gần. return true = tắt hành vi có sẵn, tự điều khiển.'],
    ['hit', 'tg, e, dmg', 'Kẻ địch sắp nhận `dmg` sát thương. return số mới để đổi.'],
    ['die', 'tg, e', 'Kẻ địch gục ngã.'],
  ],
  skill: [['use', 'tg, skill', 'Bấm K (skill.damage đã nhân hệ số sức mạnh, skill.cooldown, skill.name).']],
  tile: [
    ['start', 'tg, cell', 'Khi dựng màn - vẽ hình cho ô (cell.sprite = tg.image(...)).'],
    ['touch', 'tg, cell', 'Mỗi khung hình người chơi chạm ô (cell.firstTouch = vừa chạm).'],
    ['leave', 'tg, cell', 'Người chơi rời khỏi ô.'],
    ['update', 'tg, cell, dt', 'Mỗi khung hình.'],
    ['use', 'tg, cell', 'Người chơi đứng gần bấm E.'],
  ],
  fx: [],
  core: [],
};

/** Lệnh của tg: [cách gọi, mô tả, đoạn chèn]. */
export const API = [
  ['tg.player.x / tg.player.y', 'Vị trí người chơi (điểm ảnh). Gán để dịch chuyển.', 'tg.player.x'],
  ['tg.player.vx / tg.player.vy', 'Vận tốc (âm = sang trái / lên trên). Gán để đẩy.', 'tg.player.vy = -400;'],
  ['tg.player.hp / tg.player.maxHp', 'Máu hiện tại / tối đa (gán được).', 'tg.player.hp'],
  ['tg.player.heal(n)', 'Hồi n máu (hiện số vàng).', 'tg.player.heal(10);'],
  ['tg.player.hurt(n)', 'Gây n sát thương cho người chơi (như bẫy).', 'tg.player.hurt(10);'],
  ['tg.player.invincible(giây)', 'Bất tử trong vài giây.', 'tg.player.invincible(2);'],
  ['tg.player.speedMul', 'Hệ số tốc độ chạy (1 = bình thường).', 'tg.player.speedMul = 1.5;'],
  ['tg.player.jump(lực)', 'Nhảy (màn hình ngang).', 'tg.player.jump(420);'],
  ['tg.player.facing / tg.player.aim', 'Hướng nhìn (1 phải, -1 trái) / góc ngắm (radian).', 'tg.player.aim'],
  ['tg.player.grounded', 'Đang đứng trên đất?', 'tg.player.grounded'],
  ['tg.player.gold / tg.player.flasks', 'Vàng / số bình máu (gán được).', 'tg.player.gold += 10;'],
  ['tg.player.weapon / tg.player.skill', 'Mã vũ khí / kỹ năng đang cầm (gán để đổi).', "tg.player.skill = 'bow';"],
  ['tg.enemies', 'Danh sách kẻ địch còn sống.', 'for (const e of tg.enemies) {\n  \n}'],
  ['tg.nearestEnemy(x, y, tầm)', 'Kẻ địch gần nhất (hoặc null).', 'const e = tg.nearestEnemy(tg.player.x, tg.player.y, 200);'],
  ['e.x, e.y, e.hp, e.maxHp, e.speed, e.damage', 'Thông số kẻ địch (gán được).', 'e.speed *= 1.5;'],
  ['e.hit(dmg) / e.kill() / e.stun(giây)', 'Đánh / hạ / làm choáng kẻ địch.', 'e.hit(20);'],
  ['e.push(vx, vy) / e.tint(màu) / e.scale(k)', 'Đẩy / nhuộm màu / phóng to kẻ địch.', "e.tint('#ff4040');"],
  ['e.id, e.name, e.boss, e.data', 'Mã loại, tên, có phải trùm, chỗ lưu dữ liệu riêng.', 'e.data'],
  ['tg.spawn(mãKẻĐịch, x, y)', 'Gọi thêm kẻ địch tại chỗ (mã như "shambler", xem tg.level.enemyIds).', "tg.spawn(tg.pick(tg.level.enemyIds), tg.player.x + 80, tg.player.y);"],
  ['tg.wave(n)', 'Gọi thêm n kẻ địch của vùng ở chỗ đặt quái xa người chơi.', 'tg.wave(3);'],
  ['tg.shoot({ angle, speed, damage, sprite, from, gravity, bomb })', 'Bắn đạn. sprite: arrow / knife / bomb / fireball. from: "player" hoặc "enemy".', "tg.shoot({ angle: tg.player.aim, speed: 320, damage: 12, sprite: 'arrow' });"],
  ['tg.explode(x, y, sátThương)', 'Vụ nổ làm hại kẻ địch xung quanh.', 'tg.explode(tg.player.x, tg.player.y, 30);'],
  ['tg.fx(tên, x, y, số)', 'Hiệu ứng hạt: sparks, blood, dust, embers, magic hoặc hiệu ứng tự tạo.', "tg.fx('magic', tg.player.x, tg.player.y, 16);"],
  ['tg.shake(độMạnh, ms) / tg.flash(màu, ms)', 'Rung màn hình / chớp sáng.', 'tg.shake(0.01, 200);'],
  ['tg.sound(tên)', 'Âm thanh: jump, hit, coin, heal, explode, chest, door, pickup, hurt, arrow, swing, roar...', "tg.sound('coin');"],
  ['tg.toast(chữ)', 'Hiện thông báo trên màn hình.', "tg.toast('Xin chào!');"],
  ['tg.say(x, y, chữ)', 'Chữ bay lên tại một chỗ.', "tg.say(tg.player.x, tg.player.y - 20, 'Hay lắm!');"],
  ['tg.number(x, y, số, màu)', 'Số bay lên (màu white / red / gold).', "tg.number(e.x, e.y - 10, 5, 'gold');"],
  ['tg.after(giây, () => {...}) / tg.every(giây, () => {...})', 'Hẹn giờ một lần / lặp lại (trong màn hiện tại).', 'tg.every(10, () => {\n  \n});'],
  ['tg.time / tg.dt', 'Số giây từ đầu màn / của khung hình.', 'tg.time'],
  ['tg.vars', 'Chỗ lưu biến dùng chung cả lượt chơi (mọi file).', 'tg.vars.diem = (tg.vars.diem ?? 0) + 1;'],
  ['tg.input.down(nút) / tg.input.pressed(nút)', 'Đang giữ / vừa bấm: left right up down jump attack skill roll heal interact.', "tg.input.pressed('interact')"],
  ['tg.tile(cx, cy) / tg.setTile(cx, cy, "#" hoặc ".")', 'Đọc ô bản đồ / đặt ô đặc hoặc trống.', "tg.setTile(cx, cy, '#');"],
  ['tg.cell(px) / tg.px(ô)', 'Đổi điểm ảnh ↔ số ô (16 điểm ảnh một ô).', 'tg.cell(tg.player.x)'],
  ['tg.cells(kýHiệu)', 'Các ô cơ chế viết bằng mã trong màn (vd tg.cells("1")).', "tg.cells('1')"],
  ['tg.image(x, y, tênHình) / tg.box(x, y, w, h, màu)', 'Vẽ hình / ô màu (tự xoá khi đổi màn).', "tg.box(x, y, 16, 16, '#7ae0ff', 0.6)"],
  ['tg.sprite(mãHình, x, y, cao)', 'Đặt hình động (hình tự vẽ / thư viện "lib:...").', "tg.sprite('lib:skeleton', x, y, 24)"],
  ['tg.slowmo(giây)', 'Chậm thời gian.', 'tg.slowmo(2);'],
  ['tg.win() / tg.lose()', 'Hoàn thành vùng ngay / thua.', 'tg.win();'],
  ['tg.level.width / height / biome / biomeName / genre / enemyIds', 'Kích thước bản đồ (ô), vùng đang chơi, thể loại (platformer / topdown), mã các kẻ địch của vùng.', 'tg.level.genre'],
  ['tg.random(a, b) / tg.chance(p) / tg.pick(mảng)', 'Số ngẫu nhiên / xác suất / chọn ngẫu nhiên.', 'tg.chance(0.3)'],
  ['tg.distance(a, b) / tg.angle(a, b)', 'Khoảng cách / góc giữa hai vật có x, y.', 'tg.distance(tg.player, e)'],
  ['tg.log(...)', 'In ra bảng "In ra" bên dưới trình soạn (để gỡ lỗi).', "tg.log('máu', tg.player.hp);"],
  ['cell.x, cell.y, cell.px, cell.py, cell.props, cell.data', 'Ô cơ chế: số ô, tâm (điểm ảnh), thông số trên bản đồ, dữ liệu riêng.', 'cell.props.value'],
  ['cell.sprite / cell.setSolid(true) / cell.remove()', 'Hình của ô / bật tắt ô đặc / xoá ô.', 'cell.setSolid(false);'],
  ['tg.scene / Phaser', 'Can thiệp sâu: cảnh Phaser 3 của game (dành cho người đã biết Phaser).', 'tg.scene'],
];

/** Mã khởi đầu theo loại file. */
export function starterCode(path, project) {
  const kind = kindOf(path);
  const id = path.replace(/^[a-z]+\//, '').replace(/\.js$/, '');
  switch (kind) {
    case 'game':
      return `// ${KINDS.game.name}: chạy ở mọi vùng đất trong lượt chơi.
// Khai báo các hàm sự kiện bên dưới - game tự gọi đúng lúc. Xem "📚 Lệnh tg" bên phải.

function start(tg) {
  // đầu mỗi vùng đất
  tg.toast('Bắt đầu ' + tg.level.biomeName);
}

function kill(tg, enemy) {
  // hạ một kẻ địch
}

function update(tg, dt) {
  // mỗi khung hình
}
`;
    case 'hero':
      return `// Mã nhân vật chính "${project?.hero?.name ?? ''}".

function hurt(tg, amount) {
  // return số khác để đổi sát thương nhận vào (ví dụ giáp giảm 20%)
  return amount;
}

function update(tg, dt) {
  // mỗi khung hình
}
`;
    case 'biome': {
      const b = project?.biomes?.find((x) => x.id === id);
      return `// Mã vùng đất "${b?.name ?? id}": chỉ chạy khi đang ở vùng này.

function start(tg) {
  tg.toast('Chào mừng tới ${b?.name ?? 'vùng đất mới'}!');
}

function update(tg, dt) {
}
`;
    }
    case 'enemy': {
      const e = project?.enemies?.[id];
      return `// Mã kẻ địch "${e?.name ?? id}" (mã loại: ${id}).
// e = kẻ địch: e.hp, e.maxHp, e.speed, e.damage, e.x, e.y, e.data (lưu trạng thái riêng).

function spawn(tg, e) {
  // kẻ địch xuất hiện
}

function update(tg, e, dt) {
  // return true nếu muốn tự điều khiển hoàn toàn (tắt hành vi có sẵn)
}

function hit(tg, e, dmg) {
  return dmg; // đổi sát thương nhận vào
}

function die(tg, e) {
  // gục ngã
}
`;
    }
    case 'skill': {
      const s = project?.skills?.[id];
      if (s && SKILL_DEFAULT[s.kind]) return SKILL_DEFAULT[s.kind](s);
      return `// Kỹ năng "${s?.name ?? id}" (phím K). skill.damage = sát thương, skill.cooldown = hồi chiêu.

function use(tg, skill) {
  tg.shoot({ angle: tg.player.aim, speed: 340, damage: skill.damage, sprite: 'arrow' });
  tg.sound('arrow');
}
`;
    }
    case 'tile': {
      if (TILE_DEFAULT[id]) return TILE_DEFAULT[id];
      const t = project?.code?.tiles?.[id];
      return `// Ô cơ chế "${t?.name ?? id}" (ký hiệu ${id} trên bản đồ).
// cell.props.value / cell.props.text: thông số đặt trên từng ô ở trình vẽ bản đồ.

function start(tg, cell) {
  // vẽ ô: để trống sẽ là ô màu; hoặc cell.sprite = tg.image(cell.px, cell.py, 'm-spring');
}

function touch(tg, cell) {
  if (cell.firstTouch) tg.toast('Chạm vào ${t?.name ?? 'ô'}!');
}
`;
    }
    case 'fx':
      return `// Hiệu ứng hạt "${id}". Dùng: tg.fx('${id}', x, y, 20)
const effect = {
  colors: ['#7ae0ff', '#ffffff'], // các màu hạt
  speed: [20, 90],                // tốc độ nhỏ nhất, lớn nhất
  angle: [0, 360],                // hướng bay (độ)
  life: 600,                      // sống bao lâu (ms)
  gravity: -40,                   // âm = bay lên, dương = rơi xuống
  size: [1.5, 0],                 // cỡ lúc đầu, lúc cuối
  glow: true,                     // phát sáng
};
`;
    case 'core':
      return CORE_CODE;
    default:
      return '';
  }
}

const CORE_CODE = `// Thông số lõi của nhân vật (màn hình ngang). Xoá dòng nào thì dòng đó dùng giá trị mặc định.
const core = {
  gravity: 1000,        // trọng lực (Luật chơi còn nhân thêm hệ số)
  accelGround: 1600,    // tăng tốc khi chạy trên đất
  accelAir: 1000,       // điều khiển trên không
  coyote: 0.1,          // vẫn nhảy được bao lâu sau khi rời mép (giây)
  jumpBuffer: 0.13,     // nhớ nút nhảy bấm sớm (giây)
  extraJumps: 1,        // số lần nhảy thêm trên không (cần bật "Nhảy hai lần" ở Nhân vật)
  maxFall: 520,         // tốc độ rơi tối đa
  rollTime: 0.36,       // thời gian lăn
  rollInvincible: 0.3,  // bất tử khi lăn
  rollCooldown: 0.18,   // nghỉ giữa hai lần lăn
  hurtInvincible: 0.9,  // bất tử sau khi trúng đòn
  rallyTime: 2.5,       // thời gian hồi máu phản đòn
};
`;

/** Mã tương đương kỹ năng có sẵn (để bắt đầu sửa). */
const SKILL_DEFAULT = {
  bow: (s) => `// Kỹ năng "${s.name}" - mã tương đương kiểu "bắn tên" có sẵn. Sửa tuỳ ý.

function use(tg, skill) {
  tg.shoot({ sprite: 'arrow', angle: tg.player.aim, speed: 360, damage: skill.damage });
  tg.sound('arrow');
}
`,
  knives: (s) => `// Kỹ năng "${s.name}" - mã tương đương kiểu "ném 3 dao" có sẵn. Sửa tuỳ ý.

function use(tg, skill) {
  for (const spread of [-0.15, 0, 0.15]) {
    tg.shoot({ sprite: 'knife', angle: tg.player.aim + spread, speed: 330, damage: skill.damage });
  }
  tg.sound('arrow');
}
`,
  bomb: (s) => `// Kỹ năng "${s.name}" - mã tương đương kiểu "ném bom" có sẵn. Sửa tuỳ ý.

function use(tg, skill) {
  if (tg.level.genre === 'topdown') {
    tg.shoot({ sprite: 'bomb', angle: tg.player.aim, speed: 190, damage: skill.damage, life: 0.9 });
  } else {
    // ném vòng cung: vận tốc ngang + bật lên, có trọng lực
    tg.shoot({ sprite: 'bomb', vx: tg.player.facing * 170 + tg.player.vx * 0.3, vy: -230, gravity: 650, damage: skill.damage, life: 1.4 });
  }
  tg.sound('swing');
}
`,
};

/** Mã tương đương cơ chế bản đồ có sẵn - viết lại bằng mã để sửa sâu. */
export const TILE_DEFAULT = {
  J: `// Bệ nhún (J) - mã tương đương cơ chế có sẵn. Sửa tuỳ ý (lực bật, hiệu ứng...).
// cell.props.power = "Độ cao bật" đặt trên bản đồ.

function start(tg, cell) {
  cell.sprite = tg.image(cell.px, cell.top + 12, 'm-spring');
  cell.data.cd = 0;
}

function update(tg, cell, dt) {
  cell.data.cd = Math.max(0, cell.data.cd - dt);
}

function touch(tg, cell) {
  if (cell.data.cd > 0) return;
  if (tg.level.genre === 'topdown') {
    tg.player.speedMul = 1.6;              // nhìn từ trên: tăng tốc 3 giây
    tg.after(3, () => (tg.player.speedMul = 1));
    tg.toast('Tăng tốc!');
    cell.data.cd = 2;
  } else if (tg.player.vy >= 0) {
    tg.player.vy = -(cell.props.power || 560);
    cell.data.cd = 0.3;
  } else return;
  tg.sound('jump');
  tg.scene.tweens.add({ targets: cell.sprite, scaleY: 0.5, duration: 80, yoyo: true });
}
`,
  L: `// Dung nham (L) - mã tương đương cơ chế có sẵn. cell.props.dmg = sát thương.

function start(tg, cell) {
  cell.sprite = tg.image(cell.px, cell.py, 'm-lava');
  tg.scene.tweens.add({ targets: cell.sprite, alpha: 0.8, duration: 600, yoyo: true, repeat: -1 });
}

function touch(tg, cell) {
  if (tg.player.hurt(cell.props.dmg || 20)) {
    if (tg.level.genre !== 'topdown') tg.player.vy = -260; // bật lên khỏi dung nham
    tg.fx('embers', tg.player.x, tg.player.y, 8);
  }
}
`,
  '~': `// Nước (~) - mã tương đương cơ chế có sẵn.

function start(tg, cell) {
  cell.sprite = tg.image(cell.px, cell.py, 'm-water').setDepth(35).setAlpha(0.8);
}

function touch(tg, cell) {
  // chỉ tính ô chứa tâm người chơi (người chơi chạm nhiều ô nước cùng lúc)
  if (tg.cell(tg.player.x) !== cell.x || tg.cell(tg.player.y) !== cell.y) return;
  if (tg.level.genre === 'topdown') {
    tg.player.vx *= 0.55; // đi chậm
    tg.player.vy *= 0.55;
    return;
  }
  if (tg.player.vy > 70) tg.player.vy = 70;             // rơi chậm
  if (tg.input.pressed('jump')) tg.player.vy = -190;    // bấm nhảy để bơi
}
`,
  N: `// Biển báo (N) - mã tương đương cơ chế có sẵn. cell.props.text = lời nhắn.

function start(tg, cell) {
  cell.sprite = tg.image(cell.px, cell.py, 'm-sign');
}

function use(tg, cell) {
  tg.toast(cell.props.text || '...');
}
`,
  h: `// Tim hồi máu (h) - mã tương đương cơ chế có sẵn.

function start(tg, cell) {
  tg.scene.addPickup('food', cell.px, cell.py, { floating: true });
  cell.hidden = true; // không vẽ ô màu
}
`,
  T: `// Cổng dịch chuyển (T) - mã tương đương cơ chế có sẵn. cell.props.ch = kênh (cặp cổng cùng số).

function start(tg, cell) {
  cell.sprite = tg.image(cell.px, cell.py, 'm-tele').setBlendMode('ADD');
  tg.scene.tweens.add({ targets: cell.sprite, angle: 360, duration: 2400, repeat: -1 });
}

function use(tg, cell) {
  const pair = tg.cells('T').filter((c) => c.props.ch === cell.props.ch);
  if (pair.length < 2) return tg.toast('Cổng này chưa có cổng cặp (cần 2 cổng cùng kênh).');
  const to = pair[(pair.indexOf(cell) + 1) % pair.length];
  tg.fx('magic', tg.player.x, tg.player.y, 12);
  tg.player.moveTo(to.px, tg.level.genre === 'topdown' ? to.py : to.top + 6);
  tg.fx('magic', to.px, to.py, 12);
  tg.sound('roll');
}
`,
};

/** Thư viện ví dụ: [tên, loại file, mô tả, mã]. */
export const EXAMPLES = [
  ['Đợt quái mỗi 20 giây', 'game', 'Cứ 20 giây gọi thêm 2 kẻ địch của vùng (ở chỗ đặt quái xa người chơi).', `function start(tg) {
  tg.every(20, () => {
    tg.wave(2);
    tg.toast('Đợt quái mới!');
  });
}
`],
  ['Chuỗi hạ quái (combo)', 'game', 'Hạ quái liên tiếp trong 3 giây tăng combo, combo 5 thưởng vàng.', `function start(tg) {
  tg.vars.combo = 0;
  tg.vars.lastKill = -99;
}

function kill(tg, enemy) {
  tg.vars.combo = tg.time - tg.vars.lastKill < 3 ? tg.vars.combo + 1 : 1;
  tg.vars.lastKill = tg.time;
  tg.say(enemy.x, enemy.y - 16, 'Combo x' + tg.vars.combo);
  if (tg.vars.combo % 5 === 0) {
    tg.player.gold += 25;
    tg.sound('coin');
    tg.toast('Combo ' + tg.vars.combo + '! +25 vàng');
  }
}
`],
  ['Thử thách: không bị đánh', 'game', 'Đi hết vùng mà không trúng đòn thì được hồi đầy máu.', `function start(tg) {
  tg.vars.clean = true;
}
function hurt(tg, amount) {
  tg.vars.clean = false;
  return amount;
}
function finish(tg, win) {
  if (win && tg.vars.clean) tg.toast('Hoàn hảo! Không trúng đòn nào.');
}
`],
  ['Giáp: giảm 30% sát thương', 'hero', 'Mọi sát thương nhận vào giảm 30%, nhấp nháy khi chặn.', `function hurt(tg, amount) {
  tg.fx('sparks', tg.player.x, tg.player.y - 8, 6);
  return Math.round(amount * 0.7);
}
`],
  ['Liều mạng: máu thấp chạy nhanh', 'hero', 'Dưới 30% máu thì chạy nhanh gấp 1.5 và hồi 1 máu mỗi giây.', `function update(tg, dt) {
  const low = tg.player.hp < tg.player.maxHp * 0.3;
  tg.player.speedMul = low ? 1.5 : 1;
  if (low) {
    tg.vars.regen = (tg.vars.regen ?? 0) + dt;
    if (tg.vars.regen >= 1) { tg.vars.regen = 0; tg.player.hp += 1; }
  }
}
`],
  ['Chém tạo sóng năng lượng', 'hero', 'Đòn cuối của chuỗi chém bắn ra một quả cầu lửa.', `function attack(tg, step) {
  if (step >= 2) tg.shoot({ sprite: 'fireball', angle: tg.player.aim, speed: 260, damage: 15 });
}
`],
  ['Nổi giận khi máu dưới 50%', 'enemy', 'Kẻ địch đỏ lên, nhanh và mạnh hơn khi còn nửa máu.', `function update(tg, e, dt) {
  if (!e.data.rage && e.hp < e.maxHp / 2) {
    e.data.rage = true;
    e.speed *= 1.6;
    e.damage = Math.round(e.damage * 1.4);
    e.tint('#ff4a4a');
    tg.say(e.x, e.y - 20, 'GRRR!', 1200, '#ff6a6a');
    tg.shake(0.006, 200);
  }
}
`],
  ['Phân thân khi chết', 'enemy', 'Gục ngã thì tách thành 2 bản nhỏ hơn (chỉ một lần).', `function spawn(tg, e) {
  if (tg.vars.splitting) { e.data.child = true; e.maxHp = Math.ceil(e.maxHp / 2); e.hp = e.maxHp; e.scale(0.7); }
}

function die(tg, e) {
  if (e.data.child) return;
  tg.vars.splitting = true;
  tg.spawn(e.id, e.x - 12, e.y - 4);
  tg.spawn(e.id, e.x + 12, e.y - 4);
  tg.vars.splitting = false;
}
`],
  ['Pháp sư bay bắn cầu lửa', 'enemy', 'Tự điều khiển hoàn toàn: bay lượn quanh người chơi, 2 giây bắn một quả cầu lửa.', `function spawn(tg, e) {
  e.data.t = tg.random(0, 6);
  e.data.cd = 2;
}

function update(tg, e, dt) {
  e.data.t += dt;
  // bay vòng quanh phía trên người chơi
  const tx = tg.player.x + Math.cos(e.data.t) * 70;
  const ty = tg.player.y - 50 + Math.sin(e.data.t * 2) * 12;
  e.raw.body.body.setAllowGravity(false);
  e.push((tx - e.x) * 2, (ty - e.y) * 2);
  e.data.cd -= dt;
  if (e.data.cd <= 0) {
    e.data.cd = 2;
    tg.shoot({ from: 'enemy', sprite: 'fireball', x: e.x, y: e.y, angle: tg.angle(e, tg.player), speed: 140, damage: e.damage });
  }
  return true; // tắt hành vi có sẵn
}
`],
  ['Mưa tên', 'skill', 'Bắn 7 mũi tên toả hình quạt.', `function use(tg, skill) {
  for (let i = -3; i <= 3; i++) {
    tg.shoot({ sprite: 'arrow', angle: tg.player.aim + i * 0.12, speed: 340, damage: skill.damage });
  }
  tg.sound('arrow');
}
`],
  ['Sét đánh kẻ địch gần nhất', 'skill', 'Sét đánh trúng kẻ địch gần nhất trong tầm 220.', `function use(tg, skill) {
  const e = tg.nearestEnemy(tg.player.x, tg.player.y, 220);
  if (!e) return tg.say(tg.player.x, tg.player.y - 20, 'Không có mục tiêu');
  tg.flash('#bfe6ff', 90);
  tg.fx('magic', e.x, e.y, 24);
  tg.shake(0.01, 150);
  e.hit(skill.damage * 2);
  e.stun(0.8);
  tg.sound('explode');
}
`],
  ['Lướt né bất tử', 'skill', 'Lao nhanh về phía trước, bất tử 0.4 giây.', `function use(tg, skill) {
  const a = tg.player.aim;
  tg.player.vx = Math.cos(a) * 520;
  if (tg.level.genre === 'topdown') tg.player.vy = Math.sin(a) * 520;
  tg.player.invincible(0.4);
  tg.fx('dust', tg.player.x, tg.player.y, 12);
  tg.sound('roll');
}
`],
  ['Hồi máu + khiên', 'skill', 'Hồi 15 máu và bất tử 2 giây.', `function use(tg, skill) {
  tg.player.heal(15);
  tg.player.invincible(2);
  tg.fx('magic', tg.player.x, tg.player.y - 8, 24);
  tg.sound('heal');
}
`],
  ['Ô băng trơn', 'tile', 'Đứng trên băng thì trượt (giữ quán tính). Đặt ô này làm mặt đất (bật "Ô đặc").', `function start(tg, cell) {
  cell.sprite = tg.box(cell.px, cell.py, 16, 16, '#bfe6ff', 0.9);
}

function update(tg, cell, dt) {
  // người chơi đứng ngay trên ô băng: giảm ma sát
  const onTop = tg.player.grounded && tg.cell(tg.player.x) === cell.x && tg.cell(tg.player.y + 12) === cell.y;
  if (onTop && !tg.input.down('left') && !tg.input.down('right')) tg.player.vx *= 1.06;
}
`],
  ['Bẫy nổ hẹn giờ', 'tile', 'Chạm vào thì 1 giây sau phát nổ (gây sát thương cả người chơi).', `function touch(tg, cell) {
  if (!cell.firstTouch || cell.data.armed) return;
  cell.data.armed = true;
  cell.sprite.setFillStyle(0xff3030);
  tg.say(cell.px, cell.top, '1...', 900, '#ff8080');
  tg.after(1, () => {
    tg.explode(cell.px, cell.py, 30);
    if (tg.distance(tg.player, { x: cell.px, y: cell.py }) < 40) tg.player.hurt(15);
    cell.remove();
  });
}
`],
  ['Ô gió đẩy lên', 'tile', 'Đứng trong cột gió thì bị đẩy lên cao.', `function start(tg, cell) {
  cell.sprite = tg.box(cell.px, cell.py, 16, 16, '#9fe3c0', 0.25);
}

function touch(tg, cell) {
  tg.player.vy = Math.max(tg.player.vy - 40, -260);
  if (Math.random() < 0.2) tg.fx('dust', cell.px, cell.py + 6, 1);
}
`],
  ['Cửa mở khi hạ hết quái', 'tile', 'Ô đặc biến mất khi không còn kẻ địch nào (bật "Ô đặc").', `function start(tg, cell) {
  cell.setSolid(true);
}

function update(tg, cell, dt) {
  if (!cell.data.open && tg.enemies.length === 0) {
    cell.data.open = true;
    cell.remove();
    tg.toast('Cánh cửa đã mở!');
    tg.sound('door');
  }
}
`],
  ['Rương thưởng bấm E', 'tile', 'Bấm E để nhận vàng (cell.props.value), chỉ một lần.', `function use(tg, cell) {
  if (cell.data.opened) return tg.toast('Rương trống rỗng.');
  cell.data.opened = true;
  tg.player.gold += cell.props.value || 30;
  tg.sound('chest');
  tg.fx('sparks', cell.px, cell.py, 14);
  tg.toast('+' + (cell.props.value || 30) + ' vàng');
}
`],
  ['Tuyết rơi', 'fx', 'Hạt trắng rơi chậm.', `const effect = {
  colors: ['#ffffff', '#dfefff'],
  speed: [10, 40],
  angle: [60, 120],
  life: 1400,
  gravity: 30,
  size: [1, 0.6],
  glow: false,
};
`],
  ['Lửa xanh', 'fx', 'Lửa ma xanh bốc lên, phát sáng.', `const effect = {
  colors: ['#4ad9ff', '#a6f3ff', '#2a7bff'],
  speed: [20, 70],
  angle: [240, 300],
  life: 700,
  gravity: -80,
  size: [1.6, 0],
  glow: true,
};
`],
  ['Nhảy 3 lần, rơi nhẹ', 'core', 'Nhảy thêm 2 lần trên không, trọng lực nhẹ hơn.', `const core = {
  extraJumps: 2,
  gravity: 820,
  maxFall: 420,
};
`],
];

/** Lời giới thiệu lệnh cho AI (rút gọn từ tài liệu). */
export function apiForAI(kind) {
  const hooks = (HOOK_DOCS[kind] ?? []).map(([n, a, d]) => `function ${n}(${a}) - ${d}`).join('\n');
  const api = API.map(([n, d]) => `${n}: ${d}`).join('\n');
  const extra = kind === 'fx' ? 'File hiệu ứng khai báo: const effect = { colors: [...], speed: [min, max], angle: [min, max], life: ms, gravity, size: [đầu, cuối], glow: true/false };'
    : kind === 'core' ? `File thông số lõi khai báo: const core = { ... } với các khoá: gravity, accelGround, accelAir, coyote, jumpBuffer, extraJumps, maxFall, rollTime, rollInvincible, rollCooldown, hurtInvincible, rallyTime.`
      : `Các hàm móc sự kiện của loại file này:\n${hooks}`;
  return `Loại file: ${KINDS[kind]?.name} - ${KINDS[kind]?.desc}\n${extra}\n\nLệnh dùng được (đối tượng tg):\n${api}`;
}
