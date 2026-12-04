#!/usr/bin/env python3
"""收尾补丁：PerfHUD 内存口径+节点探针 / 抖音广告位 / CI 加类型检查"""
import pathlib, sys

E = []

# ---------- 1. PerfHUD：小游戏内存口径 + Cocos 节点数探针 ----------
P = "cocos/assets/Scripts/PerfHUD.ts"
E.append((P,
"import { _decorator, Component, Label, Node, Color, UITransform, view } from 'cc';",
"import { _decorator, Component, Label, Node, Color, UITransform, view, director } from 'cc';",
"PerfHUD 引入 director"))

E.append((P,
"interface RoundStat { fpsSum: number; frames: number; minFps: number; heapStart: number; heapPeak: number; }",
"interface RoundStat { fpsSum: number; frames: number; minFps: number; heapStart: number; heapPeak: number; nodeStart: number; }",
"RoundStat 加 nodeStart"))

E.append((P,
"        this.stat = { fpsSum: 0, frames: 0, minFps: 999, heapStart: this.heapMB(), heapPeak: 0 };",
"        this.stat = { fpsSum: 0, frames: 0, minFps: 999, heapStart: this.heapMB(), heapPeak: 0, nodeStart: this.nodeCount() };",
"beginRound 记录节点数"))

E.append((P,
"            + ` heap=${(s.heapStart / 1048576).toFixed(1)}MB peak=${(s.heapPeak / 1048576).toFixed(1)}MB`);",
"            + ` heap=${(s.heapStart / 1048576).toFixed(1)}MB peak=${(s.heapPeak / 1048576).toFixed(1)}MB`\n            + ` nodes=${s.nodeStart}`);",
"endRound 日志加 nodes"))

E.append((P,
"""        const growth = first ? (last.heapStart / Math.max(first.heapStart, 1) - 1) * 100 : 0;
        const ok = growth < 30;
        this.log(`20 局汇总：堆增长 ${growth.toFixed(1)}% -> ${ok ? 'PASS（无可观察泄漏）' : 'FAIL（查节点/贴图未释放）'}`);""",
"""        const growth = first ? (last.heapStart / Math.max(first.heapStart, 1) - 1) * 100 : 0;
        const nodeDelta = first ? last.nodeStart - first.nodeStart : 0;
        // 小游戏里 heap 可能拿不到（=0），节点数是更可靠的兜底判据
        const ok = growth < 30 && Math.abs(nodeDelta) <= 20;
        this.log(`20 局汇总：堆增长 ${growth.toFixed(1)}% 节点变化 ${nodeDelta >= 0 ? '+' : ''}${nodeDelta}`
            + ` -> ${ok ? 'PASS（无可观察泄漏）' : 'FAIL（查节点/贴图未释放）'}`);""",
"summary 加节点变化判据"))

E.append((P,
"""    private heapMB(): number {
        const m = typeof performance !== 'undefined' && performance.memory;
        return m ? m.usedJSHeapSize : 0;
    }""",
"""    /** 堆内存：小游戏 JS 环境没有 performance.memory，要走 wx / tt 的 getPerformance() */
    private heapMB(): number {
        const g: any = globalThis as any;
        const perf = (g.wx && g.wx.getPerformance && g.wx.getPerformance())
            || (g.tt && g.tt.getPerformance && g.tt.getPerformance());
        const m = (perf && perf.memory)
            || (typeof performance !== 'undefined' && (performance as any).memory);
        if (!m) return 0;
        return m.usedJSHeapSize || m.totalJSHeapSize || 0;
    }

    /** 场景节点总数——Cocos 侧真正会泄漏的东西，原型测不到 */
    private nodeCount(): number {
        const scene = director.getScene();
        if (!scene) return 0;
        let n = 0;
        const walk = (node: any) => {
            n++;
            const cs = node.children;
            for (let i = 0; i < cs.length; i++) walk(cs[i]);
        };
        walk(scene);
        return n;
    }""",
"heapMB 改小游戏口径 + 新增 nodeCount"))

E.append((P,
"        this.lbl.string = `FPS ${this.fps.toFixed(0)}  HEAP ${(mb / 1048576).toFixed(1)}MB`;",
"        this.lbl.string = `FPS ${this.fps.toFixed(0)}  HEAP ${(mb / 1048576).toFixed(1)}MB  N ${this.nodeCount()}`;",
"HUD 显示节点数"))

# ---------- 2. 抖音广告位 ----------
P = "cocos/assets/Scripts/Platform.ts"
E.append((P,
"    private static _rewarded: AnyObj = null;",
"""    /** 当前平台广告位；还是占位值就当没有，直接跳过，避免真机「无填充」报错 */
    private static adUnitId(): string {
        const id = this.platform() === 'douyin' ? AD_UNIT.douyin : AD_UNIT.wechat;
        if (!id || /x{6,}/i.test(id)) {
            console.warn('[ad] adUnitId 仍是占位值：' + id);
            return '';
        }
        return id;
    }

    private static _rewarded: AnyObj = null;""",
"新增 adUnitId 守卫"))

E.append((P,
"""        const unitId = this.platform() === 'douyin' ? AD_UNIT.douyin : AD_UNIT.wechat;
        if (!this._rewarded) {""",
"""        const unitId = this.adUnitId();
        if (!unitId) { onResult(false); return; }
        if (!this._rewarded) {""",
"激励视频走守卫"))

E.append((P,
"""        if (!this._banner) {
            const info = api.getSystemInfoSync();
            const w = Math.max(info.windowWidth * 0.7, 300);
            this._banner = api.createBannerAd({
                adUnitId: AD_UNIT.wechat,""",
"""        const unitId = this.adUnitId();
        if (!unitId) return;
        if (!this._banner) {
            const info = api.getSystemInfoSync();
            const w = Math.max(info.windowWidth * 0.7, 300);
            this._banner = api.createBannerAd({
                adUnitId: unitId,""",
"横幅修掉硬编码 wechat"))

# ---------- 3. CI 加类型检查 ----------
P = ".github/workflows/check.yml"
E.append((P,
"      - name: 生成物漂移检查（提交的产物必须能由脚本重现）",
"""      - name: 类型检查（tsc --noEmit）
        run: |
          npx --yes -p typescript@5.4 tsc --noEmit \\
            --target es2017 --lib es2019,dom --module esnext \\
            --moduleResolution bundler --experimentalDecorators \\
            --skipLibCheck --strict false \\
            tools/typecheck/cc.d.ts cocos/assets/Scripts/*.ts

      - name: 生成物漂移检查（提交的产物必须能由脚本重现）""",
"CI 加 tsc 步骤"))

# ---------- 先全量校验，再落盘 ----------
root = pathlib.Path.cwd()
miss = []
for i, (p, old, new, label) in enumerate(E, 1):
    f = root / p
    if not f.exists():
        miss.append(f"[{i}] 文件不存在 {p}"); continue
    if old not in f.read_text(encoding="utf-8"):
        miss.append(f"[{i}] 锚点未命中：{label}")

if miss:
    print("\n".join(miss))
    print(f"\n共 {len(E)} 处，{len(miss)} 处失败，未修改任何文件。")
    print("把命中的文件路径发我，我给匹配你本地版本的锚点。")
    sys.exit(1)

for p, old, new, label in E:
    f = root / p
    f.write_text(f.read_text(encoding="utf-8").replace(old, new, 1), encoding="utf-8")
    print("ok  " + label)
print(f"\n全部 {len(E)} 处已写入。下一步：跑本地类型检查")
