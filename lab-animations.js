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

  function fitBottomSpace() {
    if (!spacer) return;
    spacer.style.height = '0px';
    const target = viewScrollTarget();
    if (target === null) return;
    const needed = target + window.innerHeight - document.body.scrollHeight;
    spacer.style.height = `${Math.max(0, Math.round(needed))}px`;
  }

  // Mobile browsers can change their visible height right after a nav tap
  // (toolbars collapse). Recompute the spacer and snap the view flush to the
  // header while the nav jump is still settling, otherwise the tail of the
  // lead-in panel remains visible as a black gap above the branch row.
  function alignAfterNav() {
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
  if (gallery) new MutationObserver(() => fitBottomSpace()).observe(gallery, { childList: true });
  window.addEventListener('resize', () => { measureSquare(); fitBottomSpace(); onScroll(); alignAfterNav(); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', () => { fitBottomSpace(); alignAfterNav(); });

  // Clicking the lead-in wordmark or a header item jumps straight to that view.
  function jumpToView(view) {
    if (typeof window.switchView === 'function') window.switchView(view);
    navAlignUntil = performance.now() + 1600;
    requestAnimationFrame(() => {
      const target = viewScrollTarget();
      window.scrollTo({ top: target === null ? 0 : target, behavior: 'smooth' });
      [500, 1100, 1500].forEach(ms => setTimeout(alignAfterNav, ms));
    });
  }
  if (word) word.addEventListener('click', () => {
    const active = document.querySelector('.view.is-active');
    jumpToView(active ? active.id.replace('view-', '') : 'projects');
  });
  document.querySelectorAll('.header__nav-item').forEach(item => {
    item.addEventListener('click', event => {
      const view = (item.dataset.nav || '').toLowerCase();
      if (!view) return;
      event.preventDefault();
      event.stopPropagation();
      jumpToView(view);
    }, true);
  });
  // The header wordmark only returns to the lead-in page; it keeps the current view.
  const headerLogo = document.querySelector('.header__logo');
  if (headerLogo) headerLogo.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
    const span = Math.max(1, stage.offsetHeight - window.innerHeight);
    const p = Math.min(1, Math.max(0, y / span));

    // the square itself grows from its centre into the full-screen dark background.
    // A short hold keeps it a clean square at the top instead of swallowing the M.
    const grow = Math.min(1, Math.max(0, (p - 0.12) / 0.88));
    const cx = squareBox.x + squareBox.w / 2;
    const cy = squareBox.y + squareBox.h / 2;
    const reachX = 2 * Math.max(cx, inner.clientWidth - cx);
    const reachY = 2 * Math.max(cy, inner.clientHeight - cy);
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

  // View restore is handled synchronously by app.js / deploy.js before this
  // file runs, so the fixed lead-in page and the active module stay independent.

  window.__LAB_ANIM_VERSION = '20261207.04';
})();
