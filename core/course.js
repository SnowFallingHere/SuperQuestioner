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
    { k: 'pyecharts', text: 'pyecharts 用链式方法画图：`Bar().add_xaxis(...).add_yaxis(...)`。' }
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
    if (lesson.quiz) {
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
    return { intro: '观察', follow: '跟着做', fix: '改错', practice: '练习', challenge: '挑战', quiz: '小测' }[t] || '步骤';
  }

  function isCodingStep(step) {
    var t = stepType(step);
    return t === 'follow' || t === 'fix' || t === 'practice' || t === 'challenge';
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
    if (isStepDone(lesson.id, step.id)) return stepCode(lesson, idx);
    if (isCodingStep(step)) return skeletonFor(lesson, idx);
    return stepCode(lesson, idx);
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
      } else if (c.js === 'chartCount') {
        var n = chartsOf(payload).length;
        passed = n >= (c.min == null ? 1 : c.min);
        if (!passed) detail = '当前图表数量为 ' + n + '，至少需要 ' + (c.min == null ? 1 : c.min) + ' 张';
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
      if (title) title.textContent = DC.course ? DC.course.title : '数据清洗交互教材';
      if (sub) sub.textContent = '从导入数据开始，一步步学会清洗、预处理和可视化';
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
        '<div class="course-home-kicker">从 0 开始 · 手把手带练</div>' +
        '<h2>数据清洗交互教材</h2>' +
        '<p>不用先学完 pandas。每一课只做一小步：先看解释，再自己输入一行，运行后看结果；卡住了有提示，做完有小测。</p>' +
        '<div class="course-home-progress">已完成 ' + doneLessons + ' / ' + totalLessons + ' 课 · 进度可导出为 JSON</div>' +
      '</div>';
    (DC.course.chapters || []).forEach(function(ch) {
      html += '<div class="course-chapter"><h3>' + esc(ch.title) + '</h3><div class="course-home-grid">';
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
    CODE_GLOSSARY.forEach(function(item) {
      if (seen[item.k]) return;
      if (code.indexOf(item.k) >= 0) {
        seen[item.k] = 1;
        out.push(item);
      }
    });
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
    var stepDone = isStepDone(lesson.id, step.id);
    var delta = isCodingStep(step) ? deltaCode(step) : '';
    var fullCode = stepCode(lesson, DC.stepIdx);
    var explain = (step.explain || []).filter(Boolean);
    var gloss = isCodingStep(step) ? glossaryFor(delta) : [];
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
          (step.observe ? '<div class="coach-observe"><b>运行后，你应该看到</b><p>' + esc(step.observe) + '</p></div>' : '') +
          '<div class="coach-checks">' + renderChecks(step) + '</div>' +
          (DC.lastError ? '<div class="coach-error">' + esc(DC.lastError) + '</div>' : '') +
          (hints.length ? '<div class="coach-hints"><div class="coach-hints-btns">' + hintBtns + '</div>' + hintLines + '</div>' : '') +
          '<div class="coach-actions">' +
            (t !== 'quiz' ? ((step.checks && step.checks.length)
              ? '<button class="coach-primary-btn" onclick="DataCourse.runStep()">运行并检查</button>'
              : '<button class="coach-primary-btn" onclick="DataCourse.markManualDone()">' + (stepDone ? '已完成 ✓' : '我看到了，继续') + '</button>') : '') +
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
    // 步骤自带面板提示时自动展开
    if (step.show === 'vars' || step.show === 'preview') {
      DC.drawer = step.show;
      if (step.show === 'preview' && lesson.dataset && window.dtPreviewFile) {
        window.dtPreviewFile(lesson.dataset);
      }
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
    DC.drawer = (step && (step.show === 'vars' || step.show === 'preview')) ? step.show : null;
    var code = initialCodeFor(lesson, idx);
    if (window.dtLoadCourseCode) window.dtLoadCourseCode(code);
    if (CP()) CP().setCurrent(lesson.id, step ? step.id : null);
    render();
  }

  function loadStepWorkspace() {
    if (!DC.lesson) return;
    var steps = allSteps(DC.lesson);
    var step = steps[DC.stepIdx];
    var code = initialCodeFor(DC.lesson, DC.stepIdx);
    if (window.dtLoadCourseCode) window.dtLoadCourseCode(code);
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
    DC.drawer = (step && (step.show === 'vars' || step.show === 'preview')) ? step.show : null;
    loadStepWorkspace();
    render();
  }

  function bindEditorDraft() {
    var ta = $('dt-code');
    if (!ta || ta._courseDraftBound) return;
    ta._courseDraftBound = true;
    ta.addEventListener('input', function() {
      if (DC.active && !DC.home && DC.lesson && CP()) {
        CP().setDraft(DC.lesson.id, ta.value);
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
      render();
    }
  };

  DC.onLabHome = function() {
    DC.active = false;
    DC.home = true;
    DC.lesson = null;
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
    }
    var res = evaluateChecks(payload);
    DC.checkResults = res.results;
    if (res.all && res.results.length) {
      completeCurrentStep();
    }
    // 自动切换最相关的输出视图与抽屉
    var charts = chartsOf(payload);
    var expectsChart = (step.checks || []).some(function(c) { return c.js === 'chartSeries' || c.js === 'chartCount'; });
    if (charts.length && expectsChart) {
      if (window.dtSwitchOut) window.dtSwitchOut('chart');
    } else if (window.dtSwitchOut) {
      window.dtSwitchOut('table');
    }
    var obs = step.observe || '';
    if (res.all && /变量面板/.test(obs)) {
      DC.drawer = 'vars';
    } else if (res.all && /数据预览/.test(obs)) {
      DC.drawer = 'preview';
    }
    render();
  };

  DC.fillCode = function() {
    if (!DC.active || DC.home || !DC.lesson) return;
    var code = stepCode(DC.lesson, DC.stepIdx);
    if (window.dtLoadCourseCode) window.dtLoadCourseCode(code);
    if (CP()) CP().setDraft(DC.lesson.id, code);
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

  DC.exportProgressJson = function() {
    if (CP()) CP().downloadProgress('data_course_progress.json');
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindEditorDraft);
  } else {
    bindEditorDraft();
  }
})();
