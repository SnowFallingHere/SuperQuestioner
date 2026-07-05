// core/normalize.js — 题目标准化 & 引号高亮
(function(){
  'use strict';

  // ====== Normalize question: fill missing fields ======
  function normalize(q, sourceName) {
    q.source = sourceName;
    if (q.sequence == null) {
      window.S._qCounter = (window.S._qCounter || 0) + 1;
      q.sequence = window.S._qCounter;
    }
    if (!q.chapter) q.chapter = '';
    if (!q.difficulty) q.difficulty = '';
    if (!q.type) {
      if (q.answer === '正确' || q.answer === '错误') {
        q.type = 'true_false';
      } else if (q.type === 'fill_blank') {
        // 显式指定，保持
      } else if (q.answer.length > 1 && /^[A-Z]+$/.test(q.answer)) {
        q.type = 'multiple_choice';
      } else {
        q.type = 'single_choice';
      }
    }
    if (q.type !== 'true_false' && q.type !== 'fill_blank' && !q.options) {
      q.options = [];
    }
    // 新增字段规范化（可选，缺省时设默认值）
    if (q.latex == null) q.latex = false;
    if (q.chart == null) q.chart = null;
    if (q.decimals == null) q.decimals = 2;
    // 计算题 answer.steps 自动识别
    if (q.type === 'calculation' && q.answer && q.answer.steps === true) {
      // 已经是步骤题格式，无需转换
    }
  }

  // ====== 换行处理 ======
  function nl2br(s) {
    if (!s) return s;
    return String(s).replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>');
  }

  // ====== 缩进处理：文本开头 \i 表示所有段落首行缩进 ======
  function applyIndent(text) {
    if (!text) return text;
    var indent = false;
    var result = String(text);
    if (result.startsWith('\\i')) {
      indent = true;
      result = result.slice(2);
    }
    if (indent) {
      result = '<div class="text-indent">' + result + '</div>';
    }
    return result;
  }

  // ====== 引号高亮格式化（含 @i 缩进、@d 禁用高亮支持）======
  function formatQuestionQuotes(text) {
    if (!text) return text;
    var indent = false;
    var result = String(text);
    // 检测 @i 缩进标记
    if (result.startsWith('@i')) {
      indent = true;
      result = result.slice(2);
    }
    // escHtml 会把 " 转义为 &quot;，先还原以便正则匹配
    result = result.replace(/&quot;/g, '"');
    // 匹配引号，内容以 @d 开头的跳过 @d 且不应用高亮
    var quotePattern = /([\u201C\u0022])(@d)?([^\u201C\u201D\u0022]+)([\u201D\u0022])/g;
    var quotes = [];
    var match;
    while ((match = quotePattern.exec(result)) !== null) {
      var noHighlight = !!match[2]; // @d 标记存在
      var content = match[3];
      quotes.push({ full: match[0], content: content, index: match.index, length: match[0].length, noHighlight: noHighlight });
    }
    for (var i = quotes.length - 1; i >= 0; i--) {
      var q = quotes[i];
      var before = result.slice(0, q.index);
      var after = result.slice(q.index + q.length);
      if (q.noHighlight) {
        // @d 标记：保留引号但不高亮（用普通文本显示）
        result = before + '"' + q.content + '"' + after;
      } else if (q.content.length < 10) {
        result = before + '<span class="quote-inline-short">' + q.content + '</span>' + after;
      } else {
        var afterClean = after;
        if (afterClean.startsWith('，') || afterClean.startsWith('。') || afterClean.startsWith(',') || afterClean.startsWith('.')) {
          afterClean = afterClean.slice(1);
        }
        result = before + '<span class="quote-block"><span class="quote-content">' + q.content + '</span></span>' + afterClean;
      }
    }
    result = nl2br(result);
    if (indent) {
      result = '<div class="text-indent">' + result + '</div>';
    }
    return result;
  }

  function formatOptionQuotes(text) {
    if (!text) return text;
    return text.replace(/([\u201C\u0022])([^\u201C\u201D\u0022]+)([\u201D\u0022])/g, '<span class="option-quote">$2</span>');
  }

  window.normalize = normalize;
  window.formatQuestionQuotes = formatQuestionQuotes;
  window.formatOptionQuotes = formatOptionQuotes;
})();
