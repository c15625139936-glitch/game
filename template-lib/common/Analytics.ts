/**
 * Analytics.ts —— 埋点最小实现（模板库 · 通用）
 *
 * 不接第三方 SDK，先把"发什么"定下来：事件名 + 参数白名单。
 * 上线时把 flush() 换成平台上报（wx.reportAnalytics / tt.reportAnalytics），业务层不用改。
 */
type Params = Record<string, string | number>;

const queue: { ev: string; ts: number; p: Params }[] = [];
const localStat: Record<string, number> = {};
let sessionStart = Date.now();

/** 每个游戏最少这 4 个点 */
export const EV = {
    LAUNCH: 'app_launch',
    LEVEL_START: 'level_start',
    LEVEL_WIN: 'level_win',
    RETURN: 'day_return',
} as const;

export function track(ev: string, p: Params = {}): void {
    localStat[ev] = (localStat[ev] || 0) + 1;
    queue.push({ ev, ts: Date.now(), p });
    console.log('[ANALYTICS]', ev, p);
}

/** 离开页面时调用，把没发出去的数据落地，下次启动补发 */
export function flush(): void {
    if (!queue.length) return;
    try {
        const key = 'grabbag.analytics.buf';
        const old = Number(((globalThis as any).localStorage || {}).getItem?.(key) || 0);
        ((globalThis as any).localStorage || {}).setItem?.(key, String(old + queue.length));
    } catch (e) { /* 忽略 */ }
    queue.length = 0;
}

export function statOf(ev: string): number { return localStat[ev] || 0; }
export function sessionMs(): number { return Date.now() - sessionStart; }
export function resetSession(): void { sessionStart = Date.now(); }
