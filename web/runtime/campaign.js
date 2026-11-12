// Chế độ chiến dịch chinh phục: danh sách màn, mở khoá dần, sao đánh giá, kinh nghiệm và cấp độ nhân vật.
import { project } from './project.js';
import { save } from './save.js';

export const campaign = () => (project().campaign?.enabled ? project().campaign : null);
export const leveling = () => project().leveling ?? { enabled: false };

/** Mọi màn theo thứ tự chơi, kèm chỉ số chương. */
export function stages() {
  const c = campaign();
  if (!c) return [];
  return c.chapters.flatMap((ch, ci) => ch.stages.map((s, si) => ({ ...s, chapter: ci, chapterName: ch.name, index: si })));
}
export const stageById = (id) => stages().find((s) => s.id === id) ?? null;
export const biomeIndexOf = (stage) => Math.max(0, project().biomes.findIndex((b) => b.id === stage.biome));
export const starsOf = (id) => save.campaign.stars[id] ?? 0;
/** Màn đầu luôn mở; màn sau mở khi màn trước đã qua (≥ 1 sao). */
export function isUnlocked(id) {
  const list = stages();
  const i = list.findIndex((s) => s.id === id);
  return i === 0 || (i > 0 && starsOf(list[i - 1].id) > 0);
}
export function nextStage(id) {
  const list = stages();
  return list[list.findIndex((s) => s.id === id) + 1] ?? null;
}
export const totalStars = () => stages().reduce((n, s) => n + starsOf(s.id), 0);

/** Cấp độ từ tổng kinh nghiệm: lên cấp n cần 60·n kinh nghiệm. */
export function levelInfo(xp = save.campaign.xp) {
  const max = leveling().maxLevel ?? 20;
  let level = 1;
  let need = 60;
  let rest = xp;
  while (rest >= need && level < max) {
    rest -= need;
    level++;
    need = 60 * level;
  }
  return { level, into: rest, need, max };
}
/** Thưởng chỉ số theo cấp (chỉ khi bật lên cấp). */
export function levelBonus() {
  const L = leveling();
  if (!L.enabled) return { hp: 0, dmg: 1 };
  const { level } = levelInfo();
  return { hp: (level - 1) * (L.hpPerLevel ?? 8), dmg: 1 + (level - 1) * (L.dmgPerLevel ?? 0.05) };
}
/** Kinh nghiệm khi hạ một kẻ địch. */
export const xpFor = (def, boss) => Math.round((def.ash ?? 1) * 4 + (def.hp ?? 20) / 10 + (boss ? 60 : 0));

/** Sao: 1 = qua màn, +1 nếu dùng tối đa 1 bình máu, +1 nếu xong trong thời gian chuẩn. */
export function starsFor(stage, { flasksUsed, time }) {
  return 1 + (flasksUsed <= 1 ? 1 : 0) + (time <= (stage.par ?? 180) ? 1 : 0);
}

/** Mô tả mục tiêu màn. */
export function objectiveText(o) {
  if (!o || o.type === 'exit') return 'Tìm cổng ra';
  if (o.type === 'boss') return 'Hạ trùm';
  if (o.type === 'kills') return `Hạ ${o.count} kẻ địch rồi tới cổng ra`;
  return 'Tìm cổng ra';
}
