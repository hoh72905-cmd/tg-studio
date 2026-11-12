// Kiểm tra dự án: lỗi làm game hỏng / không thắng được, chỗ phi logic, độ khó mất cân bằng.
// Mỗi mục: { level: 'error' | 'warn' | 'tip', tab, text } - tab là nơi sửa trong trình biên tập.
import { ARCHETYPES } from '../runtime/defaults.js';
import { LIBRARY_BY_ID } from '../runtime/library.js';
import { checkMap } from './mapdraw.js';

const hasImage = (p, id) => Boolean(p.assets?.[id] || (String(id).startsWith('lib:') && LIBRARY_BY_ID[id.slice(4)]));

const count = (grid, re) => (grid.join('').match(re) ?? []).length;

export function checkProject(p) {
  const out = [];
  const add = (level, tab, text) => out.push({ level, tab, text });
  const td = p.genre === 'topdown';
  const hero = p.hero;

  // ---- game & nhân vật
  if (!String(p.name ?? '').trim()) add('warn', 'project', 'Game chưa có tên.');
  if (!(hero.hp > 0)) add('error', 'project', 'Máu nhân vật chính phải lớn hơn 0, không thì vừa vào đã thua.');
  if (hero.speed < 60) add('warn', 'project', `Tốc độ chạy ${hero.speed} rất chậm (mặc định 140-150): người chơi khó né đòn.`);
  if (!td && hero.jump < 300) add('warn', 'project', `Lực nhảy ${hero.jump} thấp: nhân vật có thể không leo nổi bục cao 3 ô trong phòng mẫu (nên ≥ 330).`);
  if (!p.weapons[hero.startWeapon]) add('error', 'project', 'Vũ khí ban đầu không tồn tại.');
  if (!p.skills[hero.startSkill]) add('error', 'project', 'Kỹ năng ban đầu không tồn tại.');

  // ---- vũ khí & kỹ năng
  for (const [id, w] of Object.entries(p.weapons)) {
    if (!w.combo?.length) add('error', 'weapons', `Vũ khí "${w.name}" chưa có đòn đánh nào.`);
    else if (w.combo.every((s) => !(s.damage > 0))) add('error', 'weapons', `Vũ khí "${w.name}" không gây sát thương (mọi đòn = 0).`);
    for (const [i, s] of (w.combo ?? []).entries()) {
      if (s.range < 14) add('warn', 'weapons', `"${w.name}" đòn ${i + 1}: tầm đánh ${s.range} quá ngắn, khó trúng.`);
      if (s.speed < 0.5) add('warn', 'weapons', `"${w.name}" đòn ${i + 1}: tốc độ ${s.speed} rất chậm, người chơi dễ bị đánh trước.`);
    }
    if (!w.name?.trim()) add('warn', 'weapons', `Vũ khí "${id}" chưa có tên.`);
  }
  for (const s of Object.values(p.skills)) {
    if (!(s.damage > 0)) add('warn', 'weapons', `Kỹ năng "${s.name}" không gây sát thương.`);
    if (s.cooldown < 0.25) add('warn', 'weapons', `Kỹ năng "${s.name}" hồi chiêu ${s.cooldown}s: bấm liên tục được, quá mạnh.`);
  }

  // ---- kẻ địch
  const roleOf = (e) => ARCHETYPES[e.archetype]?.role;
  for (const [id, e] of Object.entries(p.enemies)) {
    const arch = ARCHETYPES[e.archetype];
    if (!arch) add('error', 'enemies', `"${e.name}": kiểu hành vi không hợp lệ.`);
    else if (arch.genre !== p.genre) add('error', 'enemies', `"${e.name}" dùng kiểu hành vi của thể loại khác - chọn lại "Kiểu hành vi".`);
    if (!(e.hp > 0)) add('error', 'enemies', `"${e.name}": máu phải lớn hơn 0.`);
    if (e.gold && e.gold[0] > e.gold[1]) add('warn', 'enemies', `"${e.name}": vàng ít nhất lớn hơn vàng nhiều nhất.`);
    if (e.damage <= 0 && arch?.role !== 'boss') add('tip', 'enemies', `"${e.name}" không gây sát thương - chỉ là bao cát.`);
    if (e.asset && !hasImage(p, e.asset)) add('warn', 'enemies', `"${e.name}" dùng hình đã bị xoá.`);
    const used = p.biomes.some((b) => b.boss === id || (b.enemies?.[id] ?? 0) > 0);
    if (!used) add('tip', arch?.role === 'boss' ? 'biomes' : 'biomes', `"${e.name}" chưa xuất hiện ở vùng đất nào${arch?.role === 'boss' ? ' (chọn làm "Trùm cuối vùng")' : ''}.`);
  }

  // ---- vùng đất
  if (!p.biomes.length) add('error', 'biomes', 'Game cần ít nhất một vùng đất.');
  const last = p.biomes.at(-1);
  if (last && !last.boss) add('tip', 'biomes', `Vùng cuối "${last.name}" không có trùm: người chơi thắng ngay khi qua cổng ra. Thêm trùm để kết thúc kịch tính hơn.`);
  for (const [i, b] of p.biomes.entries()) {
    const pool = Object.entries(b.enemies ?? {}).filter(([id, w]) => w > 0 && p.enemies[id] && roleOf(p.enemies[id]) !== 'boss');
    if (!pool.length && b.density > 0) add('warn', 'biomes', `Vùng ${i + 1} "${b.name}" chưa chọn kẻ địch nào (mục "Kẻ địch xuất hiện") - vùng sẽ trống.`);
    if (b.boss && roleOf(p.enemies[b.boss] ?? {}) !== 'boss') add('error', 'biomes', `Vùng "${b.name}": trùm phải là kẻ địch có kiểu hành vi "Trùm".`);
    if (!td && pool.length) {
      const roles = new Set(pool.map(([id]) => roleOf(p.enemies[id])));
      if (!roles.has('ground') && !roles.has('heavy')) add('warn', 'biomes', `Vùng "${b.name}" không có kẻ địch mặt đất: các chỗ đặt "e"/"b" trong phòng sẽ bỏ trống.`);
    }
    if (i > 0 && b.scale < p.biomes[i - 1].scale) add('tip', 'biomes', `Vùng ${i + 1} dễ hơn vùng ${i} (độ khó ${b.scale} < ${p.biomes[i - 1].scale}). Thường game khó dần về sau.`);
  }

  // ---- bản đồ vẽ tay
  for (const b of p.biomes) {
    if (!b.useMap || !b.map) continue;
    for (const [lv, text] of checkMap(p, b)) add(lv === 'error' && /đường/.test(text) ? 'error' : 'warn', 'rooms', `Bản đồ vẽ tay "${b.name}": ${text}`);
  }

  // ---- phòng (thể loại màn hình ngang)
  if (!td) {
    for (const r of p.rooms) {
      const name = `Phòng "${r.name || r.id}"`;
      const g = r.grid;
      if (r.kind === 'start' && count(g, /P/g) !== 1) add('error', 'rooms', `${name}: phòng xuất phát cần đúng 1 điểm xuất phát (P).`);
      if ((r.kind === 'exit' || r.kind === 'boss') && !count(g, /D/g)) add('error', 'rooms', `${name}: cần 1 cổng ra (D), không thì người chơi kẹt lại.`);
      if (r.kind === 'boss' && !count(g, /B/g)) add('error', 'rooms', `${name}: phòng trùm cần vị trí trùm (B).`);
      if (r.kind === 'combat' && !/[ebaf]/.test(g.join(''))) add('warn', 'rooms', `${name}: phòng chiến đấu chưa có kẻ địch.`);
      if (r.biomes !== 'all' && !(r.biomes ?? []).length) add('warn', 'rooms', `${name} không thuộc vùng đất nào nên không bao giờ xuất hiện.`);
      const floor = g[13] ?? '';
      if (!floor.includes('#') && !g[12]?.includes('#')) add('warn', 'rooms', `${name}: hai hàng dưới cùng không có tường - người chơi có thể rơi khỏi màn.`);
    }
  }

  // ---- lò rèn
  for (const up of p.upgrades) {
    if (up.unlock && !p.weapons[up.unlock] && !p.skills[up.unlock]) add('error', 'upgrades', `Nâng cấp "${up.name}" mở khoá thứ không còn tồn tại.`);
    if (up.cost?.some((c) => c < 0)) add('error', 'upgrades', `Nâng cấp "${up.name}" có giá âm.`);
    if (up.unlock && (up.unlock === hero.startWeapon || up.unlock === hero.startSkill)) add('tip', 'upgrades', `"${up.name}" mở khoá thứ người chơi đã có từ đầu.`);
  }

  // ---- chiến dịch chinh phục
  const camp = p.campaign;
  if (camp?.enabled) {
    const all = camp.chapters.flatMap((ch) => ch.stages.map((st) => ({ ch, st })));
    if (!all.length) add('error', 'campaign', 'Chiến dịch đang bật nhưng chưa có màn nào - thêm màn hoặc tắt chiến dịch.');
    for (const ch of camp.chapters) if (!ch.stages.length) add('warn', 'campaign', `Chương "${ch.name}" chưa có màn nào.`);
    for (const { st } of all) {
      const b = p.biomes.find((x) => x.id === st.biome);
      if (!b) add('error', 'campaign', `Màn "${st.name}" dùng vùng đất không tồn tại.`);
      else {
        if (st.objective.type === 'boss' && !b.boss) add('error', 'campaign', `Màn "${st.name}" có mục tiêu "Hạ trùm" nhưng vùng "${b.name}" không có trùm - người chơi không thể thắng.`);
        if (st.objective.type === 'kills' && !(b.density > 0)) add('error', 'campaign', `Màn "${st.name}" cần hạ kẻ địch nhưng vùng "${b.name}" có mật độ kẻ địch = 0.`);
        if (st.objective.type === 'collect' && st.objective.count > 150) add('warn', 'campaign', `Màn "${st.name}" cần ${st.objective.count} vàng - có thể không đủ vàng trong màn.`);
        if (st.objective.type === 'kills' && st.objective.count > 30) add('warn', 'campaign', `Màn "${st.name}" cần hạ ${st.objective.count} kẻ địch - có thể nhiều hơn số kẻ địch trong màn (game sẽ tự giảm xuống).`);
      }
      if (st.par < 30) add('warn', 'campaign', `Màn "${st.name}": thời gian chuẩn ${st.par} giây quá ngắn để đạt 3 sao.`);
      if (!st.before.length && st === all[0]?.st) add('tip', 'campaign', 'Màn đầu tiên chưa có lời thoại mở đầu - thêm vài câu để người chơi hiểu cốt truyện (nút 💡).');
    }
    const ids = all.map(({ st }) => st.id);
    if (new Set(ids).size !== ids.length) add('error', 'campaign', 'Có hai màn trùng mã - xoá và tạo lại một màn.');
    if (all.length && all.at(-1).st.objective.type !== 'boss') add('tip', 'campaign', 'Màn cuối chiến dịch chưa phải trận đánh trùm - kết thúc bằng trùm sẽ kịch tính hơn.');
  }

  // ---- luật chơi sáng tạo
  const R = p.rules;
  if (R) {
    if (R.goal === 'collect' && R.goalValue > 150) add('warn', 'rules', `Kiểu chơi "Thu thập" cần ${R.goalValue} vàng mỗi vùng - có thể không đủ vàng rơi ra. Tăng "Vàng rơi ra" hoặc giảm số vàng.`);
    if (R.goal === 'timeattack' && R.goalValue < 30) add('warn', 'rules', `Đua thời gian chỉ ${R.goalValue} giây - người chơi khó kịp tới cổng ra.`);
    if (R.goal === 'survive' && R.goalValue > 300) add('tip', 'rules', `Sinh tồn ${R.goalValue} giây mỗi vùng khá dài - người chơi có thể mỏi.`);
    if (R.enemyDamage === 0) add('tip', 'rules', 'Kẻ địch không gây sát thương - game không có thử thách.');
    if (R.hardcore && R.regen <= 0 && R.lifesteal <= 0) add('tip', 'rules', 'Chế độ một mạng không có cách hồi máu - rất khó. Cân nhắc thêm hút máu hoặc quy tắc hồi máu.');
    for (const t of R.triggers ?? []) {
      if (t.when === 'timer' && t.do === 'spawn' && (t.every ?? 10) < 5) add('warn', 'rules', 'Quy tắc gọi kẻ địch mỗi dưới 5 giây - màn chơi sẽ ngập quái.');
      if (t.do === 'win' && ['area', 'timer'].includes(t.when) && (t.every ?? 1) <= 3) add('error', 'rules', 'Quy tắc "Hoàn thành vùng ngay" chạy quá sớm - người chơi qua màn mà không cần chơi.');
      if (t.do === 'damage' && t.when === 'hurt') add('warn', 'rules', 'Quy tắc "bị đánh → mất máu" làm mất máu gấp đôi mỗi lần trúng đòn.');
    }
  }

  // ---- cân bằng độ khó (ước lượng)
  const weapon = p.weapons[hero.startWeapon];
  const hit = weapon?.combo?.length ? weapon.combo.reduce((n, s) => n + (s.damage || 0), 0) / weapon.combo.length : 0;
  if (hit > 0) {
    for (const [i, b] of p.biomes.entries()) {
      for (const [id, w] of Object.entries(b.enemies ?? {})) {
        const e = p.enemies[id];
        if (!e || !(w > 0) || roleOf(e) === 'boss') continue;
        const hits = Math.ceil((e.hp * b.scale) / hit);
        if (hits > 15) add('warn', 'enemies', `"${e.name}" ở vùng ${i + 1} cần ~${hits} nhát kiếm ban đầu mới hạ được - quá trâu, người chơi dễ chán.`);
      }
      if (b.boss && p.enemies[b.boss]) {
        const hits = Math.ceil((p.enemies[b.boss].hp * b.scale) / hit);
        if (hits > 120) add('warn', 'enemies', `Trùm "${p.enemies[b.boss].name}" cần ~${hits} nhát kiếm ban đầu - trận đánh sẽ rất dài.`);
      }
    }
  }
  for (const e of Object.values(p.enemies)) {
    if (e.damage > 0 && hero.hp > 0 && hero.hp / e.damage < 3) add('warn', 'enemies', `"${e.name}" hạ nhân vật chính chỉ sau ${Math.ceil(hero.hp / e.damage)} đòn - rất khó.`);
  }
  if (hero.asset && !hasImage(p, hero.asset)) add('warn', 'project', 'Nhân vật chính dùng hình đã bị xoá.');
  return out;
}

export const summary = (issues) => ({
  errors: issues.filter((i) => i.level === 'error').length,
  warns: issues.filter((i) => i.level === 'warn').length,
  tips: issues.filter((i) => i.level === 'tip').length,
});
