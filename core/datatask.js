// core/datatask.js — 数据实战 Demo（工作区布局：左侧任务与数据，右侧编辑与输出）
// 依赖：core/datatask/worker.js（Pyodide）、assets/lib/echarts.min.js（按需加载）

(function() {
  'use strict';

  var DT = {
    worker: null,
    ready: false,
    initPromise: null,
    questions: [],
    idx: 0,
    realtime: true,
    running: false,
    chart: null,
    charts: [],
    echartsPromise: null,
    lastPayload: null,
    timer: null,
    onResult: null,
    execCount: 0,
    preview: null,
    previewFile: null,
    saveTimer: null,
    errorLine: null,
    mode: 'fixed',
    template: null,
    randomParams: null,
    expected: null,
    randomSolved: 0,
    onGenResult: null,
    completions: { vars: [], modules: { pd: [], np: [] }, ts: 0 },
    compItems: [],
    compIndex: 0,
    compContext: null,
    compOpen: false,
    draftPrefix: 'dtDraft:',
    donePrefix: 'dtDone:',
    nsPrefix: 'dtNs:',
    stepInfo: null,
    stepUnlocked: false,
    fnRects: [],
    teachMetrics: null,
    fileTab: 'py',
    fileBuf: { py: '', html: '' },
    htmlMode: false,
    htmlReadonly: false,
    labDual: false,
    htmlSolution: '',
    htmlWarn: ''
  };
  window.DT = DT;

  // 函数级说明（步骤教学悬停用）：键 = 代码里出现的函数名
  var DT_FUNC_DOC = {
    read_csv: '读取 CSV 文件成 DataFrame；路径按 Worker 虚拟文件系统解析',
    concat: '把多个 DataFrame 沿轴拼成一张表；默认 axis=0 纵向拼接',
    astype: '把列/数据转成指定类型（如 str）；转成字符串才能逐字符处理',
    strip: '去掉字符串首尾的空白字符',
    upper: '全部转成大写字母',
    lower: '全部转成小写字母',
    zfill: '左侧补零到指定宽度（如 9:08 → 09:08）',
    to_numeric: '把列转成数值；errors="coerce" 把转不动的脏值置为 NaN',
    to_datetime: '把字符串解析成日期时间类型',
    replace: '替换指定内容（配合 str. 逐元素处理字符串列）',
    groupby: '按指定列分组，配合聚合函数做分组统计',
    agg: '对分组结果应用一个或多个聚合函数',
    pivot_table: '透视表：行/列/值三要素重组，可指定聚合函数',
    merge: '按关键列把两张表横向关联（类似 SQL JOIN）',
    rename: '重命名列名，把结果列统一成题目要求的名字',
    sort_values: '按某列排序；ascending=False 为降序',
    head: '取前 N 行',
    dropna: '删除含缺失值的行；subset 指定只看哪些列',
    drop_duplicates: '删除完全重复的行',
    fillna: '用指定值填充缺失值',
    round: '数值四舍五入到指定小数位',
    apply: '对每个元素/每行应用自定义函数',
    strftime: '把日期格式化成指定格式字符串（%Y-%m 等）',
    corr: '计算两列的皮尔逊相关系数',
    isin: '判断值是否在给定列表中，返回布尔序列',
    isna: '判断是否为缺失值（NaN/None）',
    reset_index: '把行索引重置为 0..n-1；drop=True 丢弃旧索引',
    drop: '删除指定行/列',
    tolist: '把 Series/ndarray 转成 Python 列表',
    add_xaxis: 'pyecharts：设置 X 轴类目数据',
    add_yaxis: 'pyecharts：添加一条数据系列',
    set_global_opts: 'pyecharts：设置全局配置（坐标轴/提示框/缩略轴等）',
    add: 'pyecharts：添加图表数据（饼图传（类目, 数值）二元组）',
    DataZoomOpts: 'pyecharts 缩略轴组件：slider 拖动 / inside 滚轮缩放',
    AxisOpts: 'pyecharts 坐标轴配置项',
    len: '返回长度（DataFrame 即行数）',
    float: '转成浮点数',
    int: '转成整数',
    str: '转成字符串',
    round_: '数值四舍五入'
  };

  // ---------------------------------------------------------------- 工具

  function $(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function nowTime() {
    var d = new Date();
    return [d.getHours(), d.getMinutes(), d.getSeconds()]
      .map(function(n) { return n < 10 ? '0' + n : n; }).join(':');
  }

  function shortName(path) { return String(path).split('/').pop(); }

  // CSV 解析（支持引号包裹、双引号转义），返回全部行
  function parseCsv(text) {
    var rows = [], field = '', row = [], inQuote = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (inQuote) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; }
          else inQuote = false;
        } else field += ch;
      } else if (ch === '"') inQuote = true;
      else if (ch === ',') { row.push(field); field = ''; }
      else if (ch === '\n') {
        row.push(field); field = '';
        if (row.length > 1 || row[0] !== '') rows.push(row);
        row = [];
      } else if (ch !== '\r') field += ch;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  function doneSet() {
    var set = {};
    DT.questions.forEach(function(q) {
      try { if (localStorage.getItem(DT.donePrefix + q.id) === '1') set[q.id] = true; } catch (e) {}
    });
    return set;
  }

  function doneCount() { return Object.keys(doneSet()).length; }

  // 实验室可用数据表：catalog 里的全部表 + 维表
  function allLabFiles() {
    var out = [];
    var cat = window.DT_CATALOG;
    if (cat && cat.tables) {
      Object.keys(cat.tables).forEach(function(k) {
        (cat.tables[k].files || []).forEach(function(f) {
          if (out.indexOf(f) < 0) out.push(f);
        });
      });
    }
    ['data/chartsource/bookstore/dim_stores.csv', 'data/chartsource/attendance/dim_employees.csv'].forEach(function(f) {
      if (out.indexOf(f) < 0) out.push(f);
    });
    return out;
  }

  var demoPromise = null;
  function ensureDemoLoaded() {
    if (DT.questions && DT.questions.length) return Promise.resolve(DT.questions);
    if (demoPromise) return demoPromise;
    demoPromise = fetch('data/datatask/demo.json', { cache: 'no-store' })
      .then(function(r) { return r.json(); })
      .then(function(data) {
        DT.questions = data.questions || [];
        return DT.questions;
      })
      .catch(function(err) {
        demoPromise = null;
        throw err;
      });
    return demoPromise;
  }

  function setLabInfoVisibility(lab) {
    ['dt-outputs-label', 'dt-outputs'].forEach(function(id) {
      var el = $(id);
      if (el) el.classList.toggle('hidden', !!lab);
    });
    var fl = $('dt-files-label');
    if (fl) fl.textContent = lab ? '数据文件（点击切换预览）' : '数据文件';
  }

  function fileChipsHtml(files) {
    return (files || []).map(function(f) {
      return '<span class="dt-file-chip dt-file-link" role="button" tabindex="0" data-file="' +
        esc(f) + '" title="' + esc(f) + '" onclick="dtPreviewFile(this.getAttribute(\'data-file\'))">' +
        esc(shortName(f)) + '</span>';
    }).join('');
  }

  // ---------------------------------------------------------------- 运行时

  function failMessage(msg) {
    setKernel('error', '不可用');
    setRunState('✗ 运行环境不可用', 'fail');
    var box = $('dt-error');
    if (box) {
      box.classList.remove('hidden');
      box.textContent = msg;
      var diag = $('dt-diag');
      if (diag) diag.open = true;
    }
  }

  function ensureWorker() {
    if (DT.initPromise) return DT.initPromise;

    DT.initPromise = new Promise(function(resolve, reject) {
      var w = new Worker('core/datatask/worker.js');
      DT.worker = w;
      var settled = false;

      w.onmessage = function(e) {
        var msg = e.data || {};
        if (msg.type === 'stage') {
          setProgress(msg.text, msg.pct);
        } else if (msg.type === 'ready') {
          DT.ready = true;
          setKernel('ready', '就绪');
          setProgress('运行环境就绪', 100);
          setTimeout(hideProgress, 600);
          if (!settled) { settled = true; resolve(); }
        } else if (msg.type === 'log') {
          if (window.console && console.debug) console.debug('[pyodide]', msg.text);
        } else if (msg.type === 'fatal') {
          DT.ready = false;
          DT.initPromise = null;
          failMessage('运行环境加载失败：' + msg.message);
          if (!settled) { settled = true; reject(new Error(msg.message)); }
        } else if (msg.type === 'result') {
          if (DT.onResult) DT.onResult(msg.payload || {});
        } else if (msg.type === 'inspect-result') {
          applyCompletions(msg.completions, true);
        } else if (msg.type === 'gen-result') {
          // 只接受当前题目的生成结果，避免旧题结果覆盖新题
          if (msg.token !== DT.genToken) return;
          if (DT.onGenResult) DT.onGenResult(msg.payload || {});
        } else if (msg.type === 'whys-result') {
          if (msg.token !== DT.whysToken) return;
          if (DT.onWhysResult) {
            var whysCb = DT.onWhysResult;
            DT.onWhysResult = null;
            whysCb(msg.payload || { lines: [] });
          }
        } else if (msg.type === 'ns-reset') {
          DT.nsReset = true;
        }
      };

      w.onerror = function(err) {
        DT.ready = false;
        DT.initPromise = null;
        failMessage('Worker 异常：' + (err.message || '未知错误'));
        if (!settled) { settled = true; reject(err); }
      };

      setKernel('loading', '加载中…');
      w.postMessage({ type: 'init' });
    });

    return DT.initPromise;
  }

  function resetWorker() {
    if (DT.worker) { try { DT.worker.terminate(); } catch (e) {} }
    DT.worker = null;
    DT.initPromise = null;
    DT.ready = false;
    DT.running = false;
    setKernel('loading', '重启中…');
  }

  // ---------------------------------------------------------------- 状态条

  function setProgress(text, pct) {
    var wrap = $('dt-progress');
    var bar = $('dt-progress-bar');
    var label = $('dt-progress-text');
    if (!wrap) return;
    wrap.classList.remove('idle');
    if (label) label.textContent = text || '';
    if (bar) {
      if (pct == null) { bar.classList.add('indeterminate'); bar.style.width = '100%'; }
      else { bar.classList.remove('indeterminate'); bar.style.width = pct + '%'; }
    }
  }

  function hideProgress() {
    var wrap = $('dt-progress');
    if (wrap) wrap.classList.add('idle');
    var label = $('dt-progress-text');
    if (label) label.textContent = '';
    var bar = $('dt-progress-bar');
    if (bar) { bar.classList.remove('indeterminate'); bar.style.width = '0'; }
  }

  function setKernel(state, text) {
    var el = $('dt-kernel');
    if (!el) return;
    el.textContent = text;
    el.className = 'dt-kernel ' + state;
  }

  function setRunState(text, cls) {
    var el = $('dt-run-state');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'dt-run-state' + (cls ? ' ' + cls : '');
  }

  function setSaveState(saved) {
    var el = $('dt-save');
    if (!el) return;
    el.textContent = saved ? '已保存' : '未保存';
    el.className = 'dt-save' + (saved ? ' saved' : ' unsaved');
  }

  // ---------------------------------------------------------------- 题目渲染

  function renderQuestion(idx) {
    DT.idx = idx;
    DT.execCount = 0;
    DT.errorLine = null;
    DT.failCount = 0;
    DT.solved = false;
    DT.fileTab = 'py';
    DT.labDual = false;
    DT.htmlMode = false;
    DT.htmlReadonly = false;
    applyFileTabUI();
    var q = DT.questions[idx];
    if (!q) return;
    resetStepTeach(); // 固定题换题重置：步骤教学需在本题首次失败后重新解锁

    var done = doneSet();
    var page = $('page-datatask');
    if (page) { page.classList.remove('dt-random-mode'); page.classList.remove('dt-lab-mode'); }
    setLabInfoVisibility(false);
    $('dt-title').textContent = '实验室 · ' + q.title;
    $('dt-sub').textContent = '示例 ' + (idx + 1) + ' / ' + DT.questions.length + ' · ' +
      q.level + ' · 已完成 ' + Object.keys(done).length + ' 题';
    var goalHead = $('dt-goal-head');
    if (goalHead) goalHead.textContent = '示例说明';

    renderSteps(done);
    $('dt-goal').innerHTML = '<p>' + esc(q.goal).replace(/\n\n/g, '</p><p>').replace(/\n/g, '<br>') + '</p>';
    $('dt-outputs').innerHTML = (q.outputs || []).map(function(o) {
      return '<div class="dt-output-item"><code>' + esc(o.var) + '</code><span>' + esc(o.desc) + '</span></div>';
    }).join('');
    $('dt-files').innerHTML = fileChipsHtml(q.files || []);

    // 编辑器（示例中同样列出实验室的全部数据表，便于自由查阅）
    var labFiles0 = allLabFiles();
    DT.currentFiles = labFiles0.length ? labFiles0 : (q.files || []);
    var code = '';
    try { code = localStorage.getItem(DT.draftPrefix + q.id) || ''; } catch (e) {}
    $('dt-code').value = code;
    syncGutter();
    setSaveState(true);
    setRunState('');

    // 命名空间快照（按题恢复）与补全
    restoreCompletions(q.id);
    renderVars();
    refreshHighlight();
    hideComplete();
    if (DT.worker && DT.ready) DT.worker.postMessage({ type: 'reset-ns' });

    // 提示 / 答案
    $('dt-hint').classList.add('hidden');
    $('dt-hint').textContent = q.hint || '';
    $('dt-solution').classList.add('hidden');
    highlightInto($('dt-solution'), q.solution || '');
    $('dt-fill-btn').classList.add('hidden');

    // 数据预览
    $('dt-col-search').value = '';
    loadPreview(DT.currentFiles);

    // 验收清单（界面已移除，保留 DOM 判空兼容）
    if ($('dt-check-meta')) $('dt-check-meta').textContent = '0 / ' + (q.checks || []).length;
    if ($('dt-checks')) {
      $('dt-checks').innerHTML = (q.checks || []).map(function(c) {
        return '<div class="dt-check" data-check="' + esc(c.id) + '">' +
          '<span class="dt-check-icon">○</span>' +
          '<span class="dt-check-desc">' + esc(c.desc) + '</span></div>';
      }).join('');
    }

    // 输出区
    $('dt-result-head').textContent = 'result';
    $('dt-out-table').innerHTML = '<div class="dt-empty">运行后显示 result 的前若干行</div>';
    $('dt-out-meta').textContent = 'Out [ ]';
    $('dt-stdout').textContent = '';
    $('dt-error').classList.add('hidden');
    $('dt-error').textContent = '';
    $('dt-jump-btn').classList.add('hidden');
    $('dt-diag').open = false;
    clearChart();
    window.dtSwitchOut('table');
    setKernel(DT.ready ? 'ready' : 'loading', DT.ready ? '就绪' : '加载中…');

    renderFooter(done);
  }

  function renderSteps(done) {
    var qs = DT.questions || [];
    if (DT.mode === 'lab') {
      var labHtml = '<span class="dt-steps-label">示例（可选）</span>';
      labHtml += qs.map(function(q, i) {
        return '<span class="dt-step" role="button" tabindex="0" onclick="openLabExample(' + i + ')">' +
          '<i>' + (i + 1) + '</i><b>' + esc(q.short || q.title) + '</b></span>';
      }).join('');
      $('dt-steps').innerHTML = labHtml;
      return;
    }
    $('dt-steps').innerHTML = '<span class="dt-step dt-steps-home" role="button" tabindex="0" onclick="openDataTaskLab()">' +
      '<i>←</i><b>实验室</b></span>' +
      '<span class="dt-steps-label">示例</span>' + qs.map(function(q, i) {
      var cls = 'dt-step' + (i === DT.idx ? ' active' : '') + (done && done[q.id] ? ' done' : '');
      return '<span class="' + cls + '" role="button" tabindex="0" onclick="dtSelectQ(' + i + ')">' +
        '<i>' + (i + 1) + '</i><b>' + esc(q.short || q.title) + '</b>' +
        (done && done[q.id] ? '<em>✓</em>' : '') + '</span>';
    }).join('');
  }

  function renderFooter(done) {
    var n = DT.questions.length;
    $('dt-footer-status').textContent = '示例 ' + (DT.idx + 1) + ' / ' + n + ' · 已通过 ' +
      Object.keys(done || doneSet()).length + ' 题';
  }

  // ---------------------------------------------------------------- 数据预览

  function loadPreview(fileOrFiles) {
    var files = Array.isArray(fileOrFiles) ? fileOrFiles : (fileOrFiles ? [fileOrFiles] : []);
    var meta = $('dt-data-meta');
    var table = $('dt-data-table');
    var tabs = $('dt-data-tabs');
    DT.previews = [];
    DT.previewIndex = 0;
    DT.preview = null;
    if (!files.length) {
      meta.textContent = '';
      table.innerHTML = '';
      if (tabs) tabs.innerHTML = '';
      refreshHighlight();
      return;
    }
    meta.textContent = '加载中…';
    table.innerHTML = '<div class="dt-empty">加载中…</div>';
    if (tabs) tabs.innerHTML = '';

    var token = (DT.previewToken = (DT.previewToken || 0) + 1);
    Promise.all(files.map(function(f) {
      return fetch(f, { cache: 'no-store' }).then(function(r) { return r.text(); }).then(function(text) {
        var rows = parseCsv(text);
        var head = rows.shift() || [];
        return { file: f, name: shortName(f), head: head, rows: rows };
      }).catch(function() {
        return { file: f, name: shortName(f), head: [], rows: [], error: true };
      });
    })).then(function(list) {
      if (token !== DT.previewToken) return; // 已有更新的预览请求
      DT.previews = list;
      renderDataTabs();
      showPreviewAt(0, '');
      refreshHighlight(); // 列名/文件名就绪后重新着色
      if (DT.pendingPreviewFile) {
        var pf = DT.pendingPreviewFile;
        DT.pendingPreviewFile = null;
        window.dtPreviewFile(pf);
      }
    });
  }

  function renderDataTabs() {
    var tabs = $('dt-data-tabs');
    if (!tabs) return;
    if (!DT.previews || DT.previews.length <= 1) { tabs.innerHTML = ''; return; }
    tabs.innerHTML = DT.previews.map(function(p, i) {
      return '<span class="dt-data-tab' + (i === DT.previewIndex ? ' active' : '') + '" ' +
        'role="button" tabindex="0" onclick="dtDataTab(' + i + ')" title="' + esc(p.file) + '">' +
        esc(p.name) + '</span>';
    }).join('');
  }

  function showPreviewAt(index, filter) {
    var p = DT.previews && DT.previews[index];
    var meta = $('dt-data-meta');
    var table = $('dt-data-table');
    if (!p) return;
    if (p.error) {
      meta.textContent = '加载失败 · ' + p.name;
      table.innerHTML = '<div class="dt-empty">预览加载失败</div>';
      return;
    }
    DT.preview = { head: p.head, rows: p.rows };
    meta.textContent = p.rows.length + ' 行 × ' + p.head.length + ' 列 · ' + p.name;
    renderPreviewTable(filter || '');
    Array.prototype.forEach.call(document.querySelectorAll('.dt-file-link'), function(el) {
      el.classList.toggle('active', el.getAttribute('data-file') === p.file);
    });
  }

  window.dtPreviewFile = function(file) {
    if (!file) return;
    if (!DT.previews || !DT.previews.length) { DT.pendingPreviewFile = file; return; }
    for (var i = 0; i < DT.previews.length; i++) {
      if (DT.previews[i].file === file) { window.dtDataTab(i); return; }
    }
  };

  window.dtDataTab = function(index) {
    if (!DT.previews || !DT.previews[index]) return;
    DT.previewIndex = index;
    renderDataTabs();
    showPreviewAt(index, $('dt-col-search') ? $('dt-col-search').value : '');
  };

  function renderPreviewTable(filter) {
    var table = $('dt-data-table');
    if (!DT.preview) return;
    var head = DT.preview.head;
    var cols = [];
    head.forEach(function(h, i) {
      if (!filter || String(h).indexOf(filter) >= 0) cols.push(i);
    });
    if (!cols.length) {
      table.innerHTML = '<div class="dt-empty">没有匹配的字段</div>';
      return;
    }
    var html = '<table class="dt-table"><thead><tr>' +
      cols.map(function(i) { return '<th>' + esc(head[i]) + '</th>'; }).join('') +
      '</tr></thead><tbody>' +
      DT.preview.rows.slice(0, 8).map(function(r) {
        return '<tr>' + cols.map(function(i) {
          var v = r[i] == null ? '' : String(r[i]);
          var show = v.length > 18 ? v.slice(0, 18) + '…' : v;
          return '<td title="' + esc(v) + '">' + esc(show) + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table>';
    table.innerHTML = html;
  }

  window.dtFilterCols = function(value) { renderPreviewTable(String(value || '').trim()); };

  // ---------------------------------------------------------------- 补全

  var DF_METHODS = ['agg', 'apply', 'astype', 'at', 'columns', 'count', 'describe', 'drop',
    'drop_duplicates', 'dropna', 'dtypes', 'fillna', 'filter', 'groupby', 'head', 'iloc',
    'index', 'isna', 'join', 'loc', 'map', 'max', 'mean', 'median', 'merge', 'min',
    'nlargest', 'notna', 'nunique', 'pivot_table', 'query', 'reindex', 'rename',
    'reset_index', 'round', 'sample', 'set_index', 'shape', 'size', 'sort_index',
    'sort_values', 'sum', 'tail', 'to_dict', 'to_numpy', 'tolist', 'value_counts'];
  var LIST_METHODS = ['append', 'clear', 'copy', 'count', 'extend', 'index', 'insert', 'pop', 'remove', 'reverse', 'sort'];
  var DICT_METHODS = ['clear', 'copy', 'get', 'items', 'keys', 'pop', 'setdefault', 'update', 'values'];
  var STR_METHODS = ['capitalize', 'count', 'endswith', 'find', 'format', 'join', 'lower', 'replace', 'split', 'startswith', 'strip', 'title', 'upper', 'zfill'];
  var NP_METHODS = ['astype', 'copy', 'dtype', 'flatten', 'max', 'mean', 'min', 'ndim', 'reshape', 'round', 'shape', 'size', 'sort', 'std', 'sum', 'tolist', 'transpose'];
  var SERIES_METHODS = DF_METHODS.concat(['str', 'dt']);
  var MODULE_STATIC = {
    plt: ['figure', 'plot', 'bar', 'barh', 'scatter', 'pie', 'hist', 'boxplot', 'imshow',
      'subplot', 'subplots', 'subplot2grid', 'title', 'xlabel', 'ylabel', 'legend',
      'tight_layout', 'show', 'axis', 'grid', 'xlim', 'ylim', 'xticks', 'yticks',
      'tick_params', 'minorticks_on', 'minorticks_off', 'ticklabel_format', 'text', 'annotate', 'savefig'],
    sns: ['barplot', 'lineplot', 'scatterplot', 'histplot', 'countplot', 'heatmap', 'boxplot',
      'set_theme', 'set_style', 'set_context', 'set_palette', 'despine', 'color_palette'],
    opts: ['TitleOpts', 'AxisOpts', 'LegendOpts', 'TooltipOpts', 'VisualMapOpts', 'DataZoomOpts',
      'ItemStyleOpts', 'LabelOpts', 'TextStyleOpts', 'SplitLineOpts', 'AxisLineOpts',
      'MarkPointOpts', 'MarkLineOpts', 'ToolboxOpts', 'GridOpts', 'InitOpts'],
    pio: ['output_file', 'output_notebook', 'show', 'save'],
    bokeh: ['plotting', 'io']
  };
  // pyecharts 图表对象（Bar/Line/Pie…）的方法与属性
  var PYE_CHART_METHODS = ['add', 'add_js_funcs', 'add_xaxis', 'add_yaxis', 'dump_options',
    'dump_options_with_quotes', 'render', 'render_embed', 'reuse', 'set_colors', 'set_global_opts',
    'set_series_opts', 'chart_id', 'height', 'options', 'renderer', 'theme', 'width'];
  var PYE_CHART_ATTRS = { chart_id: 1, height: 1, options: 1, renderer: 1, theme: 1, width: 1 };
  function isPyechartsType(type) {
    return /^(bar|line|pie|scatter|effectscatter|radar|funnel|gauge|boxplot|heatmap|sunburst|sankey|graph|parallel|tree|calendar|candlestick|liquid|wordcloud|pictorialbar)$/i
      .test(String(type || ''));
  }
  function methodListFor(type) {
    var t = String(type || '').toLowerCase();
    if (isPyechartsType(t)) return PYE_CHART_METHODS;
    if (t === 'series') return SERIES_METHODS;
    if (t === 'list' || t === 'tuple') return LIST_METHODS;
    if (t === 'dict') return DICT_METHODS;
    if (t === 'str') return STR_METHODS;
    if (t === 'ndarray' || t === 'array') return NP_METHODS;
    if (t === 'module' || t === 'function' || t === 'class') return [];
    return DF_METHODS;
  }
  // 属性（不加括号）：df.shape / df.columns / arr.dtype …；模块下的子模块同理
  var DF_ATTRS = { at: 1, columns: 1, dtypes: 1, iloc: 1, index: 1, loc: 1, shape: 1, size: 1 };
  var NP_ATTRS = { dtype: 1, ndim: 1, shape: 1, size: 1 };
  var MODULE_CHILD = { plotting: 1, io: 1 };
  function isAttrMember(type, name) {
    var t = String(type || '').toLowerCase();
    if (isPyechartsType(t)) return !!PYE_CHART_ATTRS[name];
    if (t === 'series') return !!DF_ATTRS[name] || name === 'str' || name === 'dt';
    if (t === 'ndarray' || t === 'array') return !!NP_ATTRS[name];
    if (t === 'list' || t === 'tuple' || t === 'dict' || t === 'str') return false;
    return !!DF_ATTRS[name];
  }
  function completionTypeTag(type) {
    var t = String(type || '').trim();
    if (!t) return 'var';
    var low = t.toLowerCase();
    if (low === 'dataframe') return 'DataFrame';
    if (low === 'series') return 'Series';
    if (low === 'function') return 'fn';
    if (low === 'module') return 'module';
    if (low === 'ndarray' || low === 'array') return 'ndarray';
    if (low === 'number') return 'number';
    return t;
  }
  var PD_STATIC = ['DataFrame', 'Series', 'concat', 'crosstab', 'cut', 'date_range',
    'get_dummies', 'melt', 'merge', 'pivot', 'pivot_table', 'read_csv', 'read_json',
    'to_datetime', 'to_numeric', 'unique'];
  var NP_STATIC = ['abs', 'arange', 'array', 'ceil', 'clip', 'concatenate', 'floor',
    'linspace', 'max', 'mean', 'median', 'min', 'percentile', 'round', 'sqrt', 'std',
    'sum', 'unique', 'where'];
  var KEYWORDS = ['for', 'in', 'if', 'elif', 'else', 'while', 'def', 'class', 'return', 'import',
    'from', 'as', 'with', 'try', 'except', 'None', 'True', 'False', 'and', 'or', 'not',
    'len', 'range', 'print'];
  // Python 内置类型与常用内建函数，作为 word 补全候选
  var BUILTINS = ['str', 'int', 'float', 'bool', 'list', 'dict', 'tuple', 'set',
    'type', 'isinstance', 'enumerate', 'zip', 'map', 'filter', 'sorted', 'reversed',
    'min', 'max', 'sum', 'abs', 'round', 'open', 'format'];

  // plt 绘图函数参数提示（补全时告诉：函数签名 / 当前参数要求 / 可用变量与 dtype）
  var PLT_CALL_SPECS = {
    plot: {
      sig: '(x, y, marker, linestyle, color, label…)',
      pos: [{ name: 'x', type: 'list' }, { name: 'y', type: 'list' }],
      kw: { color: 'str', linewidth: 'number', linestyle: 'str', ls: 'str', marker: 'str',
        markersize: 'number', ms: 'number', label: 'str', alpha: 'float' }
    },
    bar: {
      sig: '(x, height, width, color, label…)',
      pos: [{ name: 'x', type: 'list' }, { name: 'height', type: 'list' }],
      kw: { width: 'number', color: 'str', label: 'str', bottom: 'list', alpha: 'float' }
    },
    barh: {
      sig: '(y, width, height, color, label…)',
      pos: [{ name: 'y', type: 'list' }, { name: 'width', type: 'list' }],
      kw: { height: 'number', color: 'str', label: 'str', left: 'list', alpha: 'float' }
    },
    scatter: {
      sig: '(x, y, s, c, alpha, label…)',
      pos: [{ name: 'x', type: 'list' }, { name: 'y', type: 'list' }],
      kw: { s: 'number | list', size: 'number | list', c: 'str | list', color: 'str',
        alpha: 'float', label: 'str', marker: 'str' }
    },
    pie: {
      sig: '(x, labels, colors, autopct…)',
      pos: [{ name: 'x', type: 'list' }],
      kw: { labels: 'list[str]', colors: 'list', autopct: 'str', explode: 'list',
        startangle: 'number', radius: 'number' }
    },
    hist: {
      sig: '(x, bins, color, alpha, label…)',
      pos: [{ name: 'x', type: 'list' }, { name: 'bins', type: 'int | list' }],
      kw: { bins: 'int | list', range: 'tuple', color: 'str', alpha: 'float', label: 'str', density: 'bool' }
    },
    boxplot: {
      sig: '(x, labels…)',
      pos: [{ name: 'x', type: 'list[list]' }, { name: 'labels', type: 'list[str]' }],
      kw: { labels: 'list[str]', patch_artist: 'bool' }
    },
    imshow: {
      sig: '(X, cmap, interpolation…)',
      pos: [{ name: 'X', type: 'list[list]' }],
      kw: { cmap: 'str', aspect: 'str', interpolation: 'str' }
    },
    stackplot: {
      sig: '(x, y…)',
      pos: [{ name: 'x', type: 'list' }, { name: 'y', type: 'list' }],
      kw: { labels: 'list[str]', colors: 'list' }
    }
  };

  // numpy 函数的参数提示
  var NP_CALL_SPECS = {
    array: { sig: '(object, dtype…)', pos: [{ name: 'object', type: 'list' }, { name: 'dtype', type: 'str' }], kw: { dtype: 'str', ndmin: 'int' } },
    arange: { sig: '(start, stop, step…)', pos: [{ name: 'start', type: 'int' }, { name: 'stop', type: 'int' }, { name: 'step', type: 'int' }], kw: { dtype: 'str' } },
    linspace: { sig: '(start, stop, num…)', pos: [{ name: 'start', type: 'float' }, { name: 'stop', type: 'float' }, { name: 'num', type: 'int' }], kw: { num: 'int', endpoint: 'bool' } },
    zeros: { sig: '(shape…)', pos: [{ name: 'shape', type: 'tuple | int' }], kw: { dtype: 'str' } },
    ones: { sig: '(shape…)', pos: [{ name: 'shape', type: 'tuple | int' }], kw: { dtype: 'str' } },
    full: { sig: '(shape, fill_value…)', pos: [{ name: 'shape', type: 'tuple | int' }, { name: 'fill_value', type: 'number' }], kw: { dtype: 'str' } },
    mean: { sig: '(a, axis…)', pos: [{ name: 'a', type: 'list | ndarray' }, { name: 'axis', type: 'int | None' }], kw: { axis: 'int | None', keepdims: 'bool' } },
    sum: { sig: '(a, axis…)', pos: [{ name: 'a', type: 'list | ndarray' }, { name: 'axis', type: 'int | None' }], kw: { axis: 'int | None' } },
    min: { sig: '(a, axis…)', pos: [{ name: 'a', type: 'list | ndarray' }, { name: 'axis', type: 'int | None' }], kw: { axis: 'int | None' } },
    max: { sig: '(a, axis…)', pos: [{ name: 'a', type: 'list | ndarray' }, { name: 'axis', type: 'int | None' }], kw: { axis: 'int | None' } },
    std: { sig: '(a, axis…)', pos: [{ name: 'a', type: 'list | ndarray' }, { name: 'axis', type: 'int | None' }], kw: { axis: 'int | None' } },
    where: { sig: '(condition, x, y…)', pos: [{ name: 'condition', type: 'list | ndarray' }, { name: 'x', type: 'list | number' }, { name: 'y', type: 'list | number' }], kw: {} },
    unique: { sig: '(ar, return_counts…)', pos: [{ name: 'ar', type: 'list | ndarray' }], kw: { return_counts: 'bool' } },
    sort: { sig: '(a, axis…)', pos: [{ name: 'a', type: 'list | ndarray' }, { name: 'axis', type: 'int' }], kw: { axis: 'int' } },
    round: { sig: '(a, decimals…)', pos: [{ name: 'a', type: 'list | ndarray' }, { name: 'decimals', type: 'int' }], kw: { decimals: 'int' } },
    concatenate: { sig: '(arrays, axis…)', pos: [{ name: 'arrays', type: 'list' }, { name: 'axis', type: 'int' }], kw: { axis: 'int' } },
    abs: { sig: '(a…)', pos: [{ name: 'a', type: 'list | ndarray' }], kw: {} },
    sqrt: { sig: '(a…)', pos: [{ name: 'a', type: 'list | ndarray' }], kw: {} },
    isnan: { sig: '(a…)', pos: [{ name: 'a', type: 'list | ndarray' }], kw: {} },
    nansum: { sig: '(a, axis…)', pos: [{ name: 'a', type: 'list | ndarray' }, { name: 'axis', type: 'int | None' }], kw: { axis: 'int | None' } },
    nanmean: { sig: '(a, axis…)', pos: [{ name: 'a', type: 'list | ndarray' }, { name: 'axis', type: 'int | None' }], kw: { axis: 'int | None' } },
    percentile: { sig: '(a, q…)', pos: [{ name: 'a', type: 'list | ndarray' }, { name: 'q', type: 'number' }], kw: { axis: 'int | None' } }
  };

  // pandas 模块函数的参数提示
  var PD_CALL_SPECS = {
    read_csv: { sig: '(filepath, sep, usecols…)', pos: [{ name: 'filepath', type: 'str' }, { name: 'sep', type: 'str' }], kw: { sep: 'str', encoding: 'str', usecols: 'list', nrows: 'int', index_col: 'int | str' } },
    read_json: { sig: '(filepath…)', pos: [{ name: 'filepath', type: 'str' }], kw: { encoding: 'str' } },
    DataFrame: { sig: '(data, columns, index…)', pos: [{ name: 'data', type: 'dict | list' }, { name: 'columns', type: 'list' }, { name: 'index', type: 'list' }], kw: { columns: 'list', index: 'list' } },
    Series: { sig: '(data, index, name…)', pos: [{ name: 'data', type: 'list' }, { name: 'index', type: 'list' }], kw: { index: 'list', name: 'str', dtype: 'str' } },
    concat: { sig: '(objs, axis, ignore_index…)', pos: [{ name: 'objs', type: 'list[DataFrame]' }, { name: 'axis', type: 'int' }], kw: { axis: 'int', ignore_index: 'bool' } },
    merge: { sig: '(left, right, on, how…)', pos: [{ name: 'left', type: 'DataFrame' }, { name: 'right', type: 'DataFrame' }], kw: { on: 'str | list', how: 'str', left_on: 'str', right_on: 'str' } },
    pivot_table: { sig: '(data, values, index, columns, aggfunc…)', pos: [{ name: 'data', type: 'DataFrame' }], kw: { values: 'str', index: 'str', columns: 'str', aggfunc: 'str' } },
    crosstab: { sig: '(index, columns…)', pos: [{ name: 'index', type: 'Series | list' }, { name: 'columns', type: 'Series | list' }], kw: {} },
    to_datetime: { sig: '(arg, format…)', pos: [{ name: 'arg', type: 'str | list' }], kw: { format: 'str' } },
    to_numeric: { sig: '(arg, errors…)', pos: [{ name: 'arg', type: 'list | Series' }], kw: { errors: 'str' } },
    cut: { sig: '(x, bins, labels…)', pos: [{ name: 'x', type: 'list | Series' }, { name: 'bins', type: 'int | list' }], kw: { labels: 'list', right: 'bool' } },
    get_dummies: { sig: '(data, columns…)', pos: [{ name: 'data', type: 'DataFrame | Series' }], kw: { columns: 'list', prefix: 'str | list', dtype: 'int' } },
    date_range: { sig: '(start, end, periods…)', pos: [{ name: 'start', type: 'str' }, { name: 'end', type: 'str' }], kw: { periods: 'int', freq: 'str' } },
    melt: { sig: '(frame, id_vars, value_vars…)', pos: [{ name: 'frame', type: 'DataFrame' }], kw: { id_vars: 'str | list', value_vars: 'str | list' } }
  };

  // DataFrame / Series / 字符串方法的参数提示
  var OBJ_CALL_SPECS = {
    groupby: { sig: '(by, as_index…)', pos: [{ name: 'by', type: 'str | list' }], kw: { by: 'str | list', as_index: 'bool', sort: 'bool' } },
    sort_values: { sig: '(by, ascending…)', pos: [{ name: 'by', type: 'str | list' }], kw: { by: 'str | list', ascending: 'bool | list', inplace: 'bool' } },
    rename: { sig: '(columns, index, inplace…)', pos: [{ name: 'columns', type: 'dict' }], kw: { columns: 'dict', index: 'dict', inplace: 'bool' } },
    drop: { sig: '(columns, index, inplace…)', pos: [{ name: 'columns', type: 'str | list' }], kw: { columns: 'str | list', index: 'str | list', inplace: 'bool' } },
    fillna: { sig: '(value, method…)', pos: [{ name: 'value', type: 'scalar | dict' }], kw: { value: 'scalar | dict', method: 'str', inplace: 'bool' } },
    dropna: { sig: '(axis, subset…)', pos: [{ name: 'axis', type: 'int | str' }], kw: { axis: 'int | str', subset: 'str | list', inplace: 'bool' } },
    drop_duplicates: { sig: '(subset, keep…)', pos: [{ name: 'subset', type: 'str | list' }], kw: { subset: 'str | list', keep: 'str' } },
    agg: { sig: '(func…)', pos: [{ name: 'func', type: 'str | list | dict' }], kw: {} },
    apply: { sig: '(func, axis…)', pos: [{ name: 'func', type: 'function | str' }], kw: { axis: 'int | str' } },
    reset_index: { sig: '(drop…)', pos: [{ name: 'drop', type: 'bool' }], kw: { drop: 'bool' } },
    set_index: { sig: '(keys, drop…)', pos: [{ name: 'keys', type: 'str | list' }], kw: { drop: 'bool', inplace: 'bool' } },
    query: { sig: '(expr…)', pos: [{ name: 'expr', type: 'str' }], kw: { inplace: 'bool' } },
    head: { sig: '(n…)', pos: [{ name: 'n', type: 'int' }], kw: {} },
    tail: { sig: '(n…)', pos: [{ name: 'n', type: 'int' }], kw: {} },
    astype: { sig: '(dtype…)', pos: [{ name: 'dtype', type: 'str | dict' }], kw: {} },
    isin: { sig: '(values…)', pos: [{ name: 'values', type: 'list' }], kw: {} },
    between: { sig: '(left, right…)', pos: [{ name: 'left', type: 'number' }, { name: 'right', type: 'number' }], kw: { inclusive: 'str' } },
    replace: { sig: '(to_replace, value…)', pos: [{ name: 'to_replace', type: 'str | scalar' }, { name: 'value', type: 'str | scalar' }], kw: {} },
    value_counts: { sig: '(normalize, ascending…)', pos: [{ name: 'normalize', type: 'bool' }], kw: { normalize: 'bool', ascending: 'bool' } },
    nlargest: { sig: '(n, columns…)', pos: [{ name: 'n', type: 'int' }, { name: 'columns', type: 'str' }], kw: {} },
    nsmallest: { sig: '(n, columns…)', pos: [{ name: 'n', type: 'int' }, { name: 'columns', type: 'str' }], kw: {} },
    round: { sig: '(decimals…)', pos: [{ name: 'decimals', type: 'int' }], kw: {} },
    map: { sig: '(arg…)', pos: [{ name: 'arg', type: 'dict | function' }], kw: {} },
    merge: { sig: '(right, on, how…)', pos: [{ name: 'right', type: 'DataFrame' }], kw: { on: 'str | list', how: 'str' } },
    pivot_table: { sig: '(values, index, columns, aggfunc…)', pos: [{ name: 'values', type: 'str' }], kw: { values: 'str', index: 'str', columns: 'str', aggfunc: 'str' } },
    count: { sig: '(axis…)', pos: [{ name: 'axis', type: 'int | str' }], kw: { axis: 'int | str', numeric_only: 'bool' } },
    sum: { sig: '(axis…)', pos: [{ name: 'axis', type: 'int | str' }], kw: { axis: 'int | str', numeric_only: 'bool' } },
    mean: { sig: '(axis…)', pos: [{ name: 'axis', type: 'int | str' }], kw: { axis: 'int | str', numeric_only: 'bool' } },
    min: { sig: '(axis…)', pos: [{ name: 'axis', type: 'int | str' }], kw: { axis: 'int | str', numeric_only: 'bool' } },
    max: { sig: '(axis…)', pos: [{ name: 'axis', type: 'int | str' }], kw: { axis: 'int | str', numeric_only: 'bool' } },
    std: { sig: '(axis…)', pos: [{ name: 'axis', type: 'int | str' }], kw: { axis: 'int | str', numeric_only: 'bool' } },
    corr: { sig: '(method…)', pos: [{ name: 'method', type: 'str' }], kw: {} },
    strip: { sig: '(to_strip…)', pos: [{ name: 'to_strip', type: 'str' }], kw: {} },
    contains: { sig: '(pat…)', pos: [{ name: 'pat', type: 'str' }], kw: { case: 'bool', regex: 'bool', na: 'bool' } },
    slice: { sig: '(start, stop…)', pos: [{ name: 'start', type: 'int' }, { name: 'stop', type: 'int' }], kw: {} },
    to_csv: { sig: '(path, index…)', pos: [{ name: 'path', type: 'str' }], kw: { index: 'bool', encoding: 'str' } }
  };

  // pyecharts 图表方法参数提示
  var PYE_CHART_SPECS = {
    add_xaxis: { sig: '(xaxis_data…)', pos: [{ name: 'xaxis_data', type: 'list' }], kw: {} },
    add_yaxis: {
      sig: '(series_name, y_axis…)',
      pos: [{ name: 'series_name', type: 'str' }, { name: 'y_axis', type: 'list' }],
      kw: { color: 'str', stack: 'str', is_selected: 'bool', label_opts: 'opts.LabelOpts', itemstyle_opts: 'opts.ItemStyleOpts' }
    },
    add: {
      sig: '(series_name, data_pair…)',
      pos: [{ name: 'series_name', type: 'str' }, { name: 'data_pair', type: 'list[tuple]' }],
      kw: { color: 'str', radius: 'list[str]', rosetype: 'str', center: 'list[str]', is_clockwise: 'bool', label_opts: 'opts.LabelOpts' }
    },
    set_global_opts: {
      sig: '(title_opts, xaxis_opts, yaxis_opts, legend_opts, tooltip_opts, datazoom_opts…)',
      pos: [],
      kw: { title_opts: 'opts.TitleOpts', xaxis_opts: 'opts.AxisOpts', yaxis_opts: 'opts.AxisOpts',
        legend_opts: 'opts.LegendOpts', tooltip_opts: 'opts.TooltipOpts',
        datazoom_opts: 'list[opts.DataZoomOpts]', visualmap_opts: 'opts.VisualMapOpts',
        toolbox_opts: 'opts.ToolboxOpts', grid_opts: 'opts.GridOpts' }
    },
    set_series_opts: {
      sig: '(label_opts, itemstyle_opts…)',
      pos: [],
      kw: { label_opts: 'opts.LabelOpts', itemstyle_opts: 'opts.ItemStyleOpts',
        markpoint_opts: 'opts.MarkPointOpts', markline_opts: 'opts.MarkLineOpts' }
    },
    set_colors: { sig: '(colors…)', pos: [{ name: 'colors', type: 'list[str]' }], kw: {} },
    render: { sig: '(path…)', pos: [{ name: 'path', type: 'str' }], kw: {} }
  };
  // pyecharts 配置项构造（opts.TitleOpts / opts.AxisOpts …）
  var PYE_OPT_SPECS = {
    TitleOpts: { sig: '(title, subtitle…)', pos: [{ name: 'title', type: 'str' }, { name: 'subtitle', type: 'str' }], kw: { title: 'str', subtitle: 'str', pos_left: 'str', pos_top: 'str', pos_right: 'str', pos_bottom: 'str', title_textstyle_opts: 'opts.TextStyleOpts' } },
    AxisOpts: { sig: '(name…)', pos: [{ name: 'name', type: 'str' }], kw: { name: 'str', type_: 'str', is_show: 'bool', is_inverse: 'bool', min_: 'number', max_: 'number', axislabel_opts: 'opts.LabelOpts', splitline_opts: 'opts.SplitLineOpts', axisline_opts: 'opts.AxisLineOpts', name_location: 'str' } },
    LegendOpts: { sig: '(is_show, pos_left…)', pos: [], kw: { is_show: 'bool', pos_left: 'str', pos_top: 'str', pos_right: 'str', pos_bottom: 'str', orient: 'str' } },
    TooltipOpts: { sig: '(trigger…)', pos: [], kw: { trigger: 'str', formatter: 'str', axis_pointer_type: 'str' } },
    DataZoomOpts: { sig: '(type_…)', pos: [], kw: { type_: 'str', range_start: 'int', range_end: 'int', xaxis_index: 'list[int]', yaxis_index: 'list[int]' } },
    ItemStyleOpts: { sig: '(color…)', pos: [], kw: { color: 'str', opacity: 'float', border_color: 'str', border_width: 'number' } },
    LabelOpts: { sig: '(is_show, position…)', pos: [], kw: { is_show: 'bool', position: 'str', formatter: 'str', color: 'str', font_size: 'int' } },
    TextStyleOpts: { sig: '(color, font_size…)', pos: [], kw: { color: 'str', font_size: 'int', font_weight: 'str', font_family: 'str' } },
    SplitLineOpts: { sig: '(is_show…)', pos: [], kw: { is_show: 'bool', linestyle_opts: 'opts.LineStyleOpts' } },
    AxisLineOpts: { sig: '(is_show…)', pos: [], kw: { is_show: 'bool', linestyle_opts: 'opts.LineStyleOpts' } },
    VisualMapOpts: { sig: '(min_, max_…)', pos: [], kw: { min_: 'number', max_: 'number', is_calculable: 'bool', orient: 'str', pos_left: 'str', pos_bottom: 'str' } },
    ToolboxOpts: { sig: '(is_show, feature…)', pos: [], kw: { is_show: 'bool', feature: 'dict' } },
    GridOpts: { sig: '(pos_left, pos_right…)', pos: [], kw: { pos_left: 'str', pos_right: 'str', pos_top: 'str', pos_bottom: 'str' } },
    InitOpts: { sig: '(width, height…)', pos: [], kw: { width: 'str', height: 'str', chart_id: 'str', theme: 'str', bg_color: 'str' } },
    MarkPointOpts: { sig: '(data…)', pos: [], kw: { data: 'list[dict]' } },
    MarkLineOpts: { sig: '(data…)', pos: [], kw: { data: 'list[dict]' } }
  };
  var PYE_CTOR_SPECS = {};
  ['Bar', 'Line', 'Pie', 'Scatter', 'EffectScatter', 'Radar', 'Funnel', 'Gauge', 'Boxplot',
    'HeatMap', 'Sunburst', 'Sankey', 'Graph', 'Parallel', 'Tree', 'Calendar'].forEach(function(c) {
    PYE_CTOR_SPECS[c] = { sig: '(init_opts…)', pos: [{ name: 'init_opts', type: 'opts.InitOpts' }], kw: { init_opts: 'opts.InitOpts' } };
  });

  function splitTopLevelArgs(text) {
    var parts = [];
    var cur = '';
    var depth = 0;
    var quote = '';
    for (var i = 0; i < text.length; i++) {
      var c = text.charAt(i);
      if (quote) {
        cur += c;
        if (c === quote && text.charAt(i - 1) !== '\\') quote = '';
        continue;
      }
      if (c === '"' || c === "'") { quote = c; cur += c; continue; }
      if (c === '[' || c === '(' || c === '{') { depth++; cur += c; continue; }
      if (c === ']' || c === ')' || c === '}') { if (depth > 0) depth--; cur += c; continue; }
      if (c === ',' && depth === 0) { parts.push(cur); cur = ''; continue; }
      cur += c;
    }
    parts.push(cur);
    return parts;
  }

  // 光标在 plt.plot(...) / ax.bar(...) / df.groupby(...) / np.mean(...) / pd.read_csv(...) 参数里时，返回调用与参数信息
  function pltCallContext(value, pos) {
    var before = String(value || '').slice(0, pos);
    var depth = 0;
    var openIdx = -1;
    for (var i = before.length - 1; i >= 0; i--) {
      var c = before.charAt(i);
      if (c === ')') depth++;
      else if (c === '(') {
        if (depth === 0) { openIdx = i; break; }
        depth--;
      }
    }
    if (openIdx < 0) return null;
    var head = before.slice(0, openIdx);
    var m = head.match(/([A-Za-z_]\w*(?:\s*\[[^\]]*\])*(?:\s*\.\s*[A-Za-z_]\w*)+)\s*$/);
    var expr, fn, obj = '';
    var spec;
    if (m) {
      expr = m[1].replace(/\s+/g, '');
      fn = expr.split('.').pop();
      obj = expr.split('.')[0];
      if (obj === 'np') spec = NP_CALL_SPECS[fn];
      else if (obj === 'pd') spec = PD_CALL_SPECS[fn];
      else if (obj === 'opts') spec = PYE_OPT_SPECS[fn];
      else if (PLT_CALL_SPECS[fn]) spec = PLT_CALL_SPECS[fn];
      else if (PYE_CHART_SPECS[fn]) spec = PYE_CHART_SPECS[fn];
      else spec = OBJ_CALL_SPECS[fn] || PYE_OPT_SPECS[fn];
    } else {
      // 无点号的构造调用：Bar( / TitleOpts(
      var cm = head.match(/([A-Za-z_]\w*)\s*$/);
      if (!cm) return null;
      fn = cm[1];
      expr = fn;
      spec = PYE_CTOR_SPECS[fn] || PYE_OPT_SPECS[fn];
    }
    if (!spec) return null;
    var inner = before.slice(openIdx + 1);
    var parts = splitTopLevelArgs(inner);
    var cur = parts.length ? parts[parts.length - 1] : '';
    var argIndex = parts.length - 1;
    var argName = '';
    var required = '';
    var km = cur.match(/^\s*([A-Za-z_]\w*)\s*=/);
    if (km) {
      argName = km[1];
      required = spec.kw[argName] || '';
    } else {
      // 正在敲关键字参数名（如 ma → marker）时，不当成位置参数提示
      var typedName = cur.trim();
      var kwTyping = false;
      if (typedName && /^[A-Za-z_]\w*$/.test(typedName)) {
        var kwKeys = Object.keys(spec.kw || {});
        for (var ki = 0; ki < kwKeys.length; ki++) {
          if (startsWithCI(kwKeys[ki], typedName)) { kwTyping = true; break; }
        }
      }
      if (!kwTyping) {
        var p = spec.pos[argIndex];
        if (!p && fn === 'plot' && argIndex >= 1) p = { name: 'y', type: 'list' };
        if (!p && fn === 'stackplot' && argIndex >= 1) p = { name: 'y', type: 'list' };
        if (p) { argName = p.name; required = p.type; }
      }
    }
    return {
      expr: expr, fn: fn, sig: spec.sig, spec: spec, argName: argName, required: required,
      argIndex: argIndex
    };
  }

  // 文件读写类参数 / 函数：只有这些位置的字符串才弹数据表路径补全
  var FILE_ARG_NAMES = /^(filepath|path|file|path_or_buf|io|src|dst)$/;
  // 这些参数要的是列名（by= / columns= / subset= / on= …），候选直接用 '列名'
  var COLUMN_ARG_NAMES = /^(by|columns|subset|on|left_on|right_on|values|index|value_vars|id_vars|keys|col|column)$/;
  var DTYPE_TYPE_NAMES = ['str', 'int', 'float', 'bool', 'object', 'category'];
  var FILE_FN_NAMES = ['read_csv', 'read_json', 'read_excel', 'read_table', 'read_pickle',
    'read_html', 'read_fwf', 'read_parquet', 'to_csv', 'to_json', 'to_excel', 'to_pickle',
    'savefig', 'loadtxt', 'savetxt', 'genfromtxt', 'open'];

  function callWantsFilePath(value, pos) {
    var qcall = pltCallContext(value, pos);
    if (qcall) {
      if (FILE_ARG_NAMES.test(qcall.argName || '')) return true;
      return FILE_FN_NAMES.indexOf(qcall.fn) >= 0;
    }
    // 不在参数表里的函数（如 plt.savefig / open）：取未闭合 ( 前的函数名
    var before = String(value || '').slice(0, pos);
    var depth = 0;
    var openIdx = -1;
    for (var i = before.length - 1; i >= 0; i--) {
      var c = before.charAt(i);
      if (c === ')') depth++;
      else if (c === '(') {
        if (depth === 0) { openIdx = i; break; }
        depth--;
      }
    }
    if (openIdx < 0) return false;
    var hm = before.slice(0, openIdx).match(/([A-Za-z_]\w*)\s*$/);
    return !!(hm && FILE_FN_NAMES.indexOf(hm[1]) >= 0);
  }

  function startsWithCI(text, prefix) {
    return String(text).toLowerCase().indexOf(String(prefix).toLowerCase()) === 0;
  }
  function startsWithCS(text, prefix) {
    return String(text).indexOf(String(prefix)) === 0;
  }

  // import 补全：模块路径 → 子模块；模块路径 → from ... import 可导入的符号
  var IMPORT_SUBMODULES = {
    '': ['pandas', 'numpy', 'matplotlib', 'pyecharts', 'seaborn', 'sklearn',
      'os', 'sys', 'math', 'json', 're', 'time', 'random', 'datetime',
      'collections', 'itertools', 'functools', 'statistics', 'pprint', 'base64'],
    pandas: ['plotting', 'io', 'errors', 'api', 'core', 'util', 'testing'],
    numpy: ['random', 'linalg', 'fft', 'testing', 'ma', 'polynomial', 'typing'],
    matplotlib: ['pyplot', 'ticker', 'patches', 'colors', 'cm', 'dates', 'font_manager',
      'gridspec', 'lines', 'axes', 'figure', 'legend', 'scale', 'style', 'transforms', 'widgets'],
    pyecharts: ['charts', 'options', 'commons', 'render', 'globals', 'components', 'types', 'exceptions', 'datasets', 'faker'],
    seaborn: ['plotting', 'regression', 'matrix', 'categorical', 'distributions', 'relational'],
    sklearn: ['preprocessing', 'model_selection', 'metrics', 'linear_model', 'tree',
      'cluster', 'decomposition', 'pipeline', 'ensemble', 'impute'],
    'pyecharts.commons': ['utils'],
    os: ['path']
  };
  var IMPORT_SYMBOLS = {
    pandas: ['DataFrame', 'Series', 'concat', 'merge', 'read_csv', 'read_json', 'read_excel',
      'to_datetime', 'to_numeric', 'date_range', 'pivot_table', 'crosstab', 'cut',
      'get_dummies', 'melt', 'isna', 'notna', 'unique'],
    numpy: ['array', 'arange', 'linspace', 'zeros', 'ones', 'full', 'mean', 'median', 'sum',
      'min', 'max', 'std', 'var', 'where', 'unique', 'sort', 'round', 'abs', 'sqrt', 'isnan',
      'nansum', 'nanmean', 'percentile', 'concatenate', 'clip', 'floor', 'ceil', 'random', 'linalg'],
    matplotlib: ['pyplot', 'ticker', 'patches', 'colors', 'cm'],
    'matplotlib.pyplot': ['plot', 'bar', 'barh', 'scatter', 'pie', 'hist', 'boxplot', 'imshow',
      'stackplot', 'figure', 'subplots', 'subplot', 'title', 'xlabel', 'ylabel', 'legend',
      'tight_layout', 'show', 'axis', 'grid', 'xlim', 'ylim', 'xticks', 'yticks', 'tick_params',
      'minorticks_on', 'minorticks_off', 'ticklabel_format', 'text', 'annotate', 'savefig'],
    pyecharts: ['charts', 'options', 'commons', 'render', 'globals'],
    'pyecharts.charts': ['Bar', 'Line', 'Pie', 'Scatter', 'EffectScatter', 'Radar', 'Funnel',
      'Gauge', 'Boxplot', 'HeatMap', 'Sunburst', 'Sankey', 'Graph', 'Parallel', 'Tree',
      'Calendar', 'Liquid', 'WordCloud', 'PictorialBar'],
    'pyecharts.options': ['TitleOpts', 'AxisOpts', 'LegendOpts', 'TooltipOpts', 'VisualMapOpts',
      'DataZoomOpts', 'ItemStyleOpts', 'LabelOpts', 'TextStyleOpts', 'SplitLineOpts',
      'AxisLineOpts', 'MarkPointOpts', 'MarkLineOpts', 'MarkAreaOpts', 'ToolboxOpts',
      'GridOpts', 'InitOpts', 'LineStyleOpts', 'AreaStyleOpts', 'GraphicGroup', 'GraphicOpts'],
    'pyecharts.commons': ['utils', 'JupyterMixin'],
    'pyecharts.commons.utils': ['JsCode'],
    seaborn: ['barplot', 'lineplot', 'scatterplot', 'histplot', 'countplot', 'heatmap', 'boxplot',
      'set_theme', 'set_style', 'set_context', 'set_palette', 'despine', 'color_palette'],
    sklearn: ['preprocessing', 'model_selection', 'metrics', 'linear_model'],
    'sklearn.preprocessing': ['StandardScaler', 'MinMaxScaler', 'MaxAbsScaler', 'Normalizer',
      'LabelEncoder', 'OneHotEncoder', 'PolynomialFeatures'],
    'sklearn.model_selection': ['train_test_split', 'cross_val_score', 'KFold', 'GridSearchCV'],
    'sklearn.metrics': ['accuracy_score', 'mean_squared_error', 'r2_score', 'confusion_matrix',
      'classification_report'],
    'sklearn.linear_model': ['LinearRegression', 'LogisticRegression', 'Ridge', 'Lasso'],
    os: ['path', 'listdir', 'getcwd', 'makedirs', 'environ'],
    'os.path': ['join', 'exists', 'basename', 'dirname', 'splitext', 'abspath'],
    sys: ['path', 'version', 'argv'],
    math: ['sqrt', 'ceil', 'floor', 'pi', 'log', 'exp', 'pow', 'fabs'],
    json: ['loads', 'dumps', 'load', 'dump'],
    re: ['match', 'search', 'findall', 'sub', 'split', 'compile'],
    time: ['time', 'sleep', 'strftime', 'localtime'],
    random: ['random', 'randint', 'choice', 'shuffle', 'sample', 'seed', 'uniform'],
    datetime: ['datetime', 'date', 'time', 'timedelta', 'timezone'],
    collections: ['Counter', 'defaultdict', 'OrderedDict', 'deque', 'namedtuple'],
    itertools: ['chain', 'combinations', 'permutations', 'product', 'groupby', 'islice'],
    functools: ['reduce', 'lru_cache', 'partial'],
    statistics: ['mean', 'median', 'mode', 'stdev', 'variance'],
    pprint: ['pprint'],
    base64: ['b64encode', 'b64decode']
  };

  // 光标在 import / from ... import 语句里时，返回模块路径或符号补全上下文
  function importContext(line, pos) {
    var m;
    // from pkg.sub import sym1, sym|prefix
    if ((m = line.match(/^\s*from\s+([\w.]+)\s+import\s+(.*)$/))) {
      var tail = m[2];
      if (/[^\w\s,]/.test(tail)) return null;
      var tm = tail.match(/(?:^|,)\s*([A-Za-z_]\w*)?$/);
      if (!tm) return null;
      var sp = tm[1] || '';
      return { kind: 'import-sym', module: m[1], prefix: sp, start: pos - sp.length, end: pos };
    }
    // from pkg.sub|prefix
    if ((m = line.match(/^\s*from\s+([\w.]*)$/))) {
      return importModContext(m[1], pos, true);
    }
    // import pkg.sub|prefix
    if ((m = line.match(/^\s*import\s+([\w.]*)$/))) {
      return importModContext(m[1], pos, false);
    }
    return null;
  }
  function importModContext(full, pos, isFrom) {
    var dot = full.lastIndexOf('.');
    var parent = dot >= 0 ? full.slice(0, dot) : '';
    var prefix = dot >= 0 ? full.slice(dot + 1) : full;
    return { kind: 'import-mod', parent: parent, prefix: prefix, isFrom: !!isFrom, start: pos - prefix.length, end: pos };
  }

  // 模块候选排序：read_* → 常用构造/转换 → 其余
  function apiRank(name) {
    if (name === 'read_csv') return 0;
    if (/^read_/.test(name)) return 1;
    if (['DataFrame', 'Series', 'concat', 'merge', 'to_datetime', 'to_numeric',
      'date_range', 'cut', 'get_dummies', 'pivot_table', 'melt'].indexOf(name) >= 0) return 2;
    return 3;
  }

  function findVar(name) {
    var list = (DT.completions && DT.completions.vars) || [];
    for (var i = 0; i < list.length; i++) if (list[i].name === name) return list[i];
    return null;
  }

  // 光标前是否真的 import 了该模块别名（未导入时不给 pd. / plt. / opts. 等补全）
  function moduleImportedAt(name, pos) {
    var code = $('dt-code') ? $('dt-code').value : '';
    if (typeof pos === 'number') code = code.slice(0, pos);
    var arr = scanEditorVarInfos(code);
    for (var i = 0; i < arr.length; i++) {
      if (arr[i].name === name) return arr[i].type === 'module';
    }
    return false;
  }

  function varTypeAt(name, pos) {
    var runtime = findVar(name);
    var code = $('dt-code') ? $('dt-code').value : '';
    if (typeof pos === 'number') code = code.slice(0, pos);
    var scanned = '';
    var arr = scanEditorVarInfos(code);
    for (var i = 0; i < arr.length; i++) {
      if (arr[i].name === name && arr[i].type) { scanned = arr[i].type; break; }
    }
    if (runtime && runtime.type && runtime.type !== 'var') return runtime.type;
    return scanned;
  }

  // 从光标前反向截取成员访问的接收者表达式（支持 g['列']、a.b().c 这类链式）
  function scanReceiverBack(line, end) {
    var i = end - 1;
    var depth = 0;
    var quote = '';
    while (i >= 0) {
      var c = line.charAt(i);
      if (quote) {
        if (c === quote && line.charAt(i - 1) !== '\\') quote = '';
        i--;
        continue;
      }
      if (c === '"' || c === "'") { quote = c; i--; continue; }
      if (c === ')' || c === ']') { depth++; i--; continue; }
      if (c === '(' || c === '[') {
        if (depth === 0) break;
        depth--; i--; continue;
      }
      if (depth > 0) { i--; continue; }
      if (/[A-Za-z0-9_\u4e00-\u9fa5.]/.test(c)) { i--; continue; }
      break;
    }
    return line.slice(i + 1, end).trim();
  }

  // 读取从 start 开始的 (...) 或 [...] 分组，返回内部文本与结束位置
  function readParenGroup(s, start) {
    var open = s.charAt(start);
    var close = open === '(' ? ')' : ']';
    var depth = 0;
    var quote = '';
    for (var i = start; i < s.length; i++) {
      var c = s.charAt(i);
      if (quote) {
        if (c === quote && s.charAt(i - 1) !== '\\') quote = '';
        continue;
      }
      if (c === '"' || c === "'") { quote = c; continue; }
      if (c === open) depth++;
      else if (c === close) {
        depth--;
        if (depth === 0) return { inner: s.slice(start + 1, i), next: i + 1 };
      }
    }
    return null;
  }

  function typeAfterAttr(type, prop) {
    var t = String(type || '');
    if (prop === 'str') return 'str';
    if (prop === 'dt') return 'datetime';
    if (prop === 'T') return t;
    if (prop === 'shape') return 'tuple';
    if (prop === 'columns' || prop === 'index') return 'index';
    if (prop === 'iloc' || prop === 'loc' || prop === 'at' || prop === 'iat') return 'indexer|' + t;
    return t;
  }

  function typeAfterCall(type, prop, args) {
    var t = String(type || '');
    if (prop === 'tolist') return 'list';
    if (prop === 'to_numpy' || prop === 'ravel' || prop === 'flatten') return 'ndarray';
    if (prop === 'astype') return (t === 'DataFrame' || t === 'Series' || t === 'str') ? t : 'Series';
    if (prop === 'str') return 'str';
    if (prop === 'groupby' || prop === 'pivot_table' || prop === 'merge' || prop === 'join') return 'DataFrame';
    if (t === 'str') return 'str';
    return t || '';
  }

  // 推断成员接收者表达式类型：g['品类'].astype(str) → Series；g['品类'].str → str；...tolist() → list
  function inferReceiverType(expr, pos) {
    var s = String(expr || '').trim();
    if (!s) return '';
    var m = s.match(/^([A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*)/);
    if (!m) return '';
    var name = m[1];
    var type = varTypeAt(name, pos);
    var i = name.length;
    while (i < s.length) {
      var c = s.charAt(i);
      if (/\s/.test(c)) { i++; continue; }
      if (c === '[') {
        var grp = readParenGroup(s, i);
        if (!grp) break;
        var inner = grp.inner;
        if (type === 'DataFrame') {
          type = (/['"]/.test(inner) && inner.indexOf(',') < 0) ? 'Series' : 'DataFrame';
        } else if (type.indexOf('indexer|') === 0) {
          var base = type.slice(8);
          type = (inner.indexOf(',') >= 0 || inner.indexOf(':') >= 0) ? (base || 'DataFrame') : 'Series';
        } else if (type === 'index') {
          type = inner.indexOf(':') >= 0 ? 'index' : '';
        } else if (type !== 'list' && type !== 'tuple' && type !== 'str') {
          type = '';
        }
        i = grp.next;
        continue;
      }
      if (c === '(') {
        var grp2 = readParenGroup(s, i);
        if (!grp2) break;
        type = typeAfterCall('', name, grp2.inner);
        i = grp2.next;
        continue;
      }
      if (c === '.') {
        i++;
        while (i < s.length && /\s/.test(s.charAt(i))) i++;
        var pm = s.slice(i).match(/^([A-Za-z_]\w*)/);
        if (!pm) break;
        var prop = pm[1];
        i += prop.length;
        var j = i;
        while (j < s.length && /\s/.test(s.charAt(j))) j++;
        if (s.charAt(j) === '(') {
          var grp3 = readParenGroup(s, j);
          if (!grp3) break;
          type = typeAfterCall(type, prop, grp3.inner);
          i = grp3.next;
        } else {
          type = typeAfterAttr(type, prop);
        }
        continue;
      }
      break;
    }
    return type;
  }

  // Python 编辑器的成员补全上下文：支持 g. / g['列']. / g['列'].astype(str). 等
  function memberCompletionContext(line, pos) {
    var lpos = line.length; // 光标在行内的相对位置（line 是行首到光标）
    var wm = line.match(/([A-Za-z_]\w*)$/);
    var prefix = wm ? wm[1] : '';
    var dotIdx;
    if (wm) {
      dotIdx = lpos - prefix.length - 1;
      if (dotIdx < 0 || line.charAt(dotIdx) !== '.') return null;
    } else {
      if (!line || line.charAt(lpos - 1) !== '.') return null;
      dotIdx = lpos - 1;
    }
    var expr = scanReceiverBack(line, dotIdx);
    if (!expr || /^[0-9]+$/.test(expr)) return null;
    var bare = /^[A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*$/.test(expr) ? expr : '';
    return {
      kind: 'member', varName: bare, expr: expr, prefix: prefix,
      start: pos - prefix.length, end: pos
    };
  }

  function columnsOf(name) {
    var v = findVar(name);
    return (v && v.columns) ? v.columns : [];
  }

  // 当前预览表（左侧数据面板）的列名：运行环境还没记录变量时，用作 df[' 的兜底补全
  function previewColumns() {
    var cur = DT.previews && DT.previews[DT.previewIndex];
    if (cur && cur.head && cur.head.length) return cur.head.map(String);
    var all = [];
    (DT.previews || []).forEach(function(p) {
      (p.head || []).forEach(function(c) {
        var s = String(c);
        if (all.indexOf(s) < 0) all.push(s);
      });
    });
    return all;
  }

  function moduleList(name) {
    var mods = (DT.completions && DT.completions.modules) || {};
    var list = mods[name];
    if (list && list.length) return list;
    return name === 'pd' ? PD_STATIC : NP_STATIC;
  }

  function lineStartOf(value, pos) {
    return value.lastIndexOf('\n', pos - 1) + 1;
  }

  function openQuoteAt(line) {
    var q = null;
    for (var i = 0; i < line.length; i++) {
      var c = line[i];
      if (q) { if (c === q) q = null; }
      else if (c === '"' || c === "'") q = c;
    }
    return q;
  }

  // ---------------------------------------------------------------- HTML / JS 轻量高亮 + 补全（index.html 用）

  var HTML_TAG_LIST = ['html', 'head', 'body', 'meta', 'title', 'script', 'style', 'link',
    'div', 'span', 'p', 'pre', 'code', 'button', 'input', 'label', 'table', 'thead', 'tbody',
    'tr', 'td', 'th', 'canvas', 'svg', 'section', 'header', 'footer', 'main', 'h1', 'h2', 'h3',
    'ul', 'ol', 'li', 'form', 'select', 'option', 'textarea', 'a', 'img', 'br', 'hr'];
  var HTML_ATTR_LIST = ['class', 'id', 'style', 'src', 'href', 'type', 'charset', 'name', 'value',
    'placeholder', 'title', 'alt', 'width', 'height', 'lang', 'rel', 'onclick', 'onchange', 'readonly'];
  var HTML_JS_WORDS = ['const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while',
    'window', 'document', 'echarts', 'chart', 'option', 'rows', 'cols', 'col', 'RESULT', 'console'];
  var HTML_MEMBER_MAP = {
    echarts: ['init', 'registerMap', 'getInstanceByDom', 'dispose'],
    chart: ['setOption', 'resize', 'dispose', 'on', 'clear', 'showLoading', 'hideLoading'],
    option: ['xAxis', 'yAxis', 'series', 'title', 'tooltip', 'legend', 'dataZoom', 'grid'],
    window: ['RESULT', 'addEventListener'],
    console: ['log', 'error', 'warn']
  };
  // index.html 里写 ECharts option 时的对象键提示
  var ECHARTS_KEY_MAP = {
    option: ['title', 'tooltip', 'legend', 'xAxis', 'yAxis', 'series', 'grid', 'dataZoom'],
    title: ['text', 'subtext', 'left', 'top'],
    tooltip: ['trigger', 'formatter'],
    legend: ['data', 'orient', 'left', 'top'],
    xAxis: ['type', 'data', 'name', 'axisLabel', 'axisTick', 'axisLine', 'splitLine', 'min', 'max', 'boundaryGap'],
    yAxis: ['type', 'data', 'name', 'axisLabel', 'axisTick', 'axisLine', 'splitLine', 'min', 'max', 'boundaryGap'],
    series: ['type', 'name', 'data', 'smooth', 'yAxisIndex', 'stack', 'radius', 'itemStyle', 'label', 'barWidth'],
    grid: ['left', 'right', 'top', 'bottom', 'containLabel'],
    dataZoom: ['type', 'xAxisIndex', 'start', 'end'],
    axisLabel: ['rotate', 'interval', 'color', 'formatter'],
    axisTick: ['show', 'length', 'interval', 'inside', 'alignWithLabel'],
    axisLine: ['show', 'lineStyle'],
    splitLine: ['show', 'lineStyle'],
    itemStyle: ['color']
  };

  // 光标是否在 ECharts option 的某个对象 {} 里：返回键名与可用的键列表
  function echartsObjectContext(before, prefix) {
    var s = String(before || '');
    var lb = s.lastIndexOf('{');
    if (lb < 0) return null;
    var rb = s.lastIndexOf('}');
    if (rb > lb) return null;
    var head = s.slice(0, lb).replace(/\s+$/, '');
    var key = '';
    var m = head.match(/([A-Za-z_$][\w$]*)\s*:\s*\[\s*$/);
    if (m) key = m[1];
    if (!key) {
      m = head.match(/([A-Za-z_$][\w$]*)\s*:\s*$/);
      if (m) key = m[1];
    }
    if (!key) {
      m = head.match(/([A-Za-z_$][\w$]*)\s*=\s*\[?\s*$/);
      if (m) key = m[1];
    }
    if (!key || !ECHARTS_KEY_MAP[key]) return null;
    return { kind: 'echarts-key', key: key, prefix: prefix || '', start: 0, end: 0 };
  }
  var JS_KW_WORDS = {
    const: 1, let: 1, var: 1, function: 1, return: 1, if: 1, else: 1, for: 1, while: 1,
    new: 1, true: 1, false: 1, null: 1, undefined: 1, window: 1, document: 1, this: 1
  };

  // HTML 页高亮：注释 / 标签 / 属性 / <script> 内 JS；只包 span 不改文本，保证与 textarea 对齐
  function highlightHtmlText(text) {
    var s = String(text || '');
    var out = '';
    var i = 0;
    var n = s.length;
    while (i < n) {
      if (s.substr(i, 4) === '<!--') {
        var ce = s.indexOf('-->', i + 4);
        ce = ce < 0 ? n : ce + 3;
        out += '<span class="dt-tk-com">' + esc(s.slice(i, ce)) + '</span>';
        i = ce;
        continue;
      }
      var ch = s.charAt(i);
      if (ch === '<' && /[a-zA-Z\/!]/.test(s.charAt(i + 1) || '')) {
        var gt = s.indexOf('>', i + 1);
        var end = gt < 0 ? n : gt + 1;
        var tagSrc = s.slice(i, end);
        out += highlightHtmlTag(tagSrc);
        i = end;
        if (/^<script\b/i.test(tagSrc) && !/\/>\s*$/.test(tagSrc)) {
          var close = s.toLowerCase().indexOf('</script', i);
          var jsEnd = close < 0 ? n : close;
          out += highlightJsText(s.slice(i, jsEnd));
          i = jsEnd;
        }
        continue;
      }
      var lt = s.indexOf('<', i);
      var segEnd = lt < 0 ? n : lt;
      if (segEnd === i) segEnd = i + 1; // 孤立的 '<' 当普通文本，避免原地打转
      out += esc(s.slice(i, segEnd));
      i = segEnd;
    }
    return out;
  }

  function highlightHtmlTag(src) {
    var out = '';
    var rest = src;
    var m = rest.match(/^(<\/?|<!DOCTYPE\b)/i);
    if (m) { out += esc(m[0]); rest = rest.slice(m[0].length); }
    var tn = rest.match(/^([A-Za-z][\w-]*)/);
    if (tn) {
      out += '<span class="dt-tk-kw">' + esc(tn[1]) + '</span>';
      rest = rest.slice(tn[1].length);
    }
    var re = /([A-Za-z_:@][\w:.-]*)(\s*=\s*)("[^"]*"|'[^']*'|[^\s>]+)?/g;
    var last = 0;
    var mm;
    while ((mm = re.exec(rest))) {
      if (mm.index > last) out += esc(rest.slice(last, mm.index));
      out += '<span class="dt-tk-bi">' + esc(mm[1]) + '</span>';
      if (mm[2]) out += esc(mm[2]);
      if (mm[3]) out += '<span class="dt-tk-str">' + esc(mm[3]) + '</span>';
      last = mm.index + mm[0].length;
    }
    if (last < rest.length) out += esc(rest.slice(last));
    return out;
  }

  function highlightJsText(src) {
    var out = '';
    var i = 0;
    var n = src.length;
    while (i < n) {
      var ch = src.charAt(i);
      if (ch === '/' && src.charAt(i + 1) === '/') {
        var le = src.indexOf('\n', i);
        if (le < 0) le = n;
        out += '<span class="dt-tk-com">' + esc(src.slice(i, le)) + '</span>';
        i = le;
        continue;
      }
      if (ch === '/' && src.charAt(i + 1) === '*') {
        var be = src.indexOf('*/', i + 2);
        be = be < 0 ? n : be + 2;
        out += '<span class="dt-tk-com">' + esc(src.slice(i, be)) + '</span>';
        i = be;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') {
        var j = i + 1;
        while (j < n) {
          if (src.charAt(j) === '\\') { j += 2; continue; }
          if (src.charAt(j) === ch) { j++; break; }
          j++;
        }
        out += '<span class="dt-tk-str">' + esc(src.slice(i, j)) + '</span>';
        i = j;
        continue;
      }
      if (/[0-9]/.test(ch) && !/[\w$]/.test(src.charAt(i - 1) || '')) {
        var nm = src.slice(i).match(/^\d+(\.\d+)?/);
        if (nm) {
          out += '<span class="dt-tk-num">' + esc(nm[0]) + '</span>';
          i += nm[0].length;
          continue;
        }
      }
      if (/[A-Za-z_$]/.test(ch)) {
        var idm = src.slice(i).match(/^[A-Za-z_$][\w$]*/);
        if (idm) {
          out += JS_KW_WORDS[idm[0]]
            ? '<span class="dt-tk-kw">' + esc(idm[0]) + '</span>'
            : esc(idm[0]);
          i += idm[0].length;
          continue;
        }
      }
      out += esc(ch);
      i++;
    }
    return out;
  }

  // index.html 的补全上下文：标签名 / 属性名 / <script> 内的 JS 成员与关键字
  function htmlCompletionContext() {
    var ta = $('dt-code');
    if (ta.readOnly) return null; // pyecharts 对照页只读，不弹补全
    var pos = ta.selectionStart;
    if (pos !== ta.selectionEnd) return null;
    var value = ta.value;
    var before = value.slice(0, pos);
    var lsi = lineStartOf(value, pos);
    var line = value.slice(lsi, pos);

    var lower = before.toLowerCase();
    var openIdx = lower.lastIndexOf('<script');
    var closeIdx = lower.lastIndexOf('</script');
    var inScript = openIdx >= 0 && openIdx > closeIdx && lower.indexOf('>', openIdx) >= 0;
    if (inScript) {
      var mem = line.match(/([A-Za-z_$][\w$]*)\.([A-Za-z_$][\w$]*)?$/);
      if (mem) {
        var mprefix = mem[2] || '';
        return { kind: 'html-member', varName: mem[1], prefix: mprefix, start: pos - mprefix.length, end: pos };
      }
      var w = line.match(/([A-Za-z_$][\w$]*)$/);
      var ectx = echartsObjectContext(before, w ? w[1] : '');
      if (ectx) {
        ectx.start = w ? pos - w[1].length : pos;
        ectx.end = pos;
        return ectx;
      }
      if (w) return { kind: 'html-js-word', prefix: w[1], start: pos - w[1].length, end: pos };
      return null;
    }

    var lt = before.lastIndexOf('<');
    var gt = before.lastIndexOf('>');
    if (lt > gt) {
      var seg = before.slice(lt + 1);
      var dq = (seg.match(/"/g) || []).length;
      var sq = (seg.match(/'/g) || []).length;
      if (dq % 2 === 1 || sq % 2 === 1) return null;
      var tm = seg.match(/^([A-Za-z][\w-]*)/);
      var tagName = tm ? tm[0] : '';
      var afterName = tm ? seg.slice(tagName.length) : seg;
      // 还在写标签名：< 或 <di
      if (!tm || !afterName.trim()) {
        var pfx = tm ? tagName : seg;
        if (!/^[A-Za-z]*$/.test(pfx)) return null;
        return { kind: 'html-tag', prefix: pfx, start: pos - pfx.length, end: pos };
      }
      // 属性名位置：<div cl
      var trail = afterName.match(/([A-Za-z_:][\w:.-]*)$/);
      if (trail && /^\s/.test(afterName)) {
        return { kind: 'html-attr', prefix: trail[1], start: pos - trail[1].length, end: pos };
      }
      return null;
    }
    return null;
  }

  function completionContext() {
    if (isHtmlTab()) return htmlCompletionContext();
    var ta = $('dt-code');
    var pos = ta.selectionStart;
    if (pos !== ta.selectionEnd) return null;
    var value = ta.value;
    var lsi = lineStartOf(value, pos);
    var line = value.slice(lsi, pos);

    var impCtx = importContext(line, pos);
    if (impCtx && /^[\w.]/.test(value.charAt(pos))) impCtx = null;
    if (impCtx) return impCtx;

    var quote = openQuoteAt(line);
    if (quote) {
      var qStartInLine = line.lastIndexOf(quote);
      var beforeQuote = line.slice(0, qStartInLine);
      var typed = line.slice(qStartInLine + 1);
      // 支持 df[' / df[[' / df.loc[:, ' / df.loc[mask, ' 等索引场景
      var bracket = beforeQuote.match(/([A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*)\s*(?:\.\s*(?:loc|iloc)\s*)?\[[^\]]*$/);
      if (bracket) {
        var bCols = columnsOf(bracket[1]);
        if (!bCols.length) bCols = previewColumns();
        if (bCols.length) {
          return {
            kind: 'column', varName: bracket[1], prefix: typed, quote: quote,
            start: lsi + qStartInLine + 1, end: pos
          };
        }
      }
      // 列名参数（g.sort_values(by=' / df.drop(columns=[' …）的引号里补全列名
      var qcall = pltCallContext(value, pos);
      if (qcall && COLUMN_ARG_NAMES.test(qcall.argName || '')) {
        return {
          kind: 'column-kw', varName: qcall.expr.split('.')[0], prefix: typed, quote: quote,
          start: lsi + qStartInLine + 1, end: pos
        };
      }
      // 只有文件读写类参数（pd.read_csv(" / df.to_csv(' / plt.savefig(' 等）才弹数据表路径；
      // 其它字符串（df['城市'] == 'A'、marker='、dict 的值…）一律不弹
      if (!callWantsFilePath(value, pos)) return null;
      return { kind: 'path', prefix: typed, quote: quote, start: lsi + qStartInLine + 1, end: pos };
    }

    var member = memberCompletionContext(line, pos);
    if (member) return member;
    var call = pltCallContext(value, pos);
    var word = line.match(/([A-Za-z_\u4e00-\u9fa5]\w*)$/);
    if (word) {
      var wctx = { kind: 'word', prefix: word[1], start: pos - word[1].length, end: pos };
      if (call) wctx.call = call;
      return wctx;
    }
    if (/[.\[]$/.test(line)) {
      if (call) return { kind: 'word', prefix: '', start: pos, end: pos, call: call };
      return { kind: 'member-empty', varName: '', prefix: '', start: pos, end: pos };
    }
    if (call) return { kind: 'word', prefix: '', start: pos, end: pos, call: call };
    return null;
  }

  function buildItems(ctx) {
    var items = [];
    if (!ctx) return items;
    var i;
    if (ctx.kind === 'import-mod') {
      var mods = ctx.parent ? (IMPORT_SUBMODULES[ctx.parent] || []) : IMPORT_SUBMODULES[''];
      mods.forEach(function(m) {
        if (startsWithCS(m, ctx.prefix) && m !== ctx.prefix) {
          items.push({ label: m, insert: m, type: 'module' });
        }
      });
      return items;
    }
    if (ctx.kind === 'import-sym') {
      (IMPORT_SYMBOLS[ctx.module] || []).forEach(function(s) {
        if (startsWithCS(s, ctx.prefix) && s !== ctx.prefix) {
          items.push({ label: s, insert: s, type: /^[A-Z]/.test(s) ? 'class' : 'fn' });
        }
      });
      return items;
    }
    if (ctx.kind === 'html-tag') {
      HTML_TAG_LIST.forEach(function(t) {
        if (startsWithCI(t, ctx.prefix)) items.push({ label: t, insert: t, type: 'tag' });
      });
      return items;
    }
    if (ctx.kind === 'html-attr') {
      HTML_ATTR_LIST.forEach(function(a) {
        if (startsWithCI(a, ctx.prefix)) items.push({ label: a, insert: a, type: 'attr' });
      });
      return items;
    }
    if (ctx.kind === 'html-member') {
      (HTML_MEMBER_MAP[ctx.varName] || []).forEach(function(m) {
        if (startsWithCI(m, ctx.prefix)) {
          var noParen = ctx.varName === 'option' || m === 'RESULT';
          items.push({ label: m, insert: m, type: 'api', paren: !noParen });
        }
      });
      return items;
    }
    if (ctx.kind === 'echarts-key') {
      (ECHARTS_KEY_MAP[ctx.key] || []).forEach(function(k) {
        if (startsWithCI(k, ctx.prefix)) items.push({ label: k, insert: k + ': ', type: 'key' });
      });
      return items;
    }
    if (ctx.kind === 'html-js-word') {
      HTML_JS_WORDS.forEach(function(w) {
        if (startsWithCI(w, ctx.prefix)) items.push({ label: w, insert: w, type: 'kw' });
      });
      return items;
    }
    if (ctx.kind === 'path') {
      // 固定题与随机实战当前题的数据文件（随机模式不在 DT.questions 里，取 DT.currentFiles）
      var files = DT.currentFiles ||
        ((DT.questions && DT.questions[DT.idx] && DT.questions[DT.idx].files) || []);
      for (i = 0; i < files.length; i++) {
        if (!ctx.prefix || files[i].toLowerCase().indexOf(ctx.prefix.toLowerCase()) >= 0) {
          items.push({ label: files[i], insert: files[i], type: 'file' });
        }
      }
      return items;
    }
    if (ctx.kind === 'column') {
      var colList = columnsOf(ctx.varName);
      if (!colList.length) colList = previewColumns();
      colList.forEach(function(c) {
        if (startsWithCI(c, ctx.prefix)) items.push({ label: c, insert: c, type: 'col' });
      });
      return items;
    }
    if (ctx.kind === 'column-kw') {
      var kwCols = columnsOf(ctx.varName);
      if (!kwCols.length) kwCols = previewColumns();
      kwCols.forEach(function(c) {
        if (startsWithCI(c, ctx.prefix)) items.push({ label: c, insert: c, type: 'col' });
      });
      return items;
    }
    if (ctx.kind === 'member') {
      var modImported = moduleImportedAt(ctx.varName, ctx.end);
      if ((ctx.varName === 'pd' || ctx.varName === 'np') && modImported) {
        var mods = moduleList(ctx.varName).filter(function(m) { return startsWithCI(m, ctx.prefix); });
        mods.sort(function(a, b) {
          var d = apiRank(a) - apiRank(b);
          return d !== 0 ? d : a.localeCompare(b);
        });
        mods.forEach(function(m) { items.push({ label: m, insert: m, type: 'api', paren: true }); });
        return items;
      }
      if (MODULE_STATIC[ctx.varName] && modImported) {
        MODULE_STATIC[ctx.varName].forEach(function(m) {
          if (startsWithCI(m, ctx.prefix)) {
            items.push({ label: m, insert: m, type: 'api', paren: !MODULE_CHILD[m] });
          }
        });
        return items;
      }
      // 内置类型名（str./int./list./dict. 等）→ 列出对应类方法
      var BUILTIN_TYPE_MAP = {
        str: 'str', int: 'number', float: 'number',
        list: 'list', tuple: 'list', dict: 'dict', set: 'list'
      };
      if (BUILTIN_TYPE_MAP[ctx.varName]) {
        methodListFor(BUILTIN_TYPE_MAP[ctx.varName]).forEach(function(m) {
          if (startsWithCI(m, ctx.prefix)) items.push({ label: m, insert: m, type: 'fn', paren: true });
        });
        return items;
      }
      // 链式/索引接收者（g['列']. / g['列'].astype(str). / g['列'].str. …）：先推断接收者类型
      if (!ctx.varName && ctx.expr) {
        var recvType = inferReceiverType(ctx.expr, ctx.end);
        if (recvType) {
          methodListFor(recvType).forEach(function(m) {
            if (startsWithCI(m, ctx.prefix)) {
              items.push({ label: m, insert: m, type: 'fn', paren: !isAttrMember(recvType, m) });
            }
          });
        }
        return items;
      }
      var v = findVar(ctx.varName) || findScannedVar(ctx.varName);
      if (v) {
        if (v.type === 'DataFrame') {
          (v.columns || []).forEach(function(c) {
            if (startsWithCI(c, ctx.prefix) && /^[A-Za-z_\u4e00-\u9fa5]\w*$/.test(c)) {
              items.push({ label: c, insert: c, type: 'col' });
            }
          });
        }
        methodListFor(v.type).forEach(function(m) {
          if (startsWithCI(m, ctx.prefix)) items.push({ label: m, insert: m, type: 'fn', paren: !isAttrMember(v.type, m) });
        });
      }
      return items;
    }
    // word / member-empty：变量、模块、关键字
    var vars = (DT.completions && DT.completions.vars) || [];
    var seenVar = {};
    var inCall = !!ctx.call;
    var editorCode = $('dt-code') ? $('dt-code').value : '';
    var scanUpTo = (typeof ctx.end === 'number') ? ctx.end : editorCode.length;
    var codeBefore = editorCode.slice(0, scanUpTo);
    var curLine = codeBefore.slice(codeBefore.lastIndexOf('\n') + 1);
    var selfM = curLine.match(/^\s*([A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*)\s*(?::[^=]+)?=(?!=)/);
    var selfVar = selfM ? selfM[1] : '';
    var importedMods = {};
    scanEditorVarInfos(codeBefore).forEach(function(v) {
      if (v.type === 'module') importedMods[v.name] = 1;
    });
    // 列名参数（by= / columns= / subset= …）：只给 '列名' 候选，不给 df['列名']
    if (inCall && ctx.call && COLUMN_ARG_NAMES.test(ctx.call.argName || '')) {
      var colSeen = {};
      var pushCol = function(c, dt) {
        var s = String(c == null ? '' : c);
        if (!s || colSeen[s]) return;
        colSeen[s] = 1;
        var lab = "'" + s + "'";
        if (startsWithCI(s, ctx.prefix) || startsWithCI(lab, ctx.prefix)) {
          items.push({ label: lab, insert: lab, type: dt || 'str' });
        }
      };
      vars.forEach(function(v) {
        if (v && v.type === 'DataFrame') {
          var dts = v.dtypes || {};
          (v.columns || []).forEach(function(c) { pushCol(c, dts[c] || 'str'); });
        }
      });
      scanEditorVarInfos(codeBefore).forEach(function(v) {
        if (v.type === 'DataFrame' && v.columns) {
          v.columns.forEach(function(c) { pushCol(c, 'str'); });
        }
      });
      if (!Object.keys(colSeen).length) {
        previewColumns().forEach(function(c) { pushCol(c, 'str'); });
      }
      return items;
    }
    for (i = 0; i < vars.length; i++) {
      var vv = vars[i];
      var vt = String(vv.type || '');
      if (selfVar && vv.name === selfVar) continue;
      if (vt === 'module' && !importedMods[vv.name]) continue;
      if (inCall && (vt === 'module' || vt === 'function')) continue;
      // 在 plt.plot(...) / df.merge(...) 等参数里：表本身（df）和它的列（df['列名'] + dtype）都作为候选
      if (inCall && vt === 'DataFrame') {
        seenVar[vv.name] = 1;
        if (startsWithCI(vv.name, ctx.prefix) && vv.name !== ctx.prefix) {
          items.push({ label: vv.name, insert: vv.name, type: 'DataFrame' });
        }
        var vdt = vv.dtypes || {};
        (vv.columns || []).forEach(function(c) {
          var ins = vv.name + "['" + c + "']";
          if (startsWithCI(ins, ctx.prefix) || startsWithCI(c, ctx.prefix)) {
            items.push({ label: ins, insert: ins, type: String(vdt[c] || 'DataFrame') });
          }
        });
        continue;
      }
      if (startsWithCI(vv.name, ctx.prefix) && vv.name !== ctx.prefix) {
        seenVar[vv.name] = 1;
        var tag = completionTypeTag(vv.type);
        if (inCall && (vt === 'ndarray' || vt === 'Series') && vv.dtype) tag = String(vv.dtype);
        items.push({ label: vv.name, insert: vv.name, type: tag, paren: vt === 'function' || vt === 'class' });
      }
    }
    // 只扫描光标之前已写完的定义（当前行只看到光标之前），避免新名字还没定义就被当成候选
    scanEditorVarInfos(codeBefore).forEach(function(v) {
      if (seenVar[v.name]) return;
      if (selfVar && v.name === selfVar) return;
      if (inCall && (v.type === 'function' || v.type === 'module')) return;
      if (inCall && v.type === 'DataFrame' && v.columns && v.columns.length) {
        seenVar[v.name] = 1;
        if (startsWithCI(v.name, ctx.prefix) && v.name !== ctx.prefix) {
          items.push({ label: v.name, insert: v.name, type: 'DataFrame' });
        }
        v.columns.forEach(function(c) {
          var ins = v.name + "['" + c + "']";
          if (startsWithCI(ins, ctx.prefix) || startsWithCI(c, ctx.prefix)) {
            items.push({ label: ins, insert: ins, type: 'DataFrame' });
          }
        });
        return;
      }
      if (startsWithCI(v.name, ctx.prefix) && v.name !== ctx.prefix) {
        seenVar[v.name] = 1;
        items.push({ label: v.name, insert: v.name, type: completionTypeTag(v.type), paren: v.type === 'function' || v.type === 'class' });
      }
    });
    // 绘图函数参数里：补全该函数的关键字参数名（marker= / color= / label= …）
    if (inCall && ctx.call && ctx.prefix) {
      var cspec = ctx.call.spec || PLT_CALL_SPECS[ctx.call.fn];
      if (cspec && cspec.kw) {
        Object.keys(cspec.kw).forEach(function(k) {
          if (startsWithCI(k, ctx.prefix) && k !== ctx.prefix) {
            items.push({ label: k, insert: k + '=', type: 'kw' });
          }
        });
      }
    }
    // astype(dtype=) 等类型参数：补全 str / int / float / bool / object
    if (inCall && ctx.call &&
        (ctx.call.fn === 'astype' || /^dtype$/.test(ctx.call.argName || ''))) {
      DTYPE_TYPE_NAMES.forEach(function(tn) {
        if (startsWithCI(tn, ctx.prefix) && tn !== ctx.prefix) {
          items.push({ label: tn, insert: tn, type: 'type' });
        }
      });
    }
    if (!inCall) {
      ['pd', 'np'].forEach(function(m) {
        if (!seenVar[m] && importedMods[m] && startsWithCI(m, ctx.prefix) && m !== ctx.prefix) {
          items.push({ label: m, insert: m, type: 'module' });
        }
      });
      KEYWORDS.forEach(function(k) {
        if (ctx.prefix && startsWithCI(k, ctx.prefix) && k !== ctx.prefix) {
          items.push({ label: k, insert: k, type: 'kw', paren: /^(len|range|print)$/.test(k) });
        }
      });
      BUILTINS.forEach(function(k) {
        if (ctx.prefix && startsWithCI(k, ctx.prefix) && k !== ctx.prefix) {
          items.push({ label: k, insert: k, type: 'type', paren: true });
        }
      });
    }
    return items;
  }

  function charWidth(ta) {
    var st = getComputedStyle(ta);
    var canvas = DT._measure || (DT._measure = document.createElement('canvas'));
    var ctx = canvas.getContext('2d');
    ctx.font = st.fontSize + ' ' + st.fontFamily;
    return ctx.measureText('M').width;
  }

  function caretPoint(ta, pos) {
    var st = getComputedStyle(ta);
    var lh = parseFloat(st.lineHeight) || 21;
    var pl = parseFloat(st.paddingLeft) || 0;
    var pt = parseFloat(st.paddingTop) || 0;
    var before = ta.value.slice(0, pos);
    var lines = before.split('\n');
    var row = lines.length - 1;
    var col = lines[lines.length - 1].length;
    var rect = ta.getBoundingClientRect();
    return {
      x: rect.left + pl + col * charWidth(ta) - ta.scrollLeft,
      y: rect.top + pt + (row + 1) * lh - ta.scrollTop
    };
  }

  function callCandidateVars(upTo) {
    // 参数补全提示里的“可用变量 + dtype”：df DataFrame · df['销量'] int64 · arr int64 · sales list（全部列出，不截断）
    var out = [];
    var seen = {};
    function push(s) {
      if (!s || seen[s]) return;
      seen[s] = 1;
      out.push(s);
    }
    var vars = (DT.completions && DT.completions.vars) || [];
    var names = {};
    vars.forEach(function(v) {
      if (!v || !v.name) return;
      names[v.name] = 1;
      var t = String(v.type || '');
      if (t === 'module' || t === 'function') return;
      if (t === 'DataFrame') {
        push(v.name + ' DataFrame');
        var dts = v.dtypes || {};
        (v.columns || []).forEach(function(c) {
          push(v.name + "['" + c + "'] " + (dts[c] || ''));
        });
        return;
      }
      if (t === 'ndarray' || t === 'Series') { push(v.name + ' ' + (v.dtype || t)); return; }
      if (t === 'list' || t === 'tuple' || t === 'dict') { push(v.name + ' ' + t); return; }
      if (t === 'int' || t === 'float' || t === 'str' || t === 'bool') { push(v.name + ' ' + t); }
    });
    var editorCode = $('dt-code') ? $('dt-code').value : '';
    if (typeof upTo === 'number' && upTo >= 0) editorCode = editorCode.slice(0, upTo);
    scanEditorVarInfos(editorCode).forEach(function(v) {
      if (!v || !v.name || names[v.name]) return;
      var t = String(v.type || '');
      if (t === 'DataFrame' && v.columns && v.columns.length) {
        push(v.name + ' DataFrame');
        v.columns.forEach(function(c) { push(v.name + "['" + c + "']"); });
        return;
      }
      if (t) push(v.name + ' ' + t);
    });
    return out;
  }

  // 列名参数（by= / columns= …）的提示候选：'列名' dtype，不给 df['列名']
  function columnCandidateStrings(upTo) {
    var out = [];
    var seen = {};
    function push(c, dt) {
      var s = String(c == null ? '' : c);
      if (!s || seen[s]) return;
      seen[s] = 1;
      out.push("'" + s + "'" + (dt ? ' ' + dt : ''));
    }
    var vars = (DT.completions && DT.completions.vars) || [];
    vars.forEach(function(v) {
      if (v && v.type === 'DataFrame') {
        var dts = v.dtypes || {};
        (v.columns || []).forEach(function(c) { push(c, dts[c] || 'str'); });
      }
    });
    var code = $('dt-code') ? $('dt-code').value : '';
    if (typeof upTo === 'number' && upTo >= 0) code = code.slice(0, upTo);
    scanEditorVarInfos(code).forEach(function(v) {
      if (v.type === 'DataFrame' && v.columns) {
        v.columns.forEach(function(c) { push(c, 'str'); });
      }
    });
    if (!out.length) previewColumns().forEach(function(c) { push(c, 'str'); });
    return out;
  }

  // 由参数表拼出完整签名（位置参数 + 全部关键字参数，不省略）
  function sigParamNames(spec) {
    var names = [];
    (spec.pos || []).forEach(function(p) {
      if (p && p.name && names.indexOf(p.name) < 0) names.push(p.name);
    });
    Object.keys(spec.kw || {}).forEach(function(k) {
      if (names.indexOf(k) < 0) names.push(k);
    });
    return names;
  }

  // plt / pandas / numpy 参数补全提示：完整签名（当前参数高亮） / 当前参数要求 / 全部可用变量与 dtype
  function compCallHintHtml(ctx) {
    if (!ctx) return '';
    if (ctx.kind === 'import-mod') {
      var impPath = ((ctx.isFrom ? 'from ' : 'import ') + (ctx.parent ? ctx.parent + '.' : '')) + '…';
      return '<div class="dt-comp-hint"><div class="dt-comp-sig">' + esc(impPath) + '</div></div>';
    }
    if (ctx.kind === 'import-sym') {
      return '<div class="dt-comp-hint"><div class="dt-comp-sig">' +
        esc('from ' + ctx.module + ' import …') + '</div></div>';
    }
    if (ctx.kind === 'echarts-key') {
      var ks = ECHARTS_KEY_MAP[ctx.key] || [];
      if (!ks.length) return '';
      return '<div class="dt-comp-hint"><div class="dt-comp-sig">' +
        esc(ctx.key + ': { ' + ks.join(', ') + ' }') + '</div></div>';
    }
    if (!ctx.call) return '';
    var call = ctx.call;
    var lines = [];
    var params = sigParamNames(call.spec || {});
    if (!params.length && call.sig) {
      lines.push('<div class="dt-comp-sig">' + esc(call.expr + call.sig) + '</div>');
    } else {
      var sigHtml = params.map(function(nm) {
        return nm === call.argName ? '<b class="dt-comp-cur">' + esc(nm) + '</b>' : esc(nm);
      }).join(', ');
      lines.push('<div class="dt-comp-sig">' + esc(call.expr) + '(' + sigHtml + ')</div>');
    }
    if (call.argName) {
      lines.push('<div class="dt-comp-arg">arg <b class="dt-comp-cur">' + esc(call.argName) +
        '</b>: ' + esc(call.required || 'any') + '</div>');
    }
    var candUpTo = typeof ctx.end === 'number' ? ctx.end : undefined;
    var cand = (call.argName && COLUMN_ARG_NAMES.test(call.argName))
      ? columnCandidateStrings(candUpTo)
      : callCandidateVars(candUpTo);
    if (cand.length) lines.push('<div class="dt-comp-vars">' + esc(cand.join(' · ')) + '</div>');
    return '<div class="dt-comp-hint">' + lines.join('') + '</div>';
  }

  function renderComplete(items, ctx) {
    var box = $('dt-complete');
    if (!box) return;
    items = items.slice(0, 80);
    DT.compItems = items;
    DT.compContext = ctx;
    DT.compIndex = 0;
    DT.compOpen = true;
    var hint = compCallHintHtml(ctx);
    box.innerHTML = hint + items.map(function(it, i) {
      return '<div class="dt-comp-item' + (i === 0 ? ' active' : '') + '" data-i="' + i + '" role="option">' +
        '<span class="dt-comp-label">' + esc(it.label) + '</span>' +
        '<span class="dt-comp-type">' + esc(it.type) + '</span></div>';
    }).join('');
    box.classList.remove('hidden');

    var ta = $('dt-code');
    var p = caretPoint(ta, ctx.end);
    var maxX = (window.innerWidth || 600) - 240;
    box.style.left = Math.max(8, Math.min(p.x, maxX)) + 'px';
    var boxH = 260;
    var top = p.y;
    if (top + boxH > (window.innerHeight || 800) - 8) {
      top = Math.max(8, p.y - boxH - 26);
    }
    box.style.top = top + 'px';

    Array.prototype.forEach.call(box.querySelectorAll('.dt-comp-item'), function(el) {
      el.onclick = function() { acceptCompletion(parseInt(el.dataset.i, 10)); };
      el.onmousedown = function(e) { e.preventDefault(); };
    });
  }

  function hideComplete() {
    var box = $('dt-complete');
    if (box) box.classList.add('hidden');
    DT.compOpen = false;
    DT.compItems = [];
    DT.compContext = null;
  }

  function moveComplete(step) {
    if (!DT.compOpen || !DT.compItems.length) return;
    DT.compIndex = (DT.compIndex + step + DT.compItems.length) % DT.compItems.length;
    var box = $('dt-complete');
    Array.prototype.forEach.call(box.querySelectorAll('.dt-comp-item'), function(el, i) {
      el.classList.toggle('active', i === DT.compIndex);
    });
    var active = box.querySelector('.dt-comp-item.active');
    if (active && active.scrollIntoView) active.scrollIntoView({ block: 'nearest' });
  }

  function acceptCompletion(index) {
    var item = DT.compItems[index];
    var ctx = DT.compContext;
    if (!item || !ctx) return;
    var ta = $('dt-code');
    var text = item.insert;
    if (ctx.kind === 'path' || ctx.kind === 'column' || ctx.kind === 'column-kw') {
      if (ta.value.charAt(ctx.end) !== ctx.quote) text += ctx.quote;
    }
    // 函数/方法自动补全括号，光标落在括号里
    var caretPos = -1;
    if (item.paren) {
      text += '()';
      caretPos = ctx.start + text.length - 1;
    }
    // 使用 textarea 原生 setRangeText，保留浏览器自身的撤销栈与光标行为
    DT.suppressComp = true;
    ta.setRangeText(text, ctx.start, ctx.end, 'end');
    ta.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
    DT.suppressComp = false;
    hideComplete();
    ta.focus();
    if (caretPos >= 0) {
      ta.selectionStart = ta.selectionEnd = caretPos;
    }
  }

  function maybeComplete(force) {
    var ctx = completionContext();
    if (!ctx) { if (DT.compOpen) hideComplete(); return; }
    var callReady = !!ctx.call;
    if (!force && (ctx.kind === 'word' || ctx.kind === 'html-js-word') && ctx.prefix.length < 2 && !callReady) {
      if (DT.compOpen) hideComplete();
      return;
    }
    var items = buildItems(ctx);
    if (!items.length) { if (DT.compOpen) hideComplete(); return; }
    renderComplete(items, ctx);
  }

  window.dtRefreshNs = function() {
    var meta = $('dt-vars-meta');
    if (meta) meta.textContent = '刷新中…';
    if (!DT.worker || !DT.ready) {
      ensureWorker().then(function() { DT.worker.postMessage({ type: 'inspect' }); })
        .catch(function() { if (meta) meta.textContent = '运行环境未就绪'; });
      return;
    }
    DT.worker.postMessage({ type: 'inspect' });
  };

  // 从编辑器代码静态扫描顶层变量名（无需运行即可实时出现在变量面板）
  function _scanEditorVarsLegacy(code) {
    var names = [];
    function add(n) {
      if (!n || names.indexOf(n) >= 0 || /^_/.test(n)) return;
      names.push(n);
    }
    String(code || '').split('\n').forEach(function(raw) {
      if (/^\s/.test(raw)) return;
      var line = raw.replace(/#.*$/, '').trim();
      if (!line) return;
      var m;
      if ((m = line.match(/^([A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*(?:\s*,\s*[A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*)*)\s*=(?!=)/))) {
        m[1].split(',').forEach(function(x) { add(x.trim()); });
      }
      if ((m = line.match(/^for\s+([A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*)\s+in\b/))) add(m[1]);
      if ((m = line.match(/\bas\s+([A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*)\s*:/))) add(m[1]);
      if (false && (m = line.match(/^import\s+(.+)$/))) {
        m[1].split(',').forEach(function(part) {
          var seg = part.trim().split(/\s+as\s+/);
          var nm = seg.length > 1 ? seg[1].trim() : seg[0].trim().split('.')[0];
          if (/^[A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*$/.test(nm)) add(nm);
        });
      }
      if ((m = line.match(/^from\s+\S+\s+import\s+(.+)$/))) {
        m[1].split(',').forEach(function(x) {
          var nm = x.trim().split(/\s+as\s+/).pop().trim();
          if (/^[A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*$/.test(nm)) add(nm);
        });
      }
      if ((m = line.match(/^def\s+([A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*)\s*\(/))) add(m[1]);
    });
    return names;
  }

  // 根据赋值右侧粗略推断变量类型（不运行代码也能给出补全类型/方法）
  function inferVarType(rhs) {
    var s = String(rhs || '').trim();
    if (!s) return '';
    var pyeCls = s.match(/^([A-Z][A-Za-z]*)\s*\(/);
    if (pyeCls && isPyechartsType(pyeCls[1])) return pyeCls[1];
    if (/^(?:pd\.|pandas\.)?DataFrame\s*\(/.test(s)) return 'DataFrame';
    if (/^(?:pd\.|pandas\.)?read_(?:csv|excel|json|table|sql)?\s*\(/.test(s)) return 'DataFrame';
    if (/^(?:pd\.)?concat\s*\(/.test(s) || /^(?:pd\.)?merge\s*\(/.test(s)) return 'DataFrame';
    if (/\.(?:groupby|pivot_table|merge|drop|dropna|fillna|sort_values|reset_index|rename|head|tail)\s*\(/.test(s)) return 'DataFrame';
    if (/^(?:pd\.|pandas\.)?Series\s*\(/.test(s)) return 'Series';
    if (/^(?:np\.|numpy\.)?(?:array|arange|zeros|ones|linspace|empty|full|random\.\w+)\s*\(/.test(s)) return 'ndarray';
    if (/^(?:np\.|numpy\.)?(?:mean|sum|median|std|var|max|min|abs|round)\s*\(/.test(s)) return 'number';
    if (/^len\s*\(/.test(s)) return 'int';
    if (/^int\s*\(/.test(s)) return 'int';
    if (/^float\s*\(/.test(s)) return 'float';
    if (/^str\s*\(/.test(s)) return 'str';
    if (/^(?:'|"|f'|f")/.test(s)) return 'str';
    if (/^\[/.test(s)) return 'list';
    if (/^\{/.test(s)) return 'dict';
    if (/^\(.*\)$/.test(s)) return 'tuple';
    if (/^(?:True|False)\b/.test(s)) return 'bool';
    if (/^-?\d+\.\d+/.test(s)) return 'float';
    if (/^-?\d+(?![\d.])/.test(s)) return 'int';
    if (/^lambda\b/.test(s)) return 'function';
    if (/\.(?:sum|mean|min|max|count|std|var|median)\s*\(\s*\)$/.test(s)) return 'number';
    if (/\.tolist\s*\(\s*\)$/.test(s)) return 'list';
    if (/\.(?:strip|upper|lower|title|replace|format|split|join)\s*\(/.test(s)) return 'str';
    if (/\[\s*\[/.test(s) && /\]\s*$/.test(s)) return 'DataFrame';
    if (/\[[^\]]+\]\s*$/.test(s)) return 'Series';
    return '';
  }

  // 从 pd.DataFrame({'列1': ..., '列2': ...}) 静态提取构造出的列名
  function inferColumnsFromDataFrame(rhs) {
    var s = String(rhs || '');
    if (!/DataFrame\s*\(/.test(s)) return null;
    var keys = [];
    var m = s.match(/['"]([^'"]+)['"]\s*:/g);
    if (m) {
      m.forEach(function(k) {
        var name = k.replace(/^['"]/, '').replace(/['"]\s*:$/, '');
        if (name && keys.indexOf(name) < 0) keys.push(name);
      });
    }
    return keys.length ? keys : null;
  }

  // 扫描编辑器里的变量（含函数参数与函数/循环内部局部变量），供补全与变量面板使用
  function scanEditorVarInfos(code) {
    var infos = [];
    var byName = {};
    function add(name, type, columns) {
      name = String(name || '').trim();
      if (!name || /^_/.test(name) || !/^[A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*$/.test(name)) return;
      var cur = byName[name];
      if (!cur) {
        cur = { name: name, type: type || '', columns: columns || null, pending: true };
        byName[name] = cur;
        infos.push(cur);
      } else {
        if (type && (!cur.type || cur.type === 'var')) cur.type = type;
        if (columns && (!cur.columns || !cur.columns.length)) cur.columns = columns;
      }
    }
    function inferAnnotation(ann) {
      ann = String(ann || '').trim();
      if (/DataFrame/.test(ann)) return 'DataFrame';
      if (/Series/.test(ann)) return 'Series';
      if (/ndarray|np\./.test(ann)) return 'ndarray';
      if (/^int$/.test(ann)) return 'int';
      if (/^float$/.test(ann)) return 'float';
      if (/^str$/.test(ann)) return 'str';
      if (/^bool$/.test(ann)) return 'bool';
      if (/^list|List\[/.test(ann)) return 'list';
      if (/^dict|Dict\[/.test(ann)) return 'dict';
      return '';
    }
    String(code || '').split('\n').forEach(function(raw) {
      var line = raw.replace(/^\s+/, '').replace(/#.*$/, '').replace(/^!/, '').trim();
      if (!line) return;
      var m;
      // def 函数名与参数
      if ((m = line.match(/^def\s+([A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*)\s*\(([^)]*)/))) {
        add(m[1], 'function');
        var params = m[2] || '';
        params.split(',').forEach(function(p) {
          p = p.trim();
          if (!p || p === '*' || p === '/') return;
          p = p.replace(/^\*+/, '');
          var pm = p.match(/^([A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*)\s*(?::\s*([^=]+))?/);
          if (!pm) return;
          add(pm[1], inferAnnotation(pm[2]));
        });
      }
      // import ... / from ... import ...
      if ((m = line.match(/^import\s+(.+)$/))) {
        m[1].split(',').forEach(function(part) {
          part = part.trim();
          var seg = part.split(/\s+as\s+/);
          var mod = seg[0].trim();
          var alias = (seg.length > 1 ? seg[1] : mod.split('.')[0]).trim();
          if (/^[A-Za-z_]\w*$/.test(alias)) add(alias, 'module');
        });
      } else if ((m = line.match(/^from\s+(\S+)\s+import\s+(.+)$/))) {
        var fromMod = m[1];
        var subMods = IMPORT_SUBMODULES[fromMod] || [];
        m[2].replace(/[()]/g, '').split(',').forEach(function(part) {
          part = part.trim();
          if (!part) return;
          var seg = part.split(/\s+as\s+/);
          var orig = seg[0].trim();
          var nm = seg[seg.length - 1].trim();
          if (!/^[A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*$/.test(nm)) return;
          var t;
          if (subMods.indexOf(orig) >= 0 || IMPORT_SUBMODULES[''].indexOf(orig) >= 0) t = 'module';
          else if (/^[A-Z]/.test(orig)) t = 'class';
          else t = 'function';
          add(nm, t);
        });
      }
      // 赋值（支持 a = ...、a, b = ...、a: int = ...）
      if ((m = line.match(/^([A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*(?:\s*,\s*[A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*)*)\s*(?::[^=]+)?=(?!=)\s*(.*)$/))) {
        var rhs = (m[2] || '').replace(/^\s+/, '');
        var annM = line.match(/^\s*([A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*)\s*:\s*([^=]+)=/);
        var type = (annM && inferAnnotation(annM[2])) || inferVarType(rhs);
        var cols = inferColumnsFromDataFrame(rhs);
        // 别名赋值 / 链式调用返回自身：chart = bar、chart = bar.set_global_opts(...)
        var alias = rhs.match(/^([A-Za-z_]\w*)\s*$/);
        if (alias && byName[alias[1]]) {
          if (!type) type = byName[alias[1]].type || '';
          if (!cols) cols = byName[alias[1]].columns || null;
        } else if (!type) {
          var chainM = rhs.match(/^([A-Za-z_]\w*)\s*\.\s*(?:add_xaxis|add_yaxis|set_global_opts|set_series_opts|set_colors|add|add_js_funcs)\s*\(/);
          if (chainM && byName[chainM[1]]) type = byName[chainM[1]].type || '';
        }
        m[1].split(',').forEach(function(n) {
          n = n.trim().split(':')[0].trim();
          if (!n || n.indexOf('[') >= 0 || n.indexOf('.') >= 0) return;
          add(n, type, cols);
        });
      }
      // for 循环 / 推导式变量
      var forRe = /\bfor\s+([A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*)\s+in\b/g;
      while ((m = forRe.exec(line))) add(m[1]);
      // with / except ... as x
      var asRe = /\bas\s+([A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*)\s*:/g;
      while ((m = asRe.exec(line))) add(m[1]);
      // lambda 参数
      if ((m = line.match(/\blambda\s+([^:]+):/))) {
        m[1].split(',').forEach(function(p) {
          var nm = p.trim().split('=')[0].trim();
          if (/^[A-Za-z_]\w*$/.test(nm)) add(nm);
        });
      }
    });
    return infos;
  }

  function scanEditorVars(code) {
    return scanEditorVarInfos(code).map(function(v) { return v.name; });
  }

  function findScannedVar(name) {
    var arr = scanEditorVarInfos($('dt-code') ? $('dt-code').value : '');
    for (var i = 0; i < arr.length; i++) if (arr[i].name === name) return arr[i];
    return null;
  }

  function renderVars() {
    var box = $('dt-vars');
    var meta = $('dt-vars-meta');
    if (!box) return;
    var vars = ((DT.completions && DT.completions.vars) || []).slice();
    var seen = {};
    vars.forEach(function(v) { seen[v.name] = 1; });
    var pending = [];
    var scanSrc = isHtmlTab() ? '' : ($('dt-code') ? $('dt-code').value : '');
    scanEditorVarInfos(scanSrc).forEach(function(v) {
      if (seen[v.name]) return;
      seen[v.name] = 1;
      pending.push({ name: v.name, type: v.type || '', columns: v.columns || null, pending: true });
    });
    var all = vars.concat(pending);
    if (!all.length) {
      if (meta) meta.textContent = '';
      box.innerHTML = '<div class="dt-empty">运行一次后显示变量与类型</div>';
      return;
    }
    if (meta) meta.textContent = all.length + ' 个' + (pending.length ? '（' + pending.length + ' 未运行）' : '');
    box.innerHTML = all.map(function(v) {
      return '<span class="dt-var-chip' + (v.pending ? ' pending' : '') + '"><b>' + esc(v.name) + '</b>' +
        '<em>' + esc(v.pending ? (v.type || '待运行') : v.type) + '</em>' +
        (v.columns && v.columns.length ? '<i>' + v.columns.length + ' 列</i>' : '') + '</span>';
    }).join('');
  }

  function applyCompletions(data, fromInspect) {
    if (!data) return;
    DT.completions = data;
    renderVars();
    refreshHighlight();
  }

  function restoreCompletions(qid) {
    // 每次进入题目/实验室都会重置运行环境，旧的运行变量不应残留显示
    DT.completions = { vars: [], modules: { pd: [], np: [] }, ts: 0 };
    if (qid) {
      try { localStorage.removeItem(DT.nsPrefix + qid); } catch (e) {}
    }
  }

  function currentNsKey() {
    if (DT.mode === 'random') return '__random__';
    if (DT.mode === 'lab') {
      if (window.DataCourse && window.DataCourse.active && window.DataCourse.lesson) {
        return 'course-' + window.DataCourse.lesson.id;
      }
      return '__lab__';
    }
    var q = DT.questions && DT.questions[DT.idx];
    return q ? q.id : null;
  }

  function codeHasIdent(code, name) {
    var from = 0, idx;
    while ((idx = code.indexOf(name, from)) >= 0) {
      var before = idx === 0 ? '' : code.charAt(idx - 1);
      var after = code.charAt(idx + name.length);
      if (!/[A-Za-z0-9_]/.test(before) && !/[A-Za-z0-9_]/.test(after)) return true;
      from = idx + name.length;
    }
    return false;
  }

  // 自动清理：编辑器代码中已不存在的变量，从变量面板与运行环境中同步移除
  function reconcileRuntimeVars() {
    if (isHtmlTab()) return;
    var vars = (DT.completions && DT.completions.vars) || [];
    if (!vars.length) return;
    var code = $('dt-code') ? $('dt-code').value : '';
    var defs = {};
    scanEditorVars(code).forEach(function(n) { defs[n] = 1; });
    var drop = [];
    var kept = [];
    vars.forEach(function(v) {
      if (defs[v.name] || codeHasIdent(code, v.name)) kept.push(v);
      else drop.push(v.name);
    });
    if (!drop.length) return;
    DT.completions = {
      vars: kept,
      modules: (DT.completions && DT.completions.modules) || { pd: [], np: [] },
      ts: DT.completions ? DT.completions.ts : 0
    };
    var nsKey = currentNsKey();
    if (nsKey) {
      try { localStorage.removeItem(DT.nsPrefix + nsKey); } catch (e) {}
    }
    if (DT.worker && DT.ready) {
      DT.worker.postMessage({ type: 'drop-ns', names: drop });
    }
    renderVars();
    refreshHighlight();
  }

  // ---------------------------------------------------------------- 编辑器

  // ---------------------------------------------------------------- 语法高亮
  // 轻量词法着色：注释 / 字符串 / 数字 / 关键字 / 内置名 / 函数调用 / 命名空间变量（加粗）
  // 运行时命名空间里的变量名会加粗，运行一次后自动生效。

  var PY_KEYWORDS = {};
  ('False|None|True|and|as|assert|async|await|break|class|continue|def|del|elif|else|'
    + 'except|finally|for|from|global|if|import|in|is|lambda|nonlocal|not|or|pass|raise|'
    + 'return|try|while|with|yield').split('|').forEach(function(k) { PY_KEYWORDS[k] = 1; });

  var PY_BUILTINS = {};
  ('abs|all|any|bool|dict|divmod|enumerate|filter|float|format|getattr|hasattr|int|isinstance|'
    + 'iter|len|list|map|max|min|object|open|print|range|repr|reversed|round|set|setattr|'
    + 'sorted|str|sum|tuple|type|zip|pd|np').split('|').forEach(function(k) { PY_BUILTINS[k] = 1; });

  var HL_RE = /(#[^\n]*)|((?:[rbfuRBFU]{0,2})(?:'''[\s\S]*?'''|"""[\s\S]*?"""|'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"))|(\b(?:0[xX][0-9a-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\b)|([A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*)/g;

  // 命名空间 = 可补全的列名与数据文件路径（不是 Python 变量名）
  function namespaceNames() {
    var cols = {}, files = {};
    (DT.previews || []).forEach(function(p) {
      (p.head || []).forEach(function(c) { cols[String(c)] = 1; });
      if (p.file) files[p.file] = 1;
    });
    ((DT.completions && DT.completions.vars) || []).forEach(function(v) {
      (v.columns || []).forEach(function(c) { cols[String(c)] = 1; });
    });
    (DT.currentFiles || []).forEach(function(f) { files[f] = 1; });
    return { cols: cols, files: files };
  }

  function isNamespaceText(text, ns) {
    var t = String(text).trim();
    if (!t) return false;
    return !!(ns.cols[t] || ns.files[t]);
  }

  function highlightCode(text, ns, rects) {
    var out = '';
    var last = 0;
    var m;
    var nls = null;
    if (rects) {
      // 记录换行位置，用于把 token 位置换算成 行/列（虚拟矩形）
      nls = [];
      var ni = text.indexOf('\n');
      while (ni >= 0) { nls.push(ni); ni = text.indexOf('\n', ni + 1); }
    }
    function lineCol(pos) {
      var lo = 0, hi = nls.length;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (nls[mid] < pos) lo = mid + 1; else hi = mid; }
      return { line: lo, col: lo === 0 ? pos : pos - nls[lo - 1] - 1 };
    }
    HL_RE.lastIndex = 0;
    while ((m = HL_RE.exec(text))) {
      if (m.index > last) out += esc(text.slice(last, m.index));
      var tok = m[0];
      var piece;
      if (m[1]) {
        piece = '<span class="dt-tk-com">' + esc(tok) + '</span>';
      } else if (m[2]) {
        // 字符串里若正好是列名或数据文件路径，按命名空间加粗
        var parts = tok.match(/^([rbfuRBFU]{0,2})('''|"""|'|")([\s\S]*)(\2)$/);
        if (parts && isNamespaceText(parts[3], ns)) {
          piece = '<span class="dt-tk-str">' + esc(parts[1] + parts[2]) + '</span>' +
            '<span class="dt-tk-ns">' + esc(parts[3]) + '</span>' +
            '<span class="dt-tk-str">' + esc(parts[4]) + '</span>';
        } else {
          piece = '<span class="dt-tk-str">' + esc(tok) + '</span>';
        }
      } else if (m[3]) {
        piece = '<span class="dt-tk-num">' + esc(tok) + '</span>';
      } else if (tok === '______') {
        // 填空版空位：虚线标记 + 记录位置（编辑器内点击可填）
        piece = '<span class="dt-blank-ed">' + esc(tok) + '</span>';
        if (rects) {
          var bc2 = lineCol(m.index);
          rects.push({ line: bc2.line, col: bc2.col, len: tok.length, blank: true, start: m.index, end: m.index + tok.length });
        }
      } else if (PY_KEYWORDS[tok]) {
        piece = '<span class="dt-tk-kw">' + esc(tok) + '</span>';
      } else if (PY_BUILTINS[tok]) {
        piece = '<span class="dt-tk-bi">' + esc(tok) + '</span>';
        if (rects && DT_FUNC_DOC[tok]) {
          var bc = lineCol(m.index);
          rects.push({ line: bc.line, col: bc.col, len: tok.length, name: tok });
        }
      } else if (/^\s*\(/.test(text.slice(HL_RE.lastIndex))) {
        piece = '<span class="dt-tk-fn">' + esc(tok) + '</span>';
        if (rects && DT_FUNC_DOC[tok]) {
          var fc = lineCol(m.index);
          rects.push({ line: fc.line, col: fc.col, len: tok.length, name: tok });
        }
      } else {
        piece = esc(tok);
      }
      out += piece;
      last = HL_RE.lastIndex;
    }
    if (last < text.length) out += esc(text.slice(last));
    return out;
  }

  function syncHlScroll(ta, pre) {
    // hl 层填满 wrap 左侧 gutter 之外的区域（absolute: left:44px right:0）
    // 由 CSS 自动决定宽度；这里只同步滚动位置，保证横向滚动时两层对齐
    if (pre) {
      pre.style.width = '';
      pre.style.right = '0px';
      pre.scrollTop = ta.scrollTop;
      pre.scrollLeft = ta.scrollLeft;
    }
  }

  // 隐藏镜像层：与编辑器相同的字体/宽度/换行规则，用来测量真实折行位置
  // （按词/字符串折行，而不是 break-all 逐字符硬断）
  function layoutMirror() {
    var m = $('dt-layout-mirror');
    if (!m) {
      m = document.createElement('pre');
      m.id = 'dt-layout-mirror';
      m.className = 'dt-layout-mirror';
      m.setAttribute('aria-hidden', 'true');
      document.body.appendChild(m);
    }
    return m;
  }

  // 真实折行布局：每个逻辑行 → 它占用的各个视觉行的起始列（char col）
  function visualMap(text) {
    var ta = $('dt-code');
    var mt = teachMetrics();
    var width = ta ? ta.clientWidth : 0;
    var key = String(text || '') + '@' + width;
    if (DT.layoutCache && DT.layoutCache.key === key) return DT.layoutCache.vm;
    var lines = String(text || '').split('\n');
    var lineH = mt.lineH;
    var starts = [];
    var rowStarts = [];
    var lineOffsets = [];
    var total = 0;
    var mirror = layoutMirror();
    mirror.style.width = Math.max(width, 1) + 'px';
    mirror.textContent = String(text || '');
    var node = mirror.firstChild;
    var range = document.createRange();
    function charTop(globalIdx) {
      if (!node || !node.length) return 0;
      var idx = Math.min(Math.max(globalIdx, 0), node.length - 1);
      range.setStart(node, idx);
      range.setEnd(node, idx + 1);
      return range.getBoundingClientRect().top;
    }
    var g = 0; // 全文偏移
    for (var i = 0; i < lines.length; i++) {
      var len = lines[i].length;
      lineOffsets.push(g);
      starts.push(total);
      var rs = [0];
      if (len > 1) {
        var top0 = charTop(g);
        var topLast = charTop(g + len - 1);
        var rows = Math.max(1, Math.round((topLast - top0) / lineH) + 1);
        for (var k = 1; k < rows; k++) {
          // 二分找到第 k 个视觉行的首字符列
          var lo = rs[rs.length - 1] + 1, hi = len - 1;
          var threshold = top0 + (k - 0.5) * lineH;
          while (lo < hi) {
            var mid = (lo + hi) >> 1;
            if (charTop(g + mid) > threshold) hi = mid; else lo = mid + 1;
          }
          if (lo > rs[rs.length - 1]) rs.push(lo);
        }
      }
      rowStarts.push(rs);
      total += rs.length;
      g += len + 1; // 跳过换行符
    }
    var vm = { lineH: lineH, lines: lines, starts: starts, rowStarts: rowStarts, total: total };
    // 精确测量某逻辑行某列字符在镜像层里的横向位置（中文等宽字符占两格，不能按 charW 估算）
    vm.charRectAt = function(line, col) {
      if (!node || !node.length) return null;
      var base = lineOffsets[line] || 0;
      var len = (lines[line] || '').length;
      if (!len) return null;
      var idx = base + Math.max(0, Math.min(col, len - 1));
      if (idx >= node.length) idx = node.length - 1;
      range.setStart(node, idx);
      range.setEnd(node, idx + 1);
      var rc = range.getBoundingClientRect();
      return { left: rc.left, right: rc.right };
    };
    DT.layoutCache = { key: key, vm: vm };
    return vm;
  }

  // 把鼠标/点击坐标换算成逻辑行与列（考虑词级折行；中文等宽字符按真实字形宽度命中）
  function visualHitPoint(e, vm, mt) {
    var ta = $('dt-code');
    var box = ta.getBoundingClientRect();
    var x = e.clientX - box.left + ta.scrollLeft - mt.padLeft;
    var y = e.clientY - box.top + ta.scrollTop - mt.padTop;
    var visualRow = Math.floor(y / mt.lineH);
    if (visualRow < 0 || visualRow >= vm.total) return null;
    var lo = 0, hi = vm.starts.length - 1, L = 0;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      if (vm.starts[mid] <= visualRow) { L = mid; lo = mid + 1; } else hi = mid - 1;
    }
    var rs = vm.rowStarts[L] || [0];
    var localRow = Math.min(visualRow - vm.starts[L], rs.length - 1);
    var startCol = rs[localRow] || 0;
    var endCol = (localRow + 1 < rs.length ? rs[localRow + 1] : vm.lines[L].length);
    var col = startCol;
    var mirror = $('dt-layout-mirror');
    if (mirror && vm.charRectAt && endCol > startCol) {
      // 在镜像层里按真实字符横向坐标二分定位（中文/全角字符宽度不同也能命中）
      var mr = mirror.getBoundingClientRect();
      var targetX = mr.left + mt.padLeft + x;
      var a = startCol, b = endCol;
      while (a < b) {
        var m = (a + b) >> 1;
        var cr = vm.charRectAt(L, m);
        if (!cr) break;
        if ((cr.left + cr.right) / 2 < targetX) a = m + 1; else b = m;
      }
      col = Math.min(a, endCol);
    } else {
      col = startCol + Math.round(x / mt.charW);
      if (col < startCol) col = startCol;
      if (col > endCol) col = endCol;
    }
    return { line: L, col: col, visualRow: visualRow, localRow: localRow };
  }

  // 灰色结构模板：编辑器为空且未聚焦时显示，点击/开始输入后消失
  function ghostTemplateText() {
    var files = DT.currentFiles || [];
    var file = files.length ? files[0] : 'data/...csv';
    var needChart = true;
    var chartVar = 'option';
    if (DT.mode === 'random') {
      needChart = !!(DT.meta && DT.meta.allowed && DT.meta.allowed.length);
      chartVar = (DT.spec && DT.spec.lib === 'pyecharts') ? 'chart' : 'option';
    } else {
      var q = DT.questions && DT.questions[DT.idx];
      var outs = (q && q.outputs) || [];
      needChart = outs.some(function(o) { return o && (o.var === 'option' || o.var === 'chart'); });
      if (outs.some(function(o) { return o && o.var === 'chart'; })) chartVar = 'chart';
    }
    var L = ['# 参考结构（点击或开始输入后消失）', 'import pandas as pd', ''];
    // pyecharts 题需要先 import 图表类
    if (needChart && chartVar === 'chart') {
      var ctype = (DT.spec && DT.spec.chartType) || '';
      var clsMap = { bar: 'Bar', pie: 'Pie', line: 'Line' };
      var cls = clsMap[ctype] || 'Bar';
      L.splice(1, 0, 'from pyecharts.charts import ' + cls);
    }
    L.push("df = pd.read_csv('" + file + "')");
    if (files.length > 1) L.push('# 本题共 ' + files.length + ' 个数据文件，可用 pd.concat 合并');
    L.push('');
    L.push('# ……写你的处理步骤（筛选 / 分组 / 排序 / 汇总）……');
    L.push('result = ...  # 最终表格（变量名必须是 result）');
    // 双文件模式（随机实战 ECharts 题 / 教材 HTML 步骤 / 实验室）：图写在 index.html 里，不在 Python 写 option
    var htmlChart = chartVar === 'option' && !!DT.htmlMode;
    if (htmlChart) {
      L.push('');
      L.push('# 画图：切到 index.html 标签（Ctrl+B 一键填入参考模板）');
      L.push('# 数据来自 window.RESULT = { columns, rows }');
      L.push("# const col = (name) => rows.map((r) => r[cols.indexOf(name)]);");
      L.push("# const option = { title, tooltip, legend, xAxis, yAxis, series: [{ type: 'bar', data: col('列名') }] };");
    } else if (needChart) {
      L.push('');
      if (chartVar === 'chart') {
        L.push('# 用 pyecharts 生成图表（变量名必须是 chart）');
        L.push('chart = ' + cls + '()  # 链式 .set_global_opts(...).add_xaxis(...).add_yaxis(...)');
      } else {
        L.push('option = {');
        L.push('    # 用 ECharts option 配置图表（变量名必须是 option）');
        L.push('}');
      }
    }
    return L.join('\n');
  }

  // Ctrl+B：把当前编辑器的参考结构一键填入（index.html 填 HTML 模板，solution.py 填参考结构）
  function dtFillRefTemplate() {
    var ta = $('dt-code');
    if (!ta) return;
    var tpl = isHtmlTab() ? htmlRefTemplate() : ghostTemplateText();
    ta.value = tpl;
    if (DT.mode === 'random' || DT.mode === 'lab') {
      if (!DT.fileBuf) DT.fileBuf = { py: '', html: '' };
      if (DT.fileTab === 'html') DT.fileBuf.html = tpl;
      else DT.fileBuf.py = tpl;
    }
    DT.hlKey = null;
    syncGutter();
    hideComplete();
    refreshHighlight();
    setSaveState(false);
    if (DT.saveTimer) clearTimeout(DT.saveTimer);
    DT.saveTimer = setTimeout(persistDraft, 600);
  }

  function selectedEditorWord() {
    var ta = $('dt-code');
    if (!ta) return '';
    var s = ta.selectionStart, e = ta.selectionEnd;
    if (e <= s) return '';
    var word = ta.value.slice(s, e);
    if (!word || word.length > 60 || /[\s\r\n]/.test(word)) return '';
    if (!/^[A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*$/.test(word)) return '';
    return word;
  }

  function isEditorWordChar(c) {
    return !!c && /[A-Za-z0-9_\u4e00-\u9fa5]/.test(c);
  }

  function applyOccurrenceHighlight(pre, word) {
    if (!pre || !word) return;
    var walker = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT, null);
    var nodes = [];
    var n;
    while ((n = walker.nextNode())) nodes.push(n);
    nodes.forEach(function(node) {
      var text = node.nodeValue || '';
      var idx = text.indexOf(word);
      if (idx < 0) return;
      var frag = document.createDocumentFragment();
      var last = 0;
      var wrapped = false;
      while (idx >= 0) {
        var before = idx > 0 ? text.charAt(idx - 1) : '';
        var after = idx + word.length < text.length ? text.charAt(idx + word.length) : '';
        if (!isEditorWordChar(before) && !isEditorWordChar(after)) {
          if (idx > last) frag.appendChild(document.createTextNode(text.slice(last, idx)));
          var span = document.createElement('span');
          span.className = 'dt-occ';
          span.textContent = word;
          frag.appendChild(span);
          wrapped = true;
          last = idx + word.length;
          idx = text.indexOf(word, last);
        } else {
          idx = text.indexOf(word, idx + 1);
        }
      }
      if (!wrapped) return;
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      node.parentNode.replaceChild(frag, node);
    });
  }

  function refreshHighlight() {
    var ta = $('dt-code');
    var pre = $('dt-hl');
    if (!ta || !pre) return;
    if (isHtmlTab()) {
      // HTML 文件：用轻量 HTML/JS 高亮（叠在 textarea 下层，靠 hl-on 让 textarea 文字透明）
      // 空 / 还是骨架且未聚焦时，显示灰色参考结构（可照着敲；Ctrl+B 一键填入模板）
      var htmlQuizStep = !!(window.DataCourse && DataCourse.isCodeQuizStep && DataCourse.isCodeQuizStep());
      var showHtmlGhost = (!ta.value || isSkeletonHtml(ta.value)) &&
        document.activeElement !== ta && !htmlQuizStep;
      if (showHtmlGhost) {
        var hgt = htmlRefTemplate();
        var hgkey = 'html-ghost\u0000' + hgt + '\u0003' + ta.clientWidth;
        if (hgkey !== DT.hlKey) {
          DT.hlKey = hgkey;
          DT.fnRects = [];
          DT.blankRects = [];
          pre.innerHTML = '<span class="dt-ghost-text">' + esc(hgt) + '</span> ';
          if (ta.parentNode) ta.parentNode.classList.add('hl-on', 'dt-ghost-on');
        }
        syncHlScroll(ta, pre);
        return;
      }
      if (ta.parentNode) ta.parentNode.classList.remove('dt-ghost-on');
      if (!ta.value) {
        if (ta.parentNode) ta.parentNode.classList.remove('hl-on');
        if (pre.innerHTML) pre.innerHTML = '';
        DT.hlKey = null;
        DT.fnRects = [];
        DT.blankRects = [];
        return;
      }
      if (ta.parentNode) ta.parentNode.classList.add('hl-on');
      var hkey = 'html\u0000' + ta.value + '\u0003' + ta.clientWidth;
      if (hkey !== DT.hlKey) {
        DT.hlKey = hkey;
        DT.fnRects = [];
        DT.blankRects = [];
        pre.innerHTML = highlightHtmlText(ta.value) + ' ';
      }
      syncHlScroll(ta, pre);
      return;
    }
    // hl 宽度完全由 CSS absolute 定位决定，JS 不写 width/right，只在 syncHlScroll 里同步滚动位置
    var showGhost = !ta.value && document.activeElement !== ta &&
      !(window.DataCourse && DataCourse.isCodeQuizStep && DataCourse.isCodeQuizStep());
    if (showGhost) {
      var ghost = ghostTemplateText();
      var gkey = 'ghost\u0000' + ghost + '\u0003' + ta.clientWidth;
      if (gkey !== DT.hlKey) {
        DT.hlKey = gkey;
        DT.fnRects = [];
        DT.blankRects = [];
        pre.innerHTML = '<span class="dt-ghost-text">' + esc(ghost) + '</span> ';
        if (ta.parentNode) ta.parentNode.classList.add('hl-on', 'dt-ghost-on');
      }
      // ghost 模板已经承担提示作用，清空 textarea 原生 placeholder 避免两层文字叠在一起
      if (!ta.dataset.origPlaceholder) ta.dataset.origPlaceholder = ta.getAttribute('placeholder') || '';
      if (ta.getAttribute('placeholder')) ta.removeAttribute('placeholder');
      syncHlScroll(ta, pre);
      return;
    }
    if (ta.parentNode) ta.parentNode.classList.remove('dt-ghost-on');
    // 恢复原生 placeholder
    if (ta.dataset.origPlaceholder && !ta.getAttribute('placeholder')) {
      ta.setAttribute('placeholder', ta.dataset.origPlaceholder);
    }
    var ns = namespaceNames();
    var selWord = selectedEditorWord();
    DT.occWord = selWord;
    var key = ta.value + '\u0000' + Object.keys(ns.cols).sort().join('\u0001') +
      '\u0002' + Object.keys(ns.files).sort().join('\u0001') + '\u0003' + ta.clientWidth +
      '\u0004' + selWord;
    if (key !== DT.hlKey) {
      DT.hlKey = key;
      var hlRects = [];
      pre.innerHTML = highlightCode(ta.value, ns, DT.stepUnlocked ? hlRects : null) + ' ';
      DT.fnRects = hlRects.filter(function(r) { return !r.blank; });
      DT.blankRects = hlRects.filter(function(r) { return r.blank; });
      if (DT.stepUnlocked) {
        var spans = pre.querySelectorAll('.dt-tk-fn, .dt-tk-bi');
        for (var i = 0; i < spans.length; i++) {
          if (DT_FUNC_DOC[spans[i].textContent]) spans[i].classList.add('dt-fn-mark');
        }
      }
      if (ta.parentNode) ta.parentNode.classList.add('hl-on');
      renderTeachLayer(pre, ta.value);
      applyOccurrenceHighlight(pre, selWord);
    }
    syncHlScroll(ta, pre);
  }

  // 步骤教学：编辑器度量（等宽字体 → 列 = 字宽 × 列数）
  function teachMetrics() {
    if (DT.teachMetrics) return DT.teachMetrics;
    var ta = $('dt-code');
    var cs = ta ? getComputedStyle(ta) : null;
    var probe = document.createElement('canvas').getContext('2d');
    if (cs) {
      probe.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    } else {
      probe.font = '13px Consolas, "Courier New", monospace';
    }
    DT.teachMetrics = {
      charW: probe.measureText('0000000000').width / 10,
      lineH: cs ? (parseFloat(cs.lineHeight) || 13 * 1.65) : 13 * 1.65,
      padTop: cs ? (parseFloat(cs.paddingTop) || 12) : 12,
      padLeft: cs ? (parseFloat(cs.paddingLeft) || 16) : 16
    };
    return DT.teachMetrics;
  }

  // 步骤教学：在着色层里画"为什么"行的虚线下划线（纯视觉，不接事件）
  function renderTeachLayer(pre, text) {
    var old = pre.querySelector('.dt-teach-layer');
    if (old) old.remove();
    if (!DT.stepUnlocked || !DT.stepInfo) return;
    var lines = String(text || '').split('\n');
    var marks = (DT.stepInfo.lines || []).filter(function(w) { return w.i < lines.length; });
    if (!marks.length) return;
    var mt = teachMetrics();
    var vm = visualMap(text);
    var layer = document.createElement('div');
    layer.className = 'dt-teach-layer';
    marks.forEach(function(w) {
      var u = document.createElement('div');
      u.className = 'dt-teach-underline';
      var rs = vm.rowStarts[w.i] || [0];
      var firstRowCols = (rs.length > 1 ? rs[1] : lines[w.i].length);
      u.style.top = (mt.padTop + vm.starts[w.i] * mt.lineH + mt.lineH - 3) + 'px';
      u.style.left = mt.padLeft + 'px';
      u.style.width = Math.max(firstRowCols * mt.charW, 12) + 'px';
      layer.appendChild(u);
    });
    pre.appendChild(layer);
  }

  // 参考解面板复用同一套着色
  function highlightInto(el, text) {
    if (!el) return;
    el.innerHTML = highlightCode(text || '', namespaceNames()) + ' ';
    markFnTips(el);
  }

  // ---------------------------------------------------------------- 步骤教学（step_info）
  // 解锁规则：随机实战首次运行失败后出现，答题过程中绝不显示；换一题重置。

  // 步骤教学 whys 来源：随机题用生成时带回的 step_info；固定题由 worker 按 STEP_WHYS 现算
  function stepWhysSource() {
    if (DT.mode === 'random') return (DT.stepInfo && DT.stepInfo.lines) || [];
    var q = DT.questions[DT.idx];
    if (q && q.stepLines) return q.stepLines;
    return null; // 固定题尚未算好
  }

  function whyByLine() {
    var map = {};
    ((DT.stepInfo && DT.stepInfo.lines) || []).forEach(function(w) { map[w.i] = w.why; });
    return map;
  }

  // 固定题：让 worker 按 STEP_WHYS 现算参考解的逐行"为什么"
  function requestStepWhys() {
    var q = DT.questions[DT.idx];
    if (!q || !q.solution || q.stepLines || DT.whysPending) return;
    DT.whysPending = true;
    ensureWorker().then(function() {
      DT.whysToken = (DT.whysToken || 0) + 1;
      DT.onWhysResult = function(payload) {
        DT.whysPending = false;
        q.stepLines = (payload && payload.lines) || [];
        var panel = $('dt-step-panel');
        if (panel && !panel.classList.contains('hidden')) renderStepTeach();
      };
      DT.worker.postMessage({ type: 'whys', code: q.solution, token: DT.whysToken });
    }).catch(function() { DT.whysPending = false; });
  }

  // 联动等级：1=只讲思路（无代码） 2=填空版代码 3=完整代码；连错 3 次直接解锁完整答案
  function stepTeachLevel() {
    if (DT.mode !== 'random') return 1;
    if (DT.solved || (DT.failCount || 0) >= 3) return 3;
    return 1;
  }

  function showTip(html, key, x, y) {
    var tip = $('dt-fn-tip');
    if (!tip) {
      tip = document.createElement('div');
      tip.id = 'dt-fn-tip';
      tip.className = 'dt-fn-tip';
      document.body.appendChild(tip);
    }
    if (DT.tipKey !== key) { tip.innerHTML = html; DT.tipKey = key; }
    tip.classList.remove('hidden');
    // 先复位到左上角再测量，避免残留定位挤压宽度导致细长条
    tip.style.left = '0px';
    tip.style.top = '0px';
    var w = tip.offsetWidth, h = tip.offsetHeight;
    var px = Math.min(Math.max(x + 14, 8), Math.max(8, window.innerWidth - w - 10));
    var py = y + 18;
    if (py + h > window.innerHeight - 10) py = Math.max(8, y - h - 12);
    tip.style.left = px + 'px';
    tip.style.top = py + 'px';
  }

  function hideTip() {
    DT.tipKey = null;
    var tip = $('dt-fn-tip');
    if (tip) tip.classList.add('hidden');
  }

  function tipHtml(name) {
    var doc = DT_FUNC_DOC[name];
    if (!doc) return '';
    return '<b>' + esc(name) + '</b><span>' + esc(doc) + '</span>';
  }

  function tipHtmlLine(no, why) {
    return '<b>第 ' + (no + 1) + ' 行 · 为什么</b><span>' + esc(why) + '</span>';
  }

  // 面板里的函数名：虚线下划线 + 悬停说明（仅步骤教学解锁后）
  function markFnTips(root) {
    if (!root || !DT.stepUnlocked) return;
    var spans = root.querySelectorAll('.dt-tk-fn, .dt-tk-bi');
    for (var i = 0; i < spans.length; i++) {
      var name = spans[i].textContent;
      if (DT_FUNC_DOC[name]) {
        spans[i].classList.add('dt-fn-mark');
        spans[i].setAttribute('data-fn', name);
      }
    }
  }

  function unlockStepTeach() {
    if (DT.stepUnlocked) return;
    DT.stepUnlocked = true;
    var btn = $('dt-step-btn');
    if (btn) btn.classList.remove('hidden');
    var page = $('page-datatask');
    if (page) page.classList.add('dt-teach-on');
    DT.hlKey = null; // 强制着色层重建：函数矩形表 + 虚线下划线
    refreshHighlight();
  }

  function resetStepTeach() {
    DT.stepInfo = null;
    DT.stepUnlocked = false;
    DT.fnRects = [];
    DT.blankRects = [];
    closeBlankPopover(); // 编辑器填空输入框随题重置
    DT.hlKey = null;
    var btn = $('dt-step-btn');
    if (btn) btn.classList.add('hidden');
    var panel = $('dt-step-panel');
    if (panel) { panel.classList.add('hidden'); panel.innerHTML = ''; }
    var page = $('page-datatask');
    if (page) page.classList.remove('dt-teach-on');
    hideTip();
  }

  window.dtToggleStepTeach = function() {
    var panel = $('dt-step-panel');
    if (!panel) return;
    if (!panel.classList.contains('hidden')) {
      panel.classList.add('hidden');
      hideTip();
      return;
    }
    renderStepTeach();
    panel.classList.remove('hidden');
  };

  function renderStepTeach() {
    var panel = $('dt-step-panel');
    if (!panel) return;
    var level = stepTeachLevel();
    var status;
    if (DT.mode === 'random') {
      if (level === 3) status = DT.solved ? '已全部解锁 · 完整代码对照' : '已连错 3 次 · 完整代码对照';
      else status = '再失败 ' + Math.max(0, 3 - (DT.failCount || 0)) + ' 次显示完整代码';
    } else {
      status = '固定题 · 函数悬停说明通用可用';
    }
    var head = '<div class="dt-step-head"><span>步骤教学' +
      '<em class="dt-step-tip">' + esc(status) + '</em></span>' +
      '<button class="dt-step-close" onclick="dtToggleStepTeach()">✕</button></div>';

    var whys = stepWhysSource();
    if (whys === null) {
      requestStepWhys();
      panel.innerHTML = head + '<div class="dt-step-empty">步骤解析生成中，请稍候…</div>';
      return;
    }

    // 等级 1：只讲思路（why 列表，无代码，避免泄题）
    if (level === 1) {
      if (!whys.length) {
        panel.innerHTML = head + '<div class="dt-step-empty">本题暂无逐行讲解，编辑器里的函数悬停仍可用</div>';
        return;
      }
      var rows = '';
      whys.forEach(function(w, n) {
        rows += '<div class="dt-step-sum"><i>' + (n + 1) + '</i>' + esc(w.why) + '</div>';
      });
      panel.innerHTML = head + '<div class="dt-step-list">' + rows + '</div>';
      return;
    }

    // 等级 2/3：代码 + why（2=填空版，3=完整）
    var code = level === 3 ? (DT.solution || '') : (DT.exercise || '');
    if (!code) {
      panel.innerHTML = head + '<div class="dt-step-empty">参考解生成中，请稍候…</div>';
      return;
    }
    var map = {};
    whys.forEach(function(w) { map[w.i] = w.why; });
    var lines = code.replace(/\n$/, '').split('\n');
    var ns = namespaceNames();
    var html = head + '<div class="dt-step-list">';
    for (var i = 0; i < lines.length; i++) {
      var codeHtml = level === 2 ? highlightExercise(lines[i], ns) : highlightCode(lines[i], ns);
      var row = '<div class="dt-step-coderow"><span class="dt-step-no">' + (i + 1) + '</span>' +
        '<code class="dt-step-code">' + (codeHtml || '&nbsp;') + '</code></div>';
      if (map[i]) {
        html += '<div class="dt-step-line has-why" data-line="' + i + '">' + row +
          '<div class="dt-step-why"><i>为什么</i>' + esc(map[i]) + '</div></div>';
      } else {
        html += '<div class="dt-step-line" data-line="' + i + '">' + row + '</div>';
      }
    }
    panel.innerHTML = html + '</div>';
    markFnTips(panel);
  }

  // 填空版代码行：______ 渲染成占位元素
  function highlightExercise(line, ns) {
    var parts = String(line).split('______');
    var out = '';
    for (var i = 0; i < parts.length; i++) {
      out += highlightCode(parts[i], ns);
      if (i < parts.length - 1) out += '<span class="dt-blank dt-blank-static">______</span>';
    }
    return out;
  }

  // 编辑器悬停：textarea 收 mousemove → 查虚拟矩形表（函数名 / 讲解行）
  function editorHitTest(e) {
    var ta = $('dt-code');
    if (!ta) return null;
    var mt = teachMetrics();
    var vm = visualMap(ta.value);
    var pt = visualHitPoint(e, vm, mt);
    if (!pt) return null; // 代码外空白区不提示
    var rects = DT.fnRects || [];
    for (var i = 0; i < rects.length; i++) {
      var r = rects[i];
      if (r.line === pt.line && pt.col >= r.col && pt.col <= r.col + r.len) {
        return { key: 'fn:' + r.name + ':' + r.line, html: tipHtml(r.name), line: pt.line };
      }
    }
    var why = whyByLine()[pt.line];
    if (why) return { key: 'ln:' + pt.line, html: tipHtmlLine(pt.line, why), line: pt.line };
    return null;
  }

  function initEditorTeach() {
    var ta = $('dt-code');
    if (ta && !ta.dataset.teachBound) {
      ta.dataset.teachBound = '1';
      ta.addEventListener('mousemove', function(e) {
        if (DT.blankPop) { hideTip(); return; } // 填空输入框打开时不冒函数提示
        if (!DT.stepUnlocked || DT.running) { return; }
        var hit = editorHitTest(e);
        if (!hit || !hit.html) { hideTip(); return; }
        showTip(hit.html, hit.key, e.clientX, e.clientY);
      });
      ta.addEventListener('mouseleave', hideTip);
      ta.addEventListener('scroll', function() { hideTip(); closeBlankPopover(); });
      // 点击 ______ 空位 → 弹出填空输入框
      ta.addEventListener('click', editorBlankClick);
      ta.addEventListener('keydown', editorBlankKey);
    }
    var page = $('page-datatask');
    if (page && !page.dataset.teachDelegated) {
      page.dataset.teachDelegated = '1';
      page.addEventListener('mouseover', function(e) {
        if (!DT.stepUnlocked) return;
        var t = e.target && e.target.closest ? e.target.closest('.dt-fn-mark') : null;
        if (!t) return;
        var rect = t.getBoundingClientRect();
        showTip(tipHtml(t.getAttribute('data-fn')), t.getAttribute('data-fn'), rect.left, rect.bottom);
      });
      page.addEventListener('mouseout', function(e) {
        var t = e.target && e.target.closest ? e.target.closest('.dt-fn-mark') : null;
        if (!t) return;
        var to = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest('.dt-fn-mark') : null;
        if (to !== t) hideTip();
      });
    }
  }

  function syncGutter() {
    var ta = $('dt-code');
    var gutter = $('dt-gutter');
    if (!ta || !gutter) return;
    var vm = visualMap(ta.value);
    var lineH = vm.lineH;
    var html = '';
    for (var i = 0; i < vm.lines.length; i++) {
      var rows = (vm.rowStarts[i] || [0]).length;
      // 逻辑行可能折成多个视觉行（按词折行）：行号块占满整个高度，数字落在第一行
      html += '<div style="height:' + (rows * lineH) + 'px;line-height:' + lineH + 'px">' + (i + 1) + '</div>';
    }
    gutter.innerHTML = html;
    gutter.scrollTop = ta.scrollTop;
    refreshHighlight();
  }

  function persistDraft() {
    var key = DT.mode === 'lab' ? '__lab__' : (DT.questions[DT.idx] ? DT.questions[DT.idx].id : null);
    if (!key) return;
    if (DT.mode === 'lab' && DT.fileTab === 'html') {
      // 教材 HTML 步骤的草稿由 CourseProgress 管，不写进实验室草稿
      if (!DT.labDual) return;
      key = '__lab__::html';
    }
    try { localStorage.setItem(DT.draftPrefix + key, $('dt-code').value); } catch (e) {}
    setSaveState(true);
  }

  function initEditor() {
    var ta = $('dt-code');
    if (!ta) return;
    initEditorTeach();
    ta.placeholder = ''; // 用灰色结构模板替代原生 placeholder
    ta.addEventListener('focus', refreshHighlight);
    ta.addEventListener('blur', function() {
      setTimeout(refreshHighlight, 0);
    });
    function refreshSelectionOccurrences() {
      if (document.activeElement !== ta) return;
      var w = selectedEditorWord();
      if (w !== DT.occWord) refreshHighlight();
    }
    ta.addEventListener('select', refreshSelectionOccurrences);
    ta.addEventListener('mouseup', refreshSelectionOccurrences);
    ta.addEventListener('keyup', refreshSelectionOccurrences);
    ta.addEventListener('touchend', refreshSelectionOccurrences);
    document.addEventListener('selectionchange', refreshSelectionOccurrences);
    ta.addEventListener('input', function() {
      syncGutter();
      renderVars();
      // 实验室：solution.py 里 import pyecharts 时自动收起 index.html 标签，删掉后恢复
      if (DT.mode === 'lab' && DT.labDual && DT.fileTab === 'py') applyFileTabUI();
      if (DT.varReconcileTimer) clearTimeout(DT.varReconcileTimer);
      DT.varReconcileTimer = setTimeout(reconcileRuntimeVars, 250);
      setSaveState(false);
      if (DT.saveTimer) clearTimeout(DT.saveTimer);
      DT.saveTimer = setTimeout(persistDraft, 600);

      if (isHtmlTab()) {
        refreshHighlight();
        if (DT.suppressComp) return;
        if (DT.compOpen) { maybeComplete(false); return; }
        var hch = ta.value.charAt(ta.selectionStart - 1);
        if (hch === '<' || hch === '.' || hch === ' ' || /[A-Za-z0-9_>-]/.test(hch)) maybeComplete(false);
        return;
      }
      if (DT.suppressComp) return;
      if (DT.compOpen) {
        maybeComplete(false);
        return;
      }
      var ch = ta.value.charAt(ta.selectionStart - 1);
      // 触发条件：符号类（. [ ' "）任意时刻都触发；
      // 字母/数字/下划线 输入时也触发（maybeComplete 内部会按 prefix.length>=2 控制是否真的弹出）
      if (ch === '.' || ch === '[' || ch === "'" || ch === '"' || ch === '(' || ch === ',' ||
          ch === '=' || ch === ' ' || /[A-Za-z0-9_\u4e00-\u9fa5]/.test(ch)) {
        maybeComplete(false);
      }
    });
    ta.addEventListener('blur', function() {
      setTimeout(function() {
        var box = $('dt-complete');
        if (box && box.matches(':hover')) return;
        hideComplete();
      }, 120);
    });
    ta.addEventListener('scroll', function() {
      syncGutter();
      if (DT.compOpen) hideComplete();
    });
    ta.addEventListener('keydown', function(e) {
      // 补全弹窗优先
      if (DT.compOpen) {
        if (e.key === 'ArrowDown') { e.preventDefault(); moveComplete(1); return; }
        if (e.key === 'ArrowUp') { e.preventDefault(); moveComplete(-1); return; }
        if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); acceptCompletion(DT.compIndex); return; }
        if (e.key === 'Escape') { e.preventDefault(); hideComplete(); return; }
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === ' ' || e.code === 'Space')) {
        e.preventDefault();
        maybeComplete(true);
        return;
      }
      // Ctrl+B：一键输入当前编辑器的参考结构模板
      if ((e.ctrlKey || e.metaKey) && (e.key === 'b' || e.key === 'B' || e.code === 'KeyB')) {
        e.preventDefault();
        hideComplete();
        dtFillRefTemplate();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        hideComplete();
        dtRun();
        return;
      }
      if (e.key === 'Tab' && !e.shiftKey) {
        var hasSel = ta.selectionStart !== ta.selectionEnd;
        var lstart = ta.value.lastIndexOf('\n', ta.selectionStart - 1) + 1;
        var lineHead = /^\s*$/.test(ta.value.slice(lstart, ta.selectionStart));
        if (!hasSel && !lineHead) {
          var ctx0 = completionContext();
          if (ctx0 && buildItems(ctx0).length) {
            e.preventDefault();
            maybeComplete(true);
            if (DT.compOpen && DT.compItems.length === 1) acceptCompletion(0);
            return;
          }
        }
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        if (e.shiftKey) {
          var s = ta.selectionStart;
          var lineStart = ta.value.lastIndexOf('\n', s - 1) + 1;
          var cut = ta.value.slice(lineStart, s).match(/^ {1,4}/);
          if (cut) {
            var n = cut[0].length;
            ta.value = ta.value.slice(0, lineStart) + ta.value.slice(lineStart + n);
            ta.selectionStart = ta.selectionEnd = s - n;
          }
        } else {
          var p = ta.selectionStart;
          ta.value = ta.value.slice(0, p) + '    ' + ta.value.slice(ta.selectionEnd);
          ta.selectionStart = ta.selectionEnd = p + 4;
        }
        syncGutter();
        return;
      }
      if (e.key === 'Enter') {
        var pos = ta.selectionStart;
        var before = ta.value.slice(0, pos);
        var line = before.slice(before.lastIndexOf('\n') + 1);
        var indent = (line.match(/^\s*/) || [''])[0];
        if (/:\s*$/.test(line)) indent += '    ';
        if (indent) {
          e.preventDefault();
          ta.value = before + '\n' + indent + ta.value.slice(ta.selectionEnd);
          ta.selectionStart = ta.selectionEnd = pos + 1 + indent.length;
          syncGutter();
        }
      }
    });
    // Ctrl+B 全局兜底：焦点不在编辑器时（比如刚点完 index.html 标签）也能一键填入模板
    if (!DT.keybBound) {
      DT.keybBound = true;
      document.addEventListener('keydown', function(e) {
        if (!(e.ctrlKey || e.metaKey)) return;
        if (e.key !== 'b' && e.key !== 'B' && e.code !== 'KeyB') return;
        var page = $('page-datatask');
        if (!page || page.classList.contains('hidden')) return;
        if (window.DataCourse && DataCourse.active && DataCourse.home) return;
        var ta2 = $('dt-code');
        if (!ta2 || !ta2.offsetParent) return;
        var ae = document.activeElement;
        if (ae === ta2) return; // 编辑器内的 keydown 已经处理
        if (ae && ae !== document.body &&
            (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.isContentEditable)) return;
        e.preventDefault();
        hideComplete();
        dtFillRefTemplate();
        try { ta2.focus({ preventScroll: true }); } catch (err) { try { ta2.focus(); } catch (e2) {} }
      });
    }
    refreshHighlight();
  }

  // ---------------------------------------------------------------- 随机实战（Catalog 驱动）

  var CHART_NAMES = { bar: '柱状图', line: '折线图', pie: '饼图', scatter: '散点图' };
  var RANDOM_TOL = 0.02;
  var RANDOM_LEVELS = ['基础', '入门', '中等', '困难'];
  var LEGACY_LEVEL = { '简单': '基础', '中等': '中等', '难': '困难' };
  var RANDOM_TYPES = ['全部', 'clean', 'prep', 'viz', 'flow'];

  function chartNames(list) {
    return (list || []).map(function(t) { return CHART_NAMES[t] || t; }).join(' / ');
  }

  // 表格类任务（数据清洗/数据预处理）：兼容旧错题里 kind === 'clean' 的记录
  function isTableMeta(meta) {
    return !!(meta && (meta.kind === 'table' || meta.kind === 'clean'));
  }

  // ---------------------------------------------------------------- 编辑器文件标签（solution.py / index.html）

  var ECHARTS_CDN = 'https://cdn.jsdelivr.net/npm/echarts@5.5.0/dist/echarts.min.js';

  function isHtmlTab() {
    return (DT.mode === 'random' || DT.mode === 'lab') && DT.fileTab === 'html';
  }

  // ECharts 题 index.html 的最小骨架（数据来自 Python 算好的 result）
  function htmlSkeleton() {
    return [
      '<!DOCTYPE html>',
      '<html lang="zh-CN">',
      '<head>',
      '  <meta charset="UTF-8">',
      '  <title>图表</title>',
      '  <script src="' + ECHARTS_CDN + '"><\/script>',
      '</head>',
      '<body>',
      '  <div id="chart" style="width: 800px; height: 480px;"></div>',
      '  <script>',
      '    // Python 侧算好的 result 已注入为 window.RESULT：{ columns: [...], rows: [[...], ...] }',
      '    const cols = window.RESULT.columns;',
      '    const rows = window.RESULT.rows;',
      '    const col = (name) => rows.map((r) => r[cols.indexOf(name)]);',
      '',
      "    const chart = echarts.init(document.getElementById('chart'));",
      '    const option = {',
      '      // 在这里写 ECharts option（xAxis / yAxis / series ...）',
      '    };',
      '    chart.setOption(option);',
      "    window.addEventListener('resize', () => chart.resize());",
      '  <\/script>',
      '</body>',
      '</html>',
      ''
    ].join('\n');
  }

  function isSkeletonHtml(html) {
    return String(html || '').trim() === htmlSkeleton().trim();
  }

  // index.html 参考结构：空 / 还是骨架且未聚焦时灰色显示（可照着敲），Ctrl+B 一键填入
  function htmlRefTemplate() {
    return [
      '<!DOCTYPE html>',
      '<html lang="zh-CN">',
      '<head>',
      '  <meta charset="UTF-8">',
      '  <title>图表</title>',
      '  <script src="' + ECHARTS_CDN + '"><\/script>',
      '</head>',
      '<body>',
      '  <div id="chart" style="width: 800px; height: 480px;"></div>',
      '  <script>',
      '    // 参考结构（点击或开始输入后消失；Ctrl+B 一键填入模板）',
      '    // solution.py 里名为 result 的 DataFrame 会注入成 window.RESULT = { columns, rows }',
      '    const cols = window.RESULT.columns;',
      '    const rows = window.RESULT.rows;',
      "    const col = (name) => rows.map((r) => r[cols.indexOf(name)]);",
      '',
      "    const chart = echarts.init(document.getElementById('chart'));",
      '    const option = {',
      "      title: { text: '标题' },",
      "      tooltip: { trigger: 'axis' },          // 饼图 / 散点用 'item'",
      "      legend: { data: ['系列名'] },",
      "      xAxis: { type: 'category', data: col('分类列') },  // 饼图不需要 xAxis / yAxis",
      "      yAxis: { type: 'value' },              // 双 Y 轴写成 [{ type: 'value' }, { type: 'value' }]",
      "      series: [{ type: 'bar', name: '系列名', data: col('数值列') }]  // line / pie / scatter",
      '    };',
      '    chart.setOption(option);',
      "    window.addEventListener('resize', () => chart.resize());",
      '  <\/script>',
      '</body>',
      '</html>',
      ''
    ].join('\n');
  }

  // pyecharts 最终生成的网页代码（只读对照）
  function htmlFromOption(option) {
    var opt = '{}';
    try { opt = JSON.stringify(option, null, 2); } catch (e) {}
    return [
      '<!DOCTYPE html>',
      '<html lang="zh-CN">',
      '<head>',
      '  <meta charset="UTF-8">',
      '  <title>图表</title>',
      '  <script src="' + ECHARTS_CDN + '"><\/script>',
      '</head>',
      '<body>',
      '  <!-- 等价于 pyecharts 的 chart.render() 生成的页面 -->',
      '  <div id="chart" style="width: 800px; height: 480px;"></div>',
      '  <script>',
      "    const chart = echarts.init(document.getElementById('chart'));",
      '    const option = ' + opt + ';',
      '    chart.setOption(option);',
      "    window.addEventListener('resize', () => chart.resize());",
      '  <\/script>',
      '</body>',
      '</html>',
      ''
    ].join('\n');
  }

  // 实验室自由模式：默认双文件（solution.py + index.html）；solution.py 里 import pyecharts 时收起 index.html
  function codeImportsPyecharts(code) {
    return /(^|\n)[ \t]*(import\s+pyecharts|from\s+pyecharts)/.test(String(code || ''));
  }

  function labPySource() {
    var ta = $('dt-code');
    if (DT.fileTab === 'py' && ta) return ta.value || '';
    return (DT.fileBuf && DT.fileBuf.py) || '';
  }

  function syncLabHtmlMode() {
    if (DT.mode !== 'lab' || !DT.labDual) return;
    if (window.DataCourse && DataCourse.active) return;
    var want = !codeImportsPyecharts(labPySource());
    if (DT.htmlMode === want) return;
    var ta = $('dt-code');
    if (!want && DT.fileTab === 'html' && ta) {
      DT.fileBuf.html = ta.value;
      DT.fileTab = 'py';
      ta.value = DT.fileBuf.py || '';
      DT.hlKey = null;
      syncGutter();
      hideComplete();
      refreshHighlight();
      setSaveState(true);
    }
    DT.htmlMode = want;
  }

  function applyFileTabUI() {
    syncLabHtmlMode();
    var ta = $('dt-code');
    var tabPy = $('dt-ftab-py');
    var tabHtml = $('dt-ftab-html');
    var lang = $('dt-lang');
    var hasHtml = (DT.mode === 'random' || DT.mode === 'lab') && (DT.htmlMode || DT.htmlReadonly);
    if (tabPy) {
      tabPy.classList.remove('hidden');
      tabPy.classList.toggle('active', !hasHtml || DT.fileTab === 'py');
    }
    if (tabHtml) {
      tabHtml.classList.toggle('hidden', !hasHtml);
      tabHtml.classList.toggle('active', hasHtml && DT.fileTab === 'html');
    }
    if (lang) lang.textContent = DT.fileTab === 'html' ? 'HTML' : 'Python';
    if (ta) {
      ta.readOnly = DT.fileTab === 'html' && DT.htmlReadonly;
      ta.classList.toggle('dt-code-readonly', ta.readOnly);
      ta.placeholder = DT.fileTab === 'html' ? '' : '# 在这里写 pandas 代码，Ctrl+Enter 运行';
    }
  }

  window.dtSwitchFile = function(tab) {
    if (DT.mode !== 'random' && DT.mode !== 'lab') return;
    var hasHtml = DT.htmlMode || DT.htmlReadonly;
    if (tab === 'html' && !hasHtml) return;
    if (tab === DT.fileTab) return;
    var ta = $('dt-code');
    if (!ta) return;
    DT.fileBuf[DT.fileTab] = ta.value;
    DT.fileTab = tab;
    ta.value = DT.fileBuf[tab] || '';
    DT.hlKey = null;
    syncGutter();
    hideComplete();
    applyFileTabUI();
    refreshHighlight();
    setSaveState(true);
  };

  // 新题渲染时初始化文件标签：ECharts 题 index.html 可编辑；pyecharts 题 index.html 只读对照
  function setupFileTabs(built) {
    var meta = (built && built.meta) || {};
    var spec = (built && built.spec) || {};
    var isChart = !!(meta.allowed && meta.allowed.length);
    DT.fileTab = 'py';
    DT.labDual = false;
    DT.fileBuf = { py: '', html: '' };
    // 散点（relation）题仍在 Python 里交付 option，不启用 index.html 模式
    var isScatterPy = spec.intent === 'relation';
    DT.htmlMode = !!(isChart && spec.lib !== 'pyecharts' && !isScatterPy);
    DT.htmlReadonly = !!(isChart && spec.lib === 'pyecharts');
    DT.htmlSolution = '';
    DT.htmlWarn = '';
    if (DT.htmlMode) DT.fileBuf.html = htmlSkeleton();
    else if (DT.htmlReadonly) DT.fileBuf.html = '<!-- 运行后这里会显示 pyecharts 生成的网页代码（只读对照） -->\n';
    applyFileTabUI();
  }

  // 把 index.html 放进沙盒 iframe 执行：注入 echarts 桩 + window.RESULT，捕获 setOption 的 option
  function runHtmlChart(html, resultData) {
    return new Promise(function(resolve) {
      var iframe = document.createElement('iframe');
      iframe.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden';
      iframe.setAttribute('sandbox', 'allow-scripts');
      var json = JSON.stringify(resultData || { columns: [], rows: [] }).replace(/</g, '\\u003c');
      var stub = '<script>(function(){' +
        'var post=function(o){try{window.parent.postMessage({__dtEcharts:1,option:o},"*");}catch(e){window.parent.postMessage({__dtEcharts:1,error:String(e)},"*");}};' +
        'window.echarts={init:function(){return {setOption:function(o){post(JSON.parse(JSON.stringify(o)));},resize:function(){},dispose:function(){},on:function(){},clear:function(){}};},registerMap:function(){},graphic:{}};' +
        'window.RESULT=' + json + ';' +
        '})();<\/script>';
      var body = String(html || '').replace(/<script[^>]*src=["'][^"']*echarts[^"']*["'][^>]*>\s*<\/script>/gi, '');
      if (/<head[^>]*>/i.test(body)) body = body.replace(/<head[^>]*>/i, function(m) { return m + stub; });
      else body = stub + body;
      var done = false;
      function cleanup() {
        done = true;
        window.removeEventListener('message', onMsg);
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }
      function onMsg(ev) {
        if (done || !ev.data || ev.data.__dtEcharts !== 1) return;
        cleanup();
        resolve(ev.data.error ? null : (ev.data.option || null));
      }
      window.addEventListener('message', onMsg);
      setTimeout(function() { if (!done) { cleanup(); resolve(null); } }, 2500);
      iframe.srcdoc = body;
      document.body.appendChild(iframe);
    });
  }

  function randomChecks(meta) {
    if (isTableMeta(meta)) {
      return [
        { id: 'c1', desc: 'result 的列名与列顺序与参考一致' },
        { id: 'c2', desc: '行数与参考一致' },
        { id: 'c3', desc: '处理后的数据与参考一致（数值容差 0.02）' },
        { id: 'c4', desc: '各列缺失值数量与参考一致' },
        { id: 'c5', desc: '数值列合计与参考一致' }
      ];
    }
    var list = [
      { id: 'c1', desc: '生成了 result（DataFrame），列与参考一致' },
      { id: 'c2', desc: '数据计算正确（数值容差 0.02）' },
      { id: 'c3', desc: '图表类型符合需求' },
      { id: 'c4', desc: 'X 轴 / 类别与结果对应' },
      { id: 'c5', desc: '数据系列与结果对应' }
    ];
    // 附加题（dataZoom 拖动预览）：追加第 6 项检查
    if (DT.spec && DT.spec.extra === 'zoom') {
      list.push({ id: 'c6', desc: '附加：图表已加 dataZoom，支持拖动预览' });
    }
    return list;
  }

  var lastRandomAt = 0;

  function newRandomTask() {
    // 防抖：避免卡片点击与键盘事件同时触发导致进题即被换掉
    var now = Date.now();
    if (now - lastRandomAt < 400) return;
    lastRandomAt = now;
    if (typeof window.DTBuildSpec !== 'function') {
      failMessage('生成器未加载（data/datatask/catalog.js）');
      return;
    }
    if (!DT.level) {
      try { DT.level = localStorage.getItem('dtLevelChoice') || '基础'; } catch (e) { DT.level = '基础'; }
      DT.level = LEGACY_LEVEL[DT.level] || DT.level;
      if (RANDOM_LEVELS.indexOf(DT.level) < 0) DT.level = '基础';
    }
    if (DT.type == null) {
      try { DT.type = localStorage.getItem('dtTypeChoice') || '全部'; } catch (e) { DT.type = '全部'; }
      if (RANDOM_TYPES.indexOf(DT.type) < 0) DT.type = '全部';
    }
    var built = window.DTBuildSpec(DT.level, DT.type === '全部' ? null : DT.type);
    DT.spec = built.spec;
    DT.meta = built.meta;
    DT.expected = null;
    DT.execCount = 0;
    DT.errorLine = null;
    DT.failCount = 0;
    DT.solved = false;

    renderRandomShell(built);

    ensureWorker().then(function() {
      DT.onGenResult = handleGenResult;
      DT.genToken = (DT.genToken || 0) + 1;
      DT.lastGenMsg = {
        type: 'gen', spec: built.spec, files: built.meta.files, token: DT.genToken
      };
      DT.genTries = 0;
      DT.worker.postMessage(DT.lastGenMsg);
    }).catch(function() {});
  }

  // 标题栏难度切换：只生成所选档位的题目
  function updateLevelSeg() {
    var seg = $('dt-level-seg');
    if (!seg) return;
    var btns = seg.querySelectorAll('.dt-level-btn');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('active', btns[i].getAttribute('data-level') === DT.level);
    }
  }

  function updateTypeSeg() {
    var sel = $('dt-type-sel');
    if (sel) sel.value = DT.type || '全部';
  }

  window.dtSetLevel = function(level) {
    if (RANDOM_LEVELS.indexOf(level) < 0) return;
    DT.level = level;
    try { localStorage.setItem('dtLevelChoice', level); } catch (e) {}
    updateLevelSeg();
    lastRandomAt = 0;
    newRandomTask();
  };

  window.dtSetType = function(type) {
    if (RANDOM_TYPES.indexOf(type) < 0) type = '全部';
    DT.type = type;
    try { localStorage.setItem('dtTypeChoice', type); } catch (e) {}
    updateTypeSeg();
    lastRandomAt = 0;
    newRandomTask();
  };

  function renderRandomShell(built) {
    var meta = built.meta;
    var page = $('page-datatask');
    if (page) { page.classList.add('dt-random-mode'); page.classList.remove('dt-lab-mode'); }
    setLabInfoVisibility(false);
    updateLevelSeg();
    updateTypeSeg();
    var intentLabel = meta.typeLabel ||
      ((window.DT_CATALOG && window.DT_CATALOG.intents[built.spec.intent])
        ? window.DT_CATALOG.intents[built.spec.intent].label : built.spec.intent);
    DT.intentLabel = intentLabel;

    var goalHeadR = $('dt-goal-head');
    if (goalHeadR) goalHeadR.textContent = '任务说明';
    $('dt-title').textContent = '随机实战 · ' + intentLabel;
    $('dt-sub').textContent = '随机生成 · ' + meta.difficulty + ' · 正在计算参考结果…';
    $('dt-steps').innerHTML =
      '<span class="dt-step active"><i>R</i><b>' + esc(intentLabel) + '</b></span>' +
      '<span class="dt-step" role="button" tabindex="0" onclick="dtNewRandom()"><i>↻</i><b>换一题</b></span>';

    var orderNote = meta.ordered ? '结果需按需求中指定的顺序排列。' : '行的顺序不限。';
    var vizNote = (meta.allowed && meta.allowed.length)
      ? '允许的图表类型：' + chartNames(meta.allowed) + '。' + orderNote
      : '本题不需要画图，只需交付处理后的完整表 result。';
    if (meta.allowed && meta.allowed.length) {
      if (built.spec && built.spec.lib !== 'pyecharts') {
        vizNote += (built.spec.intent === 'relation')
          ? '（result 与 option 都写在 solution.py 里）'
          : '（result 在 solution.py 里算，图表在 index.html 里用 ECharts 画，数据通过 window.RESULT 取）';
      } else {
        vizNote += '（图表在 solution.py 里用 pyecharts 画；切到 index.html 可看它生成的网页代码）';
      }
    }
    $('dt-goal').innerHTML = '<p>' + esc(meta.title).replace(/\n/g, '<br>') + '</p>' +
      '<p>' + esc(vizNote) + '</p>';
    $('dt-outputs').innerHTML = (meta.outputs || []).map(function(d) {
      var i = d.indexOf('：');
      var name = i > 0 ? d.slice(0, i) : '';
      var desc = i > 0 ? d.slice(i + 1) : d;
      return '<div class="dt-output-item"><code>' + esc(name) + '</code>' +
        '<span>' + esc(desc) + '</span></div>';
    }).join('');
    $('dt-files').innerHTML = fileChipsHtml(meta.files || []);

    DT.currentFiles = meta.files || [];
    setupFileTabs(built);
    $('dt-code').value = '';
    syncGutter();
    setSaveState(true);
    setRunState('');
    hideComplete();
    restoreCompletions('__random__');
    renderVars();
    refreshHighlight();
    if (DT.worker && DT.ready) DT.worker.postMessage({ type: 'reset-ns' });

    $('dt-col-search').value = '';
    loadPreview(DT.currentFiles);

    if ($('dt-check-meta')) $('dt-check-meta').textContent = '0 / ' + randomChecks(meta).length;
    if ($('dt-checks')) {
      $('dt-checks').innerHTML = randomChecks(meta).map(function(c) {
        return '<div class="dt-check" data-check="' + c.id + '">' +
          '<span class="dt-check-icon">○</span><span class="dt-check-desc">' + esc(c.desc) + '</span></div>';
      }).join('');
    }

    $('dt-result-head').textContent = 'result';
    $('dt-out-table').innerHTML = '<div class="dt-empty">运行后显示 result 的前若干行</div>';
    $('dt-out-meta').textContent = 'Out [ ]';
    $('dt-stdout').textContent = '';
    $('dt-error').classList.add('hidden');
    $('dt-error').textContent = '';
    $('dt-jump-btn').classList.add('hidden');
    $('dt-diag').open = false;
    clearChart();
    window.dtSwitchOut('table');
    if (isTableMeta(meta)) {
      $('dt-chart').innerHTML = '<div class="dt-empty">本题不需要图表，交付处理后的 result 即可</div>';
    }
    $('dt-footer-status').textContent = '随机实战 · 本次已完成 ' + DT.randomSolved + ' 题';

    DT.failCount = 0;
    DT.solved = false;
    DT.solution = '';
    DT.apis = [];
    DT.exercise = '';
    resetStepTeach();
    if ($('dt-sol-code')) {
      $('dt-sol-code').classList.add('hidden');
      $('dt-sol-code').textContent = '';
    }
    updateSolPanel();
  }

  function handleGenResult(payload) {
    if (!payload.ok) {
      if ((DT.genTries || 0) < 2 && DT.lastGenMsg && DT.worker) {
        DT.genTries = (DT.genTries || 0) + 1;
        $('dt-sub').textContent = '参考结果生成中…（第 ' + DT.genTries + ' 次重试）';
        setTimeout(function() { DT.worker.postMessage(DT.lastGenMsg); }, 800);
        return;
      }
      DT.expected = null;
      var why = (payload.error && payload.error.message) ? payload.error.message.slice(0, 80) : '未知错误';
      $('dt-sub').textContent = '参考结果生成失败：' + why;
      setRunState('✗ 参考解执行失败', 'fail');
      showError(payload.error || { message: '参考解执行失败' });
      return;
    }
    DT.genTries = 0;
    DT.expected = payload;
    DT.solution = payload.solution || '';
    DT.htmlSolution = payload.html_solution || '';
    DT.apis = payload.apis || [];
    DT.exercise = payload.exercise || '';
    DT.stepInfo = payload.step_info || null;
    if (DT.mode === 'random' && DT.htmlReadonly && payload.chart) {
      DT.fileBuf.html = htmlFromOption(payload.chart);
      if (DT.fileTab === 'html') $('dt-code').value = DT.fileBuf.html;
    }
    updateSolPanel();
    var diff = DT.meta ? DT.meta.difficulty : '';
    var expRows = payload.rowCount != null ? payload.rowCount : ((payload.rows || []).length);
    $('dt-sub').textContent = '随机生成 · ' + diff + ' · 参考结果已就绪（' + expRows + ' 行）';
    setRunState('参考结果已就绪', 'ok');
  }

  function approxEqual(a, b) {
    if (typeof b === 'number') {
      return typeof a === 'number' && Math.abs(a - b) <= RANDOM_TOL;
    }
    return String(a) === String(b);
  }

  function rowsMatch(actual, expected, ordered) {
    if (!actual || !expected || actual.length !== expected.length) {
      return { ok: false, detail: '行数不一致：期望 ' + (expected ? expected.length : 0) + ' 行，实际 ' + (actual ? actual.length : 0) + ' 行' };
    }
    var a = actual.map(function(r) { return r.slice(); });
    var e = expected.map(function(r) { return r.slice(); });
    if (!ordered) {
      var key = function(r) { return String(r[0]); };
      a.sort(function(x, y) { return key(x) < key(y) ? -1 : key(x) > key(y) ? 1 : 0; });
      e.sort(function(x, y) { return key(x) < key(y) ? -1 : key(x) > key(y) ? 1 : 0; });
    }
    for (var i = 0; i < e.length; i++) {
      for (var j = 0; j < e[i].length; j++) {
        if (!approxEqual(a[i][j], e[i][j])) {
          return {
            ok: false,
            detail: '第 ' + (i + 1) + ' 行第 ' + (j + 1) + ' 列：期望 ' + e[i][j] + '，实际 ' + JSON.stringify(a[i][j])
          };
        }
      }
    }
    return { ok: true, detail: '' };
  }

  function seriesList(option) {
    var s = option && option.series;
    return Array.isArray(s) ? s : (s ? [s] : []);
  }

  function axisList(axis) {
    var ax = Array.isArray(axis) ? axis[0] : axis;
    return (ax && ax.data) || [];
  }

  function chartNum(v) {
    if (typeof v === 'number') return v;
    if (v && typeof v === 'object' && typeof v.value === 'number') return v.value;
    if (typeof v === 'string' && v.trim() !== '' && !isNaN(Number(v))) return Number(v);
    return v;
  }

  // pyecharts 会把 x 轴取值拼进 data（[x, y] / [x, y1, y2]），这里统一还原成数值
  function seriesValue(v) {
    if (Array.isArray(v)) return v.length ? chartNum(v[v.length - 1]) : null;
    return chartNum(v);
  }

  function scatterPoint(v) {
    if (!Array.isArray(v)) return v;
    if (v.length >= 3) return [chartNum(v[v.length - 2]), chartNum(v[v.length - 1])];
    return v.map(chartNum);
  }

  // 把交付的图表统一成 {type, x, series, data}，同时兼容原生 option 与 pyecharts 的 dump_options()
  function canonicalChart(option) {
    if (!option) return null;
    var raw = seriesList(option);
    var series = raw.map(function(s) {
      return {
        name: s && s.name != null ? String(s.name) : '',
        type: s && s.type,
        data: ((s && s.data) || []).map(seriesValue)
      };
    });
    var type = option.type || (raw[0] && raw[0].type) || '';
    if (type === 'pie') {
      // 参考答案的饼图数据在顶层 data，交付的 option / dump_options 在 series[0].data
      var items = Array.isArray(option.data) ? option.data : ((raw[0] && raw[0].data) || []);
      return {
        type: 'pie',
        data: items.map(function(it) {
          return {
            name: it && it.name != null ? String(it.name) : '',
            value: chartNum(it && it.value)
          };
        })
      };
    }
    if (type === 'scatter') {
      var pts = Array.isArray(option.data) ? option.data : ((raw[0] && raw[0].data) || []);
      return { type: 'scatter', data: pts.map(scatterPoint) };
    }
    var xs = option.x ? option.x : axisList(option.xAxis);
    return {
      type: type,
      x: xs.map(function(v) { return String(v); }),
      series: series
    };
  }

  function judgeRandom(payload) {
    var exp = DT.expected;
    var meta = DT.meta || {};
    var verdicts = {};

    if (!exp) {
      randomChecks(meta).forEach(function(c) { verdicts[c.id] = { ok: false, detail: '参考结果未就绪，请稍候重试' }; });
    } else if (isTableMeta(meta)) {
      var cc = payload.cleanCheck || {};
      randomChecks(meta).forEach(function(c) {
        if (cc.error) {
          verdicts[c.id] = { ok: false, detail: '表格比对失败：' + cc.error };
          return;
        }
        var v = cc[c.id];
        verdicts[c.id] = v ? { ok: !!v.ok, detail: v.detail || '' } : { ok: false, detail: '未拿到比对结果，请重新运行' };
      });
    } else {
      var cols = (payload.preview && payload.preview.columns) || [];
      var colOk = cols.length === exp.columns.length && cols.every(function(c, i) { return c === exp.columns[i]; });
      var colDetail = '';
      if (colOk) {
        verdicts.c1 = { ok: true, detail: '' };
      } else if (payload.preview && payload.rows && exp.rows && cols.length === exp.columns.length) {
        // 列名不同但结构与数值验算一致 → 放行（清洗题不适用）
        var semRows = rowsMatch(payload.rows, exp.rows, !!meta.ordered);
        if (semRows.ok) {
          colDetail = '列名与参考不同（实际 [' + cols.join(', ') + ']，参考 [' + exp.columns.join(', ') + ']），但结构与数值验算一致，已通过';
          verdicts.c1 = { ok: true, detail: colDetail };
        } else {
          verdicts.c1 = { ok: false, detail: '列不一致：期望 [' + exp.columns.join(', ') + ']，实际 [' + cols.join(', ') + ']' };
        }
      } else {
        verdicts.c1 = { ok: false, detail: payload.preview
          ? '列不一致：期望 [' + exp.columns.join(', ') + ']，实际 [' + cols.join(', ') + ']'
          : '没有找到变量 result（需要把最终表格保存为名为 result 的 DataFrame）' };
      }

      verdicts.c2 = rowsMatch(payload.rows, exp.rows, !!meta.ordered);

      var option = canonicalChart(payload.chart);
      var allowed = meta.allowed || [];
      var series = (option && option.series) || [];
      var type = option && option.type;
      verdicts.c3 = (option && type && allowed.indexOf(type) >= 0)
        ? { ok: true, detail: '' }
        : { ok: false, detail: '图表类型需要是 ' + allowed.join(' / ') + '，实际 ' + JSON.stringify(type || null) };

      var expChart = canonicalChart(exp.chart) || {};
      if (expChart.type === 'pie') {
        var want = expChart.data || [];
        var got = (option && option.data) || [];
        var gotMap = {};
        got.forEach(function(d) { if (d && d.name != null) gotMap[String(d.name)] = d.value; });
        var missing = want.filter(function(d) { return gotMap[String(d.name)] === undefined; });
        verdicts.c4 = missing.length
          ? { ok: false, detail: '饼图缺少类别：' + missing.map(function(d) { return d.name; }).join('、') }
          : { ok: true, detail: '' };
        var bad = want.filter(function(d) { return !approxEqual(gotMap[String(d.name)], d.value); });
        verdicts.c5 = bad.length
          ? { ok: false, detail: '「' + bad[0].name + '」数值：期望 ' + bad[0].value + '，实际 ' + JSON.stringify(gotMap[String(bad[0].name)]) }
          : { ok: true, detail: '' };
      } else if (expChart.type === 'scatter') {
        var ptsWant = (expChart.data || []).slice().sort(function(a, b) { return a[0] - b[0] || a[1] - b[1]; });
        var ptsGot = ((option && option.data) || []).slice().sort(function(a, b) { return a[0] - b[0] || a[1] - b[1]; });
        var same = ptsWant.length === ptsGot.length && ptsWant.every(function(p, i) {
          return approxEqual(ptsGot[i] && ptsGot[i][0], p[0]) && approxEqual(ptsGot[i] && ptsGot[i][1], p[1]);
        });
        verdicts.c4 = same ? { ok: true, detail: '' } : { ok: false, detail: '散点与参考不一致（点数量或坐标不同）' };
        verdicts.c5 = same ? { ok: true, detail: '' } : { ok: false, detail: '系列数据与结果不对应' };
      } else {
        var xw = expChart.x || [];
        var xg = (option && option.x) || [];
        verdicts.c4 = (xg.length === xw.length && xw.every(function(v, i) { return String(xg[i]) === String(v); }))
          ? { ok: true, detail: '' }
          : { ok: false, detail: 'X 轴与参考不一致' };

        var wantSeries = expChart.series || [];
        var okSeries = series.length === wantSeries.length;
        var detail = '';
        if (!okSeries) {
          detail = '系列数量：期望 ' + wantSeries.length + '，实际 ' + series.length;
        } else {
          for (var si = 0; si < wantSeries.length && okSeries; si++) {
            var wd = wantSeries[si].data || [];
            var gd = (series[si] && series[si].data) || [];
            if (wd.length !== gd.length) {
              okSeries = false; detail = '第 ' + (si + 1) + ' 条系列长度：期望 ' + wd.length + '，实际 ' + gd.length;
            } else {
              for (var di = 0; di < wd.length; di++) {
                if (!approxEqual(gd[di], wd[di])) {
                  okSeries = false;
                  detail = '第 ' + (si + 1) + ' 条系列第 ' + (di + 1) + ' 个值：期望 ' + wd[di] + '，实际 ' + gd[di];
                  break;
                }
              }
            }
          }
        }
        verdicts.c5 = { ok: okSeries, detail: detail };
      }
    }

    // 附加题：dataZoom 拖动预览检查
    if (DT.spec && DT.spec.extra === 'zoom' && !isTableMeta(meta)) {
      var dz = (payload.chart && payload.chart.dataZoom) || null;
      var dzTypes = Array.isArray(dz)
        ? dz.map(function(d) { return d && d.type; }).filter(Boolean) : [];
      verdicts.c6 = (Array.isArray(dz) && dz.length && dzTypes.length)
        ? { ok: true, detail: '' }
        : { ok: false, detail: '缺少 dataZoom 配置：在 option（或 pyecharts set_global_opts）里加 dataZoom（slider / inside），支持拖动预览' };
    }

    var pass = 0;
    var checks = randomChecks(meta);
    var failedJ = [];
    checks.forEach(function(c) {
      var v = verdicts[c.id] || { ok: false, detail: '' };
      if (v.ok) pass++;
      else failedJ.push('· ' + c.desc + (v.detail ? '：' + v.detail : ''));
      updateCheck(c.id, v.ok, v.detail);
    });
    DT.lastJudgeFailed = failedJ;
    if ($('dt-check-meta')) $('dt-check-meta').textContent = pass + ' / ' + checks.length;

    if (pass === checks.length) {
      DT.randomSolved++;
      $('dt-footer-status').textContent = '随机实战 · 本次已完成 ' + DT.randomSolved + ' 题';
      $('dt-sub').textContent = '已完成本题 · 可点"换一题"继续';
    }
    return pass;
  }

  // ---------------------------------------------------------------- 运行

  function setRunning(on) {
    DT.running = on;
    var btn = $('dt-run');
    if (btn) {
      btn.disabled = on;
      btn.innerHTML = on ? '运行中…' : '运行 <kbd>Ctrl</kbd><kbd>Enter</kbd>';
    }
    if (on) setRunState('运行中…', 'running');
  }

  function dtRun() {
    if (DT.running) return;
    // 实验室自由模式：先按 solution.py 是否 import pyecharts 决定要不要 index.html（可能切回 py 标签，需在取 code 前）
    if (DT.mode === 'lab' && DT.labDual) applyFileTabUI();
    var isFree = DT.mode === 'random' || DT.mode === 'lab';
    var q = isFree ? null : DT.questions[DT.idx];
    if (!isFree && !q) return;
    var code = $('dt-code').value;
    var pyCode = code;
    var dualFile = DT.mode === 'random' || (DT.mode === 'lab' && (DT.htmlMode || DT.htmlReadonly));
    if (dualFile) {
      if (DT.fileTab === 'html') DT.fileBuf.html = code;
      else DT.fileBuf.py = code;
      pyCode = DT.fileBuf.py || '';
    }
    if (!pyCode.trim()) {
      clearChart();
      var cb0 = $('dt-chart');
      if (cb0) cb0.innerHTML = '<div class="dt-empty">当前运行未生成图表</div>';
      if (DT.mode === 'lab') {
        $('dt-result-head').textContent = '输出';
        $('dt-out-table').innerHTML = '<div class="dt-empty">还没有代码</div>';
        window.dtSwitchOut('table');
      }
      setRunState((dualFile && DT.htmlMode) ? '✗ 先在 solution.py 里算出 result' : '✗ 还没有代码', 'fail');
      return;
    }
    if (DT.saveTimer) { clearTimeout(DT.saveTimer); persistDraft(); }
    if (DT.varReconcileTimer) { clearTimeout(DT.varReconcileTimer); DT.varReconcileTimer = null; }
    reconcileRuntimeVars();

    $('dt-error').classList.add('hidden');
    $('dt-error').textContent = '';
    $('dt-jump-btn').classList.add('hidden');
    setRunning(true);
    setProgress('准备运行…', null);

    ensureWorker().then(function() {
      DT.onResult = function(payload) {
        if (DT.timer) { clearTimeout(DT.timer); DT.timer = null; }
        if ((DT.mode === 'random' || DT.mode === 'lab') && payload && payload.ok && (DT.htmlMode || DT.htmlReadonly)) {
          var htmlDraft = (DT.fileBuf.html || '').trim();
          if (DT.htmlMode && htmlDraft && !isSkeletonHtml(htmlDraft)) {
            setRunState('渲染 index.html…', 'running');
            var rdata = {
              columns: (payload.preview && payload.preview.columns) || [],
              rows: payload.rows || ((payload.preview && payload.preview.rows) || [])
            };
            runHtmlChart(DT.fileBuf.html, rdata).then(function(opt) {
              if (opt) {
                payload.chart = opt;
                payload.charts = [opt];
                DT.htmlWarn = '';
              } else {
                payload.chart = null;
                payload.charts = [];
                DT.htmlWarn = '没有从 index.html 拿到 option：请确认脚本里调用了 chart.setOption(option)';
              }
              setRunning(false);
              hideProgress();
              renderResult(payload);
              if (window.DataCourse && DataCourse.active) DataCourse.onResult(payload);
            });
            return;
          }
          // 实验室自由模式里 index.html 是可选的（骨架不算错）；随机实战 / 教材 HTML 步骤才要求写好
          var htmlRequired = DT.mode === 'random' || (window.DataCourse && DataCourse.active);
          if (DT.htmlMode && !DT.htmlWarn && htmlRequired) {
            DT.htmlWarn = 'index.html 还没写好：请在 index.html 里把 option 填好，并调用 chart.setOption(option)（数据从 window.RESULT 取）';
          }
          if (DT.htmlReadonly) {
            var optRead = payload.chart && typeof payload.chart === 'object' ? payload.chart : null;
            if (optRead) {
              DT.fileBuf.html = htmlFromOption(optRead);
              if (DT.fileTab === 'html') $('dt-code').value = DT.fileBuf.html;
            }
          }
        }
        setRunning(false);
        hideProgress();
        renderResult(payload);
        if (window.DataCourse && DataCourse.active) DataCourse.onResult(payload);
      };
      DT.timer = setTimeout(function() {
        DT.onResult = null;
        resetWorker();
        setRunning(false);
        hideProgress();
        ensureWorker().catch(function() {});
        setRunState('✗ 运行超时（>12s）', 'fail');
        failMessage('运行超时（超过 12 秒），运行环境已重启。请检查是否有死循环或超大数据量。');
      }, 12000);
      var runFiles = isFree
        ? (DT.currentFiles || [])
        : ((DT.currentFiles && DT.currentFiles.length) ? DT.currentFiles : (q ? (q.files || []) : []));
      DT.worker.postMessage({
        type: 'run',
        code: pyCode,
        files: runFiles,
        checks: (window.DataCourse && DataCourse.active) ? DataCourse.getPyChecks() : ((q && q.checks) || []),
        spec: DT.mode === 'random' ? (DT.spec || null) : null
      });
    }).catch(function(err) {
      if (DT.timer) { clearTimeout(DT.timer); DT.timer = null; }
      setRunning(false);
      hideProgress();
      if (DT.mode !== 'lab') noteTaskFail();
      if (DT.mode === 'random') updateSolPanel();
      failMessage('运行环境未就绪：' + (err.message || err));
    });
  }

  // ---------------------------------------------------------------- 参考解（三级解锁）

  function updateSolPanel() {
    var panel = $('dt-sol-panel');
    if (!panel) return;
    if (DT.mode !== 'random' || !DT.spec) { panel.classList.add('hidden'); return; }
    panel.classList.remove('hidden');
    var fails = DT.failCount || 0;
    var unlockAll = !!DT.solved || fails >= 3;
    $('dt-sol-blank').disabled = !unlockAll;
    $('dt-sol-full').disabled = !unlockAll;
    var meta;
    if (!DT.solution) meta = '参考解生成中…';
    else if (DT.solved) meta = '已全部解锁';
    else if (unlockAll) meta = '已连错 3 次 · 填空版与完整答案已解锁';
    else meta = '失败 ' + fails + ' 次 · 再失败 ' + (3 - fails) + ' 次解锁填空版与完整答案';
    $('dt-sol-meta').textContent = meta;
  }

  window.dtShowSolution = function(level) {
    var code = $('dt-sol-code');
    if (!code) return;
    var fillBtn = $('dt-sol-fill');
    if (fillBtn) fillBtn.classList.add('hidden');
    var text = '';
    if (level === 'api') {
      text = '本题关键 API：\n' + (DT.apis || []).join('   ');
      highlightInto(code, text);
    } else if (level === 'blank') {
      if (!DT.solved && (DT.failCount || 0) < 3) return;
      if (fillBtn) fillBtn.classList.remove('hidden');
      renderBlankSol(code, DT.exercise || '');
    } else {
      if (!DT.solved && (DT.failCount || 0) < 3) return;
      text = DT.solution || '（暂无参考解）';
      if (DT.htmlSolution) {
        text += '\n\n<!-- ===== index.html ===== -->\n' + DT.htmlSolution;
        code.textContent = text;
        code.classList.remove('hidden');
        return;
      }
      highlightInto(code, text);
    }
    code.classList.remove('hidden');
  };

  // 填空版面板：______ 静态虚线展示（填空操作在编辑器里进行）
  function renderBlankSol(el, exercise) {
    var parts = String(exercise || '').split('______');
    var ns = namespaceNames();
    var html = '';
    for (var i = 0; i < parts.length; i++) {
      html += highlightCode(parts[i], ns);
      if (i < parts.length - 1) html += '<span class="dt-blank-static">______</span>';
    }
    el.innerHTML = html + ' ';
    markFnTips(el);
  }

  // 填空版贴进编辑器：______ 原样进入 textarea，点击空位即可就地填写
  window.dtFillExercise = function() {
    var exercise = DT.exercise || '';
    if (!exercise) { failMessage('填空版尚未生成'); return; }
    if (DT.mode === 'random') {
      DT.fileBuf.py = exercise;
      if ((DT.htmlMode || DT.htmlReadonly) && DT.fileTab !== 'py') {
        DT.fileBuf[DT.fileTab] = $('dt-code').value;
        DT.fileTab = 'py';
        applyFileTabUI();
        DT.hlKey = null;
        refreshHighlight();
      }
    }
    $('dt-code').value = exercise;
    DT.hlKey = null;
    syncGutter();
    hideComplete();
    var solCode = $('dt-sol-code');
    if (solCode) solCode.classList.add('hidden');
    setRunState('已填入填空版（未提交）', 'ok');
    var editorCard = document.querySelector('.dt-editor-card');
    if (editorCard) editorCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  // 填空位不允许在 textarea 里直接改：光标落在空位内按编辑键时改弹输入框
  function editorBlankKey(e) {
    if (!DT.stepUnlocked || !(DT.blankRects || []).length) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var editing = e.key.length === 1 || e.key === 'Backspace' || e.key === 'Delete' || e.key === 'Enter';
    if (!editing) return;
    var ta = $('dt-code');
    if (!ta) return;
    var a = ta.selectionStart, b = ta.selectionEnd;
    var hit = null;
    (DT.blankRects || []).forEach(function(r) {
      if (hit) return;
      if (a === b) {
        if (e.key === 'Backspace') { if (a > r.start && a <= r.end) hit = r; }
        else if (e.key === 'Delete') { if (a >= r.start && a < r.end) hit = r; }
        else if (a >= r.start && a < r.end) hit = r;
      } else if (a < r.end && b > r.start) {
        hit = r;
      }
    });
    if (!hit) return;
    e.preventDefault();
    openBlankPopover(hit, ta, visualMap(ta.value));
  }

  // 编辑器内填空：点击 ______ 空位弹出输入框，Enter 把值替换进 textarea
  function editorBlankClick(e) {
    closeBlankPopover();
    if (!DT.stepUnlocked || !(DT.blankRects || []).length) return;
    var ta = $('dt-code');
    if (!ta) return;
    var mt = teachMetrics();
    var vm = visualMap(ta.value);
    var pt = visualHitPoint(e, vm, mt);
    if (!pt) return;
    var hit = null;
    (DT.blankRects || []).forEach(function(r) {
      if (r.line === pt.line && pt.col >= r.col && pt.col <= r.col + r.len) hit = r;
    });
    if (!hit) return;
    e.preventDefault();
    openBlankPopover(hit, ta, vm);
  }

  function openBlankPopover(rect, ta, vm) {
    closeBlankPopover();
    var wrap = document.querySelector('.dt-editor-wrap');
    if (!wrap) return;
    var mt = teachMetrics();
    var pop = document.createElement('div');
    pop.className = 'dt-blank-pop';
    var input = document.createElement('input');
    input.type = 'text';
    input.className = 'dt-blank-pop-input';
    input.placeholder = '填入空缺的代码';
    var tip = document.createElement('span');
    tip.className = 'dt-blank-pop-tip';
    tip.textContent = 'Enter 填入 · Esc 取消';
    pop.appendChild(input);
    pop.appendChild(tip);
    wrap.appendChild(pop);
    // 定位到空位所在视觉行的下一行，并夹在编辑器边界内
    var rs = vm.rowStarts[rect.line] || [0];
    var localRow = 0;
    for (var k = 1; k < rs.length; k++) {
      if (rs[k] <= rect.col) localRow = k; else break;
    }
    var startCol = rs[localRow] || 0;
    var startRow = vm.starts[rect.line] + localRow;
    var localX = (rect.col - startCol) * mt.charW;
    var mirror = $('dt-layout-mirror');
    if (mirror && vm.charRectAt) {
      var cr = vm.charRectAt(rect.line, rect.col);
      if (cr) localX = cr.left - mirror.getBoundingClientRect().left - mt.padLeft;
    }
    var left = (ta.offsetLeft || 0) + mt.padLeft + localX - ta.scrollLeft;
    var top = (ta.offsetTop || 0) + mt.padTop + (startRow + 1) * mt.lineH - ta.scrollTop;
    var pw = pop.offsetWidth, ph = pop.offsetHeight;
    pop.style.left = Math.max(8, Math.min(left, wrap.clientWidth - pw - 8)) + 'px';
    pop.style.top = Math.max(8, Math.min(top, wrap.clientHeight - ph - 8)) + 'px';
    DT.blankPop = { pop: pop, rect: rect, input: input };
    input.focus();
    input.addEventListener('keydown', function(e) {
      if (e.key === 'Enter') { e.preventDefault(); commitBlankPop(); }
      else if (e.key === 'Escape') { closeBlankPopover(); }
    });
    input.addEventListener('blur', function() {
      setTimeout(function() { closeBlankPopover(); }, 140);
    });
  }

  function commitBlankPop() {
    var bp = DT.blankPop;
    if (!bp) return;
    var ta = $('dt-code');
    var v = bp.input.value.trim();
    if (ta && v && v !== '______') {
      ta.value = ta.value.slice(0, bp.rect.start) + v + ta.value.slice(bp.rect.end);
      DT.hlKey = null;
      syncGutter();
      hideComplete();
      setSaveState(false);
      setRunState('已填入 1 处空（未提交）', 'ok');
    }
    closeBlankPopover();
  }

  function closeBlankPopover() {
    var bp = DT.blankPop;
    if (!bp) return;
    DT.blankPop = null;
    if (bp.pop && bp.pop.parentNode) bp.pop.parentNode.removeChild(bp.pop);
  }

  // ---------------------------------------------------------------- 错题本（数据实战）
  var DT_WRONG_SOURCE = '数据实战';

  function datataskFailKey() {
    if (DT.mode === 'random') {
      return DT_WRONG_SOURCE + '::R:' + ((DT.spec && DT.spec.hash) || 'unknown');
    }
    var q = DT.questions && DT.questions[DT.idx];
    var id = (q && q.id) || String(DT.idx || 0);
    return DT_WRONG_SOURCE + '::F:' + id;
  }

  function getWrongBookForDatatask() {
    if (typeof window.getTargetWB === 'function') return window.getTargetWB();
    if (window.S && window.S.wrongBooks) {
      if (window.S.currentWrongBookId && window.S.wrongBooks[window.S.currentWrongBookId]) {
        return window.S.wrongBooks[window.S.currentWrongBookId];
      }
      var ids = Object.keys(window.S.wrongBooks);
      if (ids.length) return window.S.wrongBooks[ids[0]];
    }
    return null;
  }

  function refreshWrongBookUI() {
    try { if (typeof window.renderWrongBookChips === 'function') window.renderWrongBookChips(); } catch (e) {}
    try { if (typeof window.updateWrongBookCardText === 'function') window.updateWrongBookCardText(); } catch (e) {}
  }

  function buildDatataskWrongItem() {
    var q = DT.mode === 'fixed' ? (DT.questions && DT.questions[DT.idx]) : null;
    var meta = DT.mode === 'random' ? (DT.meta || {}) : {
      title: q ? (q.title || q.goal || '') : '',
      files: q ? (q.files || []) : [],
      outputs: (q && q.outputs) || [],
      allowed: [],
      difficulty: q ? (q.level || '') : ''
    };
    var seq = datataskFailKey().split('::').slice(1).join('::');
    return {
      type: 'datatask',
      source: DT_WRONG_SOURCE,
      sequence: seq,
      chapter: DT.mode === 'random' ? '随机实战' : '数据实战 Demo',
      difficulty: meta.difficulty || '',
      question: meta.title || (q ? (q.title || '') : ''),
      title: meta.title || (q ? (q.title || '') : ''),
      goal: q ? (q.goal || meta.title || '') : (meta.title || ''),
      files: meta.files || [],
      allowed: meta.allowed || [],
      lib: DT.spec ? (DT.spec.lib || null) : null,
      spec: DT.mode === 'random' ? DT.spec : null,
      meta: DT.mode === 'random' ? meta : null,
      fixedId: q ? q.id : null,
      code: $('dt-code') ? $('dt-code').value : '',
      answer: {
        solution: (DT.mode === 'random' ? DT.solution : (q && q.solution)) || '',
        exercise: (DT.mode === 'random' ? (DT.exercise || '') : '')
      },
      failCount: DT.failCount || 0
    };
  }

  function upsertDatataskWrong() {
    var wb = getWrongBookForDatatask();
    if (!wb) return;
    wb.temp = wb.temp || {};
    var key = datataskFailKey();
    var prev = wb.temp[key] || {};
    var item = buildDatataskWrongItem();
    item.addedAt = prev.addedAt || Date.now();
    wb.temp[key] = item;
    if (typeof window.saveWrongBooks === 'function') window.saveWrongBooks();
    refreshWrongBookUI();
  }

  function removeDatataskWrongByKey(wbId, key) {
    if (!window.S || !window.S.wrongBooks) return;
    var wb = wbId ? window.S.wrongBooks[wbId] : getWrongBookForDatatask();
    if (!wb) return;
    var removed = false;
    if (wb.temp && wb.temp[key]) { delete wb.temp[key]; removed = true; }
    if (wb.long && wb.long[key]) { delete wb.long[key]; removed = true; }
    if (removed) {
      if (typeof window.saveWrongBooks === 'function') window.saveWrongBooks();
      refreshWrongBookUI();
    }
  }

  function noteTaskFail() {
    DT.failCount = (DT.failCount || 0) + 1;
    if (DT.failCount >= 3) {
      upsertDatataskWrong();
    } else if (DT.redoWrong && window.S && window.S.wrongBooks) {
      // 错题本重做时失败：更新该条记录的代码与失败次数
      var wbR = window.S.wrongBooks[DT.redoWrong.wbId];
      var storeR = wbR && (wbR[DT.redoWrong.cat] || wbR.temp);
      var prevR = storeR && storeR[DT.redoWrong.key];
      if (prevR && prevR.type === 'datatask') {
        prevR.code = $('dt-code') ? $('dt-code').value : prevR.code;
        prevR.failCount = (prevR.failCount || 0) + 1;
        if (typeof window.saveWrongBooks === 'function') window.saveWrongBooks();
      }
    }
  }

  function markTaskSolved() {
    // 通过后从错题本移出（普通练习与错题本重做都移出）
    if (DT.redoWrong) {
      removeDatataskWrongByKey(DT.redoWrong.wbId, DT.redoWrong.key);
      DT.redoWrong = null;
    }
    removeDatataskWrongByKey(null, datataskFailKey());
  }

  function openDatataskWrongItem(item, key, cat, wbId) {
    DT.redoWrong = { wbId: wbId, key: key, cat: cat || 'temp' };
    DT.mode = item.spec ? 'random' : 'fixed';
    if (typeof window.wbCloseDetail === 'function') window.wbCloseDetail();
    document.body.classList.add('dt-open');
    if (typeof window.show === 'function') window.show('page-datatask');
    if (!DT.editorReady) { initEditor(); DT.editorReady = true; }
    if (DT.mode === 'random') {
      DT.spec = item.spec;
      DT.meta = item.meta;
      DT.expected = null;
      DT.execCount = 0;
      DT.errorLine = null;
      DT.failCount = 0;
      DT.solved = false;
      renderRandomShell({ spec: item.spec, meta: item.meta });
      var code = item.code || '';
      DT.fileBuf.py = code;
      $('dt-code').value = code;
      DT.hlKey = null;
      syncGutter();
      setSaveState(true);
      ensureWorker().then(function() {
        DT.onGenResult = handleGenResult;
        DT.genToken = (DT.genToken || 0) + 1;
        DT.lastGenMsg = {
          type: 'gen', spec: item.spec,
          files: (item.meta && item.meta.files) || item.files || [],
          token: DT.genToken
        };
        DT.genTries = 0;
        DT.worker.postMessage(DT.lastGenMsg);
      }).catch(function() {});
    } else {
      resetStepTeach();
      var openFixed = function() {
        var idx = 0;
        if (item.fixedId) {
          for (var i = 0; i < DT.questions.length; i++) {
            if (DT.questions[i].id === item.fixedId) { idx = i; break; }
          }
        }
        renderQuestion(idx);
        if (item.code) {
          $('dt-code').value = item.code;
          DT.hlKey = null;
          syncGutter();
          setSaveState(false);
        }
        ensureWorker().catch(function() {});
      };
      if (!DT.questions.length) {
        fetch('data/datatask/demo.json', { cache: 'no-store' }).then(function(r) { return r.json(); }).then(function(data) {
          DT.questions = data.questions || [];
          openFixed();
        }).catch(function() {
          failMessage('题目加载失败：data/datatask/demo.json');
        });
      } else {
        openFixed();
      }
    }
  }

  window.openDataTaskWrong = function(key, cat) {
    if (!window.S || !window.S.wrongBooks) return;
    var wbId = window.S.currentWrongBookId ||
      (typeof window.getDefaultWrongBookId === 'function' ? window.getDefaultWrongBookId() : null);
    var wb = wbId && window.S.wrongBooks[wbId];
    if (!wb) return;
    var store = cat === 'long' ? wb.long : wb.temp;
    var item = store && store[key];
    if (!item || item.type !== 'datatask') return;
    openDatataskWrongItem(item, key, cat || 'temp', wbId);
  };

  // ---------------------------------------------------------------- 结果

  function renderResult(payload) {
    DT.lastPayload = payload;
    DT.execCount++;
    if (payload.completions) applyCompletions(payload.completions);
    $('dt-out-meta').textContent = 'Out [' + DT.execCount + '] · ' + nowTime();
    $('dt-stdout').textContent = payload.stdout || '';

    if (!payload.ok) {
      var err = payload.error || { message: '执行失败' };
      showError(err);
      clearChart();
      var cbErr = $('dt-chart');
      if (cbErr) cbErr.innerHTML = '<div class="dt-empty">当前运行未生成图表</div>';
      if (DT.mode === 'lab') {
        $('dt-result-head').textContent = '输出';
        $('dt-out-table').innerHTML = '<div class="dt-empty">运行出错，暂无输出</div>';
        window.dtSwitchOut('table');
      }
      if (DT.mode !== 'lab') {
        noteTaskFail();
        if (DT.mode === 'random') updateSolPanel();
        unlockStepTeach(); // 首次运行失败（含固定题）→ 解锁步骤教学
        (payload.checks || []).forEach(function(c) { updateCheck(c.id, false, '未执行'); });
        markCheckMeta(0);
      }
      setRunState('✗ 运行出错', 'fail');
      return;
    }

    if (DT.mode === 'random') {
      var rp = judgeRandom(payload);
      var totalC = randomChecks(DT.meta).length;
      if (rp === totalC) {
        DT.solved = true;
        markTaskSolved();
      } else {
        noteTaskFail();
        unlockStepTeach(); // 首次判分失败 → 解锁步骤教学
      }
      updateSolPanel();
      var rHasT = renderResultTables(payload);
      var rCharts = chartsOfPayload(payload);
      autoOutTab(rHasT, rCharts.length > 0 && DT.realtime);
      if (rCharts.length && DT.realtime) renderCharts(rCharts);
      else if (DT.realtime && !(DT.meta && isTableMeta(DT.meta))) clearChart();
      var rElapsed = payload.elapsed != null ? (payload.elapsed / 1000).toFixed(1) + 's' : '';
      setRunState(rp + '/' + totalC + ' 通过' + (rElapsed ? ' · ' + rElapsed : ''), rp === totalC ? 'ok' : 'fail');
      setKernel(rp === totalC ? 'ok' : 'ready', rp === totalC ? '全部通过' : '就绪');
      if (rp < totalC) {
        var failedR = DT.lastJudgeFailed || [];
        var warnR = DT.htmlWarn || '';
        DT.htmlWarn = '';
        $('dt-error').classList.remove('hidden');
        $('dt-error').textContent = (warnR ? warnR + '\n' : '') +
          '检查未通过（' + (totalC - rp) + ' 项）：\n' + failedR.join('\n');
        $('dt-diag').open = true;
      } else {
        $('dt-error').classList.add('hidden');
        $('dt-error').textContent = '';
      }
      return;
    }

    if (DT.mode === 'lab') {
      var lElapsed = payload.elapsed != null ? (payload.elapsed / 1000).toFixed(1) + 's' : '';
      setRunState('已运行' + (lElapsed ? ' · ' + lElapsed : ''), 'ok');
      setKernel('ok', '就绪');
      $('dt-error').classList.add('hidden');
      $('dt-error').textContent = '';
      $('dt-jump-btn').classList.add('hidden');
      if ($('dt-diag').open) $('dt-diag').open = false;
      var lHasT = renderResultTables(payload);
      var lCharts = chartsOfPayload(payload);
      autoOutTab(lHasT, lCharts.length > 0 && DT.realtime);
      if (lCharts.length && DT.realtime) renderCharts(lCharts);
      else if (DT.realtime) clearChart();
      // 教材 HTML 步骤：index.html 没写好时把原因显示出来
      if (DT.htmlWarn) {
        $('dt-error').classList.remove('hidden');
        $('dt-error').textContent = DT.htmlWarn;
      }
      return;
    }

    var pass = 0;
    var total = (payload.checks || []).length;
    var failed = [];
    (payload.checks || []).forEach(function(item) {
      var check = (DT.questions[DT.idx].checks || []).filter(function(c) { return c.id === item.id; })[0];
      if (!check) return;
      var verdict = compare(check, item.value);
      if (verdict.passed) pass++;
      else failed.push('· ' + (check.desc || item.desc || item.id) + (verdict.detail ? '：' + verdict.detail : ''));
      updateCheck(item.id, verdict.passed, verdict.detail);
    });
    markCheckMeta(pass);

    var elapsed = payload.elapsed != null ? (payload.elapsed / 1000).toFixed(1) + 's' : '';
    setRunState(pass + '/' + total + ' 通过' + (elapsed ? ' · ' + elapsed : ''),
      pass === total ? 'ok' : 'fail');
    setKernel(pass === total && total ? 'ok' : 'ready', pass === total && total ? '全部通过' : '就绪');

    // 断言失败时也给出可见入口：展开诊断区并列出未通过项
    if (pass < total) {
      noteTaskFail();
      unlockStepTeach(); // 固定题首次未全过 → 解锁步骤教学
      var box = $('dt-error');
      box.classList.remove('hidden');
      box.textContent = '检查未通过（' + (total - pass) + ' 项）：\n' + failed.join('\n');
      $('dt-diag').open = true;
      $('dt-jump-btn').classList.add('hidden');
    } else {
      $('dt-error').classList.add('hidden');
      $('dt-jump-btn').classList.add('hidden');
      if ($('dt-diag').open) $('dt-diag').open = false;
    }

    var fHasT = renderResultTables(payload);
    var fCharts = chartsOfPayload(payload);
    autoOutTab(fHasT, fCharts.length > 0 && DT.realtime);
    if (fCharts.length && DT.realtime) renderCharts(fCharts);
    else if (DT.realtime) clearChart();

    if (pass === total && total > 0) {
      markTaskSolved();
      var q = DT.questions[DT.idx];
      try { localStorage.setItem(DT.donePrefix + q.id, '1'); } catch (e) {}
      renderSteps(doneSet());
      renderFooter(doneSet());
      $('dt-sub').textContent = '示例 ' + (DT.idx + 1) + ' / ' + DT.questions.length + ' · ' +
        q.level + ' · 已完成 ' + doneCount() + ' 题';
    }
  }

  function markCheckMeta(pass) {
    var meta = $('dt-check-meta');
    if (!meta) return;
    var q = DT.questions[DT.idx];
    if (!q) return; // 随机实战模式：检查计数由 judgeRandom 维护
    var total = (q.checks || []).length;
    meta.textContent = pass + ' / ' + total;
  }

  function updateCheck(id, passed, detail) {
    var el = document.querySelector('.dt-check[data-check="' + id + '"]');
    if (!el) return;
    el.classList.toggle('passed', !!passed);
    el.classList.toggle('failed', !passed);
    el.querySelector('.dt-check-icon').textContent = passed ? '✓' : '✗';
    var d = el.querySelector('.dt-detail');
    if (detail) {
      if (!d) { d = document.createElement('div'); d.className = 'dt-detail'; el.appendChild(d); }
      d.className = 'dt-detail' + (passed ? ' pass-note' : '');
      d.textContent = detail;
    } else if (d) d.remove();
  }

  function tableFingerprint(t) {
    try { return JSON.stringify([t.columns || [], t.rows || []]); } catch (e) { return ''; }
  }

  window.dtSwitchOut = function(view) {
    if (view !== 'chart') view = 'table';
    DT.outTab = view;
    var pt = $('dt-pane-table'), pc = $('dt-pane-chart');
    if (pt) pt.classList.toggle('active', view === 'table');
    if (pc) pc.classList.toggle('active', view === 'chart');
    var bt = $('dt-out-tab-table'), bc = $('dt-out-tab-chart');
    if (bt) bt.classList.toggle('active', view === 'table');
    if (bc) bc.classList.toggle('active', view === 'chart');
    if (view === 'chart') {
      setTimeout(function() {
        (DT.charts || []).forEach(function(c) { try { c.resize(); } catch (e) {} });
      }, 0);
    }
  };

  function autoOutTab(hasTables, hasCharts) {
    if (hasCharts && !hasTables) window.dtSwitchOut('chart');
    else if (hasTables && !hasCharts) window.dtSwitchOut('table');
    else if (!hasTables && !hasCharts) window.dtSwitchOut('table');
    else if (!DT.outTab) window.dtSwitchOut('table');
  }

  function profileOfTable(t) {
    if (t.profile && Array.isArray(t.profile.columns)) return t.profile;
    var cols = (t.columns || []).map(String);
    var rows = t.rows || [];
    var miss = cols.map(function() { return 0; });
    rows.forEach(function(r) {
      for (var i = 0; i < cols.length; i++) {
        var v = r[i];
        if (v == null || v === '' || (typeof v === 'number' && v !== v)) miss[i]++;
      }
    });
    var total = t.total != null ? t.total : rows.length;
    return {
      rows: total, cols: cols.length, empty: total === 0,
      columns: cols.map(function(c, i) { return { name: c, dtype: '—', missing: miss[i] }; })
    };
  }

  function renderResultTables(payload) {
    var holder = $('dt-out-table');
    if (!holder) return false;
    var stdout = payload.stdout || '';
    var list = [];
    if (payload.display && payload.display.columns) list.push({ title: '输出', data: payload.display });
    (payload.tables || []).forEach(function(t, i) {
      if (t && t.columns) list.push({ title: t.title || ('表 ' + (i + 1)), data: t });
    });
    if (payload.preview && payload.preview.columns) list.push({ title: 'result', data: payload.preview });
    // 相同内容的表只展示一次
    var seen = {};
    var uniq = [];
    list.forEach(function(it) {
      var fp = tableFingerprint(it.data);
      if (fp && seen[fp]) return;
      if (fp) seen[fp] = 1;
      uniq.push(it);
    });
    list = uniq;
    if (!list.length) {
      // 没有表格时，把 print 的内容直接显示出来（Jupyter 单元格行为）
      if (stdout && stdout.trim()) {
        $('dt-result-head').textContent = DT.mode === 'lab' ? '标准输出' : '标准输出（未找到 result）';
        holder.innerHTML = '<pre class="dt-stdout-inline">' + esc(stdout) + '</pre>';
      } else if (DT.mode === 'lab') {
        $('dt-result-head').textContent = '输出';
        holder.innerHTML = '<div class="dt-empty">运行成功 · 没有可展示的表格（让最后一行是 DataFrame，或赋值给 result）</div>';
      } else {
        $('dt-result-head').textContent = 'result';
        holder.innerHTML = '<div class="dt-empty">没有找到变量 result（需要输出名为 result 的 DataFrame）</div>';
      }
      return false;
    }
    $('dt-result-head').textContent = list.length === 1
      ? (list[0].title + ' · ' + (list[0].data.total != null ? list[0].data.total + ' 行' : ''))
      : ('结果 · ' + list.length + ' 张表');
    holder.innerHTML = list.map(function(it) {
      var p = it.data;
      var titleHtml = list.length > 1
        ? '<div class="dt-table-caption">' + esc(it.title) +
          (p.total != null ? ' · ' + p.total + ' 行' : '') + '</div>'
        : '';
      var prof = profileOfTable(p);
      var missTotal = 0;
      (prof.columns || []).forEach(function(c) { missTotal += (c.missing || 0); });
      var summaryHtml = '<div class="dt-summary">' +
        '<div class="dt-summary-row">' +
        '<span class="dt-summary-pill">' + esc(prof.rows) + ' 行 × ' + esc(prof.cols) + ' 列</span>' +
        (prof.empty ? '<span class="dt-summary-pill warn">空结果</span>' : '<span class="dt-summary-pill ok">非空</span>') +
        (missTotal > 0
          ? '<span class="dt-summary-pill warn">缺失值 ' + missTotal + '</span>'
          : '<span class="dt-summary-pill ok">无缺失值</span>') +
        '</div>' +
        '<details class="dt-col-profile"><summary>列名与类型（' + esc(prof.cols) + ' 列）</summary>' +
        '<table class="dt-col-table"><thead><tr><th>列名</th><th>类型</th><th>缺失</th></tr></thead><tbody>' +
        (prof.columns || []).map(function(c) {
          return '<tr><td>' + esc(c.name) + '</td><td>' + esc(c.dtype || '—') + '</td><td>' +
            esc(c.missing != null ? c.missing : '—') + '</td></tr>';
        }).join('') +
        '</tbody></table></details></div>';
      return '<div class="dt-table-block">' + titleHtml + summaryHtml +
        '<table class="dt-table"><thead><tr>' +
        p.columns.map(function(c) { return '<th>' + esc(c) + '</th>'; }).join('') +
        '</tr></thead><tbody>' +
        (p.rows || []).map(function(r) {
          return '<tr>' + r.map(function(c) {
            var v = typeof c === 'number' ? (Math.round(c * 10000) / 10000) : c;
            return '<td>' + esc(v == null ? '' : v) + '</td>';
          }).join('') + '</tr>';
        }).join('') + '</tbody></table></div>';
    }).join('');
    return true;
  }

  function showError(error) {
    var box = $('dt-error');
    box.classList.remove('hidden');
    var parts = [];
    parts.push(error.type ? (error.type + ': ' + error.message) : (error.message || '未知错误'));
    if (error.trace) parts.push('\n' + error.trace);
    box.textContent = parts.join('');
    $('dt-diag').open = true;

    var trace = String(error.trace || '');
    var m = trace.match(/File "solution\.py", line (\d+)/) || trace.match(/line (\d+)/);
    DT.errorLine = m ? parseInt(m[1], 10) : null;
    var jump = $('dt-jump-btn');
    if (DT.errorLine) {
      jump.textContent = '定位到第 ' + DT.errorLine + ' 行';
      jump.classList.remove('hidden');
    } else {
      jump.classList.add('hidden');
    }
  }

  window.dtJumpToError = function() {
    var ta = $('dt-code');
    var n = DT.errorLine;
    if (!ta || !n) return;
    var lines = ta.value.split('\n');
    var start = 0;
    for (var i = 0; i < n - 1 && i < lines.length; i++) start += lines[i].length + 1;
    ta.focus();
    ta.setSelectionRange(start, start + (lines[n - 1] || '').length);
    syncGutter();
  };

  // ---------------------------------------------------------------- 断言比较

  function cellEqual(expected, actual, tol) {
    if (typeof expected === 'number') {
      return typeof actual === 'number' && Math.abs(actual - expected) <= (tol || 0);
    }
    return String(expected) === String(actual);
  }

  function compare(check, value) {
    if (check.kind === 'table') return compareTable(check, value);
    if (check.kind === 'chart') return compareChart(check, value);
    return { passed: false, detail: '未知断言类型' };
  }

  function compareTable(check, value) {
    if (!value || value.__kind__ !== 'df') {
      var got = value && value.__kind__ ? value.__kind__ : typeof value;
      return { passed: false, detail: '需要一个 DataFrame，当前得到 ' + got };
    }
    var cols = value.columns || [];
    if (cols.length !== check.columns.length || cols.some(function(c, i) { return c !== check.columns[i]; })) {
      return { passed: false, detail: '列不一致：期望 [' + check.columns.join(', ') + ']，实际 [' + cols.join(', ') + ']' };
    }
    if (value.rows.length !== check.rows.length) {
      return { passed: false, detail: '行数不一致：期望 ' + check.rows.length + ' 行，实际 ' + value.rows.length + ' 行' };
    }
    for (var r = 0; r < check.rows.length; r++) {
      for (var c = 0; c < check.columns.length; c++) {
        if (!cellEqual(check.rows[r][c], value.rows[r][c], check.tol)) {
          return {
            passed: false,
            detail: '第 ' + (r + 1) + ' 行「' + check.columns[c] + '」：期望 ' + check.rows[r][c] +
              '，实际 ' + JSON.stringify(value.rows[r][c])
          };
        }
      }
    }
    return { passed: true, detail: '' };
  }

  function compareChart(check, value) {
    if (!value || typeof value !== 'object') return { passed: false, detail: '需要一个 ECharts option（dict）' };
    var series = value.series;
    series = Array.isArray(series) ? series[0] : series;
    if (!series) return { passed: false, detail: 'option 缺少 series' };
    if (check.type && series.type !== check.type) {
      return { passed: false, detail: '图型不一致：期望 ' + check.type + '，实际 ' + series.type };
    }
    var xAxis = Array.isArray(value.xAxis) ? value.xAxis[0] : value.xAxis;
    var x = (xAxis && xAxis.data) || [];
    if (x.length !== check.x.length || x.some(function(v, i) { return String(v) !== String(check.x[i]); })) {
      return { passed: false, detail: 'x 轴不一致：期望 [' + check.x.join(', ') + ']，实际 [' + x.join(', ') + ']' };
    }
    var y = series.data || [];
    if (y.length !== check.y.length) {
      return { passed: false, detail: '系列数据长度不一致：期望 ' + check.y.length + '，实际 ' + y.length };
    }
    for (var i = 0; i < y.length; i++) {
      if (!cellEqual(check.y[i], y[i], check.tol)) {
        return { passed: false, detail: '系列第 ' + (i + 1) + ' 个值：期望 ' + check.y[i] + '，实际 ' + y[i] };
      }
    }
    return { passed: true, detail: '' };
  }

  // ---------------------------------------------------------------- 图表

  function loadEcharts() {
    if (window.echarts) return Promise.resolve(window.echarts);
    if (DT.echartsPromise) return DT.echartsPromise;
    DT.echartsPromise = new Promise(function(resolve, reject) {
      var s = document.createElement('script');
      s.src = 'assets/lib/echarts.min.js';
      s.onload = function() { resolve(window.echarts); };
      s.onerror = function() { reject(new Error('ECharts 加载失败')); };
      document.head.appendChild(s);
    });
    return DT.echartsPromise;
  }

  function chartTheme() {
    var dark = document.body.getAttribute('data-theme') === 'dark';
    return {
      dark: dark,
      text: dark ? '#e0e0e0' : '#333',
      axis: dark ? '#6b7488' : '#999',
      split: dark ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.08)',
      tooltipBg: dark ? '#1f2433' : '#fff',
      tooltipBorder: dark ? '#3a4257' : '#d9dde3',
      palette: ['#27ae60', '#4a90d9', '#f39c12', '#6c5ce7', '#e74c3c', '#2ecc71']
    };
  }

  // 给 ECharts 各组件补主题文字色：暗色模式下避免默认黑字看不清
  function applyChartTheme(merged, th) {
    function styleTextObj(obj) {
      if (!obj) return;
      obj.textStyle = obj.textStyle || {};
      if (!obj.textStyle.color) obj.textStyle.color = th.text;
    }
    function styleAxis(ax) {
      if (!ax) return;
      if (Array.isArray(ax)) { ax.forEach(styleAxis); return; }
      ax.axisLabel = ax.axisLabel || {};
      if (!ax.axisLabel.color) ax.axisLabel.color = th.text;
      ax.nameTextStyle = ax.nameTextStyle || {};
      if (!ax.nameTextStyle.color) ax.nameTextStyle.color = th.text;
      if (ax.axisLine && ax.axisLine.lineStyle && !ax.axisLine.lineStyle.color) {
        ax.axisLine.lineStyle.color = th.axis;
      }
      if (ax.splitLine && ax.splitLine.lineStyle && !ax.splitLine.lineStyle.color) {
        ax.splitLine.lineStyle.color = th.split;
      }
    }
    styleAxis(merged.xAxis);
    styleAxis(merged.yAxis);
    if (merged.legend) {
      if (Array.isArray(merged.legend)) merged.legend.forEach(styleTextObj);
      else styleTextObj(merged.legend);
    }
    if (merged.title) {
      if (Array.isArray(merged.title)) merged.title.forEach(styleTextObj);
      else styleTextObj(merged.title);
    }
    if (merged.tooltip) {
      var tps = Array.isArray(merged.tooltip) ? merged.tooltip : [merged.tooltip];
      tps.forEach(function(tp) {
        if (!tp) return;
        if (!tp.backgroundColor) tp.backgroundColor = th.tooltipBg;
        if (!tp.borderColor) tp.borderColor = th.tooltipBorder;
        tp.textStyle = tp.textStyle || {};
        if (!tp.textStyle.color) tp.textStyle.color = th.text;
      });
    }
    if (merged.dataZoom) {
      var dzs = Array.isArray(merged.dataZoom) ? merged.dataZoom : [merged.dataZoom];
      dzs.forEach(function(dz) {
        if (!dz || typeof dz !== 'object') return;
        dz.textStyle = dz.textStyle || {};
        if (!dz.textStyle.color) dz.textStyle.color = th.text;
      });
    }
    var sl = seriesList(merged);
    sl.forEach(function(s) {
      if (!s) return;
      if (s.label || s.type === 'pie') {
        s.label = s.label || {};
        if (!s.label.color) s.label.color = th.text;
      }
      if (s.labelLine && s.labelLine.lineStyle && !s.labelLine.lineStyle.color) {
        s.labelLine.lineStyle.color = th.text;
      }
    });
  }

  function pxNum(v) {
    if (typeof v === 'number') return v;
    if (typeof v === 'string') {
      if (v.indexOf('%') >= 0) return null;
      var n = parseFloat(v);
      return isNaN(n) ? null : n;
    }
    return null;
  }

  // 图表布局用：把「单个对象 / 数组 / 空」统一成数组（避免与上方读坐标轴数据的 axisList 重名）
  function asList(v) {
    if (Array.isArray(v)) return v;
    return v ? [v] : [];
  }

  function isAutoPos(v) {
    return v == null || v === 'auto';
  }

  // 统一整理图表布局：标题/图例与坐标轴名称分层，避免顶部与右侧文字挤压
  function applyChartLayout(merged) {
    var titles = asList(merged.title).filter(function(t) { return t && (t.text || t.subtext); });
    var legends = asList(merged.legend).filter(function(l) { return l && typeof l === 'object'; });
    var xAxes = asList(merged.xAxis);
    var yAxes = asList(merged.yAxis);
    var hasTitle = titles.length > 0;
    var hasLegend = legends.length > 0;

    titles.forEach(function(t) {
      if (isAutoPos(t.top) && isAutoPos(t.bottom)) t.top = 8;
      if (isAutoPos(t.left) && isAutoPos(t.right)) t.left = 12;
    });
    legends.forEach(function(lg) {
      if (isAutoPos(lg.top) && isAutoPos(lg.bottom)) lg.top = 8;
      if (isAutoPos(lg.left) && isAutoPos(lg.right)) lg.right = 12;
    });

    var grid = merged.grid;
    if (Array.isArray(grid)) grid = merged.grid = grid[0] || {};
    if (!grid) grid = merged.grid = {};

    var hasSub = titles.some(function(t) { return !!t.subtext; });
    var minTop = (hasTitle || hasLegend) ? (hasSub ? 82 : 64) : 44;
    var topNum = pxNum(grid.top);
    if ((topNum == null && grid.top == null) || (topNum != null && topNum < minTop)) grid.top = minTop;

    var minLeft = 48, minRight = 32;
    yAxes.forEach(function(a) {
      if (!a) return;
      if (a.name) {
        if (a.position === 'right') minRight = Math.max(minRight, 68);
        else minLeft = Math.max(minLeft, 60);
      } else if (a.position === 'right') {
        minRight = Math.max(minRight, 48);
      }
    });
    var leftNum = pxNum(grid.left);
    if ((leftNum == null && grid.left == null) || (leftNum != null && leftNum < minLeft)) grid.left = minLeft;
    var rightNum = pxNum(grid.right);
    if ((rightNum == null && grid.right == null) || (rightNum != null && rightNum < minRight)) grid.right = minRight;

    var minBottom = 44;
    if (xAxes.some(function(a) { return a && a.name; })) minBottom = 56;
    xAxes.forEach(function(xa) {
      if (!xa || typeof xa !== 'object') return;
      var cats = xa.data || [];
      if (xa.type === 'category' && cats.length > 12) {
        xa.axisLabel = xa.axisLabel || {};
        if (xa.axisLabel.rotate == null) xa.axisLabel.rotate = 35;
        if (xa.axisLabel.hideOverlap == null) xa.axisLabel.hideOverlap = true;
        if (xa.axisLabel.interval == null) xa.axisLabel.interval = 'auto';
        minBottom = Math.max(minBottom, 64);
      }
    });
    var bottomNum = pxNum(grid.bottom);
    if ((bottomNum == null && grid.bottom == null) || (bottomNum != null && bottomNum < minBottom)) grid.bottom = minBottom;
  }

  function disposeCharts() {
    (DT.charts || []).forEach(function(c) { try { c.dispose(); } catch (e) {} });
    DT.charts = [];
    DT.chart = null;
  }

  function chartsOfPayload(payload) {
    if (!payload) return [];
    if (Array.isArray(payload.charts) && payload.charts.length) {
      return payload.charts.filter(function(o) { return o && typeof o === 'object'; });
    }
    return (payload.chart && typeof payload.chart === 'object') ? [payload.chart] : [];
  }

  function renderCharts(list) {
    var box = $('dt-chart');
    if (!box) return;
    list = (list || []).filter(function(o) { return o && typeof o === 'object'; });
    if (!list.length) {
      disposeCharts();
      box.classList.remove('dt-chart-grid-on');
      box.innerHTML = '<div class="dt-empty">没有可显示的图表数据</div>';
      return;
    }
    loadEcharts().then(function(ec) {
      var th = chartTheme();
      disposeCharts();
      box.innerHTML = '';
      box.classList.toggle('dt-chart-multi', list.length > 1);
      // 模拟库的 subplots / subplot / subplot2grid 会带 __layout 布局信息，按每组网格分别摆放子图
      var blocks = [];
      var groupMap = {};
      list.forEach(function(option) {
        var lay = option && option.__layout;
        if (lay && Number(lay.rows) > 0 && Number(lay.cols) > 0) {
          var key = String(lay.group || (lay.rows + 'x' + lay.cols));
          var block = groupMap[key];
          if (!block) {
            block = { type: 'grid', charts: [], rows: Number(lay.rows) || 1, cols: Number(lay.cols) || 1 };
            groupMap[key] = block;
            blocks.push(block);
          }
          block.rows = Math.max(block.rows, Number(lay.rows) || 1);
          block.cols = Math.max(block.cols, Number(lay.cols) || 1);
          block.charts.push(option);
        } else {
          blocks.push({ type: 'plain', option: option });
        }
      });
      var hasLayout = blocks.some(function(b) { return b.type === 'grid'; });
      box.classList.toggle('dt-chart-grid-on', hasLayout);
      function makeChartItem(option, container) {
        var item = document.createElement('div');
        item.className = 'dt-chart-box';
        var lay = option && option.__layout;
        if (lay && container.classList.contains('dt-chart-grid')) {
          item.style.gridRow = (Number(lay.row || 0) + 1) + ' / span ' + (Number(lay.rowspan) || 1);
          item.style.gridColumn = (Number(lay.col || 0) + 1) + ' / span ' + (Number(lay.colspan) || 1);
        }
        container.appendChild(item);
        var chart = ec.init(item, null, { renderer: 'canvas' });
        DT.charts.push(chart);
        if (!DT.chart) DT.chart = chart;
        var merged = JSON.parse(JSON.stringify(option || {}));
        delete merged.__layout;
        merged.backgroundColor = 'transparent';
        merged.color = merged.color || th.palette;
        merged.textStyle = merged.textStyle || { color: th.text };
        // 饼图没有直角坐标系，补 grid/yAxis 会触发 ECharts 内部报错
        var mainType = (seriesList(merged)[0] || {}).type;
        if (mainType !== 'pie') {
          merged.tooltip = merged.tooltip || { trigger: 'axis' };
          if (!merged.yAxis) merged.yAxis = { type: 'value' };
          applyChartLayout(merged);
          // 附加题：带 dataZoom 时加高底部空间，滑条不遮 X 轴
          if (merged.dataZoom && merged.dataZoom.length && merged.grid && !Array.isArray(merged.grid)) {
            var gb = pxNum(merged.grid.bottom);
            if (gb == null ? merged.grid.bottom == null : gb < 76) merged.grid.bottom = 76;
          }
        }
        applyChartTheme(merged, th);
        chart.setOption(merged);
      }
      blocks.forEach(function(block) {
        if (block.type === 'plain') {
          makeChartItem(block.option, box);
          return;
        }
        var grid = document.createElement('div');
        grid.className = 'dt-chart-grid';
        grid.style.gridTemplateColumns = 'repeat(' + block.cols + ', minmax(0, 1fr))';
        grid.style.gridTemplateRows = 'repeat(' + block.rows + ', minmax(170px, 210px))';
        box.appendChild(grid);
        block.charts.forEach(function(opt) { makeChartItem(opt, grid); });
      });
    }).catch(function(err) {
      box.classList.remove('dt-chart-grid-on');
      box.innerHTML = '<div class="dt-empty">' + esc(err.message) + '</div>';
    });
  }

  function renderChart(option) {
    if (!option || typeof option !== 'object') {
      var box = $('dt-chart');
      if (box) box.innerHTML = '<div class="dt-empty">没有可显示的图表数据</div>';
      return;
    }
    renderCharts([option]);
  }

  function clearChart() {
    disposeCharts();
    var box = $('dt-chart');
    if (box) {
      box.classList.remove('dt-chart-multi');
      box.classList.remove('dt-chart-grid-on');
      box.innerHTML = '<div class="dt-empty">开启"实时图表"并运行后显示</div>';
    }
  }

  function refreshChartTheme() {
    var cs = DT.lastPayload ? chartsOfPayload(DT.lastPayload) : [];
    if (DT.charts.length && cs.length) renderCharts(cs);
  }

  // ---------------------------------------------------------------- 入口

  // 实验室首页：说明 + 可选示例 + 全部表格预览
  function renderLabHome() {
    DT.mode = 'lab';
    DT.redoWrong = null;
    DT.execCount = 0;
    DT.errorLine = null;
    DT.failCount = 0;
    DT.solved = false;
    resetStepTeach();
    // 实验室默认双文件：solution.py 算 result，index.html 写 ECharts option；
    // 若 solution.py 里 import 了 pyecharts，则自动收起 index.html（沿用 pyecharts 单文件写法）
    DT.labDual = true;
    DT.fileTab = 'py';
    DT.htmlReadonly = false;
    DT.htmlSolution = '';
    DT.htmlWarn = '';

    var page = $('page-datatask');
    if (page) { page.classList.remove('dt-random-mode'); page.classList.add('dt-lab-mode'); }
    setLabInfoVisibility(true);

    var goalHead = $('dt-goal-head');
    if (goalHead) goalHead.textContent = '实验室说明';
    $('dt-title').textContent = '实验室';
    $('dt-sub').textContent = '自由编写 pandas 代码 · 数据表与变量实时可查';

    DT.currentFiles = allLabFiles();
    $('dt-goal').innerHTML =
      '<p>自由编写 pandas / numpy / pyecharts 代码，右侧运行后即可查看表格与图表。</p>' +
      '<p>默认两个文件：<code>solution.py</code> 里算好 <code>result</code>，再到 <code>index.html</code> 用 ECharts option 画图（数据从 <code>window.RESULT</code> 取）；如果 solution.py 里 import 了 pyecharts，index.html 标签会自动收起。</p>' +
      '<p><button class="dt-primary-btn dt-course-entry-btn" onclick="window.DataCourse && DataCourse.open()">进入系统教材 →</button></p>' +
      '<p>从顶部「示例（可选）」进入示例题，或直接开始写代码。</p>' +
      '<details class="dt-lab-more">' +
      '<summary>详细说明</summary>' +
      '<div class="dt-lab-more-body">' +
      '<p><b>环境</b>：Python（Pyodide）运行在浏览器内，内置 pandas / numpy，pyecharts 按需加载；<code>Ctrl+Enter</code> 运行，<code>Tab</code> / <code>Ctrl+Space</code> 补全。</p>' +
      '<p><b>数据</b>：全部数据表位于 <code>data/chartsource/</code>，下方文件列表点击即可切换预览；代码里可直接 <code>pd.read_csv(...)</code> 读取。</p>' +
      '<p><b>示例</b>：顶部 3 道示例题点击后加载题目说明与参考解；判分在后台运行，界面不显示验收清单。</p>' +
      '<p><b>输出</b>：支持 <code>result</code> 表格、<code>display(df1, df2)</code> 多表、<code>Page</code> 多图，以及 <code>overlap</code> / <code>Grid</code> 组合图。</p>' +
      '</div></details>';
    if ($('dt-outputs')) $('dt-outputs').innerHTML = '';
    if ($('dt-files')) $('dt-files').innerHTML = fileChipsHtml(DT.currentFiles);

    $('dt-hint').classList.add('hidden');
    $('dt-hint').textContent = '';
    $('dt-solution').classList.add('hidden');
    $('dt-solution').textContent = '';
    $('dt-fill-btn').classList.add('hidden');
    var solPanel = $('dt-sol-panel');
    if (solPanel) solPanel.classList.add('hidden');

    var code = '';
    try { code = localStorage.getItem(DT.draftPrefix + '__lab__') || ''; } catch (e) {}
    var htmlCode = '';
    try { htmlCode = localStorage.getItem(DT.draftPrefix + '__lab__::html') || ''; } catch (e) {}
    DT.fileBuf = { py: code, html: htmlCode || htmlSkeleton() };
    DT.htmlMode = !codeImportsPyecharts(code);
    $('dt-code').value = code;
    applyFileTabUI();
    syncGutter();
    setSaveState(true);
    setRunState('');
    hideComplete();
    restoreCompletions('__lab__');
    renderVars();
    refreshHighlight();
    if (DT.worker && DT.ready) DT.worker.postMessage({ type: 'reset-ns' });

    $('dt-col-search').value = '';
    loadPreview(DT.currentFiles);

    $('dt-result-head').textContent = '输出';
    $('dt-out-table').innerHTML = '<div class="dt-empty">运行代码后在此显示输出或表格</div>';
    $('dt-out-meta').textContent = 'Out [ ]';
    $('dt-stdout').textContent = '';
    $('dt-error').classList.add('hidden');
    $('dt-error').textContent = '';
    $('dt-jump-btn').classList.add('hidden');
    $('dt-diag').open = false;
    clearChart();
    window.dtSwitchOut('table');
    setKernel(DT.ready ? 'ready' : 'loading', DT.ready ? '就绪' : '加载中…');
    $('dt-footer-status').textContent = '实验室 · 示例可选';
    renderSteps(null);

    if (window.DataCourse) DataCourse.onLabHome();

    ensureWorker().catch(function() {});
    ensureDemoLoaded().then(function() {
      if (DT.mode === 'lab') renderSteps(null);
    }).catch(function() {});
  }

  // 从示例栏点进某道示例题
  window.openLabExample = function(index) {
    if (DT.running) return;
    document.body.classList.add('dt-open');
    if (typeof window.show === 'function') window.show('page-datatask');
    if (!DT.editorReady) { initEditor(); DT.editorReady = true; }
    ensureDemoLoaded().then(function() {
      if (!DT.questions[index]) return;
      DT.mode = 'fixed';
      DT.redoWrong = null;
      if (window.DataCourse) DataCourse.onLeaveLab();
      renderQuestion(index);
      ensureWorker().catch(function() {});
    }).catch(function() {
      failMessage('题目加载失败：data/datatask/demo.json');
    });
  };

  function openDataTaskLab() {
    document.body.classList.add('dt-open');
    if (typeof window.show === 'function') window.show('page-datatask');
    if (!DT.editorReady) { initEditor(); DT.editorReady = true; }
    // renderLabHome 里统一设置 labDual / fileTab / htmlMode / fileBuf / 标签 UI
    renderLabHome();
  }

  function openDataTaskDemo(mode) {
    DT.mode = mode === 'random' ? 'random' : 'fixed';
    DT.redoWrong = null;
    if (window.DataCourse) DataCourse.onLeaveLab();
    document.body.classList.add('dt-open');
    if (typeof window.show === 'function') window.show('page-datatask');
    if (!DT.editorReady) { initEditor(); DT.editorReady = true; }

    if (DT.mode === 'random') {
      newRandomTask();
      return;
    }

    resetStepTeach(); // 固定题模式：步骤教学不可用（保留原有「提示」）
    if (!DT.questions.length) {
      fetch('data/datatask/demo.json', { cache: 'no-store' }).then(function(r) { return r.json(); }).then(function(data) {
        DT.questions = data.questions || [];
        renderQuestion(0);
        ensureWorker().catch(function() {});
      }).catch(function() {
        failMessage('题目加载失败：data/datatask/demo.json');
      });
    } else {
      renderQuestion(DT.idx);
      ensureWorker().catch(function() {});
    }
  }

  window.openDataTaskDemo = openDataTaskDemo;

  // 实验室入口：展示实验室说明，示例作为可选进入项
  window.openDataTaskLab = openDataTaskLab;

  window.openDataTaskRandom = function() { openDataTaskDemo('random'); };

  window.dtNewRandom = function() {
    if (DT.running) return;
    if (DT.mode !== 'random') { DT.mode = 'random'; }
    DT.redoWrong = null;
    newRandomTask();
  };

  window.dtBackHome = function() {
    DT.redoWrong = null;
    document.body.classList.remove('dt-open');
    if (typeof window.showHome === 'function') window.showHome();
  };

  window.dtSelectQ = function(i) {
    if (DT.running || i === DT.idx) return;
    DT.redoWrong = null;
    renderQuestion(i);
  };

  window.dtPrevQ = function() {
    if (DT.running) return;
    if (DT.idx > 0) { DT.redoWrong = null; renderQuestion(DT.idx - 1); }
  };

  window.dtNextQ = function() {
    if (DT.running) return;
    if (DT.idx < DT.questions.length - 1) { DT.redoWrong = null; renderQuestion(DT.idx + 1); }
  };

  // 系统教材：切换步骤代码时重置编辑器与运行结果
  // htmlMode 为真时启用 solution.py + index.html 双文件（ECharts 题在 HTML 里写 option）
  window.dtLoadCourseCode = function(code, htmlCode, htmlMode) {
    if (DT.running) return;
    var ta = $('dt-code');
    if (!ta) return;
    DT.mode = 'lab';
    DT.fileTab = 'py';
    DT.labDual = false;
    DT.htmlMode = !!htmlMode;
    DT.htmlReadonly = false;
    DT.htmlSolution = '';
    DT.htmlWarn = '';
    DT.fileBuf = {
      py: code == null ? '' : String(code),
      html: htmlMode ? (htmlCode == null ? htmlSkeleton() : String(htmlCode)) : ''
    };
    applyFileTabUI();
    ta.value = DT.fileBuf.py;
    DT.hlKey = null;
    DT.lastPayload = null;
    DT.execCount = 0;
    DT.errorLine = null;
    syncGutter();
    hideComplete();
    restoreCompletions('__lab__');
    renderVars();
    refreshHighlight();
    if (DT.worker && DT.ready) DT.worker.postMessage({ type: 'reset-ns' });
    clearChart();
    var tableBox = $('dt-out-table');
    if (tableBox) tableBox.innerHTML = '<div class="dt-empty">点击「运行」后查看本步结果</div>';
    if ($('dt-result-head')) $('dt-result-head').textContent = '输出';
    if ($('dt-out-meta')) $('dt-out-meta').textContent = 'Out [ ]';
    if ($('dt-stdout')) $('dt-stdout').textContent = '';
    if ($('dt-error')) { $('dt-error').classList.add('hidden'); $('dt-error').textContent = ''; }
    if ($('dt-jump-btn')) $('dt-jump-btn').classList.add('hidden');
    if ($('dt-diag')) $('dt-diag').open = false;
    if ($('dt-hint')) $('dt-hint').classList.add('hidden');
    if ($('dt-fill-btn')) $('dt-fill-btn').classList.add('hidden');
    if ($('dt-solution')) $('dt-solution').classList.add('hidden');
    if ($('dt-sol-panel')) $('dt-sol-panel').classList.add('hidden');
    setRunState('');
    setSaveState(true);
    if (window.dtSwitchOut) window.dtSwitchOut('table');
  };

  window.dtRun = dtRun;

  // Ctrl+B / 「模板」按钮：把当前编辑器的参考结构填入
  window.dtFillRefTemplate = dtFillRefTemplate;

  // 教材 HTML 题：给课程层取 index.html 最小骨架
  window.dtHtmlSkeleton = htmlSkeleton;

  window.dtToggleRealtime = function(on) {
    DT.realtime = !!on;
    if (!on) {
      disposeCharts();
      $('dt-chart').innerHTML = '<div class="dt-empty">实时图表已关闭</div>';
    } else {
      var cs = DT.lastPayload ? chartsOfPayload(DT.lastPayload) : [];
      if (cs.length) renderCharts(cs);
      else clearChart();
    }
  };

  window.dtShowHint = function() {
    $('dt-hint').classList.toggle('hidden');
  };

  window.dtFillSolution = function() {
    var q = DT.questions[DT.idx];
    if (!q || !q.solution) return;
    $('dt-code').value = q.solution;
    syncGutter();
    persistDraft();
  };

  // 调试面板：直接填入当前数据实战的参考解（不提交、不计通过）
  window.dtDebugFillSolution = function() {
    if (DT.mode === 'random') {
      if (!DT.solution) { failMessage('参考解尚未生成，请稍候再试'); return; }
      $('dt-code').value = DT.solution;
      DT.fileBuf.py = DT.solution;
      // ECharts 题：同时把 index.html 参考解填进 fileBuf.html，切标签即可见
      if (DT.htmlSolution) {
        DT.fileBuf.html = DT.htmlSolution;
        if (DT.fileTab === 'html') $('dt-code').value = DT.htmlSolution;
      }
      syncGutter();
      persistDraft();
      setRunState('已填入参考解（未提交）', 'ok');
      return;
    }
    if (typeof window.dtFillSolution === 'function') window.dtFillSolution();
  };

  if (window.MutationObserver) {
    new MutationObserver(function() { refreshChartTheme(); })
      .observe(document.body, { attributes: true, attributeFilter: ['data-theme'] });
  }

  window.addEventListener('resize', function() {
    (DT.charts || []).forEach(function(c) { try { c.resize(); } catch (e) {} });
    if (DT.resizeTimer) clearTimeout(DT.resizeTimer);
    DT.resizeTimer = setTimeout(function() {
      var ta = $('dt-code');
      if (!ta || !ta.offsetParent) return;
      DT.hlKey = null;
      syncGutter(); // 宽度变化 → 词级折行位置变化，重建高亮与行号高度
    }, 120);
  });
})();
