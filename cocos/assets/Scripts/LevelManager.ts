/**
 * LevelManager.ts —— 关卡数据加载 + 进度存档
 *
 * 关卡不在代码里硬写，而是由 tools/gen_level.py 离线生成 levels.json，
 * 好处：改难度/加关卡不用重编译，策划（或你自己）跑个脚本就行。
 */
import { resources, JsonAsset, SpriteFrame } from 'cc';
import { LevelsFile, LevelData } from './GameConfig';
import { PP } from './Platform';

const PROGRESS_KEY = 'zde_progress_v1';

export class LevelManager {
    private static _file: LevelsFile = null;
    private static _frames: Map<string, SpriteFrame> = new Map();

    /** 读 levels.json */
    static load(): Promise<LevelsFile> {
        if (this._file) return Promise.resolve(this._file);
        return new Promise((resolve, reject) => {
            resources.load('levels/levels', JsonAsset, (err, asset) => {
                if (err || !asset) { reject(err); return; }
                this._file = asset.json as LevelsFile;
                resolve(this._file);
            });
        });
    }

    /** 预加载全部道具贴图，避免第一次点击时才加载导致卡顿 */
    static preloadFrames(): Promise<Map<string, SpriteFrame>> {
        if (!this._file) return Promise.reject('load levels first');
        const types = this._file.types;
        const jobs = types.map(name => new Promise<void>((res) => {
            resources.load('textures/items/' + name + '/spriteFrame', SpriteFrame, (err, sf) => {
                if (!err && sf) this._frames.set(name, sf); else console.warn('[LV] 贴图失败', name, err);
                res();
            });
        }));
        return Promise.all(jobs).then(() => this._frames);
    }

    static frameOf(typeIndex: number): SpriteFrame {
        const name = this._file.types[typeIndex];
        return this._frames.get(name) || null;
    }

    static levelCount(): number { return this._file ? this._file.levels.length : 0; }

    /** 种类名列表（顺序即 t 下标） */
    static types(): string[] { return this._file ? this._file.types : []; }

    /** 预加载后的贴图表 */
    static frames(): Map<string, SpriteFrame> { return this._frames; }

    static getLevel(id: number): LevelData {
        const list = this._file.levels;
        return list.find(l => l.id === id) || list[0];
    }

    /** 已解锁到的最大关卡（1 基） */
    static unlocked(): number {
        const v = PP.load<number>(PROGRESS_KEY, 1);
        return Math.min(Math.max(1, v), this.levelCount());
    }

    static unlock(id: number) {
        if (id > this.unlocked()) PP.save(PROGRESS_KEY, Math.min(id, this.levelCount()));
    }
}
