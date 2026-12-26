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
    def __init__(self, categories="auto", drop=None, handle_unknown="error",
                 sparse_output=False, sparse=False, **kwargs):
        self.categories = categories
        self.drop = drop
        self.handle_unknown = handle_unknown
        self.sparse_output = sparse_output or sparse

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
            ci = list(self.categories_[i])
            known = set(ci)
            col = arr[:, i]
            bad = [v for v in col.tolist() if v not in known]
            if bad and self.handle_unknown != "ignore":
                raise ValueError("OneHotEncoder 遇到未知类别：%r" % (bad[0],))
            cats = ci[1:] if self.drop == "first" else ci
            for c in cats:
                cols.append((col == c).astype(float))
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
            cats = list(ci)[1:] if self.drop == "first" else list(ci)
            for c in cats:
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


class Normalizer:
    def __init__(self, norm="l2", copy=True):
        self.norm = norm

    def fit(self, X, y=None):
        arr = _as_2d(X)
        self.n_features_in_ = arr.shape[1]
        return self

    def transform(self, X):
        arr = _as_2d(X).copy()
        if self.norm == "l2":
            norms = np.sqrt(np.sum(arr ** 2, axis=1, keepdims=True))
        elif self.norm == "l1":
            norms = np.sum(np.abs(arr), axis=1, keepdims=True)
        elif self.norm == "max":
            norms = np.max(np.abs(arr), axis=1, keepdims=True)
        else:
            raise ValueError("Normalizer 的 norm 只支持 'l1'、'l2'、'max'")
        norms = np.where(norms == 0, 1.0, norms)
        return arr / norms

    def fit_transform(self, X, y=None):
        return self.fit(X).transform(X)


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


class PCA:
    def __init__(self, n_components=None, whiten=False, **kwargs):
        self.n_components = n_components
        self.whiten = whiten

    def fit(self, X, y=None):
        arr = _as_2d(X)
        self.mean_ = arr.mean(axis=0)
        Xc = arr - self.mean_
        U, S, Vt = np.linalg.svd(Xc, full_matrices=False)
        n_samples, n_features = Xc.shape
        self.n_features_in_ = n_features
        n_sv = len(S)
        ev = (S ** 2) / max(1, n_samples - 1)
        total = float(np.sum(ev))
        n_comp = self.n_components
        if n_comp is None:
            n_comp = n_sv
        elif isinstance(n_comp, float) and 0 < n_comp < 1:
            n_comp = int(np.ceil(n_comp * n_sv))
        n_comp = int(n_comp)
        if n_comp < 1 or n_comp > n_sv:
            raise ValueError("n_components=%r 超出范围：当前数据最多可降到 %d 维" % (self.n_components, n_sv))
        self.n_components_ = n_comp
        self.components_ = Vt[:n_comp]
        self.singular_values_ = S[:n_comp]
        self.explained_variance_ = ev[:n_comp]
        self.explained_variance_ratio_ = (ev[:n_comp] / total) if total > 0 else np.zeros(n_comp)
        return self

    def transform(self, X):
        if not hasattr(self, "components_"):
            raise NotFittedError("PCA 尚未 fit")
        arr = _as_2d(X)
        return (arr - self.mean_) @ self.components_.T

    def fit_transform(self, X, y=None):
        return self.fit(X).transform(X)

    def inverse_transform(self, X):
        if not hasattr(self, "components_"):
            raise NotFittedError("PCA 尚未 fit")
        return _as_2d(X) @ self.components_ + self.mean_


class LinearDiscriminantAnalysis:
    def __init__(self, n_components=None, solver="svd", **kwargs):
        self.n_components = n_components
        self.solver = solver

    def fit(self, X, y):
        arr = _as_2d(X)
        yv = np.asarray(_as_1d_list(y))
        if len(yv) != arr.shape[0]:
            raise ValueError("X 和 y 的样本数不一致：%d != %d" % (arr.shape[0], len(yv)))
        classes = _sorted_unique(yv.tolist())
        n_features = arr.shape[1]
        n_classes = len(classes)
        max_comp = min(n_features, n_classes - 1)
        if self.n_components is None:
            n_comp = max_comp
        else:
            n_comp = int(self.n_components)
        if n_comp < 1 or n_comp > max_comp:
            raise ValueError("n_components cannot be larger than min(n_features, n_classes - 1).")
        self.classes_ = np.asarray(classes, dtype=object)
        self.n_features_in_ = n_features
        overall = arr.mean(axis=0)
        Sw = np.zeros((n_features, n_features), dtype=float)
        Sb = np.zeros((n_features, n_features), dtype=float)
        for c in classes:
            mask = yv == c
            if not np.any(mask):
                continue
            Xc = arr[mask]
            mc = Xc.mean(axis=0)
            diff = Xc - mc
            Sw += diff.T @ diff
            d = (mc - overall).reshape(-1, 1)
            Sb += int(np.sum(mask)) * (d @ d.T)
        Sw = Sw + np.eye(n_features) * 1e-6
        try:
            M = np.linalg.solve(Sw, Sb)
        except Exception:
            M = np.linalg.pinv(Sw) @ Sb
        eigvals, eigvecs = np.linalg.eig(M)
        order = np.argsort(eigvals.real)[::-1]
        eigvals = eigvals.real[order]
        eigvecs = eigvecs.real[:, order]
        self.scalings_ = eigvecs[:, :n_comp]
        ev_pos = np.maximum(eigvals[:n_comp], 0)
        total = float(np.sum(ev_pos))
        self.explained_variance_ratio_ = ev_pos / total if total > 0 else np.zeros(n_comp)
        self.n_components_ = n_comp
        return self

    def transform(self, X):
        if not hasattr(self, "scalings_"):
            raise NotFittedError("LDA 尚未 fit")
        return _as_2d(X) @ self.scalings_

    def fit_transform(self, X, y=None):
        if y is None:
            raise ValueError("LDA 是有监督降维，fit_transform 必须同时传入 X 和 y")
        return self.fit(X, y).transform(X)


# ============================================================
# 模拟 sklearn.datasets（少量内置示例数据，供教学使用）
# ============================================================

class _Bunch(dict):
    def __getattr__(self, key):
        try:
            return self[key]
        except KeyError:
            raise AttributeError(key)

    def __setattr__(self, key, value):
        self[key] = value


def _make_toy_dataset(seed, n_samples, n_features, n_classes, feature_names, target_names):
    rng = np.random.default_rng(seed)
    per = n_samples // n_classes
    xs = []
    ys = []
    for ci in range(n_classes):
        center = np.linspace(-2.0 + ci * 1.5, 2.0 + ci * 1.5, n_features)
        block = rng.normal(loc=center, scale=0.55, size=(per, n_features))
        xs.append(block)
        ys.extend([ci] * per)
    data = np.vstack(xs)
    # 若不能整除，补足余数样本
    while data.shape[0] < n_samples:
        data = np.vstack([data, data[:1] + rng.normal(0, 0.05, size=(1, n_features))])
        ys.append(int(rng.integers(0, n_classes)))
    return np.round(data, 3), np.asarray(ys[:n_samples], dtype=int)


def _load_toy(seed, n_samples, n_features, n_classes, feature_names, target_names, desc, return_X_y=False):
    data, target = _make_toy_dataset(seed, n_samples, n_features, n_classes, feature_names, target_names)
    if return_X_y:
        return data, target
    return _Bunch(
        data=data,
        target=target,
        feature_names=list(feature_names),
        target_names=list(target_names),
        DESCR=desc,
    )


def load_iris(return_X_y=False):
    return _load_toy(
        7, 45, 4, 3,
        ["sepal length (cm)", "sepal width (cm)", "petal length (cm)", "petal width (cm)"],
        ["setosa", "versicolor", "virginica"],
        "模拟鸢尾花数据集（教学用小型数据）：3 类，每类 15 个样本，4 个特征。",
        return_X_y,
    )


def load_wine(return_X_y=False):
    return _load_toy(
        13, 54, 5, 3,
        ["alcohol", "malic_acid", "ash", "alcalinity_of_ash", "color_intensity"],
        ["class_0", "class_1", "class_2"],
        "模拟葡萄酒数据集（教学用小型数据）：3 类，每类 18 个样本，5 个特征。",
        return_X_y,
    )


def load_breast_cancer(return_X_y=False):
    return _load_toy(
        21, 40, 4, 2,
        ["mean radius", "mean texture", "mean perimeter", "mean area"],
        ["malignant", "benign"],
        "模拟乳腺癌数据集（教学用小型数据）：2 类，每类 20 个样本，4 个特征。",
        return_X_y,
    )


_SK_SUPPORTED = [
    "StandardScaler", "MinMaxScaler", "MaxAbsScaler", "RobustScaler", "Normalizer",
    "Binarizer", "PolynomialFeatures", "OneHotEncoder", "OrdinalEncoder",
    "LabelEncoder", "SimpleImputer"
]
_SKLEARN_PREPROCESSING = {}
for _name in _SK_SUPPORTED:
    _SKLEARN_PREPROCESSING[_name] = globals()[_name]

_sk_root = types.ModuleType("sklearn")
_sk_pre = types.ModuleType("sklearn.preprocessing")
_sk_dec = types.ModuleType("sklearn.decomposition")
_sk_da = types.ModuleType("sklearn.discriminant_analysis")
_sk_ds = types.ModuleType("sklearn.datasets")
for _m in (_sk_root, _sk_pre, _sk_dec, _sk_da, _sk_ds):
    _m._dt_mock = True


def _sk_root_getattr(name):
    raise AttributeError("模拟 sklearn 支持 preprocessing / decomposition / discriminant_analysis / datasets，未支持属性：%s" % name)


def _sk_pre_getattr(name):
    raise AttributeError("模拟 sklearn.preprocessing 暂不支持：%s（支持：%s）" % (name, ", ".join(_SK_SUPPORTED)))


for _name, _cls in _SKLEARN_PREPROCESSING.items():
    setattr(_sk_pre, _name, _cls)
setattr(_sk_dec, "PCA", PCA)
setattr(_sk_da, "LinearDiscriminantAnalysis", LinearDiscriminantAnalysis)
setattr(_sk_ds, "load_iris", load_iris)
setattr(_sk_ds, "load_wine", load_wine)
setattr(_sk_ds, "load_breast_cancer", load_breast_cancer)
_sk_root.preprocessing = _sk_pre
_sk_root.decomposition = _sk_dec
_sk_root.discriminant_analysis = _sk_da
_sk_root.datasets = _sk_ds
_sk_root.__getattr__ = _sk_root_getattr
_sk_pre.__getattr__ = _sk_pre_getattr
_sk_dec.__getattr__ = lambda name: (_ for _ in ()).throw(AttributeError("模拟 sklearn.decomposition 暂不支持：%s（支持：PCA）" % name))
_sk_da.__getattr__ = lambda name: (_ for _ in ()).throw(AttributeError("模拟 sklearn.discriminant_analysis 暂不支持：%s（支持：LinearDiscriminantAnalysis）" % name))
_sk_ds.__getattr__ = lambda name: (_ for _ in ()).throw(AttributeError("模拟 sklearn.datasets 暂不支持：%s（支持：load_iris / load_wine / load_breast_cancer）" % name))


# ============================================================
# 模拟 matplotlib.pyplot（仅二维）
# ============================================================

_DT_MOCK_FIGURES = []
_DT_MOCK_CURRENT = None
_DT_MOCK_GROUP_COUNTER = 0
_DT_MOCK_CURRENT_GROUP = None


def _mpl_new_group():
    global _DT_MOCK_GROUP_COUNTER, _DT_MOCK_CURRENT_GROUP
    _DT_MOCK_GROUP_COUNTER += 1
    _DT_MOCK_CURRENT_GROUP = "g%d" % _DT_MOCK_GROUP_COUNTER
    return _DT_MOCK_CURRENT_GROUP


def _mpl_cur_group():
    global _DT_MOCK_CURRENT_GROUP
    if _DT_MOCK_CURRENT_GROUP is None:
        return _mpl_new_group()
    return _DT_MOCK_CURRENT_GROUP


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
        if kwargs.get("rotation") is not None:
            try:
                self._fig.xtick_rotation = float(kwargs.get("rotation"))
            except Exception:
                pass
        return self

    def set_yticks(self, ticks, labels=None, **kwargs):
        self._fig.yticks = _to_list(ticks)
        self._fig.yticklabels = _to_list(labels) if labels is not None else None
        if kwargs.get("rotation") is not None:
            try:
                self._fig.ytick_rotation = float(kwargs.get("rotation"))
            except Exception:
                pass
        return self

    def set_xticklabels(self, labels, **kwargs):
        self._fig.xticklabels = [str(x) for x in _to_list(labels)]
        return self

    def set_yticklabels(self, labels, **kwargs):
        self._fig.yticklabels = [str(x) for x in _to_list(labels)]
        return self

    def tick_params(self, *args, **kwargs):
        # 模拟 matplotlib 坐标轴默认已有刻度线；记录常用的 labelrotation / length
        ax = kwargs.get("axis", "both")
        if kwargs.get("labelrotation") is not None:
            try:
                rot = float(kwargs.get("labelrotation"))
                if ax in ("x", "both"):
                    self._fig.xtick_rotation = rot
                if ax in ("y", "both"):
                    self._fig.ytick_rotation = rot
            except Exception:
                pass
        if kwargs.get("length") is not None:
            try:
                self._fig.tick_length = int(kwargs.get("length"))
            except Exception:
                pass
        return self

    def minorticks_on(self, *args, **kwargs):
        return self

    def minorticks_off(self, *args, **kwargs):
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
        self.xtick_rotation = None
        self.ytick_rotation = None
        self.tick_length = None
        self.layout = None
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


def _mpl_new_figure(layout=None):
    global _DT_MOCK_CURRENT
    fig = _MockFigure()
    if layout:
        fig.layout = dict(layout)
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
        # 数组形式的颜色（每点一色）留给 scatter 单独处理，这里只接受标量
        if isinstance(color, (list, tuple)):
            pass
        else:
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
    bottom = kwargs.get("bottom")
    if bottom is not None:
        entry["bottom"] = _to_list(bottom) if isinstance(bottom, (list, tuple)) else bottom
        # 显式 bottom → 堆叠：本系列打 stack 标签，并回头给同 figure 里之前的垂直 bar 也打上
        entry["stack"] = "total"
        for s in fig.series:
            if s.get("kind") == "bar" and not s.get("horizontal"):
                s["stack"] = "total"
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
    s_val = kwargs.get("s")
    if s_val is not None:
        entry["size"] = _to_list(s_val) if isinstance(s_val, (list, tuple)) else s_val
    c_val = kwargs.get("c")
    if c_val is not None and isinstance(c_val, (list, tuple)):
        entry["colors"] = [str(v) for v in c_val]
    alpha = kwargs.get("alpha")
    if alpha is not None:
        entry["alpha"] = alpha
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
    # matplotlib 直方图默认柱子紧贴；ECharts 柱间默认留 30% 空隙，这里显式设 0，
    # 传了 rwidth 时按 rwidth 换算空隙
    rw = kwargs.get("rwidth")
    if isinstance(rw, (int, float)) and 0 < rw <= 1:
        entry["barCategoryGap"] = "%d%%" % round((1 - rw) * 100)
    else:
        entry["barCategoryGap"] = "0%"
    fig.series.append(entry)
    return entry


def _mpl_add_stackplot(fig, args, kwargs):
    if len(args) < 2:
        raise ValueError("stackplot 需要 x 和至少一组 y 数据")
    x = _to_list(args[0])
    ys = args[1:]
    labels = kwargs.get("labels")
    labels = _to_list(labels) if labels is not None else []
    colors = kwargs.get("colors")
    colors = _to_list(colors) if colors is not None else []
    for i, y in enumerate(ys):
        entry = {
            "kind": "line",
            "x": x,
            "y": _to_list(y),
            "stack": "total",
            "areaStyle": {"opacity": 0.45},
        }
        if i < len(labels):
            entry["name"] = str(labels[i])
        if i < len(colors):
            entry["color"] = colors[i]
        entry.update(_mpl_style({k: v for k, v in kwargs.items() if k not in ("labels", "colors")}))
        fig.series.append(entry)
    return fig.series[-1]


def _mpl_add_boxplot(fig, args, kwargs):
    if not args:
        raise ValueError("boxplot 需要数据参数")
    data = args[0]
    if isinstance(data, pd.DataFrame):
        datasets = [data.iloc[:, j] for j in range(data.shape[1])]
    elif isinstance(data, np.ndarray) and data.ndim == 2:
        datasets = [data[:, j] for j in range(data.shape[1])]
    elif isinstance(data, (list, tuple)):
        if data and isinstance(data[0], (list, tuple, np.ndarray, pd.Series, pd.DataFrame)):
            datasets = list(data)
        else:
            datasets = [data]
    else:
        datasets = [data]
    box = []
    labels = []
    for i, d in enumerate(datasets):
        arr = np.asarray(_to_list(d), dtype=float)
        arr = arr[~np.isnan(arr)]
        if len(arr) == 0:
            continue
        q1, med, q3 = np.percentile(arr, [25, 50, 75])
        box.append([float(np.min(arr)), float(q1), float(med), float(q3), float(np.max(arr))])
        labels.append(str(i + 1))
    entry = {"kind": "boxplot", "box": box, "x": labels, "y": [b[2] for b in box]}
    entry.update(_mpl_style(kwargs))
    fig.series.append(entry)
    return entry


def _mpl_add_imshow(fig, args, kwargs):
    if not args:
        raise ValueError("imshow 需要二维数据")
    mat = _to_matrix(args[0])
    if not mat or not isinstance(mat[0], list):
        raise ValueError("imshow 需要二维数组（几行几列）")
    entry = {"kind": "heatmap", "matrix": mat}
    if kwargs.get("cmap") is not None:
        entry["cmap"] = str(kwargs.get("cmap"))
    fig.series.append(entry)
    return entry


def _mpl_figure(*args, **kwargs):
    _mpl_new_group()
    return _mpl_new_figure()


class _MockAxesGrid:
    def __init__(self, axes, nrows, ncols):
        self._axes = axes
        self.nrows = nrows
        self.ncols = ncols

    def __getitem__(self, key):
        if self.nrows == 1:
            return self._axes[0][key]
        if self.ncols == 1:
            return self._axes[key][0]
        return self._axes[key]

    @property
    def flat(self):
        return [ax for row in self._axes for ax in row]


def _mpl_subplots(nrows=1, ncols=1, **kwargs):
    nrows = int(nrows)
    ncols = int(ncols)
    group = _mpl_new_group()
    grid = []
    for _i in range(nrows):
        row = []
        for _j in range(ncols):
            fig = _mpl_new_figure({
                "group": group, "rows": nrows, "cols": ncols, "row": _i, "col": _j,
                "rowspan": 1, "colspan": 1,
            })
            row.append(fig.axes)
        grid.append(row)
    dummy = _mpl_new_figure()
    if nrows == 1 and ncols == 1:
        return dummy, grid[0][0]
    return dummy, _MockAxesGrid(grid, nrows, ncols)


def _mpl_subplot(*args, **kwargs):
    if len(args) == 1:
        code = int(args[0])
        nrows = code // 100
        ncols = (code // 10) % 10
        idx = code % 10
    else:
        nrows, ncols, idx = [int(a) for a in args[:3]]
    if nrows < 1 or ncols < 1 or idx < 1:
        raise ValueError("subplot 参数不合法：需要 (行数, 列数, 序号)，例如 subplot(2, 2, 1)")
    row = (idx - 1) // ncols
    col = (idx - 1) % ncols
    fig = _mpl_new_figure({
        "group": _mpl_cur_group(), "rows": nrows, "cols": ncols, "row": row, "col": col,
        "rowspan": 1, "colspan": 1,
    })
    return fig.axes


def _mpl_subplot2grid(*args, **kwargs):
    if len(args) < 2:
        raise ValueError("subplot2grid 需要形状和位置两个参数，例如 subplot2grid((2, 2), (0, 0), colspan=2)")
    shape = args[0]
    loc = args[1]
    nrows = int(shape[0])
    ncols = int(shape[1])
    row = int(loc[0])
    col = int(loc[1])
    rowspan = int(args[2]) if len(args) >= 3 else int(kwargs.get("rowspan", 1))
    colspan = int(args[3]) if len(args) >= 4 else int(kwargs.get("colspan", 1))
    if nrows < 1 or ncols < 1 or row < 0 or col < 0 or row >= nrows or col >= ncols:
        raise ValueError("subplot2grid 的位置超出网格范围：%r / %r" % (shape, loc))
    rowspan = max(1, min(rowspan, nrows - row))
    colspan = max(1, min(colspan, ncols - col))
    fig = _mpl_new_figure({
        "group": _mpl_cur_group(), "rows": nrows, "cols": ncols, "row": row, "col": col,
        "rowspan": rowspan, "colspan": colspan,
    })
    return fig.axes


def _mpl_stackplot(*args, **kwargs):
    return _mpl_add_stackplot(_mpl_current_figure(), args, kwargs)


def _mpl_boxplot(*args, **kwargs):
    return _mpl_add_boxplot(_mpl_current_figure(), args, kwargs)


def _mpl_imshow(*args, **kwargs):
    return _mpl_add_imshow(_mpl_current_figure(), args, kwargs)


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


def _mpl_xticks(ticks=None, labels=None, **kwargs):
    fig = _mpl_current_figure()
    if ticks is not None:
        fig.xticks = _to_list(ticks)
        fig.xticklabels = _to_list(labels) if labels is not None else None
    if kwargs.get("rotation") is not None:
        try:
            fig.xtick_rotation = float(kwargs.get("rotation"))
        except Exception:
            pass


def _mpl_yticks(ticks=None, labels=None, **kwargs):
    fig = _mpl_current_figure()
    if ticks is not None:
        fig.yticks = _to_list(ticks)
        fig.yticklabels = _to_list(labels) if labels is not None else None
    if kwargs.get("rotation") is not None:
        try:
            fig.ytick_rotation = float(kwargs.get("rotation"))
        except Exception:
            pass


def _mpl_tick_params(*args, **kwargs):
    fig = _mpl_current_figure()
    fig.axes.tick_params(*args, **kwargs)


def _mpl_minorticks_on(*args, **kwargs):
    return None


def _mpl_minorticks_off(*args, **kwargs):
    return None


def _mpl_ticklabel_format(*args, **kwargs):
    return None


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


def _mpl_close(*args, **kwargs):
    return None


def _mpl_colorbar(*args, **kwargs):
    return None


_MPL_SUPPORTED = [
    "figure", "subplots", "subplot", "subplot2grid", "plot", "bar", "barh",
    "scatter", "pie", "hist", "stackplot", "boxplot", "imshow",
    "title", "xlabel", "ylabel", "legend", "grid", "xticks", "yticks",
    "xlim", "ylim", "tight_layout", "show", "savefig", "colorbar", "close",
    "tick_params", "minorticks_on", "minorticks_off", "ticklabel_format"
]
_MPL_FUNCS = {
    "figure": _mpl_figure, "subplots": _mpl_subplots, "subplot": _mpl_subplot,
    "subplot2grid": _mpl_subplot2grid, "plot": _mpl_plot,
    "bar": _mpl_bar, "barh": _mpl_barh, "scatter": _mpl_scatter,
    "pie": _mpl_pie, "hist": _mpl_hist, "stackplot": _mpl_stackplot,
    "boxplot": _mpl_boxplot, "imshow": _mpl_imshow, "title": _mpl_title,
    "xlabel": _mpl_xlabel, "ylabel": _mpl_ylabel, "legend": _mpl_legend,
    "grid": _mpl_grid, "xticks": _mpl_xticks, "yticks": _mpl_yticks,
    "xlim": _mpl_xlim, "ylim": _mpl_ylim, "tight_layout": _mpl_tight_layout,
    "show": _mpl_show, "savefig": _mpl_savefig, "axis": _mpl_axis,
    "colorbar": _mpl_colorbar, "close": _mpl_close,
    "tick_params": _mpl_tick_params, "minorticks_on": _mpl_minorticks_on,
    "minorticks_off": _mpl_minorticks_off, "ticklabel_format": _mpl_ticklabel_format,
}

_mpl_root = types.ModuleType("matplotlib")
_mpl_py = types.ModuleType("matplotlib.pyplot")
_mpl_root._dt_mock = True
_mpl_py._dt_mock = True
_mpl_py.rcParams = {}


def _mpl_py_getattr(name):
    raise AttributeError("模拟 matplotlib.pyplot 暂不支持：%s（支持：%s）" % (name, ", ".join(_MPL_SUPPORTED)))


for _name, _fn in _MPL_FUNCS.items():
    setattr(_mpl_py, _name, _fn)
_mpl_root.pyplot = _mpl_py
_mpl_root.__getattr__ = lambda name: (_ for _ in ()).throw(AttributeError("模拟 matplotlib 仅支持 pyplot 二维绘图，未支持属性：%s" % name))
_mpl_py.__getattr__ = _mpl_py_getattr


def _mpl_fig_to_option_raw(fig):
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
    if all(k == "heatmap" for k in kinds):
        s = fig.series[0]
        mat = s.get("matrix") or []
        rows = len(mat)
        cols = len(mat[0]) if rows else 0
        data = []
        vals = []
        for i in range(rows):
            for j in range(cols):
                v = mat[i][j]
                data.append([j, i, v])
                if isinstance(v, (int, float)) and not (isinstance(v, float) and v != v):
                    vals.append(v)
        opt = {
            "xAxis": {"type": "category", "data": [str(j) for j in range(cols)], "name": fig.xlabel or ""},
            "yAxis": {"type": "category", "data": [str(i) for i in range(rows)], "name": fig.ylabel or ""},
            "visualMap": {
                "min": min(vals) if vals else 0,
                "max": max(vals) if vals else 1,
                "calculable": True,
                "orient": "horizontal",
                "left": "center",
                "bottom": 0,
            },
            "series": [{"type": "heatmap", "name": s.get("name") or "热力图", "data": data,
                        "label": {"show": True}}],
        }
        tooltip = {"trigger": "item"}
        opt["tooltip"] = tooltip
        if title:
            opt["title"] = title
        return opt
    if all(k == "boxplot" for k in kinds):
        s = fig.series[0]
        opt = {
            "xAxis": {"type": "category", "data": s.get("x", []), "name": fig.xlabel or ""},
            "yAxis": {"type": "value", "name": fig.ylabel or ""},
            "series": [{"type": "boxplot", "name": s.get("name") or "箱线图", "data": s.get("box", [])}],
        }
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
            sizes = s.get("size")
            colors = s.get("colors")
            if not isinstance(sizes, (list, tuple)):
                sizes = [sizes] * min(len(xs), len(ys))
            if not isinstance(colors, (list, tuple)):
                colors = [None] * min(len(xs), len(ys))
            n = min(len(xs), len(ys))
            alpha = s.get("alpha")
            for j in range(n):
                point = {"value": [xs[j], ys[j]]}
                sz = sizes[j] if j < len(sizes) else None
                if sz is not None:
                    point["symbolSize"] = sz
                col = colors[j] if j < len(colors) else None
                if col is not None:
                    item_style = {"color": col}
                    if alpha is not None:
                        item_style["opacity"] = alpha
                    point["itemStyle"] = item_style
                data.append(point)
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
        if s.get("size") is not None and not isinstance(s.get("size"), (list, tuple)):
            item["symbolSize"] = s.get("size")
        if s.get("stack"):
            item["stack"] = s.get("stack")
        if s.get("areaStyle"):
            item["areaStyle"] = s.get("areaStyle")
        if s.get("barCategoryGap") is not None:
            item["barCategoryGap"] = s.get("barCategoryGap")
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


def _mpl_apply_axis_ticks(opt, fig):
    """模拟 matplotlib 坐标轴刻度：显式打开刻度线（ECharts 5 数值轴默认隐藏刻度/轴线），
    并把 plt.xticks / plt.yticks 设置的标签、旋转角度落到坐标轴上。"""
    if not isinstance(opt, dict):
        return opt
    for ax_name in ("xAxis", "yAxis"):
        ax = opt.get(ax_name)
        if not isinstance(ax, dict):
            continue
        tick = ax.get("axisTick")
        if not isinstance(tick, dict):
            tick = {}
            ax["axisTick"] = tick
        tick.setdefault("show", True)
        if getattr(fig, "tick_length", None):
            tick["length"] = int(fig.tick_length)
        if ax.get("type") in ("value", "log", "time"):
            line = ax.get("axisLine")
            if not isinstance(line, dict):
                ax["axisLine"] = {"show": True}
            else:
                line.setdefault("show", True)
    xa = opt.get("xAxis")
    if isinstance(xa, dict):
        labels = getattr(fig, "xticklabels", None)
        if labels and isinstance(xa.get("data"), list) and len(xa["data"]) == len(labels):
            xa["data"] = [str(v) for v in labels]
        rot = getattr(fig, "xtick_rotation", None)
        if rot is not None:
            lab = xa.get("axisLabel")
            if not isinstance(lab, dict):
                lab = {}
                xa["axisLabel"] = lab
            lab.setdefault("rotate", rot)
    ya = opt.get("yAxis")
    if isinstance(ya, dict):
        labels = getattr(fig, "yticklabels", None)
        if labels and isinstance(ya.get("data"), list) and len(ya["data"]) == len(labels):
            ya["data"] = [str(v) for v in labels]
        rot = getattr(fig, "ytick_rotation", None)
        if rot is not None:
            lab = ya.get("axisLabel")
            if not isinstance(lab, dict):
                lab = {}
                ya["axisLabel"] = lab
            lab.setdefault("rotate", rot)
    return opt


def _mpl_fig_to_option(fig):
    opt = _mpl_fig_to_option_raw(fig)
    if isinstance(opt, dict):
        _mpl_apply_axis_ticks(opt, fig)
    if isinstance(opt, dict) and getattr(fig, "layout", None):
        opt["__layout"] = dict(fig.layout)
    return opt


# ============================================================
# 模拟 seaborn：常用统计绘图，底层复用 matplotlib 模拟 → ECharts
# ============================================================

def _sns_fig_for(kwargs):
    ax = kwargs.get("ax")
    if ax is not None and hasattr(ax, "_fig"):
        return ax._fig
    return _mpl_new_figure()


def _sns_apply_labels(fig, kwargs, x=None, y=None):
    if kwargs.get("title"):
        fig.title = str(kwargs.get("title"))
    if kwargs.get("xlabel"):
        fig.xlabel = str(kwargs.get("xlabel"))
    elif isinstance(x, str) and fig.xlabel == "":
        fig.xlabel = x
    if kwargs.get("ylabel"):
        fig.ylabel = str(kwargs.get("ylabel"))
    elif isinstance(y, str) and fig.ylabel == "":
        fig.ylabel = y


def _sns_style(kwargs):
    out = {}
    if kwargs.get("color") is not None:
        out["color"] = kwargs.get("color")
    if kwargs.get("label") is not None:
        out["label"] = kwargs.get("label")
    if kwargs.get("marker"):
        out["marker"] = kwargs.get("marker")
    if kwargs.get("linestyle"):
        out["linestyle"] = kwargs.get("linestyle")
    return out


def _sns_col(data, val):
    if isinstance(data, pd.DataFrame) and isinstance(val, str) and val in data.columns:
        return data[val]
    return val


def sns_barplot(data=None, x=None, y=None, estimator=None, errorbar=None, **kwargs):
    fig = _sns_fig_for(kwargs)
    if isinstance(data, pd.DataFrame) and isinstance(x, str) and isinstance(y, str):
        grp = data.groupby(x, sort=True)[y]
        vals = grp.agg(estimator) if callable(estimator) else grp.mean()
        xs = list(vals.index)
        ys = list(vals.values)
    else:
        xs = _sns_col(data, x)
        ys = _sns_col(data, y)
        if xs is None:
            xs = list(range(len(_to_list(ys))))
    _mpl_add_bar(fig, (xs, ys), _sns_style(kwargs))
    _sns_apply_labels(fig, kwargs, x, y)
    return fig.axes


def sns_lineplot(data=None, x=None, y=None, estimator=None, errorbar=None, **kwargs):
    fig = _sns_fig_for(kwargs)
    if isinstance(data, pd.DataFrame) and isinstance(x, str) and isinstance(y, str):
        vals = data.groupby(x, sort=True)[y].mean()
        xs = list(vals.index)
        ys = list(vals.values)
    else:
        xs = _sns_col(data, x)
        ys = _sns_col(data, y)
        if xs is None:
            xs = list(range(len(_to_list(ys))))
    _mpl_add_plot(fig, (xs, ys), _sns_style(kwargs))
    _sns_apply_labels(fig, kwargs, x, y)
    return fig.axes


def sns_scatterplot(data=None, x=None, y=None, size=None, style=None, **kwargs):
    fig = _sns_fig_for(kwargs)
    xs = _sns_col(data, x)
    ys = _sns_col(data, y)
    kw = _sns_style(kwargs)
    if size is not None:
        kw["s"] = _sns_col(data, size) if isinstance(size, str) else size
    _mpl_add_scatter(fig, (xs, ys), kw)
    _sns_apply_labels(fig, kwargs, x, y)
    return fig.axes


def sns_histplot(data=None, x=None, y=None, bins=10, **kwargs):
    fig = _sns_fig_for(kwargs)
    vals = _sns_col(data, x) if x is not None else data
    if isinstance(vals, pd.Series):
        vals = vals.tolist()
    elif isinstance(vals, np.ndarray):
        vals = vals.tolist()
    kw = _sns_style(kwargs)
    kw["bins"] = bins
    _mpl_add_hist(fig, (vals,), kw)
    _sns_apply_labels(fig, kwargs, x, y)
    return fig.axes


def sns_countplot(data=None, x=None, y=None, **kwargs):
    fig = _sns_fig_for(kwargs)
    vals = _sns_col(data, x) if x is not None else data
    if isinstance(vals, pd.Series):
        vals = vals.tolist()
    counts = pd.Series(vals).value_counts()
    _mpl_add_bar(fig, (list(counts.index), list(counts.values)), _sns_style(kwargs))
    _sns_apply_labels(fig, kwargs, x, y)
    return fig.axes


def sns_heatmap(data=None, annot=True, cmap=None, **kwargs):
    fig = _sns_fig_for(kwargs)
    if isinstance(data, pd.DataFrame):
        mat = data.to_numpy().tolist()
    elif isinstance(data, np.ndarray):
        mat = data.tolist()
    else:
        mat = data
    kw = {}
    if cmap is not None:
        kw["cmap"] = str(cmap)
    _mpl_add_imshow(fig, (mat,), kw)
    _sns_apply_labels(fig, kwargs)
    return fig.axes


def sns_boxplot(data=None, x=None, y=None, **kwargs):
    fig = _sns_fig_for(kwargs)
    labels = None
    if isinstance(data, pd.DataFrame) and isinstance(x, str) and isinstance(y, str):
        datasets = []
        labels = []
        for k, g in data.groupby(x, sort=True):
            datasets.append(list(g[y]))
            labels.append(str(k))
        entry = _mpl_add_boxplot(fig, (datasets,), _sns_style(kwargs))
        entry["x"] = labels
    else:
        vals = data[y] if isinstance(data, pd.DataFrame) and isinstance(y, str) else (data if y is None else y)
        if isinstance(vals, (list, tuple)) and vals and isinstance(vals[0], (list, tuple, np.ndarray, pd.Series)):
            _mpl_add_boxplot(fig, (list(vals),), _sns_style(kwargs))
        else:
            _mpl_add_boxplot(fig, ([list(vals)] if not isinstance(vals, np.ndarray) else [vals],), _sns_style(kwargs))
    _sns_apply_labels(fig, kwargs, x, y)
    return fig.axes


def _sns_noop(*args, **kwargs):
    return None


def _sns_color_palette(*args, **kwargs):
    return ["#4C72B0", "#DD8452", "#55A868", "#C44E52", "#8172B3", "#937860"]


_sns_mod = types.ModuleType("seaborn")
_sns_mod._dt_mock = True
_SNS_FUNCS = {
    "barplot": sns_barplot, "lineplot": sns_lineplot, "scatterplot": sns_scatterplot,
    "histplot": sns_histplot, "countplot": sns_countplot, "heatmap": sns_heatmap,
    "boxplot": sns_boxplot, "set_theme": _sns_noop, "set": _sns_noop,
    "set_style": _sns_noop, "set_context": _sns_noop, "set_palette": _sns_noop,
    "despine": _sns_noop, "color_palette": _sns_color_palette,
}
for _name, _fn in _SNS_FUNCS.items():
    setattr(_sns_mod, _name, _fn)
_sns_mod.__getattr__ = lambda name: (_ for _ in ()).throw(
    AttributeError("模拟 seaborn 暂不支持：%s（支持：%s）" % (name, ", ".join(sorted(_SNS_FUNCS.keys()))))
)


# ============================================================
# 模拟 bokeh：figure + line / vbar / circle，转换到 ECharts
# ============================================================

class _BokehFigure:
    def __init__(self, title=None, x_axis_label=None, y_axis_label=None, **kwargs):
        self._fig = _mpl_new_figure()
        if title:
            self._fig.title = str(title)
        if x_axis_label:
            self._fig.xlabel = str(x_axis_label)
        if y_axis_label:
            self._fig.ylabel = str(y_axis_label)

    def line(self, x, y=None, legend_label=None, color=None, line_width=None, **kwargs):
        args = (x, y) if y is not None else (x,)
        kw = {}
        if legend_label is not None:
            kw["label"] = legend_label
        if color is not None:
            kw["color"] = color
        _mpl_add_plot(self._fig, args, kw)
        return self

    def vbar(self, x, top, width=0.8, legend_label=None, color=None, **kwargs):
        kw = {}
        if legend_label is not None:
            kw["label"] = legend_label
        if color is not None:
            kw["color"] = color
        _mpl_add_bar(self._fig, (x, top), kw)
        return self

    def circle(self, x, y, size=8, legend_label=None, color=None, **kwargs):
        kw = {}
        if legend_label is not None:
            kw["label"] = legend_label
        if color is not None:
            kw["color"] = color
        if size is not None:
            kw["s"] = size
        _mpl_add_scatter(self._fig, (x, y), kw)
        return self

    def scatter(self, x, y, legend_label=None, color=None, **kwargs):
        return self.circle(x, y, legend_label=legend_label, color=color, **kwargs)

    def __getattr__(self, name):
        raise AttributeError("模拟 bokeh Figure 暂不支持：%s（支持：line / vbar / circle / scatter）" % name)


def _bokeh_figure(*args, **kwargs):
    return _BokehFigure(*args, **kwargs)


def _bokeh_noop(*args, **kwargs):
    return None


_bokeh_root = types.ModuleType("bokeh")
_bokeh_plotting = types.ModuleType("bokeh.plotting")
_bokeh_io = types.ModuleType("bokeh.io")
for _m in (_bokeh_root, _bokeh_plotting, _bokeh_io):
    _m._dt_mock = True
_bokeh_plotting.figure = _bokeh_figure
_bokeh_plotting.show = _bokeh_noop
_bokeh_plotting.output_file = _bokeh_noop
_bokeh_io.show = _bokeh_noop
_bokeh_io.output_file = _bokeh_noop
_bokeh_io.output_notebook = _bokeh_noop
_bokeh_io.save = _bokeh_noop
_bokeh_root.plotting = _bokeh_plotting
_bokeh_root.io = _bokeh_io
_bokeh_root.show = _bokeh_noop
_bokeh_root.__getattr__ = lambda name: (_ for _ in ()).throw(
    AttributeError("模拟 bokeh 暂不支持：%s（支持：bokeh.plotting.figure/show、bokeh.io.output_file/output_notebook/show）" % name)
)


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
    global _DT_MOCK_FIGURES, _DT_MOCK_CURRENT, _DT_MOCK_GROUP_COUNTER, _DT_MOCK_CURRENT_GROUP
    for name in (
        "sklearn", "sklearn.preprocessing", "sklearn.decomposition",
        "sklearn.discriminant_analysis", "sklearn.datasets",
        "matplotlib", "matplotlib.pyplot",
        "seaborn", "bokeh", "bokeh.plotting", "bokeh.io",
    ):
        mod = sys.modules.get(name)
        if mod is not None and getattr(mod, "_dt_mock", False):
            try:
                del sys.modules[name]
            except Exception:
                pass
    _DT_MOCK_FIGURES = []
    _DT_MOCK_CURRENT = None
    _DT_MOCK_GROUP_COUNTER = 0
    _DT_MOCK_CURRENT_GROUP = None


def _dt_mock_prepare(src):
    _dt_mock_reset()
    lines = str(src).split("\n")
    out = []
    need_sk = False
    need_mpl = False
    need_sns = False
    need_bokeh = False
    for ln in lines:
        stripped = ln.lstrip()
        indent = ln[:len(ln) - len(stripped)]
        if stripped.startswith("!"):
            body = stripped[1:].strip()
            if re.match(r"^(import|from)\s+", body):
                is_sk = bool(re.search(r"\bsklearn\b", body))
                is_mpl = bool(re.search(r"\bmatplotlib\b", body))
                is_sns = bool(re.search(r"\bseaborn\b", body))
                is_bokeh = bool(re.search(r"\bbokeh\b", body))
                if is_sk or is_mpl or is_sns or is_bokeh:
                    out.append(indent + body)
                    need_sk = need_sk or is_sk
                    need_mpl = need_mpl or is_mpl
                    need_sns = need_sns or is_sns
                    need_bokeh = need_bokeh or is_bokeh
                    continue
        out.append(ln)
    if need_sk:
        sys.modules["sklearn"] = _sk_root
        sys.modules["sklearn.preprocessing"] = _sk_pre
        sys.modules["sklearn.decomposition"] = _sk_dec
        sys.modules["sklearn.discriminant_analysis"] = _sk_da
        sys.modules["sklearn.datasets"] = _sk_ds
    if need_mpl:
        sys.modules["matplotlib"] = _mpl_root
        sys.modules["matplotlib.pyplot"] = _mpl_py
    if need_sns:
        sys.modules["seaborn"] = _sns_mod
    if need_bokeh:
        sys.modules["bokeh"] = _bokeh_root
        sys.modules["bokeh.plotting"] = _bokeh_plotting
        sys.modules["bokeh.io"] = _bokeh_io
    return "\n".join(out)
