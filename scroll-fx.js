/* ============================================================
   MAUVOISIN scroll effects — two Codrops-inspired scroll effects
   1) OnScrollLetterAnimations: letters bend by scroll velocity
   2) Paper/Lenis style: lerped inertial scrolling with wheel + touch
   Shared by editor.html / index.html / deploy.html / animation-lab.html.
   ============================================================ */
(function(){
  const wordText = document.getElementById('labWordText');
  const stage = document.getElementById('labStage');
  if(!wordText || !stage) return;

  const clamp = (v,a,b) => v<=a?a:v>=b?b:v;
  const map = (x,a,b,c,d) => clamp((x-a)*(d-c)/(b-a)+c, Math.min(c,d), Math.max(c,d));

  /* ---------- 1. Letter deformation on fast scroll ---------- */
  const source = wordText.textContent;
  const chars = [];
  wordText.textContent = '';
  for(const ch of source){
    const s = document.createElement('span');
    s.className = 'lab-char';
    s.textContent = ch === ' ' ? '\u00a0' : ch;
    wordText.appendChild(s);
    chars.push(s);
  }
  const n = chars.length;
  // Codrops index.js bend factor: middle letters travel most, edges least.
  const factor = j => j < Math.ceil(n/2) ? j+1 : n-j;

  let velocity = 0;       // smoothed scroll speed in px/frame
  let lastY = window.scrollY;
  let bendFrame = null;

  function readScroll(){
    const y = window.scrollY;
    const raw = y - lastY;
    lastY = y;
    // Smooth the raw delta so a single wheel tick does not snap the letters.
    velocity = velocity*0.72 + raw*0.28;
  }
  window.addEventListener('scroll', readScroll, {passive:true});

  function applyBend(){
    bendFrame = null;
    // map |velocity| 0..40px → bend 0..7px; sign flips bend direction.
    const amount = map(velocity, -40, 40, -7, 7);
    const decay = Math.abs(velocity) > 0.05;
    for(let j=0;j<n;j++){
      const t = factor(j)*amount;
      // A touch of vertical scale sells the stretch without changing layout.
      const stretch = 1 + Math.abs(amount)*factor(j)*0.0022;
      chars[j].style.transform = `translate3d(0,${t.toFixed(2)}px,0) scaleY(${stretch.toFixed(3)})`;
    }
    if(decay){
      velocity *= 0.86;
      bendFrame = requestAnimationFrame(applyBend);
    } else {
      velocity = 0;
      for(let j=0;j<n;j++) chars[j].style.transform = 'translate3d(0,0,0) scaleY(1)';
    }
  }
  function kickBend(){ if(bendFrame===null) bendFrame = requestAnimationFrame(applyBend); }
  window.addEventListener('scroll', kickBend, {passive:true});

  /* ---------- 2. Lenis-style inertial scrolling ---------- */
  // Only enable on fine pointers; touch scroll already feels natural and the
  // paper demo likewise leaves touch to the platform.
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(fine && !reduce){
    const LERP = 0.11;              // paper/lenis default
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
      // Let modifier-key / horizontal gestures keep native behaviour.
      if(e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      const now = performance.now();
      // Reset target on a long pause, so scrollbar/keyboard moves are honoured.
      if(now - lastInput > 200) target = current = window.scrollY;
      lastInput = now;
      const delta = e.deltaMode === 1 ? e.deltaY*16 : e.deltaMode === 2 ? e.deltaY*window.innerHeight : e.deltaY;
      target = clamp(target + delta, 0, maxScroll());
      start();
    }, {passive:false});

    // Keep the inertial target in sync when scroll moves by other means.
    window.addEventListener('scroll', () => {
      if(!running) { target = current = window.scrollY; }
    }, {passive:true});
  }

  window.__LAB_SCROLL_FX = '20261208.02';
})();
