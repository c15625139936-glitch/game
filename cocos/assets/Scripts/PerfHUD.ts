/**
 * PerfHUD.ts —— 性能面板 + 连玩 20 局记录（脚本生成 UI，不用改场景）
 *
 * 用法：挂在常驻节点 Perf 上（与 GameRoot 同为 Canvas 子节点）
 *   beginRound() / endRound() 由 GameManager 调用；
 *   第 20 局结束自动汇总，判据：前 5 局均值 vs 后 5 局均值，增长 < 10% 为 PASS。
 */
import { _decorator, Component, Label, Node, Color, UITransform, view, director } from 'cc';

const { ccclass, property } = _decorator;
declare const performance: any;

interface RoundStat { fpsSum: number; frames: number; minFps: number; heapStart: number; heapPeak: number; nodeStart: number; }

@ccclass('PerfHUD')
export class PerfHUD extends Component {
    @property(Label)
    label: Label = null!;

    private acc = 0;
    private frames = 0;
    private fps = 60;
    private lbl: Label = null!;
    private round = 0;
    private stat: RoundStat | null = null;
    private history: RoundStat[] = [];

    onLoad() {
        const canvas = (this.node.parent ?? this.node) as Node;
        const ct = canvas.getComponent(UITransform);
        if (!this.label) {
            const n = new Node('PerfLabel');
            canvas.addChild(n);
            n.layer = canvas.layer;
            const ut = n.addComponent(UITransform);
            ut.setAnchorPoint(0, 1);
            ut.setContentSize(360, 60);
            const l = n.addComponent(Label);
            l.fontSize = 18;
            l.lineHeight = 22;
            l.horizontalAlign = Label.HorizontalAlign.LEFT;
            l.color = new Color(255, 90, 90, 255);
            const w = ct ? ct.contentSize.width : view.getVisibleSize().width;
            const h = ct ? ct.contentSize.height : view.getVisibleSize().height;
            n.setPosition(-w / 2 + 12, h / 2 - 12, 0);
            n.setSiblingIndex(canvas.children.length - 1);
            this.lbl = l;
            console.log('[PERF] label pos=' + n.position.toString() + ' canvas=' + w + 'x' + h + ' layer=' + n.layer);
        } else {
            this.lbl = this.label;
        }
        this.lbl.string = 'FPS --  HEAP --';
    }

    /** 开局调一次 */
    beginRound(total?: number) {
        this.round++;
        this.stat = { fpsSum: 0, frames: 0, minFps: 999, heapStart: this.heapMB(), heapPeak: 0, nodeStart: this.nodeCount() };
        this.log('begin round=' + this.round + (total ? ' objects=' + total : ''));
    }

    /** 结束（过关/失败）调一次 */
    endRound() {
        if (!this.stat) return;
        const s = this.stat;
        const avg = s.frames ? s.fpsSum / s.frames : 0;
        this.history.push(s);
        this.log('round=' + this.round + ' fps(avg/min)=' + avg.toFixed(0) + '/'
            + (s.minFps === 999 ? '--' : s.minFps.toFixed(0))
            + ' heap=' + (s.heapStart / 1048576).toFixed(1) + 'MB peak=' + (s.heapPeak / 1048576).toFixed(1) + 'MB' + ' nodes=' + s.nodeStart);
        this.stat = null;
        if (this.round === 20) this.summary();
    }

    /** 窗口均值比单点更抗 GC 噪声 */
    private summary() {
        const n = Math.min(5, this.history.length);
        const head = this.history.slice(0, n);
        const tail = this.history.slice(-n);
        const avg = (arr: RoundStat[]) => arr.reduce((acc, x) => acc + x.heapStart, 0) / Math.max(arr.length, 1);
        const a = avg(head);
        const b = avg(tail);
        const growth = a > 0 ? (b / a - 1) * 100 : 0;
        const ok = growth < 10;
        this.log('20 局汇总：前' + n + '局均值' + (a / 1048576).toFixed(1) + 'MB -> 后' + n + '局均值'
            + (b / 1048576).toFixed(1) + 'MB，增长' + growth.toFixed(1) + '% -> '
            + (ok ? 'PASS（无可观察泄漏）' : 'FAIL（疑似泄漏，查节点未 destroy）'));
    }

    /** 堆内存：小游戏 JS 环境没有 performance.memory，要走 wx / tt 的 getPerformance() */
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
    }

    update(dt: number) {
        if (dt <= 0) return;
        this.acc += dt;
        this.frames++;
        if (this.acc < 0.5) return;

        this.fps = this.frames / this.acc;
        this.acc = 0;
        this.frames = 0;

        if (this.stat) {
            this.stat.fpsSum += this.fps;
            this.stat.frames++;
            this.stat.minFps = Math.min(this.stat.minFps, this.fps);
            this.stat.heapPeak = Math.max(this.stat.heapPeak, this.heapMB());
        }
        const mb = this.heapMB();
        this.lbl.string = 'FPS ' + this.fps.toFixed(0) + '  HEAP ' + (mb / 1048576).toFixed(1) + 'MB' + '  N ' + this.nodeCount();
    }

    private log(msg: string) {
        console.log('[PERF] ' + msg);
    }
}
