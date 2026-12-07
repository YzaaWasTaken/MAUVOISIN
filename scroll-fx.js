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
     Applies to every big lead-in wordmark: MAUVOISIN + the drifting
     marquee (SKIN, MAUVOISIN. SOUL). Middle letters travel most. */
  function splitLetters(el){
    if(!el || el.dataset.split === '1') return null;
    const source = el.textContent;
    el.textContent = '';
    for(const ch of source){
      const s = document.createElement('span');
      s.className = 'lab-char';
      s.textContent = ch === ' ' ? '\u00a0' : ch;
      el.appendChild(s);
    }
    el.dataset.split = '1';
    return [...el.children];
  }
  const groups = [];
  const g1 = splitLetters(wordText);
  if(g1) groups.push(g1);
  // marquee can contain multiple .lab-marquee__group elements
  if(marquee){
    for(const el of marquee.querySelectorAll('.lab-marquee__group')){
      const g = splitLetters(el);
      if(g) groups.push(g);
    }
  }
  const factors = groups.map(chars => {
    const n = chars.length;
    return chars.map((_,j) => j < Math.ceil(n/2) ? j+1 : n-j);
  });

  let velocity = 0;       // smoothed scroll speed in px/frame
  let lastY = window.scrollY;
  let bendFrame = null;

  function readScroll(){
    const y = window.scrollY;
    const raw = y - lastY;
    lastY = y;
    velocity = velocity*0.72 + raw*0.28;
  }
  window.addEventListener('scroll', readScroll, {passive:true});

  function applyBend(){
    bendFrame = null;
    // Stronger bend: |velocity| 0..26px → bend 0..16px (was 7px at 40px).
    const amount = map(velocity, -26, 26, -16, 16);
    const active = Math.abs(velocity) > 0.05;
    for(let gi=0; gi<groups.length; gi++){
      const chars = groups[gi], fac = factors[gi];
      for(let j=0;j<chars.length;j++){
        const t = fac[j]*amount;
        const stretch = 1 + Math.abs(amount)*fac[j]*0.0035;
        chars[j].style.transform = active
          ? `translate3d(0,${t.toFixed(2)}px,0) scaleY(${stretch.toFixed(3)})`
          : 'translate3d(0,0,0) scaleY(1)';
      }
    }
    if(active){
      velocity *= 0.9;   // slower decay → bend lingers a little longer
      bendFrame = requestAnimationFrame(applyBend);
    } else {
      velocity = 0;
    }
  }
  function kickBend(){ if(bendFrame===null) bendFrame = requestAnimationFrame(applyBend); }
  window.addEventListener('scroll', kickBend, {passive:true});

  /* ---------- 2. Lenis-style inertial scrolling ---------- */
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(fine && !reduce){
    const LERP = 0.055;            // stronger inertia (was 0.11)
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

  window.__LAB_SCROLL_FX = '20261208.03';
})();
