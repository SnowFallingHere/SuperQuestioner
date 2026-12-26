// data/datatask/catalog.js — 字段元数据 + 题型/难度定义 + 组合生成器
// 生成顺序：先选题型与难度 → 选合法字段组合 → 生成 spec → 执行器现算期望值 → 再生成自然语言
//
// 题型（4 种）：数据清洗 clean / 数据预处理 prep / 数据可视化 viz / 全流程 flow
// 难度（4 档）：基础 / 入门 / 中等 / 困难
//   · 基础、入门：只用教材讲过的基础 API，不出现 .str.* 等进阶访问器
//   · 中等：透视表、多指标、标准化/分箱等
//   · 困难：才出现 .str.* 清洗、多表关联、pyecharts + dataZoom 等

window.DT_CATALOG = {
  tables: {
    weather: {
      label: '天气',
      files: ['data/chartsource/weather/weather.csv'],
      time: { field: '日期', min: '2024-01-01', max: '2024-12-31', grains: ['day', 'month', 'quarter'] },
      dims: [{ field: '城市', label: '城市', card: 3, values: ['北京', '上海', '广州'] }],
      measures: [
        { field: '降雨量', label: '降雨量', aggs: ['sum', 'mean', 'max'], dirty: true },
        { field: '平均温', label: '平均气温', aggs: ['mean', 'max', 'min'] },
        { field: '最高温', label: '最高气温', aggs: ['mean', 'max'] },
        { field: '最低温', label: '最低气温', aggs: ['mean', 'min'] },
        { field: '日照时数', label: '日照时数', aggs: ['sum', 'mean'] },
        { field: '风速', label: '风速', aggs: ['mean', 'max'], dirty: true }
      ],
      cleaning: ['降雨量里有 -1 这类越界值，需要置空', '风速里有一条 60 的异常录入，需要置空']
    },
    ads: {
      label: '广告投放',
      files: ['data/chartsource/ads/ads_funnel.csv'],
      time: { field: '曝光时间', min: '2025-01-01', max: '2025-12-31', grains: ['day', 'month', 'quarter'] },
      dims: [
        { field: '渠道', label: '渠道', card: 4, values: ['朋友圈', '短视频', '搜索', '开屏'] },
        { field: '设备', label: '设备', card: 3, values: ['iOS', 'Android', 'PC'] }
      ],
      measures: [
        { field: '是否点击', label: '点击量', aggs: ['sum'], dynamic: true },
        { field: '是否购买', label: '购买量', aggs: ['sum'], dynamic: true },
        { field: '停留秒数', label: '停留时长', aggs: ['mean', 'max'], dirty: true },
        { field: '订单金额', label: '订单金额', aggs: ['sum', 'mean'], dirty: true }
      ],
      cleaning: ['存在"购买但未点击"的矛盾行与完全重复行，需要剔除']
    },
    bookstore: {
      label: '图书销售',
      files: ['data/chartsource/bookstore/book_sales_beijing.csv',
        'data/chartsource/bookstore/book_sales_shanghai.csv',
        'data/chartsource/bookstore/book_sales_guangdong.csv'],
      time: { field: '销售日期', min: '2023-01-01', max: '2025-12-31', grains: ['day', 'month', 'quarter'] },
      dims: [
        { field: '品类', label: '品类', card: 6, values: [] },
        { field: '渠道', label: '渠道', card: 2, values: ['门店', '线上'] },
        { field: '门店代码', label: '门店', card: 30, values: [], joinDim: 'dim_stores', joinLabel: '区域', joinField: '区域' }
      ],
      measures: [
        { field: '金额', label: '销售额', aggs: ['sum', 'mean', 'max'], dirty: true },
        { field: '数量', label: '销量', aggs: ['sum', 'mean'] },
        { field: '单价', label: '单价', aggs: ['mean', 'max'] }
      ],
      cleaning: ['金额列偶有 ¥ 符号与空值，空值行忽略', '表中存在完全重复行，需要去重', '广东门店缺最后 10 天数据']
    },
    attendance: {
      label: '员工出勤',
      files: ['data/chartsource/attendance/attendance.csv'],
      time: { field: '日期', min: '2024-11-01', max: '2025-01-20', grains: ['day', 'month'] },
      dims: [
        { field: '部门', label: '部门', card: 5, values: ['运营', '技术', '市场', '人力', '财务'] },
        { field: '姓名', label: '员工', card: 40, values: [] },
        { field: '夜班', label: '是否夜班', card: 2, values: [0, 1] }
      ],
      measures: [
        { field: '加班时长', label: '加班时长', aggs: ['sum', 'mean', 'max'], dirty: true }
      ],
      cleaning: ['存在完全重复行，需要去重', '工号列有前后空格', '部门列有前后空格']
    },
    trade: {
      label: '以旧换新',
      files: ['data/chartsource/trade/trade_in.csv'],
      time: { field: '换新时间', min: '2023-01-01', max: '2025-12-31', grains: ['day', 'month', 'quarter'] },
      dims: [
        { field: '品类', label: '品类', card: 4, values: [] },
        { field: '门店代码', label: '门店', card: 30, values: [], joinDim: 'dim_stores', joinLabel: '区域', joinField: '区域' }
      ],
      measures: [
        { field: '旧物回收价', label: '旧物回收价', aggs: ['sum', 'mean', 'max'], dirty: true },
        { field: '重量', label: '重量', aggs: ['mean', 'max'], dirty: true },
        { field: '新物出厂价', label: '新物出厂价', aggs: ['sum', 'mean'] }
      ],
      cleaning: ['旧物回收价高于原价的行属于录入错误，需要删除', '门店代码大小写与空格不一致，需要规范化']
    }
  },
  intents: {
    quick: { label: '基础小练' },
    trend: { label: '时间趋势' },
    compare: { label: '多指标对比' },
    share: { label: '分类占比' },
    filter: { label: 'TopN 筛选' },
    join: { label: '两表关联' },
    relation: { label: '相关性散点' },
    clean: { label: '数据清洗' },
    prep: { label: '数据预处理' },
    flow: { label: '全流程' }
  },
  types: {
    clean: { label: '数据清洗' },
    prep: { label: '数据预处理' },
    viz: { label: '数据可视化' },
    flow: { label: '全流程' }
  },
  levels: ['基础', '入门', '中等', '困难']
};

(function() {
  'use strict';

  var C = window.DT_CATALOG;

  // 调试入口：?dtlib=pyecharts / ?dttype=clean / ?dtextra=zoom 可强制出题方向（仅影响本页生成）
  try {
    var qs = new URLSearchParams(location.search);
    if (qs.get('dtlib')) window.DT_FORCE_LIB = qs.get('dtlib');
    if (qs.get('dtintent')) window.DT_FORCE_INTENT = qs.get('dtintent');
    if (qs.get('dttype')) window.DT_FORCE_TYPE = qs.get('dttype');
    if (qs.get('dtextra')) window.DT_FORCE_EXTRA = qs.get('dtextra');
  } catch (e) {}

  var LEVELS = ['基础', '入门', '中等', '困难'];
  var TYPE_LABEL = { clean: '数据清洗', prep: '数据预处理', viz: '数据可视化', flow: '全流程' };

  var GRAIN_TEXT = { day: '按天', month: '按月', quarter: '按季度' };
  var GRAIN_UNIT = { day: '天', month: '月', quarter: '季度' };
  var GRAIN_LABEL = { day: '日期', month: '月份', quarter: '季度' };
  var AGG_TEXT = { sum: '合计', mean: '平均', max: '最高', min: '最低', count: '条数', nunique: '去重数' };
  var CHART_CN = { bar: '柱状图', line: '折线图', pie: '饼图' };

  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function chance(p) { return Math.random() < p; }
  function shuffled(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function levelIdx(level) {
    var i = LEVELS.indexOf(level);
    return i >= 0 ? i + 1 : 1;
  }

  // 统一写入题型/难度，保证 DTBuildSpec 能按档位过滤
  function finish(type, level, spec, meta) {
    spec.type = type;
    spec.difficulty = level;
    meta.type = type;
    meta.typeLabel = TYPE_LABEL[type];
    meta.difficulty = level;
    return { spec: spec, meta: meta };
  }

  var LIB_CLASS = { line: 'Line', bar: 'Bar', pie: 'Pie', scatter: 'Scatter' };

  // 双库轮换：原生 ECharts option 与 pyecharts 各一半（DT_FORCE_LIB 仅用于调试/验证）
  function libFor() {
    if (window.DT_FORCE_LIB === 'option' || window.DT_FORCE_LIB === 'pyecharts') return window.DT_FORCE_LIB;
    return Math.random() < 0.5 ? 'option' : 'pyecharts';
  }

  // 附加题：部分图表题要求加 dataZoom（拖动预览）；饼图/散点不适用。
  // ?dtextra=zoom 强制附加、?dtextra=none 关闭
  function zoomExtra(chartType) {
    if (chartType === 'pie' || chartType === 'scatter') return false;
    if (window.DT_FORCE_EXTRA === 'zoom') return true;
    if (window.DT_FORCE_EXTRA === 'none') return false;
    return chance(0.3);
  }

  // allowZoom：只有中等/困难档才附加 dataZoom
  function viz(spec, chartType, chartText, allowZoom) {
    var lib = libFor();
    spec.lib = lib;
    var out;
    if (lib === 'pyecharts') {
      out = {
        title: '可视化用 pyecharts 完成（' + LIB_CLASS[chartType] + '）。',
        outputs: ['chart：' + chartText + '；交付 pyecharts 图表对象，变量名 chart']
      };
    } else if (spec.intent === 'relation') {
      out = {
        title: '可视化用原生 ECharts option 完成。',
        outputs: ['option：' + chartText]
      };
    } else {
      out = {
        title: '可视化用原生 ECharts 完成（图表写在 index.html 里）。',
        outputs: ['index.html：' + chartText + '（数据取 window.RESULT）']
      };
    }
    if (allowZoom && zoomExtra(chartType)) {
      spec.extra = 'zoom';
      out.title += ' 附加：给图表加 dataZoom（slider 拖动 / inside 滚轮缩放），支持拖动预览。';
      out.outputs.push('附加：dataZoom 缩略轴——slider 可拖动、inside 滚轮缩放，图表可拖动预览');
    }
    return out;
  }

  function tablesWith(pred) {
    return Object.keys(C.tables).filter(function(k) { return pred(C.tables[k]); });
  }

  function dimValues(tbl, dim) {
    if (dim.values && dim.values.length) return dim.values;
    if (dim.field === '品类') {
      return tbl.label === '以旧换新' ? ['手机', '笔记本', '平板', '家电']
        : ['文学', '计算机', '少儿', '经管', '教育', '生活'];
    }
    return null;
  }

  // 可用维度：排除"是否 XX"这类布尔维度（不适合当分组维度）
  function usableDims(tbl, min, max) {
    return (tbl.dims || []).filter(function(d) {
      return d.card >= min && d.card <= max && !/^是否/.test(d.label);
    });
  }

  function measureLabel(m, agg) {
    return m.label + (agg === 'mean' ? '平均值' : agg === 'sum' ? '合计' : agg === 'max' ? '最大值' : agg === 'min' ? '最小值' : '');
  }

  // 只提示与本题实际用到字段相关的清洗要求
  function cleaningFor(key, spec) {
    var cols = [];
    (spec.measures || []).forEach(function(m) { cols.push(m.field); });
    (spec.dims || []).forEach(function(d) { cols.push(d); });
    if (spec.measure) cols.push(spec.measure);
    if (spec.x) cols.push(spec.x);
    if (spec.y) cols.push(spec.y);
    if (spec.filter) cols.push(spec.filter.field);
    if (spec.join) cols.push(spec.join.field);
    function has(f) { return cols.indexOf(f) >= 0; }
    var notes = [];
    if (key === 'weather') {
      if (has('降雨量')) notes.push('降雨量里有 -1 这类越界值，需要置空');
      if (has('风速')) notes.push('风速里有一条 60 的异常录入，需要置空');
    } else if (key === 'ads') {
      notes.push('存在"购买但未点击"的矛盾行与完全重复行，需要剔除');
    } else if (key === 'bookstore') {
      if (has('金额')) notes.push('金额列偶有 ¥ 符号与空值，空值行忽略');
      notes.push('表中存在完全重复行，需要去重');
      if (has('门店代码')) notes.push('门店代码大小写与空格不一致，需要规范化');
      notes.push('广东门店缺最后 10 天数据');
    } else if (key === 'attendance') {
      if (has('部门')) notes.push('部门列有前后空格，需要去掉');
      if (has('工号')) notes.push('工号列有前后空格，需要去掉');
      notes.push('存在完全重复行，需要去重');
    } else if (key === 'trade') {
      if (has('旧物回收价') || has('旧物原价')) notes.push('旧物回收价高于原价的行属于录入错误，需要删除');
      if (has('门店代码')) notes.push('门店代码大小写与空格不一致，需要规范化');
    }
    return notes.length ? '注意：' + notes.join('；') + '。' : '';
  }

  // ---------------------------------------------------------------- 数据可视化 · 基础（quick）
  // 只用单文件、字段干净的表，结果控制在 3~4 行，参考解 5~6 行。
  var QUICK_TABLES = {
    weather: {
      dims: [{ field: '城市', label: '城市', card: 3 }],
      measures: [
        { field: '平均温', label: '平均气温', alias: '均温', aggs: ['mean'] },
        { field: '最高温', label: '最高气温', alias: '最高温度', aggs: ['mean', 'max'] },
        { field: '日照时数', label: '日照时数', alias: '日照', aggs: ['sum', 'mean'] }
      ],
      filters: [{ field: '平均温', op: '>', value: 10 }, { field: '最高温', op: '>', value: 20 }]
    },
    ads: {
      dims: [{ field: '渠道', label: '渠道', card: 4 }, { field: '设备', label: '设备', card: 3 }],
      measures: [
        { field: '停留秒数', label: '停留时长', alias: '停留时间', aggs: ['mean', 'max'] },
        { field: '订单金额', label: '订单金额', alias: '成交金额', aggs: ['sum', 'mean'] }
      ],
      filters: [{ field: '停留秒数', op: '>', value: 20 }, { field: '订单金额', op: '>', value: 100 }]
    },
    trade: {
      dims: [{ field: '品类', label: '品类', card: 4 }],
      measures: [
        { field: '旧物回收价', label: '旧物回收价', alias: '回收价', aggs: ['mean', 'max'] },
        { field: '新物出厂价', label: '新物出厂价', alias: '出厂价', aggs: ['mean', 'sum'] },
        { field: '重量', label: '重量', alias: '重量值', aggs: ['mean'] }
      ],
      filters: [{ field: '旧物回收价', op: '>', value: 1000 }, { field: '新物出厂价', op: '>', value: 5000 }]
    }
  };

  function buildQuick() {
    var key = pick(Object.keys(QUICK_TABLES));
    var tbl = QUICK_TABLES[key];
    var dim = pick(tbl.dims);
    var m = pick(tbl.measures);
    var op = pick(['rename_top', 'filter_bar', 'count_pie']);
    var n = Math.min(dim.card || 4, pick([3, 4]));
    var chartType = op === 'count_pie' ? 'pie' : (op === 'rename_top' ? pick(['bar', 'line']) : 'bar');
    var lib = libFor();
    var spec = {
      intent: 'quick', op: op, table: key, lib: lib,
      dim: dim.field, dimLabel: dim.label, measure: m.field,
      chartType: chartType, topN: n
    };
    var title, outputs, chartText;
    if (op === 'rename_top') {
      var agg = pick(m.aggs);
      spec.newName = m.alias;
      spec.agg = agg;
      title = '把「' + m.field + '」列改名为「' + m.alias + '」，按' + dim.label +
        '汇总' + AGG_TEXT[agg] + '后，取前 ' + n + ' 名用' + CHART_CN[chartType] + '展示。';
      outputs = ['result：' + dim.label + ' / ' + m.alias + '（前 ' + n + ' 行，降序）'];
      chartText = CHART_CN[chartType] + '，x 轴为' + dim.label + '，一条数据系列';
    } else if (op === 'filter_bar') {
      var agg2 = pick(m.aggs);
      var flt = pick(tbl.filters);
      spec.agg = agg2;
      spec.filter = { field: flt.field, op: flt.op, value: flt.value };
      title = '只看「' + flt.field + '」' + flt.op + ' ' + flt.value + ' 的记录，按' + dim.label +
        '统计' + m.label + AGG_TEXT[agg2] + '，取前 ' + n + ' 名用柱状图展示。';
      outputs = ['result：' + dim.label + ' / ' + m.field + '（前 ' + n + ' 行，降序）'];
      chartText = '柱状图，x 轴为' + dim.label + '，一条数据系列';
    } else {
      title = '统计各' + dim.label + '的记录条数，取数量最多的前 ' + n + ' 个，用饼图展示占比。';
      outputs = ['result：' + dim.label + ' / 数量（前 ' + n + ' 行，降序）'];
      chartText = '饼图，series.data 为 {name, value} 数组';
    }
    if (lib === 'pyecharts') {
      title += ' 可视化用 pyecharts 完成（' + LIB_CLASS[chartType] + '）。';
      outputs.push('chart：' + chartText + '；交付 pyecharts 图表对象，变量名 chart');
    } else {
      title += ' 可视化用原生 ECharts 完成（图表写在 index.html 里）。';
      outputs.push('index.html：' + chartText + '（数据取 window.RESULT）');
    }
    return finish('viz', '基础', spec, {
      title: title,
      outputs: outputs,
      allowed: [chartType], ordered: op !== 'count_pie',
      files: C.tables[key].files
    });
  }

  // ---------------------------------------------------------------- 可视化通用 builder（按档次共用）

  function buildTrend(level, keys, raw) {
    keys = keys && keys.length ? keys : tablesWith(function(t) { return t.time && t.measures.length; });
    var key = pick(keys);
    var tbl = C.tables[key];
    var m = pick(tbl.measures);
    var agg = m.aggs.indexOf('sum') === 0 ? (chance(0.6) ? 'sum' : pick(m.aggs)) : pick(m.aggs);
    var grainPool = tbl.time.grains.slice();
    var spanDays = (new Date(tbl.time.max) - new Date(tbl.time.min)) / 86400000;
    if (spanDays > 120) grainPool = grainPool.filter(function(g) { return g !== 'day'; });
    var grain = pick(grainPool.length ? grainPool : tbl.time.grains);
    var dim = tbl.dims && tbl.dims[0];
    var splitDims = (tbl.dims || []).filter(function(d) {
      return d.card <= 3 && !/^是否/.test(d.label);
    });
    var splitDim = (splitDims.length && chance(0.35)) ? pick(splitDims) : null;
    var split = splitDim ? [splitDim.field] : null;
    var filter = null;
    if (dim && !split && chance(0.4)) {
      var vals = dimValues(tbl, dim);
      if (vals) filter = { field: dim.field, op: '==', value: pick(vals) };
    }
    var spec = {
      intent: 'trend', table: key, time: tbl.time.field, grain: grain,
      measure: m.field, measureLabel: m.label, agg: agg,
      split: split, filter: filter
    };
    if (raw) spec.raw = true;
    var scope = filter ? filter.value + '的' : (splitDim ? '各' + splitDim.label + '的' : '');
    var texts = [
      '统计' + scope + m.label + GRAIN_TEXT[grain] + '的' + AGG_TEXT[agg] + '，用折线图展示变化趋势。',
      '用折线图呈现' + scope + m.label + '各' + GRAIN_UNIT[grain] + '的' + AGG_TEXT[agg] + '。',
      '把' + scope + m.label + GRAIN_TEXT[grain] + '汇总后画成折线图，观察趋势。'
    ];
    var fillNote = (splitDim && agg === 'sum') ? '某个时间点没有记录的系列按 0 计。' : '';
    var cols = [GRAIN_LABEL[grain]].concat(splitDim ? ['各' + splitDim.label + '一列'] : ['值']);
    var v = viz(spec, 'line', '折线图，x 轴为' + GRAIN_LABEL[grain] +
      (splitDim ? '，每个' + splitDim.label + '一条线' : '，一条数据系列'), level !== '入门');
    return finish('viz', level, spec, {
      title: pick(texts) + fillNote + v.title + (raw ? '' : cleaningFor(key, spec)),
      outputs: ['result：' + cols.join(' / ') + '（按时间升序）'].concat(v.outputs),
      allowed: ['line'], ordered: true, files: tbl.files
    });
  }

  function buildCompare(level, keys, raw) {
    var pool = (keys && keys.length ? keys : tablesWith(function(t) {
      return t.measures.length >= 2 && t.dims.some(function(d) { return d.card >= 2; });
    })).filter(function(k) {
      var t = C.tables[k];
      return t.measures.length >= 2 && t.dims.some(function(d) { return d.card >= 2; });
    });
    if (!pool.length) throw new Error('无可比维度');
    var key = pick(pool);
    var tbl = C.tables[key];
    var dimsPool = usableDims(tbl, 2, 12);
    if (!dimsPool.length) throw new Error('无可比维度');
    var dim = pick(dimsPool);
    var m1 = pick(tbl.measures);
    var m2 = pick(tbl.measures.filter(function(m) { return m.field !== m1.field; }));
    // 两个指标必须支持同一个聚合函数，否则需求文字与实际计算会不一致
    var common = m1.aggs.filter(function(a) { return m2.aggs.indexOf(a) >= 0; });
    if (!common.length) throw new Error('两个指标没有公共聚合');
    var agg = pick(common);
    var join = null;
    if (!raw && dim.joinDim && chance(0.5)) {
      join = { dim: dim.joinDim, key: dim.field, field: dim.joinField };
    }
    var spec = {
      intent: 'compare', table: key, agg: agg,
      dims: [dim.joinDim && join ? dim.joinField : dim.field],
      measures: [{ field: m1.field, agg: agg, label: m1.label },
        { field: m2.field, agg: agg, label: m2.label }],
      join: join
    };
    if (raw) spec.raw = true;
    var dimName = join ? dim.joinLabel : dim.label;
    var texts = [
      '对比各' + dimName + '的' + m1.label + '与' + m2.label + '（都取' + AGG_TEXT[agg] + '），用柱状图展示。',
      '按' + dimName + '汇总' + m1.label + '和' + m2.label + '的' + AGG_TEXT[agg] + '，画成柱状图对比两个指标。',
      '想知道不同' + dimName + '在' + m1.label + '和' + m2.label + '上的差异，请用柱状图呈现。'
    ];
    var v = viz(spec, 'bar', '柱状图，x 轴为' + dimName + '，两条数据系列', level !== '入门');
    return finish('viz', level, spec, {
      title: pick(texts) + v.title + (raw ? '' : cleaningFor(key, spec)),
      outputs: ['result：' + dimName + ' / ' + m1.label + ' / ' + m2.label].concat(v.outputs),
      allowed: ['bar'], ordered: false, files: tbl.files
    });
  }

  function buildShare(level, keys, raw) {
    var pool = (keys && keys.length ? keys : tablesWith(function(t) {
      return t.measures.length && t.dims.some(function(d) { return d.card >= 2 && d.card <= 10; });
    })).filter(function(k) {
      var t = C.tables[k];
      return t.measures.length && t.dims.some(function(d) { return d.card >= 2 && d.card <= 10; });
    });
    if (!pool.length) throw new Error('无占比维度');
    var key = pick(pool);
    var tbl = C.tables[key];
    var dimsPool = usableDims(tbl, 2, 10);
    if (!dimsPool.length) throw new Error('无占比维度');
    var dim = pick(dimsPool);
    var m = pick(tbl.measures.filter(function(x) { return x.field !== '单价'; }));
    var agg = m.aggs.indexOf('sum') >= 0 ? 'sum' : m.aggs[0];
    var spec = {
      intent: 'share', table: key, dims: [dim.field],
      measures: [{ field: m.field, agg: agg, label: m.label }]
    };
    if (raw) spec.raw = true;
    var texts = [
      '用饼图展示各' + dim.label + '的' + m.label + '占比。',
      '各' + dim.label + '对' + m.label + '的贡献如何？请用饼图表示。',
      '把' + m.label + '按' + dim.label + '拆开，用饼图呈现占比关系。'
    ];
    var v = viz(spec, 'pie', '饼图，series.data 为 {name, value} 数组', false);
    return finish('viz', level, spec, {
      title: pick(texts) + v.title + (raw ? '' : cleaningFor(key, spec)),
      outputs: ['result：' + dim.label + ' / 值（顺序不限）'].concat(v.outputs),
      allowed: ['pie'], ordered: false, files: tbl.files
    });
  }

  function buildFilter(level, keys, raw) {
    var pool = (keys && keys.length ? keys : tablesWith(function(t) {
      return t.measures.length && t.dims.some(function(d) { return d.card >= 3; });
    })).filter(function(k) {
      var t = C.tables[k];
      return t.measures.length && t.dims.some(function(d) { return d.card >= 3; });
    });
    if (!pool.length) throw new Error('无筛选维度');
    var key = pick(pool);
    var tbl = C.tables[key];
    var dimsPool = usableDims(tbl, 3, raw ? 12 : 60);
    if (!dimsPool.length) throw new Error('无筛选维度');
    var dim = pick(dimsPool);
    var m = pick(tbl.measures);
    var agg = m.aggs.indexOf('sum') >= 0 ? 'sum' : m.aggs[0];
    var n = pick([2, 3, 5]);
    var filter = null;
    var others = tbl.dims.filter(function(d) { return d.field !== dim.field && d.card >= 2; });
    if (others.length) {
      var fd = pick(others);
      var vals = dimValues(tbl, fd);
      if (vals && vals.length) {
        filter = { field: fd.field, op: '==', value: pick(vals) };
      }
    }
    if (!filter) {
      var nums = tbl.measures.filter(function(x) { return x.aggs.indexOf('mean') >= 0; });
      if (nums.length) filter = { field: nums[0].field, op: '>', value: 0 };
    }
    var spec = {
      intent: 'filter', table: key, dims: [dim.field], topN: n,
      measures: [{ field: m.field, agg: agg, label: m.label }], filter: filter
    };
    if (raw) spec.raw = true;
    var cond = filter
      ? (filter.op === '==' ? '只看' + filter.field + '为' + filter.value + '的记录，' : '忽略' + filter.field + '为空或为 0 的记录，')
      : '';
    var texts = [
      cond + '找出' + m.label + AGG_TEXT[agg] + '最高的 ' + n + ' 个' + dim.label + '，用柱状图从高到低展示。',
      cond + '按' + dim.label + '汇总' + m.label + '，取' + AGG_TEXT[agg] + '前 ' + n + ' 名，画成降序柱状图。',
      cond + '哪些' + dim.label + '的' + m.label + '最突出？列出前 ' + n + ' 个并用柱状图展示。'
    ];
    var v = viz(spec, 'bar', '柱状图，x 轴为' + dim.label + '，一条数据系列', level !== '入门');
    return finish('viz', level, spec, {
      title: pick(texts) + v.title + (raw ? '' : cleaningFor(key, spec)),
      outputs: ['result：' + dim.label + ' / 值（' + n + ' 行，降序）'].concat(v.outputs),
      allowed: ['bar'], ordered: true, files: tbl.files
    });
  }

  function buildJoin(level) {
    var keys = tablesWith(function(t) {
      return t.dims.some(function(d) { return !!d.joinDim; }) && t.measures.length;
    });
    var key = pick(keys);
    var tbl = C.tables[key];
    var dim = pick(tbl.dims.filter(function(d) { return !!d.joinDim; }));
    var m = pick(tbl.measures);
    var agg = m.aggs.indexOf('sum') >= 0 ? 'sum' : m.aggs[0];
    var filter = null;
    if (chance(0.35)) {
      var other = tbl.dims.filter(function(d) { return !d.joinDim; })[0];
      var vals = other ? dimValues(tbl, other) : null;
      if (vals && vals.length) filter = { field: other.field, op: '==', value: pick(vals) };
    }
    var spec = {
      intent: 'join', table: key, dims: [dim.field], filter: filter,
      measures: [{ field: m.field, agg: agg, label: m.label }],
      join: { dim: dim.joinDim, key: dim.field, field: dim.joinField }
    };
    var texts = [
      '把' + tbl.label + '记录与门店维表关联，按' + dim.joinLabel + '统计' + m.label + AGG_TEXT[agg] + '，用柱状图展示。',
      '先用门店代码把' + tbl.label + '和维表连起来，再按' + dim.joinLabel + '汇总' + m.label + '，画柱状图。',
      '不同' + dim.joinLabel + '的' + m.label + AGG_TEXT[agg] + '是多少？关联维表后用柱状图呈现。'
    ];
    var v = viz(spec, 'bar', '柱状图，x 轴为' + dim.joinLabel + '，一条数据系列', true);
    return finish('viz', level, spec, {
      title: pick(texts) + v.title + cleaningFor(key, spec),
      outputs: ['result：' + dim.joinLabel + ' / 值（顺序不限）'].concat(v.outputs),
      allowed: ['bar'], ordered: false, files: tbl.files.concat(['data/chartsource/bookstore/dim_stores.csv'])
    });
  }

  function buildRelation(level) {
    // 散点需要逐点对齐，只用天气（365 天、无重复时间点，量级适中）
    var key = 'weather';
    var tbl = C.tables[key];
    var pool = tbl.measures.slice();
    var x = pick(pool);
    var y = pick(pool.filter(function(m) { return m.field !== x.field; }));
    var spec = { intent: 'relation', table: key, x: x.field, y: y.field, xLabel: x.label, yLabel: y.label };
    var texts = [
      '分析' + x.label + '与' + y.label + '的相关性，用散点图展示，并给出样本量与相关系数。',
      x.label + '和' + y.label + '是否有关系？请用散点图呈现，并算出相关系数。',
      '把' + x.label + '作为横轴、' + y.label + '作为纵轴画散点图，同时给出相关系数。'
    ];
    var v = viz(spec, 'scatter', '散点图，series.data 为 [x, y] 点集', false);
    return finish('viz', level, spec, {
      title: pick(texts) + v.title + cleaningFor(key, spec),
      outputs: ['result：样本数 / 相关系数（1 行）'].concat(v.outputs),
      allowed: ['scatter'], ordered: false, files: tbl.files
    });
  }

  // 可视化：按难度分档选表与题型
  var VIZ_RAW_TABLES = ['weather', 'ads', 'attendance'];   // 原始数据即可用（日期标准、维度干净）
  var VIZ_MID_TABLES = ['weather', 'ads'];                 // 清洗后不含 .str.* 的表
  var VIZ_HARD_TABLES = ['bookstore', 'trade'];            // 清洗含 .str.* 的表

  function buildViz(level) {
    if (level === '基础') return buildQuick();
    var fns;
    if (level === '入门') {
      fns = [
        function() { return buildTrend('入门', VIZ_RAW_TABLES, true); },
        function() { return buildCompare('入门', VIZ_RAW_TABLES, true); },
        function() { return buildShare('入门', VIZ_RAW_TABLES, true); },
        function() { return buildFilter('入门', VIZ_RAW_TABLES, true); }
      ];
    } else if (level === '中等') {
      fns = [
        function() { return buildTrend('中等', VIZ_MID_TABLES, false); },
        function() { return buildCompare('中等', VIZ_MID_TABLES, false); },
        function() { return buildShare('中等', VIZ_MID_TABLES, false); },
        function() { return buildFilter('中等', VIZ_MID_TABLES, false); },
        function() { return buildRelation('中等'); }
      ];
    } else {
      fns = [
        function() { return buildJoin('困难'); },
        function() { return buildTrend('困难', VIZ_HARD_TABLES, false); },
        function() { return buildCompare('困难', VIZ_HARD_TABLES, false); },
        function() { return buildShare('困难', VIZ_HARD_TABLES, false); },
        function() { return buildFilter('困难', VIZ_HARD_TABLES, false); }
      ];
    }
    return pick(fns)();
  }

  // ---------------------------------------------------------------- 数据清洗（clean）
  // key 必须与 data/datatask/executors.py 的 CLEAN 规则 key 一致
  // lvl: 1 基础 2 入门 3 中等 4 困难（.str.* / 日期解析等进阶操作只在 lvl 4）
  var CLEAN_RULES = {
    weather: [
      { key: 'rain', lvl: 2, text: '降雨量为负属于录入错误，置为空值' },
      { key: 'wind', lvl: 2, text: '风速超过 40 属于异常录入，置为空值' },
      { key: 'snow', lvl: 3, text: '降雪日为 1 但没有降雪量的记录，把降雪日改回 0' }
    ],
    ads: [
      { key: 'contradict', lvl: 3, text: '「购买但未点击」的矛盾行需要删除' },
      { key: 'nopay', lvl: 3, text: '标记了购买但订单金额为空的记录需要删除' },
      { key: 'stay', lvl: 2, text: '停留秒数为负属于异常，置为空值' },
      { key: 'dedup', lvl: 1, text: '完全重复的行需要去重' }
    ],
    bookstore: [
      { key: 'time', lvl: 4, text: '销售日期混用了「.」和「/」分隔符，解析成日期时间' },
      { key: 'code', lvl: 4, text: '门店代码大小写与前后空格不一致，统一成大写去空格' },
      { key: 'book', lvl: 4, text: '书名前后有多余空格，去掉首尾空格' },
      { key: 'amount', lvl: 4, text: '金额列带「¥」与千分位逗号，去掉后转成数值' },
      { key: 'fill', lvl: 4, deps: ['amount'], text: '金额为空但数量、单价、折扣齐全的行，按「数量 × 单价 × 折扣」补齐金额（保留 2 位小数）' },
      { key: 'neg', lvl: 3, text: '数量为负且未标记退货的行属于错误记录，删除' },
      { key: 'dropna', lvl: 4, deps: ['amount', 'fill'], text: '金额或数量仍然为空的残缺行，删除' },
      { key: 'dedup', lvl: 1, text: '完全重复的行需要去重' }
    ],
    attendance: [
      { key: 'emp', lvl: 4, text: '工号前后有多余空格，去掉首尾空格' },
      { key: 'clock', lvl: 4, text: '早班打卡时间缺少前导零（如 9:08），补成两位小时' },
      { key: 'dedup', lvl: 1, text: '完全重复的行需要去重' }
    ],
    trade: [
      { key: 'time', lvl: 4, text: '换新时间混用了「.」和「/」分隔符且缺前导零，解析成日期时间' },
      { key: 'code', lvl: 4, text: '门店代码大小写与前后空格不一致，统一成大写去空格' },
      { key: 'price', lvl: 1, text: '旧物回收价高于旧物原价的行属于录入错误，删除' },
      { key: 'weight', lvl: 1, text: '重量缺失的行无法计算，删除' },
      { key: 'dedup', lvl: 1, text: '完全重复的行需要去重' }
    ]
  };

  function ruleByKey(rules, key) {
    for (var i = 0; i < rules.length; i++) {
      if (rules[i].key === key) return rules[i];
    }
    return null;
  }

  // 按档位挑一组清洗规则：基础 1 条(1 级) / 入门 2 条(含 2 级) / 中等 2~3 条(含 3 级) / 困难 3 条(含 4 级)
  function chooseCleanKeys(table, level) {
    var rules = CLEAN_RULES[table] || [];
    var maxLvl = levelIdx(level);
    var want = { '基础': 1, '入门': 2, '中等': chance(0.5) ? 3 : 2, '困难': 3 }[level] || 1;
    var pool = rules.filter(function(r) { return (r.lvl || 1) <= maxLvl; });
    if (pool.length < want) want = pool.length;
    if (!want) return null;

    var chosen = {};
    var order = shuffled(pool);
    var count = 0;
    for (var i = 0; i < order.length && count < want; i++) {
      if (chosen[order[i].key]) continue;
      chosen[order[i].key] = true;
      count++;
    }
    // 依赖展开（如补金额 → 先转数值）
    var changed = true;
    while (changed) {
      changed = false;
      for (var k in chosen) {
        var r = ruleByKey(rules, k);
        (r && r.deps || []).forEach(function(d) {
          if (!chosen[d]) { chosen[d] = true; changed = true; }
        });
      }
    }
    // 校验：不能超过当前档位；基础 1 条即可，入门要 2 条，中等/困难至少含一条该档位规则
    var hitNeed = level === '入门';
    for (var kk in chosen) {
      var rr = ruleByKey(rules, kk);
      if (!rr || (rr.lvl || 1) > maxLvl) return null;
      if ((rr.lvl || 1) === maxLvl) hitNeed = true;
    }
    if (!hitNeed) return null;
    if (level === '入门' && count < 2) return null;
    return rules.filter(function(r) { return chosen[r.key]; }).map(function(r) { return r.key; });
  }

  function buildClean(level) {
    var tables = shuffled(Object.keys(CLEAN_RULES));
    for (var i = 0; i < tables.length; i++) {
      var key = tables[i];
      var keys = chooseCleanKeys(key, level);
      if (!keys || !keys.length) continue;
      var tbl = C.tables[key];
      var rules = CLEAN_RULES[key];
      var steps = rules.filter(function(r) { return keys.indexOf(r.key) >= 0; })
        .map(function(r, idx) { return (idx + 1) + ') ' + r.text; }).join('；');
      var mergeNote = tbl.files.length > 1 ? '（' + tbl.files.length + ' 张分省表先合并成一张）' : '';
      var texts = [
        '把' + tbl.label + '数据清洗成规范表格' + mergeNote + '：' + steps + '。',
        '这份' + tbl.label + '数据有几处脏点，请按下面的要求清洗' + mergeNote + '：' + steps + '。'
      ];
      var spec = { intent: 'clean', table: key, rules: keys };
      return finish('clean', level, spec, {
        title: pick(texts),
        outputs: ['result：清洗后的完整表（列名与列顺序保持原样）'],
        allowed: [], ordered: false, files: tbl.files,
        kind: 'table'
      });
    }
    throw new Error('暂无可用的清洗题组合：' + level);
  }

  // ---------------------------------------------------------------- 数据预处理（prep）
  // 操作都作用在"原始单表"上，只使用教材讲过的基础 API；.str.* 只在困难档出现。
  var PREP_TABLES = {
    weather: { label: '天气', file: 'data/chartsource/weather/weather.csv' },
    ads: { label: '广告投放', file: 'data/chartsource/ads/ads_funnel.csv' },
    trade: { label: '以旧换新', file: 'data/chartsource/trade/trade_in.csv' },
    attendance: { label: '员工出勤', file: 'data/chartsource/attendance/attendance.csv' },
    book_bj: { label: '北京图书销售', file: 'data/chartsource/bookstore/book_sales_beijing.csv' }
  };

  var PREP_OPS = {
    weather: [
      { kind: 'dropna', field: '降雨量', lvl: 1 },
      { kind: 'fillna_mean', field: '降雨量', lvl: 1 },
      { kind: 'fillna_mean', field: '风速', lvl: 1 },
      { kind: 'fillna_mean', field: '日照时数', lvl: 1 },
      { kind: 'sort_top', field: '降雨量', n: 10, lvl: 1 },
      { kind: 'rename', field: '平均温', to: '平均气温', lvl: 1 },
      { kind: 'filter', field: '降雨量', cmp: '>', value: 30, lvl: 1 },
      { kind: 'new_col', name: '温差', a: '最高温', b: '最低温', how: 'sub', lvl: 2 },
      { kind: 'filter_sort', field: '平均温', cmp: '>', value: 15, sort: '降雨量', n: 15, lvl: 2 },
      { kind: 'normalize', field: '平均温', name: '平均温_归一化', lvl: 3 },
      { kind: 'standardize', field: '平均温', name: '平均温_标准化', lvl: 3 },
      { kind: 'cut', field: '平均温', name: '温度等级', bins: [-50, 0, 15, 50], labels: ['寒冷', '舒适', '炎热'], lvl: 3 },
      { kind: 'fillna_group', field: '降雨量', group: '城市', lvl: 3 },
      { kind: 'get_dummies', field: '城市', lvl: 4 }
    ],
    ads: [
      { kind: 'dedup', lvl: 1 },
      { kind: 'fillna_value', field: '订单金额', value: 0, lvl: 1 },
      { kind: 'filter', field: '是否购买', cmp: '==', value: 1, lvl: 1 },
      { kind: 'sort_top', field: '订单金额', n: 10, lvl: 1 },
      { kind: 'rename', field: '停留秒数', to: '停留时长', lvl: 1 },
      { kind: 'filter_sort', field: '是否购买', cmp: '==', value: 1, sort: '订单金额', n: 10, lvl: 2 },
      { kind: 'filter_sort', field: '停留秒数', cmp: '>', value: 30, sort: '停留秒数', n: 15, lvl: 2 },
      { kind: 'normalize', field: '停留秒数', name: '停留秒数_归一化', lvl: 3 },
      { kind: 'standardize', field: '停留秒数', name: '停留秒数_标准化', lvl: 3 },
      { kind: 'cut', field: '停留秒数', name: '停留档次', bins: [-10, 10, 30, 100], labels: ['短', '中', '长'], lvl: 3 },
      { kind: 'map_values', field: '设备', mapping: { 'iOS': 1, 'Android': 2, 'PC': 3 }, lvl: 3 },
      { kind: 'get_dummies', field: '设备', lvl: 4 }
    ],
    trade: [
      { kind: 'dedup', lvl: 1 },
      { kind: 'dropna', field: '重量', lvl: 1 },
      { kind: 'fillna_mean', field: '重量', lvl: 1 },
      { kind: 'filter', field: '旧物回收价', cmp: '>', value: 3000, lvl: 1 },
      { kind: 'sort_top', field: '新物出厂价', n: 10, lvl: 1 },
      { kind: 'rename', field: '旧物原价', to: '原价', lvl: 1 },
      { kind: 'new_col', name: '新旧差价', a: '新物出厂价', b: '旧物回收价', how: 'sub', lvl: 2 },
      { kind: 'filter_sort', field: '旧物回收价', cmp: '>', value: 2000, sort: '重量', n: 10, lvl: 2 },
      { kind: 'normalize', field: '重量', name: '重量_归一化', lvl: 3 },
      { kind: 'standardize', field: '重量', name: '重量_标准化', lvl: 3 },
      { kind: 'cut', field: '重量', name: '重量等级', bins: [0, 1, 8, 100], labels: ['轻', '中', '重'], lvl: 3 },
      { kind: 'fillna_group', field: '重量', group: '品类', lvl: 3 },
      { kind: 'str_upper', field: '门店代码', lvl: 4 },
      { kind: 'get_dummies', field: '品类', lvl: 4 }
    ],
    attendance: [
      { kind: 'dedup', lvl: 1 },
      { kind: 'dropna', field: '午休开始', lvl: 1 },
      { kind: 'filter', field: '夜班', cmp: '==', value: 1, lvl: 1 },
      { kind: 'sort_top', field: '加班时长', n: 10, lvl: 1 },
      { kind: 'rename', field: '加班时长', to: '加班小时', lvl: 1 },
      { kind: 'filter_sort', field: '夜班', cmp: '==', value: 1, sort: '加班时长', n: 10, lvl: 2 },
      { kind: 'cut', field: '加班时长', name: '加班档位', bins: [-1, 0, 1, 10], labels: ['无', '短', '长'], lvl: 3 },
      { kind: 'normalize', field: '加班时长', name: '加班时长_归一化', lvl: 3 },
      { kind: 'standardize', field: '加班时长', name: '加班时长_标准化', lvl: 3 },
      { kind: 'str_strip', field: '工号', lvl: 4 },
      { kind: 'str_strip', field: '部门', lvl: 4 }
    ],
    book_bj: [
      { kind: 'dedup', lvl: 1 },
      { kind: 'dropna', field: '数量', lvl: 1 },
      { kind: 'sort_top', field: '单价', n: 10, lvl: 1 },
      { kind: 'filter', field: '是否退货', cmp: '==', value: 1, lvl: 1 },
      { kind: 'rename', field: '单价', to: '图书单价', lvl: 1 },
      { kind: 'new_col', name: '实付', a: '数量', b: '单价', how: 'mul', lvl: 2 },
      { kind: 'filter_sort', field: '是否退货', cmp: '==', value: 1, sort: '单价', n: 10, lvl: 2 },
      { kind: 'cut', field: '单价', name: '价位', bins: [0, 50, 100, 500], labels: ['低价', '中价', '高价'], lvl: 3 },
      { kind: 'normalize', field: '单价', name: '单价_归一化', lvl: 3 },
      { kind: 'standardize', field: '单价', name: '单价_标准化', lvl: 3 },
      { kind: 'to_numeric_clean', field: '金额', lvl: 4 },
      { kind: 'str_strip', field: '书名', lvl: 4 },
      { kind: 'str_upper', field: '门店代码', lvl: 4 },
      { kind: 'get_dummies', field: '品类', lvl: 4 }
    ]
  };

  function prepText(o, tableLabel) {
    var f = o.field;
    switch (o.kind) {
      case 'dedup':
        return '把「' + tableLabel + '」中完全重复的行删掉，其余数据保持不变。';
      case 'dropna':
        return '删除「' + f + '」为空的行，其余数据保持不变。';
      case 'fillna_mean':
        return '把「' + f + '」的缺失值用它所在列的平均值填充（四舍五入到 2 位小数）。';
      case 'fillna_value':
        return '「' + f + '」为空表示未成交，把缺失值填成 ' + o.value + '。';
      case 'fillna_group':
        return '把「' + f + '」的缺失值，用同一「' + o.group + '」的平均值填充（四舍五入到 2 位小数）。';
      case 'sort_top':
        return '按「' + f + '」从高到低排序，取前 ' + o.n + ' 行，并重置索引（reset_index(drop=True)）。';
      case 'filter':
        return '只保留「' + f + '」' + o.cmp + ' ' + o.value + ' 的行。';
      case 'filter_sort':
        return '只保留「' + f + '」' + o.cmp + ' ' + o.value + ' 的行，再按「' + o.sort + '」从高到低排序取前 ' + o.n + ' 行，并重置索引。';
      case 'new_col':
        return '新增一列「' + o.name + '」，等于「' + o.a + '」' + (o.how === 'sub' ? ' − ' : ' × ') + '「' + o.b + '」，保留 2 位小数。';
      case 'rename':
        return '把「' + f + '」列改名为「' + o.to + '」，其余数据保持不变。';
      case 'normalize':
        return '对「' + f + '」做 min-max 归一化，结果存进新列「' + o.name + '」（保留 4 位小数）。';
      case 'standardize':
        return '对「' + f + '」做 z-score 标准化，结果存进新列「' + o.name + '」（保留 4 位小数）。';
      case 'cut':
        return '把「' + f + '」按区间 [' + o.bins.join(', ') + '] 分箱，标签依次为 ' + o.labels.join(' / ') + '，结果存进新列「' + o.name + '」。';
      case 'map_values':
        return '把「' + f + '」列映射成数字：' + Object.keys(o.mapping).map(function(k) { return k + '→' + o.mapping[k]; }).join('，') + '。';
      case 'get_dummies':
        return '对「' + f + '」做独热编码（pd.get_dummies(df, columns=[...])），返回编码后的完整表。';
      case 'str_strip':
        return '「' + f + '」前后有多余空格，去掉首尾空格。';
      case 'str_upper':
        return '「' + f + '」大小写与前后空格不一致，统一成大写并去掉首尾空格。';
      case 'to_numeric_clean':
        return '「' + f + '」列带「¥」与千分位逗号，去掉这些字符后转成数值（errors=\'coerce\'）。';
    }
    return '对「' + tableLabel + '」做数据预处理。';
  }

  function buildPrep(level) {
    var target = levelIdx(level);
    var tables = shuffled(Object.keys(PREP_OPS));
    for (var i = 0; i < tables.length; i++) {
      var key = tables[i];
      var all = PREP_OPS[key] || [];
      var exact = all.filter(function(o) { return o.lvl === target; });
      var pool = exact.length ? exact : all.filter(function(o) { return o.lvl <= target; });
      if (!pool.length) continue;
      var op = JSON.parse(JSON.stringify(pick(pool)));
      var tbl = PREP_TABLES[key];
      var spec = { intent: 'prep', table: key, ops: [op] };
      return finish('prep', level, spec, {
        title: prepText(op, tbl.label),
        outputs: ['result：处理后的完整表（列名与列顺序按题目要求）'],
        allowed: [], ordered: false, files: [tbl.file],
        kind: 'table'
      });
    }
    throw new Error('暂无可用的预处理题组合：' + level);
  }

  // ---------------------------------------------------------------- 全流程（flow）
  // 读入 → 按规则清洗 → 聚合 → 画图；难度越高清洗规则越多、图表越复杂。
  var FLOW_MEASURES = {
    weather: [
      { field: '降雨量', label: '降雨量', aggs: ['sum', 'mean'] },
      { field: '平均温', label: '平均气温', aggs: ['mean', 'max'] },
      { field: '日照时数', label: '日照时数', aggs: ['sum', 'mean'] }
    ],
    ads: [
      { field: '停留秒数', label: '停留时长', aggs: ['mean', 'max'] },
      { field: '订单金额', label: '订单金额', aggs: ['sum', 'mean'] },
      { field: '是否点击', label: '点击量', aggs: ['sum'] }
    ],
    trade: [
      { field: '旧物回收价', label: '回收价', aggs: ['sum', 'mean'] },
      { field: '新物出厂价', label: '出厂价', aggs: ['sum', 'mean'] },
      { field: '重量', label: '重量', aggs: ['mean', 'max'] }
    ],
    attendance: [
      { field: '加班时长', label: '加班时长', aggs: ['sum', 'mean', 'max'] }
    ],
    bookstore: [
      { field: '数量', label: '销量', aggs: ['sum'] },
      { field: '金额', label: '销售额', aggs: ['sum'], requireRules: ['amount'] },
      { field: '单价', label: '单价', aggs: ['mean'] }
    ]
  };

  function buildFlow(level) {
    var li = levelIdx(level);
    var tablePool = level === '基础' ? ['ads', 'trade', 'attendance']
      : (level === '入门' ? ['weather', 'ads', 'trade', 'attendance']
        : ['weather', 'ads', 'trade', 'attendance', 'bookstore']);

    for (var attempt = 0; attempt < 40; attempt++) {
      var key = pick(tablePool);
      var tbl = C.tables[key];
      var rules = CLEAN_RULES[key] || [];
      var keys = chooseCleanKeys(key, level);
      if (!keys || !keys.length) continue;

      // 困难档：清洗规则里含「门店代码规范化」时，再关联维表按区域统计
      var join = null;
      var dimsPool = usableDims(tbl, 2, 12).filter(function(d) { return !d.joinDim; });
      if (level === '困难' && (key === 'bookstore' || key === 'trade') && keys.indexOf('code') >= 0) {
        join = { dim: 'dim_stores', key: '门店代码', field: '区域' };
        dimsPool = [{ field: '区域', label: '区域', card: 3, values: [] }];
      }
      if (!dimsPool.length) continue;
      var dim = pick(dimsPool);

      var measures = (FLOW_MEASURES[key] || []).filter(function(m) {
        var need = m.requireRules || [];
        for (var i = 0; i < need.length; i++) {
          if (keys.indexOf(need[i]) < 0) return false;
        }
        return true;
      });
      if (!measures.length) continue;
      var m = pick(measures);
      var agg = pick(m.aggs);
      var filter = null;
      if (li >= 2 && !join && dim.values && dim.values.length && chance(0.35)) {
        filter = { field: dim.field, op: '==', value: pick(dim.values) };
      }
      var topN = (li >= 2 && !join) ? pick([3, 5]) : null;
      var ctype = (level === '基础' || level === '入门') ? 'bar' : (chance(0.25) ? 'pie' : 'bar');
      var lib = level === '基础' || level === '入门' ? 'option' : (level === '困难' ? 'pyecharts' : (chance(0.5) ? 'pyecharts' : 'option'));

      var spec = {
        intent: 'flow', table: key, rules: keys,
        dims: [join ? join.field : dim.field], dimLabel: join ? '区域' : dim.label,
        measure: m.field, measureLabel: m.label, agg: agg,
        filter: filter, topN: topN, join: join, chartType: ctype, lib: lib
      };
      if (level === '困难' && ctype !== 'pie' && chance(0.6)) spec.extra = 'zoom';

      var stepsText = rules.filter(function(r) { return keys.indexOf(r.key) >= 0; })
        .map(function(r, idx) { return (idx + 1) + ') ' + r.text; }).join('；');
      var mergeNote = tbl.files.length > 1 ? '（' + tbl.files.length + ' 张分省表先合并成一张）' : '';
      var scope = join ? '把维表按门店代码关联进来，再按「区域」' : '按「' + dim.label + '」';
      var topText = topN ? ('，取' + AGG_TEXT[agg] + '最高的 ' + topN + ' 名') : '，按值从高到低排序';
      var title = '把' + tbl.label + '数据先清洗' + mergeNote + '：' + stepsText +
        '；然后' + scope + '统计「' + m.field + '」的' + AGG_TEXT[agg] + topText + '，用' + CHART_CN[ctype] + '展示。';
      var outputs = ['result：' + (join ? '区域' : dim.label) + ' / 值' + (topN ? '（' + topN + ' 行，降序）' : '（降序）')];
      var chartText = ctype === 'pie'
        ? '饼图，series.data 为 {name, value} 数组'
        : (CHART_CN[ctype] + '，x 轴为' + (join ? '区域' : dim.label) + '，一条数据系列');
      if (lib === 'pyecharts') {
        title += ' 可视化用 pyecharts 完成（' + LIB_CLASS[ctype] + '）。';
        outputs.push('chart：' + chartText + '；交付 pyecharts 图表对象，变量名 chart');
      } else {
        title += ' 可视化用原生 ECharts 完成（图表写在 index.html 里）。';
        outputs.push('index.html：' + chartText + '（数据取 window.RESULT）');
      }
      if (spec.extra === 'zoom') {
        title += ' 附加：给图表加 dataZoom（slider 拖动 / inside 滚轮缩放），支持拖动预览。';
        outputs.push('附加：dataZoom 缩略轴——slider 可拖动、inside 滚轮缩放，图表可拖动预览');
      }
      var files = tbl.files.slice();
      if (join) files.push('data/chartsource/bookstore/dim_stores.csv');
      return finish('flow', level, spec, {
        title: title,
        outputs: outputs,
        allowed: [ctype],
        ordered: ctype !== 'pie',
        files: files
      });
    }
    throw new Error('暂无可用的全流程题组合：' + level);
  }

  // ---------------------------------------------------------------- 难度/题型 总调度

  function specHash(spec) {
    return JSON.stringify(spec);
  }

  function seenList() {
    try { return JSON.parse(localStorage.getItem('dtSeen') || '[]'); } catch (e) { return []; }
  }

  function markSeen(hash) {
    var list = seenList();
    list.push(hash);
    if (list.length > 80) list = list.slice(-80);
    try { localStorage.setItem('dtSeen', JSON.stringify(list)); } catch (e) {}
  }

  var TYPE_FNS = {
    clean: buildClean,
    prep: buildPrep,
    viz: buildViz,
    flow: buildFlow
  };

  // 在题面里明确写出交付要求：result 变量名 / 图表写在哪个文件
  function withRequirementNote(out) {
    if (!out || !out.meta || !out.spec) return out;
    var needChart = out.meta.allowed && out.meta.allowed.length;
    var note = '【变量要求】把最终表格保存为变量 result';
    if (needChart) {
      if (out.spec.lib === 'pyecharts') note += '，图表保存为变量 chart（pyecharts 图表对象）';
      else if (out.spec.intent === 'relation') note += '，图表保存为变量 option（原生 ECharts option）';
      else note += '，并在 index.html 中写出 ECharts 页面（echarts.init + chart.setOption(option)，数据取 window.RESULT）';
    }
    note += '（变量名不对无法判分）。';
    out.meta.title = out.meta.title + ' ' + note;
    return out;
  }

  // 生成一个不重复且匹配指定题型+难度的题目
  // level: 基础 / 入门 / 中等 / 困难；type: clean / prep / viz / flow（缺省或 '全部' 表示任意题型）
  window.DTBuildSpec = function(level, type) {
    var seen = seenList();
    var target = LEVELS.indexOf(level) >= 0 ? level : '基础';
    var targetType = (type && TYPE_FNS[type]) ? type : null;
    if (!targetType && window.DT_FORCE_TYPE && TYPE_FNS[window.DT_FORCE_TYPE]) {
      targetType = window.DT_FORCE_TYPE;
    }
    var allTypes = Object.keys(TYPE_FNS);

    var best = null;
    var bestFresh = false;
    for (var i = 0; i < 160; i++) {
      var t = targetType || pick(allTypes);
      var fn = TYPE_FNS[t];
      var out;
      try { out = fn(target); } catch (e) { continue; }
      if (!out || !out.spec || !out.meta) continue;
      if (out.spec.difficulty !== target) continue;
      if (targetType && out.meta.type !== targetType) continue;
      var h = specHash(out.spec);
      var fresh = seen.indexOf(h) < 0;
      if (!best || (fresh && !bestFresh)) {
        best = { out: out, hash: h };
        bestFresh = fresh;
      }
      if (fresh) break;
    }
    if (!best) {
      var fbType = targetType || pick(allTypes);
      best = { out: TYPE_FNS[fbType](target), hash: '' };
    }
    best.hash = best.hash || specHash(best.out.spec);
    markSeen(best.hash);
    best.out.spec.hash = best.hash;
    return withRequirementNote(best.out);
  };

  window.DTCatalogStats = function() {
    var count = 0;
    Object.keys(C.tables).forEach(function(k) {
      var t = C.tables[k];
      var aggs = 0;
      t.measures.forEach(function(m) { aggs += m.aggs.length; });
      count += aggs * Math.max(1, (t.dims || []).filter(function(d) { return d.card >= 2; }).length);
    });
    return { tables: Object.keys(C.tables).length, intents: Object.keys(C.intents).length, types: Object.keys(C.types).length, roughCombos: count };
  };
})();
