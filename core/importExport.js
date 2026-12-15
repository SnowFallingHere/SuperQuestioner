// core/importExport.js — 进度导入/导出/重置
(function(){
  'use strict';

  // 统一读取/写入 localStorage（避免各处重复 try/catch）
  function readJson(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      var v = JSON.parse(raw);
      return v == null ? fallback : v;
    } catch(e) { return fallback; }
  }
  function writeJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch(e) { return false; }
  }

  function exportProgress() {
    var data = {
      version: 2,
      infiniteMap: window.S.infiniteMap || {},
      infiniteStats: { totalAnswered: window.S.totalAnswered || 0, correctCount: window.S.correctCount || 0 },
      infiniteSession: window.S.infiniteSession || {},
      customDifficulty: window.S.customDifficulty || {},
      wrongBooks: window.S.wrongBooks,
      quizAnalysis: window.S.quizAnalysis || null,
      quizHistory: readJson('quizDetailHistory', []),
      honors: {
        records: readJson('honorRecords', null),
        dashboard: readJson('honorDashboard', null),
        tasks: readJson('honorTasks', null)
      },
      exportedAt: new Date().toISOString()
    };
    var blob = new Blob([JSON.stringify(data, null, 2)], {type: 'application/json'});
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'quiz_progress.json';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function importProgress(event) {
    var file = event.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function(e){
      try {
        var data = JSON.parse(e.target.result);
        if (data.infiniteMap) {
          window.S.infiniteMap = data.infiniteMap;
          try { localStorage.setItem('infiniteProgress', JSON.stringify(window.S.infiniteMap)); } catch(err){}
        }
        if (data.infiniteStats) {
          if (typeof data.infiniteStats.totalAnswered === 'number') window.S.totalAnswered = data.infiniteStats.totalAnswered;
          if (typeof data.infiniteStats.correctCount === 'number') window.S.correctCount = data.infiniteStats.correctCount;
          try { localStorage.setItem('infiniteStats', JSON.stringify(data.infiniteStats)); } catch(err){}
        }
        if (data.infiniteSession) {
          window.S.infiniteSession = data.infiniteSession;
          try { localStorage.setItem('infiniteSession', JSON.stringify(window.S.infiniteSession)); } catch(err){}
        }
        if (data.customDifficulty) {
          window.S.customDifficulty = data.customDifficulty;
          try { localStorage.setItem('customDifficulty', JSON.stringify(window.S.customDifficulty)); } catch(err){}
        }
        if (data.wrongBooks) {
          window.S.wrongBooks = data.wrongBooks;
          window.saveWrongBooks();
        } else if (data.wrongBookTemp || data.wrongBookLong || data.wrongBook) {
          var defaultBook = {
            name: '导入的错题本',
            temp: data.wrongBookTemp || data.wrongBook || {},
            long: data.wrongBookLong || {},
            notes: data.wrongBookNotes || {}
          };
          window.S.wrongBooks = { 'default': defaultBook };
          window.saveWrongBooks();
        }
        // 分析 / 答题历史 / 荣誉（version 2 起导出）
        if (data.quizAnalysis && typeof data.quizAnalysis === 'object') {
          window.S.quizAnalysis = data.quizAnalysis;
          if (typeof window.saveAnalysis === 'function') window.saveAnalysis();
        }
        if (Array.isArray(data.quizHistory)) {
          writeJson('quizDetailHistory', data.quizHistory);
        }
        if (data.honors && typeof data.honors === 'object') {
          if (data.honors.records) writeJson('honorRecords', data.honors.records);
          if (data.honors.dashboard) writeJson('honorDashboard', data.honors.dashboard);
          if (data.honors.tasks) writeJson('honorTasks', data.honors.tasks);
        }
        alert('导入成功');
        if (typeof window.toggleSettings === 'function') window.toggleSettings();
        if (window.S.mode === 'infinite' && typeof window.renderQuestion === 'function') window.renderQuestion();
      } catch(err) {
        alert('导入失败：文件格式错误');
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  }

  function resetProgress() {
    if (!confirm('确定要重置所有进度吗？')) return;
    window.S.infiniteMap = {};
    window.S.allQuestions.forEach(function(q){
      var key = window.qKey(q);
      window.S.infiniteMap[key] = { correctCount: 0 };
    });
    window.S.customDifficulty = {};
    window.S.wrongBooks = { 'default': { name: '默认错题本', temp: {}, long: {}, notes: {} } };
    window.S.currentWrongBookId = 'default';
    // 内存中的统计同步归零，否则重置后结算页/分析页仍是旧数据
    window.S.correctCount = 0;
    window.S.wrongCount = 0;
    window.S.totalAnswered = 0;
    window.S.streak = 0;
    window.S.wrongList = [];
    if (typeof window.resetAnalysis === 'function') window.resetAnalysis();
    window.saveWrongBooks();
    [
      'infiniteProgress', 'infiniteStats', 'infiniteSession', 'customDifficulty',
      'wrongBookTemp', 'wrongBookLong', 'wrongBookNotes', 'wrongBooks',
      'quizAnalysis', 'quizDetailHistory', '_syncStats',
      'honorRecords', 'honorDashboard', 'honorTasks',
      'previewSelection', 'previewViewState'
    ].forEach(function(k) {
      try { localStorage.removeItem(k); } catch(e) {}
    });
    if (typeof window.refreshWrongBookHome === 'function') window.refreshWrongBookHome();
    if (typeof window.toggleSettings === 'function') window.toggleSettings();
    if (window.S.mode === 'infinite') {
      if (typeof window.shuffle === 'function') {
        window.S.quizQueue = window.shuffle(window.S.allQuestions);
      } else {
        window.S.quizQueue = window.S.allQuestions.slice();
      }
      window.S.currentIndex = 0;
      if (typeof window.renderQuestion === 'function') window.renderQuestion();
    }
  }

  function toggleSource(el) {
    el.classList.toggle('active');
    var idx = el.dataset.idx;
    if (idx !== undefined) {
      var name = window.QUIZ_SOURCES[parseInt(idx)].name;
      window.S.sourceSelection[name] = el.classList.contains('active');
      try { localStorage.setItem('sourceSelection', JSON.stringify(window.S.sourceSelection)); } catch(e){}
    }
    if (typeof window.updateActiveQuestions === 'function') window.updateActiveQuestions();
  }

  function updateActiveQuestions() {
    window.S.allQuestions = [];
    document.querySelectorAll('.source-chip.active').forEach(function(chip){
      if (chip.dataset.type === 'wrongbook') return;
      var idx = parseInt(chip.dataset.idx);
      if (isNaN(idx) || idx < 0 || idx >= window.QUIZ_SOURCES.length) return;
      var name = window.QUIZ_SOURCES[idx].name;
      var qs = (window.S.sourceData && window.S.sourceData[name]) || [];
      if (window.S._subjectivePending) qs = qs.filter(function(q){ return q.type !== 'subjective'; });
      window.S.allQuestions = window.S.allQuestions.concat(qs);
    });
    var modeArea = document.getElementById('mode-area');
    if (window.S.allQuestions.length === 0) {
      if (modeArea) modeArea.classList.add('hidden');
    } else {
      if (modeArea) modeArea.classList.remove('hidden');
    }
    if (typeof window.updateWrongBookCardText === 'function') window.updateWrongBookCardText();
    if (typeof window.updateChallengeCardText === 'function') window.updateChallengeCardText();
    if (typeof window.updateInfiniteCardText === 'function') window.updateInfiniteCardText();
  }

  function updateWrongBookCardText() {
    var selectedId = localStorage.getItem('selectedWBForRedo') || window.getDefaultWrongBookId();
    var wb = window.S.wrongBooks[selectedId];
    var card = document.getElementById('card-wrongbook');
    if (!wb) return;

    var includeLongEl = document.getElementById('wb-include-long');
    var includeLong = includeLongEl ? includeLongEl.checked : true;
    var tempCount = Object.keys(wb.temp).length;
    var longCount = Object.keys(wb.long).length;
    var totalCount = includeLong ? tempCount + longCount : tempCount;

    if (totalCount > 0) card.classList.remove('disabled');
    else card.classList.add('disabled');

    var descEl = document.getElementById('wb-card-desc');
    if (descEl) {
      descEl.textContent = '复习薄弱知识点';
      descEl.title = totalCount > 0
        ? (includeLong
          ? '错题本共 ' + (tempCount + longCount) + ' 道题（暂' + tempCount + ' + 长' + longCount + '）'
          : '暂时错题共 ' + tempCount + ' 道题')
        : '选择的错题本为空';
    }
    var nameEl = document.getElementById('wb-selected-name');
    if (nameEl) nameEl.textContent = wb.name;

    var homeBadge = document.getElementById('wb-default-badge-home');
    if (homeBadge) {
      var defaultId = window.getDefaultWrongBookId();
      if (defaultId && window.S.wrongBooks[defaultId]) {
        homeBadge.textContent = window.S.wrongBooks[defaultId].name;
      }
    }
  }

  function updateInfiniteCardText() {
    var cb = document.getElementById('infinite-include-subjective');
    var includeSubj = cb ? cb.checked : false;
    var desc = document.getElementById('infinite-card-desc');
    if (desc) {
      desc.textContent = '持续练习直到掌握';
      desc.title = includeSubj ? '含主观题' : '不含主观题';
    }
    try { localStorage.setItem('infiniteIncludeSubjective', String(includeSubj)); } catch(e){}
  }

  function updateChallengeCardText() {
    var includeSubjectiveEl = document.getElementById('challenge-include-subjective');
    var includeSubjective = includeSubjectiveEl ? includeSubjectiveEl.checked : false;
    var descEl = document.getElementById('challenge-card-desc');
    try { localStorage.setItem('challengeIncludeSubjective', String(includeSubjective)); } catch(e){}
    if (descEl) {
      descEl.textContent = '逐步挑战题目';
      if (includeSubjective) {
        var allCount = window.S.allQuestions.length;
        var subjectiveCount = window.S.allQuestions.filter(function(q){ return q.type === 'subjective'; }).length;
        descEl.title = '共 ' + allCount + ' 道题（含 ' + subjectiveCount + ' 道主观题）';
      } else {
        var nonSubjectiveCount = window.S.allQuestions.filter(function(q){ return q.type !== 'subjective'; }).length;
        descEl.title = '共 ' + nonSubjectiveCount + ' 道题（不含主观题）';
      }
    }
  }

  window.exportProgress = exportProgress;
  window.importProgress = importProgress;
  window.resetProgress = resetProgress;
  window.toggleSource = toggleSource;
  window.updateActiveQuestions = updateActiveQuestions;
  window.updateWrongBookCardText = updateWrongBookCardText;
  window.updateInfiniteCardText = updateInfiniteCardText;
  window.updateChallengeCardText = updateChallengeCardText;
})();
