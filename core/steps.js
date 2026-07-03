// core/steps.js — 步骤题关键符号识别 + 评分
// 核心算法：提取 LaTeX/纯文本中的关键 token，对比标准答案计算匹配度
(function(){
  'use strict';

  // 单字符数学符号
  var MATH_SYMBOLS = {
    '+': '+', '-': '-', '*': '×', '/': '÷', '=': '=', '≠': '≠',
    '<': '<', '>': '>', '≤': '≤', '≥': '≥', '±': '±', '∓': '∓',
    '×': '×', '÷': '÷', '·': '·', '⋅': '·',
    '(': '(', ')': ')', '[': '[', ']': ']', '{': '{', '}': '}',
    ',': ',', '.': '.', ';': ';', ':': ':',
    '∑': '∑', '∏': '∏', '∫': '∫', '∮': '∮', '∂': '∂', '∇': '∇',
    '∞': '∞', '∈': '∈', '∉': '∉', '⊂': '⊂', '⊃': '⊃',
    '⊆': '⊆', '⊇': '⊇', '∪': '∪', '∩': '∩', '∅': '∅',
    '∀': '∀', '∃': '∃', '→': '→', '←': '←', '↔': '↔',
    '⇒': '⇒', '⇔': '⇔', '↦': '↦', '⇒': '⇒',
    '°': '°', '%': '%', '′': "'", '″': '"',
    'α': 'α', 'β': 'β', 'γ': 'γ', 'δ': 'δ', 'ε': 'ε', 'ζ': 'ζ',
    'η': 'η', 'θ': 'θ', 'ι': 'ι', 'κ': 'κ', 'λ': 'λ', 'μ': 'μ',
    'ν': 'ν', 'ξ': 'ξ', 'π': 'π', 'ρ': 'ρ', 'σ': 'σ', 'τ': 'τ',
    'υ': 'υ', 'φ': 'φ', 'χ': 'χ', 'ψ': 'ψ', 'ω': 'ω',
    'Γ': 'Γ', 'Δ': 'Δ', 'Θ': 'Θ', 'Λ': 'Λ', 'Ξ': 'Ξ', 'Π': 'Π',
    'Σ': 'Σ', 'Φ': 'Φ', 'Ψ': 'Ψ', 'Ω': 'Ω',
    'ℝ': 'ℝ', 'ℕ': 'ℕ', 'ℤ': 'ℤ', 'ℚ': 'ℚ', 'ℂ': 'ℂ'
  };

  // 中文停用词
  var STOPWORDS = new Set([
    '的', '了', '在', '是', '我', '有', '和', '就', '不', '人', '都', '一',
    '上', '也', '很', '到', '说', '要', '去', '你', '会', '着', '没有', '看',
    '即', '按', '由', '与', '及', '但', '或', '为', '以', '等', '中', '其',
    '则', '于', '把', '让', '从', '向', '把', '被', '通过', '进行', '其中',
    '应该', '可以', '必须', '包括', '以及', '更', '还', '才', '再', '只',
    '却', '已', '正', '将', '使', '如', '并', '所', '给', '比', '同',
    '按照', '根据', '经过', '当', '着', '过', '地', '得', '个', '些',
    '第', '每', '各', '表示', '指', '这', '那', '它', '们'
  ]);

  // 标准化字符串（去除空格、$标记、LaTeX冗余包装）
  function normalize(s) {
    if (s == null) return '';
    s = String(s);
    s = s.replace(/\\\(|\\\)|\\\[|\\\]|\\\{|\\\}/g, ''); // 移除 \left \right 等
    s = s.replace(/\\left|\\right|\\big|\\Big|\\bigg|\\Bigg/g, ''); // 移除 size
    s = s.replace(/\s+/g, ''); // 去除空白
    s = s.replace(/[，,。\.；;：:！!？?]/g, ''); // 去除中文标点
    return s;
  }

  // 提取关键 token
  // 返回：字符串数组（去重后的集合）
  function parseLatexTokens(latex) {
    var s = normalize(latex);
    if (!s) return [];
    var tokens = [];

    var i = 0;
    var n = s.length;
    while (i < n) {
      var ch = s[i];

      // 转义符：\command 或 \{ \} 等
      if (ch === '\\') {
        i++;
        // 命令名（字母）
        var cmdStart = i;
        while (i < n && /[a-zA-Z]/.test(s[i])) i++;
        if (i > cmdStart) {
          var cmd = s.substring(cmdStart, i);
          // 忽略装饰性命令
          if (['quad','qquad','enspace',';',':','!',',',' '].indexOf(cmd) < 0) {
            // 简化命令名
            var simpleCmd = simplifyCmd(cmd);
            if (simpleCmd) tokens.push(simpleCmd);
          }
          continue;
        }
        // 单字符转义：\{ \} \$ \% 等
        if (i < n) {
          var esc = s[i];
          if (MATH_SYMBOLS[esc]) tokens.push(MATH_SYMBOLS[esc]);
          else if (esc !== ' ' && esc !== '\n') tokens.push('\\' + esc);
          i++;
          continue;
        }
        continue;
      }

      // 数字（连续数字作为一个 token）
      if (/[0-9]/.test(ch)) {
        var numStart = i;
        while (i < n && /[0-9.]/.test(s[i])) i++;
        var num = s.substring(numStart, i);
        // 去除尾随的点
        if (num.endsWith('.')) num = num.slice(0, -1);
        if (num) tokens.push('N' + num);
        continue;
      }

      // 中文：作为一个 token
      if (/[\u4e00-\u9fa5]/.test(ch)) {
        var cnStart = i;
        while (i < n && /[\u4e00-\u9fa5]/.test(s[i])) {
          var word = s.substring(cnStart, i + 1);
          if (STOPWORDS.has(word)) {
            i++;
            continue;
          }
          i++;
        }
        var word = s.substring(cnStart, i);
        if (word && !STOPWORDS.has(word)) tokens.push(word);
        continue;
      }

      // 单字母标识符（带上下标的视为一个 token：x_i → x_i）
      if (/[a-zA-Z]/.test(ch)) {
        var idStart = i;
        while (i < n && /[a-zA-Z]/.test(s[i])) i++;
        var id = s.substring(idStart, i);
        // 检测 _ 或 ^ 后面的下标/上标（合并为 token）
        if (i < n && (s[i] === '_' || s[i] === '^')) {
          var mark = s[i];
          i++;
          if (i < n && s[i] === '{') {
            // {...} 形式
            var depth = 1;
            i++;
            var subStart = i;
            while (i < n && depth > 0) {
              if (s[i] === '{') depth++;
              else if (s[i] === '}') depth--;
              if (depth > 0) i++;
            }
            var sub = s.substring(subStart, i);
            i++; // 跳过 }
            tokens.push(id + (mark === '_' ? '_' : '^') + normalize(sub));
          } else if (i < n) {
            // 单字符形式
            var sub = s[i];
            i++;
            tokens.push(id + (mark === '_' ? '_' : '^') + sub);
          }
        } else {
          tokens.push(id);
        }
        continue;
      }

      // 数学符号
      if (MATH_SYMBOLS[ch]) {
        tokens.push(MATH_SYMBOLS[ch]);
      }
      i++;
    }
    return tokens;
  }

  // 简化 LaTeX 命令名（去前缀）
  function simplifyCmd(cmd) {
    // 常用命令映射
    var map = {
      'frac': '\\frac',
      'sqrt': '\\sqrt',
      'sum': '∑',
      'prod': '∏',
      'int': '∫',
      'oint': '∮',
      'partial': '∂',
      'nabla': '∇',
      'infty': '∞',
      'in': '∈',
      'notin': '∉',
      'subset': '⊂',
      'supset': '⊃',
      'subseteq': '⊆',
      'supseteq': '⊇',
      'cup': '∪',
      'cap': '∩',
      'emptyset': '∅',
      'forall': '∀',
      'exists': '∃',
      'to': '→',
      'rightarrow': '→',
      'leftarrow': '←',
      'leftrightarrow': '↔',
      'Rightarrow': '⇒',
      'Leftarrow': '←',
      'Leftrightarrow': '⇔',
      'mapsto': '↦',
      'alpha': 'α', 'beta': 'β', 'gamma': 'γ', 'delta': 'δ',
      'epsilon': 'ε', 'varepsilon': 'ε', 'zeta': 'ζ', 'eta': 'η',
      'theta': 'θ', 'vartheta': 'θ', 'iota': 'ι', 'kappa': 'κ',
      'lambda': 'λ', 'mu': 'μ', 'nu': 'ν', 'xi': 'ξ',
      'pi': 'π', 'varpi': 'π', 'rho': 'ρ', 'varrho': 'ρ',
      'sigma': 'σ', 'varsigma': 'σ', 'tau': 'τ', 'upsilon': 'υ',
      'phi': 'φ', 'varphi': 'φ', 'chi': 'χ', 'psi': 'ψ', 'omega': 'ω',
      'Gamma': 'Γ', 'Delta': 'Δ', 'Theta': 'Θ', 'Lambda': 'Λ',
      'Xi': 'Ξ', 'Pi': 'Π', 'Sigma': 'Σ', 'Phi': 'Φ',
      'Psi': 'Ψ', 'Omega': 'Ω',
      'times': '×', 'div': '÷', 'cdot': '·', 'pm': '±', 'mp': '∓',
      'le': '≤', 'leq': '≤', 'ge': '≥', 'geq': '≥',
      'ne': '≠', 'neq': '≠', 'approx': '≈', 'equiv': '≡',
      'sim': '~', 'simeq': '~', 'cong': '≅',
      'bar': '\\bar', 'hat': '\\hat', 'vec': '\\vec', 'tilde': '~',
      'dot': '·', 'ddot': '··', 'widehat': '\\hat',
      'overline': '\\bar', 'underline': '_',
      'text': '', 'mathrm': '', 'mathbf': '', 'mathit': '',
      'mathcal': '', 'mathbb': '', 'mathfrak': '',
      'left': '', 'right': '',
      'big': '', 'Big': '', 'bigg': '', 'Bigg': '',
      'hspace': '', 'vspace': '', 'quad': '', 'qquad': '',
      '!': '', ',': '', ';': '', ':': '',
      'begin': '', 'end': '',
      'array': '', 'matrix': '', 'pmatrix': '', 'bmatrix': '',
      'cases': '', 'aligned': '', 'align': '', 'equation': '',
      'displaystyle': '', 'textstyle': '', 'scriptstyle': '',
      'limits': '', 'nolimits': '',
      'log': 'log', 'ln': 'ln', 'exp': 'exp',
      'sin': 'sin', 'cos': 'cos', 'tan': 'tan',
      'arcsin': 'arcsin', 'arccos': 'arccos', 'arctan': 'arctan',
      'sinh': 'sinh', 'cosh': 'cosh', 'tanh': 'tanh',
      'max': 'max', 'min': 'min', 'sup': 'sup', 'inf': 'inf',
      'lim': 'lim', 'arg': 'arg', 'det': 'det', 'ker': 'ker',
      'dim': 'dim', 'hom': 'hom', 'deg': 'deg', 'gcd': 'gcd',
      'Pr': 'Pr'
    };
    if (map.hasOwnProperty(cmd)) return map[cmd];
    return '\\' + cmd; // 未知命令保留
  }

  // 计算匹配度（0~1）
  // 标准 token 中被用户 token 集合覆盖的比例
  function scoreStepMatch(userTokens, refTokens) {
    if (!refTokens || refTokens.length === 0) return 0;
    if (!userTokens || userTokens.length === 0) return 0;
    var userSet = {};
    userTokens.forEach(function(t) { userSet[t] = true; });
    var matched = 0;
    refTokens.forEach(function(t) {
      if (userSet[t]) matched++;
    });
    return matched / refTokens.length;
  }

  // 计算最终得分
  function calcStepScore(matchRatio, points) {
    points = points || 1;
    var raw = points * matchRatio;
    var score = Math.floor(raw); // 向下取整
    if (points === 1 && score < 1) score = 0; // 1 分题最少 0 分
    if (score < 0) score = 0;
    return score;
  }

  // 评分单步
  function scoreStep(userAnswer, refAnswer, points) {
    var refTokens = parseLatexTokens(refAnswer);
    var userTokens = parseLatexTokens(userAnswer);
    var match = scoreStepMatch(userTokens, refTokens);
    var score = calcStepScore(match, points);
    return {
      score: score,
      maxScore: points || 1,
      match: match,
      userTokens: userTokens,
      refTokens: refTokens,
      missed: refTokens.filter(function(t) { return userTokens.indexOf(t) < 0; })
    };
  }

  // 评分整个步骤题
  // 通过条件：总得分率 >= 3/4 (0.75)
  function scoreSteps(q, userAnswers) {
    var ans = q.answer || {};
    var total = 0, maxTotal = 0;
    var details = [];
    Object.keys(ans).forEach(function(qid) {
      if (qid === 'steps') return;
      var ref = ans[qid];
      if (!ref || typeof ref !== 'object') return;
      var refValue = ref.value || '';
      var points = ref.points || 1;
      var userValue = (userAnswers && userAnswers[qid]) || '';
      var r = scoreStep(userValue, refValue, points);
      total += r.score;
      maxTotal += r.maxScore;
      // 单问通过条件：单问得分率 >= 0.75
      var subPassed = (r.maxScore > 0) && (r.score / r.maxScore >= 0.75);
      details.push({
        qid: qid,
        userValue: userValue,
        refValue: refValue,
        score: r.score,
        maxScore: r.maxScore,
        match: r.match,
        passed: subPassed,
        missed: r.missed
      });
    });
    // 整体通过条件：总得分率 >= 0.75 (3/4)
    var overallPassed = (maxTotal > 0) && (total / maxTotal >= 0.75);
    return {
      total: total,
      maxTotal: maxTotal,
      passed: overallPassed,
      ratio: maxTotal > 0 ? total / maxTotal : 0,
      details: details
    };
  }

  // 简易数值提取（从 LaTeX 中提取数字）
  function extractNumbers(latex) {
    var tokens = parseLatexTokens(latex);
    return tokens.filter(function(t) { return t.charAt(0) === 'N'; }).map(function(t) { return parseFloat(t.substring(1)); });
  }

  window.parseLatexTokens = parseLatexTokens;
  window.scoreStepMatch = scoreStepMatch;
  window.calcStepScore = calcStepScore;
  window.scoreStep = scoreStep;
  window.scoreSteps = scoreSteps;
  window.extractNumbers = extractNumbers;
  window.latexNormalize = normalize;
})();
