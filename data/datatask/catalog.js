// data/datatask/catalog.js — 字段元数据 + 意图定义 + 组合生成器
// 生成顺序：先选意图与合法字段组合 → 生成 spec → 执行器现算期望值 → 再生成自然语言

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
    quick: { label: '基础小练', charts: ['bar', 'line', 'pie'] },
    trend: { label: '时间趋势', charts: ['line'], ordered: true },
    compare: { label: '多指标对比', charts: ['bar'] },
    share: { label: '分类占比', charts: ['pie'] },
    filter: { label: 'TopN 筛选', charts: ['bar'], ordered: true },
    join: { label: '两表关联', charts: ['bar'] },
    relation: { label: '相关性散点', charts: ['scatter'] },
    clean: { label: '数据清洗', charts: [] }
  }
};

(function() {
  'use strict';

  var C = window.DT_CATALOG;

  // 调试入口：?dtlib=pyecharts / ?dtintent=clean / ?dtextra=zoom 可强制出题方向（仅影响本页生成）
  try {
    var qs = new URLSearchParams(location.search);
    if (qs.get('dtlib')) window.DT_FORCE_LIB = qs.get('dtlib');
    if (qs.get('dtintent')) window.DT_FORCE_INTENT = qs.get('dtintent');
    if (qs.get('dtextra')) window.DT_FORCE_EXTRA = qs.get('dtextra');
  } catch (e) {}

  var GRAIN_TEXT = { day: '按天', month: '按月', quarter: '按季度' };
  var GRAIN_UNIT = { day: '天', month: '月', quarter: '季度' };
  var GRAIN_LABEL = { day: '日期', month: '月份', quarter: '季度' };
  var AGG_TEXT = { sum: '合计', mean: '平均', max: '最高', min: '最低', count: '条数', nunique: '去重数' };

  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function chance(p) { return Math.random() < p; }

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

  function viz(spec, chartType, chartText) {
    var lib = libFor();
    spec.lib = lib;
    var out;
    if (lib === 'pyecharts') {
      out = {
        title: '可视化用 pyecharts 完成（' + LIB_CLASS[chartType] + '）。',
        outputs: ['chart：' + chartText + '；交付 pyecharts 图表对象，变量名 chart']
      };
    } else {
      out = {
        title: '可视化用原生 ECharts option 完成。',
        outputs: ['option：' + chartText]
      };
    }
    if (zoomExtra(chartType)) {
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

  function cleaningFor(key, spec) {
    return (tbl.cleaning && tbl.cleaning.length) ? '注意：' + tbl.cleaning.join('；') + '。' : '';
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

  function difficultyOf(spec, tbl) {
    if (spec.intent === 'clean') {
      var n = (spec.rules || []).length;
      return n <= 1 ? '基础' : n === 2 ? '进阶' : '挑战';
    }
    var score = 1;
    if (spec.join) score += 1;
    if (spec.filter) score += 1;
    if (spec.split) score += 1;
    if (spec.intent === 'relation') score += 1;
    if (tbl.cleaning && tbl.cleaning.length >= 2) score += 1;
    return score <= 2 ? '基础' : score === 3 ? '进阶' : '挑战';
  }

  // ---------------------------------------------------------------- 基础小练（quick）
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

  var CHART_CN = { bar: '柱状图', line: '折线图', pie: '饼图' };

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
      title += ' 可视化用原生 ECharts option 完成。';
      outputs.push('option：' + chartText);
    }
    return {
      spec: spec,
      meta: {
        title: title,
        outputs: outputs,
        allowed: [chartType], ordered: op !== 'count_pie',
        files: C.tables[key].files, difficulty: '小练'
      }
    };
  }

  // ---------------------------------------------------------------- 各意图的 spec 生成

  function buildTrend() {
    var keys = tablesWith(function(t) { return t.time && t.measures.length; });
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
    var scope = filter ? filter.value + '的' : (splitDim ? '各' + splitDim.label + '的' : '');
    var texts = [
      '统计' + scope + m.label + GRAIN_TEXT[grain] + '的' + AGG_TEXT[agg] + '，用折线图展示变化趋势。',
      '用折线图呈现' + scope + m.label + '各' + GRAIN_UNIT[grain] + '的' + AGG_TEXT[agg] + '。',
      '把' + scope + m.label + GRAIN_TEXT[grain] + '汇总后画成折线图，观察趋势。'
    ];
    var fillNote = (splitDim && agg === 'sum') ? '某个时间点没有记录的系列按 0 计。' : '';
    var cols = [GRAIN_LABEL[grain]].concat(splitDim ? ['各' + splitDim.label + '一列'] : ['值']);
    var v = viz(spec, 'line', '折线图，x 轴为' + GRAIN_LABEL[grain] +
      (splitDim ? '，每个' + splitDim.label + '一条线' : '，一条数据系列'));
    return {
      spec: spec,
      meta: {
        title: pick(texts) + fillNote + v.title + cleaningFor(key, spec),
        outputs: ['result：' + cols.join(' / ') + '（按时间升序）'].concat(v.outputs),
        allowed: ['line'], ordered: true, files: tbl.files, difficulty: difficultyOf(spec, tbl)
      }
    };
  }

  function buildCompare() {
    var keys = tablesWith(function(t) {
      return t.measures.length >= 2 && t.dims.some(function(d) { return d.card >= 2; });
    });
    var key = pick(keys);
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
    if (dim.joinDim && chance(0.5)) {
      join = { dim: dim.joinDim, key: dim.field, field: dim.joinField };
    }
    var spec = {
      intent: 'compare', table: key, agg: agg,
      dims: [dim.joinDim && join ? dim.joinField : dim.field],
      measures: [{ field: m1.field, agg: agg, label: m1.label },
        { field: m2.field, agg: agg, label: m2.label }],
      join: join
    };
    var dimName = join ? dim.joinLabel : dim.label;
    var texts = [
      '对比各' + dimName + '的' + m1.label + '与' + m2.label + '（都取' + AGG_TEXT[agg] + '），用柱状图展示。',
      '按' + dimName + '汇总' + m1.label + '和' + m2.label + '的' + AGG_TEXT[agg] + '，画成柱状图对比两个指标。',
      '想知道不同' + dimName + '在' + m1.label + '和' + m2.label + '上的差异，请用柱状图呈现。'
    ];
    var v = viz(spec, 'bar', '柱状图，x 轴为' + dimName + '，两条数据系列');
    return {
      spec: spec,
      meta: {
        title: pick(texts) + v.title + cleaningFor(key, spec),
        outputs: ['result：' + dimName + ' / ' + m1.label + ' / ' + m2.label].concat(v.outputs),
        allowed: ['bar'], ordered: false, files: tbl.files, difficulty: difficultyOf(spec, tbl)
      }
    };
  }

  function buildShare() {
    var keys = tablesWith(function(t) {
      return t.measures.length && t.dims.some(function(d) { return d.card >= 2 && d.card <= 10; });
    });
    var key = pick(keys);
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
    var texts = [
      '用饼图展示各' + dim.label + '的' + m.label + '占比。',
      '各' + dim.label + '对' + m.label + '的贡献如何？请用饼图表示。',
      '把' + m.label + '按' + dim.label + '拆开，用饼图呈现占比关系。'
    ];
    var v = viz(spec, 'pie', '饼图，series.data 为 {name, value} 数组');
    return {
      spec: spec,
      meta: {
        title: pick(texts) + v.title + cleaningFor(key, spec),
        outputs: ['result：' + dim.label + ' / 值（顺序不限）'].concat(v.outputs),
        allowed: ['pie'], ordered: false, files: tbl.files, difficulty: difficultyOf(spec, tbl)
      }
    };
  }

  function buildFilter() {
    var keys = tablesWith(function(t) {
      return t.measures.length && t.dims.some(function(d) { return d.card >= 3; });
    });
    var key = pick(keys);
    var tbl = C.tables[key];
    var dimsPool = usableDims(tbl, 3, 60);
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
    var cond = filter
      ? (filter.op === '==' ? '只看' + filter.field + '为' + filter.value + '的记录，' : '忽略' + filter.field + '为空或为 0 的记录，')
      : '';
    var texts = [
      cond + '找出' + m.label + AGG_TEXT[agg] + '最高的 ' + n + ' 个' + dim.label + '，用柱状图从高到低展示。',
      cond + '按' + dim.label + '汇总' + m.label + '，取' + AGG_TEXT[agg] + '前 ' + n + ' 名，画成降序柱状图。',
      cond + '哪些' + dim.label + '的' + m.label + '最突出？列出前 ' + n + ' 个并用柱状图展示。'
    ];
    var v = viz(spec, 'bar', '柱状图，x 轴为' + dim.label + '，一条数据系列');
    return {
      spec: spec,
      meta: {
        title: pick(texts) + v.title + cleaningFor(key, spec),
        outputs: ['result：' + dim.label + ' / 值（' + n + ' 行，降序）'].concat(v.outputs),
        allowed: ['bar'], ordered: true, files: tbl.files, difficulty: difficultyOf(spec, tbl)
      }
    };
  }

  function buildJoin() {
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
    var v = viz(spec, 'bar', '柱状图，x 轴为' + dim.joinLabel + '，一条数据系列');
    return {
      spec: spec,
      meta: {
        title: pick(texts) + v.title + cleaningFor(key, spec),
        outputs: ['result：' + dim.joinLabel + ' / 值（顺序不限）'].concat(v.outputs),
        allowed: ['bar'], ordered: false, files: tbl.files.concat(['data/chartsource/bookstore/dim_stores.csv']),
        difficulty: difficultyOf(spec, tbl)
      }
    };
  }

  function buildRelation() {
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
    var v = viz(spec, 'scatter', '散点图，series.data 为 [x, y] 点集');
    return {
      spec: spec,
      meta: {
        title: pick(texts) + v.title + cleaningFor(key, spec),
        outputs: ['result：样本数 / 相关系数（1 行）'].concat(v.outputs),
        allowed: ['scatter'], ordered: false, files: tbl.files, difficulty: difficultyOf(spec, tbl)
      }
    };
  }

  // ---------------------------------------------------------------- 清洗专项

  // key 必须与 data/datatask/executors.py 的 CLEAN 规则 key 一致
  var CLEAN_RULES = {
    weather: [
      { key: 'rain', text: '降雨量为负属于录入错误，置为空值' },
      { key: 'wind', text: '风速超过 40 属于异常录入，置为空值' },
      { key: 'snow', text: '降雪日为 1 但没有降雪量的记录，把降雪日改回 0' }
    ],
    ads: [
      { key: 'contradict', text: '「购买但未点击」的矛盾行需要删除' },
      { key: 'nopay', text: '标记了购买但订单金额为空的记录需要删除' },
      { key: 'stay', text: '停留秒数为负属于异常，置为空值' },
      { key: 'dedup', text: '完全重复的行需要去重' }
    ],
    bookstore: [
      { key: 'time', text: '销售日期混用了「.」和「/」分隔符，解析成日期时间' },
      { key: 'code', text: '门店代码大小写与前后空格不一致，统一成大写去空格' },
      { key: 'book', text: '书名前后有多余空格，去掉首尾空格' },
      { key: 'amount', text: '金额列带「¥」与千分位逗号，去掉后转成数值' },
      { key: 'fill', text: '金额为空但数量、单价、折扣齐全的行，按「数量 × 单价 × 折扣」补齐金额（保留 2 位小数）' },
      { key: 'neg', text: '数量为负且未标记退货的行属于错误记录，删除' },
      { key: 'dropna', text: '金额或数量仍然为空的残缺行，删除' },
      { key: 'dedup', text: '完全重复的行需要去重' }
    ],
    attendance: [
      { key: 'emp', text: '工号前后有多余空格，去掉首尾空格' },
      { key: 'clock', text: '早班打卡时间缺少前导零（如 9:08），补成两位小时' },
      { key: 'dedup', text: '完全重复的行需要去重' }
    ],
    trade: [
      { key: 'time', text: '换新时间混用了「.」和「/」分隔符且缺前导零，解析成日期时间' },
      { key: 'code', text: '门店代码大小写与前后空格不一致，统一成大写去空格' },
      { key: 'price', text: '旧物回收价高于旧物原价的行属于录入错误，删除' },
      { key: 'weight', text: '重量缺失的行无法计算，删除' },
      { key: 'dedup', text: '完全重复的行需要去重' }
    ]
  };

  function buildClean() {
    var key = pick(Object.keys(CLEAN_RULES));
    var tbl = C.tables[key];
    var rules = CLEAN_RULES[key];
    var n = Math.random() < 0.4 ? 1 : (Math.random() < 0.65 ? 2 : 3);
    n = Math.min(n, rules.length);
    var chosen = {};
    while (Object.keys(chosen).length < n) chosen[pick(rules).key] = true;
    // 依赖修正：补金额要先转数值；删残缺行要先转数值并补齐
    if (chosen.fill) chosen.amount = true;
    if (chosen.dropna) { chosen.amount = true; chosen.fill = true; }
    var keys = rules.filter(function(r) { return chosen[r.key]; }).map(function(r) { return r.key; });
    var steps = rules.filter(function(r) { return chosen[r.key]; })
      .map(function(r, i) { return (i + 1) + ') ' + r.text; }).join('；');
    var mergeNote = tbl.files.length > 1 ? '（' + tbl.files.length + ' 张分省表先合并成一张）' : '';
    var texts = [
      '把' + tbl.label + '数据清洗成规范表格' + mergeNote + '：' + steps + '。',
      '这份' + tbl.label + '数据有几处脏点，请按下面的要求清洗' + mergeNote + '：' + steps + '。'
    ];
    var spec = { intent: 'clean', table: key, rules: keys };
    return {
      spec: spec,
      meta: {
        title: pick(texts),
        outputs: ['result：清洗后的完整表（列名与列顺序保持原样）'],
        allowed: [], ordered: false, files: tbl.files,
        difficulty: difficultyOf(spec, tbl), kind: 'clean'
      }
    };
  }

  var BUILDERS = {
    quick: buildQuick,
    trend: buildTrend, compare: buildCompare, share: buildShare,
    filter: buildFilter, join: buildJoin, relation: buildRelation, clean: buildClean
  };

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

  // 难度节奏：小练穿插在基础/进阶之间，循序渐进
  function targetDifficulty() {
    var plan = ['小练', '基础', '基础', '小练', '进阶', '进阶', '挑战'];
    var n = 0;
    try { n = parseInt(localStorage.getItem('dtLevelN') || '0', 10) || 0; } catch (e) {}
    try { localStorage.setItem('dtLevelN', String(n + 1)); } catch (e) {}
    return plan[n % plan.length];
  }

  function nonQuickKeys() {
    return Object.keys(BUILDERS).filter(function(k) { return k !== 'quick'; });
  }

  // 在题面里明确写出变量命名要求，避免答题者不知道结果该存成什么变量
  function withRequirementNote(out) {
    if (!out || !out.meta || !out.spec) return out;
    var needChart = out.meta.allowed && out.meta.allowed.length;
    var note = '【变量要求】把最终表格保存为变量 result';
    if (needChart) note += '，图表保存为变量 ' + (out.spec.lib === 'pyecharts' ? 'chart' : 'option');
    note += '（变量名不对无法判分）。';
    out.meta.title = out.meta.title + ' ' + note;
    return out;
  }

  // 生成一个不重复且尽量匹配目标难度的题目
  window.DTBuildSpec = function() {
    var seen = seenList();
    var target = targetDifficulty();
    var fallback = null;
    var forced = window.DT_FORCE_INTENT && BUILDERS[window.DT_FORCE_INTENT] ? window.DT_FORCE_INTENT : null;

    for (var i = 0; i < 40; i++) {
      var builder;
      if (forced) builder = BUILDERS[forced];
      else if (target === '小练') builder = buildQuick;
      else builder = BUILDERS[pick(nonQuickKeys())];
      var out;
      try { out = builder(); } catch (e) { continue; }
      if (!out || !out.spec || !out.meta) continue;
      var h = specHash(out.spec);
      if (seen.indexOf(h) >= 0) continue;
      if (!fallback) fallback = { out: out, hash: h };
      if (out.meta.difficulty === target) {
        markSeen(h);
        out.spec.hash = h;
        return withRequirementNote(out);
      }
    }
    if (fallback) {
      markSeen(fallback.hash);
      fallback.out.spec.hash = fallback.hash;
      return withRequirementNote(fallback.out);
    }
    var lastName = (window.DT_FORCE_INTENT && BUILDERS[window.DT_FORCE_INTENT])
      ? window.DT_FORCE_INTENT : pick(Object.keys(BUILDERS));
    var last = BUILDERS[lastName]();
    last.spec.hash = specHash(last.spec);
    markSeen(last.spec.hash);
    return withRequirementNote(last);
  };

  window.DTCatalogStats = function() {
    var count = 0;
    Object.keys(C.tables).forEach(function(k) {
      var t = C.tables[k];
      var aggs = 0;
      t.measures.forEach(function(m) { aggs += m.aggs.length; });
      count += aggs * Math.max(1, (t.dims || []).filter(function(d) { return d.card >= 2; }).length);
    });
    return { tables: Object.keys(C.tables).length, intents: Object.keys(C.intents).length, roughCombos: count };
  };
})();
