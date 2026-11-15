// 👤 Đăng nhập bằng tài khoản Google (Google Identity Services) và lưu / mở dự án trên Google Drive của chính người dùng
// (thư mục ẩn "appDataFolder" của ứng dụng - website không giữ dữ liệu của ai). Chủ website cần tạo "OAuth Client ID"
// rồi đặt biến môi trường GOOGLE_CLIENT_ID trên Vercel (xem hướng dẫn trong hộp thoại khi chưa cấu hình).
import { h } from './ui.js';

const SCOPE = 'openid email profile https://www.googleapis.com/auth/drive.appdata';
const FILE_SUFFIX = '.tgproject.json';
const state = { clientId: undefined, token: null, expires: 0, user: null, busy: false, msg: '', files: null, auto: false };
let client = null;
let gis = null;
let storeRef = null;
let onChange = () => {};

try {
  state.user = JSON.parse(localStorage.getItem('tg-web.account') ?? 'null');
  state.auto = localStorage.getItem('tg-web.cloudAuto') === '1';
} catch {
  // không có bộ nhớ trình duyệt
}

async function config() {
  if (state.clientId !== undefined) return state.clientId;
  try {
    const r = await fetch('/api/config', { cache: 'no-store' });
    state.clientId = r.ok ? (await r.json()).googleClientId || null : null;
  } catch {
    state.clientId = null;
  }
  return state.clientId;
}
function loadGis() {
  gis ??= new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) return resolve();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = resolve;
    s.onerror = () => reject(new Error('Không tải được thư viện đăng nhập Google (kiểm tra mạng / trình chặn quảng cáo).'));
    document.head.append(s);
  });
  return gis;
}
/** Xin quyền (mở cửa sổ Google lần đầu; các lần sau tự động nếu còn phiên). */
async function getToken(prompt = '') {
  if (state.token && Date.now() < state.expires - 60_000) return state.token;
  const id = await config();
  if (!id) throw new Error('Website chưa bật đăng nhập Google (chủ website cần đặt GOOGLE_CLIENT_ID).');
  await loadGis();
  return new Promise((resolve, reject) => {
    client = window.google.accounts.oauth2.initTokenClient({
      client_id: id,
      scope: SCOPE,
      callback: (r) => {
        if (r.error) return reject(new Error(r.error === 'access_denied' ? 'Bạn đã từ chối cấp quyền.' : `Google báo lỗi: ${r.error}`));
        state.token = r.access_token;
        state.expires = Date.now() + (Number(r.expires_in) || 3600) * 1000;
        resolve(state.token);
      },
      error_callback: (e) => reject(new Error(e?.type === 'popup_closed' ? 'Cửa sổ đăng nhập đã bị đóng.' : e?.type === 'popup_failed_to_open' ? 'Trình duyệt chặn cửa sổ đăng nhập - cho phép cửa sổ bật lên rồi thử lại.' : 'Không đăng nhập được.')),
    });
    client.requestAccessToken({ prompt });
  });
}
async function api(url, opts = {}) {
  const token = await getToken();
  const r = await fetch(url, { ...opts, headers: { ...(opts.headers ?? {}), Authorization: `Bearer ${token}` } });
  if (r.status === 401) {
    state.token = null;
    throw new Error('Phiên đăng nhập hết hạn - bấm lại để đăng nhập.');
  }
  if (!r.ok) throw new Error(`Google Drive báo lỗi ${r.status}${r.status === 403 ? ' (đã bật "Google Drive API" cho dự án Google Cloud chưa?)' : ''}`);
  return r;
}

export async function signIn() {
  state.busy = true;
  state.msg = '';
  onChange();
  try {
    await getToken('consent');
    const u = await (await api('https://www.googleapis.com/oauth2/v3/userinfo')).json();
    state.user = { name: u.name ?? u.email, email: u.email, picture: u.picture ?? '' };
    localStorage.setItem('tg-web.account', JSON.stringify(state.user));
    state.msg = `✓ Đã đăng nhập: ${state.user.name}`;
    await listFiles();
  } catch (err) {
    state.msg = `✕ ${err.message}`;
  }
  state.busy = false;
  onChange();
}
export function signOut() {
  if (state.token) window.google?.accounts?.oauth2?.revoke?.(state.token, () => {});
  state.token = null;
  state.user = null;
  state.files = null;
  localStorage.removeItem('tg-web.account');
  state.msg = 'Đã đăng xuất.';
  onChange();
}
async function listFiles() {
  const r = await api(`https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&pageSize=200&fields=files(id,name,modifiedTime,size)`);
  state.files = ((await r.json()).files ?? []).filter((f) => f.name.endsWith(FILE_SUFFIX));
  return state.files;
}
/** Đưa một dự án lên Drive (ghi đè file cùng mã dự án). */
async function upload(project) {
  const name = `${project.id}${FILE_SUFFIX}`;
  const files = state.files ?? (await listFiles());
  const old = files.find((f) => f.name === name);
  const body = JSON.stringify(project);
  if (old) {
    await api(`https://www.googleapis.com/upload/drive/v3/files/${old.id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body });
    return;
  }
  const boundary = `tg${Math.random().toString(36).slice(2)}`;
  const meta = JSON.stringify({ name, parents: ['appDataFolder'], description: project.name });
  const multipart = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`;
  const r = await api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,size', { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body: multipart });
  state.files = [...files, await r.json()];
}
export async function uploadAll() {
  state.busy = true;
  onChange();
  try {
    const all = storeRef.all();
    for (const p of all) await upload(p);
    state.msg = `✓ Đã lưu ${all.length} dự án lên Google Drive.`;
  } catch (err) {
    state.msg = `✕ ${err.message}`;
  }
  state.busy = false;
  onChange();
}
export async function downloadAll() {
  state.busy = true;
  onChange();
  try {
    const files = await listFiles();
    let n = 0;
    for (const f of files) {
      const data = await (await api(`https://www.googleapis.com/drive/v3/files/${f.id}?alt=media`)).json();
      if (storeRef.put({ ...data, id: f.name.slice(0, -FILE_SUFFIX.length) })) n++;
    }
    state.msg = `✓ Đã tải ${n} dự án từ Google Drive về máy này.`;
  } catch (err) {
    state.msg = `✕ ${err.message}`;
  }
  state.busy = false;
  onChange();
}
/** Tự lưu lên Drive sau khi sửa (gộp 15 giây một lần) - chỉ khi đã đăng nhập và bật "tự đồng bộ". */
let syncTimer = 0;
function autoSync() {
  if (!state.auto || !state.user || !state.token) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => upload(storeRef.project).then(() => { state.msg = `☁ Đã đồng bộ "${storeRef.project.name}" ${new Date().toLocaleTimeString('vi-VN')}`; onChange(); }).catch((err) => { state.msg = `✕ ${err.message}`; onChange(); }), 15000);
}

/** Nút tài khoản trên thanh trên cùng + hộp thoại. */
export function mountAccount(slot, store) {
  storeRef = store;
  store.on((reason) => reason === 'saved' && autoSync());
  const pop = h('div', { class: 'account-pop', hidden: true });
  const btn = h('button', { type: 'button', class: 'btn account-btn', id: 'btn-account', title: 'Đăng nhập Google: lưu dự án lên Google Drive, mở ở máy khác' });
  const paint = () => {
    btn.replaceChildren(...(state.user ? [state.user.picture ? h('img', { src: state.user.picture, alt: '', referrerpolicy: 'no-referrer' }) : h('span', {}, '👤'), h('span', { class: 'account-name' }, state.user.name.split(' ').slice(-1)[0])] : [h('span', {}, '👤'), h('span', { class: 'account-name' }, 'Đăng nhập')]));
    if (!pop.hidden) renderPop();
  };
  const renderPop = async () => {
    const id = await config();
    const busy = state.busy;
    const auto = h('input', { type: 'checkbox' });
    auto.checked = state.auto;
    auto.addEventListener('change', () => { state.auto = auto.checked; localStorage.setItem('tg-web.cloudAuto', auto.checked ? '1' : '0'); });
    pop.replaceChildren(
      h('strong', {}, '👤 Tài khoản'),
      !id ? h('div', { class: 'account-setup' },
        h('p', {}, 'Đăng nhập Google chưa được bật trên website này. Dự án vẫn được lưu tự động trong trình duyệt của máy này.'),
        h('details', {}, h('summary', {}, 'Chủ website: cách bật đăng nhập Google (5 phút)'),
          h('ol', { class: 'small' },
            h('li', {}, 'Vào console.cloud.google.com → tạo dự án → "APIs & Services" → bật "Google Drive API".'),
            h('li', {}, '"OAuth consent screen": chọn External, điền tên ứng dụng + email.'),
            h('li', {}, '"Credentials" → "Create credentials" → "OAuth client ID" → loại "Web application".'),
            h('li', {}, `"Authorized JavaScript origins": thêm ${location.origin}.`),
            h('li', {}, 'Chép "Client ID" → Vercel → Settings → Environment Variables → GOOGLE_CLIENT_ID → deploy lại.'))))
        : state.user
          ? h('div', {},
            h('p', { class: 'small' }, `Đã đăng nhập: ${state.user.name}${state.user.email ? ` (${state.user.email})` : ''}`),
            h('div', { class: 'row tight-row' },
              h('button', { type: 'button', class: 'btn small primary', id: 'cloud-up', disabled: busy, onclick: () => uploadAll() }, '☁↑ Lưu mọi dự án lên Drive'),
              h('button', { type: 'button', class: 'btn small', id: 'cloud-down', disabled: busy, onclick: () => downloadAll() }, '☁↓ Tải dự án từ Drive')),
            h('label', { class: 'check small' }, auto, 'Tự đồng bộ dự án đang mở lên Drive sau khi sửa'),
            state.files ? h('p', { class: 'muted small' }, `Trên Drive: ${state.files.length} dự án.`) : null,
            h('button', { type: 'button', class: 'btn small', onclick: () => signOut() }, 'Đăng xuất'))
          : h('div', {},
            h('p', { class: 'small' }, 'Đăng nhập để lưu dự án lên Google Drive của bạn (thư mục ẩn của ứng dụng) và mở lại ở máy khác.'),
            h('button', { type: 'button', class: 'btn primary', id: 'google-signin', disabled: busy, onclick: () => signIn() }, h('span', { class: 'g-logo' }, 'G'), ' Đăng nhập bằng Google')),
      busy ? h('p', { class: 'small' }, '⏳ Đang làm…') : null,
      state.msg ? h('p', { class: `small ${state.msg.startsWith('✕') ? 'warn' : 'ok-line'}`, id: 'account-msg' }, state.msg) : null,
      h('p', { class: 'muted small' }, 'Website chỉ truy cập thư mục riêng của ứng dụng trên Drive, không đọc file khác của bạn.'),
    );
  };
  onChange = paint;
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    pop.hidden = !pop.hidden;
    if (!pop.hidden) renderPop();
  });
  document.addEventListener('click', (e) => { if (!pop.hidden && !pop.contains(e.target) && e.target !== btn) pop.hidden = true; });
  slot.replaceChildren(btn, pop);
  paint();
  config().then(paint);
}
