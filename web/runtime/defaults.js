// Dự án game mặc định (game mẫu "Hầm Ngục Tro Tàn") và các hằng số của engine.
// Trình biên tập chỉnh một bản sao của dự án này; runtime đọc dự án đang chạy qua project.js.

export const VIEW_W = 480;
export const VIEW_H = 270;
export const TILE = 16;
export const GRAVITY = 1000;

// Vũ khí chính (phím J). anim: hoạt ảnh chém của hiệp sĩ; hit: khung hình gây sát thương, vùng đánh (so với chân nhân vật).
const WEAPONS = {
  sword: {
    icon: 'sword',
    name: 'Kiếm Gỉ',
    desc: 'Cân bằng. Chuỗi 3 đòn, đòn cuối mạnh.',
    combo: [
      { anim: 'k-attack-1', speed: 1.5, hitFrame: 5, damage: 11, range: 30, height: 22, knock: 90 },
      { anim: 'k-attack-2', speed: 1.6, hitFrame: 2, damage: 13, range: 30, height: 24, knock: 110 },
      { anim: 'k-attack-3', speed: 1.4, hitFrame: 3, damage: 22, range: 34, height: 18, knock: 200 },
    ],
    color: '#c9d4e6',
  },
  spear: {
    icon: 'spear',
    name: 'Thương Dài',
    desc: 'Tầm đánh xa, đâm xuyên nhiều kẻ địch.',
    combo: [
      { anim: 'k-attack-3', speed: 1.25, hitFrame: 3, damage: 17, range: 52, height: 14, knock: 140, pierce: true },
      { anim: 'k-attack-3', speed: 1.35, hitFrame: 3, damage: 19, range: 52, height: 14, knock: 160, pierce: true },
    ],
    color: '#e0b25a',
  },
  daggers: {
    icon: 'daggers',
    name: 'Song Đao',
    desc: 'Rất nhanh. Đánh sau lưng kẻ địch gây chí mạng ×2.',
    combo: [
      { anim: 'k-attack-1', speed: 2.6, hitFrame: 5, damage: 7, range: 24, height: 20, knock: 40, backstab: 2 },
      { anim: 'k-attack-1', speed: 2.8, hitFrame: 5, damage: 7, range: 24, height: 20, knock: 40, backstab: 2 },
      { anim: 'k-attack-2', speed: 2.6, hitFrame: 2, damage: 10, range: 26, height: 22, knock: 80, backstab: 2 },
    ],
    color: '#9fe3c0',
  },
  hammer: {
    icon: 'hammer',
    name: 'Búa Lò Rèn',
    desc: 'Chậm nhưng cực mạnh, đẩy lùi xa và làm choáng.',
    combo: [
      { anim: 'k-attack-2', speed: 0.85, hitFrame: 5, damage: 38, range: 36, height: 30, knock: 320, shake: 0.012, stun: 0.8 },
    ],
    color: '#ff9d5c',
  },
};

// Kỹ năng phụ (phím K)
const SKILLS = {
  bow: { kind: 'bow', icon: 'bow', name: 'Cung Gỗ', desc: 'Bắn tên thẳng, hồi chiêu nhanh.', cooldown: 0.55, damage: 12, color: '#d9a066' },
  knives: { kind: 'knives', icon: 'knives', name: 'Dao Ném', desc: 'Ném 3 dao toả hình quạt.', cooldown: 1.6, damage: 9, color: '#c0c8d8' },
  bomb: { kind: 'bomb', icon: 'bomb', name: 'Bom Lửa', desc: 'Ném bom nổ lan, đốt cháy kẻ địch.', cooldown: 5, damage: 34, color: '#ff6a3d' },
};

// Kẻ địch: hp, sát thương, tốc độ, tro rơi ra
const ENEMIES = {
  shambler: { archetype: 'shambler', tint: '#ffffff', name: 'Thây Ma', hp: 34, damage: 12, speed: 38, aggro: 150, ash: 1, gold: [2, 6], w: 12, h: 20 },
  archer: { archetype: 'archer', tint: '#ffffff', name: 'Cung Thủ Xương', hp: 24, damage: 10, speed: 45, aggro: 210, ash: 1, gold: [3, 7], w: 10, h: 20 },
  bat: { archetype: 'bat', tint: '#ffffff', name: 'Dơi Hang', hp: 14, damage: 8, speed: 70, aggro: 160, ash: 1, gold: [1, 4], w: 12, h: 10, flying: true },
  brute: { archetype: 'brute', tint: '#ffffff', name: 'Lính Khiên', hp: 80, damage: 18, speed: 30, aggro: 170, ash: 3, gold: [8, 14], w: 18, h: 26 },
  warden: { archetype: 'warden', tint: '#ffffff', name: 'Kẻ Gác Lò', hp: 650, damage: 20, speed: 60, aggro: 400, ash: 25, gold: [80, 120], w: 30, h: 40, boss: true },
};

// Vùng đất: mỗi lượt chơi đi qua lần lượt. tint = xoay màu bộ ô nền gốc (tím).
const BIOMES = [
  {
    id: 'crypt',
    name: 'Hầm Mộ Tím',
    tint: { hue: 0, sat: 1, bright: 1 },
    sky: '#0c0814',
    cols: 6,
    enemies: { shambler: 5, archer: 2, bat: 3 },
    density: 0.55,
    scale: 1,
    music: { root: 45, mode: 'minor' },
  },
  {
    id: 'moss',
    name: 'Hang Rêu Ngọc',
    tint: { hue: 150, sat: 0.85, bright: 0.95 },
    sky: '#06110c',
    cols: 7,
    enemies: { shambler: 4, archer: 3, bat: 3, brute: 2 },
    density: 0.65,
    scale: 1.35,
    music: { root: 43, mode: 'dorian' },
  },
  {
    id: 'forge',
    name: 'Lò Luyện Đỏ',
    tint: { hue: 45, sat: 1.2, bright: 1 },
    sky: '#140605',
    cols: 7,
    enemies: { shambler: 3, archer: 3, bat: 3, brute: 3 },
    density: 0.72,
    scale: 1.75,
    boss: 'warden',
    music: { root: 41, mode: 'phrygian' },
  },
];

// Nâng cấp vĩnh viễn ở Lò Rèn, trả bằng Tro (giữ lại giữa các lượt chơi)
const UPGRADES = [
  { id: 'vigor', name: 'Sinh Lực', desc: '+20 máu tối đa mỗi cấp.', max: 5, cost: [30, 25] },
  { id: 'flask', name: 'Bình Hồi Máu', desc: '+1 lần dùng bình máu mỗi cấp.', max: 3, cost: [60, 50] },
  { id: 'might', name: 'Lửa Rèn', desc: '+8% sát thương mỗi cấp.', max: 5, cost: [40, 30] },
  { id: 'unlock-spear', name: 'Mở khoá: Thương Dài', desc: 'Thương Dài có thể xuất hiện trong rương và bệ vũ khí.', max: 1, cost: [45, 0], unlock: 'spear' },
  { id: 'unlock-daggers', name: 'Mở khoá: Song Đao', desc: 'Song Đao có thể xuất hiện.', max: 1, cost: [60, 0], unlock: 'daggers' },
  { id: 'unlock-hammer', name: 'Mở khoá: Búa Lò Rèn', desc: 'Búa Lò Rèn có thể xuất hiện.', max: 1, cost: [90, 0], unlock: 'hammer' },
  { id: 'unlock-knives', name: 'Mở khoá: Dao Ném', desc: 'Dao Ném có thể xuất hiện.', max: 1, cost: [50, 0], unlock: 'knives' },
  { id: 'unlock-bomb', name: 'Mở khoá: Bom Lửa', desc: 'Bom Lửa có thể xuất hiện.', max: 1, cost: [80, 0], unlock: 'bomb' },
];

/** Cơ chế trong game (bật / tắt ở trang Lò Rèn & cơ chế): Lò Rèn, cửa hàng, đền ước nguyện, thư viện kỹ năng, nhiệm vụ, rương may rủi. */
export const SYSTEMS = {
  forge: { icon: '⚒', name: 'Lò Rèn', desc: 'Menu chính: tiêu Tro mua nâng cấp vĩnh viễn (máu, bình máu, sát thương, mở khoá vũ khí / kỹ năng).', def: true },
  shop: { icon: '🛒', name: 'Cửa hàng trạm nghỉ', desc: 'Trạm nghỉ giữa hai vùng: tiêu vàng đổi vũ khí, mua bình máu, hồi máu.', def: true },
  shrine: { icon: '⛩', name: 'Đền ước nguyện', desc: 'Menu chính: dâng Tro để nhận một phúc lành ngẫu nhiên cho lượt chơi tới.', def: false },
  skillbook: { icon: '📜', name: 'Thư viện kỹ năng', desc: 'Menu chính: chọn kỹ năng phím K và vũ khí mang theo khi bắt đầu lượt (trong số đã mở khoá).', def: false },
  quests: { icon: '📋', name: 'Bảng nhiệm vụ', desc: 'Menu chính: nhận 1 nhiệm vụ (hạ N kẻ địch, tới vùng X, thắng không dùng bình máu...) - xong được thưởng Tro.', def: false },
  arena: { icon: '⚔', name: 'Đấu trường', desc: 'Menu chính: chọn tướng (đội hình của game + 126 tướng có sẵn), đổi / ghép chiêu, chọn bản đồ ngang hoặc đi tự do, đấu với máy hoặc online 2 người.', def: true },
  gamble: { icon: '🎲', name: 'Rương may rủi', desc: 'Trạm nghỉ: trả vàng mở rương - có thể ra phúc lành, vàng gấp đôi, hồi máu... hoặc trống rỗng.', def: false },
};
export const systemsOf = (p) => ({ ...Object.fromEntries(Object.entries(SYSTEMS).map(([k, x]) => [k, x.def])), shrineCost: 30, gambleCost: 60, ...(p?.systems ?? {}) });

// Phúc lành chọn ở trạm nghỉ giữa hai vùng
export const BOONS = [
  { id: 'brutality', name: 'Cuộn Bạo Lực', desc: '+15% sát thương vũ khí chính.' },
  { id: 'tactics', name: 'Cuộn Chiến Thuật', desc: '+20% sát thương kỹ năng, hồi chiêu nhanh hơn 15%.' },
  { id: 'survival', name: 'Cuộn Sinh Tồn', desc: '+30 máu tối đa và hồi đầy máu.' },
  { id: 'vampire', name: 'Răng Nanh', desc: 'Mỗi lần hạ kẻ địch hồi 4 máu.' },
  { id: 'swift', name: 'Đôi Giày Gió', desc: 'Chạy nhanh hơn 12%, lăn xa hơn.' },
  { id: 'flaskplus', name: 'Bình Dự Phòng', desc: '+1 lần dùng bình máu trong lượt này.' },
];

export const DEFAULT_ROOMS = [
  {
    id: 'combat-1',
    name: 'Đại sảnh',
    kind: 'combat',
    biomes: 'all',
    grid: [
      '########################',
      '#......................#',
      '#......................#',
      '#....f..........f......#',
      '#......................#',
      '#.............a........#',
      '#...........======.....#',
      '#......................#',
      '#....======............#',
      '#......................#',
      '#......................#',
      '#...e.....o.o.o....e...#',
      '########################',
      '########################',
    ],
  },
  {
    id: 'combat-2',
    name: 'Hố gai',
    kind: 'combat',
    biomes: 'all',
    grid: [
      '########################',
      '#......................#',
      '#......................#',
      '#.........f............#',
      '#......................#',
      '#......................#',
      '#.....=====..=====.....#',
      '#......................#',
      '#......................#',
      '##.e................e.##',
      '###..................###',
      '####....^^^^^^^^....####',
      '########################',
      '########################',
    ],
  },
  {
    id: 'combat-3',
    name: 'Tháp bục',
    kind: 'combat',
    biomes: 'all',
    grid: [
      '########################',
      '#......................#',
      '#...a..............a...#',
      '#.=====..........=====.#',
      '#......................#',
      '#.........f..f.........#',
      '#.......========.......#',
      '#......................#',
      '#..=====.......=====...#',
      '#......................#',
      '#......................#',
      '#.....e.....k.....e....#',
      '########################',
      '########################',
    ],
  },
  {
    id: 'combat-4',
    name: 'Bậc thang đá',
    kind: 'combat',
    biomes: 'all',
    grid: [
      '########################',
      '#......................#',
      '#......................#',
      '#......f...............#',
      '#...............a......#',
      '#..............######..#',
      '#......................#',
      '#.........###..........#',
      '#......................#',
      '#....###...............#',
      '#......................#',
      '#..e.......k......e....#',
      '########################',
      '########################',
    ],
  },
  {
    id: 'combat-5',
    name: 'Trần gai',
    kind: 'combat',
    biomes: 'all',
    grid: [
      '########################',
      '#..v..v..v.....v..v..v.#',
      '#......................#',
      '#......................#',
      '#.....f..........f.....#',
      '#......................#',
      '#......................#',
      '#........======........#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#...e......b.......e...#',
      '########################',
      '########################',
    ],
  },
  {
    id: 'combat-6',
    name: 'Hai tầng',
    kind: 'combat',
    biomes: 'all',
    grid: [
      '########################',
      '#......................#',
      '#......................#',
      '#....f.............f...#',
      '#......................#',
      '#.......a..............#',
      '#####=========.....#####',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#...e....o.o.o...e.....#',
      '########################',
      '########################',
    ],
  },
  {
    id: 'combat-7',
    name: 'Đường gai',
    kind: 'combat',
    biomes: 'all',
    grid: [
      '########################',
      '#......................#',
      '#......................#',
      '#......................#',
      '#...f..............f...#',
      '#......................#',
      '#......................#',
      '#...===....===....===..#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#..e.^^^^.e..^^^^..e...#',
      '########################',
      '########################',
    ],
  },
  {
    id: 'combat-8',
    name: 'Hành lang cột',
    kind: 'combat',
    biomes: 'all',
    grid: [
      '########################',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......a........a......#',
      '#.....###......###.....#',
      '#......#........#......#',
      '#......#........#......#',
      '#......#...ff...#......#',
      '#......................#',
      '#......................#',
      '#..e.......k.......b...#',
      '########################',
      '########################',
    ],
  },
  {
    id: 'start-1',
    name: 'Phòng xuất phát',
    kind: 'start',
    biomes: 'all',
    grid: [
      '########################',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#.............====.....#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#...S...P.....o.o......#',
      '########################',
      '########################',
    ],
  },
  {
    id: 'exit-1',
    name: 'Phòng cổng ra',
    kind: 'exit',
    biomes: 'all',
    grid: [
      '########################',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#....f.................#',
      '#......................#',
      '#.....=====............#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......e.........D.....#',
      '########################',
      '########################',
    ],
  },
  {
    id: 'treasure-1',
    name: 'Phòng kho báu',
    kind: 'treasure',
    biomes: 'all',
    grid: [
      '########################',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#.....c.....W.....k....#',
      '########################',
      '########################',
    ],
  },
  {
    id: 'boss-1',
    name: 'Đấu trường trùm',
    kind: 'boss',
    biomes: 'all',
    grid: [
      '########################',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#..====..........====..#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#.....B...........D....#',
      '########################',
      '########################',
    ],
  },
];

export const DEFAULT_PROJECT = {
  format: 1,
  genre: 'platformer',
  id: 'tro-tan',
  name: 'Hầm Ngục Tro Tàn',
  description: 'Game mẫu: hiệp sĩ vượt qua ba vùng đất đầy quái vật để hạ Kẻ Gác Lò. Chết là chơi lại từ đầu, nhưng Tro gom được dùng để nâng cấp vĩnh viễn.',
  hero: {
    sprite: 'knight',
    name: 'Hiệp Sĩ Tro',
    hp: 100,
    speed: 150,
    jump: 360,
    doubleJump: true,
    rollSpeed: 240,
    flasks: 2,
    startWeapon: 'sword',
    startSkill: 'bow',
  },
  weapons: WEAPONS,
  skills: SKILLS,
  enemies: ENEMIES,
  biomes: BIOMES,
  rooms: DEFAULT_ROOMS,
  upgrades: UPGRADES,
};

/** Giá nâng cấp ở cấp `level` (cost = [giá gốc, tăng mỗi cấp]). */
export const upgradeCost = (up, level) => up.cost[0] + up.cost[1] * level;

/** Kiểu hành vi kẻ địch có sẵn trong engine, và vai trò của chúng khi sinh trong phòng. */
export const ARCHETYPES = {
  shambler: { label: 'Cận chiến chậm (thây ma)', role: 'ground', genre: 'platformer' },
  brute: { label: 'Khiên chắn + húc (lính khiên)', role: 'heavy', genre: 'platformer' },
  archer: { label: 'Bắn xa (cung thủ)', role: 'ranged', genre: 'platformer' },
  bat: { label: 'Bay lượn, lao xuống (dơi)', role: 'flying', genre: 'platformer' },
  warden: { label: 'Trùm: dậm, lướt, cầu lửa', role: 'boss', genre: 'platformer' },
  'td-chaser': { label: 'Đuổi theo rồi lao tới cắn', role: 'ground', genre: 'topdown' },
  'td-shooter': { label: 'Giữ khoảng cách, bắn phép', role: 'ranged', genre: 'topdown' },
  'td-tank': { label: 'To khoẻ, dậm đất toả sóng', role: 'heavy', genre: 'topdown' },
  'td-boss': { label: 'Trùm: đạn xoắn ốc, lao, gọi quái', role: 'boss', genre: 'topdown' },
};

export const GENRES = {
  platformer: 'Hành động màn hình ngang (kiểu roguelite)',
  topdown: 'Nhập vai hầm ngục nhìn từ trên xuống',
};

// Ô trong bộ Kenney Tiny Dungeon (CC0) dùng làm nhân vật / quái vật cho thể loại nhìn từ trên
export const TD_CHARACTERS = { 97: 'Hiệp sĩ', 96: 'Hiệp sĩ mũ kín', 98: 'Kiếm sĩ', 85: 'Người lính', 87: 'Chiến binh sừng', 88: 'Lữ khách', 84: 'Pháp sư', 86: 'Thầy tu', 99: 'Công chúa', 100: 'Bà lão phép thuật', 111: 'Người lùn', 112: 'Cung thủ' };
export const TD_CREATURES = { 123: 'Chuột', 124: 'Rắn xám', 122: 'Nhện', 120: 'Dơi', 121: 'Hồn ma', 108: 'Ma xanh', 109: 'Cyclops', 110: 'Quỷ đỏ', 92: 'Rương quái vật', 84: 'Pháp sư tà', 111: 'Người lùn điên' };

export const DEFAULT_TOPDOWN = {
  format: 1,
  genre: 'topdown',
  id: 'me-cung',
  name: 'Mê Cung Hiệp Sĩ',
  description: 'Game mẫu nhìn từ trên xuống: hầm ngục tạo ngẫu nhiên mỗi lần chơi, chém theo hướng chuột, lướt né, bắn phép. Xuống đủ ba tầng và hạ Quỷ Đỏ để thắng.',
  hero: { sprite: 97, name: 'Hiệp Sĩ', hp: 100, speed: 140, jump: 360, doubleJump: false, rollSpeed: 320, flasks: 2, startWeapon: 'sword', startSkill: 'bow' },
  weapons: WEAPONS,
  skills: SKILLS,
  enemies: {
    rat: { archetype: 'td-chaser', sprite: 123, tint: '#ffffff', name: 'Chuột Cống', hp: 18, damage: 8, speed: 70, aggro: 150, ash: 1, gold: [1, 4] },
    spider: { archetype: 'td-chaser', sprite: 122, tint: '#ffffff', name: 'Nhện Hang', hp: 24, damage: 10, speed: 95, aggro: 170, ash: 1, gold: [2, 5] },
    ghost: { archetype: 'td-shooter', sprite: 121, tint: '#ffffff', name: 'Hồn Ma', hp: 22, damage: 9, speed: 45, aggro: 200, ash: 1, gold: [3, 6] },
    slime: { archetype: 'td-shooter', sprite: 108, tint: '#ffffff', name: 'Ma Xanh', hp: 30, damage: 11, speed: 40, aggro: 210, ash: 2, gold: [3, 7] },
    cyclops: { archetype: 'td-tank', sprite: 109, tint: '#ffffff', name: 'Cyclops', hp: 90, damage: 18, speed: 32, aggro: 180, ash: 3, gold: [8, 14] },
    mimic: { archetype: 'td-chaser', sprite: 92, tint: '#ffffff', name: 'Rương Quái Vật', hp: 60, damage: 15, speed: 60, aggro: 120, ash: 4, gold: [15, 30] },
    demon: { archetype: 'td-boss', sprite: 110, tint: '#ffffff', name: 'Quỷ Đỏ', hp: 700, damage: 16, speed: 55, aggro: 400, ash: 25, gold: [80, 120] },
  },
  biomes: [
    { id: 'stone', name: 'Hầm Đá Cổ', tint: { hue: 0, sat: 1, bright: 1 }, sky: '#0a0810', cols: 4, enemies: { rat: 4, spider: 2, ghost: 2 }, density: 0.6, scale: 1, music: { root: 45, mode: 'minor' } },
    { id: 'crystal', name: 'Hang Thạch Anh', tint: { hue: 180, sat: 0.9, bright: 0.95 }, sky: '#050a12', cols: 5, enemies: { spider: 3, ghost: 3, slime: 2, cyclops: 2, mimic: 1 }, density: 0.7, scale: 1.35, music: { root: 43, mode: 'dorian' } },
    { id: 'hell', name: 'Điện Lửa', tint: { hue: -30, sat: 1.25, bright: 1 }, sky: '#120404', cols: 6, enemies: { spider: 2, slime: 3, cyclops: 3, mimic: 1 }, density: 0.75, scale: 1.7, boss: 'demon', music: { root: 41, mode: 'phrygian' } },
  ],
  rooms: DEFAULT_ROOMS,
  upgrades: UPGRADES,
};

export const TEMPLATES = { platformer: DEFAULT_PROJECT, topdown: DEFAULT_TOPDOWN };
