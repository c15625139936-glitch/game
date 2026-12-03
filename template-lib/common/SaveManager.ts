/**
 * SaveManager.ts —— 安全存档（模板库 · 通用）
 *
 * 设计要点：
 *  1) localStorage 在部分 H5 预览/隐私模式下会抛异常 → 探测一次，失败退回内存；
 *  2) 读档一律给默认值，坏数据不崩；
 *  3) 写档 200ms 合并一次，避免频繁 IO。
 */
interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void; }

const memory: Record<string, string> = {};

function probe(): Store {
    try {
        const s: any = (globalThis as any).localStorage;
        const k = '__probe__';
        s.setItem(k, '1');
        s.removeItem(k);
        return s as Store;
    } catch (e) {
        return {
            getItem: (k: string) => (k in memory ? memory[k] : null),
            setItem: (k: string, v: string) => { memory[k] = v; },
        };
    }
}

const store = probe();
const PASSPORT = 'grabbag.save.v1';

export interface SaveData {
    maxLevel: number;
    best: number;
    plays: number;
    settings: { sound: boolean; vibrate: boolean };
}

const DEFAULT: SaveData = { maxLevel: 1, best: 0, plays: 0, settings: { sound: true, vibrate: true } };

let data: SaveData = load();
let pending = false;

export function load(): SaveData {
    try {
        const raw = store.getItem(PASSPORT);
        if (!raw) return { ...DEFAULT, settings: { ...DEFAULT.settings } };
        const p = JSON.parse(raw) as Partial<SaveData>;
        return {
            maxLevel: Math.max(1, Number(p.maxLevel) || 1),
            best: Number(p.best) || 0,
            plays: Number(p.plays) || 0,
            settings: { ...DEFAULT.settings, ...(p.settings || {}) },
        };
    } catch (e) {
        return { ...DEFAULT, settings: { ...DEFAULT.settings } };
    }
}

export function save(): void {
    if (pending) return;
    pending = true;
    setTimeout(() => {
        pending = false;
        try { store.setItem(PASSPORT, JSON.stringify(data)); } catch (e) { /* 忽略：容量满等 */ }
    }, 200);
}

export function get(): SaveData { return data; }

export function recordWin(level: number, score: number): void {
    if (level >= data.maxLevel) data.maxLevel = level + 1;
    if (score > data.best) data.best = score;
    save();
}

export function recordPlay(): void { data.plays++; save(); }

export function reset(): SaveData {
    data = { ...DEFAULT, settings: { ...DEFAULT.settings } };
    save();
    return data;
}
