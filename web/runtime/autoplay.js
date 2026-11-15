// Bot "phá đảo thử" (play.html?autoplay=1, dùng ở trang Cố vấn AI): tự chơi lần lượt các màn để đo độ khó thật.
// Bot đánh thật (chém, kỹ năng, lăn né đòn báo trước, uống bình máu) và chịu sát thương thật; chỉ "đi tắt" tới gần kẻ địch / cổng ra
// thay cho việc tự tìm đường. Mỗi màn ghi lại: qua / gục / hết giờ, thời gian, máu mất, bình máu đã dùng, số kẻ địch đã hạ.
import { input } from './input.js';
import { project } from './project.js';

const post = (msg) => {
  try {
    window.parent.postMessage({ type: 'tg-autoplay', ...msg }, '*');
  } catch {
    // không có trình biên tập
  }
};

/** Danh sách màn sẽ chơi: các màn của chiến dịch (lấy mẫu đều nếu quá nhiều) hoặc lượt chơi tự do qua mọi vùng. */
function plan(maxStages) {
  const p = project();
  if (p.campaign?.enabled) {
    const all = p.campaign.chapters.flatMap((c, ci) => c.stages.map((st, si) => ({ id: st.id, name: `Chương ${ci + 1} · Màn ${si + 1}: ${st.name}` })));
    if (all.length <= maxStages) return all;
    return [...Array(maxStages)].map((_, i) => all[Math.round((i * (all.length - 1)) / (maxStages - 1))]);
  }
  return p.biomes.slice(0, maxStages).map((b, i) => ({ id: null, biome: i, name: `Vùng ${i + 1}: ${b.name}` }));
}

export function runAutoplay(game, scene0, { maxStages = 12, timePer = 30 } = {}) {
  const S = () => game.scene.getScene('game') ?? scene0; // cảnh có thể đổi khi sang vùng khác kiểu bản đồ
  const stages = plan(maxStages);
  const results = [];
  let si = -1;
  let t0 = 0;
  let hp0 = 0;
  let flasks0 = 0;
  let kills0 = 0;
  const free = !project().campaign?.enabled;
  const press = (action, ms = 90) => {
    input.setVirtual(action, true);
    setTimeout(() => input.setVirtual(action, false), ms);
  };
  const record = (outcome) => {
    const run = S().run;
    results.push({
      name: stages[si].name, outcome,
      time: Math.round((performance.now() - t0) / 100) / 10,
      hpLost: Math.max(0, Math.round(hp0 - Math.max(0, run.hp))),
      hpPct: Math.round((Math.max(0, run.hp) / run.maxHp) * 100),
      flasks: Math.max(0, flasks0 - run.flasks),
      kills: run.kills - kills0,
      maxHp: run.maxHp,
    });
    post({ event: 'stage', index: si, total: stages.length, result: results.at(-1) });
  };
  /** Sang màn kế tiếp. fresh = bắt đầu lượt mới (sau khi gục / hết giờ / màn chiến dịch). */
  const next = (fresh = true) => {
    si++;
    for (const a of ['left', 'right', 'up', 'down', 'attack', 'skill', 'roll', 'heal', 'jump']) input.setVirtual(a, false);
    if (si >= stages.length) {
      clearInterval(timer);
      post({ event: 'done', results });
      return;
    }
    const st = stages[si];
    post({ event: 'start', index: si, total: stages.length, name: st.name });
    if (!free) S().startRun(st.id);
    else if (fresh) {
      S().startRun(null, { biome: st.biome ?? 0 });
    }
    input.enabled = true;
    t0 = performance.now();
    hp0 = S().run.hp;
    flasks0 = S().run.flasks;
    kills0 = S().run.kills;
  };
  const timer = setInterval(() => {
    try {
      const s = S();
      if (si < 0) return next();
      if (s.mode === 'rest') {
        record('cleared');
        s.continueRun(null);
        return next(false);
      }
      if (s.mode === 'victory' || s.mode === 'dead') {
        record(s.mode === 'victory' ? 'cleared' : 'died');
        s.quitToMenu();
        return setTimeout(next, 150);
      }
      if (s.mode !== 'playing' || !s.player) return;
      if (performance.now() - t0 > timePer * 1000) {
        record('timeout');
        s.quitToMenu();
        return setTimeout(next, 150);
      }
      const pl = s.player;
      const run = s.run;
      // uống bình máu khi máu thấp
      if (run.hp < run.maxHp * 0.35 && run.flasks > 0 && pl.state === 'normal') press('heal', 60);
      const alive = s.enemies.filter((e) => !e.dead);
      const targets = alive.filter((e) => !e.boss);
      const target = (targets.length ? targets : alive).sort((a, b) => Math.hypot(a.x - pl.x, a.y - pl.y) - Math.hypot(b.x - pl.x, b.y - pl.y))[0];
      if (!target || (!s.lockReason?.() && !targets.length && !alive.some((e) => e.boss))) {
        // hết kẻ địch (hoặc chỉ còn trùm đã hạ): tới cổng ra
        if (!s.lockReason?.()) s.completeBiome();
        return;
      }
      target.active = true;
      const d = Math.hypot(target.x - pl.x, target.y - pl.y);
      if (d > 120) {
        // "đi tắt" tới gần kẻ địch (thay cho tự tìm đường)
        for (const side of [-1, 1]) {
          const x = target.x + side * 22;
          if (!s.solidAt(x, target.y - 4)) {
            pl.body.body.reset(x, target.y - (s.topdown ? 0 : 4));
            break;
          }
        }
        return;
      }
      // quay mặt / ngắm về kẻ địch
      const dir = Math.sign(target.x - pl.x) || 1;
      pl.facing = dir;
      if (s.topdown) {
        pl.aim = Math.atan2(target.y - pl.y, target.x - pl.x);
        pl.lastMouse = -Infinity;
      }
      // lại gần nếu còn xa tầm chém
      if (d > 26) {
        input.setVirtual(dir > 0 ? 'right' : 'left', true);
        input.setVirtual(dir > 0 ? 'left' : 'right', false);
        if (s.topdown) {
          input.setVirtual(target.y > pl.y ? 'down' : 'up', Math.abs(target.y - pl.y) > 8);
          input.setVirtual(target.y > pl.y ? 'up' : 'down', false);
        }
      } else for (const a of ['left', 'right', 'up', 'down']) input.setVirtual(a, false);
      // né đòn đang báo trước
      if (['windup', 'charge', 'aim'].includes(target.state) && d < 60 && Math.random() < 0.5) press('roll', 80);
      else if (d < 40) press('attack', 70);
      if (Math.random() < 0.08) press('skill', 60);
      if (!s.topdown && target.y < pl.y - 30 && Math.random() < 0.2) press('jump', 160);
    } catch (err) {
      post({ event: 'error', message: String(err?.message ?? err) });
    }
  }, 100);
  return () => clearInterval(timer);
}

/**
 * Sàn thử kỹ năng (dự án có meta.lab): nhân vật bất tử, tự quay về hình nộm gần nhất và tung chiêu đều đặn
 * để xem kỹ năng ngay. meta.lab = { ability, trigger (cách nhân vật dùng), every (giây), auto }.
 * Trình biên tập gửi { type: 'tg-lab-cast' } để tung chiêu ngay.
 */
export function runLab(game, scene0) {
  const S = () => game.scene.getScene('game') ?? scene0;
  let last = 0;
  const press = (action, ms = 90) => {
    input.setVirtual(action, true);
    setTimeout(() => input.setVirtual(action, false), ms);
  };
  window.addEventListener('message', (e) => {
    if (e.source === window.parent && e.data?.type === 'tg-lab-cast') last = -Infinity;
  });
  return setInterval(() => {
    const lab = project().meta?.lab;
    const s = S();
    if (!lab) return;
    if (['victory', 'dead', 'rest'].includes(s.mode)) {
      if (s.scene.isPaused()) s.scene.resume();
      s.startRun(null);
      return;
    }
    if (s.mode !== 'playing' || !s.player) return;
    s.run.hp = s.run.maxHp; // không gục khi đang thử
    input.enabled = true;
    const pl = s.player;
    const alive = s.enemies.filter((e) => !e.dead);
    const tgt = alive.sort((a, b) => Math.hypot(a.x - pl.x, a.y - pl.y) - Math.hypot(b.x - pl.x, b.y - pl.y))[0];
    if (tgt) {
      tgt.active = true;
      pl.facing = Math.sign(tgt.x - pl.x) || 1;
      if (s.topdown) {
        pl.aim = Math.atan2(tgt.y - pl.y, tgt.x - pl.x);
        pl.lastMouse = -Infinity;
      }
    }
    if (lab.auto === false && last !== -Infinity) return;
    if (performance.now() - last < (lab.every ?? 1.6) * 1000) return;
    last = performance.now();
    if (lab.trigger === 'key') {
      // tung đúng kỹ năng đang thiết kế (kể cả khi chưa gắn nút nào)
      if (!s.scripts?.castAbility(lab.ability)) {
        if (project().skills[lab.ability]) s.run.skill = lab.ability;
        pl.skillCd = 0;
        pl.useSkill();
      }
    } else if (lab.trigger === 'attack') press('attack', 80);
    else if (lab.trigger === 'jump') press('jump', 120);
    else if (lab.trigger === 'roll') press('roll', 80);
    else if (lab.trigger === 'interact') press('interact', 80);
  }, 100);
}
