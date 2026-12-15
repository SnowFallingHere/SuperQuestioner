// core/result.js — 结果页 + 错题总结 + 错题回顾 + 错题本打开
(function(){
  'use strict';

  function escHtml(s) {
    var d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
  }

  function formatAnswer(q, brief) {
    if (q.type === 'fill_blank') {
      if (typeof window.formatFillBlankAnswer === 'function') return window.formatFillBlankAnswer(q);
      return Object.keys(q.answer || {}).filter(function(k){ return k !== 'steps'; }).length + '空';
    }
    if (q.type === 'calculation') {
      var ans = q.answer || {};
      // 步骤题特殊处理
      if (ans.steps) {
        if (brief) {
          // 简短模式：只显示题数
          var count = Object.keys(ans).filter(function(k){ return k !== 'steps'; }).length;
          return count + '问';
        }
        var parts = [];
        Object.keys(ans).forEach(function(k){
          if (k === 'steps') return;
          var a = ans[k] || {};
          var v = a.value !== undefined ? String(a.value) : '?';
          var p = a.points != null ? a.points : 1;
          parts.push('Q' + k + '(' + p + '分)=' + v);
        });
        return parts.join(' | ');
      }
      if (brief) {
        var cnt = Object.keys(ans).length;
        return cnt + '空';
      }
      return Object.keys(ans).map(function(k) {
        var a = ans[k];
        if (a.scope) return 'Q' + k + '[' + a.scope[0] + '~' + a.scope[1] + ']';
        if (a.value !== undefined) return 'Q' + k + '=' + a.value;
        return 'Q' + k + '=?';
      }).join(' ');
    }
    if (q.type === 'subjective') return brief ? '主观' : '见展开详情';
    if (q.type === 'datatask') return brief ? '数据实战' : (q.title || q.question || '数据实战');
    return q.answer;
  }

  function showResult() {
    if (window.S.autoNextTimeout) { clearTimeout(window.S.autoNextTimeout); window.S.autoNextTimeout = null; }
    if (window.S.timerInterval) clearInterval(window.S.timerInterval);
    if (window.clearPerQuestionTimer) window.clearPerQuestionTimer();
    if (window.S.mode === 'infinite' && typeof window.saveInfiniteProgress === 'function') {
      window.saveInfiniteProgress();
    }

    window.show('page-result');
    var title = document.getElementById('result-title');
    var stats = document.getElementById('result-stats');

    var rate = window.S.totalAnswered > 0 ? Math.round(window.S.correctCount / window.S.totalAnswered * 100) : 0;

    if (window.S.mode === 'challenge') {
      var wl = window.S.challengeSettings ? window.S.challengeSettings.wrongLimit : 100;
      var ct = window.S.challengeSettings ? window.S.challengeSettings.correctTarget : 160;
      if (window.S.wrongCount >= wl) title.textContent = '闯关失败 ❌';
      else if (window.S.correctCount >= ct) {
        title.textContent = '闯关胜利 🎉';
        if (typeof window.recordDailyPass === 'function') {
          try { window.recordDailyPass(); } catch(e) {}
        }
      }
      else title.textContent = '已退出';
    } else if (window.S.mode === 'infinite') {
      var mastered = (window.getActiveQuestions ? window.getActiveQuestions() : []).filter(function(q) {
        var entry = window.S.infiniteMap && window.S.infiniteMap[window.qKey(q)];
        return entry && entry.correctCount >= 3;
      }).length;
      var allKeys = window.S.infiniteMap ? Object.keys(window.S.infiniteMap).length : 0;
      title.textContent = (mastered === allKeys && allKeys > 0) ? '全部掌握！' : '已退出';
      if (mastered === allKeys && allKeys > 0 && typeof window.recordModeComplete === 'function') {
        try { window.recordModeComplete('完成无限模式'); } catch(e) {}
      }
      stats.innerHTML =
        '<div class="stat"><div class="stat-num green">' + mastered + '</div><div class="stat-label">已掌握</div></div>' +
        '<div class="stat"><div class="stat-num red">' + ((window.getActiveQuestions ? window.getActiveQuestions() : []).length - mastered) + '</div><div class="stat-label">未掌握</div></div>' +
        '<div class="stat"><div class="stat-num">' + window.S.totalAnswered + '</div><div class="stat-label">总答题</div></div>';
    } else if (window.S.mode === 'wrongbook') {
      title.textContent = '错题重做完成';
    } else if (window.S.mode === 'timed') {
      title.textContent = '限时结束';
      if (typeof window.recordModeComplete === 'function') {
        try { window.recordModeComplete('完成限时模式'); } catch(e) {}
      }
    }

    if (window.S.mode !== 'infinite') {
      stats.innerHTML =
        '<div class="stat"><div class="stat-num green">' + window.S.correctCount + '</div><div class="stat-label">答对</div></div>' +
        '<div class="stat"><div class="stat-num red">' + window.S.wrongCount + '</div><div class="stat-label">答错</div></div>' +
        '<div class="stat"><div class="stat-num">' + rate + '%</div><div class="stat-label">正确率</div></div>' +
        '<div class="stat"><div class="stat-num">' + window.S.totalAnswered + '</div><div class="stat-label">总计</div></div>';
    }

    var quizTimer = document.getElementById('quiz-timer');
    if (quizTimer) quizTimer.classList.add('hidden');
    var gearBtn = document.getElementById('gear-btn');
    if (gearBtn) gearBtn.classList.add('hidden');

    var summaryEl = document.getElementById('wrong-summary');
    if (window.S.wrongList.length > 0) {
      summaryEl.classList.remove('hidden');
      renderWrongSummary();
    } else {
      summaryEl.classList.add('hidden');
    }
  }

  function renderWrongSummary() {
    var list = document.getElementById('wrong-summary-list');
    if (!list) return;
    var html = '';
    window.S.wrongList.forEach(function(item, i) {
      var q = item.question;
      var sel = item.selectedAnswer;
      var ans = q.answer;

      if (q.type === 'calculation') {
        // 解析 sel（用户答案）— 每段 LaTeX 用 $...$ 包裹，便于 latexizeAll mix 渲染
        var parsedSel = '';
        try {
          var arr = JSON.parse(sel);
          parsedSel = arr.map(function(s) {
            var v = s.val ? s.val.trim() : '';
            if (!v) return 'Q' + s.qid + ': 未回答';
            // 如果用户答案已含 $ 则不重复包裹
            var wrapped = (v.indexOf('$') >= 0) ? v : ('$' + v + '$');
            return 'Q' + s.qid + ': ' + wrapped;
          }).join('  ');
        } catch (e) { parsedSel = sel || '未回答'; }
        sel = parsedSel;

        // 格式化 ans（正确答案）— 同样用 $...$ 包裹 LaTeX
        if (typeof ans === 'object' && ans !== null) {
          ans = Object.keys(ans).filter(function(k) { return k !== 'steps'; }).map(function(k) {
            var a = ans[k];
            var v;
            if (a.scope) v = '[' + a.scope[0] + '~' + a.scope[1] + ']';
            else if (a.value !== undefined) v = String(a.value);
            else v = '?';
            var wrapped = (v.indexOf('$') >= 0) ? v : ('$' + v + '$');
            return 'Q' + k + ': ' + wrapped;
          }).join('  ');
        } else if (!ans) ans = '未设置';
      } else if (q.type === 'subjective' && ans && ans.reference) {
        ans = ans.reference;
      } else if (typeof ans === 'object' && ans !== null) {
        ans = JSON.stringify(ans);
      }

      var brief = q.question.length > 30 ? q.question.substring(0, 30) + '...' : q.question;
      var questionText = window.formatQuestionQuotes ? window.formatQuestionQuotes(escHtml(q.question)) : escHtml(q.question);
      // fill_blank 题型：把 {$N} 替换为选项全文，根据用户答案标色
      if (q.type === 'fill_blank') {
        var fbAnswers = q.answer || {};
        var fbOptions = q.options || [];
        // 解析用户答案（格式 "A=K,B=G,..." 中 A 是 blankLabel，K 是选项 label）
        var userMap = {};
        if (sel) {
          sel.split(',').forEach(function(pair) {
            var parts = pair.split('=');
            if (parts.length === 2) userMap[parts[0].trim()] = parts[1].trim();
          });
        }
        questionText = questionText.replace(/\{\$(\d+)\}/g, function(match, numStr) {
          var id = parseInt(numStr);
          var correctLabel = fbAnswers[id] !== undefined ? String(fbAnswers[id]) : '';
          var opt = fbOptions.find(function(o) { return o.label === correctLabel; });
          // 用户答案：userMap 的键是 blankLabel（A/B/C...），值是选项 label
          var userLabel = window.blankLabel ? window.blankLabel(id) : String.fromCharCode(64 + id);
          var userVal = userMap[userLabel] || '';
          var isCorrect = userVal === correctLabel;
          var cls = isCorrect ? 'fillblank-answer-text fillblank-correct' : 'fillblank-answer-text fillblank-wrong';
          return '<span class="' + cls + '">' + (opt ? escHtml(opt.text) : correctLabel) + '</span>';
        });
      }
      html += '<div class="wrong-item">' +
        '<div class="wrong-item-header" onclick="toggleWrongItem(this)">' +
        '<span class="wrong-item-num">' + (i + 1) + '</span>' +
        '<span class="wrong-item-brief">' + escHtml(brief) + '</span>' +
        '</div>' +
        '<div class="wrong-item-detail">' +
        '<div class="detail-q">' + questionText + '</div>';

      if (q.type === 'fill_blank') {
        var fbAnswers = q.answer || {};
        var fbOptions = q.options || [];
        // 解析用户答案
        var userMap = {};
        if (sel) {
          sel.split(',').forEach(function(pair) {
            var parts = pair.split('=');
            if (parts.length === 2) userMap[parts[0].trim()] = parts[1].trim();
          });
        }
        // 不显示逐空列表，直接显示用户答案 vs 正确答案
        var userParts = Object.keys(fbAnswers).filter(function(k){ return k !== 'steps'; }).map(function(k) {
          var id = parseInt(k);
          var lbl = window.blankLabel ? window.blankLabel(id) : String.fromCharCode(64 + id);
          var userVal = userMap[lbl] || '未回答';
          var correctVal = String(fbAnswers[k]);
          return '<span class="fillblank-label-inline">' + lbl + '</span>: ' +
            '<span style="color:' + (userVal === correctVal ? '#27ae60' : '#e74c3c') + '">' + escHtml(userVal) + '</span>';
        });
        html += '<div class="wrong-item-ans-inline"><span class="wrong-sel">' + userParts.join(' | ') + '</span></div>';
        // 末尾附完整文章（填空已替换为正确答案文本）
        var fullArticle = q.question || '';
        // 先替换 {$N} 为带 class 的 span（答案文本要转义，但 span 标签不要转义）
        var safe = fullArticle.replace(/\{\$(\d+)\}/g, function(match, numStr) {
          var id = parseInt(numStr);
          var correctLabel = fbAnswers[id] !== undefined ? String(fbAnswers[id]) : '';
          var opt = fbOptions.find(function(o) { return o.label === correctLabel; });
          var answerText = opt ? opt.text : correctLabel;
          return '<span class="fillblank-answer-text fillblank-correct">' + escHtml(answerText) + '</span>';
        });
        // 转义其余文本（不转义已插入的 HTML 标签）
        // 方法：先标记 HTML 标签，转义，再恢复
        var htmlTagPattern = /<span class="fillblank-answer-text fillblank-correct">([\s\S]*?)<\/span>/g;
        var placeholders = [];
        safe = safe.replace(htmlTagPattern, function(match, content) {
          var idx = placeholders.length;
          placeholders.push(match);
          return '___HTML_PLACEHOLDER_' + idx + '___';
        });
        // 转义剩余文本
        safe = escHtml(safe);
        // 恢复 HTML 标签
        placeholders.forEach(function(ph, idx) {
          safe = safe.replace('___HTML_PLACEHOLDER_' + idx + '___', ph);
        });
        // 换行处理
        safe = String(safe).replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>');
        html += '<div class="fillblank-full-article"><p>' + safe + '</p></div>';
      } else {
        html += '<div class="wrong-item-ans-inline"><span class="wrong-sel">' + escHtml(sel || '未回答') + '</span> → <span class="correct-ans">答 ' + escHtml(ans || '未设置') + '</span></div>';
      }

      if (q.type === 'calculation') {
        var subQuestions = q.sub_questions || [];
        var ansObj = q.answer || {};
        var userAnswers = [];
        try { userAnswers = JSON.parse(item.selectedAnswer); } catch(e) {}
        var isStepsQ = !!ansObj.steps;  // 步骤题不判 isRight（答案可能是 LaTeX）
        subQuestions.forEach(function(sq) {
          var id = sq.id;
          var ua = userAnswers.find(function(u) { return String(u.qid) === String(id); });
          var userVal = ua ? (ua.val ? ua.val.trim() : '未回答') : '未回答';
          var correct = ansObj[id];
          var correctStr = '';
          if (correct) {
            if (correct.scope) correctStr = correct.scope[0] + ' ~ ' + correct.scope[1];
            else if (correct.value !== undefined) correctStr = String(correct.value);
            else correctStr = '?';
          }
          var isRight = false;
          if (!isStepsQ && correct) {
            isRight = correct.scope
              ? (parseFloat(userVal) >= correct.scope[0] && parseFloat(userVal) <= correct.scope[1])
              : correct.value !== undefined && Math.abs(parseFloat(userVal) - correct.value) < 0.001;
          }
          html += '<div class="detail-opt' + (isRight ? ' correct' : (isStepsQ ? '' : ' wrong')) + '">' +
            window.formatOptionQuotes(escHtml(sq.text).replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>')) + '<br><span style="font-size:12px;color: var(--text-secondary)">你的答案：' + escHtml(userVal) +
            ' | 正确答案：' + correctStr + '</span></div>';
        });
      } else if (q.type === 'true_false') {
        html += '<div class="detail-opt' + (sel === '正确' ? ' wrong' : '') + '">正确' + (sel === '正确' ? ' ← 你的选择' : '') + (ans === '正确' && sel !== '正确' ? ' (正确)' : '') + '</div>';
        html += '<div class="detail-opt' + (sel === '错误' ? ' wrong' : '') + '">错误' + (sel === '错误' ? ' ← 你的选择' : '') + (ans === '错误' && sel !== '错误' ? ' (正确)' : '') + '</div>';
        html += '<div class="detail-opt correct">正确答案：' + ans + '</div>';
      } else {
        var isMulti = q.type === 'multiple_choice';
        var hasExtraSelection = false;
        if (isMulti) {
          for (var oi = 0; oi < (q.options || []).length; oi++) {
            var opt = q.options[oi];
            var lbl = opt.label || '';
            if (sel.indexOf(lbl) >= 0 && ans.indexOf(lbl) < 0) { hasExtraSelection = true; break; }
          }
        }
        (q.options || []).forEach(function(opt) {
          var label = opt.label || '';
          var text = opt.text || '';
          var isCorrectOpt = isMulti ? ans.indexOf(label) >= 0 : label === ans;
          var isSelected = isMulti ? sel.indexOf(label) >= 0 : label === sel;
          var cls = 'detail-opt';
          if (isCorrectOpt) cls += ' correct';
          if (isSelected && !isCorrectOpt) cls += ' wrong';
          var isMissing = isMulti && isCorrectOpt && !isSelected && !hasExtraSelection;
          html += '<div class="' + cls + '">' +
            (isMissing ? '<span class="miss-badge" title="漏选">漏</span> ' : '') +
            label + (label ? '. ' : '') + window.formatOptionQuotes(escHtml(text)) +
            (isSelected ? ' ← 你的选择' : '') + (isCorrectOpt && !isSelected ? ' (正确)' : '') + '</div>';
        });
      }
      html += '</div></div>';
    });
    list.innerHTML = html;
    // 渲染 LaTeX
    if (window.latexizeAll) { try { window.latexizeAll(list); } catch(e) {} }
    window.S.wrongSummaryCollapsed = false;
    var toggle = document.getElementById('wrong-summary-toggle');
    if (toggle) toggle.classList.remove('collapsed');
  }

  function toggleWrongSummary() {
    window.S.wrongSummaryCollapsed = !window.S.wrongSummaryCollapsed;
    var list = document.getElementById('wrong-summary-list');
    if (list) list.style.display = window.S.wrongSummaryCollapsed ? 'none' : 'block';
    var toggle2 = document.getElementById('wrong-summary-toggle');
    if (toggle2) toggle2.classList.toggle('collapsed', window.S.wrongSummaryCollapsed);
  }

  function toggleWrongItem(header) {
    var next = header.nextElementSibling;
    if (next) next.classList.toggle('show');
  }

  function showWrongReview() {
    if (window.S.wrongList.length === 0) return;
    window.S.reviewIndex = 0;
    window.show('page-wrong-review');
    renderReviewItem();
  }

  function renderReviewItem() {
    var item = window.S.wrongList[window.S.reviewIndex];
    if (!item) return;
    var q = item.question;
    var selected = item.selectedAnswer;

    var counter = document.getElementById('review-counter');
    if (counter) counter.textContent = (window.S.reviewIndex + 1) + ' / ' + window.S.wrongList.length;

    var typeLabel = ({ single_choice: '单选', multiple_choice: '多选', true_false: '判断', calculation: '计算', subjective: '主观', fill_blank: '填空', datatask: '数据实战' })[q.type] || '';
    var metaParts = [];
    if (q.chapter) metaParts.push(q.chapter);
    if (typeLabel) metaParts.push(typeLabel);
    if (Object.keys(window.sourceData).length > 1) metaParts.push(q.source);

    var html = '<div class="question-meta">' + metaParts.join(' · ') + '</div>';
    html += '<div class="question-text">' + window.formatQuestionQuotes(escHtml(q.question)) + '</div>';

    if (q.type === 'true_false') {
      html += '<div class="review-option' + (selected === '正确' ? ' wrong' : '') + '">正确' + (selected === '正确' ? ' (你的选择)' : '') + (q.answer === '正确' && selected !== '正确' ? ' (正确)' : '') + '</div>';
      html += '<div class="review-option' + (selected === '错误' ? ' wrong' : '') + '">错误' + (selected === '错误' ? ' (你的选择)' : '') + (q.answer === '错误' && selected !== '错误' ? ' (正确)' : '') + '</div>';
      html += '<div class="review-answer correct-ans">正确答案：' + q.answer + '</div>';
    } else if (q.type === 'calculation') {
      html += '<div class="review-answer correct-ans">正确答案：' + formatAnswer(q) + '</div>';
      html += '<div class="review-answer" style="font-size:13px;color: var(--text-secondary)">你的回答：' + escHtml(selected || '未回答') + '</div>';
    } else if (q.type === 'fill_blank') {
      html += '<div class="review-answer correct-ans">正确答案：' + escHtml(formatAnswer(q)) + '</div>';
      html += '<div class="review-answer" style="font-size:13px;color: var(--text-secondary)">你的回答：' + escHtml(selected || '未回答') + '</div>';
    } else if (q.type === 'subjective') {
      var refAns = (q.answer && q.answer.reference) ? q.answer.reference : '';
      html += '<div class="review-answer correct-ans">参考答案：' + escHtml(refAns || '未记录') + '</div>';
      html += '<div class="review-answer" style="font-size:13px;color: var(--text-secondary)">你的回答：' + escHtml(selected || '未回答') + '</div>';
    } else if (q.type === 'datatask') {
      html += '<div class="review-answer" style="font-size:13px;color: var(--text-secondary)">数据实战任务，请在错题本详情中查看代码与参考解。</div>';
    } else {
      var isMulti = q.type === 'multiple_choice';
      var hasExtra = false;
      if (isMulti) {
        for (var oi2 = 0; oi2 < (q.options || []).length; oi2++) {
          var opt2 = q.options[oi2];
          var lbl2 = opt2.label || '';
          if (selected.indexOf(lbl2) >= 0 && q.answer.indexOf(lbl2) < 0) { hasExtra = true; break; }
        }
      }
      (q.options || []).forEach(function(opt) {
        var label = opt.label || '';
        var text = opt.text || '';
        var isCorrectOpt = isMulti ? q.answer.indexOf(label) >= 0 : label === q.answer;
        var isSelected = isMulti ? selected.indexOf(label) >= 0 : label === selected;
        var cls = 'review-option';
        if (isCorrectOpt) cls += ' correct';
        else if (isSelected) cls += ' wrong';
        else cls += ' neutral';
        var isMissing = isMulti && isCorrectOpt && !isSelected && !hasExtra;
        html += '<div class="' + cls + '">' +
          (isMissing ? '<span class="miss-badge" title="漏选">漏</span> ' : '') +
          label + (label ? '. ' : '') + window.formatOptionQuotes(escHtml(text)) +
          (isSelected ? ' (你的选择)' : '') + (isCorrectOpt && !isSelected ? ' (正确)' : '') + '</div>';
      });
      html += '<div class="review-answer correct-ans">正确答案：' + q.answer + '</div>';
    }

    var key = window.qKey(q);
    var note = window.wrongBookNotes && window.wrongBookNotes[key];
    if (note) {
      html += '<div class="note-display">备注：' + escHtml(note) + '</div>';
    }

    var card = document.getElementById('review-card');
    if (card) card.innerHTML = html;
    // 渲染 LaTeX
    if (window.latexizeAll) { try { window.latexizeAll(card); } catch(e) {} }

    var btnAdd = document.getElementById('btn-review-add');
    if (btnAdd) {
      if (window.wrongBookTemp && window.wrongBookTemp[key]) {
        btnAdd.textContent = '暂时错题 (点击转长期)';
        btnAdd.className = 'btn btn-book-green';
      } else if (window.wrongBookLong && window.wrongBookLong[key]) {
        btnAdd.textContent = '长期记忆 (点击移除)';
        btnAdd.className = 'btn btn-book-active';
      } else {
        btnAdd.textContent = '加入错题本';
        btnAdd.className = 'btn btn-primary';
      }
    }
  }

  function reviewPrev() {
    if (window.S.reviewIndex > 0) { window.S.reviewIndex--; renderReviewItem(); }
  }

  function reviewNext() {
    if (window.S.reviewIndex < window.S.wrongList.length - 1) { window.S.reviewIndex++; renderReviewItem(); }
  }

  function toggleWrongBookReview() {
    var q = window.S.wrongList[window.S.reviewIndex].question;
    var key = window.qKey(q);
    if (window.wrongBookTemp[key]) {
      delete window.wrongBookTemp[key];
      window.wrongBookLong[key] = window.qObj(q);
    } else if (window.wrongBookLong[key]) {
      delete window.wrongBookLong[key];
    } else {
      window.wrongBookTemp[key] = window.qObj(q);
    }
    try { localStorage.setItem('wrongBookTemp', JSON.stringify(window.wrongBookTemp)); } catch(e) {}
    try { localStorage.setItem('wrongBookLong', JSON.stringify(window.wrongBookLong)); } catch(e) {}
    renderReviewItem();
  }

  function backToResult() {
    window.show('page-result');
  }

  // ===== 错题本打开 / 切换 =====
  function switchToNextWrongBook() {
    var ids = Object.keys(window.S.wrongBooks || {});
    if (ids.length <= 1) return;
    var currentIndex = ids.indexOf(window.S.currentWrongBookId);
    var nextIndex = (currentIndex + 1) % ids.length;
    openWrongBook(ids[nextIndex]);
  }

  function openWrongBook(wbId) {
    if (wbId && window.S.wrongBooks[wbId]) {
      window.S.currentWrongBookId = wbId;
    }
    if (!window.S.currentWrongBookId || !window.S.wrongBooks[window.S.currentWrongBookId]) {
      var ids = Object.keys(window.S.wrongBooks);
      if (ids.length === 0) return;
      window.S.currentWrongBookId = ids[0];
    }
    var wb = (typeof window.getCurrentWB === 'function') ? window.getCurrentWB() : window.S.wrongBooks[window.S.currentWrongBookId];
    var tempCount = Object.keys(wb.temp || {}).length;
    var longCount = Object.keys(wb.long || {}).length;
    if (tempCount + longCount === 0 && !wbId) return;

    var nameEl = document.getElementById('wb-current-name');
    if (nameEl) nameEl.textContent = wb.name;

    var defaultId = (typeof window.getDefaultWrongBookId === 'function') ? window.getDefaultWrongBookId() : 'default';
    var badge = document.getElementById('wb-default-badge');
    if (badge && defaultId && window.S.wrongBooks[defaultId]) {
      badge.textContent = window.S.wrongBooks[defaultId].name;
    }

    window.S.wbFilter = 'all';
    window.S.wbIndex = 0;
    window.S.wbExpanded = { source: {}, cat: {} };
    document.querySelectorAll('.wb-global-tabs .chip').forEach(function(c) { c.classList.remove('active'); });
    var allChip = document.querySelector('.wb-global-tabs .chip[data-filter="all"]');
    if (allChip) allChip.classList.add('active');
    if (typeof window.buildWbGrouped === 'function') window.buildWbGrouped();
    window.show('page-wrongbook');
    if (typeof window.renderWbView === 'function') window.renderWbView();
  }

  function refreshWrongBookHome() {
    // 统一由 updateWrongBookCardText 维护首页错题本卡片（固定副标题 + 题数放 title）
    if (typeof window.updateWrongBookCardText === 'function') {
      window.updateWrongBookCardText();
      return;
    }
    var totalTemp = 0, totalLong = 0;
    Object.values(window.S.wrongBooks || {}).forEach(function(wb) {
      totalTemp += Object.keys(wb.temp || {}).length;
      totalLong += Object.keys(wb.long || {}).length;
    });
    var card = document.getElementById('card-wrongbook');
    if (card) card.classList.toggle('disabled', totalTemp + totalLong === 0);
  }

  window.escHtml = escHtml;
  window.formatAnswer = formatAnswer;
  window.showResult = showResult;
  window.renderWrongSummary = renderWrongSummary;
  window.toggleWrongSummary = toggleWrongSummary;
  window.toggleWrongItem = toggleWrongItem;
  window.showWrongReview = showWrongReview;
  window.renderReviewItem = renderReviewItem;
  window.reviewPrev = reviewPrev;
  window.reviewNext = reviewNext;
  window.toggleWrongBookReview = toggleWrongBookReview;
  window.backToResult = backToResult;
  window.switchToNextWrongBook = switchToNextWrongBook;
  window.openWrongBook = openWrongBook;
  window.refreshWrongBookHome = refreshWrongBookHome;
})();
