// core/navigation.js — 页面切换
(function(){
  'use strict';

  var PAGES = ['page-home','page-config','page-challenge-config','page-quiz','page-result','page-wrong-review','page-wrongbook','page-preview-config','page-preview'];

  function show(id) {
    PAGES.forEach(function(p){
      var el = document.getElementById(p);
      if (el) el.classList.toggle('hidden', p !== id);
    });
  }

  function showHome() {
    if (window.S.timerInterval) clearInterval(window.S.timerInterval);
    show('page-home');
    if (typeof window.renderSourceSelector === 'function') window.renderSourceSelector();
  }

  function showResult() {
    if (window.S.autoNextTimeout) clearTimeout(window.S.autoNextTimeout);
    if (window.S.timerInterval) clearInterval(window.S.timerInterval);
    if (typeof window.clearPerQuestionTimer === 'function') window.clearPerQuestionTimer();
    if (window.S.mode === 'infinite' && typeof window.saveInfiniteProgress === 'function') window.saveInfiniteProgress();
    show('page-result');
  }

  window.PAGES = PAGES;
  window.show = show;
  window.showHome = showHome;
  window.showResult = showResult;
})();
