// core/navigation.js — 页面切换
(function(){
  'use strict';

  var PAGES = ['page-home','page-config','page-challenge-config','page-quiz','page-result','page-wrong-review','page-wrongbook','page-preview-config','page-preview','page-datatask'];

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

  // 结果页由 core/result.js 的 showResult 负责（此处不再重复实现，
  // 之前两份同名函数靠 script 顺序互相覆盖）

  window.PAGES = PAGES;
  window.show = show;
  window.showHome = showHome;
})();
