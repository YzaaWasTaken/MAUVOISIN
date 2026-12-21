/* ============================================================
   animation-lab.html only — tested in the local editor copy.
   Ported from:
   - codrops/TextCharacterAnimations → js/variations/cursorScramble.js
     (glyph guesses running ahead of a block cursor, letters brighten
      over the next few letters, cursor blinks twice at the end)
   - twotwentytwo-studio/codrops-paper → SiteMarquee.vue / SiteFooter.vue
     (scroll-driven stage → horizontally drifting section-index marquee)
   ============================================================ */
(function () {
  'use strict';

  // A reload must always land on the lead-in page, not on the gallery below it.
  // Browsers restore the previous scroll position by default, which skipped the
  // whole lead-in. Disable that and pin the page to the top until init settles.
  try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (_) {}
  let userMoved = false;
  ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(type => {
    window.addEventListener(type, () => { userMoved = true; }, { passive: true, once: true });
  });
  const pinToTop = () => { if (!userMoved) window.scrollTo(0, 0); };
  window.scrollTo(0, 0);
  window.addEventListener('DOMContentLoaded', () => {
    pinToTop();
    requestAnimationFrame(pinToTop);
    setTimeout(pinToTop, 350);
  });
  window.addEventListener('pageshow', () => { userMoved = false; pinToTop(); });

  /* ---------- 1. Cursor Scramble text reveal ------------------ */
  const GLYPHS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/<>=+*';
  const SETTINGS = {
    letter: 0.055,   // seconds per letter
    shuffle: 0.07,   // seconds between new guesses
    guesses: 3,      // guesses running ahead of the cursor
    fade: 5,         // letters a new letter takes to reach full brightness
    stagger: 0.24,   // seconds between the starts of two lines
    blink: 0.32,     // seconds the cursor is off, then on
    blinks: 3        // blinks at the end of a line
  };

  const randomGlyph = () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
  const queue = [];

  function scramble(el) {
    if (el.classList.contains('lab-scramble')) return Promise.resolve();
    const original = el.textContent;
    if (!original || !original.trim()) return Promise.resolve();

    const chars = Array.from(original);
    el.textContent = '';

    const holder = document.createElement('span');
    holder.className = 'lab-chars';
    holder.dataset.labSkip = '';
    const spans = chars.map(ch => {
      const s = document.createElement('span');
      s.className = 'lab-char';
      s.dataset.labSkip = '';
      s.textContent = ch === ' ' ? '\u00a0' : ch;
      holder.appendChild(s);
      return s;
    });

    const typer = document.createElement('span');
    typer.className = 'lab-typer';
    typer.dataset.labSkip = '';
    typer.setAttribute('aria-hidden', 'true');
    const guesses = document.createElement('span');
    guesses.className = 'lab-typer__guesses';
    const cursor = document.createElement('span');
    cursor.className = 'lab-typer__cursor';
    typer.append(guesses, cursor);

    el.append(holder, typer);
    el.classList.add('lab-scramble');

    const total = spans.length;
    const stops = [];
    const letter = total > 80 ? 0.016 : SETTINGS.letter;

    const measure = () => {
      const base = el.getBoundingClientRect();
      stops.length = 0;
      spans.forEach(s => {
        const r = s.getBoundingClientRect();
        stops.push({ x: r.left - base.left - el.clientLeft, y: r.top - base.top - el.clientTop });
      });
      const last = spans[total - 1].getBoundingClientRect();
      stops.push({ x: last.right - base.left - el.clientLeft, y: last.top - base.top - el.clientTop });
    };

    return new Promise(resolve => {
      measure();
      let settled = false;
      const complete = () => {
        if (settled) return;
        settled = true;
        el.textContent = original;
        el.classList.remove('lab-scramble');
        resolve();
      };
      setTimeout(complete, Math.max(1500, (total + SETTINGS.fade) * letter * 1000 + SETTINGS.blinks * SETTINGS.blink * 2000 + 800));
      let head = 0;
      let lastShuffle = 0;
      let glyphs = Array.from({ length: SETTINGS.guesses }, randomGlyph);
      const started = performance.now();

      const placeTyper = () => {
        const next = Math.min(Math.floor(head), total);
        const stop = stops[next] || { x: 0, y: 0 };
        typer.style.transform = `translate3d(${stop.x}px, ${stop.y}px, 0)`;
        typer.style.visibility = 'visible';
      };

      const finish = () => {
        if (settled) return;
        spans.forEach(s => (s.style.opacity = '1'));
        guesses.textContent = '';
        head = total;
        placeTyper();
        let step = 0;
        const blink = () => {
          cursor.style.opacity = step % 2 === 0 ? '0' : '1';
          step++;
          if (step <= SETTINGS.blinks * 2) {
            setTimeout(blink, SETTINGS.blink * 1000);
          } else {
            complete();
          }
        };
        blink();
      };

      const frame = now => {
        if (settled) return;
        const elapsed = (now - started) / 1000;
        head = Math.min(total + SETTINGS.fade, elapsed / letter);
        const nowSeconds = now / 1000;
        const due = nowSeconds - lastShuffle >= SETTINGS.shuffle;
        const bright = Math.floor(head);

        for (let i = Math.max(0, Math.floor(elapsed / letter) - SETTINGS.fade); i < Math.min(bright, total); i++) {
          spans[i].style.opacity = String(Math.min(1, (head - i) / SETTINGS.fade));
        }
        if (due) {
          glyphs = glyphs.map(randomGlyph);
          lastShuffle = nowSeconds;
        }
        const left = Math.max(0, total - bright);
        guesses.textContent = glyphs.slice(0, Math.min(SETTINGS.guesses, left)).join('');
        placeTyper();

        if (elapsed < (total + SETTINGS.fade) * letter) requestAnimationFrame(frame);
        else finish();
      };

      requestAnimationFrame(frame);
    });
  }

  function pump() {
    if (!queue.length) return;
    const el = queue.shift();
    scramble(el).catch(() => {}).then(() => setTimeout(pump, 40));
    setTimeout(pump, SETTINGS.stagger * 1000);
  }

  function isCandidate(el) {
    if (!el || el.nodeType !== 1 || el.dataset.labDone !== undefined) return false;
    if (el.dataset.labSkip !== undefined || el.closest('[data-lab-skip]')) return false;
    if (el.closest('.ghost-typing, .ghost-code, .ghost-error, .cursor-info, .modal__body, .sticky-note, .article-reader')) return false;
    // Live counters/clocks are rewritten by the app; a scramble would restore a stale value.
    if (el.closest('#footCount, #clock, #coord, #storageInfo, #toast')) return false;
    if (el.matches('script,style,noscript,svg,canvas,iframe,img,video,audio,input,textarea,select,[contenteditable="true"]')) return false;
    if (el.childElementCount > 0) return false;  // only leaf text, so the DOM stays intact
    const text = el.textContent || '';
    return text.trim().length > 0 && text.length <= 600;
  }

  // A reveal happens once per page load (i.e. until the next refresh).
  // Views rebuild their DOM on every switch, so remember each text by a stable
  // signature instead of by node identity. Newly recreated copies are skipped.
  const seenText = new Set();
  const sigCache = new WeakMap();
  function textSignature(el) {
    if (sigCache.has(el)) return sigCache.get(el);
    const tag = el.tagName;
    const cls = el.className || '';
    const txt = (el.textContent || '').trim();
    let ordinal = 0;
    const parent = el.parentElement;
    if (parent) {
      for (const sib of parent.children) {
        if (sib === el) break;
        if (sib.tagName === tag && (sib.className || '') === cls && (sib.textContent || '').trim() === txt) ordinal++;
      }
    }
    const sig = `${tag}|${cls}|${txt}|${ordinal}`;
    sigCache.set(el, sig);
    return sig;
  }

  const textObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      textObserver.unobserve(entry.target);
      if (!isCandidate(entry.target)) return;
      seenText.add(textSignature(entry.target));
      entry.target.dataset.labDone = '1';
      queue.push(entry.target);
      pump();
    });
  }, { threshold: 0.05, rootMargin: '0px' });

  function observeText(root) {
    if (!root || root.nodeType !== 1) return;
    const check = el => {
      if (!isCandidate(el)) return;
      if (seenText.has(textSignature(el))) { el.dataset.labDone = '1'; return; }
      textObserver.observe(el);
    };
    check(root);
    root.querySelectorAll('*').forEach(check);
  }

  observeText(document.body);
  new MutationObserver(mutations => {
    mutations.forEach(m => {
      m.addedNodes.forEach(node => {
        if (node.nodeType === 1) observeText(node);
      });
    });
  }).observe(document.body, { childList: true, subtree: true });

  /* ---------- 2. Stage → expanding square → menu marquee ------ */
  const stage = document.getElementById('labStage');
  const inner = document.getElementById('labStageInner');
  const word = document.getElementById('labWord');
  const square = document.getElementById('labSquare');
  const expand = document.getElementById('labExpand');
  const marquee = document.getElementById('labMarquee');
  const track = document.getElementById('labMarqueeTrack');
  const spacer = document.querySelector('.lab-bottom-space');
  const gallery = document.getElementById('gallery');
  if (!stage || !inner || !word || !square || !expand || !marquee || !track) return;

  let unit = 0;
  let offset = 0;
  let velocity = 0;
  let lastY = window.scrollY;
  let navAlignUntil = 0;
  let squareBox = { x: 0, y: 0, w: 1, h: 1 };
  let lastActive = null;
  const MARQUEE_TEXT = 'SOUL AND SKIN, MAUVOISIN.';

  // Layout reads inside a scroll handler force a synchronous reflow and are the
  // main cause of the stutter when travelling between the lead-in and a view.
  // Cache them and refresh only on resize / font changes.
  let scrollSpan = 1;
  let reachX = 1;
  let reachY = 1;

  // One eased scroll animation shared by the lead-in wordmark, the header logo
  // and the nav items. Native smooth scrolling fights the scroll-linked stage
  // animation (and the old 500/1100/1500ms timers used to cut it off midway),
  // so drive the position ourselves frame by frame.
  let scrollFrame = null;
  let scrollCleanup = null;
  let navAlignScroll = false;  // true while a nav-jump alignment animation is running
  function stopScrollAnim() {
    if (scrollFrame !== null) { cancelAnimationFrame(scrollFrame); scrollFrame = null; }
    if (scrollCleanup) { scrollCleanup(); scrollCleanup = null; }
    navAlignScroll = false;
  }
  function animateScrollTo(dest, done, isNavAlign) {
    stopScrollAnim();
    if (isNavAlign) navAlignScroll = true;
    const root = document.documentElement;
    const previous = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto'; // CSS smooth would compete with our RAF loop
    scrollCleanup = () => { root.style.scrollBehavior = previous; };
    const max = Math.max(0, root.scrollHeight - window.innerHeight);
    const target = Math.max(0, Math.min(dest, max));
    const from = window.scrollY;
    const delta = target - from;
    const finish = () => {
      scrollFrame = null;
      navAlignScroll = false;
      if (done) done();
      if (scrollCleanup) { scrollCleanup(); scrollCleanup = null; }
    };
    if (Math.abs(delta) < 2) { finish(); return; }
    const duration = Math.max(380, Math.min(920, Math.abs(delta) * 0.55));
    const started = performance.now();
    const step = now => {
      const t = Math.min(1, (now - started) / duration);
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      window.scrollTo(0, from + delta * eased);
      if (t < 1) scrollFrame = requestAnimationFrame(step);
      else finish();
    };
    scrollFrame = requestAnimationFrame(step);
  }
  ['wheel', 'touchstart', 'keydown'].forEach(type => {
    window.addEventListener(type, () => {
      // A tap on a nav item fires touchstart right as the jump-align animation
      // begins. Treating that as "user took over scrolling" leaves the view
      // stranded below the header (big black gap under the menu). If the
      // interrupted animation was a nav alignment, finish it instead.
      const wasNavAlign = navAlignScroll;
      stopScrollAnim();
      if (wasNavAlign) {
        // The finger that tapped the nav item also fires touchstart. Keep the
        // alignment window open so the deferred view swap's resize can align
        // the new view to the header (page-transition restores an old scrollY
        // at swap time; alignAfterNav is what corrects it).
        const target = viewScrollTarget();
        if (target !== null) {
          const root = document.documentElement;
          const previous = root.style.scrollBehavior;
          root.style.scrollBehavior = 'auto';
          window.scrollTo(0, target);
          fitBottomSpace();
          root.style.scrollBehavior = previous;
        }
      } else {
        // Genuine user scroll: end the alignment window so a toolbar resize
        // cannot snap the view back mid-swipe.
        navAlignUntil = 0;
      }
    }, { passive: true });
  });

  const offsetIn = (el, parent) => {
    let x = 0, y = 0;
    while (el && el !== parent) {
      x += el.offsetLeft;
      y += el.offsetTop;
      el = el.offsetParent;
    }
    return { x, y };
  };

  // The black square in the wordmark is the seed of the dark panel.
  function measureSquare() {
    const pos = offsetIn(square, inner);
    squareBox = { x: pos.x, y: pos.y, w: square.offsetWidth || 1, h: square.offsetHeight || 1 };
    expand.style.left = `${squareBox.x}px`;
    expand.style.top = `${squareBox.y}px`;
    expand.style.width = `${squareBox.w}px`;
    expand.style.height = `${squareBox.h}px`;
    const cx = squareBox.x + squareBox.w / 2;
    const cy = squareBox.y + squareBox.h / 2;
    reachX = 2 * Math.max(cx, inner.clientWidth - cx);
    reachY = 2 * Math.max(cy, inner.clientHeight - cy);
    scrollSpan = Math.max(1, stage.offsetHeight - window.innerHeight);
  }

  // At the very bottom the lead-in is fully gone and the gallery sits under the header.
  // Where a view should sit so its content starts right under the fixed header.
  // The filter bar's own top padding leaves the small gap below the header.
  function viewScrollTarget() {
    const active = document.querySelector('.view.is-active');
    const anchor = active && (active.querySelector('.filterbar, .about-layout, .articles-layout') || active.firstElementChild);
    if (!anchor) return null;
    return Math.max(0, anchor.getBoundingClientRect().top + window.scrollY);
  }

  function fitBottomSpace(holdY) {
    if (!spacer) return;
    const target = viewScrollTarget();
    if (target === null) return;
    const current = parseFloat(spacer.style.height) || 0;
    // Never zero the spacer first: that briefly shortens the document and the
    // browser clamps scrollY, which reads as a jarring jump when the three peer
    // views have different heights. Subtract our own contribution instead.
    const base = document.documentElement.scrollHeight - current;
    const viewport = window.innerHeight;
    const needed = Math.max(0, target + viewport - base,
                            window.scrollY + viewport - base,
                            (holdY || 0) + viewport - base);
    const next = Math.max(0, Math.round(needed));
    if (next !== Math.round(current)) spacer.style.height = `${next}px`;
  }

  // Gallery re-renders (filter / reset / column change / item resize / delete)
  // replace the item list in one synchronous update. When the incoming list is
  // shorter the document momentarily shrinks and the browser CLAMPS scrollY
  // before this MutationObserver can top the spacer back up. The spacer then
  // correctly restores the document height, but nobody restores the position —
  // so the view drops by exactly that amount and a strip of the lead-in panel
  // stays visible above the filter bar. MutationObserver runs as a microtask,
  // before the clamp's scroll event, so lastY still holds the real position.
  function keepViewAligned() {
    const held = lastY;
    fitBottomSpace(held);
    const target = viewScrollTarget();
    // The gallery re-renders while the projects view is on screen. The user may
    // have scrolled up just enough to see the filter bar (it is no longer flush
    // with the header) — the browser STILL clamps scrollY when the list shrinks,
    // so the held position has to be restored in that case too. Only skip when
    // the whole view is off-screen, i.e. genuinely on the lead-in page.
    if (target === null || held + window.innerHeight < target) return;
    if (Math.abs(window.scrollY - held) <= 1) return;
    const root = document.documentElement;
    const previous = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    window.scrollTo(0, Math.min(held, Math.max(0, root.scrollHeight - window.innerHeight)));
    root.style.scrollBehavior = previous;
    // Inertial glide keeps its own current/target; sync it so it cannot pull
    // the view back to the clamped position on the next frame.
    if (typeof window.__LAB_SCROLL_FX_SYNC === 'function') window.__LAB_SCROLL_FX_SYNC(held);
  }

  // Mobile browsers can change their visible height right after a nav tap
  // (toolbars collapse). Recompute the spacer and snap the view flush to the
  // header while the nav jump is still settling, otherwise the tail of the
  // lead-in panel remains visible as a black gap above the branch row.
  function alignAfterNav() {
    if (scrollFrame !== null) return; // never cut an in-flight animation short
    if (performance.now() > navAlignUntil) return;
    fitBottomSpace();
    const target = viewScrollTarget();
    if (target === null) return;
    const root = document.documentElement;
    const previous = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    window.scrollTo(0, target);
    root.style.scrollBehavior = previous;
  }

  // Fixed phrase shown while the lead-in page scrolls; it is independent
  // from the header menu, which stays exactly as it was.
  function buildMarquee() {
    track.textContent = '';
    for (let copy = 0; copy < 8; copy++) {
      const group = document.createElement('span');
      group.className = 'lab-marquee__group';
      group.dataset.labSkip = '';
      group.textContent = MARQUEE_TEXT;
      const dot = document.createElement('span');
      dot.className = 'lab-marquee__dot';
      dot.dataset.labSkip = '';
      track.append(group, dot);
    }
    requestAnimationFrame(() => {
      unit = track.children[2] ? track.children[2].offsetLeft - track.children[0].offsetLeft : 0;
      offset = 0;
    });
  }

  buildMarquee();
  measureSquare();
  fitBottomSpace();
  document.fonts?.ready.then(() => { measureSquare(); fitBottomSpace(); });
  if (gallery) new MutationObserver(keepViewAligned).observe(gallery, { childList: true });
  // On mobile the toolbar collapse fires BOTH resize and visualViewport.resize
  // (sometimes once per animation frame). Coalesce them: each handler reads
  // layout synchronously (measureSquare / viewScrollTarget) and writes the
  // spacer height, so running it twice per frame forces reflow while scrolling.
  let resizeFrame = 0;
  const onResize = () => {
    if (resizeFrame) return;
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      measureSquare(); fitBottomSpace(); onScroll(); alignAfterNav();
    });
  };
  window.addEventListener('resize', onResize);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);

  // Clicking the lead-in wordmark or a header item jumps into that view.
  function jumpToView(view) {
    const currentTarget = viewScrollTarget();
    // Projects / Articles / About are peers in the same gallery. Once the
    // gallery is on screen, switching between them must not scroll at all.
    const inGallery = currentTarget !== null && window.scrollY >= currentTarget - 8;
    stopScrollAnim();
    navAlignUntil = 0;

    if (inGallery) {
      const y = window.scrollY;
      const root = document.documentElement;
      const previous = root.style.scrollBehavior;
      root.style.scrollBehavior = 'auto';
      // A shorter peer view shrinks the document during switchView(), and the
      // browser clamps scrollY before we can react. Reserve the room first,
      // then restore the exact position after the swap.
      if (spacer) {
        // We cannot know how much shorter the incoming view will be, so park a
        // full viewport of invisible room at the very bottom first. The next
        // frame trims it back to the exact value fitBottomSpace() needs.
        const reserve = Math.max(window.innerHeight, y + window.innerHeight - root.scrollHeight + 2);
        spacer.style.height = `${Math.round(reserve)}px`;
        void root.scrollHeight; // flush the reservation before the DOM swap
      }
      if (typeof window.switchView === 'function') window.switchView(view);
      void root.scrollHeight; // keep the reservation in layout before restoring scroll
      window.scrollTo(0, y);
      requestAnimationFrame(() => { fitBottomSpace(); window.scrollTo(0, y); onScroll(); });
      root.style.scrollBehavior = previous;
      return;
    }

    // Coming from the lead-in page: animate into the gallery once, then align.
    if (typeof window.switchView === 'function') window.switchView(view);
    navAlignUntil = performance.now() + 2400;
    requestAnimationFrame(() => {
      const target = viewScrollTarget();
      animateScrollTo(target === null ? 0 : target, () => {
        fitBottomSpace();
        const settled = viewScrollTarget();
        if (settled !== null && Math.abs(window.scrollY - settled) > 1) window.scrollTo(0, settled);
      }, true);
    });
  }
  if (word) word.addEventListener('click', () => {
    const active = document.querySelector('.view.is-active');
    jumpToView(active ? active.id.replace('view-', '') : 'projects');
  });
  // Capture at document level so the inline onclick attributes cannot start a
  // second, competing native smooth scroll on the same click.
  document.addEventListener('click', event => {
    if (!event.target || typeof event.target.closest !== 'function') return;
    const item = event.target.closest('.header__nav-item');
    if (item) {
      const view = (item.dataset.nav || '').toLowerCase();
      if (!view) return;
      event.preventDefault();
      event.stopPropagation();
      jumpToView(view);
      return;
    }
    // The header wordmark only returns to the lead-in page; it keeps the current view.
    if (event.target.closest('.header__logo')) {
      event.preventDefault();
      event.stopPropagation();
      stopScrollAnim();
      navAlignUntil = 0;
      animateScrollTo(0);
    }
  }, true);

  // The fixed footer reports the total file count of the active view.
  const footCount = document.getElementById('footCount');
  const sumCounts = selector => Array.from(document.querySelectorAll(selector))
    .reduce((sum, el) => sum + (parseInt(el.textContent, 10) || 0), 0);
  function updateFooterCount() {
    if (!footCount) return;
    const active = document.querySelector('.view.is-active');
    if (!active) return;
    if (active.id === 'view-about') {
      const n = sumCounts('.about-branch__count');
      footCount.textContent = `${n} SHEET${n === 1 ? '' : 'S'}`;
    } else if (active.id === 'view-articles') {
      const n = sumCounts('.article-folder__count');
      footCount.textContent = `${n} DOC${n === 1 ? '' : 'S'}`;
    }
  }
  updateFooterCount();
  setInterval(updateFooterCount, 600);

  function onScroll() {
    const y = window.scrollY;
    velocity = y - lastY;
    lastY = y;
    const p = Math.min(1, Math.max(0, y / scrollSpan));

    // the square itself grows from its centre into the full-screen dark background.
    // A short hold keeps it a clean square at the top instead of swallowing the M.
    const grow = Math.min(1, Math.max(0, (p - 0.12) / 0.88));
    const sx = 1 + ((reachX * 1.02) / squareBox.w - 1) * grow;
    const sy = 1 + ((reachY * 1.02) / squareBox.h - 1) * grow;
    expand.style.transform = `scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;

    word.style.opacity = String(Math.max(0, 1 - p * 1.5));
    word.style.transform = `translate3d(0, ${(-p * 14).toFixed(2)}vh, 0) scale(${(1 + p * 0.55).toFixed(3)})`;
    marquee.style.opacity = String(Math.max(0, (p - 0.3) / 0.7));
    marquee.style.transform = `translate3d(0, calc(-50% + ${((1 - p) * 18).toFixed(2)}vh), 0)`;
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  function tick() {
    // The lead-in is a global page above every view: projects, about and articles
    // all reveal it when scrolling up. Recompute the bottom alignment on view change.
    const active = document.querySelector('.view.is-active');
    const activeId = active ? active.id : '';
    if (activeId !== lastActive) {
      lastActive = activeId;
      // The active module is persisted by app.js / deploy.js inside switchView().
      // This script only reacts to the change; it must not race with restore.
      fitBottomSpace();
      onScroll();
      updateFooterCount();
    }

    if (unit > 0) {
      const speed = Math.max(0.25, Math.min(3, Math.abs(velocity) / 12 + 0.25));
      offset -= (unit * SETTINGS.shuffle * speed) / 60;
      offset %= unit;
      track.style.transform = `translate3d(${offset.toFixed(2)}px, 0, 0)`;
    }
    velocity *= 0.9;
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  /* ---------- 8. ABOUT desk branch reveal (codrops multi-layer) ---------- */
  // Three solid layers slide vertically: yellow → white → black. The black
  // layer stays on screen until the next desk's images are decoded; only then
  // the layers slide away in the same direction. No timeout fallback by design.
  const DESK_REVEAL_STYLE_ID = 'deskRevealStyle';
  let deskRevealRoot = null;
  let deskRevealBusy = false;
  const deskWait = ms => new Promise(resolve => setTimeout(resolve, ms));
  // Large desks (e.g. Terroxia's very large PNGs) can stall the main thread
  // while a CSS transition is still running. Fixed sleeps then let the reveal
  // start before the black layer has actually landed, which flashes the white
  // layer alone. Wait for the real transform transition instead; the timer is
  // only a safety net in case transitionend is skipped.
  function deskLayerSettled(layer, fallbackMs = 900){
    return new Promise(resolve => {
      let done = false;
      const finish = () => {
        if(done) return;
        done = true;
        layer.removeEventListener('transitionend', onEnd);
        resolve();
      };
      const onEnd = e => {
        if(e.target === layer && e.propertyName === 'transform') finish();
      };
      layer.addEventListener('transitionend', onEnd);
      setTimeout(finish, fallbackMs);
    });
  }

  function ensureDeskRevealStyle(){
    if(document.getElementById(DESK_REVEAL_STYLE_ID)) return;
    const st = document.createElement('style');
    st.id = DESK_REVEAL_STYLE_ID;
    st.textContent = `
      .desk-reveal{position:absolute;inset:0;z-index:8000;overflow:hidden;visibility:hidden;pointer-events:none}
      .desk-reveal.is-active{visibility:visible;pointer-events:auto}
      .desk-reveal__layer{position:absolute;inset:-2px;transform:translate3d(0,100%,0);transition:transform .42s cubic-bezier(.77,0,.175,1);will-change:transform}
      .desk-reveal--prev .desk-reveal__layer{transform:translate3d(0,-100%,0)}
      .desk-reveal--next .desk-reveal__layer.is-in,
      .desk-reveal--prev .desk-reveal__layer.is-in{transform:translate3d(0,0,0)}
      .desk-reveal--next .desk-reveal__layer.is-out{transform:translate3d(0,-100%,0)}
      .desk-reveal--prev .desk-reveal__layer.is-out{transform:translate3d(0,100%,0)}
      .desk-reveal__layer--yellow{background:#f5c364}
      .desk-reveal__layer--white{background:#fff}
      .desk-reveal__layer--black{background:#0a0a0a}
    `;
    document.head.appendChild(st);
  }

  function getDeskReveal(){
    const host = document.getElementById('aboutDesk') || document.body;
    if(deskRevealRoot){
      if(deskRevealRoot.parentElement !== host) host.appendChild(deskRevealRoot);
      return deskRevealRoot;
    }
    ensureDeskRevealStyle();
    const root = document.createElement('div');
    root.className = 'desk-reveal';
    root.setAttribute('aria-hidden', 'true');
    root.dataset.labSkip = '';
    root.innerHTML =
      '<div class="desk-reveal__layer desk-reveal__layer--yellow"></div>' +
      '<div class="desk-reveal__layer desk-reveal__layer--white"></div>' +
      '<div class="desk-reveal__layer desk-reveal__layer--black"></div>';
    host.appendChild(root);
    deskRevealRoot = root;
    return root;
  }

  function resetDeskLayers(root){
    root.querySelectorAll('.desk-reveal__layer').forEach(layer => {
      layer.classList.remove('is-in', 'is-out');
    });
  }

  async function waitForAboutDeskImages(){
    const desk = document.getElementById('aboutDesk');
    if(!desk) return;
    const imgs = Array.from(desk.querySelectorAll('img'));
    await Promise.all(imgs.map(img => new Promise(resolve => {
      let done = false;
      const finish = () => {
        if(done) return;
        done = true;
        if(typeof img.decode === 'function') img.decode().catch(() => {}).then(resolve);
        else resolve();
      };
      if(img.complete) finish();
      else {
        img.addEventListener('load', finish, { once: true });
        img.addEventListener('error', finish, { once: true });
      }
    })));
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }

  async function runDeskReveal(direction, apply){
    if(deskRevealBusy) return false;
    deskRevealBusy = true;
    const root = getDeskReveal();
    // next = user picked a branch below the current one: layers come from the
    // bottom and leave through the top. prev is the exact mirror of that.
    const dir = (direction === 'prev' || direction === 'down') ? 'prev' : 'next';
    // The previous reveal parks every layer at the "next" resting position
    // (+100%). For a prev switch that is the wrong edge: all three layers
    // sweep up from the bottom together, so the yellow/black stagger collapses
    // into one white slide. Snap them to this direction's start edge with
    // transitions off while the root is still hidden.
    root.className = 'desk-reveal desk-reveal--' + dir;
    resetDeskLayers(root);
    const layers = Array.from(root.querySelectorAll('.desk-reveal__layer'));
    const startTransform = dir === 'prev' ? 'translate3d(0,-100%,0)' : 'translate3d(0,100%,0)';
    layers.forEach(layer => {
      layer.style.transition = 'none';
      layer.style.transform = startTransform;
    });
    void root.offsetWidth; // flush the snap before any transition is restored
    layers.forEach(layer => {
      layer.style.transition = '';
      layer.style.transform = '';
    });
    void root.offsetWidth; // let the direction class own the start transform
    root.classList.add('is-active');

    let ok = false;
    try {
      // cover: yellow, white, black — the black layer is the one we hold on.
      layers[0].classList.add('is-in');
      await deskWait(70);
      layers[1].classList.add('is-in');
      await deskWait(70);
      layers[2].classList.add('is-in');
      // Wait for the actual transform, not a fixed sleep. On heavy desks the
      // main thread can stall and leave black only partly on screen.
      await deskLayerSettled(layers[2]);

      // Switch branch only after the screen is fully black, then wait for real
      // content. If apply() returns a promise we wait for that too.
      await Promise.resolve(typeof apply === 'function' ? apply() : undefined);
      await waitForAboutDeskImages();

      // reveal: same direction, reverse color order. Wait for the final layer
      // before hiding the root so no stale white frame can be exposed.
      layers[2].classList.remove('is-in');
      layers[2].classList.add('is-out');
      await deskWait(70);
      layers[1].classList.remove('is-in');
      layers[1].classList.add('is-out');
      await deskWait(70);
      layers[0].classList.remove('is-in');
      layers[0].classList.add('is-out');
      await deskLayerSettled(layers[0]);
      ok = true;
    } catch(err) {
      console.error('[MAUVOISIN] desk reveal failed:', err);
    } finally {
      root.className = 'desk-reveal';
      resetDeskLayers(root);
      deskRevealBusy = false;
    }
    return ok;
  }

  // Enable the transition everywhere except the editor. GitHub Pages serves
  // the deploy page at a directory root (no index.html suffix), so matching
  // explicit filenames would miss the live site.
  if(!/(^|\/)editor\.html$/i.test(location.pathname)){
    window.MAUBranchTransition = {
      run: runDeskReveal,
      isRunning: () => deskRevealBusy
    };
  }

  // page-transition.js defers switchView() until the screen is covered. When
  // the incoming view is shorter, restoring the saved scrollY at swap time can
  // be clamped by the browser and leave a black gap under the header. Give it
  // a synchronous way to reserve the spacer and restore scroll after the real
  // DOM swap, while the screen is still fully covered.
  window.__LAB_ANIM_ALIGN_VIEW__ = function(y){
    fitBottomSpace(typeof y === 'number' ? y : undefined);
    const target = viewScrollTarget();
    const desired = typeof y === 'number' ? y : target;
    if(desired === null) return;
    const root = document.documentElement;
    const previous = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    window.scrollTo(0, desired);
    root.style.scrollBehavior = previous;
  };

  // View restore is handled synchronously by app.js / deploy.js before this
  // file runs, so the fixed lead-in page and the active module stay independent.

  window.__LAB_ANIM_VERSION = '20261221.14';
})();
