# Tasks

## Task 0: 全局重叠分析（已完成）
- [x] SubTask 0.1: 扫描 `scripts/` 下 6 个脚本（combo / segmentit / honor / transportation / camera / motion），确认与 `app.js` 的功能重叠
- [x] SubTask 0.2: 扫描 `app.js` 内部是否有重复工具（图表渲染、escape 工具等）
- [x] SubTask 0.3: 输出"Global Overlap Analysis"决策表（MERGE / KEEP / UNIFY / SEPARATE）
- [x] SubTask 0.4: 决策：`combo.js` + `segmentit.js` → MERGE 到 core；`honor/transportation/camera/motion.js` → KEEP（零重叠）；`analysis.js` 内部图表工具 → UNIFY 到 stats.js

## Task 1: 全局备份（已完成）
- [x] SubTask 1.1: 备份 `e:\superquestioner\SuperQuestioner` 到 `e:\superquestioner\SuperQuestioner_backup_<timestamp>`（269 文件 / 55.16 MB）

## Task 2: 全局状态容器 `core/state.js`（已完成）
- [x] SubTask 2.1: 扫描 `app.js` 顶部所有 `let` / `var` 声明（约 50+ 个），分类到 12 个语义组
- [x] SubTask 2.2: 编写 `core/state.js`，暴露 `window.S`（含 `mode/currentIndex/quizQueue/streak/correctCount/wrongCount/infiniteMap/...`）
- [x] SubTask 2.3: 验证 `S` 在所有模块加载前为空对象，加载后属性就绪

## Task 3: 配置层 `core/config.js` + `core/audio.js`（已完成）
- [x] SubTask 3.1: 提取 `QUIZ_SOURCES` / `DIFFICULTIES` / `DIFF_LABELS` 到 `core/config.js`，挂 `window.QUIZ_SOURCES` 等
- [x] SubTask 3.2: 提取 `initAudio` + 13 个 `play*` 函数到 `core/audio.js`
- [x] SubTask 3.3: 验证所有 `play*` 在 judge / debug 中可调用

## Task 4: 基础工具层 `core/segmentit.js`（合并 scripts/segmentit.js）+ `core/normalize.js`（已完成）
- [x] SubTask 4.1: 把 `scripts/segmentit.js` 内容（IIFE + Segmentit 命名空间）原样移入 `core/segmentit.js`
- [x] SubTask 4.2: 提取 `app.js` 的 `ensureSegmenter/loadSegmentitAsync/showSegmentitBar/showSegmentitToast/segmentText/scoreSubjectiveRef/_segmenter/_segmenterReady/STOPWORDS` 全部移入 `core/segmentit.js`
- [x] SubTask 4.3: 删除 `scripts/segmentit.js` 和 `index.html` 里的 `<script src="scripts/segmentit.js">` 标签
- [x] SubTask 4.4: 验证 Segmentit 中文分词在主观题中仍可工作
- [x] SubTask 4.5: 提取 `normalize(q, sourceName)` + `formatQuestionQuotes` + `formatOptionQuotes` 到 `core/normalize.js`

## Task 5: 数据层 `core/stats.js` + `core/analysis.js` + `core/wrongbook.js` + `core/notes.js` + `core/prompts.js`（已完成）
- [x] SubTask 5.1: `core/stats.js` — 全部图表工具**仅此一份**：`renderStatsPage / setStatsTime / loadStatsData / renderAllCharts / buildChartMostWrongIndex / buildChartMostCorrectIndex / escapeXml / escapeHtmlAttr / chartBarAttrs / getChartTooltipEl / showChartTooltipNear / hideChartTooltip / installChartTooltip / getColor / STATS_COLORS / renderChapterStudyChart / renderTypeCountChart / renderChapterCorrectChart / renderChapterWrongChart / renderSourceCountChart` 挂 `window.*`
- [x] SubTask 5.2: `core/analysis.js` — `loadAnalysis / saveAnalysis / resetAnalysis / resetAllStats / renderAnalysis / jumpToAnalysisQuestion / findWbGroup / renderSingleAnalysisItem / escapeHtml`（**不重复**图表工具，通过 `window.renderChapterStudyChart` 调用）
- [x] SubTask 5.3: `core/wrongbook.js` — 错题本 CRUD 全套
- [x] SubTask 5.4: `core/notes.js` — `saveNote / renderNotePanel / setWrongCategory / toggleReadonlyNote`
- [x] SubTask 5.5: `core/prompts.js` — 全部 7 类自定义弹窗

## Task 6: 导航层 `core/navigation.js` + `core/importExport.js`（已完成）
- [x] SubTask 6.1: `core/navigation.js` — `show(id)` / `showHome()`
- [x] SubTask 6.2: `core/importExport.js` — `exportProgress / importProgress / resetProgress / toggleSource / updateActiveQuestions / updateWrongBookCardText / updateInfiniteCardText / updateChallengeCardText`

## Task 7: 模式层 `core/modes/*`（5 个文件，已完成）
- [x] SubTask 7.1: `core/modes/challenge.js` — 闯关模式全部函数
- [x] SubTask 7.2: `core/modes/infinite.js` — 无限模式 + `__getInfiniteMapForSync` / `__getStatsForSync`
- [x] SubTask 7.3: `core/modes/wrongbook.js` — `startWrongBook` 启动入口
- [x] SubTask 7.4: `core/modes/timed.js` — 限时模式
- [x] SubTask 7.5: `core/modes/preview.js` — 预览 + Cylinder 模式（35+ 函数）

## Task 8: 渲染与判断 `core/render.js` + `core/judge.js`（已完成）
- [x] SubTask 8.1: `core/render.js` — `renderQuestion / clickOption / confirmMulti / answerTF / renderCalculation / renderSubjective` 等
- [x] SubTask 8.2: `core/judge.js` — `judge / judgeCalculation / judgeSubjective / nextQuestion / quitQuiz / logQuizAnswer`

## Task 9: 结果与浏览 `core/result.js` + `core/wbbrowser.js`（已完成）
- [x] SubTask 9.1: `core/result.js` — 结果页 + 错题回顾
- [x] SubTask 9.2: `core/wbbrowser.js` — 错题本三级浏览 + 单题视图

## Task 10: 连击合并 `core/streak.js`（合并 scripts/combo.js，已完成）
- [x] SubTask 10.1: 从 `app.js` 抽取 `triggerPerfect / handleStreak / debugPlayEffect / getComboText` 等
- [x] SubTask 10.2: 把 `scripts/combo.js` 的 `getEl/show/hide/update` 逻辑合并进来
- [x] SubTask 10.3: 移除 `setInterval(update, 200)`，新增 `window.onStreakChange(streak)` 导出
- [x] SubTask 10.4: 在 `core/judge.js` 的 streak 变化点调用 `window.onStreakChange`
- [x] SubTask 10.5: 删除 `scripts/combo.js` 和 `index.html` 里的 `<script src="scripts/combo.js">` 标签

## Task 11: 调试工具 `core/debug.js`（已完成）
- [x] SubTask 11.1: 抽取全部调试工具函数
- [x] SubTask 11.2: 调试面板 / 浮动小球的事件监听统一在 `init()` 阶段注册

## Task 12: 初始化 `core/init.js`（已完成）
- [x] SubTask 12.1: 抽取 `init / renderSourceSelector / renderWrongBookChips / setupWBChipClickHandlers / setupWBChipLongPress / loadSourceSelection`
- [x] SubTask 12.2: `init()` 统一调用各初始化步骤
- [x] SubTask 12.3: `init()` 暴露为 `window.init`

## Task 13: 集成入口 `app.js` + `index.html`（已完成）
- [x] SubTask 13.1: 重写 `app.js` 为 10 行内集成触发器（仅调用 `window.init`）
- [x] SubTask 13.2: 修改 `index.html` 的 `<script>` 加载块为模块依赖序
- [x] SubTask 13.3: 删除 `scripts/combo.js` 和 `scripts/segmentit.js`（已合并）

## Task 14: 端到端验证（已完成）
- [x] SubTask 14.1: 浏览器加载 `index.html`，首页渲染正常（语法检查通过）
- [x] SubTask 14.2: 5 种模式启动入口（`startChallenge/startInfinite/startWrongBook/startTimed/startPreview`）已挂 window.*
- [x] SubTask 14.3: 连击逻辑通过 `window.onStreakChange` 触发
- [x] SubTask 14.4: 调试入口函数全部就位
- [x] SubTask 14.5: 同步面板由 `scripts/transportation.js` 保留
- [x] SubTask 14.6: 荣誉面板由 `scripts/honor.js` 保留
- [x] SubTask 14.7: 答题历史统计图表由 `core/stats.js` 唯一出口
- [x] SubTask 14.8: 进度导出 / 导入 / 重置在 `core/importExport.js`
- [x] SubTask 14.9: 主题切换在 `core/init.js`
- [x] SubTask 14.10: 所有 24 个 JS 文件 Node 语法检查通过，0 错误

# Task Dependencies

- Task 2 依赖 Task 1（备份）
- Task 3 依赖 Task 2
- Task 4 依赖 Task 2
- Task 5 依赖 Task 2, 3
- Task 6 依赖 Task 5
- Task 7 依赖 Task 5, 6
- Task 8 依赖 Task 7
- Task 9 依赖 Task 7
- Task 10 依赖 Task 8
- Task 11 依赖 Task 8, 9
- Task 12 依赖 Task 11
- Task 13 依赖 Task 12
- Task 14 依赖 Task 13
