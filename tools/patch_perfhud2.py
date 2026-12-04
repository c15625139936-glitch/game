import pathlib, re, sys
root = pathlib.Path.cwd()
P = root / "cocos/assets/Scripts/PerfHUD.ts"
src = P.read_text(encoding="utf-8")

plain = [
("import { _decorator, Component, Label, Node, Color, UITransform, view } from 'cc';",
 "import { _decorator, Component, Label, Node, Color, UITransform, view, director } from 'cc';",
 "1 引入 director"),
("interface RoundStat { fpsSum: number; frames: number; minFps: number; heapStart: number; heapPeak: number; }",
 "interface RoundStat { fpsSum: number; frames: number; minFps: number; heapStart: number; heapPeak: number; nodeStart: number; }",
 "2 RoundStat 加 nodeStart"),
("        this.stat = { fpsSum: 0, frames: 0, minFps: 999, heapStart: this.heapMB(), heapPeak: 0 };",
 "        this.stat = { fpsSum: 0, frames: 0, minFps: 999, heapStart: this.heapMB(), heapPeak: 0, nodeStart: this.nodeCount() };",
 "3 beginRound 记录节点数"),
("""    private heapMB(): number {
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
 "6 heapMB 改口径 + 新增 nodeCount"),
]

regex = [
(r"\+ 'MB peak=' \+ \(s\.heapPeak / 1048576\)\.toFixed\(1\) \+ 'MB'\);",
 "'MB peak=' + (s.heapPeak / 1048576).toFixed(1) + 'MB' + ' nodes=' + s.nodeStart);",
 "4 endRound 日志加 nodes"),
(r"this\.lbl\.string = 'FPS ' \+ this\.fps\.toFixed\(0\) \+ '  HEAP ' \+ \(mb / 1048576\)\.toFixed\(1\) \+ 'MB';",
 "this.lbl.string = 'FPS ' + this.fps.toFixed(0) + '  HEAP ' + (mb / 1048576).toFixed(1) + 'MB' + '  N ' + this.nodeCount();",
 "7 HUD 显示节点数"),
]

miss = []
for old, new, label in plain:
    if old not in src:
        miss.append("锚点未命中：" + label)
for pat, new, label in regex:
    if not re.search(pat, src):
        miss.append("正则未命中：" + label)

if miss:
    print("\n".join(miss)); print("未修改任何文件。"); sys.exit(1)

for old, new, label in plain:
    src = src.replace(old, new, 1); print("ok  " + label)
for pat, new, label in regex:
    src = re.sub(pat, new, src, count=1); print("ok  " + label)

P.write_text(src, encoding="utf-8")
print("\nPerfHUD 7 处已写入（summary 判据先不动）")
