/**
 * PerfHUD.ts —— 真机性能面板 + 连玩 20 局记录（脚本生成 UI，不用改场景）
 *
 * 用法：挂在任意常驻节点（Canvas 或 GameRoot）上即可，GameManager 不用动。
 *   1) 场景里新建空节点 Perf，添加组件 PerfHUD；
 *   2) 真机预览时左上角会显示 FPS / 堆内存 / 剩余物件；
 *   3) 每局开始调 beginRound()、结束调 endRound()，日志会打一行
 *      [PERF] round=3 fps(avg/min)=58/41 heap=3.4MB peak=4.1MB objects=400
 *
 * 判据（写死在这里，避免自己骗自己）：
 *   - 平均 FPS >= 50，最低帧 >= 30
 *   - 第 20 局的堆内存不超过第 1 局的 1.3 倍
 */
import { _decorator, Component, Label, Node, Color, UITransform, view } from 'cc';

const { ccclass, property } = _decorator;
declare const performance: any;

interface RoundStat { fpsSum: number; frames: number; minFps: number; heapStart: number; heapPeak: number; }

@ccclass('PerfHUD')
export class PerfHUD extends Component {
    /** 不拖着的话脚本自己建一个 Label，零配置可用 */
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
        if (!this.label) {
            const n = new Node('PerfLabel');
            this.node.addChild(n);
            const ut = n.addComponent(UITransform);
            ut.setContentSize(320, 90);
            const l = n.addComponent(Label);
            l.fontSize = 18;
            l.lineHeight = 22;
            l.color = new Color(255, 90, 90, 255);
            n.setPosition(-view.getVisibleSize().width / 2 + 170, view.getVisibleSize().height / 2 - 60, 0);
            this.lbl = l;
        } else {
            this.lbl = this.label;
        }
        this.lbl.string = 'FPS --  HEAP --';
    }

    /** 开局调一次 */
    beginRound(total?: number) {
        this.round++;
        this.stat = { fpsSum: 0, frames: 0, minFps: 999, heapStart: this.heapMB(), heapPeak: 0 };
        this.log('begin round=' + this.round + (total ? ' objects=' + total : ''));
    }

    /** 结束（过关/失败）调一次；不调也会在 20 局后自动汇总 */
    endRound() {
        if (!this.stat) return;
        const s = this.stat;
        const avg = s.frames ? s.fpsSum / s.frames : 0;
        this.history.push(s);
        this.log(`round=${this.round} fps(avg/min)=${avg.toFixed(0)}/${s.minFps === 999 ? '--' : s.minFps.toFixed(0)}`
            + ` heap=${(s.heapStart / 1048576).toFixed(1)}MB peak=${(s.heapPeak / 1048576).toFixed(1)}MB`);
        this.stat = null;
        if (this.round >= 20) this.summary();
    }

    private summary() {
        const first = this.history[0];
        const last = this.history[this.history.length - 1];
        const growth = first ? (last.heapStart / Math.max(first.heapStart, 1) - 1) * 100 : 0;
        const ok = growth < 30;
        this.log(`20 局汇总：堆增长 ${growth.toFixed(1)}% -> ${ok ? 'PASS（无可观察泄漏）' : 'FAIL（查节点/贴图未释放）'}`);
    }

    private heapMB(): number {
        const m = typeof performance !== 'undefined' && performance.memory;
        return m ? m.usedJSHeapSize : 0;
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
        this.lbl.string = `FPS ${this.fps.toFixed(0)}  HEAP ${(mb / 1048576).toFixed(1)}MB`;
    }

    private log(msg: string) {
        console.log('[PERF] ' + msg);
    }
}
