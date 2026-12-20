/* ============================================================
   MAUVOISIN — 测试版点击音效（独立模块，不修改共用文件）
   · PROJECTS 内部（项目 / CLOSE / COLS / 左右切换）→ switch8
   · ARTICLES 右侧动作（NEW ARTICLE / EDIT / OPEN / LOCK / DEL / 排序）→ switch8
   · ARTICLES 其余内部（文件夹 / 文档卡 / 阅读器 / 目录）→ switch20
   · ABOUT 桌面内容（SHEET / 便利贴 / 档案图）→ pencil（音量 = 其他点击的 80%）
   · ABOUT 其余内部（分支 / 工具条 / 侧栏 / 档案查看器）→ switch9
   · 菜单 / 大标题 / CONTACT / 视图切换 → switch38
   · 主动滚轮 / 触控板滑动（wheel）→ scroll：滑动从头播放，停则停，惯性滚动不发声，0.5 倍速
   仅 animation-lab.html 加载；编辑版 / 部署版不受影响。
   ============================================================ */
(function(global){
  'use strict';
  var VERSION = '20261220.06';
  if(global.__LAB_SFX) return;
  global.__LAB_SFX = VERSION;

  var VOL = 0.42;
  var PENCIL_MUL = 0.8;           // pencil 相对其他点击的音量比例
  var GRASS_VOL = 0.275;          // 滚动音音量：原 0.55 的 50%（源音频已归一化到同等 rms）
  var SCROLL_RATE = 0.5;          // 滚动音播放速率：0.5 倍速（时长翻倍、音调降低）
  var SOUND_SRC = {
    switch8:  'sfx/switch8.ogg',
    switch9:  'sfx/switch9.ogg',
    switch20: 'sfx/switch20.ogg',
    switch33: 'sfx/switch33.ogg',
    switch38: 'sfx/switch38.ogg',
    pencil:   'sfx/pencil.wav',
    grass:    'sfx/scroll.m4a'
  };
  function volFor(name){ return name === 'pencil' ? VOL * PENCIL_MUL : VOL; }

  var pools = {};
  Object.keys(SOUND_SRC).forEach(function(name){
    if(name === 'grass') return; // 滚动音单独管理，不进点击池
    var el = document.createElement('audio');
    el.src = SOUND_SRC[name];
    el.preload = 'auto';
    el.volume = volFor(name);
    el.style.display = 'none';
    document.body.appendChild(el);
    pools[name] = el;
  });

  var lastPlay = {};
  function play(name){
    if(!name || !pools[name]) return;
    var now = performance.now();
    if(now - (lastPlay[name] || 0) < 24) return; // 同音极短连击去重，避免爆音
    lastPlay[name] = now;
    // 克隆节点播放，快速连续点击不会互相截断。
    var el = pools[name].cloneNode(false);
    el.volume = volFor(name);
    el.style.display = 'none';
    document.body.appendChild(el);
    el.addEventListener('ended', function(){ if(el.parentNode) el.parentNode.removeChild(el); });
    var p = el.play();
    if(p && p.catch) p.catch(function(){ if(el.parentNode) el.parentNode.removeChild(el); });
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

    // ABOUT 桌面内容 → pencil；桌面上的小控件与其他 ABOUT 内部 → switch9
    if(el.closest('#view-about, .about-sidebar, .about-desk, .about-branch, .sheet, .sticky-note, .archive-viewer')){
      if(el.closest(ABOUT_WIDGET)) return 'switch9';
      if(el.closest(ABOUT_CONTENT)) return 'pencil';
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

  document.addEventListener('click', function(e){
    var el = e.target;
    if(!el || !el.closest) return;
    play(classify(el));
  }, true);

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
    classify: classify
  };
})(window);
