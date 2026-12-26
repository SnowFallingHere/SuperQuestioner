// core/debug.js — 调试工具（齿轮入口、面板、浮动小球、放射菜单）
(function(){
  'use strict';

  var DEBUG_RADIAL_ITEMS = [
    { key: 'correct', icon: '✓', label: '赋予对' },
    { key: 'wrong',   icon: '✗', label: '赋予错' },
    { key: 'summon',  icon: '🎯', label: '调出错题' },
    { key: 'effect',  icon: '✨', label: '调特效' },
    { key: 'sound',   icon: '🔔', label: '调音效' },
    { key: 'pause',   icon: '⏸', label: '暂停计时' },
    { key: 'answer',  icon: '👁', label: '答案' }
  ];

  var DEBUG_SUB_ITEMS = {
    correct: [1, 5, 10, 20, 50],
    wrong:   [1, 5, 10, 20, 50],
    summon:  [],
    effect:  [
      { v: 3,  label: 'good',        fn: function() { window.debugPlayEffect('good'); } },
      { v: 10, label: 'perfect',     fn: function() { window.debugPlayEffect('perfect'); } },
      { v: 20, label: 'awesome',     fn: function() { window.debugPlayEffect('awesome'); } },
      { v: 30, label: 'unbelievable',fn: function() { window.debugPlayEffect('unbelievable'); } },
      { v: 40, label: 'fabulous',    fn: function() { window.debugPlayEffect('fabulous'); } },
      { v: 50, label: 'marvelous',   fn: function() { window.debugPlayEffect('marvelous'); } },
      { v: 80, label: 'legendary',   fn: function() { window.debugPlayEffect('legendary'); } },
      { v: 110,label: 'unstoppable', fn: function() { window.debugPlayEffect('unstoppable'); } },
      { v: 140,label: 'godlike',     fn: function() { window.debugPlayEffect('godlike'); } },
      { v: 170,label: 'transcendent',fn: function() { window.debugPlayEffect('transcendent'); } },
      { v: 200,label: 'omnipotent',  fn: function() { window.debugPlayEffect('omnipotent'); } }
    ],
    sound:   [
      { label: 'good',        fn: function() { window.playGood(); } },
      { label: 'wrong',       fn: function() { window.playWrong(); } },
      { label: 'perfect',     fn: function() { window.playPerfect(); } },
      { label: 'awesome',     fn: function() { window.playAwesome(); } },
      { label: 'unbelievable',fn: function() { window.playUnbelievable(); } },
      { label: 'fabulous',    fn: function() { window.playFabulous(); } },
      { label: 'marvelous',   fn: function() { window.playMarvelous(); } },
      { label: 'legendary',   fn: function() { window.playLegendary(); } },
      { label: 'unstoppable', fn: function() { window.playUnstoppable(); } },
      { label: 'godlike',     fn: function() { window.playGodlike(); } },
      { label: 'transcendent',fn: function() { window.playTranscendent(); } },
      { label: 'omnipotent',  fn: function() { window.playOmnipotent(); } }
    ],
    pause:   null,
    answer:  null
  };

  function onComboGearClick() {
    // 齿轮始终打开连击设置；调试工具走调试球入口，不再抢占设置入口
    if (typeof window.showComboSettings === 'function') window.showComboSettings();
  }

  function initDebugTrigger() {
    var themeToggle = document.getElementById('theme-toggle');
    if (themeToggle) {
      themeToggle.addEventListener('click', function() {
        var now = Date.now();
        if (!window.S) window.S = {};
        if (!window.S.debugThemeClickTimes) window.S.debugThemeClickTimes = [];
        window.S.debugThemeClickTimes = window.S.debugThemeClickTimes.filter(function(t) { return now - t < 10000; });
        window.S.debugThemeClickTimes.push(now);
        if (window.S.debugThemeClickTimes.length >= 10 && !window.S.debugEntryRevealed) {
          revealDebugEntry();
        }
      });
    }
    initDebugPanelDrag();
    initDebugBall();
    restoreDebugBallPos();
  }

  function revealDebugEntry() {
    window.S.debugEntryRevealed = true;
    var gear = document.getElementById('combo-gear-btn');
    if (gear) {
      gear.title = '连击设置（调试工具已解锁）';
      gear.style.color = '#6c5ce7';
      gear.style.textShadow = '0 0 6px rgba(108,92,231,0.5)';
      gear.style.transition = 'transform .3s';
      gear.style.transform = 'scale(1.6) rotate(90deg)';
      setTimeout(function() { gear.style.transform = ''; }, 600);
    }
    if (!window.S.debugEnabled) {
      window.S.debugEnabled = true;
      var panelSwitch = document.getElementById('debug-enabled-toggle');
      if (panelSwitch) {
        panelSwitch.checked = true;
        toggleDebugEnabled(true);
      }
    }
    var ball = document.getElementById('debug-ball');
    if (ball) {
      ball.classList.remove('hidden');
      syncDebugBall();
      var inner = document.getElementById('debug-ball-inner');
      if (inner) {
        inner.style.transition = 'transform .3s';
        inner.style.transform = 'scale(1.4)';
        setTimeout(function() { inner.style.transform = ''; }, 600);
      }
    }
  }

  function openDebugPanel() {
    var panel = document.getElementById('debug-panel');
    if (!panel) return;
    if (typeof closeDebugBallRadial === 'function') closeDebugBallRadial();
    panel.classList.remove('hidden');
    var effToggle = document.getElementById('debug-inline-effects');
    var sndToggle = document.getElementById('debug-inline-sound');
    if (effToggle) effToggle.checked = window.getComboEffectsEnabled();
    if (sndToggle) sndToggle.checked = window.getComboSoundEnabled();
    if (!window.S.debugEnabled) {
      var toggle = document.getElementById('debug-enable-toggle');
      if (toggle) toggle.checked = false;
      var body = document.getElementById('debug-panel-body');
      if (body) { body.style.opacity = '0.5'; body.style.pointerEvents = 'none'; }
    }
    refreshDebugWrongSelect();
  }

  function closeDebugPanel() {
    var panel = document.getElementById('debug-panel');
    if (panel) panel.classList.add('hidden');
  }

  function toggleDebugEnabled(checked) {
    window.S.debugEnabled = checked;
    var body = document.getElementById('debug-panel-body');
    if (body) {
      body.style.opacity = checked ? '1' : '0.5';
      body.style.pointerEvents = checked ? 'auto' : 'none';
    }
    syncDebugBall();
    if (!checked) {
      window.S.debugEffectsOverride = null;
      window.S.debugSoundOverride = null;
      var effToggle2 = document.getElementById('debug-inline-effects');
      var sndToggle2 = document.getElementById('debug-inline-sound');
      if (effToggle2) effToggle2.checked = window.getComboEffectsEnabled();
      if (sndToggle2) sndToggle2.checked = window.getComboSoundEnabled();
      if (window.S.debugTimerPausedByUser) {
        window.S.debugTimerPausedByUser = false;
        var pauseChk = document.getElementById('debug-pause-timer');
        if (pauseChk) pauseChk.checked = false;
        resumeTimersForDebug();
      }
      var ansBox = document.getElementById('debug-answer-box');
      if (ansBox) { ansBox.classList.add('hidden'); ansBox.textContent = ''; }
    }
  }

  function debugToggleInlineEffects(checked) {
    window.S.debugEffectsOverride = checked;
  }
  function debugToggleInlineSound(checked) {
    window.S.debugSoundOverride = checked;
  }

  function debugAddCorrect() {
    if (!window.S.debugEnabled) return;
    var n = parseInt(document.getElementById('debug-add-correct').value, 10) || 0;
    window.S.correctCount = Math.max(0, (window.S.correctCount || 0) + n);
    window.S.streak = Math.max(0, (window.S.streak || 0) + n);
    refreshDebugInfo();
    if (n > 0) window.handleStreak();
  }

  function debugAddWrong() {
    if (!window.S.debugEnabled) return;
    var n = parseInt(document.getElementById('debug-add-wrong').value, 10) || 0;
    window.S.wrongCount = Math.max(0, (window.S.wrongCount || 0) + n);
    window.S.streak = 0;
    refreshDebugInfo();
  }

  function debugAwardHonor() {
    if (!window.S.debugEnabled) return;
    var sel = document.getElementById('debug-honor-select');
    if (!sel) return;
    var val = sel.value;
    if (val === 'mode_infinite') {
      if (typeof window.recordModeComplete === 'function') {
        window.recordModeComplete('完成无限模式');
      }
    } else if (val === 'mode_timed') {
      if (typeof window.recordModeComplete === 'function') {
        window.recordModeComplete('完成限时模式');
      }
    } else {
      var n = parseInt(val, 10);
      if (n > 0 && typeof window.recordHonor === 'function') {
        window.recordHonor(n);
      }
    }
    if (typeof window.refreshHonorPanel === 'function') {
      window.refreshHonorPanel();
    }
  }

  function refreshDebugInfo() {
    if (!window.S.mode || !window.S.quizQueue) return;
    var q = window.S.quizQueue[window.S.currentIndex];
    if (!q) return;
    var info = '';
    if (window.S.mode === 'challenge') info = '闯关 | 对' + window.S.correctCount + ' 错' + window.S.wrongCount;
    else if (window.S.mode === 'infinite') {
      var mastered = (window.getActiveQuestions ? window.getActiveQuestions() : []).filter(function(x) {
        var entry = window.S.infiniteMap && window.S.infiniteMap[window.qKey(x)];
        return entry && entry.correctCount >= 3;
      }).length;
      info = '无限 | 已掌握 ' + mastered + '/' + Object.keys(window.S.infiniteMap || {}).length + ' | 已答题 ' + window.S.totalAnswered + '/∞';
    }
    else if (window.S.mode === 'timed') info = '限时 | ' + (window.S.currentIndex + 1) + '/' + window.S.quizQueue.length;
    else if (window.S.mode === 'wrongbook') info = '错题本 | ' + (window.S.currentIndex + 1) + '/' + window.S.quizQueue.length;
    var infoEl = document.getElementById('quiz-info');
    if (infoEl) infoEl.textContent = info;
  }

  function refreshDebugWrongSelect() {
    var sel = document.getElementById('debug-wrong-select');
    if (!sel) return;
    sel.innerHTML = '';
    var byQuestion = window.S.quizAnalysis && window.S.quizAnalysis.byQuestion;
    if (!byQuestion) {
      sel.innerHTML = '<option value="">（暂无错题记录）</option>';
      return;
    }
    var entries = Object.entries(byQuestion)
      .filter(function(it) { return it[1] && it[1].countWrong > 0; })
      .sort(function(a, b) { return b[1].countWrong - a[1].countWrong; });
    if (entries.length === 0) {
      sel.innerHTML = '<option value="">（暂无错题记录）</option>';
      return;
    }
    entries.forEach(function(e) {
      var key = e[0], v = e[1];
      var opt = document.createElement('option');
      opt.value = key;
      var preview = (v.question || '').replace(/\s+/g, ' ').slice(0, 30);
      opt.textContent = '[' + v.countWrong + '错] ' + preview;
      sel.appendChild(opt);
    });
  }

  function debugSummonWrong() {
    if (!window.S.debugEnabled) return;
    var sel = document.getElementById('debug-wrong-select');
    if (!sel || !sel.value) return;
    var key = sel.value;
    var targetQ = ALL_QUESTIONS.find(function(q) { return window.qKey(q) === key; });
    if (!targetQ) return;
    window.S.quizQueue.splice(window.S.currentIndex, 0, targetQ);
    window.renderQuestion();
  }

  function debugTogglePauseTimer(checked) {
    if (!window.S.debugEnabled) return;
    window.S.debugTimerPausedByUser = checked;
    if (checked) {
      window.S.timerPaused = true;
      if (window.S.perQuestionTimerInterval) {
        clearInterval(window.S.perQuestionTimerInterval);
        window.S.perQuestionTimerInterval = null;
      }
    } else {
      resumeTimersForDebug();
    }
    syncDebugBall();
  }

  function resumeTimersForDebug() {
    window.S.timerPaused = false;
    if (window.S.mode === 'challenge' && window.S.challengeSettings && window.S.challengeSettings.useTimer && window.S.perQuestionTimeLeft > 0) {
      var el = document.getElementById('quiz-timer');
      if (el) el.classList.remove('hidden');
      window.S.perQuestionTimerActive = true;
      window.S.perQuestionTimerInterval = setInterval(function() {
        if (window.S.timerPaused) return;
        window.S.perQuestionTimeLeft--;
        window.updatePerQuestionTimerDisplay();
        if (window.S.perQuestionTimeLeft <= 0) {
          window.clearPerQuestionTimer();
          if (typeof window.registerPerQuestionTimeout === 'function') window.registerPerQuestionTimeout();
        }
      }, 1000);
    }
  }

  function debugHighlightAnswer() {
    if (!window.S.debugEnabled) return;
    // 数据实战模式：手机版也直接弹出参考答案（含 ECharts 题的 index.html 参考解）
    if (window.DT && window.DT.mode && window.DT.mode !== 'lab') {
      closeDebugBallRadial();
      debugShowAnswer();
      return;
    }
    var q = window.S.quizQueue && window.S.quizQueue[window.S.currentIndex];
    if (!q) return;
    if (q.type === 'calculation' || q.type === 'subjective') {
      closeDebugBallRadial();
      debugShowAnswer();
      return;
    }
    var answer;
    if (q.type === 'true_false') {
      answer = q.answer;
    } else {
      var fb = document.getElementById('answer-feedback');
      answer = fb && fb.dataset.mappedAnswer ? fb.dataset.mappedAnswer : q.answer;
    }
    var labels = String(answer).split('');
    var optEls = document.querySelectorAll('.option, .tf-btn');
    labels.forEach(function(l) {
      var el = Array.from(optEls).find(function(e) { return e.dataset.label === l; });
      if (el) el.classList.add('correct');
    });
  }

  function debugShowAnswer() {
    if (!window.S.debugEnabled) return;
    var ansBox = document.getElementById('debug-answer-box');
    if (!ansBox) return;
    // 数据实战模式：直接显示 Python 参考解（含 ECharts 题的 index.html 参考解）
    if (window.DT && window.DT.mode && window.DT.mode !== 'lab') {
      closeDebugBallRadial();
      var py = window.DT.solution || '（参考解尚未生成）';
      var text = '【Python 参考解】\n' + py;
      if (window.DT.htmlSolution) {
        text += '\n\n<!-- ===== index.html ===== -->\n' + window.DT.htmlSolution;
      }
      // 手机版：调试面板被 CSS 隐藏，改用独立浮层
      if (window.innerWidth < 480) {
        var modal = document.getElementById('debug-answer-modal');
        var modalBody = document.getElementById('debug-answer-modal-body');
        var modalMask = document.getElementById('debug-answer-modal-mask');
        if (modal && modalBody) {
          modalBody.textContent = text;
          modal.classList.add('show');
          if (modalMask) modalMask.classList.add('show');
          return;
        }
      }
      ansBox.textContent = text;
      ansBox.classList.remove('latex-rendered');
      ansBox.classList.remove('latex-skipped');
      ansBox.removeAttribute('data-latex-raw');
      ansBox.classList.add('latex-host');
      ansBox.classList.remove('hidden');
      return;
    }
    var q = window.S.quizQueue && window.S.quizQueue[window.S.currentIndex];
    if (!q) return;
    var text = '';
    if (q.type === 'calculation') {
      var ans = q.answer || {};
      text = '【计算题答案】\n';
      Object.keys(ans).forEach(function(k) {
        if (k === 'steps') return;  // 过滤步骤题标志位
        var a = ans[k];
        if (a.scope) text += '第' + k + '问: ' + a.scope[0] + ' ~ ' + a.scope[1];
        else if (a.value !== undefined) text += '第' + k + '问: ' + a.value;
        else text += '第' + k + '问: ' + JSON.stringify(a);
        text += '\n';
      });
    } else if (q.type === 'subjective') {
      var ans2 = q.answer || {};
      text = '【主观题参考答案】\n' + (ans2.reference || JSON.stringify(ans2, null, 2));
    } else if (q.type === 'true_false') {
      text = '【答案】' + q.answer;
    } else if (q.type === 'fill_blank') {
      var fAns = q.answer || {};
      var fOpts = q.options || [];
      var lines = [];
      Object.keys(fAns).forEach(function(k) {
        var raw = String(fAns[k]);
        var opt = fOpts.find(function(o) { return o.label === raw; });
        lines.push('第' + k + '空：' + raw + (opt && opt.text ? '=' + opt.text : ''));
      });
      text = '【填空答案】\n' + (lines.length ? lines.join('\n') : JSON.stringify(fAns, null, 2));
    } else {
      var fb = document.getElementById('answer-feedback');
      var mappedAnswer = fb && fb.dataset.mappedAnswer ? fb.dataset.mappedAnswer : q.answer;
      text = '【答案】' + mappedAnswer;
      var optEls = document.querySelectorAll('.option');
      if (optEls.length) {
        var labels = String(mappedAnswer).split('');
        var matched = labels.map(function(l) {
          var el = Array.from(optEls).find(function(e) { return e.dataset.label === l; });
          if (!el) return l;
          var raw = el.textContent || '';
          var idx = raw.indexOf('. ');
          return idx >= 0 ? l + '. ' + raw.slice(idx + 2) : l + '. ' + raw;
        });
        text += '\n对应：\n' + matched.join('\n');
      }
    }
    ansBox.textContent = text;
    // 每次更新前清掉渲染标记（避免显示旧 data-latex-raw、跳过新内容渲染）
    ansBox.classList.remove('latex-rendered');
    ansBox.classList.remove('latex-skipped');
    ansBox.removeAttribute('data-latex-raw');
    ansBox.classList.add('latex-host');
    // 渲染 LaTeX（$...$ 和 $$...$$）
    if (window.latexizeAll) {
      try { window.latexizeAll(ansBox); } catch (e) {}
    }
    ansBox.classList.remove('hidden');
  }

  // 把当前题目的参考答案直接填到对应输入框（仅计算题/主观题生效）
  function debugFillAnswers() {
    if (!window.S.debugEnabled) return;
    var q = window.S.quizQueue && window.S.quizQueue[window.S.currentIndex];
    if (!q) return;
    if (q.type === 'calculation') {
      var ans = q.answer || {};
      var isSteps = !!ans.steps;
      var filledAny = false;
      Object.keys(ans).forEach(function(k){
        if (k === 'steps') return;
        var sub = ans[k];
        var input = document.getElementById('calc-input-' + k);
        if (!input) return;
        var val = '';
        if (isSteps && sub && sub.value !== undefined) {
          // 去掉首尾的 $ 包裹符（避免 LaTeX 输入框报错），内部 LaTeX 命令保留
          val = String(sub.value).replace(/\$/g, '');
        } else if (sub && sub.scope && sub.scope.length === 2) {
          // 范围取中点
          val = String(((sub.scope[0] + sub.scope[1]) / 2));
        } else if (sub && sub.value !== undefined) {
          val = String(sub.value).replace(/\$/g, '');
        }
        if (val) {
          input.value = val;
          input.dispatchEvent(new Event('input', { bubbles: true }));
          filledAny = true;
        }
      });
      if (!filledAny) {
        console.log('[debug] 找不到可填入的输入框（仅计算题/步骤题支持）');
      }
    } else if (q.type === 'subjective') {
      var input2 = document.getElementById('subjective-input');
      if (input2) {
        var ref = (q.answer && q.answer.reference) || '';
        input2.value = ref;
        input2.dispatchEvent(new Event('input', { bubbles: true }));
      } else {
        console.log('[debug] 找不到主观题输入框');
      }
    } else {
      console.log('[debug] 当前题目类型为 ' + q.type + '，"填入答案"仅对计算题/主观题生效');
    }
  }

  function initDebugPanelDrag() {
    var header = document.getElementById('debug-panel-header');
    var panel = document.getElementById('debug-panel');
    if (!header || !panel) return;

    function startDrag(clientX, clientY, target) {
      if (target.tagName === 'INPUT' || target.classList.contains('debug-panel-close')) return;
      var rect = panel.getBoundingClientRect();
      window.S.debugPanelDragState = {
        startX: clientX,
        startY: clientY,
        origLeft: rect.left,
        origTop: rect.top
      };
      panel.style.right = 'auto';
      panel.style.left = rect.left + 'px';
      panel.style.top = rect.top + 'px';
    }
    function moveDrag(clientX, clientY) {
      if (!window.S.debugPanelDragState) return;
      var dx = clientX - window.S.debugPanelDragState.startX;
      var dy = clientY - window.S.debugPanelDragState.startY;
      var newLeft = window.S.debugPanelDragState.origLeft + dx;
      var newTop = window.S.debugPanelDragState.origTop + dy;
      var maxLeft = window.innerWidth - panel.offsetWidth;
      var maxTop = window.innerHeight - 40;
      newLeft = Math.max(0, Math.min(maxLeft, newLeft));
      newTop = Math.max(0, Math.min(maxTop, newTop));
      panel.style.left = newLeft + 'px';
      panel.style.top = newTop + 'px';
    }
    function endDrag() { window.S.debugPanelDragState = null; }

    header.addEventListener('mousedown', function(e) { startDrag(e.clientX, e.clientY, e.target); e.preventDefault(); });
    document.addEventListener('mousemove', function(e) { moveDrag(e.clientX, e.clientY); });
    document.addEventListener('mouseup', endDrag);

    header.addEventListener('touchstart', function(e) {
      var t = e.touches[0]; if (!t) return;
      startDrag(t.clientX, t.clientY, e.target);
      e.preventDefault();
    }, { passive: false });
    document.addEventListener('touchmove', function(e) {
      if (!window.S.debugPanelDragState) return;
      var t = e.touches[0]; if (!t) return;
      moveDrag(t.clientX, t.clientY);
      e.preventDefault();
    }, { passive: false });
    document.addEventListener('touchend', endDrag);
    document.addEventListener('touchcancel', endDrag);
  }

  function initDebugBall() {
    var ball = document.getElementById('debug-ball');
    if (!ball) return;
    var startX = 0, startY = 0, startTime = 0;
    var moved = false;
    var ballSize = 48;
    function clampPos(left, top) {
      var maxLeft = window.innerWidth - ballSize - 4;
      var maxTop = window.innerHeight - ballSize - 4;
      return { left: Math.max(4, Math.min(maxLeft, left)), top: Math.max(4, Math.min(maxTop, top)) };
    }
    function start(clientX, clientY) {
      var rect = ball.getBoundingClientRect();
      startX = clientX; startY = clientY; startTime = Date.now();
      moved = false;
      window.S.debugBallDragState = { startX: startX, startY: startY, origLeft: rect.left, origTop: rect.top };
      ball.style.bottom = 'auto';
      ball.style.right = 'auto';
      ball.style.left = rect.left + 'px';
      ball.style.top = rect.top + 'px';
      if (window.S.debugBallExpanded) collapseAllDebugRadials();
    }
    function move(clientX, clientY) {
      if (!window.S.debugBallDragState) return;
      if (Math.abs(clientX - startX) + Math.abs(clientY - startY) > 6) moved = true;
      var dx = clientX - window.S.debugBallDragState.startX;
      var dy = clientY - window.S.debugBallDragState.startY;
      var pos = clampPos(window.S.debugBallDragState.origLeft + dx, window.S.debugBallDragState.origTop + dy);
      ball.style.left = pos.left + 'px';
      ball.style.top = pos.top + 'px';
    }
    function end() {
      if (window.S.debugBallDragState) {
        saveDebugBallPos();
        window.S.debugBallDragState = null;
      }
      if (window.S.debugBallExpanded) {
        openDebugBallRadial();
      }
    }
    ball.addEventListener('mousedown', function(e) { e.preventDefault(); start(e.clientX, e.clientY); });
    document.addEventListener('mousemove', function(e) { if (window.S.debugBallDragState) move(e.clientX, e.clientY); });
    document.addEventListener('mouseup', function(e) {
      if (window.S.debugBallDragState && (e.target === ball || ball.contains(e.target))) end();
    });
    ball.addEventListener('touchstart', function(e) {
      var t = e.touches[0]; if (!t) return;
      e.preventDefault();
      start(t.clientX, t.clientY);
    }, { passive: false });
    document.addEventListener('touchmove', function(e) {
      if (!window.S.debugBallDragState) return;
      var t = e.touches[0]; if (!t) return;
      move(t.clientX, t.clientY);
      e.preventDefault();
    }, { passive: false });
    document.addEventListener('touchend', function(e) {
      if (window.S.debugBallDragState && (e.target === ball || ball.contains(e.target))) {
        end();
        e.preventDefault();
      }
    });
    document.addEventListener('touchcancel', function(e) {
      if (window.S.debugBallDragState && (e.target === ball || ball.contains(e.target))) end();
    });
    ball.addEventListener('pointerup', function(e) {
      e.stopPropagation();
      if (moved) { moved = false; return; }
      if (Date.now() - startTime > 500) return;
      toggleDebugBallRadial();
    });
  }

  function saveDebugBallPos() {
    var ball = document.getElementById('debug-ball');
    if (!ball) return;
    var left = parseFloat(ball.style.left);
    var top = parseFloat(ball.style.top);
    if (isFinite(left) && isFinite(top)) {
      try { localStorage.setItem('debugBallPos', JSON.stringify({ left: left, top: top })); } catch (e) {}
    }
  }

  function restoreDebugBallPos() {
    try {
      var raw = localStorage.getItem('debugBallPos');
      if (!raw) return;
      var pos = JSON.parse(raw);
      var ball = document.getElementById('debug-ball');
      if (!ball || !pos) return;
      var maxLeft = window.innerWidth - 48 - 4;
      var maxTop = window.innerHeight - 48 - 4;
      var left = Math.max(4, Math.min(maxLeft, pos.left || 0));
      var top = Math.max(4, Math.min(maxTop, pos.top || 0));
      ball.style.bottom = 'auto';
      ball.style.right = 'auto';
      ball.style.left = left + 'px';
      ball.style.top = top + 'px';
    } catch (e) {}
  }

  function syncDebugBall() {
    var ball = document.getElementById('debug-ball');
    if (!ball) return;
    ball.classList.toggle('is-enabled', window.S.debugEnabled);
    ball.classList.toggle('is-paused', window.S.debugTimerPausedByUser);
  }

  function toggleDebugBallRadial() {
    if (window.innerWidth > 480) {
      if (typeof openDebugPanel === 'function') openDebugPanel();
      return;
    }
    if (window.S.debugBallExpanded) closeDebugBallRadial();
    else openDebugBallRadial();
  }

  function openDebugBallRadial() {
    closeDebugSubRadial();
    var ball = document.getElementById('debug-ball');
    if (!ball) return;
    var rect = ball.getBoundingClientRect();
    var cx = rect.left + rect.width / 2;
    var cy = rect.top + rect.height / 2;
    var container = document.getElementById('debug-radial');
    if (!container) return;
    var panel = document.getElementById('debug-panel');
    if (panel && !panel.classList.contains('hidden')) panel.classList.add('hidden');
    container.innerHTML = '';
    container.classList.remove('hidden');
    var itemSize = 56, itemRadius = itemSize / 2;
    var minDistBetween = itemSize + 6;
    var margin = 8;
    var screenW = window.innerWidth, screenH = window.innerHeight;
    var n = DEBUG_RADIAL_ITEMS.length;
    var distToTop = cy, distToBottom = screenH - cy;
    var distToLeft = cx, distToRight = screenW - cx;
    var minDistToEdge = Math.min(distToTop, distToBottom, distToLeft, distToRight);
    var isCorner = (distToTop < screenH * 0.3 || distToBottom < screenH * 0.3) &&
                   (distToLeft < screenW * 0.3 || distToRight < screenW * 0.3);
    var arc, startAngle, baseRadius;
    if (!isCorner && minDistToEdge > Math.min(screenW, screenH) * 0.35) {
      arc = Math.PI * 2;
      startAngle = -Math.PI / 2;
      baseRadius = Math.min(screenW, screenH) * 0.3;
    } else if (isCorner) {
      arc = Math.PI / 2;
      if (cx > screenW / 2 && cy > screenH / 2) startAngle = -Math.PI;
      else if (cx < screenW / 2 && cy < screenH / 2) startAngle = 0;
      else if (cx > screenW / 2 && cy < screenH / 2) startAngle = -Math.PI / 2;
      else startAngle = -Math.PI / 2;
      baseRadius = 80;
    } else {
      arc = Math.PI;
      if (distToTop < distToBottom) startAngle = 0;
      else startAngle = -Math.PI;
      if (distToLeft < distToRight) startAngle += Math.PI / 2;
      else startAngle -= Math.PI / 2;
      baseRadius = 80;
    }
    var positions = [];
    if (n === 1) {
      var a0 = startAngle + arc / 2;
      positions.push({ x: cx + baseRadius * Math.cos(a0), y: cy + baseRadius * Math.sin(a0) });
    } else if (arc >= Math.PI * 2 - 0.01) {
      for (var i = 0; i < n; i++) {
        var ai = startAngle + (arc / n) * i;
        positions.push({ x: cx + baseRadius * Math.cos(ai), y: cy + baseRadius * Math.sin(ai) });
      }
    } else {
      for (var j = 0; j < n; j++) {
        var aj = startAngle + (arc / (n - 1)) * j;
        positions.push({ x: cx + baseRadius * Math.cos(aj), y: cy + baseRadius * Math.sin(aj) });
      }
    }
    function clampToScreen(p) {
      return {
        x: Math.max(margin + itemRadius, Math.min(screenW - margin - itemRadius, p.x)),
        y: Math.max(margin + itemRadius, Math.min(screenH - margin - itemRadius, p.y))
      };
    }
    positions = positions.map(clampToScreen);
    var iters = 8;
    for (var it = 0; it < iters; it++) {
      for (var ii = 0; ii < n; ii++) {
        for (var jj = ii + 1; jj < n; jj++) {
          var ddx = positions[jj].x - positions[ii].x;
          var ddy = positions[jj].y - positions[ii].y;
          var dd = Math.sqrt(ddx * ddx + ddy * ddy);
          if (dd < minDistBetween && dd > 0.1) {
            var push = (minDistBetween - dd) / 2;
            var nx = ddx / dd, ny = ddy / dd;
            positions[ii].x -= nx * push;
            positions[ii].y -= ny * push;
            positions[jj].x += nx * push;
            positions[jj].y += ny * push;
          }
        }
        var dxc = positions[ii].x - cx;
        var dyc = positions[ii].y - cy;
        var dc = Math.sqrt(dxc * dxc + dyc * dyc);
        var minDC = 50;
        if (dc < minDC && dc > 0.1) {
          var push2 = (minDC - dc) / 2;
          positions[ii].x += (dxc / dc) * push2;
          positions[ii].y += (dyc / dc) * push2;
        }
        positions[ii] = clampToScreen(positions[ii]);
      }
    }
    window.S.debugRadialOffsets = positions.map(function(p) { return { dx: p.x - cx, dy: p.y - cy }; });
    window.S.debugRadialOriginalCenter = { x: cx, y: cy };
    DEBUG_RADIAL_ITEMS.forEach(function(item, idx) {
      var el = document.createElement('div');
      el.className = 'debug-radial-item';
      el.innerHTML = '<div class="ri-icon">' + item.icon + '</div><div class="ri-label">' + item.label + '</div>';
      el.style.left = positions[idx].x + 'px';
      el.style.top = positions[idx].y + 'px';
      el.style.pointerEvents = 'auto';
      el.dataset.debugKey = item.key;
      el.addEventListener('pointerup', function(e) {
        e.stopPropagation(); e.preventDefault();
        onDebugRadialClick(item.key, el);
      });
      el.addEventListener('click', function(e) { e.stopPropagation(); });
      container.appendChild(el);
      setTimeout(function() { el.classList.add('show'); }, 30 + idx * 25);
    });
    showDebugMask();
    window.S.debugBallExpanded = true;
    window.S.debugBallActiveParent = null;
  }

  function updateDebugRadialPosition() {
    if (!window.S.debugBallExpanded) return;
    var ball = document.getElementById('debug-ball');
    var container = document.getElementById('debug-radial');
    if (!ball || !container) return;
    var rect = ball.getBoundingClientRect();
    var cx = rect.left + rect.width / 2;
    var cy = rect.top + rect.height / 2;
    var screenW = window.innerWidth, screenH = window.innerHeight;
    var margin = 8, itemRadius = 28;
    var dx0 = cx - window.S.debugRadialOriginalCenter.x;
    var dy0 = cy - window.S.debugRadialOriginalCenter.y;
    var items = container.querySelectorAll('.debug-radial-item');
    items.forEach(function(el, i) {
      var off = window.S.debugRadialOffsets[i];
      if (!off) return;
      var nx = window.S.debugRadialOriginalCenter.x + off.dx + dx0;
      var ny = window.S.debugRadialOriginalCenter.y + off.dy + dy0;
      nx = Math.max(margin + itemRadius, Math.min(screenW - margin - itemRadius, nx));
      ny = Math.max(margin + itemRadius, Math.min(screenH - margin - itemRadius, ny));
      el.style.left = nx + 'px';
      el.style.top = ny + 'px';
    });
    if (window.S.debugBallActiveParent && window.S.debugSubOffsets && window.S.debugSubOffsets.length > 0) {
      var subContainer = document.getElementById('debug-subradial');
      if (subContainer) {
        var subItems = subContainer.querySelectorAll('.debug-subradial-item');
        subItems.forEach(function(el, i) {
          var off = window.S.debugSubOffsets[i];
          if (!off) return;
          var subW = 56, subH = 56;
          var halfW = subW / 2, halfH = subH / 2;
          var nx2 = cx + off.dx;
          var ny2 = cy + off.dy;
          nx2 = Math.max(margin + halfW, Math.min(screenW - margin - halfW, nx2));
          ny2 = Math.max(margin + halfH, Math.min(screenH - margin - halfH, ny2));
          el.style.left = nx2 + 'px';
          el.style.top = ny2 + 'px';
        });
      }
    }
  }

  function closeDebugBallRadial() {
    var container = document.getElementById('debug-radial');
    if (container) {
      Array.from(container.children).forEach(function(el) { el.classList.remove('show'); });
      setTimeout(function() { if (container) container.classList.add('hidden'); }, 200);
    }
    closeDebugSubRadial();
    hideDebugMask();
    window.S.debugBallExpanded = false;
    window.S.debugBallActiveParent = null;
  }

  function collapseAllDebugRadials() {
    var container = document.getElementById('debug-radial');
    if (container) {
      Array.from(container.children).forEach(function(el) { el.classList.remove('show'); });
      setTimeout(function() {
        if (container) { container.innerHTML = ''; container.classList.add('hidden'); }
      }, 150);
    }
    closeDebugSubRadial();
    hideDebugMask();
    window.S.debugBallActiveParent = null;
  }

  function showDebugMask() {
    var mask = document.getElementById('debug-radial-mask');
    if (!mask) {
      mask = document.createElement('div');
      mask.id = 'debug-radial-mask';
      mask.className = 'debug-radial-mask';
      mask.addEventListener('click', closeDebugBallRadial);
      document.body.appendChild(mask);
    }
    mask.classList.add('show');
  }

  function hideDebugMask() {
    var mask = document.getElementById('debug-radial-mask');
    if (mask) mask.classList.remove('show');
  }

  function onDebugRadialClick(key, parentEl) {
    if (!window.S.debugEnabled) {
      var inner = document.getElementById('debug-ball-inner');
      if (inner) {
        var old = inner.textContent;
        inner.textContent = '!';
        setTimeout(function() { inner.textContent = old; }, 600);
      }
      return;
    }
    var sub = DEBUG_SUB_ITEMS[key];
    if (sub === null) {
      runDebugAction(key, null);
      return;
    }
    if (window.S.debugBallActiveParent === key) {
      closeDebugSubRadial();
      showAllRadialItems();
      return;
    }
    hideAllRadialItems();
    showDebugSubRadial(key, parentEl);
  }

  function hideAllRadialItems() {
    var container = document.getElementById('debug-radial');
    if (!container) return;
    var items = container.querySelectorAll('.debug-radial-item');
    items.forEach(function(el) {
      el.classList.add('hidden-by-sub');
      el.style.opacity = '0';
      el.style.pointerEvents = 'none';
    });
  }

  function showAllRadialItems() {
    var container = document.getElementById('debug-radial');
    if (!container) return;
    var items = container.querySelectorAll('.debug-radial-item');
    items.forEach(function(el) {
      el.classList.remove('hidden-by-sub');
      el.style.opacity = '';
      el.style.pointerEvents = '';
    });
  }

  function showDebugSubRadial(key, parentEl) {
    var container = document.getElementById('debug-subradial');
    if (!container) return;
    container.innerHTML = '';
    container.classList.remove('hidden');
    window.S.debugBallActiveParent = key;
    var mask = document.getElementById('debug-radial-mask');
    if (mask) mask.style.pointerEvents = 'none';
    var items;
    if (key === 'correct' || key === 'wrong') {
      items = DEBUG_SUB_ITEMS[key].map(function(n) {
        return {
          icon: n >= 50 ? '🏆' : (n >= 20 ? '⭐' : (n >= 10 ? '✨' : '💯')),
          label: (key === 'correct' ? '+' : '-') + n,
          fn: function() {
            if (key === 'correct') {
              window.S.correctCount = Math.max(0, (window.S.correctCount || 0) + n);
              window.S.streak = Math.max(0, (window.S.streak || 0) + n);
              refreshDebugInfo();
              if (n > 0) window.handleStreak();
            } else {
              window.S.wrongCount = Math.max(0, (window.S.wrongCount || 0) + n);
              window.S.streak = 0;
              refreshDebugInfo();
            }
            syncDebugBall();
          }
        };
      });
    } else if (key === 'summon') {
      var byQuestion = (window.S.quizAnalysis && window.S.quizAnalysis.byQuestion) || {};
      var entries = Object.entries(byQuestion)
        .filter(function(it) { return it[1] && it[1].countWrong > 0; })
        .sort(function(a, b) { return b[1].countWrong - a[1].countWrong; })
        .slice(0, 5);
      if (entries.length === 0) {
        items = [{ icon: '😶', label: '暂无', fn: function() {} }];
      } else {
        items = entries.map(function(e) {
          var k = e[0], v = e[1];
          return {
            icon: '📝',
            label: (v.question || '').replace(/\s+/g, ' ').slice(0, 4),
            fn: function() {
              var targetQ = ALL_QUESTIONS.find(function(q) { return window.qKey(q) === k; });
              if (targetQ) { window.S.quizQueue.splice(window.S.currentIndex, 0, targetQ); window.renderQuestion(); }
            }
          };
        });
      }
    } else {
      items = DEBUG_SUB_ITEMS[key].map(function(it) {
        var text = it.label;
        var isEffect = key === 'effect';
        if (isEffect) {
          var map = { good: '👍', perfect: '🌟', awesome: '💥', unbelievable: '🔥', fabulous: '🎇', marvelous: '🎆' };
          return { icon: map[text] || '✨', label: text.slice(0, 4).toUpperCase(), fn: it.fn };
        } else {
          var map2 = { good: '🔊', wrong: '🔉', perfect: '🎵', awesome: '🎶', unbelievable: '🎼', fabulous: '🎤', marvelous: '🎸' };
          return { icon: map2[text] || '🔔', label: text.slice(0, 4), fn: it.fn };
        }
      });
    }
    var parentRect = parentEl.getBoundingClientRect();
    var screenW = window.innerWidth, screenH = window.innerHeight;
    var margin = 8;
    var subW = 56, subH = 56, subRadius = subW / 2;
    var minDistBetween = subW + 6;
    var n = items.length;
    var ball = document.getElementById('debug-ball');
    var bRect = ball ? ball.getBoundingClientRect() : null;
    var cx = bRect ? bRect.left + bRect.width / 2 : parentRect.left + parentRect.width / 2;
    var cy = bRect ? bRect.top + bRect.height / 2 : parentRect.top + parentRect.height / 2;
    var distToTop = cy, distToBottom = screenH - cy;
    var distToLeft = cx, distToRight = screenW - cx;
    var minDistToEdge = Math.min(distToTop, distToBottom, distToLeft, distToRight);
    var isCorner = (distToTop < screenH * 0.3 || distToBottom < screenH * 0.3) &&
                   (distToLeft < screenW * 0.3 || distToRight < screenW * 0.3);
    var arc, startAngle, baseRadius;
    if (!isCorner && minDistToEdge > Math.min(screenW, screenH) * 0.35) {
      arc = Math.PI * 2; startAngle = -Math.PI / 2; baseRadius = Math.min(screenW, screenH) * 0.3;
    } else if (isCorner) {
      arc = Math.PI / 2;
      if (cx > screenW / 2 && cy > screenH / 2) startAngle = -Math.PI;
      else if (cx < screenW / 2 && cy < screenH / 2) startAngle = 0;
      else if (cx > screenW / 2 && cy < screenH / 2) startAngle = -Math.PI / 2;
      else startAngle = -Math.PI / 2;
      baseRadius = 70;
    } else {
      arc = Math.PI;
      if (distToTop < distToBottom) startAngle = 0; else startAngle = -Math.PI;
      if (distToLeft < distToRight) startAngle += Math.PI / 2; else startAngle -= Math.PI / 2;
      baseRadius = 70;
    }
    var positions = [];
    if (n === 1) {
      var a0 = startAngle + arc / 2;
      positions.push({ x: cx + baseRadius * Math.cos(a0), y: cy + baseRadius * Math.sin(a0) });
    } else if (arc >= Math.PI * 2 - 0.01) {
      for (var i = 0; i < n; i++) {
        var ai = startAngle + (arc / n) * i;
        positions.push({ x: cx + baseRadius * Math.cos(ai), y: cy + baseRadius * Math.sin(ai) });
      }
    } else {
      for (var j = 0; j < n; j++) {
        var aj = startAngle + (arc / (n - 1)) * j;
        positions.push({ x: cx + baseRadius * Math.cos(aj), y: cy + baseRadius * Math.sin(aj) });
      }
    }
    function clampToScreen(p) {
      return {
        x: Math.max(margin + subRadius, Math.min(screenW - margin - subRadius, p.x)),
        y: Math.max(margin + subH / 2, Math.min(screenH - margin - subH / 2, p.y))
      };
    }
    positions = positions.map(clampToScreen);
    var iters = 8;
    for (var it = 0; it < iters; it++) {
      for (var ii = 0; ii < n; ii++) {
        for (var jj = ii + 1; jj < n; jj++) {
          var ddx = positions[jj].x - positions[ii].x;
          var ddy = positions[jj].y - positions[ii].y;
          var dd = Math.sqrt(ddx * ddx + ddy * ddy);
          if (dd < minDistBetween && dd > 0.1) {
            var push = (minDistBetween - dd) / 2;
            var nx = ddx / dd, ny = ddy / dd;
            positions[ii].x -= nx * push;
            positions[ii].y -= ny * push;
            positions[jj].x += nx * push;
            positions[jj].y += ny * push;
          }
        }
        var dxc = positions[ii].x - cx;
        var dyc = positions[ii].y - cy;
        var dc = Math.sqrt(dxc * dxc + dyc * dyc);
        var minDC = 60;
        if (dc < minDC && dc > 0.1) {
          var push2 = (minDC - dc) / 2;
          positions[ii].x += (dxc / dc) * push2;
          positions[ii].y += (dyc / dc) * push2;
        }
        positions[ii] = clampToScreen(positions[ii]);
      }
    }
    items.forEach(function(it, idx) {
      var el = document.createElement('div');
      el.className = 'debug-subradial-item';
      el.innerHTML = '<div class="ri-icon">' + (it.icon || '•') + '</div><div class="ri-label">' + (it.label || '') + '</div>';
      el.style.left = positions[idx].x + 'px';
      el.style.top = positions[idx].y + 'px';
      el.addEventListener('click', function(e) {
        e.stopPropagation(); e.preventDefault();
        try { it.fn(); } catch (err) { console.error(err); }
        closeDebugSubRadial();
      });
      container.appendChild(el);
      setTimeout(function() { el.classList.add('show'); }, 20 + idx * 18);
    });
    var items2 = container.querySelectorAll('.debug-subradial-item');
    window.S.debugSubOffsets = Array.from(items2).map(function(el) {
      var r = el.getBoundingClientRect();
      return { dx: r.left + r.width / 2 - cx, dy: r.top + r.height / 2 - cy };
    });
    window.S.debugSubOriginalCenter = { x: cx, y: cy };
  }

  function closeDebugSubRadial() {
    var container = document.getElementById('debug-subradial');
    if (container) {
      Array.from(container.children).forEach(function(el) { el.classList.remove('show'); });
      setTimeout(function() { if (container) container.classList.add('hidden'); }, 180);
    }
    window.S.debugBallActiveParent = null;
    var mask = document.getElementById('debug-radial-mask');
    if (mask) mask.style.pointerEvents = '';
    showAllRadialItems();
  }

  function runDebugAction(key, val) {
    if (key === 'pause') {
      debugTogglePauseTimer(!window.S.debugTimerPausedByUser);
      var pauseChk = document.getElementById('debug-pause-timer');
      if (pauseChk) pauseChk.checked = window.S.debugTimerPausedByUser;
    } else if (key === 'answer') {
      if (window.innerWidth < 480) {
        debugHighlightAnswer();
      } else {
        closeDebugBallRadial();
        debugShowAnswer();
      }
    }
  }

  window.onComboGearClick = onComboGearClick;
  window.initDebugTrigger = initDebugTrigger;
  window.revealDebugEntry = revealDebugEntry;
  window.openDebugPanel = openDebugPanel;
  window.closeDebugPanel = closeDebugPanel;
  window.toggleDebugEnabled = toggleDebugEnabled;
  window.debugToggleInlineEffects = debugToggleInlineEffects;
  window.debugToggleInlineSound = debugToggleInlineSound;
  window.debugAddCorrect = debugAddCorrect;
  window.debugAddWrong = debugAddWrong;
  window.debugAwardHonor = debugAwardHonor;
  window.refreshDebugInfo = refreshDebugInfo;
  window.refreshDebugWrongSelect = refreshDebugWrongSelect;
  window.debugSummonWrong = debugSummonWrong;
  window.debugTogglePauseTimer = debugTogglePauseTimer;
  window.resumeTimersForDebug = resumeTimersForDebug;
  window.debugHighlightAnswer = debugHighlightAnswer;
  window.debugShowAnswer = debugShowAnswer;
  window.closeDebugAnswerModal = function() {
    var modal = document.getElementById('debug-answer-modal');
    var mask = document.getElementById('debug-answer-modal-mask');
    if (modal) modal.classList.remove('show');
    if (mask) mask.classList.remove('show');
  };
  window.debugFillAnswers = debugFillAnswers;
  window.initDebugPanelDrag = initDebugPanelDrag;
  window.initDebugBall = initDebugBall;
  window.saveDebugBallPos = saveDebugBallPos;
  window.restoreDebugBallPos = restoreDebugBallPos;
  window.syncDebugBall = syncDebugBall;
  window.toggleDebugBallRadial = toggleDebugBallRadial;
  window.openDebugBallRadial = openDebugBallRadial;
  window.updateDebugRadialPosition = updateDebugRadialPosition;
  window.closeDebugBallRadial = closeDebugBallRadial;
  window.collapseAllDebugRadials = collapseAllDebugRadials;
  window.showDebugMask = showDebugMask;
  window.hideDebugMask = hideDebugMask;
  window.onDebugRadialClick = onDebugRadialClick;
  window.hideAllRadialItems = hideAllRadialItems;
  window.showAllRadialItems = showAllRadialItems;
  window.showDebugSubRadial = showDebugSubRadial;
  window.closeDebugSubRadial = closeDebugSubRadial;
  window.runDebugAction = runDebugAction;
})();
