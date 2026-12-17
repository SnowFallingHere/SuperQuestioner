// core/init.js — 主初始化入口
// 负责：题库加载、错题本渲染、调试入口注册、模式开关初始化、主题初始化
(function(){
  'use strict';

  // 题目来源选择
  function loadSourceSelection() {
    try {
      var raw = localStorage.getItem('sourceSelection');
      if (raw) {
        var data = JSON.parse(raw);
        Object.keys(data).forEach(function(k){ window.S.sourceSelection[k] = data[k]; });
      }
    } catch(e) {}
    // 确保所有 source 都有记录
    (window.QUIZ_SOURCES || []).forEach(function(s){
      if (window.S.sourceSelection[s.name] === undefined) window.S.sourceSelection[s.name] = true;
    });
  }

  // 渲染选择题库
  function renderSourceSelector() {
    var area = document.getElementById('source-area');
    if (!area) return;

    var html = '<div class="source-section"><h3>选择题库</h3><div class="source-chips">';
    (window.QUIZ_SOURCES || []).forEach(function(s, i){
      var all = window.S.sourceData[s.name] || [];
      var count = window.S._subjectivePending ? all.filter(function(q){ return q.type !== 'subjective'; }).length : all.length;
      var active = window.S.sourceSelection[s.name] !== false ? ' active' : '';
      html += '<div class="source-chip' + active + '" data-idx="'+i+'" data-type="source" onclick="toggleSource(this)">' +
        s.name + '<span class="count">(' + count + '题)</span></div>';
    });
    html += '</div></div>';
    area.innerHTML = html;

    // 渲染错题本区域
    renderWrongBookChips();

    var modeArea = document.getElementById('mode-area');
    if (modeArea) modeArea.classList.remove('hidden');
    if (typeof window.updateActiveQuestions === 'function') window.updateActiveQuestions();
  }

  // 渲染错题本列表
  function renderWrongBookChips() {
    var area = document.getElementById('wrongbook-area');
    if (!area) return;

    var ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) { return ESC_MAP[c]; }); }
    // 拼进 onclick 的字符串需要额外处理引号与反斜杠
    function escJs(s) { return String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'"); }

    var html = '';
    Object.keys(window.S.wrongBooks).forEach(function(id){
      var wb = window.S.wrongBooks[id];
      if (!wb || typeof wb !== 'object' || !wb.temp || !wb.long) return;
      var tempCount = Object.keys(wb.temp).length;
      var longCount = Object.keys(wb.long).length;
      var totalCount = tempCount + longCount;
      var chipClass = totalCount > 0 ? 'source-chip wb-chip green active' : 'source-chip wb-chip';
      html += '<div class="' + chipClass + '" data-wb-id="' + esc(id) + '" onclick="openWrongBook(\'' + escJs(id) + '\')">' +
        esc(wb.name) + '<span class="wb-count">(' + totalCount + '题)</span>' +
        '<span class="count-detail">暂' + tempCount + '/长' + longCount + '</span>' +
        '<span class="wb-actions" onclick="event.stopPropagation()">' +
        '<span class="wb-action-icon" onclick="renameWrongBookPrompt(\'' + escJs(id) + '\')" title="重命名">✏️</span>' +
        '<span class="wb-action-icon" onclick="deleteWrongBookPrompt(\'' + escJs(id) + '\')" title="删除">🗑️</span>' +
        '</span></div>';
    });
    // 添加新建按钮
    html += '<div class="wb-add-btn" data-action="create-wb" title="新建错题本">+</div>';

    var chipsEl = document.getElementById('wrongbook-chips');
    if (chipsEl) chipsEl.innerHTML = html;
    area.classList.remove('hidden');
    if (typeof window.refreshWrongBookHome === 'function') window.refreshWrongBookHome();

    // 为错题本卡片添加长按事件（移动端）
    setupWBChipLongPress();

    // 使用事件委托处理按钮点击
    setupWBChipClickHandlers();
  }

  // 使用事件委托处理错题本按钮点击
  function setupWBChipClickHandlers() {
    var container = document.getElementById('wrongbook-chips');
    if (!container) return;

    container.addEventListener('click', function(e){
      // 新建按钮
      var addBtn = e.target.closest('[data-action="create-wb"]');
      if (addBtn) {
        e.stopPropagation();
        if (typeof window.createWrongBookPrompt === 'function') window.createWrongBookPrompt();
        return;
      }
      // 重命名按钮
      var renameBtn = e.target.closest('.wb-action-icon[title="重命名"]');
      if (renameBtn) {
        e.stopPropagation();
        var chip = renameBtn.closest('.wb-chip');
        if (chip && chip.dataset.wbId && typeof window.renameWrongBookPrompt === 'function') {
          window.renameWrongBookPrompt(chip.dataset.wbId);
        }
        return;
      }
      // 删除按钮
      var deleteBtn = e.target.closest('.wb-action-icon[title="删除"]');
      if (deleteBtn) {
        e.stopPropagation();
        var chip2 = deleteBtn.closest('.wb-chip');
        if (chip2 && chip2.dataset.wbId && typeof window.deleteWrongBookPrompt === 'function') {
          window.deleteWrongBookPrompt(chip2.dataset.wbId);
        }
        return;
      }
    });
  }

  // 为错题本卡片设置长按事件（移动端）
  function setupWBChipLongPress() {
    var chips = document.querySelectorAll('.wb-chip[data-wb-id]');
    var longPressTimer = null;
    var isLongPress = false;
    var activeChip = null;

    chips.forEach(function(chip){
      var wbId = chip.dataset.wbId;

      chip.addEventListener('touchstart', function(e){
        isLongPress = false;
        activeChip = chip;
        longPressTimer = setTimeout(function(){
          isLongPress = true;
          if (typeof window.showWBChipMobileMenu === 'function') {
            window.showWBChipMobileMenu(chip, wbId, e.touches[0].clientX, e.touches[0].clientY);
          }
        }, 500);
      }, { passive: true });

      chip.addEventListener('touchend', function(e){
        if (longPressTimer) clearTimeout(longPressTimer);
        if (isLongPress) e.preventDefault();
        isLongPress = false;
        activeChip = null;
      });

      chip.addEventListener('touchmove', function(){
        if (longPressTimer) clearTimeout(longPressTimer);
        isLongPress = false;
      }, { passive: true });

      chip.addEventListener('touchcancel', function(){
        if (longPressTimer) clearTimeout(longPressTimer);
        isLongPress = false;
        activeChip = null;
      });

      chip.addEventListener('contextmenu', function(e){
        e.preventDefault();
        if (typeof window.showWBChipMobileMenu === 'function') {
          window.showWBChipMobileMenu(chip, wbId, e.clientX, e.clientY);
        }
      });
    });
  }

  // 异步加载题库数据（单个题库失败不影响其他题库）
  function loadQuizDataAsync() {
    var sources = window.QUIZ_SOURCES || [];
    var failed = [];
    Promise.all(sources.map(function(s) {
      return fetch(s.file).then(function(r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).then(function(data) {
        return { source: s, data: data };
      }).catch(function(e) {
        failed.push(s.name + '（' + (e && e.message ? e.message : '加载失败') + '）');
        return null;
      });
    })).then(function(results) {
      results.forEach(function(item) {
        if (!item) return;
        var name = item.source.name;
        var data = item.data;
        // 兼容两种格式：直接的 questions 数组 或 {name, questions: [...]} 包装
        var questions = data;
        if (data && !Array.isArray(data) && Array.isArray(data.questions)) {
          questions = data.questions;
        } else if (data && !Array.isArray(data) && data.question) {
          // 兼容单题对象格式（如 text.json）：{sequence, chapter, type, question, ...}
          questions = [data];
        }
        if (!Array.isArray(questions)) {
          console.warn('题库格式无效（不是数组）:', name, data);
          failed.push(name + '（格式无效）');
          questions = [];
        }
        questions.forEach(function(q) {
          if (typeof window.normalize === 'function') window.normalize(q, name);
        });
        window.S.sourceData[name] = questions;
        if (item.source.wiki) {
          fetch(item.source.wiki).then(function(r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
          }).then(function(wiki) {
            window.S.sourceWikis = window.S.sourceWikis || {};
            window.S.sourceWikis[name] = wiki;
            if (typeof window.updatePreviewWikiButton === 'function') window.updatePreviewWikiButton();
          }).catch(function() {});
        }
      });

      if (failed.length > 0) console.warn('以下题库未加载成功:', failed.join('；'));

      // 聚合到 S.allQuestions（兼容 window.ALL_QUESTIONS getter）
      window.S.allQuestions = [];
      Object.keys(window.S.sourceData).forEach(function(k) {
        window.S.allQuestions = window.S.allQuestions.concat(window.S.sourceData[k] || []);
      });

      if (window.S.allQuestions.length === 0) {
        var srcEl = document.getElementById('source-area');
        if (srcEl) {
          srcEl.innerHTML = '<div class="loading">题库加载失败：' + (failed.join('；') || '没有可用的题库文件') + '</div>';
        }
        return;
      }

      renderSourceSelector();
      if (typeof window.updateActiveQuestions === 'function') window.updateActiveQuestions();

      // 异步加载 segmentit.js（不阻塞页面渲染）
      if (typeof window.loadSegmentitAsync === 'function') window.loadSegmentitAsync();
    }).catch(function(e) {
      console.error('加载题库失败:', e);
      var src = document.getElementById('source-area');
      if (src) src.innerHTML = '<div class="loading">加载题库失败：' + e.message + '</div>';
    });
  }

  // 主题切换与主题初始化统一由 core/render.js 提供（loadTheme 时同时写入 window）

  // 主初始化入口
  async function init() {
    try {
      var sourceArea = document.getElementById('source-area');
      if (sourceArea) {
        sourceArea.innerHTML = '<div class="source-section"><h3>选择题库</h3><div class="source-chips"><div class="loading">加载中...</div></div></div>';
      }

      // 加载自定义难度
      try {
        var saved = localStorage.getItem('customDifficulty');
        if (saved) window.S.customDifficulty = JSON.parse(saved) || {};
      } catch(e) {}

      // 加载错题本
      var savedBooks = localStorage.getItem('wrongBooks');
      if (savedBooks) {
        try {
          window.S.wrongBooks = JSON.parse(savedBooks);
          Object.keys(window.S.wrongBooks).forEach(function(id){
            var wb = window.S.wrongBooks[id];
            if (!wb || typeof wb !== 'object') {
              delete window.S.wrongBooks[id];
            } else {
              if (!wb.name) wb.name = '未命名错题本';
              if (!wb.temp) wb.temp = {};
              if (!wb.long) wb.long = {};
              if (!wb.notes) wb.notes = {};
            }
          });
        } catch(e) {
          window.S.wrongBooks = {};
        }
      } else {
        if (typeof window.migrateWrongBooks === 'function') window.migrateWrongBooks();
      }
      // 确保至少有一个错题本
      if (Object.keys(window.S.wrongBooks).length === 0) {
        window.S.wrongBooks['default'] = { name: '默认错题本', temp: {}, long: {}, notes: {} };
        if (typeof window.saveWrongBooks === 'function') window.saveWrongBooks();
      }
      // 初始化错题本 Proxy（让 window.wrongBookTemp/Long/Notes 可用）
      if (typeof window.initWrongBookProxies === 'function') window.initWrongBookProxies();

      // 迁移旧版 notes 数据
      try {
        var savedNotes = localStorage.getItem('wrongBookNotes');
        if (savedNotes) {
          var oldNotes = JSON.parse(savedNotes);
          if (window.S.wrongBooks['default']) {
            Object.assign(window.S.wrongBooks['default'].notes, oldNotes);
            if (typeof window.saveWrongBooks === 'function') window.saveWrongBooks();
          }
          localStorage.removeItem('wrongBookNotes');
        }
      } catch(e) {}

      // 连击设置迁移
      if (typeof window.getComboEffectsEnabled === 'function') {
        window.S.effectsEnabled = window.getComboEffectsEnabled();
        try { localStorage.setItem('effectsEnabled', String(window.S.effectsEnabled)); } catch(e) {}
      }
      try {
        if (localStorage.getItem('comboEffectsEnabled') === null && localStorage.getItem('effectsEnabled') !== null) {
          localStorage.setItem('comboEffectsEnabled', localStorage.getItem('effectsEnabled'));
        }
        if (localStorage.getItem('comboSoundEnabled') === null) {
          localStorage.setItem('comboSoundEnabled', 'true');
        }
      } catch(e) {}

      // 迁移旧版 wrongBook 到 temp
      try {
        var savedOld = localStorage.getItem('wrongBook');
        if (savedOld) {
          var old = JSON.parse(savedOld);
          if (typeof window.wrongBookTemp !== 'undefined') Object.assign(window.wrongBookTemp, old);
          try { localStorage.setItem('wrongBookTemp', JSON.stringify(window.wrongBookTemp)); } catch(e) {}
          localStorage.removeItem('wrongBook');
        }
      } catch(e) {}

      // 清理旧版 quizHistory
      try { localStorage.removeItem('quizHistory'); } catch(e) {}

      // 初始化目标错题本
      try {
        var savedSelectedWB = localStorage.getItem('selectedWBForRedo');
        if (savedSelectedWB && window.S.wrongBooks[savedSelectedWB]) {
          window.S.targetWrongBookId = savedSelectedWB;
        } else if (typeof window.getDefaultWrongBookId === 'function') {
          window.S.targetWrongBookId = window.getDefaultWrongBookId();
        }
      } catch(e) {}

      // 先渲染错题本（不依赖题库数据）
      renderWrongBookChips();
      if (typeof window.updateWrongBookCardText === 'function') window.updateWrongBookCardText();

      // 初始化闯关模式开关
      try {
        var savedChallengeSubjective = localStorage.getItem('challengeIncludeSubjective');
        if (savedChallengeSubjective !== null) {
          var checkbox = document.getElementById('challenge-include-subjective');
          if (checkbox) checkbox.checked = savedChallengeSubjective === 'true';
        }
      } catch(e) {}
      // 初始化无限模式开关
      try {
        var savedInfiniteSubjective = localStorage.getItem('infiniteIncludeSubjective');
        if (savedInfiniteSubjective !== null) {
          var checkbox2 = document.getElementById('infinite-include-subjective');
          if (checkbox2) checkbox2.checked = savedInfiniteSubjective === 'true';
        }
      } catch(e) {}

      // 加载 source 选择
      loadSourceSelection();

      // 异步加载题库数据（不阻塞UI）
      loadQuizDataAsync();

      // 注册调试入口
      if (typeof window.initDebugTrigger === 'function') window.initDebugTrigger();
    } catch(e) {
      console.error('Init error:', e);
      var src = document.getElementById('source-area');
      if (src) src.innerHTML = '<div class="loading">加载失败：' + e.message + '<br>请按 F12 查看控制台详情</div>';
    }
  }

  window.loadSourceSelection = loadSourceSelection;
  window.renderSourceSelector = renderSourceSelector;
  window.renderWrongBookChips = renderWrongBookChips;
  window.setupWBChipClickHandlers = setupWBChipClickHandlers;
  window.setupWBChipLongPress = setupWBChipLongPress;
  window.loadQuizDataAsync = loadQuizDataAsync;
  window.init = init;
})();
