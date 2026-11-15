// Chạy thử MỌI dụng cụ của Xưởng kỹ năng (và mọi bộ kỹ năng trong thư viện tướng) ở cả hai kiểu bản đồ, cho cả phe nhân vật lẫn kẻ địch,
// rồi báo lỗi nếu có: TG_RUNNER=web-shot-runner.cjs TG_SCENARIO=scripts/scenarios/skill-smoke.cjs node scripts/web-test.mjs
module.exports = async ({ js, sleep, waitFor, frameOf, shot }) => {
  await waitFor(() => js(`!!window.TG_EDITOR && !!TG_EDITOR.store.project`), 15000, 'trình biên tập');
  await js(`(() => { localStorage.setItem('tg-web.tourDone', '1'); document.querySelector('#tour .btn')?.click(); window.confirm = () => true; window.alert = () => {}; return true; })()`);
  let failed = 0;
  const only = process.env.TG_SMOKE ?? 'tools,kits';
  for (const view of ['platformer', 'topdown']) {
    // dự án thử: mỗi dụng cụ một kỹ năng (phe nhân vật + phe kẻ địch), cộng mọi kỹ năng của thư viện tướng
    const ids = await js(`(async () => {
      const A = await import('./runtime/abilities.js');
      const F = await import('./editor/forge.js');
      const K = await import('./runtime/kits.js').catch(() => null);
      TG_EDITOR.store.create('Thử khói ${view}', 'dungeon');
      const p = structuredClone(TG_EDITOR.store.project);
      const eid = Object.keys(p.enemies)[0];
      p.abilities = {};
      const hero = [], enemy = [];
      const fill = (x) => { for (const k of Object.keys(A.TOOLS[x.t].slots ?? {})) x[k] = [A.newTool('fx'), ...(k === 'hit' ? [A.newTool('stun', { sec: 0.2 })] : [])]; return x; };
      if (${JSON.stringify(only)}.includes('tools')) for (const t of Object.keys(A.TOOLS)) {
        if (t === 'custom' || t === 'use' || t === 'summon') continue;
        const tool = fill(A.newTool(t));
        const actions = A.TOOLS[t].group === 'target' ? [A.newTool('each', { range: 400, hit: [tool] })] : [tool];
        p.abilities['sm_' + t] = A.cleanAbility({ name: 'Thử ' + t, owner: 'char', users: { hero: true, enemies: [] }, trigger: { type: 'key' }, actions });
        hero.push('sm_' + t);
        p.abilities['se_' + t] = A.cleanAbility({ name: 'Địch ' + t, owner: 'char', users: { hero: false, enemies: [eid] }, etrigger: { type: 'die' }, actions });
        enemy.push('se_' + t);
      }
      if (K && ${JSON.stringify(only)}.includes('kits')) for (const kit of K.kitList()) for (const [i, ab] of K.kitAbilities(kit.id).entries()) { const id = ('k_' + kit.id + '_' + i).replace(/[^\\w-]/g, '_'); p.abilities[id] = A.cleanAbility(ab); hero.push(id); }
      const lab = F.labProject(p, hero[0], { dummies: 5, auto: false, view: ${JSON.stringify(view)} });
      lab.enemies.__dummy.hp = 900000;
      window.__smoke?.remove();
      const f = document.createElement('iframe');
      f.src = 'play.html?embed=1&lab=1&smoke=1&t=' + Date.now();
      f.style.cssText = 'position:fixed;left:0;top:0;width:960px;height:540px;z-index:9999;border:0';
      window.addEventListener('message', (e) => { if (e.source === f.contentWindow && e.data?.type === 'tg-ready') f.contentWindow.postMessage({ type: 'tg-project', project: lab }, '*'); });
      document.body.append(f);
      window.__smoke = f;
      return { hero, enemy, eid };
    })()`);
    await waitFor(() => frameOf('smoke=1') && frameOf('smoke=1').executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.mode === 'playing' && TG_GAME.scene.getScene('game').scripts)`), 30000, `sân thử ${view}`);
    const f = frameOf('smoke=1');
    await sleep(500);
    const run = async (list, kind) => {
      // tung lần lượt, mỗi chiêu cách nhau 60ms, nhân vật đứng sát hình nộm; ghi lại chiêu nào gây lỗi
      const out = await f.executeJavaScript(`(async () => {
        const s = TG_GAME.scene.getScene('game');
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const bad = [];
        const errCount = () => (window.TG_ERRORS ?? []).length + (window.TG_CODE_ERRORS ?? []).length;
        const dummy = () => s.enemies.find((e) => !e.dead);
        for (const id of ${JSON.stringify(list)}) {
          if (s.mode !== 'playing' || !s.player) { await sleep(600); }
          const d = dummy();
          if (!d || !s.player) { bad.push(id + ': không còn hình nộm / nhân vật'); break; }
          s.run.hp = s.run.maxHp;
          s.player.iframes = 1;
          s.player.body.body.reset(d.x - 34, s.topdown ? d.y : s.player.body.body.center.y);
          s.player.facing = 1; s.player.aim = 0;
          s.slotCd = {};
          const before = errCount();
          if (${JSON.stringify(kind)} === 'hero') { if (!s.scripts.castAbility(id)) bad.push(id + ': không tung được'); }
          else { const m = s.scripts.mods.find((x) => x.kind === 'enemy' && x.path.includes(id + '@')); if (!m?.api.die) bad.push(id + ': thiếu mô-đun kẻ địch'); else { try { m.api.die(s.scripts.tg, s.scripts.tg.enemy(d)); } catch (err) { bad.push(id + ': ' + err.message); } } }
          await sleep(70);
          if (errCount() > before) bad.push(id + ': ' + JSON.stringify([(window.TG_ERRORS ?? []).at(-1)?.slice(0, 300), (window.TG_CODE_ERRORS ?? []).at(-1)]));
        }
        await sleep(2500); // chờ các hiệu ứng trễ (thiên thạch, bẫy, trụ...) chạy xong
        return { bad, late: errCount(), errs: [(window.TG_ERRORS ?? []).slice(-3).map((x) => x.slice(0, 400)), (window.TG_CODE_ERRORS ?? []).slice(-5)] };
      })()`);
      return out;
    };
    for (const [list, kind] of [[ids.hero, 'hero'], [ids.enemy, 'enemy']]) {
      if (!list.length) continue;
      const before = await f.executeJavaScript(`(window.TG_ERRORS ?? []).length + (window.TG_CODE_ERRORS ?? []).length`);
      const out = await run(list, kind);
      const lateNew = out.late - before - out.bad.filter((b) => b.includes('[')).length;
      const ok = !out.bad.length && lateNew <= 0;
      if (!ok) failed++;
      console.log(`${ok ? '  ✓' : '  ✕'} ${view} · phe ${kind === 'hero' ? 'nhân vật' : 'kẻ địch'}: ${list.length} kỹ năng chạy${ok ? ' không lỗi' : ` - LỖI: ${JSON.stringify(out.bad.slice(0, 12))} ${lateNew > 0 ? `+ ${lateNew} lỗi trễ ${JSON.stringify(out.errs)}` : ''}`}`);
    }
    await shot(`smoke-${view}`);
  }
  if (failed) throw new Error(`${failed} nhóm có lỗi`);
};
