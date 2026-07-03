// core/notes.js — 备注 / 分类
(function(){
  'use strict';

  function saveNote() {
    var q = window.S.quizQueue[window.S.currentIndex];
    if (!q) return;
    var key = window.qKey ? window.qKey(q) : (q.source + '::' + q.sequence);
    var valEl = document.getElementById('note-input');
    var val = valEl ? valEl.value.trim() : '';
    if (val) {
      window.S.wrongBookNotes[key] = val;
      delete window.S.wrongBookTemp[key];
      if (!window.S.wrongBookLong[key]) {
        window.S.wrongBookLong[key] = window.qObj ? window.qObj(q) : q;
      }
      try { localStorage.setItem('wrongBookTemp', JSON.stringify(window.S.wrongBookTemp)); } catch(e){}
      try { localStorage.setItem('wrongBookLong', JSON.stringify(window.S.wrongBookLong)); } catch(e){}
    } else {
      delete window.S.wrongBookNotes[key];
    }
    try { localStorage.setItem('wrongBookNotes', JSON.stringify(window.S.wrongBookNotes)); } catch(e){}
  }

  function renderNotePanel(q) {
    var key = window.qKey ? window.qKey(q) : (q.source + '::' + q.sequence);
    var inTemp = !!window.S.wrongBookTemp[key];
    var inLong = !!window.S.wrongBookLong[key];

    var catEl = document.getElementById('note-category');
    if (catEl) {
      catEl.innerHTML =
        '<span class="cat-label">分类：</span>' +
        '<span class="cat-chip' + (inTemp ? ' active' : '') + '" onclick="setWrongCategory(\'temp\')">暂时错题</span>' +
        '<span class="cat-chip' + (inLong ? ' active-long' : '') + '" onclick="setWrongCategory(\'long\')">长期记忆</span>';
    }

    var noteInput = document.getElementById('note-input');
    if (noteInput) noteInput.value = window.S.wrongBookNotes[key] || '';

    var panel = document.getElementById('note-panel');
    if (panel) {
      if (inTemp || inLong || window.S.wrongBookNotes[key]) {
        panel.classList.remove('hidden');
      } else {
        panel.classList.add('hidden');
      }
    }
  }

  function setWrongCategory(cat) {
    var q = window.S.quizQueue[window.S.currentIndex];
    var key = window.qKey ? window.qKey(q) : (q.source + '::' + q.sequence);
    if (cat === 'temp') {
      if (window.S.wrongBookTemp[key]) {
        delete window.S.wrongBookTemp[key];
      } else {
        window.S.wrongBookTemp[key] = window.qObj ? window.qObj(q) : q;
        delete window.S.wrongBookLong[key];
      }
    } else if (cat === 'long') {
      if (window.S.wrongBookLong[key]) {
        delete window.S.wrongBookLong[key];
      } else {
        window.S.wrongBookLong[key] = window.qObj ? window.qObj(q) : q;
        delete window.S.wrongBookTemp[key];
      }
    }
    try { localStorage.setItem('wrongBookTemp', JSON.stringify(window.S.wrongBookTemp)); } catch(e){}
    try { localStorage.setItem('wrongBookLong', JSON.stringify(window.S.wrongBookLong)); } catch(e){}
    renderNotePanel(q);
  }

  function toggleReadonlyNote() {
    var noteEl = document.getElementById('readonly-note');
    if (noteEl) noteEl.classList.toggle('expanded');
  }

  window.saveNote = saveNote;
  window.renderNotePanel = renderNotePanel;
  window.setWrongCategory = setWrongCategory;
  window.toggleReadonlyNote = toggleReadonlyNote;
})();
