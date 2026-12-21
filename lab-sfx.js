/* ============================================================
   MAUVOISIN — 测试版点击音效（独立模块，不修改共用文件）
   · PROJECTS 内部（项目 / CLOSE / COLS / 左右切换）→ switch8
   · ARTICLES 右侧动作（NEW ARTICLE / EDIT / OPEN / LOCK / DEL / 排序）→ switch8
   · ARTICLES 其余内部（文件夹 / 文档卡 / 阅读器 / 目录）→ switch20
   · ABOUT 桌面点击（SHEET / 便利贴 / 档案图）→ switch6 + tear1~5 撕裂短碎声共 6 个音效随机（不连续重复）
   · ABOUT 桌面拖拽放下（移动过的纸张）→ place_card：更慢、更闷、更低（低通+降速）
   · ABOUT 桌面拿起（mousedown）→ 无声
   · ABOUT 其余内部（分支 / 工具条 / 侧栏 / 档案查看器）→ switch9
   · 菜单 / 大标题 / CONTACT / 视图切换 → switch38
   · 主动滚轮 / 触控板滑动（wheel）→ scroll：滑动从头播放，停则停，惯性滚动不发声，0.5 倍速
   仅 animation-lab.html 加载；编辑版 / 部署版不受影响。
   ============================================================ */
(function(global){
  'use strict';
  var VERSION = '20261221.03';
  if(global.__LAB_SFX) return;
  global.__LAB_SFX = VERSION;

  var VOL = 0.42;
  var PENCIL_MUL = 0.8;           // 保留兼容（旧 pencil 已不再用于桌面点击）
  var GRASS_VOL = 0.275;          // 滚动音音量：原 0.55 的 50%（源音频已归一化到同等 rms）
  var SCROLL_RATE = 0.5;          // 滚动音播放速率：0.5 倍速（时长翻倍、音调降低）
  var SOUND_SRC = {
    switch8:  'sfx/switch8.ogg',
    switch9:  'sfx/switch9.ogg',
    switch20: 'sfx/switch20.ogg',
    switch33: 'sfx/switch33.ogg',
    switch38: 'sfx/switch38.ogg',
    switch6:  'sfx/switch6.ogg',
    tear1:    'sfx/tear1.wav',
    tear2:    'sfx/tear2.wav',
    tear3:    'sfx/tear3.wav',
    tear4:    'sfx/tear4.wav',
    tear5:    'sfx/tear5.wav',
    pencil:   'sfx/pencil.wav',
    grass:    'sfx/scroll.m4a',
    ionBreak:    'sfx/ion_break.wav?v=20261221.02',     // 离子破碎：scrapeelec 升调 4 半音，约 1 秒
    ionAssemble: 'sfx/ion_assemble.wav?v=20261221.02'  // 离子重组：同一音效倒放+升调，约 1 秒
  };
  function volFor(name){ return name === 'pencil' ? VOL * PENCIL_MUL : VOL; }

  /* ABOUT 桌面点击：switch6 + 5 份撕裂短碎声（tear1~5）共 6 个音效随机。
     从池中随机取，但避免与上一次相同（除非池只剩一个），保证连续点击不重复、更丰富。 */
  var DESK_CLICK_POOL = ['switch6', 'tear1', 'tear2', 'tear3', 'tear4', 'tear5'];
  var deskClickLast = null;
  function deskClickSound(){
    var pool = DESK_CLICK_POOL;
    var pick;
    if(pool.length === 1){
      pick = pool[0];
    } else {
      do {
        pick = pool[Math.floor(Math.random() * pool.length)];
      } while(pick === deskClickLast);
    }
    deskClickLast = pick;
    return pick;
  }

  var ION_POOL_SIZE = 4;
  var pools = {};
  var poolIdx = {};
  Object.keys(SOUND_SRC).forEach(function(name){
    if(name === 'grass') return; // 滚动音单独管理，不进点击池
    // 只有离子唤回音需要零等待：启动时预建 4 个已预加载节点轮换。
    // 其它点击音保持单节点 + 克隆，避免一次开几十个 audio 抢占缓冲。
    var count = (name === 'ionBreak' || name === 'ionAssemble') ? ION_POOL_SIZE : 1;
    var arr = [];
    for(var i = 0; i < count; i++){
      var el = document.createElement('audio');
      el.src = SOUND_SRC[name];
      el.preload = 'auto';
      el.volume = volFor(name);
      el.style.display = 'none';
      document.body.appendChild(el);
      arr.push(el);
    }
    pools[name] = arr;
    poolIdx[name] = 0;
  });

  // 离子唤回音走 Web Audio：启动时就 fetch + decode 成 AudioBuffer，
  // 唤回时直接 start()，完全避开 <audio> 的重新取数据/解码延迟。
  var ionCtx = null;
  var ionBuffers = {};
  function ensureIonAudio(){
    if(ionCtx) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if(!AC || typeof fetch !== 'function') return;
    try { ionCtx = new AC(); } catch (e) { return; }
    ['ionBreak', 'ionAssemble'].forEach(function(name){
      fetch(SOUND_SRC[name]).then(function(r){ return r.arrayBuffer(); })
        .then(function(buf){ return ionCtx.decodeAudioData(buf); })
        .then(function(decoded){ ionBuffers[name] = decoded; })
        .catch(function(){});
    });
    var unlock = function(){ if(ionCtx && ionCtx.state === 'suspended') ionCtx.resume(); };
    ['pointerdown', 'keydown', 'touchstart'].forEach(function(ev){
      window.addEventListener(ev, unlock, { passive: true });
    });
  }
  function playIon(name){
    ensureIonAudio();
    if(!ionCtx || !ionBuffers[name]) return false;
    if(ionCtx.state === 'suspended') ionCtx.resume();
    try {
      var src = ionCtx.createBufferSource();
      src.buffer = ionBuffers[name];
      var gain = ionCtx.createGain();
      gain.gain.value = volFor(name);
      src.connect(gain);
      gain.connect(ionCtx.destination);
      src.start(0);
      return true;
    } catch (e) { return false; }
  }
  ensureIonAudio();

  var lastPlay = {};
  function play(name){
    if(!name || !pools[name]) return;
    var now = performance.now();
    if(now - (lastPlay[name] || 0) < 24) return; // 同音极短连击去重，避免爆音
    lastPlay[name] = now;
    if((name === 'ionBreak' || name === 'ionAssemble') && playIon(name)) return;
    var arr = pools[name];
    if(arr.length === 1){
      // 原行为：克隆节点，快速连点不会互相截断。
      var el = arr[0].cloneNode(false);
      el.volume = volFor(name);
      el.style.display = 'none';
      document.body.appendChild(el);
      el.addEventListener('ended', function(){ if(el.parentNode) el.parentNode.removeChild(el); });
      var p = el.play();
      if(p && p.catch) p.catch(function(){ if(el.parentNode) el.parentNode.removeChild(el); });
      return;
    }
    // 离子音：复用预加载节点，不再临时取数据/解码。
    var ion = arr[poolIdx[name] % arr.length];
    poolIdx[name] = (poolIdx[name] + 1) % arr.length;
    try { ion.pause(); ion.currentTime = 0; } catch (_) {}
    ion.volume = volFor(name);
    var p2 = ion.play();
    if(p2 && p2.catch) p2.catch(function(){});
  }

  var INTERACTIVE = [
    'button', 'a', 'input', 'select', 'textarea', '[onclick]',
    '.gallery__item', '.cols-btn', '.filter-tag', '.filterbar__reset',
    '.viewer__close', '.viewer__nav', '.viewer__media',
    '.article-folder', '.doc-card', '.article-reader__back', '.article-toc a',
    '.articles-list__add', '.articles-list__forward-edit', '.doc-card__action',
    '.article-order-grip__step', '.article-reader__btn',
    '.about-branch', '.sheet', '.sticky-note', '.archive-viewer__bar button',
    '.header__logo', '.header__nav-item', '.header__contact', '.header__toggle',
    '.admin-btn', '.folder-chip'
  ].join(',');

  function activeView(){
    var v = document.querySelector('.view.is-active');
    return v ? v.id : '';
  }

  // ARTICLES 视图右侧的动作按钮 → switch8
  var ARTICLE_ACTION = [
    '.articles-list__add', '.articles-list__forward-edit', '.doc-card__action',
    '.article-order-grip__step', '.article-reader__btn'
  ].join(',');
  // ABOUT 桌面上的内容 → pencil
  var ABOUT_CONTENT = ['.sheet', '.sticky-note', '#archiveViewerImg'].join(',');
  // 桌面内容上的小控制按钮归为 ABOUT 内部 → switch9
  var ABOUT_WIDGET = ['.sheet-btn', '.sheet__bind', '.sheet__quick-bar'].join(',');

  function classify(el){
    // 播放器与音效开关本身不发声
    if(el.closest('#np, #sfxBtn')) return null;
    if(!el.closest(INTERACTIVE)) return null;

    // 菜单 / 大标题 / CONTACT / 全局 header 操作
    if(el.closest('.header__logo, .header__nav-item, .header__contact, .header__toggle, .header__meta')){
      return 'switch38';
    }

    // PROJECTS 内部：项目、关闭、列数、左右切换、筛选/排序
    if(el.closest('#viewer, .viewer, .gallery__item, .cols-btn, #filterbar, .filterbar__reset, .filter-tag')){
      return 'switch8';
    }

    // ARTICLES 右侧动作按钮 → switch8；其余 ARTICLES 内部 → switch20
    if(el.closest('#articleReader, .article-reader, #view-articles, .articles-sidebar, .articles-content, .article-toc')){
      if(el.closest(ARTICLE_ACTION)) return 'switch8';
      return 'switch20';
    }

    // ABOUT 桌面内容 → switch6/tear 交替随机；桌面上的小控件与其他 ABOUT 内部 → switch9
    if(el.closest('#view-about, .about-sidebar, .about-desk, .about-branch, .sheet, .sticky-note, .archive-viewer')){
      if(el.closest(ABOUT_WIDGET)) return 'switch9';
      if(el.closest(ABOUT_CONTENT)) return deskClickSound();
      return 'switch9';
    }

    // 弹窗：CONTACT 用大音效，其余按当前视图归属
    if(el.closest('#modal')){
      var titleEl = document.getElementById('modalTitle');
      var title = titleEl ? titleEl.textContent.trim().toUpperCase() : '';
      if(title === 'CONTACT') return 'switch38';
    }
    var view = activeView();
    if(view === 'view-projects') return 'switch8';
    if(view === 'view-articles') return 'switch20';
    if(view === 'view-about') return 'switch9';
    return 'switch38';
  }

  /* 抑制标志：拖拽放下后紧随的 click 不再发声（避免放下时同时响点击音）。 */
  var suppressClickUntil = 0;

  document.addEventListener('click', function(e){
    if(performance.now() < suppressClickUntil) return;
    var el = e.target;
    if(!el || !el.closest) return;
    play(classify(el));
  }, true);

  /* ---------- ABOUT 桌面拖拽：拿起无声，放下播 place_card（更慢更闷更低） ----------
     桌面纸张由 .sheet / .sticky-note 表示，拖拽由 app.js 的 mousedown→mousemove→mouseup
     驱动（判定阈值 4px）。这里只"旁听"指针位移，不干预拖拽本身：
     · mousedown 落在桌面内容上 → 记录起点（不发声）
     · mouseup 时位移 > 4px → 视作放下 → 低通+降速播放 place_card，并抑制随后的 click
     · 位移 <= 4px → 保持原点击音（由上面的 click 委托处理） */
  var DESK_CONTENT = ['.sheet', '.sticky-note', '#archiveViewerImg'].join(',');
  var dragStart = null;
  document.addEventListener('mousedown', function(e){
    if(e.button !== 0) return;
    var el = e.target;
    if(!el || !el.closest) return;
    // 桌面内容上的小控制按钮不参与纸张拖拽
    if(el.closest('.sheet-btn, .sheet__bind, .sheet__quick-bar, .header__meta')) return;
    if(!el.closest(DESK_CONTENT)) return;
    dragStart = { x: e.clientX, y: e.clientY };
  }, true);

  document.addEventListener('mouseup', function(e){
    if(!dragStart) return;
    var moved = Math.hypot(e.clientX - dragStart.x, e.clientY - dragStart.y);
    dragStart = null;
    if(moved <= 4) return;                 // 纯点击，交给 click 委托
    suppressClickUntil = performance.now() + 120;
    playDrop();
  }, true);

  /* place_card 落桌音：Web Audio 低通 + 降速，听感更慢、更闷、更低。 */
  var dropCtx = null, dropBuf = null, dropLoading = false;
  var DROP_RATE = 0.7;          // 降速：时长变长、音调变低
  var DROP_LP = 900;            // 低通截止：闷
  function ensureDropBuf(){
    if(dropBuf || dropLoading) return;
    dropLoading = true;
    try{
      dropCtx = dropCtx || new (global.AudioContext || global.webkitAudioContext)();
      var req = new XMLHttpRequest();
      req.open('GET', 'sfx/place_card.mp3', true);
      req.responseType = 'arraybuffer';
      req.onload = function(){
        if(req.status === 200 || req.status === 0){
          dropCtx.decodeAudioData(req.response, function(decoded){ dropBuf = decoded; }, function(){});
        }
      };
      req.send();
    }catch(e){}
  }
  function playDrop(){
    ensureDropBuf();
    if(!dropCtx || !dropBuf) return;       // 首次尚未解码完成则忽略这一次
    if(dropCtx.state === 'suspended'){ try{ dropCtx.resume(); }catch(e){} }
    var src = dropCtx.createBufferSource();
    src.buffer = dropBuf;
    src.playbackRate.value = DROP_RATE;
    var lp = dropCtx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = DROP_LP;
    lp.Q.value = 0.6;
    var g = dropCtx.createGain();
    g.gain.value = VOL;
    src.connect(lp); lp.connect(g); g.connect(dropCtx.destination);
    src.start(0);
  }

  /* ---------- 滚动环境音：只在主动滚轮/触控板滑动时发声，惯性滚动不发声 ----------
     只监听 wheel（真实输入），不监听 scroll —— 站点的惯性滚动会连发 scroll 事件。
     macOS 触控板在手指离开后仍会持续发 wheel 事件（delta 逐帧衰减的惯性尾段），
     所以不能只靠「140ms 无 wheel 即停」；这里额外做 delta 衰减检测：
     delta 连续递减并跌到本次峰值的 35% 以下 → 判定手指已离开 → 立即停声并锁定，
     惯性事件不再续命；直到出现明显抬升的新 delta（新的主动推动）才解锁重新发声。
     一次主动滑动 = 一次 gesture：从头播放不循环、连续 wheel 不重播。
     以 SCROLL_RATE 倍速播放（0.5 倍速时约 8.6s 播完）。 */
  var grassEl = null, grassGesture = false, grassStopTimer = 0;
  var wheelDeltas = [], inertiaLocked = false, inertiaIdleTimer = 0;
  function initGrass(){
    if(grassEl) return;
    grassEl = document.createElement('audio');
    grassEl.id = 'npGrass';
    grassEl.src = SOUND_SRC.grass;
    grassEl.preload = 'auto';
    grassEl.loop = false;
    grassEl.volume = GRASS_VOL;
    grassEl.playbackRate = SCROLL_RATE;
    grassEl.style.display = 'none';
    document.body.appendChild(grassEl);
  }
  function grassSilence(){
    grassGesture = false;
    if(grassEl){ grassEl.pause(); try { grassEl.currentTime = 0; } catch(e){} }
  }
  function grassTouch(e){
    initGrass();
    var d = Math.abs(e.deltaY || e.deltaX || 0);
    if(d <= 0) return;
    var prev = wheelDeltas.length ? wheelDeltas[wheelDeltas.length-1] : 0;

    // 惯性锁定中：忽略衰减事件，不发声也不续命；明显抬升视为新的主动推动 → 解锁
    if(inertiaLocked){
      if(d > prev * 1.8 && d > 2){
        inertiaLocked = false;
        wheelDeltas = [];
        if(inertiaIdleTimer){ clearTimeout(inertiaIdleTimer); inertiaIdleTimer = 0; }
      } else {
        wheelDeltas.push(d);
        if(wheelDeltas.length > 8) wheelDeltas.shift();
        if(inertiaIdleTimer) clearTimeout(inertiaIdleTimer);
        inertiaIdleTimer = setTimeout(function(){
          inertiaIdleTimer = 0; inertiaLocked = false; wheelDeltas = [];
        }, 300);
        return;
      }
    }

    // 主动滑动中：检测 delta 连续递减并跌破峰值 → 判定进入惯性尾段
    if(!inertiaLocked && wheelDeltas.length >= 3){
      var peak = Math.max.apply(null, wheelDeltas);
      var t = wheelDeltas.slice(-3);
      if(t[0] > t[1] && t[1] > t[2] && d < t[2] && d < peak * 0.35){
        inertiaLocked = true;
        grassSilence();
        if(grassStopTimer){ clearTimeout(grassStopTimer); grassStopTimer = 0; }
        wheelDeltas.push(d);
        return;
      }
    }

    wheelDeltas.push(d);
    if(wheelDeltas.length > 8) wheelDeltas.shift();

    if(!grassGesture){
      grassGesture = true;
      try { grassEl.currentTime = 0; } catch(e){}
      grassEl.playbackRate = SCROLL_RATE; // load 后重置一次，确保倍速生效
      var p = grassEl.play();
      if(p && p.catch) p.catch(function(){});
    }
    if(grassStopTimer) clearTimeout(grassStopTimer);
    grassStopTimer = setTimeout(function(){
      grassStopTimer = 0;
      wheelDeltas = [];
      grassSilence();
    }, 140);
  }
  window.addEventListener('wheel', grassTouch, { passive:true });

  global.__LAB_SFX_DEBUG = {
    version: VERSION,
    volume: function(v){
      if(typeof v === 'number'){ VOL = Math.max(0, Math.min(1, v)); }
      return VOL;
    },
    pencilVolume: function(v){
      if(typeof v === 'number'){ PENCIL_MUL = Math.max(0, Math.min(1, v)); }
      return PENCIL_MUL;
    },
    grassVolume: function(v){
      if(typeof v === 'number'){
        GRASS_VOL = Math.max(0, Math.min(1, v));
        if(grassEl) grassEl.volume = GRASS_VOL;
      }
      return GRASS_VOL;
    },
    grassRate: function(v){
      if(typeof v === 'number'){
        SCROLL_RATE = Math.max(0.25, Math.min(4, v));
        if(grassEl) grassEl.playbackRate = SCROLL_RATE;
      }
      return SCROLL_RATE;
    },
    grass: function(){
      return grassEl ? {
        paused: grassEl.paused, currentTime: Math.round(grassEl.currentTime*100)/100,
        volume: grassEl.volume, rate: grassEl.playbackRate, gesture: grassGesture,
        inertia: inertiaLocked, src: grassEl.getAttribute('src')
      } : null;
    },
    play: play,
    classify: classify,
    deskClickSound: deskClickSound,
    dropRate: function(v){
      if(typeof v === 'number') DROP_RATE = Math.max(0.25, Math.min(4, v));
      return DROP_RATE;
    },
    dropLP: function(v){
      if(typeof v === 'number') DROP_LP = Math.max(100, Math.min(8000, v));
      return DROP_LP;
    },
    playDrop: playDrop,
    dropReady: function(){ return !!dropBuf; }
  };
})(window);
