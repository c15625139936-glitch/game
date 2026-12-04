/**
 * Platform.ts —— 微信 / 抖音小游戏平台适配层
 *
 * 独立开发者最容易踩的坑：把 wx.xxx 写死满屏，换平台要全局替换。
 * 这里用一个 PP 单例收口，业务层只调 PP.share() / PP.rewardedAd()。
 */
import { sys, AudioClip, AudioSource, Node, resources } from 'cc';
import { AD_UNIT } from './GameConfig';

type AnyObj = any;

/** 拿到宿主全局对象：微信是 wx，抖音是 tt */
function host(): AnyObj {
    const g: AnyObj = globalThis as AnyObj;
    if (g.tt && typeof g.tt.createRewardedVideoAd === 'function') return g.tt;
    if (g.wx && typeof g.wx.createRewardedVideoAd === 'function') return g.wx;
    return null;
}

export class PP {
    /** 平台名，用于埋点 / 差异化 */
    static platform(): 'wechat' | 'douyin' | 'web' {
        const g: AnyObj = globalThis as AnyObj;
        if (g.tt && g.tt.getSystemInfoSync) return 'douyin';
        if (g.wx && g.wx.getSystemInfoSync) return 'wechat';
        return 'web';
    }

    static get isMiniGame() { return this.platform() !== 'web'; }

    /** 震动反馈：抓取物件时用一下，手感提升明显 */
    static vibrate() {
        const api = host();
        if (api && api.vibrateShort) api.vibrateShort({ type: 'light', fail() { } });
    }

    /** 本地存档：Cocos 的 sys.localStorage 在小游戏里自动映射到宿主存储 */
    static save(key: string, value: any) {
        try { sys.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { }
    }
    static load<T>(key: string, def: T): T {
        try {
            const s = sys.localStorage.getItem(key);
            return s ? JSON.parse(s) as T : def;
        } catch (e) { return def; }
    }

    /** 分享：抖音是分享视频，微信是转发卡片 */
    static share(title: string, imageUrl: string = '') {
        const api = host();
        if (!api) { console.log('[share]', title); return; }
        if (this.platform() === 'douyin' && api.shareAppMessage) {
            api.shareAppMessage({ title, imageUrl, success() { }, fail() { } });
            return;
        }
        if (api.shareAppMessage) api.shareAppMessage({ title, imageUrl });
    }

    /** 当前平台广告位；还是占位值就当没有，直接跳过，避免真机「无填充」报错 */
    private static adUnitId(): string {
        const id = this.platform() === 'douyin' ? AD_UNIT.douyin : AD_UNIT.wechat;
        if (!id || /x{6,}/i.test(id)) {
            console.warn('[ad] adUnitId 仍是占位值：' + id);
            return '';
        }
        return id;
    }

    private static _rewarded: AnyObj = null;

    /** 激励视频：回调 true 表示完整看完，可以发奖励 */
    static rewardedAd(onResult: (ok: boolean) => void) {
        const api = host();
        if (!api || !api.createRewardedVideoAd) { onResult(false); return; }

        const unitId = this.adUnitId();
        if (!unitId) { onResult(false); return; }
        if (!this._rewarded) {
            this._rewarded = api.createRewardedVideoAd({ adUnitId: unitId });
            this._rewarded.onClose((res: AnyObj) => {
                const ok = !!(res && res.isEnded);
                onResult(ok);
            });
            this._rewarded.onError((e: AnyObj) => {
                console.warn('[ad] error', e);
                onResult(false);
            });
        }
        this._rewarded.show().catch(() => {
            // 首次拉取失败时 load 后重试，官方推荐写法
            this._rewarded.load()
                .then(() => this._rewarded.show())
                .catch(() => onResult(false));
        });
    }

    private static _banner: AnyObj = null;
    /** 横幅（一般放主菜单，游戏中会被挡手感，谨慎开） */
    static banner(show: boolean) {
        const api = host();
        if (!api || !api.createBannerAd) return;
        if (!show) { if (this._banner) this._banner.hide(); return; }
        const unitId = this.adUnitId();
        if (!unitId) return;
        if (!this._banner) {
            const info = api.getSystemInfoSync();
            const w = Math.max(info.windowWidth * 0.7, 300);
            this._banner = api.createBannerAd({
                adUnitId: unitId,
                style: { left: (info.windowWidth - w) / 2, top: info.windowHeight - 100, width: w },
            });
        }
        this._banner.show().catch(() => { });
    }
}

/**
 * AudioManager —— 音效统一走这里。
 * 把 click / match / win 三段音频放到 resources/audio/ 下即可自动生效。
 */
export class AudioManager {
    private static _src: AudioSource = null;

    static init(root: Node) {
        if (this._src) return;
        const n = new Node('audio');
        root.addChild(n);
        this._src = n.addComponent(AudioSource);
    }

    static play(name: string, volume = 1) {
        if (!this._src) return;
        resources.load('audio/' + name, AudioClip, (err, clip) => {
            if (err) return;          // 没放音频文件就静默跳过
            this._src.playOneShot(clip, volume);
        });
    }
}
