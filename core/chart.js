// core/chart.js — 题目内嵌图表（SVG + hover tooltip）
// 支持：scatter（散点图）、line（折线图）、bar（柱状图）
// 数据格式：
//   { type: 'scatter', data: [[x, y], ...], xLabel: 'X', yLabel: 'Y', title: '图标题' }
(function(){
  'use strict';

  // 计算数据范围
  function getRange(values) {
    if (!values || values.length === 0) return { min: 0, max: 1 };
    var min = values[0], max = values[0];
    for (var i = 1; i < values.length; i++) {
      if (values[i] < min) min = values[i];
      if (values[i] > max) max = values[i];
    }
    if (min === max) { min -= 1; max += 1; }
    return { min: min, max: max };
  }

  // 智能刻度（生成 5-8 个等距刻度）
  function niceTicks(min, max, count) {
    count = count || 6;
    var range = max - min;
    var step0 = range / count;
    var mag = Math.pow(10, Math.floor(Math.log10(step0)));
    var norm = step0 / mag;
    var step;
    if (norm < 1.5) step = 1 * mag;
    else if (norm < 3) step = 2 * mag;
    else if (norm < 7) step = 5 * mag;
    else step = 10 * mag;
    var niceMin = Math.floor(min / step) * step;
    var niceMax = Math.ceil(max / step) * step;
    var ticks = [];
    for (var v = niceMin; v <= niceMax + step * 0.5; v += step) {
      ticks.push(Math.round(v * 1e6) / 1e6);
    }
    return { ticks: ticks, min: niceMin, max: niceMax };
  }

  // 在刻度上额外留底部 padding（避免最小值柱/线高度为 0）
  function padYRange(yRange, ratio) {
    ratio = ratio || 0.05;
    var span = yRange.max - yRange.min;
    if (span <= 0) return yRange;
    return { min: yRange.min - span * ratio, max: yRange.max };
  }

  // 数值格式化（去除无意义的 0）
  function fmtNum(n) {
    if (Math.abs(n) >= 10000 || (Math.abs(n) < 0.01 && n !== 0)) {
      return n.toExponential(1);
    }
    var s = (Math.round(n * 1000) / 1000).toString();
    return s;
  }

  // 单例 tooltip
  var _tooltipEl = null;
  function getTooltip() {
    if (_tooltipEl && document.body.contains(_tooltipEl)) return _tooltipEl;
    _tooltipEl = document.createElement('div');
    _tooltipEl.className = 'chart-hover-tooltip hidden';
    document.body.appendChild(_tooltipEl);
    return _tooltipEl;
  }
  function showTooltip(text, x, y) {
    var t = getTooltip();
    t.textContent = text;
    t.classList.remove('hidden');
    var tw = t.offsetWidth || 80;
    var th = t.offsetHeight || 24;
    var left = x + 12;
    var top = y + 12;
    if (left + tw > window.innerWidth - 8) left = window.innerWidth - tw - 8;
    if (top + th > window.innerHeight - 8) top = window.innerHeight - th - 8;
    if (left < 8) left = 8;
    if (top < 8) top = 8;
    t.style.left = left + 'px';
    t.style.top = top + 'px';
  }
  function hideTooltip() {
    var t = getTooltip();
    t.classList.add('hidden');
  }

  // 渲染坐标轴（共享）
  function renderAxes(svg, w, h, pad, xRange, yRange, xTicks, yTicks, xLabel, yLabel, title) {
    var chartW = w - pad.left - pad.right;
    var chartH = h - pad.top - pad.bottom;

    // X 轴
    var xAxisY = pad.top + chartH;
    svg.push('<line x1="' + pad.left + '" y1="' + xAxisY + '" x2="' + (pad.left + chartW) + '" y2="' + xAxisY + '" stroke="#999" stroke-width="1"/>');
    // Y 轴
    svg.push('<line x1="' + pad.left + '" y1="' + pad.top + '" x2="' + pad.left + '" y2="' + xAxisY + '" stroke="#999" stroke-width="1"/>');

    // X 刻度
    var xSpan = xRange.max - xRange.min || 1;
    xTicks.ticks.forEach(function(v) {
      var px = pad.left + ((v - xRange.min) / xSpan) * chartW;
      svg.push('<line x1="' + px + '" y1="' + xAxisY + '" x2="' + px + '" y2="' + (xAxisY + 4) + '" stroke="#999"/>');
      svg.push('<text x="' + px + '" y="' + (xAxisY + 16) + '" text-anchor="middle" font-size="11" fill="currentColor">' + fmtNum(v) + '</text>');
    });
    // Y 刻度
    var ySpan = yRange.max - yRange.min || 1;
    yTicks.ticks.forEach(function(v) {
      var py = pad.top + chartH - ((v - yRange.min) / ySpan) * chartH;
      svg.push('<line x1="' + (pad.left - 4) + '" y1="' + py + '" x2="' + pad.left + '" y2="' + py + '" stroke="#999"/>');
      svg.push('<text x="' + (pad.left - 6) + '" y="' + (py + 4) + '" text-anchor="end" font-size="11" fill="currentColor">' + fmtNum(v) + '</text>');
    });

    // 标签
    if (xLabel) {
      svg.push('<text x="' + (pad.left + chartW / 2) + '" y="' + (h - 6) + '" text-anchor="middle" font-size="12" fill="currentColor">' + xLabel + '</text>');
    }
    if (yLabel) {
      svg.push('<text x="' + 12 + '" y="' + (pad.top + chartH / 2) + '" text-anchor="middle" font-size="12" fill="currentColor" transform="rotate(-90 12 ' + (pad.top + chartH / 2) + ')">' + yLabel + '</text>');
    }
    if (title) {
      svg.push('<text x="' + (w / 2) + '" y="' + 18 + '" text-anchor="middle" font-size="14" font-weight="600" fill="currentColor">' + title + '</text>');
    }
  }

  // 散点图
  function renderScatter(chart, container) {
    var data = chart.data || [];
    var W = 480, H = 320;
    var pad = { top: 30, right: 20, bottom: 50, left: 60 };
    var xs = data.map(function(p) { return p[0]; });
    var ys = data.map(function(p) { return p[1]; });
    var xRange = getRange(xs);
    var yRange = getRange(ys);
    var xTicks = niceTicks(xRange.min, xRange.max, 6);
    var yTicks = niceTicks(yRange.min, yRange.max, 5);
    xRange = { min: xTicks.min, max: xTicks.max };
    yRange = padYRange({ min: yTicks.min, max: yTicks.max });
    var chartW = W - pad.left - pad.right;
    var chartH = H - pad.top - pad.bottom;
    var xSpan = xRange.max - xRange.min || 1;
    var ySpan = yRange.max - yRange.min || 1;

    var svg = ['<svg viewBox="0 0 ' + W + ' ' + H + '" class="qchart-svg" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">'];
    renderAxes(svg, W, H, pad, xRange, yRange, xTicks, yTicks, chart.xLabel || 'X', chart.yLabel || 'Y', chart.title);

    // 散点
    data.forEach(function(p, i) {
      var px = pad.left + ((p[0] - xRange.min) / xSpan) * chartW;
      var py = pad.top + chartH - ((p[1] - yRange.min) / ySpan) * chartH;
      svg.push('<circle class="qchart-point" cx="' + px + '" cy="' + py + '" r="5" fill="#4a90d9" stroke="#fff" stroke-width="1.5" data-i="' + i + '" data-x="' + p[0] + '" data-y="' + p[1] + '"/>');
    });

    svg.push('</svg>');
    container.innerHTML = svg.join('');

    // hover 事件
    var svgEl = container.querySelector('svg');
    if (svgEl) {
      svgEl.addEventListener('mousemove', function(e) {
        var pt = e.target.closest('.qchart-point');
        if (!pt) { hideTooltip(); return; }
        var xi = parseFloat(pt.getAttribute('data-x'));
        var yi = parseFloat(pt.getAttribute('data-y'));
        showTooltip('(' + fmtNum(xi) + ', ' + fmtNum(yi) + ')', e.clientX, e.clientY);
      });
      svgEl.addEventListener('mouseleave', hideTooltip);
      // 触屏：点击切换
      svgEl.addEventListener('click', function(e) {
        var pt = e.target.closest('.qchart-point');
        if (!pt) { hideTooltip(); return; }
        var xi = parseFloat(pt.getAttribute('data-x'));
        var yi = parseFloat(pt.getAttribute('data-y'));
        var t = getTooltip();
        if (!t.classList.contains('hidden') && t._lastPt === pt) {
          hideTooltip(); t._lastPt = null;
        } else {
          var rect = pt.getBoundingClientRect();
          showTooltip('(' + fmtNum(xi) + ', ' + fmtNum(yi) + ')', rect.left + rect.width/2, rect.top);
          t._lastPt = pt;
        }
      });
    }
  }

  // 折线图
  function renderLine(chart, container) {
    var data = chart.data || [];
    var W = 480, H = 320;
    var pad = { top: 30, right: 20, bottom: 50, left: 60 };
    var xs = data.map(function(p) { return p[0]; });
    var ys = data.map(function(p) { return p[1]; });
    var xRange = getRange(xs);
    var yRange = getRange(ys);
    var xTicks = niceTicks(xRange.min, xRange.max, 6);
    var yTicks = niceTicks(yRange.min, yRange.max, 5);
    xRange = { min: xTicks.min, max: xTicks.max };
    yRange = padYRange({ min: yTicks.min, max: yTicks.max });
    var chartW = W - pad.left - pad.right;
    var chartH = H - pad.top - pad.bottom;
    var xSpan = xRange.max - xRange.min || 1;
    var ySpan = yRange.max - yRange.min || 1;

    var svg = ['<svg viewBox="0 0 ' + W + ' ' + H + '" class="qchart-svg" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">'];
    renderAxes(svg, W, H, pad, xRange, yRange, xTicks, yTicks, chart.xLabel || 'X', chart.yLabel || 'Y', chart.title);

    // 折线 path
    var points = data.map(function(p) {
      var px = pad.left + ((p[0] - xRange.min) / xSpan) * chartW;
      var py = pad.top + chartH - ((p[1] - yRange.min) / ySpan) * chartH;
      return { px: px, py: py, x: p[0], y: p[1] };
    });
    if (points.length > 1) {
      var d = 'M' + points[0].px + ' ' + points[0].py;
      for (var i = 1; i < points.length; i++) {
        d += ' L' + points[i].px + ' ' + points[i].py;
      }
      svg.push('<path d="' + d + '" fill="none" stroke="#4a90d9" stroke-width="2"/>');
    }
    // 顶点
    points.forEach(function(pt, i) {
      svg.push('<circle class="qchart-point" cx="' + pt.px + '" cy="' + pt.py + '" r="4" fill="#4a90d9" stroke="#fff" stroke-width="1.5" data-i="' + i + '" data-x="' + pt.x + '" data-y="' + pt.y + '"/>');
    });

    svg.push('</svg>');
    container.innerHTML = svg.join('');

    // hover
    var svgEl = container.querySelector('svg');
    if (svgEl) {
      svgEl.addEventListener('mousemove', function(e) {
        var p = e.target.closest('.qchart-point');
        if (!p) { hideTooltip(); return; }
        var xi = parseFloat(p.getAttribute('data-x'));
        var yi = parseFloat(p.getAttribute('data-y'));
        showTooltip('(' + fmtNum(xi) + ', ' + fmtNum(yi) + ')', e.clientX, e.clientY);
      });
      svgEl.addEventListener('mouseleave', hideTooltip);
    }
  }

  // 柱状图
  function renderBar(chart, container) {
    var data = chart.data || [];
    var W = 480, H = 320;
    var pad = { top: 30, right: 20, bottom: 60, left: 60 };
    var values = data.map(function(d) { return d[1] != null ? d[1] : (d.value || 0); });
    var labels = data.map(function(d) { return d[0] != null ? d[0] : (d.label || ''); });
    var yRange = getRange(values);
    var yTicks = niceTicks(yRange.min, yRange.max, 5);
    yRange = padYRange({ min: yTicks.min, max: yTicks.max });
    var chartW = W - pad.left - pad.right;
    var chartH = H - pad.top - pad.bottom;
    var ySpan = yRange.max - yRange.min || 1;
    var n = data.length;
    var barGap = 0.2;
    var barW = (chartW / Math.max(n, 1)) * (1 - barGap);

    var svg = ['<svg viewBox="0 0 ' + W + ' ' + H + '" class="qchart-svg" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">'];
    // 简化坐标轴：仅 Y
    var yAxisX = pad.left;
    var xAxisY = pad.top + chartH;
    svg.push('<line x1="' + yAxisX + '" y1="' + pad.top + '" x2="' + yAxisX + '" y2="' + xAxisY + '" stroke="#999"/>');
    svg.push('<line x1="' + yAxisX + '" y1="' + xAxisY + '" x2="' + (pad.left + chartW) + '" y2="' + xAxisY + '" stroke="#999"/>');
    yTicks.ticks.forEach(function(v) {
      var py = pad.top + chartH - ((v - yRange.min) / ySpan) * chartH;
      svg.push('<line x1="' + (yAxisX - 4) + '" y1="' + py + '" x2="' + yAxisX + '" y2="' + py + '" stroke="#999"/>');
      svg.push('<text x="' + (yAxisX - 6) + '" y="' + (py + 4) + '" text-anchor="end" font-size="11" fill="currentColor">' + fmtNum(v) + '</text>');
    });

    // 柱
    data.forEach(function(d, i) {
      var val = d[1] != null ? d[1] : (d.value || 0);
      var label = d[0] != null ? d[0] : (d.label || '');
      var x0 = pad.left + i * (chartW / n) + (chartW / n) * (barGap / 2);
      var h = ((val - yRange.min) / ySpan) * chartH;
      var y0 = pad.top + chartH - h;
      svg.push('<rect class="qchart-bar" x="' + x0 + '" y="' + y0 + '" width="' + barW + '" height="' + h + '" fill="#4a90d9" data-i="' + i + '" data-x="' + label + '" data-y="' + val + '"/>');
      // 标签
      svg.push('<text x="' + (x0 + barW/2) + '" y="' + (xAxisY + 14) + '" text-anchor="middle" font-size="11" fill="currentColor" transform="rotate(-25 ' + (x0 + barW/2) + ' ' + (xAxisY + 14) + ')">' + label + '</text>');
    });
    if (chart.yLabel) {
      svg.push('<text x="' + 12 + '" y="' + (pad.top + chartH/2) + '" text-anchor="middle" font-size="12" fill="currentColor" transform="rotate(-90 12 ' + (pad.top + chartH/2) + ')">' + chart.yLabel + '</text>');
    }
    if (chart.title) {
      svg.push('<text x="' + (W/2) + '" y="' + 18 + '" text-anchor="middle" font-size="14" font-weight="600" fill="currentColor">' + chart.title + '</text>');
    }
    svg.push('</svg>');
    container.innerHTML = svg.join('');

    // hover
    var svgEl = container.querySelector('svg');
    if (svgEl) {
      svgEl.addEventListener('mousemove', function(e) {
        var r = e.target.closest('.qchart-bar');
        if (!r) { hideTooltip(); return; }
        var xi = r.getAttribute('data-x');
        var yi = r.getAttribute('data-y');
        showTooltip(xi + ': ' + fmtNum(parseFloat(yi)), e.clientX, e.clientY);
      });
      svgEl.addEventListener('mouseleave', hideTooltip);
    }
  }

  // 表格
  function renderTable(chart, container) {
    var headers = chart.headers || [];
    var rows = chart.rows || [];
    var caption = chart.caption || chart.title || '';
    var W = 560, rowH = 36;
    var H = (headers.length > 0 ? 1 : 0) * rowH + rows.length * rowH + (caption ? rowH : 0) + 16;
    var ncol = Math.max(headers.length, ...rows.map(function(r){ return Array.isArray(r) ? r.length : 0; }));
    var colW = W / Math.max(ncol, 1);

    var html = '<div class="qchart-table-wrap"><table class="qchart-table">';
    if (headers.length > 0) {
      html += '<thead><tr>';
      headers.forEach(function(h, i) {
        html += '<th class="qchart-th latex-host" data-latex-mode="mix" data-latex-raw="' + escapeAttr(String(h)) + '">' + escapeAttr(String(h)) + '</th>';
      });
      html += '</tr></thead>';
    }
    html += '<tbody>';
    rows.forEach(function(row, ri) {
      html += '<tr>';
      for (var i = 0; i < ncol; i++) {
        var cell = (Array.isArray(row) ? row[i] : '');
        var s = (cell == null ? '' : String(cell));
        html += '<td class="qchart-td latex-host" data-latex-mode="mix" data-latex-raw="' + escapeAttr(s) + '">' + escapeAttr(s) + '</td>';
      }
      html += '</tr>';
    });
    html += '</tbody>';
    if (caption) {
      html += '<caption class="qchart-caption latex-host" data-latex-mode="mix" data-latex-raw="' + escapeAttr(String(caption)) + '">' + escapeAttr(String(caption)) + '</caption>';
    }
    html += '</table></div>';

    container.innerHTML = html;
    // 触发 LaTeX 渲染
    if (window.latexizeAll) {
      try { window.latexizeAll(container); } catch(e) { console.error('table latex', e); }
    }
  }

  // HTML 属性转义（含反斜杠，防止 \b \t \n 被浏览器解析为控制字符）
  // 注意：必须先转义 &，再转义 \，否则 &#92; 会被二次转义成 &amp;#92;
  function escapeAttr(s) {
    s = (s == null ? '' : String(s));
    return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\\/g, '&#92;');
  }

  // 入口
  function renderQuestionChart(chart, container) {
    if (!chart || !container) return;
    if (chart.type === 'scatter') renderScatter(chart, container);
    else if (chart.type === 'line') renderLine(chart, container);
    else if (chart.type === 'bar') renderBar(chart, container);
    else if (chart.type === 'table') renderTable(chart, container);
    else {
      container.innerHTML = '<div class="qchart-error">未知图表类型：' + chart.type + '</div>';
    }
  }

  // 兼容：题目可能有 q.chart 或 q.table
  // 注意：q.table 旧字段由 calc-table-wrap 独立渲染，这里不再兜底，避免重复
  function getChartSpec(q) {
    if (!q) return null;
    if (q.chart && q.chart.type) {
      return q.chart;
    }
    return null;
  }

  function isChartQuestion(q) {
    return !!(getChartSpec(q));
  }

  window.renderQuestionChart = renderQuestionChart;
  window.isChartQuestion = isChartQuestion;
  window.getChartSpec = getChartSpec;
})();
