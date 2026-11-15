// Các bảng chỉnh sửa: nhân vật chính, vùng đất, kẻ địch, vũ khí & kỹ năng, nâng cấp.
import { abilityAssignBox } from './forge.js';
import { setSelection } from './selection.js';
import { enemyPreview, ICONS, makeStrip } from '../runtime/art.js';
import { ARCHETYPES, GENRES, TD_CHARACTERS, TD_CREATURES, SYSTEMS, systemsOf } from '../runtime/defaults.js';
import { ENEMY_SCALE_DEFAULT } from '../runtime/actor.js';
import { THEMES } from '../runtime/themes.js';
import { animCanvas, assetInfo, imageOptions } from './assets.js';
import { draggable, dropZone } from './studio.js';
import { LIBRARY } from '../runtime/library.js';
import { bound, card, field, h, row } from './ui.js';

const MODES = { minor: 'Thứ (u buồn)', dorian: 'Dorian (bí ẩn)', phrygian: 'Phrygian (căng thẳng)' };
const ICON_NAMES = { sword: 'Kiếm', spear: 'Thương', daggers: 'Đao đôi', hammer: 'Búa' };
const SKILL_KINDS = { bow: 'Bắn tên thẳng', knives: 'Ném 3 dao hình quạt', bomb: 'Ném bom nổ lan', code: '✍ Viết bằng mã (Xưởng mã)' };
/** Nút mở Xưởng mã tại file mã của một phần. */
const codeButton = (path, label) => h('button', { class: 'btn', type: 'button', 'data-open-code': path, title: 'Viết mã cho phần này ở Xưởng mã (AI viết giúp)', onclick: () => window.dispatchEvent(new CustomEvent('tg-open-code', { detail: path })) }, label);

const ANIMS = { 'k-attack-1': 'Chém ngang', 'k-attack-2': 'Chém vòng', 'k-attack-3': 'Đâm thẳng' };
const slug = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'muc';
const uniqueId = (base, taken) => {
  let id = slug(base);
  for (let n = 2; taken[id] || (Array.isArray(taken) && taken.some((x) => x.id === id)); n++) id = `${slug(base)}-${n}`;
  return id;
};
const tdImage = new Image();
tdImage.src = 'assets/tiles/tinydungeon.png';
/** Ô hình trong bộ Tiny Dungeon, phóng to. */
function tdTile(index, scale = 3) {
  const c = h('canvas', { width: 16 * scale, height: 16 * scale, class: 'td-tile' });
  const paint = () => {
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(tdImage, (index % 12) * 16, Math.floor(index / 12) * 16, 16, 16, 0, 0, c.width, c.height);
  };
  if (tdImage.complete) paint();
  else tdImage.addEventListener('load', paint, { once: true });
  return c;
}
/** Lưới chọn hình (nhân vật / quái vật). */
function tilePicker(options, current, onPick) {
  return h('div', { class: 'tile-picker' }, ...Object.entries(options).map(([index, label]) =>
    h('button', { type: 'button', class: `pick${Number(index) === Number(current) ? ' active' : ''}`, title: label, onclick: (e) => {
      for (const b of e.currentTarget.parentNode.children) b.classList.toggle('active', b === e.currentTarget);
      onPick(Number(index));
    } }, tdTile(Number(index), 2), h('small', {}, label))));
}
const iconImg = (name) => h('img', { class: 'icon16', src: makeStrip(16, 16, [ICONS[name] ?? ICONS.sword]).toDataURL(), alt: '' });

const imgCache = {};
const loadImg = (src) => {
  if (!imgCache[src]) {
    imgCache[src] = new Image();
    imgCache[src].src = src;
  }
  return imgCache[src];
};
/** Ảnh xem trước bộ chủ đề: các lớp cảnh nền + một dải đất. */
export function themePreview(themeId, w = 192, hgt = 108) {
  const t = THEMES[themeId] ?? THEMES.dungeon;
  const c = h('canvas', { width: w, height: hgt, class: 'theme-art' });
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const layers = (t.parallax ?? []).map((l) => loadImg(l.src));
  const tiles = loadImg(t.tileset ?? 'assets/tiles/dungeon.png');
  const draw = () => {
    if (![...layers, tiles].every((im) => im.complete)) return;
    ctx.fillStyle = t.sky ?? '#0c0814';
    ctx.fillRect(0, 0, w, hgt);
    if (!t.parallax) {
      // bộ không có cảnh xa: vẽ tường gạch phía sau
      ctx.globalAlpha = 0.85;
      for (let y = 0; y < hgt; y += 12) for (let x = 0; x < w; x += 12) ctx.drawImage(tiles, ((x + y) / 12) % 5 ? 16 : 32, 64, 16, 16, x, y, 12, 12);
      ctx.globalAlpha = 1;
    }
    const k = hgt / 270;
    (t.parallax ?? []).forEach((l, j) => {
      const im = layers[j];
      const lh = im.height * k;
      const y = l.align === 'top' ? 0 : hgt - lh + (l.offset ?? 0) * k;
      for (let x = 0; x < w; x += im.width * k) ctx.drawImage(im, x, y, im.width * k, lh);
    });
    const s = 12;
    const at = (col, rowN, x, y) => ctx.drawImage(tiles, col * 16, rowN * 16, 16, 16, x, y, s, s);
    const top = t.tiles?.[61] ?? [1, 0];
    const mid = t.tiles?.[64] ?? [1, 0];
    for (let x = 0; x < w; x += s) at(top[0], top[1], x, hgt - s * 2), at(mid[0], mid[1], x, hgt - s);
  };
  for (const im of [...layers, tiles]) im.addEventListener('load', draw, { once: true });
  draw();
  return c;
}

/** Danh sách bên trái + chi tiết bên phải. */
function master(host, { title, items, label, render, onAdd, onRemove, extra, onSelect }) {
  let selected = 0;
  const list = h('div', { class: 'list' });
  const detail = h('div', { class: 'detail' });
  function draw() {
    const all = items();
    selected = Math.min(selected, all.length - 1);
    list.replaceChildren(
      ...[
        ...all.map((item, i) => h('button', { type: 'button', class: `item${i === selected ? ' active' : ''}`, onclick: () => ((selected = i), draw()) }, label(item, i))),
        onAdd && h('button', { type: 'button', class: 'btn add', onclick: () => ((selected = onAdd()), draw()) }, '＋ Thêm'),
        extra?.(),
      ].filter((el) => el instanceof Node),
    );
    detail.replaceChildren();
    if (all[selected]) onSelect?.(all[selected], selected); // nút "▶ Thử phần này" thử đúng mục đang chọn
    if (all[selected]) render(detail, all[selected], selected, () => draw(), onRemove ? () => {
      if (all.length <= 1) return alert('Cần giữ lại ít nhất một mục.');
      if (!confirm('Xoá mục này?')) return;
      onRemove(selected);
      selected = Math.max(0, selected - 1);
      draw();
    } : null);
  }
  host.replaceChildren(h('aside', { class: 'side' }, h('h3', {}, title), list), h('section', { class: 'main' }, detail));
  return draw;
}

// ---------------------------------------------------------------- nhân vật chính + thông tin game
export function heroPanel(host, project, changed) {
  const p = project;
  const hero = p.hero;
  host.replaceChildren(
    h('section', { class: 'main wide' },
      card('Thông tin game',
        field('Tên game', bound(p, 'name', () => changed('name'))),
        field('Mô tả (hiện ở màn hình chính)', bound(p, 'description', changed, { type: 'textarea' })),
      ),
      card('Thể loại', h('p', {}, GENRES[p.genre] ?? p.genre), h('p', { class: 'muted' }, 'Thể loại chọn khi tạo dự án (ô chọn dự án ở trên cùng → Dự án mới).')),
      card('Nhân vật chính',
        p.genre === 'topdown'
          ? h('div', {}, h('p', { class: 'muted' }, 'Chọn hình nhân vật (bộ Kenney Tiny Dungeon, CC0):'), tilePicker(TD_CHARACTERS, hero.asset ? -1 : hero.sprite, (i) => {
            hero.sprite = i;
            hero.asset = null;
            changed('hero');
            heroPanel(host, project, changed);
          }),
          h('div', { class: 'tint' },
            assetInfo(p, hero.asset) ? animCanvas(assetInfo(p, hero.asset), 64) : null,
            h('div', { class: 'grow' }, field('Hoặc dùng hình tự vẽ (🎨 Xưởng nhân vật), hình nhập (🖼 Tài nguyên) hay thư viện có sẵn', bound(hero, 'asset', () => (changed('hero'), heroPanel(host, project, changed)), { options: imageOptions(p, '(không - dùng hình Kenney ở trên)'), parse: (v) => v || null }))),
          ))
          : h('div', { class: 'hero-preview' }, h('img', { src: 'assets/knight/combat-ready-idle.png', alt: '' }), h('span', { class: 'muted' }, 'Hiệp sĩ (bộ hình CC0 của PixiVan) - có đủ chạy, nhảy, lăn, 3 đòn chém, trúng đòn.')),
        row(
          field('Tên nhân vật', bound(hero, 'name', changed)),
          field('Máu', bound(hero, 'hp', changed, { type: 'number', min: 10, max: 999 })),
          field('Số bình máu', bound(hero, 'flasks', changed, { type: 'number', min: 0, max: 9 })),
        ),
        row(
          field('Tốc độ chạy', bound(hero, 'speed', changed, { type: 'number', min: 60, max: 300 }), 'Mặc định 150'),
          p.genre !== 'topdown' && field('Lực nhảy', bound(hero, 'jump', changed, { type: 'number', min: 200, max: 600 }), 'Mặc định 360 (≈ 4 ô)'),
          field('Tốc độ lăn', bound(hero, 'rollSpeed', changed, { type: 'number', min: 100, max: 500 })),
        ),
        row(
          p.genre !== 'topdown' && field('Nhảy đôi', bound(hero, 'doubleJump', changed, { type: 'checkbox' })),
          field('Vũ khí ban đầu', bound(hero, 'startWeapon', changed, { options: Object.fromEntries(Object.entries(p.weapons).map(([id, w]) => [id, w.name])) })),
          field('Kỹ năng ban đầu', bound(hero, 'startSkill', changed, { options: Object.fromEntries(Object.entries(p.skills).map(([id, s]) => [id, s.name])) })),
        ),
      ),
    ),
  );
}

// ---------------------------------------------------------------- vùng đất
export function biomesPanel(host, project, changed) {
  const tilesImg = new Image();
  tilesImg.src = project.genre === 'topdown' ? 'assets/tiles/tinydungeon.png' : 'assets/tiles/dungeon.png';
  const draw = master(host, {
    title: 'Vùng đất (theo thứ tự chơi)',
    onSelect: (b, i) => setSelection('biome', i),
    items: () => project.biomes,
    label: (b, i) => `${i + 1}. ${b.name}${b.boss ? ' ☠' : ''}`,
    onAdd: () => {
      const base = structuredClone(project.biomes.at(-1));
      base.id = uniqueId(`${base.id}-moi`, project.biomes);
      base.name = 'Vùng đất mới';
      base.boss = null;
      project.biomes.push(base);
      changed('biomes');
      return project.biomes.length - 1;
    },
    onRemove: (i) => {
      project.biomes.splice(i, 1);
      changed('biomes');
    },
    render(detail, b, index, redraw, remove) {
      const preview = h('canvas', { class: 'tiles-preview', width: 96 * 2, height: 64 * 2 });
      const paint = () => {
        const ctx = preview.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        ctx.filter = `hue-rotate(${b.tint.hue}deg) saturate(${b.tint.sat}) brightness(${b.tint.bright})`;
        ctx.fillStyle = b.sky;
        ctx.fillRect(0, 0, preview.width, preview.height);
        if (tilesImg.complete) {
          if (project.genre === 'topdown') ctx.drawImage(tilesImg, 0, 48, 192, 64, 0, 0, 192, 64), ctx.drawImage(tilesImg, 0, 0, 192, 64, 0, 64, 192, 64);
          else ctx.drawImage(tilesImg, 0, 0, 96, 64, 0, 0, 192, 128);
        }
      };
      tilesImg.onload = paint;
      const tintChanged = () => {
        paint();
        changed('biome-tint');
      };
      const enemyRows = Object.entries(project.enemies).filter(([, e]) => ARCHETYPES[e.archetype]?.role !== 'boss').map(([id, e]) => {
        const obj = b.enemies;
        if (obj[id] === undefined) obj[id] = 0;
        return field(`${e.name}`, bound(obj, id, changed, { type: 'number', min: 0, max: 20 }));
      });
      const bosses = { '': '(không có trùm)' };
      for (const [id, e] of Object.entries(project.enemies)) if (ARCHETYPES[e.archetype]?.role === 'boss') bosses[id] = e.name;
      const move = (dir) => {
        const j = index + dir;
        if (j < 0 || j >= project.biomes.length) return;
        [project.biomes[index], project.biomes[j]] = [project.biomes[j], project.biomes[index]];
        changed('biomes');
        redraw();
      };
      const themeCards = project.genre === 'topdown' ? null : h('div', { class: 'theme-grid' }, ...Object.entries(THEMES).map(([id, t]) =>
        h('button', { type: 'button', class: `theme-card${(b.theme ?? 'dungeon') === id ? ' active' : ''}`, 'data-theme': id, title: t.desc, onclick: () => {
          b.theme = id;
          if (t.sky) b.sky = t.sky;
          changed('biomes');
          redraw();
        } }, themePreview(id, 160, 90), h('strong', {}, t.name), h('small', {}, t.credit))));
      // kiểu bản đồ riêng của vùng: game có thể vừa có vùng màn hình ngang vừa có vùng đi tự do (nhân vật + kỹ năng mang theo)
      const other = project.genre === 'topdown' ? 'platformer' : 'topdown';
      const genreCard = card('🗺 Kiểu bản đồ của vùng này',
        h('div', { class: 'seg-group' },
          h('button', { type: 'button', class: `seg${!b.genre || b.genre === project.genre ? ' active' : ''}`, 'data-biome-genre': 'same', onclick: () => { delete b.genre; changed('biomes'); redraw(); } }, `Theo game (${project.genre === 'topdown' ? '🧭 đi tự do' : '🏃 màn hình ngang'})`),
          h('button', { type: 'button', class: `seg${b.genre === other ? ' active' : ''}`, 'data-biome-genre': other, onclick: () => { b.genre = other; if (b.map && !confirm('Bản đồ vẽ tay của vùng này làm cho kiểu cũ - vẫn giữ (sửa lại ở trang Bản đồ)?')) { delete b.map; b.useMap = false; } changed('biomes'); redraw(); } }, other === 'topdown' ? '🧭 Đi tự do (nhìn từ trên)' : '🏃 Màn hình ngang (có trọng lực)')),
        h('p', { class: 'muted small' }, 'Đổi kiểu cho riêng vùng này: tới vùng này game tự chuyển cách chơi, nhân vật vẫn giữ máu, vàng, vũ khí và bộ kỹ năng. Kẻ địch tự đổi hành vi cho hợp (đuổi / bắn / trâu / trùm).'));
      detail.append(
        genreCard,
        ...(themeCards ? [card('Bộ chủ đề (hình nền, ô đất, cảnh xa)', h('p', { class: 'muted small' }, 'Mỗi chủ đề có bộ ô đất và cảnh nền nhiều lớp cuộn lệch tốc độ. Vẫn chỉnh màu bằng các thanh "Xoay màu" bên dưới.'), themeCards)] : []),
        card(`Vùng ${index + 1}`,
          row(field('Tên vùng', bound(b, 'name', () => changed('biomes'))), field('Màu bầu trời', bound(b, 'sky', changed, { type: 'color' }))),
          h('div', { class: 'tint' },
            preview,
            h('div', { class: 'grow' },
              field('Xoay màu', bound(b.tint, 'hue', tintChanged, { type: 'range', min: -180, max: 180, step: 5 })),
              field('Độ đậm màu', bound(b.tint, 'sat', tintChanged, { type: 'range', min: 0, max: 2, step: 0.05 })),
              field('Độ sáng', bound(b.tint, 'bright', tintChanged, { type: 'range', min: 0.4, max: 1.6, step: 0.05 })),
            ),
          ),
          row(
            field('Độ dài (số phòng)', bound(b, 'cols', changed, { type: 'number', min: 3, max: 12 }), '3-12 phòng theo chiều ngang'),
            field('Mật độ kẻ địch', bound(b, 'density', changed, { type: 'number', min: 0, max: 1, step: 0.05 }), '0 = không có, 1 = rất đông'),
            field('Độ khó (nhân máu kẻ địch)', bound(b, 'scale', changed, { type: 'number', min: 0.5, max: 5, step: 0.05 })),
          ),
          row(
            field('Trùm cuối vùng', bound(b, 'boss', changed, { options: bosses, parse: (v) => v || null })),
            field('Nhạc nền', bound(b.music, 'mode', changed, { options: MODES })),
            field('Cao độ nhạc', bound(b.music, 'root', changed, { type: 'number', min: 30, max: 60 })),
          ),
        ),
        card('Kẻ địch xuất hiện (tỉ lệ)', h('p', { class: 'muted' }, 'Số càng lớn càng hay gặp. Mỗi chỗ đặt kẻ địch trong phòng chọn loại hợp vai trò: mặt đất, nặng, bắn xa, bay.'), h('div', { class: 'grid3' }, ...enemyRows)),
        row(
          h('button', { class: 'btn', type: 'button', onclick: () => move(-1) }, '↑ Lên trước'),
          h('button', { class: 'btn', type: 'button', onclick: () => move(1) }, '↓ Xuống sau'),
          h('div', { class: 'card-lite biome-keys' },
            h('strong', { class: 'small' }, '⌨ Nút kỹ năng dùng được ở vùng này: '),
            ...['J', 'K', 'L', 'U', 'I', 'O'].map((k) => {
              const cb = h('input', { type: 'checkbox', 'data-biome-key': k });
              cb.checked = !(b.skillsOff ?? []).includes(k);
              cb.addEventListener('change', () => { b.skillsOff = cb.checked ? (b.skillsOff ?? []).filter((x) => x !== k) : [...new Set([...(b.skillsOff ?? []), k])]; changed('biomes'); });
              return h('label', { class: 'check small' }, cb, k);
            }),
            (() => { const cb = h('input', { type: 'checkbox', 'data-biome-combos': '1' }); cb.checked = !b.combosOff; cb.addEventListener('change', () => { b.combosOff = !cb.checked; changed('biomes'); }); return h('label', { class: 'check small' }, cb, 'Tổ hợp phím'); })()),
          codeButton(`biome/${b.id}.js`, project.code?.files?.[`biome/${b.id}.js`] ? '</> Sửa mã vùng đất' : '</> Viết mã cho vùng đất'),
          remove && h('button', { class: 'btn danger', type: 'button', onclick: remove }, 'Xoá vùng'),
        ),
      );
      paint();
    },
  });
  draw();
}

// ---------------------------------------------------------------- kẻ địch
export function enemiesPanel(host, project, changed, { onTest } = {}) {
  const ids = () => Object.keys(project.enemies);
  const draw = master(host, {
    title: 'Kẻ địch',
    onSelect: (e) => setSelection('enemy', e.id),
    items: () => ids().map((id) => ({ id, ...project.enemies[id] })),
    label: (e) => h('span', {}, e.boss || e.archetype === 'warden' ? '☠ ' : '', e.name),
    onAdd: () => {
      const id = uniqueId('ke-dich-moi', project.enemies);
      const td = project.genre === 'topdown';
      project.enemies[id] = { archetype: td ? 'td-chaser' : 'shambler', sprite: td ? 124 : undefined, tint: td ? '#ffffff' : '#9fffb0', name: 'Kẻ địch mới', hp: 40, damage: 12, speed: td ? 70 : 40, aggro: 150, ash: 1, gold: [2, 6] };
      for (const b of project.biomes) b.enemies[id] = 0;
      changed('enemies');
      return ids().length - 1;
    },
    onRemove: (i) => {
      const id = ids()[i];
      delete project.enemies[id];
      for (const b of project.biomes) {
        delete b.enemies[id];
        if (b.boss === id) b.boss = null;
      }
      changed('enemies');
    },
    render(detail, item, index, redraw, remove) {
      const e = project.enemies[item.id];
      const preview = h('canvas', { class: 'enemy-preview' });
      const paint = () => {
        if (project.genre === 'topdown') {
          preview.width = preview.height = 64;
          const ctx = preview.getContext('2d');
          ctx.imageSmoothingEnabled = false;
          ctx.clearRect(0, 0, 64, 64);
          const draw = () => ctx.drawImage(tdImage, ((e.sprite ?? 123) % 12) * 16, Math.floor((e.sprite ?? 123) / 12) * 16, 16, 16, 0, 0, 64, 64);
          if (tdImage.complete) draw();
          else tdImage.addEventListener('load', draw, { once: true });
          return;
        }
        const art = enemyPreview(e.archetype);
        const k = 3;
        preview.width = art.width * k;
        preview.height = art.height * k;
        const ctx = preview.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(art, 0, 0, art.width * k, art.height * k);
        if (e.tint && e.tint.toLowerCase() !== '#ffffff') {
          ctx.globalCompositeOperation = 'multiply';
          ctx.fillStyle = e.tint;
          ctx.fillRect(0, 0, preview.width, preview.height);
          ctx.globalCompositeOperation = 'destination-in';
          ctx.drawImage(art, 0, 0, art.width * k, art.height * k);
          ctx.globalCompositeOperation = 'source-over';
        }
      };
      const goldMin = { v: e.gold[0] };
      const goldMax = { v: e.gold[1] };
      const setGold = () => {
        e.gold = [goldMin.v, Math.max(goldMin.v, goldMax.v)];
        changed('enemies');
      };
      const custom = assetInfo(project, e.asset);
      preview.classList.add('enemy-big');
      detail.append(
        h('div', { class: 'studio compact' },
          h('div', { class: 'studio-visual' },
            dropZone(h('div', { class: 'stage small' }, custom ? animCanvas(custom, 120) : preview, h('span', { class: 'stage-label' }, e.name), h('span', { class: 'drop-hint' }, '⤓ Thả hình vào đây')), project, changed, (id) => {
              e.asset = id;
              changed('enemies');
              redraw();
            }),
            h('div', { class: 'lib-strip', title: 'Kéo thả vào ô hình, hoặc bấm' }, ...LIBRARY.filter((x) => x.tags.includes('enemy')).map((x) => draggable(h('button', { type: 'button', class: `pick mini${e.asset === `lib:${x.id}` ? ' active' : ''}`, title: `${x.name} - kéo thả hoặc bấm`, 'data-enemy-lib': x.id, onclick: () => {
              e.asset = `lib:${x.id}`;
              changed('enemies');
              redraw();
            } }, animCanvas({ src: x.file, frameW: x.frameW, frameH: x.frameH, frames: x.frames, start: 0, fps: x.fps }, 32)), `lib:${x.id}`))),
            onTest ? h('button', { class: 'btn primary', type: 'button', 'data-enemy-test': item.id, onclick: () => onTest(item.id) }, '▶ Thử đánh kẻ địch này') : null,
            project.genre === 'topdown' && h('div', { class: 'field' }, h('span', {}, 'Hình (bộ Kenney)'), tilePicker(TD_CREATURES, e.sprite, (i) => {
              e.sprite = i;
              e.asset = null;
              paint();
              changed('enemies');
              redraw();
            })),
            field('Hình chi tiết (tự vẽ, nhập vào hoặc thư viện)', bound(e, 'asset', () => (changed('enemies'), redraw()), { options: imageOptions(project), parse: (v) => v || null })),
            field('Màu tô (trắng = giữ nguyên)', bound(e, 'tint', () => (paint(), changed('enemies')), { type: 'color' })),
          ),
        card(e.name,
          h('div', { class: 'grow' },
            field('Tên', bound(e, 'name', () => (changed('enemies'), redraw()))),
            field('Kiểu hành vi', bound(e, 'archetype', () => (paint(), changed('enemies'), redraw()), { options: Object.fromEntries(Object.entries(ARCHETYPES).filter(([, v]) => v.genre === project.genre).map(([k, v]) => [k, v.label])) })),
          ),
          h('div', { class: 'grid3' },
            field('Máu', bound(e, 'hp', changed, { type: 'number', min: 1, max: 9999 })),
            field('Sát thương', bound(e, 'damage', changed, { type: 'number', min: 0, max: 500 })),
            field('Tốc độ', bound(e, 'speed', changed, { type: 'number', min: 0, max: 400 })),
            field('Tầm phát hiện', bound(e, 'aggro', changed, { type: 'number', min: 20, max: 800 })),
            field('📏 Kích thước (×)', (() => { e.scale ??= ENEMY_SCALE_DEFAULT; return bound(e, 'scale', changed, { type: 'number', min: 0.4, max: 4, step: 0.05, 'data-enemy-scale': item.id }); })()),
            field('Tro rơi ra', bound(e, 'ash', changed, { type: 'number', min: 0, max: 100 })),
            field('Vàng ít nhất', bound(goldMin, 'v', setGold, { type: 'number', min: 0 })),
            field('Vàng nhiều nhất', bound(goldMax, 'v', setGold, { type: 'number', min: 0 })),
          ),
          h('p', { class: 'muted' }, ARCHETYPES[e.archetype]?.role === 'boss' ? 'Trùm: chọn ở mục Vùng đất → "Trùm cuối vùng", và vẽ ô B trong phòng trùm.' : 'Thêm kẻ địch vào vùng đất ở mục Vùng đất → "Kẻ địch xuất hiện".'),
          row(codeButton(`enemy/${item.id}.js`, project.code?.files?.[`enemy/${item.id}.js`] ? '</> Sửa mã hành vi' : '</> Viết mã hành vi riêng'), remove && h('button', { class: 'btn danger', type: 'button', onclick: remove }, 'Xoá kẻ địch')),
        ),
        ),
      );
      detail.append(abilityAssignBox(project, `enemy:${item.id}`, changed));
      paint();
    },
  });
  draw();
}

// ---------------------------------------------------------------- vũ khí & kỹ năng
export function weaponsPanel(host, project, changed) {
  const list = () => [
    ...Object.entries(project.weapons).map(([id, w]) => ({ type: 'weapon', id, def: w })),
    ...Object.entries(project.skills).map(([id, s]) => ({ type: 'skill', id, def: s })),
  ];
  const draw = master(host, {
    title: 'Vũ khí (J) & kỹ năng (K)',
    onSelect: (it) => setSelection('weapon', `${it.type}:${it.id}`),
    items: list,
    label: (it) => h('span', { class: 'with-icon' }, iconImg(it.def.icon ?? it.def.kind ?? it.id), it.def.name, h('small', { class: 'muted' }, it.type === 'weapon' ? ' vũ khí' : ' kỹ năng')),
    onAdd: () => {
      const kind = confirm('Bấm OK để thêm VŨ KHÍ, Huỷ để thêm KỸ NĂNG.') ? 'weapon' : 'skill';
      if (kind === 'weapon') {
        const id = uniqueId('vu-khi-moi', project.weapons);
        project.weapons[id] = structuredClone(project.weapons.sword ?? Object.values(project.weapons)[0]);
        project.weapons[id].name = 'Vũ khí mới';
      } else {
        const id = uniqueId('ky-nang-moi', project.skills);
        project.skills[id] = structuredClone(project.skills.bow ?? Object.values(project.skills)[0]);
        project.skills[id].name = 'Kỹ năng mới';
      }
      changed('weapons');
      return list().findIndex((it) => it.def.name === (kind === 'weapon' ? 'Vũ khí mới' : 'Kỹ năng mới'));
    },
    onRemove: (i) => {
      const it = list()[i];
      if (it.type === 'weapon' && Object.keys(project.weapons).length > 1) delete project.weapons[it.id];
      else if (it.type === 'skill' && Object.keys(project.skills).length > 1) delete project.skills[it.id];
      else return alert('Cần ít nhất một vũ khí và một kỹ năng.');
      changed('weapons');
    },
    render(detail, it, index, redraw, remove) {
      const d = it.def;
      const relabel = () => (changed('weapons'), redraw());
      if (it.type === 'weapon') {
        const steps = d.combo.map((step, i) => h('div', { class: 'combo-step' },
          h('strong', {}, `Đòn ${i + 1}`),
          field('Động tác', bound(step, 'anim', changed, { options: ANIMS })),
          field('Sát thương', bound(step, 'damage', changed, { type: 'number', min: 0, max: 999 })),
          field('Tốc độ', bound(step, 'speed', changed, { type: 'number', min: 0.3, max: 4, step: 0.05 })),
          field('Tầm đánh', bound(step, 'range', changed, { type: 'number', min: 10, max: 80 })),
          field('Đẩy lùi', bound(step, 'knock', changed, { type: 'number', min: 0, max: 600 })),
          field('Chí mạng sau lưng ×', bound(step, 'backstab', changed, { type: 'number', min: 0, max: 5, step: 0.5 })),
          d.combo.length > 1 && h('button', { class: 'btn small danger', type: 'button', onclick: () => (d.combo.splice(i, 1), relabel()) }, 'Bỏ đòn này'),
        ));
        detail.append(card(d.name,
          row(field('Tên', bound(d, 'name', relabel)), field('Hình', bound(d, 'icon', relabel, { options: ICON_NAMES }))),
          field('Mô tả', bound(d, 'desc', changed)),
          h('h4', {}, 'Chuỗi đòn (bấm J liên tục)'),
          h('div', { class: 'combo' }, ...steps),
          row(
            d.combo.length < 5 && h('button', { class: 'btn', type: 'button', onclick: () => (d.combo.push(structuredClone(d.combo.at(-1))), relabel()) }, '＋ Thêm đòn'),
            remove && h('button', { class: 'btn danger', type: 'button', onclick: remove }, 'Xoá vũ khí'),
          ),
        ));
      } else {
        detail.append(card(d.name,
          row(field('Tên', bound(d, 'name', relabel)), field('Kiểu', bound(d, 'kind', () => ((d.icon = d.kind === 'code' ? (SKILL_KINDS[d.icon] && d.icon !== 'code' ? d.icon : 'bow') : d.kind), relabel()), { options: SKILL_KINDS }))),
          field('Mô tả', bound(d, 'desc', changed)),
          row(
            field('Sát thương', bound(d, 'damage', changed, { type: 'number', min: 0, max: 999 })),
            field('Hồi chiêu (giây)', bound(d, 'cooldown', changed, { type: 'number', min: 0.1, max: 30, step: 0.05 })),
          ),
          row(codeButton(`skill/${it.id}.js`, project.code?.files?.[`skill/${it.id}.js`] ? '</> Sửa mã kỹ năng' : d.kind === 'code' ? '</> Viết mã kỹ năng' : '</> Viết lại bằng mã'), remove && h('button', { class: 'btn danger', type: 'button', onclick: remove }, 'Xoá kỹ năng')),
        ));
      }
    },
  });
  draw();
}

// ---------------------------------------------------------------- nâng cấp ở Lò Rèn
export function upgradesPanel(host, project, changed) {
  const targets = { '': '(tăng chỉ số)' };
  for (const [id, w] of Object.entries(project.weapons)) targets[id] = `Mở khoá vũ khí: ${w.name}`;
  for (const [id, s] of Object.entries(project.skills)) targets[id] = `Mở khoá kỹ năng: ${s.name}`;
  const rows = project.upgrades.map((up, i) => h('div', { class: 'upgrade' },
    field('Tên', bound(up, 'name', changed)),
    field('Mô tả', bound(up, 'desc', changed)),
    field('Số cấp', bound(up, 'max', changed, { type: 'number', min: 1, max: 10 })),
    field('Giá gốc (Tro)', bound(up.cost, 0, changed, { type: 'number', min: 0 })),
    field('Tăng giá mỗi cấp', bound(up.cost, 1, changed, { type: 'number', min: 0 })),
    up.unlock !== undefined || !['vigor', 'flask', 'might'].includes(up.id)
      ? field('Tác dụng', bound(up, 'unlock', changed, { options: targets, parse: (v) => v || undefined }))
      : h('div', { class: 'muted small' }, { vigor: '+20 máu tối đa mỗi cấp', flask: '+1 bình máu mỗi cấp', might: '+8% sát thương mỗi cấp' }[up.id]),
    h('button', { class: 'btn small danger', type: 'button', onclick: () => (project.upgrades.splice(i, 1), changed('upgrades'), upgradesPanel(host, project, changed)) }, 'Xoá'),
  ));
  const sys = systemsOf(project);
  const setSys = (k, v) => { project.systems = { ...(project.systems ?? {}), [k]: v }; changed('systems'); upgradesPanel(host, project, changed); };
  const systemsCard = card('🎮 Cơ chế trong game - bật những gì người chơi được dùng',
    h('p', { class: 'muted' }, 'Ngoài Lò Rèn, thêm các cơ chế khác vào menu chính / trạm nghỉ. Bật xong bấm ▶ Chơi thử để xem.'),
    h('div', { class: 'sys-grid' }, ...Object.entries(SYSTEMS).map(([k, x]) => {
      const cb = h('input', { type: 'checkbox', 'data-system': k });
      cb.checked = Boolean(sys[k]);
      cb.addEventListener('change', () => setSys(k, cb.checked));
      return h('label', { class: `sys-card${sys[k] ? ' on' : ''}` },
        h('span', { class: 'sys-head' }, cb, h('span', { class: 'sys-icon' }, x.icon), h('strong', {}, x.name)),
        h('small', { class: 'muted' }, x.desc),
        k === 'shrine' && sys[k] ? field('Giá mỗi lần ước (Tro)', (() => { const i = h('input', { type: 'number', min: 1, max: 9999, value: sys.shrineCost }); i.addEventListener('change', () => setSys('shrineCost', Math.max(1, Number(i.value) || 30))); return i; })()) : null,
        k === 'gamble' && sys[k] ? field('Giá mở rương (vàng)', (() => { const i = h('input', { type: 'number', min: 1, max: 9999, value: sys.gambleCost }); i.addEventListener('change', () => setSys('gambleCost', Math.max(1, Number(i.value) || 60))); return i; })()) : null);
    })));
  host.replaceChildren(h('section', { class: 'main wide' },
    systemsCard,
    !sys.forge ? h('p', { class: 'muted' }, '⚒ Lò Rèn đang tắt - người chơi không thấy nâng cấp bên dưới.') : null,
    card('Lò Rèn - nâng cấp vĩnh viễn (mua bằng Tro giữa các lượt chơi)',
      h('p', { class: 'muted' }, 'Vũ khí / kỹ năng có nâng cấp "mở khoá" sẽ chỉ xuất hiện trong rương và bệ vũ khí sau khi người chơi mua nâng cấp đó.'),
      ...rows,
      h('button', { class: 'btn', type: 'button', onclick: () => {
        project.upgrades.push({ id: `up-${Date.now().toString(36)}`, name: 'Mở khoá mới', desc: '', max: 1, cost: [50, 0], unlock: Object.keys(project.weapons)[0] });
        changed('upgrades');
        upgradesPanel(host, project, changed);
      } }, '＋ Thêm nâng cấp'),
    ),
  ));
}
