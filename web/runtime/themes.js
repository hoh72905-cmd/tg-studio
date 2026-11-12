// Bộ chủ đề cho thể loại màn hình ngang: bộ ô nền + các lớp cảnh nền cuộn lệch tốc độ (parallax).
// Khi khởi động, game ghép ô của chủ đề vào đúng các ô mà engine dùng (bảng 6 cột kiểu bộ "dungeon"),
// nên cách tạo màn chơi giữ nguyên, chỉ đổi hình.
//
// Ô của engine (chỉ số trong bảng 6 cột):
//   0-29: đất đặc (FILL), 12-14: mặt dưới, 33-35: bục gỗ nhảy xuyên, 38/51: gai dưới/trên, 41: thùng, 15: xu,
//   25/26/31/32: tường nền phía sau, 46/47/53: cột đá trang trí, 37/56: xích treo,
//   60-72 (thêm): viền đất 9 mảnh cho bộ có mặt cỏ - 60 trên-trái, 61/69/70 trên, 62 trên-phải,
//   63 trái, 64/71/72 giữa, 65 phải, 66 dưới-trái, 67 dưới, 68 dưới-phải.

export const SLOT_ROWS = 13;
export const EDGE = { TL: 60, T: [61, 69, 70], TR: 62, L: 63, M: [64, 71, 72], R: 65, BL: 66, B: 67, BR: 68 };
const BACKDROP_SLOTS = [25, 26, 31, 32, 46, 47, 53, 37, 56];
const FILL_SLOTS = [0, 1, 2, 6, 7, 8, 16, 17, 18, 19, 20, 22, 23, 28, 29];

/** Gán cùng một ô nguồn cho nhiều ô engine. */
const all = (slots, src) => Object.fromEntries(slots.map((s) => [s, src]));

const CEMETERY_TILES = {
  ...all(FILL_SLOTS, [4, 5]),
  ...all([12, 13, 14], [2, 6]),
  60: [1, 4], 61: [4, 4], 69: [5, 4], 70: [6, 4], 62: [2, 4],
  63: [1, 5], 64: [4, 5], 71: [5, 5], 72: [6, 5], 65: [2, 5],
  66: [1, 6], 67: [2, 6], 68: [2, 6],
  38: [8, 4],
  46: [14, 3], 47: [14, 4], 53: [14, 5],
  37: [16, 4], 56: [16, 5],
};

export const THEMES = {
  dungeon: {
    name: 'Hầm ngục đá tím',
    desc: 'Gạch đá, cột, xích treo. Đổi màu tự do theo vùng.',
    credit: 'RottingPixels (CC0)',
    edges: false,
  },
  forest: {
    name: 'Rừng nắng',
    desc: 'Đất cỏ xanh, bục gỗ, trời xanh mây trắng và vách cây phía xa.',
    credit: 'Sunny Land - ansimuz (CC0)',
    tileset: 'assets/themes/forest/tileset.png',
    edges: true,
    images: { spikes: 'assets/themes/forest/spikes.png', spikesTop: 'assets/themes/forest/spikes-top.png', crate: 'assets/themes/forest/crate.png' },
    tiles: {
      ...all(FILL_SLOTS, [3, 3]),
      ...all([12, 13, 14], [3, 5]),
      60: [1, 1], 61: [3, 1], 69: [3, 1], 70: [3, 1], 62: [5, 1],
      63: [1, 3], 64: [3, 3], 71: [3, 3], 72: [3, 3], 65: [5, 3],
      66: [1, 5], 67: [3, 5], 68: [5, 5],
      33: [8, 5], 34: [8, 5], 35: [9, 5],
      38: { img: 'spikes', dx: 0, dy: 6 },
      51: { img: 'spikesTop', dx: 0, dy: 0 },
      41: { img: 'crate', dx: 0, dy: 0 },
    },
    clear: BACKDROP_SLOTS,
    sky: '#2fbdff',
    parallax: [
      { src: 'assets/themes/forest/back.png', factor: 0.04, align: 'top' },
      { src: 'assets/themes/forest/middle.png', factor: 0.3, align: 'bottom', offset: 40 },
    ],
  },
  cemetery: {
    name: 'Nghĩa địa trăng máu',
    desc: 'Đất mộ có đầu lâu, cỏ úa, dây leo; trăng máu, núi đá và đồi mộ phía xa.',
    credit: 'GothicVania Cemetery - ansimuz (CC0)',
    tileset: 'assets/themes/cemetery/tileset.png',
    edges: true,
    tiles: CEMETERY_TILES,
    clear: [25, 26, 31, 32],
    sky: '#2c0127',
    parallax: [
      { src: 'assets/themes/cemetery/background.png', factor: 0, align: 'top' },
      { src: 'assets/themes/cemetery/mountains.png', factor: 0.12, align: 'bottom', offset: 30 },
      { src: 'assets/themes/cemetery/graveyard.png', factor: 0.35, align: 'bottom' },
    ],
  },
  town: {
    name: 'Thị trấn hoàng hôn',
    desc: 'Đất mộ cỏ úa trước nền thị trấn cổ và bầu trời chiều.',
    credit: 'GothicVania Town / Cemetery - ansimuz (CC0)',
    tileset: 'assets/themes/cemetery/tileset.png',
    edges: true,
    tiles: CEMETERY_TILES,
    clear: [25, 26, 31, 32],
    sky: '#713f5a',
    parallax: [
      { src: 'assets/themes/town/background.png', factor: 0.03, align: 'bottom', offset: 10 },
      { src: 'assets/themes/town/middleground.png', factor: 0.25, align: 'bottom', offset: 10 },
    ],
  },
  church: {
    name: 'Nhà thờ cổ',
    desc: 'Gạch đá trong nhà thờ: cửa kính màu, cột đầu lâu, bàn thờ, đèn đuốc phía sau.',
    credit: 'GothicVania Church - ansimuz (CC0)',
    edges: false,
    clear: [25, 26, 31, 32],
    sky: '#272638',
    parallax: [{ src: 'assets/themes/church/interior.png', factor: 0.45, align: 'bottom', offset: 16 }],
  },
};

const ILLUSION_TILES = {
  ...all(FILL_SLOTS, [2, 2]),
  ...all([12, 13, 14], [2, 3]),
  60: [1, 1], 61: [2, 1], 69: [3, 1], 70: [7, 1], 62: [4, 1],
  63: [1, 2], 64: [2, 2], 71: [3, 2], 72: [7, 2], 65: [4, 2],
  66: [1, 3], 67: [2, 3], 68: [4, 3],
};

Object.assign(THEMES, {
  neon: {
    name: 'Thành phố neon',
    desc: 'Khối kim loại, đèn xanh, các toà nhà chọc trời rực sáng phía xa.',
    credit: 'Warped City - ansimuz (CC0)',
    tileset: 'assets/themes/neon/tileset.png',
    edges: true,
    tiles: {
      ...all(FILL_SLOTS, [1, 2]),
      ...all([12, 13, 14], [1, 3]),
      60: [1, 1], 61: [1, 1], 69: [1, 1], 70: [1, 1], 62: [1, 1],
      63: [1, 2], 64: [1, 2], 71: [1, 2], 72: [1, 2], 65: [1, 2],
      66: [1, 3], 67: [1, 3], 68: [1, 3],
      33: [7, 11], 34: [7, 11], 35: [8, 11],
    },
    clear: BACKDROP_SLOTS,
    sky: '#00003c',
    parallax: [
      { src: 'assets/themes/neon/skyline-a.png', factor: 0.05, align: 'bottom', offset: 0 },
      { src: 'assets/themes/neon/buildings-bg.png', factor: 0.15, align: 'bottom', offset: 0 },
      { src: 'assets/themes/neon/near-buildings-bg.png', factor: 0.35, align: 'bottom', offset: 20 },
    ],
  },
  illusion: {
    name: 'Rừng ảo ảnh',
    desc: 'Đất đá phủ cỏ, rễ cây xanh; khu rừng rậm sâu thẳm phía sau.',
    credit: 'Forest of Illusion - ansimuz (CC0)',
    tileset: 'assets/themes/illusion/tiles.png',
    edges: true,
    tiles: ILLUSION_TILES,
    clear: BACKDROP_SLOTS,
    sky: '#224422',
    parallax: [
      { src: 'assets/themes/illusion/back.png', factor: 0.08, align: 'bottom' },
      { src: 'assets/themes/illusion/middle.png', factor: 0.3, align: 'bottom' },
    ],
  },
  swamp: {
    name: 'Đầm lầy u ám',
    desc: 'Đất rêu ẩm, cây đầm lầy xoắn, sương xanh âm u.',
    credit: 'GothicVania Swamp / Forest of Illusion - ansimuz (CC0)',
    tileset: 'assets/themes/illusion/tiles.png',
    edges: true,
    tiles: ILLUSION_TILES,
    clear: BACKDROP_SLOTS,
    sky: '#1b6642',
    parallax: [
      { src: 'assets/themes/swamp/background.png', factor: 0.03, align: 'bottom' },
      { src: 'assets/themes/swamp/mid-layer-01.png', factor: 0.15, align: 'bottom' },
      { src: 'assets/themes/swamp/mid-layer-02.png', factor: 0.3, align: 'bottom' },
    ],
  },
  cliffs: {
    name: 'Vách đá phép thuật',
    desc: 'Trời xanh ngọc, mây trôi, biển và những hòn đảo xa.',
    credit: 'Magic Cliffs / Sunny Land - ansimuz (CC0)',
    tileset: 'assets/themes/forest/tileset.png',
    edges: true,
    images: THEMES.forest.images,
    tiles: THEMES.forest.tiles,
    clear: BACKDROP_SLOTS,
    sky: '#a1f2ec',
    parallax: [
      { src: 'assets/themes/cliffs/sky.png', factor: 0, align: 'top' },
      { src: 'assets/themes/cliffs/clouds.png', factor: 0.06, align: 'bottom', offset: -40 },
      { src: 'assets/themes/cliffs/sea.png', factor: 0.12, align: 'bottom' },
      { src: 'assets/themes/cliffs/far-grounds.png', factor: 0.25, align: 'bottom', offset: 10 },
    ],
  },
  dusk: {
    name: 'Núi hoàng hôn',
    desc: 'Dãy núi tím lúc chiều tà, rừng thông nhiều lớp.',
    credit: 'Mountain at Dusk / Forest of Illusion - ansimuz (CC0)',
    tileset: 'assets/themes/illusion/tiles.png',
    edges: true,
    tiles: ILLUSION_TILES,
    clear: BACKDROP_SLOTS,
    sky: '#ab6a8c',
    parallax: [
      { src: 'assets/themes/dusk/bg.png', factor: 0, align: 'bottom', offset: -60 },
      { src: 'assets/themes/dusk/montain-far.png', factor: 0.06, align: 'bottom', offset: -30 },
      { src: 'assets/themes/dusk/mountains.png', factor: 0.14, align: 'bottom', offset: -10 },
      { src: 'assets/themes/dusk/trees.png', factor: 0.28, align: 'bottom' },
    ],
  },
});

export const themeOf = (biome) => THEMES[biome?.theme] ?? THEMES.dungeon;
