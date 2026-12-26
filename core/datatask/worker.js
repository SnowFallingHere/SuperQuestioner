// core/datatask/worker.js — 数据实战 Demo 的 Python 运行时（Pyodide Worker）
// 职责：加载解释器与 pandas/numpy、把数据文件写进虚拟 FS、执行学员代码、返回可比较的结果
// 说明：Worker 内阻塞执行 Python；超时由主线程 terminate() 处理

'use strict';

var PYODIDE_VERSION = '0.26.2';
var LOCAL_INDEX = new URL('../../assets/pyodide/', self.location).href;
var CDN_INDEX = 'https://fastly.jsdelivr.net/pyodide/v' + PYODIDE_VERSION + '/full/';
var PYECHARTS_BUNDLE = new URL('../../assets/pyodide/pkgs/pyecharts_bundle.zip', self.location).href;

var pyodide = null;
var initPromise = null;
var pyechartsPromise = null;
var loadedFiles = {};

// ---------------------------------------------------------------- IndexedDB 资源缓存
// 首次加载后把 Pyodide / numpy / pandas / pyecharts 等大文件存入 IndexedDB，后续直接从本地读取
var PYO_CACHE_DB = 'sq-pyo-cache-' + PYODIDE_VERSION + '-v1';
var PYO_CACHE_STORE = 'files';
var nativeFetch = typeof fetch === 'function' ? fetch.bind(self) : null;
var nativeImportScripts = typeof importScripts === 'function' ? importScripts.bind(self) : null;
var _pyoCacheDBPromise = null;

function openPyoCache() {
  if (!self.indexedDB) return Promise.reject(new Error('indexedDB unavailable'));
  if (_pyoCacheDBPromise) return _pyoCacheDBPromise;
  _pyoCacheDBPromise = new Promise(function(resolve, reject) {
    var req;
    try { req = self.indexedDB.open(PYO_CACHE_DB, 1); } catch (e) { reject(e); return; }
    req.onupgradeneeded = function() {
      var db = req.result;
      if (!db.objectStoreNames.contains(PYO_CACHE_STORE)) db.createObjectStore(PYO_CACHE_STORE);
    };
    req.onsuccess = function() { resolve(req.result); };
    req.onerror = function() { reject(req.error || new Error('cache open failed')); };
    req.onblocked = function() { reject(new Error('cache blocked')); };
  });
  return _pyoCacheDBPromise;
}

function idbGetPyo(url) {
  return openPyoCache().then(function(db) {
    return new Promise(function(resolve) {
      try {
        var req = db.transaction(PYO_CACHE_STORE, 'readonly').objectStore(PYO_CACHE_STORE).get(url);
        req.onsuccess = function() { resolve(req.result || null); };
        req.onerror = function() { resolve(null); };
      } catch (e) { resolve(null); }
    });
  }).catch(function() { return null; });
}

function idbPutPyo(url, buf, type) {
  return openPyoCache().then(function(db) {
    return new Promise(function(resolve) {
      try {
        var tx = db.transaction(PYO_CACHE_STORE, 'readwrite');
        tx.objectStore(PYO_CACHE_STORE).put({
          buf: buf, type: type || 'application/octet-stream', ts: Date.now()
        }, url);
        tx.oncomplete = function() { resolve(true); };
        tx.onerror = function() { resolve(false); };
        tx.onabort = function() { resolve(false); };
      } catch (e) { resolve(false); }
    });
  }).catch(function() { return false; });
}

function isPyoCacheUrl(url) {
  try {
    var u = new URL(url, self.location.href);
    if (u.pathname.indexOf('/assets/pyodide/') >= 0) return true;
    if (u.hostname.indexOf('jsdelivr.net') >= 0 && u.pathname.indexOf('/pyodide/') >= 0) return true;
    return false;
  } catch (e) { return false; }
}

if (nativeFetch) {
  self.fetch = function(input, init) {
    var reqUrl = '';
    try {
      reqUrl = typeof input === 'string'
        ? new URL(input, self.location.href).href
        : ((input && (input.url || input.href)) || String(input || ''));
      var method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
      if (method !== 'GET' || !isPyoCacheUrl(reqUrl)) return nativeFetch(input, init);
    } catch (e) {
      return nativeFetch(input, init);
    }
    return idbGetPyo(reqUrl).then(function(hit) {
      if (hit && hit.buf) {
        return new Response(hit.buf, {
          status: 200, statusText: 'OK',
          headers: {
            'Content-Type': hit.type || 'application/octet-stream',
            'Content-Length': String(hit.buf.byteLength || hit.buf.length || 0)
          }
        });
      }
      return nativeFetch(input, init).then(function(resp) {
        try {
          if (resp && resp.ok) {
            var ctype = (resp.headers && resp.headers.get('Content-Type')) || 'application/octet-stream';
            resp.clone().arrayBuffer().then(function(buf) {
              return idbPutPyo(reqUrl, buf, ctype);
            }).catch(function() {});
          }
        } catch (e) {}
        return resp;
      });
    }).catch(function() { return nativeFetch(input, init); });
  };
}

// 通过缓存读取并执行脚本（pyodide.js / pyodide.asm.js）
function loadPyoScriptCached(url) {
  if (!nativeImportScripts) return Promise.resolve();
  return self.fetch(url).then(function(r) {
    if (!r || !r.ok) throw new Error('HTTP ' + (r && r.status));
    return r.arrayBuffer();
  }).then(function(buf) {
    var blobUrl = URL.createObjectURL(new Blob([buf], { type: 'application/javascript' }));
    try {
      nativeImportScripts(blobUrl);
    } finally {
      setTimeout(function() { try { URL.revokeObjectURL(blobUrl); } catch (e) {} }, 0);
    }
  }).catch(function() {
    nativeImportScripts(url);
  });
}

function post(msg) {
  self.postMessage(msg);
}

function stage(text, pct) {
  post({ type: 'stage', text: text, pct: pct == null ? null : pct });
}

function b64(str) {
  var bytes = new TextEncoder().encode(str);
  var bin = '';
  for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function localPackAvailable() {
  return fetch(LOCAL_INDEX + 'pyodide.js', { method: 'HEAD' })
    .then(function(r) { return !!r.ok; })
    .catch(function() { return false; });
}

function init() {
  if (initPromise) return initPromise;
  initPromise = localPackAvailable().then(function(local) {
    var indexURL = local ? LOCAL_INDEX : CDN_INDEX;
    stage(local ? '加载本地 Python 解释器…' : '本地包缺失，改用 CDN…', 5);
    return loadPyoScriptCached(indexURL + 'pyodide.js').then(function() {
      return loadPyoScriptCached(indexURL + 'pyodide.asm.js');
    }).then(function() {
      return loadPyodide({ indexURL: indexURL });
    }).then(function(py) {
      pyodide = py;
      stage('加载 numpy…', 30);
      return py.runPythonAsync('import sys').then(function() {
        return py.loadPackage(['numpy'], {
          messageCallback: function(m) { post({ type: 'log', text: String(m) }); }
        });
      });
    }).then(function() {
      stage('加载 pandas…', 65);
      return pyodide.loadPackage(['pandas'], {
        messageCallback: function(m) { post({ type: 'log', text: String(m) }); }
      });
    }).then(function() {
      pyodide.runPython(PRELUDE);
      stage('加载执行器…', 90);
      var url = new URL('../../data/datatask/executors.py', self.location).href;
      return fetch(url, { cache: 'no-store' }).then(function(r) {
        if (!r.ok) throw new Error('执行器加载失败（HTTP ' + r.status + '）');
        return r.text();
      }).then(function(code) {
        pyodide.FS.mkdirTree('/data/datatask');
        pyodide.FS.writeFile('/data/datatask/executors.py', new TextEncoder().encode(code));
        pyodide.runPython(EXEC_LOADER);
        var mocksUrl = new URL('../../data/datatask/mocks.py', self.location).href;
        return fetch(mocksUrl, { cache: 'no-store' }).then(function(r) {
          if (!r.ok) throw new Error('模拟库加载失败（HTTP ' + r.status + '）');
          return r.text();
        }).then(function(mcode) {
          pyodide.FS.writeFile('/data/datatask/mocks.py', new TextEncoder().encode(mcode));
          pyodide.runPython(mcode);
        });
      });
    }).then(function() {
      stage('就绪', 100);
      post({ type: 'ready' });
    });
  }).catch(function(err) {
    initPromise = null;
    post({ type: 'fatal', message: String((err && err.message) || err) });
    throw err;
  });
  return initPromise;
}

// pyecharts 按需加载：本地 zip 解开到虚拟 FS，再把目录插进 sys.path
function ensurePyecharts() {
  if (pyechartsPromise) return pyechartsPromise;
  pyechartsPromise = init().then(function() {
    stage('准备 pyecharts…', 72);
    return fetch(PYECHARTS_BUNDLE, { cache: 'no-store' }).then(function(r) {
      if (!r.ok) throw new Error('pyecharts 包加载失败（HTTP ' + r.status + '）');
      return r.arrayBuffer();
    });
  }).then(function(buf) {
    pyodide.FS.mkdirTree('/pyecharts_site');
    pyodide.FS.writeFile('/pyecharts_site/bundle.zip', new Uint8Array(buf));
    pyodide.runPython([
      'import sys, zipfile',
      "zipfile.ZipFile('/pyecharts_site/bundle.zip').extractall('/pyecharts_site/lib')",
      "if '/pyecharts_site/lib' not in sys.path:",
      "    sys.path.insert(0, '/pyecharts_site/lib')",
      'import pyecharts'
    ].join('\n'));
    stage('pyecharts 就绪', 100);
    return true;
  }).catch(function(err) {
    pyechartsPromise = null;
    throw err;
  });
  return pyechartsPromise;
}

function ensureFiles(files) {
  var i = 0;
  function next() {
    if (i >= files.length) return Promise.resolve();
    var path = files[i++];
    if (loadedFiles[path]) return next();
    stage('准备数据 ' + path.split('/').pop() + '…', 100);
    // Worker 内的相对路径会以 worker 脚本为基准，这里显式解析到站点根目录
    var url = new URL('../../' + path, self.location).href;
    return fetch(url, { cache: 'no-store' }).then(function(res) {
      if (!res.ok) throw new Error('数据文件加载失败：' + path + '（HTTP ' + res.status + '）');
      return res.arrayBuffer();
    }).then(function(buf) {
      var dir = path.split('/').slice(0, -1).join('/');
      if (dir) pyodide.FS.mkdirTree('/' + dir);
      pyodide.FS.writeFile('/' + path, new Uint8Array(buf));
      loadedFiles[path] = true;
      return next();
    });
  }
  return next();
}

// Python 侧预置：持久命名空间（Jupyter 语义）+ 补全快照
var PRELUDE = [
  'import os, types, time',
  'import pandas as pd, numpy as np',
  "os.chdir('/')",
  '_DT_NS = {"__name__": "__main__"}',
  'def _dt_snapshot(ns):',
  '    out = []',
  '    for k, v in list(ns.items()):',
  '        if k.startswith("_"):',
  '            continue',
  '        if isinstance(v, types.ModuleType):',
  '            out.append({"name": k, "type": "module", "columns": None})',
  '            continue',
  '        if isinstance(v, pd.DataFrame):',
  '            out.append({"name": k, "type": "DataFrame",',
  '                        "columns": [str(c) for c in v.columns][:200],',
  '                        "dtypes": {str(c): str(dt) for c, dt in list(zip(list(v.columns), list(v.dtypes)))[:200]}})',
  '        elif isinstance(v, pd.Series):',
  '            out.append({"name": k, "type": "Series", "columns": None, "dtype": str(v.dtype)})',
  '        elif isinstance(v, np.ndarray):',
  '            out.append({"name": k, "type": "ndarray", "columns": None, "dtype": str(v.dtype)})',
  '        elif callable(v):',
  '            out.append({"name": k, "type": "function", "columns": None})',
  '        elif hasattr(v, "dump_options") or hasattr(v, "_charts"):',
  '            out.append({"name": k, "type": type(v).__name__, "columns": None})',
  '        elif isinstance(v, (list, tuple, dict, set)):',
  '            out.append({"name": k, "type": type(v).__name__, "columns": None})',
  '        elif isinstance(v, (str, int, float, bool)) or v is None:',
  '            out.append({"name": k, "type": type(v).__name__, "columns": None})',
  '    mods = {"pd": [n for n in dir(pd) if not n.startswith("_")][:300],',
  '            "np": [n for n in dir(np) if not n.startswith("_")][:300]}',
  '    return {"vars": out, "modules": mods, "ts": int(time.time())}',
  'def _jsonable(v, depth=0):',
  '    if depth > 8:',
  '        return str(v)[:200]',
  '    if isinstance(v, dict):',
  '        return {str(k): _jsonable(x, depth + 1) for k, x in v.items()}',
  '    if isinstance(v, (list, tuple, set)):',
  '        return [_jsonable(x, depth + 1) for x in v]',
  '    if isinstance(v, pd.DataFrame):',
  "        return {'__kind__': 'df', 'columns': [str(c) for c in v.columns],",
  "                'rows': [[_jsonable(x, depth + 1) for x in row] for row in v.itertuples(index=False, name=None)]}",
  '    if isinstance(v, pd.Series):',
  "        return {'__kind__': 'series', 'name': str(v.name), 'values': [_jsonable(x, depth + 1) for x in v.tolist()]}",
  '    if isinstance(v, np.integer):',
  '        return int(v)',
  '    if isinstance(v, np.floating):',
  '        _f = float(v)',
  '        return _f if (_f == _f and abs(_f) != float("inf")) else None',
  '    if isinstance(v, np.bool_):',
  '        return bool(v)',
  '    if isinstance(v, float):',
  '        return v if (v == v and abs(v) != float("inf")) else None',
  '    if isinstance(v, (int, bool, str)) or v is None:',
  '        return v',
  '    return str(v)[:200]'
].join('\n');

// Python 侧驱动：exec 学员代码 → 收集 stdout/preview/chart/completions → 逐个 eval 断言表达式
var DRIVER = [
  'import base64, json, io, sys, traceback',
  'from html.parser import HTMLParser as _HTMLParser',
  '_src = base64.b64decode("__SRC__").decode("utf-8")',
  '_checks = json.loads(base64.b64decode("__CHECKS__").decode("utf-8"))',
  '_spec_raw = base64.b64decode("__SPEC__").decode("utf-8")',
  '_spec = json.loads(_spec_raw) if _spec_raw else None',
  '_ns = _DT_NS',
  "_out = {'ok': True, 'error': None, 'checks': [], 'stdout': '', 'preview': None, 'display': None, 'rows': None, 'chart': None, 'charts': [], 'tables': [], 'completions': None}",
  '_buf = io.StringIO()',
  '_old = sys.stdout',
  'sys.stdout = _buf',
  '_last_val = None',
  'try:',
  '    _src = _dt_mock_prepare(_src)',
  'except Exception:',
  '    pass',
  'import builtins as _builtins',
  '_disp_buf = []',
  'def _dt_display(*objs):',
  '    for _o in objs:',
  '        _disp_buf.append(_o)',
  'try:',
  '    _builtins.display = _dt_display',
  'except Exception:',
  '    pass',
  'try:',
  '    import ast as _ast',
  '    _tree = _ast.parse(_src, "solution.py", "exec")',
  '    if _tree.body and isinstance(_tree.body[-1], _ast.Expr):',
  '        _last_node = _tree.body.pop()',
  '        exec(compile(_tree, "solution.py", "exec"), _ns)',
  '        _last_val = eval(compile(_ast.Expression(_last_node.value), "solution.py", "eval"), _ns)',
  '    else:',
  '        exec(compile(_src, "solution.py", "exec"), _ns)',
  'except Exception as _e:',
  "    _out['ok'] = False",
  '    _emsg = str(_e)',
  '    if "No module named" in _emsg and ("sklearn" in _emsg or "matplotlib" in _emsg):',
  '        _emsg = _emsg + "；模拟库需使用 ! 标记导入，例如 !import sklearn 或 !import matplotlib.pyplot as plt"',
  "    _out['error'] = {'type': type(_e).__name__, 'message': _emsg, 'trace': traceback.format_exc(limit=4)}",
  'finally:',
  '    sys.stdout = _old',
  "_out['stdout'] = _buf.getvalue()[:6000]",
  'import pandas as _pd, numpy as _np',
  'def _jsonable(v, depth=0):',
  '    if depth > 8:',
  '        return str(v)[:200]',
  '    if isinstance(v, dict):',
  '        return {str(k): _jsonable(x, depth + 1) for k, x in v.items()}',
  '    if isinstance(v, (list, tuple, set)):',
  '        return [_jsonable(x, depth + 1) for x in v]',
  '    if isinstance(v, _pd.DataFrame):',
  "        return {'__kind__': 'df', 'columns': [str(c) for c in v.columns],",
  "                'rows': [[_jsonable(x, depth + 1) for x in row] for row in v.itertuples(index=False, name=None)],",
  "                'shape': [int(v.shape[0]), int(v.shape[1])]}",
  '    if isinstance(v, _pd.Series):',
  "        return {'__kind__': 'series', 'name': str(v.name), 'values': [_jsonable(x, depth + 1) for x in v.tolist()]}",
  '    if isinstance(v, _np.integer):',
  '        return int(v)',
  '    if isinstance(v, _np.floating):',
  '        _f = float(v)',
  '        return _f if (_f == _f and abs(_f) != float("inf")) else None',
  '    if isinstance(v, _np.bool_):',
  '        return bool(v)',
  '    if isinstance(v, float):',
  '        return v if (v == v and abs(v) != float("inf")) else None',
  '    if isinstance(v, (int, bool, str)) or v is None:',
  '        return v',
  '    return str(v)[:200]',
  'def _rows_profile(_cols, _rows, _total=None):',
  '    _cn = [str(c) for c in (_cols or [])]',
  '    _rr = list(_rows or [])',
  '    _miss = [0] * len(_cn)',
  '    for _r in _rr:',
  '        for _i in range(min(len(_cn), len(_r))):',
  '            _v = _r[_i]',
  '            if _v is None or _v == "" or (isinstance(_v, float) and _v != _v):',
  '                _miss[_i] += 1',
  '    _cnt = int(_total) if _total is not None else len(_rr)',
  '    return {"rows": _cnt, "cols": len(_cn), "empty": _cnt == 0,',
  '            "columns": [{"name": _cn[_i], "dtype": "str", "missing": _miss[_i]} for _i in range(len(_cn))]}',
  'def _df_profile(_df):',
  '    try:',
  '        if isinstance(_df, _pd.Series):',
  '            _nm = str(_df.name) if _df.name is not None else "值"',
  '            return {"rows": int(len(_df)), "cols": 2, "empty": bool(len(_df) == 0),',
  '                    "columns": [{"name": "index", "dtype": "index", "missing": 0},',
  '                                {"name": _nm, "dtype": str(_df.dtype), "missing": int(_df.isna().sum())}]}',
  '        if not isinstance(_df, _pd.DataFrame):',
  '            return None',
  '        _cc = []',
  '        for _i, _c in enumerate(_df.columns):',
  '            _s = _df.iloc[:, _i]',
  '            _cc.append({"name": str(_c), "dtype": str(_s.dtype), "missing": int(_s.isna().sum())})',
  '        return {"rows": int(len(_df)), "cols": int(len(_df.columns)), "empty": bool(len(_df) == 0), "columns": _cc}',
  '    except Exception:',
  '        return None',
  "if _out['ok']:",
  "    if _last_val is not None:",
  '        try:',
  '            if isinstance(_last_val, _pd.DataFrame):',
  '                _dhead = _last_val.head(8)',
  "                _out['display'] = {'columns': [str(c) for c in _dhead.columns],",
  "                                   'rows': [[_jsonable(x) for x in row] for row in _dhead.itertuples(index=False, name=None)],",
  "                                   'total': int(len(_last_val)), 'profile': _df_profile(_last_val)}",
  '            elif isinstance(_last_val, _pd.Series):',
  '                _dhead = _last_val.head(8)',
  "                _sname = str(_last_val.name) if _last_val.name is not None else '值'",
  "                _out['display'] = {'columns': ['index', _sname],",
  "                                   'rows': [[_jsonable(_k), _jsonable(_v)] for _k, _v in _dhead.items()],",
  "                                   'total': int(len(_last_val)), 'profile': _df_profile(_last_val)}",
  '            elif isinstance(_last_val, _np.ndarray):',
  '                _arr = _last_val',
  '                if _arr.ndim == 0:',
  "                    _out['display'] = {'columns': ['值'], 'rows': [[_jsonable(_arr.item())]], 'total': 1}",
  '                elif _arr.ndim == 1:',
  "                    _out['display'] = {'columns': ['index', '值'],",
  "                                       'rows': [[int(_i), _jsonable(_v)] for _i, _v in enumerate(_arr[:50])],",
  "                                       'total': int(len(_arr))}",
  '                else:',
  '                    _mat = _arr if _arr.ndim == 2 else _arr.reshape(_arr.shape[0], -1)',
  '                    _ncol = int(_mat.shape[1])',
  "                    _out['display'] = {'columns': ['行'] + ['列%d' % _j for _j in range(_ncol)],",
  "                                       'rows': [[int(_i)] + [_jsonable(_v) for _v in _mat[_i, :50]] for _i in range(min(8, _mat.shape[0]))],",
  "                                       'total': int(_mat.shape[0])}",
  '            elif isinstance(_last_val, (int, float, str, bool, _np.integer, _np.floating, _np.bool_)):',
  "                _out['display'] = {'columns': ['值'], 'rows': [[_jsonable(_last_val)]], 'total': 1}",
  '            elif isinstance(_last_val, (list, tuple)):',
  '                _items = list(_last_val)',
  '                _head = _items[:50]',
  "                _out['display'] = {'columns': ['index', '值'],",
  "                                   'rows': [[i, _jsonable(v)] for i, v in enumerate(_head)],",
  "                                   'total': int(len(_items))}",
  '            elif isinstance(_last_val, set):',
  '                _items = list(_last_val)',
  '                _head = _items[:50]',
  "                _out['display'] = {'columns': ['index', '值'],",
  "                                   'rows': [[i, _jsonable(v)] for i, v in enumerate(_head)],",
  "                                   'total': int(len(_items))}",
  '            elif isinstance(_last_val, dict):',
  '                _items = list(_last_val.items())',
  '                _head = _items[:50]',
  "                _out['display'] = {'columns': ['key', 'value'],",
  "                                   'rows': [[_jsonable(k), _jsonable(v)] for k, v in _head],",
  "                                   'total': int(len(_items))}",
  '        except Exception:',
  "            _out['display'] = None",
  "    if 'result' in _ns:",
  '        try:',
  "            _pv = _ns['result']",
  '            if isinstance(_pv, _pd.DataFrame):',
  '                _head = _pv.head(8)',
  "                _out['preview'] = {'columns': [str(c) for c in _head.columns],",
  "                                   'rows': [[_jsonable(x) for x in row] for row in _head.itertuples(index=False, name=None)],",
  "                                   'total': int(len(_pv)), 'profile': _df_profile(_pv)}",
  '                if len(_pv) <= 600:',
  "                    _out['rows'] = [[_jsonable(x) for x in row] for row in _pv.itertuples(index=False, name=None)]",
  '        except Exception:',
  "            _out['preview'] = None",
  "    if 'option' in _ns:",
  '        try:',
  "            _obj = _ns['option']",
  "            _dump = getattr(_obj, 'dump_options', None)",
  '            if callable(_dump):',
  "                _out['chart'] = _jsonable(json.loads(_dump()))",
  '            else:',
  "                _out['chart'] = _jsonable(_obj)",
  '        except Exception:',
  "            _out['chart'] = None",
  "    elif 'chart' in _ns:",
  '        try:',
  "            _obj = _ns['chart']",
  "            _dump = getattr(_obj, 'dump_options', None)",
  '            if callable(_dump):',
  "                _out['chart'] = _jsonable(json.loads(_dump()))",
  '        except Exception:',
  "            _out['chart'] = None",
  '    class _DTTableHTML(_HTMLParser):',
  '        def __init__(self):',
  '            super().__init__()',
  '            self.rows = []',
  '            self.cur = None',
  '            self.cell = None',
  '        def handle_starttag(self, tag, attrs):',
  '            if tag == "tr":',
  '                self.cur = []',
  '            elif tag in ("td", "th") and self.cur is not None:',
  '                self.cell = []',
  '        def handle_endtag(self, tag):',
  '            if tag in ("td", "th") and self.cell is not None and self.cur is not None:',
  '                self.cur.append("".join(self.cell).strip())',
  '                self.cell = None',
  '            elif tag == "tr" and self.cur is not None:',
  '                self.rows.append(self.cur)',
  '                self.cur = None',
  '        def handle_data(self, data):',
  '            if self.cell is not None:',
  '                self.cell.append(data)',
  '    def _df_table(_df, _title=None):',
  '        if isinstance(_df, _pd.DataFrame):',
  '            _h = _df.head(8)',
  '            _t = {"columns": [str(c) for c in _h.columns],',
  '                  "rows": [[_jsonable(x) for x in row] for row in _h.itertuples(index=False, name=None)],',
  '                  "total": int(len(_df))}',
  '        elif isinstance(_df, _pd.Series):',
  '            _h = _df.head(8)',
  '            _sn = str(_df.name) if _df.name is not None else "值"',
  '            _t = {"columns": ["index", _sn],',
  '                  "rows": [[_jsonable(_k), _jsonable(_v)] for _k, _v in _h.items()],',
  '                  "total": int(len(_df))}',
  '        else:',
  '            return None',
  '        _t["profile"] = _df_profile(_df)',
  '        if _title:',
  '            _t["title"] = str(_title)',
  '        return _t',
  '    def _html_table(_html):',
  '        try:',
  '            _pp = _DTTableHTML()',
  '            _pp.feed(str(_html or ""))',
  '            _rr = [r for r in _pp.rows if r]',
  '            if not _rr:',
  '                return None',
  '            _body = _rr[1:]',
  '            return {"columns": [str(x) for x in _rr[0]], "rows": [[str(x) for x in r] for r in _body], "total": len(_body), "profile": _rows_profile(_rr[0], _body, len(_body))}',
  '        except Exception:',
  '            return None',
  '    def _dump_chart(_obj):',
  '        _dm = getattr(_obj, "dump_options", None)',
  '        if callable(_dm):',
  '            try:',
  '                _oo = json.loads(_dm())',
  '                return _jsonable(_oo) if isinstance(_oo, dict) else None',
  '            except Exception:',
  '                return None',
  '        return None',
  '    _mcharts = []',
  '    _mtables = []',
  '    def _collect_obj(_o):',
  '        if _o is None:',
  '            return',
  '        if isinstance(_o, (_pd.DataFrame, _pd.Series)):',
  '            _tt = _df_table(_o)',
  '            if _tt:',
  '                _mtables.append(_tt)',
  '            return',
  '        if isinstance(_o, (list, tuple)):',
  '            for _x in _o:',
  '                _collect_obj(_x)',
  '            return',
  '        if isinstance(_o, dict):',
  '            for _x in _o.values():',
  '                _collect_obj(_x)',
  '            return',
  '        _hc = getattr(_o, "html_content", None)',
  '        if _hc:',
  '            _tt = _html_table(_hc)',
  '            if _tt:',
  '                _mtables.append(_tt)',
  '            return',
  '        _chs = getattr(_o, "_charts", None)',
  '        if isinstance(_chs, list):',
  '            for _c in _chs:',
  '                _collect_obj(_c)',
  '            return',
  '        _co = _dump_chart(_o)',
  '        if _co is not None:',
  '            _mcharts.append(_co)',
  '            return',
  '        if isinstance(_o, dict):',
  '            _mcharts.append(_jsonable(_o))',
  '    _bc = _out.get("chart")',
  '    if isinstance(_bc, list):',
  '        for _x in _bc:',
  '            if isinstance(_x, dict):',
  '                _mcharts.append(_x)',
  '    elif _bc is not None:',
  '        _mcharts.append(_bc)',
  '    if "page" in _ns:',
  '        _collect_obj(_ns.get("page"))',
  '    if "charts" in _ns:',
  '        _collect_obj(_ns.get("charts"))',
  '    if "tables" in _ns:',
  '        _tv = _ns.get("tables")',
  '        if isinstance(_tv, (list, tuple)):',
  '            for _i, _x in enumerate(_tv):',
  '                if isinstance(_x, (_pd.DataFrame, _pd.Series)):',
  '                    _tt = _df_table(_x, "表 " + str(_i + 1))',
  '                    if _tt:',
  '                        _mtables.append(_tt)',
  '                else:',
  '                    _collect_obj(_x)',
  '        elif isinstance(_tv, (_pd.DataFrame, _pd.Series)):',
  '            _tt = _df_table(_tv, "tables")',
  '            if _tt:',
  '                _mtables.append(_tt)',
  '    for _d in _disp_buf:',
  '        _collect_obj(_d)',
  '    if _last_val is not None and not isinstance(_last_val, (_pd.DataFrame, _pd.Series)):',
  '        if _last_val is not _ns.get("page") and _last_val is not _ns.get("charts") and _last_val is not _ns.get("tables"):',
  '            _collect_obj(_last_val)',
  '    if not _mcharts:',
  '        _cand = []',
  '        for _nm in reversed(list(_ns.keys())):',
  '            _nv = _ns.get(_nm)',
  '            if _nv is None or isinstance(_nv, type):',
  '                continue',
  '            _nco = _dump_chart(_nv)',
  '            if _nco is not None:',
  '                _cand.append((_nm, _nco))',
  '        _pick = None',
  '        for _pri in ("overlap", "grid", "g"):',
  '            for _cn, _cco in _cand:',
  '                if _cn == _pri:',
  '                    _pick = _cco',
  '                    break',
  '            if _pick is not None:',
  '                break',
  '        if _pick is None and _cand:',
  '            _pick = _cand[0][1]',
  '        if _pick is not None:',
  '            _mcharts.append(_pick)',
  '    try:',
  '        for _mco in _dt_mock_get_charts():',
  '            if isinstance(_mco, dict):',
  '                _mcharts.append(_jsonable(_mco))',
  '    except Exception:',
  '        pass',
  '    _seen_c = set()',
  '    _uniq_c = []',
  '    for _mc in _mcharts:',
  '        try:',
  '            _key = json.dumps(_mc, sort_keys=True, ensure_ascii=False)',
  '        except Exception:',
  '            _key = str(id(_mc))',
  '        if _key in _seen_c:',
  '            continue',
  '        _seen_c.add(_key)',
  '        _uniq_c.append(_mc)',
  '    _mcharts = _uniq_c',
  '    _out["charts"] = _mcharts',
  '    _out["tables"] = _mtables',
  '    if not isinstance(_out.get("chart"), dict):',
  '        _out["chart"] = _mcharts[0] if _mcharts and isinstance(_mcharts[0], dict) else None',
  '    if not _out.get("preview") and _out.get("chart"):',
  '        try:',
  '            _opt = _out["chart"]',
  '            if isinstance(_opt, dict):',
  '                _ss = [s for s in (_opt.get("series") or []) if isinstance(s, dict)]',
  '                if _ss:',
  '                    _s0 = _ss[0]',
  '                    _d0 = _s0.get("data") or []',
  '                    _is_pie = _s0.get("type") in ("pie", "funnel") or (isinstance(_d0, list) and _d0 and isinstance(_d0[0], dict) and "name" in _d0[0])',
  '                    if _is_pie:',
  '                        _trows = []',
  '                        for _it in _d0:',
  '                            if isinstance(_it, dict):',
  '                                _trows.append([_jsonable(_it.get("name")), _jsonable(_it.get("value"))])',
  '                            elif isinstance(_it, (list, tuple)) and len(_it) >= 2:',
  '                                _trows.append([_jsonable(_it[0]), _jsonable(_it[1])])',
  '                        if _trows:',
  '                            _out["preview"] = {"columns": ["name", str(_s0.get("name") or "value")], "rows": _trows, "total": len(_trows)}',
  '                    else:',
  '                        _xa = (_opt.get("xAxis")[0] if isinstance(_opt.get("xAxis"), list) and _opt.get("xAxis") else _opt.get("xAxis"))',
  '                        if not isinstance(_xa, dict):',
  '                            _xa = {}',
  '                        _xdata = _xa.get("data") if isinstance(_xa.get("data"), list) and _xa.get("data") else None',
  '                        if _xdata:',
  '                            _tcols = [str(_xa.get("name") or "x")] + [str(_s.get("name") or ("series" + str(_i + 1))) for _i, _s in enumerate(_ss)]',
  '                            _trows = []',
  '                            for _i, _xv in enumerate(_xdata):',
  '                                _row = [_jsonable(_xv)]',
  '                                for _s in _ss:',
  '                                    _sd = _s.get("data")',
  '                                    _row.append(_jsonable(_sd[_i]) if isinstance(_sd, list) and _i < len(_sd) else None)',
  '                                _trows.append(_row)',
  '                            _out["preview"] = {"columns": _tcols, "rows": _trows, "total": len(_trows)}',
  '                        else:',
  '                            _pairs = [( _s, _it) for _s in _ss for _it in (_s.get("data") or [])]',
  '                            if _pairs and all(isinstance(_it, (list, tuple)) and len(_it) >= 2 for _s, _it in _pairs):',
  '                                _trows = [[_jsonable(_it[0]), _jsonable(_it[1])] for _s, _it in _pairs]',
  '                                _out["preview"] = {"columns": [str(_xa.get("name") or "x"), str(_ss[0].get("name") or "y")], "rows": _trows, "total": len(_trows)}',
  '                            else:',
  '                                _maxlen = max([len(_s.get("data") or []) for _s in _ss] or [0])',
  '                                if _maxlen:',
  '                                    _tcols = ["x"] + [str(_s.get("name") or ("series" + str(_i + 1))) for _i, _s in enumerate(_ss)]',
  '                                    _trows = []',
  '                                    for _i in range(_maxlen):',
  '                                        _row = [_i]',
  '                                        for _s in _ss:',
  '                                            _sd = _s.get("data")',
  '                                            _row.append(_jsonable(_sd[_i]) if isinstance(_sd, list) and _i < len(_sd) else None)',
  '                                        _trows.append(_row)',
  '                                    _out["preview"] = {"columns": _tcols, "rows": _trows, "total": len(_trows)}',
  '        except Exception:',
  '            pass',
  '    if _out.get("preview") and isinstance(_out["preview"], dict) and not _out["preview"].get("profile"):',
  '        try:',
  '            _out["preview"]["profile"] = _rows_profile(_out["preview"].get("columns"), _out["preview"].get("rows"), _out["preview"].get("total"))',
  '        except Exception:',
  '            pass',
  "    if _spec and _spec.get('intent') in ('clean', 'prep'):",
  '        try:',
  "            _out['cleanCheck'] = _DT_EXEC.clean_check(_spec, _ns.get('result'))",
  '        except Exception as _e:',
  "            _out['cleanCheck'] = {'error': '%s: %s' % (type(_e).__name__, _e)}",
  '    for _c in _checks:',
  "        _item = {'id': _c.get('id'), 'desc': _c.get('desc', ''), 'passed': None, 'detail': '', 'value': None}",
  '        try:',
  "            _item['value'] = _jsonable(eval(_c['expr'], _ns))",
  '        except Exception as _e:',
  "            _item['detail'] = '%s: %s' % (type(_e).__name__, _e)",
  "        _out['checks'].append(_item)",
  "_out['completions'] = _dt_snapshot(_ns)",
  'import json as _json',
  '_json.dumps(_out, ensure_ascii=False)'
].join('\n');

var INSPECT = [
  'import json as _json',
  "_json.dumps({'ok': True, 'completions': _dt_snapshot(_DT_NS)})"
].join('\n');

// 步骤教学：对任意代码（固定题参考解）按 STEP_WHYS 规则现算逐行"为什么"
var WHYS = [
  'import base64, json as _json',
  '_code = base64.b64decode("__CODE__").decode("utf-8")',
  "_lines = _DT_EXEC._step_whys(_code.split('\\n'))",
  "_json.dumps({'lines': _lines}, ensure_ascii=False)"
].join('\n');

function buildWhys(code) {
  return WHYS.replace('__CODE__', b64(String(code || '')));
}

// 执行器加载：把 executors.py 作为独立模块载入
var EXEC_LOADER = [
  'import types',
  '_DT_EXEC = types.ModuleType("dt_exec")',
  "with open('/data/datatask/executors.py', encoding='utf-8') as _f:",
  "    exec(compile(_f.read(), 'executors.py', 'exec'), _DT_EXEC.__dict__)"
].join('\n');

// 随机实战：执行器按 spec 现算期望结果
var GEN = [
  'import base64, json, traceback',
  '_spec = json.loads(base64.b64decode("__SPEC__").decode("utf-8"))',
  "_out = {'ok': True, 'error': None, 'columns': [], 'rows': [], 'chart': None}",
  'try:',
  '    _r = _DT_EXEC.build(_spec)',
  "    _out['columns'] = _r['columns']",
  "    _out['rows'] = _r['rows']",
  "    _out['rowCount'] = _r.get('rowCount', len(_r['rows']))",
  "    _out['chart'] = _r['chart']",
  "    _out['apis'] = _r.get('apis', [])",
  "    _out['solution'] = _r.get('solution', '')",
  "    _out['html_solution'] = _r.get('html_solution', '')",
  "    _out['exercise'] = _r.get('exercise', '')",
  "    _out['step_info'] = _r.get('step_info', {'lines': []})",
  'except Exception as _e:',
  "    _out['ok'] = False",
  "    _out['error'] = {'type': type(_e).__name__, 'message': str(_e), 'trace': traceback.format_exc(limit=3)}",
  'import json as _json',
  '_json.dumps(_out, ensure_ascii=False)'
].join('\n');

function buildGen(spec) {
  return GEN.replace('__SPEC__', b64(JSON.stringify(spec || {})));
}

function buildDriver(code, checks, spec) {
  return DRIVER
    .replace('__SRC__', b64(code))
    .replace('__CHECKS__', b64(JSON.stringify(checks || [])))
    .replace('__SPEC__', spec ? b64(JSON.stringify(spec)) : '');
}

self.onmessage = function(event) {
  var msg = event.data || {};

  if (msg.type === 'init') {
    init().catch(function() { /* fatal 已上报 */ });
    return;
  }

  if (msg.type === 'reset-ns') {
    init().then(function() {
      pyodide.runPython("_DT_NS.clear(); _DT_NS['__name__'] = '__main__'");
      post({ type: 'ns-reset' });
    }).catch(function() {});
    return;
  }

  if (msg.type === 'drop-ns') {
    init().then(function() {
      var names = msg.names || [];
      if (names.length) {
        try {
          pyodide.runPython('for _n in ' + JSON.stringify(names) + ':\n    _DT_NS.pop(_n, None)');
        } catch (e) {}
      }
      post({ type: 'ns-pruned' });
    }).catch(function() {});
    return;
  }

  if (msg.type === 'inspect') {
    init().then(function() {
      var data = JSON.parse(pyodide.runPython(INSPECT));
      post({ type: 'inspect-result', completions: data.completions });
    }).catch(function(err) {
      post({ type: 'fatal', message: String((err && err.message) || err) });
    });
    return;
  }

  if (msg.type === 'whys') {
    // 步骤教学：固定题参考解的逐行"为什么"现算
    init().then(function() {
      var payload;
      try {
        payload = JSON.parse(pyodide.runPython(buildWhys(msg.code)));
      } catch (e) {
        payload = { lines: [] };
      }
      post({ type: 'whys-result', token: msg.token, payload: payload });
    }).catch(function() {
      post({ type: 'whys-result', token: msg.token, payload: { lines: [] } });
    });
    return;
  }

  if (msg.type === 'gen') {
    var genSpec = msg.spec || {};
    init().then(function() {
      return genSpec.lib === 'pyecharts' ? ensurePyecharts() : null;
    }).then(function() {
      return ensureFiles(msg.files || []);
    }).then(function() {
      var payload;
      var t0 = Date.now();
      try {
        payload = JSON.parse(pyodide.runPython(buildGen(msg.spec)));
      } catch (e) {
        payload = {
          ok: false,
          error: { type: 'RuntimeError', message: String((e && e.message) || e), trace: '' }
        };
      }
      payload.elapsed = Date.now() - t0;
      post({ type: 'gen-result', token: msg.token, payload: payload });
    }).catch(function(err) {
      post({ type: 'fatal', message: String((err && err.message) || err) });
    });
    return;
  }

  if (msg.type === 'run') {
    var runSpec = msg.spec || null;
    init().then(function() {
      // 随机题按 spec.lib 加载；固定题/自由代码中直接 import pyecharts 时也按需加载
      var needsPyecharts = (runSpec && runSpec.lib === 'pyecharts') ||
        /pyecharts/i.test(String(msg.code || ''));
      return needsPyecharts ? ensurePyecharts() : null;
    }).then(function() {
      return ensureFiles(msg.files || []);
    }).then(function() {
      var payload;
      var t0 = Date.now();
      try {
        var raw = pyodide.runPython(buildDriver(msg.code, msg.checks, runSpec));
        payload = JSON.parse(raw);
      } catch (e) {
        payload = {
          ok: false,
          error: { type: 'RuntimeError', message: String((e && e.message) || e), trace: '' },
          checks: [], stdout: '', preview: null, chart: null
        };
      }
      payload.elapsed = Date.now() - t0;
      post({ type: 'result', payload: payload });
    }).catch(function(err) {
      post({ type: 'fatal', message: String((err && err.message) || err) });
    });
  }
};
