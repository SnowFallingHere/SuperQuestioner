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
    importScripts(indexURL + 'pyodide.js');
    return loadPyodide({ indexURL: indexURL }).then(function(py) {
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
  '            continue',
  '        if isinstance(v, pd.DataFrame):',
  '            out.append({"name": k, "type": "DataFrame",',
  '                        "columns": [str(c) for c in v.columns][:200]})',
  '        elif isinstance(v, pd.Series):',
  '            out.append({"name": k, "type": "Series", "columns": None})',
  '        elif callable(v):',
  '            out.append({"name": k, "type": "function", "columns": None})',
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
  '_src = base64.b64decode("__SRC__").decode("utf-8")',
  '_checks = json.loads(base64.b64decode("__CHECKS__").decode("utf-8"))',
  '_spec_raw = base64.b64decode("__SPEC__").decode("utf-8")',
  '_spec = json.loads(_spec_raw) if _spec_raw else None',
  '_ns = _DT_NS',
  "_out = {'ok': True, 'error': None, 'checks': [], 'stdout': '', 'preview': None, 'display': None, 'rows': None, 'chart': None, 'completions': None}",
  '_buf = io.StringIO()',
  '_old = sys.stdout',
  'sys.stdout = _buf',
  '_last_val = None',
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
  "    _out['error'] = {'type': type(_e).__name__, 'message': str(_e), 'trace': traceback.format_exc(limit=4)}",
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
  "if _out['ok']:",
  "    if _last_val is not None:",
  '        try:',
  '            if isinstance(_last_val, _pd.DataFrame):',
  '                _dhead = _last_val.head(8)',
  "                _out['display'] = {'columns': [str(c) for c in _dhead.columns],",
  "                                   'rows': [[_jsonable(x) for x in row] for row in _dhead.itertuples(index=False, name=None)],",
  "                                   'total': int(len(_last_val))}",
  '            elif isinstance(_last_val, _pd.Series):',
  '                _dhead = _last_val.head(8)',
  "                _sname = str(_last_val.name) if _last_val.name is not None else '值'",
  "                _out['display'] = {'columns': ['index', _sname],",
  "                                   'rows': [[_jsonable(_k), _jsonable(_v)] for _k, _v in _dhead.items()],",
  "                                   'total': int(len(_last_val))}",
  '        except Exception:',
  "            _out['display'] = None",
  "    if 'result' in _ns:",
  '        try:',
  "            _pv = _ns['result']",
  '            if isinstance(_pv, _pd.DataFrame):',
  '                _head = _pv.head(8)',
  "                _out['preview'] = {'columns': [str(c) for c in _head.columns],",
  "                                   'rows': [[_jsonable(x) for x in row] for row in _head.itertuples(index=False, name=None)],",
  "                                   'total': int(len(_pv))}",
  '                if len(_pv) <= 600:',
  "                    _out['rows'] = [[_jsonable(x) for x in row] for row in _pv.itertuples(index=False, name=None)]",
  '        except Exception:',
  "            _out['preview'] = None",
  "    if 'option' in _ns:",
  '        try:',
  "            _out['chart'] = _jsonable(_ns['option'])",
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
  "    if _spec and _spec.get('intent') == 'clean':",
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
      return runSpec && runSpec.lib === 'pyecharts' ? ensurePyecharts() : null;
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
