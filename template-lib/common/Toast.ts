/**
 * Toast.ts —— 飘字/提示最小实现（模板库 · 通用）
 *
 * 用法：Toast.show(this.node, '凑不成了…', 1.4)
 * 不依赖预制体，脚本建节点，用完自动销毁。
 */
import { _decorator, Component, Label, Node, UITransform, Color } from 'cc';
const { ccclass } = _decorator;

@ccclass('Toast')
export class Toast extends Component {
    static show(parent: Node, text: string, lifeSec = 1.4, color = new Color(40, 40, 40, 255)): Node {
        const n = new Node('Toast');
        parent.addChild(n);
        const ut = n.addComponent(UITransform);
        ut.setContentSize(520, 70);
        const l = n.addComponent(Label);
        l.string = text;
        l.fontSize = 28;
        l.lineHeight = 34;
        l.color = color;
        n.setPosition(0, -40, 0);

        const holder = n.addComponent(Toast);
        holder.life = lifeSec;
        return n;
    }

    private life = 1.4;
    private t = 0;

    update(dt: number) {
        this.t += dt;
        if (this.t >= this.life) this.node.destroy();
    }
}
