# SuperQuestioner · 题库练习

<div align="center">

[![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-%234a90d9?style=flat-square&logo=github)](https://snowfallinghere.github.io/SuperQuestioner/)
[![Language](https://img.shields.io/badge/language-JavaScript-%23f7df1e?style=flat-square&logo=javascript)](https://developer.mozilla.org/zh-CN/docs/Web/JavaScript)
[![License](https://img.shields.io/badge/license-MIT-%23a6e3a1?style=flat-square)](LICENSE)

</div>

在线答题器，支持多题库、多模式、错题本管理、答题分析与统计。

## 本地运行

若要使用摄像头手势识别，需要 Node.js 环境。在项目目录执行：

```bash
node scripts/server.js
```

然后打开浏览器访问 `http://localhost:xxxx`。

服务器特性：自动生成自签名证书（口令随机，存于系统临时目录）、静态资源 gzip 压缩 + ETag 缓存、拒绝 `.git` 等 dotfile 访问。仅想检查语法时可执行 `npm run check`。

数据实战 / 随机实战用的 Python 运行时（Pyodide）是纯静态资源，放在 `assets/pyodide/`，不需要服务器配合，GitHub Pages 上同样能跑。

## 文件结构

```
├── index.html              — 页面结构
├── style.css               — 样式
├── app.js                  — 集成入口（题库/难度/题型配置 + 启动）
├── favicon.svg             — 图标
├── package.json            — npm 脚本（start / check）
├── download.js             — 资源下载脚本（MediaPipe 模型 / WASM）
├── core/                   — 业务逻辑（已模块化拆分）
│   ├── state.js            — 全局状态容器
│   ├── audio.js            — 音效
│   ├── segmentit.js        — 中文分词（运行时动态加载 scripts/segmentit.js）
│   ├── normalize.js        — 题目字段规范化
│   ├── latex.js            — KaTeX 异步加载 + LaTeX 渲染
│   ├── chart.js            — 题目内嵌图表（散点/折线/柱状）
│   ├── steps.js            — 步骤题关键符号识别 + 评分
│   ├── stats.js            — 图表工具
│   ├── analysis.js         — 错题分析
│   ├── wrongbook.js        — 错题本 CRUD
│   ├── notes.js            — 备注 / 分类
│   ├── prompts.js          — 自定义弹窗
│   ├── navigation.js       — 页面导航
│   ├── importExport.js     — 数据导入导出
│   ├── render.js           — 题目渲染 + 工具函数
│   ├── judge.js            — 答题判定 + 步骤评分
│   ├── latexInput.js       — 可视化 LaTeX 符号输入器
│   ├── fillblank.js        — 填空题题型（choice / type 两种模式）
│   ├── result.js           — 结果页 + 错题回顾
│   ├── wbbrowser.js        — 错题本浏览
│   ├── streak.js           — 连击显示
│   ├── debug.js            — 调试工具
│   ├── datatask.js         — 数据实战工作区（编辑器 / 补全 / 判分 / 图表）
│   ├── datatask/
│   │   └── worker.js       — Pyodide Worker（运行时、执行代码、生成参考解）
│   ├── init.js             — 应用初始化入口
│   └── modes/              — 答题模式
│       ├── challenge.js    — 闯关
│       ├── infinite.js     — 无限
│       ├── wrongbook.js    — 错题本
│       ├── timed.js        — 限时
│       └── preview.js      — 预览
├── assets/
│   ├── lib/
│   │   ├── katex.min.js         — KaTeX 库（LaTeX 公式渲染）
│   │   ├── katex.min.css        — KaTeX 样式
│   │   ├── echarts.min.js       — ECharts（数据实战图表 / pyecharts 渲染）
│   │   ├── fonts/               — KaTeX 字体（17 个 .woff2）
│   │   ├── qrcodegen.min.js     — 二维码生成（多端同步）
│   │   ├── jsqr.min.js          — 二维码识别（多端同步）
│   │   └── vision_bundle.mjs    — MediaPipe 视觉库（摄像头手势）
│   ├── pyodide/                 — Python 运行时（约 48MB，离线托管）
│   │   ├── pyodide.js / pyodide.asm.* / python_stdlib.zip
│   │   ├── numpy-*.whl / pandas-*.whl / 依赖 whl
│   │   └── pkgs/pyecharts_bundle.zip — pyecharts 2.1.0 + 纯 Python 依赖
│   ├── sounds/
│   │   └── *.ogg                — 音效文件（可选）
│   └── wasm/                    — MediaPipe WASM 模型文件
├── scripts/
│   ├── server.js            — 本地开发服务器（HTTPS + gzip + 静态文件）
│   ├── segmentit.js         — 中文分词库（3.7MB，运行时按需加载）
│   ├── check_syntax.js      — 语法检查（npm run check）
│   ├── camera.js            — 摄像头手势识别
│   ├── honor.js             — 荣誉系统
│   ├── transportation.js    — QR 数据同步
│   ├── motion.js            — 陀螺仪体感作答（移动端）
│   ├── start.ps1            — 一键启动开发服务器
│   ├── build.py             — 题库构建工具
│   ├── check_questions.py   — 题库质量检查
│   ├── convert.py           — 题库格式转换
│   ├── fix_brackets.py      — 题干括号清理
│   └── fix_questions.py     — 题干前缀/difficulty修复
├── data/
│   ├── *.json                   — 题库数据
│   ├── chartsource/             — 数据实战业务表 + 维表 + schema.md
│   └── datatask/                — catalog.js（出题）/ executors.py（执行器）/ mocks.py（模拟库）/ demo.json（固定题）
│   └── CleanVis.wiki.json       — 数据清洗与可视化题库的预览小百科（可选配置）
└── README.md
```

## 首页功能

首页展示多个卡片入口：

| 卡片      | 说明                                   |
| ------- | ------------------------------------ |
| 🔄 重做错题 | 从错题本答题，可切换暂时/长期记忆                    |
| 🎯 闯关模式 | 累计错N题失败                              |
| ♾ 无限模式  | 答对3次后不再出现，三点进度指示，连错3次自动加入长期记忆，可启用主观题 |
| ⏱ 限时模式  | 自定义时间 + 章节/难度/题型筛选                   |
| 📖 预览模式  | 浏览全部题目，支持列表/卡片/滚轮视图                  |
| 📡 数据同步  | 标题旁的二维码按钮，扫码/文本跨设备同步所有进度         |
| 🎖 荣誉殿堂  | 标题旁的奖牌按钮，查看连击成就与历史记录               |
| 🧪 实验室    | 浏览器内自由 pandas 工作区：说明、全部数据表预览、3 道可选示例、实时变量识别与多图多表输出 |
| 🎲 随机实战  | 随机生成自然语言需求（图表 / pyecharts / 清洗），运行即判分  |

顶部右上角按钮：日月图标为日夜模式切换，齿轮图标为连击设置与调试工具，奖牌图标为荣誉殿堂，二维码图标为数据同步。

## 数据实战 / 随机实战

首页底部的两张卡片会打开代码工作区：**实验室**是自由工作台，顶部可选示例，左侧是实验室说明、全部数据表预览与实时变量面板，右侧是代码编辑器、运行结果与多图表区；**随机实战**沿用同一工作区做随机出题判分。全部 Python 在浏览器里跑，无后端，GitHub Pages 同样可用。

### 运行环境

- Pyodide 0.26.2 本地托管于 `assets/pyodide/`（约 48MB：解释器 + numpy 1.26 + pandas 2.2），离线可用，本地包缺失时自动回退 CDN
- 代码在独立 Web Worker 中执行并禁网；单次运行超过 12 秒会终止并重建运行时
- pyecharts 2.1.0 与 jinja2 / prettytable 等纯 Python 依赖打包成 `assets/pyodide/pkgs/pyecharts_bundle.zip`（约 380KB），随机题按 `spec.lib` 加载；固定示例或自由代码中出现 `pyecharts` 时也会按需加载
- 每次切换题目 / 示例 / 进入实验室都会重置 Python 命名空间，旧的运行变量不会残留
- **IndexedDB 持久化缓存**：首次加载时会把 `assets/pyodide/` 下的 pyodide.js、pyodide.asm.js/wasm、python_stdlib.zip、numpy/pandas 等 whl 与 pyecharts 压缩包写入浏览器 IndexedDB（库名 `sq-pyo-cache-0.26.2-v1`），之后刷新/重开页面直接从本地缓存读取，避免重复下载（清缓存或升级资源版本时修改 `PYO_CACHE_DB` 版本号即可失效重建）
- 模拟库支持（不下载新包，用英文 `!` 标记导入）：
  - `!import sklearn` / `!from sklearn.preprocessing import ...`：模拟 `preprocessing` 的 `StandardScaler`、`MinMaxScaler`、`MaxAbsScaler`、`RobustScaler`、`Binarizer`、`PolynomialFeatures`、`OneHotEncoder`、`OrdinalEncoder`、`LabelEncoder`、`SimpleImputer`（`fit` / `transform` / `fit_transform` 等常用接口）
  - `!import matplotlib.pyplot as plt`：模拟二维 `plot` / `bar` / `barh` / `scatter` / `pie` / `hist`、标题、坐标轴名称、图例、网格、`subplots` 等，转成 ECharts 配置渲染
  - 未加 `!` 的普通 `import sklearn` / `import matplotlib` 会报错并提示使用模拟导入；未覆盖的 API 会明确报错

### 编辑器

| 能力 | 说明 |
|------|------|
| 语法高亮 | 注释 / 字符串 / 数字 / 关键字 / 内置名 / 函数调用分色 |
| 命名空间加粗 | 字符串里正好是**列名**或**数据文件路径**时加粗（橙色）；自建列、注释里的同名文字不加粗 |
| 补全 | `Tab` 或 `Ctrl+Space`：文件路径、`pd.` / `np.` 模块函数、DataFrame 变量属性、列名；`df['`、`df[['`、`df.loc[:, '` 等索引场景会补全列名（变量列优先，回退左侧当前预览表列名），选中后自动补右引号 |
| 快捷键 | `Ctrl+Enter` 运行、`Tab` 行首缩进 / 词中补全、`Shift+Tab` 反向缩进 |
| 变量面板 | 实时识别：编辑器里已写但尚未运行的赋值显示为「待运行」，运行后显示真实类型与列数；代码中已删除的变量会自动从面板和 Python 命名空间清除，无需手动重置 |
| 数据预览 | 实验室与示例中列出全部 9 张数据表，可按标签切换、按字段名筛选，只读前 8 行 |
| 输出区 | 支持一次运行输出多张表、多张图；无 `result` 但有图表时，会根据图表 `xAxis` / `series` 或饼图数据自动拼出表格展示 |

### 多图 / 多表输出

- **多图**：`page = Page()` 后 `page.add(bar, line, ...)`，或 `charts = [chart1, chart2]`，右侧图表区会纵向渲染全部图表
- **多表**：`display(df1, df2)`（内置 `display`）、`tables = [df1, df2]`，或把 pyecharts 的 `Table` 组件加入 `page`，都会在结果区逐张展示
- **兼容单图**：原有 `option = {...}`、`chart = Bar()` 写法保持不变；`option` 是 pyecharts 对象时会自动调用 `dump_options()` 取 ECharts 配置
- 相同内容的表会自动去重；多个图表使用独立 ECharts 实例并随窗口缩放

### 数据目录

`data/chartsource/` 下是 5 张业务表 + 2 张维表，均带真实脏点（缺测、越界、重复行、格式混用、空值），字段字典见 `data/chartsource/schema.md`。

| 表 | 文件 | 规模 | 典型脏点 |
|---|---|---|---|
| 天气 | `weather/weather.csv` | 1098 行 | 降雨量为负、风速 60 越界、降雪日与雪量矛盾 |
| 广告投放 | `ads/ads_funnel.csv` | 5000 行 | 购买未点击、购买无金额、停留为负、重复行 |
| 图书销售 | `bookstore/book_sales_{beijing,shanghai,guangdong}.csv` | 3000 行 | 金额带 `¥`/千分位、可补算、负数量、书名与门店代码空格、重复行 |
| 员工出勤 | `attendance/attendance.csv` | 2040 行 | 工号/部门空格、打卡缺前导零、重复行 |
| 以旧换新 | `trade/trade_in.csv` | 1200 行 | 回收价高于原价、重量缺失、日期混用、重复行 |

维表：`bookstore/dim_stores.csv`（30 行）、`attendance/dim_employees.csv`（43 行）。

### 随机出题

每次「随机实战」都由 `data/datatask/catalog.js` 抽一个 spec（表 + 字段组合 + 意图 + 难度），再由 `data/datatask/executors.py` 现算参考答案并生成自然语言题面。

| 意图 | 题面 | 图表 |
|---|---|---|
| 时间趋势 | 按天/月/季度汇总指标，可分维度拆多条线 | 折线 |
| 多指标对比 | 按维度对比两个指标 | 柱状 |
| 分类占比 | 某指标在各维度上的占比 | 饼图 |
| TopN 筛选 | 带条件筛出前 N 名 | 柱状 |
| 两表关联 | 门店代码关联维表后按区域汇总 | 柱状 |
| 相关性散点 | 两个指标相关性 + 样本量/相关系数 | 散点 |
| 数据清洗 | 按给定要求把整表洗干净，只交付 `result` | 无 |

- **双库轮换**：图表题 50% 要求原生 ECharts `option`，50% 要求 pyecharts 图表对象 `chart`，题面与参考解随库切换
- **难度节奏**：基础 / 基础 / 进阶 / 进阶 / 挑战 循环，并尽量避开最近出过的题
- **附加题**：趋势 / 对比 / TopN / 关联题有 30% 概率追加「dataZoom 拖动预览」要求（饼图 / 散点不适用），验收清单从 5 项变 6 项
- **交付物**：`result`（DataFrame）必交，图表按题面交 `option` 或 `chart`

### 判分口径

| 题型 | 检查项 |
|---|---|
| 图表题 | 列名 → 数据（容差 0.02）→ 图表类型 → X 轴/类别 → 数据系列（附加题再加：dataZoom 已配置）；列名不同但结构与数值验算一致时放行并提示 |
| 清洗题 | 列名与列顺序 → 行数 → 逐格数据（容差 0.02）→ 各列缺失值数量 → 数值列合计（严格校验列名） |

- 只看交付结果，不检查用了哪些 API；题面要求排序时严格按序，其余行序不限
- 清洗题整表在 Worker 内比对，行顺序不同也算通过；空串 / NaN / None 视为同值
- 图表判分前会把 `option` 与 `pyecharts.dump_options()` 归一化（`xAxis` list/dict、`{value}`、pyecharts 把 x 轴值拼进 data 的形态）

### 参考解

连错 3 次直接解锁「填空版」与「完整答案」，「关键 API」始终可看。参考解由执行器按 spec 生成，与判分口径天然一致。

### 步骤教学（step_info）

参考解是模板生成的，"为什么这么做"也按行模板同步产出（`executors.py` 的 `STEP_WHYS` 规则表）：

- **解锁时机**：随机实战**首次运行失败**（判分未全过或运行报错）后，编辑器工具栏出现「步骤教学」按钮；固定 Demo 题同样支持（worker 按 `STEP_WHYS` 规则对 `demo.json` 参考解现算逐行讲解）；答题过程中绝不显示，一次通过的人全程看不到；换一题重置
- **联动解锁**（面板内容随参考解解锁进度升级，避免绕过「填空版/完整答案」节奏）：
  1. 首次失败 → 只显示**思路列表**（每步"为什么"，无代码）
  2. 连错 3 次 → **完整代码 + why**（与「填空版 / 完整答案」同步解锁）
- **面板内容**：讲解过的步骤块带虚线下划线，块下方直接给"为什么"；行内函数名（`read_csv` / `astype` / `str.strip` / `groupby` / `merge` …）虚线标注，悬停显示该函数的用途
- **编辑器悬停**：解锁后在你写的代码里悬停函数名同样出说明，悬停讲解行任意位置显示该行"为什么"（等宽字体虚拟矩形命中，不影响打字）
- **填空版插槽交互**：参考解面板的「填空版」把 `______` 渲染成可点击占位元素——点击全选、键入覆盖（纯显示层，题库代码原样保留）；「填入编辑器」把已填的值按位置替换回代码（没填的保持 `______`）后贴进编辑器
- 位置沿用固定题的「提示」栏；随机模式隐藏原「提示」按钮

### 实验室与示例

「实验室」卡片点进来先展示实验室说明：全部 9 张数据表直接列出并可预览，编辑器可自由写 pandas / numpy / pyecharts 代码。顶部「示例（可选）」保留原来的 3 道固定题（天气 / 广告 / 图书），点击后才加载题目说明、模板代码与参考解，可「看答案 → 填入编辑器」对照练习；示例判分逻辑仍在后台运行（每题 2 项断言：表格 + 图表），但界面不再显示「验收清单」面板。

### 数据实战错题本

- 随机实战或示例题**连错 3 次**后，题目会以 `type: 'datatask'` 写入目标错题本的暂时错题（随机题按 `spec.hash`、固定题按题目 id 作为唯一键，同一题重复失败只更新记录）
- 错题详情展示题面 / 数据文件 / 允许图表类型 / 上次代码 / 参考解 / 练习，并提供「重做此题」按钮
- 点击「重做此题」会恢复数据实战页并预填上次代码（随机题按保存的 spec 重新生成参考结果，固定题按 id 打开）；通过后自动从错题本移除
- 数据实战错题不进入普通「重做错题」题目队列；错题本兼容 `fill_blank` / `calculation` / `subjective` / `datatask` 题型展示与统计

### 调试入口

- URL 参数：`?dtintent=trend|compare|share|filter|join|relation|clean`、`?dtlib=option|pyecharts`、`?dtextra=zoom|none`（附加题强制开/关）可强制出题方向
- 调试面板（齿轮 → 调试工具）：「填入数据实战答案（不提交）」会把当前题参考解贴进编辑器，不计通过次数

## 添加题库

1. 将 JSON 文件放到同目录。
2. 在 `app.js` 顶部 `QUIZ_SOURCES` 数组添加一行：

```js
const QUIZ_SOURCES = [
  { file: 'Marxism.json', name: '马克思主义基本原理' },
  { file: 'Statistic.json', name: '统计学' },
];
```

1. 进入页面时，各页面会记住上次选中的题库。未选的题库在限时模式下不出现其章节。

### JSON 格式

通用字段：

| 字段           | 必填       | 说明                                   |
| ------------ | -------- | ------------------------------------ |
| `sequence`   | 否        | 题号                                   |
| `chapter`    | 否        | 章节名，缺失时隐藏章节筛选                        |
| `type`       | 否        | 题型，缺失时根据答案推断                         |
| `difficulty` | 否        | `easy` / `medium` / `hard`，缺失时隐藏难度筛选 |
| `question`   | **是**    | 题干文本                                 |
| `answer`     | **是**    | 答案（格式因题型而异）                          |
| `options`    | 选择题**是** | 选项数组                                 |

#### 选择题（`single_choice` / `multiple_choice` / `true_false`）

```json
{
  "sequence": 1,
  "chapter": "第一章",
  "type": "single_choice",
  "difficulty": "easy",
  "question": "题干文本",
  "answer": "A",
  "options": [
    { "label": "A", "text": "选项A" },
    { "label": "B", "text": "选项B" },
    { "label": "C", "text": "选项C" },
    { "label": "D", "text": "选项D" }
  ]
}
```

- `type`：`single_choice` / `multiple_choice` / `true_false`，缺失时根据答案自动推断
- 多选题 `answer` 为多个字母（如 `"ACD"`）
- 判断题无需 `options`，答案为 `正确` 或 `错误`

#### 计算题（`calculation`）

支持多子问，每问可设精确值或范围。支持内嵌表格。

```json
{
  "sequence": 1,
  "chapter": "第一章",
  "type": "calculation",
  "difficulty": "medium",
  "question": "根据以下数据计算：",
  "table": {
    "headers": ["商品", "基期价格", "基期数量", "报告期价格", "报告期数量"],
    "rows": [
      ["甲", "10", "100", "12", "120"],
      ["乙", "8", "150", "9", "180"]
    ]
  },
  "sub_questions": [
    { "id": 1, "text": "第一问：求 X 的值" },
    { "id": 2, "text": "第二问：求 Y 的值" }
  ],
  "answer": {
    "1": { "scope": [0.98, 1] },
    "2": { "value": 3.14, "decimals": 2}
  }
}
```

- `table`（可选）— 数据表格，`headers` 为列名数组，`rows` 为数据行数组
- `sub_questions` — 子问题干，`id` 对应 `answer` 的键
- `answer` 字典中，`scope` 表示闭区间范围，`value` 表示精确值（误差 < 0.001）
- 全部答对计一次正确，部分错计一次错误

##### 扩展字段（可选）

| 字段 | 类型 | 说明 |
|------|------|------|
| `decimals` | number | 全局默认小数位数（默认 2）；每问也可用 `answer.{id}.decimals` 覆盖 |
| `latex` | boolean | 是否开启可视化 LaTeX 输入器（false 时为单行数字输入） |
| `chart` | object | 题目内嵌图表（散点/折线/柱状），详见下表 |

**chart 字段格式**：

```json
{
  "chart": {
    "type": "scatter",        // scatter | line | bar
    "data": [[1, 2.3], [2, 3.1], [3, 4.5]],
    "xLabel": "X 轴",
    "yLabel": "Y 轴",
    "title": "图标题（可选）"
  }
}
```

- `scatter`：散点图，hover 圆点显示 `(x, y)`
- `line`：折线图，hover 顶点显示 `(x, y)`
- `bar`：柱状图，hover 柱显示 `类别: 数值`
- `data` 格式：
  - scatter/line：`[[x, y], ...]`
  - bar：`[{"label": "甲", "value": 12}, ...]` 或 `[["甲", 12], ...]`

**小数精度 `decimals`**：用户输入答案时，若实际小数位少于 `decimals` 则提示「⚠ 需 N 位小数」；容差为 `± 0.5 × 10^(-decimals)`。

##### 步骤题（应用题/综合题）

应用题/综合题需在 `answer` 顶层加 `"steps": true`，并为每问提供 `value`（标准答案 LaTeX/文本）和 `points`（分值）。评分时提取标准答案的关键 LaTeX 符号，与用户输入对比，按比例给分并向下取整（1 分题最少 0 分）。

```json
{
  "sequence": 96,
  "chapter": "第二章 数列极限",
  "type": "calculation",
  "difficulty": "hard",
  "latex": true,
  "answer": {
    "steps": true,
    "1": { "value": "\\forall \\varepsilon > 0, \\, N = \\lceil 1/\\varepsilon \\rceil", "points": 3 },
    "2": { "value": "x > N \\Rightarrow |1/x| < 1/N \\le \\varepsilon", "points": 3 },
    "3": { "value": "\\lim_{x \\to \\infty} 1/x = 0 \\, \\blacksquare", "points": 2 }
  }
}
```

**评分算法**：

1. 提取标准答案的 LaTeX/文本关键 token（希腊字母、数学符号、数字、上下标、中文词等）
2. 同样提取用户输入的 token
3. 计算 `匹配度 = 命中 token 数 / 标准 token 总数`
4. `得分 = floor(满分 × 匹配度)`
5. 1 分题最少 0 分

**示例**：

- 标准 `∑_3 x_i × y_i = 2` → tokens 约 7 个
- 用户只写 `2` → 匹配 1 个，匹配度 ≈ 0.14
- 3 分题 → `floor(3 × 0.14) = 0 分`

#### 主观题（`subjective`）

基于中文分词（segmentit）词集对比评分。

```json
{
  "sequence": 1,
  "chapter": "第一章",
  "type": "subjective",
  "difficulty": "hard",
  "question": "结合实际，说明实践是检验真理的唯一标准。",
  "answer": {
    "reference": "实践是检验真理的唯一标准，因为：第一，真理的本性在于主观与客观相符合；第二，实践具有直接现实性的特点，能够把主观认识与客观实际联系起来加以对照；第三，只有实践才能证明认识是否具有真理性。脱离实践的思想理论和逻辑证明都不能作为检验真理的标准。",
    "min_match": 0.25
  }
}
```

- `reference` — 参考答案，分词后与用户答案分词结果对比
- `min_match` — 词重叠率阈值（命中词数 / 参考总词数）
- `scripts/segmentit.js` 会在页面启动后自动异步加载（约 3.7MB）；加载失败时降级为简单关键词匹配。

> 向后兼容：也支持旧版 `groups`（分组匹配）和 `keywords`（平铺关键词）格式。

#### 填空题（`fill_blank`）

题干内嵌 `{$1}`、`{$2}` 等占位符，渲染为可点击的 `_______`。支持两种模式：

```json
{
  "sequence": 1,
  "chapter": "阅读理解",
  "type": "fill_blank",
  "mode": "choice",
  "difficulty": "medium",
  "question": "This change is {$1} by a growing desire. Material items offer {$2} satisfaction.",
  "options": [
    { "label": "A", "text": "confronted" },
    { "label": "B", "text": "explored" },
    { "label": "C", "text": "lodging" },
    { "label": "D", "text": "visually" },
    { "label": "E", "text": "fulfillment" },
    { "label": "F", "text": "adventurous" },
    { "label": "G", "text": "fleeting" },
    { "label": "H", "text": "shipper" },
    { "label": "I", "text": "constraints" },
    { "label": "J", "text": "inclination" },
    { "label": "K", "text": "driven" },
    { "label": "L", "text": "bear" },
    { "label": "M", "text": "showcase" },
    { "label": "N", "text": "premium" },
    { "label": "O", "text": "ruling" }
  ],
  "answer": {
    "1": "K",
    "2": "G"
  }
}
```

- `mode`：`choice`（底部浮窗选选项）或 `type`（直接输入，支持 LaTeX）
- `options`（仅 choice 模式）— 选项数组，`label` 为字母，`text` 为全文
- `answer` — 字典，键为占位符序号（1, 2, ...），值为选项字母（choice）或文字（type）
- 占位符 `{$A}`、`{$B}`、... `{$Z}` → `{$ZA}` → `{$ZB}` → ... 无限扩展（类似 Excel 列标）

**choice 模式交互**：

- 点击题干内 `_______` → 底部玻璃浮窗弹出选项字母
- 选项只显示字母，hover 显示全文，点击展开按钮查看全部
- 选完后自动切换到下一个未填空位（绿色脉冲高亮提示）
- 浮窗不自动关闭，可反复切换空位修改答案
- 已选选项显示半透明标记（可重新选择）

**type 模式交互**：

- 点击空位 → 聚焦对应 textarea（支持 LaTeX 工具栏）
- 直接输入文字或公式

**错题详情显示**：

- 题干内 `{$X}` 替换为选项全文（绿色高亮下划线）
- 末尾附选项表格（正确答案行高亮）
- 不显示逐空列表

## LaTeX 公式显示

题目/选项/答案中可直接写 LaTeX 公式（KaTeX 异步渲染，约 80KB gzip）：

| 语法 | 效果 | 示例 |
|------|------|------|
| `$...$` | 行内公式 | `已知 $a^2 + b^2 = c^2$` |
| `$$...$$` | 独占公式块 | `$$\int_0^1 x dx = \frac{1}{2}$$` |

支持的语法：分数 `\frac{}{}`、根号 `\sqrt{}`、上下标 `x^2` / `x_n`、希腊字母 `\alpha`–`\omega`、求和 `\sum`、积分 `\int`、矩阵 `\begin{pmatrix}...\end{pmatrix}`、方程组 `\begin{cases}...\end{cases}` 等（KaTeX 全部语法）。

## 文本格式

### 换行

题干、章节名、选项中支持 `\n` 换行：

| 输入 | 效果 |
|------|------|
| `\n` | `<br>` 换行 |
| `\n\n` | 段落分隔 `</p><p>` |
| `\n\n\n+` | 折叠为单段落分隔 |

### 首行缩进

文本开头加 `@i`，所有段落自动首行缩进 2 字符，后续 `\n` 分段即可，无需重复写 `@i`：

```
"@i这是第一段，会缩进。\n这是第二段，也缩进。\n这是第三段，也缩进。"
```

适用于 `question`、`chapter`、`options[].text` 等所有文本字段。

### 禁用引号高亮

引号前加 `@d`，该引号内容不会被重点强调样式渲染：

```
"Airbnb's \"@dLive and Work Anywhere\" policy"
```

适用于 `question` 字段中的引号内容。

## 可视化 LaTeX 输入器

对于带 `latex: true` 的计算题、步骤题和所有主观题，输入框**上方**会自动出现**符号面板**：

**面板结构**：

```
┌────────────────────────────────────────┐
│ 🔍 搜索符号...    [↶] [↷]              │  ← 搜索 + 撤销/重做
├────────────────────────────────────────┤
│ [基础][分数/根][上下标][希腊][关系]...   │  ← 分类 tab
├────────────────────────────────────────┤
│ [+][-][×][÷][=][≠][≤][≥][±][·]...     │  ← 当前分类符号
└────────────────────────────────────────┘
[textarea 输入框]
┌────────────────────────────────────────┐
│ 实时预览：∑_3 x_i × y_i = 2            │  ← KaTeX 实时渲染
└────────────────────────────────────────┘
```

**使用方式**：

- 点击符号 → 在 textarea **光标位置**插入 LaTeX 源码
- 点击模板（如 `\frac{}{}`）→ 插入完整模板并**光标自动定位到第一个 `{}` 内**
- 选中文本后点击符号 → 替换选中文本
- 输入实时预览：输入框下方小窗口实时 KaTeX 渲染
- 撤销/重做：`Ctrl+Z` / `Ctrl+Y`（或点击 `↶` / `↷`）
- 搜索：在搜索框输入名称或代码即可搜索所有符号

**符号分类**（共 80+ 符号）：

- 基础：+ - × ÷ = ≠ ≤ ≥ ± · ≈ ≡ ° %
- 分数/根：a/b 模板、x² xⁿ xₙ、√x ⁿ√x、x²ₙ
- 上下标：aᵇ a_b aᵇ_c
- 希腊：α-ω + 大写 Γ-Ω（24 个）
- 关系：∈ ∉ ⊂ ⊃ ⊆ ⊇ ∪ ∩ ∅ ∀ ∃ ∞
- 求和/积：∑ ∏ ∫ ∮ ∂ ∇ ∬ ∭
- 箭头：→ ← ↔ ⇒ ⇐ ⇔ ↦
- 函数：sin cos tan arcsin arccos arctan log ln exp max min
- 集合：ℝ ℕ ℤ ℚ ℂ
- 结构：{} 模板、x̄ x̂ x⃗、矩阵、方程组

## 题目内嵌图表

带 `chart` 字段的题目，题干下方会自动渲染图表。hover 数据点/柱显示数值（纯文本格式）。

| 类型 | 适用场景 | 格式 |
|------|---------|------|
| `scatter` | 散点图、回归分析 | `data: [[x, y], ...]` |
| `line` | 折线图、趋势 | `data: [[x, y], ...]` |
| `bar` | 柱状图、对比 | `data: [{label, value}, ...]` |

交互：鼠标 hover 显示提示，触屏点击切换显示。

## 预览模式

预览模式用于快速浏览全部题目，不是用来浏览、筛选、查看答案：

**筛选条件**：

- **题库**：多选章节（默认全选），可点「全选」一键全选/取消
- **题型**：单选 / 多选 / 判断 / 计算 / 主观，根据章节自动联动（未选章节时灰色锁定
- **错题TOP**：按错题次数排名（1\~40）排序浏览，切换开关即可
- 章节未选时，题型区域锁定

**视图切换（右上角按钮）：**

| 视图    | 说明                                             |
| ----- | ---------------------------------------------- |
| 📄 卡片 | 逐题浏览，上一题/下一题导航，题干末尾直接显示答案字母，支持错题TOP筛选          |
| 📋 列表 | 所有题目按列表展示，点击展开查看详情，触屏设备自动禁用悬停展开                |
| ⚙ 滚轮  | 列表模式下出现的开关，启用后题目呈圆筒状滚动，靠近中心的放大展开，远离的缩小收起，仅滚动交互 |

滚轮模式下：

- 单次滚动前进一题；
- 连续快速滚动后暂停后再滚动时平滑吸附；
- 中心题完全展开，紧邻题半透明；
- 初始定位第一题自动居中。

## 答题模式

| 模式   | 说明                                                                                                   |
| ---- | ---------------------------------------------------------------------------------------------------- |
| 重做错题 | 从错题本抽取，答对移除暂时错题，可选是否含长期记忆                                                                            |
| 闯关模式 | 答错N道即失败                                                                                              |
| 无限模式 | 答对3次的题不再出现，错题10题内重现，正确的15\~20题内重现；顶部三点进度条（绿=答对、红=连错），三次全绿播放动画消失即掌握；连错3次自动加入长期记忆并紫红光交替闪烁；可切换启用主观题；可重置 |
| 限时模式 | 选章节/难度/题型（按章节联动筛选，自定义答题时间（分钟），查看答案时暂停计时                                                              |
| 预览模式 | 浏览全部题目，可筛选章节/题型/题库                                                                                   |

### 选项随机排列

每次出现题目时，选项 ABCD 的顺序会被随机打乱（原始 JSON 不变），在渲染层重新编号；判定时以新编号为准。

### 计算/主观题答题流程

- 渲染输入区（计算：每问一个输入框；主观：textarea）
- 用户填写后点击"提交"按钮
- 提交后显示逐问反馈/匹配详情
- 提交按钮隐藏，"下一题"按钮出现，用户手动点击进入下一题（不会自动跳转）

## 错题本

- **暂时错题**：答错自动加入，重做答对后自动移除（填空 / 计算 / 主观题同样适用）
- **长期记忆**：用户主动加入 / 写备注时自动加入 / 无限模式连错3次自动加入，重做答对不移除
- **数据实战错题**：连错 3 次入库，详情页独立「重做此题」，通过后自动移除（不进入普通重做队列）
- 点击错题本可浏览、分类切换（暂时/长期）、移除；支持选择题、判断题、计算题、主观题、填空题与数据实战题展示
- 答错的题在错题本详情页可直接写备注，保存后该题自动从"暂时错题"升为"长期记忆"
- **题库小百科**：`QUIZ_SOURCES` 中题库条目可选配置 `wiki: 'data/xxx.wiki.json'`；配置后在预览页显示「小百科」按钮，仅该题库被预览时出现，内容按 `sections → items` 展示。当前 CleanVis 题库提供图形标记与 pandas / sklearn 删除替换速查

### 分析标签页

错题本顶部 chip 切换到蓝色"分析"标签后可见：

- **各章节错题数**（柱状图 · 降序
- **各章节答题正确率**（柱状图 · 与错题数并列显示
- \*\*迟疑最久的题目 Top 10（单位：秒），点击可跳到该题详情
- 页面实时反映当前答题进度
- 右下角"清空分析数据"按钮

## 深色主题

点击顶部右上角 🌙/☀ 切换明暗主题。选择会记住下次打开保持。

主题基于 CSS 变量（`style.css` 顶部 `:root` / `[data-theme="dark"]`）：结构色（背景、卡片、文字、边框）与强调色（主色蓝、成功绿、危险红、警告黄、紫色）都是令牌，新增组件直接引用 `var(--card-bg)` / `var(--text-secondary)` 等即可自动适配两套主题，不要再写死颜色。

## 键盘操作

页面大量元素是可点击的 `div/span`，已统一补 `tabindex` + `role="button"`：Tab 移动焦点，Enter / Space 触发点击，焦点环使用 `var(--primary)`。新增的可点击元素只要带 `onclick` 就会自动获得这些能力（见 [app.js](app.js) 的 `markA11y`）。

## 交互

- 单选/判断：点击即判定，1.5秒自动下一题
- 多选：点击切换选中，确认按钮提交
- 计算/主观：填写后点提交，手动点下一题
- 连击特效：连续答对触发掉落文字+金光，可在答题页 `+` 号开关
- 连击里程碑（精确值触发）：

  | 连击 | 掉落文字 | 音效文件 |
  |------|----------|----------|
  | 3 | GOOD | `good.ogg` |
  | 10 | Perfect! | `perfect.ogg` |
  | 20 | Awesome! | `awesome.ogg` |
  | 30 | Unbelievable! | `unbelievable.ogg` |
  | 40 | Fabulous! | `fabulous.ogg` |
  | 50 | Marvelous! | `marvelous.ogg` |
  | 80 | Legendary! | `legendary.ogg` |
  | 110 | Unstoppable! | `unstoppable.ogg` |
  | 140 | Godlike! | `godlike.ogg` |
  | 170 | Transcendent! | `transcendent.ogg` |
  | 200 | Omnipotent! | `omnipotent.ogg` |

- 连击显示：`+xx` 弹出动画，2秒消失；30+黄色、50+上红下黄渐变、100+搅动渐变动画、200+加大+辉光
- 答题点 `+` 号可切换分类、写备注
- 触屏设备列表视图自动禁用悬停展开，避免点两下问题
- 限时模式的章节/难度/题型选择自动记忆上次状态

## 音效

`assets/sounds/` 目录放置以下 `.ogg` 文件即可启用音效（缺失时静默跳过）：

| 文件 | 对应连击 | 触发时机 |
|------|----------|----------|
| `good.ogg` | 3 | 基础连击 |
| `perfect.ogg` | 10 | 连击特效 |
| `awesome.ogg` | 20 | 连击特效 |
| `unbelievable.ogg` | 30 | 连击特效（30+掉落+金光） |
| `fabulous.ogg` | 40 | 连击特效 |
| `marvelous.ogg` | 50 | 连击特效 |
| `legendary.ogg` | 80 | 连击特效 |
| `unstoppable.ogg` | 110 | 连击特效 |
| `godlike.ogg` | 140 | 连击特效 |
| `transcendent.ogg` | 170 | 连击特效 |
| `omnipotent.ogg` | 200 | 连击特效 |
| `wrong.ogg` | — | 答错 |

## 荣誉系统

首页标题旁的 🎖 奖牌按钮可打开荣誉殿堂，分为两栏：

**上栏·成就** — 11 个连击里程碑徽章（3~200），达成后高亮点亮：
- GOOD / Perfect! / Awesome! / Unbelievable! / Fabulous! / Marvelous! / Legendary! / Unstoppable! / Godlike! / Transcendent! / Omnipotent!
- 完成无限模式（全部掌握）
- 完成限时模式

**下栏·历史记录** — 每次答错时记录当时连击数，按时间倒序排列。记录格式为 `{称号}+{连击数}`，如 `Marvelous! +50`。

调试工具（齿轮 → 调试面板）可手动授予或清空荣誉。

## 进度管理

答题页右上角齿轮 ⚙ 可：

- 导出/导入进度 JSON（包含无限模式进度、答题统计、自定义难度、错题本、备注、分析数据）
- 重置全部进度（含无限模式与分析数据）

不点击"新一轮"按钮时，进入无限模式会继承历史已答题数。

## 备注

- 答题页 `+` 号面板、错题本详情页都可输入备注
- **写了备注的题目自动进入长期记忆**（并退出暂时错题）
- 备注在导出/导入进度 JSON 时会一起带走

## 跨设备同步

首页标题旁的 📡 二维码按钮支持跨设备数据同步。同步数据采用紧凑编码（grasp/ha/hh/s/st/p），单帧 QR 码即可承载，无需分片轮播。

### 发送端

1. 点击 📡 → 选择「发送」标签
2. 点击「开始发送」，屏幕显示二维码
3. 二维码 2 秒自动切换以展示全部分片
4. 也可展开「导出数据」复制文本或下载 `.txt` 文件

### 接收端

1. 点击 📡 → 选择「接收」标签
2. 点击「开始接收」→ 授权摄像头
3. 扫描发送端的二维码，逐帧收集直至完成
4. 自动写入数据后刷新页面
5. 也可在「导入数据」中粘贴编码文本或选择文件导入

### 同步内容

| 编码 | 含义 | 格式示例 |
|------|------|----------|
| `gN` | 题库 N 的每题掌握状态（RLE 压缩） | `g0=0%53_9%0` |
| `ha` | 13 位成就达成标记 | `ha=1111110000000` |
| `hh` | 荣誉历史 | `hh=0627,80\|0627,50` |
| `p` | 无限模式累计答题数 | `p=468` |
| `s` | 6 位开关掩码 | `s=110101` |
| `src` | 当前题库 ID | `src=0` |
| `st` | 答题统计 | `st=434,0,468` |

### 掌握状态编码

每位 1 题：
- `0` = 已掌握（≥3 次正确）
- `1` / `2` = 正确 1 / 2 次
- `3` / `4` / `5` = 错误 1 / 2 / ≥3 次
- `9` = 未答

连续 5 个以上相同数字使用 RLE（如 `53_9` = 53 个未答），短连续直接拼文字减少分隔符。

## 键盘快捷键

| 键 | 功能 | 场景 |
|----|------|------|
| `A` / `B` / `C` / `D` | 选择选项 | 单选题 |
| `Enter` | 提交 / 下一题 | 计算/主观题 |
| `Esc` | 退出答题 | 任意答题页 |
| `Ctrl+Z` / `Ctrl+Y` | 撤销 / 重做 | LaTeX 输入器 |
| `Ctrl+Enter` | 运行代码 | 数据实战编辑器 |
| `Ctrl+Space` | 唤出补全 | 数据实战编辑器 |
| `Tab` | 补全 / 缩进 | 数据实战编辑器 |
| `?` | 帮助 | 全局 |

## 扩展开发

### 模块依赖顺序

`index.html` 中的脚本加载顺序（已严格定义，勿随意调整）：

```
state → audio → segmentit → normalize → latex → chart → steps
→ stats → analysis → wrongbook → notes → prompts
→ navigation → importExport
→ modes/challenge → infinite → wrongbook → timed → preview
→ render → judge → latexInput
→ result → wbbrowser → streak → debug
→ data/datatask/catalog.js → core/datatask.js
→ init
→ honor → transportation → camera → motion
→ app.js
```

### 自定义 KaTeX 渲染

在 `app.js` 之前的所有渲染出口（render / result / wbbrowser / preview / analysis）均已自动调用 `window.latexizeAll()`，扫描 `.question-text` 元素渲染 LaTeX。

如需在自定义位置渲染单个元素：

```js
window.renderLatex(element);   // 渲染指定元素内的 $...$
window.renderLatexTo(el, text); // 直接渲染纯文本
```

## 常见问题

**Q: KaTeX 加载失败？**
A: 检查 `assets/lib/katex.min.js` / `katex.min.css` / `assets/lib/fonts/` 字体文件是否齐全。降级时显示原文（不影响功能）。

**Q: 题目 LaTeX 公式不渲染？**
A: 确保用 `$...$` 或 `$$...$$` 包裹；首次进入页面时会异步加载 KaTeX，2~3 秒后生效。

**Q: 步骤题评分为 0？**
A: 标准答案用 LaTeX 写法（如 `∑_3 x_i \times y_i = 2`）能匹配更多 token；用户输入的关键符号（∑ 数字 字母 上下标 =）尽量齐全。

**Q: decimals 校验太严格？**
A: 默认容差 `± 0.5 × 10^(-decimals)`，如 `decimals=3` 容差 `±0.0005`。3.141 vs 3.14 在 `decimals=3` 时不通过（提示保留 3 位）。

**Q: GitHub Pages 部署后图表 / LaTeX 不显示？**
A: 确保 `assets/lib/katex.min.js` 等已上传；`motion.js` 域名为 `snowfallinghere.github.io` 时会自动跳过 POST（避免 405）。

**Q: 随机实战第一次出到 pyecharts 题很慢？**
A: 首次要加载 Python 运行时，并把 `assets/pyodide/pkgs/pyecharts_bundle.zip` 解包进虚拟文件系统（约 30~40 秒，视机器而定）；同一次会话内的换题与运行都是秒级。

**Q: 提示“运行环境加载失败”？**
A: 检查 `assets/pyodide/` 是否完整（解释器 + numpy / pandas whl）。本地包缺失时会自动回退 CDN，离线环境必须保留本地包。
