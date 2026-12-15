// core/analysis.js — 答题分析（章节错题分布 + 题目迟疑时长）
// 数据存储在 S.quizAnalysis；通过 window.* 调用 stats 工具
(function(){
  'use strict';

  function loadAnalysis() {
    try {
      var raw = localStorage.getItem('quizAnalysis');
      if (!raw) return { byChapter: {}, byQuestion: {}, lastUpdated: null };
      var parsed = JSON.parse(raw);
      if (!parsed.byChapter) parsed.byChapter = {};
      if (!parsed.byQuestion) parsed.byQuestion = {};
      return parsed;
    } catch(e) {
      return { byChapter: {}, byQuestion: {}, lastUpdated: null };
    }
  }

  function saveAnalysis() {
    if (!window.S.quizAnalysis) return;
    window.S.quizAnalysis.lastUpdated = new Date().toISOString();
    try { localStorage.setItem('quizAnalysis', JSON.stringify(window.S.quizAnalysis)); } catch(e) {}
  }

  function resetAnalysis() {
    window.S.quizAnalysis = { byChapter: {}, byQuestion: {}, lastUpdated: null };
    saveAnalysis();
  }

  function resetAllStats() {
    resetAnalysis();
    localStorage.removeItem('quizDetailHistory');
    var statsContainer = document.getElementById('stats-charts');
    var statsTime = window.S.statsTime || 'day';
    if (statsContainer && typeof window.renderAllCharts === 'function') {
      window.renderAllCharts(statsContainer, statsTime);
    }
  }

  function escapeHtml(s) {
    return String(s).replace(/[<>&"']/g, function(c) {
      return { '<':'&lt;', '>':'&gt;', '&':'&amp;', '"':'&quot;', "'":'&apos;' }[c];
    });
  }

  // 在 wbGrouped 中找到 key 所在的 source + 分类
  function findWbGroup(key, cat) {
    var wbGrouped = window.S.wbGrouped || [];
    for (var i = 0; i < wbGrouped.length; i++) {
      var src = wbGrouped[i];
      if (src[cat] && src[cat].some(function(it) { return it.key === key; })) {
        return { sourceName: src.name, cat: cat };
      }
    }
    return null;
  }

  function renderSingleAnalysisItem(q, qKeyVal, qa) {
    var cardEl = document.getElementById('wb-card');
    var btnAction = document.getElementById('btn-wb-action');
    var btnPrev = document.getElementById('btn-wb-prev');
    var btnNext = document.getElementById('btn-wb-next');
    var btnRemove = document.getElementById('btn-wb-remove');
    if (btnPrev) btnPrev.classList.add('hidden');
    if (btnNext) btnNext.classList.add('hidden');
    if (btnAction) btnAction.classList.add('hidden');
    if (btnRemove) btnRemove.classList.add('hidden');

    var fmtQ = window.formatQuestionQuotes || function(s) { return s; };
    var fmtO = window.formatOptionQuotes || function(s) { return s; };
    var html = '<div class="review-item" style="padding:10px 4px">';
    html += '<div class="question-meta" style="font-size:12px;color: var(--text-secondary);margin-bottom:8px">';
    var metaParts = [];
    if (q.chapter) metaParts.push(q.chapter);
    var typeLabel = ({ single_choice: '单选', multiple_choice: '多选', true_false: '判断', calculation: '计算', subjective: '主观', fill_blank: '填空', datatask: '数据实战' })[q.type] || '';
    if (typeLabel) metaParts.push(typeLabel);
    html += metaParts.join(' · ');
    html += '</div>';
    var qTextHtmlA = fmtQ(escapeHtml(q.question));
    if (q.type === 'fill_blank') {
      var fbAa = q.answer || {}, fbOa = q.options || [];
      qTextHtmlA = qTextHtmlA.replace(/\{\$(\d+)\}/g, function(m, idStr) {
        var id = parseInt(idStr);
        var lb = String(fbAa[id] !== undefined ? fbAa[id] : '');
        var opt = fbOa.find(function(o) { return o.label === lb; });
        return '<span class="fillblank-answer-text fillblank-correct">' + escapeHtml(opt ? opt.text : lb) + '</span>';
      });
    }
    html += '<div class="question-text" style="font-size:15px;line-height:1.6;margin-bottom:14px">' + qTextHtmlA + '</div>';

    if (q.type === 'fill_blank') {
      var fbAnsA = q.answer || {}, fbOptsA = q.options || [];
      var fbCorrectA = {};
      Object.keys(fbAnsA).forEach(function(k) { fbCorrectA[String(fbAnsA[k])] = true; });
      if (fbOptsA.length) {
        html += '<div class="options" style="margin-bottom:12px">';
        fbOptsA.forEach(function(opt, i) {
          var isCorrect = !!fbCorrectA[String(opt.label)];
          html += '<div class="option' + (isCorrect ? ' correct' : '') + '" style="padding:10px 12px;margin:6px 0;border:1px solid #e5e5e5;border-radius:6px;cursor:default">';
          html += '<span style="font-weight:bold;margin-right:8px">' + (opt.label || String.fromCharCode(65 + i)) + '</span>' + fmtO(escapeHtml(opt.text || ''));
          if (isCorrect) html += ' <span style="color: var(--success);margin-left:6px;font-weight:bold">✓</span>';
          html += '</div>';
        });
        html += '</div>';
      }
      var ansPartsA = Object.keys(fbAnsA).map(function(k) {
        var raw = String(fbAnsA[k]);
        var opt = fbOptsA.find(function(o) { return o.label === raw; });
        return '第' + k + '空 = ' + raw + (opt && opt.text ? '（' + opt.text + '）' : '');
      });
      html += '<div style="font-size:13px;color: var(--success);margin-bottom:10px">正确答案：' + escapeHtml(ansPartsA.join('；')) + '</div>';
    } else if (q.type === 'datatask') {
      var dtSolA = (q.answer && q.answer.solution) || '';
      if (dtSolA) html += '<pre class="wb-code">' + escapeHtml(dtSolA) + '</pre>';
      html += '<div style="font-size:13px;color: var(--success);margin-bottom:10px">数据实战任务</div>';
    } else if (q.type === 'calculation') {
      var faA = window.formatAnswer ? window.formatAnswer(q) : '';
      html += '<div style="font-size:13px;color: var(--success);margin-bottom:10px">正确答案：' + escapeHtml(faA || '未记录') + '</div>';
    } else if (q.type === 'subjective') {
      var refA = (q.answer && q.answer.reference) ? q.answer.reference : '';
      html += '<div style="font-size:13px;color: var(--success);margin-bottom:10px">参考答案：' + escapeHtml(refA || '未记录') + '</div>';
    } else if (q.options && q.options.length) {
      html += '<div class="options" style="margin-bottom:12px">';
      q.options.forEach(function(opt, i) {
        var isCorrect = q.type === 'multiple_choice' ? (q.answer || '').indexOf(opt.label) >= 0 : opt.label === q.answer;
        html += '<div class="option' + (isCorrect ? ' correct' : '') + '" style="padding:10px 12px;margin:6px 0;border:1px solid #e5e5e5;border-radius:6px;cursor:default">';
        html += '<span style="font-weight:bold;margin-right:8px">' + (opt.label || String.fromCharCode(65 + i)) + '</span>' +
          (window.formatOptionQuotes ? window.formatOptionQuotes(escapeHtml(opt.text || '')) : escapeHtml(opt.text || ''));
        if (isCorrect) html += ' <span style="color: var(--success);margin-left:6px;font-weight:bold">✓</span>';
        html += '</div>';
      });
      html += '</div>';
      html += '<div style="font-size:13px;color: var(--success);margin-bottom:10px">正确答案：' + (q.answer || '未记录') + '</div>';
    } else if (q.type === 'true_false') {
      html += '<div style="font-size:13px;color: var(--success);margin:8px 0 12px">正确答案：' + (q.answer || '未记录') + '</div>';
    } else {
      html += '<div style="font-size:13px;color: var(--text-secondary);margin:8px 0 12px">（未记录选项）</div>';
    }

    if (qa) {
      html += '<div class="answer-feedback" style="font-size:13px;color: var(--text-strong);margin-top:10px;padding:8px 10px;background: var(--surface-2);border-radius:6px">';
      html += '答错 ' + (qa.countWrong || 0) + ' 次 · 答对 ' + (qa.countCorrect || 0) + ' 次';
      if (qa.maxHesitation > 0) html += ' · 最长迟疑 ' + qa.maxHesitation.toFixed(1) + ' 秒';
      if (qa.avgHesitation > 0) html += ' · 平均 ' + qa.avgHesitation.toFixed(1) + ' 秒';
      html += '</div>';
    }

    html += '</div>';
    if (cardEl) cardEl.innerHTML = html;
  }

  function renderAnalysis() {
    var analysisEl = document.getElementById('wb-analysis');
    if (!analysisEl) return;
    try {
      window.S.quizAnalysis = loadAnalysis();
      var quizAnalysis = window.S.quizAnalysis;

      var byChapter = Object.entries(quizAnalysis.byChapter || {})
        .map(function(e) { return { name: e[0], wrong: e[1].wrong || 0, correct: e[1].correct || 0, total: e[1].total || 0 }; })
        .sort(function(a, b) { return b.wrong - a.wrong; });

      var byQuestion = Object.entries(quizAnalysis.byQuestion || {})
        .map(function(e) {
          return {
            key: e[0],
            question: e[1].question || e[0],
            chapter: e[1].chapter,
            maxHesitation: e[1].maxHesitation || 0,
            avgHesitation: e[1].hesitation && e[1].hesitation.length ? e[1].hesitation.reduce(function(a, b) { return a + b; }, 0) / e[1].hesitation.length : 0,
            countWrong: e[1].countWrong || 0
          };
        })
        .sort(function(a, b) { return b.maxHesitation - a.maxHesitation; })
        .slice(0, 10);

      var totalWrong = byChapter.reduce(function(s, c) { return s + c.wrong; }, 0);
      var totalA = byChapter.reduce(function(s, c) { return s + c.total; }, 0);
      var worstChapter = byChapter[0];
      var slowest = byQuestion[0];

      function localEscapeXml(s) {
        return String(s).replace(/[<>&"']/g, function(c) {
          return { '<':'&lt;', '>':'&gt;', '&':'&amp;', '"':'&quot;', "'":'&apos;' }[c];
        });
      }
      function localEscapeAttr(s) { return localEscapeXml(s); }

      function buildBarRow(row, maxVal, color, dataAttr) {
        var barHeight = 28;
        var labelWidth = 180;
        var valueSpace = 70;
        var chartWidth = 360;
        var totalWidth = labelWidth + chartWidth + valueSpace;
        var totalHeight = barHeight + 8;
        var ratio = row.value / maxVal;
        var barW = Math.max(2, chartWidth * ratio);
        var label = row.label.length > 22 ? row.label.substring(0, 20) + '…' : row.label;
        var valueText = Number.isInteger(row.value) ? row.value : row.value.toFixed(1);
        var extraHtml = dataAttr ? (' ' + dataAttr) : '';
        var titleHtml = row.title ? ' title="' + localEscapeAttr(row.title) + '"' : '';
        var svg = '<svg viewBox="0 0 ' + totalWidth + ' ' + totalHeight + '" class="analysis-svg"' + extraHtml + '>';
        svg += '<text class="analysis-svg-label" x="' + (labelWidth - 10) + '" y="' + (barHeight/2 + 4 + 4) + '" text-anchor="end" font-size="14" fill="#333"' + extraHtml + '>' + localEscapeXml(label) + '</text>';
        svg += '<rect class="analysis-svg-bar" x="' + labelWidth + '" y="4" width="' + barW + '" height="' + barHeight + '" fill="' + color + '" rx="4" ry="4"' + extraHtml + '></rect>';
        svg += '<text class="analysis-svg-value" x="' + (labelWidth + barW + 8) + '" y="' + (barHeight/2 + 4 + 4) + '" font-size="14" fill="#555"' + extraHtml + '>' + localEscapeXml(valueText) + '</text>';
        svg += '</svg>';
        return '<div class="analysis-row"' + extraHtml + titleHtml + '>' + svg + '</div>';
      }

      var updated = quizAnalysis.lastUpdated ? new Date(quizAnalysis.lastUpdated).toLocaleString() : '未记录';

      var slowestHtml = '';
      if (slowest && slowest.maxHesitation > 0) {
        var label = (slowest.chapter ? slowest.chapter + '·' : '') + slowest.question;
        var slowestOnClick = 'data-analysis-key="' + localEscapeAttr(slowest.key) + '"';
        slowestHtml = '最久迟疑的题目：<b style="color: var(--warning);cursor:pointer" ' + slowestOnClick + ' title="' + localEscapeAttr(label) + '">' +
          localEscapeXml(label.substring(0, 30)) + (label.length > 30 ? '…' : '') + '</b>（最长 ' + slowest.maxHesitation.toFixed(1) + ' 秒）<br>';
      }

      // 错题次数最多 Top 40
      var mostWrongChart;
      var mostWrongRows = (byQuestion || [])
        .map(function(q) { return { key: q.key, chapter: q.chapter, question: q.question, countWrong: q.countWrong || 0 }; })
        .filter(function(q) { return q.countWrong > 0; })
        .sort(function(a, b) { return b.countWrong - a.countWrong; })
        .slice(0, 40);
      if (mostWrongRows.length === 0) {
        mostWrongChart = '<div style="color: var(--text-tertiary);text-align:center;padding:30px">暂无错题记录</div>';
      } else {
        var maxC = Math.max.apply(null, mostWrongRows.map(function(q) { return q.countWrong; }).concat([1]));
        mostWrongChart = mostWrongRows.map(function(q) {
          var lab = (q.chapter ? q.chapter + '·' : '') + q.question;
          var dataAttr = 'data-analysis-key="' + localEscapeAttr(q.key) + '"';
          return buildBarRow({ label: lab, value: q.countWrong, title: '错题次数最多：' + lab + '（点击查看原题）' }, maxC, '#e74c3c', dataAttr);
        }).join('');
      }

      // 迟疑 Top 40
      var questionChart;
      var qRows = byQuestion.filter(function(q) { return q.maxHesitation > 0; }).slice(0, 40);
      if (qRows.length === 0) {
        questionChart = '<div style="color: var(--text-tertiary);text-align:center;padding:30px">暂无迟疑记录</div>';
      } else {
        var maxH = Math.max.apply(null, qRows.map(function(q) { return q.maxHesitation; }).concat([1]));
        questionChart = qRows.map(function(q) {
          var lab = (q.chapter ? q.chapter + '·' : '') + q.question;
          var dataAttr = 'data-analysis-key="' + localEscapeAttr(q.key) + '"';
          return buildBarRow({ label: lab, value: q.maxHesitation, title: lab }, maxH, '#f39c12', dataAttr);
        }).join('');
      }

      analysisEl.innerHTML = '' +
        '<div style="padding:12px 18px 4px;">' +
          '<h4 style="margin:0 0 10px 0;font-size:15px">📊 答题分析 <span style="font-size:12px;color: var(--text-tertiary);font-weight:normal;margin-left:8px">(实时：每答一题自动更新)</span></h4>' +
          '<div style="font-size:13px;color: var(--text-secondary);line-height:1.7">' +
            '累计答题：<b>' + totalA + '</b> 题 · 累计错题：<b>' + totalWrong + '</b> 题<br>' +
            (worstChapter && worstChapter.wrong > 0 ? '错题最多的章节：<b style="color: var(--danger)">' + localEscapeXml(worstChapter.name) + '</b>（' + worstChapter.wrong + ' 次）<br>' : '') +
            slowestHtml +
            '最后更新：' + updated +
          '</div>' +
        '</div>' +
        '<div style="padding:10px 18px 18px;border-top:1px solid #eee">' +
          '<h5 style="margin:8px 0 12px 0;font-size:14px">① 错题次数最多 Top 40（点击可查看原题）</h5>' + mostWrongChart +
        '</div>' +
        '<div style="padding:10px 18px 18px;border-top:1px solid #eee">' +
          '<h5 style="margin:8px 0 12px 0;font-size:14px">② 迟疑最久的题目（Top 40，单位：秒，点击可查看原题）</h5>' + questionChart +
        '</div>' +
        '<div style="padding:6px 18px 18px;text-align:right;border-top:1px solid #eee">' +
        '<button class="btn btn-secondary" onclick="if(confirm(\'确认清空所有分析数据和答题记录？\')){window.resetAllStats();window.renderAnalysis();}">清空所有数据</button>' +
        '</div>';
    } catch(e) { console.error('renderAnalysis error:', e); }

    if (analysisEl && !analysisEl.dataset.analysisClickBound) {
      analysisEl.dataset.analysisClickBound = '1';
      analysisEl.addEventListener('click', function(e) {
        var node = null;
        var cur = e.target;
        for (var i = 0; i < 20 && cur && cur !== analysisEl.parentNode; i++) {
          if (cur.nodeType === 1) {
            var ch = cur.dataset && cur.dataset.analysisChapter;
            var ck = cur.dataset && cur.dataset.analysisKey;
            if (ch || ck) { node = cur; break; }
            var gch = cur.getAttribute && cur.getAttribute('data-analysis-chapter');
            var gck = cur.getAttribute && cur.getAttribute('data-analysis-key');
            if (gch || gck) { node = cur; break; }
          }
          cur = cur.parentNode;
        }
        if (!node) return;
        var chapterVal = node.getAttribute('data-analysis-chapter');
        var keyVal = node.getAttribute('data-analysis-key');
        try {
          var flashTarget = node.closest ? node.closest('.analysis-row, .analysis-svg') : node;
          if (flashTarget && flashTarget.classList) {
            flashTarget.classList.add('is-flash');
            setTimeout(function() { flashTarget.classList.remove('is-flash'); }, 200);
          }
          if (chapterVal) {
            window.jumpToAnalysisQuestion({ chapter: chapterVal });
          } else if (keyVal) {
            window.jumpToAnalysisQuestion(keyVal);
          }
        } catch (err) { console.error('[analysis click] 跳转失败:', err); }
      });
    }

    if (!document.body.dataset.analysisGlobalClickBound) {
      document.body.dataset.analysisGlobalClickBound = '1';
      document.body.addEventListener('click', function(e) {
        var node = null;
        var cur = e.target;
        for (var i = 0; i < 20 && cur && cur !== document.body.parentNode; i++) {
          if (cur.nodeType === 1) {
            if (cur.closest && cur.closest('#wb-analysis') == null) { cur = cur.parentNode; continue; }
            var ch = cur.dataset && cur.dataset.analysisChapter;
            var ck = cur.dataset && cur.dataset.analysisKey;
            if (ch || ck) { node = cur; break; }
            var gch = cur.getAttribute && cur.getAttribute('data-analysis-chapter');
            var gck = cur.getAttribute && cur.getAttribute('data-analysis-key');
            if (gch || gck) { node = cur; break; }
          }
          cur = cur.parentNode;
        }
        if (!node) return;
        var chapterVal = node.getAttribute('data-analysis-chapter');
        var keyVal = node.getAttribute('data-analysis-key');
        try {
          var flashTarget = node.closest ? node.closest('.analysis-row, .analysis-svg') : node;
          if (flashTarget && flashTarget.classList) {
            flashTarget.classList.add('is-flash');
            setTimeout(function() { flashTarget.classList.remove('is-flash'); }, 200);
          }
          if (chapterVal) {
            window.jumpToAnalysisQuestion({ chapter: chapterVal });
          } else if (keyVal) {
            window.jumpToAnalysisQuestion(keyVal);
          }
        } catch (err) { console.error('[analysis global click] 跳转失败:', err); }
      });
    }
  }

  function jumpToAnalysisQuestion(arg) {
    try {
      if (!window.S.currentWrongBookId || !window.S.wrongBooks[window.S.currentWrongBookId]) {
        var ids = Object.keys(window.S.wrongBooks);
        if (ids.length > 0) {
          window.S.currentWrongBookId = ids[0];
        } else {
          window.S.wrongBooks['默认'] = { name: '默认', temp: {}, long: {}, notes: {} };
          window.S.currentWrongBookId = '默认';
          window.saveWrongBooks();
        }
      }

      var qKeyVal = null;
      var q = null;
      var ALL_QUESTIONS = window.ALL_QUESTIONS || [];
      if (typeof arg === 'string') {
        qKeyVal = arg;
        q = ALL_QUESTIONS.find(function(x) { return window.qKey(x) === qKeyVal; });
        if (!q) {
          var parts = qKeyVal.split(':').filter(Boolean);
          if (parts.length >= 2) {
            var seq = parts[parts.length - 1].trim();
            var src = parts.slice(0, parts.length - 1).join(':').trim();
            q = ALL_QUESTIONS.find(function(x) { return (x.source || '').trim() === src && String(x.seq) === seq; });
            if (q) qKeyVal = window.qKey(q);
          }
        }
        if (!q) {
          q = ALL_QUESTIONS.find(function(x) { return (qKeyVal + '').includes(x.chapter || '__nope__'); });
        }
      } else if (arg && typeof arg === 'object') {
        if (arg.chapter) {
          q = ALL_QUESTIONS.find(function(x) { return x.chapter === arg.chapter; });
          if (q) qKeyVal = window.qKey(q);
        } else if (arg.key) {
          qKeyVal = arg.key;
          q = ALL_QUESTIONS.find(function(x) { return window.qKey(x) === qKeyVal; });
        }
      }

      if (!q) {
        q = {
          question: (typeof arg === 'string' ? arg : (arg && arg.chapter ? arg.chapter : '题目')) + '（分析页跳转）',
          chapter: (typeof arg === 'string' ? '' : (arg && arg.chapter ? arg.chapter : '')),
          type: 'single_choice',
          answer: '',
          options: []
        };
        if (!qKeyVal) qKeyVal = 'analysis_fallback_' + Date.now();
      }

      var curWb = window.getCurrentWB();
      var targetCat = 'temp';
      if (curWb.long[qKeyVal]) targetCat = 'long';
      else if (!curWb.temp[qKeyVal]) {
        curWb.temp[qKeyVal] = window.qObj(q);
        window.saveWrongBooks();
      }

      window.show('page-wrongbook');
      window.S.wbFilter = 'all';
      document.querySelectorAll('.wb-global-tabs .chip').forEach(function(c) { c.classList.remove('active'); });
      var allChip = document.querySelector('.wb-global-tabs .chip[data-filter="all"]');
      if (allChip) allChip.classList.add('active');

      window.buildWbGrouped();

      var foundItem = findWbGroup(qKeyVal, targetCat);
      if (foundItem) {
        window.S.wbExpanded.source[foundItem.sourceName] = true;
        window.S.wbExpanded.cat[foundItem.sourceName + ':' + targetCat] = true;
      } else {
        (window.S.wbGrouped || []).forEach(function(src) {
          window.S.wbExpanded.source[src.name] = true;
          window.S.wbExpanded.cat[src.name + ':temp'] = true;
          window.S.wbExpanded.cat[src.name + ':long'] = true;
        });
      }
      window.renderWbThreeLevel();

      window.wbOpenDetail(qKeyVal, targetCat);
    } catch (e) {
      console.error('[jumpToAnalysisQuestion] 出错:', e);
    }
  }

  // 初始化 quizAnalysis（如果在 state.js 里没有）
  if (!window.S.quizAnalysis) {
    window.S.quizAnalysis = loadAnalysis();
  }

  // 暴露
  window.loadAnalysis = loadAnalysis;
  window.saveAnalysis = saveAnalysis;
  window.resetAnalysis = resetAnalysis;
  window.resetAllStats = resetAllStats;
  window.renderAnalysis = renderAnalysis;
  window.findWbGroup = findWbGroup;
  window.renderSingleAnalysisItem = renderSingleAnalysisItem;
  window.escapeHtml = escapeHtml;
  window.jumpToAnalysisQuestion = jumpToAnalysisQuestion;
})();
