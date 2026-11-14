// Lưu tiến trình vĩnh viễn (Tro, nâng cấp, kỷ lục, cài đặt) trong localStorage của trình duyệt.
import { upgradeCost } from './defaults.js';
import { project } from './project.js';

const keyFor = () => `tg-web.save.${project().id}`;

const DEFAULTS = {
  ash: 0,
  upgrades: {},
  best: { biome: 0, kills: 0, wins: 0, runs: 0 },
  campaign: { stars: {}, xp: 0, seen: {} },
  settings: { sfx: 0.7, music: 0.35, shake: true, fill: false },
  pendingBoon: null,
  start: { skill: null, weapon: null },
  quest: null,
};

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(keyFor()) ?? 'null');
    if (raw && typeof raw === 'object') {
      return {
        ...DEFAULTS,
        ...raw,
        upgrades: { ...raw.upgrades },
        best: { ...DEFAULTS.best, ...raw.best },
        campaign: { stars: {}, xp: 0, seen: {}, ...raw.campaign },
        settings: { ...DEFAULTS.settings, ...raw.settings },
        start: { ...DEFAULTS.start, ...raw.start },
      };
    }
  } catch {
    // trình duyệt chặn lưu trữ hoặc dữ liệu hỏng: chơi với dữ liệu mới
  }
  return structuredClone(DEFAULTS);
}

export const save = structuredClone(DEFAULTS);

/** Đọc tiến trình của dự án đang chạy (gọi sau khi đặt dự án). */
export function loadSave() {
  for (const key of Object.keys(save)) delete save[key];
  Object.assign(save, load());
}

export function persist() {
  try {
    localStorage.setItem(keyFor(), JSON.stringify(save));
  } catch {
    // không lưu được (chế độ ẩn danh...) - vẫn chơi tiếp bình thường
  }
}

export const upgradeLevel = (id) => save.upgrades[id] ?? 0;

/** Vũ khí / kỹ năng đã mở khoá (cái mặc định luôn có). */
export function unlockedPool() {
  const p = project();
  const locked = new Set(p.upgrades.filter((u) => u.unlock && !upgradeLevel(u.id)).map((u) => u.unlock));
  return {
    weapons: Object.keys(p.weapons).filter((id) => !locked.has(id)),
    skills: Object.keys(p.skills).filter((id) => !locked.has(id)),
  };
}

export function buyUpgrade(id) {
  const up = project().upgrades.find((u) => u.id === id);
  const level = upgradeLevel(id);
  if (!up || level >= up.max) return false;
  const cost = upgradeCost(up, level);
  if (save.ash < cost) return false;
  save.ash -= cost;
  save.upgrades[id] = level + 1;
  persist();
  return true;
}

export function resetSave() {
  Object.assign(save, structuredClone(DEFAULTS));
  persist();
}
