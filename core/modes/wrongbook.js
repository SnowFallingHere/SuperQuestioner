// core/modes/wrongbook.js — 错题模式（仅启动入口）
(function(){
  'use strict';

  function startWrongBook() {
    var selectedId = localStorage.getItem('selectedWBForRedo') || window.getDefaultWrongBookId();
    var wb = window.S.wrongBooks[selectedId];
    if (!wb) {
      if (window.showCustomPrompt) {
        window.showCustomPrompt('提示', '错题本不存在。请先在答题时累积错题。', null);
      }
      return;
    }

    var includeLongEl = document.getElementById('wb-include-long');
    var includeLong = includeLongEl ? includeLongEl.checked : true;
    var tempQ = Object.values(wb.temp || {});
    var longQ = includeLong ? Object.values(wb.long || {}) : [];
    var all = tempQ.concat(longQ);
    if (all.length === 0) {
      if (window.showCustomPrompt) {
        window.showCustomPrompt('提示', '当前错题本为空，无法重做。\n请先在答题时答错题目来填充错题本。', null);
      }
      return;
    }

    var qMap = {};
    (window.ALL_QUESTIONS || []).forEach(function(q) { qMap[window.qKey(q)] = q; });
    all.forEach(function(item, idx) {
      var key = window.qKey(item);
      var fresh = qMap[key];
      if (fresh) all[idx] = fresh;
    });

    window.S.currentWrongBookId = selectedId;
    window.S.mode = 'wrongbook';
    window.S.wrongCount = 0; window.S.correctCount = 0; window.S.totalAnswered = 0; window.S.streak = 0;
    window.S.wrongList = [];
    window.S.quizQueue = window.shuffle(all);
    window.S.currentIndex = 0;
    window.show('page-quiz');
    var gearBtn = document.getElementById('gear-btn');
    if (gearBtn) gearBtn.classList.add('hidden');
    window.renderQuestion();
  }

  window.startWrongBook = startWrongBook;
})();
