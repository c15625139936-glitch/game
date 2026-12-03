#!/usr/bin/env bash
# 发布前一条命令跑完全链路：生成关卡 → 打包 HTML → 两套自检 → 性能回归
set -e
cd "$(dirname "$0")/.."
python3 tools/gen_level.py
python3 tools/build_html.py
node tools/check_config.js
node tools/test_core.js
if [ "${WITH_PERF:-0}" = "1" ]; then
  python3 tools/perf_20.py 20
fi
echo "=== 全绿，可以发布 ==="
