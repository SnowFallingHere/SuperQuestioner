# -*- coding: utf-8 -*-
"""数据实战 · 通用执行器
由 Catalog 选出的 spec 决定：读哪张表、清洗、按意图聚合，返回 (result, chart)。
同一意图只有一条代码路径，组合由 spec 驱动，不为每种组合写参考解。
"""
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
        return fail_all('result 需要是清洗后的 DataFrame（当前是 %s）' % type(got).__name__)
    exp = clean_expected(spec)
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
        return df[s.astype(str).str.strip() == str(val)]
    if op == '!=':
        return df[s.astype(str).str.strip() != str(val)]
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

def run_trend(spec):
    df = load(spec['table']).copy()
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
    df = load(spec['table']).copy()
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
    df = load(spec['table']).copy()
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
    df = load(spec['table']).copy()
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
    df = load(spec['table']).copy()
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
    df = load(spec['table']).copy()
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


EXECUTORS = {
    'trend': run_trend,
    'compare': run_compare,
    'share': run_share,
    'filter': run_filter,
    'join': run_join,
    'relation': run_relation,
}


def build(spec):
    intent = spec.get('intent')
    if intent == 'clean':
        result = clean_expected(spec)
        if result is None or len(result) == 0:
            raise ValueError('结果为空')
        code = clean_solution(spec)
        tokens = clean_apis(spec)
        return {
            'columns': [str(c) for c in result.columns],
            'rows': [],
            'rowCount': int(len(result)),
            'chart': None,
            'apis': tokens,
            'solution': code,
            'exercise': _blank(code, tokens),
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
        'exercise': _blank(code, tokens),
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


def _clean_lines(table, cols):
    t = TIME_FIELD[table]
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
    if op == '==':
        return ["df = df[df['%s'].astype(str).str.strip() == '%s']" % (col, val)]
    if op == '!=':
        return ["df = df[df['%s'].astype(str).str.strip() != '%s']" % (col, val)]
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
    return {'trend': 'line', 'compare': 'bar', 'share': 'pie',
            'filter': 'bar', 'join': 'bar', 'relation': 'scatter'}[spec['intent']]


def _chart_class(spec):
    return {'line': 'Line', 'bar': 'Bar', 'pie': 'Pie', 'scatter': 'Scatter'}[_chart_type(spec)]


def apis(spec):
    if spec['intent'] == 'clean':
        return clean_apis(spec)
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
    if spec.get('filter'):
        L.append('astype')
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
        L += ['round', "'%s'" % _chart_type(spec)]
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
    return L


def solution(spec):
    if spec['intent'] == 'clean':
        return clean_solution(spec)
    L = ['import pandas as pd', '']
    L += _read_lines(spec['table'])
    L += _clean_lines(spec['table'], _used_cols(spec))
    L += _measure_lines(spec)
    L += _filter_line(spec)
    L += _join_lines(spec)
    L.append('')
    L += _agg_lines(spec)
    if spec.get('lib') == 'pyecharts':
        L += _pyecharts_lines(spec)
    else:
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
