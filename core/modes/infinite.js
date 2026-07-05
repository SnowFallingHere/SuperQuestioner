// core/modes/infinite.js — 无限模式
(function(){
  'use strict';

  function startInfinite(freshStart) {
    if ((window.ALL_QUESTIONS || []).length === 0) {
      if (window.showCustomPrompt) {
        window.showCustomPrompt('提示', '题库正在加载中或未选择题库，请稍候再试。', null);
      }
      return;
    }
    window.S.mode = 'infinite';
    window.S.correctCount = 0; window.S.totalAnswered = 0; window.S.streak = 0;
    window.S.wrongList = [];
    window.S.infiniteMap = {};
    window.S.infiniteSession = {};

    var includeSubj = document.getElementById('infinite-include-subjective');
    var isSubj = includeSubj ? includeSubj.checked : false;
    var questions = isSubj ? window.getActiveQuestions() : window.getActiveQuestions().filter(function(q) { return q.type !== 'subjective'; });

    if (freshStart) {
      localStorage.removeItem('infiniteProgress');
      localStorage.removeItem('infiniteStats');
      localStorage.removeItem('infiniteSession');
      questions.forEach(function(q) { window.S.infiniteMap[window.qKey(q)] = { correctCount: 0 }; });
    } else {
      var savedProgress = localStorage.getItem('infiniteProgress');
      var savedStats = localStorage.getItem('infiniteStats');
      var savedSession = localStorage.getItem('infiniteSession');
      var loadedStats = null, loadedSession = null;
      if (savedStats) { try { loadedStats = JSON.parse(savedStats); } catch(e) { loadedStats = null; } }
      if (savedSession) { try { loadedSession = JSON.parse(savedSession); } catch(e) { loadedSession = null; } }
      if (savedProgress) {
        try {
          var parsed = JSON.parse(savedProgress);
          questions.forEach(function(q) {
            var k = window.qKey(q);
            window.S.infiniteMap[k] = parsed[k] ? parsed[k] : { correctCount: 0 };
          });
        } catch(e) {
          questions.forEach(function(q) { window.S.infiniteMap[window.qKey(q)] = { correctCount: 0 }; });
        }
      } else {
        questions.forEach(function(q) { window.S.infiniteMap[window.qKey(q)] = { correctCount: 0 }; });
      }
      if (loadedStats && typeof loadedStats === 'object') {
        if (typeof loadedStats.totalAnswered === 'number' && isFinite(loadedStats.totalAnswered)) window.S.totalAnswered = loadedStats.totalAnswered;
        if (typeof loadedStats.correctCount === 'number' && isFinite(loadedStats.correctCount)) window.S.correctCount = loadedStats.correctCount;
      }
      if (loadedSession && typeof loadedSession === 'object') {
        window.S.infiniteSession = loadedSession;
      }
    }
    window.S.quizQueue = window.shuffle(questions);
    window.S.currentIndex = 0;
    window.show('page-quiz');
    var gearBtn = document.getElementById('gear-btn');
    if (gearBtn) gearBtn.classList.remove('hidden');
    window.renderQuestion();
  }

  function saveInfiniteProgress() {
    if (window.S.mode === 'infinite' && window.S.infiniteMap) {
      localStorage.setItem('infiniteProgress', JSON.stringify(window.S.infiniteMap));
      localStorage.setItem('infiniteStats', JSON.stringify({
        totalAnswered: typeof window.S.totalAnswered === 'number' ? window.S.totalAnswered : 0,
        correctCount: typeof window.S.correctCount === 'number' ? window.S.correctCount : 0
      }));
      if (window.S.infiniteSession) localStorage.setItem('infiniteSession', JSON.stringify(window.S.infiniteSession));
    }
  }

  function infiniteNextIndex() {
    console.log('infiniteNextIndex: currentIndex:', window.S.currentIndex, 'queue length:', window.S.quizQueue.length);
    for (var i = window.S.currentIndex; i < window.S.quizQueue.length; i++) {
      if (window.S.infiniteMap[window.qKey(window.S.quizQueue[i])].correctCount < 3) {
        console.log('infiniteNextIndex: found question at i=' + i + ', key=' + window.qKey(window.S.quizQueue[i]));
        return i;
      }
    }
    console.log('infiniteNextIndex: no unmastered question found in current scan');
    var remaining = window.S.quizQueue.filter(function(q) { return window.S.infiniteMap[window.qKey(q)].correctCount < 3; });
    console.log('infiniteNextIndex: remaining unmastered:', remaining.length);
    if (remaining.length === 0) return -1;
    window.S.quizQueue = window.S.quizQueue.concat(window.shuffle(remaining));
    return window.S.currentIndex;
  }

  function infiniteRequeue(q, isWrong) {
    var offset = isWrong ? Math.floor(Math.random() * 4) + 5 : Math.floor(Math.random() * 4) + 15;
    var pos = Math.min(window.S.currentIndex + offset, window.S.quizQueue.length);
    for (var i = window.S.currentIndex + 1; i < pos && i < window.S.quizQueue.length; i++) {
      if (window.qKey(window.S.quizQueue[i]) === window.qKey(q)) return;
    }
    window.S.quizQueue.splice(pos, 0, q);
  }

  function renderInfiniteDots(dots, wrongStreak) {
    var el = document.getElementById('infinite-dots');
    if (!el) return;
    if (window.S.mode !== 'infinite') { el.innerHTML = ''; el.classList.remove('mastered'); return; }
    var html = '';
    for (var i = 0; i < 3; i++) {
      var filled = i < dots;
      var isWrong = wrongStreak > 0 && i < wrongStreak;
      var cls = 'inf-dot';
      if (isWrong) cls += ' wrong';
      else if (filled) cls += ' filled';
      html += '<span class="' + cls + '"></span>';
    }
    el.innerHTML = html;
  }

  // 同步 API（供 transportation.js 调用）
  window.__getInfiniteMapForSync = function() {
    return window.S.infiniteMap || {};
  };
  window.__getStatsForSync = function() {
    return {
      correctCount: typeof window.S.correctCount !== 'undefined' ? window.S.correctCount : 0,
      wrongCount: typeof window.S.wrongCount !== 'undefined' ? window.S.wrongCount : 0,
      totalAnswered: typeof window.S.totalAnswered !== 'undefined' ? window.S.totalAnswered : 0
    };
  };

  window.startInfinite = startInfinite;
  window.saveInfiniteProgress = saveInfiniteProgress;
  window.infiniteNextIndex = infiniteNextIndex;
  window.infiniteRequeue = infiniteRequeue;
  window.renderInfiniteDots = renderInfiniteDots;
})();
