// core/streak.js — 连击特效（合并 scripts/combo.js + app.js 的 triggerPerfect/handleStreak）
// 事件驱动：onStreakChange(streak) 由 judge.js 调用，触发浮动 +N 显示
(function(){
  'use strict';

  // ===== 连击设置 =====
  function getComboEffectsEnabled() {
    if (window.S && window.S.debugEnabled && window.S.debugEffectsOverride !== null) {
      return window.S.debugEffectsOverride;
    }
    var val = localStorage.getItem('comboEffectsEnabled');
    return val !== 'false';
  }
  function getComboSoundEnabled() {
    if (window.S && window.S.debugEnabled && window.S.debugSoundOverride !== null) {
      return window.S.debugSoundOverride;
    }
    var val = localStorage.getItem('comboSoundEnabled');
    return val !== 'false';
  }

  function showComboSettings() {
    var eff = document.getElementById('combo-effects-toggle');
    var snd = document.getElementById('combo-sound-toggle');
    if (eff) eff.checked = getComboEffectsEnabled();
    if (snd) snd.checked = getComboSoundEnabled();
    var overlay = document.getElementById('combo-settings-overlay');
    if (overlay) overlay.classList.remove('hidden');
  }

  function closeComboSettings() {
    var overlay = document.getElementById('combo-settings-overlay');
    if (overlay) overlay.classList.add('hidden');
  }

  function saveComboSettings() {
    var eff = document.getElementById('combo-effects-toggle');
    var snd = document.getElementById('combo-sound-toggle');
    var effects = eff ? eff.checked : true;
    var sound = snd ? snd.checked : true;
    localStorage.setItem('comboEffectsEnabled', String(effects));
    localStorage.setItem('comboSoundEnabled', String(sound));
    window.S.effectsEnabled = effects;
    localStorage.setItem('effectsEnabled', String(effects));
  }

  // ===== 浮动 +N（合并自 scripts/combo.js） =====
  var _comboEl = null;
  var _comboLastStreak = -1;
  var _comboHideTimer = null;

  function _comboGetEl() {
    if (_comboEl) return _comboEl;
    _comboEl = document.getElementById('combo-display');
    if (!_comboEl) {
      _comboEl = document.createElement('div');
      _comboEl.id = 'combo-display';
      _comboEl.className = 'combo-display';
      var card = document.querySelector('.quiz-card');
      if (card) card.appendChild(_comboEl);
    }
    return _comboEl;
  }

  function _comboHide() {
    var e = _comboGetEl();
    if (e) e.style.display = 'none';
  }

  function _comboShow(s) {
    var e = _comboGetEl();
    if (!e) return;
    if (_comboHideTimer) { clearTimeout(_comboHideTimer); _comboHideTimer = null; }
    e.style.display = 'block';
    e.style.animation = 'none';
    void e.offsetWidth;
    e.style.animation = '';
    e.textContent = '+' + s;
    e.className = 'combo-display';
    if (s >= 200) e.classList.add('combo-200');
    else if (s >= 100) e.classList.add('combo-100');
    else if (s >= 50) e.classList.add('combo-50');
    else e.classList.add('combo-30');
    _comboHideTimer = setTimeout(_comboHide, 2000);
  }

  // 事件驱动：被 judge.js 在 streak 变化时调用
  function onStreakChange(streak) {
    if (typeof streak !== 'number' || streak < 30) {
      _comboHide();
      return;
    }
    if (streak === _comboLastStreak) return;
    _comboLastStreak = streak;
    _comboShow(streak);
  }

  // ===== 文字 / 金光 / 掉落 =====
  function getComboText(streakCount) {
    if (streakCount >= 200) return 'Omnipotent!';
    if (streakCount >= 170) return 'Transcendent!';
    if (streakCount >= 140) return 'Godlike!';
    if (streakCount >= 110) return 'Unstoppable!';
    if (streakCount >= 80) return 'Legendary!';
    if (streakCount >= 50) return 'Marvelous!';
    if (streakCount >= 40) return 'Fabulous!';
    if (streakCount >= 30) return 'Unbelievable!';
    if (streakCount >= 20) return 'Awesome!';
    if (streakCount >= 10) return 'Perfect!';
    if (streakCount >= 3) return 'GOOD';
    return '';
  }

  function triggerPerfect() {
    var triggers = [3, 10, 20, 30, 40, 50, 80, 110, 140, 170, 200];
    var streak = window.S ? window.S.streak : 0;
    if (triggers.indexOf(streak) < 0) return;

    var text = getComboText(streak);
    if (!text) return;
    var p = document.createElement('div');
    p.className = 'perfect-text';
    p.textContent = text;
    document.body.appendChild(p);

    if (streak >= 30) {
      var card = document.querySelector('.quiz-card');
      if (card) {
        card.classList.remove('gold-glow');
        void card.offsetWidth;
        card.classList.add('gold-glow');
      }
      if (getComboSoundEnabled()) {
        if (streak >= 200) setTimeout(window.playOmnipotent, 200);
        else if (streak >= 170) setTimeout(window.playTranscendent, 200);
        else if (streak >= 140) setTimeout(window.playGodlike, 200);
        else if (streak >= 110) setTimeout(window.playUnstoppable, 200);
        else if (streak >= 80) setTimeout(window.playLegendary, 200);
        else if (streak >= 50) setTimeout(window.playMarvelous, 200);
        else if (streak >= 40) setTimeout(window.playFabulous, 200);
        else if (streak >= 30) setTimeout(window.playUnbelievable, 200);
      }
      setTimeout(function() {
        if (card) card.classList.remove('gold-glow');
        var components = document.querySelectorAll('.quiz-header, .quiz-card, #quiz-btns, .answer-feedback.show');
        components.forEach(function(el, i) {
          el.style.transition = 'none';
          el.classList.add('falling');
          el.style.animationDelay = (i * 0.08) + 's';
        });
        setTimeout(function() {
          components.forEach(function(el) {
            el.classList.remove('falling');
            el.style.transition = '';
            el.style.animationDelay = '';
          });
        }, 800);
      }, 800);
    } else if (streak >= 10) {
      var components2 = document.querySelectorAll('.quiz-header, .quiz-card, #quiz-btns, .answer-feedback.show');
      components2.forEach(function(el, i) {
        el.style.transition = 'none';
        el.classList.add('falling');
        el.style.animationDelay = (i * 0.08) + 's';
      });
      if (getComboSoundEnabled()) {
        if (streak >= 20) setTimeout(window.playAwesome, 200);
        else if (streak >= 10) setTimeout(window.playPerfect, 200);
      }
      setTimeout(function() {
        components2.forEach(function(el) {
          el.classList.remove('falling');
          el.style.transition = '';
          el.style.animationDelay = '';
        });
      }, 1500);
    } else {
      if (getComboSoundEnabled()) window.playGood();
    }

    if (streak < 30) {
      setTimeout(function() { p.remove(); }, 1500);
    } else {
      setTimeout(function() { p.remove(); }, 2000);
    }
  }

  function handleStreak() {
    if (getComboEffectsEnabled() === false) return;
    var streak = window.S ? window.S.streak : 0;
    if (streak >= 3) {
      if (streak < 30) {
        var card = document.querySelector('.quiz-card');
        if (card) {
          card.classList.remove('streak-glow');
          void card.offsetWidth;
          card.classList.add('streak-glow');
          setTimeout(function() { card.classList.remove('streak-glow'); }, 700);
        }
      }
      triggerPerfect();
    }
  }

  function debugPlayEffect(kind) {
    if (getComboEffectsEnabled() === false) return;
    var orig = window.S ? window.S.streak : 0;
    var map = { good: 3, perfect: 10, awesome: 20, unbelievable: 30, fabulous: 40, marvelous: 50, legendary: 80, unstoppable: 110, godlike: 140, transcendent: 170, omnipotent: 200 };
    var fakeStreak = map[kind] || orig;
    var text = getComboText(fakeStreak);
    if (text) {
      var p = document.createElement('div');
      p.className = 'perfect-text';
      p.textContent = text;
      document.body.appendChild(p);
    }
    if (fakeStreak >= 30) {
      var card = document.querySelector('.quiz-card');
      if (card) {
        card.classList.remove('gold-glow');
        void card.offsetWidth;
        card.classList.add('gold-glow');
      }
      setTimeout(function() {
        if (card) card.classList.remove('gold-glow');
        var components = document.querySelectorAll('.quiz-header, .quiz-card, #quiz-btns, .answer-feedback.show');
        components.forEach(function(el, i) {
          el.style.transition = 'none';
          el.classList.add('falling');
          el.style.animationDelay = (i * 0.08) + 's';
        });
        setTimeout(function() {
          components.forEach(function(el) {
            el.classList.remove('falling');
            el.style.transition = '';
            el.style.animationDelay = '';
          });
        }, 800);
      }, 800);
    } else if (fakeStreak >= 10) {
      var components2 = document.querySelectorAll('.quiz-header, .quiz-card, #quiz-btns, .answer-feedback.show');
      components2.forEach(function(el, i) {
        el.style.transition = 'none';
        el.classList.add('falling');
        el.style.animationDelay = (i * 0.08) + 's';
      });
      setTimeout(function() {
        components2.forEach(function(el) {
          el.classList.remove('falling');
          el.style.transition = '';
          el.style.animationDelay = '';
        });
      }, 1500);
    } else if (fakeStreak >= 3) {
      var card2 = document.querySelector('.quiz-card');
      if (card2) {
        card2.classList.remove('streak-glow');
        void card2.offsetWidth;
        card2.classList.add('streak-glow');
        setTimeout(function() { card2.classList.remove('streak-glow'); }, 700);
      }
    }
    setTimeout(function() {
      document.querySelectorAll('.perfect-text').forEach(function(el) { el.remove(); });
    }, fakeStreak >= 30 ? 2000 : 1500);
  }

  window.getComboEffectsEnabled = getComboEffectsEnabled;
  window.getComboSoundEnabled = getComboSoundEnabled;
  window.showComboSettings = showComboSettings;
  window.closeComboSettings = closeComboSettings;
  window.saveComboSettings = saveComboSettings;
  window.onStreakChange = onStreakChange;
  window.getComboText = getComboText;
  window.triggerPerfect = triggerPerfect;
  window.handleStreak = handleStreak;
  window.debugPlayEffect = debugPlayEffect;
})();
