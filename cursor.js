(function(){
  "use strict";
  // 版本标记：用于确认浏览器加载的是最新脚本，而不是缓存的旧文件
  window.__GHOST_VERSION = '20261216.03';
  var mx=0,my=0,rx=0,ry=0,cursorEl,infoEl,hasMoved=false;

  /* ============================================================
     精简版待机光标（2026-12-16）
       静止 2 分钟 → 自由漫游 → 平滑移到屏幕中心 → 逐字打短句
     已移除：模拟报错弹窗 / 数学题与解题步骤 / 源代码浮窗 /
             :hover 镜像样式（.gh-hover）。
     旧版在漫游的每一帧都做全文档 querySelectorAll('.gh-hover')、
     给祖先链增删 class 并派发 mouseover，还会注入一整套镜像样式表，
     每次 class 变动触发全文档样式重算，与惯性/其它 RAF 循环叠加后
     光标明显掉帧。现在漫游阶段只算坐标、完全不碰 DOM。
     真实鼠标接管手感保持不变：接管瞬间光标原地冻结，不跳、不重定位。
     ============================================================ */
  var IDLE_MS = Number(window.__GHOST_IDLE_MS) || 2*60*1000;
  var ROAM_MS = Number(window.__GHOST_ROAM_MS) || 3*60*1000;
  var PHRASE_MS = Number(window.__GHOST_PHRASE_MS) || 60*1000;
  var TYPO_CHANCE = typeof window.__GHOST_TYPO_CHANCE==='number' ? window.__GHOST_TYPO_CHANCE : 0.04;
  var state='idle';               // idle | roam | centering | typing
  var idleTimer=null, typeTimer=null, typeStepTimer=null, itemTimer=null;
  var move=null, pauseUntil=0, typingBox=null, typedEl=null, lastText='';
  var centerFrom=null, centerStart=0;
  // 鼠标接管：接管瞬间光标原地冻结，之后按真实鼠标的位移量驱动并缓慢收敛
  var takeoverPending=false, takeoverActive=false, lastMoveEvent=null;
  var takeoverMouseX=0, takeoverMouseY=0, takeoverStart=0;
  // 模拟输入：逐字删除旧句 → 逐字打新句，偶尔打错后回退重打
  var pendingItem=null, typed=[], typeChars=[], typeIndex=0, typeBase=90;
  var phrases=[], targets=[];
  var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;

  function ready(){
    cursorEl=document.getElementById('cursor');
    infoEl=document.getElementById('cursorInfo');
    if(cursorEl){
      cursorEl.classList.add('is-ready');
      cursorEl.classList.remove('is-hidden');
    }
    rx=mx;ry=my;
    if(!coarse) scheduleIdle();
    loop();
  }

  /* =========================================================
     自由漫游：只更新坐标，不查询 DOM、不改 class、不派发事件。
     目标点在开始漫游时快照一次，之后只从快照 / 视口随机取。
     ========================================================= */
  function collectTargets(){
    targets=[];
    var vw=window.innerWidth, vh=window.innerHeight;
    var list=document.querySelectorAll('.gallery__item, [data-cursor-title], .doc-card, .sheet, button, a');
    for(var i=0;i<list.length && targets.length<80;i++){
      var r=list[i].getBoundingClientRect();
      if(r.width>8 && r.height>8 && r.bottom>0 && r.top<vh && r.right>0 && r.left<vw){
        targets.push({
          x:r.left+r.width*(0.25+Math.random()*0.5),
          y:r.top+r.height*(0.25+Math.random()*0.5)
        });
      }
    }
  }
  function pickTarget(){
    if(targets.length && Math.random()<0.6)
      return targets[Math.floor(Math.random()*targets.length)];
    return {
      x:40+Math.random()*Math.max(1,window.innerWidth-80),
      y:60+Math.random()*Math.max(1,window.innerHeight-120)
    };
  }
  function updateGhost(){
    if(state!=='roam') return;
    var now=performance.now();
    if(move){
      var t=(now-move.start)/move.dur;
      if(t>=1){
        mx=move.to.x; my=move.to.y; move=null;
        pauseUntil=now+700+Math.random()*1500;
      }else{
        var e = t<0.5 ? 2*t*t : 1-Math.pow(-2*t+2,2)/2;
        mx=move.from.x+(move.to.x-move.from.x)*e;
        my=move.from.y+(move.to.y-move.from.y)*e;
      }
    }else if(now>=pauseUntil){
      var p=pickTarget();
      move={from:{x:mx,y:my},to:{x:p.x,y:p.y},start:now,dur:650+Math.random()*1100};
    }
  }

  /* =========================================================
     短句：只从 ghost-phrases.js 取字符串，逐字打出。
     打字框位置在创建时锚定一次，之后每字只改 textContent，
     不再读取 offsetWidth / 重设 left/top（避免逐字触发布局）。
     ========================================================= */
  function flattenPhrases(){
    var s=window.GHOST_PHRASES, arr=[];
    if(Array.isArray(s)) arr=s.slice();
    else if(s) Object.keys(s).forEach(function(k){ if(Array.isArray(s[k])) arr=arr.concat(s[k]); });
    return arr.filter(function(x){ return typeof x==='string' && x.trim(); });
  }
  function prepareItem(){
    if(!phrases.length) phrases=flattenPhrases();
    if(!phrases.length) phrases=['I am waiting.'];
    var i=Math.floor(Math.random()*phrases.length);
    var t=phrases[i];
    if(phrases.length>1 && t===lastText) t=phrases[(i+1)%phrases.length];
    lastText=t;
    var chars=Array.from(t);
    return {
      chars:chars,
      base:Math.max(35,Math.min(150,Math.round(2800/Math.max(1,chars.length))))
    };
  }
  function renderTyped(){
    if(typedEl) typedEl.textContent=typed.join('');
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
  // 轮到下一条：像长按退格键一样把整句连贯删干净，再逐字打新的一条
  function finishItem(){
    typeStepTimer=null;
    itemTimer=setTimeout(transitionItem,PHRASE_MS);
  }
  function transitionItem(){
    if(state!=='typing'||!typingBox) return;
    itemTimer=null;
    pendingItem=prepareItem();
    typingBox.classList.add('is-erasing');
    scheduleType(eraseStep,170+Math.random()*130);
  }
  function eraseStep(){
    if(state!=='typing'||!typingBox) return;
    if(typed.length){
      typed.pop();
      renderTyped();
      scheduleType(eraseStep,38+Math.random()*30);
    }else{
      runTypedItem();
    }
  }
  function runTypedItem(){
    typeChars=pendingItem.chars;
    typeBase=pendingItem.base;
    typeIndex=0;
    typed=[];
    typingBox.classList.remove('is-typo','is-erasing','is-pending','is-question');
    renderTyped();
    scheduleType(typeStep,typeBase);
  }
  function beginTyping(){
    state='typing';
    if(cursorEl){ cursorEl.classList.add('is-typing'); cursorEl.classList.remove('is-hover','is-down'); }
    if(infoEl) infoEl.classList.remove('is-visible');
    var box=document.createElement('div');
    box.className='ghost-typing';
    box.innerHTML='<span class="ghost-typing__text"></span>';
    // 左边缘锚定一次：文字逐字删除时框宽变窄，竖线光标随之左移，像真实退格
    box.style.left=Math.max(8,Math.min(mx-60,window.innerWidth-160))+'px';
    box.style.top =Math.max(8,Math.min(my+20,window.innerHeight-40))+'px';
    document.body.appendChild(box);
    typingBox=box;
    typedEl=box.querySelector('.ghost-typing__text');
    typed=[]; typeChars=[]; typeIndex=0; pendingItem=null;
    pendingItem=prepareItem();
    runTypedItem();
  }

  // 进入打字阶段：先平滑移动到屏幕正中
  function startTyping(){
    if(state!=='roam') return;
    state='centering';
    clearTimeout(typeTimer); typeTimer=null;
    move=null;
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
    collectTargets();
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
    move=null; centerFrom=null;
    typed=[]; typeChars=[]; typeIndex=0; pendingItem=null;
    if(state!=='idle'){
      if(cursorEl) cursorEl.classList.remove('is-typing','is-down');
      if(typingBox){ typingBox.parentNode.removeChild(typingBox); typingBox=null; typedEl=null; }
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
      takeoverMouseX=e.clientX; takeoverMouseY=e.clientY;
      takeoverStart=performance.now();
      mx=rx; my=ry;
    }else if(takeoverActive){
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

  // 每帧只做坐标插值与 transform；静止时跳过 DOM 写入
  var lastRx=NaN, lastRy=NaN, lastInfoX=NaN, lastInfoY=NaN;
  function loop(){
    if(state==='roam') updateGhost();
    else if(state==='centering') updateCentering();
    rx+=(mx-rx)*0.18;
    ry+=(my-ry)*0.18;
    if(Math.abs(rx-mx)<0.05) rx=mx;
    if(Math.abs(ry-my)<0.05) ry=my;
    if(cursorEl){
      if(rx!==lastRx || ry!==lastRy){
        cursorEl.style.transform='translate('+rx+'px,'+ry+'px)';
        lastRx=rx; lastRy=ry;
      }
      if(hasMoved){
        cursorEl.classList.add('is-ready');
        cursorEl.classList.remove('is-hidden');
      }
    }
    if(infoEl && (mx!==lastInfoX || my!==lastInfoY)){
      infoEl.style.transform='translate('+(mx+16)+'px,'+(my+16)+'px)';
      lastInfoX=mx; lastInfoY=my;
    }
    requestAnimationFrame(loop);
  }
  if(document.readyState==='loading'){
    document.addEventListener('DOMContentLoaded',ready);
  } else {
    ready();
  }
})();
