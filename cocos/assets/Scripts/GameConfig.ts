/**
 * GameConfig.ts —— 全局配置与关卡数据结构
 * 所有可调参数集中在这里，改数值不用动逻辑代码。
 */
import { Color } from 'cc';

/** 槽位数量（抓大鹅手感是 7 格，第 8 个进不去就失败） */
export const SLOT_COUNT = 7;

/** 难度曲线：第 n 关的解密后参数由 levels.json 自带，这里只是兜底 */
export const DESIGN = { width: 720, height: 1280 };

/** 配色（尽量和 UI 美术统一） */
export const C = {
    bg:        new Color(255, 247, 234, 255),
    table:     new Color(253, 243, 226, 255),
    tableEdge: new Color(233, 211, 180, 255),
    tray:      new Color(239, 207, 164, 255),
    slotEmpty: new Color(255, 255, 255, 140),
    ink:       new Color(74, 52, 39, 255),
    ink2:      new Color(138, 106, 82, 255),
    orange:    new Color(255, 122, 69, 255),
    white:     new Color(255, 255, 255, 255),
};

/** 道具初始次数（想卖道具就接这里） */
export const BOOSTER = { undo: 1, moveOut: 1, shuffle: 1 };

/** 广告位 ID：上线前换成你自己后台申请的 */
export const AD_UNIT = {
    wechat: 'adunit-xxxxxxxxxxxxxxxx',
    douyin: 'xxxxxxxxxxxxxxxx',
};

/** 关卡里的一个物件（坐标是 0~1 归一化，y 自上而下） */
export interface LevelItem {
    x: number;
    y: number;
    z: number;      // 绘制/遮挡序，越大越靠上
    s: number;      // 尺寸缩放
    r: number;      // 旋转角度
    t: number;      // 种类下标
}

export interface LevelData {
    id: number;
    groups: number;
    slot: number;
    typeCount: number;
    baseSize: number;   // 物件基准尺寸（相对堆区边长）
    items: LevelItem[];
    solution: number[]; // 构造式生成时记录的一条合法解，可用于提示/自测
    hint?: string;      // 关卡提示文案（缺省用通用提示）
    unsolvable?: boolean; // 死关标记：堆清空后槽位必然还剩物件，永远无法过关
}

export interface LevelsFile {
    version: number;
    slot: number;
    types: string[];
    levels: LevelData[];
}
