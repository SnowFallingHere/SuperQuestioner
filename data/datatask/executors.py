# -*- coding: utf-8 -*-
"""数据实战 · 通用执行器
由 Catalog 选出的 spec 决定：读哪张表、清洗、按意图聚合，返回 (result, chart)。
同一意图只有一条代码路径，组合由 spec 驱动，不为每种组合写参考解。
"""
import re

import numpy as np
import pandas as pd
from collections import Counter

BASE = 'data/chartsource/'


# ---------------------------------------------------------------- 读取与清洗

def _read(path):
    return pd.read_csv(BASE + path, encoding='utf-8')


def _num(df, cols):
    for c in cols:
        if c in df.columns:
            df[c] = pd.to_numeric(df[c], errors='coerce')
    return df


def _parse_time(df, col):
    s = df[col].astype(str).str.strip().str.replace('.', '-', regex=False).str.replace('/', '-', regex=False)
    df[col] = pd.to_datetime(s, errors='coerce')
    return df


def _clean_weather(df):
    df = _parse_time(df, '日期')
    df = _num(df, ['最高温', '最低温', '平均温', '风速', '降雨量', '降雪量', '日照时数', '日照强度', '紫外线指数'])
    df.loc[df['降雨量'] < 0, '降雨量'] = float('nan')
    df.loc[df['风速'] > 40, '风速'] = float('nan')
    return df.dropna(subset=['日期'])


def _clean_ads(df):
    df = _parse_time(df, '曝光时间')
    df = _num(df, ['是否点击', '是否购买', '停留秒数', '订单金额'])
    df = df[~((df['是否购买'] == 1) & (df['是否点击'] == 0))]
    df = df[~((df['是否购买'] == 1) & df['订单金额'].isna())]
    df.loc[df['停留秒数'] < 0, '停留秒数'] = float('nan')
    return df.drop_duplicates()


def _clean_bookstore(df):
    df = _parse_time(df, '销售日期')
    df['门店代码'] = df['门店代码'].astype(str).str.strip().str.upper()
    df['金额'] = pd.to_numeric(
        df['金额'].astype(str).str.replace('¥', '', regex=False).str.replace(',', '', regex=False),
        errors='coerce')
    df = _num(df, ['数量', '单价', '折扣', '是否退货'])
    df = df[~((df['数量'] < 0) & (df['是否退货'] == 0))]
    df = df.dropna(subset=['金额'])
    return df.drop_duplicates()


def _clean_attendance(df):
    df = _parse_time(df, '日期')
    df['工号'] = df['工号'].astype(str).str.strip()
    df['部门'] = df['部门'].astype(str).str.strip()
    df = _num(df, ['夜班', '加班时长'])
    return df.drop_duplicates()


def _clean_trade(df):
    df = _parse_time(df, '换新时间')
    df['门店代码'] = df['门店代码'].astype(str).str.strip().str.upper()
    df = _num(df, ['重量', '旧物原价', '旧物回收价', '新物出厂价', '换新差额'])
    df = df[~(df['旧物回收价'] > df['旧物原价'])]
    return df.drop_duplicates()


def _clean_stores(df):
    df['门店代码'] = df['门店代码'].astype(str).str.strip().str.upper()
    for c in ['所属地区', '区域', '城市']:
        if c in df.columns:
            df[c] = df[c].astype(str).str.strip()
    df['所属地区'] = df['所属地区'].str.replace('省', '', regex=False).str.replace('市', '', regex=False)
    return df


def _clean_employees(df):
    df['工号'] = df['工号'].astype(str).str.strip()
    df['部门'] = df['部门'].astype(str).str.strip()
    return df


TABLES = {
    'weather': {'files': ['weather/weather.csv'], 'clean': _clean_weather},
    'ads': {'files': ['ads/ads_funnel.csv'], 'clean': _clean_ads},
    'bookstore': {'files': ['bookstore/book_sales_beijing.csv', 'bookstore/book_sales_shanghai.csv',
                            'bookstore/book_sales_guangdong.csv'], 'clean': _clean_bookstore},
    'attendance': {'files': ['attendance/attendance.csv'], 'clean': _clean_attendance},
    'trade': {'files': ['trade/trade_in.csv'], 'clean': _clean_trade},
    'dim_stores': {'files': ['bookstore/dim_stores.csv'], 'clean': _clean_stores},
    'dim_employees': {'files': ['attendance/dim_employees.csv'], 'clean': _clean_employees},
}

_CACHE = {}


def load(name):
    if name in _CACHE:
        return _CACHE[name]
    cfg = TABLES[name]
    frames = [_read(f) for f in cfg['files']]
    df = pd.concat(frames, ignore_index=True) if len(frames) > 1 else frames[0]
    df = cfg['clean'](df)
    _CACHE[name] = df
    return df


# ---------------------------------------------------------------- 清洗专项
# 每条规则是「题目里的一句话 + 一段可执行代码」，期望结果就是按顺序把这些代码跑一遍。
# 判分只看清洗后的表，不检查学员用了哪些 API。

CLEAN = {
    'weather': [
        {'key': 'rain', 'text': '降雨量为负属于录入错误，置为空值', 'apis': ['to_numeric', 'loc'],
         'code': ["df['降雨量'] = pd.to_numeric(df['降雨量'], errors='coerce')",
                  "df.loc[df['降雨量'] < 0, '降雨量'] = None"]},
        {'key': 'wind', 'text': '风速超过 40 属于异常录入，置为空值', 'apis': ['to_numeric', 'loc'],
         'code': ["df['风速'] = pd.to_numeric(df['风速'], errors='coerce')",
                  "df.loc[df['风速'] > 40, '风速'] = None"]},
        {'key': 'snow', 'text': '降雪日为 1 但没有降雪量的记录，把降雪日改回 0', 'apis': ['loc'],
         'code': ["df.loc[(df['降雪日'] == 1) & (df['降雪量'] == 0), '降雪日'] = 0"]},
    ],
    'ads': [
        {'key': 'contradict', 'text': '「购买但未点击」的矛盾行需要删除', 'apis': ['to_numeric', 'isin'],
         'code': ["df['是否点击'] = pd.to_numeric(df['是否点击'], errors='coerce')",
                  "df['是否购买'] = pd.to_numeric(df['是否购买'], errors='coerce')",
                  "df = df[~((df['是否购买'] == 1) & (df['是否点击'] == 0))]"]},
        {'key': 'nopay', 'text': '标记了购买但订单金额为空的记录需要删除', 'apis': ['to_numeric', 'isna'],
         'code': ["df['是否购买'] = pd.to_numeric(df['是否购买'], errors='coerce')",
                  "df['订单金额'] = pd.to_numeric(df['订单金额'], errors='coerce')",
                  "df = df[~((df['是否购买'] == 1) & df['订单金额'].isna())]"]},
        {'key': 'stay', 'text': '停留秒数为负属于异常，置为空值', 'apis': ['to_numeric', 'loc'],
         'code': ["df['停留秒数'] = pd.to_numeric(df['停留秒数'], errors='coerce')",
                  "df.loc[df['停留秒数'] < 0, '停留秒数'] = None"]},
        {'key': 'dedup', 'text': '完全重复的行需要去重', 'apis': ['drop_duplicates'],
         'code': ['df = df.drop_duplicates()']},
    ],
    'bookstore': [
        {'key': 'time', 'text': '销售日期混用了「.」和「/」分隔符，解析成日期时间', 'apis': ['to_datetime'],
         'code': ["df['销售日期'] = pd.to_datetime(df['销售日期'].astype(str).str.replace('.', '-', regex=False).str.replace('/', '-', regex=False), errors='coerce')"]},
        {'key': 'code', 'text': '门店代码大小写与前后空格不一致，统一成大写去空格', 'apis': ['str.strip', 'str.upper'],
         'code': ["df['门店代码'] = df['门店代码'].astype(str).str.strip().str.upper()"]},
        {'key': 'book', 'text': '书名前后有多余空格，去掉首尾空格', 'apis': ['str.strip'],
         'code': ["df['书名'] = df['书名'].astype(str).str.strip()"]},
        {'key': 'amount', 'text': '金额列带「¥」与千分位逗号，去掉后转成数值', 'apis': ['str.replace', 'to_numeric'],
         'code': ["df['金额'] = pd.to_numeric(df['金额'].astype(str).str.replace('¥', '', regex=False).str.replace(',', '', regex=False), errors='coerce')"]},
        {'key': 'fill', 'text': '金额为空但数量、单价、折扣齐全的行，按「数量 × 单价 × 折扣」补齐金额（保留 2 位小数）', 'apis': ['fillna', 'round'],
         'code': ["df['数量'] = pd.to_numeric(df['数量'], errors='coerce')",
                  "df['单价'] = pd.to_numeric(df['单价'], errors='coerce')",
                  "df['折扣'] = pd.to_numeric(df['折扣'], errors='coerce')",
                  "df['金额'] = df['金额'].fillna((df['数量'] * df['单价'] * df['折扣']).round(2))"]},
        {'key': 'neg', 'text': '数量为负且未标记退货的行属于错误记录，删除', 'apis': ['to_numeric', 'isin'],
         'code': ["df['数量'] = pd.to_numeric(df['数量'], errors='coerce')",
                  "df = df[~((df['数量'] < 0) & (df['是否退货'] == 0))]"]},
        {'key': 'dropna', 'text': '金额或数量仍然为空的残缺行，删除', 'apis': ['dropna'],
         'code': ["df = df.dropna(subset=['金额', '数量'])"]},
        {'key': 'dedup', 'text': '完全重复的行需要去重', 'apis': ['drop_duplicates'],
         'code': ['df = df.drop_duplicates()']},
    ],
    'attendance': [
        {'key': 'emp', 'text': '工号前后有多余空格，去掉首尾空格', 'apis': ['str.strip'],
         'code': ["df['工号'] = df['工号'].astype(str).str.strip()"]},
        {'key': 'clock', 'text': '早班打卡时间缺少前导零（如 9:08），补成两位小时（09:08）', 'apis': ['apply', 'zfill'],
         'code': ["df['早班打卡'] = df['早班打卡'].apply(lambda x: x.strip().zfill(5) if isinstance(x, str) else x)"]},
        {'key': 'dedup', 'text': '完全重复的行需要去重', 'apis': ['drop_duplicates'],
         'code': ['df = df.drop_duplicates()']},
    ],
    'trade': [
        {'key': 'time', 'text': '换新时间混用了「.」和「/」分隔符且缺前导零，解析成日期时间', 'apis': ['to_datetime'],
         'code': ["df['换新时间'] = pd.to_datetime(df['换新时间'].astype(str).str.replace('.', '-', regex=False).str.replace('/', '-', regex=False), errors='coerce')"]},
        {'key': 'code', 'text': '门店代码大小写与前后空格不一致，统一成大写去空格', 'apis': ['str.strip', 'str.upper'],
         'code': ["df['门店代码'] = df['门店代码'].astype(str).str.strip().str.upper()"]},
        {'key': 'price', 'text': '旧物回收价高于旧物原价的行属于录入错误，删除', 'apis': ['isin'],
         'code': ["df = df[~(df['旧物回收价'] > df['旧物原价'])]"]},
        {'key': 'weight', 'text': '重量缺失的行无法计算，删除', 'apis': ['dropna'],
         'code': ["df = df.dropna(subset=['重量'])"]},
        {'key': 'dedup', 'text': '完全重复的行需要去重', 'apis': ['drop_duplicates'],
         'code': ['df = df.drop_duplicates()']},
    ],
}


def _read_raw(table):
    files = FILES[table]
    frames = [_read(f) for f in files]
    return pd.concat(frames, ignore_index=True) if len(frames) > 1 else frames[0]


def _rules_of(table, keys):
    keys = keys or []
    return [r for r in CLEAN.get(table, []) if r['key'] in keys]


def clean_expected(spec):
    ns = {'pd': pd, 'df': _read_raw(spec['table'])}
    for rule in _rules_of(spec['table'], spec.get('rules')):
        for line in rule['code']:
            exec(line, ns)
    return ns['df']


def table_expected(spec):
    """表格类任务（清洗 clean / 预处理 prep）的期望结果。"""
    if spec.get('intent') == 'prep':
        return prep_expected(spec)
    return clean_expected(spec)


def clean_solution(spec):
    L = ['import pandas as pd', '']
    L += _read_lines(spec['table'])
    L.append('')
    for rule in _rules_of(spec['table'], spec.get('rules')):
        L.append('# ' + rule['text'])
        L += rule['code']
    L.append('')
    L.append('result = df')
    return '\n'.join(L) + '\n'


def clean_apis(spec):
    out = []
    for rule in _rules_of(spec['table'], spec.get('rules')):
        for a in rule['apis']:
            if a not in out:
                out.append(a)
    return out[:9]


def _cell_sig(v):
    if v is None:
        return ('na',)
    if isinstance(v, str):
        return ('na',) if v.strip().lower() in ('', 'nan', 'none', 'nat') else ('s', v)
    if isinstance(v, pd.Timestamp):
        return ('t', v.strftime('%Y-%m-%d %H:%M:%S'))
    if isinstance(v, (bool, np.bool_)):
        return ('n', 1 if v else 0)
    if isinstance(v, (int, float, np.integer, np.floating)):
        f = float(v)
        return ('n', round(f, 2)) if f == f else ('na',)
    try:
        if pd.isna(v):
            return ('na',)
    except Exception:
        pass
    return ('s', str(v))


def _same_cell(a, b):
    sa, sb = _cell_sig(a), _cell_sig(b)
    if sa[0] != sb[0]:
        return False
    if sa[0] == 'na':
        return True
    if sa[0] == 'n':
        return abs(float(sa[1]) - float(sb[1])) <= 0.02
    return sa[1] == sb[1]


def clean_check(spec, got):
    keys = ['c1', 'c2', 'c3', 'c4', 'c5']

    def fail_all(msg):
        return {k: {'ok': False, 'detail': msg} for k in keys}

    if not isinstance(got, pd.DataFrame):
        return fail_all('result 需要是处理后的 DataFrame（当前是 %s）' % type(got).__name__)
    exp = table_expected(spec)
    out = {}
    col_e = [str(c) for c in exp.columns]
    col_g = [str(c) for c in got.columns]
    out['c1'] = {'ok': col_e == col_g, 'detail': '' if col_e == col_g else
                 '列不一致：期望 [%s]，实际 [%s]' % (', '.join(col_e), ', '.join(col_g))}
    out['c2'] = {'ok': len(got) == len(exp), 'detail': '' if len(got) == len(exp) else
                 '行数不一致：期望 %d 行，实际 %d 行' % (len(exp), len(got))}
    if not out['c1']['ok']:
        for k in ('c3', 'c4', 'c5'):
            out[k] = {'ok': False, 'detail': '列名不一致，先对齐列名与列顺序'}
        return out

    rows_e = list(exp.itertuples(index=False, name=None))
    rows_g = list(got.itertuples(index=False, name=None))
    first_bad = None
    for i in range(min(len(rows_e), len(rows_g))):
        if not all(_same_cell(a, b) for a, b in zip(rows_e[i], rows_g[i])):
            first_bad = i
            break
    if first_bad is None and len(rows_e) == len(rows_g):
        out['c3'] = {'ok': True, 'detail': ''}
    elif first_bad is not None and len(rows_e) == len(rows_g):
        # 只是行顺序不同也算通过（不强制排序方式）
        ce = Counter(tuple(_cell_sig(v) for v in r) for r in rows_e)
        cg = Counter(tuple(_cell_sig(v) for v in r) for r in rows_g)
        if ce == cg:
            out['c3'] = {'ok': True, 'detail': ''}
        else:
            e_row, g_row = rows_e[first_bad], rows_g[first_bad]
            col = col_e[0]
            for j, (a, b) in enumerate(zip(e_row, g_row)):
                if not _same_cell(a, b):
                    col = col_e[j]
                    break
            out['c3'] = {'ok': False, 'detail': '第 %d 行「%s」：期望 %s，实际 %s'
                         % (first_bad + 1, col, _show(e_row[col_e.index(col)]), _show(g_row[col_e.index(col)]))}
    elif first_bad is None:
        out['c3'] = {'ok': False, 'detail': '行数不一致：期望 %d 行，实际 %d 行' % (len(rows_e), len(rows_g))}
    else:
        e_row, g_row = rows_e[first_bad], rows_g[first_bad]
        col = col_e[0]
        for j, (a, b) in enumerate(zip(e_row, g_row)):
            if not _same_cell(a, b):
                col = col_e[j]
                break
        out['c3'] = {'ok': False, 'detail': '第 %d 行「%s」：期望 %s，实际 %s'
                     % (first_bad + 1, col, _show(e_row[col_e.index(col)]), _show(g_row[col_e.index(col)]))}

    na_e = exp.isna().sum()
    na_g = got.isna().sum()
    bad = [c for c in col_e if int(na_e.get(c, -1)) != int(na_g.get(c, -1))]
    out['c4'] = {'ok': not bad, 'detail': '' if not bad else
                 '缺失值数量不一致：' + '；'.join('「%s」期望 %d 实际 %d' % (c, na_e.get(c, 0), na_g.get(c, 0)) for c in bad[:3])}

    num_e = exp.select_dtypes('number')
    num_g = got.select_dtypes('number')
    bad_sum = []
    for c in num_e.columns:
        if c not in num_g.columns:
            bad_sum.append('「%s」缺少数值列' % c)
            continue
        a, b = float(num_e[c].sum()), float(num_g[c].sum())
        if abs(a - b) > 0.05:
            bad_sum.append('「%s」期望 %s 实际 %s' % (c, round(a, 2), round(b, 2)))
    out['c5'] = {'ok': not bad_sum, 'detail': '' if not bad_sum else '合计不一致：' + '；'.join(bad_sum[:3])}
    return out


def _show(v):
    if isinstance(v, pd.Timestamp):
        return v.strftime('%Y-%m-%d %H:%M:%S')
    try:
        if v is None or pd.isna(v):
            return '空值'
    except Exception:
        pass
    if isinstance(v, float):
        return str(round(v, 4))
    return str(v)


# ---------------------------------------------------------------- 工具

def _filter(df, flt):
    if not flt:
        return df
    col, op, val = flt.get('field'), flt.get('op'), flt.get('value')
    if col not in df.columns:
        return df
    s = df[col]
    if op == '==':
        # 与参考解 df[df[col] == val] 保持一致（清洗后的表维度已去空格）
        return df[s.astype(str) == str(val)]
    if op == '!=':
        return df[s.astype(str) != str(val)]
    if op == '>':
        return df[pd.to_numeric(s, errors='coerce') > float(val)]
    if op == '>=':
        return df[pd.to_numeric(s, errors='coerce') >= float(val)]
    if op == 'between':
        v = pd.to_numeric(s, errors='coerce')
        return df[(v >= float(val[0])) & (v <= float(val[1]))]
    return df


def _agg(series, how):
    if how == 'sum':
        return series.sum()
    if how == 'mean':
        return series.mean()
    if how == 'max':
        return series.max()
    if how == 'min':
        return series.min()
    if how == 'count':
        return series.count()
    if how == 'nunique':
        return series.nunique()
    return series.sum()


def _grain(series, grain):
    if grain == 'day':
        return series.dt.strftime('%Y-%m-%d')
    if grain == 'month':
        return series.dt.strftime('%Y-%m')
    if grain == 'quarter':
        return series.dt.year.astype(str) + 'Q' + series.dt.quarter.astype(str)
    return series.dt.strftime('%Y-%m-%d')


def _round(v, nd=2):
    try:
        return round(float(v), nd)
    except Exception:
        return v


def _maybe_join(df, spec):
    join = spec.get('join')
    if not join:
        return df
    dim = load(join['dim'])
    key = join['key']
    if key not in df.columns or key not in dim.columns:
        raise ValueError('关联键不存在：' + key)
    keep = [key, join['field']]
    return df.merge(dim[keep].drop_duplicates(subset=[key]), on=key, how='left')


# ---------------------------------------------------------------- 各意图执行器

def _base_df(spec):
    """raw=True：入门可视化直接基于原始表（不做清洗）；否则用清洗后的表。"""
    if spec.get('raw'):
        return _read_raw(spec['table']).copy()
    return load(spec['table']).copy()


def run_trend(spec):
    df = _base_df(spec)
    if spec.get('raw'):
        df[spec['time']] = pd.to_datetime(df[spec['time']])
    df = _filter(df, spec.get('filter'))
    df = df.dropna(subset=[spec['time'], spec['measure']])
    tcol = {'day': '日期', 'month': '月份', 'quarter': '季度'}.get(spec.get('grain', 'month'), '月份')
    df[tcol] = _grain(df[spec['time']], spec.get('grain', 'month'))
    split = spec.get('split') or []
    if split:
        wide = df.pivot_table(index=tcol, columns=split[0], values=spec['measure'],
                              aggfunc=spec['agg']).sort_index()
        if spec['agg'] in ('sum', 'count'):
            wide = wide.fillna(0)
        else:
            wide = wide.dropna()
        wide = wide.iloc[:, :3].round(2).reset_index()
        result = wide
        series = [{'name': str(c), 'data': wide[c].round(2).tolist()} for c in wide.columns if c != tcol]
    else:
        g = df.groupby(tcol, as_index=False)[spec['measure']].agg(spec['agg'])
        result = g.rename(columns={spec['measure']: '值'}).round(2)
        result = result.sort_values(tcol).reset_index(drop=True)
        series = [{'name': spec['measure'], 'data': result['值'].round(2).tolist()}]
    chart = {'type': 'line', 'x': result[tcol].astype(str).tolist(), 'series': series}
    return result, chart


def run_compare(spec):
    df = _base_df(spec)
    df = _filter(df, spec.get('filter'))
    df = _maybe_join(df, spec)
    dims = spec['dims']
    measures = spec['measures']
    g = df.groupby(dims, as_index=False).agg(
        {m['field']: m['agg'] for m in measures})
    rename = {}
    for m in measures:
        rename[m['field']] = m.get('label') or (m['field'] + '_' + m['agg'])
    g = g.rename(columns=rename)
    value_cols = [rename[m['field']] for m in measures]
    g = g.dropna(subset=value_cols)
    if len(g) > 12:
        g = g.sort_values(value_cols[0], ascending=False).head(12)
    result = g.round(2).reset_index(drop=True)
    series = [{'name': c, 'data': result[c].round(2).tolist()} for c in value_cols]
    chart = {'type': 'bar', 'x': result[dims[0]].astype(str).tolist(), 'series': series}
    return result, chart


def run_share(spec):
    df = _base_df(spec)
    df = _filter(df, spec.get('filter'))
    df = _maybe_join(df, spec)
    dim = spec['dims'][0]
    m = spec['measures'][0]
    g = df.groupby(dim, as_index=False)[m['field']].agg(m['agg']).round(2)
    g = g.sort_values(m['field'], ascending=False).reset_index(drop=True)
    result = g.rename(columns={m['field']: '值'})
    chart = {'type': 'pie', 'data': [{'name': str(r[dim]), 'value': r['值']}
                                     for _, r in result.iterrows()]}
    return result, chart


def run_filter(spec):
    df = _base_df(spec)
    flt = spec.get('filter')
    if not flt:
        raise ValueError('筛选意图缺少条件')
    df = _filter(df, flt)
    df = _maybe_join(df, spec)
    dim = spec['dims'][0]
    m = spec['measures'][0]
    g = df.groupby(dim, as_index=False)[m['field']].agg(m['agg'])
    g = g.dropna(subset=[m['field']]).sort_values(m['field'], ascending=False)
    n = int(spec.get('topN') or 3)
    result = g.head(n).round(2).reset_index(drop=True)
    result = result.rename(columns={m['field']: '值'})
    chart = {'type': 'bar', 'x': result[dim].astype(str).tolist(),
             'series': [{'name': '值', 'data': result['值'].round(2).tolist()}]}
    return result, chart


def run_join(spec):
    df = _base_df(spec)
    df = _filter(df, spec.get('filter'))
    df = _maybe_join(df, spec)
    dim = spec['join']['field']
    m = spec['measures'][0]
    g = df.groupby(dim, as_index=False)[m['field']].agg(m['agg']).dropna(subset=[m['field']])
    g = g.sort_values(m['field'], ascending=False).round(2).reset_index(drop=True)
    result = g.rename(columns={m['field']: '值'})
    chart = {'type': 'bar', 'x': result[dim].astype(str).tolist(),
             'series': [{'name': '值', 'data': result['值'].round(2).tolist()}]}
    return result, chart


def run_relation(spec):
    df = _base_df(spec)
    df = _filter(df, spec.get('filter'))
    x, y = spec['x'], spec['y']
    sub = df.dropna(subset=[x, y])
    if len(sub) < 10:
        raise ValueError('散点样本不足')
    corr = round(float(sub[x].corr(sub[y])), 4)
    result = pd.DataFrame([{'样本数': int(len(sub)), '相关系数': corr}], columns=['样本数', '相关系数'])
    points = [[_round(a), _round(b)] for a, b in zip(sub[x].tolist(), sub[y].tolist())]
    chart = {'type': 'scatter', 'data': points, 'xLabel': x, 'yLabel': y}
    return result, chart


def run_quick(spec):
    """基础小练：几行代码就能完成的小任务（改名/筛选/计数 + 小图）。"""
    df = _read_raw(spec['table']).copy()
    op = spec['op']
    dim = spec['dim']
    topN = int(spec.get('topN') or 3)
    if op == 'rename_top':
        new = spec['newName']
        df = df.rename(columns={spec['measure']: new})
        g = df.groupby(dim, as_index=False)[new].agg(spec.get('agg', 'sum')).dropna(subset=[new])
        result = g.sort_values(new, ascending=False).head(topN).round(2).reset_index(drop=True)
        value_col = new
    elif op == 'filter_bar':
        sub = _filter(df, spec['filter'])
        m = spec['measure']
        g = sub.groupby(dim, as_index=False)[m].agg(spec.get('agg', 'sum')).dropna(subset=[m])
        result = g.sort_values(m, ascending=False).head(topN).round(2).reset_index(drop=True)
        value_col = m
    else:  # count_pie
        counts = df[dim].value_counts().reset_index()
        counts.columns = [dim, '数量']
        result = counts.head(topN)
        value_col = '数量'
    ctype = spec.get('chartType') or ('pie' if op == 'count_pie' else 'bar')
    if ctype == 'pie':
        chart = {'type': 'pie', 'data': [{'name': str(r[dim]), 'value': _round(r[value_col], 2)}
                                         for _, r in result.iterrows()]}
    else:
        chart = {'type': ctype, 'x': result[dim].astype(str).tolist(),
                 'series': [{'name': value_col, 'data': [_round(v, 2) for v in result[value_col].tolist()]}]}
    return result, chart


# ---------------------------------------------------------------- 数据预处理（prep）
# 操作作用在"原始单表"上；catalog 侧按难度挑 op，.str.* 只在困难档出现。

PREP_SRC = {
    'weather': 'weather/weather.csv',
    'ads': 'ads/ads_funnel.csv',
    'trade': 'trade/trade_in.csv',
    'attendance': 'attendance/attendance.csv',
    'book_bj': 'bookstore/book_sales_beijing.csv',
}


def _prep_filter(df, f, cmp, val):
    if cmp == '==':
        return df[df[f] == val]
    if cmp == '!=':
        return df[df[f] != val]
    if cmp == '>':
        return df[df[f] > val]
    if cmp == '>=':
        return df[df[f] >= val]
    if cmp == '<':
        return df[df[f] < val]
    if cmp == '<=':
        return df[df[f] <= val]
    return df


def _prep_apply(df, o):
    kind = o['kind']
    f = o.get('field')
    if kind == 'dedup':
        return df.drop_duplicates()
    if kind == 'dropna':
        return df.dropna(subset=[f])
    if kind == 'fillna_mean':
        df[f] = df[f].fillna(df[f].mean().round(2))
        return df
    if kind == 'fillna_value':
        df[f] = df[f].fillna(o.get('value'))
        return df
    if kind == 'fillna_group':
        g = o['group']
        df[f] = df[f].fillna(df.groupby(g)[f].transform('mean').round(2))
        return df
    if kind == 'sort_top':
        return df.sort_values(f, ascending=False).head(int(o['n'])).reset_index(drop=True)
    if kind == 'filter':
        return _prep_filter(df, f, o.get('cmp'), o.get('value'))
    if kind == 'filter_sort':
        df = _prep_filter(df, f, o.get('cmp'), o.get('value'))
        return df.sort_values(o['sort'], ascending=False).head(int(o['n'])).reset_index(drop=True)
    if kind == 'new_col':
        if o.get('how') == 'mul':
            df[o['name']] = (df[o['a']] * df[o['b']]).round(2)
        else:
            df[o['name']] = (df[o['a']] - df[o['b']]).round(2)
        return df
    if kind == 'rename':
        return df.rename(columns={f: o['to']})
    if kind == 'normalize':
        s = df[f]
        df[o['name']] = ((s - s.min()) / (s.max() - s.min())).round(4)
        return df
    if kind == 'standardize':
        s = df[f]
        df[o['name']] = ((s - s.mean()) / s.std()).round(4)
        return df
    if kind == 'cut':
        df[o['name']] = pd.cut(df[f], bins=o['bins'], labels=o['labels'])
        return df
    if kind == 'map_values':
        df[f] = df[f].map(o['mapping'])
        return df
    if kind == 'get_dummies':
        return pd.get_dummies(df, columns=[f])
    if kind == 'str_strip':
        df[f] = df[f].str.strip()
        return df
    if kind == 'str_upper':
        df[f] = df[f].str.strip().str.upper()
        return df
    if kind == 'to_numeric_clean':
        df[f] = pd.to_numeric(
            df[f].astype(str).str.replace('¥', '', regex=False).str.replace(',', '', regex=False),
            errors='coerce')
        return df
    raise ValueError('未知预处理操作：' + str(kind))


def prep_expected(spec):
    df = _read(PREP_SRC[spec['table']])
    for o in spec.get('ops', []):
        df = _prep_apply(df, o)
    return df


def _prep_code(o):
    kind = o['kind']
    f = o.get('field', '')
    if kind == 'dedup':
        return ['df = df.drop_duplicates()']
    if kind == 'dropna':
        return ["df = df.dropna(subset=['%s'])" % f]
    if kind == 'fillna_mean':
        return ["df['%s'] = df['%s'].fillna(df['%s'].mean().round(2))" % (f, f, f)]
    if kind == 'fillna_value':
        return ["df['%s'] = df['%s'].fillna(%s)" % (f, f, o.get('value'))]
    if kind == 'fillna_group':
        g = o['group']
        return ["df['%s'] = df['%s'].fillna(df.groupby('%s')['%s'].transform('mean').round(2))" % (f, f, g, f)]
    if kind == 'sort_top':
        return ["df = df.sort_values('%s', ascending=False).head(%d).reset_index(drop=True)"
                % (f, int(o['n']))]
    if kind == 'filter':
        return ["df = df[df['%s'] %s %s]" % (f, o['cmp'], o['value'])]
    if kind == 'filter_sort':
        return ["df = df[df['%s'] %s %s]" % (f, o['cmp'], o['value']),
                "df = df.sort_values('%s', ascending=False).head(%d).reset_index(drop=True)"
                % (o['sort'], int(o['n']))]
    if kind == 'new_col':
        opstr = '*' if o.get('how') == 'mul' else '-'
        return ["df['%s'] = (df['%s'] %s df['%s']).round(2)" % (o['name'], o['a'], opstr, o['b'])]
    if kind == 'rename':
        return ["df = df.rename(columns={'%s': '%s'})" % (f, o['to'])]
    if kind == 'normalize':
        return ["df['%s'] = ((df['%s'] - df['%s'].min()) / (df['%s'].max() - df['%s'].min())).round(4)"
                % (o['name'], f, f, f, f)]
    if kind == 'standardize':
        return ["df['%s'] = ((df['%s'] - df['%s'].mean()) / df['%s'].std()).round(4)"
                % (o['name'], f, f, f)]
    if kind == 'cut':
        bins = ', '.join(str(b) for b in o['bins'])
        labels = ', '.join("'%s'" % x for x in o['labels'])
        return ["df['%s'] = pd.cut(df['%s'], bins=[%s], labels=[%s])" % (o['name'], f, bins, labels)]
    if kind == 'map_values':
        pairs = ', '.join("'%s': %s" % (k, v) for k, v in o['mapping'].items())
        return ["df['%s'] = df['%s'].map({%s})" % (f, f, pairs)]
    if kind == 'get_dummies':
        return ["df = pd.get_dummies(df, columns=['%s'])" % f]
    if kind == 'str_strip':
        return ["df['%s'] = df['%s'].str.strip()" % (f, f)]
    if kind == 'str_upper':
        return ["df['%s'] = df['%s'].str.strip().str.upper()" % (f, f)]
    if kind == 'to_numeric_clean':
        return ["df['%s'] = pd.to_numeric(df['%s'].astype(str).str.replace('¥', '', regex=False)"
                ".str.replace(',', '', regex=False), errors='coerce')" % (f, f)]
    raise ValueError('未知预处理操作：' + str(kind))


def prep_solution(spec):
    L = ['import pandas as pd', '']
    L.append("df = pd.read_csv('data/chartsource/%s')" % PREP_SRC[spec['table']])
    L.append('')
    for o in spec.get('ops', []):
        L += _prep_code(o)
    L.append('')
    L.append('result = df')
    return '\n'.join(L) + '\n'


def prep_apis(spec):
    L = []
    for o in spec.get('ops', []):
        k = o['kind']
        if k == 'dedup':
            L.append('drop_duplicates')
        elif k == 'dropna':
            L.append('dropna')
        elif k == 'fillna_mean':
            L += ['fillna', 'mean']
        elif k == 'fillna_value':
            L.append('fillna')
        elif k == 'fillna_group':
            L += ['fillna', 'groupby', 'transform']
        elif k in ('sort_top', 'filter_sort'):
            L += ['sort_values', 'head', 'reset_index']
        elif k == 'new_col':
            L.append('round')
        elif k == 'rename':
            L.append('rename')
        elif k == 'normalize':
            L += ['min', 'max']
        elif k == 'standardize':
            L += ['mean', 'std']
        elif k == 'cut':
            L.append('cut')
        elif k == 'map_values':
            L.append('map')
        elif k == 'get_dummies':
            L.append('get_dummies')
        elif k == 'str_strip':
            L.append('str.strip')
        elif k == 'str_upper':
            L.append('str.upper')
        elif k == 'to_numeric_clean':
            L += ['str.replace', 'to_numeric']
    seen, out = set(), []
    for t in L:
        if t not in seen:
            seen.add(t)
            out.append(t)
    return out[:9]


# ---------------------------------------------------------------- 全流程（flow）
# 读入 → 按规则清洗 → 聚合 → 画图；难度越高清洗规则越多、图表越复杂。

def run_flow(spec):
    df = clean_expected({'table': spec['table'], 'rules': spec.get('rules')}).copy()
    df = _filter(df, spec.get('filter'))
    df = _maybe_join(df, spec)
    dim = spec['dims'][0]
    m = spec['measure']
    agg = spec.get('agg', 'sum')
    g = df.groupby(dim, as_index=False)[m].agg(agg)
    g = g.dropna(subset=[m]).sort_values(m, ascending=False)
    if spec.get('topN'):
        g = g.head(int(spec['topN']))
    result = g.round(2).reset_index(drop=True).rename(columns={m: '值'})
    ctype = spec.get('chartType') or 'bar'
    if ctype == 'pie':
        chart = {'type': 'pie', 'data': [{'name': str(r[dim]), 'value': _round(r['值'], 2)}
                                         for _, r in result.iterrows()]}
    else:
        chart = {'type': ctype, 'x': result[dim].astype(str).tolist(),
                 'series': [{'name': '值', 'data': result['值'].round(2).tolist()}]}
    return result, chart


def flow_solution(spec):
    L = ['import pandas as pd', '']
    L += _read_lines(spec['table'])
    L.append('')
    seen_lines = set()
    for rule in _rules_of(spec['table'], spec.get('rules')):
        L.append('# ' + rule['text'])
        for ln in rule['code']:
            if ln in seen_lines:
                continue
            seen_lines.add(ln)
            L.append(ln)
    L.append('')
    L += _filter_line(spec)
    L += _join_lines(spec)
    dim = spec['dims'][0]
    m = spec['measure']
    agg = spec.get('agg', 'sum')
    topN = spec.get('topN')
    L.append("g = df.groupby('%s', as_index=False)['%s'].%s()" % (dim, m, agg))
    L.append("g = g.dropna(subset=['%s']).sort_values('%s', ascending=False)" % (m, m))
    if topN:
        L.append("result = g.head(%d).round(2).reset_index(drop=True).rename(columns={'%s': '值'})"
                 % (int(topN), m))
    else:
        L.append("result = g.round(2).reset_index(drop=True).rename(columns={'%s': '值'})" % m)
    ctype = spec.get('chartType') or 'bar'
    if spec.get('lib') == 'pyecharts':
        cls = {'bar': 'Bar', 'pie': 'Pie'}[ctype]
        L.append('from pyecharts.charts import %s' % cls)
        L.append('chart = %s()' % cls)
        if ctype == 'pie':
            L.append("chart.add('', [(str(n), round(float(v), 2)) "
                     "for n, v in zip(result['%s'], result['值'])])" % dim)
        else:
            L.append("chart.add_xaxis(result['%s'].astype(str).tolist())" % dim)
            L.append("chart.add_yaxis('值', result['值'].round(2).tolist())")
            if spec.get('extra') == 'zoom':
                L.append('from pyecharts import options as opts')
                L.append("chart.set_global_opts(datazoom_opts=[opts.DataZoomOpts(type_='slider', xaxis_index=[0]), "
                         "opts.DataZoomOpts(type_='inside', xaxis_index=[0])])")
    elif _html_solution(spec) is not None:
        # ECharts 题：可视化写在 index.html 里，Python 只负责产出 result
        return '\n'.join(L) + '\n'
    else:
        L.append('option = {')
        if ctype == 'pie':
            L.append("    'series': [{'type': 'pie', 'data': [{'name': str(n), 'value': v}")
            L.append("               for n, v in zip(result['%s'], result['值'])]}]," % dim)
        else:
            L.append("    'xAxis': {'type': 'category', 'data': result['%s'].astype(str).tolist()}," % dim)
            L.append("    'yAxis': {'type': 'value'},")
            L.append("    'series': [{'type': '%s', 'name': '值', 'data': result['值'].round(2).tolist()}]," % ctype)
            if spec.get('extra') == 'zoom':
                L.append("    'dataZoom': [{'type': 'slider'}, {'type': 'inside'}],")
        L.append('}')
    return '\n'.join(L) + '\n'


def flow_apis(spec):
    L = []
    for rule in _rules_of(spec['table'], spec.get('rules')):
        for a in rule['apis']:
            if a not in L:
                L.append(a)
    L += ['groupby', 'sort_values']
    if spec.get('topN'):
        L.append('head')
    if spec.get('join'):
        L.append('merge')
    L.append('round')
    ctype = spec.get('chartType') or 'bar'
    if spec.get('lib') == 'pyecharts':
        L.append({'bar': 'Bar', 'pie': 'Pie'}[ctype])
        if ctype == 'pie':
            L.append('add')
        else:
            L += ['add_xaxis', 'add_yaxis']
    else:
        L += ['echarts.init', 'setOption']
    seen, out = set(), []
    for t in L:
        if t not in seen:
            seen.add(t)
            out.append(t)
    return out[:9]


EXECUTORS = {
    'trend': run_trend,
    'compare': run_compare,
    'share': run_share,
    'filter': run_filter,
    'join': run_join,
    'relation': run_relation,
    'quick': run_quick,
    'flow': run_flow,
}


# ---------------------------------------------------------------- 步骤教学（step_info）
# 参考解是模板生成的，所以"为什么这么做"也能按行模板产出。
# 每条规则 = (行首正则, 说明)。说明里的 %s 依次引用正则捕获组。
# 规则按顺序匹配，越具体越靠前；未命中的行（import/空行/延续行）不带 why。

STEP_WHYS = [
    # ---- 读入
    (r"^df = pd\.concat\(\[pd\.read_csv\(f\) for f in \[",
     "图书表按分店拆成 3 份 CSV：列表推导式逐个读取，pd.concat 一次性纵向拼成一张大表；"
     "ignore_index=True 重排行索引，避免三张表的行号重复"),
    (r"^df = pd\.read_csv\('data/chartsource/",
     "读入这张业务表；路径指向 Worker 虚拟文件系统里的数据文件"),
    (r"^stores = pd\.read_csv\(",
     "读入门店维表，准备把「区域」等字段横向关联进主表"),

    # ---- 字段规范化（越具体的越靠前）
    (r"^df\['(.+?)'\] = df\['\1'\]\.astype\(str\)\.str\.strip\(\)\.str\.upper\(\)$",
     "「%s」脏点：前后带空格、大小写混用；先转成字符串再去空格统一大写，"
     "否则后面与维表按门店代码关联不上"),
    (r"^stores\['门店代码'\] = stores\['门店代码'\]\.astype\(str\)\.str\.strip\(\)\.str\.upper\(\)$",
     "维表的门店代码同样去空格、统一大写——两边口径一致，merge 才能对得上"),
    (r"^df\['(.+?)'\] = df\['\1'\]\.astype\(str\)\.str\.strip\(\)$",
     "「%s」前后有隐形空格，去掉首尾空格统一口径"),
    (r"^df\['(.+?)'\] = pd\.to_numeric\(df\['\1'\]\.astype\(str\)\.str\.replace\(.*\)$",
     "「%s」混着货币符号/千分位逗号等非数字字符，先剔除再转数值；"
     "errors='coerce' 把转不动的脏值置为 NaN"),
    (r"^df\['(.+?)'\] = pd\.to_datetime\(df\['\1'\]",
     "「%s」日期分隔符混用（. 和 /），先统一成 - 再解析成日期时间类型"),
    (r"^\s*df\['(.+?)'\] = pd\.to_numeric\(df\['\1'\], errors='coerce'\)$",
     "「%s」转成数值类型才能参与计算；errors='coerce' 把非数值脏值置为 NaN"),
    (r"^df\['(.+?)'\] = df\['\1'\]\.apply\(",
     "「%s」需要逐行自定义处理（如补前导零），apply 对每个元素套用同一个函数"),

    # ---- 异常值 / 脏行处理
    (r"^\s*df\.loc\[df\['(.+?)'\] < 0, '\1'\] = (None|float\('nan'\))$",
     "「%s」出现负值属于录入错误，置为缺失值不参与统计"),
    (r"^\s*df\.loc\[df\['(.+?)'\] > (\d+), '\1'\] = (None|float\('nan'\))$",
     "「%s」超过 %s 属于越界异常录入，置为缺失值"),
    (r"^df\.loc\[\(df\['(.+?)'\] == 1\) & \(df\['(.+?)'\] == 0\), '\1'\] = 0$",
     "「%s=1 但 %s=0」前后矛盾，把矛盾记录修正回 0"),
    (r"^\s*df = df\[~\(\(df\['(.+?)'\] == 1\) & \(df\['(.+?)'\] == 0\)\)\]$",
     "「%s=1 而 %s=0」逻辑矛盾的脏行，整行删除"),
    (r"^\s*df = df\[~\(\(df\['(.+?)'\] == 1\) & df\['(.+?)'\]\.isna\(\)\)\]$",
     "标记了「%s」但「%s」缺失的残缺行，删除"),
    (r"^\s*df = df\[~\(\(df\['(.+?)'\] < 0\) & \(df\['(.+?)'\] == 0\)\)\]$",
     "「%s」为负又未标记「%s」是错误记录，删除"),
    (r"^\s*df = df\[~\(df\['(.+?)'\] > df\['(.+?)'\]\)\]$",
     "「%s」高于「%s」不合业务常理，属于录入错误的矛盾行"),
    (r"^df = df\.dropna\(subset=\[(.+?)\]\)$",
     lambda m: "「%s」缺失的残缺行无法参与统计，整行删除" % m.group(1).replace("'", "")),
    (r"^\s*df = df\.drop_duplicates\(\)$",
     "完全重复的行会重复计数，先去重"),

    # ---- 条件筛选
    (r"^df = df\[df\['(.+?)'\]\.astype\(str\)\.str\.strip\(\) == '(.*)'\]$",
     "条件筛选：只保留「%s」等于「%s」的行；先去空格再比较，防止脏空格导致漏配"),
    (r"^df = df\[df\['(.+?)'\]\.astype\(str\)\.str\.strip\(\) != '(.*)'\]$",
     "条件排除：把「%s」等于「%s」的行去掉"),
    (r"^df = df\[pd\.to_numeric\(df\['(.+?)'\], errors='coerce'\) (>=|<=|>|<) (.+?)\]$",
     "数值条件筛选：保留「%s」%s %s 的行"),

    # ---- 两表关联
    (r"^df = df\.merge\(stores",
     "左关联维表（how='left' 保住主表全部行）；维表先按门店代码去重，"
     "防止一对多把行数撑爆"),

    # ---- 时间粒度
    (r"^df\['日期'\] = df\['(.+?)'\]\.dt\.strftime\('%Y-%m-%d'\)$",
     "按天聚合：把日期统一格式化成「年-月-日」标签"),
    (r"^df\['月份'\] = df\['(.+?)'\]\.dt\.strftime\('%Y-%m'\)$",
     "按月聚合：把日期截成「年-月」标签"),
    (r"^df\['季度'\] = df\['(.+?)'\]\.dt\.year\.astype\(str\) \+ 'Q' \+ df\['\1'\]\.dt\.quarter\.astype\(str\)$",
     "按季聚合：年份与季度号拼成「2024Q1」式标签"),

    # ---- 聚合（透视表 / 多行链式）
    (r"^wide = df\.pivot_table\(index='(.+?)', columns='(.+?)', values='(.+?)', aggfunc='(\w+)'\)$",
     lambda m: "要把每个「%s」拆成一条线：用透视表把维度展开成多列，对「%s」做%s" % (m.group(2), m.group(3), _agg_cn(m.group(4)))),
    (r"^wide = wide\.fillna\(0\)$",
     "某时间点没有记录的格子补 0，折线不出现断点"),
    (r"^wide = wide\.dropna\(\)$",
     "没有任何数据的组合整行剔除，避免画断线"),
    (r"^result = wide\.round\(2\)\.reset_index\(\)$",
     "行标签还原成普通列，数值保留 2 位小数"),
    (r"^result = \(df\.groupby\('(.+?)', as_index=False\)\['(.+?)'\]\.(\w+)\(\)$",
     lambda m: "分组聚合：按「%s」对「%s」做%s；as_index=False 让分组列保留成普通列" % (m.group(1), m.group(2), _agg_cn(m.group(3)))),
    (r"^\s+\.rename\(columns=\{'(.+?)': '值'\}\)$",
     "把指标列重命名为交付要求的「值」"),
    (r"^\s+\.rename\(columns=\{(.+?)\}\)$",
     "把指标列重命名成题目要求的输出列名"),
    (r"^\s+\.agg\(\{(.+?)\}\)$",
     "在一次 groupby 里同时聚合多个指标"),
    (r"^\s+\.sort_values\('(.+?)'\)$",
     "按「%s」升序排列，折线才能连成趋势"),
    (r"^\s+\.dropna\(\)$",
     "任一指标缺失的组剔除，保证多列数据对齐"),
    (r"^\s+\.round\(2\)$",
     "数值保留 2 位小数"),
    (r"^\s+\.round\(2\)\)$",
     "数值统一保留 2 位小数"),

    # ---- 单行聚合 / TopN
    (r"^g = df\.groupby\('(.+?)', as_index=False\)\['(.+?)'\]\.(\w+)\(\)\.round\(2\)$",
     lambda m: "分组聚合出每个「%s」的「%s」（%s），保留 2 位小数" % (m.group(1), m.group(2), _agg_cn(m.group(3)))),
    (r"^g = df\.groupby\('(.+?)', as_index=False\)\['(.+?)'\]\.(\w+)\(\)$",
     lambda m: "分组聚合：计算每个「%s」的「%s」（%s）" % (m.group(1), m.group(2), _agg_cn(m.group(3)))),
    (r"^g = g\.dropna\(subset=\['(.+?)'\]\)\.sort_values\('\1', ascending=False\)$",
     "「%s」缺失的组不参与排名；按值从高到低排序供 TopN 截取"),
    (r"^g = g\.sort_values\('(.+?)', ascending=False\)\.reset_index\(drop=True\)$",
     "按「%s」降序（占比从大到小更好读），并重置行索引"),
    (r"^result = g\.head\((\d+)\)\.round\(2\)\.reset_index\(drop=True\)$",
     "排序后取前 %s 名（TopN），保留 2 位小数并重置索引"),
    (r"^result = g\.round\(2\)\.reset_index\(drop=True\)\.rename\(columns=\{'(.+?)': '值'\}\)$",
     "统一交付格式：保留 2 位小数、重置索引、指标列改名「值」"),
    (r"^result = g\.rename\(columns=\{'(.+?)': '值'\}\)$",
     "指标列改名「值」，交付列名统一为「维度 / 值」"),
    (r"^result = result\.rename\(columns=\{'(.+?)': '值'\}\)$",
     "交付列名统一为「维度 / 值」"),

    # ---- 相关性
    (r"^sub = df\.dropna\(subset=\['(.+?)', '(.+?)'\]\)$",
     "算相关性要求两列同时有效，任一缺失的样本剔除"),
    (r"^result = pd\.DataFrame\(\[\{'样本数': len\(sub\),$",
     "把样本量汇总成一行交付"),
    (r"^                        '相关系数': round\(float\(sub\['(.+?)'\]\.corr\(sub\['(.+?)'\]\)\), 4\)\},$",
     "「%s」与「%s」的皮尔逊相关系数，保留 4 位小数"),
    (r"^                      columns=\['样本数', '相关系数'\]\)$",
     "固定输出列名与顺序"),

    # ---- 原生 ECharts option
    (r"^option = \{$",
     "组装原生 ECharts option：坐标轴 + 数据系列；判分只看 type / x / series 数据"),
    (r"^    'xAxis': \{'type': 'category', 'data': result\['(.+?)'\]\.astype\(str\)\.tolist\(\)\},$",
     "X 轴类目取「%s」列的值"),
    (r"^    'xAxis': \{'type': 'value'\}, 'yAxis': \{'type': 'value'\},$",
     "散点图两条轴都要声明成数值轴"),
    (r"^    'yAxis': \{'type': 'value'\},$",
     "Y 轴是数值轴，范围由 ECharts 按数据自动适配"),
    (r"^    'series': \[\{'type': '(\w+)'",
     "系列类型声明为 %s，数据来自 result（判分容差 0.02）"),
    (r"^               for c in result\.columns if c != '(.+?)'\],$",
     "除「%s」外每列一条系列，列名作系列名"),
    (r"^    'dataZoom': \[\{'type': 'slider'\}, \{'type': 'inside'\}\],$",
     "附加要求：slider 是可拖动滑块、inside 支持滚轮缩放，长序列可拖动预览"),

    # ---- pyecharts
    (r"^from pyecharts\.charts import (\w+)$",
     "引入 %s 图表类（本题交付 pyecharts 图表对象）"),
    (r"^from pyecharts import options as opts$",
     "引入 pyecharts 配置项模块（缩略轴等全局配置要用）"),
    (r"^chart = (\w+)\(\)$",
     "实例化一个 %s 图表对象"),
    (r"^chart\.add_xaxis\(",
     "X 轴类目来自 result 的维度列"),
    (r"^chart\.add_yaxis\(",
     "添加一条数据系列，数值来自 result 对应列"),
    (r"^chart\.add\(''",
     "饼图：传入（类目, 数值）二元组列表"),
    (r"^for c in result\.columns:$",
     "多系列：遍历 result 每一列，各画一条线"),
    (r"^    if c != '(.+?)':$",
     "跳过「%s」维度标签列，其余列都是数据系列"),
    (r"^        chart\.add_yaxis\(str\(c\), result\[c\]\.round\(2\)\.tolist\(\)\)$",
     "列名作系列名，该列数值作系列数据"),
    (r"^chart\.set_global_opts\(xaxis_opts=",
     "散点图需要显式把两条轴声明成数值轴"),
    (r"^chart\.set_global_opts\(datazoom_opts=",
     "附加要求：加缩略轴（slider 拖动 + inside 滚轮缩放）"),

    # ---- 固定题（demo.json）参考解模式
    (r"^result = \(df\.assign\((.+?)=df\['(.+?)'\] > 0\)$",
     "用 assign 挂一个布尔辅助列「%s」（「%s」> 0），后续可直接对它求和"),
    (r"^\s+\.groupby\('(.+?)'\)$",
     "按「%s」分组，下一行 agg 里对各组聚合"),
    (r"^\s+\.agg\((.+?)=\('(.+?)', '(\w+)'\), (.+?)=\('(.+?)', '(\w+)'\)\)$",
     lambda m: "命名聚合：一次算出「%s」（对「%s」%s）与「%s」（对「%s」%s），输出列名即参数名" % (
         m.group(1), m.group(2), _agg_cn(m.group(3)), m.group(4), m.group(5), _agg_cn(m.group(6)))),
    (r"^result = \(([a-z]+)\.groupby\('(.+?)'\)$",
     "按「%s」分组，后续 agg 里对各组聚合"),
    (r"^\s+\.agg\((.+?)=\('\1', '(\w+)'\)\)$",
     "命名聚合：「%s」列做%s，输出列名即参数名"),
    (r"^\s+\.assign\((.+?)=lambda x: (.+)\)$",
     "用 assign 追加计算列「%s」：%s"),
    (r"^\s+\.reindex\(\[(.+?)\]\)$",
     "按题目要求的顺序重排行（reindex 到给定标签序列）"),
    (r"^\s+\.reset_index\(\)\)$",
     "分组标签还原成普通列，得到规整的 result"),
    (r"^    'xAxis': \{'type': 'category', 'data': result\['(.+?)'\]\.tolist\(\)\},$",
     "X 轴类目取「%s」列的值"),
    (r"^\s*for c in \[(.+?)\]:$",
     "这几列混有非数值脏数据，逐列统一处理"),
    (r"^\s*df\[c\] = pd\.to_numeric\(df\[c\], errors='coerce'\)$",
     "循环内逐列转数值，转不动的置为 NaN"),
    (r"^def load\(name\):$",
     "把读文件封装成函数：三个分店 CSV 路径只有末段不同"),
    (r"^    return pd\.read_csv\(f'data/chartsource/(.+?)/\{name\}\.csv', encoding='utf-8'\)$",
     "按传入的文件名读对应分店的 CSV"),
    (r"^frames = \[\]$",
     "准备一个列表，收集每个分店清洗好的 DataFrame"),
    (r"^for k in \['beijing', 'shanghai', 'guangdong'\]:$",
     "逐个分店处理：读入 → 清洗 → 加入列表"),
    (r"^    df = load\('book_sales_' \+ k\)$",
     "读当前分店的数据文件"),
    (r"^\s+df\['(.+?)'\] = pd\.to_datetime\($",
     "「%s」要解析成日期时间（下一行是分隔符归一参数）"),
    (r"^\s+df\['(.+?)'\] = pd\.to_numeric\($",
     "「%s」要转数值（下一行剔除货币符号/千分位）"),
    (r"^\s+df\['(.+?)'\] = df\['\1'\]\.str\.strip\(\)\.str\.upper\(\)$",
     "「%s」去空格、统一大写，与维表口径对齐"),
    (r"^\s*df\[c\] = df\[c\]\.str\.strip\(\)$",
     "文本列逐个去首尾空格"),
    (r"^    need = df\['(.+?)'\]\.isna\(\) & df\['(.+?)'\]\.notna\(\) & df\['(.+?)'\]\.notna\(\)$",
     "定位「%s」缺失但「%s」「%s」齐全的行——金额可以算回来"),
    (r"^    df\.loc\[need, '(.+?)'\] = \(df\.loc\[need, '(.+?)'\] \* df\.loc\[need, '(.+?)'\] \* df\.loc\[need, '(.+?)'\]\)\.round\(2\)$",
     "缺失金额按「%s × %s × %s」回填，保留 2 位小数"),
    (r"^    df = df\.dropna\(subset=\[(.+?)\]\)\.drop_duplicates\(\)$",
     "「%s」缺失的残缺行删除，再整行去重"),
    (r"^    frames\.append\(df\)$",
     "把当前分店处理完的表加入列表"),
    (r"^book = pd\.concat\(frames, ignore_index=True\)$",
     "三份分店数据纵向拼成一张大表；ignore_index=True 重排行索引"),
    (r"^stores = load\('dim_stores'\)$",
     "读门店维表，准备关联出「所属地区」字段"),
    (r"^stores\['门店代码'\] = stores\['门店代码'\]\.str\.strip\(\)\.str\.upper\(\)$",
     "维表的门店代码同样去空格、统一大写，merge 才能对得上"),
    (r"^([a-z]+) = \1\.merge\(stores",
     "左关联维表（how='left' 保住主表全部行），维表先去重防一对多"),
    (r"^result = \(([a-z]+)\.groupby\('(.+?)'\)\['(.+?)'\]\.(\w+)\(\)\.round\(2\)$",
     lambda m: "分组聚合：每个「%s」的「%s」%s，保留 2 位小数" % (m.group(2), m.group(3), _agg_cn(m.group(4)))),
    (r"^\s+\.sort_values\(ascending=False\)\.head\((\d+)\)\.reset_index\(\)\)$",
     "按值降序后取前 %s 名（TopN），分组标签还原成普通列"),

    # ---- 基础小练（quick）
    (r"^df = df\.rename\(columns=\{'(.+?)': '(.+?)'\}\)$",
     "把「%s」列改名为「%s」，只用改列名不改变数据"),
    (r"^sub = df\[df\['(.+?)'\] (>=|<=|>|<) (.+?)\]$",
     "条件筛选：只保留「%s」%s %s 的记录"),
    (r"^g = sub\.groupby\('(.+?)', as_index=False\)\['(.+?)'\]\.(\w+)\(\)\.round\(2\)$",
     lambda m: "分组聚合：按「%s」对「%s」做%s，保留 2 位小数" % (m.group(1), m.group(2), _agg_cn(m.group(3)))),
    (r"^result = g\.sort_values\('(.+?)', ascending=False\)\.head\((\d+)\)\.reset_index\(drop=True\)$",
     "按「%s」降序排，取前 %s 名（TopN），并重置行索引"),
    (r"^counts = df\['(.+?)'\]\.value_counts\(\)\.reset_index\(\)$",
     "用 value_counts 统计「%s」每个取值出现的次数，reset_index 变回表格"),
    (r"^counts\.columns = \['(.+?)', '数量'\]$",
     "给统计结果的两列起名：%s 与 数量"),
    (r"^result = counts\.head\((\d+)\)$",
     "取前 %s 个类别作为交付结果"),

    # ---- 数据预处理（prep）
    (r"^df\['(.+?)'\] = df\['\1'\]\.fillna\(df\['\1'\]\.mean\(\)\.round\(2\)\)$",
     lambda m: "「%s」的缺失值用该列平均值填充，保留 2 位小数" % m.group(1)),
    (r"^df\['(.+?)'\] = df\['\1'\]\.fillna\(df\.groupby\('(.+?)'\)\['\1'\]\.transform\('mean'\)\.round\(2\)\)$",
     lambda m: "「%s」的缺失值用同一「%s」的平均值填充（分组的均值按行广播回去）" % (m.group(1), m.group(2))),
    (r"^df\['(.+?)'\] = df\['\1'\]\.fillna\((.+?)\)$",
     lambda m: "「%s」的缺失值统一填充为 %s" % (m.group(1), m.group(2))),
    (r"^df = df\.sort_values\('(.+?)', ascending=False\)\.head\((\d+)\)\.reset_index\(drop=True\)$",
     "按「%s」降序排序取前 %s 行，并重置索引"),
    (r"^df = df\[df\['(.+?)'\] (==|!=|>=|<=|>|<) (.+?)\]$",
     lambda m: "条件筛选：只保留「%s」%s %s 的行" % (m.group(1), m.group(2), m.group(3))),
    (r"^df\['(.+?)'\] = \(df\['(.+?)'\] ([+\-]) df\['(.+?)'\]\)\.round\(2\)$",
     lambda m: "按行计算新列「%s」=「%s」%s「%s」，保留 2 位小数" % (m.group(1), m.group(2), m.group(3), m.group(4))),
    (r"^df\['(.+?)'\] = \(df\['(.+?)'\] ([*/]) df\['(.+?)'\]\)\.round\(2\)$",
     lambda m: "按行计算新列「%s」=「%s」%s「%s」，保留 2 位小数" % (m.group(1), m.group(2), m.group(3), m.group(4))),
    (r"^df\['(.+?)'\] = \(\(df\['(.+?)'\] - df\['\2'\]\.min\(\)\) / \(df\['\2'\]\.max\(\) - df\['\2'\]\.min\(\)\)\)\.round\(4\)$",
     lambda m: "min-max 归一化：把「%s」线性缩放到 0~1 区间，结果存进新列「%s」" % (m.group(2), m.group(1))),
    (r"^df\['(.+?)'\] = \(\(df\['(.+?)'\] - df\['\2'\]\.mean\(\)\) / df\['\2'\]\.std\(\)\)\.round\(4\)$",
     lambda m: "z-score 标准化：把「%s」减去均值再除以标准差，结果存进新列「%s」" % (m.group(2), m.group(1))),
    (r"^df\['(.+?)'\] = pd\.cut\(df\['(.+?)'\], bins=\[(.+?)\], labels=\[(.+?)\]\)$",
     lambda m: "按区间 [%s] 把「%s」分箱，标签为 [%s]，结果存进新列「%s」" % (m.group(3), m.group(2), m.group(4), m.group(1))),
    (r"^df\['(.+?)'\] = df\['\1'\]\.map\(\{(.+?)\}\)$",
     lambda m: "类别映射：把「%s」的取值映射成数字 %s" % (m.group(1), m.group(2))),
    (r"^df = pd\.get_dummies\(df, columns=\['(.+?)'\]\)$",
     lambda m: "独热编码：把「%s」展开成若干 0/1 列，得到建模可用的数值表" % m.group(1)),
    (r"^df\['(.+?)'\] = df\['\1'\]\.str\.strip\(\)$",
     lambda m: "「%s」去掉首尾空格" % m.group(1)),
    (r"^df\['(.+?)'\] = df\['\1'\]\.str\.strip\(\)\.str\.upper\(\)$",
     lambda m: "「%s」去掉首尾空格后统一大写" % m.group(1)),
    (r"^df\['(.+?)'\] = pd\.to_numeric\(df\['\1'\]\.astype\(str\)\.str\.replace\('¥'.*errors='coerce'\)$",
     lambda m: "「%s」先去掉货币符号与千分位逗号，再转成数值" % m.group(1)),
    (r"^result = g\.head\((\d+)\)\.round\(2\)\.reset_index\(drop=True\)\.rename\(columns=\{'(.+?)': '值'\}\)$",
     "排序后取前 %s 名（TopN），保留 2 位小数并重置索引，指标列改名「值」"),

    # ---- 兜底
    (r"^result = df$",
     "清洗完成的整张表就是交付物，直接命名为 result"),
]


def _agg_cn(word):
    return {'sum': '合计', 'mean': '平均', 'count': '计数',
            'max': '最大值', 'min': '最小值', 'nunique': '去重数'}.get(word, word)


def _step_whys(lines):
    """按 STEP_WHYS 逐行匹配参考解，产出 [{i, why}]；未命中行不带 why。
    说明可为模板字符串（含 %s 时用捕获组填充）或接收 match 的函数。"""
    out = []
    for i, ln in enumerate(lines):
        if not ln.strip() or ln.lstrip().startswith('#'):
            continue
        for pat, why in STEP_WHYS:
            m = re.match(pat, ln)
            if m:
                if callable(why):
                    text = why(m)
                elif '%s' in why:
                    try:
                        text = why % m.groups()
                    except TypeError:
                        text = why
                else:
                    text = why
                out.append({'i': i, 'why': text})
                break
    return out


def _clean_rule_whys(spec, lines):
    """清洗题：把每条规则的题目原文覆盖到该规则的代码行上。"""
    out = {}
    for rule in _rules_of(spec['table'], spec.get('rules')):
        for code_line in rule['code']:
            for i, ln in enumerate(lines):
                if ln == code_line and i not in out:
                    out[i] = '本题清洗要求：' + rule['text']
                    break
    return [{'i': i, 'why': w} for i, w in sorted(out.items())]


def build(spec):
    intent = spec.get('intent')
    if intent in ('clean', 'prep'):
        result = table_expected(spec)
        if result is None or len(result) == 0:
            raise ValueError('结果为空')
        if intent == 'clean':
            code = clean_solution(spec)
            tokens = clean_apis(spec)
        else:
            code = prep_solution(spec)
            tokens = prep_apis(spec)
        whys = {w['i']: w['why'] for w in _step_whys(code.split('\n'))}
        if intent == 'clean':
            for w in _clean_rule_whys(spec, code.split('\n')):
                whys[w['i']] = w['why']
        return {
            'columns': [str(c) for c in result.columns],
            'rows': [],
            'rowCount': int(len(result)),
            'chart': None,
            'apis': tokens,
            'solution': code,
            'html_solution': '',
            'exercise': _blank(code, tokens),
            'step_info': {'lines': [{'i': i, 'why': whys[i]} for i in sorted(whys)]},
        }
    fn = EXECUTORS.get(intent)
    if not fn:
        raise ValueError('未知意图：' + str(intent))
    result, chart = fn(spec)
    if result is None or len(result) == 0:
        raise ValueError('结果为空')
    code = solution(spec)
    tokens = apis(spec)
    return {
        'columns': [str(c) for c in result.columns],
        'rows': [[_jsonable(x) for x in row] for row in result.itertuples(index=False, name=None)],
        'rowCount': int(len(result)),
        'chart': _jsonable(chart),
        'apis': tokens,
        'solution': code,
        'html_solution': _html_solution(spec) or '',
        'exercise': _blank(code, tokens),
        'step_info': {'lines': _step_whys(code.split('\n'))},
    }


# ---------------------------------------------------------------- 参考解生成

TIME_FIELD = {
    'weather': '日期', 'ads': '曝光时间', 'bookstore': '销售日期',
    'attendance': '日期', 'trade': '换新时间',
}

FILES = {
    'weather': ['weather/weather.csv'],
    'ads': ['ads/ads_funnel.csv'],
    'bookstore': ['bookstore/book_sales_beijing.csv', 'bookstore/book_sales_shanghai.csv',
                  'bookstore/book_sales_guangdong.csv'],
    'attendance': ['attendance/attendance.csv'],
    'trade': ['trade/trade_in.csv'],
}


def _used_cols(spec):
    cols = []
    for m in (spec.get('measures') or []):
        cols.append(m['field'])
    for d in (spec.get('dims') or []):
        cols.append(d)
    for k in ('measure', 'x', 'y'):
        if spec.get(k):
            cols.append(spec[k])
    if spec.get('filter'):
        cols.append(spec['filter']['field'])
    if spec.get('split'):
        cols += spec['split']
    return cols


def _read_lines(table):
    files = FILES[table]
    if len(files) == 1:
        return ["df = pd.read_csv('data/chartsource/%s')" % files[0]]
    arr = ', '.join("'data/chartsource/%s'" % f for f in files)
    return ["df = pd.concat([pd.read_csv(f) for f in [%s]], ignore_index=True)" % arr]


def _clean_lines(spec):
    table = spec['table']
    cols = _used_cols(spec)
    t = TIME_FIELD[table]
    if spec.get('raw'):
        # 入门可视化：直接用原始表，只在按时间聚合时把日期转成日期时间
        if spec.get('intent') == 'trend':
            return ["df['%s'] = pd.to_datetime(df['%s'])" % (t, t)]
        return []
    if table in ('weather', 'ads', 'attendance'):
        L = ["df['%s'] = pd.to_datetime(df['%s'])" % (t, t)]
    else:
        L = ["df['%s'] = pd.to_datetime(df['%s'].astype(str).str.replace('.', '-').str.replace('/', '-'))" % (t, t)]
    if table == 'weather':
        for c in ('降雨量', '风速'):
            if c in cols:
                L.append("df['%s'] = pd.to_numeric(df['%s'], errors='coerce')" % (c, c))
        if '降雨量' in cols:
            L.append("df.loc[df['降雨量'] < 0, '降雨量'] = None")
        if '风速' in cols:
            L.append("df.loc[df['风速'] > 40, '风速'] = None")
    elif table == 'ads':
        for c in ('是否点击', '是否购买', '停留秒数', '订单金额'):
            L.append("df['%s'] = pd.to_numeric(df['%s'], errors='coerce')" % (c, c))
        L.append("df = df[~((df['是否购买'] == 1) & (df['是否点击'] == 0))]")
        L.append("df = df[~((df['是否购买'] == 1) & df['订单金额'].isna())]")
        L.append("df.loc[df['停留秒数'] < 0, '停留秒数'] = None")
        L.append("df = df.drop_duplicates()")
    elif table == 'bookstore':
        L.append("df['门店代码'] = df['门店代码'].astype(str).str.strip().str.upper()")
        L.append("df['金额'] = pd.to_numeric(df['金额'].astype(str).str.replace('¥', '').str.replace(',', ''), errors='coerce')")
        L.append("df['数量'] = pd.to_numeric(df['数量'], errors='coerce')")
        L.append("df['是否退货'] = pd.to_numeric(df['是否退货'], errors='coerce')")
        L.append("df = df[~((df['数量'] < 0) & (df['是否退货'] == 0))]")
        L.append("df = df.dropna(subset=['金额'])")
        L.append("df = df.drop_duplicates()")
    elif table == 'attendance':
        L.append("df['工号'] = df['工号'].astype(str).str.strip()")
        L.append("df['部门'] = df['部门'].astype(str).str.strip()")
        L.append("df = df.drop_duplicates()")
    elif table == 'trade':
        L.append("df['门店代码'] = df['门店代码'].astype(str).str.strip().str.upper()")
        for c in ('旧物原价', '旧物回收价', '重量', '新物出厂价'):
            L.append("df['%s'] = pd.to_numeric(df['%s'], errors='coerce')" % (c, c))
        L.append("df = df[~(df['旧物回收价'] > df['旧物原价'])]")
        L.append("df = df.drop_duplicates()")
    return L


def _measure_lines(spec):
    L = []
    for m in (spec.get('measures') or []):
        L.append("df['%s'] = pd.to_numeric(df['%s'], errors='coerce')" % (m['field'], m['field']))
    for k in ('measure', 'x', 'y'):
        if spec.get(k):
            L.append("df['%s'] = pd.to_numeric(df['%s'], errors='coerce')" % (spec[k], spec[k]))
    return L


def _filter_line(spec):
    flt = spec.get('filter')
    if not flt:
        return []
    col, op, val = flt['field'], flt['op'], flt['value']

    def _lit(v):
        if isinstance(v, (int, float)) and not isinstance(v, bool):
            return str(v)
        return "'%s'" % v

    if op == '==':
        return ["df = df[df['%s'] == %s]" % (col, _lit(val))]
    if op == '!=':
        return ["df = df[df['%s'] != %s]" % (col, _lit(val))]
    if op in ('>', '>='):
        return ["df = df[pd.to_numeric(df['%s'], errors='coerce') %s %s]" % (col, op, val)]
    return []


def _join_lines(spec):
    join = spec.get('join')
    if not join:
        return []
    if join['dim'] == 'dim_stores':
        return ["stores = pd.read_csv('data/chartsource/bookstore/dim_stores.csv')",
                "stores['门店代码'] = stores['门店代码'].astype(str).str.strip().str.upper()",
                "df = df.merge(stores[['门店代码', '%s']].drop_duplicates('门店代码'), on='门店代码', how='left')"
                % join['field']]
    return []


def _grain_line(spec):
    t = spec['time']
    grain = spec.get('grain', 'month')
    label = {'day': '日期', 'month': '月份', 'quarter': '季度'}.get(grain, '月份')
    if grain == 'day':
        expr = "df['%s'].dt.strftime('%%Y-%%m-%%d')" % t
    elif grain == 'quarter':
        expr = "df['%s'].dt.year.astype(str) + 'Q' + df['%s'].dt.quarter.astype(str)" % (t, t)
    else:
        expr = "df['%s'].dt.strftime('%%Y-%%m')" % t
    return ["df['%s'] = %s" % (label, expr)], label


def _chart_type(spec):
    if spec['intent'] == 'quick':
        return spec.get('chartType') or ('pie' if spec.get('op') == 'count_pie' else 'bar')
    if spec['intent'] == 'flow':
        return spec.get('chartType') or 'bar'
    return {'trend': 'line', 'compare': 'bar', 'share': 'pie',
            'filter': 'bar', 'join': 'bar', 'relation': 'scatter'}[spec['intent']]


def _chart_class(spec):
    return {'line': 'Line', 'bar': 'Bar', 'pie': 'Pie', 'scatter': 'Scatter'}[_chart_type(spec)]


def quick_apis(spec):
    op = spec.get('op')
    if op == 'rename_top':
        L = ['rename', 'groupby', 'sort_values', 'head', 'round']
    elif op == 'filter_bar':
        L = ['groupby', 'sort_values', 'head', 'round']
    else:
        L = ['value_counts', 'reset_index', 'head']
    ctype = _chart_type(spec)
    if spec.get('lib') == 'pyecharts':
        L.append({'bar': 'Bar', 'line': 'Line', 'pie': 'Pie'}[ctype])
        if ctype == 'pie':
            L += ['add', 'round']
        else:
            L += ['add_xaxis', 'add_yaxis']
    else:
        L += ['echarts.init', 'setOption']
    seen, out = set(), []
    for t in L:
        if t not in seen:
            seen.add(t)
            out.append(t)
    return out[:9]


def apis(spec):
    if spec['intent'] == 'clean':
        return clean_apis(spec)
    if spec['intent'] == 'prep':
        return prep_apis(spec)
    if spec['intent'] == 'flow':
        return flow_apis(spec)
    if spec['intent'] == 'quick':
        return quick_apis(spec)
    intent = spec['intent']
    L = []
    if intent == 'trend':
        L.append('pivot_table' if spec.get('split') else 'groupby')
        L.append('dt.strftime')
    elif intent == 'compare':
        L += ['groupby', 'agg']
    elif intent == 'share':
        L += ['groupby', 'sort_values']
    elif intent == 'filter':
        L += ['groupby', 'sort_values', 'head']
    elif intent == 'join':
        L += ['merge', 'groupby']
    else:
        L += ['dropna', 'corr']
    if not spec.get('raw'):
        # 入门可视化直接用原始表，不涉及清洗/编码 API
        if spec.get('join'):
            L.append('drop_duplicates')
        if spec['table'] in ('ads', 'bookstore', 'attendance', 'trade'):
            L.append('drop_duplicates')
        if spec['table'] == 'bookstore':
            L += ['str.replace', 'dropna']
    if spec.get('agg'):
        L.append(spec['agg'])
    if spec.get('lib') == 'pyecharts':
        L += [_chart_class(spec), 'add_xaxis', 'add_yaxis']
        if intent == 'relation':
            L.append('set_global_opts')
    else:
        L.append('round')
        if _html_solution(spec) is not None:
            L += ['echarts.init', 'setOption']
        else:
            L.append("'%s'" % _chart_type(spec))
    seen, out = set(), []
    for t in L:
        if t not in seen:
            seen.add(t)
            out.append(t)
    return out[:9]


def _blank(code, tokens):
    out = code
    for t in tokens:
        if t in out:
            out = out.replace(t, '______', 1)
    return out


def _agg_lines(spec):
    """把清洗后的 df 聚合成 result，双库共用。"""
    intent = spec['intent']
    m = (spec.get('measures') or [{}])[0].get('field')
    agg = spec.get('agg') or (spec.get('measures') or [{}])[0].get('agg')
    L = []
    if intent == 'trend':
        glines, label = _grain_line(spec)
        L += glines
        split = spec.get('split') or []
        if split:
            L.append("wide = df.pivot_table(index='%s', columns='%s', values='%s', aggfunc='%s')"
                     % (label, split[0], spec['measure'], agg))
            L.append("wide = wide.fillna(0)" if agg in ('sum', 'count') else "wide = wide.dropna()")
            L.append("result = wide.round(2).reset_index()")
        else:
            L.append("result = (df.groupby('%s', as_index=False)['%s'].%s()" % (label, spec['measure'], agg))
            L.append("            .rename(columns={'%s': '值'})" % spec['measure'])
            L.append("            .sort_values('%s')" % label)
            L.append("            .round(2))")
    elif intent == 'compare':
        dim = spec['dims'][0]
        ms = spec['measures']
        pairs = ', '.join("'%s': '%s'" % (x['field'], x['agg']) for x in ms)
        ren = ', '.join("'%s': '%s'" % (x['field'], x['label']) for x in ms)
        L.append("result = (df.groupby('%s', as_index=False)" % dim)
        L.append("            .agg({%s})" % pairs)
        L.append("            .rename(columns={%s})" % ren)
        L.append("            .dropna()")
        L.append("            .round(2))")
    elif intent == 'share':
        dim = spec['dims'][0]
        L.append("g = df.groupby('%s', as_index=False)['%s'].%s().round(2)" % (dim, m, agg))
        L.append("g = g.sort_values('%s', ascending=False).reset_index(drop=True)" % m)
        L.append("result = g.rename(columns={'%s': '值'})" % m)
    elif intent == 'filter':
        dim = spec['dims'][0]
        n = int(spec.get('topN') or 3)
        L.append("g = df.groupby('%s', as_index=False)['%s'].%s()" % (dim, m, agg))
        L.append("g = g.dropna(subset=['%s']).sort_values('%s', ascending=False)" % (m, m))
        L.append("result = g.head(%d).round(2).reset_index(drop=True)" % n)
        L.append("result = result.rename(columns={'%s': '值'})" % m)
    elif intent == 'join':
        dim = spec['join']['field']
        L.append("g = df.groupby('%s', as_index=False)['%s'].%s()" % (dim, m, agg))
        L.append("g = g.dropna(subset=['%s']).sort_values('%s', ascending=False)" % (m, m))
        L.append("result = g.round(2).reset_index(drop=True).rename(columns={'%s': '值'})" % m)
    else:
        x, y = spec['x'], spec['y']
        L.append("sub = df.dropna(subset=['%s', '%s'])" % (x, y))
        L.append("result = pd.DataFrame([{'样本数': len(sub),")
        L.append("                        '相关系数': round(float(sub['%s'].corr(sub['%s'])), 4)}]," % (x, y))
        L.append("                      columns=['样本数', '相关系数'])")
    return L


def _option_lines(spec):
    """原生 ECharts option 版本（交付变量 option）。"""
    intent = spec['intent']
    m = (spec.get('measures') or [{}])[0].get('field')
    L = []
    if intent == 'trend':
        label = _grain_line(spec)[1]
        split = spec.get('split') or []
        L.append("option = {")
        L.append("    'xAxis': {'type': 'category', 'data': result['%s'].astype(str).tolist()}," % label)
        L.append("    'yAxis': {'type': 'value'},")
        if split:
            L.append("    'series': [{'type': 'line', 'name': str(c), 'data': result[c].round(2).tolist()}")
            L.append("               for c in result.columns if c != '%s']," % label)
        else:
            L.append("    'series': [{'type': 'line', 'name': '%s', 'data': result['值'].round(2).tolist()}]," % spec['measure'])
        L.append("}")
    elif intent == 'compare':
        dim = spec['dims'][0]
        labels = [x['label'] for x in spec['measures']]
        L.append("option = {")
        L.append("    'xAxis': {'type': 'category', 'data': result['%s'].astype(str).tolist()}," % dim)
        L.append("    'yAxis': {'type': 'value'},")
        series = ', '.join("{'type': 'bar', 'name': '%s', 'data': result['%s'].round(2).tolist()}" % (lb, lb) for lb in labels)
        L.append("    'series': [%s]," % series)
        L.append("}")
    elif intent == 'share':
        dim = spec['dims'][0]
        L.append("option = {")
        L.append("    'series': [{'type': 'pie', 'data': [{'name': str(n), 'value': v}")
        L.append("               for n, v in zip(result['%s'], result['值'])]}]," % dim)
        L.append("}")
    elif intent == 'filter':
        dim = spec['dims'][0]
        L.append("option = {")
        L.append("    'xAxis': {'type': 'category', 'data': result['%s'].astype(str).tolist()}," % dim)
        L.append("    'yAxis': {'type': 'value'},")
        L.append("    'series': [{'type': 'bar', 'name': '值', 'data': result['值'].round(2).tolist()}],")
        L.append("}")
    elif intent == 'join':
        dim = spec['join']['field']
        L.append("option = {")
        L.append("    'xAxis': {'type': 'category', 'data': result['%s'].astype(str).tolist()}," % dim)
        L.append("    'yAxis': {'type': 'value'},")
        L.append("    'series': [{'type': 'bar', 'name': '值', 'data': result['值'].round(2).tolist()}],")
        L.append("}")
    else:
        x, y = spec['x'], spec['y']
        L.append("option = {")
        L.append("    'xAxis': {'type': 'value'}, 'yAxis': {'type': 'value'},")
        L.append("    'series': [{'type': 'scatter',")
        L.append("               'data': [[round(a, 2), round(b, 2)] for a, b in zip(sub['%s'], sub['%s'])]}]," % (x, y))
        L.append("}")
    if spec.get('extra') == 'zoom' and intent in ('trend', 'compare', 'filter', 'join'):
        L.insert(len(L) - 1, "    'dataZoom': [{'type': 'slider'}, {'type': 'inside'}],")
    return L


def _pyecharts_lines(spec):
    """pyecharts 版本（交付图表对象 chart）。"""
    intent = spec['intent']
    cls = _chart_class(spec)
    L = ['from pyecharts.charts import %s' % cls, 'chart = %s()' % cls]
    if intent == 'trend':
        label = _grain_line(spec)[1]
        L.append("chart.add_xaxis(result['%s'].astype(str).tolist())" % label)
        if spec.get('split'):
            L.append('for c in result.columns:')
            L.append("    if c != '%s':" % label)
            L.append('        chart.add_yaxis(str(c), result[c].round(2).tolist())')
        else:
            L.append("chart.add_yaxis('%s', result['值'].round(2).tolist())" % spec['measure'])
    elif intent == 'compare':
        dim = spec['dims'][0]
        L.append("chart.add_xaxis(result['%s'].astype(str).tolist())" % dim)
        for x in spec['measures']:
            L.append("chart.add_yaxis('%s', result['%s'].round(2).tolist())" % (x['label'], x['label']))
    elif intent == 'share':
        dim = spec['dims'][0]
        L.append("chart.add('', [(str(n), round(float(v), 2)) "
                 "for n, v in zip(result['%s'], result['值'])])" % dim)
    elif intent in ('filter', 'join'):
        dim = spec['dims'][0] if intent == 'filter' else spec['join']['field']
        L.append("chart.add_xaxis(result['%s'].astype(str).tolist())" % dim)
        L.append("chart.add_yaxis('值', result['值'].round(2).tolist())")
    else:
        x, y = spec['x'], spec['y']
        L.append('from pyecharts import options as opts')
        L.append("chart.add_xaxis([])")
        L.append("chart.add_yaxis('', [[round(float(a), 2), round(float(b), 2)] "
                 "for a, b in zip(sub['%s'], sub['%s'])])" % (x, y))
        L.append("chart.set_global_opts(xaxis_opts=opts.AxisOpts(type_='value'), "
                 "yaxis_opts=opts.AxisOpts(type_='value'))")
    if spec.get('extra') == 'zoom' and intent in ('trend', 'compare', 'filter', 'join'):
        L.append('from pyecharts import options as opts')
        L.append("chart.set_global_opts(datazoom_opts=[opts.DataZoomOpts(type_='slider', xaxis_index=[0]), "
                 "opts.DataZoomOpts(type_='inside', xaxis_index=[0])])")
    return L


def _quick_lines(spec):
    """基础小练参考解：读文件 → 两三步数据处理 → 一张小图。"""
    L = ['import pandas as pd', '']
    L += _read_lines(spec['table'])
    op = spec['op']
    dim = spec['dim']
    topN = int(spec.get('topN') or 3)
    if op == 'rename_top':
        new = spec['newName']
        L.append("df = df.rename(columns={'%s': '%s'})" % (spec['measure'], new))
        L.append("g = df.groupby('%s', as_index=False)['%s'].%s().round(2)"
                 % (dim, new, spec.get('agg', 'sum')))
        L.append("result = g.sort_values('%s', ascending=False).head(%d).reset_index(drop=True)" % (new, topN))
        val = new
    elif op == 'filter_bar':
        flt = spec['filter']
        L.append("sub = df[df['%s'] %s %s]" % (flt['field'], flt['op'], flt['value']))
        L.append("g = sub.groupby('%s', as_index=False)['%s'].%s().round(2)"
                 % (dim, spec['measure'], spec.get('agg', 'sum')))
        L.append("result = g.sort_values('%s', ascending=False).head(%d).reset_index(drop=True)"
                 % (spec['measure'], topN))
        val = spec['measure']
    else:
        L.append("counts = df['%s'].value_counts().reset_index()" % dim)
        L.append("counts.columns = ['%s', '数量']" % dim)
        L.append("result = counts.head(%d)" % topN)
        val = '数量'
    ctype = _chart_type(spec)
    if spec.get('lib') == 'pyecharts':
        cls = {'bar': 'Bar', 'line': 'Line', 'pie': 'Pie'}[ctype]
        L.append('from pyecharts.charts import %s' % cls)
        L.append('chart = %s()' % cls)
        if ctype == 'pie':
            L.append("chart.add('', [(str(n), round(float(v), 2)) for n, v in zip(result['%s'], result['%s'])])"
                     % (dim, val))
        else:
            L.append("chart.add_xaxis(result['%s'].astype(str).tolist())" % dim)
            L.append("chart.add_yaxis('%s', result['%s'].round(2).tolist())" % (val, val))
    elif _html_solution(spec) is not None:
        # ECharts 题：可视化写在 index.html 里，Python 只负责产出 result
        return L
    else:
        L.append('option = {')
        if ctype == 'pie':
            L.append("    'series': [{'type': 'pie', 'data': [{'name': str(n), 'value': v}")
            L.append("               for n, v in zip(result['%s'], result['%s'])]}]," % (dim, val))
        else:
            L.append("    'xAxis': {'type': 'category', 'data': result['%s'].astype(str).tolist()}," % dim)
            L.append("    'yAxis': {'type': 'value'},")
            L.append("    'series': [{'type': '%s', 'name': '%s', 'data': result['%s'].round(2).tolist()}],"
                     % (ctype, val, val))
        L.append('}')
    return L


# ---------------------------------------------------------------- ECharts HTML 页（option 题交付 index.html）
ECHARTS_CDN = 'https://cdn.jsdelivr.net/npm/echarts@5.5.0/dist/echarts.min.js'


def _html_js_option(spec):
    """生成 JS 版 option 构建代码（数据取 window.RESULT / col()）；无模板返回 None。"""
    intent = spec['intent']
    if intent == 'relation':
        return None
    ctype = _chart_type(spec)
    zoom = spec.get('extra') == 'zoom' and intent in ('trend', 'compare', 'filter', 'join', 'flow')
    L = []
    if ctype == 'pie':
        L.append('const option = {')
        L.append('  series: [{')
        L.append("    type: 'pie',")
        L.append('    data: rows.map(function(r) { return { name: String(r[0]), value: r[1] }; })')
        L.append('  }]')
        L.append('};')
        return L
    if intent == 'trend':
        label = _grain_line(spec)[1]
        xexpr = "col('%s').map(String)" % label
    else:
        xexpr = 'rows.map(function(r) { return String(r[0]); })'
    L.append('const option = {')
    L.append("  xAxis: { type: 'category', data: %s }," % xexpr)
    L.append("  yAxis: { type: 'value' },")
    if intent == 'trend':
        label = _grain_line(spec)[1]
        if spec.get('split'):
            L.append("  series: cols.filter(function(c) { return c !== '%s'; }).map(function(c) {" % label)
            L.append("    return { type: 'line', name: c, data: col(c) };")
            L.append('  }),')
        else:
            L.append("  series: [{ type: 'line', name: '%s', data: col('值') }]," % spec['measure'])
    elif intent == 'compare':
        ms = spec['measures']
        L.append('  series: [')
        for i, m in enumerate(ms):
            comma = ',' if i < len(ms) - 1 else ''
            L.append("    { type: 'bar', name: '%s', data: col('%s') }%s" % (m['label'], m['label'], comma))
        L.append('  ],')
    elif intent in ('filter', 'join', 'flow'):
        L.append("  series: [{ type: '%s', name: '值', data: col('值') }]," % ctype)
    elif intent == 'quick':
        if spec.get('op') == 'rename_top':
            val = spec.get('newName')
        elif spec.get('op') == 'filter_bar':
            val = spec['measure']
        else:
            val = '数量'
        L.append("  series: [{ type: '%s', name: '%s', data: col('%s') }]," % (ctype, val, val))
    else:
        return None
    if zoom:
        L.append("  dataZoom: [{ type: 'slider' }, { type: 'inside' }],")
    L.append('};')
    return L


def _html_solution(spec):
    """把 option 写成标准 index.html（ECharts 题）；pyecharts / 散点 / 表格题返回 None。"""
    if spec['intent'] in ('clean', 'prep'):
        return None
    if spec.get('lib') == 'pyecharts':
        return None
    opt_lines = _html_js_option(spec)
    if not opt_lines:
        return None
    L = [
        '<!DOCTYPE html>',
        '<html lang="zh-CN">',
        '<head>',
        '  <meta charset="UTF-8">',
        '  <title>图表</title>',
        '  <script src="%s"></script>' % ECHARTS_CDN,
        '</head>',
        '<body>',
        '  <div id="chart" style="width: 800px; height: 480px;"></div>',
        '  <script>',
        '    // Python 侧交付的 result 已注入为 window.RESULT：{ columns: [...], rows: [[...], ...] }',
        '    const cols = window.RESULT.columns;',
        '    const rows = window.RESULT.rows;',
        '    const col = (name) => rows.map((r) => r[cols.indexOf(name)]);',
        '',
        "    const chart = echarts.init(document.getElementById('chart'));",
    ]
    L += ['    ' + ln for ln in opt_lines]
    L += [
        '    chart.setOption(option);',
        "    window.addEventListener('resize', () => chart.resize());",
        '  </script>',
        '</body>',
        '</html>',
        '',
    ]
    return '\n'.join(L) + '\n'


def solution(spec):
    if spec['intent'] == 'clean':
        return clean_solution(spec)
    if spec['intent'] == 'prep':
        return prep_solution(spec)
    if spec['intent'] == 'flow':
        return flow_solution(spec)
    if spec['intent'] == 'quick':
        return '\n'.join(_quick_lines(spec)) + '\n'
    L = ['import pandas as pd', '']
    L += _read_lines(spec['table'])
    cl = _clean_lines(spec)
    L += cl
    for ln in _measure_lines(spec):
        if ln not in cl:
            L.append(ln)
    L += _filter_line(spec)
    L += _join_lines(spec)
    L.append('')
    L += _agg_lines(spec)
    if spec.get('lib') == 'pyecharts':
        L += _pyecharts_lines(spec)
    elif _html_solution(spec) is None:
        # 散点等没有 HTML 模板的题型仍用 Python 交付 option
        L += _option_lines(spec)
    return '\n'.join(L) + '\n'


def _jsonable(v):
    import numpy as np
    if isinstance(v, dict):
        return {str(k): _jsonable(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [_jsonable(x) for x in v]
    if isinstance(v, np.integer):
        return int(v)
    if isinstance(v, np.floating):
        f = float(v)
        return f if (f == f and abs(f) != float('inf')) else None
    if isinstance(v, np.bool_):
        return bool(v)
    if isinstance(v, float):
        return v if (v == v and abs(v) != float('inf')) else None
    if isinstance(v, (int, bool, str)) or v is None:
        return v
    return str(v)
