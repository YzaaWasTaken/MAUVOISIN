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
  // While a sheet is focused (ABOUT desk focus view), the wheel belongs to
  // that sheet's own zoom. The page behind it must stay completely still —
  // the user has to exit back to the desk before the background can scroll.
  const focusLock = () => !!document.querySelector('.sheet.is-focused');
  // Same for keyboard scrolling (arrows / page keys / space), on every pointer
  // type, not just the ones that get the inertial glide.
  window.addEventListener('keydown', e => {
    if(!focusLock()) return;
    if(e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(e.key)) e.preventDefault();
  }, {passive:false});
  if(fine && !reduce){
    const LERP = 0.032;            // previous feel (0.11 → 0.055 → 0.032)
    const SENSITIVITY = 1;         // 1 = raw wheel delta (tested value)
    const root = document.documentElement;
    let target = window.scrollY;
    let current = window.scrollY;
    let running = false;
    let lastInput = 0;
    let restoreBehavior = null;

    const maxScroll = () => Math.max(0, root.scrollHeight - window.innerHeight);

    function frame(){
      if(focusLock()){
        current = target = window.scrollY;   // stop any in-flight glide
        running = false;
        if(restoreBehavior !== null){
          root.style.scrollBehavior = restoreBehavior;
          restoreBehavior = null;
        }
        return;
      }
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

    // lab-animations.js restores scrollY after a gallery re-render clamps it.
    // Keep this scroller's own state in step, otherwise the next frame of an
    // in-flight glide would drag the view back down to the clamped position.
    window.__LAB_SCROLL_FX_SYNC = y => {
      target = Math.max(0, Math.min(y, maxScroll()));
      current = target;
      if(restoreBehavior !== null){ root.style.scrollBehavior = restoreBehavior; restoreBehavior = null; }
    };

    // Inside the app there are panels that scroll on their own (article reader,
    // sidebar tag lists, modals, media viewer). Hijacking the wheel there would
    // scroll the page behind them instead, so leave those to the browser.
    function scrollableAncestor(node){
      while(node && node !== document.body && node !== document.documentElement){
        if(node.nodeType === 1){
          const oy = getComputedStyle(node).overflowY;
          if((oy === 'auto' || oy === 'scroll') && node.scrollHeight > node.clientHeight + 2) return node;
        }
        node = node.parentElement;
      }
      return null;
    }

    window.addEventListener('wheel', e => {
      if(e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if(scrollableAncestor(e.target)) return;
      // deploy.js / app.js consume the wheel on #aboutDesk (focus zoom) and on
      // zoomable images. preventDefault() stops native scrolling but NOT this
      // listener, so without the check below the inertial glide would still
      // drag the page up behind the focused sheet. Also covers non-zoomable
      // sticky/archive sheets, whose desk handler returns early.
      if(e.defaultPrevented || focusLock()){
        e.preventDefault();
        return;
      }
      e.preventDefault();
      const now = performance.now();
      if(now - lastInput > 200) target = current = window.scrollY;
      lastInput = now;
      const raw = e.deltaMode === 1 ? e.deltaY*16 : e.deltaMode === 2 ? e.deltaY*window.innerHeight : e.deltaY;
      target = clamp(target + raw * SENSITIVITY, 0, maxScroll());
      start();
    }, {passive:false});

    window.addEventListener('scroll', () => {
      if(!running) { target = current = window.scrollY; }
    }, {passive:true});
  }

  /* ---------- 3. Growing panel: the icon's square, filled out ----------
     lab-animations.js pins #labExpand at the face's original box and scales it
     with a reach measured from THAT box, while #labWord (icon + wordmark)
     translates up 14vh and scales 1.55 on scroll. That leaves white stripes on
     the right and at the bottom: the icon drifts away from the pinned panel, so
     the panel stops covering the viewport exactly when the marquee is at full
     opacity (measured before the fix: right edge 883 of 1080).

     Rule used here:
       · the panel centre is always the icon's LIVE centre → the icon stays in
         the middle of the black square at every growth step;
       · the size is measured from that live centre to the farthest viewport
         edge, so at grow 1 it covers the screen with a 2% bleed no matter how
         far the word has drifted;
       · the fill finishes at p ≈ 0.52, before the marquee fades in (it used to
         finish at p = 1, which is why the letters were clipped by the panel). */
  const stageInner = document.getElementById('labStageInner');
  const squareEl = document.getElementById('labSquare');
  const expandEl = document.getElementById('labExpand');
  const stageEl = document.getElementById('labStage');
  if(stageInner && squareEl && expandEl && stageEl){
    let span = Math.max(1, stageEl.offsetHeight - window.innerHeight);
    const measureSpan = () => {
      span = Math.max(1, stageEl.offsetHeight - window.innerHeight);
    };

    function placePanel(){
      const ir = stageInner.getBoundingClientRect();
      const sr = squareEl.getBoundingClientRect();
      // untransformed box of the panel, owned by lab-animations.js
      const bw = parseFloat(expandEl.style.width)  || expandEl.offsetWidth  || 1;
      const bh = parseFloat(expandEl.style.height) || expandEl.offsetHeight || 1;
      const p = Math.min(1, Math.max(0, window.scrollY / span));
      const grow = Math.min(1, Math.max(0, (p - 0.12) / 0.40));
      const filled = 0.52;   // grow === 1 from here on

      const cx = sr.left - ir.left + sr.width  / 2;   // live icon centre
      const cy = sr.top  - ir.top  + sr.height / 2;
      // farthest edge from that centre, doubled → full cover once grown
      const coverW = 2 * Math.max(cx, ir.width  - cx) * 1.02;
      const coverH = 2 * Math.max(cy, ir.height - cy) * 1.02;
      const w = sr.width  + (coverW - sr.width ) * grow;
      const h = sr.height + (coverH - sr.height) * grow;

      expandEl.style.left = `${cx - bw / 2}px`;
      expandEl.style.top  = `${cy - bh / 2}px`;
      expandEl.style.transform = `scale(${(w / bw).toFixed(4)}, ${(h / bh).toFixed(4)})`;

      // The marquee is full-bleed and its colour matches the page background, so
      // any letter outside the panel is simply chopped off. Show it only after
      // the panel has filled the screen.
      if(marquee){
        const op = Math.min(1, Math.max(0, (p - filled) / 0.28));
        marquee.style.opacity = op.toFixed(3);
      }
    }

    // lab-animations.js registers its handlers first, so by the time ours run,
    // word.style.transform (and therefore the icon rect) is already up to date.
    window.addEventListener('scroll', placePanel, {passive:true});
    // Mobile toolbar resize fires many times per gesture; placePanel reads
    // several rects, so coalesce to one layout pass per frame.
    let resizeFrame = 0;
    window.addEventListener('resize', () => {
      if(resizeFrame) return;
      resizeFrame = requestAnimationFrame(() => { resizeFrame = 0; measureSpan(); placePanel(); });
    });
    document.fonts?.ready.then(placePanel);
    measureSpan();
    placePanel();
  }

  /* ---------- 4. Lead-in face: idle blink + occasional gaze shift ----------
     Both moves are measured from the two reference films (1000x1000, 9 fps):

       blink (26 frames)  eyes keep their bottom edge and close downwards —
                          full → 0.61 → shut → 0.61 → full, ~0.44 s in total.

       gaze  (31 frames)  both eyes end up 38/1000 = 3.8% of the face to the
                          side. The important detail: the eyes are SHUT while
                          they travel (closed frame before, moved frame after),
                          so the jump is always hidden behind a blink. The
                          hold is ~2 s with one blink in the middle, and the
                          return trip is masked the same way.

     One blink rolls the gaze with 25% probability, so the face stays calm. */
  const faceEl = squareEl && squareEl.querySelector('.lab-stage__face');
  const eyeEls = faceEl ? [...faceEl.querySelectorAll('.lab-face__eye')] : [];
  if(eyeEls.length){
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const rnd = (a,b) => a + Math.random()*(b-a);
    const wait = ms => new Promise(r => window.setTimeout(r, ms));
    const GAZE_CHANCE = 0.26;
    const GAZE_SHIFT = 0.038;   // 38 / 1000 from the reference film
    const HALF = 0.61;          // squashed height of the intermediate frames
    let gx = 0, sy = 1, busy = false, timer = 0;

    const apply = () => {
      const tf = `translate3d(${gx}px,0,0) scaleY(${sy})`;
      // scaleY(0) still leaves a 1-device-pixel hairline on the compositor;
      // the reference film has the eyes completely gone when shut.
      const gone = sy <= 0.01 ? 'hidden' : '';
      for(const e of eyeEls){ e.style.transform = tf; e.style.visibility = gone; }
    };
    // ms = 0 means "place instantly" (used while the eyes are shut)
    const step = (nextSy, ms, curve) => {
      for(const e of eyeEls){
        e.style.transition = ms ? `transform ${ms}ms ${curve || 'linear'}` : 'none';
      }
      sy = nextSy; apply();
    };

    async function blink(){
      step(HALF, 110);
      await wait(112);
      step(0, 105);
      await wait(112);
      step(HALF, 100);
      await wait(104);
      step(1, 145, 'cubic-bezier(.3,.7,.4,1)');
      await wait(150);
    }

    async function gaze(){
      if(busy) return;
      busy = true;
      const w = squareEl.clientWidth || 80;
      const dir = Math.random() < 0.5 ? -1 : 1;

      step(HALF, 110); await wait(112);
      step(0, 105);    await wait(112);          // eyes shut
      step(0, 0); gx = dir * w * GAZE_SHIFT; apply();   // travel unseen
      step(HALF, 100); await wait(104);
      step(1, 145, 'cubic-bezier(.3,.7,.4,1)'); await wait(150);

      await wait(rnd(800, 1150));                 // hold the new focus
      await blink();                              // blink without moving back
      await wait(rnd(700, 1000));

      step(HALF, 110); await wait(112);           // masked ride home
      step(0, 105);    await wait(112);
      step(0, 0); gx = 0; apply();
      step(HALF, 100); await wait(104);
      step(1, 145, 'cubic-bezier(.3,.7,.4,1)'); await wait(150);

      busy = false;
    }

    async function cycle(){
      if(!document.hidden && !busy){
        await blink();
        if(Math.random() < GAZE_CHANCE) await gaze();
      }
      timer = window.setTimeout(cycle, rnd(2800, 6200));
    }

    apply();
    if(!reduced) timer = window.setTimeout(cycle, rnd(1500, 3000));

    // manual hooks (also used by the headless checks)
    window.__LAB_FACE = {
      blink, gaze,
      state: () => ({gx:+gx.toFixed(2), sy:+sy.toFixed(3), busy})
    };
  }

  window.__LAB_SCROLL_FX = '20261225.01';
})();
