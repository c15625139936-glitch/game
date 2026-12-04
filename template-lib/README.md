# 模板库（template-lib）

> 目标：新开一个项目，30 分钟内跑到"能玩的第一屏"，并且存档、音频、埋点、飘字都已经在位。

## 里面有什么

```
template-lib/
├── common/
│   ├── SaveManager.ts   安全存档（localStorage 失败退内存，坏数据不崩）
│   ├── AudioManager.ts  音频（缺音效静默跳过；BGM 只有一条，切换即停）
│   ├── Analytics.ts     埋点（4 个固定事件；flush 换平台上报不改业务）
│   └── Toast.ts         飘字（脚本建节点，用完自毁）
└── scaffold/
    └── CHECKLIST.md     开新工程清单（按顺序打勾）
```

## 四个最小实现的使用方式

四个文件**互相独立**，谁都不依赖谁，可以只拷一个。

| 文件 | 挂在哪 | 最少要改什么 |
|---|---|---|
| `SaveManager.ts` | 不用挂，纯模块 import | `PASSPORT` 改成你的存档 key |
| `AudioManager.ts` | 常驻节点（与 AudioSource 同节点） | `preload([...])` 填你的音效名 |
| `Analytics.ts` | 不用挂，纯模块 import | 上线时把 `flush()` 换成平台上报 |
| `Toast.ts` | 静态方法直接调 | 字体大小按你的设计稿调 |

最小可跑示例：

```ts
import { SaveManager as S, get, recordWin, recordPlay } from './common/SaveManager';
import { track, EV } from './common/Analytics';
import { Toast } from './common/Toast';

// 开局
recordPlay();
track(EV.LEVEL_START, { level: get().maxLevel });

// 过关
recordWin(3, 1240);
Toast.show(this.node, '通关！');
```

## 三条硬规则（抄模板时别抄丢）

1. **存档绝不抛错**：任何 `localStorage` 调用都要包 try/catch，否则手机预览直接白屏。
2. **音频缺失不阻塞**：`resources.load` 失败就静默，不弹错误、不卡流程。
3. **埋点先定事件名，再想上报**：事件名一旦定了就不要改，否则数据没法对比。

## 维护约定

- 每个文件都只加"被两个以上项目用过"的能力，不预埋没验证过的抽象。
- 加新文件前先问：这是"模板"，还是"这个游戏的东西"？后者留在项目里。
- 每次改完，重跑一次 `docs/30天执行手册.md` 里的类型检查命令。

> 权威版本已迁移到 `~/Projects/template-lib-repo`，本目录仅作历史留档，不要在这里改。
