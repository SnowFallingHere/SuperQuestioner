// core/stats.js — 图表工具（唯一出口）
// 包含 5 个图表 + 共享工具（STATS_COLORS / escapeXml / escapeHtmlAttr / chartBarAttrs / tooltip 等）
// 所有函数挂在 window.*
(function(){
  'use strict';

  // 调色板
  var STATS_COLORS = ['#4a90d9','#27ae60','#e74c3c','#f39c12','#8e44ad','#1abc9c','#e67e22','#2c3e50','#16a085','#c0392b','#2980b9','#8e44ad','#d35400','#7f8c8d','#3498db','#2ecc71'];

  function getColor(idx) { return STATS_COLORS[idx % STATS_COLORS.length]; }

  // 共享：转义
  function escapeHtmlAttr(s) {
    s = (s == null ? '' : String(s));
    return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function escapeXml(s) {
    s = (s == null ? '' : String(s));
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  var escapeAttr = escapeHtmlAttr;

  // 把数据属性写到 <rect> 上
  function chartBarAttrs(scope, item, mostWrongIndex, mostCorrectIndex) {
    var attrs = ' class="chart-bar"';
    if (!item) return attrs;
    attrs += ' data-chart-scope="' + escapeHtmlAttr(scope) + '"';
    if (item.chapter) attrs += ' data-chart-chapter="' + escapeHtmlAttr(item.chapter) + '"';
    if (item.source)  attrs += ' data-chart-source="'  + escapeHtmlAttr(item.source)  + '"';
    if (item.timeKey) attrs += ' data-chart-timekey="' + escapeHtmlAttr(item.timeKey) + '"';
    if (item.cnt != null) attrs += ' data-chart-wrongcount="' + item.cnt + '"';
    if (item.total != null) attrs += ' data-chart-total="' + item.total + '"';
    var worst = null;
    if (mostWrongIndex) {
      if (item.chapter && mostWrongIndex.byChapter[item.chapter]) worst = mostWrongIndex.byChapter[item.chapter];
      else if (item.source && mostWrongIndex.bySource[item.source]) worst = mostWrongIndex.bySource[item.source];
      else if (mostWrongIndex.overall) worst = mostWrongIndex.overall;
    }
    if (worst) {
      attrs += ' data-chart-worst-key="' + escapeHtmlAttr(worst.key) + '"';
      attrs += ' data-chart-worst-question="' + escapeHtmlAttr(worst.question || '') + '"';
      attrs += ' data-chart-worst-count="' + worst.countWrong + '"';
    }
    if (mostCorrectIndex) {
      var best = null;
      if (item.chapter && mostCorrectIndex.byChapter[item.chapter]) best = mostCorrectIndex.byChapter[item.chapter];
      else if (item.source && mostCorrectIndex.bySource[item.source]) best = mostCorrectIndex.bySource[item.source];
      else if (mostCorrectIndex.overall) best = mostCorrectIndex.overall;
      if (best) {
        attrs += ' data-chart-best-key="' + escapeHtmlAttr(best.key) + '"';
        attrs += ' data-chart-best-question="' + escapeHtmlAttr(best.question || '') + '"';
        attrs += ' data-chart-best-count="' + best.countCorrect + '"';
      }
    }
    return attrs;
  }

  // 单例 tooltip
  var _chartTooltipEl = null;
  function getChartTooltipEl() {
    if (_chartTooltipEl && document.body.contains(_chartTooltipEl)) return _chartTooltipEl;
    var el = document.getElementById('chart-tooltip');
    if (!el) {
      el = document.createElement('div');
      el.id = 'chart-tooltip';
      el.className = 'chart-tooltip hidden';
      document.body.appendChild(el);
    }
    _chartTooltipEl = el;
    return el;
  }
  function hideChartTooltip() {
    var el = getChartTooltipEl();
    el.classList.add('hidden');
  }
  function showChartTooltipNear(target) {
    var el = getChartTooltipEl();
    var scope = target.dataset.chartScope;
    var chapter = target.dataset.chartChapter || '';
    var source = target.dataset.chartSource || '';
    var timeKey = target.dataset.chartTimekey || '';
    var wrongCount = parseInt(target.dataset.chartWrongcount || '0', 10);
    var total = parseInt(target.dataset.chartTotal || '0', 10);
    var worstKey = target.dataset.chartWorstKey || '';
    var worstQ = target.dataset.chartWorstQuestion || '';
    var worstCnt = parseInt(target.dataset.chartWorstCount || '0', 10);

    var title = '';
    if (scope === 'chapter-study' || scope === 'chapter-correct' || scope === 'chapter-wrong') title = chapter;
    else if (scope === 'source') title = source;
    else if (scope === 'type') title = target.dataset.chartTypeLabel || scope;
    else title = chapter || source || scope;

    var html = '<div class="ct-title">' + escapeXml(title) + '</div>';
    var metaParts = [];
    if (scope === 'chapter-study') {
      metaParts.push('做题次数：' + total);
      metaParts.push('错题数：' + wrongCount);
      if (timeKey) metaParts.push('时段：' + timeKey);
    } else if (scope === 'chapter-correct' || scope === 'chapter-wrong') {
      metaParts.push(scope === 'chapter-correct' ? '正确次数' : '错误次数');
      metaParts.push(wrongCount + ' 次');
    } else if (scope === 'source' || scope === 'type') {
      metaParts.push('做题次数：' + total);
    }
    if (metaParts.length) html += '<div class="ct-meta">' + metaParts.join(' · ') + '</div>';

    var bestKey = target.dataset.chartBestKey || '';
    var bestQ = target.dataset.chartBestQuestion || '';
    var bestCnt = parseInt(target.dataset.chartBestCount || '0', 10);
    if (scope === 'chapter-correct') {
      if (bestKey) {
        var qtext = (bestQ || '').substring(0, 40) + ((bestQ || '').length > 40 ? '…' : '');
        html += '<a class="ct-right-q" data-best-key="' + escapeAttr(bestKey) + '" href="javascript:void(0)">'
          + '<div class="ct-q-title">⭐ ' + escapeXml(qtext) + '</div>'
          + '<div class="ct-q-meta">本章/本库内正确最多：' + bestCnt + ' 次 · 点击查看原题</div>'
          + '</a>';
      } else {
        html += '<div class="ct-empty">该范围内暂无正确记录</div>';
      }
    } else if (scope === 'chapter-wrong') {
      if (worstKey) {
        var qtext2 = (worstQ || '').substring(0, 40) + ((worstQ || '').length > 40 ? '…' : '');
        html += '<a class="ct-wrong-q" data-worst-key="' + escapeAttr(worstKey) + '" href="javascript:void(0)">'
          + '<div class="ct-q-title">📌 ' + escapeXml(qtext2) + '</div>'
          + '<div class="ct-q-meta">本章/本库内错题最多：' + worstCnt + ' 次 · 点击查看原题</div>'
          + '</a>';
      } else {
        html += '<div class="ct-empty">该范围内暂无错题记录</div>';
      }
    } else {
      if (worstKey) {
        var qtext3 = (worstQ || '').substring(0, 40) + ((worstQ || '').length > 40 ? '…' : '');
        html += '<a class="ct-wrong-q" data-worst-key="' + escapeAttr(worstKey) + '" href="javascript:void(0)">'
          + '<div class="ct-q-title">📌 ' + escapeXml(qtext3) + '</div>'
          + '<div class="ct-q-meta">本章/本库内错题最多：' + worstCnt + ' 次 · 点击查看原题</div>'
          + '</a>';
      } else {
        html += '<div class="ct-empty">该范围内暂无错题记录</div>';
      }
      if (bestKey) {
        var qtext4 = (bestQ || '').substring(0, 40) + ((bestQ || '').length > 40 ? '…' : '');
        html += '<a class="ct-right-q" data-best-key="' + escapeAttr(bestKey) + '" href="javascript:void(0)">'
          + '<div class="ct-q-title">⭐ ' + escapeXml(qtext4) + '</div>'
          + '<div class="ct-q-meta">本章/本库内正确最多：' + bestCnt + ' 次 · 点击查看原题</div>'
          + '</a>';
      }
    }

    el.innerHTML = html;
    el.classList.remove('hidden');

    var cx, cy;
    if (window._lastChartEvent && window._lastChartEvent.clientX) {
      cx = window._lastChartEvent.clientX;
      cy = window._lastChartEvent.clientY;
    } else {
      var r = target.getBoundingClientRect();
      cx = r.left + r.width / 2;
      cy = r.top;
    }
    var elW = el.offsetWidth || 240;
    var elH = el.offsetHeight || 100;
    var left = cx + 12;
    var top = cy + 12;
    if (left + elW > window.innerWidth - 8) left = window.innerWidth - elW - 8;
    if (top + elH > window.innerHeight - 8) top = window.innerHeight - elH - 8;
    if (left < 8) left = 8;
    if (top < 8) top = 8;
    el.style.left = left + 'px';
    el.style.top = top + 'px';
  }

  function installChartTooltip(container) {
    if (container._chartTooltipBound) return;
    container._chartTooltipBound = true;
    container.addEventListener('mouseover', function(e) {
      var bar = e.target && e.target.closest && e.target.closest('rect.chart-bar');
      if (!bar) return;
      window._lastChartEvent = e;
      showChartTooltipNear(bar);
    });
    container.addEventListener('mouseout', function(e) {
      var bar = e.target && e.target.closest && e.target.closest('rect.chart-bar');
      if (!bar) return;
      var related = e.relatedTarget;
      if (related && _chartTooltipEl && _chartTooltipEl.contains(related)) return;
      hideChartTooltip();
    });
    container.addEventListener('click', function(e) {
      var bar = e.target && e.target.closest && e.target.closest('rect.chart-bar');
      if (bar) {
        window._lastChartEvent = e;
        var el = getChartTooltipEl();
        if (!el.classList.contains('hidden') && el._lastBar === bar) {
          hideChartTooltip();
          el._lastBar = null;
        } else {
          showChartTooltipNear(bar);
          el._lastBar = bar;
        }
        e.stopPropagation();
      }
    });
  }

  // 全局 click 监听：空白处关闭 / 链接跳转
  document.addEventListener('click', function(e) {
    if (!_chartTooltipEl) return;
    if (_chartTooltipEl.classList.contains('hidden')) return;
    var qLink = e.target.closest && e.target.closest('.ct-wrong-q');
    var bestLink = e.target.closest && e.target.closest('.ct-right-q');
    var link = qLink || bestLink;
    if (link) {
      var k = qLink ? link.dataset.worstKey : link.dataset.bestKey;
      if (k) {
        hideChartTooltip();
        if (typeof window.jumpToAnalysisQuestion === 'function') window.jumpToAnalysisQuestion(k);
        e.stopPropagation();
        e.preventDefault();
      }
      return;
    }
    if (e.target.closest && e.target.closest('rect.chart-bar')) return;
    if (e.target.closest && e.target.closest('.chart-tooltip')) return;
    hideChartTooltip();
  });

  // —— 5 个图表 ——

  function renderChapterStudyChart(history, filterTime, mostWrongIndex, mostCorrectIndex) {
    var timeKeys = [];
    var seen = {};
    for (var i = 0; i < history.length; i++) {
      if (!seen[history[i].timeKey]) { seen[history[i].timeKey] = 1; timeKeys.push(history[i].timeKey); }
    }
    timeKeys.sort();
    var chapters = getChapterOrder(history);
    var data = {};
    var timeTotals = {};
    timeKeys.forEach(function(tk) {
      data[tk] = {};
      chapters.forEach(function(ch) { data[tk][ch] = 0; });
    });
    history.forEach(function(h) {
      if (!data[h.timeKey]) data[h.timeKey] = {};
      if (data[h.timeKey][h.chapter] === undefined) data[h.timeKey][h.chapter] = 0;
      data[h.timeKey][h.chapter]++;
      timeTotals[h.timeKey] = (timeTotals[h.timeKey] || 0) + 1;
    });
    var wrongByChapter = {};
    if (window.S.quizAnalysis && window.S.quizAnalysis && window.S.quizAnalysis.byChapter) {
      Object.keys(window.S.quizAnalysis.byChapter).forEach(function(ch) {
        wrongByChapter[ch] = window.S.quizAnalysis.byChapter[ch].wrong || 0;
      });
    }
    var W = 600, H = 520, PAD = { top: 30, right: 20, bottom: 170, left: 55 };
    var chartW = W - PAD.left - PAD.right;
    var chartH = H - PAD.top - PAD.bottom;
    var barW = Math.max(14, Math.min(50, chartW / Math.max(timeKeys.length, 1) * 0.7));
    var gap = chartW / Math.max(timeKeys.length, 1);
    var svg = '<h4 style="margin:12px 0 6px;color:var(--text,#333)">📊 各章节学习次数</h4>' +
      '<div style="max-width:100%;overflow-x:auto">' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" class="chart-svg" preserveAspectRatio="xMidYMid meet" style="width:100%;height:auto;display:block">' +
      '<g transform="translate(' + PAD.left + ',' + PAD.top + ')">';
    for (var pct = 0; pct <= 100; pct += 20) {
      var y = chartH - (pct / 100) * chartH;
      svg += '<line x1="0" y1="' + y + '" x2="' + chartW + '" y2="' + y + '" stroke="#ddd" stroke-dasharray="3,3"/>';
      svg += '<text x="-6" y="' + (y + 5) + '" text-anchor="end" font-size="14" fill="#999">' + pct + '%</text>';
    }
    timeKeys.forEach(function(tk, i) {
      var cx = i * gap + gap / 2;
      var total = timeTotals[tk] || 1;
      var stackBottom = 0;
      var sortedChapters = chapters.filter(function(ch) { return (data[tk][ch] || 0) > 0; });
      sortedChapters.forEach(function(ch, si) {
        var cnt = data[tk][ch] || 0;
        var p = cnt / total;
        var barH = p * chartH;
        var yy = chartH - stackBottom - barH;
        var wrongCount = wrongByChapter[ch] || 0;
        var item = { chapter: ch, timeKey: tk, cnt: wrongCount, total: total };
        var extraAttrs = chartBarAttrs('chapter-study', item, mostWrongIndex, mostCorrectIndex);
        svg += '<rect x="' + (cx - barW/2) + '" y="' + yy + '" width="' + barW + '" height="' + Math.max(barH, 0.5) + '" fill="' + getColor(chapters.indexOf(ch)) + '" opacity=".85" rx="1"' + extraAttrs + '/>';
        if (p > 0.08 && barH > 18) {
          svg += '<text x="' + cx + '" y="' + (yy + barH/2 + 5) + '" text-anchor="middle" font-size="14" fill="#fff" font-weight="600">' + Math.round(p * 100) + '%</text>';
        }
        stackBottom += barH;
      });
      svg += '<text x="' + cx + '" y="' + (chartH + 20) + '" text-anchor="middle" font-size="14" fill="#999">' + total + '</text>';
      var label = filterTime === 'week' ? tk.replace('W', '') : tk.slice(5);
      svg += '<text x="' + cx + '" y="' + (chartH + 52) + '" text-anchor="end" font-size="12" fill="#888" transform="rotate(-25,' + cx + ',' + (chartH + 52) + ')">' + label + '</text>';
    });
    var legendChapters = chapters.filter(function(ch) { return history.some(function(h) { return h.chapter === ch; }); });
    svg += '</g></svg></div>';
    svg += '<div class="legend-row">';
    legendChapters.forEach(function(ch, i) {
      svg += '<span class="legend-item"><span class="legend-dot" style="background:' + getColor(i) + '"></span>' + ch + '</span>';
    });
    svg += '</div>';
    return svg;
  }

  function renderTypeCountChart(history, mostWrongIndex, mostCorrectIndex) {
    var typeMap = {};
    history.forEach(function(h) { typeMap[h.type] = (typeMap[h.type] || 0) + 1; });
    var types = Object.keys(typeMap);
    if (types.length === 0) return '';
    var TYPE_LABELS = { single_choice: '单选', multiple_choice: '多选', true_false: '判断', calculation: '计算', subjective: '主观' };
    var W = 600, H = 480, PAD = { top: 40, right: 20, bottom: 110, left: 60 };
    var chartW = W - PAD.left - PAD.right;
    var chartH = H - PAD.top - PAD.bottom;
    var gap = chartW / Math.max(types.length, 1);
    var maxVal = Math.max.apply(null, types.map(function(t) { return typeMap[t]; }).concat([1]));
    var svg = '<h4 style="margin:16px 0 6px;color:var(--text,#333)">📊 各题型做题次数</h4>' +
      '<div style="max-width:100%;overflow-x:auto">' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" class="chart-svg" preserveAspectRatio="xMidYMid meet" style="width:100%;height:auto;display:block">' +
      '<g transform="translate(' + PAD.left + ',' + PAD.top + ')">';
    var yStep = Math.max(1, Math.ceil(maxVal / 5));
    for (var v = 0; v <= maxVal + yStep; v += yStep) {
      var y = chartH - (v / (maxVal || 1)) * chartH;
      if (y < 0) continue;
      svg += '<line x1="0" y1="' + y + '" x2="' + chartW + '" y2="' + y + '" stroke="#ddd" stroke-dasharray="3,3"/>';
      svg += '<text x="-6" y="' + (y + 5) + '" text-anchor="end" font-size="14" fill="#999">' + v + '</text>';
    }
    types.forEach(function(t, i) {
      var cnt = typeMap[t];
      var barH = (cnt / (maxVal || 1)) * chartH;
      var cx = i * gap + gap / 2;
      var bw = Math.max(18, Math.min(60, gap * 0.6));
      var item = { cnt: cnt, total: cnt };
      var extraAttrs = chartBarAttrs('type', item, mostWrongIndex, mostCorrectIndex);
      extraAttrs = extraAttrs.replace('class="chart-bar"', 'class="chart-bar" data-chart-type-label="' + escapeHtmlAttr(TYPE_LABELS[t] || t) + '"');
      svg += '<rect x="' + (cx - bw/2) + '" y="' + (chartH - barH) + '" width="' + bw + '" height="' + Math.max(barH, 1) + '" fill="' + getColor(i) + '" opacity=".8" rx="2"' + extraAttrs + '/>';
      svg += '<text x="' + cx + '" y="' + (chartH - barH - 8) + '" text-anchor="middle" font-size="14" fill="' + getColor(i) + '" font-weight="600">' + cnt + '</text>';
      var label = TYPE_LABELS[t] || t;
      svg += '<text x="' + cx + '" y="' + (chartH + 35) + '" text-anchor="middle" font-size="14" fill="#333">' + label + '</text>';
    });
    svg += '</g></svg></div>';
    return svg;
  }

  function renderChapterCorrectChart(history, mostWrongIndex, mostCorrectIndex) {
    var chMap = {};
    history.forEach(function(h) { if (h.correct) chMap[h.chapter] = (chMap[h.chapter] || 0) + 1; });
    var chapters = Object.keys(chMap).filter(function(ch) { return chMap[ch] > 0; });
    if (chapters.length === 0) return '';
    var W = 600, H = 420, PAD = { top: 40, right: 20, bottom: 130, left: 60 };
    var chartW = W - PAD.left - PAD.right;
    var chartH = H - PAD.top - PAD.bottom;
    var gap = chartW / Math.max(chapters.length, 1);
    var maxVal = Math.max.apply(null, chapters.map(function(ch) { return chMap[ch]; }).concat([1]));
    var svg = '<h4 style="margin:16px 0 6px;color:var(--text,#333)">📊 各章节正确次数</h4>' +
      '<div style="max-width:100%;overflow-x:auto">' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" class="chart-svg" preserveAspectRatio="xMidYMid meet" style="width:100%;height:auto;display:block">' +
      '<g transform="translate(' + PAD.left + ',' + PAD.top + ')">';
    var yStep = Math.max(1, Math.ceil(maxVal / 5));
    for (var v = 0; v <= maxVal + yStep; v += yStep) {
      var y = chartH - (v / (maxVal || 1)) * chartH;
      if (y < 0) continue;
      svg += '<line x1="0" y1="' + y + '" x2="' + chartW + '" y2="' + y + '" stroke="#ddd" stroke-dasharray="3,3"/>';
      svg += '<text x="-6" y="' + (y + 5) + '" text-anchor="end" font-size="14" fill="#999">' + v + '</text>';
    }
    chapters.forEach(function(ch, i) {
      var cnt = chMap[ch];
      var barH = (cnt / (maxVal || 1)) * chartH;
      var cx = i * gap + gap / 2;
      var bw = Math.max(14, Math.min(60, gap * 0.6));
      var item = { chapter: ch, cnt: cnt };
      var extraAttrs = chartBarAttrs('chapter-correct', item, mostWrongIndex, mostCorrectIndex);
      svg += '<rect x="' + (cx - bw/2) + '" y="' + (chartH - barH) + '" width="' + bw + '" height="' + Math.max(barH, 1) + '" fill="#27ae60" opacity=".8" rx="2"' + extraAttrs + '/>';
      svg += '<text x="' + cx + '" y="' + (chartH - barH - 8) + '" text-anchor="middle" font-size="14" fill="#27ae60" font-weight="600">' + cnt + '</text>';
      svg += '<text x="' + cx + '" y="' + (chartH + 42) + '" text-anchor="end" font-size="12" fill="#333" transform="rotate(-22,' + cx + ',' + (chartH + 42) + ')">' + ch + '</text>';
    });
    svg += '</g></svg></div>';
    return svg;
  }

  function renderChapterWrongChart(history, mostWrongIndex) {
    var chMap = {};
    history.forEach(function(h) { if (!h.correct) chMap[h.chapter] = (chMap[h.chapter] || 0) + 1; });
    var chapters = Object.keys(chMap).filter(function(ch) { return chMap[ch] > 0; });
    if (chapters.length === 0) return '';
    var W = 600, H = 420, PAD = { top: 40, right: 20, bottom: 130, left: 60 };
    var chartW = W - PAD.left - PAD.right;
    var chartH = H - PAD.top - PAD.bottom;
    var gap = chartW / Math.max(chapters.length, 1);
    var maxVal = Math.max.apply(null, chapters.map(function(ch) { return chMap[ch]; }).concat([1]));
    var svg = '<h4 style="margin:16px 0 6px;color:var(--text,#333)">📊 各章节错误次数</h4>' +
      '<div style="max-width:100%;overflow-x:auto">' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" class="chart-svg" preserveAspectRatio="xMidYMid meet" style="width:100%;height:auto;display:block">' +
      '<g transform="translate(' + PAD.left + ',' + PAD.top + ')">';
    var yStep = Math.max(1, Math.ceil(maxVal / 5));
    for (var v = 0; v <= maxVal + yStep; v += yStep) {
      var y = chartH - (v / (maxVal || 1)) * chartH;
      if (y < 0) continue;
      svg += '<line x1="0" y1="' + y + '" x2="' + chartW + '" y2="' + y + '" stroke="#ddd" stroke-dasharray="3,3"/>';
      svg += '<text x="-6" y="' + (y + 5) + '" text-anchor="end" font-size="14" fill="#999">' + v + '</text>';
    }
    chapters.forEach(function(ch, i) {
      var cnt = chMap[ch];
      var barH = (cnt / (maxVal || 1)) * chartH;
      var cx = i * gap + gap / 2;
      var bw = Math.max(14, Math.min(60, gap * 0.6));
      var item = { chapter: ch, cnt: cnt };
      var extraAttrs = chartBarAttrs('chapter-wrong', item, mostWrongIndex);
      svg += '<rect x="' + (cx - bw/2) + '" y="' + (chartH - barH) + '" width="' + bw + '" height="' + Math.max(barH, 1) + '" fill="#e74c3c" opacity=".8" rx="2"' + extraAttrs + '/>';
      svg += '<text x="' + cx + '" y="' + (chartH - barH - 8) + '" text-anchor="middle" font-size="14" fill="#e74c3c" font-weight="600">' + cnt + '</text>';
      svg += '<text x="' + cx + '" y="' + (chartH + 42) + '" text-anchor="end" font-size="12" fill="#333" transform="rotate(-22,' + cx + ',' + (chartH + 42) + ')">' + ch + '</text>';
    });
    svg += '</g></svg></div>';
    return svg;
  }

  function renderSourceCountChart(history, mostWrongIndex, mostCorrectIndex) {
    var srcMap = {};
    history.forEach(function(h) { srcMap[h.source] = (srcMap[h.source] || 0) + 1; });
    var sources = Object.keys(srcMap).filter(function(s) { return srcMap[s] > 0; });
    if (sources.length === 0) return '';
    var W = 600, H = 460, PAD = { top: 40, right: 20, bottom: 170, left: 60 };
    var chartW = W - PAD.left - PAD.right;
    var chartH = H - PAD.top - PAD.bottom;
    var gap = chartW / Math.max(sources.length, 1);
    var maxVal = Math.max.apply(null, sources.map(function(s) { return srcMap[s]; }).concat([1]));
    var svg = '<h4 style="margin:16px 0 6px;color:var(--text,#333)">📊 各题库做题次数</h4>' +
      '<div style="max-width:100%;overflow-x:auto">' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" class="chart-svg" preserveAspectRatio="xMidYMid meet" style="width:100%;height:auto;display:block">' +
      '<g transform="translate(' + PAD.left + ',' + PAD.top + ')">';
    var yStep = Math.max(1, Math.ceil(maxVal / 5));
    for (var v = 0; v <= maxVal + yStep; v += yStep) {
      var y = chartH - (v / (maxVal || 1)) * chartH;
      if (y < 0) continue;
      svg += '<line x1="0" y1="' + y + '" x2="' + chartW + '" y2="' + y + '" stroke="#ddd" stroke-dasharray="3,3"/>';
      svg += '<text x="-6" y="' + (y + 5) + '" text-anchor="end" font-size="14" fill="#999">' + v + '</text>';
    }
    sources.forEach(function(s, i) {
      var cnt = srcMap[s];
      var barH = (cnt / (maxVal || 1)) * chartH;
      var cx = i * gap + gap / 2;
      var bw = Math.max(18, Math.min(100, gap * 0.6));
      var item = { source: s, cnt: cnt, total: cnt };
      var extraAttrs = chartBarAttrs('source', item, mostWrongIndex, mostCorrectIndex);
      svg += '<rect x="' + (cx - bw/2) + '" y="' + (chartH - barH) + '" width="' + bw + '" height="' + Math.max(barH, 1) + '" fill="' + getColor(i) + '" opacity=".8" rx="2"' + extraAttrs + '/>';
      svg += '<text x="' + cx + '" y="' + (chartH - barH - 8) + '" text-anchor="middle" font-size="14" fill="' + getColor(i) + '" font-weight="600">' + cnt + '</text>';
      svg += '<text x="' + cx + '" y="' + (chartH + 52) + '" text-anchor="end" font-size="12" fill="#333" transform="rotate(-22,' + cx + ',' + (chartH + 52) + ')">' + s + '</text>';
    });
    svg += '</g></svg></div>';
    return svg;
  }

  // 章节顺序
  function getChapterOrder(history) {
    var seen = {};
    var order = [];
    history.forEach(function(h) {
      if (!seen[h.chapter]) { seen[h.chapter] = 1; order.push(h.chapter); }
    });
    return order;
  }

  // 工具
  function logQuizAnswer(q, correct) {
    if (!q) return;
    var record = {
      timestamp: Date.now(),
      date: new Date().toISOString().slice(0, 10),
      source: q.source || '未知',
      chapter: q.chapter || '未分类',
      type: q.type || 'unknown',
      correct: !!correct,
      mode: window.S.mode || 'unknown'
    };
    var history = [];
    try { history = JSON.parse(localStorage.getItem('quizDetailHistory') || '[]'); } catch(e) {}
    history.push(record);
    if (history.length > 50000) history = history.slice(-50000);
    localStorage.setItem('quizDetailHistory', JSON.stringify(history));
  }

  function getQuizDetailHistory() {
    try { return JSON.parse(localStorage.getItem('quizDetailHistory') || '[]'); } catch(e) { return []; }
  }

  function getWeekKey(dateStr) {
    var d = new Date(dateStr);
    var dayOfYear = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
    var week = Math.ceil(dayOfYear / 7);
    return d.getFullYear() + 'W' + String(week).padStart(2, '0');
  }

  // 加载 stats 数据（按 source 筛选 + 生成 timeKey）
  function loadStatsData(filterTime) {
    var history = getQuizDetailHistory();
    if (history.length === 0) return null;
    var sourceData = window.S.sourceData || {};
    var sourceSelection = window.S.sourceSelection || {};
    var activeSources = {};
    Object.keys(sourceData).filter(function(s) { return sourceSelection[s] !== false; }).forEach(function(s) { activeSources[s] = 1; });
    if (Object.keys(activeSources).length > 0) {
      history = history.filter(function(h) { return activeSources[h.source]; });
    }
    if (history.length === 0) return null;
    history.forEach(function(h) {
      h.timeKey = filterTime === 'week' ? getWeekKey(h.date) : h.date;
    });
    return history;
  }

  function buildChartMostWrongIndex() {
    var result = { overall: null, byChapter: {}, bySource: {} };
    try {
      var bq = (window.S.quizAnalysis && window.S.quizAnalysis.byQuestion) || {};
      var items = Object.keys(bq).map(function(k) {
        return {
          key: k,
          question: bq[k].question,
          chapter: bq[k].chapter,
          source: bq[k].source || ((window.ALL_QUESTIONS && typeof window.qKey === 'function')
            ? (((window.ALL_QUESTIONS || []).find(function(x) { return window.qKey(x) === k; }) || {}).source)
            : null) || '未知',
          countWrong: bq[k].countWrong || 0
        };
      }).filter(function(x) { return x.countWrong > 0; });
      if (items.length) {
        items.sort(function(a, b) { return b.countWrong - a.countWrong; });
        result.overall = items[0];
        items.forEach(function(it) {
          if (!result.byChapter[it.chapter] || it.countWrong > result.byChapter[it.chapter].countWrong) result.byChapter[it.chapter] = it;
          if (!result.bySource[it.source] || it.countWrong > result.bySource[it.source].countWrong) result.bySource[it.source] = it;
        });
      }
    } catch (e) {}
    return result;
  }

  function buildChartMostCorrectIndex() {
    var result = { overall: null, byChapter: {}, bySource: {} };
    try {
      var bq = (window.S.quizAnalysis && window.S.quizAnalysis.byQuestion) || {};
      var items = Object.keys(bq).map(function(k) {
        return {
          key: k,
          question: bq[k].question,
          chapter: bq[k].chapter,
          source: bq[k].source || ((window.ALL_QUESTIONS && typeof window.qKey === 'function')
            ? (((window.ALL_QUESTIONS || []).find(function(x) { return window.qKey(x) === k; }) || {}).source)
            : null) || '未知',
          countCorrect: bq[k].countCorrect || 0
        };
      }).filter(function(x) { return x.countCorrect > 0; });
      if (items.length) {
        items.sort(function(a, b) { return b.countCorrect - a.countCorrect; });
        result.overall = items[0];
        items.forEach(function(it) {
          if (!result.byChapter[it.chapter] || it.countCorrect > result.byChapter[it.chapter].countCorrect) result.byChapter[it.chapter] = it;
          if (!result.bySource[it.source] || it.countCorrect > result.bySource[it.source].countCorrect) result.bySource[it.source] = it;
        });
      }
    } catch (e) {}
    return result;
  }

  function renderAllCharts(container, filterTime) {
    if (!container) return;
    var history = loadStatsData(filterTime);
    if (!history) {
      container.innerHTML = '<div style="text-align:center;color:#888;padding:40px">暂无答题记录</div>';
      return;
    }
    var mostWrongIndex = buildChartMostWrongIndex();
    var mostCorrectIndex = buildChartMostCorrectIndex();
    var html = '';
    html += renderChapterStudyChart(history, filterTime, mostWrongIndex, mostCorrectIndex);
    html += renderTypeCountChart(history, mostWrongIndex, mostCorrectIndex);
    html += renderChapterCorrectChart(history, mostWrongIndex, mostCorrectIndex);
    html += renderChapterWrongChart(history, mostWrongIndex);
    html += renderSourceCountChart(history, mostWrongIndex, mostCorrectIndex);
    container.innerHTML = html;
    installChartTooltip(container);
  }

  function renderStatsPage(container) {
    var statsTime = window.S.statsTime || 'day';
    var html = '<div class="stats-filter-row">';
    html += '<span class="chip' + (statsTime === 'day' ? ' active' : '') + '" onclick="window.setStatsTime(this,\'day\')">按天</span>';
    html += '<span class="chip' + (statsTime === 'week' ? ' active' : '') + '" onclick="window.setStatsTime(this,\'week\')">按周</span>';
    html += '</div><div class="stats-charts" id="stats-charts"></div>';
    container.innerHTML = html;
    renderAllCharts(document.getElementById('stats-charts'), statsTime);
  }

  function setStatsTime(el, val) {
    window.S.statsTime = val;
    document.querySelectorAll('#wb-stats .stats-filter-row .chip').forEach(function(c) { c.classList.remove('active'); });
    if (el) el.classList.add('active');
    renderAllCharts(document.getElementById('stats-charts'), val);
  }

  // 暴露到 window
  window.STATS_COLORS = STATS_COLORS;
  window.getColor = getColor;
  window.escapeHtmlAttr = escapeHtmlAttr;
  window.escapeXml = escapeXml;
  window.escapeAttr = escapeAttr;
  window.chartBarAttrs = chartBarAttrs;
  window.getChartTooltipEl = getChartTooltipEl;
  window.hideChartTooltip = hideChartTooltip;
  window.showChartTooltipNear = showChartTooltipNear;
  window.installChartTooltip = installChartTooltip;
  window.renderChapterStudyChart = renderChapterStudyChart;
  window.renderTypeCountChart = renderTypeCountChart;
  window.renderChapterCorrectChart = renderChapterCorrectChart;
  window.renderChapterWrongChart = renderChapterWrongChart;
  window.renderSourceCountChart = renderSourceCountChart;
  window.getChapterOrder = getChapterOrder;
  window.logQuizAnswer = logQuizAnswer;
  window.getQuizDetailHistory = getQuizDetailHistory;
  window.getWeekKey = getWeekKey;
  window.loadStatsData = loadStatsData;
  window.buildChartMostWrongIndex = buildChartMostWrongIndex;
  window.buildChartMostCorrectIndex = buildChartMostCorrectIndex;
  window.renderAllCharts = renderAllCharts;
  window.renderStatsPage = renderStatsPage;
  window.setStatsTime = setStatsTime;
})();
