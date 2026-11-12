// Bảng thuộc tính bên phải trình thiết kế: thuộc tính của vật thể đang chọn,
// hoặc của màn chơi và cả game khi không chọn gì.
import { BEHAVIORS, BODIES, SHAPES, newBehavior, paramDefault } from '/tg-runtime/catalog.js';
import { h } from '../util.js';
import { getPath, setPath } from './store.js';

const COMMON_TAGS = ['player', 'enemy', 'coin', 'goal', 'ground', 'trap'];

export function createInspector({ host, store, getAssets, actions }) {
  let bindings = [];
  let renderedFor = null;

  // ---------- trường nhập ----------
  function bind(input, { get, set, kind, structural = false, coalesce }) {
    const apply = () => {
      let value;
      if (kind === 'bool') value = input.checked;
      else if (kind === 'number') {
        if (input.value.trim() === '') return;
        value = Number(input.value);
        if (!Number.isFinite(value)) return;
      } else value = input.value;
      if (value === get()) return;
      set(value, { structural, coalesce });
    };
    const eventName = kind === 'bool' || kind === 'select' ? 'change' : 'input';
    input.addEventListener(eventName, apply);
    if (kind === 'number') input.addEventListener('keydown', (event) => event.key === 'Enter' && input.blur());
    bindings.push({ input, get, kind });
    write(input, get(), kind);
    return input;
  }
  function write(input, value, kind) {
    if (kind === 'bool') input.checked = Boolean(value);
    else if (kind === 'number') input.value = value === undefined || value === null ? '' : String(Math.round(Number(value) * 100) / 100);
    else input.value = value ?? '';
  }

  const row = (label, control, hint) =>
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), control, hint && h('span', { class: 'field-hint' }, hint));
  const pair = (...fields) => h('div', { class: 'field-pair' }, ...fields);
  const section = (title, ...children) => h('section', { class: 'insp-section' }, h('h3', {}, title), ...children);
  const select = (options, extra = {}) =>
    h('select', extra, ...Object.entries(options).map(([value, label]) => h('option', { value }, label)));

  // Trường gắn với vật thể đang chọn / màn chơi / cài đặt game.
  const targets = {
    entity: () => store.selected(),
    scene: () => store.scene(),
    settings: () => store.doc.settings,
  };
  function binder(root) {
    return (path, kind, extra = {}) => {
      const target = targets[root];
      const id = root === 'entity' ? store.selectedId : root;
      return {
        kind,
        get: () => {
          const value = getPath(target(), path);
          return value === undefined ? extra.fallback : value;
        },
        set: (value, options) =>
          store.mutate(() => setPath(target(), path, value), { coalesce: options.coalesce ?? `${id}:${path}`, structural: options.structural }),
        structural: extra.structural ?? false,
      };
    };
  }

  function numberInput(binding, attrs = {}) {
    return bind(h('input', { type: 'number', step: 'any', ...attrs }), binding);
  }
  function textInput(binding, attrs = {}) {
    return bind(h('input', { type: 'text', spellcheck: false, ...attrs }), binding);
  }
  function checkbox(binding) {
    return bind(h('input', { type: 'checkbox' }), binding);
  }
  function colorInput(binding) {
    return bind(h('input', { type: 'color' }), binding);
  }
  function selectInput(options, binding) {
    return bind(select(options), binding);
  }

  // ---------- vật thể ----------
  function renderEntity(e) {
    const dim = store.dim;
    const E = binder('entity');
    const assets = getAssets();
    const tagsInput = h('input', { type: 'text', spellcheck: false, placeholder: 'player, enemy…' });
    bind(tagsInput, {
      kind: 'text',
      get: () => (store.selected()?.tags ?? []).join(', '),
      set: (value) =>
        store.mutate(() => {
          store.selected().tags = value.split(',').map((t) => t.trim()).filter(Boolean);
        }, { coalesce: `${e.id}:tags`, structural: false }),
    });

    const transform = dim === '3d'
      ? [
          pair(row('X', numberInput(E('x', 'number'))), row('Y', numberInput(E('y', 'number'))), row('Z', numberInput(E('z', 'number', { fallback: 0 })))),
          pair(row('Rộng', numberInput(E('width', 'number'), { min: 0.01 })), row('Cao', numberInput(E('height', 'number'), { min: 0.01 })), row('Sâu', numberInput(E('depth', 'number', { fallback: 1 }), { min: 0.01 }))),
          pair(row('Xoay X°', numberInput(E('rx', 'number', { fallback: 0 }))), row('Xoay Y°', numberInput(E('ry', 'number', { fallback: 0 }))), row('Xoay Z°', numberInput(E('rz', 'number', { fallback: 0 })))),
        ]
      : [
          pair(row('X', numberInput(E('x', 'number'))), row('Y', numberInput(E('y', 'number')))),
          e.look?.kind === 'text'
            ? row('Góc xoay°', numberInput(E('rotation', 'number', { fallback: 0 })))
            : pair(row('Rộng', numberInput(E('width', 'number'), { min: 1 })), row('Cao', numberInput(E('height', 'number'), { min: 1 }))),
          e.look?.kind === 'text' ? null : row('Góc xoay°', numberInput(E('rotation', 'number', { fallback: 0 }))),
        ];

    // Hình dạng
    const kinds = dim === '3d' ? { shape: 'Hình khối', model: 'Model 3D của bạn' } : { shape: 'Hình khối', sprite: 'Nhân vật (vẽ hoặc nhập)', image: 'Ảnh của bạn', text: 'Chữ' };
    const kindSelect = select(kinds);
    kindSelect.value = e.look?.kind ?? 'shape';
    kindSelect.addEventListener('change', () => changeKind(kindSelect.value));
    const look = e.look ?? {};
    const lookFields = [row('Loại', kindSelect)];
    if (look.kind === 'image') {
      lookFields.push(row('Ảnh', assetSelect(assets.images, 'look.asset', 'Chưa có ảnh - bấm “Nhập ảnh” ở kho bên trái')));
      lookFields.push(row('Lật ngang', checkbox(E('look.flipX', 'bool'))));
    } else if (look.kind === 'sprite') {
      lookFields.push(row('Hình vẽ', spriteSelect(assets.sprites)));
      lookFields.push(row('Hoạt ảnh', selectInput({ moving: 'Chạy khi di chuyển', always: 'Luôn chạy' }, E('look.animate', 'select', { fallback: 'moving' }))));
      lookFields.push(h('div', { class: 'btn-row' },
        look.asset && h('button', { class: 'btn small', type: 'button', onclick: () => actions.editSprite(look.asset, e.id) }, assets.sprites.find((s) => s.path === look.asset)?.kind === 'sheet' ? '✏ Sửa cách cắt khung' : '✏ Sửa hình này'),
        h('button', { class: 'btn small', type: 'button', onclick: () => actions.editSprite(null, e.id) }, '＋ Vẽ hình mới'),
        h('button', { class: 'btn small', type: 'button', onclick: actions.importSheet }, '⤓ Nhập spritesheet'),
      ));
    } else if (look.kind === 'text') {
      lookFields.push(row('Nội dung', textInput(E('look.text', 'text'))));
      lookFields.push(pair(row('Cỡ chữ', numberInput(E('look.fontSize', 'number', { fallback: 24 }), { min: 6 })), row('Màu', colorInput(E('look.color', 'color', { fallback: '#ffffff' })))));
    } else if (look.kind === 'model') {
      lookFields.push(row('Model', assetSelect(assets.models, 'look.asset', 'Chưa có model - nhập file .glb ở kho bên trái')));
    } else {
      lookFields.push(row('Hình', selectInput(SHAPES[dim], E('look.shape', 'select', { fallback: dim === '3d' ? 'box' : 'rect' }))));
      lookFields.push(pair(
        row('Màu', colorInput(E('look.color', 'color', { fallback: '#ffffff' }))),
        row('Độ đậm', bind(h('input', { type: 'range', min: 0.05, max: 1, step: 0.05 }), { ...E('look.opacity', 'number', { fallback: 1 }) })),
      ));
    }

    // Vật lý
    const physics = [row('Thân vật lý', selectInput(BODIES, E('body', 'select', { fallback: 'none', structural: true })))];
    if (e.body === 'dynamic') {
      physics.push(pair(row('Chịu trọng lực', checkbox(E('gravity', 'bool', { fallback: true }))), row('Độ nảy', numberInput(E('bounce', 'number', { fallback: 0 }), { min: 0, max: 1, step: 0.1 }))));
      if (dim === '2d') physics.push(row('Không ra khỏi màn', checkbox(E('stayInWorld', 'bool', { fallback: true }))));
    }

    // Hành vi
    const behaviorCards = (e.behaviors ?? []).map((behavior, index) => behaviorCard(e, behavior, index));
    const addSelect = h('select', { class: 'add-behavior' }, h('option', { value: '' }, '＋ Thêm hành vi…'));
    const groups = {};
    for (const [type, spec] of Object.entries(BEHAVIORS)) {
      if (!spec.dims.includes(dim)) continue;
      (groups[spec.group] ??= []).push(h('option', { value: type }, `${spec.icon} ${spec.label}`));
    }
    for (const [group, options] of Object.entries(groups)) addSelect.append(h('optgroup', { label: group }, ...options));
    addSelect.addEventListener('change', () => {
      const type = addSelect.value;
      if (!type) return;
      store.mutate(() => {
        const target = store.selected();
        target.behaviors.push(newBehavior(type, dim));
        // Hành vi tương tác cần một thân vật lý để biết khi nào chạm nhau.
        const needsBody = ['collectible', 'hazard', 'goal'].includes(type) && target.body === 'none';
        if (needsBody) target.body = 'sensor';
        if (['platformer', 'topdown', 'player3d'].includes(type)) {
          if (target.body === 'none' || target.body === 'static' || target.body === 'sensor') target.body = 'dynamic';
          if (!target.tags.includes('player')) target.tags.push('player');
        }
      });
    });

    host.replaceChildren(
      h('div', { class: 'insp-title' },
        h('strong', {}, e.name),
        h('div', { class: 'spacer' }),
        h('button', { class: 'icon-btn', type: 'button', title: 'Hỏi Trợ lý AI về vật thể này', onclick: () => actions.askAI(`Với vật thể "${e.name}" (id ${e.id}): `) }, '🤖'),
      ),
      section('Chung',
        row('Tên', textInput(E('name', 'text'))),
        row('Thẻ', tagsInput, 'Thẻ dùng để nhận biết: player = người chơi, enemy = kẻ địch…'),
      ),
      section('Vị trí & kích thước', ...transform),
      section('Hình dạng', ...lookFields),
      section('Vật lý', ...physics),
      section('Hành vi', ...(behaviorCards.length ? behaviorCards : [h('p', { class: 'muted' }, 'Chưa có hành vi. Vật thể sẽ đứng yên.')]), addSelect),
      section('Khác',
        pair(row('Ẩn khi chơi', checkbox(E('hidden', 'bool', { fallback: false }))), row('Khoá vị trí', checkbox(E('locked', 'bool', { fallback: false })))),
        row('Chỉ làm mẫu', checkbox(E('template', 'bool', { fallback: false })), 'Không xuất hiện lúc đầu; dùng cho hành vi “Sinh vật thể”.'),
      ),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn small', type: 'button', onclick: () => store.duplicateEntity(e.id) }, 'Nhân bản (Ctrl+D)'),
        h('button', { class: 'btn small', type: 'button', onclick: () => store.moveLayer(e.id, 'top'), title: 'Vẽ đè lên các vật thể khác' }, 'Lên trên cùng'),
        h('button', { class: 'btn small', type: 'button', onclick: () => store.moveLayer(e.id, 'bottom') }, 'Xuống dưới cùng'),
        h('button', { class: 'btn small danger-ghost', type: 'button', onclick: () => store.deleteEntity(e.id) }, 'Xoá (Del)'),
      ),
    );
  }

  function changeKind(kind) {
    const dim = store.dim;
    store.mutate(() => {
      const e = store.selected();
      const old = e.look ?? {};
      const assets = getAssets();
      if (kind === 'shape') e.look = { kind, shape: dim === '3d' ? 'box' : 'rect', color: old.color && /^#/.test(old.color) ? old.color : '#4cc9f0' };
      else if (kind === 'text') e.look = { kind, text: e.name, fontSize: 28, color: '#ffffff' };
      else if (kind === 'image') e.look = { kind, asset: assets.images[0]?.path ?? '' };
      else if (kind === 'model') e.look = { kind, asset: assets.models[0]?.path ?? '' };
      else if (kind === 'sprite') {
        const sprite = assets.sprites[0];
        e.look = sprite ? spriteLook(sprite) : { kind, asset: '' };
        if (sprite) e.width = Math.round((e.height * sprite.frameWidth) / sprite.frameHeight);
      }
    });
    if (kind === 'sprite' && !getAssets().sprites.length) actions.editSprite(null, store.selectedId);
  }

  function spriteLook(sprite) {
    return { kind: 'sprite', asset: sprite.path, frameWidth: sprite.frameWidth, frameHeight: sprite.frameHeight, frames: sprite.frames, startFrame: sprite.startFrame ?? 0, fps: sprite.fps, animate: 'moving', ...(sprite.directions ? { directions: sprite.directions } : {}) };
  }

  function assetSelect(list, path, emptyText) {
    const options = { '': list.length ? '— chọn —' : emptyText };
    for (const asset of list) options[asset.path] = asset.path.replace(/^assets\//, '');
    const current = getPath(store.selected(), path);
    if (current && !options[current]) options[current] = `${current} (không tìm thấy)`;
    return selectInput(options, binder('entity')(path, 'select', { fallback: '' }));
  }

  function spriteSelect(sprites) {
    const options = { '': sprites.length ? '— chọn —' : 'Chưa có - bấm “Vẽ hình mới”' };
    for (const sprite of sprites) options[sprite.path] = sprite.name;
    const input = select(options);
    input.value = store.selected()?.look?.asset ?? '';
    input.addEventListener('change', () => {
      const sprite = sprites.find((s) => s.path === input.value);
      if (sprite) store.mutate(() => {
        const target = store.selected();
        target.look = { ...spriteLook(sprite), animate: target.look?.animate ?? 'moving' };
        target.width = Math.round((target.height * sprite.frameWidth) / sprite.frameHeight);
      });
    });
    return input;
  }

  function behaviorCard(e, behavior, index) {
    const spec = BEHAVIORS[behavior.type];
    const remove = h('button', {
      class: 'icon-btn',
      type: 'button',
      title: 'Bỏ hành vi này',
      onclick: () => store.mutate(() => store.selected().behaviors.splice(index, 1)),
    }, '✕');
    if (!spec) {
      return h('div', { class: 'behavior unknown' }, h('div', { class: 'behavior-head' }, h('strong', {}, `? ${behavior.type}`), h('div', { class: 'spacer' }), remove), h('p', { class: 'muted' }, 'Hành vi không có trong danh mục.'));
    }
    const fields = [];
    for (const [key, param] of Object.entries(spec.params)) {
      if (param.type === 'select' && key === 'axis') {
        // trục z chỉ có trong 3D
        const options = { ...param.options };
        if (store.dim === '2d') delete options.z;
        else delete options.y;
        fields.push(row(param.label, paramInput(e, index, key, param, options)));
        continue;
      }
      if (store.dim === '2d' && key === 'vz') continue;
      if (store.dim === '3d' && key === 'stompable') continue;
      fields.push(param.type === 'bool' ? row(param.label, paramInput(e, index, key, param)) : row(param.label, paramInput(e, index, key, param)));
    }
    return h('div', { class: 'behavior' },
      h('div', { class: 'behavior-head' }, h('span', { class: 'behavior-icon' }, spec.icon), h('strong', {}, spec.label), h('div', { class: 'spacer' }), remove),
      h('p', { class: 'muted' }, spec.help),
      ...fields,
    );
  }

  function paramInput(e, index, key, param, overrideOptions) {
    const path = `behaviors.${index}.${key}`;
    const binding = binder('entity')(path, param.type === 'bool' ? 'bool' : param.type === 'number' ? 'number' : param.type === 'color' ? 'color' : param.type === 'text' || param.type === 'tag' ? 'text' : 'select', {
      fallback: paramDefault(param, store.dim),
    });
    const scene = store.scene();
    switch (param.type) {
      case 'number':
        return numberInput(binding, { min: param.min });
      case 'bool':
        return checkbox(binding);
      case 'color':
        return colorInput(binding);
      case 'text':
        return textInput(binding);
      case 'tag': {
        const listId = `tags-${index}-${key}`;
        const tags = new Set(COMMON_TAGS);
        for (const other of scene.entities) for (const tag of other.tags ?? []) tags.add(tag);
        return h('span', { class: 'tag-input' }, textInput(binding, { list: listId }), h('datalist', { id: listId }, ...[...tags].map((t) => h('option', { value: t }))));
      }
      case 'select':
        return selectInput(overrideOptions ?? param.options, binding);
      case 'scene': {
        const options = { '': '— chọn màn —' };
        for (const s of store.doc.scenes) options[s.id] = s.name;
        return selectInput(options, binding);
      }
      case 'entity': {
        const options = { '': '— chọn vật thể —' };
        const list = [...scene.entities].sort((a, b) => Number(Boolean(b.template)) - Number(Boolean(a.template)));
        for (const other of list) if (other.id !== e.id) options[other.id] = `${other.template ? '[mẫu] ' : ''}${other.name}`;
        return selectInput(options, binding);
      }
      case 'sound': {
        const options = { '': '(không có)' };
        for (const sound of getAssets().sounds) options[sound.path] = sound.path.replace(/^assets\//, '');
        return selectInput(options, binding);
      }
      default:
        return textInput(binding);
    }
  }

  // ---------- màn chơi + game ----------
  function renderScene() {
    const S = binder('scene');
    const G = binder('settings');
    const scene = store.scene();
    const dim = store.dim;
    const follow = { auto: 'Tự động (người chơi)', none: 'Không theo ai' };
    for (const e of scene.entities) follow[e.id] = e.name;
    const isStart = store.doc.settings.startScene === scene.id;

    host.replaceChildren(
      h('div', { class: 'insp-title' }, h('strong', {}, scene.name), isStart && h('span', { class: 'badge' }, 'Màn bắt đầu')),
      h('p', { class: 'muted pad' }, 'Bấm vào một vật thể để sửa nó. Kéo vật thể từ kho bên trái vào màn chơi để thêm.'),
      section('Màn chơi',
        row('Tên màn', textInput(S('name', 'text'))),
        dim === '3d'
          ? row('Màu bầu trời', colorInput(S('background', 'color', { fallback: '#0b1020' })))
          : pair(row('Rộng', numberInput(S('width', 'number', { fallback: store.doc.settings.width }), { min: 100 })), row('Cao', numberInput(S('height', 'number', { fallback: store.doc.settings.height }), { min: 100 }))),
        dim === '3d'
          ? row('Sương mù', checkbox(S('fog', 'bool', { fallback: true })))
          : row('Màu nền', colorInput(S('background', 'color', { fallback: '#0b1020' }))),
        row('Trọng lực', numberInput(S('gravity', 'number', { fallback: dim === '3d' ? 20 : 0 })), dim === '3d' ? 'Mặc định 20. Đặt 0 để không có trọng lực.' : 'Game đi cảnh: khoảng 1000. Game nhìn từ trên, bắn phi thuyền: 0.'),
        row('Camera theo', selectInput(follow, S('cameraFollow', 'select', { fallback: 'auto' }))),
        !isStart && h('button', { class: 'btn small', type: 'button', onclick: () => store.mutate((d) => (d.settings.startScene = scene.id)) }, 'Đặt làm màn bắt đầu'),
      ),
      section('Cả game',
        row('Tên game', textInput(G('title', 'text', { fallback: '' }))),
        dim === '2d' && pair(row('Khung hình rộng', numberInput(G('width', 'number'), { min: 160 })), row('Khung hình cao', numberInput(G('height', 'number'), { min: 120 }))),
        pair(row('Số mạng', numberInput(G('lives', 'number'), { min: 0 })), row('Hiện điểm', checkbox(G('showScore', 'bool', { fallback: true })))),
        pair(row('Hiện số mạng', checkbox(G('showLives', 'bool', { fallback: true }))), dim === '2d' && row('Ảnh pixel sắc nét', checkbox(G('pixelArt', 'bool', { fallback: false })))),
      ),
    );
  }

  function render() {
    bindings = [];
    if (!store.doc) {
      host.replaceChildren();
      renderedFor = null;
      return;
    }
    const e = store.selected();
    renderedFor = e ? e.id : `scene:${store.scene()?.id}`;
    if (e) renderEntity(e);
    else renderScene();
  }

  /** Cập nhật giá trị các ô (khi kéo vật thể trên khung) mà không dựng lại, để không mất ô đang gõ. */
  function sync() {
    const key = store.selectedId ?? `scene:${store.scene()?.id}`;
    if (key !== renderedFor) return render();
    for (const { input, get, kind } of bindings) {
      if (document.activeElement === input || !input.isConnected) continue;
      write(input, get(), kind);
    }
    const title = host.querySelector('.insp-title strong');
    const target = store.selected() ?? store.scene();
    if (title && target) title.textContent = target.name;
  }

  store.on((event) => {
    if (event.type === 'select' || event.type === 'scene' || event.type === 'load' || event.type === 'assets') render();
    else if (event.type === 'change') {
      if (event.structural && !host.contains(document.activeElement)) render();
      else if (event.structural && document.activeElement?.tagName === 'SELECT') render();
      else if (event.structural) render();
      else sync();
    } else if (event.type === 'lock') host.classList.toggle('locked', store.locked);
  });

  return { render };
}
