// core/judge.js — 答题判定 / 下一题 / 退出 + 答题详情记录 + 周键生成
(function(){
  'use strict';

  var HISTORY_MAX = 10000;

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
    var history = null;
    try { history = JSON.parse(localStorage.getItem('quizDetailHistory') || '[]'); } catch(e) { history = null; }
    if (!Array.isArray(history)) history = [];
    history.push(record);
    if (history.length > HISTORY_MAX) history = history.slice(-HISTORY_MAX);
    try {
      localStorage.setItem('quizDetailHistory', JSON.stringify(history));
    } catch(e) {
      // 配额溢出：降级为最近 1000 条，避免异常打断答题流程
      try { localStorage.setItem('quizDetailHistory', JSON.stringify(history.slice(-1000))); } catch(e2) {}
    }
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

  function judge(isCorrect, correctAnswer, selectedAnswer) {
    window.S.answered = true;
    if (typeof window.recordDailyExercise === 'function') {
      try { window.recordDailyExercise(); } catch(e) {}
    }
    var q = window.S.quizQueue[window.S.currentIndex];

    // 移除紫光提示
    var judgedCard = document.querySelector('.quiz-card');
    if (judgedCard) judgedCard.classList.remove('purple-glow');

    // 停止每题倒计时（闯关模式）
    if (window.S.mode === 'challenge') {
      window.clearPerQuestionTimer();
    }

    if (window.S.mode === 'timed') window.S.timerPaused = true;

    // 标记选项对错
    if (q.type === 'true_false') {
      document.querySelectorAll('.tf-btn').forEach(function(btn) {
        btn.classList.add('disabled');
        var btnVal = btn.textContent === '正确' ? '正确' : '错误';
        if (btnVal === correctAnswer) btn.classList.add('correct');
        else if (btnVal === selectedAnswer && !isCorrect) btn.classList.add('wrong');
      });
    } else {
      document.querySelectorAll('.option').forEach(function(opt) {
        opt.classList.add('disabled');
        var label = opt.dataset.label;
        if (q.type === 'multiple_choice') {
          var correctLabels = correctAnswer.split('');
          var selectedLabels = selectedAnswer.split('');
          if (correctLabels.indexOf(label) >= 0) opt.classList.add('correct');
          if (selectedLabels.indexOf(label) >= 0 && correctLabels.indexOf(label) < 0) opt.classList.add('wrong');
        } else {
          if (label === correctAnswer) opt.classList.add('correct');
          if (label === selectedAnswer && !isCorrect) opt.classList.add('wrong');
        }
      });
      var btn = document.getElementById('btn-confirm-multi');
      if (btn) btn.style.display = 'none';
    }

    var fb = document.getElementById('answer-feedback');
    if (isCorrect) {
      fb.className = 'answer-feedback show correct-fb';
      fb.textContent = '回答正确！答案：' + correctAnswer;
    } else {
      fb.className = 'answer-feedback show wrong-fb';
      fb.textContent = '回答错误！正确答案：' + correctAnswer;
      if (window.getComboSoundEnabled()) window.playWrong();
      var card = document.querySelector('.quiz-card');
      if (card) {
        card.classList.remove('flash-red');
        void card.offsetWidth;
        card.classList.add('flash-red');
        setTimeout(function() { card.classList.remove('flash-red'); }, 800);
      }
    }

    window.S.totalAnswered++;
    // 提前落盘给多端同步用；此处计数尚未自增，按判定结果补上本次
    try { localStorage.setItem('_syncStats', JSON.stringify({ c: window.S.correctCount + (isCorrect ? 1 : 0), w: window.S.wrongCount + (isCorrect ? 0 : 1), t: window.S.totalAnswered })); } catch(e) {}
    var key = window.qKey(q);

    // 分析数据
    var chapter = q.chapter || '未分类';
    if (!window.S.quizAnalysis.byChapter[chapter]) window.S.quizAnalysis.byChapter[chapter] = { wrong: 0, correct: 0, total: 0 };
    window.S.quizAnalysis.byChapter[chapter].total++;
    if (isCorrect) window.S.quizAnalysis.byChapter[chapter].correct++;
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
    if (isCorrect) qa.countCorrect++;
    else qa.countWrong++;
    qa.question = q.question;
    qa.chapter = chapter;
    window.saveAnalysis();
    logQuizAnswer(q, isCorrect);

    if (isCorrect) {
      window.S.correctCount++;
      window.S.streak++;
      if (window.S.correctCount > 0 && window.S.correctCount % 10 === 0) {
        if (window.getComboSoundEnabled()) setTimeout(window.playAwesome, 200);
      }
      // 通知 streak 变化（浮动 +N 等）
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
      if (window.S.mode === 'wrongbook') {
        var curWb = window.S.wrongBooks && window.S.wrongBooks[window.S.currentWrongBookId];
        if (curWb && curWb.temp[key]) {
          delete curWb.temp[key];
          window.saveWrongBooks();
        }
      }
      if (typeof window.handleStreak === 'function') {
        try { window.handleStreak(); } catch(e) {}
      }
    } else {
      if (typeof window.recordHonor === 'function') {
        try { window.recordHonor(window.S.streak); } catch(e) {}
      }
      window.S.wrongCount++;
      // 通知 streak 变化（streak 重置为 0）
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
      window.S.wrongList.push({ question: q, selectedAnswer: selectedAnswer });
      if (window.S.mode === 'wrongbook') {
        var curWb2 = window.S.wrongBooks && window.S.wrongBooks[window.S.currentWrongBookId];
        if (curWb2 && !curWb2.long[key] && !curWb2.temp[key]) {
          curWb2.temp[key] = window.qObj(q);
          window.saveWrongBooks();
        }
      } else if (!window.wrongBookLong[key] && !window.wrongBookTemp[key]) {
        window.wrongBookTemp[key] = window.qObj(q);
      }
    }

    window.S.currentIndex++;
    if (window.S.mode === 'infinite' && typeof window.saveInfiniteProgress === 'function') {
      window.saveInfiniteProgress();
    }

    // 显示答题后备注
    var noteKey = window.qKey(q);
    var noteVal = window.wrongBookNotes && window.wrongBookNotes[noteKey];
    var noteEl2 = document.getElementById('readonly-note');
    var noteContentEl = document.getElementById('readonly-note-content');
    var showNoteEnabled = window.S.challengeSettings && window.S.challengeSettings.showNote;
    if (noteEl2 && noteContentEl) {
      if (showNoteEnabled && noteVal) {
        noteEl2.classList.remove('hidden');
        noteContentEl.textContent = noteVal;
        noteEl2.classList.remove('expanded');
      } else {
        noteEl2.classList.add('hidden');
      }
    }

    if (window.S.autoNextTimeout === -1) {
      window.S.autoNextTimeout = null;
      return;
    }
    window.S.autoNextTimeout = setTimeout(function() {
      if (window.S.mode === 'timed') window.S.timerPaused = false;
      window.renderQuestion();
    }, 1500);
  }

  function judgeCalculation(userValues, isSteps) {
    window.S.answered = true;
    if (typeof window.recordDailyExercise === 'function') {
      try { window.recordDailyExercise(); } catch(e) {}
    }
    if (window.S.mode === 'challenge') window.clearPerQuestionTimer();
    var q = window.S.quizQueue[window.S.currentIndex];

    var judgedCard = document.querySelector('.quiz-card');
    if (judgedCard) judgedCard.classList.remove('purple-glow');

    var answers = q.answer || {};
    var isStepsMode = !!answers.steps || !!isSteps;
    var allCorrect = true;
    var totalScore = 0, maxTotalScore = 0;
    var stepDetails = [];
    // 输入框收集移到这里：步骤题与普通题都需记录用户答案到 wrongList
    var inputs = document.querySelectorAll('.calc-input[data-qid]');

    if (isStepsMode) {
      // 步骤题评分：用 parseLatexTokens 匹配
      // 通过规则：每问得分率 >= 3/4 (75%) 视为通过
      if (typeof window.scoreSteps === 'function') {
        var result = window.scoreSteps(q, userValues || {});
        totalScore = result.total;
        maxTotalScore = result.maxTotal;
        result.details.forEach(function(d){
          var fbEl = document.getElementById('calc-fb-' + d.qid);
          if (!fbEl) return;
          if (d.passed && d.score === d.maxScore) {
            fbEl.innerHTML = '<span class="calc-correct">✓ ' + d.score + '/' + d.maxScore + '</span>';
          } else if (d.passed) {
            // 通过但未满分（如 3 分题得 3/4 = 2.25 → 取整 2，但通过率 0.67 < 0.75 不过 → 0 分）
            // 实际 3 分题要 ≥ 2.25 才能 passed，但取整后是 2 分，2/3 = 0.67 < 0.75
            // 调整：passed 判定 = score / maxScore >= 0.75
            fbEl.innerHTML = '<span class="calc-partial">△ ' + d.score + '/' + d.maxScore + '</span>';
            allCorrect = false;
          } else if (d.score > 0) {
            fbEl.innerHTML = '<span class="calc-partial">△ ' + d.score + '/' + d.maxScore + '</span>';
            allCorrect = false;
          } else {
            fbEl.innerHTML = '<span class="calc-wrong">✗ 0/' + d.maxScore + '</span>';
            allCorrect = false;
          }
          stepDetails.push(d);
        });
        // 整体通过 = scoreSteps 返回的 passed（总得分率 >= 0.75）
        if (result.passed) {
          allCorrect = true;  // 整体通过视为 allCorrect
        }
      }
    } else {
      // 普通计算题评分：每问 decimals 容差校验
      // inputs 已在 judgeCalculation 顶部收集，避免步骤题漏掉
      inputs.forEach(function(input) {
        var qid = input.dataset.qid;
        var decimals = parseInt(input.dataset.decimals || '2', 10);
        var userRaw = input.value.trim();
        var userVal = parseFloat(userRaw);
        var fbEl = document.getElementById('calc-fb-' + qid);
        var ans = answers[qid];
        var isCorrect = false;
        var hint = '';
        // 校验小数位数
        if (isFinite(userVal) && decimals > 0) {
          var dotIdx = userRaw.indexOf('.');
          if (dotIdx < 0) {
            hint = ' ⚠ 需 ' + decimals + ' 位小数';
          } else {
            var actualDecimals = userRaw.length - dotIdx - 1;
            if (actualDecimals < decimals) {
              hint = ' ⚠ 需 ' + decimals + ' 位小数';
            }
          }
        }
        if (ans) {
          if (ans.scope) {
            isCorrect = userVal >= ans.scope[0] && userVal <= ans.scope[1];
          } else if (ans.value !== undefined) {
            // decimals 容差：± 0.5 * 10^(-decimals)
            var tol = decimals > 0 ? (0.5 * Math.pow(10, -decimals)) : 0.001;
            isCorrect = Math.abs(userVal - ans.value) <= tol;
          }
        }
        if (isCorrect) {
          if (fbEl) { fbEl.textContent = '✓'; fbEl.className = 'calc-feedback calc-correct'; }
        } else {
          var refText = ans && ans.scope ? ans.scope[0] + '~' + ans.scope[1] : (ans ? ans.value : '?');
          if (fbEl) { fbEl.textContent = '✗ 期望: ' + refText + hint; fbEl.className = 'calc-feedback calc-wrong'; }
          allCorrect = false;
        }
      });
    }

    var fb = document.getElementById('answer-feedback');
    if (allCorrect) {
      fb.className = 'answer-feedback show correct-fb';
      fb.textContent = isStepsMode
        ? ('全部正确！得分 ' + totalScore + '/' + maxTotalScore)
        : '全部正确！';
    } else {
      fb.className = 'answer-feedback show wrong-fb';
      fb.textContent = isStepsMode
        ? ('得分 ' + totalScore + '/' + maxTotalScore + '，请查看各问反馈')
        : '部分或全部错误，请查看各问反馈';
      if (window.getComboSoundEnabled()) window.playWrong();
      var card = document.querySelector('.quiz-card');
      if (card) {
        card.classList.remove('flash-red');
        void card.offsetWidth;
        card.classList.add('flash-red');
        setTimeout(function() { card.classList.remove('flash-red'); }, 800);
      }
    }

    window.S.totalAnswered++;
    // 提前落盘给多端同步用；此处计数尚未自增，按判定结果补上本次
    try { localStorage.setItem('_syncStats', JSON.stringify({ c: window.S.correctCount + (allCorrect ? 1 : 0), w: window.S.wrongCount + (allCorrect ? 0 : 1), t: window.S.totalAnswered })); } catch(e) {}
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
    logQuizAnswer(q, allCorrect);

    if (allCorrect) {
      window.S.correctCount++;
      if (window.S.correctCount > 0 && window.S.correctCount % 10 === 0) {
        if (window.getComboSoundEnabled()) setTimeout(window.playAwesome, 200);
      }
      if (window.S.mode === 'wrongbook') {
        var curWb = window.S.wrongBooks && window.S.wrongBooks[window.S.currentWrongBookId];
        if (curWb && curWb.temp[key]) {
          delete curWb.temp[key];
          window.saveWrongBooks();
        }
      }
    } else {
      window.S.wrongCount++;
      var selArr = Array.from(inputs).map(function(i) { return { qid: i.dataset.qid, val: i.value }; });
      window.S.wrongList.push({ question: q, selectedAnswer: JSON.stringify(selArr) });
      if (window.S.mode === 'wrongbook') {
        var curWb2 = window.S.wrongBooks && window.S.wrongBooks[window.S.currentWrongBookId];
        if (curWb2 && !curWb2.long[key] && !curWb2.temp[key]) {
          curWb2.temp[key] = window.qObj(q);
          window.saveWrongBooks();
        }
      } else if (!window.wrongBookLong[key] && !window.wrongBookTemp[key]) {
        window.wrongBookTemp[key] = window.qObj(q);
      }
    }

    var submitBtn = document.getElementById('btn-submit-calculation');
    if (submitBtn) submitBtn.classList.add('hidden');
    var btnRow = document.querySelector('.calc-container .btn-row');
    if (btnRow && !btnRow.querySelector('#btn-next-calculation')) {
      var nextBtn = document.createElement('button');
      nextBtn.className = 'btn btn-primary';
      nextBtn.id = 'btn-next-calculation';
      nextBtn.textContent = '下一题';
      nextBtn.onclick = nextQuestion;
      btnRow.appendChild(nextBtn);
    }
  }

  function judgeSubjective() {
    window.S.answered = true;
    if (typeof window.recordDailyExercise === 'function') {
      try { window.recordDailyExercise(); } catch(e) {}
    }
    if (window.S.mode === 'challenge') window.clearPerQuestionTimer();
    var q = window.S.quizQueue[window.S.currentIndex];

    var judgedCard = document.querySelector('.quiz-card');
    if (judgedCard) judgedCard.classList.remove('purple-glow');

    var userAnswer = (document.getElementById('subjective-input') || { value: '' }).value.trim();
    var answerData = q.answer || {};
    var reference = answerData.reference || '';
    var minMatch = answerData.min_match || 0.4;
    var matchedItems = [], unmatchedItems = [], score = 0;

    if (reference && reference.trim()) {
      score = window.scoreSubjectiveRef(userAnswer, reference);
    } else {
      var groups = answerData.groups;
      if (groups && groups.length > 0) {
        var matchedCount = 0;
        groups.forEach(function(group, idx) {
          var groupMatch = group.some(function(kw) { return userAnswer.indexOf(kw) >= 0; });
          if (groupMatch) {
            matchedCount++;
            matchedItems.push('第' + (idx + 1) + '组');
          } else {
            unmatchedItems.push('第' + (idx + 1) + '组（' + group.join('/') + '）');
          }
        });
        score = groups.length > 0 ? matchedCount / groups.length : 0;
      } else {
        var keywords = answerData.keywords || [];
        var matchedCount2 = 0;
        keywords.forEach(function(kw) {
          if (userAnswer.indexOf(kw) >= 0) {
            matchedCount2++;
            matchedItems.push(kw);
          } else {
            unmatchedItems.push(kw);
          }
        });
        score = keywords.length > 0 ? matchedCount2 / keywords.length : 0;
      }
    }

    var isCorrect = score >= minMatch;
    var pct = isFinite(score) ? Math.round(score * 100) : 0;

    var fb = document.getElementById('answer-feedback');
    if (isCorrect) {
      fb.className = 'answer-feedback show correct-fb';
      fb.textContent = '优秀！匹配度 ' + pct + '%';
    } else {
      fb.className = 'answer-feedback show wrong-fb';
      fb.textContent = '匹配度 ' + pct + '%';
      if (window.getComboSoundEnabled()) window.playWrong();
      var card = document.querySelector('.quiz-card');
      if (card) {
        card.classList.remove('flash-red');
        void card.offsetWidth;
        card.classList.add('flash-red');
        setTimeout(function() { card.classList.remove('flash-red'); }, 800);
      }
    }

    var detailHtml = '<div class="subjective-feedback">';
    detailHtml += '<div class="subjective-score">得分：' + pct + '%</div>';
    if (reference && reference.trim()) {
      var refWords = window.segmentText(reference);
      if (refWords.length > 0) {
        detailHtml += '<div class="subjective-matched">参考答案核心词：' + refWords.join(' · ') + '</div>';
      }
    } else {
      if (matchedItems.length > 0) detailHtml += '<div class="subjective-matched">命中的要点：' + matchedItems.join('、') + '</div>';
      if (unmatchedItems.length > 0) detailHtml += '<div class="subjective-unmatched">遗漏的要点：' + unmatchedItems.join('; ') + '</div>';
    }
    if (reference) detailHtml += '<div class="subjective-reference">参考答案：' + window.escHtml(reference) + '</div>';
    detailHtml += '</div>';

    var container = document.querySelector('.subjective-container');
    var existingDetail = container && container.querySelector('.subjective-feedback');
    if (existingDetail) existingDetail.remove();
    if (container) container.insertAdjacentHTML('beforeend', detailHtml);

    window.S.totalAnswered++;
    // 提前落盘给多端同步用；此处计数尚未自增，按判定结果补上本次
    try { localStorage.setItem('_syncStats', JSON.stringify({ c: window.S.correctCount + (isCorrect ? 1 : 0), w: window.S.wrongCount + (isCorrect ? 0 : 1), t: window.S.totalAnswered })); } catch(e) {}
    var key = window.qKey(q);
    var chapter = q.chapter || '未分类';
    if (!window.S.quizAnalysis.byChapter[chapter]) window.S.quizAnalysis.byChapter[chapter] = { wrong: 0, correct: 0, total: 0 };
    window.S.quizAnalysis.byChapter[chapter].total++;
    if (isCorrect) window.S.quizAnalysis.byChapter[chapter].correct++;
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
    if (isCorrect) qa.countCorrect++;
    else qa.countWrong++;
    qa.question = q.question;
    qa.chapter = chapter;
    window.saveAnalysis();
    logQuizAnswer(q, isCorrect);

    if (isCorrect) {
      window.S.correctCount++;
      if (window.S.correctCount > 0 && window.S.correctCount % 10 === 0) {
        if (window.getComboSoundEnabled()) setTimeout(window.playAwesome, 200);
      }
      if (window.S.mode === 'wrongbook') {
        var curWbSub = window.S.wrongBooks && window.S.wrongBooks[window.S.currentWrongBookId];
        if (curWbSub && curWbSub.temp[key]) {
          delete curWbSub.temp[key];
          window.saveWrongBooks();
        }
      }
    } else {
      window.S.wrongCount++;
      window.S.wrongList.push({ question: q, selectedAnswer: userAnswer });
      if (window.S.mode === 'wrongbook') {
        var curWbSub2 = window.S.wrongBooks && window.S.wrongBooks[window.S.currentWrongBookId];
        if (curWbSub2 && !curWbSub2.temp[key] && !curWbSub2.long[key]) {
          curWbSub2.temp[key] = window.qObj(q);
          window.saveWrongBooks();
        }
      } else if (!window.wrongBookLong[key] && !window.wrongBookTemp[key]) {
        window.wrongBookTemp[key] = window.qObj(q);
        try { localStorage.setItem('wrongBookTemp', JSON.stringify(window.wrongBookTemp)); } catch(e) {}
      }
    }

    var submitBtn2 = document.getElementById('btn-submit-subjective');
    if (submitBtn2) {
      submitBtn2.classList.add('hidden');
      var btnRow2 = document.querySelector('.subjective-container .btn-row');
      if (btnRow2 && !btnRow2.querySelector('.btn-next')) {
        var nextBtn2 = document.createElement('button');
        nextBtn2.className = 'btn btn-primary btn-next';
        nextBtn2.textContent = '下一题';
        nextBtn2.onclick = nextQuestion;
        btnRow2.appendChild(nextBtn2);
      }
    }
  }

  function nextQuestion() {
    window.S.currentIndex++;
    if (window.S.mode === 'infinite' && typeof window.saveInfiniteProgress === 'function') {
      window.saveInfiniteProgress();
    }
    if (window.S.mode === 'timed') window.S.timerPaused = false;
    window.renderQuestion();
  }

  function quitQuiz() {
    if (window.S.autoNextTimeout) { clearTimeout(window.S.autoNextTimeout); window.S.autoNextTimeout = null; }
    if (window.S.timerInterval) clearInterval(window.S.timerInterval);
    if (window.clearPerQuestionTimer) window.clearPerQuestionTimer();
    if (window.S.mode === 'infinite' && typeof window.saveInfiniteProgress === 'function') {
      window.saveInfiniteProgress();
    }
    if (window.S.totalAnswered > 0) window.showResult();
    else window.showHome();
  }

  window.logQuizAnswer = logQuizAnswer;
  window.getQuizDetailHistory = getQuizDetailHistory;
  window.getWeekKey = getWeekKey;
  window.judge = judge;
  window.judgeCalculation = judgeCalculation;
  window.judgeSubjective = judgeSubjective;
  window.nextQuestion = nextQuestion;
  window.quitQuiz = quitQuiz;
})();
