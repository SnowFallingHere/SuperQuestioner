// core/fillblank.js — 填空题题型（choice / type 两种模式）
// 题干内嵌 {$1}、{$2} 占位符，渲染为可点击的 _______
(function(){
  'use strict';

  var ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) { return ESC_MAP[c]; });
  }

  // ====== 编号规则：A-Z → ZA-ZZ → ZAA-ZZZ ======
  function blankLabel(n) {
    var result = '';
    while (n > 0) {
      var rem = (n - 1) % 26;
      result = String.fromCharCode(65 + rem) + result;
      n = Math.floor((n - 1) / 26);
    }
    return result;
  }

  // ====== 从题干中提取占位符 ======
  // 匹配 {$1}、{$2}、{$10} 等，返回 [{id:1}, {id:2}, ...]
  function extractBlanks(question) {
    var re = /\{\$(\d+)\}/g;
    var order = [];
    var m;
    while ((m = re.exec(question)) !== null) {
      var id = parseInt(m[1]);
      if (order.indexOf(id) < 0) order.push(id);
    }
    order.sort(function(a, b) { return a - b; });
    return order.map(function(id) { return { id: id, label: blankLabel(id) }; });
  }

  // ====== 渲染填空题 ======
  function renderFillBlank(q, area) {
    var mode = q.mode || 'choice';
    var options = q.options || [];
    var answers = q.answer || {};
    var blanks = q.blanks || [];

    // 从题干提取占位符
    var extracted = extractBlanks(q.question || '');

    // 如果没给 blanks，用提取的
    if (blanks.length === 0) {
      blanks = extracted.map(function(e) { return { id: e.id, label: e.label, text: '' }; });
    }

    // 建立 label -> id 映射
    var labelToId = {};
    blanks.forEach(function(b) {
      var lbl = b.label || blankLabel(b.id);
      labelToId[lbl] = b.id;
    });

    // 渲染题干（替换 {$X} 为可点击的 _______）
    var questionTextEl = document.getElementById('question-text');
    if (questionTextEl) {
      var raw = esc(q.question || '');
      // 先替换 {$N} 为占位符标记（避免被 formatQuestionQuotes 破坏）
      var withPlaceholders = raw.replace(/\{\$(\d+)\}/g, function(match, numStr) {
        var id = parseInt(numStr);
        var lbl = blankLabel(id);
        return '___FILLBLANK_' + id + '_' + lbl + '___';
      });
      // 再做引号高亮、换行、缩进
      var formatted = window.formatQuestionQuotes ? window.formatQuestionQuotes(withPlaceholders) : withPlaceholders;
      // 恢复占位符为可点击 span
      formatted = formatted.replace(/___FILLBLANK_(\d+)_([A-Z]+)___/g, function(match, idStr, lbl) {
        var id = parseInt(idStr);
        return '<span class="fillblank-inline" data-blank-id="' + id + '" data-label="' + lbl + '" ' +
          'onclick="window.fillBlankInlineClick(this)">' +
          '<span class="fillblank-inline-value" id="fillblank-val-' + id + '">_______</span></span>';
      });
      questionTextEl.innerHTML = formatted;
      // LaTeX 渲染
      if (window.renderLatex) {
        try { window.renderLatex(questionTextEl); } catch(e) {}
      }
    }

    // options-area 只放底部浮窗（choice 模式）或 type 输入区
    var html = '';

    if (mode === 'choice') {
      var listCollapsed = isFillBlankListCollapsed();
      // 底部浮窗
      html += '<div class="fillblank-floater hidden" id="fillblank-floater">';
      html += '<div class="fillblank-floater-header">';
      html += '<span id="fillblank-floater-title">选择选项</span>';
      html += '<button class="fillblank-floater-toggle" onclick="toggleFillBlankFloaterList()" title="' +
        (listCollapsed ? '展开选项列表' : '收起选项列表') + '" aria-expanded="' + (!listCollapsed) + '">☰</button>';
      html += '<button class="fillblank-floater-close" onclick="closeFillBlankFloater()">✕</button>';
      html += '</div>';
      html += '<div class="fillblank-floater-body" id="fillblank-floater-body">';
      // 字母按钮行（compact）
      html += '<div class="fillblank-floater-letters" id="fillblank-floater-letters">';
      options.forEach(function(opt, i) {
        var lbl = opt.label || blankLabel(i + 1);
        html += '<button class="fillblank-letter-btn" data-label="' + lbl + '" data-idx="' + i + '" ' +
          'onmouseenter="window.fillBlankHover(this)" onmouseleave="window.fillBlankUnhover(this)" ' +
          'onclick="window.fillBlankSelect(this)">' + lbl + '</button>';
      });
      html += '</div>';
      // 完整选项列表（默认展开，☰ 可收起并记住状态）
      html += '<div class="fillblank-floater-list' + (listCollapsed ? ' hidden' : '') + '" id="fillblank-floater-list">';
      options.forEach(function(opt, i) {
        var lbl = opt.label || blankLabel(i + 1);
        var text = opt.text || '';
        html += '<div class="fillblank-list-item" data-label="' + lbl + '" data-idx="' + i + '" ' +
          'onclick="window.fillBlankSelect(this)">';
        html += '<span class="fillblank-list-label">' + lbl + '</span>';
        html += '<span class="fillblank-list-text">' + esc(text) + '</span>';
        html += '</div>';
      });
      html += '</div>';
      html += '</div></div>';
    } else {
      // type 模式：每个空位一个输入框
      html += '<div class="fillblank-type-area">';
      blanks.forEach(function(b) {
        var id = b.id;
        var lbl = b.label || blankLabel(id);
        html += '<div class="fillblank-type-row" data-blank-id="' + id + '">';
        html += '<span class="fillblank-type-label">' + lbl + '</span>';
        html += '<textarea class="fillblank-type-input" id="fillblank-input-' + id + '" ' +
          'data-blank-id="' + id + '" rows="2" placeholder="输入答案（支持 LaTeX）"></textarea>';
        html += '</div>';
      });
      html += '</div>';
    }

    // 提交按钮
    html += '<div class="btn-row" style="margin-top:12px">';
    html += '<button class="btn btn-primary" id="btn-submit-fillblank" onclick="submitFillBlank()">提交</button>';
    html += '</div>';

    area.innerHTML = html;

    // type 模式：初始化 LaTeX 输入器
    if (mode === 'type') {
      blanks.forEach(function(b) {
        var input = document.getElementById('fillblank-input-' + b.id);
        if (input && window.initLatexInput) {
          try { window.initLatexInput(input, null, { toolbar: true, preview: true }); } catch(e) {}
        }
      });
    }

    // 清除反馈
    var fb = document.getElementById('answer-feedback');
    if (fb) { fb.className = 'answer-feedback'; fb.textContent = ''; }

    // LaTeX 渲染 options-area
    if (window.latexizeAll) { try { window.latexizeAll(area); } catch(e) {} }
  }

  // ====== 题干内空位点击 ======
  var _fillBlankActiveSlot = null;

  function fillBlankInlineClick(el) {
    if (window.S.answered) return;
    var q = window.S.quizQueue[window.S.currentIndex];
    var mode = q.mode || 'choice';

    // 清除旧的激活标记
    clearActiveHighlight();

    _fillBlankActiveSlot = el;
    el.classList.add('fillblank-active');

    if (mode === 'choice') {
      // 打开底部浮窗（不自动关闭）
      var floater = document.getElementById('fillblank-floater');
      if (floater) {
        floater.classList.remove('hidden');
        var title = document.getElementById('fillblank-floater-title');
        if (title) title.textContent = '填空 ' + el.dataset.label;
        // 更新已选标记
        updateFillBlankUsedMarkers();
      }
    } else {
      // type 模式：聚焦对应输入框
      var input = document.getElementById('fillblank-input-' + el.dataset.blankId);
      if (input) input.focus();
    }
  }

  // 清除所有空位的激活高亮
  function clearActiveHighlight() {
    document.querySelectorAll('.fillblank-inline.fillblank-active').forEach(function(el) {
      el.classList.remove('fillblank-active');
    });
  }

  // 获取下一个未填的空位
  function getNextUnfilledBlank() {
    var q = window.S.quizQueue[window.S.currentIndex];
    var blanks = q.blanks || [];
    var extracted = extractBlanks(q.question || '');
    if (blanks.length === 0) {
      blanks = extracted.map(function(e) { return { id: e.id, label: e.label }; });
    }
    for (var i = 0; i < blanks.length; i++) {
      var b = blanks[i];
      var valEl = document.getElementById('fillblank-val-' + b.id);
      if (valEl && !valEl.dataset.selected) {
        return b;
      }
    }
    return null;
  }

  // 激活指定空位（绿色高亮 + 打开浮窗）
  function activateBlank(blank) {
    clearActiveHighlight();
    var inline = document.querySelector('.fillblank-inline[data-blank-id="' + blank.id + '"]');
    if (inline) {
      inline.classList.add('fillblank-active');
      _fillBlankActiveSlot = inline;
      var floater = document.getElementById('fillblank-floater');
      if (floater) {
        floater.classList.remove('hidden');
        var title = document.getElementById('fillblank-floater-title');
        if (title) title.textContent = '填空 ' + blank.label;
        updateFillBlankUsedMarkers();
      }
    }
  }

  // ====== 浮窗交互 ======
  function fillBlankHover(el) {
    var q = window.S.quizQueue[window.S.currentIndex];
    var options = q.options || [];
    var idx = parseInt(el.dataset.idx);
    var opt = options[idx];
    if (opt && opt.text) el.title = opt.text;
  }

  function fillBlankUnhover(el) {
    el.title = '';
  }

  function fillBlankSelect(el) {
    if (!_fillBlankActiveSlot || window.S.answered) return;
    var label = el.dataset.label;
    var blankId = _fillBlankActiveSlot.dataset.blankId;
    var valEl = document.getElementById('fillblank-val-' + blankId);
    if (valEl) {
      valEl.textContent = label;
      valEl.dataset.selected = label;
    }
    // 不关闭浮窗，自动切换到下一个未填的空位
    var nextBlank = getNextUnfilledBlank();
    if (nextBlank) {
      activateBlank(nextBlank);
    } else {
      // 全部填完，清除高亮
      clearActiveHighlight();
      _fillBlankActiveSlot = null;
    }
    updateFillBlankUsedMarkers();
  }

  // ====== 更新选项已选标记 ======
  function updateFillBlankUsedMarkers() {
    // 收集所有已选的值
    var usedLabels = {};
    var inlines = document.querySelectorAll('.fillblank-inline');
    inlines.forEach(function(inline) {
      var valEl = inline.querySelector('.fillblank-inline-value');
      if (valEl && valEl.dataset.selected) {
        usedLabels[valEl.dataset.selected] = true;
      }
    });
    // 标记字母按钮和列表项
    document.querySelectorAll('.fillblank-letter-btn, .fillblank-list-item').forEach(function(btn) {
      var lbl = btn.dataset.label;
      if (usedLabels[lbl]) {
        btn.classList.add('fillblank-used');
      } else {
        btn.classList.remove('fillblank-used');
      }
    });
  }

  function isFillBlankListCollapsed() {
    try { return localStorage.getItem('fillBlankListCollapsed') === '1'; } catch (e) { return false; }
  }

  function setFillBlankListCollapsed(collapsed) {
    try { localStorage.setItem('fillBlankListCollapsed', collapsed ? '1' : '0'); } catch (e) {}
    var list = document.getElementById('fillblank-floater-list');
    if (list) list.classList.toggle('hidden', collapsed);
    var btn = document.querySelector('.fillblank-floater-toggle');
    if (btn) {
      btn.title = collapsed ? '展开选项列表' : '收起选项列表';
      btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    }
  }

  function toggleFillBlankFloaterList() {
    var list = document.getElementById('fillblank-floater-list');
    if (!list) return;
    setFillBlankListCollapsed(!list.classList.contains('hidden'));
  }

  function closeFillBlankFloater() {
    var floater = document.getElementById('fillblank-floater');
    if (floater) floater.classList.add('hidden');
    _fillBlankActiveSlot = null;
  }

  // ====== 提交填空题 ======
  function submitFillBlank() {
    if (window.S.answered) return;
    var q = window.S.quizQueue[window.S.currentIndex];
    var mode = q.mode || 'choice';
    var blanks = q.blanks || [];
    var answers = q.answer || {};
    var userValues = {};
    var allFilled = true;

    // 从题干提取占位符
    var extracted = extractBlanks(q.question || '');
    if (blanks.length === 0) {
      blanks = extracted.map(function(e) { return { id: e.id, label: e.label }; });
    }

    if (mode === 'choice') {
      blanks.forEach(function(b) {
        var id = b.id;
        var valEl = document.getElementById('fillblank-val-' + id);
        var val = valEl ? (valEl.dataset.selected || '') : '';
        if (!val) allFilled = false;
        userValues[id] = val;
      });
    } else {
      blanks.forEach(function(b) {
        var id = b.id;
        var input = document.getElementById('fillblank-input-' + id);
        var val = input ? input.value.trim() : '';
        if (!val) allFilled = false;
        userValues[id] = val;
      });
    }

    if (!allFilled) return;

    // 评分
    var correctCount = 0;
    var totalCount = blanks.length;
    var detail = [];

    blanks.forEach(function(b) {
      var id = b.id;
      var userVal = userValues[id];
      var correctVal = String(answers[id] || '');
      var isRight;
      if (mode === 'choice') {
        isRight = userVal === correctVal;
      } else {
        isRight = userVal.replace(/\s+/g, '') === correctVal.replace(/\s+/g, '');
      }
      if (isRight) correctCount++;
      detail.push({ id: id, user: userVal, correct: correctVal, right: isRight, label: b.label || blankLabel(id) });
    });

    var allCorrect = correctCount === totalCount;
    judgeFillBlank(allCorrect, correctCount, totalCount, detail);
  }

  // ====== 判定后处理 ======
  function judgeFillBlank(allCorrect, correctCount, totalCount, detail) {
    window.S.answered = true;
    if (typeof window.recordDailyExercise === 'function') {
      try { window.recordDailyExercise(); } catch(e) {}
    }
    var q = window.S.quizQueue[window.S.currentIndex];

    // 标记题干内空位对错
    detail.forEach(function(d) {
      var inline = document.querySelector('.fillblank-inline[data-blank-id="' + d.id + '"]');
      if (inline) {
        inline.classList.add(d.right ? 'fillblank-correct' : 'fillblank-wrong');
        var valEl = document.getElementById('fillblank-val-' + d.id);
        if (valEl && !d.right) {
          valEl.innerHTML = '<span style="text-decoration:line-through;color: var(--danger)">' + (window.escHtml ? window.escHtml(d.user) : d.user) + '</span> → <span style="color: var(--success)">' + (window.escHtml ? window.escHtml(d.correct) : d.correct) + '</span>';
        }
      }
    });

    // 禁用交互
    document.querySelectorAll('.fillblank-inline').forEach(function(s) { s.style.pointerEvents = 'none'; });
    var floater = document.getElementById('fillblank-floater');
    if (floater) floater.classList.add('hidden');

    // 反馈
    var fb = document.getElementById('answer-feedback');
    if (allCorrect) {
      fb.className = 'answer-feedback show correct-fb';
      fb.textContent = '全部正确！得分 ' + correctCount + '/' + totalCount;
    } else {
      fb.className = 'answer-feedback show wrong-fb';
      fb.textContent = '答对 ' + correctCount + '/' + totalCount + '，正确答案见空位标注';
      if (window.getComboSoundEnabled()) window.playWrong();
      var card = document.querySelector('.quiz-card');
      if (card) {
        card.classList.remove('flash-red');
        void card.offsetWidth;
        card.classList.add('flash-red');
        setTimeout(function() { card.classList.remove('flash-red'); }, 800);
      }
    }

    // 记录统计
    window.S.totalAnswered++;
    try { localStorage.setItem('_syncStats', JSON.stringify({ c: window.S.correctCount, w: window.S.wrongCount, t: window.S.totalAnswered })); } catch(e) {}
    var key = window.qKey(q);

    var chapter = q.chapter || '未分类';
    if (!window.S.quizAnalysis.byChapter[chapter]) window.S.quizAnalysis.byChapter[chapter] = { wrong: 0, correct: 0, total: 0 };
    window.S.quizAnalysis.byChapter[chapter].total++;
    if (allCorrect) window.S.quizAnalysis.byChapter[chapter].correct++;
    else window.S.quizAnalysis.byChapter[chapter].wrong++;

    var qa = window.S.quizAnalysis.byQuestion[key];
    if (!qa) {
      qa = { question: q.question, chapter: chapter, countWrong: 0, countCorrect: 0, hesitation: [], maxHesitation: 0 };
      window.S.quizAnalysis.byQuestion[key] = qa;
    }
    var hesitation = window.S.questionStartTime ? (Date.now() - window.S.questionStartTime) / 1000 : 0;
    if (hesitation > 0) {
      qa.hesitation.push(hesitation);
      if (qa.hesitation.length > 20) qa.hesitation.splice(0, qa.hesitation.length - 20);
      if (hesitation > qa.maxHesitation) qa.maxHesitation = hesitation;
    }
    if (allCorrect) qa.countCorrect++;
    else qa.countWrong++;
    qa.question = q.question;
    qa.chapter = chapter;
    window.saveAnalysis();

    if (typeof window.logQuizAnswer === 'function') window.logQuizAnswer(q, allCorrect);

    if (allCorrect) {
      window.S.correctCount++;
      window.S.streak++;
      if (window.S.correctCount > 0 && window.S.correctCount % 10 === 0) {
        if (window.getComboSoundEnabled()) setTimeout(window.playAwesome, 200);
      }
      if (typeof window.onStreakChange === 'function') {
        try { window.onStreakChange(window.S.streak); } catch(e) {}
      }
      if (window.S.mode === 'infinite') {
        if (!window.S.infiniteMap[key]) window.S.infiniteMap[key] = { correctCount: 0 };
        window.S.infiniteMap[key].correctCount++;
        var cur = window.S.infiniteSession[key] || { dots: 0, wrongStreak: 0 };
        cur.wrongStreak = 0;
        cur.dots = (cur.dots || 0) + 1;
        if (cur.dots >= 3) {
          window.renderInfiniteDots(3, 0);
          delete window.S.infiniteSession[key];
          var dotsEl = document.getElementById('infinite-dots');
          if (dotsEl) dotsEl.classList.add('mastered');
          if (window.S.autoNextTimeout) clearTimeout(window.S.autoNextTimeout);
          setTimeout(function() {
            var de = document.getElementById('infinite-dots');
            if (de) { de.classList.remove('mastered'); de.innerHTML = ''; }
            window.renderQuestion();
          }, 800);
          window.S.autoNextTimeout = -1;
        } else {
          window.S.infiniteSession[key] = cur;
          window.renderInfiniteDots(cur.dots, 0);
          if (typeof window.infiniteRequeue === 'function') window.infiniteRequeue(q, false);
        }
      }
      if (typeof window.handleStreak === 'function') {
        try { window.handleStreak(); } catch(e) {}
      }
      if (window.S.mode === 'wrongbook') {
        var curWbOk = window.S.wrongBooks && window.S.wrongBooks[window.S.currentWrongBookId];
        if (curWbOk && curWbOk.temp[key]) {
          delete curWbOk.temp[key];
          window.saveWrongBooks();
        }
      }
    } else {
      if (typeof window.recordHonor === 'function') {
        try { window.recordHonor(window.S.streak); } catch(e) {}
      }
      window.S.wrongCount++;
      if (typeof window.onStreakChange === 'function') {
        try { window.onStreakChange(0); } catch(e) {}
      }
      window.S.streak = 0;
      if (window.S.mode === 'infinite') {
        if (!window.S.infiniteMap[key]) window.S.infiniteMap[key] = { correctCount: 0 };
        window.S.infiniteMap[key].correctCount = 0;
        var cur2 = window.S.infiniteSession[key] || { dots: 0, wrongStreak: 0 };
        cur2.dots = 0;
        cur2.wrongStreak = (cur2.wrongStreak || 0) + 1;
        if (cur2.wrongStreak >= 3) {
          cur2.wrongStreak = 3;
          var defaultId = (typeof window.getDefaultWrongBookId === 'function') ? window.getDefaultWrongBookId() : 'default';
          var wbId = window.S.currentWrongBookId || defaultId;
          if (!window.S.wrongBooks[wbId]) window.S.wrongBooks[wbId] = { name: '默认错题本', temp: {}, long: {}, notes: {} };
          if (!window.S.wrongBooks[wbId].long[key]) {
            window.S.wrongBooks[wbId].long[key] = window.qObj(q);
            window.saveWrongBooks();
          }
        }
        window.S.infiniteSession[key] = cur2;
        if (typeof window.infiniteRequeue === 'function') window.infiniteRequeue(q, true);
        window.renderInfiniteDots(0, cur2.wrongStreak);
      }
      var selectedAnswer = detail.map(function(d) { return d.label + '=' + d.user; }).join(', ');
      window.S.wrongList.push({ question: q, selectedAnswer: selectedAnswer });
      if (window.S.mode === 'wrongbook') {
        var curWb = window.S.wrongBooks && window.S.wrongBooks[window.S.currentWrongBookId];
        if (curWb && !curWb.temp[key] && !curWb.long[key]) {
          curWb.temp[key] = window.qObj(q);
          window.saveWrongBooks();
        }
      } else if (!window.wrongBookLong[key] && !window.wrongBookTemp[key]) {
        window.wrongBookTemp[key] = window.qObj(q);
      }
    }

    // 下一题按钮
    var btnRow = document.querySelector('.btn-row');
    if (btnRow) {
      var nextBtn = document.createElement('button');
      nextBtn.className = 'btn btn-secondary';
      nextBtn.textContent = '下一题';
      nextBtn.onclick = function() { window.nextQuestion(); };
      btnRow.appendChild(nextBtn);
    }
    var submitBtn = document.getElementById('btn-submit-fillblank');
    if (submitBtn) submitBtn.style.display = 'none';

    // 自动跳转下一题（1.5 秒后）
    if (window.S.autoNextTimeout) clearTimeout(window.S.autoNextTimeout);
    if (window.S.autoNextTimeout === -1) {
      window.S.autoNextTimeout = null;
    } else {
      window.S.autoNextTimeout = setTimeout(function() {
        if (window.S.mode === 'timed') window.S.timerPaused = false;
        window.nextQuestion();
      }, 1500);
    }

    if (typeof window.renderNotePanel === 'function') window.renderNotePanel(q);
  }

  // ====== 格式化答案（用于结算页/错题本）=====
  function formatFillBlankAnswer(q) {
    var answers = q.answer || {};
    var blanks = q.blanks || [];
    if (blanks.length === 0) {
      var extracted = extractBlanks(q.question || '');
      blanks = extracted.map(function(e) { return { id: e.id, label: e.label }; });
    }
    var parts = [];
    blanks.forEach(function(b) {
      var id = b.id;
      var label = b.label || blankLabel(id);
      var val = answers[id] !== undefined ? String(answers[id]) : '?';
      parts.push(label + '=' + val);
    });
    return parts.join(', ');
  }

  // ====== 导出 =====
  window.blankLabel = blankLabel;
  window.renderFillBlank = renderFillBlank;
  window.fillBlankInlineClick = fillBlankInlineClick;
  window.fillBlankHover = fillBlankHover;
  window.fillBlankUnhover = fillBlankUnhover;
  window.fillBlankSelect = fillBlankSelect;
  window.toggleFillBlankFloaterList = toggleFillBlankFloaterList;
  window.closeFillBlankFloater = closeFillBlankFloater;
  window.submitFillBlank = submitFillBlank;
  window.judgeFillBlank = judgeFillBlank;
  window.formatFillBlankAnswer = formatFillBlankAnswer;
})();
