/**
 * TrayView.ts —— 底部 7 格槽位
 * 只负责视觉：格子背景、物件堆叠位置、进出场动画。
 * 消除判定在 GameManager 里做，视图不参与规则，方便单测。
 */
import { _decorator, Component, Node, UITransform, Sprite, SpriteFrame, Vec3, tween, Graphics, Color, UIOpacity } from 'cc';
import { C, SLOT_COUNT } from './GameConfig';

const { ccclass } = _decorator;

@ccclass('TrayView')
export class TrayView extends Component {
    private count = SLOT_COUNT;
    private cellW = 60;
    private tokenSize = 56;
    private height = 120;
    private pad = 8;
    private gap = 6;
    private tokens: Node[] = [];

    init(width: number, height: number, count = SLOT_COUNT) {
        this.node.removeAllChildren();
        this.count = count;
        this.height = height;

        const ut = this.node.getComponent(UITransform) || this.node.addComponent(UITransform);
        ut.setContentSize(width, height);
        ut.setAnchorPoint(0.5, 0.5);

        this.pad = 8; this.gap = 6;
        this.cellW = (width - this.pad * 2 - this.gap * (count - 1)) / count;
        this.tokenSize = this.cellW - 4;

        // 底板
        const bg = new Node('tray_bg');
        bg.addComponent(UITransform).setContentSize(width, height);
        const g = bg.addComponent(Graphics);
        g.fillColor = C.tray;
        g.roundRect(-width / 2, -height / 2, width, height, Math.min(height / 2, 18));
        g.fill();
        this.node.addChild(bg);

        // 空格子
        for (let i = 0; i < count; i++) {
            const s = new Node('slot_' + i);
            s.addComponent(UITransform).setContentSize(this.cellW, height - 16);
            const gg = s.addComponent(Graphics);
            gg.fillColor = new Color(255, 255, 255, 150);
            const w = this.cellW, h = height - 16;
            gg.roundRect(-w / 2, -h / 2, w, h, 12);
            gg.fill();
            s.setPosition(this.slotPos(i));
            this.node.addChild(s);
            this.tokens.push(null);
        }
    }

    /** 第 i 格的中心（本地坐标） */
    slotPos(i: number): Vec3 {
        const total = this.cellW * this.count + this.gap * (this.count - 1);
        const x = -total / 2 + i * (this.cellW + this.gap) + this.cellW / 2;
        return new Vec3(x, 0, 0);
    }

    /** 第 i 格的世界坐标（给飞入动画当目标） */
    slotWorldPos(i: number): Vec3 {
        const ut = this.node.getComponent(UITransform);
        return ut.convertToWorldSpaceAR(this.slotPos(i));
    }

    /** 在指定格生成一枚物件（带弹出动画） */
    addToken(index: number, sf: SpriteFrame): Node {
        const n = new Node('token');
        const ut = n.addComponent(UITransform);
        ut.setAnchorPoint(0.5, 0.5);
        ut.setContentSize(this.tokenSize, this.tokenSize);
        const sp = n.addComponent(Sprite);
        sp.sizeMode = Sprite.SizeMode.CUSTOM;
        sp.spriteFrame = sf;
        n.setPosition(this.slotPos(index));
        n.setScale(0.4, 0.4, 1);
        this.node.addChild(n);
        this.tokens[index] = n;
        tween(n).to(0.18, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
        return n;
    }

    /** 三消：缩掉指定格的物件 */
    clearCells(indices: number[], done?: () => void) {
        let left = indices.length;
        if (left === 0) { done && done(); return; }
        for (const i of indices) {
            const n = this.tokens[i];
            if (!n) { left--; if (left === 0) done && done(); continue; }
            this.tokens[i] = null;
            const op = n.addComponent(UIOpacity);
            tween(n).to(0.16, { scale: new Vec3(0.2, 0.2, 1) }).start();
            tween(op).to(0.16, { opacity: 0 }).call(() => {
                n.destroy();
                left--;
                if (left === 0) done && done();
            }).start();
        }
    }

    /** 按最新槽位内容整体重排（含新插入后的位移） */
    reflow(list: { index: number; sf: SpriteFrame }[]) {
        // 先清空全部 token，再按新顺序重建（实现简单，效果也够用；真机 7 个物件无压力）
        for (const t of this.tokens) if (t && t.isValid) t.destroy();
        this.tokens = new Array(this.count).fill(null);
        for (const item of list) {
            this.addToken(item.index, item.sf);
        }
    }

    clearAll() {
        for (const t of this.tokens) if (t && t.isValid) t.destroy();
        this.tokens = new Array(this.count).fill(null);
    }

    tokenCount(): number { return this.tokens.filter(t => !!t).length; }
}
