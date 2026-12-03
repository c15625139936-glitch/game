/**
 * PileView.ts —— 堆区：负责"一堆物件"的创建、点击命中、飞入动画
 *
 * 坐标约定（和关卡生成器完全一致，改一处要同步改另一处）：
 *   关卡里 x,y ∈ [0,1]，y 自上而下；z 越大越靠上。
 *   节点本地坐标：localX = (x - 0.5) * side，localY = (0.5 - y) * side
 */
import { _decorator, Component, Node, UITransform, Sprite, SpriteFrame, Vec2, Vec3, tween, UIOpacity } from 'cc';
import { LevelData } from './GameConfig';

const { ccclass } = _decorator;

interface PileItem {
    id: number;
    t: number;
    x: number;
    y: number;
    z: number;
    s: number;
    r: number;
    node: Node;
    removed: boolean;
}

@ccclass('PileView')
export class PileView extends Component {
    private items: PileItem[] = [];
    private baseSize = 0.2;
    private side = 600;

    /** 创建整堆物件 */
    init(level: LevelData, side: number, frames: Map<string, SpriteFrame>, types: string[]) {
        this.node.children.forEach(c => c.destroy());
        this.node.removeAllChildren();
        this.items = [];
        this.baseSize = level.baseSize;
        this.side = side;

        const ut = this.node.getComponent(UITransform) || this.node.addComponent(UITransform);
        ut.setContentSize(side, side);
        ut.setAnchorPoint(0.5, 0.5);

        // 按 z 升序添加 => 兄弟顺序天然等于遮挡顺序
        const sorted = level.items.map((it, i) => ({ it, i })).sort((a, b) => a.it.z - b.it.z);
        for (const { it, i } of sorted) {
            const name = types[it.t];
            const sf = frames.get(name);
            const n = this.createItemNode(i, it.t, sf, it.s, it.r);
            this.node.addChild(n);
            this.items.push({ id: i, t: it.t, x: it.x, y: it.y, z: it.z, s: it.s, r: it.r, node: n, removed: false });
        }
        this.layout();
    }

    private createItemNode(id: number, type: number, sf: SpriteFrame, s: number, r: number): Node {
        const n = new Node('item_' + id);
        const ut = n.addComponent(UITransform);
        ut.setAnchorPoint(0.5, 0.5);
        const sp = n.addComponent(Sprite);
        sp.sizeMode = Sprite.SizeMode.CUSTOM;
        sp.spriteFrame = sf;
        const size = this.itemSize(s);
        ut.setContentSize(size, size);
        n.angle = r;
        n.name = 'item_' + id;
        return n;
    }

    private itemSize(s: number) { return this.baseSize * s * this.side; }

    /** 按归一化坐标摆放所有物件（换分辨率/洗牌后调用） */
    layout() {
        for (const it of this.items) {
            if (it.removed) continue;
            const size = this.itemSize(it.s);
            it.node.getComponent(UITransform).setContentSize(size, size);
            it.node.setPosition(this.toLocal(it.x, it.y));
        }
    }

    private toLocal(x: number, y: number): Vec3 {
        return new Vec3((x - 0.5) * this.side, (0.5 - y) * this.side, 0);
    }

    /** 触摸点 -> 命中的物件 id（取该点上最靠上的那个） */
    pickAt(uiPos: Vec2): number {
        const ut = this.node.getComponent(UITransform);
        const local = ut.convertToNodeSpaceAR(new Vec3(uiPos.x, uiPos.y, 0));
        const nx = local.x / this.side + 0.5;
        const ny = 0.5 - local.y / this.side;

        let best: PileItem = null;
        for (const it of this.items) {
            if (it.removed) continue;
            const half = this.baseSize * it.s * 0.36;   // 0.72 收缩矩形，和生成器同一口径
            if (Math.abs(nx - it.x) <= half && Math.abs(ny - it.y) <= half) {
                if (!best || it.z > best.z) best = it;
            }
        }
        return best ? best.id : -1;
    }

    /** 该物件中心是否被更上层压住（用于提示 / 教学高亮） */
    isOccluded(id: number): boolean {
        const a = this.byId(id);
        if (!a) return false;
        for (const b of this.items) {
            if (b.removed || b.z <= a.z) continue;
            const half = this.baseSize * b.s * 0.36;
            if (Math.abs(a.x - b.x) <= half && Math.abs(a.y - b.y) <= half) return true;
        }
        return false;
    }

    byId(id: number): PileItem {
        return this.items.find(i => i.id === id) || null;
    }

    /** 拿走并飞向目标世界坐标 */
    take(id: number, worldTarget: Vec3, done?: () => void) {
        const it = this.byId(id);
        if (!it || it.removed) return;
        it.removed = true;
        const n = it.node;
        n.setSiblingIndex(9999);
        const ut = this.node.getComponent(UITransform);
        const local = ut.convertToNodeSpaceAR(worldTarget, new Vec3());
        tween(n)
            .to(0.24, { position: local, scale: new Vec3(0.72, 0.72, 1) }, { easing: 'quadIn' })
            .call(() => {
                // 不销毁：撤销道具要把它复活，节点留着最省事
                n.active = false;
                done && done();
            })
            .start();
    }

    /** 移出道具：把物件放回堆顶（放大并置顶） */
    putBack(id: number, x: number, y: number, z: number) {
        const it = this.byId(id);
        if (!it) return;
        it.removed = false;
        it.x = x; it.y = y; it.z = z;
        const n = it.node;
        n.active = true;
        n.setSiblingIndex(9999);
        n.setScale(1, 1, 1);
        n.setPosition(this.toLocal(x, y));
    }

    /** 统计堆内（未拿走）每种类型的数量 —— 判断场上还能不能凑出三个 */
    countsByType(): { [t: number]: number } {
        const c: { [t: number]: number } = {};
        for (const it of this.items) {
            if (it.removed) continue;
            c[it.t] = (c[it.t] || 0) + 1;
        }
        return c;
    }

    /** 撤销：把已经拿走的物件放回原位 */
    restore(id: number) {
        const it = this.byId(id);
        if (!it) return;
        it.removed = false;
        it.node.active = true;
        it.node.setScale(1, 1, 1);
        it.node.setPosition(this.toLocal(it.x, it.y));
        it.node.getComponent(UITransform).setContentSize(this.itemSize(it.s), this.itemSize(it.s));
    }

    /** 当前最大 z，移出道具要放到最上面 */
    maxZ(): number {
        let m = 0;
        for (const it of this.items) if (it.z > m) m = it.z;
        return m;
    }

    /** 洗牌：只打散位置，保留遮挡关系 */
    shufflePositions() {
        for (const it of this.items) {
            if (it.removed) continue;
            it.x = Math.min(0.97, Math.max(0.03, 0.5 + (it.x - 0.5) + (Math.random() - 0.5) * 0.3));
            it.y = Math.min(0.97, Math.max(0.03, 0.5 + (it.y - 0.5) + (Math.random() - 0.5) * 0.3));
        }
        this.layout();
    }

    /** 提示：优先给"关卡自带解里的下一步"，退而求其次给同种类可达的 */
    hint(trayTypes: number[]): number {
        let best = -1, bestScore = -1;
        for (const it of this.items) {
            if (it.removed || this.isOccluded(it.id)) continue;
            let score = 0;
            if (trayTypes.indexOf(it.t) >= 0) score += 100;
            const same = this.items.filter(o => !o.removed && o.t === it.t).length;
            score += same * 8;
            score += it.z / 1000;
            if (score > bestScore) { bestScore = score; best = it.id; }
        }
        return best;
    }

    remaining(): number {
        let n = 0;
        for (const it of this.items) if (!it.removed) n++;
        return n;
    }

    typeOf(id: number): number {
        const it = this.byId(id);
        return it ? it.t : -1;
    }
}
