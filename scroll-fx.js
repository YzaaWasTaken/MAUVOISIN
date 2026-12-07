/* ============================================================
   MAUVOISIN scroll effects — two Codrops-inspired scroll effects
   1) OnScrollLetterAnimations: letters bend by scroll velocity
   2) Paper/Lenis style: lerped inertial scrolling with wheel + touch
   Loaded by animation-lab.html only during testing.
   ============================================================ */
(function(){
  const wordText = document.getElementById('labWordText');
  const stage = document.getElementById('labStage');
  const marquee = document.getElementById('labMarquee');
  if(!wordText || !stage) return;

  const clamp = (v,a,b) => v<=a?a:v>=b?b:v;
  const map = (x,a,b,c,d) => clamp((x-a)*(d-c)/(b-a)+c, Math.min(c,d), Math.max(c,d));

  /* ---------- 1. Letter deformation on fast scroll ----------
     IMPORTANT: the lead-in words are also targets of the scramble reveal
     animation in lab-animations.js. That animation splits text into its own
     `.lab-char` spans while it runs. To avoid two systems tearing the same
     text apart, we DO NOT split on load. Splitting is lazy: it happens on the
     first scroll, and only for elements whose scramble has already finished
     (no `.lab-scramble` class / no `.lab-chars` holder). We also use a
     distinct class `fx-char` so our CSS never styles scramble's letters. */
  const groups  = [];   // array of arrays of letter spans
  const factors = [];   // per-letter bend weight

  function trySplit(el){
    if(!el || el.dataset.fxSplit === '1') return;
    // scramble still running (or about to) — leave it untouched this time.
    if(el.classList.contains('lab-scramble') || el.querySelector('.lab-chars')) return;
    const source = el.textContent;
    if(!source || !source.trim()) return;
    el.textContent = '';
    for(const ch of source){
      const s = document.createElement('span');
      s.className = 'fx-char';
      // lab-animations.js observes EVERY new leaf text node and re-runs the
      // scramble reveal on it. Its own split letters carry data-lab-skip;
      // ours must too, otherwise each fx letter is scramble-split a second
      // time (random glyphs + blinking cursor) and overlaps its neighbours.
      s.dataset.labSkip = '';
      s.textContent = ch === ' ' ? '\u00a0' : ch;
      el.appendChild(s);
    }
    el.dataset.fxSplit = '1';
    const chars = [...el.children];
    const n = chars.length;
    // Normalised bend weight 0..1: middle letter = 1, edges ≈ 0.2.
    // Must be normalised — raw 1..n/2 multiplied the bend by up to 5× and
    // pushed middle letters ~80px apart, making the wordmark look overlapping.
    const raw = chars.map((_,j) => j < Math.ceil(n/2) ? j+1 : n-j);
    const peak = Math.max(...raw);
    groups.push(chars);
    factors.push(raw.map(v => v/peak));
  }
  function ensureSplit(){
    trySplit(wordText);
    if(marquee){
      for(const el of marquee.querySelectorAll('.lab-marquee__group')) trySplit(el);
    }
  }

  let velocity = 0;       // smoothed scroll speed in px/frame
  let lastY = window.scrollY;
  let bendFrame = null;

  function readScroll(){
    const y = window.scrollY;
    const raw = y - lastY;
    lastY = y;
    velocity = velocity*0.72 + raw*0.28;
  }

  function applyBend(){
    bendFrame = null;
    // Stronger bend: |velocity| 0..18px → bend 0..24px.
    const amount = map(velocity, -18, 18, -24, 24);
    const active = Math.abs(velocity) > 0.05;
    for(let gi=0; gi<groups.length; gi++){
      const chars = groups[gi], fac = factors[gi];
      for(let j=0;j<chars.length;j++){
        const t = fac[j]*amount;
        const stretch = 1 + Math.abs(amount)*fac[j]*0.005;
        chars[j].style.transform = active
          ? `translate3d(0,${t.toFixed(2)}px,0) scaleY(${stretch.toFixed(3)})`
          : 'translate3d(0,0,0) scaleY(1)';
      }
    }
    if(active){
      velocity *= 0.92;  // slower decay → the wave lingers a little longer
      bendFrame = requestAnimationFrame(applyBend);
    } else {
      velocity = 0;
    }
  }
  function kickBend(){ if(bendFrame===null) bendFrame = requestAnimationFrame(applyBend); }

  window.addEventListener('scroll', () => {
    readScroll();
    ensureSplit();   // split lazily, after the scramble reveal has finished
    kickBend();
  }, {passive:true});

  /* ---------- 2. Lenis-style inertial scrolling ---------- */
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(fine && !reduce){
    const LERP = 0.032;            // stronger inertia (was 0.055)
    const root = document.documentElement;
    let target = window.scrollY;
    let current = window.scrollY;
    let running = false;
    let lastInput = 0;
    let restoreBehavior = null;

    const maxScroll = () => Math.max(0, root.scrollHeight - window.innerHeight);

    function frame(){
      current += (target - current) * LERP;
      if(Math.abs(target - current) < 0.4){ current = target; running = false; }
      const next = Math.round(current);
      window.scrollTo(0, next);
      if(!running && restoreBehavior !== null){
        root.style.scrollBehavior = restoreBehavior;
        restoreBehavior = null;
      }
      if(running) requestAnimationFrame(frame);
    }
    function start(){
      if(running) return;
      if(restoreBehavior === null){
        restoreBehavior = root.style.scrollBehavior;
        root.style.scrollBehavior = 'auto'; // CSS smooth would fight the RAF loop
      }
      running = true;
      requestAnimationFrame(frame);
    }

    window.addEventListener('wheel', e => {
      if(e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      const now = performance.now();
      if(now - lastInput > 200) target = current = window.scrollY;
      lastInput = now;
      const delta = e.deltaMode === 1 ? e.deltaY*16 : e.deltaMode === 2 ? e.deltaY*window.innerHeight : e.deltaY;
      target = clamp(target + delta, 0, maxScroll());
      start();
    }, {passive:false});

    window.addEventListener('scroll', () => {
      if(!running) { target = current = window.scrollY; }
    }, {passive:true});
  }

  /* ---------- 3. Keep the growing panel locked to the face ----------
     lab-animations.js pins #labExpand at the face's ORIGINAL box and only
     scales it, while #labWord (face + wordmark) translates/scales on scroll.
     That is why the two squares drift apart. Follow the face's live position
     so the expanding panel grows from where the face actually is. */
  const stageInner = document.getElementById('labStageInner');
  const squareEl = document.getElementById('labSquare');
  const expandEl = document.getElementById('labExpand');
  if(stageInner && squareEl && expandEl){
    function alignExpand(){
      const ir = stageInner.getBoundingClientRect();
      const sr = squareEl.getBoundingClientRect();
      const ew = parseFloat(expandEl.style.width)  || expandEl.offsetWidth;
      const eh = parseFloat(expandEl.style.height) || expandEl.offsetHeight;
      // scale() keeps the element centre fixed, so align centres (not corners).
      // Event-driven (not every frame) to avoid forced layout while scrolling.
      expandEl.style.left = `${sr.left - ir.left + (sr.width  - ew)/2}px`;
      expandEl.style.top  = `${sr.top  - ir.top  + (sr.height - eh)/2}px`;
    }
    // lab-animations.js registers its scroll handler first, so by the time
    // ours runs, word.style.transform (and thus the face rect) is up to date.
    window.addEventListener('scroll', alignExpand, {passive:true});
    window.addEventListener('resize', alignExpand);
    document.fonts?.ready.then(alignExpand);
    alignExpand();
  }

  window.__LAB_SCROLL_FX = '20261208.09';
})();
