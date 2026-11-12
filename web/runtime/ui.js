// Giao diện HTML phủ trên khung game: HUD, menu chính, Lò Rèn, trạm nghỉ, kết quả, tạm dừng, nút cảm ứng.
import { initAudio, setVolumes, sfx, stopMusic } from './audio.js';
import { upgradeCost } from './defaults.js';
import { input } from './input.js';
import { project } from './project.js';
import { buyUpgrade, persist, save, upgradeLevel } from './save.js';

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
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function createUI(root, game, { embedded = false } = {}) {
  let scene = null;
  let icons = {};
  let menuOpen = null;
  const hudCache = {};

  // ---------------------------------------------------------------- khung
  const hud = h('div', { class: 'tt-hud', hidden: true },
    h('div', { class: 'tt-top' },
      h('div', { class: 'tt-bars' },
        h('div', { class: 'tt-hp' }, h('div', { class: 'tt-hp-rally' }), h('div', { class: 'tt-hp-fill' }), h('span', { class: 'tt-hp-text' })),
        h('div', { class: 'tt-flasks' }),
      ),
      h('div', { class: 'tt-right' }, h('div', { class: 'tt-biome' }), h('canvas', { class: 'tt-minimap', width: 120, height: 48 })),
    ),
    h('div', { class: 'tt-bottom' },
      h('div', { class: 'tt-slot tt-weapon' }, h('img', { alt: '' }), h('span', { class: 'tt-key' }, 'J'), h('span', { class: 'tt-name' })),
      h('div', { class: 'tt-slot tt-skill' }, h('img', { alt: '' }), h('div', { class: 'tt-cd' }), h('span', { class: 'tt-key' }, 'K'), h('span', { class: 'tt-name' })),
      h('div', { class: 'tt-money' }, h('span', { class: 'tt-gold' }), h('span', { class: 'tt-ash' })),
    ),
    h('div', { class: 'tt-boss', hidden: true }, h('div', { class: 'tt-boss-name' }), h('div', { class: 'tt-boss-bar' }, h('div', { class: 'tt-boss-fill' }))),
    h('div', { class: 'tt-prompt', hidden: true }),
  );
  const toasts = h('div', { class: 'tt-toasts' });
  const overlay = h('div', { class: 'tt-overlay', hidden: true });
  const loading = h('div', { class: 'tt-loading' }, h('div', { class: 'tt-loading-title' }, 'Đang tải…'), h('div', { class: 'tt-loading-bar' }, h('div', {})));
  const touch = buildTouch();
  root.append(hud, toasts, overlay, loading, touch);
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
        button('▶ Bắt đầu lượt mới', start, { class: 'primary' }),
        button(`⚒ Lò Rèn  ·  ${save.ash} Tro`, forge),
        button('? Cách chơi', howto),
        button('⚙ Cài đặt', () => settings(title)),
      ),
      h('p', { class: 'tt-best' }, `Kỷ lục: tới vùng ${Math.min(save.best.biome + 1, p.biomes.length)}/${p.biomes.length} · thắng ${save.best.wins} lần · ${save.best.runs} lượt chơi`),
    ));
  }

  function start() {
    initAudio();
    hideOverlay();
    hud.hidden = false;
    scene.startRun();
  }

  function forge() {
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
                forge();
              } else sfx('warn');
            }, { disabled: save.ash < cost }),
        );
      }));
    show(h('div', { class: 'tt-panel' },
      h('h2', {}, '⚒ Lò Rèn'),
      h('p', { class: 'tt-dim' }, `Bạn có ${save.ash} Tro. Tro rơi ra khi hạ kẻ địch và chỉ được giữ lại khi bạn tới cổng ra của một vùng.`),
      list,
      h('div', { class: 'tt-menu row' }, button('← Quay lại', title)),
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
            ['A D / ← →', 'Di chuyển'], ['Space / W / ↑', 'Nhảy (bấm thêm lần nữa trên không để nhảy đôi)'], ['S + Space', 'Xuống qua bục gỗ'],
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

  // ---------------------------------------------------------------- trong lượt chơi
  function pause() {
    if (menuOpen || !scene.pauseGame()) return;
    show(h('div', { class: 'tt-panel tt-small' },
      h('h2', {}, 'Tạm dừng'),
      h('div', { class: 'tt-menu' },
        button('▶ Chơi tiếp', resume, { class: 'primary' }),
        button('⚙ Cài đặt', () => settings(pause)),
        button('✕ Bỏ lượt này', () => {
          hideOverlay();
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
      h('h3', {}, `Cửa hàng · ${run.gold} vàng`),
      h('div', { class: 'tt-menu row' },
        shop('Đổi vũ khí ngẫu nhiên', 'reroll', 120),
        shop('+1 bình máu', 'flask', 200),
      ),
    ));
  }

  function results(r) {
    hud.hidden = true;
    stopMusic();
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
      $('.tt-skill img', hud).src = icons[s?.icon ?? s?.kind ?? d.skill] ?? '';
      $('.tt-skill .tt-name', hud).textContent = s?.name ?? '';
    }
    $('.tt-skill .tt-cd', hud).style.height = `${Math.max(0, 1 - d.skillReady) * 100}%`;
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
    pad.append(
      h('div', { class: 'tt-tleft' }, btn('left', '◀', 'dir'), btn('down', '▼', 'dir'), btn('right', '▶', 'dir')),
      h('div', { class: 'tt-tright' }, btn('heal', '♥', 'small'), btn('interact', 'E', 'small'), btn('skill', 'K', ''), btn('roll', '⟳', ''), btn('attack', '⚔', 'big'), btn('jump', '⤒', 'big')),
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
    if (embedded) {
      start(); // chơi thử từ trình biên tập: vào thẳng game
    } else title();
  });
  game.events.on('hud', updateHud);
  game.events.on('minimap', drawMinimap);
  game.events.on('biome', (b) => {
    setText($('.tt-biome', hud), 'biome', `${b.index + 1}/${b.total} · ${b.name}`);
    const banner = h('div', { class: 'tt-banner' }, h('small', {}, `Vùng ${b.index + 1}`), b.name);
    root.append(banner);
    setTimeout(() => banner.remove(), 2600);
  });
  game.events.on('toast', toast);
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
