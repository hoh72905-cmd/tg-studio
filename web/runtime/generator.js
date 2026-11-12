// Bộ máy tạo game: từ vài lựa chọn (thể loại, bối cảnh, số chương / màn, độ khó) dựng nên một game hoàn chỉnh
// có chiến dịch chinh phục: vùng đất cho từng màn, kẻ địch theo vai trò, trùm cuối chương, mục tiêu, cốt truyện, lời thoại.
// Dùng cho "✨ Trợ lý tạo game" và các mẫu game có chiến dịch.
import { DEFAULT_PROJECT, DEFAULT_TOPDOWN } from './defaults.js';
import { MOODS, chapterName, dialogue, gameTitle, heroName, premise, stageNamer, villainName } from './ideas.js';
import { makeRng } from './levelgen.js';

const R = (lib, role, name, hp, damage, speed, extra = {}) => ({ lib, role, name, hp, damage, speed, ...extra });

/** Bối cảnh: bộ chủ đề (màn hình ngang), màu (nhìn từ trên), đội hình kẻ địch, trùm, nhân vật chính. */
export const SETTINGS = {
  kingdom: {
    name: 'Vương quốc sụp đổ', icon: '🏰', desc: 'Hầm mộ, nhà thờ, thị trấn cổ. Bộ xương, hiệp sĩ xương, pháp sư.',
    themes: ['dungeon', 'church', 'town', 'cemetery', 'dusk'], tints: [0, 200, -25, 260, 40],
    roster: [R('skeleton', 'ground', 'Bộ Xương', 30, 11, 40), R('ghoul', 'ground', 'Ma Đầu Lửa', 26, 13, 70), R('skeleton-clothed', 'heavy', 'Hiệp Sĩ Xương', 85, 17, 30), R('wizard', 'ranged', 'Pháp Sư Tro', 26, 11, 40), R('ghost', 'flying', 'Hồn Ma', 20, 10, 60)],
    bosses: ['hellhound', 'wizard-fire', 'skeleton-clothed', 'ghost-halo'], tdHero: 'villager-hatman',
  },
  forest: {
    name: 'Khu rừng phép thuật', icon: '🌳', desc: 'Rừng nắng, rừng ảo ảnh, vách đá, núi chiều. Chồn, ếch, đại bàng, người cây.',
    themes: ['forest', 'illusion', 'cliffs', 'dusk'], tints: [70, 110, 40, 150],
    roster: [R('opossum', 'ground', 'Chồn Túi', 24, 9, 55), R('mole', 'ground', 'Chuột Chũi', 22, 9, 50), R('frog', 'heavy', 'Ếch Gai', 60, 14, 34), R('treant', 'heavy', 'Người Cây', 80, 16, 28), R('frog-jump', 'ranged', 'Ếch Phun Độc', 22, 9, 40, { tint: '#ffd27a' }), R('eagle', 'flying', 'Đại Bàng', 18, 9, 80)],
    bosses: ['frog', 'treant', 'eagle', 'frog-jump'], tdHero: 'forest-hero',
  },
  night: {
    name: 'Đêm ma quái', icon: '🌕', desc: 'Nghĩa địa, đầm lầy, thị trấn bỏ hoang. Xương, nhện, quái bùn, hồn ma.',
    themes: ['cemetery', 'swamp', 'town', 'church'], tints: [260, 130, -20, 220],
    roster: [R('skeleton', 'ground', 'Bộ Xương', 30, 11, 40), R('spider', 'ground', 'Nhện Đầm', 20, 9, 75), R('swamp-thing', 'heavy', 'Quái Bùn', 80, 16, 30), R('wizard', 'ranged', 'Phù Thủy', 24, 11, 40), R('swamp-ghost', 'flying', 'Hồn Đầm Lầy', 20, 10, 60), R('ghost', 'flying', 'Bóng Ma', 22, 10, 55)],
    bosses: ['hellhound', 'swamp-thing', 'wizard-fire', 'ghost-halo'], tdHero: 'villager-hatman',
  },
  neon: {
    name: 'Thành phố neon', icon: '🌃', desc: 'Phố đêm, nhà máy, tháp tập đoàn. Drone, tháp súng, lính đánh thuê.',
    themes: ['neon', 'neon', 'neon', 'neon'], tints: [0, 40, -40, 80],
    roster: [R('cyber-runner', 'ground', 'Lính Đánh Thuê', 30, 12, 55, { tint: '#ff8a8a' }), R('cyber-idle', 'heavy', 'Lính Giáp Nặng', 85, 17, 30, { tint: '#9ab0ff' }), R('turret', 'ranged', 'Tháp Súng', 30, 12, 0), R('drone', 'flying', 'Drone Tuần Tra', 20, 10, 70)],
    bosses: ['drone', 'cyber-runner', 'turret', 'drone'], tdHero: 'cyber-idle',
  },
};

const ARCH = {
  platformer: { ground: 'shambler', heavy: 'brute', ranged: 'archer', flying: 'bat', boss: 'warden' },
  topdown: { ground: 'td-chaser', heavy: 'td-tank', ranged: 'td-shooter', flying: 'td-chaser', boss: 'td-boss' },
};
const DIFF = { easy: 0.8, normal: 1, hard: 1.3 };
const MUSIC = ['minor', 'dorian', 'phrygian'];

/**
 * Tạo dự án game.
 * opts: { genre, setting, chapters, stagesPer, difficulty, title, hero, premise, seed }
 */
export function buildGame(opts = {}) {
  const genre = opts.genre === 'topdown' ? 'topdown' : 'platformer';
  const settingId = SETTINGS[opts.setting] ? opts.setting : 'kingdom';
  const S = SETTINGS[settingId];
  const mood = MOODS[settingId] ? settingId : 'kingdom';
  const rng = makeRng(opts.seed ?? Math.floor(Math.random() * 1e9));
  const rand = () => rng.float();
  const chapters = Math.max(1, Math.min(5, opts.chapters ?? 3));
  const per = Math.max(1, Math.min(6, opts.stagesPer ?? 3));
  const diff = DIFF[opts.difficulty] ?? 1;
  const hero = opts.hero || heroName(rand);
  const villain = villainName(rand, mood);
  const base = structuredClone(genre === 'topdown' ? DEFAULT_TOPDOWN : DEFAULT_PROJECT);

  const p = base;
  p.name = opts.title || gameTitle(rand, mood);
  p.description = opts.premise || premise(rand, mood, hero, villain);
  p.hero = { ...p.hero, name: hero };
  if (genre === 'topdown') p.hero.asset = `lib:${S.tdHero}`;
  p.assets = {};

  // kẻ địch: đội hình của bối cảnh + một trùm mỗi chương
  const arch = ARCH[genre];
  p.enemies = {};
  const ids = { ground: [], heavy: [], ranged: [], flying: [] };
  // đội hình: của bối cảnh, hoặc do AI / người dùng đưa vào (opts.roster)
  const roster = (opts.roster?.length ? opts.roster : S.roster).filter((r) => ids[r.role]);
  if (!roster.some((r) => r.role === 'ground' || r.role === 'heavy')) roster[0] = { ...roster[0], role: 'ground' };
  roster.forEach((r, i) => {
    const id = `${r.lib}-${i}`;
    p.enemies[id] = { archetype: arch[r.role], asset: `lib:${r.lib}`, sprite: 123, tint: r.tint ?? '#ffffff', name: r.name, hp: Math.round(r.hp * diff), damage: Math.round(r.damage * (0.85 + diff * 0.15)), speed: r.speed || 40, aggro: r.role === 'ranged' ? 210 : 160, ash: r.role === 'heavy' ? 3 : 1, gold: r.role === 'heavy' ? [6, 12] : [2, 6] };
    ids[r.role].push(id);
  });
  const bossIds = [];
  for (let c = 0; c < chapters; c++) {
    const spec = opts.bosses?.[c];
    const lib = spec?.lib ?? S.bosses[c % S.bosses.length];
    const id = `boss-${c + 1}`;
    const name = spec?.name ?? (c === chapters - 1 ? villain : `${villainName(rand, mood).split(' ')[0]} ${['Hộ Vệ', 'Tướng Quân', 'Kẻ Canh Cổng', 'Cận Vệ'][c % 4]}`);
    p.enemies[id] = { archetype: arch.boss, asset: `lib:${lib}`, sprite: 110, tint: c === chapters - 1 ? '#ff9a9a' : '#ffffff', name, hp: Math.round((420 + 140 * c) * diff), damage: Math.round((15 + 2 * c) * diff), speed: 55, aggro: 400, ash: 15 + 8 * c, gold: [60, 100] };
    bossIds.push(id);
  }

  // vùng đất: mỗi màn một vùng, chủ đề đổi theo chương, khó dần
  p.biomes = [];
  const stagesOut = [];
  const nameStage = stageNamer(rand, mood);
  let n = 0;
  for (let c = 0; c < chapters; c++) {
    const theme = S.themes[c % S.themes.length];
    const chapter = { id: `chuong-${c + 1}`, name: opts.chapterNames?.[c] || chapterName(rand, mood, c), stages: [] };
    for (let s = 0; s < per; s++, n++) {
      const last = s === per - 1;
      const pool = {};
      for (const id of ids.ground) pool[id] = 4;
      for (const id of ids.flying) pool[id] = n === 0 ? 1 : 3;
      if (n >= 1) for (const id of ids.ranged) pool[id] = 2 + c;
      if (n >= 2 || c > 0) for (const id of ids.heavy) pool[id] = 1 + c;
      const place = opts.stageNames?.[n] || nameStage();
      const biomeId = `vung-${n + 1}`;
      p.biomes.push({
        id: biomeId, name: place, theme, sky: '#0c0814',
        tint: { hue: genre === 'topdown' ? S.tints[c % S.tints.length] + (s - 1) * 8 : (s - 1) * 6, sat: 1, bright: Math.max(0.8, 1 - s * 0.04) },
        cols: Math.min(8, 3 + c + (last ? 1 : 0)), enemies: pool, density: Math.min(0.85, 0.5 + 0.05 * n),
        scale: Number((diff * (1 + 0.12 * n)).toFixed(2)), boss: last ? bossIds[c] : null,
        music: { root: 47 - c * 2, mode: MUSIC[c % 3] },
      });
      const COUNTS = { kills: 6 + 2 * c, survive: 45 + 15 * c, collect: 40 + 15 * c, timeattack: 120 };
      const wanted = opts.goals?.[n];
      const objective = last ? { type: 'boss' } : wanted && COUNTS[wanted] ? { type: wanted, count: COUNTS[wanted] } : wanted === 'exit' ? { type: 'exit' } : s % 2 === 1 ? { type: 'kills', count: COUNTS.kills } : { type: 'exit' };
      const foe = last ? p.enemies[bossIds[c]].name : p.enemies[ids.ground[0]]?.name ?? 'kẻ địch';
      chapter.stages.push({
        id: `man-${n + 1}`, name: place, biome: biomeId, objective, par: 120 + 30 * c + (last ? 60 : 0),
        reward: { ash: 10 + 5 * n + (last ? 20 : 0) },
        before: opts.dialogues?.[n]?.before?.length ? opts.dialogues[n].before : dialogue(rand, 'before', hero, place, foe),
        after: opts.dialogues?.[n]?.after?.length ? opts.dialogues[n].after : dialogue(rand, 'after', hero, place, foe),
      });
    }
    stagesOut.push(chapter);
  }
  // màn mở đầu và kết thúc có lời dẫn chuyện riêng
  stagesOut[0].stages[0].before.unshift({ speaker: '', text: p.description });
  stagesOut.at(-1).stages.at(-1).after.push({ speaker: '', text: `${villain} gục ngã. ${p.name} - hoàn thành!` });
  p.campaign = { enabled: true, title: p.name, intro: p.description, chapters: stagesOut };
  p.leveling = { enabled: true, hpPerLevel: 8, dmgPerLevel: 0.05, maxLevel: 20 };
  for (const b of p.biomes) {
    const themeSky = { forest: '#2fbdff', cemetery: '#2c0127', town: '#713f5a', church: '#272638', neon: '#00003c', illusion: '#224422', swamp: '#1b6642', cliffs: '#a1f2ec', dusk: '#ab6a8c' }[b.theme];
    b.sky = genre === 'topdown' ? '#0a0810' : themeSky ?? '#0c0814';
    if (genre === 'topdown') delete b.theme;
  }
  return p;
}
