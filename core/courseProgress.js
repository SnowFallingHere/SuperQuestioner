// core/courseProgress.js — 数据清洗交互教材进度 API（获取 / 导出 / 导入 JSON）
(function() {
  'use strict';

  var KEY = 'dataCourseProgress_v1';

  function nowIso() {
    try { return new Date().toISOString(); } catch (e) { return ''; }
  }

  function emptyProgress() {
    return {
      version: 1,
      updatedAt: '',
      current: { lessonId: null, stepId: null },
      lessons: {},
      drafts: {}
    };
  }

  function normalize(raw) {
    var base = emptyProgress();
    if (!raw || typeof raw !== 'object') return base;
    if (raw.current && typeof raw.current === 'object') {
      base.current.lessonId = raw.current.lessonId || null;
      base.current.stepId = raw.current.stepId || null;
    }
    if (raw.lessons && typeof raw.lessons === 'object') {
      Object.keys(raw.lessons).forEach(function(id) {
        var l = raw.lessons[id] || {};
        base.lessons[id] = {
          doneSteps: Array.isArray(l.doneSteps) ? l.doneSteps.slice() : [],
          completed: !!l.completed,
          updatedAt: l.updatedAt || ''
        };
      });
    }
    if (raw.drafts && typeof raw.drafts === 'object') {
      Object.keys(raw.drafts).forEach(function(id) {
        if (typeof raw.drafts[id] === 'string') base.drafts[id] = raw.drafts[id];
      });
    }
    base.updatedAt = raw.updatedAt || '';
    return base;
  }

  var cache = null;

  function read() {
    if (cache) return cache;
    try {
      var raw = localStorage.getItem(KEY);
      cache = raw ? normalize(JSON.parse(raw)) : emptyProgress();
    } catch (e) {
      cache = emptyProgress();
    }
    return cache;
  }

  function write(p) {
    cache = normalize(p);
    cache.updatedAt = nowIso();
    try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch (e) {}
    return cache;
  }

  function clone(obj) { return JSON.parse(JSON.stringify(obj)); }

  function getProgress() {
    return clone(read());
  }

  function markStepDone(lessonId, stepId, done, completed) {
    if (!lessonId) return;
    var p = read();
    if (!p.lessons[lessonId]) {
      p.lessons[lessonId] = { doneSteps: [], completed: false, updatedAt: '' };
    }
    var entry = p.lessons[lessonId];
    var idx = entry.doneSteps.indexOf(stepId);
    if (done === false) {
      if (idx >= 0) entry.doneSteps.splice(idx, 1);
    } else if (idx < 0) {
      entry.doneSteps.push(stepId);
    }
    if (typeof completed === 'boolean') entry.completed = completed;
    entry.updatedAt = nowIso();
    write(p);
  }

  function isStepDone(lessonId, stepId) {
    var p = read();
    var entry = p.lessons[lessonId];
    return !!(entry && entry.doneSteps && entry.doneSteps.indexOf(stepId) >= 0);
  }

  function setCurrent(lessonId, stepId) {
    var p = read();
    p.current = { lessonId: lessonId || null, stepId: stepId || null };
    write(p);
  }

  function getDraft(lessonId) {
    if (!lessonId) return '';
    var p = read();
    return typeof p.drafts[lessonId] === 'string' ? p.drafts[lessonId] : '';
  }

  function setDraft(lessonId, code) {
    if (!lessonId) return;
    var p = read();
    if (typeof code === 'string' && code.length) p.drafts[lessonId] = code;
    else delete p.drafts[lessonId];
    write(p);
  }

  function resetLesson(lessonId) {
    var p = read();
    if (lessonId) {
      delete p.lessons[lessonId];
      delete p.drafts[lessonId];
      if (p.current && p.current.lessonId === lessonId) p.current = { lessonId: null, stepId: null };
    }
    write(p);
  }

  function resetAll() {
    write(emptyProgress());
  }

  // 导出：单独提供对象与 JSON 字符串两种形式，方便外部调用或保存文件
  function exportProgress() {
    var p = getProgress();
    p.exportedAt = nowIso();
    return p;
  }

  function exportJSON(pretty) {
    return JSON.stringify(exportProgress(), null, pretty === false ? 0 : 2);
  }

  function downloadProgress(filename) {
    var text = exportJSON(true);
    var blob = new Blob([text], { type: 'application/json;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename || 'data_course_progress.json';
    a.click();
    setTimeout(function() { URL.revokeObjectURL(a.href); }, 1000);
    return text;
  }

  function importProgress(obj) {
    if (!obj || typeof obj !== 'object') return false;
    var p = normalize(obj);
    write(p);
    return true;
  }

  function importJSON(text) {
    try {
      var obj = typeof text === 'string' ? JSON.parse(text) : text;
      return importProgress(obj);
    } catch (e) {
      return false;
    }
  }

  window.CourseProgress = {
    KEY: KEY,
    getProgress: getProgress,
    load: getProgress,
    markStepDone: markStepDone,
    isStepDone: isStepDone,
    setCurrent: setCurrent,
    getDraft: getDraft,
    setDraft: setDraft,
    resetLesson: resetLesson,
    resetAll: resetAll,
    exportProgress: exportProgress,
    exportJSON: exportJSON,
    downloadProgress: downloadProgress,
    importProgress: importProgress,
    importJSON: importJSON
  };
})();
