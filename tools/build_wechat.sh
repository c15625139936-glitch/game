#!/usr/bin/env bash
# 微信小游戏构建（命令行）。需要在你自己电脑上跑，云端环境没有 Cocos Creator。
# macOS 默认路径示例：
#   export COCOS_CREATOR="/Applications/Cocos/Creator/3.8.6/CocosCreator.app/Contents/MacOS/CocosCreator"
# Windows 默认路径示例：
#   set COCOS_CREATOR=C:\ProgramData\cocos\editors\Creator\3.8.6\CocosCreator.exe
#
# GUI 步骤（不想用命令行就走这个）：
#   1) Creator 打开工程 → 菜单「项目 → 构建发布」
#   2) 平台选「微信小游戏」，填 AppID（没有就用测试号）
#   3) 主包压缩类型选「合并依赖」，勾选 MD5 Cache
#   4) 输出目录 build/wechatgame → 点「构建」
#   5) 微信开发者工具导入 build/wechatgame，编译预览
#
# 用法：./tools/build_wechat.sh [工程目录]   默认 ./cocos-app
set -euo pipefail
PROJECT="${1:-./cocos-app}"
: "${COCOS_CREATOR:?先 export COCOS_CREATOR=你的 Creator 可执行文件路径}"
if [ ! -d "$PROJECT" ]; then
  echo "找不到工程目录 $PROJECT"
  echo "把本仓库 cocos/ 下的 assets、settings 拷进一个用 Creator 3.8 新建的空工程即可"
  exit 1
fi
"$COCOS_CREATOR" --project "$PROJECT" \
  --build "platform=wechatgame;debug=false;md5Cache=true;outputName=build-wechat;packages={\"wechatgame\":{\"appid\":\"touristappid\",\"orientation\":\"portrait\"}}"
echo "== 构建完成：$PROJECT/build/build-wechat"
echo "== 记录一行到 docs/构建记录.md：包体 du -sh，首屏用开发者工具「性能」面板冷启测"
du -sh "$PROJECT/build/build-wechat" 2>/dev/null || true
