// core/prompts.js — 自定义弹窗（7 类）
(function(){
  'use strict';

  function showCustomPrompt(title, defaultValue, callback) {
    var overlay = document.getElementById('custom-prompt-overlay');
    var titleEl = document.getElementById('custom-prompt-title');
    var inputEl = document.getElementById('custom-prompt-input');

    if (!overlay || !titleEl || !inputEl) {
      var result = prompt(title, defaultValue);
      callback(result);
      return;
    }

    window.S.customPromptCallback = callback;
    titleEl.textContent = title;
    inputEl.value = defaultValue || '';
    inputEl.placeholder = defaultValue || '';
    overlay.classList.remove('hidden');
    inputEl.focus();
    inputEl.select();

    inputEl.onkeydown = function(e){
      if (e.key === 'Enter') closeCustomPrompt(true);
      else if (e.key === 'Escape') closeCustomPrompt(false);
    };
  }

  function closeCustomPrompt(confirmed) {
    var overlay = document.getElementById('custom-prompt-overlay');
    var inputEl = document.getElementById('custom-prompt-input');

    if (!overlay) return;
    overlay.classList.add('hidden');

    if (window.S.customPromptCallback) {
      if (confirmed && inputEl) {
        window.S.customPromptCallback(inputEl.value);
      } else {
        window.S.customPromptCallback(null);
      }
      window.S.customPromptCallback = null;
    }
  }

  function createWrongBookPrompt() {
    showCustomPrompt('请输入错题本名称：', '新错题本', function(name){
      if (name && name.trim() && typeof window.createWrongBook === 'function') {
        window.createWrongBook(name.trim());
      }
    });
  }

  function renameWrongBookPrompt(id) {
    var wb = window.S.wrongBooks[id];
    if (!wb) return;
    showCustomPrompt('请输入新名称：', wb.name, function(name){
      if (name && name.trim() && typeof window.renameWrongBook === 'function') {
        window.renameWrongBook(id, name.trim());
      }
    });
  }

  function deleteWrongBookPrompt(id) {
    var wb = window.S.wrongBooks[id];
    if (!wb) return;
    if (confirm('确定要删除错题本"' + wb.name + '"吗？其中的所有题目将被清空。')) {
      if (typeof window.deleteWrongBook === 'function' && window.deleteWrongBook(id)) {
        if (window.S.currentWrongBookId === id) {
          var ids = Object.keys(window.S.wrongBooks);
          if (ids.length > 0 && typeof window.openWrongBook === 'function') {
            window.openWrongBook(ids[0]);
          }
        }
      }
    }
  }

  function showMoveQuestionDialog(key, cat) {
    window.S.moveQuestionKey = key;
    window.S.moveQuestionCat = cat;

    var overlay = document.getElementById('move-to-overlay');
    var listEl = document.getElementById('move-to-list');
    if (!overlay || !listEl) return;

    var html = '';
    Object.keys(window.S.wrongBooks).forEach(function(id){
      if (id === window.S.currentWrongBookId) return;
      var wb = window.S.wrongBooks[id];
      var tempCount = Object.keys(wb.temp).length;
      var longCount = Object.keys(wb.long).length;
      html += '<div class="move-to-item" data-wb-id="' + id + '" onclick="selectMoveQuestionTarget(\'' + id + '\')">' +
        '<span class="move-to-item-name">' + wb.name + ' <small style="opacity:0.6">(暂' + tempCount + '/长' + longCount + ')</small></span>' +
        '<span class="move-to-item-star" id="move-star-' + id + '">☆</span>' +
        '</div>';
    });

    if (html === '') {
      html = '<div style="text-align:center;color: var(--text-secondary);padding:20px">没有其他错题本</div>';
    }
    listEl.innerHTML = html;
    overlay.classList.remove('hidden');
  }

  function selectMoveQuestionTarget(toId) {
    document.querySelectorAll('.move-to-item').forEach(function(item){
      item.classList.remove('selected');
      var star = item.querySelector('.move-to-item-star');
      if (star) star.classList.remove('active');
    });

    var selectedItem = document.querySelector('.move-to-item[data-wb-id="' + toId + '"]');
    if (selectedItem) {
      selectedItem.classList.add('selected');
      var star = document.getElementById('move-star-' + toId);
      if (star) {
        star.classList.add('active');
        star.textContent = '★';
      }
    }

    if (window.S.moveQuestionKey && window.S.moveQuestionCat && toId) {
      moveQuestionToWrongBook(window.S.moveQuestionKey, window.S.moveQuestionCat, toId);
    }
    setTimeout(closeMoveToDialog, 300);
  }

  function moveQuestionToWrongBook(key, cat, toId) {
    var fromWB = window.S.wrongBooks[window.S.currentWrongBookId];
    var toWB = window.S.wrongBooks[toId];
    if (!fromWB || !toWB) return;

    var qData = fromWB[cat][key];
    if (!qData) return;
    toWB[cat][key] = qData;
    delete fromWB[cat][key];

    if (fromWB.notes[key]) {
      toWB.notes[key] = fromWB.notes[key];
      delete fromWB.notes[key];
    }
    window.saveWrongBooks();

    var detail = document.getElementById('wb-detail');
    if (detail) {
      detail.classList.add('hidden');
      detail.dataset.key = '';
    }
    if (typeof window.renderWbThreeLevel === 'function') window.renderWbThreeLevel();
  }

  function closeMoveToDialog() {
    var overlay = document.getElementById('move-to-overlay');
    if (overlay) overlay.classList.add('hidden');
    window.S.moveQuestionKey = null;
    window.S.moveQuestionCat = null;
  }

  function showDefaultWBSelector() {
    var overlay = document.getElementById('default-wb-overlay');
    var listEl = document.getElementById('default-wb-list');
    if (!overlay || !listEl) return;

    var defaultId = localStorage.getItem('defaultWrongBookId') || 'default';
    var html = '';
    Object.keys(window.S.wrongBooks).forEach(function(id){
      var wb = window.S.wrongBooks[id];
      var isDefault = id === defaultId;
      html += '<div class="default-wb-item' + (isDefault ? ' active' : '') + '" onclick="setDefaultWrongBook(\'' + id + '\')">' +
        '<span class="default-wb-item-name">' + wb.name + '</span>' +
        '<span class="default-wb-item-check">✓</span>' +
        '</div>';
    });
    listEl.innerHTML = html;
    overlay.classList.remove('hidden');
  }

  function setDefaultWrongBook(id) {
    if (!window.S.wrongBooks[id]) return;
    localStorage.setItem('defaultWrongBookId', id);
    window.S.targetWrongBookId = id;
    var badge = document.getElementById('wb-default-badge');
    if (badge) badge.textContent = window.S.wrongBooks[id].name;
    var homeBadge = document.getElementById('wb-default-badge-home');
    if (homeBadge) homeBadge.textContent = window.S.wrongBooks[id].name;
    document.querySelectorAll('.default-wb-item').forEach(function(item){ item.classList.remove('active'); });
    var selected = document.querySelector('.default-wb-item:nth-child(' + (Object.keys(window.S.wrongBooks).indexOf(id) + 1) + ')');
    if (selected) selected.classList.add('active');
    closeDefaultWBSelector();
  }

  function closeDefaultWBSelector() {
    var overlay = document.getElementById('default-wb-overlay');
    if (overlay) overlay.classList.add('hidden');
  }

  function showDefaultWBSelectorHome() {
    var overlay = document.getElementById('default-wb-overlay');
    var listEl = document.getElementById('default-wb-list');
    if (!overlay || !listEl) return;
    var defaultId = localStorage.getItem('defaultWrongBookId') || 'default';
    var html = '';
    Object.keys(window.S.wrongBooks).forEach(function(id){
      var wb = window.S.wrongBooks[id];
      var isDefault = id === defaultId;
      html += '<div class="default-wb-item' + (isDefault ? ' active' : '') + '" onclick="setDefaultWrongBookHome(\'' + id + '\')">' +
        '<span class="default-wb-item-name">' + wb.name + '</span>' +
        '<span class="default-wb-item-check">✓</span>' +
        '</div>';
    });
    listEl.innerHTML = html;
    overlay.classList.remove('hidden');
  }

  function setDefaultWrongBookHome(id) {
    if (!window.S.wrongBooks[id]) return;
    localStorage.setItem('defaultWrongBookId', id);
    window.S.targetWrongBookId = id;
    var badge = document.getElementById('wb-default-badge-home');
    if (badge && window.S.wrongBooks[id]) badge.textContent = window.S.wrongBooks[id].name;
    var detailBadge = document.getElementById('wb-default-badge');
    if (detailBadge) detailBadge.textContent = window.S.wrongBooks[id].name;
    if (typeof window.updateWrongBookCardText === 'function') window.updateWrongBookCardText();
    closeDefaultWBSelector();
  }

  function showSelectWBForRedo() {
    var overlay = document.getElementById('select-wb-redo-overlay');
    var listEl = document.getElementById('select-wb-redo-list');
    if (!overlay || !listEl) return;
    var savedId = localStorage.getItem('selectedWBForRedo') || window.getDefaultWrongBookId();
    window.S.selectedWBForRedo = savedId;
    var includeLong = localStorage.getItem('redoIncludeLong') !== 'false';
    var checkbox = document.getElementById('select-wb-redo-include-long');
    if (checkbox) checkbox.checked = includeLong;
    var html = '';
    Object.keys(window.S.wrongBooks).forEach(function(id){
      var wb = window.S.wrongBooks[id];
      var tempCount = Object.keys(wb.temp).length;
      var longCount = Object.keys(wb.long).length;
      var totalCount = tempCount + longCount;
      var isSelected = id === window.S.selectedWBForRedo;
      html += '<div class="select-wb-redo-item' + (isSelected ? ' selected' : '') + '" data-wb-id="' + id + '" onclick="selectWBForRedoItem(\'' + id + '\')">' +
        '<span class="select-wb-redo-item-name">' + wb.name + '<span class="select-wb-redo-item-count">(暂' + tempCount + '/长' + longCount + ')</span></span>' +
        '<span class="select-wb-redo-item-star">' + (isSelected ? '★' : '☆') + '</span>' +
        '</div>';
    });
    listEl.innerHTML = html;
    overlay.classList.remove('hidden');
  }

  function selectWBForRedoItem(id) {
    window.S.selectedWBForRedo = id;
    document.querySelectorAll('.select-wb-redo-item').forEach(function(item){
      item.classList.remove('selected');
      var star = item.querySelector('.select-wb-redo-item-star');
      if (star) star.textContent = '☆';
    });
    var selectedItem = document.querySelector('.select-wb-redo-item[data-wb-id="' + id + '"]');
    if (selectedItem) {
      selectedItem.classList.add('selected');
      var star = selectedItem.querySelector('.select-wb-redo-item-star');
      if (star) star.textContent = '★';
    }
  }

  function closeSelectWBForRedo() {
    var overlay = document.getElementById('select-wb-redo-overlay');
    if (overlay) overlay.classList.add('hidden');
    window.S.selectedWBForRedo = null;
  }

  function confirmSelectWBForRedo() {
    if (!window.S.selectedWBForRedo || !window.S.wrongBooks[window.S.selectedWBForRedo]) {
      closeSelectWBForRedo();
      return;
    }
    localStorage.setItem('selectedWBForRedo', window.S.selectedWBForRedo);
    window.S.targetWrongBookId = window.S.selectedWBForRedo;
    var checkbox = document.getElementById('select-wb-redo-include-long');
    if (checkbox) {
      localStorage.setItem('redoIncludeLong', String(checkbox.checked));
      var mainCheckbox = document.getElementById('wb-include-long');
      if (mainCheckbox) mainCheckbox.checked = checkbox.checked;
    }
    if (typeof window.updateWrongBookCardText === 'function') window.updateWrongBookCardText();
    closeSelectWBForRedo();
  }

  function showWBChipMobileMenu(chip, wbId, x, y) {
    var wb = window.S.wrongBooks[wbId];
    if (!wb) return;
    closeWBChipMobileMenu();
    var backdrop = document.createElement('div');
    backdrop.className = 'wb-chip-mobile-menu-backdrop';
    backdrop.onclick = closeWBChipMobileMenu;
    document.body.appendChild(backdrop);
    var menu = document.createElement('div');
    menu.className = 'wb-chip-mobile-menu';
    menu.innerHTML =
      '<div class="menu-item" onclick="closeWBChipMobileMenu(); renameWrongBookPrompt(\'' + wbId + '\')">' +
      '  <span>✏️</span><span>重命名</span>' +
      '</div>' +
      '<div class="menu-item delete" onclick="closeWBChipMobileMenu(); deleteWrongBookPrompt(\'' + wbId + '\')">' +
      '  <span>🗑️</span><span>删除</span>' +
      '</div>';
    var menuWidth = 140;
    var menuHeight = 100;
    var left = x - menuWidth / 2;
    var top = y - menuHeight / 2;
    if (left < 10) left = 10;
    if (left + menuWidth > window.innerWidth - 10) left = window.innerWidth - menuWidth - 10;
    if (top < 10) top = 10;
    if (top + menuHeight > window.innerHeight - 10) top = window.innerHeight - menuHeight - 10;
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
    document.body.appendChild(menu);
    chip.classList.add('active');
  }

  function closeWBChipMobileMenu() {
    var backdrop = document.querySelector('.wb-chip-mobile-menu-backdrop');
    var menu = document.querySelector('.wb-chip-mobile-menu');
    if (backdrop) backdrop.remove();
    if (menu) menu.remove();
    document.querySelectorAll('.wb-chip.active').forEach(function(c){ c.classList.remove('active'); });
  }

  window.showCustomPrompt = showCustomPrompt;
  window.closeCustomPrompt = closeCustomPrompt;
  window.createWrongBookPrompt = createWrongBookPrompt;
  window.renameWrongBookPrompt = renameWrongBookPrompt;
  window.deleteWrongBookPrompt = deleteWrongBookPrompt;
  window.showMoveQuestionDialog = showMoveQuestionDialog;
  window.selectMoveQuestionTarget = selectMoveQuestionTarget;
  window.moveQuestionToWrongBook = moveQuestionToWrongBook;
  window.closeMoveToDialog = closeMoveToDialog;
  window.showDefaultWBSelector = showDefaultWBSelector;
  window.setDefaultWrongBook = setDefaultWrongBook;
  window.closeDefaultWBSelector = closeDefaultWBSelector;
  window.showDefaultWBSelectorHome = showDefaultWBSelectorHome;
  window.setDefaultWrongBookHome = setDefaultWrongBookHome;
  window.showSelectWBForRedo = showSelectWBForRedo;
  window.selectWBForRedoItem = selectWBForRedoItem;
  window.closeSelectWBForRedo = closeSelectWBForRedo;
  window.confirmSelectWBForRedo = confirmSelectWBForRedo;
  window.showWBChipMobileMenu = showWBChipMobileMenu;
  window.closeWBChipMobileMenu = closeWBChipMobileMenu;
})();
