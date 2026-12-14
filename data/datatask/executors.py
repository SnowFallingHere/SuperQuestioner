# -*- coding: utf-8 -*-
"""数据实战 · 通用执行器
由 Catalog 选出的 spec 决定：读哪张表、清洗、按意图聚合，返回 (result, chart)。
同一意图只有一条代码路径，组合由 spec 驱动，不为每种组合写参考解。
"""
import pandas as pd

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
    tcol = '时间'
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
    fn = EXECUTORS.get(intent)
    if not fn:
        raise ValueError('未知意图：' + str(intent))
    result, chart = fn(spec)
    if result is None or len(result) == 0:
        raise ValueError('结果为空')
    return {
        'columns': [str(c) for c in result.columns],
        'rows': [[_jsonable(x) for x in row] for row in result.itertuples(index=False, name=None)],
        'chart': _jsonable(chart),
    }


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
