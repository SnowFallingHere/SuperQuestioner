// core/modes/timed.js — 限时模式
(function(){
  'use strict';

  function escHtml(s) {
    var d = document.createElement('div');
    d.textContent = s == null ? '' : String(s);
    return d.innerHTML;
  }

  function showTimedConfig() {
    if ((window.ALL_QUESTIONS || []).length === 0) return;
    window.show('page-config');
    var chapterSection = document.getElementById('config-chapter-section');
    var sources = Object.keys(window.sourceData || {}).filter(function(src) { return window.sourceSelection[src] !== false; });
    if (sources.length > 0) {
      chapterSection.classList.remove('hidden');
      var html = '';
      sources.forEach(function(src) {
        var srcQuestions = window.sourceData[src] || [];
        var srcChapters = Array.from(new Set(srcQuestions.map(function(q) { return q.chapter; }).filter(Boolean)));
        if (srcChapters.length === 0) return;
        html += '<div class="source-group">';
        html += '<div class="source-label">' + escHtml(src) + '</div>';
        html += '<span class="source-select-all" onclick="selectAllChapters(\'' + escHtml(src) + '\')">全选</span>';
        html += '<div class="chip-group">';
        srcChapters.forEach(function(ch) {
          html += '<div class="chip" data-val="' + ch + '" onclick="toggleChip(this)">' + escHtml(ch) + '</div>';
        });
        html += '</div></div>';
      });
      document.getElementById('chapter-chips').innerHTML = html;
    } else {
      chapterSection.classList.add('hidden');
    }
    var difficulties = Array.from(new Set(window.ALL_QUESTIONS.map(function(q) { return window.getDifficulty(q); }).filter(Boolean)));
    var diffSection = document.getElementById('config-difficulty-section');
    if (difficulties.length > 0) {
      diffSection.classList.remove('hidden');
      document.getElementById('difficulty-chips').innerHTML =
        difficulties.map(function(d) { return '<div class="chip" data-val="' + d + '" onclick="toggleChip(this)">' + (window.DIFF_LABELS[d] || d) + '</div>'; }).join('');
    } else {
      diffSection.classList.add('hidden');
    }
    var allTypes = Array.from(new Set(window.ALL_QUESTIONS.map(function(q) { return q.type; }).filter(Boolean)));
    var typeSection = document.getElementById('config-type-section');
    if (allTypes.length > 0) {
      typeSection.classList.remove('hidden');
      var typeLabels = { single_choice: '单选', multiple_choice: '多选', true_false: '判断', calculation: '计算', subjective: '主观', fill_blank: '填空' };
      document.getElementById('type-chips').innerHTML =
        allTypes.map(function(t) { return '<div class="chip" data-val="' + t + '" onclick="toggleChip(this)">' + (typeLabels[t] || t) + '</div>'; }).join('');
    } else {
      typeSection.classList.add('hidden');
    }
    updateTypeChips();
    checkTimedReady();
    restoreTimedSelections();
  }

  function toggleChip(el) {
    el.classList.toggle('active');
    if (el.closest('#chapter-chips')) { updateTypeChips(); updateSelectAllLabels('#chapter-chips'); }
    checkTimedReady();
    saveTimedSelections();
  }

  function saveTimedSelections() {
    var chapters = Array.from(document.querySelectorAll('#chapter-chips .chip.active')).map(function(e) { return e.dataset.val; });
    var difficulties = Array.from(document.querySelectorAll('#difficulty-chips .chip.active')).map(function(e) { return e.dataset.val; });
    var types = Array.from(document.querySelectorAll('#type-chips .chip.active')).map(function(e) { return e.dataset.val; });
    localStorage.setItem('timedSelections', JSON.stringify({ chapters: chapters, difficulties: difficulties, types: types }));
  }

  function restoreTimedSelections() {
    var saved = localStorage.getItem('timedSelections');
    if (!saved) return;
    try {
      var sel = JSON.parse(saved);
      var chapters = sel.chapters || [];
      var difficulties = sel.difficulties || [];
      var types = sel.types || [];
      document.querySelectorAll('#chapter-chips .chip').forEach(function(el) {
        if (chapters.indexOf(el.dataset.val) >= 0) el.classList.add('active');
      });
      document.querySelectorAll('#difficulty-chips .chip').forEach(function(el) {
        if (difficulties.indexOf(el.dataset.val) >= 0) el.classList.add('active');
      });
      document.querySelectorAll('#type-chips .chip').forEach(function(el) {
        if (types.indexOf(el.dataset.val) >= 0) el.classList.add('active');
      });
    } catch (e) {}
    updateTypeChips();
    updateSelectAllLabels('#chapter-chips');
    checkTimedReady();
  }

  function updateSelectAllLabels(containerSelector) {
    var container = document.querySelector(containerSelector);
    if (!container) return;
    container.querySelectorAll('.source-group').forEach(function(group) {
      var label = group.querySelector('.source-select-all');
      if (!label) return;
      var chips = group.querySelectorAll('.chip');
      var allActive = Array.from(chips).every(function(c) { return c.classList.contains('active'); });
      label.textContent = allActive ? '全不选' : '全选';
    });
  }

  function selectAllChapters(src) {
    var chips = document.querySelectorAll('#chapter-chips .chip');
    var srcQuestions = window.sourceData[src] || [];
    var srcChapters = new Set(srcQuestions.map(function(q) { return q.chapter; }).filter(Boolean));
    var srcChips = Array.from(chips).filter(function(c) { return srcChapters.has(c.dataset.val); });
    var allActive = srcChips.every(function(c) { return c.classList.contains('active'); });
    srcChips.forEach(function(c) {
      if (allActive) c.classList.remove('active');
      else c.classList.add('active');
    });
    var label = document.querySelector('#chapter-chips .source-group .source-select-all[onclick*="' + src + '"]');
    if (label) label.textContent = allActive ? '全选' : '全不选';
    updateTypeChips();
    checkTimedReady();
  }

  function updateTypeChips() {
    var chSelected = Array.from(document.querySelectorAll('#chapter-chips .chip.active')).map(function(e) { return e.dataset.val; });
    var typeChips = document.querySelectorAll('#type-chips .chip');
    if (chSelected.length === 0) {
      typeChips.forEach(function(c) { c.style.display = ''; });
      return;
    }
    var validTypes = new Set();
    chSelected.forEach(function(ch) {
      window.ALL_QUESTIONS.filter(function(q) { return q.chapter === ch; }).forEach(function(q) {
        if (q.type) validTypes.add(q.type);
      });
    });
    typeChips.forEach(function(c) {
      if (validTypes.has(c.dataset.val)) {
        c.style.display = '';
      } else {
        c.style.display = 'none';
        c.classList.remove('active');
      }
    });
  }

  function checkTimedReady() {
    var ch = document.querySelectorAll('#chapter-chips .chip.active');
    var hasChapters = !document.getElementById('config-chapter-section').classList.contains('hidden');
    var hint = document.getElementById('chapter-hint');
    var hasSelection = hasChapters && ch.length > 0;
    var btn = document.getElementById('btn-start-timed');
    if (btn) btn.disabled = !hasSelection;
    if (hint) hint.style.display = hasSelection ? 'none' : '';
    ['config-difficulty-section', 'config-type-section'].forEach(function(id) {
      var section = document.getElementById(id);
      if (section) {
        section.classList.toggle('config-section-locked', !hasSelection);
      }
    });
  }

  function startTimed() {
    var chSelected = Array.from(document.querySelectorAll('#chapter-chips .chip.active')).map(function(e) { return e.dataset.val; });
    var dfSelected = Array.from(document.querySelectorAll('#difficulty-chips .chip.active')).map(function(e) { return e.dataset.val; });
    var tpSelected = Array.from(document.querySelectorAll('#type-chips .chip.active')).map(function(e) { return e.dataset.val; });
    var pool = window.ALL_QUESTIONS.filter(function(q) { return window.sourceSelection[q.source] !== false; });
    if (chSelected.length > 0) pool = pool.filter(function(q) { return chSelected.indexOf(q.chapter) >= 0; });
    if (dfSelected.length > 0) pool = pool.filter(function(q) { return dfSelected.indexOf(window.getDifficulty(q)) >= 0; });
    if (tpSelected.length > 0) pool = pool.filter(function(q) { return tpSelected.indexOf(q.type) >= 0; });
    if (pool.length === 0) { alert('没有符合条件的题目'); return; }
    var minutesInput = document.getElementById('timed-minutes');
    var minutes = parseInt(minutesInput && minutesInput.value, 10);
    if (!minutes || minutes < 1) minutes = 10;
    window.S.mode = 'timed';
    window.S.timedQuestions = window.shuffle(pool).slice(0, 50);
    window.S.quizQueue = window.S.timedQuestions;
    window.S.currentIndex = 0;
    window.S.wrongCount = 0; window.S.correctCount = 0; window.S.totalAnswered = 0; window.S.streak = 0;
    window.S.wrongList = [];
    window.S.timeLeft = minutes * 60; window.S.timerPaused = false;
    window.show('page-quiz');
    var gearBtn = document.getElementById('gear-btn');
    if (gearBtn) gearBtn.classList.add('hidden');
    startTimer();
    window.renderQuestion();
  }

  function startTimer() {
    var el = document.getElementById('quiz-timer');
    if (el) el.classList.remove('hidden');
    updateTimerDisplay();
    window.S.timerInterval = setInterval(function() {
      if (!window.S.timerPaused) {
        window.S.timeLeft--;
        updateTimerDisplay();
        if (window.S.timeLeft <= 0) {
          clearInterval(window.S.timerInterval);
          window.showResult();
        }
      }
    }, 1000);
  }

  function updateTimerDisplay() {
    var tl = window.S.timeLeft;
    var m = Math.floor(tl / 60);
    var s = tl % 60;
    var el = document.getElementById('quiz-timer');
    if (el) el.textContent = m + ':' + String(s).padStart(2, '0');
  }

  window.showTimedConfig = showTimedConfig;
  window.toggleChip = toggleChip;
  window.saveTimedSelections = saveTimedSelections;
  window.restoreTimedSelections = restoreTimedSelections;
  window.updateSelectAllLabels = updateSelectAllLabels;
  window.selectAllChapters = selectAllChapters;
  window.updateTypeChips = updateTypeChips;
  window.checkTimedReady = checkTimedReady;
  window.startTimed = startTimed;
  window.startTimer = startTimer;
  window.updateTimerDisplay = updateTimerDisplay;
})();
