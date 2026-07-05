// core/latex.js — KaTeX 异步加载 + LaTeX 公式渲染
// 用法：
//   - 启动时调用 window.loadKatexAsync()（由 app.js 自动调用）
//   - 渲染时调用 window.renderLatex(el) 或 window.renderLatexIn(el)
(function(){
  'use strict';

  // 标志位
  window.LatexReady = false;
  window.LatexLoading = false;
  window.LatexCallbacks = [];

  // 异步加载 KaTeX
  function loadKatexAsync() {
    if (window.LatexReady || window.LatexLoading) return;
    window.LatexLoading = true;
    showLatexToast('LaTeX 引擎加载中…');

    // 注入 CSS
    if (!document.querySelector('link[data-katex]')) {
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = 'assets/lib/katex.min.css';
      link.setAttribute('data-katex', '1');
      document.head.appendChild(link);
    }

    // 注入 JS
    if (window.katex) {
      window.LatexReady = true;
      window.LatexLoading = false;
      fireReady();
      return;
    }
    var script = document.createElement('script');
    script.src = 'assets/lib/katex.min.js';
    script.async = true;
    script.setAttribute('data-katex', '1');
    script.onload = function(){
      window.LatexReady = true;
      window.LatexLoading = false;
      showLatexToast('LaTeX 引擎已加载');
      fireReady();
    };
    script.onerror = function(){
      window.LatexLoading = false;
      console.warn('KaTeX 加载失败，LaTeX 公式将降级为原文显示');
      showLatexToast('LaTeX 加载失败（将降级显示）');
    };
    document.head.appendChild(script);
  }

  function fireReady() {
    var cbs = window.LatexCallbacks.slice();
    window.LatexCallbacks = [];
    cbs.forEach(function(cb){
      try { cb(); } catch(e) { console.error(e); }
    });
  }

  // 等待 ready
  function whenReady(cb) {
    if (window.LatexReady) { cb(); return; }
    window.LatexCallbacks.push(cb);
  }

  // 转义 HTML 字符（保留 LaTeX 字符）
  function escapeHtml(s) {
    s = (s == null ? '' : String(s));
    return s.replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
  }

  // 浮动提示：参照 segmentit.js 的 showSegmentitToast
  function showLatexToast(msg) {
    try {
      var el = document.createElement('div');
      el.textContent = msg;
      el.style.cssText = 'position:fixed;top:8px;left:50%;transform:translateX(-50%);' +
        'color:#999;font-size:12px;z-index:9999;transition:opacity 1s;pointer-events:none;' +
        'background:rgba(255,255,255,0.85);padding:4px 12px;border-radius:4px;' +
        'box-shadow:0 1px 4px rgba(0,0,0,0.1);';
      document.body.appendChild(el);
      setTimeout(function(){ el.style.opacity = '0'; setTimeout(function(){ el.remove(); }, 1200); }, 2000);
    } catch (e) { /* 静默 */ }
  }
  window.showLatexToast = showLatexToast;

  // 解析 LaTeX 段落：将文本拆分为 [text, latex, text, latex, ...]
  // 支持 $...$ （行内）和 $$...$$ （独占）
  // 健壮性：
  // 1. 自动补全未闭合的 $（如 "$x = 1" 缺右 $，自动当作 latex "x = 1" 处理）
  // 2. 保护连续下划线（如 _______）不被 KaTeX 解析报错
  // 3. 美元金额格式（$9 trillion）不当作 LaTeX 处理
  function parseLatexSegments(text) {
    if (!text) return [{ type: 'text', content: '' }];
    
    // 预处理1：保护美元金额格式（$后面是数字或空格+数字）
    // 将 $9、$ 9 等替换为临时占位符，避免被当作 LaTeX
    var dollarAmountMap = {};
    var protectedText = text.replace(/\$(\s?\d+)/g, function(match) {
      var key = 'DOLLARAMOUNT' + Object.keys(dollarAmountMap).length;
      dollarAmountMap[key] = match;
      return key;
    });
    
    // 预处理2：保护连续下划线（至少 3 个）
    var underscoreMap = {};
    protectedText = protectedText.replace(/_{3,}/g, function(match) {
      var key = 'UNDERSCOREPH' + Object.keys(underscoreMap).length;
      underscoreMap[key] = match;
      return key;
    });
    // 预处理：如果 $ 数量是奇数（未闭合），自动在末尾补一个 $
    // 不用 lookbehind 以兼容老浏览器：手动数 $
    var dollarCount = 0;
    for (var k = 0; k < protectedText.length; k++) {
      if (protectedText[k] === '$' && protectedText[k-1] !== '\\') dollarCount++;
    }
    if (dollarCount % 2 === 1) protectedText = protectedText + '$';
    var segments = [];
    var i = 0;
    var n = protectedText.length;
    while (i < n) {
      // 优先匹配 $$...$$ 块级
      if (protectedText[i] === '$' && protectedText[i+1] === '$') {
        var endBlock = protectedText.indexOf('$$', i + 2);
        if (endBlock > i + 2) {
          var latexContent = protectedText.substring(i + 2, endBlock);
          // LaTeX 内容中的占位符需要恢复为下划线（但 LaTeX 渲染时可能报错，这里保留占位符让用户看到错误）
          segments.push({ type: 'latex', display: true, content: latexContent });
          i = endBlock + 2;
          continue;
        }
      }
      // 行内 $...$
      if (protectedText[i] === '$') {
        // 跳过转义 \$
        if (i > 0 && protectedText[i-1] === '\\') {
          // 当作普通字符
        } else {
          var endInline = -1;
          var j = i + 1;
          while (j < n) {
            if (protectedText[j] === '\\') { j += 2; continue; }
            if (protectedText[j] === '$') { endInline = j; break; }
            j++;
          }
          if (endInline > i + 1) {
            var latexContent = protectedText.substring(i + 1, endInline);
            segments.push({ type: 'latex', display: false, content: latexContent });
            i = endInline + 1;
            continue;
          }
        }
      }
      // 普通文本，累加到下一个 $
      var nextDollar = protectedText.indexOf('$', i + 1);
      if (nextDollar < 0) {
        segments.push({ type: 'text', content: protectedText.substring(i) });
        i = n;
      } else {
        segments.push({ type: 'text', content: protectedText.substring(i, nextDollar) });
        i = nextDollar;
      }
    }
    // 恢复占位符：遍历所有 text 类型的 segment，将占位符替换回原始内容
    segments.forEach(function(seg) {
      if (seg.type === 'text' && seg.content) {
        // 恢复下划线
        Object.keys(underscoreMap).forEach(function(key) {
          seg.content = seg.content.replace(key, underscoreMap[key]);
        });
        // 恢复美元金额
        Object.keys(dollarAmountMap).forEach(function(key) {
          seg.content = seg.content.replace(key, dollarAmountMap[key]);
        });
      }
    });
    return segments;
  }

  // 渲染指定 DOM 元素内的 LaTeX 公式（DOM 节点遍历版）
  // - text 节点：扫描 $...$，替换为 katex 渲染结果
  // - element 节点：保留（KaTeX 自身、preview-answer-tag 等）
  // 用法：window.renderLatex(element)
  function renderLatex(el) {
    if (!el) return;
    if (el.classList.contains('latex-rendered') || el.classList.contains('latex-skipped')) return;

    // 处理 data-latex-raw：
    // 如果元素已经有子元素（如填空题的 HTML 内容），跳过 raw 追加避免重复
    // 如果元素无子节点且已有 raw，用 raw 填充
    // 如果无 raw，用 textContent 设置 raw
    if (!el.getAttribute('data-latex-raw')) {
      el.setAttribute('data-latex-raw', el.textContent);
    }
    // 如果元素已有子元素（如填空题预渲染的 HTML），不追加 raw
    var hasChildElement = false;
    for (var ci = 0; ci < el.childNodes.length; ci++) {
      if (el.childNodes[ci].nodeType === 1) { hasChildElement = true; break; }
    }
    if (!hasChildElement) {
      // 无子元素时，检查是否有文本节点，没有则用 raw 填充
      var hasTextNode = false;
      for (var i = 0; i < el.childNodes.length; i++) {
        if (el.childNodes[i].nodeType === 3 && (el.childNodes[i].nodeValue || '').trim() !== '') {
          hasTextNode = true; break;
        }
      }
      if (!hasTextNode) {
        var raw = el.getAttribute('data-latex-raw');
        if (raw) el.appendChild(document.createTextNode(raw));
      }
    }

    if (!window.LatexReady) {
      whenReady(function(){ renderLatex(el); });
      return;
    }

    var changed = renderLatexInElement(el);
    if (changed) el.classList.add('latex-rendered');
  }

  // 递归遍历 el 的子节点，处理 text 节点中的 $...$
  // 返回 true 表示有修改
  function renderLatexInElement(el) {
    var anyChanged = false;
    // 复制子节点列表（避免遍历时修改）
    var children = Array.prototype.slice.call(el.childNodes);
    children.forEach(function(node) {
      if (node.nodeType === 3) {  // text 节点
        var text = node.nodeValue || '';
        if (text.indexOf('$') < 0 && text.indexOf('\\') < 0) return;
        var newHtml = renderLatexString(text);
        if (newHtml !== null) {
          // 替换 text 节点为多个节点
          var tmp = document.createElement('span');
          tmp.innerHTML = newHtml;
          var parent = node.parentNode;
          while (tmp.firstChild) parent.insertBefore(tmp.firstChild, node);
          parent.removeChild(node);
          anyChanged = true;
        }
      } else if (node.nodeType === 1) {  // element 节点
        // 跳过已渲染的 KaTeX
        if (node.classList && (node.classList.contains('katex') || node.classList.contains('katex-mathml'))) return;
        // 跳过 script/style
        var tn = (node.tagName || '').toLowerCase();
        if (tn === 'script' || tn === 'style') return;
        if (renderLatexInElement(node)) anyChanged = true;
      }
    });
    return anyChanged;
  }

  // 字符串版渲染：返回 HTML 字符串（用于 text 节点替换）
  // 返回 null 表示没有 $...$ 段
  function renderLatexString(text) {
    if (!text) return null;
    var segments = parseLatexSegments(text);
    var hasLatex = false;
    var html = '';
    segments.forEach(function(seg) {
      if (seg.type === 'text') {
        html += escapeHtml(seg.content);
      } else {
        hasLatex = true;
        try {
          html += window.katex.renderToString(seg.content, {
            displayMode: !!seg.display,
            throwOnError: false,
            errorColor: '#cc0000'
          });
        } catch(e) {
          html += '<span class="latex-error" style="color:#cc0000">' + escapeHtml(seg.content) + '</span>';
        }
      }
    });
    return hasLatex ? html : null;
  }

  // 渲染并替换纯文本（无 HTML）
  function renderLatexText(text) {
    if (!text) return '';
    if (!window.LatexReady) return escapeHtml(text);
    var segments = parseLatexSegments(text);
    var out = '';
    segments.forEach(function(seg){
      if (seg.type === 'text') {
        out += escapeHtml(seg.content);
      } else {
        try {
          out += window.katex.renderToString(seg.content, {
            displayMode: !!seg.display,
            throwOnError: false,
            errorColor: '#cc0000'
          });
        } catch(e) {
          out += '<span class="latex-error" style="color:#cc0000">' + escapeHtml(seg.content) + '</span>';
        }
      }
    });
    return out;
  }

  // 将 LaTeX 渲染到指定容器（输入是 raw text）
  function renderLatexTo(container, text) {
    if (!container) return;
    if (!window.LatexReady) {
      whenReady(function(){ renderLatexTo(container, text); });
      return;
    }
    container.innerHTML = renderLatexText(text);
  }

  // 立即强制渲染（无论是否 ready）
  function forceRenderLatex(el) {
    if (!el) return;
    var raw = el.getAttribute('data-latex-raw');
    if (raw == null) raw = el.innerHTML;
    if (window.LatexReady) {
      renderLatex(el);
    } else {
      el.setAttribute('data-latex-raw', raw);
      whenReady(function(){ renderLatex(el); });
    }
  }

  window.loadKatexAsync = loadKatexAsync;
  window.whenLatexReady = whenReady;
  window.renderLatex = renderLatex;
  window.renderLatexText = renderLatexText;
  window.renderLatexTo = renderLatexTo;
  window.forceRenderLatex = forceRenderLatex;
  window.parseLatexSegments = parseLatexSegments;
  window.latexEscapeHtml = escapeHtml;

  // 扫描容器内所有 .question-text / .latex-host 元素并应用 LaTeX 渲染
  // 模式（通过 data-latex-mode）：
  //   'mix'（默认）— 按 $...$ 分割混排（推荐）
  //   'whole' — 整段当作一个 LaTeX 表达式（块级）
  function latexizeAll(root) {
    if (!root) root = document;
    // 扫描：题干、步骤答案、选项、TF 按钮
    var sels = root.querySelectorAll ? Array.prototype.slice.call(root.querySelectorAll('.question-text, .latex-host, .option, .tf-btn, .review-option, .preview-options > *, .wrong-sel, .correct-ans, .wrong-item-ans-inline > *, .detail-q, .detail-opt, .wb-ans, .wb-ans-inline, .wb-correct')) : [];
    // root 自身如果匹配也要处理（querySelectorAll 不含 root 自身）
    if (root.nodeType === 1 && root.matches && root.matches('.question-text, .latex-host, .wrong-sel, .correct-ans, .wrong-item-ans-inline, .detail-q, .detail-opt, .wb-ans, .wb-ans-inline, .wb-correct') && sels.indexOf(root) < 0) {
      sels.unshift(root);
    }
    sels.forEach(function(el) {
      if (el.classList.contains('latex-rendered') || el.classList.contains('latex-skipped')) return;
      var mode = el.getAttribute('data-latex-mode') || 'mix';
      // 选项/TF/回顾元素：如果已有 data-latex-raw 就不重写
      var raw = el.getAttribute('data-latex-raw');
      if (raw == null) {
        // 从 textContent 提取 raw（去除前导的 "A. " 这种标签）
        raw = el.textContent || '';
        // 保存 raw
        el.setAttribute('data-latex-raw', raw);
      }
      if (raw.indexOf('$') < 0 && raw.indexOf('\\') < 0) {
        // 元素内可能为空（raw 来自 data-latex-raw），需回填文本以保证可见
        if (!el.textContent) el.textContent = raw;
        el.classList.add('latex-skipped');
        return;
      }
      // 自动检测：raw 不含 $ 但含 \ 命令 → whole 模式（纯 LaTeX 源码）
      if (mode === 'mix' && raw.indexOf('$') < 0 && /\\[a-zA-Z]/.test(raw)) {
        mode = 'whole';
      }
      if (mode === 'whole') {
        try { renderLatexWhole(el, raw); } catch(e) { console.error('latexizeAll whole', e); }
        return;
      }
      // mix：直接走 renderLatex
      try { renderLatex(el); } catch(e) { console.error('latexizeAll', e); }
    });
  }

  // 整体渲染：raw 是完整 LaTeX 表达式
  function renderLatexWhole(el, raw) {
    if (!el) return;
    if (!window.LatexReady) {
      whenReady(function(){ renderLatexWhole(el, raw); });
      return;
    }
    try {
      el.innerHTML = window.katex.renderToString(raw, {
        displayMode: true,
        throwOnError: false,
        errorColor: '#cc0000'
      });
      el.classList.add('latex-rendered');
    } catch(e) {
      el.innerHTML = '<span class="latex-error">' + escapeHtml(raw) + '</span>';
      el.classList.add('latex-rendered');
    }
  }
  window.renderLatexWhole = renderLatexWhole;
  window.latexizeAll = latexizeAll;
})();
