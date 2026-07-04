// core/state.js — 全局状态容器 (window.S)
// 所有模块通过 S.xxx 访问状态
(function(){
  'use strict';
  window.S = {
    // 模式与队列
    mode: '',                     // 'challenge' | 'infinite' | 'wrongbook' | 'timed' | 'preview'
    currentIndex: 0,
    quizQueue: [],
    allQuestions: [],             // 加载后的全量题库
    activeQuestions: [],          // 当前模式激活的题集

    // 答题统计
    answered: false,
    correctCount: 0,
    wrongCount: 0,
    totalAnswered: 0,
    streak: 0,
    wrongList: [],
    wrongSummaryCollapsed: false,

    // 模式状态
    challengeSettings: null,
    timedDuration: 0,             // 秒
    timedRemaining: 0,
    timerId: null,                // 限时模式计时
    timerInterval: null,
    timeLeft: 0,
    timerPaused: false,
    perQuestionTimerInterval: null,
    perQuestionTimeLeft: 0,
    perQuestionTimerActive: false,
    timedQuestions: null,

    // 无限模式
    infiniteMap: {},              // 即内存中的 infiniteProgress
    infiniteSession: {},          // 本轮已答过的题
    infiniteStats: { totalAnswered: 0, correctCount: 0 },

    // 错题本
    wrongBooks: {},
    currentWrongBookId: null,     // 当前打开的错题本ID
    targetWrongBookId: null,      // 用于收集错题的目标错题本ID
    redoWBId: 'default',
    defaultWBId: 'default',
    redoIncludeLong: true,
    selectedWBForRedo: null,
    wbList: [],
    wbIndex: 0,
    wbFilter: 'all',
    wbSourceFilter: 'all',
    wbExpanded: { source: {}, cat: {} },
    wbGrouped: [],

    // 设置
    comboEffectsEnabled: true,
    comboSoundEnabled: true,
    infiniteIncludeSubjective: false,
    challengeIncludeSubjective: false,
    selectedSources: [],
    selectedDifficulties: [],
    selectedTypes: [],
    timedSelections: {},
    previewSelections: {},
    previewFilterTopWrong: false,
    previewView: 'card',          // 'card' | 'list'
    cylinderMode: false,
    sourceSelection: {},
    customDifficulty: {},

    // 预览
    previewList: [],
    previewIndex: 0,
    previewViewMode: 'card',
    previewSavedSelection: null,
    previewTopWrongEnabled: false,
    previewFullList: [],
    cylinderModeEnabled: false,
    cylinderRafId: null,
    cylinderSettleTimer: null,
    cylinderLocked: false,
    cylinderKeyState: { ArrowUp: false, ArrowDown: false, ArrowRight: false, ArrowLeft: false },
    cylinderAutoScrollId: null,
    virtualListState: {
      enabled: false,
      startIndex: 0,
      endIndex: 0,
      itemHeight: 70,
      buffer: 10,
      scrollTimer: null
    },
    reviewIndex: 0,

    // 调试
    debugEntryRevealed: false,
    debugEnabled: false,
    debugEffectsOverride: null,
    debugSoundOverride: null,
    debugTimerPausedByUser: false,
    debugThemeClickTimes: [],
    debugPanelDragState: null,
    debugBallDragState: null,
    debugBallExpanded: false,
    debugBallActiveParent: null,
    debugRadialOffsets: [],
    debugRadialOriginalCenter: { x: 0, y: 0 },
    debugSubOffsets: [],
    debugSubOriginalCenter: { x: 0, y: 0 },

    // 通用
    effectsEnabled: null,
    questionStartTime: 0,
    autoNextTimeout: null,
    pausedTimers: [],

    // Segmentit
    _segmenter: null,
    _segmenterReady: false,
    _subjectivePending: true,

    // 分析
    quizAnalysis: null,
    statsTime: 'day',

    // Chart tooltip
    _chartTooltipEl: null,

    // 答题详情记录
    sourceData: {},

    // 错题本 Proxy（兼容旧代码）
    wrongBookTemp: null,
    wrongBookLong: null,
    wrongBookNotes: null,

    // 自定义 prompt 回调
    customPromptCallback: null,

    // 移动题目的临时变量
    moveQuestionKey: null,
    moveQuestionCat: null,

    // 计数器
    _qCounter: 0,

    // 工具：是否是触屏设备
    isTouchDevice: ('ontouchstart' in window || (navigator.maxTouchPoints > 0))
  };

  // 兼容旧代码：window.ALL_QUESTIONS / window.sourceData / window.sourceSelection
  // 通过 getter/setter 桥接到 window.S.allQuestions / sourceData / sourceSelection
  Object.defineProperty(window, 'ALL_QUESTIONS', {
    configurable: true,
    get: function() { return window.S.allQuestions; },
    set: function(v) { window.S.allQuestions = v; }
  });
  Object.defineProperty(window, 'sourceData', {
    configurable: true,
    get: function() { return window.S.sourceData; },
    set: function(v) { window.S.sourceData = v; }
  });
  Object.defineProperty(window, 'sourceSelection', {
    configurable: true,
    get: function() { return window.S.sourceSelection; },
    set: function(v) { window.S.sourceSelection = v; }
  });

  // 子命名空间代理：让 S.debug.xxx、S.cylinder.xxx、S.infinite.xxx 等子键
  // 桥接到顶层字段 S.debugXxx、S.cylinderXxx、S.infiniteXxx。
  // 老代码 S.xxx 直接访问仍可用；新代码可写更可读的形式。
  // 注意：Proxy 不参与序列化（localStorage 只看顶层字段），写入仍落到 S.debugXxx。
  function makeNsProxy(target, prefix) {
    return new Proxy({}, {
      get: function(_, k) {
        var real = prefix + k.charAt(0).toUpperCase() + k.slice(1);
        return target[real];
      },
      set: function(_, k, v) {
        var real = prefix + k.charAt(0).toUpperCase() + k.slice(1);
        target[real] = v;
        return true;
      },
      has: function(_, k) {
        var real = prefix + k.charAt(0).toUpperCase() + k.slice(1);
        return real in target;
      },
      deleteProperty: function(_, k) {
        var real = prefix + k.charAt(0).toUpperCase() + k.slice(1);
        delete target[real];
        return true;
      }
    });
  }
  S.debug = makeNsProxy(S, 'debug');
  S.cylinder = makeNsProxy(S, 'cylinder');
  S.infinite = makeNsProxy(S, 'infinite');
})();
