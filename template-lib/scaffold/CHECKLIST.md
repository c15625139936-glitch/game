# 新工程开箱清单（按顺序打勾）

目标：30 分钟内从"空 Creator 工程"到"能玩的第一屏"。

## 0. 建工程（5 分钟）
- [ ] Creator 3.8 新建 2D 空工程，命名 `pX-xxx`（小写、短横线）
- [ ] `git init`，`.gitignore` 写入：`library/ temp/ local/ build/ .DS_Store`
- [ ] 拷入 `template-lib/common/` 四个文件到 `assets/Scripts/common/`

## 1. 骨架（10 分钟）
- [ ] `Platform.ts`：`PP` 单例，封装 `wx.` / `tt.`（震动、分享、广告、上报）
- [ ] `GameConfig.ts`：关卡数据类型定义（`items/layers/types/hint/unsolvable`）
- [ ] `GameManager.ts`：五态状态机 `ready/playing/pause/win/lose`
- [ ] 场景只有三层节点：`Background / Gameplay / UI`，UI 用独立 Canvas

## 2. 数据与校验（10 分钟）
- [ ] `assets/resources/levels/levels.json`：先写 3 关
- [ ] `tools/check_config.js` 拷过来，改成本项目的字段规则
- [ ] 跑 `node tools/check_config.js` → PASS

## 3. 真机可跑（5 分钟）
- [ ] 出第一版：Creator 构建 wechatgame，开发者工具能打开
- [ ] 挂 `PerfHUD.ts`，真机看 FPS / HEAP
- [ ] 记一行到 `docs/构建记录.md`

## 4. 三条不许违反
- [ ] 存档不抛错（`SaveManager` 已内置）
- [ ] 关卡数据不改代码（只改 JSON）
- [ ] 平台 API 只出现在 `Platform.ts`

## 完成后该有的
- 一个能玩的项目（哪怕只有 1 关 3 个物件）
- 一张填了数字的构建记录
- 一份能随时跑绿的自检
