/**
 * GameManager.ts —— 主流程：把 PileView / TrayView / 平台层串起来
 *
 * 用法（不需要在编辑器里摆任何东西）：
 *   1. 新建场景，Canvas 下建一个空节点 GameRoot
 *   2. 给 GameRoot 挂上本组件，直接运行
 *   3. 背景、顶栏、堆区、槽位、道具、弹窗全部由代码生成
 *
 * 全代码驱动的原因：小游戏要适配各种分辨率/刘海屏/宿主，
 * 代码布局比手摆节点更好维护，也方便整套复制到下一个项目。
 */
import {
    _decorator, Component, Node, UITransform, SpriteFrame, Label,
    Vec2, Vec3, view, tween, Graphics, Color, UIOpacity, NodeEventType,
} from 'cc';
import { C, SLOT_COUNT, BOOSTER, LevelData } from './GameConfig';
import { LevelManager } from './LevelManager';
import { PileView } from './PileView';
import { TrayView } from './TrayView';
import { PP, AudioManager } from './Platform';
import { PerfHUD } from './PerfHUD';

const { ccclass } = _decorator;

interface HistoryEntry {
    ids: number[];          // 本次操作涉及的物件（点走的 + 顺带消除的）
    trayBefore: number[];
}

@ccclass('GameManager')
export class GameManager extends Component {
    private pileNode: Node = null;
    private pile: PileView = null;
    private trayNode: Node = null;
    private tray: TrayView = null;

    private level: LevelData = null;
    private slotCount = SLOT_COUNT;
    private trayIds: number[] = [];        // 槽位内物件的"堆内 id"，顺序即显示顺序

    private uses = { ...BOOSTER };
    private history: HistoryEntry[] = [];
    private busy = false;

    private pileSide = 600;
    private lblLevel: Label = null;
    private lblLeft: Label = null;
    private lblSlot: Label = null;
    private boosterLabels: { [k: string]: Label } = {};

    private winPanel: Node = null;
    private losePanel: Node = null;
    private winDesc: Label = null;
    private loseTitle: Label = null;
    private loseDesc: Label = null;
    private lblTip: Label = null;
    private perf: PerfHUD = null;

    // ---------------------------------------------------------------- 生命周期
    onLoad() {
        console.log('[GM] onLoad 开始');

        AudioManager.init(this.node);
        const vs = view.getVisibleSize();
        const ut = this.node.getComponent(UITransform) || this.node.addComponent(UITransform);
        ut.setContentSize(vs.width, vs.height);
        ut.setAnchorPoint(0.5, 0.5);
        this.node.setPosition(0, 0);

        this.buildBackground(vs.width, vs.height);
        this.buildLayout(vs.width, vs.height);
        const perfNode = this.node.parent ? this.node.parent.getChildByName('Perf') : null;
        this.perf = perfNode ? perfNode.getComponent(PerfHUD) : null;
        (globalThis as any).__goStress = (id?: number) => this.startLevel(id || 2);


        LevelManager.load()
            .then(() => LevelManager.preloadFrames())
            .then(() => this.startLevel(LevelManager.unlocked()))
            .catch((e) => console.error('[GameManager] 关卡加载失败', e));
    }

    // ---------------------------------------------------------------- UI 构建
    private buildBackground(w: number, h: number) {
        const bg = new Node('bg');
        bg.addComponent(UITransform).setContentSize(w, h);
        const g = bg.addComponent(Graphics);
        g.fillColor = C.bg;
        g.rect(-w / 2, -h / 2, w, h);
        g.fill();
        this.node.addChild(bg);
        bg.setSiblingIndex(0);
    }

    /** 刘海 / 底部横条安全区，px -> 设计单位（浏览器预览下为 0） */
    private safeInsets(): { top: number; bottom: number } {
        const h = view.getVisibleSize().height;
        const g: any = typeof globalThis !== 'undefined' ? (globalThis as any) : {};
        const si = (g.wx && g.wx.getSystemInfoSync) ? g.wx.getSystemInfoSync() : null;
        if (!si || !si.safeArea || !si.screenHeight) return { top: 0, bottom: 0 };
        const k = h / si.screenHeight;
        return {
            top: Math.max(0, si.safeArea.top * k),
            bottom: Math.max(0, (si.screenHeight - si.safeArea.bottom) * k),
        };
    }

    private buildLayout(w: number, h: number) {
        const top = h / 2, bottom = -h / 2;
        const safe = this.safeInsets();
        const padTop = safe.top + 16;
        const padBottom = safe.bottom + 16;

        // ---- 顶栏：三个胶囊平均分布
        const pillH = 76;
        const pw = Math.min(196, (w - 40) / 3);
        const totalW = pw * 3 + 20;
        const pillY = top - padTop - pillH / 2;
        this.lblLevel = this.makePill(-totalW / 2 + pw / 2, pillY, pw, pillH, '关卡 1');
        this.lblLeft = this.makePill(0, pillY, pw, pillH, '剩余 0');
        this.lblSlot = this.makePill(totalW / 2 - pw / 2, pillY, pw, pillH, '槽位 0/7');

        // ---- 底部：按钮 -> 槽位 -> 提示，自下而上排，堆区吃掉剩下的空间
        const btnH = 96;
        const bw = Math.min(190, (w - 60) / 3);
        const btnY = bottom + padBottom + btnH / 2;

        const trayH = Math.min(150, h * 0.10);
        const trayW = Math.min(w - 32, 660);
        const trayY = btnY + btnH / 2 + 28 + trayH / 2;
        const tipY = trayY + trayH / 2 + 40;

        // ---- 堆区：正方形（关键！非正方形会破坏关卡的可解性保证）
        const bandTop = pillY - pillH / 2 - 24;
        const bandBottom = tipY + 30;
        this.pileSide = Math.max(280, Math.min(w - 24, bandTop - bandBottom));
        const pileY = (bandTop + bandBottom) / 2;

        const table = new Node('table');
        table.addComponent(UITransform).setContentSize(this.pileSide + 24, this.pileSide + 24);
        const g = table.addComponent(Graphics);
        g.fillColor = C.table;
        g.roundRect(-(this.pileSide + 24) / 2, -(this.pileSide + 24) / 2,
            this.pileSide + 24, this.pileSide + 24, 26);
        g.fill();
        g.strokeColor = C.tableEdge;
        g.lineWidth = 2;
        g.roundRect(-(this.pileSide + 24) / 2, -(this.pileSide + 24) / 2,
            this.pileSide + 24, this.pileSide + 24, 26);
        g.stroke();
        table.setPosition(0, pileY);
        this.node.addChild(table);

        this.pileNode = new Node('pile');
        this.pileNode.addComponent(UITransform);
        this.pileNode.setPosition(0, pileY);
        this.pile = this.pileNode.addComponent(PileView);
        this.node.addChild(this.pileNode);
        this.pileNode.on(NodeEventType.TOUCH_END, this.onPileTouch, this);

        // ---- 槽位
        this.trayNode = new Node('tray');
        this.trayNode.addComponent(UITransform);
        this.trayNode.setPosition(0, trayY);
        this.tray = this.trayNode.addComponent(TrayView);
        this.node.addChild(this.trayNode);
        this.tray.init(trayW, trayH, SLOT_COUNT);

        // ---- 操作提示
        const tip = new Node('tip');
        tip.addComponent(UITransform).setContentSize(w - 40, 36);
        const tl = tip.addComponent(Label);
        tl.string = '点最上面的物件，同种类凑满 3 个自动消除';
        this.lblTip = tl;
        tl.fontSize = 26; tl.lineHeight = 34; tl.color = C.ink2;
        tl.horizontalAlign = Label.HorizontalAlign.CENTER;
        tip.setPosition(0, tipY);
        this.node.addChild(tip);

        // ---- 道具按钮
        this.makeButton('撤销', -(bw + 12), btnY, bw, btnH, () => this.useUndo(), 'undo');
        this.makeButton('移出', 0, btnY, bw, btnH, () => this.useMoveOut(), 'moveOut');
        this.makeButton('洗牌', bw + 12, btnY, bw, btnH, () => this.useShuffle(), 'shuffle');

        this.buildPanels(w, h);
    }

    private makePill(x: number, y: number, w: number, h: number, text: string): Label {
        const n = new Node('pill');
        n.addComponent(UITransform).setContentSize(w, h);
        const g = n.addComponent(Graphics);
        g.fillColor = C.white;
        g.roundRect(-w / 2, -h / 2, w, h, h / 2);
        g.fill();
        n.setPosition(x, y);
        this.node.addChild(n);

        const tn = new Node('t');
        const tut = tn.addComponent(UITransform);
        tut.setContentSize(w, h);
        const l = tn.addComponent(Label);
        l.string = text;
        l.fontSize = Math.round(h * 0.42); l.lineHeight = h; l.color = C.ink;
        l.horizontalAlign = Label.HorizontalAlign.CENTER;
        n.addChild(tn);
        return l;
    }

    private makeButton(text: string, x: number, y: number, w: number, h: number,
                       cb: () => void, key?: string) {
        const n = new Node('btn_' + text);
        n.addComponent(UITransform).setContentSize(w, h);
        const g = n.addComponent(Graphics);
        g.fillColor = C.white;
        g.roundRect(-w / 2, -h / 2, w, h, 16);
        g.fill();
        n.setPosition(x, y);
        this.node.addChild(n);

        const tn = new Node('label');
        const tut = tn.addComponent(UITransform);
        tut.setContentSize(w, h);
        const l = tn.addComponent(Label);
        l.string = text;
        l.fontSize = 32; l.lineHeight = h; l.color = C.ink;
        l.horizontalAlign = Label.HorizontalAlign.CENTER;
        l.verticalAlign = Label.VerticalAlign.CENTER;
        n.addChild(tn);
        if (key) this.boosterLabels[key] = l;

        n.on(NodeEventType.TOUCH_START, () => n.setScale(0.96, 0.96, 1));
        n.on(NodeEventType.TOUCH_CANCEL, () => n.setScale(1, 1, 1));
        n.on(NodeEventType.TOUCH_END, () => {
            n.setScale(1, 1, 1);
            AudioManager.play('click');
            cb();
        });
        return n;
    }

    // ---------------------------------------------------------------- 关卡
    private startLevel(id: number) {
        id = Math.min(Math.max(1, id), LevelManager.levelCount());
        this.level = LevelManager.getLevel(id);
        this.slotCount = this.level.slot || SLOT_COUNT;
        this.trayIds = [];
        this.history = [];
        this.uses = { ...BOOSTER };
        this.busy = false;
        this.closePanels();

        if (this.lblTip) {
            this.lblTip.string = this.level.hint || '点最上面的物件，同种类凑满 3 个自动消除';
        }
        this.pile.init(this.level, this.pileSide, LevelManager.frames(), LevelManager.types());
        this.tray.clearAll();
        this.updateHud();
        this.perf?.beginRound(this.level.items.length);

        // [STRESS] 压力模式：Console 里执行 __stress = 1 打开，每局 0.3s 自动结算并切到第 2 关
        if ((globalThis as any).__stress && this.perf && (this.perf as any).round <= 20) {
            const next = LevelManager.levelCount() >= 2 ? 2 : 1;
            setTimeout(() => {
                this.perf?.endRound();
                if ((this.perf as any).round < 20) this.startLevel(next);
                else { (globalThis as any).__stress = undefined; console.log('[STRESS] 20 局跑完，已自动停机'); }
            }, 1200);
        }

    }

    // ---------------------------------------------------------------- 输入
    private onPileTouch(e: any) {
        if (this.busy || !this.level) return;
        if ((this.winPanel && this.winPanel.active) || (this.losePanel && this.losePanel.active)) return;
        const ui: Vec2 = e.getUILocation();
        const id = this.pile.pickAt(ui);
        if (id < 0) return;
        this.doPick(id);
    }

    private doPick(id: number) {
        const type = this.pile.typeOf(id);
        const entry: HistoryEntry = { ids: [id], trayBefore: this.trayIds.slice() };

        // 同种类插到最后一个之后，手感更像真实的三消
        let idx = this.trayIds.length;
        for (let i = this.trayIds.length - 1; i >= 0; i--) {
            if (this.pile.typeOf(this.trayIds[i]) === type) { idx = i + 1; break; }
        }
        this.trayIds.splice(idx, 0, id);

        this.busy = true;
        PP.vibrate();
        // 堆里的这个节点直接飞向槽位，落地后按状态整体重排，插队/挤位都不会错
        this.pile.take(id, this.tray.slotWorldPos(idx));

        this.scheduleOnce(() => {
            this.rebuildTray();                    // 槽位按 trayIds 重新落位
            const cleared = this.resolveTriples(); // 再判三消（会播放缩小动画）
            if (cleared.length) entry.ids.push(...cleared);

            this.scheduleOnce(() => {
                this.rebuildTray();
                this.history.push(entry);
                this.busy = false;
                this.updateHud();
                this.checkEnd();
            }, cleared.length ? 0.22 : 0.02);
        }, 0.26);
    }

    /** 三消判定：返回本次被消掉的"堆内 id" */
    private resolveTriples(): number[] {
        const groups: { [t: number]: number[] } = {};
        for (let i = 0; i < this.trayIds.length; i++) {
            const t = this.pile.typeOf(this.trayIds[i]);
            (groups[t] || (groups[t] = [])).push(i);
        }
        for (const t in groups) {
            const idxs = groups[t];
            if (idxs.length >= 3) {
                const last3 = idxs.slice(idxs.length - 3);
                const ids = last3.map(i => this.trayIds[i]);
                this.trayIds = this.trayIds.filter((_, i) => last3.indexOf(i) < 0);
                this.tray.clearCells(last3);
                AudioManager.play('match');
                return ids;
            }
        }
        return [];
    }

    private rebuildTray() {
        this.tray.reflow(this.trayIds.map((id, i) => ({
            index: i,
            sf: LevelManager.frameOf(this.pile.typeOf(id)),
        })));
    }

    private updateHud() {
        if (!this.level) return;
        this.lblLevel.string = '关卡 ' + this.level.id;
        this.lblLeft.string = '剩余 ' + this.pile.remaining();
        this.lblSlot.string = '槽位 ' + this.trayIds.length + '/' + this.slotCount;
        const names = { undo: '撤销', moveOut: '移出', shuffle: '洗牌' };
        for (const k in this.boosterLabels) {
            (this.boosterLabels[k] as Label).string = names[k] + ' ' + this.uses[k];
        }
    }

    /** 场上（堆 + 槽）还有没有任何一种够 3 个 */
    private canStillMatch(): boolean {
        const cnt = this.pile.countsByType();
        for (const id of this.trayIds) {
            const t = this.pile.typeOf(id);
            cnt[t] = (cnt[t] || 0) + 1;
        }
        return Object.keys(cnt).some(k => cnt[+k] >= 3);
    }

    private checkEnd() {
        if (this.pile.remaining() === 0 && this.trayIds.length === 0) {
            AudioManager.play('win');
            LevelManager.unlock(this.level.id + 1);
            this.winDesc.string = this.level.id >= LevelManager.levelCount()
                ? '全部关卡通关，可以换皮上线了'
                : '解锁第 ' + (this.level.id + 1) + ' 关';
            this.perf?.endRound();
            this.show(this.winPanel);
            return;
        }
        // 场上（堆 + 槽）已经没有任何一种够 3 个 —— 三消彻底停摆，凑不成了
        // 死关的收尾就发生在这里：后段挖到的都是每人一份的孤儿件
        if (!this.canStillMatch()) {
            const left = this.pile.remaining();
            this.perf?.endRound();
            this.showLose('凑不成了…', left > 0
                ? '堆里还剩 ' + left + ' 个，可每种都不到 3 个，再也凑不出第三个'
                : '堆已经清空了，槽里这 ' + this.trayIds.length + ' 个凑不成三个');
            return;
        }
        if (this.trayIds.length > this.slotCount) {
            this.perf?.endRound();
            this.showLose('槽位满了', '还差一点点，再来一次？');
        }
    }

    // ---------------------------------------------------------------- 道具
    private useUndo() {
        if (this.busy) return;
        if (!this.history.length) { this.toast('没有可撤销的操作'); return; }
        this.consume('undo', () => {
            const entry = this.history.pop();
            for (const id of entry.ids) this.pile.restore(id);
            this.pile.layout();
            this.trayIds = entry.trayBefore.slice();
            this.rebuildTray();
            this.updateHud();
        });
    }

    private useMoveOut() {
        if (this.busy || !this.trayIds.length) return;
        this.consume('moveOut', () => {
            const take = this.trayIds.slice(0, Math.min(3, this.trayIds.length));
            this.trayIds = this.trayIds.filter(id => take.indexOf(id) < 0);
            const maxZ = this.pile.maxZ();
            take.forEach((id, k) => {
                this.pile.putBack(id,
                    0.5 + (Math.random() - 0.5) * 0.5,
                    0.18 + Math.random() * 0.16,
                    maxZ + k + 1);
            });
            this.rebuildTray();
            this.updateHud();
        });
    }

    private useShuffle() {
        if (this.busy) return;
        this.consume('shuffle', () => {
            this.pile.shufflePositions();
            AudioManager.play('shuffle');
        });
    }

    /** 次数用完就走激励视频，看完补 1 次 —— 最轻量的变现闭环 */
    private consume(kind: 'undo' | 'moveOut' | 'shuffle', action: () => void) {
        if (this.uses[kind] > 0) {
            this.uses[kind]--;
            action();
            this.updateHud();
            return;
        }
        PP.rewardedAd((ok) => {
            if (ok) {
                this.uses[kind]++;
                this.toast('已补充 1 次');
                this.updateHud();
            } else {
                this.toast('看完视频才能获得道具');
            }
        });
    }

    private toast(msg: string) {
        const n = new Node('toast');
        const ut = n.addComponent(UITransform);
        ut.setContentSize(560, 60);
        const g = n.addComponent(Graphics);
        g.fillColor = new Color(74, 52, 39, 230);
        g.roundRect(-260, -26, 520, 52, 26);
        g.fill();

        const tn = new Node('t');
        const tut = tn.addComponent(UITransform);
        tut.setContentSize(520, 52);
        const l = tn.addComponent(Label);
        l.string = msg; l.fontSize = 28; l.lineHeight = 52; l.color = C.white;
        l.horizontalAlign = Label.HorizontalAlign.CENTER;
        n.addChild(tn);

        n.setPosition(0, 120);
        this.node.addChild(n);
        const op = n.addComponent(UIOpacity);
        tween(op).delay(0.3).to(0.45, { opacity: 0 }).call(() => n.destroy()).start();
        tween(n).delay(0.3).by(0.45, { position: new Vec3(0, 40, 0) }).start();
    }

    // ---------------------------------------------------------------- 弹窗
    private buildPanels(w: number, h: number) {
        this.winPanel = this.makePanel(w, h, '过关！', () => this.startLevel(this.level.id + 1));
        this.winDesc = this.findLabel(this.winPanel, 'desc');
        this.losePanel = this.makePanel(w, h, '槽位满了', () => this.startLevel(this.level.id));
        this.loseTitle = this.findLabel(this.losePanel, 'title');
        this.loseDesc = this.findLabel(this.losePanel, 'desc');
        this.winPanel.active = false;
        this.losePanel.active = false;
    }

    /** 失败面板：标题与说明按失败原因换文案 */
    private showLose(title: string, desc: string) {
        if (this.loseTitle) this.loseTitle.string = title;
        if (this.loseDesc) this.loseDesc.string = desc;
        this.show(this.losePanel);
    }

    private findLabel(root: Node, name: string): Label {
        const n = root.getChildByName('card');
        const d = n && n.getChildByName(name);
        return d ? d.getComponent(Label) : null;
    }

    private makePanel(w: number, h: number, title: string, onPrimary: () => void): Node {
        const root = new Node('panel');
        root.addComponent(UITransform).setContentSize(w, h);
        const mask = root.addComponent(Graphics);
        mask.fillColor = new Color(20, 12, 6, 165);
        mask.rect(-w / 2, -h / 2, w, h);
        mask.fill();
        this.node.addChild(root);
        root.setSiblingIndex(99999);

        const card = new Node('card');
        card.addComponent(UITransform).setContentSize(560, 420);
        const cg = card.addComponent(Graphics);
        cg.fillColor = C.white;
        cg.roundRect(-280, -210, 560, 420, 28);
        cg.fill();
        root.addChild(card);

        const tn = new Node('title');
        const tut = tn.addComponent(UITransform);
        tut.setContentSize(520, 60);
        const tl = tn.addComponent(Label);
        tl.string = title; tl.fontSize = 56; tl.lineHeight = 56; tl.color = C.ink;
        tl.horizontalAlign = Label.HorizontalAlign.CENTER;
        tn.setPosition(0, 130);
        card.addChild(tn);

        const dn = new Node('desc');
        const dut = dn.addComponent(UITransform);
        dut.setContentSize(500, 50);
        const dl = dn.addComponent(Label);
        dl.string = ''; dl.fontSize = 30; dl.lineHeight = 34; dl.color = C.ink2;
        dl.horizontalAlign = Label.HorizontalAlign.CENTER;
        dn.setPosition(0, 62);
        card.addChild(dn);

        const btn = new Node('btn');
        btn.addComponent(UITransform).setContentSize(420, 96);
        const bg = btn.addComponent(Graphics);
        bg.fillColor = C.orange;
        bg.roundRect(-210, -48, 420, 96, 22);
        bg.fill();
        btn.setPosition(0, -100);
        const bn = new Node('t');
        const but = bn.addComponent(UITransform);
        but.setContentSize(420, 96);
        const bl = bn.addComponent(Label);
        bl.string = '继续'; bl.fontSize = 38; bl.lineHeight = 96; bl.color = C.white;
        bl.horizontalAlign = Label.HorizontalAlign.CENTER;
        btn.addChild(bn);
        btn.on(NodeEventType.TOUCH_END, () => { AudioManager.play('click'); onPrimary(); });
        card.addChild(btn);

        return root;
    }

    private show(n: Node) { if (n) n.active = true; }
    private closePanels() {
        if (this.winPanel) this.winPanel.active = false;
        if (this.losePanel) this.losePanel.active = false;
    }
}
