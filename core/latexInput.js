// core/latexInput.js — 可视化 LaTeX 符号输入器
// 用法：window.initLatexInput(textareaEl, previewEl, opts)
// 功能：分类符号面板 + 模板插入 + 实时预览 + 撤销/重做
(function(){
  'use strict';

  // 符号库（按分类）
  var LATEX_SYMBOLS = {
    '基础': [
      { label: '+', code: '+' },
      { label: '−', code: '-' },
      { label: '×', code: '\\times' },
      { label: '÷', code: '\\div' },
      { label: '=', code: '=' },
      { label: '≠', code: '\\neq' },
      { label: '<', code: '<' },
      { label: '>', code: '>' },
      { label: '≤', code: '\\le' },
      { label: '≥', code: '\\ge' },
      { label: '±', code: '\\pm' },
      { label: '·', code: '\\cdot' },
      { label: '≈', code: '\\approx' },
      { label: '≡', code: '\\equiv' },
      { label: '%', code: '\\%' },
      { label: '°', code: '^\\circ' }
    ],
    '分数/根': [
      { label: 'a/b', code: '\\frac{}{}', cursor: 6, isTemplate: true },
      { label: 'x²', code: '^{2}' },
      { label: 'xⁿ', code: '^{}', cursor: 2, isTemplate: true },
      { label: 'xₙ', code: '_{}', cursor: 2, isTemplate: true },
      { label: '√x', code: '\\sqrt{}', cursor: 6, isTemplate: true },
      { label: 'ⁿ√x', code: '\\sqrt[]{}', cursor: 6, isTemplate: true },
      { label: 'x²ₙ', code: '_{}^{}', cursor: 2, isTemplate: true },
      { label: 'lim', code: '\\lim' }
    ],
    '上下标': [
      { label: 'aᵇ', code: '^{}', cursor: 2, isTemplate: true },
      { label: 'a_b', code: '_{}', cursor: 2, isTemplate: true },
      { label: 'aᵇ_c', code: '_{}^{}', cursor: 2, isTemplate: true }
    ],
    '希腊': [
      { label: 'α', code: '\\alpha' }, { label: 'β', code: '\\beta' },
      { label: 'γ', code: '\\gamma' }, { label: 'δ', code: '\\delta' },
      { label: 'ε', code: '\\epsilon' }, { label: 'ζ', code: '\\zeta' },
      { label: 'η', code: '\\eta' }, { label: 'θ', code: '\\theta' },
      { label: 'λ', code: '\\lambda' }, { label: 'μ', code: '\\mu' },
      { label: 'π', code: '\\pi' }, { label: 'ρ', code: '\\rho' },
      { label: 'σ', code: '\\sigma' }, { label: 'τ', code: '\\tau' },
      { label: 'φ', code: '\\phi' }, { label: 'ψ', code: '\\psi' },
      { label: 'ω', code: '\\omega' }, { label: 'Ω', code: '\\Omega' },
      { label: 'Δ', code: '\\Delta' }, { label: 'Σ', code: '\\Sigma' },
      { label: 'Π', code: '\\Pi' }, { label: 'Φ', code: '\\Phi' },
      { label: 'Ψ', code: '\\Psi' }, { label: 'Λ', code: '\\Lambda' },
      { label: 'Γ', code: '\\Gamma' }
    ],
    '关系': [
      { label: '∈', code: '\\in' }, { label: '∉', code: '\\notin' },
      { label: '⊂', code: '\\subset' }, { label: '⊃', code: '\\supset' },
      { label: '⊆', code: '\\subseteq' }, { label: '⊇', code: '\\supseteq' },
      { label: '∪', code: '\\cup' }, { label: '∩', code: '\\cap' },
      { label: '∅', code: '\\emptyset' }, { label: '∀', code: '\\forall' },
      { label: '∃', code: '\\exists' }, { label: '∞', code: '\\infty' }
    ],
    '求和/积': [
      { label: '∑', code: '\\sum' }, { label: '∏', code: '\\prod' },
      { label: '∫', code: '\\int' }, { label: '∮', code: '\\oint' },
      { label: '∂', code: '\\partial' }, { label: '∇', code: '\\nabla' },
      { label: '∬', code: '\\iint' }, { label: '∭', code: '\\iiint' }
    ],
    '箭头': [
      { label: '→', code: '\\to' }, { label: '←', code: '\\leftarrow' },
      { label: '↔', code: '\\leftrightarrow' },
      { label: '⇒', code: '\\Rightarrow' }, { label: '⇐', code: '\\Leftarrow' },
      { label: '⇔', code: '\\Leftrightarrow' }, { label: '↦', code: '\\mapsto' }
    ],
    '函数': [
      { label: 'sin', code: '\\sin' }, { label: 'cos', code: '\\cos' },
      { label: 'tan', code: '\\tan' },
      { label: 'arcsin', code: '\\arcsin' }, { label: 'arccos', code: '\\arccos' },
      { label: 'arctan', code: '\\arctan' },
      { label: 'log', code: '\\log' }, { label: 'ln', code: '\\ln' },
      { label: 'exp', code: '\\exp' },
      { label: 'max', code: '\\max' }, { label: 'min', code: '\\min' }
    ],
    '集合': [
      { label: 'ℝ', code: '\\mathbb{R}' }, { label: 'ℕ', code: '\\mathbb{N}' },
      { label: 'ℤ', code: '\\mathbb{Z}' }, { label: 'ℚ', code: '\\mathbb{Q}' },
      { label: 'ℂ', code: '\\mathbb{C}' }
    ],
    '结构': [
      { label: '{ }', code: '{}', cursor: 1, isTemplate: true },
      { label: '( )', code: '\\left(\\right)', cursor: 6, isTemplate: true },
      { label: '[ ]', code: '\\left[\\right]', cursor: 6, isTemplate: true },
      { label: 'x̄', code: '\\bar{}', cursor: 5, isTemplate: true },
      { label: 'x̂', code: '\\hat{}', cursor: 5, isTemplate: true },
      { label: 'x⃗', code: '\\vec{}', cursor: 5, isTemplate: true },
      { label: 'x̃', code: '\\tilde{}', cursor: 7, isTemplate: true },
      { label: '矩阵', code: '\\begin{pmatrix}\\\\\\end{pmatrix}', cursor: 15, isTemplate: true },
      { label: '方程组', code: '\\begin{cases}\\\\\\end{cases}', cursor: 14, isTemplate: true }
    ]
  };

  // 撤销/重做栈
  function createHistory(textarea) {
    var stack = [];
    var cursor = -1;
    function snapshot() {
      return { value: textarea.value, selStart: textarea.selectionStart, selEnd: textarea.selectionEnd };
    }
    function push() {
      var snap = snapshot();
      if (stack.length > 0 && stack[cursor].value === snap.value) return;
      stack = stack.slice(0, cursor + 1);
      stack.push(snap);
      if (stack.length > 50) stack.shift();
      cursor = stack.length - 1;
    }
    return {
      push: push,
      undo: function() {
        if (cursor <= 0) return;
        cursor--;
        var snap = stack[cursor];
        textarea.value = snap.value;
        textarea.setSelectionRange(snap.selStart, snap.selEnd);
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
      },
      redo: function() {
        if (cursor >= stack.length - 1) return;
        cursor++;
        var snap = stack[cursor];
        textarea.value = snap.value;
        textarea.setSelectionRange(snap.selStart, snap.selEnd);
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
      },
      reset: function() { stack = []; cursor = -1; push(); }
    };
  }

  // 插入符号到 textarea 当前光标位置
  function insertSymbol(textarea, sym, history) {
    var start = textarea.selectionStart;
    var end = textarea.selectionEnd;
    var val = textarea.value;
    var before = val.substring(0, start);
    var sel = val.substring(start, end);
    var after = val.substring(end);
    var code = sym.code;
    var newVal, newCursor;
    if (sym.isTemplate) {
      // 模板：插入完整代码，光标定位到第一个 {} 内
      newVal = before + code + after;
      newCursor = start + (sym.cursor || 0);
    } else {
      // 普通符号：替换选中文本
      if (sel) {
        newVal = before + code + after;
        newCursor = before.length + code.length;
      } else {
        newVal = before + code + after;
        newCursor = before.length + code.length;
      }
    }
    textarea.value = newVal;
    textarea.focus();
    textarea.setSelectionRange(newCursor, newCursor);
    history.push();
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  }

  // 渲染工具栏
  function renderToolbar(toolbar, textarea, history) {
    toolbar.innerHTML = '';
    toolbar.className = 'latex-input-toolbar';

    var tabBar = document.createElement('div');
    tabBar.className = 'latex-input-tabs';
    var contentArea = document.createElement('div');
    contentArea.className = 'latex-input-content';

    var currentTab = null;
    var firstTab = true;
    Object.keys(LATEX_SYMBOLS).forEach(function(cat) {
      var tab = document.createElement('div');
      tab.className = 'latex-input-tab' + (firstTab ? ' active' : '');
      tab.textContent = cat;
      tab.dataset.cat = cat;
      tab.onclick = function() {
        tabBar.querySelectorAll('.latex-input-tab').forEach(function(t) { t.classList.remove('active'); });
        tab.classList.add('active');
        renderCategory(cat);
      };
      tabBar.appendChild(tab);
      if (firstTab) {
        currentTab = cat;
        firstTab = false;
      }
    });

    function renderCategory(cat) {
      contentArea.innerHTML = '';
      var list = LATEX_SYMBOLS[cat] || [];
      list.forEach(function(sym) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'latex-symbol-btn';
        btn.textContent = sym.label;
        btn.title = sym.code;
        btn.onmousedown = function(e) { e.preventDefault(); }; // 防止 textarea 失焦
        btn.onclick = function() {
          insertSymbol(textarea, sym, history);
        };
        contentArea.appendChild(btn);
      });
    }

    // 撤销/重做按钮
    var undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.className = 'latex-input-history';
    undoBtn.textContent = '↶';
    undoBtn.title = '撤销 (Ctrl+Z)';
    undoBtn.onmousedown = function(e) { e.preventDefault(); };
    undoBtn.onclick = function() { history.undo(); };
    var redoBtn = document.createElement('button');
    redoBtn.type = 'button';
    redoBtn.className = 'latex-input-history';
    redoBtn.textContent = '↷';
    redoBtn.title = '重做 (Ctrl+Y)';
    redoBtn.onmousedown = function(e) { e.preventDefault(); };
    redoBtn.onclick = function() { history.redo(); };

    // 搜索框
    var searchInput = document.createElement('input');
    searchInput.type = 'text';
    searchInput.className = 'latex-input-search';
    searchInput.placeholder = '搜索符号...';
    searchInput.oninput = function() {
      var q = searchInput.value.toLowerCase().trim();
      if (!q) { renderCategory(tabBar.querySelector('.latex-input-tab.active').dataset.cat); return; }
      contentArea.innerHTML = '';
      var all = [];
      Object.keys(LATEX_SYMBOLS).forEach(function(cat) {
        LATEX_SYMBOLS[cat].forEach(function(s) {
          if (s.label.toLowerCase().indexOf(q) >= 0 || s.code.toLowerCase().indexOf(q) >= 0) {
            all.push(s);
          }
        });
      });
      all.forEach(function(sym) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'latex-symbol-btn';
        btn.textContent = sym.label;
        btn.title = sym.code;
        btn.onmousedown = function(e) { e.preventDefault(); };
        btn.onclick = function() { insertSymbol(textarea, sym, history); };
        contentArea.appendChild(btn);
      });
      if (all.length === 0) {
        contentArea.innerHTML = '<div class="latex-input-empty">无匹配符号</div>';
      }
    };

    var header = document.createElement('div');
    header.className = 'latex-input-header';
    header.appendChild(searchInput);
    header.appendChild(undoBtn);
    header.appendChild(redoBtn);
    header.appendChild(tabBar);

    toolbar.appendChild(header);
    toolbar.appendChild(contentArea);
    renderCategory(currentTab);
  }

  // 渲染预览
  function renderPreview(preview, text) {
    if (!preview) return;
    if (!text || !text.trim()) {
      preview.innerHTML = '<div class="latex-input-preview-empty">预览将显示在此</div>';
      return;
    }
    if (window.LatexReady && window.katex) {
      try {
        // 把字面 $ 转义为 \$，避免 KaTeX 当 math mode 切换符报错
        var safeText = String(text).replace(/\$/g, '\\$');
        preview.innerHTML = window.katex.renderToString(safeText, {
          displayMode: true,
          throwOnError: false,
          errorColor: '#cc0000'
        });
      } catch(e) {
        preview.innerHTML = '<div class="latex-input-preview-error">LaTeX 解析失败</div>';
      }
    } else {
      // 等待 ready
      preview.innerHTML = '<div class="latex-input-preview-wait">LaTeX 引擎加载中...</div>';
      if (window.whenLatexReady) {
        window.whenLatexReady(function() { renderPreview(preview, text); });
      }
    }
  }

  // 初始化：绑定 textarea + preview
  function initLatexInput(textarea, preview, opts) {
    if (!textarea) return null;
    if (textarea._latexInputInited) return textarea._latexInputInited;
    opts = opts || {};

    var container = document.createElement('div');
    container.className = 'latex-input-container';
    textarea.parentNode.insertBefore(container, textarea);
    container.appendChild(textarea);

    // 工具栏（输入框上方）
    var toolbar = document.createElement('div');
    if (opts.toolbar !== false) {
      container.insertBefore(toolbar, textarea);
      var history = createHistory(textarea);
      renderToolbar(toolbar, textarea, history);
      textarea._latexInputHistory = history;
      // 初始快照
      setTimeout(function() { history.reset(); }, 0);
    }

    // 预览（输入框下方）
    var previewEl = preview;
    if (opts.preview !== false) {
      if (!previewEl) {
        previewEl = document.createElement('div');
        previewEl.className = 'latex-input-preview';
        container.appendChild(previewEl);
      }
      textarea.addEventListener('input', function() {
        renderPreview(previewEl, textarea.value);
      });
      // 初始预览
      setTimeout(function() { renderPreview(previewEl, textarea.value); }, 0);
      // 监听 KaTeX 加载完成后再渲染
      if (window.whenLatexReady) {
        window.whenLatexReady(function() { renderPreview(previewEl, textarea.value); });
      }
    }

    // 快捷键
    textarea.addEventListener('keydown', function(e) {
      var ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        if (textarea._latexInputHistory) textarea._latexInputHistory.undo();
      } else if (ctrl && (e.key === 'y' || (e.shiftKey && e.key === 'Z'))) {
        e.preventDefault();
        if (textarea._latexInputHistory) textarea._latexInputHistory.redo();
      }
    });

    var result = { toolbar: toolbar, preview: previewEl, container: container, refreshPreview: function() { renderPreview(previewEl, textarea.value); } };
    textarea._latexInputInited = result;
    return result;
  }

  window.LATEX_SYMBOLS = LATEX_SYMBOLS;
  window.initLatexInput = initLatexInput;
  window.insertLatexSymbol = insertSymbol;
})();
