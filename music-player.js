/* ============================================================
   MAUVOISIN — 页脚 Now Playing 音乐播放器（测试版独立模块）
   · vinyl 风格双波浪线 + 橙色进度点 + 竖线
   · 网站 monospace 大字距风格显示 专辑 / 曲目 / 时长 / 进度
   · 默认在 City Slacker 专辑内随机循环，手动切换才换到 All That Jazz
   · 可手动暂停 / 继续；暂停时波形一起冻结
   · 随机防重复三策略：round（整轮无重复，默认）/ cooldown（排除最近 4 首）/ weighted（近期降权）
   · 进入 articles 视图时切到离线预处理的水下音源（music/uw/，低通+混响+中频凹陷+失谐飘忽），
     离开切回原声；双 audio 元素音量交叉淡入淡出，进度/播放状态无缝衔接，无卡顿跳帧
   · articles 不再叠加任何环境声，暂停音乐时完全安静
   · 水下音源是真实音频文件，本地 file:// 与部署 http(s) 效果一致
   · http(s) 下双波浪线由 AnalyserNode 实时驱动：音量→振幅，频谱质心→波数
   · file:// 下浏览器禁止读取媒体数据，波形用时间包络模拟
   不修改任何共用文件；用自带的双 audio 元素，不占用 app.js 的 #audioEl
   ============================================================ */
(function(global){
  'use strict';
  var VERSION = '20261220.18';
  if(global.__MUSIC_PLAYER) return;
  global.__MUSIC_PLAYER = VERSION;

  /* ---------- 专辑数据（显示名 / 文件名 / 秒数） ---------- */
  var ALBUMS = [
    { id:'city', name:'CITY SLACKER', tracks:[
      ['BUSKING IN THE SUNLIGHT',      '01 HoliznaCC0 - Busking In the SunLight.mp3', 263],
      ['BUS STOP',                     '02 HoliznaCC0 - Bus Stop.mp3',                 196],
      ['BUSTED AC UNIT',               '03 HoliznaCC0 - Busted AC Unit.mp3',           152],
      ['NOWHERE TO BE, NOTHING TO DO', '04 HoliznaCC0 - Nowhere To Be, Nothing To Do.mp3', 218],
      ['HOOPTIE WITH THE WINDOWS DOWN','05 HoliznaCC0 - Hooptie With The Windows Down.mp3', 234],
      ['FRESH FIT',                    '06 HoliznaCC0 - Fresh Fit.mp3',                163],
      ['DAY TRIPS',                    '07 HoliznaCC0 - Day Trips.mp3',                184],
      ['ENDLESS GRIND',                '08 HoliznaCC0 - Endless Grind.mp3',            236],
      ['SKY SCRAPERS',                 '09 HoliznaCC0 - Sky Scrapers.mp3',             138],
      ['ON FOOT',                      '10 HoliznaCC0 - On Foot.mp3',                  116],
      ['MOVING FORWARD',               '11 HoliznaCC0 - Moving Forward.mp3',           129],
      ['STUDIO APARTMENT',             '12 HoliznaCC0 - Studio Apartment.mp3',         197]
    ]},
    { id:'jazz', name:'ALL THAT JAZZ', tracks:[
      ['CRIS',              '01 Art Flower - Art Flower - Cris.mp3',             289],
      ['BURNER HIP HOP',    '02 Art Flower - Art Flower - Burner Hip Hop.mp3',   395],
      ['ANOTHER LIFE',      '03 Art Flower - Art Flower - Another Life.mp3',     453],
      ['DANCING BEE',       '04 Art Flower - Art Flower - Dancing Bee.mp3',      189],
      ['FIND YOURS DREAMS', '05 Art Flower - Art Flower - Find Yours Dreams.mp3',294],
      ['DARK ANGEL',        '06 Art Flower - Art Flower - Dark Angel.mp3',       279],
      ['DAISY FLOWER',      '07 Art Flower - Art Flower - Daisy Flower.mp3',     189],
      ['DISTO DANCE',       '08 Art Flower - Art Flower - Disto Dance.mp3',      320],
      ['FLOWER POWER',      '09 Art Flower - Art Flower - Flower Power.mp3',     260]
    ]}
  ];

  var albumIdx = 0, cursor = 0, started = false, unlocked = false;
  var shuffleMode = 'round';      // round | cooldown | weighted
  var playedRound = {}, recent = [];
  var ac = null, src = null, srcAlt = null, lowpass = null, dry = null, wet = null, verb = null;
  var nativeOnly = location.protocol === 'file:';
  var analyser = null, timeBuf = null, freqBuf = null;
  var waveRAF = 0, wavePhase = 0, waveAmp = 1.4, waveCycles = 8;
  var lastRms = 0, lastCentroid = 0.35;
  var underwater = false;
  var uwSrc = null;               // 当前 audible 音源是否为水下版
  var fadeRAF = 0, fadeTimer = 0; // 交叉淡入淡出
  var crossfadeToken = 0;         // 每次切源/取消使旧的异步回调失效，避免快速连点误停新音源
  var FADE_MS = 520;
  var MASTER_VOL = 0.7;           // 整体音量上限：调小约 30%，交叉淡入淡出也按此比例缩放

  /* ---------- 自建双 audio（不碰 app.js 的 #audioEl） ----------
     audio / audioAlt 交替承担 audible 音源；切源时新音源先加载并 seek 到同一进度，
     再与旧音源做音量交叉淡入淡出，全程不 interrupt 播放，避免卡顿跳帧。 */
  function makeAudio(id){
    var el = document.createElement('audio');
    el.id = id;
    el.preload = 'auto';
    el.muted = false;
    el.volume = MASTER_VOL;
    el.style.display = 'none';
    document.body.appendChild(el);
    return el;
  }
  var audio = makeAudio('npAudio');
  var audioAlt = makeAudio('npAudioAlt');
  var activeAudio = audio, otherAudio = audioAlt;

  /* ---------- 样式 ---------- */
  function injectStyle(){
    if(document.getElementById('np-style')) return;
    var st = document.createElement('style');
    st.id = 'np-style';
    st.textContent =
      '.gallery__foot{display:flex;justify-content:space-between;align-items:center;gap:16px}'+
      '.gallery__foot>span:first-child{position:relative;z-index:1;flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
      '#footCount{position:relative;z-index:1;flex:0 0 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
      '#np{position:relative;z-index:2;flex:0 0 auto}'+
      '#cursorInfo .np-long{max-width:320px;white-space:normal;background:var(--surface);color:var(--fg);'+
        'border:1px solid var(--line-2);padding:8px 10px;font-size:11px;line-height:1.5;'+
        'letter-spacing:.02em;text-transform:none}'+
      '.np{display:flex;align-items:center;justify-content:center;gap:9px;flex:0 0 auto;'+
        'font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;'+
        'font-size:9px;letter-spacing:.16em;color:var(--fg-dim);white-space:nowrap}'+
      '.np__album{cursor:pointer;color:var(--fg);text-transform:uppercase;transition:opacity .2s}'+
      '.np__album:hover{opacity:.6}'+
      '.np__sep{opacity:.42}'+
      '.np__title{max-width:250px;overflow:hidden;text-overflow:ellipsis;text-transform:uppercase}'+
      '.np__wave{display:block;width:176px;height:22px;flex:0 0 auto;cursor:pointer;'+
        'background:var(--bg);border-radius:4px;overflow:hidden;'+
        'transition:background .2s,filter .6s,opacity .6s,transform .18s var(--ease)}'+
      '.np__wave:hover{background:var(--surface)}'+
      '.np__wave svg{display:block;width:100%;height:100%}'+
      '.np__wl{fill:none;stroke:#b9b6ae;stroke-width:.9}'+
      '.np__ln{stroke:#7c5330;stroke-width:.8}'+
      '.np__dt{fill:#ffb04a;transition:fill .6s}'+
      '.np__time{min-width:86px;text-align:center;font-variant-numeric:tabular-nums}'+
      '.np__ctrl{display:inline-block;width:16px;text-align:center;cursor:pointer;color:var(--fg);'+
        'padding:0;user-select:none;transition:opacity .2s}'+
      '.np__ctrl:hover{opacity:.6}'+
      '.np.is-underwater .np__wave{filter:blur(1px);opacity:.62}'+
      '.np.is-underwater .np__dt{fill:#8fc3c9}'+
      '@media(max-width:768px){.gallery__foot{flex-wrap:wrap;justify-content:center;gap:5px 12px}'+
        '.gallery__foot>span:first-child{flex-basis:100%}'+
        '.np{gap:6px;font-size:8px;letter-spacing:.1em}'+
        '.np__wave{width:104px;height:18px}.np__title{max-width:96px}'+
        '.np__time{min-width:74px}.np__sep{display:none}}'+
      '@media(max-width:560px){.np__title{display:none}.np__wave{width:88px}}';
    document.head.appendChild(st);
  }

  /* ---------- 构建 UI 并插入页脚中段 ---------- */
  function wavePath(base, amp, phase, cycles){
    var d = '', n = 60;
    for(var i=0;i<=n;i++){
      var x = i*200/n;
      var y = base + Math.sin(i/n*Math.PI*cycles + phase)*amp;
      d += (i?' L':'M') + x.toFixed(1) + ' ' + y.toFixed(1);
    }
    return d;
  }

  var np, albumBtn, titleEl, waveEl, lineEl, dotEl, timeEl, ctrlBtn, nextBtn, w1El, w2El;
  function buildUI(){
    var foot = document.querySelector('.gallery__foot');
    if(!foot || document.getElementById('np')) return;
    np = document.createElement('div');
    np.className = 'np';
    np.id = 'np';
    np.innerHTML =
      '<span class="np__album" id="npAlbum" title="Switch album">♫ ' + ALBUMS[albumIdx].name + ' ⇄</span>' +
      '<span class="np__sep">|</span>' +
      '<span class="np__title" id="npTitle"></span>' +
      '<span class="np__sep">|</span>' +
      '<span class="np__wave" id="npWave" title="Seek">' +
        '<svg viewBox="0 0 200 24" preserveAspectRatio="none">' +
          '<path class="np__wl" id="npW1"/><path class="np__wl" id="npW2"/>' +
          '<line class="np__ln" id="npLn" x1="100" y1="0" x2="100" y2="24"/>' +
          '<circle class="np__dt" id="npDot" cx="100" cy="12" r="3.5"/>' +
        '</svg>' +
      '</span>' +
      '<span class="np__sep">|</span>' +
      '<span class="np__time" id="npTime">00:00 / --:--</span>' +
      '<span class="np__ctrl" id="npCtrl" title="Pause / play">❚❚</span>' +
      '<span class="np__ctrl np__next" id="npNext" title="Next (random)">›</span>';
    foot.insertBefore(np, foot.lastElementChild);
    // 播放器区域不触发自定义光标气泡：旧缓存或外部脚本可能仍注入
    // data-cursor-title，这里主动清掉，并拦住冒泡到 app.js 的 mouseover。
    // 原生 title 保留，仍会在悬停一段时间后显示简短提示。
    Array.prototype.forEach.call(np.querySelectorAll('[data-cursor-title]'), function(el){
      el.removeAttribute('data-cursor-title');
    });
    function hideCursorInfo(){
      var info = document.getElementById('cursorInfo');
      if(info) info.classList.remove('is-visible');
    }
    np.addEventListener('mouseover', function(e){ e.stopPropagation(); hideCursorInfo(); });
    np.addEventListener('mouseenter', hideCursorInfo);
    np.addEventListener('mouseleave', hideCursorInfo);
    // 两侧文字被播放器挤压时省略，悬停用完整文本提示。
    var copy = foot.querySelector('span');
    if(copy){
      var full = copy.textContent.trim();
      copy.title = full;
      copy.dataset.cursorTitle = full;
    }
    var count = document.getElementById('footCount');
    if(count){
      var c = count.textContent.trim();
      count.title = c;
      count.dataset.cursorTitle = c;
    }

    albumBtn = document.getElementById('npAlbum');
    titleEl  = document.getElementById('npTitle');
    waveEl   = document.getElementById('npWave');
    lineEl   = document.getElementById('npLn');
    dotEl    = document.getElementById('npDot');
    timeEl   = document.getElementById('npTime');
    ctrlBtn  = document.getElementById('npCtrl');
    nextBtn  = document.getElementById('npNext');
    w1El     = document.getElementById('npW1');
    w2El     = document.getElementById('npW2');
    w1El.setAttribute('d', wavePath(8, waveAmp, wavePhase, waveCycles));
    w2El.setAttribute('d', wavePath(16, waveAmp, wavePhase + Math.PI, waveCycles));

    albumBtn.addEventListener('click', function(e){ e.stopPropagation(); switchAlbum(); });
    ctrlBtn.addEventListener('click', function(e){ e.stopPropagation(); togglePause(); });
    nextBtn.addEventListener('click', function(e){ e.stopPropagation(); if(!started) unlock(); else playRandom(); });
    waveEl.addEventListener('click', function(e){
      e.stopPropagation();
      if(!activeAudio.duration) return;
      var r = waveEl.getBoundingClientRect();
      var p = Math.max(0, Math.min(1, (e.clientX - r.left)/r.width));
      activeAudio.currentTime = p * activeAudio.duration;
    });
    // 轻微磁吸：光标进入波形区时，波形向光标方向靠拢。
    waveEl.addEventListener('pointermove', function(e){
      var r = waveEl.getBoundingClientRect();
      var dx = (e.clientX - (r.left + r.width/2))/r.width*6;
      var dy = (e.clientY - (r.top + r.height/2))/r.height*3;
      waveEl.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
    });
    waveEl.addEventListener('pointerleave', function(){
      waveEl.style.transform = 'translate(0,0)';
    });
    startWave();
  }

  /* ---------- Web Audio 图：水下低通 + 混响 ---------- */
  function makeImpulse(c, seconds, decay){
    var len = Math.floor(c.sampleRate*seconds);
    var buf = c.createBuffer(2, len, c.sampleRate);
    for(var ch=0;ch<2;ch++){
      var d = buf.getChannelData(ch);
      for(var i=0;i<len;i++) d[i] = (Math.random()*2-1)*Math.pow(1-i/len, decay);
    }
    return buf;
  }
  function ensureContext(){
    if(ac) return;
    var AC = global.AudioContext || global.webkitAudioContext;
    if(!AC) return;
    try { ac = new AC(); } catch(e){}
  }
  function initGraph(){
    if(src) return;
    ensureContext();
    if(!ac) return;
    // file:// 媒体被视为跨源，MediaElementSource 会静音；本地只借用 context 生成水下环境声。
    if(nativeOnly) return;
    src = ac.createMediaElementSource(audio);
    srcAlt = ac.createMediaElementSource(audioAlt);
    lowpass = ac.createBiquadFilter();
    lowpass.type = 'lowpass'; lowpass.frequency.value = 18000;
    dry = ac.createGain(); dry.gain.value = 1;
    verb = ac.createConvolver(); verb.buffer = makeImpulse(ac, 1.9, 2.8);
    wet = ac.createGain(); wet.gain.value = 0;
    analyser = ac.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.72;
    timeBuf = new Uint8Array(analyser.fftSize);
    freqBuf = new Uint8Array(analyser.frequencyBinCount);
    src.connect(lowpass);
    srcAlt.connect(lowpass);
    lowpass.connect(analyser);
    analyser.connect(dry); dry.connect(ac.destination);
    analyser.connect(verb); verb.connect(wet); wet.connect(ac.destination);
    if(ac.state === 'suspended') ac.resume();
  }
  function ensureRunning(){
    audio.muted = false; audioAlt.muted = false;
    if(!fadeRAF && activeAudio.volume < MASTER_VOL) activeAudio.volume = MASTER_VOL;
    if(ac && ac.state === 'suspended') { try { ac.resume(); } catch(e){} }
  }
  /* 不叠加环境声：ARTICLES 暂停音乐时保持安静。 */
  /* 双波浪线：RMS 决定振幅，频谱质心决定波数；暂停时留极轻微呼吸。 */
  function startWave(){
    if(waveRAF) return;
    function frame(){
      if(!activeAudio.paused){
      var rms = 0.012, centroid = 0.35;
      if(analyser){
        analyser.getByteTimeDomainData(timeBuf);
        var sum = 0;
        for(var i=0;i<timeBuf.length;i++){
          var v = (timeBuf[i]-128)/128;
          sum += v*v;
        }
        rms = Math.sqrt(sum/timeBuf.length);
        analyser.getByteFrequencyData(freqBuf);
        var weighted = 0, total = 0;
        for(var j=1;j<freqBuf.length;j++){
          var m = freqBuf[j]/255;
          weighted += j*m; total += m;
        }
        centroid = total > 0 ? (weighted/total)/freqBuf.length : 0.35;
      } else {
        // file:// 读不到媒体样本，用播放时间做一个平滑包络，至少让波形随音乐呼吸。
        var t = activeAudio.currentTime;
        var env = (Math.sin(t*2.1) + Math.sin(t*5.7+1.3) + Math.sin(t*11.3+0.4))/3;
        rms = 0.055 + (env+1)*0.035;
        centroid = 0.32 + (Math.sin(t*0.63)+1)*0.12;
      }
      lastRms = rms;
      lastCentroid = centroid;
      var targetAmp = 1.2 + Math.min(rms*26, 5.2);
      var targetCycles = 5 + centroid*9;
      waveAmp += (targetAmp - waveAmp)*0.12;
      waveCycles += (targetCycles - waveCycles)*0.08;
      wavePhase += 0.018 + rms*0.22 + centroid*0.05;
      if(w1El) w1El.setAttribute('d', wavePath(8, waveAmp, wavePhase, waveCycles));
      if(w2El) w2El.setAttribute('d', wavePath(16, waveAmp, wavePhase + Math.PI, waveCycles));
      }
      waveRAF = requestAnimationFrame(frame);
    }
    waveRAF = requestAnimationFrame(frame);
  }
  /* ---------- 音源切换：双元素交叉淡入淡出 ---------- */
  function clampTime(el, t){
    if(!isFinite(el.duration) || el.duration <= 0.1) return t;
    return Math.max(0, Math.min(t, el.duration - 0.1));
  }
  function cancelFade(commit){
    crossfadeToken++; // 旧切源的 finish/fail 一律作废
    var wasFading = !!fadeRAF;
    if(fadeRAF){ cancelAnimationFrame(fadeRAF); fadeRAF = 0; }
    if(fadeTimer){ clearTimeout(fadeTimer); fadeTimer = 0; }
    if(!wasFading) return;
    var from = activeAudio, to = otherAudio;
    if(commit){
      from.pause(); from.volume = 0;
      to.volume = MASTER_VOL;
      activeAudio = to; otherAudio = from;
      uwSrc = underwater;
    } else {
      to.pause(); to.volume = 0;
      from.volume = MASTER_VOL;
    }
  }
  // 暂停态：直接换源并恢复进度，没有声音，不需要淡入淡出。
  function swapSourceImmediate(){
    if(!started || uwSrc === underwater) return;
    cancelFade(false);
    var el = activeAudio;
    var resumeAt = el.duration ? el.currentTime : 0;
    var once = function(){
      el.removeEventListener('loadedmetadata', once);
      try { el.currentTime = clampTime(el, resumeAt); } catch(e){}
    };
    el.addEventListener('loadedmetadata', once);
    el.src = trackURL(underwater);
    uwSrc = underwater;
    el.load();
  }
  // 播放态：新音源先后台加载并 seek 到当前进度，再交叉淡入淡出，旧音源全程不中断。
  // 手机端关键：play() 必须在点击菜单的同一手势上下文（MutationObserver 微任务）里发起。
  // 若等到 canplay 异步回调才 play，iOS Safari 会以“非用户手势”拒绝，错误被吞掉后
  // 旧音源仍在淡出结束时被 pause，表现为切到 ARTICLES 音乐断掉。
  function crossfadeSource(){
    if(!started || uwSrc === underwater) return;
    var myToken = ++crossfadeToken;
    var from = activeAudio, to = otherAudio;
    var target = trackURL(underwater);
    var done = false;
    var resumeAt = from.duration ? from.currentTime : 0;
    var shouldPlay = !from.paused;
    function fail(){
      if(done || myToken !== crossfadeToken) return;
      done = true;
      fadeTimer = 0;
      if(fadeRAF) cancelFade(false); // 已开始淡入则撤销，保留旧源继续出声
      to.pause(); to.volume = 0;
      to.removeAttribute('src'); to.load();
      from.volume = MASTER_VOL;
      if(ctrlBtn) ctrlBtn.textContent = activeAudio.paused ? '▶' : '❚❚';
    }
    function finish(){
      if(done || myToken !== crossfadeToken) return;
      done = true;
      fadeTimer = 0;
      try { to.currentTime = clampTime(to, resumeAt); } catch(e){}
      var t0 = performance.now();
      function step(now){
        var k = Math.min(1, (now - t0)/FADE_MS);
        from.volume = MASTER_VOL * (1 - k);
        to.volume = MASTER_VOL * k;
        if(k < 1){
          fadeRAF = requestAnimationFrame(step);
        } else {
          fadeRAF = 0;
          from.pause();
          from.volume = 0;
          from.removeAttribute('src');
          from.load();
          activeAudio = to;
          otherAudio = from;
          to.volume = MASTER_VOL;
          uwSrc = underwater;
          if(ctrlBtn) ctrlBtn.textContent = shouldPlay ? '❚❚' : '▶';
        }
      }
      fadeRAF = requestAnimationFrame(step);
    }
    to.volume = 0;
    to.src = target;
    to.load();
    var kick = null;
    try { kick = to.play(); } catch(e){ fail(); return; }
    // play() 返回的 promise 在媒体可播放时 resolve，等价于原来的 canplay，
    // 但调用发生在手势里，移动端不会拦截。
    if(kick && kick.then) kick.then(finish, fail);
    else to.addEventListener('canplay', finish, {once:true});
    to.addEventListener('error', fail, {once:true});
    fadeTimer = setTimeout(fail, 6000);
  }
  function applyUnderwater(on){
    underwater = on;
    if(np) np.classList.toggle('is-underwater', on);
    // 音源已离线处理好水下效果：实时滤波图保持旁路，避免二次处理过闷。
    if(ac && lowpass){
      var t = ac.currentTime;
      lowpass.frequency.cancelScheduledValues(t);
      lowpass.frequency.setTargetAtTime(18000, t, 0.05);
      wet.gain.cancelScheduledValues(t);
      wet.gain.setTargetAtTime(0, t, 0.05);
      dry.gain.cancelScheduledValues(t);
      dry.gain.setTargetAtTime(1, t, 0.05);
    }
    if(fadeRAF) cancelFade(true);   // 快速连点：先落定当前淡入淡出，再处理新目标
    if(!started || uwSrc === underwater) return;
    // 不叠加环境声；ARTICLES 暂停音乐时保持安静。
    if(activeAudio.paused) swapSourceImmediate();
    else crossfadeSource();
  }

  /* ---------- 播放调度 ---------- */
  function resetRound(){
    playedRound = {};
    recent = [];
  }
  function currentTrack(){ return ALBUMS[albumIdx].tracks[cursor]; }
  /* 三种防重复策略：
     round    整轮无重复，播完一张专辑才允许再次抽到（默认）
     cooldown 最近 4 首都排除，纯随机
     weighted 最近播放概率压低，随时间回升，不硬排除 */
  function pickIndex(){
    var n = ALBUMS[albumIdx].tracks.length, i, pool = [];
    if(n < 2) return 0;
    if(shuffleMode === 'round'){
      for(i=0;i<n;i++) if(!playedRound[i]) pool.push(i);
      if(!pool.length){
        playedRound = {};
        var last = recent[recent.length-1];
        for(i=0;i<n;i++) if(i !== last) pool.push(i);
      }
      var pick = pool[Math.floor(Math.random()*pool.length)];
      playedRound[pick] = 1;
      return pick;
    }
    if(shuffleMode === 'cooldown'){
      var cool = Math.min(4, n-1);
      for(i=0;i<n;i++) if(recent.slice(-cool).indexOf(i) < 0) pool.push(i);
      if(!pool.length){
        var last2 = recent[recent.length-1];
        for(i=0;i<n;i++) if(i !== last2) pool.push(i);
      }
      return pool[Math.floor(Math.random()*pool.length)];
    }
    var weights = [], total = 0;
    for(i=0;i<n;i++){
      var at = recent.lastIndexOf(i);
      var w = at < 0 ? 1 : Math.min(1, 0.1 + 0.23*(recent.length-at));
      weights.push(w); total += w;
    }
    var r = Math.random()*total;
    for(i=0;i<n;i++){ r -= weights[i]; if(r <= 0) return i; }
    return n-1;
  }
  function playRandom(autoplay){
    var pick = pickIndex();
    recent.push(pick);
    if(recent.length > 8) recent.shift();
    cursor = pick;
    loadTrack(autoplay !== false);
  }
  function fmt(s){
    s = Math.floor(s||0);
    return String(Math.floor(s/60)).padStart(2,'0') + ':' + String(s%60).padStart(2,'0');
  }
  function updateMeta(){
    var t = currentTrack();
    if(titleEl) titleEl.textContent = String(cursor+1).padStart(2,'0') + ' ' + t[0];
    if(albumBtn) albumBtn.textContent = '♫ ' + ALBUMS[albumIdx].name + ' ⇄';
    if(timeEl) timeEl.textContent = '00:00 / ' + fmt(t[2]);
    if(lineEl){ lineEl.setAttribute('x1','0'); lineEl.setAttribute('x2','0'); }
    if(dotEl) dotEl.setAttribute('cx','0');
  }
  function trackURL(uw){
    var t = currentTrack();
    var name = encodeURIComponent(t[1].replace(/\.mp3$/i, '.m4a'));
    return (uw ? 'music/uw/' : 'music/m4a/') + name;
  }
  function loadTrack(autoplay){
    var wasPlaying = !activeAudio.paused;
    cancelFade(false);
    otherAudio.pause();
    otherAudio.removeAttribute('src');
    otherAudio.load();
    otherAudio.volume = 0;
    activeAudio.src = trackURL(underwater);
    uwSrc = underwater;
    activeAudio.load();
    activeAudio.volume = MASTER_VOL;
    updateMeta();
    if(autoplay || wasPlaying) tryPlay();
  }
  function tryPlay(){
    if(!started || !activeAudio.src) return;
    var p = activeAudio.play();
    if(p && p.catch) p.catch(function(){
      // 自动播放被浏览器拦截：等待下一次用户手势
      unlocked = false;
      if(ctrlBtn) ctrlBtn.textContent = '▶';
    });
    if(ctrlBtn) ctrlBtn.textContent = '❚❚';
  }
  function unlock(){
    // Every gesture re-checks volume/mute and wakes the AudioContext, even if
    // the player was already unlocked earlier.
    ensureRunning();
    if(unlocked) return;
    initGraph();
    ensureRunning();
    unlocked = true;
    if(!started){
      started = true;
      resetRound();
      playRandom(true);
    } else {
      tryPlay();
    }
  }
  function togglePause(){
    unlock();
    if(fadeRAF) cancelFade(true);
    if(activeAudio.paused) tryPlay();
    else { activeAudio.pause(); if(ctrlBtn) ctrlBtn.textContent = '▶'; }
  }
  function switchAlbum(){
    var wasPlaying = started && !activeAudio.paused;
    albumIdx = (albumIdx+1) % ALBUMS.length;
    resetRound();
    playRandom(wasPlaying || !started);
  }

  [audio, audioAlt].forEach(function(el){
    el.addEventListener('play', function(){ if(el === activeAudio) ensureRunning(); });
    el.addEventListener('ended', function(){
      if(el === activeAudio && !fadeRAF) playRandom();
    });
    el.addEventListener('timeupdate', function(){
      if(el !== activeAudio) return;
      var p = el.duration ? (el.currentTime/el.duration) : 0;
      var x = (p*200).toFixed(1);
      if(dotEl) dotEl.setAttribute('cx', x);
      if(lineEl){ lineEl.setAttribute('x1', x); lineEl.setAttribute('x2', x); }
      if(timeEl) timeEl.textContent = fmt(el.currentTime) + ' / ' + fmt(el.duration || currentTrack()[2]);
    });
  });

  /* ---------- 首次用户手势解锁自动播放（浏览器策略） ---------- */
  ['pointerdown','keydown','touchstart'].forEach(function(type){
    document.addEventListener(type, unlock, {passive:true});
  });

  /* ---------- 监听视图切换 ---------- */
  function watchView(){
    var articles = document.getElementById('view-articles');
    if(articles){
      applyUnderwater(articles.classList.contains('is-active'));
      var mo = new MutationObserver(function(){
        applyUnderwater(articles.classList.contains('is-active'));
      });
      mo.observe(articles, {attributes:true, attributeFilter:['class']});
    }
    // iOS Safari 在切页动画时会把 AudioContext 挂起：audio 仍在播放但没有声音，
    // 直到用户手动暂停再播放才 resume。任何视图切换都借这次手势唤醒音频图。
    var views = document.querySelectorAll('.view');
    Array.prototype.forEach.call(views, function(v){
      new MutationObserver(function(){
        if(v.classList.contains('is-active')) ensureRunning();
      }).observe(v, {attributes:true, attributeFilter:['class']});
    });
  }

  /* 测试版：把悬浮气泡对齐到可见光标下方，并避开视口边缘。 */
  function patchCursorInfo(){
    var info = document.getElementById('cursorInfo'), cur = document.getElementById('cursor');
    if(!info || !cur) return;
    var w = 0, h = 0;
    if(global.MutationObserver){
      new MutationObserver(function(){ w = 0; h = 0; })
        .observe(info, {childList:true, subtree:true, characterData:true});
    }
    function frame(){
      if(info.classList.contains('is-visible')){
        var cell = info.querySelector('.cursor-info__cell--outline');
        if(cell){
          var long = info.textContent.length > 40;
          if(cell.classList.contains('np-long') !== long){ cell.classList.toggle('np-long', long); w = 0; }
        }
        if(!w){ w = info.offsetWidth || 120; h = info.offsetHeight || 22; }
        var m = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(cur.style.transform || '');
        if(m){
          var x = parseFloat(m[1]), y = parseFloat(m[2]);
          var tx = Math.max(8, Math.min(x + 16, window.innerWidth - w - 8));
          var ty = Math.max(8, Math.min(y + 18, window.innerHeight - h - 8));
          info.style.transform = 'translate(' + tx + 'px,' + ty + 'px)';
        }
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function init(){
    resetRound();       // 必须先建立播放轮次，currentTrack() 才有值
    injectStyle();
    buildUI();
    updateMeta();
    watchView();
    patchCursorInfo();
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  global.__NP = {
    version: VERSION,
    get state(){ return {
      album: ALBUMS[albumIdx].name, track: currentTrack()[0],
      paused: activeAudio.paused, currentTime: activeAudio.currentTime, duration: activeAudio.duration,
      underwater: underwater, graph: !!src, started: started
    }; },
    unlock: unlock, switchAlbum: switchAlbum, togglePause: togglePause, next: playRandom,
    setUnderwater: applyUnderwater,
    setShuffleMode: function(mode){
      if(['round','cooldown','weighted'].indexOf(mode) >= 0){ shuffleMode = mode; resetRound(); }
      return shuffleMode;
    },
    get debug(){ return {
      shuffleMode: shuffleMode,
      playedInRound: Object.keys(playedRound).length,
      recent: recent.slice(),
      nativeOnly: nativeOnly,
      acState: ac ? ac.state : null,
      muted: activeAudio.muted, volume: Math.round(activeAudio.volume*100)/100,
      uwSrc: uwSrc, src: activeAudio.getAttribute('src'),
      activeId: activeAudio.id, altId: otherAudio.id,
      crossfading: !!fadeRAF, altSrc: otherAudio.getAttribute('src'),
      lowpassHz: lowpass ? lowpass.frequency.value : null,
      wetGain: wet ? wet.gain.value : null,
      dryGain: dry ? dry.gain.value : null,
      analyser: !!analyser,
      rms: Math.round(lastRms*1000)/1000,
      centroid: Math.round(lastCentroid*1000)/1000,
      waveAmp: Math.round(waveAmp*100)/100,
      waveCycles: Math.round(waveCycles*100)/100
    }; }
  };
})(window);
