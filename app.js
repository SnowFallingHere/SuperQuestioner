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
    { file: 'data/text.json', name: '高数证明' }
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
  // 异步加载 KaTeX（用于 LaTeX 公式渲染）
  if (typeof window.loadKatexAsync === 'function') {
    window.loadKatexAsync();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', window.init);
  } else {
    window.init();
  }
})();
