# app.js 模块化拆分与全局合并 Spec

## Why

当前 `e:\superquestioner\SuperQuestioner` 是一个 **6709 行单文件应用 + 6 个独立脚本**（combo / segmentit / honor / transportation / camera / motion）的混合体，存在以下问题：

1. **`app.js` 单文件过载**：273+ 函数 / 50+ 全局 var，覆盖配置、音效、错题本、5 种模式、渲染、判断、结果、浏览、分析、统计、调试、连击、导入导出全部业务。
2. **脚本间存在功能重叠**：
   - `scripts/combo.js` 的浮动 +N 显示 与 `app.js` 的 `triggerPerfect/handleStreak/getComboText` 形成两条连击特效链路
   - `scripts/segmentit.js`（3.7MB 中文分词核心库）与 `app.js` 的 `ensureSegmenter/loadSegmentitAsync/showSegmentitBar` 形成两层封装
3. **scripts/ 内部已自洽**：`honor.js`（荣誉殿堂 + 任务 + 仪表盘 + SVG 奖杯）、`transportation.js`（QR 同步）、`camera.js`（手势）、`motion.js`（动作感知）均独立挂 `window.*` 暴露接口，与 `app.js` 核心逻辑**零重叠**，但仍需保留作为插件加载。
4. **`app.js` 内部图表工具重复**：`renderChapterStudyChart / renderTypeCountChart / escapeXml / chartBarAttrs` 等在分析页和统计页有两份近似实现，拆分时必须**统一到一处**避免双份维护。

需将 `app.js` 拆分为 `core/` 业务模块 + `app.js` 集成入口，**合并功能重叠脚本**，**统一内部重复图表工具**，保留已自洽的 `scripts/*.js` 插件，所有现有功能、UI、事件、onclick 行为 **零变更**。

## What Changes

- **新增** `core/` 目录，按业务域 + 层次拆分 18 个模块
- **新增** `core/state.js` 集中 50+ 全局 var（暴露 `window.S`）
- **新增** `core/config.js` 抽离 `QUIZ_SOURCES` / `DIFFICULTIES` / `DIFF_LABELS`
- **合并** `scripts/combo.js` → `core/streak.js`（去掉 `setInterval(update, 200)` 轮询，改为 `onStreakChange` 事件驱动）
- **合并** `scripts/segmentit.js` → `core/segmentit.js`（保留 IIFE 入口，移除脚本加载标签）
- **统一** 内部重复图表工具（`escapeXml / escapeHtmlAttr / chartBarAttrs / getColor / getChartTooltipEl`）→ 仅 `core/stats.js` 保留一份，`core/analysis.js` 通过 window 引用
- **修改** `index.html` 的 `<script>` 加载顺序为模块依赖序
- **简化** `app.js` 为 20 行内集成入口
- **保留** `scripts/honor.js` / `scripts/transportation.js` / `scripts/camera.js` / `scripts/motion.js` 不动（已自洽、零重叠）

无破坏性变更（**不标记 BREAKING**）：所有 `window.XXX` 函数、onclick 处理器、HTML 元素 ID 保持不变。

## Global Overlap Analysis（全局重叠分析）

| 现有脚本 | 与 app.js 重叠 | 处理方式 | 归并到 |
|---|---|---|---|
| `scripts/combo.js` | **高**：`getEl/show/hide/update` 浮动 +N + `setInterval(update, 200)` 轮询 | **MERGE** | `core/streak.js` |
| `scripts/segmentit.js` | **高**：3.7MB 中文分词 IIFE 入口 + `app.js` 的 `ensureSegmenter/loadSegmentitAsync/showSegmentitBar/showSegmentitToast/segmentText/scoreSubjectiveRef` | **MERGE** | `core/segmentit.js` |
| `scripts/honor.js` | **零**：完全自洽（`recordHonor/recordDailyExercise/recordDailyPass/recordMilestone/getTasks/getDashboard/onHonorClick/closeHonorPanel`），app.js 仅单向调用 `window.recordHonor(n)` | **KEEP** | 保持 `scripts/honor.js` 不动 |
| `scripts/transportation.js` | **零**：完全自洽 QR 同步，app.js 无导入导出文件操作代码（`exportProgress/importProgress/resetProgress` 是 localStorage 备份，非 QR） | **KEEP** | 保持 `scripts/transportation.js` 不动 |
| `scripts/camera.js` | **零**：MediaPipe 手势识别独立模块 | **KEEP** | 保持 `scripts/camera.js` 不动 |
| `scripts/motion.js` | **零**：动作感知独立模块（已加 GitHub Pages domain check） | **KEEP** | 保持 `scripts/motion.js` 不动 |
| `app.js` 内部 `renderChapterStudyChart` 等 | **中**：分析页（`core/analysis.js`）+ 统计页（`core/stats.js`）有两份近似实现 | **UNIFY** | 统一到 `core/stats.js` 一份，`core/analysis.js` 通过 `window.renderChapterStudyChart` 引用 |
| `app.js` 内部 `renderWrongSummary/renderReviewItem/showWrongReview/reviewPrev/reviewNext` | 与 `core/modes/wrongbook.js` 内 `wbOpenItem/wbPrev/wbNext` 名字相似但职责不同（错题回顾 vs 错题浏览） | **SEPARATE** | `core/result.js` vs `core/modes/wrongbook.js` 各自保留 |
| `app.js` 内部 `renderWbView/renderWbThreeLevel/buildWbCatBlock` | 同上，错题本三级浏览（与 `core/modes/wrongbook.js` 的错题模式启动并存） | **KEEP BOTH** | 启动入口放 `core/modes/wrongbook.js`，浏览组件放 `core/wbbrowser.js` |

## Impact

- **Affected code**：
  - `app.js`（6709 行 → ~20 行）
  - `scripts/combo.js`（移除）
  - `scripts/segmentit.js`（移除）
  - `index.html`（修改 script 加载块）
  - 新增 `core/` 18 个文件 + `core/modes/` 5 个子文件
- **Affected specs**：单文件巨型应用架构 → 分层模块化架构
- **Risk**：
  - 50+ 全局 var 跨文件访问（**对策**：抽离到 `core/state.js` 作为 `window.S`，重写访问点）
  - 模块间循环依赖（**对策**：依赖顺序加载 + 全部挂 window）
  - 调试工具 `addEventListener` 绑 document 顺序（**对策**：在 `init()` 阶段统一调用）
  - 图表工具重复（**对策**：统一到 `core/stats.js`，`core/analysis.js` 通过 `window.*` 调用）

## Target Module Map

```
core/
├── state.js              # window.S 全局状态容器（替代 50+ var）
├── config.js             # QUIZ_SOURCES / DIFFICULTIES / DIFF_LABELS
├── audio.js              # initAudio + 13 个 play* (good/perfect/.../wrong)
├── segmentit.js          # 中文分词（合并 scripts/segmentit.js 全部内容）
├── normalize.js          # normalize(q, sourceName) + formatQuestionQuotes + formatOptionQuotes
├── prompts.js            # showCustomPrompt / closeCustomPrompt / showMoveQuestionDialog / closeMoveToDialog / showDefaultWBSelector / closeDefaultWBSelector
├── wrongbook.js          # 错题本 CRUD（migrateWrongBooks/getCurrentWB/getTargetWB/saveWrongBooks/createWrongBook/renameWrongBook/deleteWrongBook/showSelectWBForRedo/...）
├── notes.js              # saveNote / renderNotePanel / setWrongCategory / toggleReadonlyNote
├── navigation.js         # show / showHome
├── analysis.js           # loadAnalysis / saveAnalysis / renderAnalysis / jumpToAnalysisQuestion（图表工具通过 window.* 调用 core/stats.js）
├── modes/
│   ├── challenge.js      # startChallenge / showChallengeConfig / startPerQuestionTimer / ...
│   ├── infinite.js       # startInfinite / saveInfiniteProgress / infiniteNextIndex / infiniteRequeue / renderInfiniteDots
│   ├── wrongbook.js      # startWrongBook（仅启动入口 + 配置收集）
│   ├── timed.js          # showTimedConfig / startTimed / startTimer / updateTimerDisplay / ...
│   └── preview.js        # showPreviewConfig / startPreview / renderPreviewItem / Cylinder 模式（35+ 函数）
├── render.js             # renderQuestion / clickOption / confirmMulti / answerTF
├── judge.js              # judge / judgeCalculation / judgeSubjective / nextQuestion / quitQuiz
├── result.js             # showResult / renderWrongSummary / showWrongReview / renderReviewItem / reviewPrev / reviewNext / backToResult
├── wbbrowser.js          # renderWbView / renderWbThreeLevel / renderWbItem / wbOpenItem / wbPrev / wbNext / wbSaveDetailNote / ...
├── stats.js              # renderStatsPage / loadStatsData / renderChapterStudyChart / renderTypeCountChart / renderChapterCorrectChart / renderChapterWrongChart / renderSourceCountChart + 共享工具（escapeXml/escapeHtmlAttr/chartBarAttrs/getColor/getChartTooltipEl/installChartTooltip）
├── importExport.js       # exportProgress / importProgress / resetProgress
├── streak.js             # getComboText / triggerPerfect / handleStreak / debugPlayEffect（合并 scripts/combo.js 的 getEl/show/hide/update，去掉 setInterval，新增 window.onStreakChange）
├── debug.js              # initDebugTrigger / openDebugPanel / debugAddCorrect / debugAddWrong / debugAwardHonor / initDebugBall / openDebugBallRadial / ...
└── init.js               # 主初始化入口（renderSourceSelector / renderWrongBookChips / setupWBChipClickHandlers / setupWBChipLongPress / renderPreviewConfig 等）
app.js                    # 集成触发器（20 行内）
scripts/
├── honor.js              # 保留不变（已自洽）
├── transportation.js     # 保留不变（已自洽 QR 同步）
├── camera.js             # 保留不变（已自洽手势）
└── motion.js             # 保留不变（已自洽动作感知）
```

## State Container (`core/state.js`)

将 `app.js` 顶部的 50+ `let`/`var` 集中到 `window.S`：

```javascript
// core/state.js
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
    // 模式状态
    challengeSettings: null,
    timedDuration: 0,             // 秒
    timedRemaining: 0,
    timerId: null,
    perQuestionTimerId: null,
    perQuestionRemaining: 0,
    // 无限模式
    infiniteMap: {},              // 即内存中的 infiniteProgress
    infiniteStats: {totalAnswered: 0, correctCount: 0},
    // 错题本
    wrongBooks: {},
    currentWBId: 'default',
    targetWBId: 'default',
    redoWBId: 'default',
    defaultWBId: 'default',
    redoIncludeLong: true,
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
    // 预览
    previewList: [],
    previewIndex: 0,
    // 调试
    debugEntryRevealed: false,
    debugEnabled: false,
    debugEffectsOverride: null,
    debugSoundOverride: null,
    debugTimerPausedByUser: false,
    debugThemeClickTimes: [],
    debugPanelDragState: null,
    // 通用
    effectsEnabled: true,
    questionStartTime: 0,
    autoNextTimeout: null,
    pausedTimers: [],
  };
})();
```

所有模块访问通过 `S.streak` / `S.correctCount` 等；现有直接读 `streak` / `correctCount` 的代码**全部改写**为 `S.streak` / `S.correctCount`。

## Integration Entry (`app.js`)

```javascript
// app.js — 集成入口（最终约 20 行）
(function(){
  'use strict';
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', window.init);
  } else {
    window.init();
  }
})();
```

## index.html 加载顺序

```html
<!-- 基础层 -->
<script src="core/state.js"></script>
<script src="core/config.js"></script>
<script src="core/audio.js"></script>
<script src="core/segmentit.js"></script>
<script src="core/normalize.js"></script>
<!-- 数据层 -->
<script src="core/analysis.js"></script>
<script src="core/wrongbook.js"></script>
<script src="core/notes.js"></script>
<script src="core/prompts.js"></script>
<!-- 导航 -->
<script src="core/navigation.js"></script>
<script src="core/importExport.js"></script>
<!-- 模式层 -->
<script src="core/modes/challenge.js"></script>
<script src="core/modes/infinite.js"></script>
<script src="core/modes/wrongbook.js"></script>
<script src="core/modes/timed.js"></script>
<script src="core/modes/preview.js"></script>
<!-- 渲染层 -->
<script src="core/render.js"></script>
<script src="core/judge.js"></script>
<!-- 结果与回顾 -->
<script src="core/result.js"></script>
<!-- 浏览 -->
<script src="core/wbbrowser.js"></script>
<!-- 工具 -->
<script src="core/streak.js"></script>
<script src="core/debug.js"></script>
<!-- 初始化 -->
<script src="core/init.js"></script>
<!-- 外部插件（已自洽，零重叠） -->
<script src="scripts/honor.js"></script>
<script src="scripts/transportation.js"></script>
<script src="scripts/camera.js"></script>
<script src="scripts/motion.js"></script>
<!-- 集成入口 -->
<script src="app.js"></script>
```

## ADDED Requirements

### Requirement: 全局重叠合并完成
系统 SHALL 把 `scripts/combo.js` 与 `scripts/segmentit.js` 内容并入 `core/streak.js` 与 `core/segmentit.js`，**并删除原始脚本文件**；`scripts/honor.js`、`scripts/transportation.js`、`scripts/camera.js`、`scripts/motion.js` 因零重叠而**保持原状**。

#### Scenario: combo.js 合并到 streak
- **WHEN** `scripts/combo.js` 并入 `core/streak.js`
- **THEN** `setInterval(update, 200)` 移除；新增 `window.onStreakChange(streak)` 导出函数
- **AND** `core/judge.js` 的 `judge()` 内在 streak 变化时调用 `onStreakChange(S.streak)` 触发浮动 +N 显示

#### Scenario: segmentit.js 合并到 segmentit
- **WHEN** `scripts/segmentit.js` 内容移入 `core/segmentit.js`
- **THEN** 保留 IIFE 入口与 `Segmentit` 命名空间
- **AND** `app.js` 的 `ensureSegmenter/loadSegmentitAsync/showSegmentitBar/showSegmentitToast/segmentText/scoreSubjectiveRef` 全部移入 `core/segmentit.js`

#### Scenario: 图表工具统一到 stats
- **WHEN** `core/analysis.js` 与 `core/stats.js` 都需要 `renderChapterStudyChart / renderTypeCountChart / escapeXml / escapeHtmlAttr / chartBarAttrs / getColor / getChartTooltipEl / installChartTooltip`
- **THEN** 这些工具**仅在 `core/stats.js` 定义一次**，挂 `window.*`；`core/analysis.js` 通过 `window.renderChapterStudyChart` 等引用

### Requirement: 模块拆分完成度
系统 SHALL 将 `app.js` 全部 273+ 函数 + 50+ 全局 var 按 `core/` 模块映射表分配到对应文件，**无函数遗漏、无逻辑变更、无行为变更**。

#### Scenario: 函数映射无遗漏
- **WHEN** 拆分完成
- **THEN** 原 `app.js` 中每个 `function` 声明都能在 `core/` 子目录中找到，且函数体逐字符一致（变量名改为 `S.xxx` 后语义不变）
- **AND** 所有 HTML `onclick="..."` 引用（如 `startChallenge`、`toggleSettings`）在加载后仍可调用

#### Scenario: 全局状态容器化
- **WHEN** 引入 `core/state.js`
- **THEN** 原 `app.js` 顶部 50+ `let`/`var` 全部移入 `window.S`
- **AND** 所有访问点（`correctCount++`、`if(streak>=3)`）改写为 `S.correctCount++`、`if(S.streak>=3)`

### Requirement: 集成入口极简
系统 SHALL 将 `app.js` 精简为 ≤30 行的集成触发器，**不包含任何业务逻辑**。

#### Scenario: app.js 仅触发 init
- **WHEN** 页面加载完成
- **THEN** `app.js` 仅根据 `document.readyState` 调用 `window.init()`，不引入、不修改任何状态

### Requirement: 加载顺序依赖正确
系统 SHALL 按 `index.html` 加载顺序确保依赖前置：state → config → audio → segmentit → normalize → stats（图表工具出口）→ 数据层 → 模式层 → 渲染层 → 结果 → 浏览 → 连击/调试 → init → 插件。

#### Scenario: stats 优先于 analysis 加载
- **WHEN** `core/analysis.js` 引用 `window.renderChapterStudyChart`（来自 `core/stats.js`）
- **THEN** `index.html` 中 `core/stats.js` 必须**早于** `core/analysis.js` 加载

## MODIFIED Requirements

### Requirement: 现有 UI/交互 100% 保持
原 `app.js` 的所有可见行为（页面切换、按钮点击、调试工具触发、连击特效、答题判定、错题本操作、统计图表、同步面板、荣誉面板）拆分后 SHALL 行为完全一致。

#### Scenario: 用户答题流程
- **WHEN** 用户在无限模式答题
- **THEN** 渲染、判断、连击触发（浮动 +N）、错题反馈、备注保存、任务记录（`window.recordDailyExercise`）、荣誉记录（`window.recordHonor`）流程与拆分前完全一致

#### Scenario: 调试工具授权 200+ 荣誉
- **WHEN** 调试工具下拉框选 "Cosmic! +400" 并点击授予
- **THEN** `debugAwardHonor` 正常调用 `window.recordHonor(400)`，无错

## REMOVED Requirements

### Requirement: scripts/combo.js 文件
**Reason**: 与 `app.js` 的 `triggerPerfect/handleStreak` 重叠，已合并到 `core/streak.js`
**Migration**: 删除 `scripts/combo.js`，所有浮动 +N 显示通过 `window.onStreakChange` 触发

### Requirement: scripts/segmentit.js 文件
**Reason**: 与 `app.js` 的 `ensureSegmenter/loadSegmentitAsync` 重叠，已合并到 `core/segmentit.js`
**Migration**: 删除 `scripts/segmentit.js`，中文分词逻辑统一在 `core/segmentit.js`
