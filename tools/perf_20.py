#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
perf_20.py —— "连玩 20 局"性能与内存回归
用法： python3 tools/perf_20.py [轮数]

做法：在 Chromium 里连续开局 20 次（第 2 关 400 物件），每局采样 1 次帧率、
每局结束后记录 JS 堆占用与 DOM 节点数，最后给出增长曲线。
判据：堆增长 < 30% 且帧率不低于首局的 70% 即 PASS（内存泄漏会一路涨）。
"""
import asyncio, sys, os, json
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
FILE = os.path.join(HERE, "..", "抓大鹅-可玩原型.html")
ROUNDS = int(sys.argv[1]) if len(sys.argv) > 1 else 20
LEVEL = 2

PROBE = """
async ([level, rounds, frameMs]) => {
  const out = { rounds: [], fps: [] };
  const nodes = () => document.querySelectorAll('*').length;
  const mem = () => (performance.memory ? performance.memory.usedJSHeapSize : 0);

  for (let r = 0; r < rounds; r++) {
    startLevel(level);
    await new Promise(res => setTimeout(res, 260));
    nodes();                                  // 预热一拍

    // ---- 采样帧率（rAF 计数）
    let frames = 0;
    const t0 = performance.now();
    await new Promise(res => {
      const tick = () => {
        frames++;
        if (performance.now() - t0 < frameMs) requestAnimationFrame(tick);
        else res();
      };
      requestAnimationFrame(tick);
    });
    const fps = frames / ((performance.now() - t0) / 1000);

    // ---- 真实点击 20 下（走 DOM 事件，含动画与重排）
    const picked = [];
    for (let k = 0; k < 20; k++) {
      const cs = st.items.filter(i => !i.removed && !occluded(st, i.id));
      if (!cs.length) break;
      const score = i => st.tray.filter(t => st.items[t].t === i.t).length;
      const best = cs.reduce((a, b) => (score(a) >= score(b) ? a : b));
      const el = document.querySelector('.item[data-id="' + best.id + '"]');
      if (el) {
        const box = el.getBoundingClientRect();
        el.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true,
          clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 }));
      }
      picked.push(best.id);
      await new Promise(res => setTimeout(res, 90));
    }
    await new Promise(res => setTimeout(res, 200));

    out.rounds.push({ r: r + 1, fps: +fps.toFixed(1), heapMB: +(mem() / 1048576).toFixed(2),
                      dom: nodes(), left: st.items.filter(i => !i.removed).length });
  }
  return out;
}
"""


async def main():
    async with async_playwright() as pw:
        exe = os.environ.get("BROWSER_EXE")
        if not exe:
            for c in ("/usr/local/bin/chromium",
                      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
                      "/Applications/Chromium.app/Contents/MacOS/Chromium"):
                if os.path.exists(c):
                    exe = c
                    break
        kw = {"executable_path": exe} if exe else {}
        b = await pw.chromium.launch(**kw,
                                     args=["--no-sandbox", "--enable-precise-memory-info"])
        p = await b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        errs = []
        p.on("pageerror", lambda e: errs.append(str(e)))
        await p.goto("file://" + os.path.abspath(FILE))
        await p.wait_for_timeout(600)
        data = await p.evaluate(PROBE, [LEVEL, ROUNDS, 700])
        await b.close()

    if errs:
        print("页面报错：", errs[:3])

    print(f"{'局':>3} {'FPS':>6} {'堆MB':>7} {'DOM':>6} {'剩余':>5}")
    for row in data["rounds"]:
        print(f"{row['r']:>3} {row['fps']:>6} {row['heapMB']:>7} {row['dom']:>6} {row['left']:>5}")

    first, last = data["rounds"][0], data["rounds"][-1]
    heap_growth = (last["heapMB"] - first["heapMB"]) / max(first["heapMB"], 0.01) * 100
    fps_drop = last["fps"] / max(first["fps"], 0.1) * 100
    dom_delta = last["dom"] - first["dom"]
    ok = heap_growth < 30 and fps_drop >= 70 and abs(dom_delta) <= 20
    print(f"\n堆增长 {heap_growth:+.1f}% | 帧率保留 {fps_drop:.0f}% | DOM 变化 {dom_delta:+d}")
    print(("✓ PASS：20 局没有可观察的泄漏" if ok else "✗ FAIL：检查节点是否被重复创建 / 未释放"))

    out = os.path.join(HERE, "perf_20_report.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"pass": ok, "heap_growth_pct": round(heap_growth, 1),
                   "fps_keep_pct": round(fps_drop, 1), "rounds": data["rounds"]},
                  f, ensure_ascii=False, indent=2)
    print(f"报告：{out}")

asyncio.run(main())
