// Luật chơi sáng tạo (mục nâng cao): kiểu chơi, chỉnh luật (trọng lực, tốc độ, máu...), quy tắc "Khi ... thì ...".
// Dữ liệu nằm trong project.rules; trình biên tập chỉnh ở tab "🧪 Luật chơi sáng tạo".
import { project } from './project.js';

export const RULE_DEFAULTS = {
  goal: 'exit', // mục tiêu mỗi vùng khi chơi tự do (chiến dịch dùng mục tiêu của từng màn)
  goalValue: 60,
  hardcore: false, // một mạng: không có bình máu
  gravity: 1,
  heroSpeed: 1,
  enemySpeed: 1,
  enemyHp: 1,
  enemyDamage: 1,
  goldMul: 1,
  lifesteal: 0, // máu hồi mỗi lần hạ kẻ địch
  regen: 0, // máu hồi mỗi giây
  explode: false, // kẻ địch nổ khi chết, gây sát thương kẻ địch xung quanh
  darkness: false, // chỉ nhìn thấy quanh nhân vật
  triggers: [],
};
export const rules = () => ({ ...RULE_DEFAULTS, ...(project().rules ?? {}) });

/** Kiểu chơi / mục tiêu (dùng cho cả màn chiến dịch). value: ý nghĩa của con số. */
export const GOALS = {
  exit: { name: 'Tìm cổng ra', desc: 'Khám phá và tới cổng ra (mặc định).', value: null },
  kills: { name: 'Săn quái', desc: 'Hạ đủ số kẻ địch thì cổng mới mở.', value: 'Số kẻ địch' },
  boss: { name: 'Hạ trùm', desc: 'Cổng chỉ mở khi trùm của vùng gục ngã (vùng phải có trùm).', value: null },
  survive: { name: 'Sinh tồn', desc: 'Trụ vững qua từng đợt quái kéo tới; hết giờ cổng mới mở.', value: 'Số giây' },
  collect: { name: 'Thu thập', desc: 'Nhặt đủ vàng trong vùng thì cổng mới mở.', value: 'Số vàng' },
  timeattack: { name: 'Đua thời gian', desc: 'Phải tới cổng ra trước khi hết giờ, không thì thua.', value: 'Giới hạn (giây)' },
};

export const TRIGGER_EVENTS = {
  kill: 'Hạ một kẻ địch',
  boss: 'Hạ trùm',
  gold: 'Nhặt vàng',
  hurt: 'Bị đánh trúng',
  lowhp: 'Máu xuống dưới 30%',
  timer: 'Mỗi N giây',
  area: 'Bắt đầu một vùng',
  switch: 'Gạt công tắc (bản đồ)',
  key: 'Nhặt chìa khoá (bản đồ)',
};
export const TRIGGER_ACTIONS = {
  heal: { name: 'Hồi máu', value: 'Lượng máu' },
  gold: { name: 'Nhận vàng', value: 'Số vàng' },
  spawn: { name: 'Gọi thêm kẻ địch', value: 'Số kẻ địch' },
  speed: { name: 'Chạy nhanh ×1.5 trong 5 giây', value: null },
  shield: { name: 'Bất tử 3 giây', value: null },
  slowmo: { name: 'Chậm thời gian 3 giây', value: null },
  bomb: { name: 'Nổ quanh nhân vật', value: 'Sát thương' },
  damage: { name: 'Mất máu (bẫy)', value: 'Lượng máu' },
  toast: { name: 'Hiện thông báo', value: null, text: true },
  win: { name: 'Hoàn thành vùng ngay', value: null },
};

/** Một vài quy tắc mẫu để người làm game bắt đầu nhanh. */
export const TRIGGER_PRESETS = [
  { name: 'Ma cà rồng', desc: 'Cứ hạ 3 kẻ địch thì hồi 10 máu.', trigger: { when: 'kill', every: 3, do: 'heal', value: 10 } },
  { name: 'Phản đòn', desc: 'Bị đánh trúng thì nổ quanh mình.', trigger: { when: 'hurt', every: 1, do: 'bomb', value: 20 } },
  { name: 'Đợt quái', desc: 'Mỗi 15 giây có thêm 2 kẻ địch.', trigger: { when: 'timer', every: 15, do: 'spawn', value: 2 } },
  { name: 'Thần tốc', desc: 'Nhặt vàng thì chạy nhanh trong 5 giây.', trigger: { when: 'gold', every: 5, do: 'speed', value: 0 } },
  { name: 'Liều mạng', desc: 'Máu dưới 30% thì bất tử 3 giây và chậm thời gian.', trigger: { when: 'lowhp', every: 1, do: 'shield', value: 0 } },
  { name: 'Lời chào', desc: 'Bắt đầu vùng mới thì hiện một câu.', trigger: { when: 'area', every: 1, do: 'toast', value: 0, text: 'Cẩn thận - nơi này đầy cạm bẫy!' } },
];

/** Mô tả mục tiêu cho HUD / bản đồ. */
export function goalText(o) {
  if (!o || o.type === 'exit') return 'Tìm cổng ra';
  const n = o.count ?? o.need;
  return {
    kills: `Hạ ${n} kẻ địch rồi tới cổng ra`,
    boss: 'Hạ trùm',
    survive: `Sống sót ${n} giây`,
    collect: `Nhặt ${n} vàng rồi tới cổng ra`,
    timeattack: `Tới cổng ra trong ${n} giây`,
  }[o.type] ?? 'Tìm cổng ra';
}
