// Giao diện HTML phủ trên khung game: HUD, menu chính, Lò Rèn, trạm nghỉ, kết quả, tạm dừng, nút cảm ứng.
import { stickerURL } from './stickers.js';
import { runAutoplay, runLab } from './autoplay.js';
import { initAudio, setVolumes, sfx, stopMusic } from './audio.js';
import { BOONS, systemsOf, upgradeCost } from './defaults.js';
import { input } from './input.js';
import { copyrightLine, project, setProject } from './project.js';
import { buyUpgrade, persist, save, unlockedPool, upgradeLevel } from './save.js';
import { campaign, isUnlocked, leveling, levelInfo, objectiveText, stageById, stages, starsOf, totalStars } from './campaign.js';
import { spriteInfo } from './custom.js';
import { ArenaMatch, SLOTS, SLOT_LABEL, arenaMaps, champions, fighterOf, newCode, openNet, skillPool } from './arena.js';
import { ROLES } from './kits.js';
import { cleanAbility } from './abilities.js';

const $ = (sel, root = document) => root.querySelector(sel);
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') el.style.cssText = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}
const coarse = () => window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window;
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function createUI(root, game, { embedded = false } = {}) {
  let scene = null;
  let icons = {};
  /** Ảnh biểu tượng: hình có sẵn (cung, dao, bom...), emoji / hình vẽ sẵn, hoặc hình bạn vẽ / nhập (khung đầu). */
  const iconCache = new Map();
  const iconSrc = (icon) => {
    if (!icon) return '';
    if (icons[icon]) return icons[icon];
    if (/^(em|st):/.test(icon)) return stickerURL(icon, 32);
    if (iconCache.has(icon)) return iconCache.get(icon);
    const a = project().assets?.[icon];
    if (!a?.src) return '';
    iconCache.set(icon, '');
    const img = new Image();
    img.onload = () => {
      const fw = a.frameW || img.height;
      const c = document.createElement('canvas');
      c.width = c.height = 32;
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = false;
      const k = 32 / Math.max(fw, img.height);
      g.drawImage(img, 0, 0, fw, img.height, (32 - fw * k) / 2, (32 - img.height * k) / 2, fw * k, img.height * k);
      iconCache.set(icon, c.toDataURL());
      hudCache.skill = null;
      hudCache.xslots = null;
    };
    img.src = a.src;
    return '';
  };
  let menuOpen = null;
  const hudCache = {};

  // ---------------------------------------------------------------- khung
  const hud = h('div', { class: 'tt-hud', hidden: true },
    h('div', { class: 'tt-top' },
      h('div', { class: 'tt-bars' },
        h('div', { class: 'tt-hp' }, h('div', { class: 'tt-hp-rally' }), h('div', { class: 'tt-hp-fill' }), h('span', { class: 'tt-hp-text' })),
        h('div', { class: 'tt-flasks' }),
      ),
      h('div', { class: 'tt-right' }, h('div', { class: 'tt-biome' }), h('div', { class: 'tt-objective', hidden: true }), h('canvas', { class: 'tt-minimap', width: 120, height: 48 })),
    ),
    h('div', { class: 'tt-bottom' },
      h('div', { class: 'tt-slot tt-weapon' }, h('img', { alt: '' }), h('span', { class: 'tt-key' }, 'J'), h('span', { class: 'tt-name' })),
      h('div', { class: 'tt-slot tt-skill' }, h('img', { alt: '' }), h('div', { class: 'tt-cd' }), h('span', { class: 'tt-key' }, 'K'), h('span', { class: 'tt-name' })),
      h('div', { class: 'tt-xslots' }),
      h('div', { class: 'tt-money' }, h('span', { class: 'tt-gold' }), h('span', { class: 'tt-ash' })),
    ),
    h('div', { class: 'tt-boss', hidden: true }, h('div', { class: 'tt-boss-name' }), h('div', { class: 'tt-boss-bar' }, h('div', { class: 'tt-boss-fill' }))),
    h('div', { class: 'tt-prompt', hidden: true }),
  );
  const toasts = h('div', { class: 'tt-toasts' });
  const overlay = h('div', { class: 'tt-overlay', hidden: true });
  const loading = h('div', { class: 'tt-loading' }, h('div', { class: 'tt-loading-title' }, 'Đang tải…'), h('div', { class: 'tt-loading-bar' }, h('div', {})));
  const touch = buildTouch();
  // dấu bản quyền ở góc màn hình (luôn hiện, kể cả khi chơi; không chặn bấm chuột)
  const mark = h('div', { class: 'tt-mark' });
  const syncMark = () => {
    const p = project();
    const m = p.copyright?.mark ?? 'both';
    mark.hidden = Boolean(p.meta?.lab) || m === 'none' || m === 'title';
    mark.textContent = `${copyrightLine(p)} · Làm bằng TG Studio`;
  };
  syncMark();
  game.events.on('hot', syncMark);
  root.append(hud, toasts, overlay, loading, touch, mark);
  window.addEventListener('tt-progress', (e) => ($('.tt-loading-bar div', loading).style.width = `${Math.round(e.detail * 100)}%`));

  function show(content) {
    overlay.replaceChildren(content);
    overlay.hidden = false;
    menuOpen = content;
    input.enabled = false;
    const first = overlay.querySelector('button:not([disabled])');
    first?.focus({ preventScroll: true });
  }
  function hideOverlay() {
    overlay.hidden = true;
    menuOpen = null;
    input.enabled = true;
    input.flush();
  }

  function toast(text) {
    const el = h('div', { class: 'tt-toast' }, text);
    toasts.append(el);
    setTimeout(() => el.classList.add('out'), 2600);
    setTimeout(() => el.remove(), 3200);
  }

  const button = (label, onclick, extra = {}) => h('button', { type: 'button', class: `tt-btn ${extra.class ?? ''}`, onclick: () => { sfx('select'); onclick(); }, disabled: extra.disabled }, label);

  // ---------------------------------------------------------------- menu chính
  function title() {
    const p = project();
    hud.hidden = true;
    show(h('div', { class: 'tt-panel tt-title' },
      h('h1', {}, p.name),
      h('p', { class: 'tt-sub' }, p.description),
      h('div', { class: 'tt-menu' },
        campaign() ? button(`🗺 Chiến dịch  ·  ★ ${totalStars()}/${stages().length * 3}`, worldMap, { class: 'primary' }) : null,
        button(campaign() ? '▶ Chơi tự do (qua mọi vùng)' : '▶ Bắt đầu lượt mới', () => start(), { class: campaign() ? '' : 'primary' }),
        sys().forge ? button(`⚒ Lò Rèn  ·  ${save.ash} Tro`, forge) : null,
        sys().arena ? button('⚔ Đấu trường', arenaMenu) : null,
        sys().skillbook ? button('📜 Thư viện kỹ năng', skillbook) : null,
        sys().shrine ? button(`⛩ Đền ước nguyện${save.pendingBoon ? ' ✓' : ''}`, shrine) : null,
        sys().quests ? button(`📋 Nhiệm vụ${save.quest ? ` · ${questLabel(save.quest)}` : ''}`, quests) : null,
        button('? Cách chơi', howto),
        button('⚙ Cài đặt', () => settings(title)),
        coarse() && document.fullscreenEnabled && !document.fullscreenElement ? button('⛶ Toàn màn hình', () => document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {}).finally(title)) : null,
      ),
      ['both', 'title'].includes(p.copyright?.mark ?? 'both') ? h('p', { class: 'tt-copy' }, copyrightLine(p)) : null,
      h('p', { class: 'tt-best' }, `Kỷ lục: tới vùng ${Math.min(save.best.biome + 1, p.biomes.length)}/${p.biomes.length} · thắng ${save.best.wins} lần · ${save.best.runs} lượt chơi`),
    ));
  }

  function start(stageId = null) {
    initAudio();
    hideOverlay();
    hud.hidden = false;
    scene.startRun(stageId);
  }

  // ---------------------------------------------------------------- chiến dịch chinh phục
  const STAR = (n, of = 3) => '★'.repeat(n) + '☆'.repeat(Math.max(0, of - n));
  function levelBar() {
    if (!leveling().enabled) return null;
    const L = levelInfo();
    return h('div', { class: 'tt-level' }, h('strong', {}, `Cấp ${L.level}`), h('div', { class: 'tt-xp' }, h('div', { style: `width:${L.level >= L.max ? 100 : Math.round((L.into / L.need) * 100)}%` })), h('small', {}, L.level >= L.max ? 'Cấp tối đa' : `${L.into}/${L.need} KN`));
  }
  function worldMap() {
    const c = campaign();
    if (!c) return title();
    hud.hidden = true;
    const list = stages();
    const current = list.find((st) => isUnlocked(st.id) && !starsOf(st.id))?.id;
    show(h('div', { class: 'tt-panel tt-map' },
      h('div', { class: 'tt-map-head' },
        h('div', {}, h('h2', {}, c.title || project().name), h('small', {}, `★ ${totalStars()}/${list.length * 3} · ${list.filter((st) => starsOf(st.id)).length}/${list.length} màn đã chinh phục`)),
        levelBar(),
      ),
      h('div', { class: 'tt-chapters' }, ...c.chapters.map((ch, ci) => h('div', { class: 'tt-chapter' },
        h('div', { class: 'tt-chapter-name' }, `Chương ${ci + 1} · ${ch.name}`),
        h('div', { class: 'tt-nodes' }, ...ch.stages.map((st, si) => {
          const open = isUnlocked(st.id);
          const stars = starsOf(st.id);
          return h('button', { type: 'button', class: `tt-node${open ? '' : ' locked'}${st.id === current ? ' current' : ''}${st.objective?.type === 'boss' ? ' boss' : ''}`, disabled: !open, 'data-stage': st.id, onclick: () => (sfx('select'), stageBrief(st.id)) },
            h('span', { class: 'tt-node-num' }, open ? (st.objective?.type === 'boss' ? '☠' : String(si + 1)) : '🔒'),
            h('span', { class: 'tt-node-name' }, st.name),
            h('span', { class: 'tt-node-stars' }, open ? STAR(stars) : ''),
          );
        })),
      ))),
      h('div', { class: 'tt-menu row' }, button('← Màn hình chính', title), sys().forge ? button(`⚒ Lò Rèn · ${save.ash} Tro`, () => forge(worldMap)) : null),
    ));
  }
  function stageBrief(id) {
    const st = stageById(id);
    if (!st) return worldMap();
    const biome = project().biomes.find((b) => b.id === st.biome);
    show(h('div', { class: 'tt-panel tt-small' },
      h('small', { class: 'tt-sub' }, `Chương ${st.chapter + 1} · ${st.chapterName}`),
      h('h2', {}, st.name),
      h('div', { class: 'tt-stats' },
        h('div', {}, h('span', {}, 'Mục tiêu'), h('strong', {}, objectiveText(st.objective))),
        h('div', {}, h('span', {}, 'Vùng đất'), h('strong', {}, biome?.name ?? '?')),
        h('div', {}, h('span', {}, 'Sao tốt nhất'), h('strong', { class: 'tt-gold-text' }, STAR(starsOf(id)))),
        h('div', {}, h('span', {}, '★★★ khi'), h('strong', {}, `≤ 1 bình máu · dưới ${fmtTime(st.par ?? 180)}`)),
        st.reward?.ash && !starsOf(id) ? h('div', {}, h('span', {}, 'Thưởng lần đầu'), h('strong', {}, `${st.reward.ash} Tro`)) : null,
      ),
      h('div', { class: 'tt-menu' },
        button('⚔ Vào trận', () => dialogue(st.before, () => start(id)), { class: 'primary' }),
        button('← Bản đồ', worldMap),
      ),
    ));
  }
  /** Chân dung người nói: nhân vật chính, kẻ địch (theo tên) hoặc người dẫn chuyện. */
  function portrait(speaker) {
    const p = project();
    let info = null;
    if (speaker && speaker === p.hero.name) {
      info = p.hero.asset ? spriteInfo(p.hero.asset) : p.genre === 'topdown' ? { tile: p.hero.sprite ?? 97 } : { src: 'assets/knight/combat-ready-idle.png', frameW: 22, frameH: 24 };
    } else if (speaker) {
      const e = Object.values(p.enemies).find((x) => x.name === speaker);
      if (e) info = e.asset ? spriteInfo(e.asset) : p.genre === 'topdown' ? { tile: e.sprite ?? 123 } : null;
    }
    const c = h('canvas', { class: 'tt-portrait', width: 64, height: 64 });
    if (!info) return speaker ? c : null;
    const img = new Image();
    img.onload = () => {
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      const [sx, sy, sw, sh] = info.tile != null ? [(info.tile % 12) * 16, Math.floor(info.tile / 12) * 16, 16, 16] : [0, 0, info.frameW, info.frameH];
      const k = Math.min(64 / sw, 64 / sh);
      ctx.drawImage(img, sx, sy, sw, sh, (64 - sw * k) / 2, 64 - sh * k, sw * k, sh * k);
    };
    img.src = info.tile != null ? 'assets/tiles/tinydungeon.png' : info.src;
    return c;
  }
  /** Hội thoại cốt truyện: bấm / Space / Enter để xem tiếp. */
  function dialogue(lines, done) {
    const list = (lines ?? []).filter((l) => l?.text);
    if (!list.length) return done();
    let i = 0;
    const step = () => {
      if (i >= list.length) return done();
      const l = list[i++];
      const box = h('div', { class: `tt-dialog${l.speaker ? '' : ' narrator'}` },
        portrait(l.speaker),
        h('div', { class: 'tt-dialog-body' }, l.speaker ? h('strong', {}, l.speaker) : null, h('p', {}, l.text), h('small', {}, i < list.length ? 'Bấm để xem tiếp ▶' : 'Bấm để bắt đầu ▶')),
      );
      box.addEventListener('click', () => (sfx('select'), step()));
      show(h('div', { class: 'tt-dialog-wrap' }, box, h('button', { type: 'button', class: 'tt-btn tt-skip', onclick: () => done() }, 'Bỏ qua ⏭')));
      box.tabIndex = 0;
      box.focus();
      box.addEventListener('keydown', (e) => (e.code === 'Space' || e.code === 'Enter') && (e.preventDefault(), step()));
    };
    step();
  }
  function campaignResults(r) {
    const c = r.campaign;
    const st = c.stage;
    const labels = ['Qua màn', 'Dùng ≤ 1 bình máu', `Xong dưới ${fmtTime(st.par ?? 180)}`];
    const view = () => show(h('div', { class: 'tt-panel tt-small' },
      h('h2', { class: r.victory ? 'win' : 'lose' }, r.victory ? 'Chinh phục thành công!' : 'Thất bại'),
      h('p', { class: 'tt-sub' }, st.name),
      r.victory ? h('div', { class: 'tt-bigstars' }, ...[0, 1, 2].map((k) => h('span', { class: k < c.stars ? 'on' : '' }, '★'))) : null,
      r.victory ? h('div', { class: 'tt-star-list' }, ...labels.map((t, k) => h('span', { class: k < c.stars ? 'on' : '' }, `${k < c.stars ? '★' : '☆'} ${t}`))) : null,
      h('div', { class: 'tt-stats' },
        h('div', {}, h('span', {}, 'Kinh nghiệm'), h('strong', {}, `+${c.xp}`)),
        c.levelAfter > c.levelBefore ? h('div', {}, h('span', {}, 'Lên cấp!'), h('strong', { class: 'win' }, `Cấp ${c.levelBefore} → ${c.levelAfter}`)) : null,
        c.rewardAsh ? h('div', {}, h('span', {}, 'Thưởng chinh phục'), h('strong', {}, `+${c.rewardAsh} Tro`)) : null,
        h('div', {}, h('span', {}, 'Kẻ địch đã hạ'), h('strong', {}, r.kills)),
        r.questDone ? h('div', {}, h('span', {}, '📋 Nhiệm vụ xong'), h('strong', { class: 'win' }, `+${r.questDone.reward} Tro`)) : null,
        h('div', {}, h('span', {}, 'Thời gian'), h('strong', {}, fmtTime(r.time))),
      ),
      levelBar(),
      h('div', { class: 'tt-menu' },
        c.next ? button(`▶ Màn tiếp: ${c.next.name}`, () => stageBrief(c.next.id), { class: 'primary' }) : null,
        button('🔁 Chơi lại màn', () => (scene.attract(), dialogue([], () => start(st.id))), { class: c.next ? '' : 'primary' }),
        button('🗺 Bản đồ chinh phục', () => (scene.attract(), worldMap())),
      ),
    ));
    if (r.victory && st.after?.length) dialogue(st.after, view);
    else view();
  }

  function forge(back = title) {
    const p = project();
    const list = h('div', { class: 'tt-list' },
      ...p.upgrades.map((up) => {
        const level = upgradeLevel(up.id);
        const maxed = level >= up.max;
        const cost = upgradeCost(up, level);
        return h('div', { class: 'tt-row' },
          h('div', { class: 'tt-row-main' }, h('strong', {}, up.name), h('span', { class: 'tt-dim' }, `${up.desc} (${level}/${up.max})`)),
          maxed ? h('span', { class: 'tt-tag' }, 'Tối đa')
            : button(`${cost} Tro`, () => {
              if (buyUpgrade(up.id)) {
                sfx('pickup');
                forge(back);
              } else sfx('warn');
            }, { disabled: save.ash < cost }),
        );
      }));
    show(h('div', { class: 'tt-panel' },
      h('h2', {}, '⚒ Lò Rèn'),
      h('p', { class: 'tt-dim' }, `Bạn có ${save.ash} Tro. Tro rơi ra khi hạ kẻ địch và chỉ được giữ lại khi bạn tới cổng ra của một vùng.`),
      list,
      h('div', { class: 'tt-menu row' }, button('← Quay lại', back)),
    ));
  }

  // ---------------------------------------------------------------- cơ chế trong game: thư viện kỹ năng, đền ước nguyện, nhiệm vụ
  const sys = () => systemsOf(project());
  function skillbook() {
    const p = project();
    const pool = unlockedPool();
    const pick = (kind, id) => { save.start[kind] = id; persist(); sfx('pickup'); skillbook(); };
    const curS = pool.skills.includes(save.start.skill) ? save.start.skill : p.hero.startSkill;
    const curW = pool.weapons.includes(save.start.weapon) ? save.start.weapon : p.hero.startWeapon;
    show(h('div', { class: 'tt-panel' },
      h('h2', {}, '📜 Thư viện kỹ năng'),
      h('p', { class: 'tt-dim' }, 'Chọn kỹ năng phím K và vũ khí mang theo khi bắt đầu lượt mới. Mở khoá thêm ở Lò Rèn.'),
      h('h3', {}, 'Kỹ năng (phím K)'),
      h('div', { class: 'tt-cards' }, ...pool.skills.map((id) => h('button', { type: 'button', class: `tt-card${id === curS ? ' on' : ''}`, onclick: () => pick('skill', id) }, h('img', { src: iconSrc(p.skills[id]?.icon ?? p.skills[id]?.kind ?? id), alt: '' }), h('strong', {}, p.skills[id]?.name ?? id), h('span', {}, id === curS ? '✓ Đang mang' : p.skills[id]?.desc ?? '')))),
      h('h3', {}, 'Vũ khí'),
      h('div', { class: 'tt-cards' }, ...pool.weapons.map((id) => h('button', { type: 'button', class: `tt-card${id === curW ? ' on' : ''}`, onclick: () => pick('weapon', id) }, h('img', { src: iconSrc(p.weapons[id]?.icon ?? id), alt: '' }), h('strong', {}, p.weapons[id]?.name ?? id), h('span', {}, id === curW ? '✓ Đang mang' : '')))),
      h('div', { class: 'tt-menu row' }, button('← Quay lại', title)),
    ));
  }
  function shrine() {
    const cost = sys().shrineCost;
    const pending = BOONS.find((b) => b.id === save.pendingBoon);
    show(h('div', { class: 'tt-panel tt-small' },
      h('h2', {}, '⛩ Đền ước nguyện'),
      h('p', { class: 'tt-dim' }, pending ? `Lời ước đã thành: "${pending.name}" - ${pending.desc} (có hiệu lực ở lượt chơi tới).` : `Dâng ${cost} Tro để nhận một phúc lành ngẫu nhiên cho lượt chơi tới. Bạn có ${save.ash} Tro.`),
      h('div', { class: 'tt-menu' },
        pending ? null : button(`🙏 Dâng ${cost} Tro`, () => {
          if (save.ash < cost) return sfx('warn');
          save.ash -= cost;
          save.pendingBoon = BOONS[Math.floor(Math.random() * BOONS.length)].id;
          persist();
          sfx('pickup');
          shrine();
        }, { disabled: save.ash < cost, class: 'primary' }),
        button('← Quay lại', title)),
    ));
  }
  const questLabel = (q) => ({ kills: `Hạ ${q.n} kẻ địch`, biome: `Tới vùng ${q.n + 1}`, win: 'Thắng một lượt', noflask: 'Thắng không dùng bình máu', gold: `Gom ${q.n} vàng` }[q.kind] ?? '');
  function quests() {
    const n = project().biomes.length;
    const seed = save.best.runs;
    const all = [
      { kind: 'kills', n: 15 + (seed % 4) * 10, reward: 20 + (seed % 4) * 10 },
      { kind: 'biome', n: Math.min(n - 1, 1 + (seed % Math.max(1, n - 1))), reward: 25 + 10 * Math.min(n - 1, 1 + (seed % Math.max(1, n - 1))) },
      { kind: 'gold', n: 100 + (seed % 3) * 80, reward: 25 + (seed % 3) * 10 },
      { kind: 'win', n: 1, reward: 80 },
      { kind: 'noflask', n: 1, reward: 140 },
    ];
    const offers = [all[seed % 3], all[(seed + 1) % 3], all[3 + (seed % 2)]];
    show(h('div', { class: 'tt-panel' },
      h('h2', {}, '📋 Bảng nhiệm vụ'),
      h('p', { class: 'tt-dim' }, save.quest ? `Đang làm: ${questLabel(save.quest)} → thưởng ${save.quest.reward} Tro.` : 'Nhận một nhiệm vụ - hoàn thành trong một lượt chơi để được thưởng Tro.'),
      h('div', { class: 'tt-cards' }, ...offers.map((q) => h('button', { type: 'button', class: `tt-card${save.quest && save.quest.kind === q.kind && save.quest.n === q.n ? ' on' : ''}`, onclick: () => { save.quest = q; persist(); sfx('pickup'); quests(); } }, h('strong', {}, questLabel(q)), h('span', {}, `Thưởng ${q.reward} Tro`)))),
      h('div', { class: 'tt-menu row' }, save.quest ? button('Bỏ nhiệm vụ', () => { save.quest = null; persist(); quests(); }) : null, button('← Quay lại', title)),
    ));
  }

  function howto() {
    show(h('div', { class: 'tt-panel' },
      h('h2', {}, 'Cách chơi'),
      h('div', { class: 'tt-keys' },
        ...(project().genre === 'topdown'
          ? [
            ['WASD / mũi tên', 'Đi 8 hướng'], ['Chuột', 'Ngắm hướng chém / bắn'], ['J / chuột trái', 'Chém (bấm liên tục để ra chuỗi đòn)'],
            ['K / chuột phải', 'Kỹ năng phụ'], ['Space / L / Shift', 'Lướt né: không bị trúng đòn khi đang lướt'], ['Q', 'Uống bình máu'],
            ['E', 'Mở rương, lấy vũ khí, xuống tầng'], ['Esc', 'Tạm dừng'],
          ]
          : [
            ['A D / ← →', 'Di chuyển'], ['Space / W / ↑', 'Nhảy (bấm thêm lần nữa trên không để nhảy đôi)'], ['Giữ S / ↓ (hoặc S + Space)', 'Nhảy xuống qua bục gỗ'],
            ['J / chuột trái', 'Chém (bấm liên tục để ra chuỗi đòn)'], ['K / chuột phải', 'Kỹ năng phụ'], ['L / Shift', 'Lăn né: không bị trúng đòn khi đang lăn'],
            ['Q', 'Uống bình máu'], ['E', 'Mở rương, lấy vũ khí, đi qua cổng'], ['Esc', 'Tạm dừng'],
          ]).map(([k, v]) => h('div', { class: 'tt-key-row' }, h('kbd', {}, k), h('span', {}, v))),
      ),
      h('p', { class: 'tt-dim' }, 'Kẻ địch luôn báo trước bằng dấu "!" và chớp đỏ trước khi đánh: hãy lăn qua đòn đánh. Sau khi trúng đòn, đánh trả ngay để hồi lại phần máu màu cam. Tay cầm chơi game và điện thoại cảm ứng cũng dùng được.'),
      h('div', { class: 'tt-menu row' }, button('← Quay lại', title)),
    ));
  }

  function settings(back) {
    const s = save.settings;
    const slider = (label, key) => {
      const input = h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: s[key] });
      input.addEventListener('input', () => {
        s[key] = Number(input.value);
        setVolumes({ [key]: s[key] });
        persist();
      });
      return h('label', { class: 'tt-setting' }, h('span', {}, label), input);
    };
    const shake = h('input', { type: 'checkbox' });
    shake.checked = s.shake;
    shake.addEventListener('change', () => {
      s.shake = shake.checked;
      persist();
    });
    const fill = h('input', { type: 'checkbox' });
    fill.checked = Boolean(s.fill);
    fill.addEventListener('change', () => {
      s.fill = fill.checked;
      persist();
      window.dispatchEvent(new Event('resize'));
    });
    show(h('div', { class: 'tt-panel' },
      h('h2', {}, '⚙ Cài đặt'),
      slider('Âm lượng hiệu ứng', 'sfx'),
      slider('Âm lượng nhạc', 'music'),
      h('label', { class: 'tt-setting' }, h('span', {}, 'Rung màn hình'), shake),
      h('label', { class: 'tt-setting' }, h('span', {}, 'Lấp đầy màn hình (pixel kém sắc nét hơn)'), fill),
      h('div', { class: 'tt-menu row' }, button('← Quay lại', back)),
    ));
  }


  // ---------------------------------------------------------------- ⚔ đấu trường: chọn tướng, đổi chiêu, chọn bản đồ, đấu với máy / online
  const buildKey = () => `tg-web.arena.${project().id}`;
  const loadBuild = () => {
    try {
      const b = JSON.parse(localStorage.getItem(buildKey()) ?? 'null');
      if (b && typeof b === 'object') return { champ: String(b.champ ?? ''), slots: b.slots && typeof b.slots === 'object' ? b.slots : {}, map: String(b.map ?? 'arena-plat'), role: String(b.role ?? '') };
    } catch {
      // không đọc được: dùng mặc định
    }
    return { champ: '', slots: {}, map: 'arena-plat', role: '' };
  };
  let arenaBuild = null;
  let arenaMatch = null;
  let arenaBase = null;
  const keepBuild = () => {
    try { localStorage.setItem(buildKey(), JSON.stringify(arenaBuild)); } catch { /* chế độ ẩn danh */ }
  };
  const champIcon = (icon) => (/^(em|st):/.test(icon ?? '') ? stickerURL(icon, 32) : iconSrc(icon || 'bow'));
  function arenaMenu() {
    hud.hidden = true;
    if (arenaMatch && !arenaMatch.ended) return;
    const p = project();
    arenaBuild ??= loadBuild();
    const b = arenaBuild;
    const all = champions(p);
    const champ = all.find((c) => c.id === b.champ) ?? all[0];
    if (b.champ !== champ.id) { b.champ = champ.id; b.slots = {}; }
    const f = fighterOf(b, p);
    const roles = { '': 'Tất cả', ...(p.roster?.length ? { own: '⭐ Của game' } : {}), ...Object.fromEntries(Object.entries(ROLES).map(([k, r]) => [k, `${r.icon} ${r.name}`])) };
    const list = all.filter((c) => !b.role || c.role === b.role);
    const maps = arenaMaps(p);
    show(h('div', { class: 'tt-panel tt-arena-menu' },
      h('h2', {}, '⚔ Đấu trường'),
      h('div', { class: 'tt-ar-cols' },
        h('div', { class: 'tt-ar-left' },
          h('div', { class: 'tt-ar-roles' }, ...Object.entries(roles).map(([k, l]) => h('button', { type: 'button', class: `tt-chip${b.role === k ? ' on' : ''}`, onclick: () => { b.role = k; arenaMenu(); } }, l))),
          h('div', { class: 'tt-ar-grid' }, ...list.map((c) => h('button', { type: 'button', class: `tt-ar-champ${c.id === champ.id ? ' on' : ''}`, 'data-champ': c.id, title: c.name, onclick: () => { b.champ = c.id; b.slots = {}; keepBuild(); arenaMenu(); } }, h('img', { src: champIcon(c.icon), alt: '' }), h('span', {}, c.name))))),
        h('div', { class: 'tt-ar-right' },
          h('div', { class: 'tt-ar-head' }, h('img', { src: champIcon(champ.icon), alt: '' }), h('div', {}, h('strong', {}, champ.name), h('small', {}, `${champ.roleName} · ❤ ${champ.hp} · 🏃 ${champ.speed}`))),
          h('div', { class: 'tt-ar-slots' }, ...SLOTS.map((s) => {
            const a = f.abilities[s];
            return h('button', { type: 'button', class: `tt-ar-slot${b.slots[s] ? ' changed' : ''}`, 'data-slot': s, title: a?.desc ?? 'Chọn chiêu', onclick: () => arenaPick(s) },
              h('em', {}, SLOT_LABEL[s]), a ? h('img', { src: champIcon(a.icon), alt: '' }) : null, h('span', {}, a?.name ?? '(trống)'), h('small', {}, '🔧 đổi'));
          })),
          b.slots && Object.keys(b.slots).length ? button('↺ Về bộ chiêu gốc của tướng', () => { b.slots = {}; keepBuild(); arenaMenu(); }) : null,
          h('h3', {}, 'Bản đồ'),
          h('div', { class: 'tt-ar-maps' }, ...maps.map((m) => h('button', { type: 'button', class: `tt-chip${b.map === m.id ? ' on' : ''}`, 'data-map': m.id, title: m.desc, onclick: () => { b.map = m.id; keepBuild(); arenaMenu(); } }, m.name))),
          h('div', { class: 'tt-menu' },
            button('🤖 Đấu với máy', () => arenaBot(), { class: 'primary' }),
            h('div', { class: 'tt-menu row' }, button('🌐 Tạo phòng online', () => arenaHost()), button('🔑 Vào phòng', () => arenaJoinAsk())),
            button('← Màn hình chính', () => (embedded ? arenaMenu() : title())),
          ),
        ),
      ),
    ));
  }
  function arenaPick(slot, query = '') {
    const p = project();
    const pool = skillPool(p);
    const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase();
    const q = norm(query);
    const found = pool.filter((x) => !q || norm(`${x.name} ${x.desc} ${x.from}`).includes(q)).slice(0, 90);
    const input = h('input', { type: 'search', class: 'tt-input', placeholder: 'Tìm chiêu: lửa, móc, choáng, trụ, hồi máu…', value: query });
    let t = 0;
    input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { arenaPick(slot, input.value); const i2 = overlay.querySelector('.tt-input'); i2?.focus(); i2?.setSelectionRange(i2.value.length, i2.value.length); }, 200); });
    show(h('div', { class: 'tt-panel tt-arena-menu' },
      h('h2', {}, `🔧 Chọn chiêu cho ô ${SLOT_LABEL[slot]}`),
      input,
      h('div', { class: 'tt-ar-pool' }, ...found.map((x) => h('button', { type: 'button', class: 'tt-ar-skill', 'data-pick': x.ref, title: x.desc, onclick: () => { arenaBuild.slots[slot] = x.ref; keepBuild(); arenaMenu(); } },
        h('img', { src: champIcon(x.icon), alt: '' }), h('span', {}, h('strong', {}, x.name), h('small', {}, `${x.from} - ${x.desc}`))))),
      h('div', { class: 'tt-menu row' }, button('← Quay lại', arenaMenu)),
    ));
  }
  const arenaEnd = (res) => {
    window.TG_PROJECT = setProject(arenaBase);
    arenaMatch = null;
    stopMusic();
    scene.quitToMenu();
    hud.hidden = true;
    sfx(res.result === 'win' ? 'chest' : 'die');
    show(h('div', { class: 'tt-panel tt-small' },
      h('h2', { class: res.result === 'win' ? 'win' : 'lose' }, res.result === 'win' ? '🏆 Chiến thắng!' : 'Thất bại'),
      h('p', { class: 'tt-dim' }, `${res.mine.name} ${res.score.me} : ${res.score.them} ${res.rival?.name ?? ''}${res.why ? ` · ${res.why}` : ''}`),
      h('div', { class: 'tt-menu' }, button('⚔ Đấu tiếp', arenaMenu, { class: 'primary' }), embedded ? null : button('← Màn hình chính', title)),
    ));
  };
  const startMatch = (opts) => {
    initAudio();
    arenaBase = project();
    hideOverlay();
    hud.hidden = false;
    arenaMatch = new ArenaMatch({ game, base: arenaBase, ...opts, ui: { onEnd: arenaEnd } });
    window.TG_ARENA.match = arenaMatch;
    arenaMatch.start();
  };
  function arenaBot() {
    const p = project();
    arenaBuild ??= loadBuild();
    const mine = fighterOf(arenaBuild, p);
    const others = champions(p).filter((c) => c.id !== arenaBuild.champ && c.role !== 'own');
    const rival = fighterOf({ champ: others[Math.floor(Math.random() * others.length)].id }, p);
    startMatch({ mine, rival, mapId: arenaBuild.map, bot: true, side: 'host' });
  }
  /** Thông tin tướng của đối thủ gửi qua mạng: làm sạch trước khi dùng. */
  const cleanFighter = (x) => ({
    name: String(x?.name ?? 'Đối thủ').slice(0, 30),
    icon: typeof x?.icon === 'string' ? x.icon.slice(0, 40) : 'em:⚔',
    hp: Math.max(20, Math.min(999, Number(x?.hp) || 100)),
    speed: Math.max(60, Math.min(300, Number(x?.speed) || 140)),
    look: { asset: typeof x?.look?.asset === 'string' ? x.look.asset.slice(0, 60) : null, sprite: Number.isInteger(x?.look?.sprite) ? x.look.sprite : 'knight', scale: Math.max(0.6, Math.min(2.5, Number(x?.look?.scale) || 1.25)) },
    abilities: Object.fromEntries(SLOTS.filter((s) => x?.abilities?.[s]).map((s) => [s, cleanAbility(x.abilities[s])])),
  });
  async function arenaHost(code = newCode(), { local = false } = {}) {
    const p = project();
    arenaBuild ??= loadBuild();
    const mine = fighterOf(arenaBuild, p);
    const cancel = { net: null };
    show(h('div', { class: 'tt-panel tt-small' },
      h('h2', {}, '🌐 Phòng đấu'),
      h('p', {}, 'Gửi mã này cho bạn của bạn (cùng mở game này, vào ⚔ Đấu trường → 🔑 Vào phòng):'),
      h('div', { class: 'tt-code', 'data-room': code }, code),
      h('p', { class: 'tt-dim', id: 'tt-room-status' }, '⏳ Đang mở phòng…'),
      h('div', { class: 'tt-menu' }, button('✕ Huỷ', () => { cancel.net?.close(); arenaMenu(); })),
    ));
    const status = (t) => { const el = overlay.querySelector('#tt-room-status'); if (el) el.textContent = t; };
    try {
      const net = (cancel.net = await openNet(code, 'host', { local }));
      status('⏳ Đang chờ người vào phòng…');
      net.onmsg = (m) => {
        if (m?.t !== 'hello') return;
        const rival = cleanFighter(m.f);
        net.send({ t: 'welcome', map: arenaBuild.map, f: mine });
        startMatch({ mine, rival, mapId: arenaBuild.map, net, side: 'host', code });
      };
    } catch (err) {
      status(`✕ ${err.message}`);
    }
  }
  function arenaJoinAsk() {
    const input = h('input', { class: 'tt-input tt-code-input', maxlength: 5, placeholder: 'MÃ PHÒNG', autocomplete: 'off' });
    show(h('div', { class: 'tt-panel tt-small' },
      h('h2', {}, '🔑 Vào phòng'),
      input,
      h('p', { class: 'tt-dim', id: 'tt-room-status' }, 'Nhập mã 5 ký tự bạn của bạn gửi.'),
      h('div', { class: 'tt-menu row' }, button('Vào', () => arenaJoin(input.value.trim().toUpperCase()), { class: 'primary' }), button('← Quay lại', arenaMenu)),
    ));
    input.focus();
  }
  async function arenaJoin(code, { local = false } = {}) {
    const status = (t) => { const el = overlay.querySelector('#tt-room-status'); if (el) el.textContent = t; };
    if (!/^[A-Z0-9]{5}$/.test(code)) return status('Mã phòng gồm 5 chữ / số.');
    const p = project();
    arenaBuild ??= loadBuild();
    const mine = fighterOf(arenaBuild, p);
    status('⏳ Đang kết nối…');
    try {
      const net = await openNet(code, 'guest', { local });
      let started = false;
      net.onmsg = (m) => {
        if (m?.t !== 'welcome' || started) return;
        started = true;
        const mapId = arenaMaps(p).some((x) => x.id === m.map) ? m.map : 'arena-plat';
        startMatch({ mine, rival: cleanFighter(m.f), mapId, net, side: 'guest', code });
      };
      net.send({ t: 'hello', f: mine });
      if (local) setTimeout(() => !started && status('Không thấy phòng này trên máy - kiểm tra mã.'), 4000);
    } catch (err) {
      status(`✕ ${err.message}`);
    }
  }
  // để kiểm thử tự động / gỡ lỗi
  window.TG_ARENA = { menu: () => arenaMenu(), bot: () => arenaBot(), host: (code, o) => arenaHost(code, o), join: (code, o) => arenaJoin(code, o), set: (patch) => { arenaBuild = { ...(arenaBuild ?? loadBuild()), ...patch }; keepBuild(); }, match: null };

  // ---------------------------------------------------------------- trong lượt chơi
  function pause() {
    if (menuOpen || !scene.pauseGame()) return;
    show(h('div', { class: 'tt-panel tt-small' },
      h('h2', {}, 'Tạm dừng'),
      h('div', { class: 'tt-menu' },
        button('▶ Chơi tiếp', resume, { class: 'primary' }),
        button('⚙ Cài đặt', () => settings(pause)),
        button(scene.arena ? '✕ Rời trận đấu' : '✕ Bỏ lượt này', () => {
          hideOverlay();
          if (scene.arena) return scene.arena.end('lose', 'Bạn đã rời trận.');
          stopMusic();
          scene.quitToMenu();
          title();
        }),
      ),
    ));
  }
  function resume() {
    hideOverlay();
    scene.resumeGame();
  }

  function rest({ run, offers, next }) {
    const shop = (label, item, price) => button(`${label} - ${price} vàng`, () => {
      if (scene.buyAtRest(item)) rest({ run: scene.run, offers, next });
      else sfx('warn');
    }, { disabled: run.gold < price });
    show(h('div', { class: 'tt-panel' },
      h('h2', {}, '🔥 Trạm nghỉ'),
      h('p', { class: 'tt-dim' }, `Tro đã được giữ lại (tổng ${save.ash}). Máu và bình máu được hồi đầy. Tiếp theo: ${next.name}.`),
      h('h3', {}, 'Chọn một phúc lành'),
      h('div', { class: 'tt-cards' },
        ...offers.map((boon) => h('button', { type: 'button', class: 'tt-card', onclick: () => {
          sfx('pickup');
          hideOverlay();
          scene.continueRun(boon.id);
        } }, h('img', { src: icons.scroll, alt: '' }), h('strong', {}, boon.name), h('span', {}, boon.desc))),
      ),
      sys().shop ? h('h3', {}, `Cửa hàng · ${run.gold} vàng`) : null,
      sys().shop ? h('div', { class: 'tt-menu row' },
        shop('Đổi vũ khí ngẫu nhiên', 'reroll', 120),
        shop('+1 bình máu', 'flask', 200),
      ) : null,
      sys().gamble ? h('div', { class: 'tt-menu row' },
        button(`🎲 Rương may rủi - ${sys().gambleCost} vàng`, () => {
          const msg = scene.gambleAtRest();
          if (msg) toast(msg);
          rest({ run: scene.run, offers, next });
        }, { disabled: run.gold < sys().gambleCost })) : null,
    ));
  }

  function results(r) {
    hud.hidden = true;
    stopMusic();
    if (r.campaign) return campaignResults(r);
    show(h('div', { class: 'tt-panel tt-small' },
      h('h2', { class: r.victory ? 'win' : 'lose' }, r.victory ? 'Chiến thắng!' : 'Bạn đã gục ngã'),
      h('div', { class: 'tt-stats' },
        h('div', {}, h('span', {}, 'Vùng đất'), h('strong', {}, `${r.biome + 1} · ${r.biomeName ?? ''}`)),
        h('div', {}, h('span', {}, 'Kẻ địch đã hạ'), h('strong', {}, r.kills)),
        h('div', {}, h('span', {}, 'Vàng'), h('strong', {}, r.gold)),
        h('div', {}, h('span', {}, 'Tro giữ được'), h('strong', {}, r.banked)),
        !r.victory && r.lost ? h('div', {}, h('span', {}, 'Tro bị mất'), h('strong', { class: 'lose' }, r.lost)) : null,
        h('div', {}, h('span', {}, 'Thời gian'), h('strong', {}, fmtTime(r.time))),
      ),
      h('div', { class: 'tt-menu' },
        button('▶ Chơi lại', () => {
          hideOverlay();
          scene.attract();
          start();
        }, { class: 'primary' }),
        button(`⚒ Lò Rèn · ${save.ash} Tro`, () => {
          scene.attract();
          forge();
        }),
        button('Màn hình chính', () => {
          scene.attract();
          title();
        }),
      ),
    ));
  }

  // ---------------------------------------------------------------- HUD
  function setText(el, key, text) {
    if (hudCache[key] === text) return;
    hudCache[key] = text;
    el.textContent = text;
  }
  function updateHud(d) {
    const pct = Math.max(0, d.hp / d.maxHp);
    const rally = Math.min(1, (d.hp + d.rally) / d.maxHp);
    $('.tt-hp-fill', hud).style.width = `${pct * 100}%`;
    $('.tt-hp-rally', hud).style.width = `${rally * 100}%`;
    setText($('.tt-hp-text', hud), 'hp', `${Math.ceil(d.hp)} / ${d.maxHp}`);
    const flaskKey = `${d.flasks}/${d.maxFlasks}`;
    if (hudCache.flasks !== flaskKey) {
      hudCache.flasks = flaskKey;
      $('.tt-flasks', hud).replaceChildren(...Array.from({ length: d.maxFlasks }, (_, i) => h('img', { src: icons.flask, class: i < d.flasks ? '' : 'used', alt: '' })));
    }
    setText($('.tt-gold', hud), 'gold', `◆ ${d.gold}`);
    setText($('.tt-ash', hud), 'ash', `✦ ${d.ash} Tro`);
    const p = project();
    if (hudCache.weapon !== d.weapon) {
      hudCache.weapon = d.weapon;
      const w = p.weapons[d.weapon];
      $('.tt-weapon img', hud).src = icons[w?.icon ?? d.weapon] ?? '';
      $('.tt-weapon .tt-name', hud).textContent = w?.name ?? '';
    }
    if (hudCache.skill !== d.skill) {
      hudCache.skill = d.skill;
      const s = p.skills[d.skill];
      $('.tt-skill img', hud).src = iconSrc(s?.icon ?? s?.kind ?? d.skill);
      $('.tt-skill .tt-name', hud).textContent = s?.name ?? '';
    }
    $('.tt-skill .tt-cd', hud).style.height = `${Math.max(0, 1 - d.skillReady) * 100}%`;
    // nút kỹ năng thêm (U I O, J / L gắn kỹ năng riêng)
    const xs = d.slots ?? [];
    const xkey = xs.map((x) => `${x.key}:${x.name}:${x.off}`).join('|');
    const box = $('.tt-xslots', hud);
    if (hudCache.xslots !== xkey) {
      hudCache.xslots = xkey;
      box.replaceChildren(...xs.map((x) => h('div', { class: `tt-xslot${x.off ? ' off' : ''}`, title: x.name }, h('div', { class: 'tt-cd' }), x.icon ? h('img', { class: 'tt-xicon', src: iconSrc(x.icon), alt: '' }) : null, h('span', { class: 'tt-key' }, x.key), h('span', { class: 'tt-xname' }, x.name.slice(0, 6)))));
    }
    xs.forEach((x, i) => { const cd = box.children[i]?.querySelector('.tt-cd'); if (cd) cd.style.height = `${Math.max(0, 1 - x.ready) * 100}%`; });
    const boss = $('.tt-boss', hud);
    if (d.boss) {
      boss.hidden = false;
      setText($('.tt-boss-name', hud), 'bossName', d.boss.name);
      $('.tt-boss-fill', hud).style.width = `${Math.max(0, d.boss.hp / d.boss.max) * 100}%`;
    } else boss.hidden = true;
  }

  function drawMinimap(m) {
    const canvas = $('.tt-minimap', hud);
    const ctx = canvas.getContext('2d');
    const cw = Math.floor(canvas.width / m.cols);
    const ch = Math.floor(canvas.height / m.rows);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const r of m.rooms) {
      if (!r.seen) continue;
      const x = r.c * cw;
      const y = r.r * ch;
      ctx.fillStyle = r.here ? '#ffd166' : { treasure: '#7ae0ff', exit: '#7dff9a', boss: '#ff6b6b', start: '#c9b8ff' }[r.kind] ?? '#6c6390';
      ctx.fillRect(x + 1, y + 1, cw - 2, ch - 2);
      ctx.fillStyle = '#2a2440';
      if (r.conn.R) ctx.fillRect(x + cw - 2, y + ch / 2 - 1, 3, 2);
      if (r.conn.D) ctx.fillRect(x + cw / 2 - 1, y + ch - 2, 2, 3);
    }
  }

  // ---------------------------------------------------------------- nút cảm ứng
  function buildTouch() {
    const pad = h('div', { class: 'tt-touch', hidden: true });
    const btn = (action, label, cls) => {
      const b = h('div', { class: `tt-tbtn ${cls}`, 'data-action': action }, label);
      const on = (e) => {
        e.preventDefault();
        initAudio();
        input.setVirtual(action, true);
        b.classList.add('on');
      };
      const off = (e) => {
        e.preventDefault();
        input.setVirtual(action, false);
        b.classList.remove('on');
      };
      b.addEventListener('pointerdown', on);
      b.addEventListener('pointerup', off);
      b.addEventListener('pointercancel', off);
      b.addEventListener('pointerleave', off);
      return b;
    };
    // cần điều khiển ảo 8 hướng: kéo ngón cái quanh tâm
    const knob = h('div', { class: 'tt-knob' });
    const stick = h('div', { class: 'tt-stick' }, knob);
    const dirs = ['left', 'right', 'up', 'down'];
    let stickId = null;
    const moveStick = (e) => {
      const r = stick.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      let dx = (e.clientX - cx) / (r.width / 2);
      let dy = (e.clientY - cy) / (r.height / 2);
      const len = Math.hypot(dx, dy);
      if (len > 1) (dx /= len), (dy /= len);
      knob.style.transform = `translate(${dx * 35}%, ${dy * 35}%)`;
      const topdown = project().genre === 'topdown';
      const want = { left: dx < -0.35, right: dx > 0.35, up: topdown ? dy < -0.35 : dy < -0.75, down: dy > (topdown ? 0.35 : 0.6) };
      for (const d of dirs) input.setVirtual(d, want[d]);
    };
    const releaseStick = (e) => {
      if (e.pointerId !== stickId) return;
      stickId = null;
      knob.style.transform = '';
      for (const d of dirs) input.setVirtual(d, false);
    };
    stick.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      initAudio();
      stickId = e.pointerId;
      stick.setPointerCapture(e.pointerId);
      moveStick(e);
    });
    stick.addEventListener('pointermove', (e) => e.pointerId === stickId && moveStick(e));
    stick.addEventListener('pointerup', releaseStick);
    stick.addEventListener('pointercancel', releaseStick);
    const topdown = project().genre === 'topdown';
    pad.append(
      h('div', { class: 'tt-tleft' }, stick),
      h('div', { class: 'tt-tright' }, btn('heal', '♥', 'small'), btn('interact', 'E', 'small'), ...['U', 'I', 'O'].filter((k) => project().hero.slots?.[k]).map((k) => btn({ U: 's4', I: 's5', O: 's6' }[k], k, 'small')), btn('skill', 'K', ''), btn('roll', '⟳', ''), btn('attack', '⚔', 'big'), btn('jump', topdown ? '💨' : '⤒', 'big')),
      h('div', { class: 'tt-tpause' }, btn('pause', 'II', 'small')),
    );
    const coarse = window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window;
    pad.hidden = !coarse;
    return pad;
  }

  // ---------------------------------------------------------------- sự kiện từ game
  game.events.on('scene-ready', (s) => {
    scene = s;
    icons = game.registry.get('icons') ?? {};
    loading.remove();
    setVolumes(save.settings);
    const params = new URLSearchParams(location.search);
    const stageParam = params.get('stage');
    if (stageParam && stageById(stageParam)) start(stageParam); // chơi thử một màn từ trình biên tập
    else if (project().meta?.lab) { start(); runLab(game, s); } // Sàn thử kỹ năng: vào thẳng, tự tung chiêu
    else if (params.has('arena')) arenaMenu(); // trình biên tập: thử Đấu trường
    else if (params.has('autoplay')) runAutoplay(game, s, { maxStages: Number(params.get('stages')) || 12, timePer: Number(params.get('time')) || 30 }); // bot phá đảo thử (Cố vấn AI)
    else if (params.has('preview')) start(); // khung xem trước cạnh trình biên tập: vào thẳng game
    else if (embedded && campaign()) worldMap(); // dự án có chiến dịch: vào bản đồ chinh phục
    else if (embedded) start(); // chơi thử từ trình biên tập: vào thẳng game
    else title();
  });
  game.events.on('scene-swap', (s) => {
    scene = s; // vùng đất khác kiểu bản đồ: cảnh game mới, lượt chơi giữ nguyên
    hud.hidden = s.mode !== 'playing';
  });
  game.events.on('hot', () => hideOverlay()); // cập nhật nóng từ trình biên tập: đóng bảng kết quả / menu đang mở
  game.events.on('hud', updateHud);
  game.events.on('minimap', drawMinimap);
  game.events.on('biome', (b) => {
    setText($('.tt-biome', hud), 'biome', `${b.index + 1}/${b.total} · ${b.name}`);
    if (project().meta?.lab) return; // khung xem kỹ năng: không hiện tên vùng mỗi lần sửa
    const banner = h('div', { class: 'tt-banner' }, h('small', {}, `Vùng ${b.index + 1}`), b.name);
    root.append(banner);
    setTimeout(() => banner.remove(), 2600);
  });
  game.events.on('toast', toast);
  game.events.on('objective', (text) => {
    const el = $('.tt-objective', hud);
    el.hidden = !text;
    if (text) setText(el, 'objective', `◎ ${text}`);
  });
  game.events.on('prompt', (label) => {
    const el = $('.tt-prompt', hud);
    el.hidden = !label;
    if (label) el.textContent = `${input.lastDevice === 'gamepad' ? 'LB' : input.lastDevice === 'touch' ? 'E' : 'E'}: ${label}`;
  });
  game.events.on('rest', rest);
  game.events.on('results', results);
  game.events.on('request-pause', pause);
  window.addEventListener('keydown', (e) => {
    if ((e.code === 'Escape' || e.code === 'KeyP') && menuOpen && scene?.mode === 'playing' && scene.scene.isPaused() && overlay.querySelector('.tt-small h2')?.textContent === 'Tạm dừng') {
      e.preventDefault();
      resume();
    }
  });
  window.addEventListener('pointerdown', () => initAudio(), { once: true });
  window.addEventListener('keydown', () => initAudio(), { once: true });

  return { toast, title };
}
