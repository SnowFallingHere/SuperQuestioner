# 数据实战题型（data_task）方案

> 目标：训练「无辅助纯手写代码」能力 —— 学员面对空白编辑器、只有业务目标和数据，能独立写出可运行的 pandas / numpy / ECharts 代码，而不是只会描述流程。

## 1. 能力模型与判定标准

不按「知识点」组织，按「能不能默写出来」组织。每一项的达标线都是同一句话：**零提示、零补全、一次跑通**。

| 能力点 | 达标线（可验收的行为） | 失败典型 |
|---|---|---|
| 读取与类型 | 给出 CSV（含脏数据），能一次读对并修好类型 | `dtype` 报错、金额列是 `object` |
| 缺失与重复 | 能自主决定 drop / fill 并说明依据 | 只会 `dropna()` 全删 |
| 字符串与日期清洗 | 混杂格式日期、带单位数字能转成标准类型 | 用 `str.replace` 硬编码每一种脏值 |
| 筛选 / 排序 / TopN | 一行内组合条件 + `nlargest` / `sort_values` | 链式写法出错、索引没重置 |
| 分组聚合 | `groupby` + `agg` 多指标一次成型 | 会 `groupby` 不会多列多函数 |
| 变形 | `pivot_table` / `merge` 结果形状正确 | 合并后行数翻倍、键类型不一致 |
| numpy | 向量化替代循环、广播、`where` / `clip` | 写 for 循环逐行算 |
| 图表数据准备 | 由 DataFrame 直接产出 ECharts `option` | 手动抄数字进 `series.data` |

判定不看用了哪个 API（那样只会背函数名），只看**输出对象是否正确**。

## 2. 训练阶梯

默认停在 Level 2，提示是「要付代价」的，不是默认给的。

| 级别 | 给什么 | 不给什么 | 占比 |
|---|---|---|---|
| L1 半开放 | 目标 + 数据 + 「允许使用的函数名清单」 | 函数签名、示例代码 | 15% |
| **L2 全空白（默认）** | 业务目标 + 数据预览 + **验收标准（期望输出的样子）** | 步骤清单、函数名、示例 | **70%** |
| L3 逆向 | 给结果表和错误代码 | 正确代码 | 15% |

三条硬规则：

1. **不给步骤清单**。给了就是流程训练。只给"验收标准"——期望的表格长什么样、图长什么样。
2. **提示要消费积分**。用一次提示，该题当次不计入「掌握」。
3. **同题不同数据**。题目绑定生成器，每次进入换随机种子，答案不可背诵。

## 3. 题目规格

```json
{
  "type": "data_task",
  "sequence": 2001,
  "chapter": "零售分析",
  "difficulty": "medium",
  "generator": {
    "script": "scripts/gen/retail.py",
    "params": { "rows": 200, "dirty": true, "seed": null }
  },
  "goal": "找出 2023 年销售额 Top3 区域，输出区域与销售额两列（销售额保留 2 位小数，按降序），并画柱状图。",
  "dataset": { "file": "data/datasets/retail.csv", "preview_rows": 8 },
  "acceptance": [
    { "id": "a1", "kind": "columns", "expect": ["区域", "销售额"] },
    { "id": "a2", "kind": "dtypes", "expect": { "销售额": "float64" } },
    { "id": "a3", "kind": "df_equals", "ref": "answer_df", "tol": 1e-6, "ordered": true },
    { "id": "a4", "kind": "echarts", "type": "bar", "x": "区域", "y": "销售额", "rows": 3 }
  ],
  "solution_ref": "scripts/solutions/retail_top3.py",
  "hints": ["先看 销售额 列有多少非数字", "按区域求和后再排序"]
}
```

要点：

- 数据集已生成，字段、清洗规则与基准见 [datasets.md](datasets.md) 与 `data/chartsource/schema.md`。
- `acceptance` 描述的是**结果**，不是过程；学员可以任意写法通过。
- `dataset` 每次由 `generator` 重新生成并写入会话临时目录，`answer_df` 由参考解在服务端跑出来，不在前端暴露。
- `hints` 默认折叠，展开即记账。

## 4. 判分与防作弊

### 4.1 判分原则

- **执行决定一切**：跑学员代码 → 取输出对象 → 与参考输出比对。
- **全链路给 0/1**：只有「全部 acceptance 通过」才算通过。部分通过只用于统计与定位能力短板，不影响掌握判定（避免"猜对一半也算会"）。
- **差异可视化**：失败时只展示事实，不给方案。

```
a3 未通过
  期望 3 行，你返回 5 行
  期望首行：华东 / 1284300.00
  你的首行：华东 / 1284299
```

不写「你应该用 nlargest(3)」——那就变成给答案了。

### 4.2 防作弊（针对"背答案"而非"抄代码"）

| 作弊方式 | 对策 |
|---|---|
| 硬编码答案 `pd.DataFrame({'区域': [...]})` | 数据每次随机生成，硬编码必失败 |
| 抄上次答案 | 每次种子不同，期望值不同 |
| 提交代码里直接写结果字面量 | 静态扫描：提交代码中出现与期望值高度重合的常量 → 拒绝并记一次作弊 |
| 网上搜题 | 题目由生成器参数组合派生（TopN × 时间窗 × 维度 × 指标），无固定题库可搜 |

### 4.3 执行环境（纯前端，无后端）

站点是静态的（本地与 GitHub Pages 同一套代码），Python 只能跑在浏览器里：

- **Pyodide 0.26.x + numpy + pandas** 作为静态资源托管在 `assets/pyodide/`，在 **Web Worker** 中加载，主线程不卡。
- 禁网：Worker 内屏蔽 `pyodide.http`、`micropip`、`js` 模块，只留 `pandas / numpy / json / math / datetime`。
- 隔离：每次执行用新的命名空间 `exec(compile(src), ns)`，题与题之间变量不串。
- 超时 10s：Web Worker 只能硬中断（`terminate()` 后重建），并提示"超时，运行环境已重置"。
- 版本锁定：`pandas 2.2.x / numpy 1.26.x`（以 `pyodide-lock.json` 为准），参考解与学生代码在同一实例内运行，杜绝版本差异误判。
- 出题、答案、判分全部在浏览器完成，**服务端不参与任何计算**；代价是答案存在于前端内存，只防背答案、不防作弊（自学工具可接受）。

## 5. 依赖下载与首次加载（镜像 / 进度条）

### 5.1 依赖清单（实测体积，合计 ≈ 51MB）

| 文件 | 实测体积 | 来源 |
|---|---|---|
| `pyodide.js`（14.7KB）/ `pyodide.asm.js`（1.2MB）/ `pyodide.asm.wasm`（10.1MB）/ `python_stdlib.zip`（2.3MB）/ `pyodide-lock.json`（106KB） | **≈ 13.7MB** | Pyodide CDN |
| `numpy-1.26.4-cp312-cp312-pyodide_2024_0_wasm32.whl` | **11.4MB** | Pyodide CDN |
| `pandas-2.2.0-cp312-cp312-pyodide_2024_0_wasm32.whl` | **22.7MB** | Pyodide CDN |
| `python_dateutil` / `pytz` / `six`（pandas 依赖，取自 lock 的 `depends`） | ≈ 1.5MB | Pyodide CDN |
| `echarts.min.js` | **1.0MB** | npm / npmmirror |

**分两阶段可用**，避免"必须下完 51MB 才能开始"：

| 阶段 | 内容 | 累计体积 | 可用能力 |
|---|---|---|---|
| A | 解释器 + numpy | ≈ 25MB | 全部 numpy 题（向量化、广播、条件筛选） |
| B | + pandas 及其依赖 | ≈ 51MB | 表格题（清洗、分组、option 产出） |

进阶段 A 即可开始练习，pandas 题在页面上显示"依赖准备中"，不阻塞。

### 5.2 镜像：实测结论（与直觉不同，先看这里）

| 假设 | 实测 | 结论 |
|---|---|---|
| 清华 TUNA / 阿里云 PyPI 能加速 wheel | PyPI simple 索引里 **没有** `pyodide_2024_0_wasm32` 的 numpy/pandas wheel（0 条），`pip download --platform` 必然失败 | **清华源不适用于运行时依赖**；它只对本地开发期的普通 Python 包有用（写参考解、跑 pyecharts 对照） |
| npmmirror 能整包代理 pyodide | `files/pyodide.js`、`asm.js`、`asm.wasm`、`pyodide-lock.json` → 200；`python_stdlib.zip` → **451** | 不能作主源，只作单文件备选 |
| jsDelivr 国内慢 | `fastly.jsdelivr.net` 实测 5 个核心文件 + numpy + pandas **全部 200**（numpy 11.4MB、pandas 22.7MB 均能直连） | **以 fastly 为主源** |

镜像优先级（逐个降级，失败才换下一个）：

| 类别 | 1 | 2 | 3 | 兜底 |
|---|---|---|---|---|
| 解释器 + wheels | `https://fastly.jsdelivr.net/pyodide/v0.26.2/full/` | `https://gcore.jsdelivr.net/pyodide/v0.26.2/full/` | `https://testingcf.jsdelivr.net/pyodide/v0.26.2/full/` | `https://cdn.jsdelivr.net/pyodide/v0.26.2/full/` |
| ECharts | `https://registry.npmmirror.com/echarts/5.5.1/files/dist/echarts.min.js`（实测 200） | `https://fastly.jsdelivr.net/npm/echarts@5.5.1/dist/echarts.min.js` | unpkg | — |

wheel 文件名与哈希一律取自 `pyodide-lock.json`（`file_name` + `sha256`），**不要手写文件名**。

### 5.3 下载脚本（带进度条、断点续传、哈希校验）

`scripts/fetch_deps.ps1` 的核心逻辑：

```powershell
$ver = '0.26.2'
$mirrors = @(
  "https://fastly.jsdelivr.net/pyodide/v$ver/full/",
  "https://gcore.jsdelivr.net/pyodide/v$ver/full/",
  "https://testingcf.jsdelivr.net/pyodide/v$ver/full/",
  "https://cdn.jsdelivr.net/pyodide/v$ver/full/"
)
$out = 'assets/pyodide'
New-Item -ItemType Directory -Force $out | Out-Null

# 1) 先拿 lock（任一镜像成功即可）
foreach ($m in $mirrors) {
  curl.exe -s -L -f -o "$out/pyodide-lock.json" "${m}pyodide-lock.json"
  if ($LASTEXITCODE -eq 0) { break }
}
$lock = Get-Content "$out/pyodide-lock.json" -Raw | ConvertFrom-Json

# 2) 组装文件清单：核心 5 个 + numpy/pandas 及其 depends
$files = @('pyodide.js','pyodide.asm.js','pyodide.asm.wasm','python_stdlib.zip')
foreach ($pkg in 'numpy','pandas','python-dateutil','pytz','six') {
  $meta = $lock.packages.$pkg
  if ($meta) { $files += $meta.file_name }
}

# 3) 逐个下载：多镜像 + 断点续传 + sha256 校验 + 进度条
$i = 0
foreach ($f in $files) {
  $i++
  $ok = $false
  foreach ($m in $mirrors) {
    Write-Progress -Activity "下载 pyodide 依赖" -Status "$i/$($files.Count)  $f" `
                   -PercentComplete (($i - 1) * 100 / $files.Count)
    curl.exe -L -f --progress-bar -C - -o "$out/$f" "$m$f"
    if ($LASTEXITCODE -ne 0) { continue }
    $sha = (Get-FileHash "$out/$f" -Algorithm SHA256).Hash.ToLower()
    $expect = ($lock.packages.PSObject.Properties.Value | Where-Object { $_.file_name -eq $f }).sha256
    if (-not $expect -or $sha -eq $expect) { $ok = $true; break }
    Remove-Item "$out/$f"
  }
  if (-not $ok) { throw "下载失败：$f（所有镜像均不可用或哈希不匹配）" }
}

# 4) 记住版本 + 哈希，供运行时校验与 SW 缓存命名
Get-ChildItem $out -File | ForEach-Object {
  @{ name = $_.Name; size = $_.Length; sha256 = (Get-FileHash $_.FullName -Algorithm SHA256).Hash.ToLower() }
} | ConvertTo-Json | Set-Content "$out/manifest.json"

curl.exe -L --progress-bar -o assets/lib/echarts.min.js `
  "https://registry.npmmirror.com/echarts/5.5.1/files/dist/echarts.min.js"
```

要求：镜像顺序可配置、`-C -` 断点续传、`Write-Progress` 显示「第几个文件 / 文件名 / 百分比」、哈希不符自动换源、失败即报错不产出半成品。

### 5.4 运行时进度条（首次进入"数据实战"）

Pyodide 自带的 `loadPackage` 拿不到字节进度，因此自管下载 + Cache API：

1. 顶部细进度条 + 文案：`准备运行环境 · 阶段 A 2/3 · pyodide.asm.wasm 6.1/10.1MB · 3.4MB/s`。
2. 进度来源：`fetch` + `ReadableStream` 累计 `received` 对照 `Content-Length`；**按文件分段显示**，避免"卡在 63% 不动"。
3. 下载完成写入 Cache API（`pyodide-v0.26.2`），Service Worker 对 `assets/pyodide/*` 走 cache-first，二次进入 < 3s。
4. 阶段与状态：`解析 lock → 核心解释器 → numpy（阶段 A 完成，可开始答题）→ pandas 依赖（后台继续）→ 就绪`。
5. 失败处理：显示具体文件 + 「重试当前文件 / 切换镜像 / 进入轻量自评模式」；换镜像不影响已下载文件（缓存按文件名 + sha256 命中）。
6. 可取消（AbortController），已下载分片保留，下次续传；首页空闲预取默认**关闭**，设置里提供「提前下载运行环境」开关。
7. 阶段 A 未完成时进入 pandas 题 → 显示"依赖准备中（可先做 numpy 题）"，不弹错误。

## 6. 反馈策略（决定这套练习是否真的练到代码能力）

1. 第一次失败：只报哪条 acceptance 没过。
2. 第二次失败：加事实差异（行数、首行值、列名不一致处）。
3. 第三次失败：给出「错误分类」开关（语法 / 类型 / 逻辑），默认关闭。
4. 三次后允许看参考解 → 该题标记为「已看答案」，24 小时内不可判定掌握，必须重做并一次通过。

编辑器默认关闭自动补全与参数提示（考试模式），只保留语法高亮与缩进——这是"无辅助"的核心开关，不做就是自欺欺人。

## 7. 训练循环与掌握判定

- **每日任务** 3 题：1 题旧能力（间隔重复，7 天前错过的能力点）+ 1 题新能力 + 1 题综合流水线。
- **掌握判定**：同一题连续 3 次、**不同随机种子**、零提示一次通过 → 标记该能力点掌握；中途错一次则计数清零。
- **错题本打通**：未通过的题进「代码错题本」，7 天后自动重现（复用现有错题本 + 间隔重复逻辑）。
- **能力雷达**：按 8 个能力点统计「首轮通过率 / 平均耗时 / 提示使用率 / 失败断言分布」，直接暴露"知道流程但写不出来"的位置。

## 8. 接入现有工程

| 层 | 落点 | 说明 |
|---|---|---|
| 题库 | `data/*.json` 新增 `data_task` | `app.js` 的 `TYPE_LABELS` 加一项 |
| 渲染 | `core/datatask.js` → `renderDataTask()` | 表格预览复用 `calc-table` 样式；编辑器复用 `latexInput` 外壳 |
| 判分 | `core/datatask.js` → `judgeDataTask()` | 断言 DSL：`columns / dtypes / shape / scalar / series / df_equals / echarts` |
| 执行 | `core/datatask.worker.js` | Pyodide 生命周期 + 执行 + 断言；`core/datatask.js` 负责调度与进度条 |
| 依赖 | `scripts/fetch_deps.ps1` + `assets/pyodide/manifest.json` | 多镜像下载 + 校验，见第 5 节 |
| Service Worker | `sw.js`（30 行） | 仅缓存 `assets/pyodide/*`，cache-first |
| 图表 | `core/echarts.js` + `assets/lib/echarts.min.js` | 渲染学员提交的 option，同时做结构校验 |
| 模式 | `core/modes/datatask.js` | 「数据实战」模式，也可被无限模式/预览模式直接复用 |
| 出题 | `scripts/gen/*.py` + `scripts/build_datatask.py` | 参数化生成 + 参考解自检 |

## 9. MVP 范围与验收

**范围**：4 个能力点（读入与类型、缺失重复、分组 TopN、ECharts option）× 3 题 = 12 题，全部走生成器 + 随机种子。

**验收标准**：

1. 空白编辑器 + 目标 + 数据，学员平均 8 分钟内一次通过。
2. 同一题换 3 个种子，学员首次通过率下降不超过 20%（说明不是背答案）。
3. 提示使用率 < 20%。
4. 断言失败分布能落到具体能力点（证明判分可定位短板）。
5. 首次进入有可见进度条且能取消；阶段 A（≈25MB）下完即可做 numpy 题；镜像不可用时自动切换并最终成功；二次进入 < 3s。

**实施顺序**：先 CDN 跑通判分闭环（不落本地包）→ 再固化 `assets/pyodide/`（`fetch_deps.ps1` + manifest）→ 最后加 Service Worker、阶段 A/B 拆分与预取开关。

**暂不做**：多表复杂 merge、时间序列同比、pyecharts 运行时、代码风格检查。

## 10. 风险

| 风险 | 处理 |
|---|---|
| Pyodide 首包大（实测 ≈51MB）、移动端卡 | 阶段 A（解释器 + numpy ≈25MB）即可开始答题；pandas 后台补；Cache API + SW 二次进入 < 3s；低端设备提示"轻量自评模式" |
| 国内访问 CDN 慢 | 实测：清华/阿里 PyPI 没有 pyodide wheel，npmmirror 缺 `python_stdlib.zip`（451）→ 主源用 `fastly.jsdelivr`，依次降级 `gcore / testingcf / cdn.jsdelivr`；ECharts 走 npmmirror；每个文件按 lock 的 sha256 校验 |
| 环境差异导致误判 | 版本锁定 `pyodide-lock.json`；参考解与学生代码在同一实例执行 |
| 生成器本身有 bug → 出题数据矛盾 | 生成时用参考解自检，assert 不过则不产出该题 |
| 学员"看答案后照抄" | 看答案即冷却 24h，且必须换种子重做 |
| 题目变成 API 记忆题 | 判分只看输出；同一目标允许多种写法通过 |
