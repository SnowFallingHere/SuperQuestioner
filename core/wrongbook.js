// core/wrongbook.js — 错题本 CRUD（兼容旧 Proxy 接口）
(function(){
  'use strict';

  function migrateWrongBooks() {
    var savedTemp = localStorage.getItem('wrongBookTemp');
    var savedLong = localStorage.getItem('wrongBookLong');
    var savedNotes = localStorage.getItem('wrongBookNotes');

    if (savedTemp || savedLong) {
      var defaultBook = {
        name: '默认错题本',
        temp: savedTemp ? JSON.parse(savedTemp) : {},
        long: savedLong ? JSON.parse(savedLong) : {},
        notes: savedNotes ? JSON.parse(savedNotes) : {}
      };
      window.S.wrongBooks = { 'default': defaultBook };
      localStorage.setItem('wrongBooks', JSON.stringify(window.S.wrongBooks));
      localStorage.removeItem('wrongBookTemp');
      localStorage.removeItem('wrongBookLong');
      localStorage.removeItem('wrongBookNotes');
    }
  }

  function getCurrentWB() {
    if (!window.S.currentWrongBookId || !window.S.wrongBooks[window.S.currentWrongBookId]) {
      var ids = Object.keys(window.S.wrongBooks);
      if (ids.length > 0) {
        window.S.currentWrongBookId = ids[0];
      } else {
        window.S.wrongBooks['default'] = { name: '默认错题本', temp: {}, long: {}, notes: {} };
        window.S.currentWrongBookId = 'default';
        saveWrongBooks();
      }
    }
    return window.S.wrongBooks[window.S.currentWrongBookId];
  }

  function getTargetWB() {
    if (window.S.targetWrongBookId && window.S.wrongBooks[window.S.targetWrongBookId]) {
      return window.S.wrongBooks[window.S.targetWrongBookId];
    }
    return getCurrentWB();
  }

  function saveWrongBooks() {
    localStorage.setItem('wrongBooks', JSON.stringify(window.S.wrongBooks));
  }

  function createWrongBook(name) {
    var id = 'wb_' + Date.now();
    window.S.wrongBooks[id] = { name: name || '新错题本', temp: {}, long: {}, notes: {} };
    saveWrongBooks();
    if (typeof window.renderWrongBookChips === 'function') window.renderWrongBookChips();
    return id;
  }

  function renameWrongBook(id, newName) {
    if (window.S.wrongBooks[id]) {
      window.S.wrongBooks[id].name = newName || window.S.wrongBooks[id].name;
      saveWrongBooks();
      if (typeof window.renderWrongBookChips === 'function') window.renderWrongBookChips();
      if (window.S.currentWrongBookId === id) {
        var el = document.getElementById('wb-current-name');
        if (el) el.textContent = window.S.wrongBooks[id].name;
      }
    }
  }

  function deleteWrongBook(id) {
    if (window.S.wrongBooks[id]) {
      if (Object.keys(window.S.wrongBooks).length <= 1) {
        alert('至少保留一个错题本');
        return false;
      }
      delete window.S.wrongBooks[id];
      saveWrongBooks();
      if (typeof window.renderWrongBookChips === 'function') window.renderWrongBookChips();

      var ids = Object.keys(window.S.wrongBooks);
      var fallback = ids.length > 0 ? ids[0] : null;
      if (!fallback) {
        window.S.wrongBooks['默认'] = { name: '默认', temp: {}, long: {}, notes: {} };
        window.S.targetWrongBookId = '默认';
        window.S.currentWrongBookId = '默认';
      } else {
        if (window.S.targetWrongBookId === id || !window.S.wrongBooks[window.S.targetWrongBookId]) {
          window.S.targetWrongBookId = fallback;
        }
        if (window.S.currentWrongBookId === id || !window.S.wrongBooks[window.S.currentWrongBookId]) {
          window.S.currentWrongBookId = fallback;
        }
      }
      if (window.S.targetWrongBookId) localStorage.setItem('defaultWrongBookId', window.S.targetWrongBookId);
      saveWrongBooks();

      var badge = document.getElementById('wb-default-badge-home');
      if (badge && window.S.wrongBooks[window.S.targetWrongBookId]) badge.textContent = window.S.wrongBooks[window.S.targetWrongBookId].name;
      return true;
    }
    return false;
  }

  // 兼容旧代码的 Proxy 访问器
  function makeProxy() {
    return {
      wrongBookTemp: new Proxy({}, {
        get: function(target, prop) {
          var wb = getTargetWB();
          return (wb && wb.temp) ? wb.temp[prop] : undefined;
        },
        set: function(target, prop, value) {
          var wb = getTargetWB();
          if (!wb || !wb.temp) return true;
          wb.temp[prop] = value;
          saveWrongBooks();
          return true;
        },
        deleteProperty: function(target, prop) {
          var wb = getTargetWB();
          if (wb && wb.temp) delete wb.temp[prop];
          saveWrongBooks();
          return true;
        },
        has: function(target, prop) {
          var wb = getTargetWB();
          return !!(wb && wb.temp && prop in wb.temp);
        },
        ownKeys: function(target) {
          var wb = getTargetWB();
          return (wb && wb.temp) ? Object.keys(wb.temp) : [];
        }
      }),
      wrongBookLong: new Proxy({}, {
        get: function(target, prop) {
          var wb = getTargetWB();
          return (wb && wb.long) ? wb.long[prop] : undefined;
        },
        set: function(target, prop, value) {
          var wb = getTargetWB();
          if (!wb || !wb.long) return true;
          wb.long[prop] = value;
          saveWrongBooks();
          return true;
        },
        deleteProperty: function(target, prop) {
          var wb = getTargetWB();
          if (wb && wb.long) delete wb.long[prop];
          saveWrongBooks();
          return true;
        },
        has: function(target, prop) {
          var wb = getTargetWB();
          return !!(wb && wb.long && prop in wb.long);
        },
        ownKeys: function(target) {
          var wb = getTargetWB();
          return (wb && wb.long) ? Object.keys(wb.long) : [];
        }
      }),
      wrongBookNotes: new Proxy({}, {
        get: function(target, prop) {
          var wb = getTargetWB();
          return (wb && wb.notes) ? wb.notes[prop] : undefined;
        },
        set: function(target, prop, value) {
          var wb = getTargetWB();
          if (!wb || !wb.notes) return true;
          wb.notes[prop] = value;
          saveWrongBooks();
          return true;
        },
        deleteProperty: function(target, prop) {
          var wb = getCurrentWB();
          if (wb && wb.notes) delete wb.notes[prop];
          saveWrongBooks();
          return true;
        },
        has: function(target, prop) {
          var wb = getTargetWB();
          return !!(wb && wb.notes && prop in wb.notes);
        },
        ownKeys: function(target) {
          var wb = getTargetWB();
          return (wb && wb.notes) ? Object.keys(wb.notes) : [];
        }
      })
    };
  }

  function initWrongBookProxies() {
    var proxies = makeProxy();
    window.S.wrongBookTemp = proxies.wrongBookTemp;
    window.S.wrongBookLong = proxies.wrongBookLong;
    window.S.wrongBookNotes = proxies.wrongBookNotes;
    window.wrongBookTemp = proxies.wrongBookTemp;
    window.wrongBookLong = proxies.wrongBookLong;
    window.wrongBookNotes = proxies.wrongBookNotes;
  }

  function refreshWrongBookHome() {
    var totalTemp = 0, totalLong = 0;
    Object.values(window.S.wrongBooks).forEach(function(wb){
      totalTemp += Object.keys(wb.temp).length;
      totalLong += Object.keys(wb.long).length;
    });
    var totalCount = totalTemp + totalLong;

    var card = document.getElementById('card-wrongbook');
    if (!card) return;
    if (totalCount === 0) {
      card.classList.add('disabled');
      var p = card.querySelector('p');
      if (p) p.textContent = '错题本为空';
    } else {
      card.classList.remove('disabled');
      var includeLong = document.getElementById('wb-include-long');
      var include = includeLong ? includeLong.checked : true;
      var p2 = card.querySelector('p');
      if (p2) {
        p2.textContent = include
          ? '错题本共 ' + totalCount + ' 道题（暂' + totalTemp + ' + 长' + totalLong + '）'
          : '暂时错题共 ' + totalTemp + ' 道题';
      }
    }
  }

  function clearCurrentWrongBook() {
    if (!window.S.currentWrongBookId) return;
    if (!confirm('确认清空当前错题本中的所有题目？此操作不可撤销！')) return;
    var wb = window.S.wrongBooks[window.S.currentWrongBookId];
    if (!wb) return;
    wb.temp = {};
    wb.long = {};
    wb.notes = {};
    saveWrongBooks();
    if (typeof window.renderWrongBookChips === 'function') window.renderWrongBookChips();
    var card = document.getElementById('wb-card');
    if (card) card.innerHTML = '<div style="padding:20px;text-align:center;color: var(--text-tertiary)">错题本已清空</div>';
    var counter = document.getElementById('wb-counter');
    if (counter) counter.textContent = '0 题';
    alert('已清空当前错题本');
  }

  function renameCurrentWrongBook() {
    if (window.S.currentWrongBookId && typeof window.renameWrongBookPrompt === 'function') {
      window.renameWrongBookPrompt(window.S.currentWrongBookId);
    }
  }

  function deleteCurrentWrongBook() {
    if (window.S.currentWrongBookId && typeof window.deleteWrongBookPrompt === 'function') {
      window.deleteWrongBookPrompt(window.S.currentWrongBookId);
    }
  }

  function getDefaultWrongBookId() {
    var saved = localStorage.getItem('defaultWrongBookId');
    if (saved && window.S.wrongBooks[saved]) return saved;
    var ids = Object.keys(window.S.wrongBooks);
    return ids.length > 0 ? ids[0] : null;
  }

  // 暴露到全局
  window.migrateWrongBooks = migrateWrongBooks;
  window.getCurrentWB = getCurrentWB;
  window.getTargetWB = getTargetWB;
  window.saveWrongBooks = saveWrongBooks;
  window.createWrongBook = createWrongBook;
  window.renameWrongBook = renameWrongBook;
  window.deleteWrongBook = deleteWrongBook;
  window.initWrongBookProxies = initWrongBookProxies;
  window.refreshWrongBookHome = refreshWrongBookHome;
  window.clearCurrentWrongBook = clearCurrentWrongBook;
  window.renameCurrentWrongBook = renameCurrentWrongBook;
  window.deleteCurrentWrongBook = deleteCurrentWrongBook;
  window.getDefaultWrongBookId = getDefaultWrongBookId;
})();
