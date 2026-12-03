#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""直接用原图 alpha 裁切 + 缩放到 256，输出游戏用透明 PNG"""
import os
from PIL import Image, ImageFilter

SRC = ["goose", "egg", "carrot", "corn", "cabbage", "mushroom", "pot", "wood"]
HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.normpath(os.path.join(HERE, "..", "art"))
OUT = os.path.normpath(os.path.join(HERE, "..", "cocos", "assets", "resources", "textures", "items"))
os.makedirs(OUT, exist_ok=True)


def cut(path, size=256):
    im = Image.open(path)
    if im.mode != "RGBA":
        im = im.convert("RGBA")
    alpha = im.getchannel("A")
    # 去掉边缘 1px 杂色（原图 alpha 已经很干净）
    alpha = alpha.filter(ImageFilter.MedianFilter(3))
    im.putalpha(alpha)

    bbox = alpha.point(lambda v: 255 if v > 10 else 0).getbbox()
    if not bbox:
        raise RuntimeError("no subject: " + path)
    im = im.crop(bbox)

    side = max(im.size)
    pad = int(side * 0.05)
    canvas = Image.new("RGBA", (side + pad * 2, side + pad * 2), (0, 0, 0, 0))
    canvas.paste(im, ((canvas.width - im.width) // 2, (canvas.height - im.height) // 2), im)
    canvas = canvas.resize((size, size), Image.LANCZOS)
    return canvas


for name in SRC:
    src = os.path.join(ART, name + ".png")
    out = cut(src)
    dst = os.path.join(OUT, name + ".png")
    out.save(dst, optimize=True)
    a = out.getchannel("A")
    print(f"{name:<9} -> {os.path.getsize(dst)/1024:5.1f}KB  透明占比 "
          f"{sum(1 for p in a.getdata() if p < 10) / (256*256) * 100:.1f}%")
