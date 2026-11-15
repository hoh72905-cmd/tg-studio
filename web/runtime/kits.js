// Thư viện tướng: 126 bộ kỹ năng nguyên bản theo phong cách game MOBA (21 hệ nguyên tố × 6 vai trò), mỗi bộ gồm
// 4 chiêu chủ động (K, U, I và chiêu cuối O) + 1 nội tại. Mọi chiêu đều LẮP từ chính các dụng cụ của Xưởng kỹ năng
// (abilities.js) nên lấy về là tháo ra sửa, ghép chiêu của tướng này với tướng khác, trộn thành chiêu mới được.
// Tên tướng / chiêu là tên tự đặt theo hệ + vai trò - không sao chép nhân vật của game nào.
import { cleanAbility, newTool } from './abilities.js';

const T = (t, p = {}) => newTool(t, p);
const D = (base, m) => Math.max(1, Math.round(base * m));

// ---------------------------------------------------------------- 21 hệ: màu, hình, hạt, âm thanh + hiệu ứng riêng khi trúng
// hit(p): hiệu ứng lên mục tiêu trúng, p = 1 (chiêu thường) | 2 (chiêu cuối - mạnh hơn)
const EL = {
  fire: { name: 'Lửa', adj: 'Hoả', low: 'lửa', icon: 'em:🔥', c: '#ff8a3d', c2: '#ffd166', fx: 'fire', snd: 'fire', spr: 'fireball', st: 'st:flame', says: 'đốt cháy mục tiêu', hit: (p) => [T('burn', { dps: 5 * p, sec: 3 })] },
  ice: { name: 'Băng', adj: 'Băng', low: 'băng', icon: 'em:❄', c: '#7ac8ff', c2: '#e8fbff', fx: 'ice', snd: 'ice', spr: 'orb', st: 'st:snow', says: 'làm chậm (chiêu cuối: đóng băng)', hit: (p) => (p < 2 ? [T('slow', { pct: 45, sec: 2 })] : [T('freeze', { sec: 1.3 })]) },
  thunder: { name: 'Sét', adj: 'Lôi', low: 'sét', icon: 'em:⚡', c: '#ffe066', c2: '#bfe6ff', fx: 'electric', snd: 'zap', spr: 'orb', st: 'st:bolt', says: 'giật choáng trong chớp mắt', hit: (p) => [T('stun', { sec: 0.3 * p })] },
  wind: { name: 'Gió', adj: 'Phong', low: 'gió', icon: 'em:🌪', c: '#9fffd0', c2: '#ffffff', fx: 'leaf', snd: 'whoosh', spr: 'st:chevron', st: 'st:spiral', says: 'thổi bay kẻ địch', hit: (p) => (p < 2 ? [T('knock', { power: 220 })] : [T('launch', { power: 340 }), T('knock', { power: 160 })]) },
  earth: { name: 'Đất', adj: 'Thổ', low: 'đá', icon: 'em:🪨', c: '#c8a26a', c2: '#8a6a3a', fx: 'dust', snd: 'heavy', spr: 'st:hex', st: 'st:crack', says: 'làm choáng', hit: (p) => [T('stun', { sec: 0.5 * p })] },
  water: { name: 'Nước', adj: 'Thuỷ', low: 'nước', icon: 'em:💧', c: '#4a8dff', c2: '#9fe3ff', fx: 'bubble', snd: 'magic', spr: 'st:drop', st: 'st:wave', says: 'cuốn kẻ địch lại gần và làm chậm', hit: (p) => [T('slow', { pct: 30 * p, sec: 2 }), T('pull', { power: 120 })] },
  shadow: { name: 'Bóng Tối', adj: 'Ám', low: 'bóng tối', icon: 'em:🌙', c: '#b07aff', c2: '#2a1640', fx: 'shadow', snd: 'whoosh', spr: 'orb', st: 'st:moon', says: 'làm kẻ địch yếu đi (chiêu cuối: hoảng sợ)', hit: (p) => (p < 2 ? [T('weaken', { pct: 30, sec: 3 })] : [T('weaken', { pct: 40, sec: 4 }), T('fear', { sec: 1.2 })]) },
  light: { name: 'Ánh Sáng', adj: 'Quang', low: 'ánh sáng', icon: 'em:☀', c: '#fff4c0', c2: '#ffe08a', fx: 'holy', snd: 'magic', spr: 'orb', st: 'st:sun', says: 'đánh dấu để mục tiêu nhận thêm sát thương', hit: (p) => [T('mark', { pct: 30 * p, sec: 4 })] },
  nature: { name: 'Rừng', adj: 'Mộc', low: 'gai rừng', icon: 'em:🌿', c: '#7dff6a', c2: '#3fbf3a', fx: 'leaf', snd: 'magic', spr: 'st:leaf', st: 'st:petal', says: 'gây độc nhẹ và trói chân', hit: (p) => [T('poison', { dps: 4 * p, sec: 4 }), T('slow', { pct: 30, sec: 1.5 })] },
  poison: { name: 'Độc', adj: 'Độc', low: 'độc', icon: 'em:🧪', c: '#9fff5a', c2: '#3fbf3a', fx: 'poison', snd: 'magic', spr: 'orb', st: 'st:skull', says: 'gây độc nặng', hit: (p) => [T('poison', { dps: 7 * p, sec: 4 })] },
  blood: { name: 'Máu', adj: 'Huyết', low: 'huyết', icon: 'em:🩸', c: '#ff5470', c2: '#8a1c2b', fx: 'blood', snd: 'swing', spr: 'st:drop', st: 'st:heart', says: 'hút máu về cho mình', hit: (p) => [T('lifesteal', { pct: 40 * p })] },
  void: { name: 'Hư Không', adj: 'Hư Không', low: 'hư không', icon: 'em:🌀', c: '#8a5aff', c2: '#2a1640', fx: 'shadow', snd: 'charge', spr: 'orb', st: 'st:spiral', says: 'hút kẻ địch vào và làm yếu', hit: (p) => [T('pull', { power: 160 }), T('weaken', { pct: 20 * p, sec: 2 })] },
  time: { name: 'Thời Gian', adj: 'Thời', low: 'thời gian', icon: 'em:🔔', c: '#ffd166', c2: '#7ae0ff', fx: 'star', snd: 'charge', spr: 'st:target', st: 'st:target', says: 'làm chậm rất mạnh', hit: (p) => [T('slow', { pct: 60, sec: 2.5 * p })] },
  metal: { name: 'Thép', adj: 'Thiết', low: 'thép', icon: 'em:⚔', c: '#c8d0e0', c2: '#ffffff', fx: 'sparks', snd: 'crit', spr: 'knife', st: 'st:sword', says: 'chém thêm và tước vũ khí', hit: (p) => [T('hurt', { amount: 6 * p }), T('disarm', { sec: p })] },
  sound: { name: 'Âm Thanh', adj: 'Âm', low: 'âm ba', icon: 'em:🥁', c: '#ff7ad9', c2: '#ffffff', fx: 'shock', snd: 'roar', spr: 'st:ring', st: 'st:ring', says: 'làm kẻ địch câm lặng và bật lùi', hit: (p) => [T('disarm', { sec: 1.2 * p }), T('knock', { power: 120 })] },
  star: { name: 'Tinh Tú', adj: 'Tinh', low: 'sao', icon: 'em:⭐', c: '#ffe066', c2: '#ff9ad9', fx: 'star', snd: 'magic', spr: 'st:star', st: 'st:star', says: 'tích dấu sao - đủ 3 dấu thì nổ', hit: (p) => [T('stack', { need: 3, sec: 5, color: '#ffe066', hit: [T('hurt', { amount: 18 * p }), T('sticker', { sprite: 'st:star', size: 1.4, duration: 0.4, anim: 'spin', color: '#ffe066' })] })] },
  beast: { name: 'Thú', adj: 'Thú', low: 'móng vuốt', icon: 'em:🐺', c: '#e0a060', c2: '#ff5470', fx: 'blood', snd: 'roar', spr: 'st:claw', st: 'st:claw', says: 'xé thêm theo máu đã mất của mục tiêu', hit: (p) => [T('hurtPct', { mode: 'missing', pct: 10 * p, cap: 60 * p })] },
  dragon: { name: 'Rồng', adj: 'Long', low: 'long viêm', icon: 'em:🐉', c: '#ff6a3d', c2: '#ffd166', fx: 'embers', snd: 'fire', spr: 'fireball', st: 'st:flame', says: 'thiêu đốt và hất lùi', hit: (p) => [T('burn', { dps: 4 * p, sec: 3 }), T('knock', { power: 160 })] },
  spirit: { name: 'Linh Hồn', adj: 'Linh', low: 'linh hồn', icon: 'em:👻', c: '#9fe8ff', c2: '#ffffff', fx: 'magic', snd: 'magic', spr: 'orb', st: 'st:eye', says: 'khiến kẻ địch hoảng sợ bỏ chạy', hit: (p) => [T('fear', { sec: 0.8 * p })] },
  crystal: { name: 'Pha Lê', adj: 'Tinh Thể', low: 'pha lê', icon: 'em:💎', c: '#7ae0ff', c2: '#ffffff', fx: 'ice', snd: 'ice', spr: 'st:diamond', st: 'st:diamond', says: 'cứa thêm và làm chậm', hit: (p) => [T('slow', { pct: 35, sec: 2 }), T('hurt', { amount: 4 * p })] },
  tech: { name: 'Cơ Khí', adj: 'Cơ', low: 'laze', icon: 'em:🤖', c: '#ffb36b', c2: '#7ae0ff', fx: 'sparks', snd: 'laser', spr: 'orb', st: 'st:target', says: 'giật khựng và khoá mục tiêu', hit: (p) => [T('stun', { sec: 0.25 * p }), T('mark', { pct: 20, sec: 3 })] },
};

// ---------------------------------------------------------------- mảnh ghép hình ảnh dùng chung
const hitFx = (e) => [T('sticker', { sprite: e.st, size: 0.9, duration: 0.3, anim: 'grow', color: e.c }), T('fx', { kind: e.fx, count: 6 })];
const boom = (e, size = 1.6) => [T('sticker', { sprite: 'st:burst', size, duration: 0.3, anim: 'grow', color: e.c }), T('sticker', { sprite: e.st, size: size * 0.7, duration: 0.5, anim: 'grow', color: e.c2 }), T('fx', { kind: e.fx, count: 14 })];
const cast = (e, pose = 'cast') => [T('pose', { kind: pose }), T('sound', { name: e.snd })];
const shot = (e, m, p = {}) => T('shoot', { pattern: 'single', damage: D(14, m), speed: 380, range: 280, sprite: e.spr, color: e.c, size: 1.2, trail: e.fx, ...p });

// ---------------------------------------------------------------- khuôn chiêu chủ động: (hệ, hệ số sát thương) → { n tên, d mô tả, cd hồi chiêu, ic biểu tượng, a chương trình }
const SK = {
  bolt: (e, m) => ({ n: `${e.adj} Tiễn`, d: `Bắn một luồng ${e.low} thẳng tới, ${e.says}.`, cd: 2.2, ic: e.icon, a: [...cast(e, 'attack'), shot(e, m, { damage: D(16, m), fly: [T('fx', { kind: e.fx, count: 1 })], hit: [...e.hit(1), ...hitFx(e)], end: [T('fx', { kind: e.fx, count: 8 })] })] }),
  fan: (e, m) => ({ n: `Tam ${e.adj} Phiến`, d: `Tung 3 luồng ${e.low} toả hình quạt.`, cd: 3, ic: 'em:🪶', a: [...cast(e, 'attack'), shot(e, m, { pattern: 'fan', count: 3, spread: 36, damage: D(10, m), hit: [...e.hit(1), ...hitFx(e)] })] }),
  pierce: (e, m) => ({ n: `${e.adj} Kiếm Khí`, d: `Chém ra một luồng kiếm khí ${e.low} xuyên qua mọi kẻ địch trên đường.`, cd: 4, ic: 'em:🗡', a: [...cast(e, 'heavy'), shot(e, m, { pattern: 'wave', damage: D(15, m), speed: 420, range: 300, sprite: 'st:slash', size: 1.3, hit: [...e.hit(1), ...hitFx(e)] })] }),
  nova: (e, m) => ({ n: `${e.adj} Bộc`, d: `Bùng nổ ${e.low} quanh người, ${e.says}.`, cd: 5, ic: 'em:💥', a: [...cast(e, 'stomp'), T('area', { radius: 62, damage: D(18, m), color: e.c, hit: [...e.hit(1), ...hitFx(e)], end: boom(e) }), T('shake', { power: 0.008 })] }),
  blast: (e, m) => ({ n: `Trụ ${e.name}`, d: `Một cột ${e.low} trồi lên ngay chỗ kẻ địch gần nhất sau nửa giây báo trước.`, cd: 5, ic: 'em:🌋', a: [...cast(e), T('at', { mode: 'nearest', dist: 220, do: [T('area', { radius: 46, damage: D(24, m), delay: 0.5, color: e.c, before: [T('sticker', { sprite: 'st:target', size: 1.2, duration: 0.5, anim: 'shrink', color: e.c })], hit: [...e.hit(1)], end: boom(e, 1.4) })] })] }),
  rain: (e, m) => ({ n: `Mưa ${e.name}`, d: `Gọi một trận mưa ${e.low} trút xuống chỗ kẻ địch.`, cd: 6, ic: 'em:🌈', a: [...cast(e), shot(e, m, { pattern: 'rain', count: 8, spread: 50, damage: D(8, m), hit: [...e.hit(1), T('fx', { kind: e.fx, count: 4 })] })] }),
  beam: (e, m) => ({ n: `Tia ${e.name}`, d: `Phóng một tia ${e.low} tức thì, trúng mọi thứ trên đường thẳng.`, cd: 4, ic: 'em:🔱', a: [...cast(e, 'stab'), T('beam', { length: 240, width: 12, damage: D(18, m), color: e.c, hit: [...e.hit(1), ...hitFx(e)] }), T('shake', { power: 0.005 })] }),
  chain: (e, m) => ({ n: `Xích ${e.name}`, d: `Một dòng ${e.low} nảy qua 4 kẻ địch đứng gần nhau.`, cd: 4.5, ic: 'em:⛓', a: [...cast(e), T('chain', { count: 4, range: 150, damage: D(13, m), color: e.c, hit: [...e.hit(1), T('fx', { kind: e.fx, count: 5 })] })] }),
  dashCut: (e, m) => ({ n: `${e.adj} Bộ`, d: `Lướt xuyên qua kẻ địch, chém mọi thứ trên đường (bất tử khi lướt).`, cd: 4, ic: 'em:💨', a: [T('pose', { kind: 'attack' }), T('sound', { name: 'whoosh' }), T('dash', { distance: 120, damage: D(14, m), trail: e.fx, hit: [...e.hit(1), ...hitFx(e)] })] }),
  rush: (e, m) => ({ n: `${e.adj} Xung Kích`, d: `Lao thẳng tới kẻ địch gần nhất, giáng đòn làm choáng.`, cd: 6, ic: 'em:🦅', a: [T('pose', { kind: 'lunge' }), T('sound', { name: 'whoosh' }), T('rush', { range: 180, damage: D(16, m), speed: 560, trail: e.fx, color: e.c, hit: [T('stun', { sec: 0.5 }), ...e.hit(1), ...hitFx(e)] })] }),
  blinkStrike: (e, m) => ({ n: `Ảnh ${e.adj} Trảm`, d: `Biến mất, hiện ra sau lưng kẻ địch gần nhất rồi chém một nhát hình quạt.`, cd: 6, ic: 'em:🥷', a: [T('sound', { name: 'whoosh' }), T('pose', { kind: 'ghost', sec: 0.3, color: e.c }), T('blinkTo', { range: 180, behind: 'yes' }), T('wait', { sec: 0.08 }), T('pose', { kind: 'attack' }), T('at', { mode: 'caster', do: [T('turn', { mode: 'nearest' }), T('cone', { radius: 44, arc: 150, damage: D(20, m), color: e.c, hit: [...e.hit(1), ...hitFx(e)] })] })] }),
  hookPull: (e, m) => ({ n: `Xích ${e.adj} Kéo`, d: `Phóng móc xích: trúng ai thì kéo kẻ đó về sát mình và làm choáng.`, cd: 7, ic: 'em:🔱', a: [T('pose', { kind: 'attack' }), T('sound', { name: 'whoosh' }), T('hook', { mode: 'pull', distance: 200, damage: D(8, m), color: e.c, hit: [T('stun', { sec: 0.6 }), ...e.hit(1), ...hitFx(e)] })] }),
  hookFly: (e, m) => ({ n: `${e.adj} Câu`, d: `Phóng móc bám vào kẻ địch rồi tự bay tới, nổ ${e.low} khi áp sát.`, cd: 6, ic: 'em:🪃', a: [T('pose', { kind: 'lunge' }), T('sound', { name: 'whoosh' }), T('hook', { mode: 'fly', distance: 200, damage: D(10, m), color: e.c, hit: [...e.hit(1), T('area', { radius: 36, damage: D(8, m), delay: 0.25, color: e.c, hit: [], end: hitFx(e) })] })] }),
  leapSlam: (e, m) => ({ n: `${e.adj} Thiên Giáng`, d: `Bật lên cao rồi giáng xuống, nổ ${e.low} diện rộng và làm choáng.`, cd: 8, ic: 'em:☄', a: [T('pose', { kind: 'crouch' }), T('sound', { name: 'charge' }), T('leap', { power: 400 }), T('wait', { sec: 0.5 }), T('pose', { kind: 'stomp' }), T('sound', { name: 'explode' }), T('at', { mode: 'caster', do: [T('area', { radius: 70, damage: D(24, m), color: e.c, hit: [T('stun', { sec: 0.6 }), ...e.hit(1)], end: boom(e, 1.8) })] }), T('shake', { power: 0.012 })] }),
  spin: (e, m) => ({ n: `${e.adj} Toàn Phong`, d: `Xoay tròn chém liên tiếp 4 nhát quanh người.`, cd: 6, ic: 'em:🌪', a: [T('sound', { name: 'whoosh' }), T('pose', { kind: 'spin' }), T('repeat', { times: 4, every: 0.18, do: [T('at', { mode: 'caster', do: [T('cone', { radius: 46, arc: 360, damage: D(7, m), color: e.c, hit: [...e.hit(1)] }), T('fx', { kind: e.fx, count: 4 })] })] })] }),
  cleave: (e, m) => ({ n: `${e.adj} Trảm`, d: `Bổ một nhát hình quạt cực mạnh trước mặt, hất lùi kẻ địch.`, cd: 4, ic: 'em:🪓', a: [T('pose', { kind: 'heavy' }), T('sound', { name: 'heavy' }), T('cone', { radius: 54, arc: 120, damage: D(20, m), color: e.c, hit: [T('knock', { power: 200 }), ...e.hit(1), ...hitFx(e)] })] }),
  shield: (e, m) => ({ n: `${e.adj} Thuẫn`, d: `Dựng khiên ${e.low} chắn ${D(40, 1)} sát thương trong 4 giây.`, cd: 9, ic: 'em:🛡', a: [T('pose', { kind: 'guard' }), T('sound', { name: 'charge' }), T('barrier', { amount: D(40, 1), sec: 4, color: e.c }), T('sticker', { sprite: 'st:hex', size: 1.6, duration: 0.5, anim: 'grow', color: e.c })] }),
  heal: (e) => ({ n: `${e.adj} Dưỡng`, d: 'Hồi ngay 20 máu rồi hồi dần thêm 16 máu trong 4 giây.', cd: 12, ic: 'em:💚', a: [T('pose', { kind: 'cast' }), T('sound', { name: 'heal' }), T('heal', { amount: 20 }), T('regen', { amount: 4, sec: 4 }), T('sticker', { sprite: 'st:heart', size: 1, duration: 0.7, anim: 'rise', color: '#7dff9a' }), T('fx', { kind: 'heart', count: 8 })] }),
  rage: (e) => ({ n: `${e.adj} Nộ`, d: 'Nổi giận 5 giây: kỹ năng mạnh thêm 40%, chạy nhanh thêm 30%.', cd: 12, ic: 'em:👊', a: [T('pose', { kind: 'grow' }), T('sound', { name: 'roar' }), T('rage', { pct: 40, sec: 5 }), T('haste', { pct: 30, sec: 5 }), T('pose', { kind: 'glow', sec: 1, color: e.c }), T('fx', { kind: e.fx, count: 12 })] }),
  stealth: (e, m) => ({ n: `${e.adj} Ẩn`, d: `Tàng hình 3 giây; đòn đánh thường kế tiếp gây thêm ${D(26, m)} sát thương và ${e.says}.`, cd: 10, ic: 'em:👁', a: [T('sound', { name: 'whoosh' }), T('pose', { kind: 'vanish', sec: 0.3 }), T('invisible', { sec: 3 }), T('empower', { count: 1, bonus: D(26, m), sec: 4, color: e.c, hit: [...e.hit(2), ...hitFx(e)] })] }),
  decoy: (e, m) => ({ n: `${e.adj} Phân Thân`, d: 'Để lại một phân thân làm mồi nhử - kẻ địch quay sang đánh nó, hết giờ thì phân thân nổ.', cd: 9, ic: 'em:👥', a: [T('sound', { name: 'magic' }), T('decoy', { sec: 2.5, boom: D(26, m), color: e.c }), T('haste', { pct: 40, sec: 1.5 }), T('fx', { kind: e.fx, count: 8 })] }),
  trap: (e, m) => ({ n: `Bẫy ${e.name}`, d: `Đặt một cái bẫy ${e.low} phía trước: 1 giây sau phát nổ và trói chân kẻ dính bẫy.`, cd: 6, ic: 'em:🕸', a: [T('pose', { kind: 'crouch' }), T('sound', { name: 'swing' }), T('at', { mode: 'ahead', dist: 40, do: [T('trap', { delay: 1, radius: 50, damage: D(24, m), color: e.c, before: [T('sticker', { sprite: e.st, size: 0.8, duration: 1, anim: 'pulse', color: e.c })], hit: [T('slow', { pct: 70, sec: 2 }), ...e.hit(1)], end: boom(e, 1.4) })] })] }),
  turret: (e, m) => ({ n: `Trụ ${e.adj}`, d: `Dựng một trụ ${e.low} tự bắn kẻ địch trong tầm suốt 7 giây.`, cd: 10, ic: 'em:🎯', a: [T('pose', { kind: 'cast' }), T('sound', { name: 'magic' }), T('at', { mode: 'ahead', dist: 24, do: [T('turret', { mode: 'stay', duration: 7, every: 0.8, range: 170, sprite: e.st, size: 1.6, color: e.c, do: [shot(e, m, { damage: D(7, m), speed: 340, range: 200, size: 0.9, hit: [...e.hit(1)] })] })] })] }),
  pet: (e, m) => ({ n: `${e.adj} Linh Thú`, d: 'Gọi một linh thú bay theo vai, tự bắn đạn đuổi kẻ địch trong 9 giây.', cd: 12, ic: 'em:🦇', a: [T('pose', { kind: 'cast' }), T('sound', { name: 'magic' }), T('turret', { mode: 'follow', duration: 9, every: 1, range: 170, sprite: e.icon, size: 1.3, color: e.c, do: [shot(e, m, { damage: D(8, m), speed: 300, homing: 4, size: 0.9, hit: [...e.hit(1)] })] })] }),
  wall: (e) => ({ n: `${e.adj} Bích`, d: `Dựng một bức tường ${e.low} chắn đường, chắn đạn trong 4 giây.`, cd: 9, ic: 'em:🏹', a: [T('pose', { kind: 'cast' }), T('sound', { name: 'heavy' }), T('wall', { length: 3, duration: 4, color: e.c }), T('at', { mode: 'ahead', dist: 30, do: [T('fx', { kind: e.fx, count: 10 })] })] }),
  zone: (e, m) => ({ n: `${e.adj} Vực`, d: `Tạo một vùng ${e.low} ngay chỗ kẻ địch gần nhất, gây sát thương liên tục 4 giây.`, cd: 7, ic: 'em:🧿', a: [...cast(e), T('at', { mode: 'nearest', dist: 220, do: [T('hazard', { radius: 44, dps: D(9, m), duration: 4, color: e.c }), T('sticker', { sprite: e.st, size: 1.6, duration: 4, anim: 'spin', color: e.c, alpha: 0.5 }), T('each', { range: 50, max: 6, hit: [...e.hit(1)] })] })] }),
  vortex: (e, m) => ({ n: `${e.adj} Xoáy`, d: `Mở một hố xoáy ${e.low} hút mọi kẻ địch vào tâm rồi nổ tung.`, cd: 10, ic: 'em:🌀', a: [T('pose', { kind: 'cast' }), T('sound', { name: 'charge' }), T('at', { mode: 'ahead', dist: 70, do: [T('vortex', { radius: 80, power: 160, dps: D(9, m), duration: 2.2, color: e.c, hit: [], end: [T('area', { radius: 60, damage: D(20, m), color: e.c, hit: [...e.hit(1)], end: boom(e) })] })] })] }),
  shock: (e, m) => ({ n: `${e.adj} Chấn`, d: `Dậm ra một vành sóng ${e.low} lan rộng, hất lùi mọi kẻ địch.`, cd: 6, ic: 'em:🌊', a: [T('pose', { kind: 'stomp' }), T('sound', { name: 'explode' }), T('shockwave', { radius: 110, speed: 280, damage: D(15, m), color: e.c, hit: [T('knock', { power: 180 }), ...e.hit(1)] }), T('shake', { power: 0.008 })] }),
  aura: (e, m) => ({ n: `${e.adj} Giáp`, d: `Khoác một vòng ${e.low} quanh người 5 giây: kẻ địch đứng gần liên tục mất máu.`, cd: 10, ic: 'em:🔥', a: [T('pose', { kind: 'glow', sec: 0.8, color: e.c }), T('sound', { name: 'charge' }), T('aura', { radius: 54, dps: D(9, m), duration: 5, tick: 0.5, color: e.c, hit: [T('fx', { kind: e.fx, count: 2 })] })] }),
  tether: (e, m) => ({ n: `${e.adj} Hấp`, d: 'Nối một sợi dây vào kẻ địch gần nhất, hút máu nó về cho mình trong 3 giây.', cd: 9, ic: 'em:🫀', a: [T('pose', { kind: 'cast' }), T('sound', { name: 'magic' }), T('tether', { range: 130, dps: D(12, m), heal: 60, duration: 3, color: e.c, hit: [T('fx', { kind: e.fx, count: 2 })] })] }),
  markAll: (e) => ({ n: `${e.adj} Ấn`, d: 'Đánh dấu mọi kẻ địch quanh mình: chúng nhận thêm 40% sát thương trong 5 giây.', cd: 9, ic: 'em:🎯', a: [T('pose', { kind: 'cast' }), T('sound', { name: 'magic' }), T('each', { range: 170, max: 6, hit: [T('mark', { pct: 40, sec: 5 }), ...e.hit(1), T('fx', { kind: e.fx, count: 5 })] })] }),
  rico: (e, m) => ({ n: `${e.adj} Đạn Nảy`, d: `Một viên ${e.low} trúng ai là bật sang kẻ kế bên, nảy tới 4 lần.`, cd: 4.5, ic: 'em:🎱', a: [...cast(e, 'attack'), T('ricochet', { count: 4, bounce: 150, damage: D(11, m), sprite: e.spr, color: e.c, trail: e.fx, hit: [...e.hit(1), T('fx', { kind: e.fx, count: 4 })] })] }),
  boomer: (e, m) => ({ n: `${e.adj} Luân`, d: 'Ném một vòng xoay bay ra rồi tự quay về, chém cả lượt đi lẫn lượt về.', cd: 4, ic: 'em:🪃', a: [T('pose', { kind: 'attack' }), T('sound', { name: 'whoosh' }), T('boomerang', { distance: 150, damage: D(11, m), speed: 300, sprite: e.st, size: 1.2, color: e.c, hit: [...e.hit(1), T('fx', { kind: e.fx, count: 4 })] })] }),
  spikes: (e, m) => ({ n: `${e.adj} Thích`, d: `Một hàng gai ${e.low} lần lượt trồi lên phía trước, hất tung kẻ địch.`, cd: 6, ic: 'em:🌵', a: [T('pose', { kind: 'stomp' }), T('sound', { name: 'heavy' }), T('spikes', { count: 7, spacing: 18, damage: D(14, m), color: e.c, hit: [T('launch', { power: 300 }), ...e.hit(1)] })] }),
  barrage: (e, m) => ({ n: `${e.adj} Liên Xạ`, d: 'Bắn liên thanh 5 phát trong nửa giây.', cd: 5, ic: 'em:🏹', a: [T('sound', { name: 'arrow' }), T('repeat', { times: 5, every: 0.12, do: [T('at', { mode: 'caster', do: [shot(e, m, { damage: D(6, m), speed: 440, range: 260, size: 0.9, hit: [...e.hit(1), T('fx', { kind: e.fx, count: 3 })] })] }), T('sound', { name: 'arrow' })] })] }),
  orbit: (e, m) => ({ n: `${e.adj} Hộ Thể`, d: `4 quả cầu ${e.low} xoay quanh người 6 giây, chạm kẻ địch là gây sát thương.`, cd: 10, ic: 'em:🔮', a: [T('sound', { name: 'magic' }), T('pose', { kind: 'cast' }), T('orbit', { count: 4, radius: 30, duration: 6, damage: D(7, m), sprite: e.spr, color: e.c, size: 0.9, trail: e.fx, hit: [...e.hit(1)] })] }),
  swap: (e, m) => ({ n: `${e.adj} Hoán Vị`, d: 'Bắn một viên đạn: trúng ai thì mình và kẻ đó đổi chỗ cho nhau, kẻ đó choáng.', cd: 7, ic: 'em:🔄', a: [...cast(e, 'attack'), shot(e, m, { damage: D(8, m), speed: 420, hit: [T('swap'), T('stun', { sec: 0.6 }), ...e.hit(1), ...hitFx(e)] })] }),
  scream: (e, m) => ({ n: `${e.adj} Hống`, d: 'Gầm lên một vành sóng khiến mọi kẻ địch quanh đó hoảng sợ bỏ chạy.', cd: 9, ic: 'em:😱', a: [T('pose', { kind: 'grow' }), T('sound', { name: 'roar' }), T('shockwave', { radius: 100, speed: 320, damage: D(8, m), color: e.c, hit: [T('fear', { sec: 1.5 }), ...e.hit(1)] })] }),
  charm: (e, m) => ({ n: `${e.adj} Mị`, d: 'Phóng một trái tim: kẻ trúng phải đờ đẫn bước về phía bạn, không đánh trả.', cd: 8, ic: 'em:💜', a: [...cast(e, 'attack'), shot(e, m, { damage: D(10, m), speed: 300, sprite: 'st:heart', color: '#ff7ad9', size: 1.2, trail: 'heart', hit: [T('charm', { sec: 1.6 }), ...e.hit(1)] })] }),
  buffAura: (e, m) => ({ n: `${e.adj} Trường`, d: 'Mở một trường năng lượng 5 giây: hồi máu cho mình, bào mòn kẻ địch đứng gần.', cd: 12, ic: 'em:💛', a: [T('pose', { kind: 'cast' }), T('sound', { name: 'heal' }), T('aura', { radius: 60, dps: D(4, m), heal: 6, duration: 5, tick: 0.5, color: e.c, hit: [] }), T('fx', { kind: 'heart', count: 8 })] }),
  comboDash: (e, m) => ({ n: `Song ${e.adj} Bộ`, d: 'Lướt tới chém rồi lập tức lướt ngược về chém thêm lần nữa.', cd: 6, ic: 'em:⚔', a: [T('pose', { kind: 'attack' }), T('sound', { name: 'whoosh' }), T('dash', { distance: 90, damage: D(10, m), trail: e.fx, hit: [...e.hit(1)] }), T('wait', { sec: 0.3 }), T('turn', { mode: 'by', deg: 180 }), T('sound', { name: 'whoosh' }), T('dash', { distance: 90, damage: D(12, m), trail: e.fx, hit: [...e.hit(1), ...hitFx(e)] })] }),
  bomb: (e, m) => ({ n: `${e.adj} Lôi`, d: `Quăng một quả ${e.low} ra phía trước, 0.7 giây sau phát nổ diện rộng.`, cd: 5, ic: 'em:💣', a: [T('pose', { kind: 'attack' }), T('sound', { name: 'swing' }), T('at', { mode: 'ahead', dist: 80, do: [T('trap', { delay: 0.7, radius: 50, damage: D(24, m), color: e.c, before: [T('sticker', { sprite: 'bomb', size: 1.2, duration: 0.7, anim: 'pulse', color: e.c, blend: 'normal' })], hit: [...e.hit(1)], end: boom(e) })] })] }),
  // ---- chiêu cuối (phím O)
  meteor: (e, m) => ({ n: `Thiên ${e.adj} Giáng`, d: `CHIÊU CUỐI - gọi 5 thiên thạch ${e.low} giáng xuống các kẻ địch gần nhất.`, cd: 28, ic: 'em:☄', a: [T('pose', { kind: 'cast', sec: 0.8 }), T('sound', { name: 'charge' }), T('flash', { color: e.c }), T('meteor', { count: 5, damage: D(30, m), radius: 46, delay: 0.55, every: 0.22, sprite: e.spr, size: 2, color: e.c, hit: [...e.hit(2)], end: boom(e, 1.8) })] }),
  sweep: (e, m) => ({ n: `${e.adj} Quang Quét`, d: `CHIÊU CUỐI - một tia ${e.low} quét ngang 140°, thiêu mọi thứ trong tầm.`, cd: 26, ic: 'em:🔱', a: [T('pose', { kind: 'cast', sec: 0.8 }), T('sound', { name: 'laser' }), T('sweep', { arc: 140, steps: 10, time: 0.7, length: 220, damage: D(7, m), color: e.c, hit: [...e.hit(1), T('fx', { kind: e.fx, count: 3 })] }), T('shake', { power: 0.008 })] }),
  storm: (e, m) => ({ n: `${e.adj} Bão`, d: `CHIÊU CUỐI - bão ${e.low} giáng liên tiếp 12 đòn xuống các kẻ địch quanh mình.`, cd: 30, ic: 'em:🌋', a: [T('pose', { kind: 'cast', sec: 1 }), T('sound', { name: 'charge' }), T('repeat', { times: 6, every: 0.35, do: [T('at', { mode: 'caster', do: [T('strike', { count: 2, damage: D(14, m), radius: 24, range: 260, color: e.c, hit: [...e.hit(1), ...hitFx(e)] })] }), T('sound', { name: e.snd })] }), T('shake', { power: 0.006 })] }),
  timeStop: (e) => ({ n: `${e.adj} Ngưng Đọng`, d: 'CHIÊU CUỐI - thời gian chậm lại, mọi kẻ địch quanh mình đứng hình 2 giây.', cd: 32, ic: 'em:🧿', a: [T('pose', { kind: 'cast', sec: 0.8 }), T('sound', { name: 'charge' }), T('flash', { color: e.c }), T('slowmo', { sec: 1.2 }), T('each', { range: 220, max: 10, hit: [T('stun', { sec: 2 }), ...e.hit(2), T('sticker', { sprite: e.st, size: 1.1, duration: 2, anim: 'spin', color: e.c })] })] }),
  execute: (e, m) => ({ n: `${e.adj} Tuyệt Sát`, d: 'CHIÊU CUỐI - nhát chém kết liễu: kẻ địch dưới 25% máu gục ngay, còn lại mất thêm theo máu đã mất.', cd: 24, ic: 'em:💀', a: [T('pose', { kind: 'heavy' }), T('sound', { name: 'crit' }), T('cone', { radius: 54, arc: 130, damage: D(24, m), color: e.c, hit: [T('hurtPct', { mode: 'missing', pct: 25, cap: 150 }), T('execute', { pct: 25, boss: D(30, m) }), ...e.hit(2), ...boom(e, 1.4)] }), T('shake', { power: 0.012 })] }),
  snipe: (e, m) => ({ n: `${e.adj} Xuyên Tâm`, d: 'CHIÊU CUỐI - ngắm 0.6 giây rồi bắn một phát cực mạnh xuyên mọi kẻ địch.', cd: 24, ic: 'em:🎯', a: [T('pose', { kind: 'crouch' }), T('sound', { name: 'charge' }), T('sticker', { sprite: 'st:target', size: 1.4, duration: 0.6, anim: 'shrink', color: e.c }), T('wait', { sec: 0.6 }), T('pose', { kind: 'recoil' }), T('sound', { name: 'laser' }), T('at', { mode: 'caster', do: [shot(e, m, { pattern: 'wave', damage: D(46, m), speed: 700, range: 420, size: 1.6, hit: [...e.hit(2), ...boom(e, 1.4)] })] }), T('shake', { power: 0.012 })] }),
  slam: (e, m) => ({ n: `${e.adj} Địa Chấn`, d: 'CHIÊU CUỐI - dậm nứt mặt đất: sóng nứt lan ra hai bên, hất tung và làm choáng.', cd: 26, ic: 'em:🦶', a: [T('pose', { kind: 'stomp' }), T('sound', { name: 'explode' }), T('flash', { color: e.c }), T('slam', { count: 6, distance: 150, damage: D(20, m), color: e.c, hit: [T('launch', { power: 340 }), T('stun', { sec: 0.8 }), ...e.hit(2)] }), T('shake', { power: 0.014 })] }),
  breath: (e, m) => ({ n: `${e.adj} Tức`, d: `CHIÊU CUỐI - phun một luồng ${e.low} dài trước mặt trong 1 giây.`, cd: 24, ic: 'em:🐉', a: [T('pose', { kind: 'stretch' }), T('sound', { name: 'roar' }), T('repeat', { times: 7, every: 0.14, do: [T('at', { mode: 'caster', do: [T('cone', { radius: 76, arc: 55, damage: D(8, m), color: e.c, hit: [...e.hit(1)] }), T('at', { mode: 'ahead', dist: 44, do: [T('fx', { kind: e.fx, count: 8 })] })] }), T('sound', { name: e.snd })] })] }),
  bigVortex: (e, m) => ({ n: `${e.adj} Hắc Động`, d: 'CHIÊU CUỐI - một hố đen khổng lồ hút cả màn hình kẻ địch vào rồi nổ tung.', cd: 30, ic: 'em:🌀', a: [T('pose', { kind: 'cast', sec: 1 }), T('sound', { name: 'charge' }), T('flash', { color: e.c }), T('at', { mode: 'ahead', dist: 80, do: [T('vortex', { radius: 130, power: 260, dps: D(12, m), duration: 3, color: e.c, hit: [], end: [T('area', { radius: 90, damage: D(34, m), color: e.c, hit: [...e.hit(2)], end: boom(e, 2.2) }), T('shake', { power: 0.014 })] })] })] }),
  bladeStorm: (e, m) => ({ n: `${e.adj} Vũ`, d: 'CHIÊU CUỐI - lướt chém 3 lần liên tiếp vào các kẻ địch gần nhất, không thể bị chặn.', cd: 26, ic: 'em:⚔', a: [T('pose', { kind: 'ghost', sec: 1, color: e.c }), T('shield', { sec: 1.2 }), T('repeat', { times: 3, every: 0.32, do: [T('sound', { name: 'whoosh' }), T('blinkTo', { range: 220, behind: 'yes' }), T('at', { mode: 'caster', do: [T('cone', { radius: 46, arc: 360, damage: D(16, m), color: e.c, hit: [...e.hit(1), ...hitFx(e)] })] })] })] }),
  bigRain: (e, m) => ({ n: `Vạn ${e.adj} Tiễn`, d: `CHIÊU CUỐI - mưa ${e.low} dày đặc trút xuống suốt 2 giây.`, cd: 26, ic: 'em:🌈', a: [T('pose', { kind: 'cast', sec: 1 }), T('sound', { name: 'charge' }), T('repeat', { times: 4, every: 0.45, do: [T('at', { mode: 'caster', do: [shot(e, m, { pattern: 'rain', count: 7, spread: 80, damage: D(9, m), hit: [...e.hit(1), T('fx', { kind: e.fx, count: 3 })] })] }), T('sound', { name: e.snd })] })] }),
  fortress: (e, m) => ({ n: `${e.adj} Thành`, d: 'CHIÊU CUỐI - hoá thành pháo đài 6 giây: khiên lớn, hào quang gây sát thương, liên tục hồi máu.', cd: 30, ic: 'em:🛡', a: [T('pose', { kind: 'grow' }), T('sound', { name: 'roar' }), T('barrier', { amount: 90, sec: 6, color: e.c }), T('aura', { radius: 64, dps: D(12, m), heal: 5, duration: 6, tick: 0.5, color: e.c, hit: [...e.hit(1)] }), T('pose', { kind: 'glow', sec: 1.5, color: e.c }), T('shake', { power: 0.008 })] }),
  army: (e, m) => ({ n: `${e.adj} Quân Đoàn`, d: 'CHIÊU CUỐI - gọi 3 linh thú cùng lúc, bắn phá mọi kẻ địch trong 8 giây.', cd: 30, ic: 'em:🦇', a: [T('pose', { kind: 'cast', sec: 1 }), T('sound', { name: 'roar' }), T('flash', { color: e.c }), ...[-26, 0, 26].map((dx) => T('at', { mode: 'ahead', dist: dx, do: [T('turret', { mode: 'stay', duration: 8, every: 0.6, range: 200, sprite: e.icon, size: 1.5, color: e.c, do: [shot(e, m, { damage: D(8, m), speed: 360, homing: 3, size: 0.9, hit: [...e.hit(1)] })] })] }))] }),
};

// ---------------------------------------------------------------- chiêu đặc trưng riêng của từng hệ (thay chiêu phím I ở một nửa số tướng)
const SIG = {
  fire: (e, m) => ({ n: 'Hoả Lộ', d: 'Lướt tới, để lại một vệt lửa cháy 3 giây trên đường đi.', cd: 8, ic: 'em:🔥', a: [T('pose', { kind: 'lunge' }), T('sound', { name: 'fire' }), ...[0, 45, 90].map((d) => T('at', { mode: 'ahead', dist: d, do: [T('hazard', { radius: 26, dps: D(9, m), duration: 3, color: e.c }), T('fx', { kind: 'fire', count: 6 })] })), T('dash', { distance: 130, damage: D(10, m), trail: 'fire', hit: [...e.hit(1)] })] }),
  ice: (e, m) => ({ n: 'Băng Phong Vạn Dặm', d: 'Một vành băng lan ra đóng băng mọi kẻ địch quanh mình 1.5 giây.', cd: 11, ic: 'em:❄', a: [T('pose', { kind: 'cast' }), T('sound', { name: 'ice' }), T('shockwave', { radius: 90, speed: 240, damage: D(8, m), color: e.c, hit: [T('freeze', { sec: 1.5 })] }), T('sticker', { sprite: 'st:snow', size: 3, duration: 0.6, anim: 'spin', color: e.c2 })] }),
  thunder: (e, m) => ({ n: 'Tốc Lôi', d: 'Chạy nhanh 60% trong 4 giây; 3 đòn đánh thường kế tiếp phóng sét dây chuyền.', cd: 10, ic: 'em:⚡', a: [T('pose', { kind: 'glow', sec: 0.8, color: e.c }), T('sound', { name: 'zap' }), T('haste', { pct: 60, sec: 4 }), T('empower', { count: 3, bonus: D(8, m), sec: 5, color: e.c, hit: [T('chain', { count: 3, range: 130, damage: D(6, m), color: e.c, hit: [] })] })] }),
  wind: (e, m) => ({ n: 'Lốc Cuốn', d: 'Thả một cơn lốc hút kẻ địch vào rồi hất tung tất cả lên trời.', cd: 10, ic: 'em:🌪', a: [T('pose', { kind: 'spin' }), T('sound', { name: 'whoosh' }), T('at', { mode: 'ahead', dist: 60, do: [T('vortex', { radius: 70, power: 200, dps: D(6, m), duration: 1.5, color: e.c, hit: [], end: [T('each', { range: 80, max: 8, hit: [T('launch', { power: 380 }), T('knock', { power: 160 })] }), T('fx', { kind: 'leaf', count: 16 })] })] })] }),
  earth: (e, m) => ({ n: 'Thạch Giáp', d: 'Hoá đá 5 giây: khiên 55 và gai đá bào mòn kẻ địch đứng sát.', cd: 12, ic: 'em:🪨', a: [T('pose', { kind: 'guard' }), T('sound', { name: 'heavy' }), T('barrier', { amount: 55, sec: 5, color: e.c }), T('aura', { radius: 40, dps: D(6, m), duration: 5, tick: 0.5, color: e.c, hit: [] })] }),
  water: (e, m) => ({ n: 'Sóng Triều', d: 'Đẩy một con sóng lớn cuốn phăng mọi kẻ địch về phía sau.', cd: 8, ic: 'em:🌊', a: [T('pose', { kind: 'cast' }), T('sound', { name: 'magic' }), shot(e, m, { pattern: 'wave', damage: D(14, m), speed: 260, range: 240, sprite: 'st:wave', size: 1.6, hit: [T('knock', { power: 260 }), T('slow', { pct: 40, sec: 2 })] })] }),
  shadow: (e, m) => ({ n: 'Bóng Ma', d: 'Tàng hình 3.5 giây và để lại một phân thân phát nổ.', cd: 12, ic: 'em:🌙', a: [T('sound', { name: 'whoosh' }), T('pose', { kind: 'vanish', sec: 0.3 }), T('invisible', { sec: 3.5 }), T('decoy', { sec: 3, boom: D(20, m), color: e.c }), T('haste', { pct: 40, sec: 2 })] }),
  light: (e) => ({ n: 'Thánh Quang', d: 'Hồi 18 máu, khiên 25, đồng thời làm loá mắt kẻ địch quanh mình (yếu đi + bị đánh dấu).', cd: 12, ic: 'em:☀', a: [T('pose', { kind: 'cast' }), T('sound', { name: 'heal' }), T('heal', { amount: 18 }), T('barrier', { amount: 25, sec: 4, color: e.c }), T('flash', { color: e.c }), T('each', { range: 140, max: 8, hit: [T('weaken', { pct: 40, sec: 3 }), T('mark', { pct: 30, sec: 4 })] })] }),
  nature: (e, m) => ({ n: 'Dây Leo Trói', d: 'Dây leo trói chân tối đa 5 kẻ địch quanh mình trong 2 giây và gây độc.', cd: 10, ic: 'em:🌿', a: [T('pose', { kind: 'cast' }), T('sound', { name: 'magic' }), T('each', { range: 170, max: 5, hit: [T('slow', { pct: 90, sec: 2 }), T('poison', { dps: D(5, m), sec: 3 }), T('sticker', { sprite: 'st:leaf', size: 1, duration: 2, anim: 'spin', color: e.c })] })] }),
  poison: (e, m) => ({ n: 'Mây Độc', d: 'Thả một đám mây độc lớn 5 giây ngay chỗ kẻ địch, làm chúng yếu đi.', cd: 10, ic: 'em:🧪', a: [T('pose', { kind: 'cast' }), T('sound', { name: 'magic' }), T('at', { mode: 'nearest', dist: 200, do: [T('hazard', { radius: 60, dps: D(12, m), duration: 5, color: e.c }), T('fx', { kind: 'poison', count: 20 }), T('each', { range: 64, max: 8, hit: [T('weaken', { pct: 30, sec: 4 })] })] })] }),
  blood: (e, m) => ({ n: 'Huyết Tế', d: 'Nổi cuồng 5 giây (kỹ năng mạnh thêm 60%) và nối dây hút máu kẻ địch gần nhất.', cd: 12, ic: 'em:🩸', a: [T('pose', { kind: 'glow', sec: 1, color: e.c }), T('sound', { name: 'roar' }), T('rage', { pct: 60, sec: 5 }), T('tether', { range: 140, dps: D(10, m), heal: 80, duration: 4, color: e.c, hit: [] })] }),
  void: (e, m) => ({ n: 'Cổng Hư Không', d: 'Mở một xoáy hút ngay chỗ đứng rồi dịch chuyển ra xa.', cd: 9, ic: 'em:🌀', a: [T('sound', { name: 'whoosh' }), T('pose', { kind: 'vanish', sec: 0.2 }), T('vortex', { radius: 60, power: 150, dps: D(7, m), duration: 1.8, color: e.c, hit: [], end: [T('fx', { kind: 'shadow', count: 12 })] }), T('blink', { distance: 110 })] }),
  time: (e) => ({ n: 'Tua Ngược', d: 'Mọi kỹ năng dùng lại được ngay, hồi 12 máu, thời gian chậm lại một nhịp.', cd: 22, ic: 'em:♻', a: [T('pose', { kind: 'cast' }), T('sound', { name: 'charge' }), T('refresh', { sec: 0 }), T('heal', { amount: 12 }), T('slowmo', { sec: 0.8 }), T('fx', { kind: 'star', count: 14 })] }),
  metal: (e, m) => ({ n: 'Bão Kiếm', d: '6 thanh kiếm xoay quanh người trong 5 giây.', cd: 11, ic: 'em:⚔', a: [T('sound', { name: 'whoosh' }), T('pose', { kind: 'spin' }), T('orbit', { count: 6, radius: 34, duration: 5, damage: D(8, m), sprite: 'knife', color: e.c, size: 1, trail: 'sparks', hit: [...e.hit(1)] })] }),
  sound: (e, m) => SK.scream(e, m),
  star: (e, m) => ({ n: 'Sao Băng', d: '3 ngôi sao băng rơi nhanh xuống các kẻ địch gần nhất.', cd: 8, ic: 'em:⭐', a: [T('pose', { kind: 'cast' }), T('sound', { name: 'magic' }), T('meteor', { count: 3, damage: D(16, m), radius: 36, delay: 0.4, every: 0.12, sprite: 'st:star', size: 1.6, color: e.c, hit: [...e.hit(1)], end: hitFx(e) })] }),
  beast: (e) => ({ n: 'Gầm Thét', d: 'Gầm lên: mình mạnh thêm 35%, nhanh thêm 35% trong 5 giây, kẻ địch quanh đó hoảng sợ.', cd: 12, ic: 'em:🐺', a: [T('pose', { kind: 'grow' }), T('sound', { name: 'roar' }), T('rage', { pct: 35, sec: 5 }), T('haste', { pct: 35, sec: 5 }), T('each', { range: 110, max: 8, hit: [T('fear', { sec: 1.4 })] }), T('shake', { power: 0.008 })] }),
  dragon: (e, m) => ({ n: 'Hơi Thở Rồng', d: 'Phun lửa rồng thành luồng ngắn trước mặt.', cd: 8, ic: 'em:🐉', a: [T('pose', { kind: 'stretch' }), T('sound', { name: 'fire' }), T('repeat', { times: 4, every: 0.14, do: [T('at', { mode: 'caster', do: [T('cone', { radius: 62, arc: 55, damage: D(7, m), color: e.c, hit: [...e.hit(1)] }), T('at', { mode: 'ahead', dist: 36, do: [T('fx', { kind: 'embers', count: 8 })] })] })] })] }),
  spirit: (e, m) => ({ ...SK.pet(e, m), n: 'Hồn Hộ Vệ', d: 'Gọi một hồn ma bay theo vai, tự bắn đạn đuổi khiến kẻ địch hoảng sợ.' }),
  crystal: (e, m) => ({ n: 'Mảnh Vỡ Pha Lê', d: 'Bắn 10 mảnh pha lê ra mọi hướng, mỗi mảnh xuyên được 1 kẻ địch.', cd: 8, ic: 'em:💎', a: [T('pose', { kind: 'spin' }), T('sound', { name: 'ice' }), shot(e, m, { pattern: 'ring', count: 10, damage: D(8, m), speed: 300, range: 180, sprite: 'st:diamond', pierce: 1, size: 1, hit: [...e.hit(1)] })] }),
  tech: (e, m) => ({ n: 'Trụ Súng Liên Thanh', d: 'Dựng một trụ súng bắn cực nhanh trong 6 giây.', cd: 11, ic: 'em:🤖', a: [T('pose', { kind: 'crouch' }), T('sound', { name: 'laser' }), T('at', { mode: 'ahead', dist: 24, do: [T('turret', { mode: 'stay', duration: 6, every: 0.4, range: 190, sprite: 'st:target', size: 1.6, color: e.c, do: [shot(e, m, { damage: D(5, m), speed: 460, range: 220, size: 0.8, hit: [...e.hit(1)] }), T('sound', { name: 'laser' })] })] })] }),
};

// ---------------------------------------------------------------- nội tại: [kích hoạt, hồi chiêu, khuôn]
const PASSIVE = {
  proc: (e, m) => ({ n: `${e.adj} Ấn Kích`, d: `NỘI TẠI - mỗi đòn đánh thường có 30% bồi thêm một nhát ${e.low} hình quạt.`, trig: { type: 'attack', chance: 30 }, cd: 0.4, ic: e.icon, a: [T('cone', { radius: 40, arc: 120, damage: D(8, m), color: e.c, hit: [...e.hit(1), T('fx', { kind: e.fx, count: 4 })] })] }),
  kill: (e) => ({ n: `${e.adj} Thu Hoạch`, d: 'NỘI TẠI - hạ một kẻ địch: hồi 8 máu và giảm 2 giây hồi chiêu mọi kỹ năng.', trig: { type: 'kill' }, cd: 0.1, ic: 'em:💀', a: [T('heal', { amount: 8 }), T('refresh', { sec: 2 }), T('fx', { kind: e.fx, count: 8 }), T('sticker', { sprite: e.st, size: 0.9, duration: 0.4, anim: 'rise', color: e.c })] }),
  thorn: (e, m) => ({ n: `${e.adj} Phản`, d: `NỘI TẠI - bị đánh trúng: phản lại một vụ nổ ${e.low} quanh người (3 giây một lần).`, trig: { type: 'hurt' }, cd: 3, ic: 'em:🌵', a: [T('area', { radius: 44, damage: D(10, m), color: e.c, hit: [...e.hit(1)], end: hitFx(e) })] }),
  ward: (e) => ({ n: `${e.adj} Hộ`, d: 'NỘI TẠI - cứ 8 giây tự tạo một lớp khiên chắn 15 sát thương.', trig: { type: 'timer', every: 8 }, cd: 1, ic: 'em:🔰', a: [T('barrier', { amount: 15, sec: 5, color: e.c }), T('fx', { kind: e.fx, count: 5 })] }),
  roll: (e, m) => ({ n: `${e.adj} Tích`, d: `NỘI TẠI - mỗi lần lăn né để lại một vùng ${e.low} cháy 2.5 giây.`, trig: { type: 'roll' }, cd: 2, ic: 'em:🍃', a: [T('hazard', { radius: 30, dps: D(8, m), duration: 2.5, color: e.c }), T('fx', { kind: e.fx, count: 8 })] }),
  low: (e) => ({ n: `${e.adj} Bất Khuất`, d: 'NỘI TẠI - máu tụt dưới 30%: nhận khiên 50 và chạy nhanh thêm 40% trong 5 giây (một lần mỗi vùng).', trig: { type: 'lowhp' }, cd: 1, ic: 'em:🫀', a: [T('barrier', { amount: 50, sec: 5, color: e.c }), T('haste', { pct: 40, sec: 5 }), T('pose', { kind: 'glow', sec: 1, color: e.c }), T('sound', { name: 'charge' })] }),
  stack: (e, m) => ({ n: `Tam ${e.adj} Ấn`, d: `NỘI TẠI - mỗi đòn đánh thường tích 1 dấu lên kẻ địch cạnh mình; đủ 3 dấu thì nổ, ${e.says}.`, trig: { type: 'attack', chance: 100 }, cd: 0.25, ic: 'em:🔔', a: [T('each', { range: 46, max: 3, hit: [T('stack', { need: 3, sec: 4, color: e.c, hit: [T('hurt', { amount: D(14, m) }), ...e.hit(1), T('sticker', { sprite: 'st:burst', size: 1.2, duration: 0.3, anim: 'grow', color: e.c })] })] })] }),
  pet: (e, m) => ({ n: `${e.adj} Tuỳ Tùng`, d: 'NỘI TẠI - cứ 12 giây một linh thú tự hiện ra bay theo và bắn đạn trong 8 giây.', trig: { type: 'timer', every: 12 }, cd: 1, ic: 'em:🦇', a: [T('turret', { mode: 'follow', duration: 8, every: 1.2, range: 150, sprite: e.icon, size: 1.2, color: e.c, do: [shot(e, m, { damage: D(6, m), speed: 300, homing: 3, size: 0.8, hit: [...e.hit(1)] })] })] }),
};

// ---------------------------------------------------------------- 6 vai trò: chỉ số gợi ý + 4 bộ khung [K, U, I, O, nội tại]
export const ROLES = {
  mage: { name: 'Pháp Sư', icon: '🪄', m: 1.1, hp: 85, speed: 140, weapon: 'sword', look: 'lib:wizard', desc: 'Sát thương phép tầm xa, dồn chiêu diện rộng.',
    sets: [['bolt', 'blast', 'shield', 'meteor', 'proc'], ['fan', 'zone', 'orbit', 'storm', 'ward'], ['chain', 'vortex', 'wall', 'sweep', 'roll'], ['rico', 'trap', 'beam', 'timeStop', 'stack']] },
  assassin: { name: 'Sát Thủ', icon: '🗡', m: 1.2, hp: 80, speed: 165, weapon: 'daggers', look: 'lib:villager-hatman', desc: 'Áp sát chớp nhoáng, dồn sát thương rồi rút lui.',
    sets: [['dashCut', 'blinkStrike', 'stealth', 'execute', 'kill'], ['boomer', 'hookFly', 'decoy', 'bladeStorm', 'kill'], ['fan', 'rush', 'stealth', 'execute', 'stack'], ['swap', 'comboDash', 'decoy', 'bladeStorm', 'roll']] },
  marksman: { name: 'Xạ Thủ', icon: '🏹', m: 1, hp: 80, speed: 150, weapon: 'spear', look: 'lib:swamp-hunter', desc: 'Bắn xa liên tục, giữ khoảng cách.',
    sets: [['pierce', 'barrage', 'trap', 'snipe', 'stack'], ['fan', 'bomb', 'rage', 'bigRain', 'proc'], ['rico', 'turret', 'hookFly', 'sweep', 'stack'], ['boomer', 'rain', 'stealth', 'meteor', 'proc']] },
  tank: { name: 'Hộ Vệ', icon: '🛡', m: 0.8, hp: 150, speed: 120, weapon: 'hammer', look: null, desc: 'Trâu bò, khống chế cứng, mở giao tranh.',
    sets: [['cleave', 'shield', 'hookPull', 'slam', 'thorn'], ['shock', 'aura', 'rush', 'fortress', 'thorn'], ['spikes', 'heal', 'wall', 'bigVortex', 'low'], ['scream', 'shield', 'leapSlam', 'timeStop', 'thorn']] },
  fighter: { name: 'Đấu Sĩ', icon: '⚔', m: 1, hp: 115, speed: 145, weapon: 'sword', look: 'lib:forest-hero', desc: 'Cận chiến lì đòn, càng đánh càng hăng.',
    sets: [['dashCut', 'cleave', 'rage', 'slam', 'low'], ['rush', 'spin', 'shield', 'breath', 'stack'], ['hookFly', 'shock', 'tether', 'execute', 'kill'], ['comboDash', 'spikes', 'aura', 'bladeStorm', 'low']] },
  support: { name: 'Trợ Thủ', icon: '✨', m: 0.75, hp: 95, speed: 140, weapon: 'spear', look: 'lib:villager-woman', desc: 'Khống chế, hồi máu, gọi trụ và linh thú đánh thay.',
    sets: [['bolt', 'heal', 'pet', 'timeStop', 'ward'], ['charm', 'buffAura', 'wall', 'bigVortex', 'ward'], ['markAll', 'turret', 'shield', 'army', 'pet'], ['trap', 'tether', 'decoy', 'storm', 'roll']] },
};
export const ELEMENTS = Object.fromEntries(Object.entries(EL).map(([k, e]) => [k, { name: e.name, icon: e.icon, color: e.c }]));
/** Phím của 4 chiêu chủ động. */
export const KIT_KEYS = ['K', 'U', 'I', 'O'];

let cache = null;
function build() {
  const out = [];
  const elKeys = Object.keys(EL);
  Object.entries(ROLES).forEach(([rk, R], ri) => {
    elKeys.forEach((ek, ei) => {
      const e = EL[ek];
      const set = R.sets[(ei + ri) % R.sets.length];
      const skills = set.slice(0, 4).map((k) => SK[k](e, R.m));
      // một nửa số tướng dùng chiêu đặc trưng của hệ ở phím I
      if ((ei + ri) % 2 === 0) skills[2] = SIG[ek](e, R.m);
      const passive = PASSIVE[set[4]](e, R.m);
      out.push({
        id: `${rk}-${ek}`, name: `${R.name} ${e.name}`, role: rk, roleName: R.name, el: ek, elName: e.name, icon: e.icon, color: e.c,
        desc: `${R.desc} Hệ ${e.name}: chiêu ${e.says}.`,
        stats: { hp: R.hp, speed: R.speed, weapon: R.weapon }, look: { asset: R.look, tint: e.c },
        skills: [...skills, passive],
      });
    });
  });
  return out;
}
/** Danh sách 126 tướng: { id, name, role, el, icon, color, desc, stats, look, skills: [{ n, d, cd, ic }] (4 chiêu + nội tại) }. */
export function kitList() {
  return (cache ??= build());
}
export const kitById = (id) => kitList().find((k) => k.id === id) ?? null;

/** Kỹ năng thứ i (0-3: chiêu K U I O, 4: nội tại) của một tướng, ở dạng kỹ năng của Xưởng kỹ năng. */
export function kitAbility(kitId, i) {
  const kit = kitById(kitId);
  const s = kit?.skills[i];
  if (!s) return null;
  return cleanAbility({ name: s.n, desc: s.d, icon: s.ic, owner: 'char', users: { hero: true, enemies: [] }, trigger: { type: 'key', ...(s.trig ?? {}) }, cooldown: s.cd, actions: structuredClone(s.a), kit: `${kitId}:${i}` });
}
export const kitAbilities = (kitId) => [0, 1, 2, 3, 4].map((i) => kitAbility(kitId, i)).filter(Boolean);
/** Mã kỹ năng trong dự án của chiêu thứ i của một tướng. */
export const kitAbilityId = (kitId, i) => `kit-${kitId}-${['k', 'u', 'i', 'o', 'p'][i]}`;

/**
 * Lấy cả bộ kỹ năng của một tướng vào dự án: thêm 5 kỹ năng (ghi đè bản cũ cùng tướng), gắn 4 chiêu vào phím K U I O.
 * stats = true: đổi cả máu / tốc độ / vũ khí của nhân vật theo vai trò. Trả về danh sách mã kỹ năng.
 */
export function applyKit(p, kitId, { stats = false, bind = true } = {}) {
  const kit = kitById(kitId);
  if (!kit) return [];
  p.abilities ??= {};
  const ids = [];
  kitAbilities(kitId).forEach((ab, i) => {
    const id = kitAbilityId(kitId, i);
    p.abilities[id] = ab;
    ids.push(id);
  });
  if (bind) {
    p.hero.slots = { J: 'attack', L: 'roll', ...(p.hero.slots ?? {}) };
    KIT_KEYS.forEach((k, i) => (p.hero.slots[k] = `ability:${ids[i]}`));
  }
  if (stats) {
    p.hero.hp = kit.stats.hp;
    p.hero.speed = kit.stats.speed;
    if (p.weapons?.[kit.stats.weapon]) p.hero.startWeapon = kit.stats.weapon;
  }
  return ids;
}
/** Lấy một chiêu lẻ của một tướng vào dự án (không gắn phím). Trả về mã kỹ năng. */
export function addKitSkill(p, kitId, i) {
  const ab = kitAbility(kitId, i);
  if (!ab) return null;
  p.abilities ??= {};
  const id = kitAbilityId(kitId, i);
  p.abilities[id] = ab;
  return id;
}
