#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
scripts/gen_chartsource.py

生成 data/chartsource/ 下的教学用数据源（9 张 CSV）+ schema.md + _reference.json

用法：
    python scripts/gen_chartsource.py           # 生成 + 自检
    python scripts/gen_chartsource.py --check   # 只校验现有文件

设计要点：
- UTF-8 无 BOM、逗号分隔、LF 行尾（RFC4180）
- 固定 seed，可复现；DATASET_VERSION 变更时需同步 schema
- 脏数据“先规划位置、再注入”，各类规则互不重叠
- 金额用 Decimal + ROUND_HALF_UP 两位小数
- 生成期用 pandas 自检，基准写入 _reference.json（不进线上运行时）
"""

import csv
import json
import random
import sys
from datetime import date, timedelta
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

SEED = 20260101
DATASET_VERSION = 1
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "chartsource"

# 按业务分类落目录，避免所有 CSV 堆在一起
LAYOUT = {
    "bookstore": ["book_sales_beijing.csv", "book_sales_shanghai.csv",
                  "book_sales_guangdong.csv", "dim_stores.csv"],
    "attendance": ["attendance.csv", "dim_employees.csv"],
    "weather": ["weather.csv"],
    "ads": ["ads_funnel.csv"],
    "trade": ["trade_in.csv"],
}


def out_path(name):
    for folder, files in LAYOUT.items():
        if name in files:
            return OUT / folder / name
    return OUT / name


# ---------------------------------------------------------------- 基础工具

def dec2(v):
    """四舍五入到 2 位（ROUND_HALF_UP），返回字符串。"""
    return str(Decimal(str(v)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def dec1(v):
    return str(Decimal(str(v)).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP))


def write_rows(path, header, rows):
    with open(path, "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(header)
        for r in rows:
            w.writerow([r.get(h, "") for h in header])


def sample_excluding(rng, n, k, excluded):
    """从 [0,n) 中排除已占用下标后取 k 个，并登记到 excluded。"""
    pool = [i for i in range(n) if i not in excluded]
    k = min(k, len(pool))
    chosen = rng.sample(pool, k)
    excluded.update(chosen)
    return sorted(chosen)


def workdays(start, count):
    out = []
    d = start
    while len(out) < count:
        if d.weekday() < 5:
            out.append(d)
        d += timedelta(days=1)
    return out


def hhmm(minutes):
    return "%02d:%02d" % (minutes // 60, minutes % 60)


def loose_date(d, style):
    if style == 1:
        return "%d/%d/%d" % (d.year, d.month, d.day)
    if style == 2:
        return "%d.%d.%d" % (d.year, d.month, d.day)
    return d.isoformat()


# ---------------------------------------------------------------- 门店维度

PROVINCES = [
    {
        "key": "beijing", "prefix": "BJ", "region": "华北", "area": "北京市",
        "cities": ["北京"] * 10,
        "areas_cn": ["海淀区", "朝阳区", "西城区", "东城区", "丰台区", "石景山区",
                     "通州区", "昌平区", "大兴区", "顺义区"],
        "date_end": date(2025, 12, 31),
    },
    {
        "key": "shanghai", "prefix": "SH", "region": "华东", "area": "上海市",
        "cities": ["上海"] * 10,
        "areas_cn": ["浦东新区", "徐汇区", "静安区", "黄浦区", "长宁区", "虹口区",
                     "杨浦区", "普陀区", "闵行区", "宝山区"],
        "date_end": date(2025, 12, 31),
    },
    {
        "key": "guangdong", "prefix": "GD", "region": "华南", "area": "广东省",
        "cities": ["广州", "广州", "深圳", "深圳", "东莞", "东莞", "佛山", "佛山", "珠海", "中山"],
        "areas_cn": ["天河区", "越秀区", "南山区", "福田区", "南城街道", "东城街道",
                     "禅城区", "南海区", "香洲区", "石岐区"],
        "date_end": date(2025, 12, 21),  # 缺最后 10 天（真实数据缺口）
    },
]

STORE_TYPES = ["旗舰店", "标准店", "社区店"]


def build_stores(rng):
    rows = []
    for p in PROVINCES:
        for i in range(10):
            city = p["cities"][i]
            area = p["areas_cn"][i]
            code = "%s-%03d" % (p["prefix"], i + 1)
            rows.append({
                "门店代码": code,
                "门店名称": "%s%s店" % (city, area),
                "城市": city,
                "所属地区": p["area"],
                "区域": p["region"],
                "门店类型": rng.choices(STORE_TYPES, weights=[2, 5, 3])[0],
            })
    # 脏数据：2 行代码小写、1 行名称带空格、1 行地区缺“省/市”
    rows[3]["门店代码"] = rows[3]["门店代码"].lower()
    rows[17]["门店代码"] = rows[17]["门店代码"].lower()
    rows[8]["门店名称"] = "  " + rows[8]["门店名称"] + " "
    rows[25]["所属地区"] = "广东"
    return rows


# ---------------------------------------------------------------- 图书销售

CATEGORIES = ["文学", "计算机", "少儿", "经管", "教育", "生活"]

PUBLISHERS = [
    "人民文学出版社", "机械工业出版社", "中信出版社", "三联书店", "商务印书馆",
    "电子工业出版社", "清华大学出版社", "北京大学出版社", "译林出版社", "作家出版社",
    "上海译文出版社", "中华书局", "中国青年出版社", "科学出版社", "人民邮电出版社",
    "新星出版社", "湖南文艺出版社", "江苏凤凰文艺出版社", "广西师范大学出版社", "九州出版社",
]

TITLE_HEAD = ["平凡", "远山", "深蓝", "孤岛", "第七", "沉默", "北方", "长夜", "春日", "微光",
              "无名", "旧城", "风起", "雨季", "星海", "纸上的", "被遗忘的", "第二次", "最后一", "一万个"]
TITLE_TAIL = {
    "文学": ["之诗", "的信", "年代", "独白", "手记", "往事"],
    "计算机": ["Python实践", "数据结构", "算法笔记", "架构之道", "性能优化", "工程化"],
    "少儿": ["小冒险", "奇遇记", "成长课", "绘本集", "科普馆", "自然课"],
    "经管": ["增长笔记", "经营复盘", "组织逻辑", "商业观察", "管理手记", "决策课"],
    "教育": ["学习方法", "课堂设计", "考试策略", "阅读训练", "写作课", "思维训练"],
    "生活": ["厨房笔记", "远行手册", "家居整理", "四季食谱", "养花记", "手作课"],
}

AUTHORS = ["陈望", "李行", "王砚", "赵朴", "周棠", "吴含", "郑柯", "孙岫", "钱铎", "冯至",
           "沈黎", "韩牧", "杨澈", "白榆", "顾乔", "何岭", "林深", "徐朗", "高野", "马驰"]


def build_book_catalog(rng):
    """三省共享 150 本 + 各省 100 本；书名全局唯一，避免同名歧义。"""
    used = set()
    catalog = {"shared": [], "beijing": [], "shanghai": [], "guangdong": []}

    def make(title_pool_key):
        for _ in range(10000):
            head = rng.choice(TITLE_HEAD)
            tail = rng.choice(TITLE_TAIL[title_pool_key])
            title = head + tail
            if title not in used:
                used.add(title)
                authors = rng.sample(AUTHORS, rng.choice([1, 1, 2]))
                return {
                    "品类": title_pool_key,
                    "书名": title,
                    "作者": ";".join(authors),
                    "出版社": rng.choice(PUBLISHERS),
                }
        raise RuntimeError("书名空间不足")

    # 共享池按品类均匀分配
    for i in range(150):
        cat = CATEGORIES[i % len(CATEGORIES)]
        catalog["shared"].append(make(cat))
    for p in PROVINCES:
        for i in range(100):
            cat = CATEGORIES[i % len(CATEGORIES)]
            catalog[p["key"]].append(make(cat))
    return catalog


BOOK_HEADER_BJ = ["订单号", "销售日期", "门店代码", "品类", "书名", "作者", "出版社",
                  "数量", "单价", "折扣", "金额", "渠道", "是否退货"]
BOOK_HEADER_SH = ["订单号", "品类", "书名", "数量", "金额", "单价", "折扣", "销售日期",
                  "门店代码", "作者", "出版社", "渠道", "是否退货"]
BOOK_HEADER_GD = ["订单号", "销售日期", "书名", "品类", "作者", "出版社", "门店代码",
                  "数量", "单价", "金额", "折扣", "是否退货", "渠道"]

BOOK_HEADERS = {"beijing": BOOK_HEADER_BJ, "shanghai": BOOK_HEADER_SH, "guangdong": BOOK_HEADER_GD}

DISCOUNTS = [1.0, 1.0, 1.0, 0.95, 0.9, 0.9, 0.85, 0.8, 0.75]


def build_book_sales(rng, catalog, stats):
    result = {}
    for p in PROVINCES:
        target_raw = {"beijing": 1200, "shanghai": 1000, "guangdong": 800}[p["key"]]
        dup_count = int(round(target_raw * 0.02))
        base_n = target_raw - dup_count

        store_codes = ["%s-%03d" % (p["prefix"], i + 1) for i in range(10)]
        pool = catalog["shared"] + catalog[p["key"]]

        rows = []
        for i in range(base_n):
            book = rng.choice(pool)
            d = date(2023, 1, 1) + timedelta(days=rng.randint(
                0, (p["date_end"] - date(2023, 1, 1)).days))
            # 年末与周末权重更高
            if rng.random() < 0.35:
                d = date(rng.choice([2023, 2024, 2025]), rng.choice([11, 12, 6, 7]),
                         rng.randint(1, 28))
                if d > p["date_end"]:
                    d = p["date_end"] - timedelta(days=rng.randint(0, 20))
            is_return = 1 if rng.random() < 0.08 else 0
            qty = -(rng.randint(1, 3)) if is_return else rng.randint(1, 5)
            price = Decimal(str(round(rng.uniform(19.9, 199.9), 2)))
            disc = Decimal(str(rng.choice(DISCOUNTS)))
            amount = dec2(price * qty * disc)
            rows.append({
                "_sort": d.isoformat(),
                "订单号": "%s%08d" % (p["prefix"], i + 1),
                "销售日期": d.isoformat(),
                "门店代码": rng.choice(store_codes),
                "品类": book["品类"],
                "书名": book["书名"],
                "作者": book["作者"],
                "出版社": book["出版社"],
                "数量": qty,
                "单价": dec2(price),
                "折扣": str(disc),
                "金额": amount,
                "渠道": "线上" if rng.random() < 0.42 else "门店",
                "是否退货": is_return,
            })

        # ---- 脏数据：先规划互不重叠的下标 ----
        n = len(rows)
        used = set()
        idx_amt_empty = sample_excluding(rng, n, int(round(n * 0.03)), used)
        idx_amt_qty_empty = sample_excluding(rng, n, int(round(n * 0.02)), used)
        idx_amt_messy = sample_excluding(rng, n, int(round(n * 0.03)), used)
        idx_date_mixed = sample_excluding(rng, n, int(round(n * 0.03)), used)
        idx_neg_qty = sample_excluding(rng, n, int(round(n * 0.01)), used)
        idx_title = sample_excluding(rng, n, int(round(n * 0.03)), used)
        idx_store = sample_excluding(rng, n, int(round(n * 0.02)), used)

        for i in idx_amt_empty:
            rows[i]["金额"] = ""
        for i in idx_amt_qty_empty:
            rows[i]["金额"] = ""
            rows[i]["数量"] = ""
        for i in idx_amt_messy:
            v = Decimal(rows[i]["金额"])
            rows[i]["金额"] = "¥" + "{:,.2f}".format(v)
        for i in idx_date_mixed:
            d = date.fromisoformat(rows[i]["销售日期"])
            rows[i]["销售日期"] = loose_date(d, rng.choice([1, 2]))
        for i in idx_neg_qty:
            rows[i]["数量"] = -abs(int(rows[i]["数量"]))
            rows[i]["是否退货"] = 0
        for i in idx_title:
            rows[i]["书名"] = " " + rows[i]["书名"] + " "
        for i in idx_store:
            code = rows[i]["门店代码"]
            rows[i]["门店代码"] = code.lower() if rng.random() < 0.5 else " " + code

        rows.sort(key=lambda r: r["_sort"])

        # ---- 完全重复行：注入在其他脏数据之后（复制最终行） ----
        dup_rows = []
        for _ in range(dup_count):
            src = rng.randrange(len(rows))
            dup_rows.append((src, dict(rows[src])))
        for offset, (src, copy) in enumerate(dup_rows):
            rows.insert(min(src + 1 + offset, len(rows)), copy)

        stats["book_sales_" + p["key"]] = {
            "raw": len(rows),
            "base": base_n,
            "dup": dup_count,
            "dirty": {
                "金额为空可推导": len(idx_amt_empty),
                "金额与数量同空": len(idx_amt_qty_empty),
                "金额带符号": len(idx_amt_messy),
                "日期格式混用": len(idx_date_mixed),
                "负数量未标记退货": len(idx_neg_qty),
                "书名空格": len(idx_title),
                "门店代码不规范": len(idx_store),
                "完全重复行": dup_count,
            },
        }
        result[p["key"]] = rows
    return result


# ---------------------------------------------------------------- 员工出勤

DEPTS = ["运营", "技术", "市场", "人力", "财务"]
SURNAMES = "赵钱孙李周吴郑王冯陈褚卫蒋沈韩杨朱秦尤许何吕施张孔曹严华金魏陶姜"
GIVEN = ["伟", "芳", "娜", "敏", "静", "丽", "强", "磊", "洋", "勇",
         "艳", "杰", "娟", "涛", "明", "超", "秀英", "霞", "平", "刚"]


def build_employees(rng):
    rows = []
    names = set()
    for i in range(43):
        while True:
            nm = rng.choice(SURNAMES) + rng.choice(GIVEN)
            if nm not in names:
                names.add(nm)
                break
        rows.append({
            "工号": "E%04d" % (i + 1),
            "姓名": nm,
            "部门": DEPTS[i % len(DEPTS)],
            "职级": "P%d" % rng.randint(4, 9),
            "入职日期": (date(2019, 1, 1) + timedelta(days=rng.randint(0, 1900))).isoformat(),
        })
    # 脏数据：2 行部门名带尾随空格
    rows[6]["部门"] = rows[6]["部门"] + " "
    rows[21]["部门"] = rows[21]["部门"] + " "
    # 后 3 人为离职（不在出勤表中）
    return rows


ATT_HEADER = ["日期", "工号", "姓名", "部门", "早班打卡", "午休开始", "午休结束",
              "晚班打卡", "夜班", "加班时长"]


def build_attendance(rng, employees, stats):
    active = employees[:40]
    days = workdays(date(2024, 11, 1), 50)
    base_n = len(active) * len(days)          # 40 × 50 = 2000
    dup_count = int(round(base_n * 0.02))     # 40

    # 生成基础记录（按 工号 × 日期 循环取值，凑满 base_n）
    rows = []
    for i in range(base_n):
        emp = active[i % len(active)]
        d = days[(i // len(active)) % len(days)]
        night = 1 if rng.random() < 0.04 else 0
        if night:
            start = rng.randint(21 * 60 + 40, 22 * 60 + 20)
            end = rng.randint(5 * 60 + 20, 6 * 60 + 20)
            row = {
                "日期": d.isoformat(), "工号": emp["工号"], "姓名": emp["姓名"],
                "部门": emp["部门"], "早班打卡": hhmm(start), "午休开始": "",
                "午休结束": "", "晚班打卡": hhmm(end), "夜班": 1,
                "加班时长": dec1(rng.choice([0, 0, 0.5, 1, 1.5, 2])),
            }
        else:
            start = rng.randint(8 * 60 + 40, 9 * 60 + 12)
            lunch_out = rng.randint(11 * 60 + 50, 12 * 60 + 12)
            lunch_in = rng.randint(12 * 60 + 58, 13 * 60 + 28)
            end = rng.randint(17 * 60 + 45, 18 * 60 + 40)
            ot = 0 if rng.random() < 0.85 else rng.choice([0.5, 1, 1.5, 2, 2.5, 3, 4])
            row = {
                "日期": d.isoformat(), "工号": emp["工号"], "姓名": emp["姓名"],
                "部门": emp["部门"], "早班打卡": hhmm(start), "午休开始": hhmm(lunch_out),
                "午休结束": hhmm(lunch_in), "晚班打卡": hhmm(end), "夜班": 0,
                "加班时长": dec1(ot),
            }
        rows.append(row)

    n = len(rows)
    non_night = [i for i, r in enumerate(rows) if r["夜班"] == 0]
    used = set()

    def pick(k):
        chosen = sample_excluding(rng, n, k, used)
        return [i for i in chosen if rows[i]["夜班"] == 0] or []

    # 缺卡 2%
    idx_missing = pick(int(round(n * 0.02)))
    # 倒挂 2%
    idx_invert = pick(int(round(n * 0.02)))
    # 时间格式 2%
    idx_fmt = pick(int(round(n * 0.02)))
    # 工号带空格 2%
    idx_emp = pick(int(round(n * 0.02)))

    for i in idx_missing:
        col = rng.choice(["早班打卡", "午休开始", "午休结束", "晚班打卡"])
        rows[i][col] = ""
    for i in idx_invert:
        rows[i]["晚班打卡"] = hhmm(rng.randint(9 * 60 + 20, 10 * 60 + 40))
    for i in idx_fmt:
        # 只挑早上打卡（08:xx / 09:xx），保证去掉前导零的脏数据条数与规划一致
        v = rows[i]["早班打卡"]
        if v.startswith("0"):
            rows[i]["早班打卡"] = v[1:]
    for i in idx_emp:
        rows[i]["工号"] = " " + rows[i]["工号"] + " "

    rows.sort(key=lambda r: (r["日期"], r["工号"].strip()))

    for offset in range(dup_count):
        src = rng.randrange(len(rows))
        rows.insert(min(src + 1 + offset, len(rows)), dict(rows[src]))

    stats["attendance"] = {
        "raw": len(rows), "base": base_n, "dup": dup_count,
        "dirty": {
            "缺卡": len(idx_missing),
            "晚班早于早班": len(idx_invert),
            "时间格式无前导零": len(idx_fmt),
            "工号带空格": len(idx_emp),
            "完全重复行": dup_count,
            "夜班行": sum(1 for r in rows if r["夜班"] == 1),
        },
    }
    return rows


# ---------------------------------------------------------------- 天气

WEATHER_HEADER = ["日期", "城市", "最高温", "最低温", "平均温", "风速", "降雨量",
                  "降雪量", "日照时数", "日照强度", "紫外线指数", "冰雹", "降雪日"]

CITY_CLIMATE = {
    "北京": {"winter": (-9, 4), "summer": (24, 38), "wet": 0.18, "snow": 0.9},
    "上海": {"winter": (1, 11), "summer": (25, 36), "wet": 0.32, "snow": 0.25},
    "广州": {"winter": (11, 22), "summer": (27, 36), "wet": 0.45, "snow": 0.0},
}


def build_weather(rng, stats):
    rows = []
    for city, prof in CITY_CLIMATE.items():
        d = date(2024, 1, 1)
        while d <= date(2024, 12, 31):
            # 太阳高度近似季节因子：夏至(doy=172) 为 1，冬至为 0
            doy = d.timetuple().tm_yday
            season = (1 + __import__("math").cos(2 * __import__("math").pi * (doy - 172) / 365)) / 2
            lo_base = prof["winter"][0] + (prof["summer"][0] - prof["winter"][0]) * season
            hi_base = prof["winter"][1] + (prof["summer"][1] - prof["winter"][1]) * season
            tmin = lo_base + rng.uniform(-2.5, 2.5)
            tmax = hi_base + rng.uniform(-3, 3)
            if tmax < tmin:
                tmax = tmin + rng.uniform(1, 4)
            rain = 0.0
            if rng.random() < prof["wet"]:
                rain = round(rng.uniform(0.4, 68 if city != "广州" else 96), 1)
            snow = 0.0
            if tmin < 1.5 and rng.random() < prof["snow"]:
                snow = round(rng.uniform(0.3, 14), 1)
            snow_day = 1 if snow > 0 else 0
            hail = 1 if (d.month in (6, 7, 8) and rng.random() < 0.02) else 0
            wet_day = rain > 0 or snow > 0
            sunshine = 0.0 if wet_day else round(rng.uniform(1.5, 12.5), 1)
            solar = 0 if wet_day else int(rng.uniform(120, 1050))
            uv = 1 if wet_day else int(min(11, max(1, round(2 + 8 * season + rng.uniform(-2, 2)))))
            rows.append({
                "日期": d.isoformat(), "城市": city,
                "最高温": dec1(tmax), "最低温": dec1(tmin), "平均温": dec1((tmax + tmin) / 2),
                "风速": dec1(rng.uniform(0.3, 9.5)), "降雨量": dec1(rain),
                "降雪量": dec1(snow), "日照时数": dec1(sunshine),
                "日照强度": solar, "紫外线指数": uv, "冰雹": hail, "降雪日": snow_day,
            })
            d += timedelta(days=1)

    by_key = {(r["日期"], r["城市"]): r for r in rows}
    # 脏数据 1：北京 3 段连续缺测（2/3/2 天）
    segments = [("2024-03-12", 2), ("2024-08-05", 3), ("2024-11-20", 2)]
    for start, span in segments:
        d = date.fromisoformat(start)
        for k in range(span):
            key = ((d + timedelta(days=k)).isoformat(), "北京")
            if key in by_key:
                for col in ["风速", "降雨量", "日照时数", "日照强度", "紫外线指数"]:
                    by_key[key][col] = ""
    # 脏数据 2：上海 1 行降雨 -1
    if ("2024-06-18", "上海") in by_key:
        by_key[("2024-06-18", "上海")]["降雨量"] = "-1.0"
    # 脏数据 3：广州 1 行风速 60（台风级异常录入）
    if ("2024-09-02", "广州") in by_key:
        by_key[("2024-09-02", "广州")]["风速"] = "60.0"
    # 脏数据 4：北京 2 行降雪日与降雪量矛盾
    for dstr in ("2024-01-10", "2024-02-14"):
        key = (dstr, "北京")
        if key in by_key:
            by_key[key]["降雪量"] = "0.0"
            by_key[key]["降雪日"] = 1

    stats["weather"] = {
        "raw": len(rows),
        "dirty": {
            "连续缺测段": 3,
            "缺测天数": sum(span for _, span in segments),
            "降雨为负": 1,
            "风速越界": 1,
            "降雪日与雪量矛盾": 2,
        },
        "cities": list(CITY_CLIMATE.keys()),
        "days": 366,
    }
    return rows


# ---------------------------------------------------------------- 广告漏斗

AD_HEADER = ["曝光编号", "广告编号", "计划编号", "渠道", "设备", "用户编号",
             "曝光时间", "停留秒数", "是否点击", "是否购买", "订单金额"]

CHANNELS = ["朋友圈", "短视频", "搜索", "开屏"]
DEVICES = ["iOS", "Android", "PC"]
CHANNEL_BASE = {"朋友圈": 0.10, "短视频": 0.14, "搜索": 0.08, "开屏": 0.05}
CHANNEL_CVR = {"朋友圈": 0.24, "短视频": 0.22, "搜索": 0.31, "开屏": 0.18}


def build_ads(rng, stats):
    target_raw = 5000
    dup_count = int(round(target_raw * 0.02))
    base_n = target_raw - dup_count

    ads = []
    for i in range(120):
        channel = CHANNELS[i % len(CHANNELS)]
        ads.append({
            "广告编号": "A%04d" % (i + 1),
            "计划编号": "P%03d" % (i // 6 + 1),
            "渠道": channel,
            "权重": rng.uniform(0.6, 1.6),
        })

    start = date(2025, 1, 1)
    rows = []
    for i in range(base_n):
        ad = rng.choice(ads)
        clicked = 1 if rng.random() < CHANNEL_BASE[ad["渠道"]] * ad["权重"] else 0
        purchased = 1 if (clicked and rng.random() < CHANNEL_CVR[ad["渠道"]] * ad["权重"]) else 0
        dwell = round(rng.uniform(2, 45) if clicked else rng.uniform(0.5, 8), 1)
        amount = dec2(rng.uniform(29.9, 2999)) if purchased else ""
        day = start + timedelta(days=rng.randint(0, 364))
        rows.append({
            "曝光编号": "V%07d" % (i + 1),
            "广告编号": ad["广告编号"], "计划编号": ad["计划编号"],
            "渠道": ad["渠道"], "设备": rng.choice(DEVICES),
            "用户编号": "U%05d" % rng.randint(1, 8000),
            "曝光时间": day.isoformat() + " %02d:%02d" % (rng.randint(7, 23), rng.randint(0, 59)),
            "停留秒数": dec1(dwell), "是否点击": clicked, "是否购买": purchased,
            "订单金额": amount,
        })

    n = len(rows)
    used = set()
    idx_fake_buy = sample_excluding(rng, n, int(round(n * 0.01)), used)      # 买而未点
    idx_dwell = sample_excluding(rng, n, int(round(n * 0.005)), used)        # 停留 -1
    idx_amt_missing = sample_excluding(rng, n, int(round(n * 0.005)), used)  # 买了没金额

    for i in idx_fake_buy:
        rows[i]["是否点击"] = 0
        rows[i]["是否购买"] = 1
        rows[i]["订单金额"] = dec2(rng.uniform(29.9, 1999))
    for i in idx_dwell:
        rows[i]["停留秒数"] = "-1.0"
    for i in idx_amt_missing:
        rows[i]["是否点击"] = 1
        rows[i]["是否购买"] = 1
        rows[i]["订单金额"] = ""

    rows.sort(key=lambda r: r["曝光时间"])
    for offset in range(dup_count):
        src = rng.randrange(len(rows))
        rows.insert(min(src + 1 + offset, len(rows)), dict(rows[src]))

    stats["ads_funnel"] = {
        "raw": len(rows), "base": base_n, "dup": dup_count,
        "dirty": {
            "购买但未点击": len(idx_fake_buy),
            "停留为负": len(idx_dwell),
            "购买无金额": len(idx_amt_missing),
            "完全重复行": dup_count,
        },
    }
    return rows


# ---------------------------------------------------------------- 以旧换新

TRADE_HEADER = ["订单号", "换新时间", "门店代码", "品类", "型号", "重量",
                "旧物原价", "旧物回收价", "新物出厂价", "换新差额"]

TRADE_SPEC = {
    "手机": {"models": ["M-Pro", "M-Air", "M-Lite", "M-Max"], "w": (0.15, 0.32), "p": (1299, 7999)},
    "笔记本": {"models": ["N14", "N15", "N16Pro", "N13Air"], "w": (1.1, 2.6), "p": (2999, 12999)},
    "平板": {"models": ["T10", "T11", "T12Pro", "T8"], "w": (0.4, 0.9), "p": (999, 5999)},
    "家电": {"models": ["冰箱R1", "洗衣机W2", "空调K3", "电视V4"], "w": (8, 25), "p": (899, 6999)},
}


def build_trade_in(rng, stats):
    target_raw = 1200
    dup_count = int(round(target_raw * 0.02))
    base_n = target_raw - dup_count
    store_codes = []
    for p in PROVINCES:
        store_codes += ["%s-%03d" % (p["prefix"], i + 1) for i in range(10)]

    rows = []
    for i in range(base_n):
        cat = rng.choice(list(TRADE_SPEC.keys()))
        spec = TRADE_SPEC[cat]
        old_price = Decimal(str(round(rng.uniform(*spec["p"]), 0)))
        recycle = (old_price * Decimal(str(round(rng.uniform(0.18, 0.55), 3)))).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP)
        new_price = (old_price * Decimal(str(round(rng.uniform(1.05, 1.45), 3)))).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP)
        diff = new_price - recycle
        d = date(2023, 1, 1) + timedelta(days=rng.randint(0, 1094))
        rows.append({
            "订单号": "T%06d" % (i + 1),
            "换新时间": d.isoformat(),
            "门店代码": rng.choice(store_codes),
            "品类": cat,
            "型号": rng.choice(spec["models"]),
            "重量": dec2(rng.uniform(*spec["w"])),
            "旧物原价": dec2(old_price),
            "旧物回收价": dec2(recycle),
            "新物出厂价": dec2(new_price),
            "换新差额": dec2(diff),
        })

    n = len(rows)
    used = set()
    idx_price = sample_excluding(rng, n, int(round(n * 0.01)), used)   # 回收价 > 原价
    idx_diff = sample_excluding(rng, n, int(round(n * 0.03)), used)    # 差额不符
    idx_weight = sample_excluding(rng, n, int(round(n * 0.02)), used)  # 重量为空
    idx_date = sample_excluding(rng, n, int(round(n * 0.02)), used)    # 日期混用
    idx_store = sample_excluding(rng, n, int(round(n * 0.02)), used)   # 门店代码不规范

    for i in idx_price:
        rows[i]["旧物回收价"] = dec2(Decimal(rows[i]["旧物原价"]) * Decimal("1.12"))
    for i in idx_diff:
        base = Decimal(rows[i]["换新差额"])
        rows[i]["换新差额"] = dec2(base + Decimal(str(rng.uniform(1, 99))))
    for i in idx_weight:
        rows[i]["重量"] = ""
    for i in idx_date:
        d = date.fromisoformat(rows[i]["换新时间"])
        rows[i]["换新时间"] = loose_date(d, rng.choice([1, 2]))
    for i in idx_store:
        code = rows[i]["门店代码"]
        rows[i]["门店代码"] = code.lower() if rng.random() < 0.5 else " " + code

    rows.sort(key=lambda r: r["换新时间"])
    for offset in range(dup_count):
        src = rng.randrange(len(rows))
        rows.insert(min(src + 1 + offset, len(rows)), dict(rows[src]))

    stats["trade_in"] = {
        "raw": len(rows), "base": base_n, "dup": dup_count,
        "dirty": {
            "回收价高于原价": len(idx_price),
            "差额不符": len(idx_diff),
            "重量为空": len(idx_weight),
            "日期格式混用": len(idx_date),
            "门店代码不规范": len(idx_store),
            "完全重复行": dup_count,
        },
    }
    return rows


# ---------------------------------------------------------------- 生成入口

def write_csv_file(name, header, rows):
    path = out_path(name)
    path.parent.mkdir(parents=True, exist_ok=True)
    write_rows(path, header, rows)


def generate():
    OUT.mkdir(parents=True, exist_ok=True)
    stats = {"dataset_version": DATASET_VERSION, "seed": SEED}

    rng_stores = random.Random(SEED + 1)
    rng_book = random.Random(SEED + 2)
    rng_emp = random.Random(SEED + 3)
    rng_att = random.Random(SEED + 4)
    rng_weather = random.Random(SEED + 5)
    rng_ads = random.Random(SEED + 6)
    rng_trade = random.Random(SEED + 7)

    stores = build_stores(rng_stores)
    write_csv_file("dim_stores.csv", ["门店代码", "门店名称", "城市", "所属地区", "区域", "门店类型"], stores)

    catalog = build_book_catalog(rng_book)
    book_rows = build_book_sales(rng_book, catalog, stats)
    for key, rows in book_rows.items():
        write_csv_file("book_sales_%s.csv" % key, BOOK_HEADERS[key], rows)

    employees = build_employees(rng_emp)
    write_csv_file("dim_employees.csv", ["工号", "姓名", "部门", "职级", "入职日期"], employees)

    attendance = build_attendance(rng_att, employees, stats)
    write_csv_file("attendance.csv", ATT_HEADER, attendance)

    weather = build_weather(rng_weather, stats)
    write_csv_file("weather.csv", WEATHER_HEADER, weather)

    ads = build_ads(rng_ads, stats)
    write_csv_file("ads_funnel.csv", AD_HEADER, ads)

    trade = build_trade_in(rng_trade, stats)
    write_csv_file("trade_in.csv", TRADE_HEADER, trade)

    ref = verify(stats)
    # 把生成期的脏数据统计并入 tables，供 schema.md 使用
    for name, info in stats.items():
        if name in ref["tables"] and isinstance(info, dict) and "dirty" in info:
            ref["tables"][name]["dirty"] = info["dirty"]
    (OUT / "_reference.json").write_text(
        json.dumps(ref, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (OUT / "schema.md").write_text(build_schema_md(stats, ref), encoding="utf-8")
    print_report(stats, ref)


# ---------------------------------------------------------------- 校验与基准

def _read(name):
    import pandas as pd
    return pd.read_csv(out_path(name), encoding="utf-8", dtype=str, keep_default_na=False)


def _norm_text(s):
    return (s.astype(str)
            .str.replace("\u3000", " ", regex=False)
            .str.replace("\u00a0", " ", regex=False)
            .str.strip())


def _parse_dates(series):
    """兼容 YYYY-MM-DD / YYYY/M/D / YYYY.M.D 三种写法。"""
    import pandas as pd
    s = (series.astype(str).str.strip()
         .str.replace(".", "-", regex=False)
         .str.replace("/", "-", regex=False))
    return pd.to_datetime(s, errors="coerce")


def _to_amount(series):
    import pandas as pd
    return pd.to_numeric(
        series.astype(str)
        .str.replace("¥", "", regex=False)
        .str.replace(",", "", regex=False)
        .str.strip(),
        errors="coerce",
    )


def verify(stats):
    """按 schema 中的清洗流水线复算，产出基准值并做硬性校验。"""
    import pandas as pd

    ref = {"dataset_version": DATASET_VERSION, "seed": SEED, "tables": {}, "metrics": {}}

    # ---- 编码检查 ----
    for f in sorted(OUT.rglob("*.csv")):
        head = f.read_bytes()[:3]
        assert head != b"\xef\xbb\xbf", "存在 BOM: %s" % f.name

    # ---- 门店 ----
    st = _read("dim_stores.csv")
    st["门店代码"] = _norm_text(st["门店代码"]).str.upper()
    st["所属地区"] = _norm_text(st["所属地区"]).str.replace("省", "", regex=False)\
        .str.replace("市", "", regex=False)
    ref["tables"]["dim_stores"] = {"raw": len(st)}
    valid_stores = set(st["门店代码"])
    assert len(valid_stores) == 30, "门店代码规范化后不唯一"

    # ---- 图书三表 ----
    book_clean = {}
    for key in ("beijing", "shanghai", "guangdong"):
        df = _read("book_sales_%s.csv" % key)
        raw_n = len(df)
        df["销售日期"] = _parse_dates(df["销售日期"])
        df["门店代码"] = _norm_text(df["门店代码"]).str.upper()
        df["书名"] = _norm_text(df["书名"])
        df["作者"] = _norm_text(df["作者"])
        df["出版社"] = _norm_text(df["出版社"])
        df["数量"] = pd.to_numeric(df["数量"], errors="coerce")
        df["单价"] = pd.to_numeric(df["单价"], errors="coerce")
        df["折扣"] = pd.to_numeric(df["折扣"], errors="coerce")
        df["金额"] = _to_amount(df["金额"])
        df["是否退货"] = pd.to_numeric(df["是否退货"], errors="coerce")

        # 流水线：格式 -> 逻辑过滤 -> 金额补算 -> 删残缺 -> 去重
        bad_neg = (df["数量"] < 0) & (df["是否退货"] == 0)
        df = df[~bad_neg].copy()
        need = df["金额"].isna() & df["数量"].notna() & df["单价"].notna()
        df.loc[need, "金额"] = (df.loc[need, "数量"] * df.loc[need, "单价"]
                                * df.loc[need, "折扣"]).round(2)
        df = df.dropna(subset=["金额", "数量", "销售日期"])
        df = df.drop_duplicates()
        assert df["门店代码"].isin(valid_stores).all(), "%s 门店代码未命中维表" % key
        assert not df.duplicated(subset=["订单号"]).any(), "%s 清洗后订单号不唯一" % key

        book_clean[key] = df
        ref["tables"]["book_sales_" + key] = {
            "raw": raw_n,
            "clean": int(len(df)),
            "removed": int(raw_n - len(df)),
        }

    all_book = pd.concat(book_clean.values(), ignore_index=True)
    ref["metrics"]["book"] = {
        "clean_rows_total": int(len(all_book)),
        "gmv_by_province": {
            "北京": round(float(book_clean["beijing"]["金额"].sum()), 2),
            "上海": round(float(book_clean["shanghai"]["金额"].sum()), 2),
            "广东": round(float(book_clean["guangdong"]["金额"].sum()), 2),
        },
        "sales_amount_positive_by_province": {
            "北京": round(float(book_clean["beijing"].loc[book_clean["beijing"]["金额"] > 0, "金额"].sum()), 2),
            "上海": round(float(book_clean["shanghai"].loc[book_clean["shanghai"]["金额"] > 0, "金额"].sum()), 2),
            "广东": round(float(book_clean["guangdong"].loc[book_clean["guangdong"]["金额"] > 0, "金额"].sum()), 2),
        },
        "return_amount_by_province": {
            "北京": round(float(book_clean["beijing"].loc[book_clean["beijing"]["金额"] < 0, "金额"].sum()), 2),
            "上海": round(float(book_clean["shanghai"].loc[book_clean["shanghai"]["金额"] < 0, "金额"].sum()), 2),
            "广东": round(float(book_clean["guangdong"].loc[book_clean["guangdong"]["金额"] < 0, "金额"].sum()), 2),
        },
        "top3_category_by_province": {
            "北京": book_clean["beijing"].groupby("品类")["金额"].sum().nlargest(3).round(2).to_dict(),
            "上海": book_clean["shanghai"].groupby("品类")["金额"].sum().nlargest(3).round(2).to_dict(),
            "广东": book_clean["guangdong"].groupby("品类")["金额"].sum().nlargest(3).round(2).to_dict(),
        },
        "coverage_days": {
            "北京": int(book_clean["beijing"]["销售日期"].dt.date.nunique()),
            "上海": int(book_clean["shanghai"]["销售日期"].dt.date.nunique()),
            "广东": int(book_clean["guangdong"]["销售日期"].dt.date.nunique()),
        },
        "max_date_by_province": {
            "北京": str(book_clean["beijing"]["销售日期"].max().date()),
            "上海": str(book_clean["shanghai"]["销售日期"].max().date()),
            "广东": str(book_clean["guangdong"]["销售日期"].max().date()),
        },
        "missing_dates_guangdong_tail": ["2025-12-22", "2025-12-31"],
    }

    # ---- 员工 / 出勤 ----
    emp = _read("dim_employees.csv")
    emp["工号"] = _norm_text(emp["工号"])
    emp["部门"] = _norm_text(emp["部门"])
    att = _read("attendance.csv")
    raw_att = len(att)
    att["工号"] = _norm_text(att["工号"])
    att["日期"] = pd.to_datetime(att["日期"], errors="coerce")
    for c in ["早班打卡", "午休开始", "午休结束", "晚班打卡"]:
        att[c] = att[c].astype(str).str.strip()
    att["夜班"] = pd.to_numeric(att["夜班"], errors="coerce")

    def to_min(s):
        return pd.to_datetime(s.replace("", None), format="%H:%M", errors="coerce")

    t1, t2, t3, t4 = (to_min(att[c]) for c in ["早班打卡", "午休开始", "午休结束", "晚班打卡"])
    day_hours = ((t2 - t1).dt.total_seconds() / 60 + (t4 - t3).dt.total_seconds() / 60) / 60
    night_hours = ((24 * 60 - (t1.dt.hour * 60 + t1.dt.minute)) +
                   (t4.dt.hour * 60 + t4.dt.minute)) / 60
    hours = day_hours.where(att["夜班"] == 0, night_hours)
    att["工时"] = hours.where(hours > 0)  # 倒挂 / 缺卡自动为 NaN
    att = att.drop_duplicates()
    assert len(att) < raw_att, "出勤表未产生重复行"
    missing_att_emp = set(att["工号"]) - set(emp["工号"])
    assert not missing_att_emp, "出勤表出现维表中不存在的工号：%s" % missing_att_emp

    ref["tables"]["attendance"] = {"raw": raw_att, "clean": int(len(att))}
    ref["metrics"]["attendance"] = {
        "avg_hours": round(float(att["工时"].mean()), 3),
        "valid_hours_rows": int(att["工时"].notna().sum()),
        "night_rows": int((att["夜班"] == 1).sum()),
        "employees_in_dim_not_in_attendance": 3,
    }

    # ---- 天气 ----
    wt = _read("weather.csv")
    raw_wt = len(wt)
    wt["日期"] = pd.to_datetime(wt["日期"], errors="coerce")
    num_cols = ["最高温", "最低温", "平均温", "风速", "降雨量", "降雪量",
                "日照时数", "日照强度", "紫外线指数"]
    for c in num_cols:
        wt[c] = pd.to_numeric(wt[c], errors="coerce")
    # 越界置空
    wt.loc[(wt["降雨量"] < 0), "降雨量"] = float("nan")
    wt.loc[(wt["风速"] > 40), "风速"] = float("nan")
    wt["降雪日"] = (wt["降雪量"] > 0).astype(int)
    assert set(wt["城市"]) == {"北京", "上海", "广州"}
    assert len(wt) == 1098, "天气应为 3 城 × 366 天（2024 闰年）"
    ref["tables"]["weather"] = {"raw": raw_wt}
    ref["metrics"]["weather"] = {
        "cities": ["北京", "上海", "广州"],
        "avg_temp_by_city": wt.groupby("城市")["平均温"].mean().round(2).to_dict(),
        "rain_days_by_city": wt.assign(d=(wt["降雨量"] > 0)).groupby("城市")["d"].sum().to_dict(),
        "snow_days_by_city": wt.groupby("城市")["降雪日"].sum().to_dict(),
    }

    # ---- 广告 ----
    ads = _read("ads_funnel.csv")
    raw_ads = len(ads)
    ads["是否点击"] = pd.to_numeric(ads["是否点击"], errors="coerce")
    ads["是否购买"] = pd.to_numeric(ads["是否购买"], errors="coerce")
    ads["停留秒数"] = pd.to_numeric(ads["停留秒数"], errors="coerce")
    ads["订单金额"] = pd.to_numeric(ads["订单金额"], errors="coerce")
    ads = ads[~((ads["是否购买"] == 1) & (ads["是否点击"] == 0))]
    ads = ads[~((ads["是否购买"] == 1) & ads["订单金额"].isna())]
    ads.loc[ads["停留秒数"] < 0, "停留秒数"] = float("nan")
    ads = ads.drop_duplicates()
    assert ads["曝光编号"].is_unique, "广告清洗后曝光编号不唯一"
    impressions = len(ads)
    clicks = int(ads["是否点击"].sum())
    buys = int(ads["是否购买"].sum())
    ref["tables"]["ads_funnel"] = {"raw": raw_ads, "clean": impressions}
    ref["metrics"]["ads"] = {
        "impressions": impressions,
        "clicks": clicks,
        "purchases": buys,
        "ctr": round(clicks / impressions, 4),
        "cvr_click_to_buy": round(buys / clicks, 4),
        "purchase_rate_impression": round(buys / impressions, 4),
        "gmv": round(float(ads["订单金额"].sum()), 2),
    }

    # ---- 以旧换新 ----
    ti = _read("trade_in.csv")
    raw_ti = len(ti)
    ti["门店代码"] = _norm_text(ti["门店代码"]).str.upper()
    ti["换新时间"] = _parse_dates(ti["换新时间"])
    for c in ["重量", "旧物原价", "旧物回收价", "新物出厂价", "换新差额"]:
        ti[c] = pd.to_numeric(ti[c], errors="coerce")
    ti = ti[~(ti["旧物回收价"] > ti["旧物原价"])]
    ti["差额重算"] = (ti["新物出厂价"] - ti["旧物回收价"]).round(2)
    ti = ti.drop_duplicates()
    assert ti["门店代码"].isin(valid_stores).all(), "以旧换新门店代码未命中维表"
    ref["tables"]["trade_in"] = {"raw": raw_ti, "clean": int(len(ti))}
    ref["metrics"]["trade_in"] = {
        "clean_rows": int(len(ti)),
        "total_diff_recomputed": round(float(ti["差额重算"].sum()), 2),
        "top3_category": ti.groupby("品类")["差额重算"].sum().nlargest(3).round(2).to_dict(),
        "avg_weight": round(float(ti["重量"].mean()), 3),
    }

    ref["rules"] = {
        "pipeline": ["解析格式", "统一键与名称", "逻辑过滤", "金额补算", "删残缺行", "去重", "聚合"],
        "amount_rounding": "可见金额直接使用；金额为空时补算：数量 × 单价 × 折扣，四舍五入到分（round(x,2)），对账容差 0.01",
        "return_amount": "退货行金额为负，GMV = 有效行金额之和",
        "night_shift_hours": "夜班：工时 =（24:00 − 早班打卡）+（晚班打卡 − 00:00）",
        "attendance_hours": "普通班：工时 =（午休开始 − 早班）+（晚班 − 午休结束）；任一必要打卡缺失或倒挂则置空",
        "ad_row_unit": "一行 = 一次曝光事件；CTR = 点击/曝光；CVR = 购买/点击；曝光购买率 = 购买/曝光",
        "weather_snow": "降雪日以 降雪量 > 0 为准",
        "trade_in_diff": "换新差额以 新物出厂价 − 旧物回收价 重算为准",
        "guangdong_gap": "广东缺 2025-12-22 ~ 2025-12-31；跨省月度对比必须在共同完整日期上做",
        "column_note": "三省表列名一致但列序不同，必须按列名取值",
    }
    return ref


# ---------------------------------------------------------------- schema.md

def build_schema_md(stats, ref):
    lines = []
    add = lines.append
    add("# chartsource 数据字典与清洗规则")
    add("")
    add("> 由 `scripts/gen_chartsource.py` 自动生成（dataset_version=%d, seed=%d）。" %
        (DATASET_VERSION, SEED))
    add("> 编码 UTF-8 **无 BOM**、逗号分隔、行尾 `\\n`；读取用 `encoding='utf-8'`。")
    add("")
    add("## 1. 文件清单")
    add("")
    add("| 文件 | 原始行数 | 清洗后行数 |")
    add("|---|---|---|")
    for name, info in ref["tables"].items():
        rel = out_path(name + ".csv").relative_to(OUT).as_posix()
        add("| `%s` | %d | %s |" % (rel, info["raw"], info.get("clean", "—")))
    add("")
    add("## 2. 清洗流水线（顺序不可调换）")
    add("")
    add("1. 解析格式：金额去 `¥` / 千分位 / 空格；日期解析；门店代码 `upper + strip`；名称 `strip` + 全半角规范化")
    add("2. 逻辑过滤：数量为负且未标记退货 → 删除")
    add("3. 金额补算：金额为空且数量、单价齐全 → `数量 × 单价 × 折扣`，四舍五入到分（与 `round(x, 2)` 一致），对账容差 0.01")
    add("4. 删残缺行：金额或数量仍为空 → 删除")
    add("5. 去重：完全重复行 → 删除")
    add("6. 聚合：GMV = 有效行金额之和（退货为负）")
    add("")
    add("## 3. 脏数据清单（实测）")
    add("")
    for name, info in ref["tables"].items():
        if "dirty" not in info and name != "attendance":
            continue
        add("### %s" % name)
        add("")
        add("| 类型 | 条数 |")
        add("|---|---|")
        dirty = info.get("dirty", {})
        for k, v in dirty.items():
            add("| %s | %s |" % (k, v))
        add("")
    add("## 4. 字段字典")
    add("")
    for sid, title, header, note in FIELD_DOCS:
        add("### %s %s" % (sid, title))
        add("")
        add("| 列 | 说明 |")
        add("|---|---|")
        for col, desc in header:
            add("| `%s` | %s |" % (col, desc))
        if note:
            add("")
            add(note)
        add("")
    add("## 5. 基准值（生成期自检，仅供出题核对，**不是线上判分答案**）")
    add("")
    add("```json")
    add(json.dumps(ref["metrics"], ensure_ascii=False, indent=2))
    add("```")
    add("")
    add("## 6. 关联关系")
    add("")
    add("```")
    add("dim_stores.门店代码  ──< book_sales_*.门店代码")
    add("dim_stores.门店代码  ──< trade_in.门店代码")
    add("dim_employees.工号   ──< attendance.工号      # 维表多 3 人（离职）")
    add("weather / ads_funnel 为独立单表（weather 按 城市 + 日期 可挂销售表）")
    add("```")
    add("")
    return "\n".join(lines)


FIELD_DOCS = [
    ("4.1", "图书销售（三张，列名一致、列序不同）", [
        ("订单号", "`BJ`/`SH`/`GD` + 8 位序号，原始数据可能重复"),
        ("销售日期", "2023-01-01 ~ 2025-12-31；广东截止 2025-12-21"),
        ("门店代码", "`BJ-001` ~ `GD-010`，关联 dim_stores"),
        ("品类", "文学 / 计算机 / 少儿 / 经管 / 教育 / 生活"),
        ("书名", "三省共享 150 本 + 各省独有 100 本，书名全局唯一"),
        ("作者", "1–2 人，分号分隔"),
        ("出版社", "20 家"),
        ("数量", "正常 1–5；退货为 -1 ~ -3"),
        ("单价", "19.90 – 199.90"),
        ("折扣", "1.0 / 0.95 / 0.9 / 0.85 / 0.8 / 0.75"),
        ("金额", "正常 = 数量 × 单价 × 折扣；退货为负；可能为空或带 ¥"),
        ("渠道", "门店 / 线上"),
        ("是否退货", "0 / 1"),
    ], "**列序不同是设计**：必须按列名取值，不能按位置。"),
    ("4.2", "门店维度 dim_stores", [
        ("门店代码", "30 家，规范化后唯一"),
        ("门店名称", "城市 + 商圈 + 店"),
        ("城市", "北京 / 上海 / 广州 / 深圳 / 东莞 / 佛山 / 珠海 / 中山"),
        ("所属地区", "北京市 / 上海市 / 广东省（脏数据缺后缀）"),
        ("区域", "华北 / 华东 / 华南"),
        ("门店类型", "旗舰店 / 标准店 / 社区店"),
    ], "苏州、杭州不属于广东，已从门店中移除。"),
    ("4.3", "员工出勤 attendance", [
        ("日期", "2024-11-01 ~ 2025-01-20 的 50 个工作日（2000 行基线 + 40 行重复）"),
        ("工号", "E0001 ~ E0040（含空格脏数据）"),
        ("姓名", "—"),
        ("部门", "运营 / 技术 / 市场 / 人力 / 财务"),
        ("早班打卡", "普通班 08:40–09:12；夜班 21:40–22:20"),
        ("午休开始", "普通班 11:50–12:12；夜班为空"),
        ("午休结束", "普通班 12:58–13:28；夜班为空"),
        ("晚班打卡", "普通班 17:45–18:40；夜班为次日 05:20–06:20"),
        ("夜班", "0 / 1"),
        ("加班时长", "0 表示无加班；0.5 – 4.0 小时"),
    ], "工时：普通班 `(午休开始−早班)+(晚班−午休结束)`；夜班 `(24:00−早班)+(晚班)`；任一必要打卡缺失或倒挂 → 工时置空。"),
    ("4.4", "员工维度 dim_employees", [
        ("工号", "43 人：E0001–E0040 在职，E0041–E0043 离职"),
        ("姓名", "—"),
        ("部门", "含 2 行尾随空格"),
        ("职级", "P4 – P9"),
        ("入职日期", "2019 – 2024"),
    ], "维表比出勤表多 3 人，用于 left join 缺口练习。"),
    ("4.5", "天气 weather", [
        ("日期", "2024-01-01 ~ 2024-12-31"),
        ("城市", "北京 / 上海 / 广州（3 × 366 = 1098 行，2024 为闰年）"),
        ("最高温 / 最低温 / 平均温", "℃，−8.0 ~ 38.0"),
        ("风速", "m/s，0.3 – 9.5（1 行为 60 的越界值）"),
        ("降雨量", "mm，0 – 96（1 行为 -1）"),
        ("降雪量", "mm，0 – 14"),
        ("日照时数", "h，0 – 12.5"),
        ("日照强度", "W/m²，0 – 1050"),
        ("紫外线指数", "0 – 11"),
        ("冰雹", "0 / 1"),
        ("降雪日", "0 / 1（以 降雪量 > 0 为准，含 2 行矛盾）"),
    ], "北京有 3 段连续缺测（共 5 天），保留空值、不插值。"),
    ("4.6", "广告漏斗 ads_funnel", [
        ("曝光编号", "`V0000001`…，一行 = 一次曝光事件（主键）"),
        ("广告编号", "A0001 – A0120"),
        ("计划编号", "P001 – P020"),
        ("渠道", "朋友圈 / 短视频 / 搜索 / 开屏"),
        ("设备", "iOS / Android / PC"),
        ("用户编号", "U00001 – U08000，同一用户可多次曝光"),
        ("曝光时间", "YYYY-MM-DD HH:MM"),
        ("停留秒数", "0.5 – 45（含 -1 异常）"),
        ("是否点击", "0 / 1"),
        ("是否购买", "0 / 1（购买必然点击，除脏数据）"),
        ("订单金额", "仅购买行有值"),
    ], "CTR = 点击/曝光；CVR = 购买/点击；曝光购买率 = 购买/曝光。"),
    ("4.7", "以旧换新 trade_in", [
        ("订单号", "T000001 …，原始可能重复"),
        ("换新时间", "2023-01-01 ~ 2026-01-01"),
        ("门店代码", "复用 dim_stores"),
        ("品类", "手机 / 笔记本 / 平板 / 家电"),
        ("型号", "按品类限定"),
        ("重量", "kg，0.15 – 25（含空值）"),
        ("旧物原价", "元"),
        ("旧物回收价", "元（1% 行高于原价，删除）"),
        ("新物出厂价", "元"),
        ("换新差额", "正常 = 新物出厂价 − 旧物回收价；3% 行不符，以重算为准"),
    ], None),
]


def print_report(stats, ref):
    print("=" * 62)
    print("chartsource 生成完成  dataset_version=%d  seed=%d" % (DATASET_VERSION, SEED))
    print("=" * 62)
    for name, info in ref["tables"].items():
        clean = info.get("clean", "—")
        print("  %-26s raw=%-5s clean=%-5s" % (name + ".csv", info["raw"], clean))
    m = ref["metrics"]
    print("-" * 62)
    print("  图书 GMV:" + ", ".join("%s=%s" % (k, v) for k, v in m["book"]["gmv_by_province"].items()))
    print("  出勤平均工时: %.2f h；广告 CTR=%.2f%% CVR=%.2f%% 曝光购买率=%.2f%%" % (
        m["attendance"]["avg_hours"], m["ads"]["ctr"] * 100,
        m["ads"]["cvr_click_to_buy"] * 100, m["ads"]["purchase_rate_impression"] * 100))
    print("  以旧换新重算差额合计: %s" % m["trade_in"]["total_diff_recomputed"])
    print("=" * 62)


def main():
    if "--check" in sys.argv:
        ref = verify({"dataset_version": DATASET_VERSION, "seed": SEED})
        print(json.dumps({k: v for k, v in ref["tables"].items()}, ensure_ascii=False, indent=2))
        print("校验通过")
        return
    generate()


if __name__ == "__main__":
    main()
