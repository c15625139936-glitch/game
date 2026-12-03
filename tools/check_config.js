#!/usr/bin/env node
/**
 * check_config.js —— 关卡配置校验（不依赖引擎，纯 Node）
 *
 * 用法： node tools/check_config.js
 * 退出码：0 全部通过；1 有错误（CI / pre-commit 可直接用）
 *
 * 校验内容：
 *   1) 结构：version / slot / types / levels 字段齐全，id 连续
 *   2) 物件：100 个以内字段齐全、t 在种类范围内、z 不重复
 *   3) 可解关：solution 长度 == 物件数，逐步回放——可点击、槽位不溢出、最后清零
 *   4) 死关：solution 必须为空；最底层孤件任何一种都不到 3 个，且总数 > 槽位
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FILE = path.join(ROOT, 'cocos/assets/resources/levels/levels.json');
const SHRINK = 0.72;          // 与 PileView / 原型必须一致

const errors = [];
const ok = (cond, msg) => { if (!cond) errors.push(msg); };

function covers(ax, ay, bx, by, bs) {
  const half = bs * SHRINK * 0.5;
  return Math.abs(ax - bx) <= half && Math.abs(ay - by) <= half;
}

/** 该物件此刻能不能点：z 更大的物件如果压住它的中心，就点不到 */
function clickable(items, removed, idx, baseSize) {
  const a = items[idx];
  for (let j = 0; j < items.length; j++) {
    if (removed[j] || j === idx) continue;
    const b = items[j];
    if (b.z > a.z && covers(a.x, a.y, b.x, b.y, baseSize * b.s)) return false;
  }
  return true;
}

const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));

ok(data.version, 'levels.json 缺少 version');
ok(data.slot > 0, 'levels.json 缺少 slot');
ok(Array.isArray(data.types) && data.types.length > 0, 'levels.json 缺少 types');
ok(Array.isArray(data.levels) && data.levels.length > 0, 'levels.json 缺少 levels');

const SLOT = data.slot;
const TYPES = data.types.length;

(data.levels || []).forEach((lv, i) => {
  const tag = `第 ${lv.id} 关`;
  ok(lv.id === i + 1, `${tag}：id 必须从 1 连续递增（当前 ${lv.id}）`);
  ok(Array.isArray(lv.items) && lv.items.length > 0, `${tag}：items 为空`);
  ok(typeof lv.hint === 'string' && lv.hint.length > 0, `${tag}：hint 不能为空`);
  ok(typeof lv.baseSize === 'number' && lv.baseSize > 0, `${tag}：缺少 baseSize`);

  const zs = new Set();
  lv.items.forEach((it, k) => {
    ['x', 'y', 'z', 's', 'r', 't'].forEach(f => {
      if (typeof it[f] !== 'number') errors.push(`${tag}：第 ${k} 个物件缺少字段 ${f}`);
    });
    ok(it.t >= 0 && it.t < TYPES, `${tag}：第 ${k} 个物件种类 ${it.t} 越界（types=${TYPES}）`);
    ok(!zs.has(it.z), `${tag}：z=${it.z} 重复，遮挡关系会错乱`);
    zs.add(it.z);
  });

  if (lv.unsolvable) {
    ok(Array.isArray(lv.solution) && lv.solution.length === 0,
      `${tag}：死关的 solution 必须是空数组`);
    const wall = TYPES * 2;
    ok(wall > SLOT, `${tag}：孤件数 ${wall} 必须大于槽位 ${SLOT}，否则玩家能全塞进槽里`);
    const bottom = lv.items.slice().sort((a, b) => a.z - b.z).slice(0, wall);
    const cnt = {};
    bottom.forEach(it => cnt[it.t] = (cnt[it.t] || 0) + 1);
    ok(Object.keys(cnt).length === TYPES, `${tag}：最底层 ${wall} 个没有覆盖全部种类`);
    ok(Math.max(...Object.values(cnt)) < 3, `${tag}：最底层出现 3 个同类，那里还能三消`);
    console.log(`${tag}  PASS（死关：${lv.items.length} 个物件，底层 ${wall} 个孤件凑不成三）`);
  } else {
    ok(lv.solution.length === lv.items.length, `${tag}：solution 长度与物件数不一致`);
    const removed = {};
    const tray = [];
    let broken = null;
    lv.solution.forEach((idx, step) => {
      if (!clickable(lv.items, removed, idx, lv.baseSize)) {
        broken = broken || `第 ${step} 步点了被遮挡的物件 ${idx}`;
        return;
      }
      removed[idx] = true;
      const t = lv.items[idx].t;
      tray.push(t);
      for (const k of new Set(tray)) {
        while (tray.filter(x => x === k).length >= 3) {
          for (let n = 0; n < 3; n++) tray.splice(tray.lastIndexOf(k), 1);
        }
      }
      if (tray.length > SLOT) broken = broken || `第 ${step} 步槽位溢出 ${tray.length}`;
    });
    ok(!broken, `${tag}：${broken || ''}`);
    ok(tray.length === 0, `${tag}：回放结束后槽位还剩 ${tray.length} 个，应清零`);
    if (!broken && tray.length === 0) {
      console.log(`${tag}  PASS（可解：${lv.items.length} 个物件，逐步回放通过）`);
    }
  }
});

if (errors.length) {
  console.error('\n✗ 配置校验失败：');
  errors.forEach(e => console.error('  - ' + e));
  process.exit(1);
}
console.log(`\n✓ 配置校验通过（${data.levels.length} 关 / ${TYPES} 种 / 槽位 ${SLOT}）`);
