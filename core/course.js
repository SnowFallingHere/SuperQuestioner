// core/course.js — 数据清洗交互教材（实验室 → 系统教材，全屏带练模式）
(function() {
  'use strict';

  var DC = {
    active: false,
    home: true,
    course: null,
    lesson: null,
    lessonIdx: 0,
    stepIdx: 0,
    hintLevel: 0,
    checkResults: null,
    lastError: '',
    quizPicked: null,
    drawer: null,
    loadingPromise: null,
    _shellMoved: false
  };
  window.DataCourse = DC;

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function inlineFmt(s) {
    return esc(s).replace(/`([^`]+)`/g, '<code class="coach-inline-code">$1</code>');
  }
  function CP() { return window.CourseProgress; }
  function isMobileView() {
    try {
      if (window.matchMedia) return window.matchMedia('(max-width: 860px)').matches;
    } catch (e) {}
    return (window.innerWidth || 1280) <= 860;
  }
  function autoDrawerFor(step) {
    if (!step || isMobileView()) return null;
    return (step.show === 'vars' || step.show === 'preview') ? step.show : null;
  }

  var CODE_GLOSSARY = [
    { k: 'import pandas as pd', text: '`import` 把 pandas 工具箱引入；`as pd` 给它起短名字 pd，后面写 pd 就等于 pandas。' },
    { k: 'pd.read_csv', text: '`pd.read_csv(\'文件路径\')` 读取 CSV 文件，返回一张 DataFrame 表。' },
    { k: '.head(', text: '`.head(n)` 查看前 n 行；不写 n 时默认显示前 5 行。' },
    { k: '.shape', text: '`.shape` 返回 (行数, 列数)，它是属性，不加括号。' },
    { k: '.columns', text: '`.columns` 是列名索引；后面接 `.tolist()` 会变成 Python 列表。' },
    { k: '.dtypes', text: '`.dtypes` 查看每一列的数据类型。' },
    { k: '.isna()', text: '`.isna()` 逐格判断是否缺失；接 `.sum()` 可统计每列缺失数量。' },
    { k: 'df[[', text: '`df[[\'列1\', \'列2\']]` 选择多列，注意有两层方括号。' },
    { k: 'df[df[', text: '`df[条件]` 按条件筛选行，只留下条件为 True 的行。' },
    { k: '==', text: '`==` 用来比较是否相等；`=` 才是把结果保存到变量。' },
    { k: 'iloc', text: '`.iloc[起始:结束]` 按行号位置取行，不包含结束位置。' },
    { k: 'sort_values', text: '`sort_values(\'列\', ascending=False)` 按某列排序，False 表示从大到小。' },
    { k: '.round(', text: '`.round(2)` 四舍五入保留 2 位小数。' },
    { k: '.assign(', text: '`.assign(新列=计算)` 返回带新列的新表，不修改原表。' },
    { k: 'to_numeric', text: '`pd.to_numeric(列, errors=\'coerce\')` 把列转成数值，转不动的值变成缺失。' },
    { k: '.rename(', text: '`.rename(columns={\'旧名\': \'新名\'})` 重命名列，返回新表。' },
    { k: '.drop(columns=', text: '`.drop(columns=[...])` 删除指定的列。' },
    { k: '.drop(index=', text: '`.drop(index=...)` 删除指定的行。' },
    { k: 'drop_duplicates', text: '`drop_duplicates()` 删除完全重复的行。' },
    { k: 'dropna', text: '`dropna()` 删除包含缺失的行；加 `subset=[\'列\']` 只按指定列判断。' },
    { k: 'fillna', text: '`fillna(值)` 用指定值填充缺失；`.mean()`、`.median()` 可提供均值或中位数。' },
    { k: '.str.strip', text: '`.str.strip()` 去掉文本列每个值前后的空格。' },
    { k: '.str.replace', text: '`.str.replace(\'旧\', \'新\', regex=False)` 做普通文字替换。' },
    { k: '.map(', text: '`.map(字典)` 按字典把旧值映射成新值。' },
    { k: 'groupby', text: '`groupby(\'列\')` 先按列分组，后面必须接统计函数才得到结果。' },
    { k: '.agg(', text: '`.agg(新列=(\'原列\', \'统计方法\'))` 一次计算多个统计指标。' },
    { k: 'reset_index', text: '`reset_index()` 把索引还原成普通列。' },
    { k: 'pivot_table', text: '`pivot_table(index, columns, values, aggfunc)` 生成透视汇总表。' },
    { k: '!from sklearn', text: '导入前有 `!` 表示使用本站模拟库，不会下载真实 sklearn。' },
    { k: 'StandardScaler', text: '`StandardScaler` 标准化：把数据变成均值约 0、标准差约 1。' },
    { k: 'MinMaxScaler', text: '`MinMaxScaler` 归一化：把数据缩放到 0 到 1。' },
    { k: 'Binarizer', text: '`Binarizer(threshold=阈值)` 大于阈值变 1，否则变 0。' },
    { k: 'SimpleImputer', text: '`SimpleImputer(strategy=\'median\')` 用中位数等策略填充缺失值。' },
    { k: 'OneHotEncoder', text: '`OneHotEncoder` 把一列文字类别拆成多列 0/1。' },
    { k: 'LabelEncoder', text: '`LabelEncoder` 把类别映射成一列整数编号。' },
    { k: 'fit_transform', text: '`fit_transform` 先用数据计算参数（fit），再转换数据（transform）。' },
    { k: 'series', text: '`series` 是图表的数据系列，必须是列表；每个元素的 `type` 指定 bar/line/pie/scatter。' },
    { k: 'yAxisIndex', text: '`yAxisIndex` 指定系列使用第几根 Y 轴：0 表示第一根，1 表示第二根。' },
    { k: '!import matplotlib', text: '`!import matplotlib.pyplot as plt` 使用模拟 matplotlib 进行二维绘图。' },
    { k: 'plt.', text: '模拟 matplotlib：`plt.plot` 折线、`plt.bar` 柱状、`plt.scatter` 散点、`plt.pie` 饼图。' },
    { k: 'pyecharts', text: 'pyecharts 用链式方法画图：`Bar().add_xaxis(...).add_yaxis(...)`。' },
    { k: 'import numpy as np', text: '`import numpy as np` 导入 NumPy，后面用 `np.` 调用数组函数。' },
    { k: 'np.array', text: '`np.array(列表)` 把列表（可嵌套）变成 NumPy 数组；二维数组就是列表套列表。' },
    { k: 'np.zeros', text: '`np.zeros((行, 列), dtype=int)` 生成全 0 数组，形状参数必须是一个元组。' },
    { k: 'np.ones', text: '`np.ones((行, 列))` 生成全 1 数组，默认是 float64。' },
    { k: 'np.eye', text: '`np.eye(n)` 生成单位阵：主对角线 1，其余 0；第三个参数 k 控制对角线偏移。' },
    { k: 'np.full', text: '`np.full((行, 列), 值)` 生成指定形状、全部填同一个值的数组。' },
    { k: 'arange', text: '`np.arange(起点, 终点, 步长)` 按步长生成数组，前闭后开，不包含终点。' },
    { k: 'linspace', text: '`np.linspace(起点, 终点, 个数)` 按个数等间隔取数，默认包含终点。' },
    { k: 'logspace', text: '`np.logspace(起点指数, 终点指数, 个数)` 生成 10 的幂次，是等比数列。' },
    { k: 'np.random', text: '`np.random` 生成随机数组：seed 固定种子，randint 随机整数，rand/randn 均匀/正态，normal/uniform/binomial/poisson 按分布生成。' },
    { k: 'size=', text: '`size=(行, 列)` 指定随机数组的形状；size=10 生成 10 个数，不写 size 只生成一个数。' },
    { k: '.reshape', text: '`.reshape(行, 列)` 改变数组形状但元素总数不变；`.reshape(-1)` 自动算长度并拉平。' },
    { k: '.T', text: '`.T` 是转置：行变列、列变行。' },
    { k: '@', text: '`@` 是矩阵乘法；左矩阵列数必须等于右矩阵行数。`*` 才是逐元素相乘。' },
    { k: 'np.dot', text: '`np.dot(A, B)` 或 `A @ B` 做矩阵乘法，和逐元素相乘 `A * B` 不同。' },
    { k: 'a[:,', text: '`a[:, 0]` 取所有行的第 0 列；冒号表示“这一维全要”，结果是一维数组。' },
    { k: 'a[[', text: '`a[[0, 2]]` 取出指定行；`a[[0, 2], [0, 2]]` 按位置配对取元素，不是子矩阵。' },
    { k: 'np.ix_', text: '`np.ix_([行列表], [列列表])` 生成行列索引，用来取指定行列的子矩阵。' },
    { k: 'np.sort', text: '`np.sort(数组, axis=)` 返回排好序的新数组；axis=0 每列排，axis=1 每行排。' },
    { k: 'argsort', text: '`np.argsort` 返回排序后的原下标；`arr[np.argsort(arr)]` 等价于排序。' },
    { k: 'np.unique', text: '`np.unique(数组)` 去重并返回唯一值；`return_counts=True` 同时返回每个值出现次数。' },
    { k: 'np.where', text: '`np.where(条件, 值1, 值2)` 条件为 True 取值1，否则取值2；只传条件时返回满足条件的下标。' },
    { k: 'isnan', text: '`np.isnan(数组)` 判断哪些位置是缺失值 NaN；不能用 `== np.nan`。' },
    { k: 'nansum', text: '`np.nansum(数组)` 忽略 NaN 求和；`np.nanmean` 忽略 NaN 求均值。' },
    { k: 'np.save', text: '`np.save(\'文件名\', 数组)` 保存成 .npy（自动加后缀）；`np.load(\'文件名.npy\')` 读回。' },
    { k: 'pd.Series', text: '`pd.Series(数据, index=索引, name=名字)` 创建带索引的一列数据。' },
    { k: 'pd.DataFrame', text: '`pd.DataFrame(字典或数组, index=行名, columns=列名)` 创建二维表格。' },
    { k: '.loc', text: '`.loc[行标签, 列标签]` 按标签取数据；切片包含结束标签，如 `df.loc[1:3]` 包含 3。' },
    { k: '.iloc', text: '`.iloc[行号, 列号]` 按位置取数据；切片不包含结束位置，如 `df.iloc[0:2]` 只取 0、1 行。' },
    { k: '.at[', text: '`.at[行标签, 列标签]` 取单个值；`.iat[行号, 列号]` 按位置取单个值。' },
    { k: '.query(', text: '`.query("条件")` 用接近自然语言的字符串筛选行，例如 `df.query("城市 == \'北京\'")`。' },
    { k: '.isin(', text: '`.isin([值1, 值2])` 判断是否在列表中；前面加 `~` 表示取反。' },
    { k: '.between(', text: '`.between(左, 右)` 判断是否在区间内，两端都包含。' },
    { k: '.rename(', text: '`.rename(columns={\'旧名\': \'新名\'})` 重命名列，默认返回新表。' },
    { k: '.drop(columns=', text: '`.drop(columns=[...])` 删除列；`.drop(index=[...])` 删除行，默认返回新表。' },
    { k: '.sort_values', text: '`.sort_values(\'列\', ascending=False)` 排序；多列用列表，ascending 传对应 True/False 列表。' },
    { k: '.reset_index', text: '`.reset_index(drop=True)` 把行索引重置为 0,1,2…，drop=True 不保留旧索引列。' },
    { k: '.drop_duplicates', text: '`.drop_duplicates(subset=[\'列\'])` 删除完全重复的行，subset 指定按哪些列判重。' },
    { k: 'groupby', text: '`groupby(\'列\')` 先按列分组，后面必须接 sum/mean/count 等聚合函数。' },
    { k: '.agg(', text: '`.agg(新列=(\'原列\', \'统计方法\'))` 命名聚合，一次计算多个指标。' },
    { k: 'pivot_table', text: '`pivot_table(index, columns, values, aggfunc)` 生成透视表：行、列、值三要素再聚合。' },
    { k: 'pd.merge', text: '`pd.merge(左表, 右表, on=\'公共列\', how=\'inner/left/right/outer\')` 按公共列横向合并两张表。' },
    { k: 'pd.concat', text: '`pd.concat([表1, 表2], axis=0/1)` 拼接表；axis=0 上下拼，axis=1 左右拼。' },
    { k: '.corr()', text: '`.corr()` 计算相关系数矩阵：接近 1 强正相关，接近 -1 强负相关，接近 0 线性无关。' },
    { k: 'value_counts', text: '`.value_counts()` 统计每个类别出现次数，默认按次数从多到少排列。' },
    { k: 'idxmax', text: '`.idxmax()` 返回最大值所在行的索引标签；配合 `.loc[标签, \'列\']` 取对应行信息。' },
    { k: 'to_csv', text: '`.to_csv(\'文件.csv\', index=False, encoding=\'utf-8-sig\')` 保存 CSV，index=False 不写行号。' },
    { k: 'to_numeric', text: '`pd.to_numeric(列, errors=\'coerce\')` 转数值，转不动的坏值变成 NaN。' },
    { k: '.str.', text: '`.str` 是文本列访问器：`.str.strip()` 去空格、`.str.replace()` 替换、`.str.contains()` 判断包含。' },
    { k: '.apply(', text: '`.apply(函数)` 对每个元素/每行应用函数；简单运算优先用整列向量化运算。' },
    { k: '.map(', text: '`.map(字典或函数)` 把每个值替换/映射成新值。' },
    { k: '.assign(', text: '`.assign(新列=计算)` 返回带新列的新表，不修改原表。' },
    { k: 'plt.figure', text: '`plt.figure(figsize=(宽, 高), dpi=100)` 新建一张画布；每次调用 figure 都是独立画布。' },
    { k: 'plt.plot', text: '`plt.plot(x, y, color=, linewidth=, marker=, label=)` 画折线图，label 配合 plt.legend() 显示图例。' },
    { k: 'plt.scatter', text: '`plt.scatter(x, y, s=, c=, alpha=, label=)` 画散点图；s 控制点大小，可传列表做气泡图。' },
    { k: 'plt.bar', text: '`plt.bar(x, height, width=, bottom=, label=)` 画柱状图；加 bottom 变成堆叠柱状图。' },
    { k: 'plt.barh', text: '`plt.barh(y标签, 宽度)` 画横向柱状图。' },
    { k: 'plt.pie', text: '`plt.pie(数据, labels=, autopct=\'%.1f%%\', explode=)` 画饼图，自动计算每块占比。' },
    { k: 'plt.hist', text: '`plt.hist(数据, bins=组数或区间列表)` 画直方图看分布。' },
    { k: 'plt.stackplot', text: '`plt.stackplot(x, y1, y2, ..., labels=)` 画堆积图，多组数据从下往上一层层叠起来。' },
    { k: 'plt.boxplot', text: '`plt.boxplot([组1, 组2], labels=)` 画箱线图，看中位数、四分位数和异常值。' },
    { k: 'plt.imshow', text: '`plt.imshow(二维矩阵, cmap=\'Blues\')` 画热力图，配合 plt.colorbar() 显示颜色条。' },
    { k: 'plt.subplots', text: '`fig, ax = plt.subplots(行, 列)` 一次创建多张子图，用 `ax[行][列]` 定位。' },
    { k: 'plt.subplot', text: '`plt.subplot(行, 列, 序号)` 或 `plt.subplot(221)` 切换到某个子图位置画图。' },
    { k: 'plt.legend', text: '`plt.legend()` 显示图例；需要先在 plot/bar/scatter 里写 label。' },
    { k: 'xticks', text: '`plt.xticks(刻度, 标签, rotation=45)` 设置横轴刻度与文字，rotation 旋转文字防重叠。' },
    { k: 'ylim', text: '`plt.ylim(下界, 上界)` 固定 y 轴显示范围。' },
    { k: 'savefig', text: '`plt.savefig(\'图片.png\', dpi=300)` 保存图片，必须在 plt.show() 之前调用。' },
    { k: 'rcParams', text: '`plt.rcParams[\'font.family\']=\'simhei\'` 设置中文字体；`axes.unicode_minus=False` 让负号正常显示。' },
    { k: 'load_wine', text: '`load_wine()` / `load_iris()` / `load_breast_cancer()` 加载 sklearn 示例数据集，返回 data、target、feature_names 等字段。' },
    { k: 'datasets', text: '`sklearn.datasets` 提供示例数据集；`return_X_y=True` 直接返回 (data, target) 两个数组。' },
    { k: 'PCA', text: '`PCA(n_components=k)` 无监督降维：先标准化，再 fit_transform(X)，结果有 k 列。' },
    { k: 'explained_variance_ratio_', text: '`explained_variance_ratio_` 每个主成分解释的方差比例，累加越接近 1 保留信息越多。' },
    { k: 'LDA', text: '`LDA(n_components=k)` 有监督降维，必须传 X 和 y；k 最大为 类别数-1。' },
    { k: 'get_dummies', text: '`pd.get_dummies(df[[\'列\']], prefix=\'前缀\', dtype=int)` 是 pandas 的独热编码快捷写法。' },
    { k: 'sparse_output', text: '`OneHotEncoder(sparse_output=False)` 让编码结果返回普通数组；旧版本 sklearn 写 `sparse=False`。' },
    { k: "drop='first'", text: '`OneHotEncoder(drop=\'first\')` 每个类别删掉第一列，避免哑变量陷阱。' },
    { k: 'Normalizer', text: '`Normalizer(norm=\'l2\')` 按行缩放，让每一行向量的长度为 1。' },
    { k: 'pyecharts', text: 'pyecharts 把 ECharts 封装成 Python 链式写法：`Bar().add_xaxis(...).add_yaxis(...).set_global_opts(...)`。' },
    { k: 'add_xaxis', text: '`add_xaxis(列表)` 设置横轴类目；数据必须是 Python 列表。' },
    { k: 'add_yaxis', text: '`add_yaxis(\'系列名\', 数据列表)` 添加一组柱子/折线数据。' },
    { k: 'set_global_opts', text: '`set_global_opts(title_opts=opts.TitleOpts(title=\'标题\'))` 设置标题、坐标轴、图例等全局配置。' },
    { k: 'opts.TitleOpts', text: '`opts.TitleOpts(title=\'标题\')` 是 pyecharts 的标题配置。' },
    { k: 'chart =', text: '本站约定：pyecharts 图表最后要赋给变量 `chart`，输出区才会渲染它。' },
    { k: 'option =', text: '`option = {...}` 是 ECharts 原生配置字典；`series` 里用 `type` 指定 bar/line/pie/scatter。' },
    { k: "'xAxis'", text: '`xAxis` 配置横轴：类目轴写 `{\'type\': \'category\', \'data\': [...]}`。' },
    { k: "'yAxis'", text: '`yAxis` 配置纵轴：数值轴写 `{\'type\': \'value\'}`；双 Y 轴时写列表。' },
    { k: 'yAxisIndex', text: '`yAxisIndex` 指定系列使用第几根 Y 轴：0 左轴，1 右轴。' },
    { k: 'seaborn', text: 'seaborn（`!import seaborn as sns`）是统计绘图库：`sns.barplot(data=df, x=, y=)`、`sns.scatterplot`、`sns.heatmap` 等一行出图。' },
    { k: 'sns.', text: '`sns.barplot` 会自动按 x 分组对 y 求均值；`sns.heatmap` 常用来画相关系数矩阵。' },
    { k: 'bokeh', text: 'bokeh 用画布对象：`p = figure(title=..., x_axis_label=...)`，再 `p.line(...)`、`p.vbar(...)`、`show(p)`。' },
    { k: 'figure(', text: '`figure(...)` 在 bokeh 里创建画布对象 p；在 Matplotlib 里是 `plt.figure(...)` 新建画布。' },
    { k: 'p.line', text: 'bokeh 画折线：`p.line(x, y, legend_label=\'名称\', color=\'blue\')`。' },
    { k: 'p.vbar', text: 'bokeh 画柱状图：`p.vbar(x=类目, top=高度, legend_label=\'名称\')`。' }
  ];

  function loadCourse() {
    if (DC.course) return Promise.resolve(DC.course);
    if (DC.loadingPromise) return DC.loadingPromise;
    DC.loadingPromise = fetch('data/lab/data_course.json', { cache: 'no-store' })
      .then(function(r) {
        if (!r.ok) throw new Error('无法加载课程文件');
        return r.json();
      })
      .then(function(data) {
        if (!data || !Array.isArray(data.lessons)) throw new Error('课程文件格式错误');
        DC.course = data;
        return data;
      })
      .catch(function(err) {
        DC.loadingPromise = null;
        throw err;
      });
    return DC.loadingPromise;
  }

  function lessonById(id) {
    if (!DC.course) return null;
    for (var i = 0; i < DC.course.lessons.length; i++) {
      if (DC.course.lessons[i].id === id) return DC.course.lessons[i];
    }
    return null;
  }

  function lessonIndex(id) {
    if (!DC.course) return -1;
    for (var i = 0; i < DC.course.lessons.length; i++) {
      if (DC.course.lessons[i].id === id) return i;
    }
    return -1;
  }

  function allSteps(lesson) {
    var arr = (lesson.steps || []).slice();
    (lesson.quizzes || []).forEach(function(q, qi) {
      arr.push({
        id: q.id || ('quiz' + (qi + 1)),
        type: 'codequiz',
        title: q.title || ('上机小测 ' + (qi + 1)),
        instruction: q.instruction || '',
        data: q.data || '',
        starter: q.starter,
        code: q.code || '',
        html: q.html || '',
        htmlDelta: q.htmlDelta || '',
        htmlStarter: q.htmlStarter,
        explain: q.explain || [],
        observe: q.observe || '',
        show: q.show,
        checks: q.checks || [],
        hints: q.hints || []
      });
    });
    if (lesson.quiz && lesson.quiz.options) {
      arr.push({
        id: 'quiz',
        type: 'quiz',
        title: '本课小测',
        instruction: '',
        quiz: lesson.quiz,
        checks: [],
        hints: []
      });
    }
    return arr;
  }

  function currentStep() {
    if (!DC.lesson) return null;
    var steps = allSteps(DC.lesson);
    return steps[DC.stepIdx] || null;
  }

  function deltaCode(step) {
    if (!step) return '';
    if (typeof step.code === 'string') return step.code;
    if (typeof step.append === 'string') return step.append;
    return '';
  }

  function stepType(step) {
    if (!step) return 'intro';
    if (step.type) return step.type;
    if (step.id === 'quiz' || step.quiz) return 'quiz';
    if (!deltaCode(step) && !(step.checks && step.checks.length)) return 'intro';
    return 'follow';
  }

  function typeLabel(t) {
    return { intro: '观察', follow: '跟着做', fix: '改错', practice: '练习', challenge: '挑战', quiz: '小测', codequiz: '上机小测' }[t] || '步骤';
  }

  function isCodingStep(step) {
    var t = stepType(step);
    return t === 'follow' || t === 'fix' || t === 'practice' || t === 'challenge' || t === 'codequiz';
  }

  function stepCode(lesson, idx) {
    var code = lesson.setup || '';
    var max = Math.min(idx, (lesson.steps || []).length - 1);
    for (var i = 0; i <= max; i++) {
      var st = lesson.steps[i];
      if (!st) continue;
      if (typeof st.code === 'string') code = st.code;
      else if (typeof st.append === 'string') code = code ? code + '\n' + st.append : st.append;
    }
    return code;
  }

  function skeletonFor(lesson, idx) {
    var steps = allSteps(lesson);
    var step = steps[idx];
    if (step && (step.type === 'fix' || step.type === 'challenge') && typeof step.starter === 'string') {
      return step.starter;
    }
    var prev = stepCode(lesson, idx - 1);
    var marker = '# 请按左侧提示输入本步代码';
    return prev ? prev + '\n' + marker : marker;
  }

  function initialCodeFor(lesson, idx) {
    var steps = allSteps(lesson);
    var step = steps[idx];
    if (!step) return stepCode(lesson, idx);
    if (stepType(step) === 'codequiz') {
      return typeof step.starter === 'string' ? step.starter : '';
    }
    if (isStepDone(lesson.id, step.id)) return stepCode(lesson, idx);
    if (isCodingStep(step)) return skeletonFor(lesson, idx);
    return stepCode(lesson, idx);
  }

  function stepIsHtml(step) {
    return !!(step && typeof step.html === 'string' && step.html.trim());
  }

  // HTML 步骤的初始 index.html：已完成显示本步答案；未完成沿用上一步的 index.html；小测从骨架开始
  function initialHtmlFor(lesson, idx) {
    var steps = allSteps(lesson);
    var step = steps[idx];
    if (!step || !stepIsHtml(step)) return '';
    if (stepType(step) === 'codequiz') {
      return (typeof step.htmlStarter === 'string' && step.htmlStarter.trim())
        ? step.htmlStarter
        : (window.dtHtmlSkeleton ? window.dtHtmlSkeleton() : '');
    }
    if (isStepDone(lesson.id, step.id)) return step.html;
    for (var i = idx - 1; i >= 0; i--) {
      if (stepIsHtml(steps[i])) return steps[i].html;
    }
    return window.dtHtmlSkeleton ? window.dtHtmlSkeleton() : '';
  }

  function isStepDone(lessonId, stepId) {
    return !!(CP() && CP().isStepDone(lessonId, stepId));
  }

  function doneCount(lesson) {
    var n = 0;
    allSteps(lesson).forEach(function(s) {
      if (isStepDone(lesson.id, s.id)) n++;
    });
    return n;
  }

  function isLessonCompleted(lesson) {
    var steps = allSteps(lesson);
    return steps.length > 0 && doneCount(lesson) >= steps.length;
  }

  function getPyChecks() {
    var step = currentStep();
    if (!step) return [];
    return (step.checks || []).filter(function(c) { return !!c.expr; }).map(function(c) {
      return { id: c.id, desc: c.desc || '', expr: c.expr };
    });
  }

  function chartsOf(payload) {
    if (!payload) return [];
    if (Array.isArray(payload.charts) && payload.charts.length) return payload.charts.slice();
    if (payload.chart) return [payload.chart];
    return [];
  }

  function seriesTypesOf(payload) {
    var out = [];
    chartsOf(payload).forEach(function(opt) {
      if (!opt || typeof opt !== 'object') return;
      var s = opt.series;
      if (Array.isArray(s)) {
        s.forEach(function(it) { if (it && it.type) out.push(String(it.type)); });
      } else if (s && s.type) {
        out.push(String(s.type));
      }
    });
    return out;
  }

  function payloadText(payload) {
    try {
      return JSON.stringify({
        stdout: payload && payload.stdout,
        display: payload && payload.display,
        preview: payload && payload.preview,
        tables: payload && payload.tables
      });
    } catch (e) { return ''; }
  }

  // 按点路径读取 ECharts option 里的值，如 series.0.smooth、yAxis.1.name
  function optionAt(obj, path) {
    var parts = String(path || '').split('.');
    var cur = obj;
    for (var i = 0; i < parts.length; i++) {
      if (cur == null) return undefined;
      var k = parts[i];
      if (Array.isArray(cur) && /^\d+$/.test(k)) cur = cur[Number(k)];
      else cur = cur[k];
    }
    return cur;
  }

  function evaluateChecks(payload) {
    var step = currentStep();
    if (!step) return { all: false, results: [] };
    var checks = step.checks || [];
    if (!checks.length) return { all: false, results: [] };
    var pyMap = {};
    ((payload && payload.checks) || []).forEach(function(c) { pyMap[c.id] = c; });
    var runError = payload && payload.error ? String(payload.error) : '';
    var results = [];
    var all = true;
    checks.forEach(function(c) {
      var passed = false;
      var detail = '';
      if (runError) {
        detail = '代码运行出错：' + runError.split('\n')[0];
      } else if (c.expr) {
        var r = pyMap[c.id];
        if (!r) detail = '未返回检查结果';
        else if (r.detail) detail = r.detail;
        else {
          passed = !!r.value;
          if (!passed) detail = '条件还不满足，检查一下代码再运行';
        }
      } else if (c.js === 'chartSeries') {
        var types = seriesTypesOf(payload);
        var expect = c.types || [];
        passed = expect.every(function(t) { return types.indexOf(t) >= 0; });
        if (!passed) detail = '当前图表系列：' + (types.join(', ') || '无') + '；需要包含：' + expect.join(', ');
      } else if (c.js === 'chartOpt') {
        var opts = chartsOf(payload);
        passed = opts.some(function(opt) {
          var v = optionAt(opt, c.path);
          if (c.equals !== undefined) {
            try { return JSON.stringify(v) === JSON.stringify(c.equals); } catch (e) { return false; }
          }
          if (c.minLen != null) return !!(v && v.length >= c.minLen);
          if (c.includes !== undefined) {
            if (Array.isArray(v)) return v.indexOf(c.includes) >= 0;
            if (typeof v === 'string') return v.indexOf(String(c.includes)) >= 0;
            return false;
          }
          return !!v;
        });
        if (!passed) detail = 'index.html 里的 option.' + (c.path || '') + ' 还不符合：' + (c.desc || '');
      } else if (c.js === 'chartCount') {
        var n = chartsOf(payload).length;
        passed = n >= (c.min == null ? 1 : c.min);
        if (!passed) detail = '当前图表数量为 ' + n + '，至少需要 ' + (c.min == null ? 1 : c.min) + ' 张';
      } else if (c.js === 'chartGrid') {
        var charts = chartsOf(payload);
        var layouts = [];
        charts.forEach(function(o) { if (o && o.__layout) layouts.push(o.__layout); });
        var matched = layouts.filter(function(l) {
          if (c.rows != null && Number(l.rows) !== c.rows) return false;
          if (c.cols != null && Number(l.cols) !== c.cols) return false;
          if (c.minRowspan != null && Number(l.rowspan || 1) < c.minRowspan) return false;
          if (c.minColspan != null && Number(l.colspan || 1) < c.minColspan) return false;
          return true;
        });
        passed = matched.length >= (c.min == null ? 1 : c.min);
        if (!passed) {
          detail = '匹配的子图布局有 ' + matched.length + ' 个，需要至少 ' + (c.min == null ? 1 : c.min) + ' 个；当前布局：' +
            (layouts.length ? layouts.map(function(l) {
              return (l.rows || '?') + '×' + (l.cols || '?') + '@(' + l.row + ',' + l.col + ')' +
                (Number(l.rowspan || 1) > 1 ? ' r' + l.rowspan : '') +
                (Number(l.colspan || 1) > 1 ? ' c' + l.colspan : '');
            }).join('、') : '无');
        }
      } else if (c.js === 'displayTotal') {
        var disp = payload && payload.display;
        var total = disp && typeof disp.total === 'number' ? disp.total : -1;
        passed = c.equals != null ? total === c.equals : total >= (c.min == null ? 1 : c.min);
        if (!passed) {
          detail = total < 0
            ? '输出区没有显示表格（检查最后一行是否输出了变量或表达式）'
            : '输出区显示 ' + total + ' 行，需要 ' + (c.equals != null ? c.equals + ' 行' : '至少 ' + (c.min == null ? 1 : c.min) + ' 行');
        }
      } else if (c.js === 'outputContains') {
        var text = payloadText(payload);
        passed = text.indexOf(String(c.value)) >= 0;
        if (!passed) detail = '输出中没有找到：' + c.value;
      }
      if (!passed) all = false;
      results.push({ id: c.id, desc: c.desc || '', passed: passed, detail: detail });
    });
    return { all: all, results: results };
  }

  function completeCurrentStep() {
    var lesson = DC.lesson;
    var step = currentStep();
    if (!lesson || !step) return;
    CP().markStepDone(lesson.id, step.id, true);
    var all = isLessonCompleted(lesson);
    CP().markStepDone(lesson.id, step.id, true, all);
  }

  // ---------------------------------------------------------------- 壳层与抽屉

  function setupShell() {
    if (DC._shellMoved) return;
    var main = document.querySelector('.dt-main');
    var cw = $('course-work');
    if (main && cw) cw.appendChild(main);
    var preview = $('dt-preview-panel');
    var vars = $('dt-vars-panel');
    var body = $('course-drawer-body');
    if (preview && body) { preview.classList.remove('hidden'); body.appendChild(preview); }
    if (vars && body) { vars.classList.remove('hidden'); body.appendChild(vars); }
    DC._shellMoved = true;
  }

  function restoreShell() {
    if (!DC._shellMoved) return;
    var work = document.querySelector('.dt-work');
    var main = document.querySelector('.dt-main');
    if (work && main) work.appendChild(main);
    var aside = document.querySelector('.dt-side');
    var preview = $('dt-preview-panel');
    var vars = $('dt-vars-panel');
    var sol = $('dt-sol-panel');
    if (aside) {
      if (preview) aside.insertBefore(preview, sol || null);
      if (vars) aside.insertBefore(vars, sol || null);
    }
    if (preview) preview.style.display = '';
    if (vars) vars.style.display = '';
    DC._shellMoved = false;
    DC.drawer = null;
    var d = $('course-drawer');
    if (d) d.classList.add('hidden');
  }

  function syncDrawer() {
    var d = $('course-drawer');
    var body = $('course-drawer-body');
    if (!d || !body) return;
    var which = DC.drawer;
    if (!which) {
      d.classList.add('hidden');
    } else {
      d.classList.remove('hidden');
      if ($('course-drawer-title')) $('course-drawer-title').textContent = which === 'preview' ? '数据预览' : '变量';
    }
    var preview = $('dt-preview-panel');
    var vars = $('dt-vars-panel');
    if (preview) preview.style.display = which === 'preview' ? '' : 'none';
    if (vars) vars.style.display = which === 'vars' ? '' : 'none';
    var bp = $('course-drawer-btn-preview');
    var bv = $('course-drawer-btn-vars');
    if (bp) bp.classList.toggle('active', which === 'preview');
    if (bv) bv.classList.toggle('active', which === 'vars');
  }

  DC.toggleDrawer = function(which) {
    if (!DC.active) return;
    DC.drawer = DC.drawer === which ? null : which;
    syncDrawer();
  };
  DC.openDrawer = function(which) {
    DC.drawer = which;
    syncDrawer();
  };
  DC.closeDrawer = function() {
    DC.drawer = null;
    syncDrawer();
  };

  // ---------------------------------------------------------------- 渲染

  function renderHeader() {
    var shell = $('dt-course-shell');
    if (shell) shell.classList.remove('hidden');
    var back = $('course-back-btn');
    if (back) back.textContent = DC.home ? '← 返回实验室' : '← 课程列表';
    var title = $('course-header-title');
    var sub = $('course-header-sub');
    var dots = $('course-progress-dots');
    var meta = $('course-header-progress');
    var totalLessons = (DC.course && DC.course.lessons.length) || 0;
    var doneLessons = 0;
    (DC.course.lessons || []).forEach(function(l) { if (isLessonCompleted(l)) doneLessons++; });
    if (DC.home) {
      if (title) title.textContent = DC.course ? DC.course.title : '数据分析交互教材';
      if (sub) sub.textContent = '从 NumPy 数组开始，一步步学会 Pandas、绘图、数据质量和预处理';
      if (dots) dots.innerHTML = '';
      if (meta) meta.textContent = '已完成 ' + doneLessons + ' / ' + totalLessons + ' 课';
    } else if (DC.lesson) {
      var steps = allSteps(DC.lesson);
      if (title) title.textContent = DC.lesson.id + ' · ' + DC.lesson.title;
      if (sub) sub.textContent = DC.lesson.chapter + ' · 第 ' + (DC.stepIdx + 1) + ' / ' + steps.length + ' 步';
      if (meta) meta.textContent = '已完成 ' + doneLessons + ' / ' + totalLessons + ' 课';
      if (dots) {
        var html = '';
        steps.forEach(function(s, i) {
          var cls = 'course-dot';
          if (isStepDone(DC.lesson.id, s.id)) cls += ' done';
          if (i === DC.stepIdx) cls += ' current';
          html += '<span class="' + cls + '"></span>';
        });
        dots.innerHTML = html;
      }
    }
  }

  function renderHome() {
    var home = $('course-home');
    var lv = $('course-lesson-view');
    if (home) home.classList.remove('hidden');
    if (lv) lv.classList.add('hidden');
    if (!home || !DC.course) return;
    var totalLessons = DC.course.lessons.length;
    var doneLessons = 0;
    DC.course.lessons.forEach(function(l) { if (isLessonCompleted(l)) doneLessons++; });
    var html =
      '<div class="course-home-card">' +
        '<div class="course-home-kicker">从 NumPy 开始 · 手把手带练</div>' +
        '<h2>数据分析交互教材</h2>' +
        '<p>不需要先学 Python 基础语法。从 NumPy 数组开始，按考试代码模版的顺序把 Pandas、可视化绘图（Matplotlib / pyecharts / ECharts / seaborn / bokeh）、数据质量和预处理串起来：每一课只看懂一小步、自己输入一行、运行看结果；每课末尾还有从 import 开始自己写的上机小测。</p>' +
        '<div class="course-home-progress">已完成 ' + doneLessons + ' / ' + totalLessons + ' 课 · 进度可导出为 JSON</div>' +
      '</div>';
    (DC.course.chapters || []).forEach(function(ch) {
      var toolHtml = ch.id === 'numpy'
        ? '<button class="course-tool-btn" onclick="DataCourse.openSliceExplorer()">切片探索</button>'
        : '';
      html += '<div class="course-chapter"><div class="course-chapter-head"><h3>' + esc(ch.title) + '</h3>' + toolHtml + '</div><div class="course-home-grid">';
      (ch.lessons || []).forEach(function(lid) {
        var l = lessonById(lid);
        if (!l) return;
        var steps = allSteps(l);
        var done = isLessonCompleted(l);
        var inProgress = doneCount(l) > 0 && !done;
        var status = done ? '已完成 ✓' : (inProgress ? '进行中' : '未开始');
        var btnText = done ? '复习' : (inProgress ? '继续' : '开始');
        html += '<button class="course-card' + (done ? ' done' : '') + (inProgress ? ' doing' : '') +
          '" onclick="DataCourse.selectLesson(\'' + l.id + '\')">' +
          '<div class="course-card-top"><span class="course-card-id">' + esc(l.id) + '</span><span class="course-card-status">' + status + '</span></div>' +
          '<h4>' + esc(l.title) + '</h4>' +
          '<p>' + esc(l.goal) + '</p>' +
          '<div class="course-card-meta"><span>' + doneCount(l) + ' / ' + steps.length + ' 步</span><span class="course-card-go">' + btnText + ' →</span></div>' +
          '</button>';
      });
      html += '</div></div>';
    });
    home.innerHTML = html;
  }

  function glossaryFor(code) {
    if (!code) return [];
    var out = [];
    var seen = {};
    for (var i = 0; i < CODE_GLOSSARY.length && out.length < 8; i++) {
      var item = CODE_GLOSSARY[i];
      if (seen[item.k]) continue;
      if (code.indexOf(item.k) >= 0) {
        seen[item.k] = 1;
        out.push(item);
      }
    }
    return out;
  }

  function renderChecks(step) {
    var checks = step.checks || [];
    if (!checks.length) return '<div class="course-check-empty">本步为观察练习，看完后点击按钮继续。</div>';
    var html = '';
    if (DC.checkResults) {
      DC.checkResults.forEach(function(r) {
        html += '<div class="course-check-item ' + (r.passed ? 'passed' : 'failed') + '">' +
          '<span class="course-check-icon">' + (r.passed ? '✓' : '✗') + '</span>' +
          '<span><b>' + esc(r.desc) + '</b>' + (r.detail ? '<em>' + esc(r.detail) + '</em>' : '') + '</span></div>';
      });
    } else {
      checks.forEach(function(c) {
        html += '<div class="course-check-item pending"><span class="course-check-icon">○</span><span>' + esc(c.desc || c.expr || c.js || '检查项') + '</span></div>';
      });
    }
    return html;
  }

  function renderQuiz(step) {
    var quiz = step.quiz || {};
    var q = quiz.question || '';
    var options = quiz.options || [];
    var picked = DC.quizPicked;
    var html =
      '<div class="coach-quiz-question">' + esc(q) + '</div>' +
      '<div class="coach-quiz-options">';
    options.forEach(function(opt, i) {
      var cls = '';
      if (picked) {
        if (opt.correct) cls = 'correct';
        if (picked.idx === i && !opt.correct) cls = 'wrong';
      }
      html += '<button class="coach-quiz-option ' + cls + '" onclick="DataCourse.selectQuizOption(' + i + ')">' +
        '<span class="coach-quiz-letter">' + String.fromCharCode(65 + i) + '</span>' +
        '<span>' + esc(opt.text) + '</span></button>';
    });
    html += '</div>';
    if (picked) {
      var opt = options[picked.idx];
      html += '<div class="coach-quiz-feedback ' + (picked.correct ? 'correct' : 'wrong') + '">' +
        (picked.correct ? '✓ 答对了！' : '✗ 再想想：') +
        (opt && opt.why ? '<span>' + esc(opt.why) + '</span>' : '') + '</div>';
      if (!picked.correct && quiz.explanation) {
        html += '<div class="coach-quiz-why">' + esc(quiz.explanation) + '</div>';
      }
    }
    return html;
  }

  function renderLesson() {
    if (!DC.lesson) return;
    var home = $('course-home');
    var lv = $('course-lesson-view');
    if (home) home.classList.add('hidden');
    if (lv) lv.classList.remove('hidden');
    var lesson = DC.lesson;
    var steps = allSteps(lesson);
    var step = steps[DC.stepIdx];
    if (!step) return;
    var coach = $('course-coach');
    if (!coach) return;
    var t = stepType(step);
    var isCodeQuiz = t === 'codequiz';
    var stepDone = isStepDone(lesson.id, step.id);
    var delta = (isCodingStep(step) && !isCodeQuiz) ? deltaCode(step) : '';
    var isHtmlStep = stepIsHtml(step);
    var deltaHtml = (isCodingStep(step) && !isCodeQuiz && isHtmlStep) ? (step.htmlDelta || step.html) : '';
    var fullCode = isCodeQuiz ? '' : stepCode(lesson, DC.stepIdx);
    var explain = (step.explain || []).filter(Boolean);
    var gloss = (isCodingStep(step) && !isCodeQuiz) ? glossaryFor(delta) : [];
    var hints = step.hints || [];
    var hintBtns = '';
    var hintLines = '';
    for (var h = 0; h < Math.min(3, hints.length); h++) {
      hintBtns += '<button class="dt-mini-btn' + (DC.hintLevel >= h + 1 ? ' active' : '') + '" onclick="DataCourse.showHint(' + (h + 1) + ')">提示 ' + (h + 1) + '</button>';
    }
    for (var hh = 0; hh < Math.min(DC.hintLevel, hints.length); hh++) {
      hintLines += '<div class="coach-hint-line"><b>提示 ' + (hh + 1) + '：</b>' + esc(hints[hh]) + '</div>';
    }

    var termsHtml = '';
    if (lesson.terms && lesson.terms.length) {
      termsHtml = '<div class="coach-terms"><div class="coach-terms-title">先懂这几个词</div>' +
        lesson.terms.map(function(tm) { return '<div class="coach-term"><b>' + esc(tm.name) + '</b><span>' + esc(tm.plain) + '</span></div>'; }).join('') +
        '</div>';
    }

    var html =
      '<div class="coach-lesson-tag">' + esc(lesson.id) + ' · ' + esc(lesson.chapter) + ' · ' + esc(lesson.title) + '</div>' +
      '<div class="coach-goal"><b>这一课学完你会</b><p>' + esc(lesson.goal) + '</p></div>' +
      termsHtml +
      '<div class="coach-step-card">' +
        '<div class="coach-step-top">' +
          '<span class="coach-type-badge type-' + t + '">' + typeLabel(t) + '</span>' +
          '<span class="coach-step-count">第 ' + (DC.stepIdx + 1) + ' / ' + steps.length + ' 步</span>' +
          (stepDone ? '<span class="coach-done-tag">已完成</span>' : '') +
        '</div>' +
        (step.title ? '<h3 class="coach-step-title">' + esc(step.title) + '</h3>' : '') +
        (t === 'quiz' ? renderQuiz(step) :
          '<div class="coach-instruction">' + esc(step.instruction || '') + '</div>' +
          (isCodeQuiz ? '<div class="coach-quiz-hint">' + (isHtmlStep
            ? '上机小测：solution.py 从 import 开始自己写（算出 result）；index.html 已给出骨架和取数助手 col()，把 option 填好并保留 chart.setOption(option)，写完点「运行并检查」。'
            : '上机小测：从 import 开始自己写完整代码；编辑器已清空，写完后点「运行并检查」。') + '</div>' : '') +
          (isCodeQuiz && step.data ? '<div class="coach-code-block coach-quiz-data"><div class="coach-code-label">题目数据</div><pre class="coach-code-pre">' + esc(step.data) + '</pre></div>' : '') +
          (explain.length ? '<div class="coach-explain">' + explain.map(function(e) { return '<div class="coach-explain-line">' + inlineFmt(e) + '</div>'; }).join('') + '</div>' : '') +
          (gloss.length ? '<div class="coach-keypoints"><div class="coach-keypoints-title">这一行在做什么</div>' +
            gloss.map(function(g) { return '<div class="coach-keypoint">' + inlineFmt(g.text) + '</div>'; }).join('') + '</div>' : '') +
          (delta ? '<div class="coach-code-block">' +
            '<div class="coach-code-label">本步要写的代码</div>' +
            '<pre class="coach-code-pre">' + esc(delta) + '</pre>' +
            '<div class="coach-code-actions">' +
              '<button class="dt-mini-btn" onclick="DataCourse.fillCode()">不会输入？填入本步代码</button>' +
              (fullCode && fullCode !== delta ? '<details class="coach-full-code"><summary>查看完整代码</summary><pre>' + esc(fullCode) + '</pre></details>' : '') +
            '</div>' +
          '</div>' : '') +
          (deltaHtml ? '<div class="coach-code-block">' +
            '<div class="coach-code-label">本步要写的 index.html（切到编辑器 index.html 标签）</div>' +
            '<pre class="coach-code-pre">' + esc(deltaHtml) + '</pre>' +
            (delta ? '' : '<div class="coach-code-actions">' +
              '<button class="dt-mini-btn" onclick="DataCourse.fillCode()">不会输入？填入本步代码</button>' +
            '</div>') +
          '</div>' : '') +
          (step.observe ? '<div class="coach-observe"><b>' + (isCodeQuiz ? '验收标准' : '运行后，你应该看到') + '</b><p>' + esc(step.observe) + '</p></div>' : '') +
          '<div class="coach-checks">' + renderChecks(step) + '</div>' +
          (DC.lastError ? '<div class="coach-error">' + esc(DC.lastError) + '</div>' : '') +
          (hints.length ? '<div class="coach-hints"><div class="coach-hints-btns">' + hintBtns + '</div>' + hintLines + '</div>' : '') +
          '<div class="coach-actions">' +
            (t !== 'quiz' ? ((step.checks && step.checks.length)
              ? '<button class="coach-primary-btn" onclick="DataCourse.runStep()">运行并检查</button>'
              : '<button class="coach-primary-btn" onclick="DataCourse.markManualDone()">' + (stepDone ? '已完成 ✓' : '我看到了，继续') + '</button>') : '') +
            (isCodeQuiz ? '<button class="dt-mini-btn" onclick="DataCourse.clearQuizCode()">清空编辑器</button>' : '') +
          '</div>'
        ) +
        '<div class="coach-nav">' +
          '<button class="dt-mini-btn" ' + (DC.stepIdx <= 0 ? 'disabled' : '') + ' onclick="DataCourse.goStep(-1)">← 上一步</button>' +
          '<button class="dt-mini-btn coach-next-btn" ' + (!stepDone ? 'disabled' : '') + ' onclick="DataCourse.goStep(1)">下一步 →</button>' +
        '</div>' +
        (stepDone && (t === 'quiz' || DC.stepIdx >= steps.length - 1) && isLessonCompleted(lesson)
          ? (function() {
              var next = DC.course.lessons[DC.lessonIdx + 1];
              return '<div class="coach-lesson-done">本课完成 ✓' +
                (next ? ' <button class="dt-mini-btn" onclick="DataCourse.selectLesson(\'' + next.id + '\')">下一课：' + esc(next.title) + ' →</button>' : '') +
                '</div>';
            })()
          : '') +
      '</div>' +
      '<details class="coach-extra"><summary>常见错误 / 课堂练习 / 过关条件</summary>' +
        (lesson.mistakes && lesson.mistakes.length ? '<div class="coach-extra-block"><b>常见错误</b><ul>' +
          lesson.mistakes.map(function(m) { return '<li>' + esc(m) + '</li>'; }).join('') + '</ul></div>' : '') +
        (lesson.practice ? '<div class="coach-extra-block"><b>课堂练习</b><p>' + esc(lesson.practice) + '</p></div>' : '') +
        (lesson.passText ? '<div class="coach-extra-block"><b>过关条件</b><p>' + esc(lesson.passText) + '</p></div>' : '') +
      '</details>';

    coach.innerHTML = html;
    // 数据预览按需加载数据，但是否自动展开抽屉由进入步骤时决定，避免每次 render 都强行打开
    if (step.show === 'preview' && lesson.dataset && window.dtPreviewFile) {
      window.dtPreviewFile(lesson.dataset);
    }
    syncDrawer();
  }

  function render() {
    if (!DC.active) return;
    renderHeader();
    if (DC.home) {
      DC.drawer = null;
      syncDrawer();
      renderHome();
    } else {
      renderLesson();
    }
  }

  // ---------------------------------------------------------------- 课程导航和步骤

  function openLesson(id, stepId) {
    var lesson = lessonById(id);
    if (!lesson) lesson = DC.course.lessons[0];
    DC.home = false;
    DC.lesson = lesson;
    DC.lessonIdx = lessonIndex(lesson.id);
    var steps = allSteps(lesson);
    var idx = -1;
    if (stepId) {
      for (var i = 0; i < steps.length; i++) {
        if (steps[i].id === stepId) { idx = i; break; }
      }
    }
    if (idx < 0) {
      for (var j = 0; j < steps.length; j++) {
        if (!isStepDone(lesson.id, steps[j].id)) { idx = j; break; }
      }
    }
    if (idx < 0) idx = 0;
    DC.stepIdx = idx;
    DC.hintLevel = 0;
    DC.checkResults = null;
    DC.lastError = '';
    DC.quizPicked = null;
    var step = steps[idx];
    DC.drawer = autoDrawerFor(step);
    var code = initialCodeFor(lesson, idx);
    var html = initialHtmlFor(lesson, idx);
    if (window.dtLoadCourseCode) window.dtLoadCourseCode(code, html, stepIsHtml(step));
    if (CP()) CP().setCurrent(lesson.id, step ? step.id : null);
    render();
  }

  function loadStepWorkspace() {
    if (!DC.lesson) return;
    var steps = allSteps(DC.lesson);
    var step = steps[DC.stepIdx];
    var code = initialCodeFor(DC.lesson, DC.stepIdx);
    var html = initialHtmlFor(DC.lesson, DC.stepIdx);
    if (window.dtLoadCourseCode) window.dtLoadCourseCode(code, html, stepIsHtml(step));
    if (CP()) CP().setCurrent(DC.lesson.id, step ? step.id : null);
  }

  function goStep(delta) {
    if (!DC.active || !DC.lesson) return;
    var steps = allSteps(DC.lesson);
    var idx = DC.stepIdx + delta;
    if (idx < 0 || idx >= steps.length) return;
    DC.stepIdx = idx;
    DC.hintLevel = 0;
    DC.checkResults = null;
    DC.lastError = '';
    DC.quizPicked = null;
    var step = steps[idx];
    DC.drawer = autoDrawerFor(step);
    loadStepWorkspace();
    render();
  }

  function bindEditorDraft() {
    var ta = $('dt-code');
    if (!ta || ta._courseDraftBound) return;
    ta._courseDraftBound = true;
    ta.addEventListener('input', function() {
      if (DC.active && !DC.home && DC.lesson && CP()) {
        // index.html 标签的草稿单独存，避免覆盖 solution.py 的草稿
        if (window.DT && window.DT.fileTab === 'html') CP().setDraft(DC.lesson.id + '::html', ta.value);
        else CP().setDraft(DC.lesson.id, ta.value);
      }
    });
  }

  // ---------------------------------------------------------------- 对外 API

  DC.open = function() {
    document.body.classList.add('dt-open');
    if (typeof window.show === 'function') window.show('page-datatask');
    if (!window.DT || window.DT.mode !== 'lab') {
      if (window.openDataTaskLab) window.openDataTaskLab();
    }
    bindEditorDraft();
    loadCourse().then(function() {
      DC.active = true;
      DC.home = true;
      DC.lesson = null;
      setupShell();
      var page = $('page-datatask');
      if (page) page.classList.add('dt-course-active');
      var info = $('dt-info-panel');
      if (info) info.classList.add('hidden');
      var oldPanel = $('dt-course-panel');
      if (oldPanel) oldPanel.classList.add('hidden');
      var shell = $('dt-course-shell');
      if (shell) shell.classList.remove('hidden');
      render();
    }).catch(function(err) {
      var shell = $('dt-course-shell');
      if (shell) shell.classList.remove('hidden');
      var home = $('course-home');
      if (home) home.innerHTML = '<div class="dt-empty">课程加载失败：' + esc(err.message || err) + '</div>';
    });
  };

  DC.exit = function() {
    DC.active = false;
    DC.home = true;
    DC.lesson = null;
    if (DC.closeSliceExplorer) DC.closeSliceExplorer();
    restoreShell();
    var shell = $('dt-course-shell');
    if (shell) shell.classList.add('hidden');
    var page = $('page-datatask');
    if (page) page.classList.remove('dt-course-active');
    var info = $('dt-info-panel');
    if (info) info.classList.remove('hidden');
    if (window.openDataTaskLab) window.openDataTaskLab();
  };

  DC.toggle = function() {
    if (DC.active) DC.exit();
    else DC.open();
  };

  DC.back = function() {
    if (!DC.active) return;
    if (DC.home) {
      DC.exit();
    } else {
      DC.home = true;
      DC.lesson = null;
      DC.drawer = null;
      if (DC.closeSliceExplorer) DC.closeSliceExplorer();
      render();
    }
  };

  DC.onLabHome = function() {
    DC.active = false;
    DC.home = true;
    DC.lesson = null;
    if (DC.closeSliceExplorer) DC.closeSliceExplorer();
    restoreShell();
    var shell = $('dt-course-shell');
    if (shell) shell.classList.add('hidden');
    var page = $('page-datatask');
    if (page) page.classList.remove('dt-course-active');
    var info = $('dt-info-panel');
    if (info) info.classList.remove('hidden');
    var cp = $('dt-course-panel');
    if (cp) cp.classList.add('hidden');
    var toggle = $('dt-course-toggle');
    if (toggle) {
      toggle.classList.remove('hidden');
      toggle.textContent = '系统教材';
    }
  };

  DC.onLeaveLab = function() {
    DC.active = false;
    DC.home = true;
    DC.lesson = null;
    if (DC.closeSliceExplorer) DC.closeSliceExplorer();
    restoreShell();
    var shell = $('dt-course-shell');
    if (shell) shell.classList.add('hidden');
    var page = $('page-datatask');
    if (page) page.classList.remove('dt-course-active');
    var cp = $('dt-course-panel');
    if (cp) cp.classList.add('hidden');
    var info = $('dt-info-panel');
    if (info) info.classList.remove('hidden');
    var toggle = $('dt-course-toggle');
    if (toggle) toggle.classList.add('hidden');
  };

  DC.getPyChecks = getPyChecks;

  DC.onResult = function(payload) {
    if (!DC.active || DC.home || !DC.lesson) return;
    var step = currentStep();
    if (!step) return;
    DC.lastError = '';
    if (payload && payload.error) {
      DC.lastError = String(payload.error);
    } else if (payload && payload.ok === false) {
      DC.lastError = '运行失败';
    } else if (window.DT && window.DT.htmlWarn) {
      DC.lastError = String(window.DT.htmlWarn);
    }
    var res = evaluateChecks(payload);
    DC.checkResults = res.results;
    if (res.all && res.results.length) {
      completeCurrentStep();
    }
    // 自动切换最相关的输出视图与抽屉
    var charts = chartsOf(payload);
    var expectsChart = (step.checks || []).some(function(c) {
      return c.js === 'chartSeries' || c.js === 'chartCount' || c.js === 'chartGrid' || c.js === 'chartOpt';
    });
    if (charts.length && expectsChart) {
      if (window.dtSwitchOut) window.dtSwitchOut('chart');
    } else if (window.dtSwitchOut) {
      window.dtSwitchOut('table');
    }
    var obs = step.observe || '';
    if (!isMobileView()) {
      if (res.all && /变量面板/.test(obs)) {
        DC.drawer = 'vars';
      } else if (res.all && /数据预览/.test(obs)) {
        DC.drawer = 'preview';
      }
    }
    render();
  };

  DC.fillCode = function() {
    if (!DC.active || DC.home || !DC.lesson) return;
    var step = currentStep();
    if (!step || stepType(step) === 'codequiz') return;
    var code = stepCode(DC.lesson, DC.stepIdx);
    var isHtml = stepIsHtml(step);
    if (window.dtLoadCourseCode) window.dtLoadCourseCode(code, isHtml ? step.html : '', isHtml);
    if (CP()) CP().setDraft(DC.lesson.id, code);
    DC.checkResults = null;
    DC.lastError = '';
    render();
  };

  DC.clearQuizCode = function() {
    if (!DC.active || DC.home || !DC.lesson) return;
    var step = currentStep();
    if (!step || stepType(step) !== 'codequiz') return;
    var starter = typeof step.starter === 'string' ? step.starter : '';
    var isHtml = stepIsHtml(step);
    var htmlStarter = '';
    if (isHtml) {
      htmlStarter = (typeof step.htmlStarter === 'string' && step.htmlStarter.trim())
        ? step.htmlStarter
        : (window.dtHtmlSkeleton ? window.dtHtmlSkeleton() : '');
    }
    if (window.dtLoadCourseCode) window.dtLoadCourseCode(starter, htmlStarter, isHtml);
    if (CP()) CP().setDraft(DC.lesson.id, starter);
    DC.checkResults = null;
    DC.lastError = '';
    render();
  };

  DC.runStep = function() {
    if (!DC.active || DC.home) return;
    if (window.dtRun) window.dtRun();
  };

  DC.markManualDone = function() {
    if (!DC.active || DC.home || !DC.lesson) return;
    var step = currentStep();
    if (!step) return;
    if ((step.checks || []).length) return;
    completeCurrentStep();
    render();
  };

  DC.showHint = function(n) {
    DC.hintLevel = Math.max(DC.hintLevel, n);
    render();
  };

  DC.isCodeQuizStep = function() {
    if (!DC.active || DC.home || !DC.lesson) return false;
    var s = currentStep();
    return !!s && stepType(s) === 'codequiz';
  };

  DC.goStep = goStep;

  DC.selectLesson = function(id) {
    if (!DC.course || !DC.active) return;
    if (!lessonById(id)) return;
    openLesson(id, null);
  };

  DC.selectQuizOption = function(idx) {
    if (!DC.active || DC.home || !DC.lesson) return;
    var step = currentStep();
    if (!step || stepType(step) !== 'quiz') return;
    var opts = (step.quiz && step.quiz.options) || [];
    if (idx < 0 || idx >= opts.length) return;
    var correct = !!opts[idx].correct;
    DC.quizPicked = { idx: idx, correct: correct };
    if (correct) completeCurrentStep();
    render();
  };

  // ---------------------------------------------------------------- 切片探索
  function sliceKey(r, c) { return r + ',' + c; }

  function sliceGenMatrix() {
    var m = [];
    for (var r = 0; r < 10; r++) {
      var row = [];
      for (var c = 0; c < 10; c++) row.push(Math.floor(Math.random() * 100));
      m.push(row);
    }
    DC.sliceMatrix = m;
    DC.sliceSel = {};
    DC.sliceAnchor = null;
  }

  function sliceSelectedCoords() {
    var out = [];
    Object.keys(DC.sliceSel || {}).forEach(function(k) {
      var p = k.split(',');
      out.push([parseInt(p[0], 10), parseInt(p[1], 10)]);
    });
    out.sort(function(a, b) { return a[0] - b[0] || a[1] - b[1]; });
    return out;
  }

  // 把任意选区拆成尽可能大的连续矩形，保证 Ctrl 零散 + Shift 连续混合也能准确表达
  function sliceRectangles() {
    var remaining = {};
    Object.keys(DC.sliceSel || {}).forEach(function(k) { remaining[k] = true; });
    var rects = [];
    while (Object.keys(remaining).length) {
      var coords = Object.keys(remaining).map(function(k) {
        var p = k.split(',');
        return [parseInt(p[0], 10), parseInt(p[1], 10)];
      });
      coords.sort(function(a, b) { return a[0] - b[0] || a[1] - b[1]; });
      var r0 = coords[0][0], c0 = coords[0][1];
      var w = 0;
      while (remaining[sliceKey(r0, c0 + w)]) w++;
      var h = 0;
      while (true) {
        var ok = true;
        for (var j = 0; j < w; j++) {
          if (!remaining[sliceKey(r0 + h, c0 + j)]) { ok = false; break; }
        }
        if (!ok) break;
        h++;
      }
      for (var i = 0; i < h; i++) {
        for (var k = 0; k < w; k++) delete remaining[sliceKey(r0 + i, c0 + k)];
      }
      rects.push({ r1: r0, r2: r0 + h - 1, c1: c0, c2: c0 + w - 1, size: h * w });
    }
    return rects;
  }

  function sliceExpr(rect) {
    var rs, cs;
    if (rect.r1 === 0 && rect.r2 === 9) rs = ':';
    else if (rect.r1 === rect.r2) rs = String(rect.r1);
    else rs = rect.r1 + ':' + (rect.r2 + 1);
    if (rect.c1 === 0 && rect.c2 === 9) cs = ':';
    else if (rect.c1 === rect.c2) cs = String(rect.c1);
    else cs = rect.c1 + ':' + (rect.c2 + 1);
    return 'a[' + rs + ', ' + cs + ']';
  }

  function renderSliceExplorer() {
    var grid = $('slice-explore-grid');
    var result = $('slice-explore-result');
    if (!grid || !DC.sliceMatrix) return;
    var html = '';
    for (var r = 0; r < 10; r++) {
      for (var c = 0; c < 10; c++) {
        var sel = !!DC.sliceSel[sliceKey(r, c)];
        html += '<button class="slice-cell' + (sel ? ' selected' : '') + '" data-r="' + r + '" data-c="' + c +
          '" onclick="DataCourse.sliceClick(event, ' + r + ', ' + c + ')">' + DC.sliceMatrix[r][c] + '</button>';
      }
    }
    grid.innerHTML = html;
    if (!result) return;
    var coords = sliceSelectedCoords();
    if (!coords.length) {
      result.innerHTML = '<div class="slice-empty">还没有选中格子：<b>Ctrl + 点击</b> 零散单选，<b>Shift + 点击</b> 连续连选；两种选择可以叠加。</div>';
      return;
    }
    var rects = sliceRectangles();
    var isSingle = rects.length === 1 && rects[0].size === coords.length;
    var coordText = coords.slice(0, 24).map(function(p) { return '(' + p[0] + ',' + p[1] + ')'; }).join('、');
    if (coords.length > 24) coordText += ' …';
    var exprHtml = '';
    if (isSingle) {
      exprHtml = '<div class="slice-expr-main">' + esc(sliceExpr(rects[0])) + '</div>' +
        '<div class="slice-expr-note">选区是一个完整矩形，一个切片就能取出来。</div>';
    } else {
      exprHtml = '<div class="slice-expr-note">选区不是单个矩形（连续块 + 零散点混合），NumPy 单个切片无法直接表示，可拆成下面几段分别取：</div>' +
        '<div class="slice-expr-list">' +
        rects.map(function(rect, i) {
          var tag = rect.size === 1 ? '零散点' : ('连续块 ' + (rect.r2 - rect.r1 + 1) + '×' + (rect.c2 - rect.c1 + 1));
          return '<div class="slice-expr-item"><code>' + esc(sliceExpr(rect)) + '</code><span>' + tag + '</span></div>';
        }).join('') +
        '</div>' +
        '<div class="slice-expr-note">分别取出后可用 <code>np.concatenate</code> / <code>np.vstack</code> 合并；如果只是个别的零散点，也可以直接写 <code>a[[行1, 行2], [列1, 列2]]</code>。</div>';
    }
    result.innerHTML =
      '<div class="slice-result-head"><b>已选 ' + coords.length + ' 个格子</b><span>坐标：' + esc(coordText) + '</span></div>' +
      exprHtml;
  }

  DC.openSliceExplorer = function() {
    if (!DC.active) return;
    DC.sliceOpen = true;
    sliceGenMatrix();
    var modal = $('slice-explorer');
    if (modal) modal.classList.remove('hidden');
    renderSliceExplorer();
  };

  DC.closeSliceExplorer = function() {
    DC.sliceOpen = false;
    var modal = $('slice-explorer');
    if (modal) modal.classList.add('hidden');
  };

  DC.sliceExploreReset = function() {
    sliceGenMatrix();
    renderSliceExplorer();
  };

  DC.sliceExploreClear = function() {
    DC.sliceSel = {};
    DC.sliceAnchor = null;
    renderSliceExplorer();
  };

  DC.sliceClick = function(ev, r, c) {
    if (!DC.sliceMatrix) return;
    ev = ev || window.event;
    var ctrl = !!(ev && (ev.ctrlKey || ev.metaKey));
    var shift = !!(ev && ev.shiftKey);
    var k = sliceKey(r, c);
    if (shift) {
      var a = DC.sliceAnchor || { r: r, c: c };
      var r1 = Math.min(a.r, r), r2 = Math.max(a.r, r);
      var c1 = Math.min(a.c, c), c2 = Math.max(a.c, c);
      for (var i = r1; i <= r2; i++) {
        for (var j = c1; j <= c2; j++) DC.sliceSel[sliceKey(i, j)] = true;
      }
      if (!DC.sliceAnchor) DC.sliceAnchor = { r: r, c: c };
    } else if (ctrl) {
      if (DC.sliceSel[k]) delete DC.sliceSel[k];
      else DC.sliceSel[k] = true;
      DC.sliceAnchor = { r: r, c: c };
    } else {
      DC.sliceSel = {};
      DC.sliceSel[k] = true;
      DC.sliceAnchor = { r: r, c: c };
    }
    if (ev && ev.preventDefault) ev.preventDefault();
    renderSliceExplorer();
  };

  DC.exportProgressJson = function() {
    if (CP()) CP().downloadProgress('data_course_progress.json');
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindEditorDraft);
  } else {
    bindEditorDraft();
  }
})();
