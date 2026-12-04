// 仅用于 CI 语法/类型自检的最小 cc 声明（非官方类型）
declare module 'cc' {
  export const _decorator: { ccclass: any; property: any };
  export class Vec2 { x: number; y: number; constructor(x?: number, y?: number); }
  export class Vec3 { x: number; y: number; z: number; constructor(x?: number, y?: number, z?: number); }
  export class Color { constructor(r?: number, g?: number, b?: number, a?: number); }
  export class Node {
    name: string; active: boolean; angle: number; layer: number;
    parent: Node | null; position: Vec3; children: Node[];
    constructor(name?: string);
    addChild(n: Node): void;
    removeAllChildren(): void;
    getChildByName(n: string): Node;
    addComponent<T>(c: new (...a: any[]) => T): T;
    getComponent<T>(c: new (...a: any[]) => T): T;
    setPosition(x: number | Vec3, y?: number, z?: number): void;
    setScale(x: number, y: number, z?: number): void;
    setSiblingIndex(i: number): void;
    on(t: any, cb: Function, target?: any): void;
    destroy(): void;
    isValid: boolean;
  }
  export class UITransform {
    width: number; height: number; contentSize: { width: number; height: number };
    setContentSize(w: number, h: number): void;
    setAnchorPoint(x: number, y: number): void;
    convertToNodeSpaceAR(p: Vec3, out?: Vec3): Vec3;
    convertToWorldSpaceAR(p: Vec3, out?: Vec3): Vec3;
  }
  export class Sprite { sizeMode: number; spriteFrame: any; static SizeMode: { CUSTOM: number }; }
  export class SpriteFrame {}
  export class Label {
    string: string; fontSize: number; lineHeight: number; color: Color;
    horizontalAlign: number; verticalAlign: number;
    static HorizontalAlign: { LEFT: number; CENTER: number; RIGHT: number };
    static VerticalAlign: { TOP: number; CENTER: number; BOTTOM: number };
  }
  export class Graphics {
    fillColor: Color; strokeColor: Color; lineWidth: number;
    rect(x: number, y: number, w: number, h: number): void;
    roundRect(x: number, y: number, w: number, h: number, r: number): void;
    fill(): void; stroke(): void;
  }
  export class UIOpacity { opacity: number; }
  export class JsonAsset { json: any; }
  export class AudioClip {}
  export class AudioSource {
    clip: AudioClip | null; volume: number; loop: boolean; playOnAwake: boolean; playing: boolean;
    playOneShot(c: AudioClip, v?: number): void;
    play(): void; stop(): void; pause(): void;
  }
  export class Component {
    node: Node;
    scheduleOnce(cb: Function, delay?: number): void;
  }
  export const NodeEventType: { TOUCH_START: any; TOUCH_END: any; TOUCH_CANCEL: any };
  export const view: { getVisibleSize(): { width: number; height: number } };
  export const director: { getScene(): Node | null };
  export const sys: { localStorage: { getItem(k: string): string; setItem(k: string, v: string): void } };
  export const resources: { load(path: string, type: any, cb: (err: any, a: any) => void): void };
  export function tween(target: any): any;
}
