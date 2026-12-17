// core/modes/preview.js — 预览模式（含 Cylinder 滚轮模式）
(function(){
  'use strict';

  function escHtml(s) {
    var d = document.createElement('div');
    d.textContent = s == null ? '' : String(s);
    return d.innerHTML;
  }

  function loadPreviewSelection() {
    try {
      var raw = localStorage.getItem('previewSelection');
      if (raw) window.S.previewSavedSelection = JSON.parse(raw);
    } catch (e) {}
  }
  loadPreviewSelection();

  function savePreviewSelection() {
    var chSelected = Array.from(document.querySelectorAll('#preview-chapter-chips .chip.active')).map(function(e) { return e.dataset.val; });
    var tpSelected = Array.from(document.querySelectorAll('#preview-type-chips .chip.active')).map(function(e) { return e.dataset.val; });
    window.S.previewSavedSelection = { chapters: chSelected, types: tpSelected };
    localStorage.setItem('previewSelection', JSON.stringify(window.S.previewSavedSelection));
  }

  function showPreviewConfig() {
    if ((window.ALL_QUESTIONS || []).length === 0) return;
    disableCylinderMode();
    window.show('page-preview-config');
    var chapterSection = document.getElementById('preview-chapter-section');
    var sources = Object.keys(window.sourceData || {}).filter(function(src) { return window.sourceSelection[src] !== false; });
    if (sources.length > 0) {
      chapterSection.classList.remove('hidden');
      var html = '';
      sources.forEach(function(src) {
        var srcQuestions = window.sourceData[src] || [];
        var srcChapters = Array.from(new Set(srcQuestions.map(function(q) { return q.chapter; }).filter(Boolean)));
        if (srcChapters.length === 0) return;
        var savedChapters = window.S.previewSavedSelection ? window.S.previewSavedSelection.chapters : null;
        html += '<div class="source-group">';
        html += '<div class="source-label">' + escHtml(src) + '</div>';
        html += '<span class="source-select-all" onclick="previewSelectAllChapters(\'' + escHtml(src) + '\')">全不选</span>';
        html += '<div class="chip-group">';
        srcChapters.forEach(function(ch) {
          var active = savedChapters ? (savedChapters.indexOf(ch) >= 0) : true;
          html += '<div class="chip' + (active ? ' active' : '') + '" data-val="' + ch + '" onclick="togglePreviewChip(this)">' + escHtml(ch) + '</div>';
        });
        html += '</div></div>';
      });
      document.getElementById('preview-chapter-chips').innerHTML = html;
      window.updateSelectAllLabels('#preview-chapter-chips');
    } else {
      chapterSection.classList.add('hidden');
    }
    var allTypes = Array.from(new Set(window.ALL_QUESTIONS.filter(function(q) { return window.sourceSelection[q.source] !== false; }).map(function(q) { return q.type; }).filter(Boolean)));
    var typeSection = document.getElementById('preview-type-section');
    if (allTypes.length > 0) {
      typeSection.classList.remove('hidden');
      var savedTypes = window.S.previewSavedSelection ? window.S.previewSavedSelection.types : null;
      var typeLabels = { single_choice: '单选', multiple_choice: '多选', true_false: '判断', calculation: '计算', subjective: '主观', fill_blank: '填空' };
      document.getElementById('preview-type-chips').innerHTML =
        allTypes.map(function(t) {
          var active = savedTypes ? (savedTypes.indexOf(t) >= 0) : true;
          return '<div class="chip' + (active ? ' active' : '') + '" data-val="' + t + '" onclick="togglePreviewChip(this)">' + (typeLabels[t] || t) + '</div>';
        }).join('');
    } else {
      typeSection.classList.add('hidden');
    }
    updatePreviewTypeChips();
    updatePreviewCount();
  }

  function togglePreviewChip(el) {
    el.classList.toggle('active');
    if (el.closest('#preview-chapter-chips')) { updatePreviewTypeChips(); window.updateSelectAllLabels('#preview-chapter-chips'); }
    updatePreviewCount();
    savePreviewSelection();
  }

  function previewSelectAllChapters(src) {
    var chips = document.querySelectorAll('#preview-chapter-chips .chip');
    var srcQuestions = window.sourceData[src] || [];
    var srcChapters = new Set(srcQuestions.map(function(q) { return q.chapter; }).filter(Boolean));
    var srcChips = Array.from(chips).filter(function(c) { return srcChapters.has(c.dataset.val); });
    var allActive = srcChips.every(function(c) { return c.classList.contains('active'); });
    srcChips.forEach(function(c) {
      if (allActive) c.classList.remove('active');
      else c.classList.add('active');
    });
    var label = document.querySelector('#preview-chapter-chips .source-group .source-select-all[onclick*="' + src + '"]');
    if (label) label.textContent = allActive ? '全选' : '全不选';
    updatePreviewTypeChips();
    updatePreviewCount();
    savePreviewSelection();
  }

  function updatePreviewTypeChips() {
    var chSelected = Array.from(document.querySelectorAll('#preview-chapter-chips .chip.active')).map(function(e) { return e.dataset.val; });
    var typeChips = document.querySelectorAll('#preview-type-chips .chip');
    if (chSelected.length === 0) {
      typeChips.forEach(function(c) { c.style.display = ''; });
      return;
    }
    var validTypes = new Set();
    chSelected.forEach(function(ch) {
      window.ALL_QUESTIONS.filter(function(q) { return q.chapter === ch && window.sourceSelection[q.source] !== false; }).forEach(function(q) {
        if (q.type) validTypes.add(q.type);
      });
    });
    typeChips.forEach(function(c) {
      if (validTypes.has(c.dataset.val)) {
        c.style.display = '';
      } else {
        c.style.display = 'none';
        c.classList.remove('active');
      }
    });
  }

  function updatePreviewCount() {
    var pool = getPreviewPool();
    var cntEl = document.getElementById('preview-count');
    if (cntEl) cntEl.textContent = pool.length;
    var btn = document.getElementById('btn-start-preview');
    if (btn) btn.disabled = pool.length === 0;
    var chSelected = Array.from(document.querySelectorAll('#preview-chapter-chips .chip.active')).map(function(e) { return e.dataset.val; });
    var typeSection = document.getElementById('preview-type-section');
    if (typeSection) {
      typeSection.classList.toggle('config-section-locked', chSelected.length === 0);
    }
  }

  function getPreviewPool() {
    var chSelected = Array.from(document.querySelectorAll('#preview-chapter-chips .chip.active')).map(function(e) { return e.dataset.val; });
    var tpSelected = Array.from(document.querySelectorAll('#preview-type-chips .chip.active')).map(function(e) { return e.dataset.val; });
    var pool = window.ALL_QUESTIONS.filter(function(q) { return window.sourceSelection[q.source] !== false; });
    if (chSelected.length > 0) pool = pool.filter(function(q) { return chSelected.indexOf(q.chapter) >= 0; });
    if (tpSelected.length > 0) pool = pool.filter(function(q) { return tpSelected.indexOf(q.type) >= 0; });
    return pool;
  }

  function startPreview() {
    var pool = getPreviewPool();
    if (pool.length === 0) { alert('没有符合条件的题目'); return; }
    window.S.previewList = pool;
    window.S.previewIndex = 0;
    var saved = localStorage.getItem('previewViewState');
    if (saved) {
      try {
        var s = JSON.parse(saved);
        window.S.previewViewMode = s.viewMode || 'card';
        window.S.cylinderModeEnabled = !!s.cylinder;
        window.S.previewTopWrongEnabled = !!s.topWrong;
      } catch (e) {
        window.S.previewViewMode = 'card';
        window.S.cylinderModeEnabled = false;
        window.S.previewTopWrongEnabled = false;
      }
    } else {
      window.S.previewViewMode = 'card';
      window.S.cylinderModeEnabled = false;
      window.S.previewTopWrongEnabled = false;
    }
    window.show('page-preview');
    var cb = document.getElementById('cylinder-toggle');
    if (cb) cb.checked = window.S.cylinderModeEnabled;
    var twCb = document.getElementById('topwrong-toggle');
    if (twCb) twCb.checked = window.S.previewTopWrongEnabled;
    window.S.previewFullList = pool.slice();
    applyTopWrongFilter();
    renderPreviewView();
    updatePreviewWikiButton();
  }

  function wikiSourcesForPool(pool) {
    var wikis = window.S.sourceWikis || {};
    var names = {};
    (pool || []).forEach(function(q) {
      if (q && q.source && wikis[q.source]) names[q.source] = 1;
    });
    return Object.keys(names);
  }

  function updatePreviewWikiButton() {
    var btn = document.getElementById('preview-wiki-btn');
    if (!btn) return;
    var pool = (window.S.previewFullList && window.S.previewFullList.length)
      ? window.S.previewFullList : (window.S.previewList || []);
    var srcs = wikiSourcesForPool(pool);
    btn.classList.toggle('hidden', srcs.length === 0);
  }
  window.updatePreviewWikiButton = updatePreviewWikiButton;

  window.togglePreviewWiki = function() {
    var modal = document.getElementById('preview-wiki-modal');
    if (!modal) return;
    if (!modal.classList.contains('hidden')) { window.closePreviewWiki(); return; }
    var srcs = wikiSourcesForPool(window.S.previewFullList || window.S.previewList || []);
    if (!srcs.length) return;
    var wikis = window.S.sourceWikis || {};
    var html = '';
    var title = '';
    srcs.forEach(function(src) {
      var w = wikis[src];
      if (!w) return;
      if (!title) title = w.title || (src + ' · 小百科');
      (w.sections || []).forEach(function(sec) {
        html += '<div class="wiki-section"><div class="wiki-section-title">' + escHtml(sec.name || '') + '</div>';
        (sec.items || []).forEach(function(it) {
          html += '<div class="wiki-item"><div class="wiki-item-title">' + escHtml(it.title || '') + '</div>';
          if (it.content) html += '<div class="wiki-item-content">' + escHtml(it.content) + '</div>';
          if (it.code) html += '<pre class="wiki-code">' + escHtml(it.code) + '</pre>';
          html += '</div>';
        });
        html += '</div>';
      });
    });
    var titleEl = document.getElementById('preview-wiki-title');
    if (titleEl) titleEl.textContent = title || '小百科';
    var bodyEl = document.getElementById('preview-wiki-body');
    if (bodyEl) bodyEl.innerHTML = html;
    modal.classList.remove('hidden');
  };

  window.closePreviewWiki = function() {
    var m = document.getElementById('preview-wiki-modal');
    if (m) m.classList.add('hidden');
  };

  function toggleTopWrongFilter(enabled) {
    window.S.previewTopWrongEnabled = enabled;
    savePreviewViewState();
    applyTopWrongFilter();
    renderPreviewView();
  }

  function applyTopWrongFilter() {
    if (!window.S.previewFullList.length) return;
    if (window.S.previewTopWrongEnabled) {
      window.S.previewList = window.S.previewFullList.slice().sort(function(a, b) {
        var rankA = window.isTopNWrongQuestion(a, 40);
        var rankB = window.isTopNWrongQuestion(b, 40);
        return (rankA || 999) - (rankB || 999);
      });
    } else {
      window.S.previewList = window.S.previewFullList.slice();
    }
    window.S.previewIndex = 0;
  }

  function togglePreviewView() {
    window.S.previewViewMode = window.S.previewViewMode === 'card' ? 'list' : 'card';
    savePreviewViewState();
    renderPreviewView();
  }

  function savePreviewViewState() {
    localStorage.setItem('previewViewState', JSON.stringify({
      viewMode: window.S.previewViewMode,
      cylinder: window.S.cylinderModeEnabled,
      topWrong: window.S.previewTopWrongEnabled
    }));
  }

  function renderPreviewView() {
    var cardEl = document.getElementById('preview-card');
    var listEl = document.getElementById('preview-list');
    var navEl = document.getElementById('preview-card-nav');
    var toggleEl = document.getElementById('preview-view-toggle');
    var cylinderRow = document.getElementById('cylinder-toggle-row');

    if (window.S.previewViewMode === 'card') {
      cardEl.classList.remove('hidden');
      listEl.classList.add('hidden');
      navEl.classList.remove('hidden');
      toggleEl.textContent = '☰';
      toggleEl.title = '切换为列表视图';
      cylinderRow.classList.add('hidden');
      listEl.removeEventListener('scroll', onVirtualScroll);
      listEl.style.height = '';
      listEl.style.overflowY = '';
      listEl.style.scrollbarWidth = '';
      disableCylinderMode();
      renderPreviewItem();
    } else {
      cardEl.classList.add('hidden');
      listEl.classList.remove('hidden');
      navEl.classList.add('hidden');
      toggleEl.textContent = '⊟';
      toggleEl.title = '切换为卡片视图';
      cylinderRow.classList.remove('hidden');
      renderPreviewList();
      if (window.S.cylinderModeEnabled) {
        requestAnimationFrame(function() { enableCylinderMode(); });
      }
    }
    document.getElementById('preview-info').textContent = window.S.previewTopWrongEnabled ? '错题TOP' : '预览模式';
    updatePreviewCounter();
    updatePreviewWikiButton();
  }

  function updatePreviewCounter() {
    var el = document.getElementById('preview-counter');
    if (!el) return;
    var total = window.S.previewList.length;
    if (window.S.previewViewMode === 'card') {
      el.innerHTML = '<span id="jump-counter" style="cursor:pointer;color: var(--primary)" title="点击跳转">' + (window.S.previewIndex + 1) + '</span> / ' + total;
    } else if (window.S.cylinderModeEnabled) {
      el.innerHTML = '<span id="jump-counter" style="cursor:pointer;color: var(--primary)" title="点击跳转">?</span> / ' + total;
    } else {
      el.textContent = total + ' 题';
    }
    var jumpEl = document.getElementById('jump-counter');
    if (jumpEl) jumpEl.onclick = jumpToQuestion;
  }

  function toggleCylinderMode(enabled) {
    window.S.cylinderModeEnabled = enabled;
    savePreviewViewState();
    if (enabled) {
      window.S.virtualListState.enabled = false;
      renderPreviewList();
      enableCylinderMode();
    } else {
      disableCylinderMode();
      renderPreviewList();
    }
  }

  function enableCylinderMode() {
    var listEl = document.getElementById('preview-list');
    if (!listEl) return;
    listEl.classList.add('cylinder-mode');
    listEl.querySelectorAll('.pv-list-detail').forEach(function(d) { d.classList.remove('show', 'half-show'); });
    listEl.querySelectorAll('.pv-list-arrow').forEach(function(a) { a.style.transform = ''; });
    listEl.querySelectorAll('.pv-list-item').forEach(function(item) {
      item.style.transform = '';
      item.style.opacity = '';
      item.classList.remove('focused', 'adjacent', 'far');
    });
    window.addEventListener('scroll', onCylinderScroll, { passive: true });
    window.addEventListener('keydown', onCylinderKeyDown);
    window.addEventListener('keyup', onCylinderKeyUp);
    window.S.cylinderLocked = false;
    requestAnimationFrame(function() {
      window.S.cylinderLocked = true;
      var firstHeader = listEl.querySelector('.pv-list-header');
      if (firstHeader) firstHeader.scrollIntoView({ block: 'center' });
      requestAnimationFrame(function() { cylinderScrollFx(); });
      setTimeout(function() {
        window.S.cylinderLocked = false;
        if (window.S.cylinderModeEnabled) cylinderSettle();
      }, 400);
    });
  }

  function disableCylinderMode() {
    var listEl = document.getElementById('preview-list');
    if (!listEl) return;
    listEl.classList.remove('cylinder-mode');
    listEl.querySelectorAll('.pv-list-item').forEach(function(item) {
      item.style.transform = '';
      item.style.opacity = '';
      item.classList.remove('focused', 'adjacent', 'far');
    });
    listEl.querySelectorAll('.pv-list-detail').forEach(function(d) { d.classList.remove('show', 'half-show'); });
    listEl.querySelectorAll('.pv-list-arrow').forEach(function(a) { a.style.transform = ''; });
    window.removeEventListener('scroll', onCylinderScroll);
    window.removeEventListener('keydown', onCylinderKeyDown);
    window.removeEventListener('keyup', onCylinderKeyUp);
    if (window.S.cylinderRafId) { cancelAnimationFrame(window.S.cylinderRafId); window.S.cylinderRafId = null; }
    if (window.S.cylinderSettleTimer) { clearTimeout(window.S.cylinderSettleTimer); window.S.cylinderSettleTimer = null; }
    if (window.S.cylinderAutoScrollId) { cancelAnimationFrame(window.S.cylinderAutoScrollId); window.S.cylinderAutoScrollId = null; }
    window.S.cylinderLocked = false;
    window.S.cylinderKeyState = { ArrowUp: false, ArrowDown: false, ArrowRight: false, ArrowLeft: false };
  }

  function onCylinderScroll() {
    if (!window.S.cylinderModeEnabled || window.S.cylinderLocked) return;
    if (window.S.cylinderRafId) return;
    window.S.cylinderRafId = requestAnimationFrame(function() {
      window.S.cylinderRafId = null;
      cylinderScrollFx();
    });
    if (window.S.cylinderSettleTimer) clearTimeout(window.S.cylinderSettleTimer);
    window.S.cylinderSettleTimer = setTimeout(cylinderSettle, 200);
  }

  function cylinderScrollFx() {
    var listEl = document.getElementById('preview-list');
    if (!listEl || !listEl.classList.contains('cylinder-mode')) return;
    var items = listEl.querySelectorAll('.pv-list-item');
    if (items.length === 0) return;
    var viewCenter = window.innerHeight / 2;
    var radius = viewCenter * 0.8;
    items.forEach(function(item) {
      var rc = item.getBoundingClientRect();
      var itemCenter = rc.top + rc.height / 2;
      var dist = Math.abs(itemCenter - viewCenter);
      var t = Math.min(1, dist / radius);
      var e = t * t;
      item.style.transform = 'scale(' + (1 - e * 0.22).toFixed(3) + ')';
      item.style.opacity = (1 - e * 0.72).toFixed(3);
    });
  }

  function cylinderSettle() {
    if (!window.S.cylinderModeEnabled || window.S.cylinderLocked) return;
    var listEl = document.getElementById('preview-list');
    if (!listEl) return;
    var items = Array.from(listEl.querySelectorAll('.pv-list-item'));
    if (items.length === 0) return;
    var viewCenter = window.innerHeight / 2;
    var closestIdx = 0, closestDist = Infinity;
    items.forEach(function(item, i) {
      var hdr = item.querySelector('.pv-list-header');
      if (!hdr) return;
      var rc = hdr.getBoundingClientRect();
      var dist = Math.abs(rc.top + rc.height / 2 - viewCenter);
      if (dist < closestDist) { closestDist = dist; closestIdx = i; }
    });
    items.forEach(function(item) {
      var d = item.querySelector('.pv-list-detail');
      var a = item.querySelector('.pv-list-arrow');
      if (d) d.style.transition = 'none';
      if (a) a.style.transition = 'none';
    });
    items.forEach(function(item, i) {
      var d = item.querySelector('.pv-list-detail');
      var a = item.querySelector('.pv-list-arrow');
      if (i === closestIdx) {
        if (d) d.classList.add('show');
        if (a) a.style.transform = 'rotate(180deg)';
      } else {
        if (d) d.classList.remove('show', 'half-show');
        if (a) a.style.transform = '';
      }
    });
    void items[closestIdx].offsetHeight;
    var targetItem = items[closestIdx];
    var targetHeader = targetItem.querySelector('.pv-list-header');
    var hdrRc = targetHeader.getBoundingClientRect();
    var expandedRc = targetItem.getBoundingClientRect();
    var ideal = Math.round(window.scrollY + expandedRc.top + expandedRc.height / 2 - viewCenter);
    var maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    if (expandedRc.height > window.innerHeight * 0.85) {
      var topAlign = Math.round(window.scrollY + hdrRc.top - 48);
      window.scrollTo({ top: Math.max(0, Math.min(maxScroll, topAlign)), behavior: 'auto' });
    } else {
      window.scrollTo({ top: Math.max(0, Math.min(maxScroll, ideal)), behavior: 'auto' });
    }
    items.forEach(function(item) {
      var d = item.querySelector('.pv-list-detail');
      var a = item.querySelector('.pv-list-arrow');
      if (d) d.style.transition = '';
      if (a) a.style.transition = '';
    });
    cylinderScrollFx();
  }

  function onCylinderKeyDown(e) {
    if (!window.S.cylinderModeEnabled) return;
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable) return;
    var key = e.key;
    if (['ArrowUp', 'ArrowDown', 'ArrowRight', 'ArrowLeft'].indexOf(key) < 0) return;
    e.preventDefault();
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      if (window.S.cylinderKeyState[key]) return;
      window.S.cylinderKeyState[key] = true;
      cylinderStepTo(key === 'ArrowDown' ? 1 : -1);
      return;
    }
    if (key === 'ArrowRight' || key === 'ArrowLeft') {
      if (window.S.cylinderKeyState[key]) return;
      window.S.cylinderKeyState[key] = true;
      cylinderAutoScrollStart(key === 'ArrowRight' ? 1 : -1);
    }
  }

  function onCylinderKeyUp(e) {
    if (!window.S.cylinderModeEnabled) return;
    var key = e.key;
    if (['ArrowUp', 'ArrowDown', 'ArrowRight', 'ArrowLeft'].indexOf(key) < 0) return;
    window.S.cylinderKeyState[key] = false;
    if (key === 'ArrowRight' || key === 'ArrowLeft') cylinderAutoScrollStop();
  }

  function cylinderStepTo(offset) {
    var listEl = document.getElementById('preview-list');
    if (!listEl) return;
    var items = Array.from(listEl.querySelectorAll('.pv-list-item'));
    if (items.length === 0) return;
    window.S.cylinderLocked = true;
    if (window.S.cylinderSettleTimer) { clearTimeout(window.S.cylinderSettleTimer); window.S.cylinderSettleTimer = null; }
    var viewCenter = window.innerHeight / 2;
    var closestIdx = 0, closestDist = Infinity;
    items.forEach(function(item, i) {
      var hdr = item.querySelector('.pv-list-header');
      if (!hdr) return;
      var rc = hdr.getBoundingClientRect();
      var dist = Math.abs(rc.top + rc.height / 2 - viewCenter);
      if (dist < closestDist) { closestDist = dist; closestIdx = i; }
    });
    var targetIdx = Math.max(0, Math.min(items.length - 1, closestIdx + offset));
    if (targetIdx === closestIdx) { window.S.cylinderLocked = false; return; }
    items.forEach(function(item) {
      var d = item.querySelector('.pv-list-detail');
      var a = item.querySelector('.pv-list-arrow');
      if (d) d.style.transition = 'none';
      if (a) a.style.transition = 'none';
    });
    items.forEach(function(item, i) {
      var d = item.querySelector('.pv-list-detail');
      var a = item.querySelector('.pv-list-arrow');
      if (i === targetIdx) {
        if (d) d.classList.add('show');
        if (a) a.style.transform = 'rotate(180deg)';
      } else {
        if (d) d.classList.remove('show', 'half-show');
        if (a) a.style.transform = '';
      }
    });
    void items[targetIdx].offsetHeight;
    var targetItem = items[targetIdx];
    var targetHeader = targetItem.querySelector('.pv-list-header');
    var hdrRc = targetHeader.getBoundingClientRect();
    var expandedRc = targetItem.getBoundingClientRect();
    var ideal = Math.round(window.scrollY + expandedRc.top + expandedRc.height / 2 - viewCenter);
    var maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    if (expandedRc.height > window.innerHeight * 0.85) {
      var topAlign = Math.round(window.scrollY + hdrRc.top - 48);
      window.scrollTo({ top: Math.max(0, Math.min(maxScroll, topAlign)), behavior: 'auto' });
    } else {
      window.scrollTo({ top: Math.max(0, Math.min(maxScroll, ideal)), behavior: 'auto' });
    }
    items.forEach(function(item) {
      var d = item.querySelector('.pv-list-detail');
      var a = item.querySelector('.pv-list-arrow');
      if (d) d.style.transition = '';
      if (a) a.style.transition = '';
    });
    window.S.cylinderLocked = false;
    cylinderScrollFx();
  }

  function cylinderAutoScrollStart(dir) {
    var listEl = document.getElementById('preview-list');
    if (!listEl) return;
    listEl.querySelectorAll('.pv-list-detail').forEach(function(d) { d.classList.remove('show', 'half-show'); });
    listEl.querySelectorAll('.pv-list-arrow').forEach(function(a) { a.style.transform = ''; });
    listEl.querySelectorAll('.pv-list-item').forEach(function(item) {
      item.style.transform = '';
      item.style.opacity = '';
    });
    var speed = 8;
    function tick() {
      if (!window.S.cylinderKeyState['ArrowRight'] && !window.S.cylinderKeyState['ArrowLeft']) {
        window.S.cylinderAutoScrollId = null;
        if (window.S.cylinderModeEnabled) cylinderSettle();
        return;
      }
      window.scrollBy(0, dir * speed);
      window.S.cylinderAutoScrollId = requestAnimationFrame(tick);
    }
    window.S.cylinderAutoScrollId = requestAnimationFrame(tick);
  }

  function cylinderAutoScrollStop() {
    // tick detects key release and auto-settles
  }

  function renderPreviewItem() {
    if (window.S.previewIndex < 0) window.S.previewIndex = 0;
    if (window.S.previewIndex >= window.S.previewList.length) window.S.previewIndex = window.S.previewList.length - 1;
    var q = window.S.previewList[window.S.previewIndex];
    if (!q) return;
    var typeLabel = ({ single_choice: '单选', multiple_choice: '多选', true_false: '判断', calculation: '计算', subjective: '主观', fill_blank: '填空' })[q.type] || '';
    var metaParts = [];
    if (q.chapter) metaParts.push(q.chapter);
    if (typeLabel) metaParts.push(typeLabel);
    if (Object.keys(window.sourceData).length > 1) metaParts.push(q.source);

    updatePreviewCounter();

    var html = '';
    var topWrong = window.isTopNWrongQuestion(q, 40);
    if (topWrong) html += '<div class="top-wrong-badge">错题TOP' + topWrong + '</div>';
    var ck = window.qKey(q);
    var qa = window.S.quizAnalysis && window.S.quizAnalysis.byQuestion && window.S.quizAnalysis.byQuestion[ck];
    if (qa && qa.countCorrect > 0) {
      html += '<div class="top-correct-badge">正确' + qa.countCorrect + '次</div>';
    }
    html += '<div class="question-meta">' + metaParts.join(' · ') + '</div>';
    var answerTag = '';
    if (q.type === 'single_choice' || q.type === 'multiple_choice') {
      answerTag = ' <span class="preview-answer-tag">' + (q.answer || '') + '</span>';
    } else if (q.type === 'true_false') {
      answerTag = ' <span class="preview-answer-tag">' + (q.answer === '正确' ? '正确' : q.answer === '错误' ? '错误' : '') + '</span>';
    }
    // 填空题：先处理引号格式化，再替换 {$N} 为可点击的空白
    var qText = q.question || '';
    if (q.type === 'fill_blank') {
      // 先转义并处理 @i/@d 和引号格式化（返回 HTML）
      var formattedHtml = window.formatQuestionQuotes(escHtml(qText));
      // 用占位符保护 {$N}（在 HTML 中替换）
      formattedHtml = formattedHtml.replace(/\{\$(\d+)\}/g, function(m, id) {
        return '___FILLBLANK_PH_' + id + '___';
      });
      // 恢复占位符为可点击 span
      var ans = q.answer || {};
      var opts = q.options || [];
      formattedHtml = formattedHtml.replace(/___FILLBLANK_PH_(\d+)___/g, function(m, id) {
        var label = ans[id] || '?';
        var opt = opts.find(function(o) { return o.label === label; });
        var answerText = opt ? opt.text : label;
        return '<span class="fillblank-preview-blank" data-id="' + id + '" data-label="' + label + '" data-answer="' + escHtml(answerText) + '" onclick="window.toggleFillBlankPreview(this, event)">_______</span>';
      });
      html += '<div class="question-text latex-skipped" onclick="window.togglePreviewAnswer(event)">' + formattedHtml + '</div>';
    } else {
      // 其他题型：先 escHtml，再 formatQuestionQuotes
      html += '<div class="question-text" onclick="window.togglePreviewAnswer(event)">' + window.formatQuestionQuotes(escHtml(qText)) + answerTag + '</div>';
    }

    // 内嵌图表（折线/散点/柱状/表格）
    var chartSpec = window.getChartSpec ? window.getChartSpec(q) : null;
    if (chartSpec) {
      html += '<div class="question-chart" id="preview-chart"></div>';
    }

    if (q.type === 'calculation' && q.table && q.table.headers && q.table.rows) {
      html += '<div class="calc-table-wrap"><table class="calc-table"><thead><tr>';
      q.table.headers.forEach(function(h) { html += '<th class="latex-host" data-latex-mode="mix">' + escHtml(h) + '</th>'; });
      html += '</tr></thead><tbody>';
      q.table.rows.forEach(function(row) {
        html += '<tr>';
        row.forEach(function(cell) { html += '<td class="latex-host" data-latex-mode="mix">' + escHtml(cell) + '</td>'; });
        html += '</tr>';
      });
      html += '</tbody></table></div>';
      if (q.sub_questions) {
        q.sub_questions.forEach(function(sq) {
          html += '<div class="preview-sub-q"><b>第' + sq.id + '问：</b>' + escHtml(sq.text) + '</div>';
        });
      }
    }
    if (q.type === 'true_false') {
      html += '<div class="preview-options">';
      html += '<div class="review-option' + (q.answer === '正确' ? ' correct' : ' neutral') + '">正确' + (q.answer === '正确' ? ' ✓' : '') + '</div>';
      html += '<div class="review-option' + (q.answer === '错误' ? ' correct' : ' neutral') + '">错误' + (q.answer === '错误' ? ' ✓' : '') + '</div>';
      html += '</div>';
    } else if (q.options && q.options.length > 0) {
      html += '<div class="preview-options">';
      q.options.forEach(function(opt) {
        var label = opt.label || '';
        var isCorrect = q.type === 'multiple_choice' ? (q.answer || '').indexOf(label) >= 0 : label === q.answer;
        // tips 悬浮提示
        var tipAttr = '';
        if (opt.tips) {
          var tipText = '';
          if (opt.tips['attribution']) tipText += '【' + opt.tips['attribution'] + '】';
          if (opt.tips['translation']) tipText += opt.tips['translation'];
          if (tipText) tipAttr = ' data-tip="' + escHtml(tipText) + '"';
        }
        html += '<div class="review-option' + (isCorrect ? ' correct' : ' neutral') + '" ' + tipAttr + '>' + label + (label ? '. ' : '') + window.formatOptionQuotes(escHtml(opt.text || '')) + (isCorrect ? ' ✓' : '') + '</div>';
      });
      html += '</div>';
    }
    if (q.type === 'calculation' || q.type === 'subjective' || q.type === 'fill_blank') {
      html += '<div class="preview-answer hidden" id="preview-answer">';
      html += buildPreviewAnswerHtml(q);
      html += '</div>';
    }
    var previewNoteKey = window.qKey(q);
    var previewNote = window.wrongBookNotes && window.wrongBookNotes[previewNoteKey];
    if (previewNote) {
      html += '<div class="note-display">📝 备注：' + escHtml(previewNote) + '</div>';
    }
    document.getElementById('preview-card').innerHTML = html;
    if (chartSpec) {
      var chartEl = document.getElementById('preview-chart');
      if (chartEl && window.renderQuestionChart) {
        try { window.renderQuestionChart(chartSpec, chartEl); } catch(e) { console.error('preview chart', e); }
      }
    }
    if (window.latexizeAll) { try { window.latexizeAll(document.getElementById('preview-card')); } catch(e) {} }
    document.getElementById('btn-preview-prev').disabled = window.S.previewIndex === 0;
    document.getElementById('btn-preview-next').disabled = window.S.previewIndex === window.S.previewList.length - 1;
  }

  function buildPreviewAnswerHtml(q) {
    var html = '';
    if (q.type === 'true_false') {
      html += '<div class="review-answer correct-ans">正确答案：' + escHtml(q.answer) + '</div>';
    } else if (q.type === 'calculation') {
      var ans = q.answer || {};
      // 步骤题：逐问展示 + LaTeX 渲染
      if (ans.steps) {
        html += '<div class="review-answer correct-ans"><div style="font-weight:600;margin-bottom:6px">📝 步骤题（每问带分）</div>';
        Object.keys(ans).forEach(function(k){
          if (k === 'steps') return;
          var a = ans[k] || {};
          var v = a.value !== undefined ? String(a.value) : '?';
          var p = a.points != null ? a.points : 1;
          var ref = a.reference || v;
          // 步骤答案可能含 $...$ 包裹（如 "$V_\sigma = \dfrac{\sigma}{\bar{x}}$"），用 mix 模式按 $...$ 切分
          html += '<div class="step-row" style="margin:6px 0;padding:6px 8px;background:rgba(127,127,127,0.06);border-radius:6px">';
          html += '<div style="font-size:12px;color: var(--text-secondary)">第' + k + '问（' + p + '分）</div>';
          html += '<div class="latex-host step-ref" data-latex-mode="mix" data-latex-raw="' + escHtml(ref) + '"></div>';
          html += '</div>';
        });
        html += '</div>';
      } else {
        html += '<div class="review-answer correct-ans">正确答案：' + escHtml(window.formatAnswer(q)) + '</div>';
      }
    } else if (q.type === 'subjective') {
      var ansData = q.answer || {};
      var ref = ansData.reference || '';
      html += '<div class="review-answer correct-ans">参考答案：' + escHtml(ref || JSON.stringify(ansData)) + '</div>';
      if (ansData.min_match) html += '<div style="font-size:12px;color: var(--text-secondary);margin-top:4px">最低匹配度：' + Math.round(ansData.min_match * 100) + '%</div>';
    } else if (q.type === 'fill_blank') {
      var ans = q.answer || {};
      var opts = q.options || [];
      // 完整文章：{$N} 替换为选项全文
      // 顺序很关键：先转义 + 引号格式化，再插入 span，避免引号正则破坏 span 属性
      var fullText = window.formatQuestionQuotes(escHtml(q.question || '')).replace(/\{\$(\d+)\}/g, function(m, id) {
        var label = ans[id] || '?';
        var opt = opts.find(function(o) { return o.label === label; });
        return '<span class="fillblank-answer-text fillblank-correct">' + escHtml(opt ? opt.text : label) + '</span>';
      });
      html += '<div class="review-answer correct-ans">正确答案：';
      Object.keys(ans).forEach(function(k) {
        var label = ans[k];
        var opt = opts.find(function(o) { return o.label === label; });
        // 显示字母编号（如 A=resilient）而非 {$N}
        html += '<span class="fillblank-answer-text fillblank-correct">' + label + '=' + escHtml(opt ? opt.text : label) + '</span> ';
      });
      html += '</div>';
      html += '<div class="fillblank-full-article">' + fullText + '</div>';
    } else {
      html += '<div class="review-answer correct-ans">正确答案：' + escHtml(q.answer) + '</div>';
    }
    return html;
  }

  function renderPreviewList() {
    var typeLabels = { single_choice: '单选', multiple_choice: '多选', true_false: '判断', calculation: '计算', subjective: '主观', fill_blank: '填空' };
    window.S.virtualListState.startIndex = 0;
    window.S.virtualListState.endIndex = 0;
    window.S.virtualListState.enabled = window.S.previewList.length > 500 && !window.S.cylinderModeEnabled;
    if (!window.S.virtualListState.enabled) {
      var html = '';
      window.S.previewList.forEach(function(q, i) {
        html += buildPreviewListItemHTML(q, i, typeLabels);
      });
      document.getElementById('preview-list').innerHTML = html;
      if (window.latexizeAll) { try { window.latexizeAll(document.getElementById('preview-list')); } catch(e) {} }
      var pe = document.getElementById('preview-list');
      pe.style.height = '';
      pe.style.overflowY = '';
      return;
    }
    var totalHeight = window.S.previewList.length * window.S.virtualListState.itemHeight;
    window.S.virtualListState.buffer = 30;
    var wrapperHtml = '<div id="virtual-list-wrapper" style="height:' + totalHeight + 'px;position:relative"></div>';
    document.getElementById('preview-list').innerHTML = wrapperHtml;
    var listEl = document.getElementById('preview-list');
    listEl.removeEventListener('scroll', onVirtualScroll);
    listEl.addEventListener('scroll', onVirtualScroll, { passive: true });
    var headerEl = document.querySelector('.preview-header');
    if (headerEl) {
      var headerH = headerEl.offsetHeight || 40;
      listEl.style.height = 'calc(100vh - ' + (headerH + 40) + 'px)';
      listEl.style.overflowY = 'scroll';
      listEl.style.scrollbarWidth = 'none';
    }
    void listEl.offsetHeight;
    updateVirtualList();
  }

  function buildPreviewListItemHTML(q, i, typeLabels) {
    var typeLabel = typeLabels[q.type] || '';
    var metaParts = [];
    if (q.chapter) metaParts.push(q.chapter);
    if (typeLabel) metaParts.push(typeLabel);
    if (Object.keys(window.sourceData).length > 1) metaParts.push(q.source);
    var brief = q.question.length > 50 ? q.question.substring(0, 50) + '...' : q.question;
    var listItemNoteKey = window.qKey(q);
    var listItemHasNote = !!(window.wrongBookNotes && window.wrongBookNotes[listItemNoteKey]);

    var html = '<div class="pv-list-item' + (listItemHasNote ? ' has-note' : '') + '" data-index="' + i + '" onclick="togglePreviewListItem(this)" onmouseenter="hoverPreviewItem(this)" onmouseleave="unhoverPreviewItem(this)">';
    html += '<div class="pv-list-header">';
    var listTopWrong = window.isTopNWrongQuestion(q, 40);
    html += '<span class="pv-list-num">' + (i + 1) + (listTopWrong ? ' <span class="top-wrong-badge-list">TOP' + listTopWrong + '</span>' : '') + '</span>';
    html += '<span class="pv-list-meta">' + escHtml(metaParts.join(' · ')) + '</span>';
    html += '<span class="pv-list-brief latex-host" data-latex-mode="mix" data-latex-raw="' + escHtml(brief) + '"></span>';
    html += '<span class="pv-list-arrow">&#9662;</span>';
    html += '</div>';
    html += '<div class="pv-list-detail">';
    var listAnswerTag = '';
    if (q.type === 'single_choice' || q.type === 'multiple_choice') {
      listAnswerTag = ' <span class="preview-answer-tag">' + (q.answer || '') + '</span>';
    } else if (q.type === 'true_false') {
      listAnswerTag = ' <span class="preview-answer-tag">' + (q.answer === '正确' ? '正确' : q.answer === '错误' ? '错误' : '') + '</span>';
    }
    html += '<div class="question-text" style="font-size:15px;margin-bottom:12px">' + window.formatQuestionQuotes(escHtml(q.question)) + listAnswerTag + '</div>';

    // 内嵌图表（折线/散点/柱状/表格）
    var listChartSpec = window.getChartSpec ? window.getChartSpec(q) : null;
    if (listChartSpec) {
      html += '<div class="question-chart" id="preview-list-chart-' + i + '"></div>';
    }

    if (q.type === 'calculation' && q.table && q.table.headers && q.table.rows) {
      html += '<div class="calc-table-wrap"><table class="calc-table"><thead><tr>';
      q.table.headers.forEach(function(h) { html += '<th class="latex-host" data-latex-mode="mix">' + escHtml(h) + '</th>'; });
      html += '</tr></thead><tbody>';
      q.table.rows.forEach(function(row) {
        html += '<tr>';
        row.forEach(function(cell) { html += '<td class="latex-host" data-latex-mode="mix">' + escHtml(cell) + '</td>'; });
        html += '</tr>';
      });
      html += '</tbody></table></div>';
      if (q.sub_questions) {
        q.sub_questions.forEach(function(sq) {
          html += '<div class="preview-sub-q"><b>第' + sq.id + '问：</b>' + escHtml(sq.text) + '</div>';
        });
      }
    }
    if (q.type === 'true_false') {
      html += '<div class="review-option' + (q.answer === '正确' ? ' correct' : ' neutral') + '">正确' + (q.answer === '正确' ? ' ✓' : '') + '</div>';
      html += '<div class="review-option' + (q.answer === '错误' ? ' correct' : ' neutral') + '">错误' + (q.answer === '错误' ? ' ✓' : '') + '</div>';
    } else if (q.options && q.options.length > 0) {
      q.options.forEach(function(opt) {
        var label = opt.label || '';
        var isCorrect = q.type === 'multiple_choice' ? (q.answer || '').indexOf(label) >= 0 : label === q.answer;
        html += '<div class="review-option' + (isCorrect ? ' correct' : ' neutral') + '">' + label + (label ? '. ' : '') + window.formatOptionQuotes(escHtml(opt.text || '')) + (isCorrect ? ' ✓' : '') + '</div>';
      });
    }
    if (q.type === 'calculation' || q.type === 'subjective') {
      html += buildPreviewAnswerHtml(q);
    }
    var listNoteKey = window.qKey(q);
    var listNote = window.wrongBookNotes && window.wrongBookNotes[listNoteKey];
    if (listNote) {
      html += '<div class="note-display">📝 备注：' + escHtml(listNote) + '</div>';
    }
    html += '</div></div>';
    return html;
  }

  function onVirtualScroll() {
    if (!window.S.virtualListState.enabled) return;
    if (window.S.virtualListState.scrollTimer) clearTimeout(window.S.virtualListState.scrollTimer);
    window.S.virtualListState.scrollTimer = setTimeout(function() {
      updateVirtualList();
    }, 16);
  }

  function updateVirtualList() {
    if (!window.S.virtualListState.enabled) return;
    var listEl = document.getElementById('preview-list');
    var wrapperEl = document.getElementById('virtual-list-wrapper');
    if (!wrapperEl) return;
    var scrollTop = listEl.scrollTop;
    var viewHeight = listEl.clientHeight;
    var startIdx = Math.max(0, Math.floor(scrollTop / window.S.virtualListState.itemHeight) - window.S.virtualListState.buffer);
    var endIdx = Math.min(window.S.previewList.length - 1, Math.ceil((scrollTop + viewHeight) / window.S.virtualListState.itemHeight) + window.S.virtualListState.buffer);
    if (startIdx === window.S.virtualListState.startIndex && endIdx === window.S.virtualListState.endIndex) return;
    window.S.virtualListState.startIndex = startIdx;
    window.S.virtualListState.endIndex = endIdx;
    var typeLabels = { single_choice: '单选', multiple_choice: '多选', true_false: '判断', calculation: '计算', subjective: '主观', fill_blank: '填空' };
    var html = '';
    html += '<div style="height:' + (startIdx * window.S.virtualListState.itemHeight) + 'px"></div>';
    for (var i = startIdx; i <= endIdx && i < window.S.previewList.length; i++) {
      html += buildPreviewListItemHTML(window.S.previewList[i], i, typeLabels);
    }
    var remaining = window.S.previewList.length - endIdx - 1;
    if (remaining > 0) {
      html += '<div style="height:' + (remaining * window.S.virtualListState.itemHeight) + 'px"></div>';
    }
    wrapperEl.innerHTML = html;
    if (window.latexizeAll) { try { window.latexizeAll(wrapperEl); } catch(e) {} }
    // 填充每个 item 的 chart 容器
    if (window.renderQuestionChart) {
      wrapperEl.querySelectorAll('.question-chart[id^="preview-list-chart-"]').forEach(function(chartEl) {
        var idx = parseInt(chartEl.id.replace('preview-list-chart-', ''), 10);
        var q = window.S.previewList[idx];
        if (!q) return;
        var spec = window.getChartSpec ? window.getChartSpec(q) : null;
        if (!spec) return;
        try { window.renderQuestionChart(spec, chartEl); } catch(e) { console.error('list chart', e); }
      });
    }
    if (window.S.cylinderModeEnabled) {
      setTimeout(function() { cylinderSettle(); }, 0);
    }
  }

  function hoverPreviewItem(el) {
    if (window.S.isTouchDevice) return;
    var detail = el.querySelector('.pv-list-detail');
    var arrow = el.querySelector('.pv-list-arrow');
    if (!detail || detail.classList.contains('show')) return;
    detail.style.transition = 'none';
    detail.classList.add('show');
    if (arrow) arrow.style.transform = 'rotate(180deg)';
    void detail.offsetHeight;
    detail.style.transition = '';
    el.dataset.hoverOpen = '1';
  }
  function unhoverPreviewItem(el) {
    if (window.S.isTouchDevice) return;
    if (el.dataset.hoverOpen !== '1') return;
    var detail = el.querySelector('.pv-list-detail');
    var arrow = el.querySelector('.pv-list-arrow');
    if (!detail) return;
    detail.classList.remove('show');
    if (arrow) arrow.style.transform = '';
    delete el.dataset.hoverOpen;
  }

  function togglePreviewListItem(el) {
    if (window.S.cylinderModeEnabled) {
      return;
    }
    delete el.dataset.hoverOpen;
    var detail = el.querySelector('.pv-list-detail');
    var arrow = el.querySelector('.pv-list-arrow');
    var isOpen = detail.classList.contains('show');
    detail.classList.toggle('show', !isOpen);
    arrow.innerHTML = '&#9662;';
    arrow.style.transform = isOpen ? '' : 'rotate(180deg)';
  }

  function jumpToQuestion() {
    if (!window.S.previewList.length) return;
    showJumpDialog();
  }

  function showJumpDialog() {
    var existing = document.getElementById('jump-dialog');
    if (existing) existing.remove();
    var dialog = document.createElement('div');
    dialog.id = 'jump-dialog';
    dialog.innerHTML = '<div class="jump-dialog-overlay"></div>' +
      '<div class="jump-dialog-box">' +
      '<div class="jump-dialog-title">跳转到题目</div>' +
      '<div class="jump-dialog-hint">输入题号 (1-' + window.S.previewList.length + ')</div>' +
      '<input type="number" class="jump-dialog-input" min="1" max="' + window.S.previewList.length + '" value="' + (window.S.previewIndex + 1) + '">' +
      '<div class="jump-dialog-btns">' +
      '<button class="jump-dialog-btn cancel">取消</button>' +
      '<button class="jump-dialog-btn confirm">确定</button>' +
      '</div></div>';
    document.body.appendChild(dialog);
    var input = dialog.querySelector('.jump-dialog-input');
    var cancelBtn = dialog.querySelector('.jump-dialog-btn.cancel');
    var confirmBtn = dialog.querySelector('.jump-dialog-btn.confirm');
    var overlay = dialog.querySelector('.jump-dialog-overlay');
    function close() { dialog.remove(); }
    function doJump() {
      var n = parseInt(input.value, 10);
      if (isNaN(n) || n < 1 || n > window.S.previewList.length) {
        input.style.borderColor = '#d73522ff';
        input.focus();
        return;
      }
      close();
      var targetIdx = n - 1;
      if (window.S.previewViewMode === 'list' && window.S.cylinderModeEnabled) {
        var listEl = document.getElementById('preview-list');
        if (!listEl) return;
        var items = listEl.querySelectorAll('.pv-list-item');
        if (items[targetIdx]) {
          window.S.cylinderLocked = true;
          if (window.S.cylinderSettleTimer) { clearTimeout(window.S.cylinderSettleTimer); window.S.cylinderSettleTimer = null; }
          var hdr = items[targetIdx].querySelector('.pv-list-header');
          if (hdr) hdr.scrollIntoView({ block: 'center' });
          requestAnimationFrame(function() { cylinderScrollFx(); });
          setTimeout(function() { window.S.cylinderLocked = false; cylinderSettle(); }, 400);
        }
      } else {
        window.S.previewIndex = targetIdx;
        renderPreviewItem();
      }
    }
    cancelBtn.onclick = close;
    overlay.onclick = close;
    confirmBtn.onclick = doJump;
    input.onkeydown = function(e) {
      if (e.key === 'Enter') doJump();
      else if (e.key === 'Escape') close();
    };
    input.focus();
    input.select();
  }

  function previewPrev() {
    if (window.S.previewIndex > 0) {
      window.S.previewIndex--;
      renderPreviewItem();
    }
  }
  function previewNext() {
    if (window.S.previewIndex < window.S.previewList.length - 1) {
      window.S.previewIndex++;
      renderPreviewItem();
    }
  }

  // 点击空白处切换答案显示
  function togglePreviewAnswer(e) {
    var ans = document.getElementById('preview-answer');
    if (!ans) return;
    var isHidden = ans.classList.contains('hidden');
    // 答案隐藏时：点击题干空白区域（排除选项、表格、子问等）显示答案
    // 答案可见时：点击任何区域都隐藏答案（允许重复点击）
    if (isHidden) {
      if (e.target.closest('.preview-options, .calc-table-wrap, .preview-sub-q, .review-option, .step-row, .review-answer, .fillblank-full-article')) return;
      ans.classList.remove('hidden');
      if (window.latexizeAll) {
        try { window.latexizeAll(ans); } catch(err) {}
      }
    } else {
      ans.classList.add('hidden');
    }
  }

  // 填空题预览模式：点击空白处直接显示/隐藏答案
  function toggleFillBlankPreview(el, ev) {
    if (ev && ev.stopPropagation) ev.stopPropagation(); // 不要冒泡到题干去切换整题答案区
    var isRevealed = el.classList.contains('fillblank-revealed');
    if (isRevealed) {
      // 隐藏答案，显示空白
      el.classList.remove('fillblank-revealed');
      el.textContent = '_______';
    } else {
      // 显示答案
      el.classList.add('fillblank-revealed');
      el.textContent = el.dataset.answer;
    }
  }

  window.loadPreviewSelection = loadPreviewSelection;
  window.savePreviewSelection = savePreviewSelection;
  window.showPreviewConfig = showPreviewConfig;
  window.togglePreviewChip = togglePreviewChip;
  window.previewSelectAllChapters = previewSelectAllChapters;
  window.updatePreviewTypeChips = updatePreviewTypeChips;
  window.updatePreviewCount = updatePreviewCount;
  window.getPreviewPool = getPreviewPool;
  window.startPreview = startPreview;
  window.toggleTopWrongFilter = toggleTopWrongFilter;
  window.applyTopWrongFilter = applyTopWrongFilter;
  window.togglePreviewView = togglePreviewView;
  window.savePreviewViewState = savePreviewViewState;
  window.renderPreviewView = renderPreviewView;
  window.updatePreviewCounter = updatePreviewCounter;
  window.toggleCylinderMode = toggleCylinderMode;
  window.enableCylinderMode = enableCylinderMode;
  window.disableCylinderMode = disableCylinderMode;
  window.onCylinderScroll = onCylinderScroll;
  window.cylinderScrollFx = cylinderScrollFx;
  window.cylinderSettle = cylinderSettle;
  window.onCylinderKeyDown = onCylinderKeyDown;
  window.onCylinderKeyUp = onCylinderKeyUp;
  window.cylinderStepTo = cylinderStepTo;
  window.cylinderAutoScrollStart = cylinderAutoScrollStart;
  window.cylinderAutoScrollStop = cylinderAutoScrollStop;
  window.renderPreviewItem = renderPreviewItem;
  window.buildPreviewAnswerHtml = buildPreviewAnswerHtml;
  window.renderPreviewList = renderPreviewList;
  window.buildPreviewListItemHTML = buildPreviewListItemHTML;
  window.onVirtualScroll = onVirtualScroll;
  window.updateVirtualList = updateVirtualList;
  window.hoverPreviewItem = hoverPreviewItem;
  window.unhoverPreviewItem = unhoverPreviewItem;
  window.togglePreviewListItem = togglePreviewListItem;
  window.jumpToQuestion = jumpToQuestion;
  window.showJumpDialog = showJumpDialog;
  window.previewPrev = previewPrev;
  window.previewNext = previewNext;
  window.togglePreviewAnswer = togglePreviewAnswer;
  window.toggleFillBlankPreview = toggleFillBlankPreview;
})();
