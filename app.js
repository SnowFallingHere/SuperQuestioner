// app.js — 集成入口 + 题库/难度/题型配置
// 启动应用：在 DOM 就绪后调用 window.init（由 core/init.js 暴露）
// 题库列表可在此处直接增删
(function(){
  'use strict';

  // ====== 题库配置（在此增删题库） ======
  window.QUIZ_SOURCES = [
    { file: 'data/Marxism.json', name: '马克思主义基本原理' },
    { file: 'data/Statistic.json', name: '统计学' },
    { file: 'data/Excel.json', name: 'Excel' },
    { file: 'data/IndustryEnglish.json', name: '行业英语' },
    { file: 'data/text.json', name: '测试' },
    {file: 'data/CleanVis.json', name: '数据清洗与可视化', wiki: 'data/CleanVis.wiki.json'},
    {file: 'data/CBB.json', name: '跨境电商'},
    // { file: 'math.json', name: '高等数学' },
    // { file: 'history.json', name: '历史' },
    // { file: 'geography.json', name: '地理' },
  ];

  // ====== 难度配置 ======
  window.DIFFICULTIES = ['easy','medium','hard','unknown'];
  window.DIFF_LABELS = { easy:'易', medium:'中', hard:'难', unknown:'未知' };

  // ====== 题型配置 ======
  window.TYPE_LABELS = { single_choice:'单选', multiple_choice:'多选', true_false:'判断', calculation:'计算', subjective:'主观' };

  // ====== 启动应用 ======
  // 键盘可达性：页面大量使用 <div onclick>，原先生效范围只限鼠标/触摸。
  // 这里统一补 role/tabindex，并让 Enter / Space 触发点击，配合 CSS :focus-visible 显示焦点环。
  var NATIVE_INTERACTIVE = /^(BUTTON|A|INPUT|TEXTAREA|SELECT|SUMMARY)$/;

  function markInteractive(root) {
    var scope = root && root.querySelectorAll ? root : document;
    var list = scope.querySelectorAll('[onclick]');
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (NATIVE_INTERACTIVE.test(el.tagName)) continue;
      if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
      if (!el.hasAttribute('role')) el.setAttribute('role', 'button');
    }
  }

  function setupA11y() {
    markInteractive(document);

    document.addEventListener('keydown', function(e) {
      if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
      var el = e.target && e.target.closest ? e.target.closest('[onclick]') : null;
      if (!el || NATIVE_INTERACTIVE.test(el.tagName)) return;
      e.preventDefault();
      el.click();
    });

    // 动态渲染的卡片/选项也要补上
    if (window.MutationObserver) {
      var pending = false;
      var observer = new MutationObserver(function() {
        if (pending) return;
        pending = true;
        requestAnimationFrame(function() {
          pending = false;
          markInteractive(document);
        });
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

  // 异步加载 KaTeX（用于 LaTeX 公式渲染）
  if (typeof window.loadKatexAsync === 'function') {
    window.loadKatexAsync();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
      setupA11y();
      window.init();
    });
  } else {
    setupA11y();
    window.init();
  }
})();
