// core/wbbrowser.js — 错题本三级浏览 + 单题视图 + 备注 / 移动
(function(){
  'use strict';

  function escAttr(s) {
    return String(s).replace(/[<>&"']/g, function(c) {
      return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function buildWbGrouped() {
    var wb = (typeof window.getCurrentWB === 'function') ? window.getCurrentWB() : window.S.wrongBooks[window.S.currentWrongBookId];
    var map = new Map();
    function addToMap(q, key, cat) {
      var s = q.source || '未分类';
      if (!map.has(s)) map.set(s, { name: s, temp: [], long: [] });
      var entry = map.get(s);
      entry[cat].push({ key: key, q: q });
    }
    Object.entries(wb.temp || {}).forEach(function(e) { addToMap(e[1], e[0], 'temp'); });
    Object.entries(wb.long || {}).forEach(function(e) { addToMap(e[1], e[0], 'long'); });
    var sources = Array.from(map.values())
      .map(function(s) { return Object.assign({}, s, { totalCount: s.temp.length + s.long.length }); })
      .sort(function(a, b) { return b.totalCount - a.totalCount; });
    window.S.wbGrouped = sources;
  }

  function buildWbList() {
    window.S.wbList = [];
    var wb = (typeof window.getCurrentWB === 'function') ? window.getCurrentWB() : window.S.wrongBooks[window.S.currentWrongBookId];
    var sourceFilter = window.S.wbSourceFilter !== 'all' ? window.S.wbSourceFilter : null;
    function matches(q) { return !sourceFilter || (q.source || '未分类') === sourceFilter; }
    if (window.S.wbFilter === 'all' || window.S.wbFilter === 'temp') {
      Object.entries(wb.temp || {}).forEach(function(e) { if (matches(e[1])) window.S.wbList.push({ key: e[0], q: e[1], cat: 'temp' }); });
    }
    if (window.S.wbFilter === 'all' || window.S.wbFilter === 'long') {
      Object.entries(wb.long || {}).forEach(function(e) { if (matches(e[1])) window.S.wbList.push({ key: e[0], q: e[1], cat: 'long' }); });
    }
  }

  function setWbFilter(el) {
    window.S.wbFilter = el.dataset.filter;
    document.querySelectorAll('.wb-global-tabs .chip').forEach(function(c) { c.classList.remove('active'); });
    el.classList.add('active');
    window.S.wbIndex = 0;
    var card = document.getElementById('wb-card');
    var analysis = document.getElementById('wb-analysis');
    var statsEl = document.getElementById('wb-stats');
    if (window.S.wbFilter === 'analysis') {
      card.classList.add('hidden');
      statsEl.classList.add('hidden');
      analysis.classList.remove('hidden');
      if (typeof window.renderAnalysis === 'function') window.renderAnalysis();
    } else if (window.S.wbFilter === 'stats') {
      card.classList.add('hidden');
      analysis.classList.add('hidden');
      statsEl.classList.remove('hidden');
      if (typeof window.renderStatsPage === 'function') window.renderStatsPage(statsEl);
    } else {
      analysis.classList.add('hidden');
      statsEl.classList.add('hidden');
      card.classList.remove('hidden');
      buildWbGrouped();
      renderWbView();
    }
  }

  function renderWbView() {
    renderWbThreeLevel();
  }

  function renderWbThreeLevel() {
    var cardEl = document.getElementById('wb-card');
    var counterEl = document.getElementById('wb-counter');
    if (!cardEl) return;
    var totalCount = window.S.wbGrouped.reduce(function(s, x) { return s + x.totalCount; }, 0);
    if (counterEl) counterEl.textContent = '共 ' + totalCount + ' 题';

    if (totalCount === 0) {
      cardEl.innerHTML = '<div style="text-align:center;color: var(--text-tertiary);padding:40px">暂无错题</div>';
      return;
    }

    var html = '<div class="wb-three">';
    window.S.wbGrouped.forEach(function(src) {
      var sourceExpanded = window.S.wbExpanded.source[src.name];
      var srcIcon = sourceExpanded ? '▼' : '▶';
      html += '<div class="wb-level1">' +
        '<div class="wb-level1-header" onclick="wbToggleSource(\'' + escAttr(src.name) + '\')">' +
        '<span class="wb-level1-icon">' + srcIcon + '</span>' +
        '<span class="wb-level1-title">' + (window.escHtml ? window.escHtml(src.name) : src.name) + '</span>' +
        '<span class="wb-level1-count">' + src.temp.length + '暂 / ' + src.long.length + '长</span>' +
        '</div>';
      if (sourceExpanded) {
        html += '<div class="wb-level1-body">';
        html += buildWbCatBlock(src, 'temp');
        html += buildWbCatBlock(src, 'long');
        html += '</div>';
      }
      html += '</div>';
    });
    html += '</div>';
    cardEl.innerHTML = html;
  }

  function buildWbCatBlock(src, cat) {
    var items = src[cat];
    if (items.length === 0) return '';
    var catKey = src.name + ':' + cat;
    var expanded = window.S.wbExpanded.cat[catKey];
    var label = cat === 'temp' ? '暂时错题' : '长期记忆';
    var colorClass = cat === 'temp' ? 'wb-level2-temp' : 'wb-level2-long';
    var icon = expanded ? '▼' : '▶';
    var html = '<div class="wb-level2">';
    html += '<div class="wb-level2-header ' + colorClass + '" onclick="wbToggleCat(\'' + escAttr(catKey) + '\')">' +
      '<span class="wb-level2-icon">' + icon + '</span>' +
      '<span class="wb-level2-title">' + label + '</span>' +
      '<span class="wb-level2-count">' + items.length + ' 题</span></div>';
    if (expanded) {
      html += '<div class="wb-level2-body">';
      items.forEach(function(item, idx) {
        var q = item.q;
        var brief = q.question.length > 40 ? q.question.substring(0, 40) + '...' : q.question;
        html += '<div class="wb-level3-item" onclick="wbOpenDetail(\'' + escAttr(item.key) + '\',\'' + cat + '\')">' +
          '<span class="wb-num">' + (idx + 1) + '</span>' +
          '<span class="wb-text">' + (window.escHtml ? window.escHtml(brief) : brief) + '</span>' +
          '<span class="wb-ans">答 ' + (window.escHtml ? window.escHtml(window.formatAnswer ? window.formatAnswer(q, true) : (q.answer || '')) : '') + '</span>' +
          '</div>';
      });
      html += '</div>';
    }
    html += '</div>';
    return html;
  }

  function wbToggleSource(name) {
    window.S.wbExpanded.source[name] = !window.S.wbExpanded.source[name];
    renderWbThreeLevel();
  }

  function wbToggleCat(key) {
    window.S.wbExpanded.cat[key] = !window.S.wbExpanded.cat[key];
    renderWbThreeLevel();
  }

  function wbOpenDetail(key, cat) {
    var curWb = (typeof window.getCurrentWB === 'function') ? window.getCurrentWB() : window.S.wrongBooks[window.S.currentWrongBookId];
    var tempStore = curWb.temp || {};
    var longStore = curWb.long || {};
    var notesStore = curWb.notes || {};
    var cardEl = document.getElementById('wb-card');

    var q = (cat === 'long' ? longStore[key] : tempStore[key]);
    if (!q) {
      if (typeof ALL_QUESTIONS !== 'undefined' && Array.isArray(ALL_QUESTIONS)) {
        q = ALL_QUESTIONS.find(function(x) {
          try { return window.qKey(x) === key; } catch (e) { return false; }
        });
        if (!q) {
          var parts = (key || '').split(':').filter(Boolean);
          if (parts.length >= 2) {
            var seq = parts[parts.length - 1].trim();
            var src = parts.slice(0, parts.length - 1).join(':').trim();
            q = ALL_QUESTIONS.find(function(x) { return (x.source || '').trim() === src && String(x.seq) === seq; });
          }
        }
      }
      if (!q) return;
      if (cat !== 'long' && curWb && curWb.temp) {
        curWb.temp[key] = window.qObj(q);
        window.saveWrongBooks();
      }
    }

    var detail = document.getElementById('wb-detail');
    if (!detail || (cardEl && detail.parentNode === cardEl)) {
      detail = document.createElement('div');
      detail.id = 'wb-detail';
      detail.className = 'wb-detail hidden';
      var target = (cardEl && cardEl.parentNode) || document.body;
      target.appendChild(detail);
    }
    detail.dataset.key = key;
    detail.dataset.cat = cat;

    var typeLabel = ({ single_choice: '单选', multiple_choice: '多选', true_false: '判断', calculation: '计算', subjective: '主观', fill_blank: '填空', datatask: '数据实战' })[q.type] || '';
    var meta = [];
    if (q.chapter) meta.push(q.chapter);
    if (typeLabel) meta.push(typeLabel);

    var esc = window.escHtml || function(s) { return s; };
    var fmtQ = window.formatQuestionQuotes || function(s) { return s; };
    var fmtO = window.formatOptionQuotes || function(s) { return s; };
    var fa = window.formatAnswer || function(q) { return q.answer; };

    var html = '<div class="wb-detail-header">' +
      '<span class="wb-detail-label">' + (cat === 'temp' ? '暂时错题' : '长期记忆') + '</span>' +
      '<span class="wb-detail-close" onclick="wbCloseDetail()">×</span>' +
      '</div>';
    html += '<div class="wb-detail-meta">' + meta.join(' · ') + '</div>';

    if (q.type === 'datatask') {
      var dtGoal = q.goal || q.question || q.title || '数据实战任务';
      var dtFiles = q.files || [];
      var dtSol = (q.answer && q.answer.solution) || '';
      var dtEx = (q.answer && q.answer.exercise) || '';
      html += '<div class="wb-detail-q">' + esc(dtGoal).replace(/\n/g, '<br>') + '</div>';
      if (dtFiles.length) {
        html += '<div class="wb-detail-sub">数据文件</div>' +
          '<div class="wb-code">' + esc(dtFiles.join('\n')) + '</div>';
      }
      if (q.allowed && q.allowed.length) {
        html += '<div class="wb-detail-sub">允许的图表类型</div>' +
          '<div class="wb-code">' + esc(q.allowed.join(' / ')) + '</div>';
      }
      if (q.code) {
        html += '<div class="wb-detail-sub">上次代码</div>' +
          '<pre class="wb-code">' + esc(q.code) + '</pre>';
      }
      if (dtSol) {
        html += '<div class="wb-detail-sub">参考解</div>' +
          '<pre class="wb-code">' + esc(dtSol) + '</pre>';
      }
      if (dtEx) {
        html += '<div class="wb-detail-sub">练习</div>' +
          '<pre class="wb-code">' + esc(dtEx) + '</pre>';
      }
      html += '<div class="wb-detail-btn-row">' +
        '<button class="btn btn-primary btn-sm" onclick="openDataTaskWrong(\'' + escAttr(key) + '\',\'' + (cat === 'long' ? 'long' : 'temp') + '\')">重做此题</button>' +
        '</div>';
    } else if (q.type === 'fill_blank') {
      var fbAnswers = q.answer || {};
      var fbOptions = q.options || [];
      // 把 {$N} 替换为正确答案全文（绿色）
      var questionHtml = fmtQ(esc(q.question));
      questionHtml = questionHtml.replace(/\{\$(\d+)\}/g, function(match, numStr) {
        var id = parseInt(numStr);
        var correctLabel = fbAnswers[id] || '';
        var opt = fbOptions.find(function(o) { return o.label === correctLabel; });
        return '<span class="fillblank-answer-text fillblank-correct">' + (opt ? esc(opt.text) : correctLabel) + '</span>';
      });
      html += '<div class="wb-detail-q">' + questionHtml + '</div>';
      // 末尾附完整文章（填空已替换为正确答案文本）
      var fullArticle = q.question || '';
      fullArticle = fullArticle.replace(/\{\$(\d+)\}/g, function(match, numStr) {
        var id = parseInt(numStr);
        var correctLabel = fbAnswers[id] || '';
        var opt = fbOptions.find(function(o) { return o.label === correctLabel; });
        return opt ? opt.text : correctLabel;
      });
      html += '<div class="fillblank-full-article">' + fmtQ(esc(fullArticle)) + '</div>';
    } else {
      html += '<div class="wb-detail-q">' + fmtQ(esc(q.question)) + '</div>';

      if (q.type === 'calculation') {
        var subQuestions = q.sub_questions || [];
        subQuestions.forEach(function(sq) {
          var aText = '';
          if (sq.answer) {
            if (sq.answer.value !== undefined) aText = String(sq.answer.value);
            else if (sq.answer.scope) aText = sq.answer.scope[0] + '~' + sq.answer.scope[1];
          }
          html += '<div class="detail-opt">' + esc(sq.text) +
            '<br><span style="font-size:12px;color: var(--text-secondary)">参考答案：' + esc(aText) + '</span></div>';
        });
        html += '<div class="detail-opt correct">正确答案：' + esc(fa(q)) + ' ✓</div>';
      } else if (q.type === 'subjective') {
        var ref = (q.answer && q.answer.reference) ? q.answer.reference : '';
        html += '<div class="detail-opt correct">参考答案：' + esc(ref) + '</div>';
      } else if (q.type === 'true_false') {
        [{ label: '正确', text: '正确' }, { label: '错误', text: '错误' }].forEach(function(opt) {
          var ok = opt.label === q.answer;
          html += '<div class="detail-opt' + (ok ? ' correct' : '') + '">' + opt.label + (ok ? ' ✓' : '') + '</div>';
        });
      } else {
        (q.options || []).forEach(function(opt) {
          var isCorrect = q.type === 'multiple_choice' ? (q.answer || '').indexOf(opt.label) >= 0 : opt.label === q.answer;
          html += '<div class="detail-opt' + (isCorrect ? ' correct' : '') + '">' +
            (opt.label ? opt.label + '. ' : '') + fmtO(esc(opt.text || '')) + (isCorrect ? ' ✓' : '') + '</div>';
        });
        html += '<div class="detail-opt correct">正确答案：' + esc(q.answer || '') + '</div>';
      }
    }

    var noteVal = notesStore[key];
    if (noteVal) {
      html += '<div class="note-display">📝 ' + esc(noteVal) + '</div>';
    }

    var isLongTerm = (cat === 'long');
    html += '<div class="wb-detail-btn-row">' +
      '<button class="wb-icon-btn wb-icon-star' + (isLongTerm ? ' is-long' : '') + '" onclick="wbToggleCategory(\'' + escAttr(key) + '\',\'' + cat + '\')" title="' + (cat === 'temp' ? '转为长期记忆' : '转回暂时错题') + '">' + (isLongTerm ? '★' : '☆') + '</button>' +
      '<button class="wb-icon-btn wb-icon-remove" onclick="wbRemove(\'' + escAttr(key) + '\',\'' + cat + '\')" title="移除">✈</button>' +
      '<button class="wb-icon-btn wb-icon-move" onclick="showMoveQuestionDialog(\'' + escAttr(key) + '\',\'' + cat + '\')" title="移动到其他错题本">☇</button>' +
      '<button class="wb-icon-btn wb-icon-note" onclick="wbToggleNoteInput()" title="增加备注">📝</button>' +
      '</div>';

    html += '<div id="wb-note-editor" class="wb-note-editor hidden">' +
      '<textarea id="wb-note-text" placeholder="输入备注内容…" maxlength="500"></textarea>' +
      '<div class="wb-note-editor-actions">' +
      '<button class="btn btn-primary btn-sm" onclick="wbSaveDetailNote(\'' + escAttr(key) + '\')">保存</button>' +
      '<button class="btn btn-secondary btn-sm" onclick="wbCancelNote()">关闭</button>' +
      '</div></div>';

    html += '<div class="wb-detail-nav">' +
      '<button class="wb-nav-btn" onclick="wbNavPrev()" title="上一题">◀</button>' +
      '<button class="wb-nav-btn" onclick="wbNavNext()" title="下一题">▶</button>' +
      '</div>';

    detail.innerHTML = html;
    if (window.latexizeAll) { try { window.latexizeAll(detail); } catch(e) {} }

    var noteTextEl = document.getElementById('wb-note-text');
    if (noteTextEl && noteVal) noteTextEl.value = noteVal;
    detail.classList.remove('hidden');
  }

  function wbCloseDetail() {
    var d = document.getElementById('wb-detail');
    if (d) { d.classList.add('hidden'); d.dataset.key = ''; }
  }

  function wbToggleNoteInput() {
    var editor = document.getElementById('wb-note-editor');
    if (!editor) return;
    editor.classList.toggle('hidden');
    if (!editor.classList.contains('hidden')) {
      var ta = document.getElementById('wb-note-text');
      if (ta) { ta.focus(); ta.select(); }
    }
  }

  function wbSaveDetailNote(noteKey) {
    var ta = document.getElementById('wb-note-text');
    if (!ta) return;
    var val = ta.value.trim();
    var curWb = (window.S.currentWrongBookId && window.S.wrongBooks[window.S.currentWrongBookId])
      ? window.S.wrongBooks[window.S.currentWrongBookId]
      : (typeof window.getTargetWB === 'function' ? window.getTargetWB() : null);
    if (!curWb) return;
    if (val) curWb.notes[noteKey] = val;
    else delete curWb.notes[noteKey];
    var q = curWb.temp[noteKey];
    if (q) {
      curWb.long[noteKey] = q;
      delete curWb.temp[noteKey];
    }
    window.saveWrongBooks();
    var key = document.getElementById('wb-detail').dataset.key;
    var cat = document.getElementById('wb-detail').dataset.cat;
    wbOpenDetail(key, cat);
  }

  function wbCancelNote() {
    var editor = document.getElementById('wb-note-editor');
    if (editor) editor.classList.add('hidden');
  }

  function wbBuildNavList() {
    var list = [];
    (window.S.wbGrouped || []).forEach(function(src) {
      (src.temp || []).forEach(function(item) { list.push({ key: item.key, cat: 'temp' }); });
      (src.long || []).forEach(function(item) { list.push({ key: item.key, cat: 'long' }); });
    });
    return list;
  }

  function wbNavPrev() {
    var detail = document.getElementById('wb-detail');
    if (!detail || !detail.dataset.key) return;
    var list = wbBuildNavList();
    var cur = detail.dataset.key + '::' + detail.dataset.cat;
    var idx = list.findIndex(function(i) { return i.key + '::' + i.cat === cur; });
    if (idx > 0) {
      var prev = list[idx - 1];
      wbOpenDetail(prev.key, prev.cat);
    }
  }

  function wbNavNext() {
    var detail = document.getElementById('wb-detail');
    if (!detail || !detail.dataset.key) return;
    var list = wbBuildNavList();
    var cur = detail.dataset.key + '::' + detail.dataset.cat;
    var idx = list.findIndex(function(i) { return i.key + '::' + i.cat === cur; });
    if (idx < list.length - 1) {
      var nxt = list[idx + 1];
      wbOpenDetail(nxt.key, nxt.cat);
    }
  }

  function renderWbItem() {
    var cardEl = document.getElementById('wb-card');
    var counterEl = document.getElementById('wb-counter');
    if (window.S.wbList.length === 0) {
      if (counterEl) counterEl.textContent = '0 / 0';
      if (cardEl) cardEl.innerHTML = '<div style="text-align:center;color: var(--text-tertiary);padding:40px">暂无错题</div>';
      return;
    }
    if (window.S.wbIndex >= window.S.wbList.length) window.S.wbIndex = window.S.wbList.length - 1;
    if (window.S.wbIndex < 0) window.S.wbIndex = 0;
    var item = window.S.wbList[window.S.wbIndex];
    var q = item.q;
    if (counterEl) counterEl.textContent = (window.S.wbIndex + 1) + ' / ' + window.S.wbList.length;
    var typeLabel = ({ single_choice: '单选', multiple_choice: '多选', true_false: '判断', calculation: '计算', subjective: '主观', fill_blank: '填空', datatask: '数据实战' })[q.type] || '';
    var metaParts = [];
    if (q.chapter) metaParts.push(q.chapter);
    if (typeLabel) metaParts.push(typeLabel);

    var esc = window.escHtml || function(s) { return s; };
    var fmtQ = window.formatQuestionQuotes || function(s) { return s; };
    var fmtO = window.formatOptionQuotes || function(s) { return s; };
    var fa = window.formatAnswer || function(q) { return q.answer; };

    var qTextHtml = fmtQ(esc(q.question));
    if (q.type === 'fill_blank') {
      var fbA0 = q.answer || {}, fbO0 = q.options || [];
      qTextHtml = qTextHtml.replace(/\{\$(\d+)\}/g, function(m, idStr) {
        var id = parseInt(idStr);
        var lb = String(fbA0[id] !== undefined ? fbA0[id] : '');
        var opt = fbO0.find(function(o) { return o.label === lb; });
        return '<span class="fillblank-answer-text fillblank-correct">' + esc(opt ? opt.text : lb) + '</span>';
      });
    }
    var html = '<div class="question-meta">' + metaParts.join(' · ') + '</div>';
    html += '<div class="question-text">' + qTextHtml + '</div>';

    if (q.type === 'true_false') {
      html += '<div class="detail-opt">正确</div>';
      html += '<div class="detail-opt">错误</div>';
      html += '<div class="detail-opt correct">正确答案：' + q.answer + '</div>';
    } else if (q.type === 'calculation') {
      html += '<div class="review-answer correct-ans">正确答案：' + esc(fa(q)) + '</div>';
    } else if (q.type === 'subjective') {
      var ref = (q.answer && q.answer.reference) ? q.answer.reference : '';
      html += '<div class="review-answer correct-ans">参考答案：' + esc(ref) + '</div>';
    } else if (q.type === 'datatask') {
      var dtSol0 = (q.answer && q.answer.solution) || '';
      html += '<div class="review-answer correct-ans">数据实战任务' + (q.difficulty ? ' · ' + esc(q.difficulty) : '') + '</div>';
      if (dtSol0) html += '<pre class="wb-code">' + esc(dtSol0) + '</pre>';
    } else if (q.type === 'fill_blank') {
      var fbAns0 = q.answer || {}, fbOpts0 = q.options || [];
      var fbCorrect0 = {};
      Object.keys(fbAns0).forEach(function(k) { fbCorrect0[String(fbAns0[k])] = true; });
      fbOpts0.forEach(function(opt) {
        var ok = !!fbCorrect0[String(opt.label)];
        html += '<div class="detail-opt' + (ok ? ' correct' : '') + '">' +
          (opt.label ? opt.label + '. ' : '') + fmtO(esc(opt.text || '')) + (ok ? ' ✓' : '') + '</div>';
      });
      var ansParts0 = Object.keys(fbAns0).map(function(k) {
        var raw = String(fbAns0[k]);
        var opt = fbOpts0.find(function(o) { return o.label === raw; });
        return '第' + k + '空 = ' + raw + (opt && opt.text ? '（' + opt.text + '）' : '');
      });
      html += '<div class="detail-opt correct">正确答案：' + esc(ansParts0.join('；')) + '</div>';
    } else {
      (q.options || []).forEach(function(opt) {
        var isCorrect = q.type === 'multiple_choice' ? (q.answer || '').indexOf(opt.label) >= 0 : opt.label === q.answer;
        html += '<div class="detail-opt' + (isCorrect ? ' correct' : '') + '">' +
          (opt.label ? opt.label + '. ' : '') + fmtO(esc(opt.text || '')) + '</div>';
      });
      html += '<div class="detail-opt correct">正确答案：' + esc(q.answer || '') + '</div>';
    }
    var key = window.qKey(q);
    if (window.wrongBookNotes && window.wrongBookNotes[key]) {
      html += '<div class="note-display">备注：' + esc(window.wrongBookNotes[key]) + '</div>';
    }
    if (cardEl) { cardEl.innerHTML = html; if (window.latexizeAll) { try { window.latexizeAll(cardEl); } catch(e) {} } }
  }

  function wbOpenItem(idx) {
    window.S.wbIndex = idx;
    var item = window.S.wbList[idx];
    window.S.wbFilter = item.cat;
    buildWbList();
    window.S.wbIndex = window.S.wbList.findIndex(function(x) { return x.key === item.key; });
    if (window.S.wbIndex < 0) window.S.wbIndex = 0;
    document.querySelectorAll('#wb-filter-row .chip').forEach(function(c) {
      c.classList.remove('active', 'active-green');
      c.style.background = ''; c.style.color = ''; c.style.borderColor = '';
      if (c.dataset.filter === window.S.wbFilter) c.classList.add('active');
    });
    renderWbItem();
  }

  function wbPrev() { if (window.S.wbIndex > 0) { window.S.wbIndex--; renderWbItem(); } }
  function wbNext() { if (window.S.wbIndex < window.S.wbList.length - 1) { window.S.wbIndex++; renderWbItem(); } }

  function wbRemove(key, cat) {
    var removed = false;
    var curWb = (typeof window.getCurrentWB === 'function') ? window.getCurrentWB() : window.S.wrongBooks[window.S.currentWrongBookId];
    if (key && cat) {
      if (cat === 'temp') { if (curWb.temp[key]) { delete curWb.temp[key]; removed = true; } }
      else if (cat === 'long') { if (curWb.long[key]) { delete curWb.long[key]; removed = true; } }
    } else if (window.S.wbList.length > 0) {
      var item = window.S.wbList[window.S.wbIndex];
      var k = item.key;
      if (item.cat === 'temp') { if (curWb.temp[k]) { delete curWb.temp[k]; removed = true; } }
      else if (item.cat === 'long') { if (curWb.long[k]) { delete curWb.long[k]; removed = true; } }
    }
    if (!removed) return;
    window.saveWrongBooks();
    refreshWrongBookHome();

    if (key && cat) {
      var list = wbBuildNavList();
      var cur = key + '::' + cat;
      var idx = list.findIndex(function(i) { return i.key + '::' + i.cat === cur; });
      buildWbGrouped();
      renderWbThreeLevel();
      var newList = wbBuildNavList();
      if (newList.length === 0) {
        var d = document.getElementById('wb-detail');
        if (d) { d.classList.add('hidden'); d.dataset.key = ''; }
        return;
      }
      var targetIdx = Math.min(idx, newList.length - 1);
      var target = newList[targetIdx];
      wbOpenDetail(target.key, target.cat);
    } else {
      buildWbList();
      if (window.S.wbIndex >= window.S.wbList.length) window.S.wbIndex = window.S.wbList.length - 1;
      if (window.S.wbList.length === 0) { window.showHome(); return; }
      renderWbItem();
    }
  }

  function wbToggleCategory(key, cat) {
    var q = null;
    var curWb = (typeof window.getCurrentWB === 'function') ? window.getCurrentWB() : window.S.wrongBooks[window.S.currentWrongBookId];
    if (key && cat) {
      if (cat === 'temp') {
        if (!curWb.temp[key]) return;
        q = curWb.temp[key];
        delete curWb.temp[key];
        curWb.long[key] = q;
      } else if (cat === 'long') {
        if (!curWb.long[key]) return;
        q = curWb.long[key];
        delete curWb.long[key];
        curWb.temp[key] = q;
      }
    } else if (window.S.wbList.length > 0) {
      var item = window.S.wbList[window.S.wbIndex];
      var k = item.key;
      q = item.q;
      if (item.cat === 'temp') { delete curWb.temp[k]; curWb.long[k] = q; }
      else if (item.cat === 'long') { delete curWb.long[k]; curWb.temp[k] = q; }
    } else {
      return;
    }
    window.saveWrongBooks();
    refreshWrongBookHome();

    if (key && cat) {
      buildWbGrouped();
      renderWbThreeLevel();
      var detail = document.getElementById('wb-detail');
      if (detail) detail.dataset.key = '';
      var newCat = cat === 'temp' ? 'long' : 'temp';
      wbOpenDetail(key, newCat);
    } else {
      buildWbList();
      renderWbItem();
    }
  }

  function findWbGroup(key, cat) {
    for (var i = 0; i < (window.S.wbGrouped || []).length; i++) {
      var src = window.S.wbGrouped[i];
      if (src[cat] && src[cat].some(function(it) { return it.key === key; })) {
        return { sourceName: src.name, cat: cat };
      }
    }
    return null;
  }

  function renderSingleAnalysisItem(q, qKeyVal, qa) {
    var cardEl = document.getElementById('wb-card');
    var btnAction = document.getElementById('btn-wb-action');
    var btnPrev = document.getElementById('btn-wb-prev');
    var btnNext = document.getElementById('btn-wb-next');
    var btnRemove = document.getElementById('btn-wb-remove');
    if (btnPrev) btnPrev.classList.add('hidden');
    if (btnNext) btnNext.classList.add('hidden');
    if (btnAction) btnAction.classList.add('hidden');
    if (btnRemove) btnRemove.classList.add('hidden');

    var esc = window.escHtml || function(s) { return s; };
    var fmtQ = window.formatQuestionQuotes || function(s) { return s; };
    var fmtO = window.formatOptionQuotes || function(s) { return s; };

    var html = '<div class="review-item" style="padding:10px 4px">';
    html += '<div class="question-meta" style="font-size:12px;color: var(--text-secondary);margin-bottom:8px">';
    var metaParts2 = [];
    if (q.chapter) metaParts2.push(q.chapter);
    var typeLabel = ({ single_choice: '单选', multiple_choice: '多选', true_false: '判断', calculation: '计算', subjective: '主观', fill_blank: '填空', datatask: '数据实战' })[q.type] || '';
    if (typeLabel) metaParts2.push(typeLabel);
    html += metaParts2.join(' · ');
    html += '</div>';
    var qTextHtml2 = fmtQ(esc(q.question));
    if (q.type === 'fill_blank') {
      var fbA2 = q.answer || {}, fbO2 = q.options || [];
      qTextHtml2 = qTextHtml2.replace(/\{\$(\d+)\}/g, function(m, idStr) {
        var id = parseInt(idStr);
        var lb = String(fbA2[id] !== undefined ? fbA2[id] : '');
        var opt = fbO2.find(function(o) { return o.label === lb; });
        return '<span class="fillblank-answer-text fillblank-correct">' + esc(opt ? opt.text : lb) + '</span>';
      });
    }
    html += '<div class="question-text" style="font-size:15px;line-height:1.6;margin-bottom:14px">' + qTextHtml2 + '</div>';

    if (q.type === 'fill_blank') {
      var fbAns2 = q.answer || {}, fbOpts2 = q.options || [];
      var fbCorrect2 = {};
      Object.keys(fbAns2).forEach(function(k) { fbCorrect2[String(fbAns2[k])] = true; });
      if (fbOpts2.length) {
        html += '<div class="options" style="margin-bottom:12px">';
        fbOpts2.forEach(function(opt, i) {
          var isCorrect = !!fbCorrect2[String(opt.label)];
          html += '<div class="option' + (isCorrect ? ' correct' : '') + '" style="padding:10px 12px;margin:6px 0;border:1px solid #e5e5e5;border-radius:6px;cursor:default">';
          html += '<span style="font-weight:bold;margin-right:8px">' + (opt.label || String.fromCharCode(65 + i)) + '</span>' + fmtO(esc(opt.text || ''));
          if (isCorrect) html += ' <span style="color: var(--success);margin-left:6px;font-weight:bold">✓</span>';
          html += '</div>';
        });
        html += '</div>';
      }
      var ansParts2 = Object.keys(fbAns2).map(function(k) {
        var raw = String(fbAns2[k]);
        var opt = fbOpts2.find(function(o) { return o.label === raw; });
        return '第' + k + '空 = ' + raw + (opt && opt.text ? '（' + opt.text + '）' : '');
      });
      html += '<div style="font-size:13px;color: var(--success);margin-bottom:10px">正确答案：' + esc(ansParts2.join('；')) + '</div>';
    } else if (q.type === 'datatask') {
      var dtSol2 = (q.answer && q.answer.solution) || '';
      if (dtSol2) html += '<pre class="wb-code">' + esc(dtSol2) + '</pre>';
      html += '<div style="font-size:13px;color: var(--success);margin-bottom:10px">数据实战任务</div>';
    } else if (q.type === 'calculation') {
      var fa2 = window.formatAnswer ? window.formatAnswer(q) : '';
      html += '<div style="font-size:13px;color: var(--success);margin-bottom:10px">正确答案：' + esc(fa2 || '未记录') + '</div>';
    } else if (q.type === 'subjective') {
      var ref2 = (q.answer && q.answer.reference) ? q.answer.reference : '';
      html += '<div style="font-size:13px;color: var(--success);margin-bottom:10px">参考答案：' + esc(ref2 || '未记录') + '</div>';
    } else if (q.options && q.options.length) {
      html += '<div class="options" style="margin-bottom:12px">';
      q.options.forEach(function(opt, i) {
        var isCorrect = q.type === 'multiple_choice' ? (q.answer || '').indexOf(opt.label) >= 0 : opt.label === q.answer;
        // tips 悬浮提示
        var tipAttr = '';
        if (opt.tips) {
          var tipText = '';
          if (opt.tips['attribution']) tipText += '【' + opt.tips['attribution'] + '】';
          if (opt.tips['translation']) tipText += opt.tips['translation'];
          if (tipText) tipAttr = ' data-tip="' + esc(tipText) + '"';
        }
        html += '<div class="option' + (isCorrect ? ' correct' : '') + '" style="padding:10px 12px;margin:6px 0;border:1px solid #e5e5e5;border-radius:6px;cursor:default" ' + tipAttr + '>';
        html += '<span style="font-weight:bold;margin-right:8px">' + (opt.label || (String.fromCharCode(65 + i))) + '</span>' + fmtO(esc(opt.text || ''));
        if (isCorrect) html += ' <span style="color: var(--success);margin-left:6px;font-weight:bold">✓</span>';
        html += '</div>';
      });
      html += '</div>';
      html += '<div style="font-size:13px;color: var(--success);margin-bottom:10px">正确答案：' + (q.answer || '未记录') + '</div>';
    } else if (q.type === 'true_false') {
      html += '<div style="font-size:13px;color: var(--success);margin:8px 0 12px">正确答案：' + (q.answer || '未记录') + '</div>';
    } else {
      html += '<div style="font-size:13px;color: var(--text-secondary);margin:8px 0 12px">（未记录选项）</div>';
    }

    if (qa) {
      html += '<div class="answer-feedback" style="font-size:13px;color: var(--text-strong);margin-top:10px;padding:8px 10px;background: var(--surface-2);border-radius:6px">';
      html += '答错 ' + (qa.countWrong || 0) + ' 次 · 答对 ' + (qa.countCorrect || 0) + ' 次';
      if (qa.maxHesitation > 0) html += ' · 最长迟疑 ' + qa.maxHesitation.toFixed(1) + ' 秒';
      if (qa.avgHesitation > 0) html += ' · 平均 ' + qa.avgHesitation.toFixed(1) + ' 秒';
      html += '</div>';
    }

    html += '</div>';
    if (cardEl) { cardEl.innerHTML = html; if (window.latexizeAll) { try { window.latexizeAll(cardEl); } catch(e) {} } }
  }

  window.escAttr = escAttr;
  window.buildWbGrouped = buildWbGrouped;
  window.buildWbList = buildWbList;
  window.setWbFilter = setWbFilter;
  window.renderWbView = renderWbView;
  window.renderWbThreeLevel = renderWbThreeLevel;
  window.buildWbCatBlock = buildWbCatBlock;
  window.wbToggleSource = wbToggleSource;
  window.wbToggleCat = wbToggleCat;
  window.wbOpenDetail = wbOpenDetail;
  window.wbCloseDetail = wbCloseDetail;
  window.wbToggleNoteInput = wbToggleNoteInput;
  window.wbSaveDetailNote = wbSaveDetailNote;
  window.wbCancelNote = wbCancelNote;
  window.wbBuildNavList = wbBuildNavList;
  window.wbNavPrev = wbNavPrev;
  window.wbNavNext = wbNavNext;
  window.renderWbItem = renderWbItem;
  window.wbOpenItem = wbOpenItem;
  window.wbPrev = wbPrev;
  window.wbNext = wbNext;
  window.wbRemove = wbRemove;
  window.wbToggleCategory = wbToggleCategory;
  window.findWbGroup = findWbGroup;
  window.renderSingleAnalysisItem = renderSingleAnalysisItem;
})();
