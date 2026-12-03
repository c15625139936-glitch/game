#!/usr/bin/env bash
# 抖音小游戏构建（命令行）。同样需要本地 Cocos Creator。
#
# GUI 步骤：
#   1) 菜单「项目 → 构建发布」→ 平台选「字节跳动小游戏」
#   2) 填 AppID（抖音开发者工具里申请）
#   3) 输出目录 build/bytedance-mini-game → 构建
#   4) 抖音开发者工具导入，真机预览（首屏比微信更敏感，务必测冷启）
#
# 用法：./tools/build_douyin.sh [工程目录]
set -euo pipefail
PROJECT="${1:-./cocos-app}"
: "${COCOS_CREATOR:?先 export COCOS_CREATOR=你的 Creator 可执行文件路径}"
if [ ! -d "$PROJECT" ]; then echo "找不到工程目录 $PROJECT"; exit 1; fi
"$COCOS_CREATOR" --project "$PROJECT" \
  --build "platform=bytedance-mini-game;debug=false;md5Cache=true;outputName=build-douyin;packages={\"bytedance-mini-game\":{\"appid\":\"tt00000000\",\"orientation\":\"portrait\"}}"
echo "== 构建完成：$PROJECT/build/build-douyin"
du -sh "$PROJECT/build/build-douyin" 2>/dev/null || true
