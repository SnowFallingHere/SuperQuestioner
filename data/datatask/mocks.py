# data/datatask/mocks.py — 模拟 sklearn.preprocessing 与 matplotlib 二维绘图
# 仅支持教学常用子集；通过代码行首的 !import / !from ... import 显式启用

import sys
import types
import re
import numpy as np
import pandas as pd


class NotFittedError(Exception):
    pass


def _as_2d(X):
    if isinstance(X, pd.DataFrame):
        arr = X.to_numpy()
    elif isinstance(X, pd.Series):
        arr = X.to_numpy().reshape(-1, 1)
    else:
        arr = np.asarray(X)
    if arr.ndim == 0:
        arr = arr.reshape(1, 1)
    elif arr.ndim == 1:
        arr = arr.reshape(-1, 1)
    return np.asarray(arr, dtype=float)


def _as_2d_obj(X):
    if isinstance(X, pd.DataFrame):
        arr = X.to_numpy()
    elif isinstance(X, pd.Series):
        arr = X.to_numpy().reshape(-1, 1)
    else:
        arr = np.asarray(X)
    if arr.ndim == 0:
        arr = arr.reshape(1, 1)
    elif arr.ndim == 1:
        arr = arr.reshape(-1, 1)
    return arr


def _as_1d_list(X):
    if isinstance(X, (pd.Series, pd.Index)):
        return list(X.tolist())
    if isinstance(X, pd.DataFrame):
        return list(X.iloc[:, 0].tolist())
    arr = np.asarray(X)
    if arr.ndim == 0:
        return [arr.item()]
    return list(arr.tolist())


def _sorted_unique(vals):
    uniq = []
    for v in vals:
        if not (isinstance(v, float) and np.isnan(v)):
            if v not in uniq:
                uniq.append(v)
    try:
        return sorted(uniq)
    except Exception:
        return sorted(uniq, key=lambda x: (type(x).__name__, str(x)))


# ============================================================
# 模拟 sklearn.preprocessing
# ============================================================

class StandardScaler:
    def __init__(self, copy=True, with_mean=True, with_std=True):
        self.with_mean = with_mean
        self.with_std = with_std

    def fit(self, X, y=None):
        arr = _as_2d(X)
        self.n_features_in_ = arr.shape[1]
        self.mean_ = arr.mean(axis=0) if self.with_mean else np.zeros(arr.shape[1])
        self.var_ = arr.var(axis=0) if self.with_std else np.ones(arr.shape[1])
        self.scale_ = np.sqrt(self.var_)
        self.scale_ = np.where(self.scale_ == 0, 1.0, self.scale_)
        return self

    def transform(self, X):
        if not hasattr(self, "scale_"):
            raise NotFittedError("StandardScaler 尚未 fit")
        arr = _as_2d(X)
        if self.with_mean:
            arr = arr - self.mean_
        if self.with_std:
            arr = arr / self.scale_
        return arr

    def fit_transform(self, X, y=None):
        return self.fit(X, y).transform(X)

    def inverse_transform(self, X):
        if not hasattr(self, "scale_"):
            raise NotFittedError("StandardScaler 尚未 fit")
        arr = _as_2d(X)
        if self.with_std:
            arr = arr * self.scale_
        if self.with_mean:
            arr = arr + self.mean_
        return arr


class MinMaxScaler:
    def __init__(self, feature_range=(0, 1), copy=True, clip=False):
        self.feature_range = feature_range
        self.clip = clip

    def fit(self, X, y=None):
        arr = _as_2d(X)
        self.n_features_in_ = arr.shape[1]
        self.data_min_ = arr.min(axis=0)
        self.data_max_ = arr.max(axis=0)
        self.data_range_ = self.data_max_ - self.data_min_
        fr_min, fr_max = self.feature_range
        rng = np.where(self.data_range_ == 0, 1.0, self.data_range_)
        self.scale_ = (fr_max - fr_min) / rng
        self.min_ = fr_min - self.data_min_ * self.scale_
        return self

    def transform(self, X):
        if not hasattr(self, "scale_"):
            raise NotFittedError("MinMaxScaler 尚未 fit")
        arr = _as_2d(X) * self.scale_ + self.min_
        if self.clip:
            lo, hi = self.feature_range
            arr = np.clip(arr, lo, hi)
        return arr

    def fit_transform(self, X, y=None):
        return self.fit(X, y).transform(X)

    def inverse_transform(self, X):
        if not hasattr(self, "scale_"):
            raise NotFittedError("MinMaxScaler 尚未 fit")
        return (_as_2d(X) - self.min_) / self.scale_


class MaxAbsScaler:
    def __init__(self, copy=True):
        pass

    def fit(self, X, y=None):
        arr = _as_2d(X)
        self.n_features_in_ = arr.shape[1]
        self.max_abs_ = np.abs(arr).max(axis=0)
        self.scale_ = np.where(self.max_abs_ == 0, 1.0, self.max_abs_)
        return self

    def transform(self, X):
        if not hasattr(self, "scale_"):
            raise NotFittedError("MaxAbsScaler 尚未 fit")
        return _as_2d(X) / self.scale_

    def fit_transform(self, X, y=None):
        return self.fit(X, y).transform(X)

    def inverse_transform(self, X):
        if not hasattr(self, "scale_"):
            raise NotFittedError("MaxAbsScaler 尚未 fit")
        return _as_2d(X) * self.scale_


class RobustScaler:
    def __init__(self, with_centering=True, with_scaling=True, quantile_range=(25.0, 75.0), copy=True):
        self.with_centering = with_centering
        self.with_scaling = with_scaling
        self.quantile_range = quantile_range

    def fit(self, X, y=None):
        arr = _as_2d(X)
        self.n_features_in_ = arr.shape[1]
        self.center_ = np.median(arr, axis=0) if self.with_centering else np.zeros(arr.shape[1])
        if self.with_scaling:
            q_min, q_max = self.quantile_range
            q = np.percentile(arr, [q_min, q_max], axis=0)
            scale = q[1] - q[0]
            self.scale_ = np.where(scale == 0, 1.0, scale)
        else:
            self.scale_ = np.ones(arr.shape[1])
        return self

    def transform(self, X):
        if not hasattr(self, "scale_"):
            raise NotFittedError("RobustScaler 尚未 fit")
        arr = _as_2d(X)
        if self.with_centering:
            arr = arr - self.center_
        if self.with_scaling:
            arr = arr / self.scale_
        return arr

    def fit_transform(self, X, y=None):
        return self.fit(X, y).transform(X)

    def inverse_transform(self, X):
        if not hasattr(self, "scale_"):
            raise NotFittedError("RobustScaler 尚未 fit")
        arr = _as_2d(X)
        if self.with_scaling:
            arr = arr * self.scale_
        if self.with_centering:
            arr = arr + self.center_
        return arr


class Binarizer:
    def __init__(self, threshold=0.0, copy=True):
        self.threshold = threshold

    def fit(self, X, y=None):
        arr = _as_2d(X)
        self.n_features_in_ = arr.shape[1]
        return self

    def transform(self, X):
        arr = _as_2d(X)
        return (arr > self.threshold).astype(float)

    def fit_transform(self, X, y=None):
        return self.fit(X, y).transform(X)


class OneHotEncoder:
    def __init__(self, categories="auto", handle_unknown="error", sparse_output=False, **kwargs):
        self.categories = categories
        self.handle_unknown = handle_unknown
        self.sparse_output = sparse_output

    def fit(self, X, y=None):
        arr = _as_2d_obj(X)
        self.n_features_in_ = arr.shape[1]
        cats = []
        for i in range(arr.shape[1]):
            if isinstance(self.categories, str) and self.categories == "auto":
                cats.append(_sorted_unique(arr[:, i].tolist()))
            else:
                cats.append(list(self.categories[i]))
        self.categories_ = cats
        return self

    def transform(self, X):
        if not hasattr(self, "categories_"):
            raise NotFittedError("OneHotEncoder 尚未 fit")
        arr = _as_2d_obj(X)
        cols = []
        for i in range(arr.shape[1]):
            ci = self.categories_[i]
            for c in ci:
                cols.append((arr[:, i] == c).astype(float))
        if not cols:
            return np.zeros((arr.shape[0], 0), dtype=float)
        return np.column_stack(cols)

    def fit_transform(self, X, y=None):
        return self.fit(X, y).transform(X)

    def get_feature_names_out(self, input_features=None):
        if not hasattr(self, "categories_"):
            raise NotFittedError("OneHotEncoder 尚未 fit")
        if input_features is None:
            input_features = ["x%d" % i for i in range(len(self.categories_))]
        names = []
        for feat, ci in zip(input_features, self.categories_):
            for c in ci:
                names.append("%s_%s" % (feat, c))
        return np.asarray(names, dtype=object)


class OrdinalEncoder:
    def __init__(self, categories="auto", handle_unknown="error", **kwargs):
        self.categories = categories
        self.handle_unknown = handle_unknown

    def fit(self, X, y=None):
        arr = _as_2d_obj(X)
        self.n_features_in_ = arr.shape[1]
        cats = []
        for i in range(arr.shape[1]):
            if isinstance(self.categories, str) and self.categories == "auto":
                cats.append(_sorted_unique(arr[:, i].tolist()))
            else:
                cats.append(list(self.categories[i]))
        self.categories_ = cats
        return self

    def transform(self, X):
        if not hasattr(self, "categories_"):
            raise NotFittedError("OrdinalEncoder 尚未 fit")
        arr = _as_2d_obj(X)
        out = np.full(arr.shape, np.nan, dtype=float)
        for i in range(arr.shape[1]):
            mapping = {c: j for j, c in enumerate(self.categories_[i])}
            for r in range(arr.shape[0]):
                v = arr[r, i]
                if v in mapping:
                    out[r, i] = mapping[v]
                elif self.handle_unknown == "error":
                    raise ValueError("OrdinalEncoder 遇到未知类别：%r" % (v,))
        return out

    def fit_transform(self, X, y=None):
        return self.fit(X, y).transform(X)

    def inverse_transform(self, X):
        if not hasattr(self, "categories_"):
            raise NotFittedError("OrdinalEncoder 尚未 fit")
        arr = _as_2d(X)
        out = []
        for r in range(arr.shape[0]):
            row = []
            for i in range(arr.shape[1]):
                idx = int(round(arr[r, i]))
                cats = self.categories_[i]
                row.append(cats[idx] if 0 <= idx < len(cats) else None)
            out.append(row)
        return np.asarray(out, dtype=object)


class LabelEncoder:
    def __init__(self):
        pass

    def fit(self, y):
        vals = _as_1d_list(y)
        self.classes_ = np.asarray(_sorted_unique(vals), dtype=object)
        return self

    def transform(self, y):
        if not hasattr(self, "classes_"):
            raise NotFittedError("LabelEncoder 尚未 fit")
        mapping = {c: i for i, c in enumerate(self.classes_.tolist())}
        out = []
        for v in _as_1d_list(y):
            if v not in mapping:
                raise ValueError("LabelEncoder 遇到未知标签：%r" % (v,))
            out.append(mapping[v])
        return np.asarray(out, dtype=int)

    def fit_transform(self, y):
        return self.fit(y).transform(y)

    def inverse_transform(self, y):
        if not hasattr(self, "classes_"):
            raise NotFittedError("LabelEncoder 尚未 fit")
        return np.asarray([self.classes_[int(i)] for i in _as_1d_list(y)], dtype=object)


class SimpleImputer:
    def __init__(self, missing_values=np.nan, strategy="mean", fill_value=None, **kwargs):
        self.missing_values = missing_values
        self.strategy = strategy
        self.fill_value = fill_value

    def _is_missing(self, arr):
        if isinstance(self.missing_values, float) and np.isnan(self.missing_values):
            return np.isnan(arr)
        return arr == self.missing_values

    def fit(self, X, y=None):
        arr = _as_2d(X)
        self.n_features_in_ = arr.shape[1]
        miss = self._is_missing(arr)
        stats = []
        for j in range(arr.shape[1]):
            col = arr[~miss[:, j], j]
            if self.strategy == "mean":
                val = float(np.mean(col)) if len(col) else np.nan
            elif self.strategy == "median":
                val = float(np.median(col)) if len(col) else np.nan
            elif self.strategy == "most_frequent":
                if len(col) == 0:
                    val = np.nan
                else:
                    vals, counts = np.unique(col, return_counts=True)
                    val = float(vals[int(np.argmax(counts))])
            elif self.strategy == "constant":
                val = float(self.fill_value if self.fill_value is not None else 0)
            else:
                raise ValueError("SimpleImputer 不支持 strategy：%r" % (self.strategy,))
            stats.append(val)
        self.statistics_ = np.asarray(stats, dtype=float)
        return self

    def transform(self, X):
        if not hasattr(self, "statistics_"):
            raise NotFittedError("SimpleImputer 尚未 fit")
        arr = _as_2d(X).copy()
        miss = self._is_missing(arr)
        for j in range(arr.shape[1]):
            arr[miss[:, j], j] = self.statistics_[j]
        return arr

    def fit_transform(self, X, y=None):
        return self.fit(X, y).transform(X)


class PolynomialFeatures:
    def __init__(self, degree=2, interaction_only=False, include_bias=True, **kwargs):
        self.degree = degree
        self.interaction_only = interaction_only
        self.include_bias = include_bias

    def _combos(self, n_features):
        combos = []
        if self.include_bias:
            combos.append((0, ()))
        if self.interaction_only:
            from itertools import combinations
            for d in range(1, self.degree + 1):
                for c in combinations(range(n_features), d):
                    combos.append((d, tuple((i, 1) for i in c)))
        else:
            def rec(start, d, cur):
                if d == 0:
                    combos.append((sum(cnt for _, cnt in cur), tuple(cur)))
                    return
                for i in range(start, n_features):
                    rec(i, d - 1, cur + [(i, 1)])
            for deg in range(1, self.degree + 1):
                rec(0, deg, [])
        return combos

    def fit(self, X, y=None):
        arr = _as_2d(X)
        self.n_features_in_ = arr.shape[1]
        self._combos_cache = self._combos(arr.shape[1])
        self.n_output_features_ = len(self._combos_cache)
        return self

    def transform(self, X):
        if not hasattr(self, "_combos_cache"):
            raise NotFittedError("PolynomialFeatures 尚未 fit")
        arr = _as_2d(X)
        cols = []
        for _, combo in self._combos_cache:
            if not combo:
                cols.append(np.ones(arr.shape[0]))
            else:
                col = np.ones(arr.shape[0])
                for idx, cnt in combo:
                    col = col * (arr[:, idx] ** cnt)
                cols.append(col)
        if not cols:
            return np.zeros((arr.shape[0], 0), dtype=float)
        return np.column_stack(cols)

    def fit_transform(self, X, y=None):
        return self.fit(X, y).transform(X)

    def get_feature_names_out(self, input_features=None):
        if not hasattr(self, "_combos_cache"):
            raise NotFittedError("PolynomialFeatures 尚未 fit")
        if input_features is None:
            input_features = ["x%d" % i for i in range(self.n_features_in_)]
        names = []
        for _, combo in self._combos_cache:
            if not combo:
                names.append("1")
            else:
                parts = []
                for idx, cnt in combo:
                    parts.append(input_features[idx] if cnt == 1 else "%s^%d" % (input_features[idx], cnt))
                names.append(" ".join(parts))
        return np.asarray(names, dtype=object)


_SK_SUPPORTED = [
    "StandardScaler", "MinMaxScaler", "MaxAbsScaler", "RobustScaler", "Binarizer",
    "PolynomialFeatures", "OneHotEncoder", "OrdinalEncoder", "LabelEncoder", "SimpleImputer"
]
_SKLEARN_PREPROCESSING = {}
for _name in _SK_SUPPORTED:
    _SKLEARN_PREPROCESSING[_name] = globals()[_name]

_sk_root = types.ModuleType("sklearn")
_sk_pre = types.ModuleType("sklearn.preprocessing")
_sk_root._dt_mock = True
_sk_pre._dt_mock = True


def _sk_root_getattr(name):
    raise AttributeError("模拟 sklearn 仅支持 preprocessing 模块，未支持属性：%s" % name)


def _sk_pre_getattr(name):
    raise AttributeError("模拟 sklearn.preprocessing 暂不支持：%s（支持：%s）" % (name, ", ".join(_SK_SUPPORTED)))


for _name, _cls in _SKLEARN_PREPROCESSING.items():
    setattr(_sk_pre, _name, _cls)
_sk_root.preprocessing = _sk_pre
_sk_root.__getattr__ = _sk_root_getattr
_sk_pre.__getattr__ = _sk_pre_getattr


# ============================================================
# 模拟 matplotlib.pyplot（仅二维）
# ============================================================

_DT_MOCK_FIGURES = []
_DT_MOCK_CURRENT = None


class _MockAxes:
    def __init__(self, figure):
        self._fig = figure

    def plot(self, *args, **kwargs):
        _mpl_add_plot(self._fig, args, kwargs)
        return self

    def bar(self, *args, **kwargs):
        _mpl_add_bar(self._fig, args, kwargs)
        return self

    def barh(self, *args, **kwargs):
        _mpl_add_barh(self._fig, args, kwargs)
        return self

    def scatter(self, *args, **kwargs):
        _mpl_add_scatter(self._fig, args, kwargs)
        return self

    def pie(self, *args, **kwargs):
        _mpl_add_pie(self._fig, args, kwargs)
        return self

    def hist(self, *args, **kwargs):
        _mpl_add_hist(self._fig, args, kwargs)
        return self

    def set_title(self, label, **kwargs):
        self._fig.title = str(label)
        return self

    def set_xlabel(self, label, **kwargs):
        self._fig.xlabel = str(label)
        return self

    def set_ylabel(self, label, **kwargs):
        self._fig.ylabel = str(label)
        return self

    def legend(self, *args, **kwargs):
        self._fig.legend = True
        return self

    def grid(self, visible=True, **kwargs):
        self._fig.grid = bool(visible)
        return self

    def set_xticks(self, ticks, labels=None, **kwargs):
        self._fig.xticks = _to_list(ticks)
        self._fig.xticklabels = _to_list(labels) if labels is not None else None
        return self

    def set_yticks(self, ticks, labels=None, **kwargs):
        self._fig.yticks = _to_list(ticks)
        self._fig.yticklabels = _to_list(labels) if labels is not None else None
        return self

    def set_xlim(self, left=None, right=None, **kwargs):
        self._fig.xlim = (left, right)
        return self

    def set_ylim(self, bottom=None, top=None, **kwargs):
        self._fig.ylim = (bottom, top)
        return self

    def __getattr__(self, name):
        raise AttributeError("模拟 matplotlib Axes 暂不支持方法：%s（支持 plot/bar/barh/scatter/pie/hist/set_title/set_xlabel/set_ylabel/legend/grid/set_xticks/set_yticks/set_xlim/set_ylim）" % name)


class _MockFigure:
    def __init__(self):
        self.series = []
        self.title = ""
        self.xlabel = ""
        self.ylabel = ""
        self.legend = False
        self.grid = False
        self.xlim = None
        self.ylim = None
        self.xticks = None
        self.yticks = None
        self.xticklabels = None
        self.yticklabels = None
        self.axes = _MockAxes(self)

    def savefig(self, *args, **kwargs):
        return None

    def suptitle(self, label, **kwargs):
        self.title = str(label)
        return None


def _to_list(v):
    if isinstance(v, (pd.Series, pd.Index)):
        vals = v.tolist()
    elif isinstance(v, pd.DataFrame):
        vals = v.iloc[:, 0].tolist()
    elif isinstance(v, np.ndarray):
        vals = v.tolist()
    elif isinstance(v, (list, tuple)):
        vals = list(v)
    else:
        return [v]
    out = []
    for x in vals:
        if isinstance(x, np.generic):
            x = x.item()
        if isinstance(x, float) and x != x:
            out.append(None)
        else:
            out.append(x)
    return out


def _to_matrix(v):
    if isinstance(v, pd.DataFrame):
        arr = v.to_numpy()
    elif isinstance(v, pd.Series):
        arr = v.to_numpy().reshape(-1, 1)
    else:
        arr = np.asarray(v)
    if arr.ndim == 1:
        return [[x] for x in _to_list(arr)]
    return [_to_list(row) for row in arr]


def _mpl_new_figure():
    global _DT_MOCK_CURRENT
    fig = _MockFigure()
    _DT_MOCK_FIGURES.append(fig)
    _DT_MOCK_CURRENT = fig
    return fig


def _mpl_current_figure():
    global _DT_MOCK_CURRENT
    if _DT_MOCK_CURRENT is None:
        return _mpl_new_figure()
    return _DT_MOCK_CURRENT


def _mpl_style(kwargs):
    out = {}
    color = kwargs.get("color", kwargs.get("c"))
    if color is not None:
        out["color"] = color if isinstance(color, str) else str(color)
    ls = kwargs.get("linestyle", kwargs.get("ls"))
    if ls:
        ls_map = {"--": "dashed", ":": "dotted", "-.": "dashdot", "-": "solid"}
        out["linestyle"] = ls_map.get(ls, ls)
    label = kwargs.get("label")
    if label is not None:
        out["name"] = str(label)
    marker = kwargs.get("marker")
    if marker:
        out["marker"] = str(marker)
    return out


def _mpl_add_plot(fig, args, kwargs):
    if not args:
        raise ValueError("plot 需要至少一个数据参数")
    if len(args) == 1:
        ys = _to_matrix(args[0])
        x = list(range(len(ys)))
    else:
        x = _to_list(args[0])
        ys = _to_matrix(args[1])
        if len(args) >= 3 and isinstance(args[2], str) and len(args[2]) <= 3:
            fmt = args[2]
            for ch in fmt:
                if ch in "rgbcmykw":
                    kwargs.setdefault("color", ch)
                elif ch == "--":
                    kwargs.setdefault("linestyle", "--")
                elif ch == ":":
                    kwargs.setdefault("linestyle", ":")
    style = _mpl_style(kwargs)
    ncols = len(ys[0]) if ys and isinstance(ys[0], list) else 1
    for j in range(ncols):
        ycol = [row[j] for row in ys] if ncols > 1 else _to_list(args[-1]) if len(args) <= 2 else [row[0] for row in ys]
        if len(args) >= 2 and ncols > 1:
            ycol = [row[j] for row in ys]
        elif len(args) == 1:
            ycol = [row[0] for row in ys]
        entry = {"kind": "line", "x": x, "y": ycol}
        entry.update(style)
        if ncols > 1 and "name" not in entry:
            entry["name"] = "series%d" % (j + 1)
        fig.series.append(entry)
    return fig.series[-1]


def _mpl_add_bar(fig, args, kwargs):
    if len(args) < 2:
        raise ValueError("bar 需要 x 和 height 参数")
    x = _to_list(args[0])
    y = _to_list(args[1])
    entry = {"kind": "bar", "x": x, "y": y}
    entry.update(_mpl_style(kwargs))
    fig.series.append(entry)
    return entry


def _mpl_add_barh(fig, args, kwargs):
    if len(args) < 2:
        raise ValueError("barh 需要 y 和 width 参数")
    y = _to_list(args[0])
    w = _to_list(args[1])
    entry = {"kind": "bar", "x": y, "y": w, "horizontal": True}
    entry.update(_mpl_style(kwargs))
    fig.series.append(entry)
    return entry


def _mpl_add_scatter(fig, args, kwargs):
    if len(args) < 2:
        raise ValueError("scatter 需要 x 和 y 参数")
    xs = _to_list(args[0])
    ys = _to_list(args[1])
    entry = {"kind": "scatter", "x": xs, "y": ys}
    entry.update(_mpl_style(kwargs))
    if kwargs.get("s") is not None:
        entry["size"] = kwargs.get("s")
    fig.series.append(entry)
    return entry


def _mpl_add_pie(fig, args, kwargs):
    if not args:
        raise ValueError("pie 需要数据参数")
    vals = _to_list(args[0])
    labels = kwargs.get("labels")
    if labels is None and len(args) >= 2 and isinstance(args[1], (list, tuple, np.ndarray, pd.Series)):
        labels = _to_list(args[1])
    if labels is None:
        labels = [str(i + 1) for i in range(len(vals))]
    data = []
    for i, v in enumerate(vals):
        name = labels[i] if i < len(labels) else str(i + 1)
        data.append({"name": str(name), "value": v})
    entry = {"kind": "pie", "data": data}
    if kwargs.get("label") is not None:
        entry["name"] = str(kwargs.get("label"))
    fig.series.append(entry)
    return entry


def _mpl_add_hist(fig, args, kwargs):
    if not args:
        raise ValueError("hist 需要数据参数")
    arr = np.asarray(_to_list(args[0]), dtype=float)
    bins = kwargs.get("bins", 10)
    if isinstance(bins, (list, tuple, np.ndarray)):
        edges = np.asarray(bins, dtype=float)
    else:
        edges = np.linspace(float(np.min(arr)), float(np.max(arr)), int(bins) + 1)
    counts, edges = np.histogram(arr, bins=edges)
    labels = ["%.2f~%.2f" % (edges[i], edges[i + 1]) for i in range(len(counts))]
    entry = {"kind": "bar", "x": labels, "y": counts.tolist()}
    entry.update(_mpl_style(kwargs))
    fig.series.append(entry)
    return entry


def _mpl_figure(*args, **kwargs):
    return _mpl_new_figure()


def _mpl_subplots(nrows=1, ncols=1, **kwargs):
    if int(nrows) * int(ncols) != 1:
        raise NotImplementedError("模拟 matplotlib 仅支持单子图二维绘图（subplots(1, 1)）")
    fig = _mpl_new_figure()
    return fig, fig.axes


def _mpl_plot(*args, **kwargs):
    return _mpl_add_plot(_mpl_current_figure(), args, kwargs)


def _mpl_bar(*args, **kwargs):
    return _mpl_add_bar(_mpl_current_figure(), args, kwargs)


def _mpl_barh(*args, **kwargs):
    return _mpl_add_barh(_mpl_current_figure(), args, kwargs)


def _mpl_scatter(*args, **kwargs):
    return _mpl_add_scatter(_mpl_current_figure(), args, kwargs)


def _mpl_pie(*args, **kwargs):
    return _mpl_add_pie(_mpl_current_figure(), args, kwargs)


def _mpl_hist(*args, **kwargs):
    return _mpl_add_hist(_mpl_current_figure(), args, kwargs)


def _mpl_title(label, **kwargs):
    _mpl_current_figure().title = str(label)


def _mpl_xlabel(label, **kwargs):
    _mpl_current_figure().xlabel = str(label)


def _mpl_ylabel(label, **kwargs):
    _mpl_current_figure().ylabel = str(label)


def _mpl_legend(*args, **kwargs):
    _mpl_current_figure().legend = True


def _mpl_grid(visible=True, **kwargs):
    _mpl_current_figure().grid = bool(visible)


def _mpl_xticks(ticks, labels=None, **kwargs):
    fig = _mpl_current_figure()
    fig.xticks = _to_list(ticks)
    fig.xticklabels = _to_list(labels) if labels is not None else None


def _mpl_yticks(ticks, labels=None, **kwargs):
    fig = _mpl_current_figure()
    fig.yticks = _to_list(ticks)
    fig.yticklabels = _to_list(labels) if labels is not None else None


def _mpl_xlim(left=None, right=None, **kwargs):
    _mpl_current_figure().xlim = (left, right)


def _mpl_ylim(bottom=None, top=None, **kwargs):
    _mpl_current_figure().ylim = (bottom, top)


def _mpl_tight_layout(*args, **kwargs):
    return None


def _mpl_show(*args, **kwargs):
    return None


def _mpl_savefig(*args, **kwargs):
    return None


def _mpl_axis(*args, **kwargs):
    return None


_MPL_SUPPORTED = [
    "figure", "subplots", "plot", "bar", "barh", "scatter", "pie", "hist",
    "title", "xlabel", "ylabel", "legend", "grid", "xticks", "yticks",
    "xlim", "ylim", "tight_layout", "show", "savefig"
]
_MPL_FUNCS = {
    "figure": _mpl_figure, "subplots": _mpl_subplots, "plot": _mpl_plot,
    "bar": _mpl_bar, "barh": _mpl_barh, "scatter": _mpl_scatter,
    "pie": _mpl_pie, "hist": _mpl_hist, "title": _mpl_title,
    "xlabel": _mpl_xlabel, "ylabel": _mpl_ylabel, "legend": _mpl_legend,
    "grid": _mpl_grid, "xticks": _mpl_xticks, "yticks": _mpl_yticks,
    "xlim": _mpl_xlim, "ylim": _mpl_ylim, "tight_layout": _mpl_tight_layout,
    "show": _mpl_show, "savefig": _mpl_savefig, "axis": _mpl_axis,
}

_mpl_root = types.ModuleType("matplotlib")
_mpl_py = types.ModuleType("matplotlib.pyplot")
_mpl_root._dt_mock = True
_mpl_py._dt_mock = True


def _mpl_py_getattr(name):
    raise AttributeError("模拟 matplotlib.pyplot 暂不支持：%s（支持：%s）" % (name, ", ".join(_MPL_SUPPORTED)))


for _name, _fn in _MPL_FUNCS.items():
    setattr(_mpl_py, _name, _fn)
_mpl_root.pyplot = _mpl_py
_mpl_root.__getattr__ = lambda name: (_ for _ in ()).throw(AttributeError("模拟 matplotlib 仅支持 pyplot 二维绘图，未支持属性：%s" % name))
_mpl_py.__getattr__ = _mpl_py_getattr


def _mpl_fig_to_option(fig):
    if not fig.series:
        return None
    kinds = [s.get("kind") for s in fig.series]
    title = {"text": fig.title} if fig.title else None
    if all(k == "pie" for k in kinds):
        series = []
        for i, s in enumerate(fig.series):
            item = {"type": "pie", "name": s.get("name") or ("饼图" if len(fig.series) == 1 else "饼图%d" % (i + 1)),
                    "data": s.get("data", []), "radius": "60%"}
            series.append(item)
        opt = {"series": series}
        if title:
            opt["title"] = title
        return opt
    if any(k == "pie" for k in kinds):
        series = []
        for i, s in enumerate(fig.series):
            if s.get("kind") == "pie":
                series.append({"type": "pie", "name": s.get("name") or "饼图", "data": s.get("data", []), "radius": "60%"})
        opt = {"series": series}
        if title:
            opt["title"] = title
        return opt
    all_scatter = all(k == "scatter" for k in kinds)
    horizontal = any(s.get("horizontal") for s in fig.series)
    series = []
    for i, s in enumerate(fig.series):
        name = s.get("name") or "series%d" % (i + 1)
        item = {"type": s.get("kind") or "line", "name": name}
        if s.get("kind") == "scatter":
            data = []
            xs = s.get("x", [])
            ys = s.get("y", [])
            for j in range(min(len(xs), len(ys))):
                data.append([xs[j], ys[j]])
            item["data"] = data
        else:
            item["data"] = s.get("y", [])
        if s.get("color"):
            color = s.get("color")
            item["itemStyle"] = {"color": color}
            if s.get("kind") == "line":
                item["lineStyle"] = {"color": color}
        if s.get("linestyle"):
            item["lineStyle"] = dict(item.get("lineStyle") or {}, type=s.get("linestyle"))
        if s.get("size") is not None:
            item["symbolSize"] = s.get("size")
        series.append(item)
    opt = {"series": series}
    if title:
        opt["title"] = title
    if all_scatter:
        xaxis = {"type": "value"}
        yaxis = {"type": "value"}
        if fig.xlabel:
            xaxis["name"] = fig.xlabel
        if fig.ylabel:
            yaxis["name"] = fig.ylabel
        opt["xAxis"] = xaxis
        opt["yAxis"] = yaxis
    else:
        first = fig.series[0]
        if horizontal:
            opt["xAxis"] = {"type": "value", "name": fig.xlabel or ""}
            opt["yAxis"] = {"type": "category", "data": first.get("x", []), "name": fig.ylabel or ""}
        else:
            opt["xAxis"] = {"type": "category", "data": first.get("x", []), "name": fig.xlabel or ""}
            opt["yAxis"] = {"type": "value", "name": fig.ylabel or ""}
    if fig.legend or len(series) > 1:
        opt["legend"] = {"data": [s["name"] for s in series]}
    if fig.grid:
        for ax in ("xAxis", "yAxis"):
            if isinstance(opt.get(ax), dict):
                opt[ax]["splitLine"] = {"show": True}
    if fig.xlim and isinstance(opt.get("xAxis"), dict) and opt["xAxis"].get("type") == "value":
        l, r = fig.xlim
        if l is not None:
            opt["xAxis"]["min"] = l
        if r is not None:
            opt["xAxis"]["max"] = r
    if fig.ylim and isinstance(opt.get("yAxis"), dict) and opt["yAxis"].get("type") == "value":
        b, t = fig.ylim
        if b is not None:
            opt["yAxis"]["min"] = b
        if t is not None:
            opt["yAxis"]["max"] = t
    return opt


def _dt_mock_get_charts():
    charts = []
    for fig in _DT_MOCK_FIGURES:
        try:
            opt = _mpl_fig_to_option(fig)
            if opt is not None:
                charts.append(opt)
        except Exception:
            pass
    return charts


def _dt_mock_reset():
    global _DT_MOCK_FIGURES, _DT_MOCK_CURRENT
    for name in ("sklearn", "sklearn.preprocessing", "matplotlib", "matplotlib.pyplot"):
        mod = sys.modules.get(name)
        if mod is not None and getattr(mod, "_dt_mock", False):
            try:
                del sys.modules[name]
            except Exception:
                pass
    _DT_MOCK_FIGURES = []
    _DT_MOCK_CURRENT = None


def _dt_mock_prepare(src):
    _dt_mock_reset()
    lines = str(src).split("\n")
    out = []
    need_sk = False
    need_mpl = False
    for ln in lines:
        stripped = ln.lstrip()
        indent = ln[:len(ln) - len(stripped)]
        if stripped.startswith("!"):
            body = stripped[1:].strip()
            if re.match(r"^(import|from)\s+", body) and re.search(r"\b(sklearn|matplotlib)\b", body):
                out.append(indent + body)
                if re.search(r"\bsklearn\b", body):
                    need_sk = True
                if re.search(r"\bmatplotlib\b", body):
                    need_mpl = True
                continue
        out.append(ln)
    if need_sk:
        sys.modules["sklearn"] = _sk_root
        sys.modules["sklearn.preprocessing"] = _sk_pre
    if need_mpl:
        sys.modules["matplotlib"] = _mpl_root
        sys.modules["matplotlib.pyplot"] = _mpl_py
    return "\n".join(out)
