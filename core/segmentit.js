// core/segmentit.js — 中文分词 (合并自 scripts/segmentit.js + app.js)
// 注意：scripts/segmentit.js 是 3.7MB 的第三方分词库 IIFE
// 本文件在加载时尝试先引入第三方库（通过 fetch 加载），然后挂载封装 API
(function(){
  'use strict';

  // 停用词
  var STOPWORDS = new Set([
    '的','了','在','是','我','有','和','就','不','人','都','一',
    '上','也','很','到','说','要','去','你','会','着','没有','看',
    '自己','这','他','她','它','们','那','什么','被','把','让','从',
    '又','能','为','而','与','及','但','或','之','对','以','等',
    '中','其','这个','那个','这些','那些','因为','所以','如果','虽然',
    '但是','可以','应该','必须','通过','进行','包括','以及','更','还',
    '才','再','只','却','已','正','将','使','如','向','并','所',
    '给','让','比','同','于','由','按照','根据','经过',
    '当','着','了','过','的','地','得','个','些','第','每','各',
    '例如','比如','像','似','来','去','回','进','出',
    '上','下','里','外','前','后','内','间','旁','边',
    '方面','情况','时候','问题','方式','方法','手段','途径',
    '过程','结果','原因','目的','条件','内容','形式','特征','特点',
    '性质','本质','表现','体现','反映','说明','表明','显示',
    '意义','价值','作用','影响','关系','联系','区别','不同','相同',
    '方面','角度','层面','程度','水平','阶段','环节','步骤',
    '分为','包括','包含','具有','进行','实现','发展','变化','产生',
    '形成','成为','作为','认为','以为','主张','指出','强调','提出',
    '概括','总结','归纳','阐述','论述','叙述','描述',
    '分析','研究','探讨','讨论','解释','论证','证明','验证',
    '回答','解答','解决','处理','应对','面对','针对','基于','鉴于',
    '由于','从而','进而','然后','之后','此前',
    '同时','此外','另外','还有','而且','并且','或者',
    '不仅','不但','除了','除非','无论','不论','尽管',
    '虽然','固然','即使','哪怕','如果','假如',
    '要是','果然','居然','竟然','究竟','到底','毕竟','终究',
    '的确','确实','其实','实际上','事实上',
    '根本上','基本上','总体上','整体上',
    '逐步','逐渐','不断','持续','继续','连续',
  ]);

  function ensureSegmenter() {
    return new Promise(function(resolve){
      if (window.S._segmenterReady) return resolve(true);
      if (typeof Segmentit === 'undefined') {
        console.warn('segmentit 未加载');
        return resolve(false);
      }
      try {
        window.S._segmenter = new Segmentit.Segment();
        Segmentit.useDefault(window.S._segmenter);
        window.S._segmenterReady = true;
        resolve(true);
      } catch (e) {
        console.warn('segmentit 初始化失败', e);
        resolve(false);
      }
    });
  }

  function segmentText(text) {
    if (!window.S._segmenterReady || !window.S._segmenter) {
      return text.split(/[\s,，。；;：:、！!？?（）【】《》""''「」\n\r]+/).filter(function(w){ return w.trim(); });
    }
    try {
      var words = window.S._segmenter.doSegment(text, { simple: true, stripPunctuation: true });
      return words.filter(function(w){ return w && w.trim() && !STOPWORDS.has(w); });
    } catch (e) {
      return text.split(/[\s,，。；;：:、！!？?（）【】《》""''「」\n\r]+/).filter(function(w){ return w.trim(); });
    }
  }

  function scoreSubjectiveRef(userAnswer, referenceText) {
    var userWords = new Set(segmentText(userAnswer));
    var refWords = new Set(segmentText(referenceText));
    if (refWords.size === 0) return 0;
    var matched = 0;
    refWords.forEach(function(w){ if (userWords.has(w)) matched++; });
    return matched / refWords.size;
  }

  function showSegmentitBar() {
    var el = document.createElement('div');
    el.className = 'segmentit-bar';
    document.body.appendChild(el);
    return el;
  }

  function showSegmentitToast(msg) {
    var el = document.createElement('div');
    el.textContent = msg;
    el.style.cssText = 'position:fixed;top:8px;left:50%;transform:translateX(-50%);color:#999;font-size:12px;z-index:9999;transition:opacity 1s;pointer-events:none;';
    document.body.appendChild(el);
    setTimeout(function(){ el.style.opacity = '0'; setTimeout(function(){ el.remove(); }, 1200); }, 2000);
  }

  // 动态加载第三方 segmentit 库（保留原行为）
  function loadSegmentitAsync() {
    setTimeout(function(){
      var bar = showSegmentitBar();
      var script = document.createElement('script');
      script.src = 'scripts/segmentit.js';
      script.async = true;
      script.onload = function(){
        ensureSegmenter().then(function(ready){
          if (bar) bar.classList.add('done');
          setTimeout(function(){ if (bar) bar.remove(); }, 600);
          if (!ready) return;
          window.S._subjectivePending = false;
          if (typeof window.renderSourceSelector === 'function') window.renderSourceSelector();
          if (typeof window.updateActiveQuestions === 'function') window.updateActiveQuestions();
          showSegmentitToast('主观题已加载完成');
        });
      };
      script.onerror = function(){
        if (bar) { bar.classList.add('done'); setTimeout(function(){ bar.remove(); }, 600); }
        console.warn('segmentit.js 加载失败，主观题暂不可用');
        window.S._subjectivePending = false;
        if (typeof window.renderSourceSelector === 'function') window.renderSourceSelector();
        if (typeof window.updateActiveQuestions === 'function') window.updateActiveQuestions();
      };
      document.body.appendChild(script);
    }, 3000);
  }

  window.ensureSegmenter = ensureSegmenter;
  window.segmentText = segmentText;
  window.scoreSubjectiveRef = scoreSubjectiveRef;
  window.showSegmentitBar = showSegmentitBar;
  window.showSegmentitToast = showSegmentitToast;
  window.loadSegmentitAsync = loadSegmentitAsync;
})();
