// Các tính năng AI (Gemini) cho việc làm game. Mỗi tính năng dùng JSON Schema với danh sách lựa chọn lấy từ chính
// dữ liệu của TG Studio (nhân vật thư viện, bộ chủ đề, kiểu chơi, sự kiện...) nên kết quả luôn áp dụng được ngay.
import { ARCHETYPES, GENRES } from '../runtime/defaults.js';
import { SETTINGS, buildGame } from '../runtime/generator.js';
import { LIBRARY } from '../runtime/library.js';
import { PARTS, PARTS_IMAGE, PART_ORDER } from '../runtime/parts.js';
import { GOALS, TRIGGER_ACTIONS, TRIGGER_EVENTS } from '../runtime/rules.js';
import { THEMES } from '../runtime/themes.js';
import { askAI } from './ai.js';
import { checkProject } from './check.js';

const SYSTEM = 'Bạn là nhà thiết kế game pixel art giàu kinh nghiệm, viết tiếng Việt tự nhiên, ngắn gọn, giàu hình ảnh, phù hợp mọi lứa tuổi. '
  + 'Bạn giúp người dùng TG Studio (công cụ làm game không cần lập trình) tạo nội dung game hợp lý, cân bằng và hấp dẫn. Luôn tuân thủ đúng schema.';
const str = (desc, extra = {}) => ({ type: 'string', description: desc, ...extra });
const int = (desc, min, max) => ({ type: 'integer', description: desc, minimum: min, maximum: max });
const num = (desc, min, max) => ({ type: 'number', description: desc, minimum: min, maximum: max });
const arr = (items, min, max, desc) => ({ type: 'array', items, minItems: min, maxItems: max, ...(desc ? { description: desc } : {}) });
const obj = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required });
const LINE = obj({ speaker: str('Tên người nói (tên nhân vật chính / kẻ địch), để trống nếu là lời dẫn chuyện'), text: str('Lời thoại, tối đa 120 ký tự') });
const ENEMY_LOOKS = LIBRARY.filter((e) => e.tags.includes('enemy')).map((e) => e.id);
const LOOK_HELP = LIBRARY.map((e) => `${e.id} = ${e.name} (${e.tags.join(', ')})`).join('; ');

// ---------------------------------------------------------------- 1. tạo cả game
export async function aiGame(idea, { chapters = 3, stagesPer = 3 } = {}) {
  const schema = obj({
    title: str('Tên game hấp dẫn, 2-6 từ'),
    premise: str('Cốt truyện mở đầu 1-3 câu'),
    hero: str('Tên nhân vật chính'),
    genre: str('Thể loại', { enum: Object.keys(GENRES) }),
    setting: str('Bối cảnh gần nhất', { enum: Object.keys(SETTINGS) }),
    difficulty: str('Độ khó', { enum: ['easy', 'normal', 'hard'] }),
    enemies: arr(obj({ name: str('Tên kẻ địch tiếng Việt'), look: str('Hình dáng', { enum: ENEMY_LOOKS }), role: str('Vai trò', { enum: ['ground', 'heavy', 'ranged', 'flying'] }), hp: int('Máu', 10, 150), damage: int('Sát thương', 4, 30), speed: int('Tốc độ', 20, 110) }), 3, 6),
    bosses: arr(obj({ name: str('Tên trùm'), look: str('Hình dáng', { enum: ENEMY_LOOKS }) }), chapters, chapters, 'Một trùm cho mỗi chương, trùm cuối là phản diện chính'),
    chapters: arr(obj({ name: str('Tên chương'), stages: arr(obj({ name: str('Tên màn (địa danh)'), goal: str('Kiểu chơi của màn (màn cuối chương luôn là trùm)', { enum: ['exit', 'kills', 'survive', 'collect', 'timeattack'] }), before: arr(LINE, 1, 3), after: arr(LINE, 1, 2) }), stagesPer, stagesPer) }), chapters, chapters),
  });
  const g = await askAI({
    system: SYSTEM,
    schema,
    prompt: `Thiết kế một game hành động pixel có chiến dịch chinh phục ${chapters} chương × ${stagesPer} màn từ ý tưởng: "${idea}".\n`
      + `Chọn hình dáng kẻ địch / trùm từ danh sách: ${LOOK_HELP}.\nLời thoại dùng đúng tên nhân vật chính và tên trùm. Độ khó tăng dần qua các chương.`,
  });
  const goals = [];
  const dialogues = [];
  const stageNames = [];
  for (const ch of g.chapters) for (const st of ch.stages) {
    goals.push(st.goal);
    stageNames.push(st.name);
    dialogues.push({ before: st.before, after: st.after });
  }
  const project = buildGame({
    genre: g.genre, setting: g.setting, difficulty: g.difficulty, chapters, stagesPer, title: g.title, hero: g.hero, premise: g.premise,
    roster: g.enemies.map((e) => ({ lib: e.look, role: e.role, name: e.name, hp: e.hp, damage: e.damage, speed: e.speed })),
    bosses: g.bosses.map((b) => ({ lib: b.look, name: b.name })),
    chapterNames: g.chapters.map((c) => c.name), stageNames, goals, dialogues,
  });
  return { spec: g, project };
}

// ---------------------------------------------------------------- 2. tạo nhân vật
const COLOR_NAMES = [
  ['đỏ', [200, 50, 50]], ['cam', [225, 120, 50]], ['vàng', [230, 200, 70]], ['xanh lá', [90, 170, 70]], ['xanh ngọc', [60, 170, 170]],
  ['xanh dương', [60, 100, 200]], ['tím', [140, 90, 190]], ['hồng', [230, 130, 170]], ['nâu', [130, 85, 55]], ['đen', [40, 35, 45]],
  ['xám', [120, 120, 125]], ['trắng / bạc', [220, 220, 225]], ['be / kem', [225, 205, 160]],
];
let catalogCache = null;
/** Màu chủ đạo của từng phụ kiện (tính từ ảnh) để AI chọn theo mô tả. */
async function partCatalog() {
  if (catalogCache) return catalogCache;
  const img = new Image();
  img.src = PARTS_IMAGE;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const nameOf = ([r, g, b]) => COLOR_NAMES.reduce((best, [n, [R, G, B]]) => {
    const d = (r - R) ** 2 + (g - G) ** 2 + (b - B) ** 2;
    return d < best[1] ? [n, d] : best;
  }, ['?', Infinity])[0];
  catalogCache = Object.fromEntries(PART_ORDER.map((k) => [k, PARTS[k].items.map(([col, row]) => {
    const d = ctx.getImageData(col * 17, row * 17, 16, 16).data;
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0) (r += d[i]), (g += d[i + 1]), (b += d[i + 2]), n++;
    return n ? nameOf([r / n, g / n, b / n]) : '?';
  })]));
  return catalogCache;
}

export async function aiCharacter(desc, mode = 'parts', project = null) {
  const bal = project ? balanceInfo(project) : null;
  const ctx = bal ? `\nCân bằng theo game: nhân vật chính có ${bal.heroHp} máu, vũ khí gây ~${Math.round(bal.hit)} sát thương mỗi nhát, kẻ địch thường có ~${bal.typicalHp} máu.` : '';
  const stats = { name: str('Tên nhân vật'), role: str('Vai trò', { enum: ['hero', 'ground', 'heavy', 'ranged', 'flying', 'boss'] }), hp: int('Máu', 10, 900), damage: int('Sát thương', 4, 40), speed: int('Tốc độ', 20, 120), bio: str('Giới thiệu 1 câu') };
  if (mode === 'parts') {
    const cat = await partCatalog();
    const listing = PART_ORDER.map((k) => `${k} (${PARTS[k].name}): ${cat[k].map((c, i) => `${i}=${c}`).join(', ')}`).join('\n');
    const schema = obj({ ...stats, recipe: obj(Object.fromEntries(PART_ORDER.map((k) => [k, int(`Chỉ số ${PARTS[k].name}, -1 = không dùng`, k === 'body' ? 0 : -1, PARTS[k].items.length - 1)]))) });
    const r = await askAI({ system: SYSTEM, schema, temperature: 0.8, prompt: `Ghép một nhân vật pixel 16x16 theo mô tả: "${desc}".${ctx}\nChọn phụ kiện theo màu cho hợp mô tả (thân = màu da; 0-3 người, có orc xanh). Danh sách (chỉ số = màu chủ đạo):\n${listing}` });
    const recipe = Object.fromEntries(PART_ORDER.map((k) => [k, r.recipe[k] >= 0 ? PARTS[k].items[r.recipe[k]] ?? null : null]));
    recipe.body ??= PARTS.body.items[0];
    return { ...r, recipe };
  }
  const size = 16;
  const schema = obj({ ...stats, palette: arr(str('Màu #rrggbb'), 3, 12), rows: arr(str(`Đúng ${size} ký tự`), size, size, `${size} hàng`) });
  const r = await askAI({
    system: SYSTEM, schema, temperature: 0.7,
    prompt: `Vẽ một nhân vật pixel art ${size}x${size} nhìn nghiêng (quay mặt sang phải) theo mô tả: "${desc}".\n`
      + `Trả về palette (tối đa 12 màu, màu đầu nên là viền tối) và ${size} hàng, mỗi hàng đúng ${size} ký tự: "." = trong suốt, "0"-"9","a","b" = chỉ số màu trong palette.\n`
      + `Nhân vật đứng chạm đáy khung, có viền tối, đầu to rõ, màu tương phản. Không để trống quá nhiều.${ctx}`,
  });
  const img = new ImageData(size, size);
  const pal = r.palette.map((hex) => {
    const n = parseInt(String(hex).replace('#', '').slice(0, 6), 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
  });
  r.rows.slice(0, size).forEach((rowStr, y) => [...String(rowStr).padEnd(size, '.').slice(0, size)].forEach((ch, x) => {
    const idx = parseInt(ch, 16);
    if (Number.isNaN(idx) || !pal[idx]) return;
    img.data.set(pal[idx], (y * size + x) * 4);
  }));
  return { ...r, image: img };
}

const HEX16 = '0123456789abcdef';
/** Mã hoá hình thành bảng màu (≤ 16 màu) + các hàng ký tự, để AI đọc và sửa. */
export function encodePixels(img) {
  const pal = [];
  const rows = [];
  const d = img.data;
  for (let y = 0; y < img.height; y++) {
    let line = '';
    for (let x = 0; x < img.width; x++) {
      const i = (y * img.width + x) * 4;
      if (d[i + 3] < 128) {
        line += '.';
        continue;
      }
      const rgb = [d[i], d[i + 1], d[i + 2]];
      let k = pal.findIndex((c) => c[0] === rgb[0] && c[1] === rgb[1] && c[2] === rgb[2]);
      if (k < 0 && pal.length < 16) k = pal.push(rgb) - 1;
      if (k < 0) k = pal.reduce((best, c, j) => ((c[0] - rgb[0]) ** 2 + (c[1] - rgb[1]) ** 2 + (c[2] - rgb[2]) ** 2 < (pal[best][0] - rgb[0]) ** 2 + (pal[best][1] - rgb[1]) ** 2 + (pal[best][2] - rgb[2]) ** 2 ? j : best), 0);
      line += HEX16[k];
    }
    rows.push(line);
  }
  return { palette: pal.map((c) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`), rows };
}
const decodePixels = (palette, rows, w, hh) => {
  const img = new ImageData(w, hh);
  const pal = palette.map((hex) => {
    const n = parseInt(String(hex).replace('#', '').slice(0, 6), 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
  });
  rows.slice(0, hh).forEach((line, y) => [...String(line).padEnd(w, '.').slice(0, w)].forEach((ch, x) => {
    const idx = HEX16.indexOf(ch.toLowerCase());
    if (idx >= 0 && pal[idx]) img.data.set(pal[idx], (y * w + x) * 4);
  }));
  return img;
};
const PIXEL_KINDS = {
  character: 'một nhân vật nhìn nghiêng (quay mặt sang phải), đứng chạm đáy khung, đầu to rõ',
  monster: 'một quái vật / kẻ địch nhìn nghiêng (quay mặt sang phải), chạm đáy khung',
  part: 'một phụ kiện để mặc lên nhân vật 16x16 (mũ ở trên đầu: hàng 0-6; áo ở giữa: hàng 6-12; vũ khí cầm ở tay phải: cột 10-15; khiên ở tay trái). Chỉ vẽ phụ kiện, phần còn lại trong suốt',
  object: 'một đồ vật / trang trí bản đồ (cây, đuốc, rương, cột...), chạm đáy khung',
};
/**
 * AI vẽ pixel art. kind: character | monster | part | object. base: hình hiện có (ImageData) để AI sửa theo yêu cầu.
 * Trả về { name, image } - hình sửa tay tiếp được trong Xưởng nhân vật.
 */
export async function aiPixel(desc, { size = 16, kind = 'character', base = null } = {}) {
  const w = base ? base.width : size;
  const hh = base ? base.height : size;
  const schema = obj({ name: str('Tên ngắn cho hình'), palette: arr(str('Màu #rrggbb'), 2, 16), rows: arr(str(`Đúng ${w} ký tự`), hh, hh, `${hh} hàng`) });
  const enc = base ? encodePixels(base) : null;
  const r = await askAI({
    system: SYSTEM, schema, temperature: base ? 0.4 : 0.75,
    prompt: (base
      ? `Đây là hình pixel art ${w}x${hh} hiện có.\nBảng màu: ${JSON.stringify(enc.palette)}\nCác hàng:\n${enc.rows.join('\n')}\n\nHãy SỬA hình theo yêu cầu: "${desc}". Giữ nguyên những phần không được nhắc tới, giữ phong cách và kích thước.\n`
      : `Vẽ pixel art ${w}x${hh}: ${PIXEL_KINDS[kind] ?? PIXEL_KINDS.character}. Mô tả: "${desc}".\n`)
      + `Trả về palette (tối đa 16 màu, nên có màu viền tối) và ${hh} hàng, mỗi hàng đúng ${w} ký tự: "." = trong suốt, "0"-"9","a"-"f" = chỉ số màu trong palette. Có viền tối, đánh bóng sáng trên-trái, màu tương phản.`,
  });
  return { name: r.name, image: decodePixels(r.palette, r.rows, w, hh) };
}

/** Chỉ số chuẩn của game: sát thương trung bình vũ khí ban đầu, máu nhân vật, máu quái thường. */
export function balanceInfo(project) {
  const w = project.weapons[project.hero.startWeapon];
  const hit = w?.combo?.length ? w.combo.reduce((n, st) => n + (st.damage || 0), 0) / w.combo.length : 12;
  const normal = Object.values(project.enemies).filter((e) => ARCHETYPES[e.archetype]?.role !== 'boss').map((e) => e.hp).sort((a, b) => a - b);
  return { hit, heroHp: project.hero.hp, typicalHp: normal[Math.floor(normal.length / 2)] ?? 30 };
}
/** Kẻ địch mới (dữ liệu dự án) từ kết quả AI - chỉ số được cân bằng lại theo game. */
export function enemyFromAi(project, r, assetId) {
  const role = r.role === 'hero' ? 'ground' : r.role;
  const want = role === 'boss' ? 'boss' : role;
  const arch = Object.entries(ARCHETYPES).find(([, a]) => a.genre === project.genre && a.role === want)?.[0] ?? Object.keys(ARCHETYPES).find((k) => ARCHETYPES[k].genre === project.genre);
  const { hit, heroHp } = balanceInfo(project);
  const clamp = (v, lo, hi) => Math.round(Math.max(lo, Math.min(hi, Number(v) || lo)));
  // thường: 2-10 nhát kiếm ban đầu; trùm: 30-60 nhát. Sát thương: chịu được ít nhất 4 đòn (trùm 3 đòn).
  const hp = role === 'boss' ? clamp(r.hp, hit * 30, hit * 60) : clamp(r.hp, hit * 2, hit * (role === 'heavy' ? 10 : 7));
  const damage = clamp(r.damage, 3, heroHp / (role === 'boss' ? 4 : 5));
  return { archetype: arch, asset: assetId, sprite: 123, tint: '#ffffff', name: r.name, hp, damage, speed: clamp(r.speed, 20, 110), aggro: role === 'ranged' ? 210 : 160, ash: role === 'boss' ? 25 : role === 'heavy' ? 3 : 1, gold: role === 'boss' ? [60, 100] : [2, 6] };
}

// ---------------------------------------------------------------- 3. tạo vùng đất
export async function aiBiome(project, desc) {
  const normal = Object.entries(project.enemies).filter(([, e]) => ARCHETYPES[e.archetype]?.role !== 'boss');
  const bosses = Object.entries(project.enemies).filter(([, e]) => ARCHETYPES[e.archetype]?.role === 'boss');
  const schema = obj({
    name: str('Tên vùng đất'), description: str('Mô tả không khí 1 câu'),
    theme: str('Bộ chủ đề hợp nhất', { enum: Object.keys(THEMES) }),
    hue: int('Xoay màu -180..180 (0 = giữ màu gốc)', -180, 180), sat: num('Độ đậm 0.3-1.6', 0.3, 1.6), bright: num('Độ sáng 0.5-1.3', 0.5, 1.3),
    music: str('Nhạc', { enum: ['minor', 'dorian', 'phrygian'] }),
    density: num('Mật độ kẻ địch 0.2-0.9', 0.2, 0.9), difficulty: num('Độ khó 0.6-3', 0.6, 3), size: int('Độ dài 3-9', 3, 9),
    enemies: arr(obj({ id: str('Kẻ địch', { enum: normal.map(([id]) => id) }), weight: int('Tỉ lệ 1-6', 1, 6) }), 1, 6),
    boss: str('Trùm của vùng hoặc none', { enum: ['none', ...bosses.map(([id]) => id)] }),
  });
  const r = await askAI({
    system: SYSTEM, schema,
    prompt: `Game "${project.name}" (${project.description}). Thiết kế một vùng đất mới theo mô tả: "${desc}".\n`
      + `Bộ chủ đề: ${Object.entries(THEMES).map(([k, t]) => `${k} = ${t.name}: ${t.desc}`).join('; ')}.\n`
      + `Kẻ địch có sẵn: ${normal.map(([id, e]) => `${id} = ${e.name}`).join(', ')}. Trùm: ${bosses.map(([id, e]) => `${id} = ${e.name}`).join(', ') || 'không có'}.`,
  });
  const theme = THEMES[r.theme] ?? THEMES.dungeon;
  return {
    spec: r,
    biome: {
      id: `vung-ai-${Date.now().toString(36)}`, name: r.name, theme: project.genre === 'topdown' ? undefined : r.theme,
      tint: { hue: r.hue, sat: r.sat, bright: r.bright }, sky: theme.sky ?? '#0c0814', cols: r.size,
      enemies: Object.fromEntries(r.enemies.map((e) => [e.id, e.weight])), density: r.density, scale: Number(r.difficulty.toFixed(2)),
      boss: r.boss !== 'none' ? r.boss : null, music: { root: 45, mode: r.music },
    },
  };
}

// ---------------------------------------------------------------- 4. luật chơi mới
export async function aiRules(desc) {
  const schema = obj({
    name: str('Tên kiểu chơi'), explanation: str('Giải thích ngắn cách chơi cho người chơi'),
    goal: str('Kiểu chơi mỗi vùng', { enum: Object.keys(GOALS).filter((k) => k !== 'boss') }), goalValue: int('Con số của kiểu chơi (giây / số quái / vàng)', 5, 300),
    gravity: num('Trọng lực', 0.3, 2), heroSpeed: num('Tốc độ nhân vật', 0.5, 2), enemySpeed: num('Tốc độ kẻ địch', 0.3, 2.5), enemyHp: num('Máu kẻ địch', 0.3, 4), enemyDamage: num('Sát thương kẻ địch', 0, 4),
    goldMul: num('Vàng rơi', 0, 5), lifesteal: int('Hồi máu khi hạ quái', 0, 30), regen: num('Tự hồi máu mỗi giây', 0, 10),
    hardcore: { type: 'boolean' }, explode: { type: 'boolean' }, darkness: { type: 'boolean' },
    triggers: arr(obj({ when: str('Sự kiện', { enum: Object.keys(TRIGGER_EVENTS) }), every: int('Cứ N lần (hoặc mỗi N giây nếu timer)', 1, 120), do: str('Hành động', { enum: Object.keys(TRIGGER_ACTIONS) }), value: int('Giá trị', 0, 200), text: str('Nội dung thông báo (chỉ khi do=toast)') }), 0, 6),
  });
  return askAI({
    system: SYSTEM, schema,
    prompt: `Nghĩ ra luật chơi độc đáo, cân bằng cho game hành động pixel theo mô tả: "${desc}".\n`
      + `Sự kiện: ${Object.entries(TRIGGER_EVENTS).map(([k, v]) => `${k}=${v}`).join(', ')}. Hành động: ${Object.entries(TRIGGER_ACTIONS).map(([k, v]) => `${k}=${v.name}`).join(', ')}.\n`
      + 'Giữ các hệ số gần 1 nếu không cần đổi. Không dùng hành động "win" với sự kiện area / timer.',
  });
}

// ---------------------------------------------------------------- 5. viết cốt truyện cho cả chiến dịch
export async function aiStory(project, direction = '') {
  const stages = project.campaign.chapters.flatMap((c, ci) => c.stages.map((s) => ({ id: s.id, chapter: ci + 1, name: s.name, goal: s.objective.type, boss: project.enemies[project.biomes.find((b) => b.id === s.biome)?.boss]?.name ?? null })));
  const schema = obj({ intro: str('Lời mở đầu 1-3 câu'), stages: arr(obj({ id: str('Mã màn', { enum: stages.map((s) => s.id) }), before: arr(LINE, 1, 4), after: arr(LINE, 1, 3) }), stages.length, stages.length) });
  return askAI({
    system: SYSTEM, schema,
    prompt: `Viết cốt truyện liền mạch cho game "${project.name}". Nhân vật chính: ${project.hero.name}. Bối cảnh: ${project.description}.\n`
      + `${direction ? `Hướng câu chuyện mong muốn: ${direction}.\n` : ''}`
      + `Các màn theo thứ tự (JSON): ${JSON.stringify(stages)}.\nMỗi màn có lời thoại trước khi vào và sau khi thắng; màn có trùm thì trùm lên tiếng. Câu chuyện có mở đầu, cao trào, kết thúc.`,
  });
}

// ---------------------------------------------------------------- 6. cố vấn thiết kế
const TABS = ['project', 'sprite', 'rooms', 'biomes', 'enemies', 'campaign', 'weapons', 'upgrades', 'rules', 'assets'];
export async function aiReview(project) {
  const issues = checkProject(project).map((i) => `${i.level}: ${i.text}`);
  const summary = {
    name: project.name, genre: project.genre, description: project.description,
    hero: { hp: project.hero.hp, speed: project.hero.speed, flasks: project.hero.flasks },
    biomes: project.biomes.map((b) => ({ name: b.name, theme: b.theme, enemies: Object.keys(b.enemies).length, density: b.density, difficulty: b.scale, boss: Boolean(b.boss) })),
    enemies: Object.values(project.enemies).map((e) => ({ name: e.name, type: e.archetype, hp: e.hp, damage: e.damage })),
    weapons: Object.values(project.weapons).map((w) => w.name), campaign: project.campaign?.enabled ? project.campaign.chapters.map((c) => ({ chapter: c.name, stages: c.stages.map((s) => s.objective.type) })) : 'tắt',
    rules: project.rules, issues,
  };
  const schema = obj({ score: int('Điểm tổng thể', 1, 10), summary: str('Nhận xét chung 2 câu'), strengths: arr(str('Điểm mạnh'), 1, 4), improvements: arr(obj({ title: str('Việc nên làm'), detail: str('Cách làm cụ thể trong TG Studio'), tab: str('Tab cần mở', { enum: TABS }) }), 2, 6) });
  return askAI({ system: SYSTEM, schema, temperature: 0.5, prompt: `Đánh giá thiết kế game sau như một nhà thiết kế game chuyên nghiệp, góp ý cụ thể để game hay, hợp lý, cân bằng hơn:\n${JSON.stringify(summary)}` });
}

// ---------------------------------------------------------------- 7. hỏi đáp
export async function aiChat(question, project, guideText) {
  return askAI({
    system: `${SYSTEM} Trả lời ngắn gọn (tối đa 8 câu), từng bước cụ thể, nhắc đúng tên tab trong TG Studio.\nHướng dẫn sử dụng TG Studio:\n${guideText.slice(0, 12000)}`,
    prompt: `Game đang làm: "${project.name}" (${GENRES[project.genre]}).\nCâu hỏi: ${question}`,
    temperature: 0.4,
  });
}

// ---------------------------------------------------------------- 8. thiết kế thể loại game
export async function aiGenre(desc, project) {
  const schema = obj({
    genreName: str('Tên thể loại ngắn gọn, ví dụ "Sinh tồn bóng đêm"'), pitch: str('Mô tả cách chơi 1-2 câu cho người chơi'),
    view: str('Góc nhìn hợp nhất', { enum: Object.keys(GENRES) }),
    goal: str('Kiểu chơi mỗi vùng', { enum: Object.keys(GOALS).filter((k) => k !== 'boss') }), goalValue: int('Con số của kiểu chơi (giây / số quái / vàng)', 5, 300),
    gravity: num('Trọng lực (chỉ màn hình ngang)', 0.3, 2), heroSpeed: num('Tốc độ nhân vật', 0.5, 2), enemySpeed: num('Tốc độ kẻ địch', 0.3, 2.5), enemyHp: num('Máu kẻ địch', 0.3, 4), enemyDamage: num('Sát thương kẻ địch', 0.2, 4),
    goldMul: num('Vàng rơi', 0, 5), lifesteal: int('Hồi máu khi hạ quái', 0, 30), regen: num('Tự hồi máu mỗi giây', 0, 10),
    hardcore: { type: 'boolean' }, explode: { type: 'boolean' }, darkness: { type: 'boolean' },
    triggers: arr(obj({ when: str('Sự kiện', { enum: Object.keys(TRIGGER_EVENTS) }), every: int('Cứ N lần (hoặc mỗi N giây nếu timer)', 1, 120), do: str('Hành động', { enum: Object.keys(TRIGGER_ACTIONS) }), value: int('Giá trị', 0, 200), text: str('Nội dung thông báo (chỉ khi do=toast)') }), 0, 5),
    hero: obj({ hp: int('Máu nhân vật', 20, 400), speed: int('Tốc độ chạy', 80, 260), jump: int('Lực nhảy (màn hình ngang)', 260, 560), doubleJump: { type: 'boolean' } }),
    tips: arr(str('Gợi ý thiết kế ngắn cho người làm game'), 1, 3),
  });
  return askAI({
    system: SYSTEM, schema,
    prompt: `Người làm game muốn tạo thể loại game sau: "${desc}".\nGame hiện tại: "${project.name}" (${GENRES[project.genre]}).\n`
      + `Thiết kế thể loại phù hợp với engine: góc nhìn (${Object.entries(GENRES).map(([k, v]) => `${k} = ${v}`).join('; ')}), kiểu chơi (${Object.entries(GOALS).map(([k, g]) => `${k} = ${g.name}: ${g.desc}`).join('; ')}).\n`
      + `Sự kiện: ${Object.entries(TRIGGER_EVENTS).map(([k, v]) => `${k}=${v}`).join(', ')}. Hành động: ${Object.entries(TRIGGER_ACTIONS).map(([k, v]) => `${k}=${v.name}`).join(', ')}.\n`
      + 'Giữ hệ số gần 1 nếu không cần đổi; game phải công bằng, chơi được. Không dùng hành động "win" với sự kiện area / timer.',
  });
}

// ---------------------------------------------------------------- 9. thông số bản đồ từ mô tả
export async function aiMap(desc, project, biome) {
  const td = project.genre === 'topdown';
  const mech = obj({
    signs: arr(str('Lời nhắn trên biển báo, ngắn, tiếng Việt'), 0, 4, 'Biển báo hướng dẫn / cốt truyện'),
    springs: int('Số bệ nhún', 0, 6), lava: { type: 'boolean', description: 'Có dung nham' }, water: { type: 'boolean', description: 'Có nước' },
    vault: { type: 'boolean', description: 'Kho báu bị khối chắn, gạt công tắc để mở' }, lockedExit: { type: 'boolean', description: 'Cổng ra bị khoá, phải tìm chìa khoá' },
    teleporters: { type: 'boolean', description: 'Có cặp cổng dịch chuyển' }, platforms: int('Số bục di chuyển (chỉ màn hình ngang)', 0, 6),
    ladders: { type: 'boolean', description: 'Có thang leo (chỉ màn hình ngang)' }, crumble: { type: 'boolean', description: 'Có gạch vỡ (chỉ màn hình ngang)' },
  });
  const schema = td
    ? obj({ name: str('Tên khu vực'), notes: str('Mô tả ngắn bản đồ'), width: int('Rộng (ô)', 30, 120), height: int('Cao (ô)', 20, 80), style: str('Kiểu', { enum: ['rooms', 'maze', 'arena', 'cave'] }), roomSize: str('Cỡ phòng', { enum: ['small', 'medium', 'large'] }), enemies: int('Số quái', 0, 40), chests: int('Số rương', 0, 10), coins: int('Số xu', 0, 40), mechanics: mech })
    : obj({ name: str('Tên khu vực'), notes: str('Mô tả ngắn bản đồ'), length: int('Dài (ô)', 40, 200), height: int('Cao (ô)', 14, 42), hills: num('Độ gồ ghề địa hình 0-1', 0, 1), platforms: num('Mật độ bục gỗ 0-1', 0, 1), spikes: num('Mật độ hố gai 0-1', 0, 1), ceiling: { type: 'boolean' }, enemies: int('Số quái', 0, 40), chests: int('Số rương', 0, 10), coins: int('Số xu', 0, 40), mechanics: mech });
  return askAI({
    system: SYSTEM, schema, temperature: 0.7,
    prompt: `Thiết kế thông số bản đồ ${td ? 'nhìn từ trên (hầm ngục)' : 'màn hình ngang (đi cảnh)'} cho vùng "${biome.name}" của game "${project.name}" theo mô tả: "${desc}".\n`
      + (td ? 'Kiểu: rooms = nhiều phòng nối hành lang, maze = mê cung, arena = một sảnh lớn có cột, cave = hang động tự nhiên.' : 'Chiều cao lớn (30-42) = leo tháp nhiều tầng; ceiling = có trần (hang). Cân bằng: không quá nhiều gai, đủ chỗ nghỉ.')
      + '\nmechanics: chọn cơ chế hợp với mô tả (câu đố công tắc, chìa khoá, nước, dung nham...). Mô tả không nhắc tới thì dùng ít cơ chế; luôn có 1-2 biển báo dẫn đường.',
  });
}
