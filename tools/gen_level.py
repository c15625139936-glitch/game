#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
抓大鹅 · 关卡生成器（两关版：教学关 + 死关）
================================================
第 1 关：3 只大鹅，一层，无遮挡 —— 点三下就过关（教学）。
第 2 关：74 个物件、11 层、8 种，重叠加深 —— 极难，且**数学上无法通关**。

第 2 关为什么"必不可能过关"
--------------------------------
三消消掉的永远是"某一种的 3 个"，所以一局结束时残留在槽位的物件数
≡ 各类型数量 mod 3 之和。本关各类数量 10/10/9/9/9/9/9/9：
    10%3=1, 10%3=1, 其余 9%3=0  ->  残留 = 2
无论怎么点、顺序多完美，最后一定剩 2 个凑不成三个；而过关要求
"堆空 且 槽位空"，所以这一关不存在任何通关路线。

第 2 关为什么"非常难"
--------------------------------
类型按位置铺（不跟随任何"解法顺序"），重复物件埋在深处；可点击物件只有 20 个左右。
槽位里同时压满 7 个不同种类就爆，实测两种正常打法都在中途爆槽。

生成流程
1. 布局：分 layer 撒点，越上层面积越小；层数多、物件大 => 重叠加深
2. 第 1 关：固定三点，直接给解
3. 第 2 关：按配比铺类型（9/9/9/9/9/9/10/10），不生成解（这关本来就无解）
4. 校验：第 1 关回放解；第 2 关做模 3 证明 + 贪心策略实测

输出：levels.json（Cocos 运行时 / 网页原型共用）
"""
import json, math, random, os
from collections import Counter

TYPES = ["goose", "egg", "carrot", "corn", "cabbage", "mushroom", "pot", "wood"]
SLOT = 7

# id, 物件数, 层数, 种类数, 堆半径, 抖动, 尺寸系数, 层收缩, 同层间距, 提示文案, 是否死关
LEVELS = [
    (1, 3, 1, 1, 0.26, 0.02, 0.42, 0.55, 0.42, "点掉 3 只大鹅就过关", False),
    (2, 400, 14, 8, 0.36, 0.02, 1.00, 0.10, 0.22, "东西太多，别贪，先凑三", True),
    (3, 12, 2, 3, 0.34, 0.02, 0.60, 0.55, 0.30, "三种东西各凑三个", False),
]


def disk_point(rng, radius):
    r = radius * math.sqrt(rng.random())
    a = rng.random() * math.tau
    return 0.5 + r * math.cos(a), 0.5 + r * math.sin(a)


def gen_layout(rng, total, layers, disc, jitter, base_mul, layersh, spacing):
    """撒点布局，返回 (items, base_size)"""
    weights = [1.0 / (1.0 + 0.45 * l) for l in range(layers)]
    s = sum(weights)
    counts = [max(2, int(round(total * w / s))) for w in weights]
    while sum(counts) < total:
        counts[0] += 1
    while sum(counts) > total:
        for i in range(layers - 1, -1, -1):
            if counts[i] > 2 and sum(counts) > total:
                counts[i] -= 1
                break

    items = []
    base_size = 0.10 + base_mul / math.sqrt(total)      # 物件基准尺寸（相对堆区边长）
    for l in range(layers):
        r_l = disc * (1.0 - layersh * (l / max(1, layers - 1)))   # 越上层面积越小
        placed, guard = [], 0
        while len(placed) < counts[l]:
            guard += 1
            x, y = disk_point(rng, r_l + jitter * rng.random())
            if any((x - p[0]) ** 2 + (y - p[1]) ** 2 < (base_size * spacing) ** 2 for p in placed):
                if guard < counts[l] * 80:
                    continue
            placed.append((x, y))
            sc = (1.0 - 0.03 * l) * (0.90 + 0.20 * rng.random())
            items.append({
                "x": round(min(0.97, max(0.03, x)), 4),
                "y": round(min(0.97, max(0.03, y)), 4),
                "z": l * 1000 + len(placed),          # 全局绘制/遮挡序
                "s": round(sc, 3),
                "r": round(rng.uniform(-16, 16), 1),
                "t": -1,
            })
    return items, base_size


TUTORIAL_POS = [(0.26, 0.30), (0.72, 0.28), (0.48, 0.72)]


def tutorial_layout():
    """第 1 关：三个大鹅分开摆，互不遮挡，点哪个都行"""
    items = [{"x": x, "y": y, "z": i, "s": 1.0, "r": round(-6 + 6 * i, 1), "t": 0}
             for i, (x, y) in enumerate(TUTORIAL_POS)]
    return items, 0.30


def covers(ax, ay, bx, by, bs, shrink=0.72):
    """b 是否遮住 a 的中心（按 b 的收缩矩形判定）"""
    half = bs * shrink * 0.5
    return abs(ax - bx) <= half and abs(ay - by) <= half


def clickable_set(items, remaining, base_size):
    out = []
    for i in remaining:
        a = items[i]
        for j in remaining:
            if j != i and items[j]["z"] > a["z"] and covers(
                    a["x"], a["y"], items[j]["x"], items[j]["y"], base_size * items[j]["s"]):
                break
        else:
            out.append(i)
    return out


def build_solution(rng, items, base_size):
    """模拟一条合法清空顺序；优先取靠上的物件，更像真人操作"""
    remaining = list(range(len(items)))
    sol = []
    while remaining:
        cs = clickable_set(items, remaining, base_size)
        if rng.random() < 0.7:
            cs.sort(key=lambda i: -items[i]["z"])
            pick = cs[rng.choice([0, 0, 1, 2]) if len(cs) > 2 else 0]
        else:
            pick = rng.choice(cs)
        sol.append(pick)
        remaining.remove(pick)
    return sol


def assign_by_solution(rng, items, sol, type_count, unit=9):
    """
    按解铺类型：每 unit 个一组，组内只出现 3 种、每种 3 个（乱序）。
    组内槽位最多 3 种各 2 个 = 6 格，绝不溢出；但会长期顶在 6/7。
    """
    assert len(sol) % 3 == 0
    w = 0
    for start in range(0, len(sol), unit):
        window = sol[start:start + unit]
        if len(window) == unit:
            kinds = [(w + k) % type_count for k in range(3)]
            slots = [kinds[0]] * 3 + [kinds[1]] * 3 + [kinds[2]] * 3
        else:                                  # 尾巴：按 3 个一组补
            assert len(window) % 3 == 0
            kinds = [(w + len(window) // 3) % type_count]
            slots = [kinds[0]] * len(window)
        rng.shuffle(slots)
        for idx, kind in zip(window, slots):
            items[idx]["t"] = kind
        w += 1


def assign_balanced(rng, items, type_count, extra=(0, 1)):
    """
    铺类型：每种 q 个（q 必须能被 3 整除），再补 2 个不同的种类。
    总数 = q*type_count + 2 => 一定是 3n+2，残留恒为 2，无解。
    """
    n = len(items)
    assert n % 3 == 2, "死关的物件数必须是 3n+2"
    q = (n - 2) // type_count
    assert q % 3 == 0, f"每种 {q} 个，不是 3 的倍数则残留会变"
    slots = [t for t in range(type_count) for _ in range(q)] + [extra[0], extra[1]]
    assert len(slots) == n
    rng.shuffle(slots)
    for it, t in zip(items, slots):
        it["t"] = t
    return Counter(it["t"] for it in items)


def assign_wall(rng, items, type_count, per_type=2):
    """
    铺类型：做出"后段根本凑不出三个"的关卡，而不是精确算余数。
    - 主体 count-? 个：每种都是 3 的倍数，正常会一路三消掉
    - 最底层 wall = per_type × type_count 个：每种只放 per_type 个（<=2）
      => 挖到它们时，任何一种都不可能有第三个，三消彻底停摆
    - wall 个 > 槽位数（16 > 7），连"全塞槽里慢慢等"也做不到
    所以这 16 个物件永远清不掉，堆永远不可能空 —— 通关不存在，
    卡死点在"后段挖到这批孤儿件"的那一刻，而不是最后剩 2 个。
    """
    n = len(items)
    wall = per_type * type_count
    body = n - wall
    assert body % type_count == 0
    per = body // type_count
    assert per % 3 == 0, "主体部分每种必须是 3 的倍数"

    pool = [t for t in range(type_count) for _ in range(per)]
    order = sorted(range(n), key=lambda i: items[i]["z"])        # 从最底层往上
    filled = set()
    wall_types = list(range(type_count)) * per_type
    rng.shuffle(wall_types)
    for idx, t in zip(order[:wall], wall_types):                # 最底层放孤儿件
        items[idx]["t"] = t
        filled.add(idx)
    rng.shuffle(pool)
    for i in range(n):
        if i not in filled:
            items[i]["t"] = pool.pop()
    return Counter(it["t"] for it in items)


def prove_no_triple(items, per_type=2, type_count=8):
    """
    无解证明（不依赖模 3）：最底层那批孤儿件任何一种都 <3 个，
    它们永远凑不成三；而它们比槽位还多，也塞不下。
    """
    wall = per_type * type_count
    order = sorted(range(len(items)), key=lambda i: items[i]["z"])
    cnt = Counter(items[i]["t"] for i in order[:wall])
    assert len(cnt) == type_count, "底层物件没覆盖到全部种类"
    assert max(cnt.values()) < 3, "底层出现了 3 个同类，这里还能三消"
    assert wall > SLOT, "孤儿件少于槽位，玩家可以全塞进槽里"
    return wall, cnt


def verify(items, sol, base_size, expect_leftover=0):
    """按 solution 走一遍：每步可点、槽位不溢出、最后残余符合预期"""
    remaining = set(range(len(items)))
    tray = []
    for step, idx in enumerate(sol):
        cs = clickable_set(items, remaining, base_size)
        assert idx in cs, f"第{step}步点击了被遮挡的物件 {idx}"
        remaining.remove(idx)
        tray.append(items[idx]["t"])
        for k in set(tray):
            while tray.count(k) >= 3:
                for _ in range(3):
                    tray.remove(k)
        assert len(tray) <= SLOT, f"第{step}步槽位溢出: {len(tray)}"
    assert not remaining, "还有物件没清空"
    assert len(tray) == expect_leftover, f"槽位残留 {len(tray)}，预期 {expect_leftover}"


def prove_unsolvable(items):
    """无解证明：残留数 ≡ 各类型计数 mod 3 之和，且不为 0"""
    cnt = Counter(it["t"] for it in items)
    leftover = sum(c % 3 for c in cnt.values())
    assert leftover > 0, "残留为 0，这关是可解的"
    assert leftover <= SLOT, "残留大于槽位容量，正常操作走不到这一步"
    return leftover, cnt


def greedy_run(items, base_size, mode="fill2"):
    """模拟一个正常玩家的贪心打法，返回 (清掉个数, 结局)"""
    remaining = set(range(len(items)))
    tray = {}
    picked = 0
    while True:
        cs = clickable_set(items, remaining, base_size)
        if not cs:
            return picked, "empty", sum(tray.values())
        cand = [(tray.get(items[i]["t"], 0), items[i]["z"], i) for i in cs]
        if mode == "fill2":
            pick_pool = ([c for c in cand if c[0] == 2]
                         or [c for c in cand if c[0] == 1] or cand)
        else:
            pick_pool = cand
        best = max(pick_pool)[2]
        remaining.remove(best)
        picked += 1
        t = items[best]["t"]
        tray[t] = tray.get(t, 0) + 1
        if tray[t] == 3:
            del tray[t]
        if sum(tray.values()) > SLOT:
            return picked - 1, "overflow", sum(tray.values())


def main():
    out_dir = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                            "..", "cocos", "assets", "resources", "levels"))
    os.makedirs(out_dir, exist_ok=True)

    levels = []
    for lid, total, layers, type_count, disc, jitter, bmul, lsh, spacing, hint, dead in LEVELS:
        rng = random.Random(1000 + lid * 7919)          # 固定种子：可复现
        if lid == 1:
            items, base_size = tutorial_layout()
            solution = list(range(len(items)))
            verify(items, solution, base_size, expect_leftover=0)
            print(f"  第{lid}关  物件{len(items):>3}  层{layers}  种类{type_count}  -> 3 步通关（教学）")
        elif dead:
            items, base_size = gen_layout(rng, total, layers, disc, jitter, bmul, lsh, spacing)
            cnt = assign_wall(rng, items, type_count, per_type=2)
            wall, bottom = prove_no_triple(items, per_type=2, type_count=type_count)
            runs = [greedy_run(items, base_size, m) for m in ("fill2", "top")]
            # 任何打法都不可能"清空槽位"：最好结果是堆清空、槽里剩 2 个
            assert not any(end == "empty" and left == 0 for _, end, left in runs), runs
            assert any(end == "overflow" or left >= wall for _, end, left in runs), runs
            print(f"  第{lid}关  物件{len(items):>3}  层{layers}  种类{type_count}  各类型={ '/'.join(str(c) for c in cnt.values()) }")
            print(f"        已证明无解：最底层 {wall} 个孤儿件（{type_count} 种各 2 个）永远凑不成三")
            print(f"        {wall} 个 > 槽位 {SLOT} 格，既清不掉也塞不下 -> 后段必然卡死，不存在通关路线")
            desc = "、".join(f"{name} {p} 个/(槽位{left}/{end})"
                            for name, (p, end, left) in zip(("补三消", "只点最上层"), runs))
            print(f"        实测打法：{desc}")
            solution = []
        else:
            # 可解关卡：先求解，再按解铺类型，最后回放校验
            items, base_size = gen_layout(rng, total, layers, disc, jitter, bmul, lsh, spacing)
            solution = build_solution(rng, items, base_size)
            assign_by_solution(rng, items, solution, type_count)
            verify(items, solution, base_size, expect_leftover=0)
            print(f"  第{lid}关  物件{len(items):>3}  层{layers}  种类{type_count}  -> 已验证可解（槽位峰值 <= 7）")

        levels.append({
            "id": lid,
            "groups": len(items) // 3,
            "slot": SLOT,
            "typeCount": type_count,
            "baseSize": round(base_size, 4),
            "items": items,
            "solution": solution,
            "hint": hint,
            "unsolvable": dead,
        })

    payload = {"version": 1, "slot": SLOT, "types": TYPES, "levels": levels}
    path = os.path.join(out_dir, "levels.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    print(f"\nOK -> {path}  ({os.path.getsize(path) / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
