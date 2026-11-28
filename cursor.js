(function(){
  "use strict";
  // 版本标记：用于确认浏览器加载的是最新脚本，而不是缓存的旧文件
  window.__GHOST_VERSION = '20261129.5';
  var mx=0,my=0,rx=0,ry=0,cursorEl,infoEl,hasMoved=false;

  // 待机：静止 2 分钟开始漫游（首次必现、之后 40% 概率弹源代码浮窗）；
  // 累计 5 分钟移到屏幕中心（首次必出题、之后 30% 概率）。
  // 题目：模拟报错弹窗（带可点的叉）→ 光标在一旁看题 → 回输入框逐字写解题步骤
  //       → 写完后光标移到叉上模拟点击，关掉报错。
  // 真实鼠标接管操控权：接管瞬间光标停在待机结束时的原位置，不跳、不重定位；
  // 之后才由真实鼠标驱动，沿原有平滑手感跟随，最终与真实坐标一致。
  var IDLE_MS = Number(window.__GHOST_IDLE_MS) || 2*60*1000;
  var ROAM_MS = Number(window.__GHOST_ROAM_MS) || 3*60*1000;
  var PHRASE_MS = Number(window.__GHOST_PHRASE_MS) || 60*1000;
  var QUESTION_MS = Number(window.__GHOST_QUESTION_MS) || 30*1000;
  var QUESTION_LOOK_MS = Number(window.__GHOST_QUESTION_LOOK_MS) || 1800;
  var QUESTION_MOVE_MS = Number(window.__GHOST_QUESTION_MOVE_MS) || 450;
  var CODE_CHANCE = typeof window.__GHOST_CODE_CHANCE==='number' ? window.__GHOST_CODE_CHANCE : 0.4;
  var QUESTION_CHANCE = typeof window.__GHOST_QUESTION_CHANCE==='number' ? window.__GHOST_QUESTION_CHANCE : 0.3;
  var TYPO_CHANCE = typeof window.__GHOST_TYPO_CHANCE==='number' ? window.__GHOST_TYPO_CHANCE : 0.04;
  var state='idle';               // idle | roam | centering | typing
  var idleTimer=null, typeTimer=null, typeStepTimer=null, itemTimer=null;
  var move=null, pauseUntil=0, lastHoverEl=null, typingBox=null, lastText='';
  var centerFrom=null, centerStart=0, codeWin=null, typingAnchorLeft=null;
  var questionBox=null, questionAnim=null;
  // 鼠标接管：接管瞬间光标原地冻结，之后按真实鼠标的位移量驱动并缓慢收敛
  var takeoverPending=false, takeoverActive=false, lastMoveEvent=null;
  var takeoverAnchorX=0, takeoverAnchorY=0, takeoverMouseX=0, takeoverMouseY=0, takeoverStart=0;
  // 首次进入对应阶段时保证展示一次，之后仍按 40% / 30% 概率抽取
  var firstCodePending=true, firstQuestionPending=true;
  // 模拟输入的当前状态：逐字删除旧句 → 逐字打新句，偶尔打错后回退重打
  var pendingItem=null, typed=[], typeChars=[], typeIndex=0, typeBase=90;
  var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;

  function ready(){
    cursorEl=document.getElementById('cursor');
    infoEl=document.getElementById('cursorInfo');
    if(cursorEl){
      cursorEl.classList.add('is-ready');
      cursorEl.classList.remove('is-hidden');
    }
    rx=mx;ry=my;
    if(!coarse){ buildGhostHoverStyle(); scheduleIdle(); }
    loop();
  }

  /* =========================================================
     待机漫游：把页面已有的 :hover 样式复制成 .gh-hover 镜像。
     合成鼠标事件不会触发 CSS :hover，所以给虚拟光标下方的元素
     及祖先加同名类来复现完全相同的交互外观。
     ========================================================= */
  function buildGhostHoverStyle(){
    if(document.getElementById('ghostHoverStyle')) return;
    var out=[];
    function walk(rules, cond){
      for(var i=0;i<rules.length;i++){
        var r=rules[i];
        try{
          if(r.cssRules && !r.selectorText){
            var c=r.conditionText ? (cond ? cond+' and '+r.conditionText : r.conditionText) : cond;
            walk(r.cssRules, c);
            continue;
          }
          if(r.selectorText && r.selectorText.indexOf(':hover')!==-1 && r.style){
            var rule=r.selectorText.replace(/:hover/g,'.gh-hover')+'{'+r.style.cssText+'}';
            out.push(cond ? ('@media '+cond+'{'+rule+'}') : rule);
          }
        }catch(err){/* 跨域样式表忽略 */}
      }
    }
    for(var s=0;s<document.styleSheets.length;s++){
      try{ walk(document.styleSheets[s].cssRules, ''); }catch(err){}
    }
    if(!out.length) return;
    var st=document.createElement('style');
    st.id='ghostHoverStyle';
    st.textContent=out.join('\n');
    document.head.appendChild(st);
  }

  function clearHover(notify){
    var hs=document.querySelectorAll('.gh-hover');
    for(var i=0;i<hs.length;i++) hs[i].classList.remove('gh-hover');
    var had=!!lastHoverEl;
    lastHoverEl=null;
    if(had && notify){
      document.body.dispatchEvent(new MouseEvent('mouseover',{bubbles:true,clientX:mx,clientY:my,view:window}));
    }
  }

  function applyHover(x,y){
    var el=document.elementFromPoint(x,y);
    if(!el || el===document.documentElement){ clearHover(true); return; }
    var n=el;
    while(n && n.nodeType===1){
      n.classList.add('gh-hover');
      if(n===document.body) break;
      n=n.parentElement;
    }
    if(el!==lastHoverEl){
      lastHoverEl=el;
      el.dispatchEvent(new MouseEvent('mouseover',{bubbles:true,clientX:x,clientY:y,view:window}));
    }
  }

  function isVisible(el){
    var r=el.getBoundingClientRect();
    if(r.width<2||r.height<2||r.bottom<0||r.top>window.innerHeight||r.right<0||r.left>window.innerWidth) return false;
    var cs=getComputedStyle(el);
    if(cs.visibility==='hidden'||cs.display==='none'||parseFloat(cs.opacity)<0.05) return false;
    return true;
  }

  // 大概率落在项目卡片 / 可交互元素 / 有悬浮注释的地方
  function pickTarget(){
    var vw=window.innerWidth, vh=window.innerHeight;
    var roll=Math.random();
    var sels = roll<0.55 ? ['.gallery__item']
      : roll<0.80 ? ['[data-cursor-title]']
      : ['button, a, input, textarea, select, [onclick], .doc-card, .about-branch, .article-folder, .sheet'];
    for(var i=0;i<sels.length;i++){
      var list=Array.prototype.slice.call(document.querySelectorAll(sels[i])).filter(isVisible);
      // 洗牌后逐个尝试，确保被遮挡时仍能找到可悬停目标
      for(var j=list.length-1;j>0;j--){ var k=Math.floor(Math.random()*(j+1)); var tmp=list[j]; list[j]=list[k]; list[k]=tmp; }
      for(var m=0;m<list.length && m<12;m++){
        var el=list[m], r=el.getBoundingClientRect();
        var x=r.left+r.width*(0.25+Math.random()*0.5);
        var y=r.top+r.height*(0.25+Math.random()*0.5);
        var under=document.elementFromPoint(x,y);
        if(under && (el.contains(under)||under.contains(el))) return {x:x,y:y};
      }
    }
    return {x:40+Math.random()*Math.max(1,vw-80), y:60+Math.random()*Math.max(1,vh-120)};
  }

  /* =========================================================
     源代码浮窗：漫游停留时 40% 概率弹出，停留比普通漫游久，
     下次移动前关闭；纯展示，pointer-events:none 不影响真实操作。
     ========================================================= */
  function escCode(s){
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }
  function hideCodeWindow(){
    if(codeWin){ codeWin.parentNode.removeChild(codeWin); codeWin=null; }
  }
  function showCodeWindow(x,y){
    hideCodeWindow();
    var list=window.GHOST_CODE_SNIPPETS||[];
    if(!list.length) return;
    var item=list[Math.floor(Math.random()*list.length)];
    var lines=String(item.code||'').split('\n');
    var body=lines.map(function(l,i){
      return '<span class="ghost-code__line"><i>'+('0'+(i+1)).slice(-2)+'</i><span>'+escCode(l)+'</span></span>';
    }).join('');
    var el=document.createElement('div');
    el.className='ghost-code';
    el.innerHTML='<div class="ghost-code__bar"><span class="ghost-code__dots"><b></b><b></b><b></b></span>'
      +'<span class="ghost-code__file">'+escCode(item.file||'source')+'</span></div>'
      +'<pre class="ghost-code__body">'+body+'</pre>';
    document.body.appendChild(el);
    var w=el.offsetWidth,h=el.offsetHeight;
    el.style.left=Math.max(8,Math.min(x+24,window.innerWidth-w-8))+'px';
    el.style.top =Math.max(8,Math.min(y-h-10,window.innerHeight-h-8))+'px';
    codeWin=el;
  }

  function updateGhost(){
    if(state!=='roam') return;
    var now=performance.now();
    if(move){
      var t=(now-move.start)/move.dur;
      if(t>=1){
        mx=move.to.x; my=move.to.y; move=null;
        var showCode = firstCodePending || Math.random()<CODE_CHANCE;
        if(showCode){
          firstCodePending=false;
          showCodeWindow(mx,my);
          pauseUntil=now+3500+Math.random()*2500;   // 比普通停留 0.7–2.2s 明显更久
        }else{
          pauseUntil=now+700+Math.random()*1500;
        }
        applyHover(mx,my);
      }else{
        var e = t<0.5 ? 2*t*t : 1-Math.pow(-2*t+2,2)/2;
        mx=move.from.x+(move.to.x-move.from.x)*e;
        my=move.from.y+(move.to.y-move.from.y)*e;
        if(lastHoverEl) clearHover(true);
      }
    }else if(now>=pauseUntil){
      hideCodeWindow();
      var p=pickTarget();
      move={from:{x:mx,y:my},to:{x:p.x,y:p.y},start:now,dur:650+Math.random()*1100};
    }
  }

  function positionTypingBox(){
    if(!typingBox) return;
    var w=typingBox.offsetWidth||120, h=typingBox.offsetHeight||24;
    // 打字框左边缘锚定：文字逐字删除时框宽变窄，竖线光标随之左移，像真实退格
    if(typingAnchorLeft===null){
      typingAnchorLeft=Math.max(8,Math.min(mx-w/2,window.innerWidth-w-8));
    }
    typingBox.style.left=Math.max(8,Math.min(typingAnchorLeft,window.innerWidth-w-8))+'px';
    typingBox.style.top =Math.max(8,Math.min(my+20,window.innerHeight-h-8))+'px';
  }

  /* =========================================================
     题目流程：模拟报错弹窗（带可点的叉）→ 光标在一旁看题 → 回输入框写步骤
     → 写完后光标移到叉上模拟点击，弹窗消失。
     全部为纯展示动画，pointer-events:none，不影响真实操作。
     ========================================================= */
  function moveGhostTo(x,y,dur,onDone){
    questionAnim={from:{x:mx,y:my},to:{x:x,y:y},start:performance.now(),dur:Math.max(1,dur),onDone:onDone};
  }
  function updateQuestionAnim(){
    if(!questionAnim) return;
    var a=questionAnim, t=Math.min(1,(performance.now()-a.start)/a.dur);
    var e = t<0.5 ? 2*t*t : 1-Math.pow(-2*t+2,2)/2;
    mx=a.from.x+(a.to.x-a.from.x)*e;
    my=a.from.y+(a.to.y-a.from.y)*e;
    if(t>=1){ questionAnim=null; if(a.onDone) a.onDone(); }
  }
  function showErrorBox(q){
    hideQuestion();
    var el=document.createElement('div');
    el.className='ghost-error';
    el.innerHTML='<div class="ghost-error__bar"><span class="ghost-error__badge">!</span>'
      +'<span class="ghost-error__title">Uncaught MathError</span>'
      +'<span class="ghost-error__close">×</span></div>'
      +'<pre class="ghost-error__body"></pre>';
    el.querySelector('.ghost-error__body').textContent=q;
    document.body.appendChild(el);
    var w=el.offsetWidth, h=el.offsetHeight;
    el.style.left=Math.max(16,Math.min((window.innerWidth-w)/2,window.innerWidth-w-16))+'px';
    el.style.top =Math.max(64,Math.min((window.innerHeight-h)/2-30,window.innerHeight-h-80))+'px';
    questionBox=el;
  }
  function hideQuestion(){
    if(!questionBox) return;
    var el=questionBox; questionBox=null;
    el.classList.add('is-closing');
    setTimeout(function(){ if(el.parentNode) el.parentNode.removeChild(el); },240);
  }
  function beginQuestion(){
    var vw=window.innerWidth, vh=window.innerHeight;
    if(typingBox) typingBox.classList.add('is-pending');
    showErrorBox(pendingItem.question);
    var r=questionBox.getBoundingClientRect();
    // 光标先停在报错弹窗旁边“看题”，再移到输入框下方开始写步骤
    var asideX=Math.min(vw-24, r.right+30), asideY=Math.min(vh-30, r.top+26);
    moveGhostTo(asideX, asideY, QUESTION_MOVE_MS, function(){
      scheduleType(function(){
        var inX=Math.max(16,Math.min(r.left+10,vw-140));
        var inY=Math.min(vh-50, r.bottom+44);
        moveGhostTo(inX, inY, QUESTION_MOVE_MS, function(){
          typingAnchorLeft=null;
          if(typingBox) typingBox.classList.remove('is-pending');
          runTypedItem();
        });
      }, QUESTION_LOOK_MS);
    });
  }
  // 写完后：光标移到弹窗的叉上，按下再松开，弹窗关闭，然后进入下一条
  function clickErrorClose(){
    if(state!=='typing'){ transitionItem(); return; }
    itemTimer=null;
    if(!questionBox){ transitionItem(); return; }
    var closeEl=questionBox.querySelector('.ghost-error__close');
    var cr=closeEl.getBoundingClientRect();
    moveGhostTo(cr.left+cr.width/2, cr.top+cr.height/2, QUESTION_MOVE_MS, function(){
      if(cursorEl) cursorEl.classList.add('is-down');
      scheduleType(function(){
        if(cursorEl) cursorEl.classList.remove('is-down');
        hideQuestion();
        scheduleType(transitionItem,420);
      },160);
    });
  }

  // 短句库 ghost-phrases.js / 题库 ghost-questions.js，均为可编辑的分组数组
  function entryKey(x){ return typeof x==='string' ? x : ((x && x.q) || ''); }
  function flatten(source){
    if(!source) return [];
    var arr = Array.isArray(source) ? source : Object.keys(source).reduce(function(a,k){
      if(Array.isArray(source[k])) a=a.concat(source[k]);
      return a;
    },[]);
    return arr.filter(function(x){ return (typeof x==='string' && x.trim()) || (x && typeof x==='object' && x.q); });
  }
  function pickText(arr, prev){
    if(!arr.length) return '';
    var i=Math.floor(Math.random()*arr.length);
    var t=arr[i];
    if(arr.length>1 && entryKey(t)===prev){
      i=(i+1+Math.floor(Math.random()*(arr.length-1)))%arr.length;
      t=arr[i];
    }
    return t;
  }

  // 首次必出题，之后 30% 题目 / 70% 短句；打完分别停 30 秒 / 60 秒
  function prepareItem(){
    var isQ=firstQuestionPending || Math.random()<QUESTION_CHANCE;
    if(isQ) firstQuestionPending=false;
    var arr=isQ ? flatten(window.GHOST_QUESTIONS) : flatten(window.GHOST_PHRASES);
    if(!arr.length){ isQ=false; arr=flatten(window.GHOST_PHRASES); }
    if(!arr.length) arr=['I am waiting.'];
    var item=pickText(arr,lastText);
    lastText=entryKey(item);
    var question=null, solution=null;
    if(isQ && item && typeof item==='object'){
      question=String(item.q||'');
      solution=Array.isArray(item.steps) ? item.steps.join('\n') : String(item.steps||'');
    }else if(isQ){
      question=String(item);
      solution=String(item);
    }
    var text=isQ && solution ? solution : String(item);
    var chars=Array.from(text);
    return {
      isQ:isQ,
      question:question,
      chars:chars,
      base:Math.max(35,Math.min(150,Math.round((isQ?6000:2800)/Math.max(1,chars.length))))
    };
  }

  function renderTyped(){
    if(!typingBox) return;
    typingBox.querySelector('.ghost-typing__text').textContent=typed.join('');
    positionTypingBox();
  }
  function scheduleType(fn,delay){
    clearTimeout(typeStepTimer);
    typeStepTimer=setTimeout(fn,delay);
  }
  function typingDelay(base){
    var d=base*(0.55+Math.random()*0.9);
    if(Math.random()<0.06) d+=220+Math.random()*280;  // 偶尔想了一会儿
    return d;
  }
  // 字母按键盘邻键出错；其他字符从本句中挑一个，像真实手误
  var KEY_NEIGHBOURS = {
    a:'qwszx', b:'vghn', c:'xdfv', d:'sfrxc', e:'wrsd', f:'dgrtv', g:'fhtyb',
    h:'gjuybn', i:'uojk', j:'hknum', k:'jlim', l:'kop', m:'njk', n:'bhjm',
    o:'ilkp', p:'ol', q:'wa', r:'etf', s:'awdxz', t:'ryfg', u:'yijh',
    v:'cbfg', w:'qase', x:'zsdc', y:'tughn', z:'asx'
  };
  function wrongCharFor(ch, all){
    var lower=String(ch).toLowerCase();
    var near=KEY_NEIGHBOURS[lower];
    if(near){
      var opts=Array.prototype.filter.call(near,function(c){ return c!==lower; });
      var w=opts[Math.floor(Math.random()*opts.length)];
      return /[A-Z]/.test(String(ch)) ? w.toUpperCase() : w;
    }
    if(/[0-9]/.test(String(ch))){
      var d=(parseInt(ch,10)+1+Math.floor(Math.random()*9))%10;
      return String(d===parseInt(ch,10)?(d+1)%10:d);
    }
    if(/\s/.test(String(ch))) return '';
    var pool=all.filter(function(c){ return c!==ch && !/\s/.test(c); });
    return pool.length ? pool[Math.floor(Math.random()*pool.length)] : (Math.random()<0.5?'e':'x');
  }

  // 一个字的完整流程：正常打出 / 打错 → 删除错字 → 重打正确字
  function typeStep(){
    if(state!=='typing'||!typingBox) return;
    if(typeIndex>=typeChars.length){ finishItem(); return; }
    var ch=typeChars[typeIndex];
    var wrong=(!/\s/.test(ch) && Math.random()<TYPO_CHANCE) ? wrongCharFor(ch,typeChars) : '';
    if(wrong && wrong!==ch){
      typed.push(wrong);
      typingBox.classList.add('is-typo');
      renderTyped();
      scheduleType(function(){ backspaceTypo(ch); },110+Math.random()*180);
      return;
    }
    typed.push(ch); typeIndex++;
    renderTyped();
    scheduleType(typeStep,typingDelay(typeBase));
  }
  function backspaceTypo(correct){
    if(state!=='typing'||!typingBox) return;
    typed.pop();
    typingBox.classList.remove('is-typo');
    renderTyped();
    scheduleType(function(){ insertCorrect(correct); },100+Math.random()*160);
  }
  function insertCorrect(ch){
    if(state!=='typing'||!typingBox) return;
    typed.push(ch); typeIndex++;
    renderTyped();
    scheduleType(typeStep,typingDelay(typeBase));
  }

  // 轮到下一条：像长按退格键一样把整句连贯、快速地删干净，再逐字打新的一条。
  function finishItem(){
    typeStepTimer=null;
    if(pendingItem.isQ && pendingItem.question && questionBox){
      // 题目写完，短暂停留后由光标点叉关掉报错弹窗
      itemTimer=setTimeout(clickErrorClose,1000+Math.random()*800);
    }else{
      itemTimer=setTimeout(transitionItem,pendingItem.isQ?QUESTION_MS:PHRASE_MS);
    }
  }
  function transitionItem(){
    if(state!=='typing'||!typingBox) return;
    itemTimer=null;
    hideQuestion();
    pendingItem=prepareItem();
    typingBox.classList.add('is-erasing');
    // 先有一个“按下删除键”的短停顿，随后连续匀速快删
    scheduleType(eraseStep,170+Math.random()*130);
  }
  function eraseStep(){
    if(state!=='typing'||!typingBox) return;
    if(typed.length){
      typed.pop();
      renderTyped();
      // 长按退格：间隔短且连贯（约 38–68ms），不做随机长停顿
      scheduleType(eraseStep,38+Math.random()*30);
    }else{
      startTypedItem();
    }
  }
  function startTypedItem(){
    if(pendingItem.question){ beginQuestion(); return; }
    runTypedItem();
  }
  function runTypedItem(){
    typeChars=pendingItem.chars;
    typeBase=pendingItem.base;
    typeIndex=0;
    typed=[];
    typingBox.classList.remove('is-typo','is-erasing','is-pending');
    typingBox.classList.toggle('is-question',pendingItem.isQ);
    renderTyped();
    scheduleType(typeStep,typeBase);
  }

  function beginTyping(){
    state='typing';
    if(cursorEl){ cursorEl.classList.add('is-typing'); cursorEl.classList.remove('is-hover','is-down'); }
    if(infoEl) infoEl.classList.remove('is-visible');
    var box=document.createElement('div');
    box.className='ghost-typing';
    // 插入点用文本末尾的 ::after 伪元素，多行解题步骤时也能紧跟最新一个字
    box.innerHTML='<span class="ghost-typing__text"></span>';
    document.body.appendChild(box);
    typingBox=box;
    typed=[]; typeChars=[]; typeIndex=0; pendingItem=null; typingAnchorLeft=null;
    pendingItem=prepareItem();
    startTypedItem();
  }

  // 进入打字阶段：先平滑移动到屏幕正中
  function startTyping(){
    if(state!=='roam') return;
    state='centering';
    clearTimeout(typeTimer); typeTimer=null;
    move=null;
    clearHover(true);
    hideCodeWindow();
    centerFrom={x:mx,y:my};
    centerStart=performance.now();
  }
  function updateCentering(){
    var t=Math.min(1,(performance.now()-centerStart)/900);
    var e = t<0.5 ? 2*t*t : 1-Math.pow(-2*t+2,2)/2;
    mx=centerFrom.x+(window.innerWidth/2-centerFrom.x)*e;
    my=centerFrom.y+(window.innerHeight/2-centerFrom.y)*e;
    if(t>=1){ centerFrom=null; beginTyping(); }
  }

  function startRoam(){
    if(state!=='idle') return;
    state='roam';
    typeTimer=setTimeout(startTyping,ROAM_MS);
  }

  function scheduleIdle(){
    clearTimeout(idleTimer);
    idleTimer=setTimeout(startRoam,IDLE_MS);
  }

  function wake(){
    clearTimeout(idleTimer); clearTimeout(typeTimer); clearTimeout(typeStepTimer); clearTimeout(itemTimer);
    idleTimer=typeTimer=typeStepTimer=itemTimer=null;
    lastText='';
    move=null;
    centerFrom=null;
    typed=[]; typeChars=[]; typeIndex=0; pendingItem=null; typingAnchorLeft=null;
    questionAnim=null;
    hideQuestion(); hideCodeWindow();
    if(state!=='idle'){
      clearHover(true);
      if(cursorEl) cursorEl.classList.remove('is-typing','is-down');
      if(typingBox){ typingBox.parentNode.removeChild(typingBox); typingBox=null; }
      state='idle';
      // 交还操控权：光标停在待机结束时的原位置，不跳、不重定位、不初始化
      mx=rx; my=ry;
      takeoverPending=true; takeoverActive=false;
    }
    scheduleIdle();
  }

  function activity(){
    if(coarse) return;
    if(state!=='idle') wake(); else scheduleIdle();
  }

  // 同一事件会冒泡到 document 与 window，去重避免重复处理
  function handleMouseMove(e){
    if(e===lastMoveEvent) return;
    lastMoveEvent=e;
    hasMoved=true;
    activity();
    if(takeoverPending){
      // 接管这一刻：光标原地冻结，只记下鼠标基准点，不跳到鼠标坐标
      takeoverPending=false; takeoverActive=true;
      takeoverAnchorX=rx; takeoverAnchorY=ry;
      takeoverMouseX=e.clientX; takeoverMouseY=e.clientY;
      takeoverStart=performance.now();
      mx=rx; my=ry;
    }else if(takeoverActive){
      // 人已接管：光标从原地按真实鼠标位移移动，再缓慢收敛到真实坐标，
      // 所以接管瞬间绝不会突然出现在鼠标位置，也不会飞回屏幕中间。
      var dx=e.clientX-takeoverMouseX, dy=e.clientY-takeoverMouseY;
      takeoverMouseX=e.clientX; takeoverMouseY=e.clientY;
      mx+=dx; my+=dy;
      var k=Math.min(0.1,(performance.now()-takeoverStart)/1400*0.1);
      mx+=(e.clientX-mx)*k; my+=(e.clientY-my)*k;
      if(Math.abs(mx-e.clientX)<2 && Math.abs(my-e.clientY)<2){
        takeoverActive=false; mx=e.clientX; my=e.clientY;
      }
    }else{
      mx=e.clientX; my=e.clientY;
    }
    if(cursorEl){
      cursorEl.classList.add('is-ready');
      cursorEl.classList.remove('is-hidden');
    }
  }
  document.addEventListener('mousemove',handleMouseMove,{passive:true});
  window.addEventListener('mousemove',handleMouseMove,{passive:true});
  ['mousedown','pointerdown','keydown','wheel','touchstart','scroll'].forEach(function(ev){
    window.addEventListener(ev,activity,{passive:true});
  });
  document.addEventListener('visibilitychange',function(){ if(!document.hidden) activity(); });

  function loop(){
    if(questionAnim) updateQuestionAnim();
    else if(state==='roam') updateGhost();
    else if(state==='centering') updateCentering();
    rx+=(mx-rx)*0.18;
    ry+=(my-ry)*0.18;
    if(cursorEl){
      cursorEl.style.transform='translate('+rx+'px,'+ry+'px)';
      if(hasMoved){
        cursorEl.classList.add('is-ready');
        cursorEl.classList.remove('is-hidden');
      }
    }
    if(infoEl){
      infoEl.style.transform='translate('+(mx+16)+'px,'+(my+16)+'px)';
    }
    requestAnimationFrame(loop);
  }
  if(document.readyState==='loading'){
    document.addEventListener('DOMContentLoaded',ready);
  } else {
    ready();
  }
})();
