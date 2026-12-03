#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 levels.json + 图标 URL 注入模板，产出单文件可玩原型"""
import json, os, base64

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, ".."))
TPL  = os.path.join(HERE, "prototype.tpl.html")
LV   = os.path.join(ROOT, "cocos", "assets", "resources", "levels", "levels.json")
OUT  = os.path.join(ROOT, "抓大鹅-可玩原型.html")

levels = json.load(open(LV, encoding="utf-8"))
# 图标直接内嵌 base64：不依赖网络/域名白名单，手机端预览也能显示
ICON_DIR = os.path.join(ROOT, "cocos", "assets", "resources", "textures", "items")
icons = {}
for k in ("goose","egg","carrot","corn","cabbage","mushroom","pot","wood"):
    with open(os.path.join(ICON_DIR, k + ".png"), "rb") as f:
        icons[k] = "data:image/png;base64," + base64.b64encode(f.read()).decode()
tpl    = open(TPL, encoding="utf-8").read()

assert "/*__ICONS__*/" in tpl and "/*__LEVELS__*/" in tpl
tpl = tpl.replace("/*__ICONS__*/", json.dumps(icons, ensure_ascii=False))
tpl = tpl.replace("/*__LEVELS__*/", json.dumps(levels, ensure_ascii=False, separators=(",", ":")))

open(OUT, "w", encoding="utf-8").write(tpl)
print(f"OK -> {OUT}  ({os.path.getsize(OUT)/1024:.1f} KB)")
