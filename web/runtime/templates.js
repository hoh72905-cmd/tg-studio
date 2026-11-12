// Mẫu game để bắt đầu: game hoàn chỉnh theo nhiều chủ đề + game trống để tự làm từ đầu.
import { DEFAULT_PROJECT, DEFAULT_TOPDOWN } from './defaults.js';
import { SETTINGS, buildGame } from './generator.js';

const clone = (x) => structuredClone(x);
const room = (id, name, kind, rows) => ({ id, name, kind, biomes: 'all', grid: rows });
const wall = '########################';
const open = '#......................#';

/** Phòng tối giản cho game trống: khung tường, sàn, đủ điểm bắt buộc. */
const BLANK_ROOMS = [
  room('start', 'Phòng xuất phát', 'start', [wall, ...Array(9).fill(open), '#...P..................#', open, wall, wall]),
  room('combat', 'Phòng chiến đấu', 'combat', [wall, ...Array(6).fill(open), '#.......=====..........#', open, open, open, '#...........e..........#', wall, wall]),
  room('exit', 'Phòng cổng ra', 'exit', [wall, ...Array(10).fill(open), '#..................D...#', wall, wall]),
];

function blankBase(base, genre) {
  const p = clone(base);
  p.genre = genre;
  p.name = 'Game trống';
  p.description = 'Game của tôi.';
  const sword = p.weapons.sword;
  p.weapons = { sword: { ...sword, name: 'Kiếm', desc: 'Vũ khí đầu tiên.' } };
  p.skills = { bow: { ...p.skills.bow, name: 'Cung', desc: 'Bắn tên thẳng.' } };
  p.hero.startWeapon = 'sword';
  p.hero.startSkill = 'bow';
  p.upgrades = p.upgrades.filter((u) => u.id === 'vigor');
  p.assets = {};
  return p;
}

function blankPlatformer() {
  const p = blankBase(DEFAULT_PROJECT, 'platformer');
  p.enemies = { enemy: { ...clone(DEFAULT_PROJECT.enemies.shambler), name: 'Kẻ địch 1' } };
  p.biomes = [{ id: 'vung-1', name: 'Vùng 1', theme: 'dungeon', tint: { hue: 0, sat: 1, bright: 1 }, sky: '#0c0814', cols: 3, enemies: { enemy: 1 }, density: 0.5, scale: 1, music: { root: 45, mode: 'minor' } }];
  p.rooms = clone(BLANK_ROOMS);
  return p;
}

function blankTopdown() {
  const p = blankBase(DEFAULT_TOPDOWN, 'topdown');
  p.enemies = { enemy: { ...clone(DEFAULT_TOPDOWN.enemies.rat), name: 'Kẻ địch 1' } };
  p.biomes = [{ id: 'tang-1', name: 'Tầng 1', tint: { hue: 0, sat: 1, bright: 1 }, sky: '#0a0810', cols: 3, enemies: { enemy: 1 }, density: 0.5, scale: 1, music: { root: 45, mode: 'minor' } }];
  return p;
}

function forest() {
  const p = clone(DEFAULT_PROJECT);
  p.name = 'Rừng Nắng Phiêu Lưu';
  p.description = 'Băng qua khu rừng đầy nắng, hạ lũ chồn túi, ếch và đại bàng, rồi đánh bại Ếch Chúa ở đền rừng cổ.';
  p.enemies = {
    opossum: { archetype: 'shambler', asset: 'lib:opossum', tint: '#ffffff', name: 'Chồn Túi', hp: 26, damage: 10, speed: 55, aggro: 160, ash: 1, gold: [2, 5] },
    frog: { archetype: 'brute', asset: 'lib:frog', tint: '#ffffff', name: 'Ếch Gai', hp: 60, damage: 14, speed: 34, aggro: 150, ash: 2, gold: [4, 9] },
    spitter: { archetype: 'archer', asset: 'lib:frog-jump', tint: '#ffd27a', name: 'Ếch Phun Độc', hp: 22, damage: 9, speed: 40, aggro: 210, ash: 1, gold: [3, 6] },
    eagle: { archetype: 'bat', asset: 'lib:eagle', tint: '#ffffff', name: 'Đại Bàng', hp: 18, damage: 9, speed: 80, aggro: 180, ash: 1, gold: [2, 5] },
    king: { archetype: 'warden', asset: 'lib:frog', tint: '#ff9a7a', name: 'Ếch Chúa', hp: 600, damage: 18, speed: 60, aggro: 400, ash: 25, gold: [80, 120] },
  };
  p.biomes = [
    { id: 'rung-sang', name: 'Rừng Sáng', theme: 'forest', tint: { hue: 0, sat: 1, bright: 1 }, sky: '#2fbdff', cols: 6, enemies: { opossum: 5, eagle: 3, spitter: 1 }, density: 0.55, scale: 1, music: { root: 48, mode: 'dorian' } },
    { id: 'rung-chieu', name: 'Rừng Hoàng Hôn', theme: 'forest', tint: { hue: -25, sat: 1.15, bright: 0.85 }, sky: '#d9734a', cols: 7, enemies: { opossum: 3, frog: 2, eagle: 3, spitter: 3 }, density: 0.65, scale: 1.35, music: { root: 45, mode: 'dorian' } },
    { id: 'den-rung', name: 'Đền Rừng Cổ', theme: 'church', tint: { hue: 70, sat: 0.9, bright: 0.95 }, sky: '#1d2a26', cols: 7, enemies: { opossum: 2, frog: 3, eagle: 2, spitter: 3 }, density: 0.7, scale: 1.7, boss: 'king', music: { root: 41, mode: 'phrygian' } },
  ];
  return p;
}

function cemetery() {
  const p = clone(DEFAULT_PROJECT);
  p.name = 'Đêm Nghĩa Địa';
  p.description = 'Đêm trăng máu: đi qua nghĩa địa, thị trấn bỏ hoang và nhà thờ cổ, hạ Chó Địa Ngục để phá lời nguyền.';
  p.enemies = {
    skeleton: { archetype: 'shambler', asset: 'lib:skeleton', tint: '#ffffff', name: 'Bộ Xương', hp: 32, damage: 12, speed: 40, aggro: 150, ash: 1, gold: [2, 6] },
    ghoul: { archetype: 'shambler', asset: 'lib:ghoul', tint: '#ffffff', name: 'Ma Đầu Lửa', hp: 28, damage: 14, speed: 70, aggro: 190, ash: 2, gold: [3, 7] },
    knight: { archetype: 'brute', asset: 'lib:skeleton-clothed', tint: '#ffffff', name: 'Xương Mặc Giáp', hp: 85, damage: 18, speed: 30, aggro: 170, ash: 3, gold: [8, 14] },
    ghost: { archetype: 'bat', asset: 'lib:ghost', tint: '#ffffff', name: 'Bóng Ma', hp: 20, damage: 10, speed: 60, aggro: 170, ash: 1, gold: [2, 5] },
    wizard: { archetype: 'archer', asset: 'lib:wizard', tint: '#ffffff', name: 'Pháp Sư Lửa', hp: 26, damage: 11, speed: 40, aggro: 220, ash: 2, gold: [4, 8] },
    hound: { archetype: 'warden', asset: 'lib:hellhound', tint: '#ffffff', name: 'Chó Địa Ngục', hp: 680, damage: 20, speed: 70, aggro: 400, ash: 25, gold: [80, 120] },
  };
  p.biomes = [
    { id: 'nghia-dia', name: 'Nghĩa Địa', theme: 'cemetery', tint: { hue: 0, sat: 1, bright: 1 }, sky: '#2c0127', cols: 6, enemies: { skeleton: 5, ghost: 3 }, density: 0.55, scale: 1, music: { root: 45, mode: 'minor' } },
    { id: 'thi-tran', name: 'Thị Trấn Bỏ Hoang', theme: 'town', tint: { hue: 0, sat: 1, bright: 1 }, sky: '#713f5a', cols: 7, enemies: { skeleton: 3, ghoul: 3, ghost: 2, wizard: 2 }, density: 0.65, scale: 1.35, music: { root: 43, mode: 'dorian' } },
    { id: 'nha-tho', name: 'Nhà Thờ Cổ', theme: 'church', tint: { hue: 0, sat: 1, bright: 1 }, sky: '#272638', cols: 7, enemies: { skeleton: 2, ghoul: 2, knight: 3, ghost: 2, wizard: 3 }, density: 0.72, scale: 1.75, boss: 'hound', music: { root: 41, mode: 'phrygian' } },
  ];
  return p;
}

function crypt() {
  const p = clone(DEFAULT_TOPDOWN);
  p.name = 'Hầm Mộ Bóng Đêm';
  p.description = 'Thợ săn quái vật xuống hầm mộ: bộ xương, bóng ma, ma đầu lửa và Chó Địa Ngục ở tầng sâu nhất.';
  p.hero = { ...p.hero, asset: 'lib:villager-hatman', name: 'Thợ Săn' };
  p.enemies = {
    skeleton: { archetype: 'td-chaser', asset: 'lib:skeleton', sprite: 123, tint: '#ffffff', name: 'Bộ Xương', hp: 22, damage: 9, speed: 65, aggro: 160, ash: 1, gold: [1, 4] },
    ghoul: { archetype: 'td-chaser', asset: 'lib:ghoul', sprite: 122, tint: '#ffffff', name: 'Ma Đầu Lửa', hp: 26, damage: 11, speed: 95, aggro: 180, ash: 1, gold: [2, 5] },
    ghost: { archetype: 'td-shooter', asset: 'lib:ghost', sprite: 121, tint: '#ffffff', name: 'Bóng Ma', hp: 22, damage: 9, speed: 45, aggro: 200, ash: 1, gold: [3, 6] },
    wizard: { archetype: 'td-shooter', asset: 'lib:wizard', sprite: 84, tint: '#ffffff', name: 'Pháp Sư Lửa', hp: 30, damage: 11, speed: 40, aggro: 210, ash: 2, gold: [3, 7] },
    knight: { archetype: 'td-tank', asset: 'lib:skeleton-clothed', sprite: 109, tint: '#ffffff', name: 'Xương Mặc Giáp', hp: 90, damage: 18, speed: 32, aggro: 180, ash: 3, gold: [8, 14] },
    hound: { archetype: 'td-boss', asset: 'lib:hellhound', sprite: 110, tint: '#ffffff', name: 'Chó Địa Ngục', hp: 700, damage: 16, speed: 55, aggro: 400, ash: 25, gold: [80, 120] },
  };
  p.biomes = [
    { id: 'ham-mo', name: 'Hầm Mộ', tint: { hue: 220, sat: 0.6, bright: 0.8 }, sky: '#06060e', cols: 4, enemies: { skeleton: 4, ghost: 2 }, density: 0.6, scale: 1, music: { root: 45, mode: 'minor' } },
    { id: 'mo-co', name: 'Lăng Mộ Cổ', tint: { hue: 260, sat: 0.8, bright: 0.85 }, sky: '#0a0612', cols: 5, enemies: { skeleton: 3, ghoul: 3, ghost: 2, wizard: 2, knight: 1 }, density: 0.7, scale: 1.35, music: { root: 43, mode: 'dorian' } },
    { id: 'dia-nguc', name: 'Cửa Địa Ngục', tint: { hue: -30, sat: 1.3, bright: 0.9 }, sky: '#120404', cols: 6, enemies: { ghoul: 3, wizard: 3, knight: 3 }, density: 0.75, scale: 1.7, boss: 'hound', music: { root: 41, mode: 'phrygian' } },
  ];
  return p;
}

function fox() {
  const p = clone(DEFAULT_TOPDOWN);
  p.name = 'Cáo Con Tìm Đường';
  p.description = 'Cáo con lạc vào mê cung dưới gốc cây cổ thụ. Tránh đại bàng, chồn túi và tìm đường về nhà.';
  p.hero = { ...p.hero, asset: 'lib:fox-run', name: 'Cáo Con', hp: 90, speed: 160 };
  p.enemies = {
    opossum: { archetype: 'td-chaser', asset: 'lib:opossum', sprite: 123, tint: '#ffffff', name: 'Chồn Túi', hp: 18, damage: 8, speed: 75, aggro: 150, ash: 1, gold: [1, 4] },
    frog: { archetype: 'td-tank', asset: 'lib:frog', sprite: 108, tint: '#ffffff', name: 'Ếch Gai', hp: 70, damage: 14, speed: 34, aggro: 170, ash: 3, gold: [6, 12] },
    eagle: { archetype: 'td-shooter', asset: 'lib:eagle', sprite: 120, tint: '#ffffff', name: 'Đại Bàng', hp: 20, damage: 9, speed: 55, aggro: 210, ash: 1, gold: [2, 6] },
    king: { archetype: 'td-boss', asset: 'lib:frog', sprite: 110, tint: '#ff9a7a', name: 'Ếch Chúa', hp: 600, damage: 15, speed: 55, aggro: 400, ash: 25, gold: [80, 120] },
  };
  p.biomes = [
    { id: 'goc-cay', name: 'Gốc Cây', tint: { hue: 70, sat: 0.9, bright: 1.05 }, sky: '#08100a', cols: 4, enemies: { opossum: 4, eagle: 1 }, density: 0.55, scale: 1, music: { root: 48, mode: 'dorian' } },
    { id: 'hang-re', name: 'Hang Rễ Cây', tint: { hue: 40, sat: 1, bright: 0.95 }, sky: '#0c0a06', cols: 5, enemies: { opossum: 3, eagle: 2, frog: 2 }, density: 0.65, scale: 1.3, music: { root: 45, mode: 'dorian' } },
    { id: 'ho-ech', name: 'Hồ Ếch Chúa', tint: { hue: 150, sat: 1, bright: 0.9 }, sky: '#04100e', cols: 6, enemies: { opossum: 2, eagle: 3, frog: 3 }, density: 0.7, scale: 1.6, boss: 'king', music: { root: 43, mode: 'phrygian' } },
  ];
  return p;
}

/** Mẫu chiến dịch chinh phục tạo bằng bộ máy tạo game (seed cố định để mẫu luôn giống nhau). */
function conquest(id, name, desc, opts) {
  const S = SETTINGS[opts.setting];
  const sprites = S.roster.slice(0, 3).map((r) => r.lib);
  const preview = opts.genre === 'topdown'
    ? { topdown: true, tint: S.tints[0], sprites: [S.tdHero, ...sprites.slice(0, 2)] }
    : { theme: S.themes[0], hero: 'knight', sprites: sprites.slice(0, 2) };
  return { id, genre: opts.genre, campaign: true, name, desc, preview, build: () => buildGame({ chapters: 3, stagesPer: 3, difficulty: 'normal', ...opts, title: name }) };
}

/** Danh sách mẫu (hiện ở trang Bắt đầu). preview: cách vẽ ảnh minh hoạ. */
export const GAME_TEMPLATES = [
  conquest('conquest', 'Chinh Phục Vương Quốc', 'Chiến dịch 3 chương · 9 màn: hầm mộ → nhà thờ → thị trấn cổ. Cốt truyện, lên cấp, sao đánh giá.', { genre: 'platformer', setting: 'kingdom', seed: 11 }),
  conquest('neon-city', 'Thành Phố Neon', 'Chiến dịch khoa học viễn tưởng: drone, tháp súng, lính đánh thuê giữa phố đêm rực đèn.', { genre: 'platformer', setting: 'neon', seed: 21 }),
  conquest('swamp-curse', 'Đầm Lầy Nguyền Rủa', 'Nghĩa địa, đầm lầy sương, thị trấn bỏ hoang. Quái bùn, nhện, hồn ma và Chó Địa Ngục.', { genre: 'platformer', setting: 'night', seed: 31 }),
  conquest('magic-forest', 'Rừng Phép Thuật', 'Rừng nắng, rừng ảo ảnh, vách đá phép thuật, núi hoàng hôn. Phiêu lưu nhẹ nhàng cho mọi lứa tuổi.', { genre: 'platformer', setting: 'forest', seed: 41, difficulty: 'easy' }),
  conquest('forest-knight', 'Hiệp Sĩ Rừng Xanh', 'Nhập vai nhìn từ trên: hiệp sĩ rừng chinh phục 9 hầm ngục, chuột chũi, người cây, ếch chúa.', { genre: 'topdown', setting: 'forest', seed: 51 }),
  conquest('night-hunter', 'Thợ Săn Bóng Đêm', 'Nhập vai nhìn từ trên: thợ săn quái vật đi qua các hầm mộ đầy xương, nhện và bóng ma.', { genre: 'topdown', setting: 'night', seed: 61, chapters: 2 }),
  { id: 'dungeon', genre: 'platformer', name: 'Hầm Ngục Tro Tàn', desc: 'Hiệp sĩ chém combo qua hầm mộ, hang rêu và lò luyện. Kiểu Dead Cells.', preview: { theme: 'dungeon', hero: 'knight', sprites: [] }, build: () => clone(DEFAULT_PROJECT) },
  { id: 'forest', genre: 'platformer', name: 'Rừng Nắng Phiêu Lưu', desc: 'Rừng xanh đầy nắng, chồn túi, ếch, đại bàng và Ếch Chúa.', preview: { theme: 'forest', hero: 'knight', sprites: ['opossum', 'eagle'] }, build: forest },
  { id: 'cemetery', genre: 'platformer', name: 'Đêm Nghĩa Địa', desc: 'Trăng máu, bộ xương, bóng ma, pháp sư lửa; nghĩa địa → thị trấn → nhà thờ.', preview: { theme: 'cemetery', hero: 'knight', sprites: ['skeleton', 'ghost'] }, build: cemetery },
  { id: 'topdown', genre: 'topdown', name: 'Mê Cung Hiệp Sĩ', desc: 'Hầm ngục tạo tự động, chém theo hướng chuột, lướt né, trùm Quỷ Đỏ.', preview: { topdown: true, hero: 97, sprites: [123, 121] }, build: () => clone(DEFAULT_TOPDOWN) },
  { id: 'crypt', genre: 'topdown', name: 'Hầm Mộ Bóng Đêm', desc: 'Thợ săn quái vật xuống hầm mộ đầy xương và ma, tầng cuối có Chó Địa Ngục.', preview: { topdown: true, tint: 220, sprites: ['villager-hatman', 'skeleton', 'ghost'] }, build: crypt },
  { id: 'fox', genre: 'topdown', name: 'Cáo Con Tìm Đường', desc: 'Cáo con lạc trong mê cung rễ cây, né đại bàng và chồn túi.', preview: { topdown: true, tint: 70, sprites: ['fox-run', 'opossum', 'eagle'] }, build: fox },
  { id: 'blank-platformer', genre: 'platformer', blank: true, name: 'Game trống - màn hình ngang', desc: 'Bắt đầu từ con số 0: 1 vùng, 3 phòng trống để tự vẽ, 1 kẻ địch, 1 vũ khí.', preview: { blank: true }, build: blankPlatformer },
  { id: 'blank-topdown', genre: 'topdown', blank: true, name: 'Game trống - nhìn từ trên', desc: 'Bắt đầu từ con số 0: 1 tầng hầm ngục, 1 kẻ địch, 1 vũ khí. Tự thêm nội dung.', preview: { blank: true }, build: blankTopdown },
];

export const templateById = (id) => GAME_TEMPLATES.find((t) => t.id === id);
