// core/render.js — 题目渲染 + 工具函数
(function(){
  'use strict';

  // HTML 转义：题干/选项都是纯文本，直接 innerHTML 会把 < & 当标签解析
  var ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) { return ESC_MAP[c]; });
  }

  // 工具
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function qKey(q) {
    return q.source + '::' + q.sequence;
  }
  function getDifficulty(q) {
    var key = qKey(q);
    return (window.S.customDifficulty && window.S.customDifficulty[key]) || q.difficulty || '';
  }
  function qObj(q) {
    return {
      question: q.question, answer: q.answer, type: q.type, options: q.options,
      chapter: q.chapter, source: q.source, sequence: q.sequence,
      // 新题型字段：填空的作答模式、计算题子问/表格等，错题本回看需要完整保留
      mode: q.mode, blanks: q.blanks, sub_questions: q.sub_questions, table: q.table,
      difficulty: q.difficulty
    };
  }
  function isTopWrongQuestion(key) {
    var bq = window.S.quizAnalysis && window.S.quizAnalysis.byQuestion;
    if (!bq) return false;
    var entries = Object.keys(bq).map(function(k) { return [k, bq[k]]; })
      .filter(function(it) { return it[1] && it[1].countWrong > 0; })
      .sort(function(a, b) { return b[1].countWrong - a[1].countWrong; });
    if (entries.length === 0) return false;
    var topN = Math.min(15, entries.length);
    for (var i = 0; i < topN; i++) {
      if (entries[i][0] === key) return true;
    }
    return false;
  }
  function isTopNWrongQuestion(q, n) {
    var key = qKey(q);
    var bq = window.S.quizAnalysis && window.S.quizAnalysis.byQuestion;
    if (!bq) return false;
    var entries = Object.keys(bq).map(function(k) { return [k, bq[k]]; })
      .filter(function(it) { return it[1] && it[1].countWrong > 0; })
      .sort(function(a, b) { return b[1].countWrong - a[1].countWrong; });
    if (entries.length === 0) return false;
    var topN = Math.min(n, entries.length);
    for (var i = 0; i < topN; i++) {
      if (entries[i][0] === key) return i + 1;
    }
    return false;
  }
  function getActiveQuestions() {
    return (window.ALL_QUESTIONS || []).filter(function(q) { return window.sourceSelection[q.source] !== false; });
  }
  function setCustomDifficulty(el, diff) {
    var q = window.S.quizQueue[window.S.currentIndex];
    var key = qKey(q);
    if (window.S.customDifficulty[key] === diff) {
      delete window.S.customDifficulty[key];
      el.classList.remove('active');
    } else {
      window.S.customDifficulty[key] = diff;
      document.querySelectorAll('#settings-difficulty-chips .chip').forEach(function(c) { c.classList.remove('active'); });
      el.classList.add('active');
    }
    localStorage.setItem('customDifficulty', JSON.stringify(window.S.customDifficulty));
    renderQuestion();
  }
  function toggleSettings() {
    var panel = document.getElementById('settings-panel');
    panel.classList.toggle('hidden');
    if (!panel.classList.contains('hidden')) {
      var q = window.S.quizQueue[window.S.currentIndex];
      var currentDiff = getDifficulty(q);
      document.getElementById('settings-difficulty-chips').innerHTML = window.DIFFICULTIES.map(function(d) {
        return '<div class="chip' + (d === currentDiff ? ' active' : '') + '" data-val="' + d + '" onclick="setCustomDifficulty(this,\'' + d + '\')">' + window.DIFF_LABELS[d] + '</div>';
      }).join('');
    }
  }
  function toggleReadonlyNote() {
    var noteEl = document.getElementById('readonly-note');
    if (noteEl) noteEl.classList.toggle('expanded');
  }
  function toggleTheme() {
    var body = document.body;
    var isDark = body.getAttribute('data-theme') === 'dark';
    body.setAttribute('data-theme', isDark ? '' : 'dark');
    var tt = document.getElementById('theme-toggle');
    if (tt) tt.textContent = isDark ? '☀️' : '🌙';
    try { localStorage.setItem('theme', isDark ? '' : 'dark'); } catch(e) {}
  }
  window.toggleTheme = toggleTheme;

  // 主题初始化（IIFE）
  (function initTheme() {
    try {
      var saved = localStorage.getItem('theme');
      if (saved === 'dark') {
        document.body.setAttribute('data-theme', 'dark');
        var tt = document.getElementById('theme-toggle');
        if (tt) tt.textContent = '🌙';
      }
    } catch (e) {}
  })();

  // 渲染计算题（支持新 answer 格式 + 步骤题 + 表格）
  function renderCalculation(q, area) {
    var esc = window.escHtml || function(s) { return s; };
    var answers = q.answer || {};
    var isSteps = !!answers.steps;
    var html = '<div class="calc-container">';

    // 表格渲染（兼容旧版）
    if (q.table && q.table.headers && q.table.rows) {
      html += '<div class="calc-table-wrap"><table class="calc-table"><thead><tr>';
      q.table.headers.forEach(function(h) { html += '<th class="latex-host" data-latex-mode="mix">' + esc(h) + '</th>'; });
      html += '</tr></thead><tbody>';
      q.table.rows.forEach(function(row) {
        html += '<tr>';
        row.forEach(function(cell) { html += '<td class="latex-host" data-latex-mode="mix">' + esc(cell) + '</td>'; });
        html += '</tr>';
      });
      html += '</tbody></table></div>';
    }

    if (isSteps) {
      // 步骤题模式：每问一个多行 textarea + LaTeX 工具栏
      Object.keys(answers).forEach(function(qid){
        if (qid === 'steps') return;
        var sub = answers[qid] || {};
        var points = sub.points || 1;
        var subId = 'calc-input-' + qid;
        var fbId = 'calc-fb-' + qid;
        var subText = sub.text || sub.label || '';
        html += '<div class="calc-question" data-qid="' + qid + '">' +
          (subText ? '<div class="calc-text">第' + qid + '问（' + points + '分）：' + esc(subText) + '</div>' : '<div class="calc-text">第' + qid + '问（' + points + '分）：</div>') +
          '<div class="calc-input-row">' +
          '<textarea id="' + subId + '" class="calc-input calc-step-input" data-qid="' + qid + '" rows="3" placeholder="输入步骤（支持 LaTeX 符号面板）"></textarea>' +
          '<span class="calc-feedback" id="' + fbId + '"></span>' +
          '</div></div>';
      });
    } else {
      // 普通计算题：单行 input（latex 标记时用 textarea）
      // 兼容新格式（q.answer）与旧格式（q.sub_questions）
      var subList = (q.sub_questions && q.sub_questions.length) ? q.sub_questions : null;
      if (subList) {
        subList.forEach(function(sq) {
          var id = sq.id;
          var sub = answers[id] || {};
          var decimals = (sub.decimals != null) ? sub.decimals : 2;
          var needsLatex = !!q.latex;
          var inputHtml = needsLatex
            ? '<textarea id="calc-input-' + id + '" class="calc-input" data-qid="' + id + '" data-decimals="' + decimals + '" rows="2" placeholder="输入答案（支持 LaTeX 符号面板）"></textarea>'
            : '<input type="text" id="calc-input-' + id + '" class="calc-input" data-qid="' + id + '" data-decimals="' + decimals + '" autocomplete="off" placeholder="输入答案" />';
          html += '<div class="calc-question" data-qid="' + id + '">' +
            '<div class="calc-text">第' + id + '问：' + esc(sq.text || '') + ' <span class="calc-decimals-hint">（保留 ' + decimals + ' 位小数）</span></div>' +
            '<div class="calc-input-row">' + inputHtml + '<span class="calc-feedback" id="calc-fb-' + id + '"></span></div>' +
            '</div>';
        });
      } else {
        Object.keys(answers).forEach(function(qid){
          if (qid === 'steps') return;
          var sub = answers[qid] || {};
          var decimals = (sub.decimals != null) ? sub.decimals : 2;
          var needsLatex = !!q.latex;
          var inputHtml = needsLatex
            ? '<textarea id="calc-input-' + qid + '" class="calc-input" data-qid="' + qid + '" data-decimals="' + decimals + '" rows="2" placeholder="输入答案（支持 LaTeX 符号面板）"></textarea>'
            : '<input type="text" id="calc-input-' + qid + '" class="calc-input" data-qid="' + qid + '" data-decimals="' + decimals + '" autocomplete="off" placeholder="输入答案" />';
          html += '<div class="calc-question" data-qid="' + qid + '">' +
            '<div class="calc-text">第' + qid + '问 <span class="calc-decimals-hint">（保留 ' + decimals + ' 位小数）</span></div>' +
            '<div class="calc-input-row">' + inputHtml + '<span class="calc-feedback" id="calc-fb-' + qid + '"></span></div>' +
            '</div>';
        });
      }
    }
    html += '<div class="btn-row" style="margin-top:12px">';
    html += '<button class="btn btn-primary" id="btn-submit-calculation" onclick="submitCalculation()">提交</button>';
    html += '</div></div>';
    area.innerHTML = html;
    var fb = document.getElementById('answer-feedback');
    if (fb) { fb.className = 'answer-feedback'; fb.textContent = ''; }

    // 初始化 LaTeX 输入器（latex 标记的题 / 步骤题）
    var needsLatex = !!q.latex || isSteps;
    if (needsLatex && window.initLatexInput) {
      var inputs = area.querySelectorAll('.calc-input');
      inputs.forEach(function(input){
        try { window.initLatexInput(input, null, { toolbar: true, preview: true }); } catch(e) { console.error('initLatexInput', e); }
      });
    }

    // 自动聚焦第一个输入框
    setTimeout(function(){
      var firstInput = area.querySelector('.calc-input');
      if (firstInput) firstInput.focus();
    }, 50);
  }

  // 渲染主观题（默认开启 LaTeX 输入器）
  function renderSubjective(q, area) {
    var html = '<div class="subjective-container">';
    html += '<textarea class="subjective-input" id="subjective-input" placeholder="请输入你的答案（支持 LaTeX 符号面板）..."></textarea>';
    html += '<div class="btn-row" style="margin-top:12px">';
    html += '<button class="btn btn-primary" id="btn-submit-subjective" onclick="submitSubjective()">提交</button>';
    html += '</div></div>';
    area.innerHTML = html;
    var fb = document.getElementById('answer-feedback');
    if (fb) { fb.className = 'answer-feedback'; fb.textContent = ''; }
    var input = document.getElementById('subjective-input');
    if (input) {
      // 主观题默认开启 LaTeX 输入器
      if (window.initLatexInput) {
        try { window.initLatexInput(input, null, { toolbar: true, preview: true }); } catch(e) { console.error('initLatexInput subj', e); }
      }
      setTimeout(function(){ input.focus(); }, 50);
    }
  }

  // 提交计算题（包装 judgeCalculation：收集所有子问的输入）
  function submitCalculation() {
    if (window.S.answered) return;
    var q = window.S.quizQueue[window.S.currentIndex];
    var answers = (q && q.answer) || {};
    var isSteps = !!answers.steps;
    var inputs = document.querySelectorAll('.calc-input[data-qid]');
    if (inputs.length === 0) return;
    var userValues = {};
    var allFilled = true;
    inputs.forEach(function(input){
      var qid = input.dataset.qid;
      var v = input.value.trim();
      if (!v) allFilled = false;
      userValues[qid] = v;
    });
    if (!allFilled) return;
    if (typeof window.judgeCalculation === 'function') {
      window.judgeCalculation(userValues, isSteps);
    }
  }
  window.submitCalculation = submitCalculation;

  // 提交主观题
  function submitSubjective() {
    if (window.S.answered) return;
    var input = document.getElementById('subjective-input');
    var userAnswer = input ? input.value.trim() : '';
    if (!userAnswer) return;
    if (typeof window.judgeSubjective === 'function') {
      window.judgeSubjective(userAnswer);
    }
  }
  window.submitSubjective = submitSubjective;

  function renderQuestion() {
    window.S.answered = false;
    if (window.S.autoNextTimeout) { clearTimeout(window.S.autoNextTimeout); window.S.autoNextTimeout = null; }
    window.S.questionStartTime = Date.now();
    var noteEl = document.getElementById('readonly-note');
    if (noteEl) noteEl.classList.add('hidden');

    // 清除 LaTeX 渲染缓存（防止旧题目内容残留到新题）
    var latexClearTargets = ['question-text', 'answer-feedback', 'readonly-note', 'note-input', 'options-area'];
    latexClearTargets.forEach(function(id) {
      var node = document.getElementById(id);
      if (!node) return;
      // 清除元素自身
      node.removeAttribute('data-latex-raw');
      node.classList.remove('latex-rendered', 'latex-skipped');
      // 递归清除子元素的缓存
      if (node.querySelectorAll) {
        node.querySelectorAll('[data-latex-raw],.latex-rendered,.latex-skipped').forEach(function(child) {
          child.removeAttribute('data-latex-raw');
          child.classList.remove('latex-rendered', 'latex-skipped');
        });
      }
    });

    if (window.S.mode === 'challenge' && window.S.challengeSettings) {
      if (window.S.wrongCount >= window.S.challengeSettings.wrongLimit) { window.showResult(); return; }
      if (window.S.correctCount >= window.S.challengeSettings.correctTarget && window.S.wrongCount < window.S.challengeSettings.wrongLimit) { window.showResult(); return; }
    }
    if (window.S.mode === 'challenge' && !window.S.challengeSettings) {
      if (window.S.wrongCount >= 100) { window.showResult(); return; }
    }
    if (window.S.mode === 'infinite') {
      window.S.currentIndex = window.infiniteNextIndex();
      if (window.S.currentIndex === -1) { window.showResult(); return; }
    }
    if (window.S.mode === 'timed' && window.S.currentIndex >= window.S.quizQueue.length) { window.showResult(); return; }
    if (window.S.mode === 'wrongbook' && window.S.currentIndex >= window.S.quizQueue.length) { window.showResult(); return; }
    if (window.S.currentIndex >= window.S.quizQueue.length) {
      window.S.quizQueue = window.S.quizQueue.concat(shuffle(window.ALL_QUESTIONS));
    }

    var q = window.S.quizQueue[window.S.currentIndex];
    if (!q) { window.showResult(); return; }

    if (window.S.mode === 'challenge') {
      var oldTimer = document.getElementById('quiz-timer');
      if (oldTimer) {
        oldTimer.textContent = '';
        oldTimer.classList.remove('hidden');
      }
      window.startPerQuestionTimer();
    }

    var info = '';
    if (window.S.mode === 'challenge') info = '闯关 | 对' + window.S.correctCount + ' 错' + window.S.wrongCount;
    else if (window.S.mode === 'infinite') {
      var mastered = getActiveQuestions().filter(function(x) {
        var entry = window.S.infiniteMap && window.S.infiniteMap[qKey(x)];
        return entry && entry.correctCount >= 3;
      }).length;
      info = '无限 | 已掌握 ' + mastered + '/' + Object.keys(window.S.infiniteMap || {}).length + ' | 已答题 ' + window.S.totalAnswered + '/∞';
    }
    else if (window.S.mode === 'timed') info = '限时 | ' + (window.S.currentIndex + 1) + '/' + window.S.quizQueue.length;
    else if (window.S.mode === 'wrongbook') info = '错题本 | ' + (window.S.currentIndex + 1) + '/' + window.S.quizQueue.length;
    document.getElementById('quiz-info').textContent = info;

    var typeLabel = ({ single_choice: '单选', multiple_choice: '多选', true_false: '判断', calculation: '计算', subjective: '主观', fill_blank: '填空' })[q.type] || '';
    var diff = getDifficulty(q);
    var metaParts = [];
    if (q.chapter) metaParts.push(q.chapter);
    if (typeLabel) metaParts.push(typeLabel);
    if (diff && window.DIFF_LABELS[diff]) metaParts.push(window.DIFF_LABELS[diff]);
    if (Object.keys(window.sourceData).length > 1) metaParts.push(q.source);
    var key = qKey(q);
    if (window.wrongBookTemp && window.wrongBookTemp[key]) metaParts.push('暂时错题');
    if (window.wrongBookLong && window.wrongBookLong[key]) metaParts.push('长期记忆');
    document.getElementById('question-meta').textContent = metaParts.join(' · ');

    if (window.S.mode === 'infinite') {
      var session = window.S.infiniteSession && window.S.infiniteSession[qKey(q)];
      var sessionDots = session ? (session.dots || 0) : 0;
      var sessionWrong = session ? (session.wrongStreak || 0) : 0;
      window.renderInfiniteDots(sessionDots, sessionWrong);
    } else {
      window.renderInfiniteDots(0, 0);
    }

    var questionTextEl = document.getElementById('question-text');
    if (questionTextEl) {
      // 清除 LaTeX 渲染缓存（防止旧题目的 raw 覆盖新题目）
      questionTextEl.removeAttribute('data-latex-raw');
      questionTextEl.classList.remove('latex-rendered', 'latex-skipped');
    }
    questionTextEl.innerHTML = window.formatQuestionQuotes(esc(q.question));
    // LaTeX 渲染
    if (window.renderLatex) {
      try { window.renderLatex(questionTextEl); } catch(e) {}
    }

    // 内嵌图表 / 表格
    var chartContainer = document.getElementById('question-chart');
    if (chartContainer) {
      var chartSpec = window.getChartSpec ? window.getChartSpec(q) : (q.chart || (q.table ? { type: 'table', headers: q.table.headers, rows: q.table.rows, caption: q.table.caption } : null));
      if (chartSpec) {
        chartContainer.classList.remove('hidden');
        try { window.renderQuestionChart(chartSpec, chartContainer); } catch(e) { console.error('chart render', e); }
      } else {
        chartContainer.classList.add('hidden');
        chartContainer.innerHTML = '';
      }
    }

    var cardEl = document.querySelector('.quiz-card');
    if (cardEl) {
      cardEl.classList.remove('purple-glow', 'long-memory-glow');
      if (window.getComboEffectsEnabled() !== false) {
        if (window.wrongBookLong && window.wrongBookLong[key]) {
          cardEl.classList.add('long-memory-glow');
        } else if (isTopWrongQuestion(key)) {
          cardEl.classList.add('purple-glow');
        }
      }
    }

    var area = document.getElementById('options-area');
    area.innerHTML = '';

    if (q.type === 'calculation') {
      window.renderCalculation(q, area);
      var fb0 = document.getElementById('answer-feedback');
      if (fb0) { fb0.className = 'answer-feedback'; fb0.textContent = ''; }
      window.renderNotePanel(q);
      if (window.latexizeAll) { try { window.latexizeAll(area); } catch(e) {} }
      return;
    }
    if (q.type === 'fill_blank') {
      window.renderFillBlank(q, area);
      var fb0 = document.getElementById('answer-feedback');
      if (fb0) { fb0.className = 'answer-feedback'; fb0.textContent = ''; }
      window.renderNotePanel(q);
      if (window.latexizeAll) { try { window.latexizeAll(area); } catch(e) {} }
      return;
    }
    if (q.type === 'subjective') {
      window.renderSubjective(q, area);
      var fb1 = document.getElementById('answer-feedback');
      if (fb1) { fb1.className = 'answer-feedback'; fb1.textContent = ''; }
      window.renderNotePanel(q);
      if (window.latexizeAll) { try { window.latexizeAll(area); } catch(e) {} }
      return;
    }

    if (q.type === 'true_false') {
      area.innerHTML = '<div class="tf-buttons">' +
        '<div class="tf-btn" onclick="answerTF(true)">正确</div>' +
        '<div class="tf-btn" onclick="answerTF(false)">错误</div></div>';
      var fb2 = document.getElementById('answer-feedback');
      if (fb2) { fb2.className = 'answer-feedback'; fb2.textContent = ''; }
      window.renderNotePanel(q);
      // LaTeX 渲染：TF 按钮（一般无 LaTeX，但兼容）
      if (window.latexizeAll) { try { window.latexizeAll(area); } catch(e) {} }
      return;
    } else {
      var isMulti = q.type === 'multiple_choice';
      var origOptions = q.options || [];
      var indices = origOptions.map(function(_, i) { return i; });
      for (var i = indices.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t2 = indices[i]; indices[i] = indices[j]; indices[j] = t2;
      }
      var shuffled = indices.map(function(idx) { return origOptions[idx]; });
      var labelMap = {};
      shuffled.forEach(function(opt, i) {
        var newLabel = String.fromCharCode(65 + i);
        labelMap[opt.label || ''] = newLabel;
      });
      var mappedAnswer = isMulti
        ? (q.answer || '').split('').map(function(l) { return labelMap[l] || ''; }).sort().join('')
        : (labelMap[q.answer] || q.answer);

      var html = '<div class="options">';
      shuffled.forEach(function(opt, i) {
        var newLabel = String.fromCharCode(65 + i);
        var text = window.formatOptionQuotes(esc(opt.text || ''));
        html += '<div class="option" data-label="' + newLabel + '" onclick="clickOption(this,' + isMulti + ')">' +
          newLabel + '. ' + text + '</div>';
      });
      html += '</div>';
      if (isMulti) {
        html += '<div class="btn-row" style="margin-top:12px"><button class="btn btn-primary" id="btn-confirm-multi" onclick="confirmMulti()">确认</button></div>';
      }
      area.innerHTML = html;
      var fb3 = document.getElementById('answer-feedback');
      fb3.className = 'answer-feedback';
      fb3.textContent = '';
      fb3.dataset.mappedAnswer = mappedAnswer;
      window.renderNotePanel(q);
      // LaTeX 渲染：选项 / TF 按钮 / 备注
      if (window.latexizeAll) { try { window.latexizeAll(area); } catch(e) {} }
      return;
    }
  }

  function clickOption(el, isMulti) {
    if (window.S.answered) return;
    if (!isMulti) {
      var q = window.S.quizQueue[window.S.currentIndex];
      var selected = el.dataset.label;
      var fb = document.getElementById('answer-feedback');
      var mappedAnswer = fb.dataset.mappedAnswer || q.answer;
      window.judge(selected === mappedAnswer, mappedAnswer, selected);
    } else {
      el.classList.toggle('selected');
    }
  }

  function confirmMulti() {
    if (window.S.answered) return;
    var q = window.S.quizQueue[window.S.currentIndex];
    var selected = Array.from(document.querySelectorAll('.option.selected')).map(function(e) { return e.dataset.label; }).sort().join('');
    var fb = document.getElementById('answer-feedback');
    var mappedAnswer = (fb.dataset.mappedAnswer || q.answer).split('').sort().join('');
    window.judge(selected === mappedAnswer, mappedAnswer, selected);
  }

  function answerTF(val) {
    if (window.S.answered) return;
    var q = window.S.quizQueue[window.S.currentIndex];
    var selected = val ? '正确' : '错误';
    window.judge(selected === q.answer, q.answer, selected);
  }

  window.shuffle = shuffle;
  window.qKey = qKey;
  window.getDifficulty = getDifficulty;
  window.qObj = qObj;
  window.isTopWrongQuestion = isTopWrongQuestion;
  window.isTopNWrongQuestion = isTopNWrongQuestion;
  window.getActiveQuestions = getActiveQuestions;
  window.setCustomDifficulty = setCustomDifficulty;
  window.toggleSettings = toggleSettings;
  window.toggleReadonlyNote = toggleReadonlyNote;
  window.toggleTheme = toggleTheme;
  window.renderCalculation = renderCalculation;
  window.renderSubjective = renderSubjective;
  window.renderQuestion = renderQuestion;
  window.clickOption = clickOption;
  window.confirmMulti = confirmMulti;
  window.answerTF = answerTF;
})();
