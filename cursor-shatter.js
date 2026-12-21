(function(){
  "use strict";
  // 版本标记：用于确认浏览器加载的是最新脚本，而不是缓存的旧文件
  window.__GHOST_VERSION = '20261221.10-ion-sfx';
  var mx=0,my=0,rx=0,ry=0,cursorEl,infoEl,hasMoved=false;

  /* ============================================================
     待机光标：静止 2 分钟 → 自由漫游（停在不同元素上模拟真实鼠标
     hover：气泡浮窗 + .gh-hover 镜像样式）→ 平滑移到屏幕中心 →
     逐字打短句。
     性能：hover 镜像只在「到达目标 / 开始移动 / 唤醒」等状态切换
     时操作 DOM，漫游途中逐帧只算坐标、不碰 DOM，避免掉帧。
     唤回：白点（.cursor__dot）与圈（.cursor__ring）拆开独立动画——
       圈 = 量子离子效果（原位破碎 → 空白 → 鼠标处拼凑，拼凑全程
            跟随实时鼠标，解决快速移动时的卡顿）；
       白点 = 抽帧瞬移（抽帧快速位移 → 消失 → 抽帧快速位移出现在
            鼠标处）。光标本身样式（白点+环外观）一律不改。
     ============================================================ */
  var IDLE_MS = Number(window.__GHOST_IDLE_MS) || 2*60*1000;
  var ROAM_MS = Number(window.__GHOST_ROAM_MS) || 3*60*1000;
  var PHRASE_MS = Number(window.__GHOST_PHRASE_MS) || 60*1000;
  var TYPO_CHANCE = typeof window.__GHOST_TYPO_CHANCE==='number' ? window.__GHOST_TYPO_CHANCE : 0.04;
  var state='idle';               // idle | roam | centering | typing
  var idleTimer=null, typeTimer=null, typeStepTimer=null, itemTimer=null;
  var move=null, pauseUntil=0, typingBox=null, typedEl=null, lastText='';
  var centerFrom=null, centerStart=0;
  // 待机唤回：圈 = 原位离子破碎 → 空白 → 鼠标处拼凑（跟随鼠标）；白点 = 抽帧瞬移
  var lastMoveEvent=null, lastMouseX=window.innerWidth/2, lastMouseY=window.innerHeight/2;
  var shatterPos=null, vanishTimer=0, assembleTimer=0;
  var ION_MS = Number(window.__GHOST_ION_MS) || 650;            // 破碎时长
  var BLANK_MS = Number(window.__GHOST_BLANK_MS) || 300;        // 纯空白期（尽量短）
  var ASSEMBLE_MS = Number(window.__GHOST_ASSEMBLE_MS) || 500;  // 拼凑时长
  // 白点抽帧瞬移：每隔一帧跳一次位置，制造抽帧感
  var TELEPORT_STEP = Number(window.__GHOST_TELEPORT_STEP) || 55; // 每步间隔 ms
  var TELEPORT_STEPS = Number(window.__GHOST_TELEPORT_STEPS) || 5; // 位移步数
  // 漫游 hover 模拟：把页面 :hover 样式镜像成 .gh-hover，只在状态切换时操作
  var lastHoverEl=null;
  // 进入漫游时，真实鼠标停留位置的命中链临时禁用指针命中，清掉原生 :hover 选中外观
  var suppressChain=[];
  // 模拟输入：逐字删除旧句 → 逐字打新句，偶尔打错后回退重打
  var pendingItem=null, typed=[], typeChars=[], typeIndex=0, typeBase=90;
  var phrases=[], targets=[];
  var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;

  /* =========================================================
     唤回离子效果（参考 codrops sketch 014）：在待机光标原位生成一个
     SVG 圆，用 feTurbulence 分形噪声 + feDisplacementMap 位移映射把
     圆扭曲成离子态，baseFrequency 从高快速回落到 0，配合半径与透明
     度变化，形成“瞬间离子化”效果。仅在唤回瞬间跑 ~700ms，结束后
     移除 DOM，不常驻循环、不读布局。
     ========================================================= */
  var ionFilterId=0;
  function injectIonCSS(){
    if(document.getElementById('ghostIonCSS')) return;
    var st=document.createElement('style');
    st.id='ghostIonCSS';
    st.textContent=[
      '.ghost-ion{position:fixed;left:0;top:0;pointer-events:none;z-index:2147483646;mix-blend-mode:difference}',
      '.ghost-ion svg{display:block;overflow:visible}',
      '.ghost-ion__inner{fill:none;stroke:#fff;stroke-width:1.6}',
      // 唤回期间单独隐藏白点 / 圈，互不影响（圈走量子、白点走抽帧瞬移）。
      // 用独立 class 而非 is-hidden：app.js 每次 mousemove 会 remove('is-hidden')。
      '.cursor.is-ring-hidden .cursor__ring{opacity:0!important}',
      '.cursor.is-dot-hidden .cursor__dot{opacity:0!important}',
      // 白点抽帧替身：外观与 .cursor__dot 一致（5px 白点），绝对定位于视口
      '.ghost-dot{position:fixed;left:0;top:0;width:5px;height:5px;background:#fff;border-radius:50%;pointer-events:none;z-index:2147483646;mix-blend-mode:difference;transform:translate(-50%,-50%);opacity:0;will-change:transform}',
      // 漫游 hover 镜像：初始关闭，进入漫游才注入规则
      '.gh-hover{}',
      // 打字 I-beam：缩小（20px 高，比外圈 28px 小一圈）+ 白色外圈描边 + 黑色实心。
      // 系统文本光标样式；脱离 difference 混合，否则黑实心会被混合掉。
      '.cursor.is-typing{mix-blend-mode:normal}',
      '.cursor.is-typing::before{display:none}',
      '.cursor.is-typing::after{content:"";position:absolute;left:0;top:0;width:14px;height:20px;background:url("data:image/svg+xml,%3Csvg%20xmlns=\'http://www.w3.org/2000/svg\'%20width=\'14\'%20height=\'20\'%20viewBox=\'0%200%2014%2020\'%3E%3Cpath%20d=\'M3.5,1L10.5,1L10.5,3.2L8,3.2L8,16.8L10.5,16.8L10.5,19L3.5,19L3.5,16.8L6,16.8L6,3.2L3.5,3.2Z\'%20fill=\'%23000\'%20stroke=\'%23fff\'%20stroke-width=\'1\'/%3E%3C/svg%3E") no-repeat center/contain;transform:translate(-50%,-50%)}'
    ].join('');
    document.head.appendChild(st);
  }
  // phase: 'break' 破碎消散（噪声强→弱，圆淡出） | 'assemble' 倒放拼凑（噪声弱→强→弱，圆淡入成形）
  // follow: 拼凑阶段每帧把圈挪到最新鼠标位置，快速移动时圈也跟着走，不会停在旧位置造成卡顿
  function makeIonBurst(x,y,phase,follow){
    injectIonCSS();
    ionFilterId++;
    var assemble = phase==='assemble';
    // 离子音效：破碎=原声正放，重组=同一音效倒放（各约 1 秒）
    try{
      var ionSfx = window.__LAB_SFX_DEBUG;
      if(ionSfx && ionSfx.play) ionSfx.play(assemble ? 'ionAssemble' : 'ionBreak');
    }catch(e){}
    var fid='ghostIonFilter'+ionFilterId;
    var box=document.createElement('div');
    box.className='ghost-ion';
    box.style.left=(x-60)+'px'; box.style.top=(y-60)+'px';
    var initFreq=assemble?(0.42*0.85).toFixed(3):'0.85';
    var initScale=assemble?(0.42*48).toFixed(1):'48';
    box.innerHTML='<svg width="120" height="120" viewBox="0 0 120 120">'+
      '<defs><filter id="'+fid+'" x="-80%" y="-80%" width="260%" height="260%">'+
      '<feTurbulence type="fractalNoise" baseFrequency="'+initFreq+'" numOctaves="1" result="warp"/>'+
      '<feDisplacementMap in="SourceGraphic" in2="warp" xChannelSelector="R" yChannelSelector="G" scale="'+initScale+'"/>'+
      '</filter></defs>'+
      '<circle class="ghost-ion__inner" cx="60" cy="60" r="15" style="filter:url(#'+fid+');opacity:'+(assemble?'0':'1')+'"/>'+
      '</svg>';
    document.body.appendChild(box);
    var inner=box.querySelector('.ghost-ion__inner');
    var turb=box.querySelector('feTurbulence');
    var disp=box.querySelector('feDisplacementMap');
    var dur=assemble?ASSEMBLE_MS:ION_MS;
    var t0=performance.now();
    function frame(now){
      var t=Math.min(1,(now-t0)/dur);
      var k=1-t;
      var back=1+2.2*Math.pow(k-1,3)+1.2*Math.pow(k-1,2); // easeOutBack 近似
      if(follow){
        // 拼凑全程跟随实时鼠标：圈不会卡在唤回瞬间的位置
        box.style.left=(lastMouseX-60)+'px';
        box.style.top=(lastMouseY-60)+'px';
      }
      if(assemble){
        // 倒放拼凑：噪声从高回落到 0（离子聚拢成完整圆），幅度减半使离子更少
        var amp=0.42;
        turb.setAttribute('baseFrequency',(amp*0.85*Math.max(0,back)).toFixed(3));
        disp.setAttribute('scale',(amp*48*Math.max(0,back)).toFixed(1));
        inner.setAttribute('r',(15+5*Math.sin(Math.PI*t)).toFixed(1));
        inner.style.opacity=Math.min(1,t*2.2).toFixed(2);   // 快速淡入
      }else{
        // 破碎：噪声从 0.85 用 back 回落至 0，圆淡出
        turb.setAttribute('baseFrequency',(0.85*Math.max(0,back)).toFixed(3));
        disp.setAttribute('scale',(48*Math.max(0,back)).toFixed(1));
        inner.setAttribute('r',(15+9*Math.sin(Math.PI*t)).toFixed(1));
        inner.style.opacity=(1-t*0.9).toFixed(2);
      }
      if(t<1) requestAnimationFrame(frame);
      else if(box.parentNode) box.parentNode.removeChild(box);
    }
    requestAnimationFrame(frame);
  }

  // 白点抽帧瞬移：在 from→to 之间按固定间隔「跳步」到离散位置，制造抽帧感，
  // 而不是逐帧平滑插值。follow=true 时每步把目标刷新为最新鼠标（更灵活、跟手）。
  function teleportDot(fromX,fromY,toX,toY,follow,onDone){
    injectIonCSS();
    var dot=document.createElement('div');
    dot.className='ghost-dot';
    document.body.appendChild(dot);
    var i=0;
    function place(x,y){
      dot.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px) translate(-50%,-50%)';
      dot.style.opacity='1';
    }
    function step(){
      var tx=follow?lastMouseX:toX, ty=follow?lastMouseY:toY;
      if(i>=TELEPORT_STEPS){
        place(tx,ty);                       // 最后一步精确落在目标
        setTimeout(function(){
          if(dot.parentNode) dot.parentNode.removeChild(dot);
          if(onDone) onDone();
        }, TELEPORT_STEP);
        return;
      }
      var k=(i+1)/TELEPORT_STEPS;
      // 中间步带轻微随机抖动，强化「抽帧/瞬移」而非平滑滑行
      var jitter=(i<TELEPORT_STEPS-1)?9:0;
      var x=fromX+(tx-fromX)*k+(Math.random()*2-1)*jitter;
      var y=fromY+(ty-fromY)*k+(Math.random()*2-1)*jitter;
      place(x,y);
      i++;
      setTimeout(step,TELEPORT_STEP);
    }
    step();
  }

  // 触发唤回：圈（量子）与白点（抽帧瞬移）并行
  //   圈：原位离子破碎 → 空白 → 鼠标处离子拼凑（跟随鼠标）
  //   白点：从原位抽帧快速位移后消失 → 鼠标处抽帧快速位移出现
  function triggerIon(){
    shatterPos=shatterPos||{x:rx,y:ry};
    // —— 圈：量子破碎，隐藏真实圈，由离子替身展示 ——
    makeIonBurst(shatterPos.x,shatterPos.y,'break',false);
    if(cursorEl) cursorEl.classList.add('is-ring-hidden');
    // —— 白点：从原位抽帧快速位移后消失，隐藏真实白点 ——
    teleportDot(shatterPos.x,shatterPos.y,
      shatterPos.x+(Math.random()*70-35), shatterPos.y+(Math.random()*70-35),false,null);
    if(cursorEl) cursorEl.classList.add('is-dot-hidden');
    clearTimeout(vanishTimer); clearTimeout(assembleTimer);
    vanishTimer=setTimeout(function(){
      vanishTimer=0;
      rx=mx=lastMouseX; ry=my=lastMouseY;
      // —— 圈：鼠标处倒放拼凑，全程跟随实时鼠标 ——
      makeIonBurst(lastMouseX,lastMouseY,'assemble',true);
      // —— 白点：落定后先在鼠标处抽帧出现，再交回真实白点 ——
      teleportDot(lastMouseX,lastMouseY,lastMouseX,lastMouseY,true,function(){
        if(cursorEl) cursorEl.classList.remove('is-dot-hidden');
      });
      assembleTimer=setTimeout(function(){
        assembleTimer=0;
        rx=mx=lastMouseX; ry=my=lastMouseY;
        if(cursorEl) cursorEl.classList.remove('is-ring-hidden','is-dot-hidden');
      }, ASSEMBLE_MS);
    }, ION_MS+BLANK_MS);
  }

  function ready(){
    cursorEl=document.getElementById('cursor');
    infoEl=document.getElementById('cursorInfo');
    if(cursorEl){
      cursorEl.classList.add('is-ready');
      cursorEl.classList.remove('is-hidden');
    }
    rx=mx;ry=my;
    injectIonCSS();   // 注入打字光标描边样式 + 唤回替身样式（不影响默认白点/环外观）
    if(!coarse){ buildGhostHoverStyle(); scheduleIdle(); }
    loop();
  }

  /* =========================================================
     漫游 hover 模拟：把页面已有的 :hover 样式复制成 .gh-hover 镜像，
     合成 mouseover 不会触发 CSS :hover，所以给虚拟光标下方的元素
     及祖先加同名类来复现完全相同的交互外观（气泡浮窗等由 app.js
     的 mouseover 监听负责）。为性能，只在「到达目标 / 开始移动 /
     唤醒 / 进入打字」等状态切换时操作 DOM，漫游途中逐帧不碰 DOM。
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
  // 光标开始游走：断开真实鼠标停留位置的命中链，原生 :hover 选中外观随之消失。
  // 必须从命中元素往上到 body 全部禁用——只断开最深层，祖先仍会因 :hover 保持选中。
  function suppressRealMouseHover(){
    restoreRealMouseHover();
    var el=document.elementFromPoint(lastMouseX,lastMouseY);
    if(!el || el===document.documentElement) return;
    var n=el;
    // 到 body 为止（不含 body）：body 若禁用会让整页失去命中，破坏漫游 hover 的 elementFromPoint
    while(n && n.nodeType===1 && n!==document.body && n!==document.documentElement){
      suppressChain.push({el:n, pe:n.style.pointerEvents});
      n.style.pointerEvents='none';
      n=n.parentElement;
    }
  }
  function restoreRealMouseHover(){
    for(var i=0;i<suppressChain.length;i++){
      suppressChain[i].el.style.pointerEvents=suppressChain[i].pe;
    }
    suppressChain=[];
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
        // 到达目标：只在此刻应用一次 hover 镜像（含气泡浮窗），漫游途中不碰 DOM
        applyHover(mx,my);
      }else{
        var e = t<0.5 ? 2*t*t : 1-Math.pow(-2*t+2,2)/2;
        mx=move.from.x+(move.to.x-move.from.x)*e;
        my=move.from.y+(move.to.y-move.from.y)*e;
        // 开始移动：清除上一次停留的 hover（只在状态切换时清一次）
        if(lastHoverEl) clearHover(true);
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
    clearHover(true);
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
    // 光标开始游走：清掉真实鼠标停留位置的项目选中效果（气泡浮窗 / is-hover），
    // 模拟“鼠标已移走”，避免出现两个选中点。
    if(cursorEl) cursorEl.classList.remove('is-hover','is-down');
    if(infoEl) infoEl.classList.remove('is-visible');
    document.body.dispatchEvent(new MouseEvent('mouseover',{bubbles:true,clientX:mx,clientY:my,view:window}));
    suppressRealMouseHover();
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
      clearHover(true);
      restoreRealMouseHover();
      if(cursorEl) cursorEl.classList.remove('is-typing','is-down');
      if(typingBox){ typingBox.parentNode.removeChild(typingBox); typingBox=null; typedEl=null; }
      state='idle';
      // 待机唤回：圈（量子）与白点（抽帧瞬移）并行回归鼠标
      shatterPos={x:rx,y:ry};
      triggerIon();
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
    lastMouseX=e.clientX; lastMouseY=e.clientY;
    activity();
    // 无缓慢接管：光标位置直接跟随鼠标，rx/ry 只做单帧 0.18 缓动（和平时一致）
    mx=e.clientX; my=e.clientY;
    if(cursorEl){
      cursorEl.classList.add('is-ready');
      // 常规 is-hidden 恢复（唤回期间白点/圈各自用独立 class 隐藏，不受此处影响）
      if(!vanishTimer) cursorEl.classList.remove('is-hidden');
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
        if(!vanishTimer) cursorEl.classList.remove('is-hidden');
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
