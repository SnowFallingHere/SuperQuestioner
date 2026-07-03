// core/modes/challenge.js — 闯关模式
(function(){
  'use strict';

  function startChallenge() {
    if ((window.ALL_QUESTIONS || []).length === 0) return;
    var wrongLimitEl = document.getElementById('challenge-wrong-limit');
    var correctTargetEl = document.getElementById('challenge-correct-target');
    var useTimerEl = document.getElementById('challenge-use-timer');
    var timerSecondsEl = document.getElementById('challenge-timer-seconds');
    var redEffectEl = document.getElementById('challenge-red-effect');
    var comboEl = document.getElementById('challenge-combo');
    var shakeEl = document.getElementById('challenge-shake');
    var showNoteEl = document.getElementById('challenge-show-note');

    var wrongLimit = 50, correctTarget = 160, useTimer = true, timerSeconds = 30;
    var redEffect = true, combo = true, shake = false, showNote = false;
    if (wrongLimitEl) {
      wrongLimit = parseInt(wrongLimitEl.value, 10) || 50;
      correctTarget = correctTargetEl ? (parseInt(correctTargetEl.value, 10) || 160) : correctTarget;
      useTimer = useTimerEl ? useTimerEl.checked : useTimer;
      timerSeconds = timerSecondsEl ? (parseInt(timerSecondsEl.value, 10) || 30) : timerSeconds;
      redEffect = redEffectEl ? redEffectEl.checked : redEffect;
      combo = comboEl ? comboEl.checked : combo;
      shake = shakeEl ? shakeEl.checked : shake;
      showNote = showNoteEl ? showNoteEl.checked : showNote;
    }
    if (wrongLimit < 1) wrongLimit = 1;
    if (correctTarget < 1) correctTarget = 1;
    if (timerSeconds < 5) timerSeconds = 5;
    window.S.challengeSettings = { wrongLimit: wrongLimit, correctTarget: correctTarget, useTimer: useTimer, timerSeconds: timerSeconds, redEffect: redEffect, combo: combo, shake: shake, showNote: showNote };
    localStorage.setItem('comboEffectsEnabled', String(combo));
    window.S.effectsEnabled = combo;
    localStorage.setItem('effectsEnabled', String(window.S.effectsEnabled));
    saveChallengePrefs();

    window.S.mode = 'challenge';
    window.S.wrongCount = 0; window.S.correctCount = 0; window.S.totalAnswered = 0; window.S.streak = 0;
    window.S.wrongList = [];

    var includeSubjective = localStorage.getItem('challengeIncludeSubjective') === 'true';
    var questions = window.getActiveQuestions();
    if (!includeSubjective) {
      questions = questions.filter(function(q) { return q.type !== 'subjective'; });
    }

    window.S.quizQueue = window.shuffle(questions);
    window.S.currentIndex = 0;
    window.show('page-quiz');
    var gearBtn = document.getElementById('gear-btn');
    if (gearBtn) gearBtn.classList.add('hidden');
    window.renderQuestion();
  }

  function showChallengeConfig() {
    var savedPrefs = localStorage.getItem('challengePrefs');
    if (savedPrefs) {
      try {
        var p = JSON.parse(savedPrefs);
        var we = document.getElementById('challenge-wrong-limit');
        var ce = document.getElementById('challenge-correct-target');
        var ute = document.getElementById('challenge-use-timer');
        var tse = document.getElementById('challenge-timer-seconds');
        var re = document.getElementById('challenge-red-effect');
        var coe = document.getElementById('challenge-combo');
        var se = document.getElementById('challenge-shake');
        var sne = document.getElementById('challenge-show-note');
        if (we) we.value = p.wrongLimit != null ? p.wrongLimit : 50;
        if (ce) ce.value = p.correctTarget != null ? p.correctTarget : 160;
        if (ute) ute.checked = p.useTimer !== false;
        if (tse) tse.value = p.timerSeconds != null ? p.timerSeconds : 30;
        if (re) re.checked = p.redEffect !== false;
        if (coe) coe.checked = p.combo !== false;
        if (se) se.checked = p.shake === true;
        if (sne) sne.checked = p.showNote === true;
        onChallengeTimerToggle();
      } catch(e) {}
    }
    window.show('page-challenge-config');
  }

  function onChallengeTimerToggle() {
    var useTimer = document.getElementById('challenge-use-timer');
    var secondsInput = document.getElementById('challenge-timer-seconds');
    if (useTimer && secondsInput) {
      secondsInput.style.opacity = useTimer.checked ? '1' : '0.4';
      secondsInput.disabled = !useTimer.checked;
    }
  }

  function saveChallengePrefs() {
    var we = document.getElementById('challenge-wrong-limit');
    var ce = document.getElementById('challenge-correct-target');
    var ute = document.getElementById('challenge-use-timer');
    var tse = document.getElementById('challenge-timer-seconds');
    var re = document.getElementById('challenge-red-effect');
    var coe = document.getElementById('challenge-combo');
    var se = document.getElementById('challenge-shake');
    var sne = document.getElementById('challenge-show-note');
    if (!we) return;
    var p = {
      wrongLimit: parseInt(we.value, 10) || 50,
      correctTarget: ce ? (parseInt(ce.value, 10) || 160) : 160,
      useTimer: ute ? ute.checked : true,
      timerSeconds: tse ? (parseInt(tse.value, 10) || 30) : 30,
      redEffect: re ? re.checked : true,
      combo: coe ? coe.checked : true,
      shake: se ? se.checked : false,
      showNote: sne ? sne.checked : false
    };
    localStorage.setItem('challengePrefs', JSON.stringify(p));
  }

  function startPerQuestionTimer() {
    clearPerQuestionTimer();
    if (!window.S.challengeSettings || !window.S.challengeSettings.useTimer) return;
    window.S.perQuestionTimeLeft = window.S.challengeSettings.timerSeconds;
    window.S.perQuestionTimerActive = true;
    var el = document.getElementById('quiz-timer');
    if (!el) return;
    el.classList.remove('hidden');
    el.setAttribute('style', 'display: inline-block !important; visibility: visible;');
    if (getComputedStyle(el).display === 'none') {
      el.style.cssText = 'display: inline-block; visibility: visible;';
    }
    updatePerQuestionTimerDisplay();
    window.S.perQuestionTimerInterval = setInterval(function() {
      if (window.S.timerPaused) return;
      window.S.perQuestionTimeLeft--;
      updatePerQuestionTimerDisplay();
      if (window.S.perQuestionTimeLeft <= 0) {
        clearPerQuestionTimer();
        window.S.perQuestionTimerActive = false;
        registerPerQuestionTimeout();
      }
    }, 1000);
  }

  function updatePerQuestionTimerDisplay() {
    var el = document.getElementById('quiz-timer');
    if (!el) return;
    var s = window.S.perQuestionTimeLeft;
    el.textContent = '⏱ ' + (s < 0 ? 0 : s) + 's';
    var overlay = document.getElementById('timer-red-overlay');
    var useRed = window.S.challengeSettings && window.S.challengeSettings.redEffect;
    var useShake = window.S.challengeSettings && window.S.challengeSettings.shake;
    if (overlay && useRed && s <= 5 && s > 0) {
      overlay.classList.add('active');
    } else if (overlay) {
      overlay.classList.remove('active');
    }
    var oa = document.getElementById('options-area');
    if (oa && useShake && s <= 5 && s > 0) {
      oa.classList.add('shake-options');
    } else if (oa) {
      oa.classList.remove('shake-options');
    }
  }

  function clearPerQuestionTimer() {
    if (window.S.perQuestionTimerInterval) clearInterval(window.S.perQuestionTimerInterval);
    window.S.perQuestionTimerInterval = null;
    window.S.perQuestionTimerActive = false;
    var overlay = document.getElementById('timer-red-overlay');
    if (overlay) overlay.classList.remove('active');
    var oa = document.getElementById('options-area');
    if (oa) oa.classList.remove('shake-options');
    var el = document.getElementById('quiz-timer');
    if (el) {
      el.classList.add('hidden');
      el.style.display = '';
      el.style.visibility = '';
    }
  }

  function registerPerQuestionTimeout() {
    if (window.S.answered) return;
    var q = window.S.quizQueue[window.S.currentIndex];
    if (!q) return;
    window.S.answered = true;
    window.S.wrongCount++;
    window.S.totalAnswered++;
    try { localStorage.setItem('_syncStats', JSON.stringify({ c: window.S.correctCount, w: window.S.wrongCount, t: window.S.totalAnswered })); } catch(e) {}
    window.S.streak = 0;
    window.S.wrongList.push({ question: q, selectedAnswer: '时间到' });
    var fb = document.getElementById('answer-feedback');
    if (fb) {
      var correctText = window.formatAnswer ? window.formatAnswer(q) : (q.answer || '');
      fb.innerHTML = '<div class="feedback wrong">时间已到！正确答案：' + correctText + '</div>';
    }
    window.S.autoNextTimeout = setTimeout(function() {
      window.S.currentIndex++;
      window.renderQuestion();
    }, 1200);
  }

  window.startChallenge = startChallenge;
  window.showChallengeConfig = showChallengeConfig;
  window.onChallengeTimerToggle = onChallengeTimerToggle;
  window.saveChallengePrefs = saveChallengePrefs;
  window.startPerQuestionTimer = startPerQuestionTimer;
  window.updatePerQuestionTimerDisplay = updatePerQuestionTimerDisplay;
  window.clearPerQuestionTimer = clearPerQuestionTimer;
  window.registerPerQuestionTimeout = registerPerQuestionTimeout;
})();
