// 运行时规则自检：把 HTML 里的 CORE 段抽出来，用关卡自带的解跑一遍
// 用法： node tools/test_core.js
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, '抓大鹅-可玩原型.html'), 'utf8');
const levels = JSON.parse(fs.readFileSync(path.join(ROOT, 'cocos/assets/resources/levels/levels.json'), 'utf8'));

const core = html.split('// #region CORE')[1].split('// #endregion CORE')[0];
if (!core) { console.error('找不到 CORE 段'); process.exit(1); }

const SLOT = 7;
const DATA = levels;
const api = {};
const f = new Function('SLOT', 'DATA', 'api', core + `
  api.newState = newState; api.topAt = topAt; api.pick = pick;
  api.occluded = occluded; api.resolve = resolve; api.trayInsert = trayInsert;
`);
f(SLOT, DATA, api);

let fail = 0;
for (const lv of DATA.levels) {
  if (lv.unsolvable) {
    // 死关：没有解，用"优先补三消"的打法跑到底，断言永远赢不了
    const s = api.newState(lv);
    let guard = 0;
    while (guard++ < lv.items.length + 20) {
      const cs = s.items.filter(i => !i.removed && !api.occluded(s, i.id));
      if (!cs.length) break;
      const score = i => s.tray.filter(t => s.items[t].t === i.t).length;
      const c2 = cs.filter(i => score(i) === 2), c1 = cs.filter(i => score(i) === 1);
      const pool = c2.length ? c2 : (c1.length ? c1 : cs);
      const best = pool.reduce((a, b) => {
        const sa = score(a), sb = score(b);
        return (sa > sb || (sa === sb && a.z > b.z)) ? a : b;
      });
      const r = api.pick(s, best.id);
      if (r.win || r.full || r.stuck) break;
    }
    const left = s.items.filter(i => !i.removed).length;
    // 底层 16 个孤儿件（8 种各 2 个）：任何一种都不到 3 个，永远凑不成三
    const deepest = lv.items.slice().sort((a, b) => a.z - b.z).slice(0, 16);
    const deepCounts = {};
    for (const it of deepest) deepCounts[it.t] = (deepCounts[it.t] || 0) + 1;
    const deepNoTriple = Math.max(...Object.values(deepCounts)) < 3;
    const ok = !s.win && left > 0 && deepNoTriple && lv.items.length === 400;
    console.log(`L${String(lv.id).padStart(2)} ${ok
      ? 'PASS（死关：' + lv.items.length + ' 个物件，底层 16 个孤儿件凑不成三，实测剩 ' + left + ' 个、槽 ' + s.tray.length + ' 个，未通关）'
      : 'FAIL'}`);
    if (!ok) fail++;
    continue;
  }
  const s = api.newState(lv);
  let ok = true, msg = '';
  for (let k = 0; k < lv.solution.length; k++) {
    const id = lv.solution[k];
    const it = s.items[id];
    const top = api.topAt(s, it.x, it.y);
    if (!top || top.id !== id) { ok = false; msg = `step ${k}: 期望 ${id} 实际 ${top && top.id}`; break; }
    const r = api.pick(s, id);
    if (s.tray.length > SLOT) { ok = false; msg = `step ${k}: 槽位溢出 ${s.tray.length}`; break; }
    if (r.full && k < lv.solution.length - 1) { ok = false; msg = `step ${k}: 提前失败`; break; }
  }
  if (ok && !s.win) { ok = false; msg = '未清空'; }
  if (ok && s.tray.length !== 0) { ok = false; msg = '槽位残留 ' + s.tray.length; }
  console.log(`L${String(lv.id).padStart(2)} ${ok ? 'PASS' : 'FAIL ' + msg}`);
  if (!ok) fail++;
}
console.log(fail === 0 ? `\n全部 ${DATA.levels.length} 关运行时规则校验通过` : `\n${fail} 关失败`);
process.exit(fail === 0 ? 0 : 1);
