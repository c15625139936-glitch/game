/**
 * AudioManager.ts —— 音频最小实现（模板库 · 通用）
 *
 * 挂在一个常驻节点上，clip 从 resources/audio 动态加载，缺失就静默跳过，
 * 绝不因为一个音效没加载导致游戏卡住。
 */
import { _decorator, Component, AudioSource, AudioClip, resources } from 'cc';
const { ccclass } = _decorator;

@ccclass('AudioManager')
export class AudioManager extends Component {
    private src: AudioSource = null!;
    private cache: Record<string, AudioClip> = {};
    private soundOn = true;
    private bgm: AudioSource = null!;

    onLoad() {
        this.src = this.node.getComponent(AudioSource) || this.node.addComponent(AudioSource);
        this.src.playOnAwake = false;
    }

    setSound(on: boolean) { this.soundOn = on; if (!on) this.stopBgm(); }

    /** 预加载：进入场景时把这一关要用的音效一次性拉下来 */
    preload(names: string[]): void {
        for (const n of names) {
            if (this.cache[n]) continue;
            resources.load('audio/' + n, AudioClip, (err, clip) => {
                if (!err && clip) this.cache[n] = clip;
            });
        }
    }

    /** 一次性音效，音量可随连击上调（0.7 ~ 1.2） */
    sfx(name: string, volume = 1): void {
        if (!this.soundOn) return;
        const clip = this.cache[name];
        if (clip) this.src.playOneShot(clip, volume);
    }

    playBgm(name: string, volume = 0.5): void {
        if (!this.soundOn) return;
        if (!this.bgm) {
            this.bgm = this.node.addComponent(AudioSource);
            this.bgm.loop = true;
            this.bgm.playOnAwake = false;
        }
        if (this.bgm.playing) return;
        resources.load('audio/' + name, AudioClip, (err, clip) => {
            if (!err && clip) { this.bgm.clip = clip; this.bgm.volume = volume; this.bgm.play(); }
        });
    }

    stopBgm(): void { if (this.bgm) this.bgm.stop(); }
}
