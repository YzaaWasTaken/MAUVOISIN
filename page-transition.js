/*
 * page-transition.js — Codrops sketch 021 style SVG path transition
 * Lab-only module. Menu-to-menu navigation (PROJECTS / ABOUT / ARTICLES)
 * plays the SVG path transition; the MAUVOISIN logo keeps its original
 * slide-to-top relation. Gallery grid + full-screen viewer images get a black
 * loading placeholder with a light "yzaaing" label that reveals through the
 * same codrops 021 path animation. ABOUT images only show a placeholder when
 * they actually need to load (cached / instant images skip the animation).
 * The overlay sits BELOW the header/filterbar/footer so neither the menu nor
 * the Now Playing bar is ever covered. Rapid repeat clicks progressively
 * shorten the transition (floor 200ms); an idle gap restores the original speed.
 * No GSAP / no CDN, no shared-file changes.
 */
(function () {
  'use strict';
  const VERSION = '20261221.13';
  if (window.__PT_VERSION === VERSION) return;
  window.__PT_VERSION = VERSION;

  const NS = 'http://www.w3.org/2000/svg';
  const LABEL = 'yzaaing';

  /* ---------- styles (injected once) ---------- */
  const css = [
    '#ptOverlay{position:fixed;left:0;top:0;width:100%;height:100%;',
    /* below header (9000), filterbar (8000) and footer (7000) */
    'z-index:6900;pointer-events:none;opacity:0;transition:opacity .12s linear}',
    '#ptOverlay.is-on{opacity:1}',
    '#ptOverlay .pt-overlay__path{fill:var(--bg)}',
    '.pt-ph{position:absolute;inset:0;z-index:6;display:flex;align-items:center;',
    'justify-content:center;background:#0a0a0a;transition:opacity .4s var(--ease);pointer-events:none}',
    '.pt-ph::before{content:"";position:absolute;inset:10px;border:1px solid rgba(255,255,255,.18)}',
    '.pt-ph__label{position:relative;font-size:10px;letter-spacing:.22em;text-transform:uppercase;',
    'color:#ececec;white-space:nowrap;animation:ptBlink 1.1s steps(1,end) infinite}',
    '@keyframes ptBlink{0%,60%{opacity:1}61%,100%{opacity:.35}}',
    '.pt-ph.is-done{opacity:0}',
    '.pt-reveal{position:absolute;inset:0;z-index:5;width:100%;height:100%;pointer-events:none}',
    '.pt-reveal path{fill:#0a0a0a}',
    /* ABOUT sheet / archive images: same placeholder, plain fade-out (no codrops path) */
    '.pt-img-wrap{position:relative;display:block;width:100%;height:100%}',
    '.pt-img-wrap .pt-ph{z-index:6}',
    '.pt-img-wrap.is-arch{width:auto;height:auto;display:inline-block;min-width:min(52vw,420px);min-height:min(52vh,420px)}',
    /* full-screen viewer media: width fills the column, height grows with the image.
       min-height is ONLY a loading aid; it is removed once decoded so the media
       list gap stays even (otherwise short images leave uneven blank space). */
    '.pt-img-wrap.is-viewer{height:auto}',
    '.pt-img-wrap.is-viewer.is-loading{min-height:min(55vh,420px)}',
    /* viewer placeholder border hugs the frame edge so the gap between
       placeholders matches the 12px gap between the real images. */
    '.pt-img-wrap.is-viewer .pt-ph::before{inset:0}',
    '.archive-viewer img{position:relative;z-index:1}'
  ].join('');
  const st = document.createElement('style');
  st.id = 'ptStyle';
  st.textContent = css;
  document.head.appendChild(st);

  /* ---------- path helpers ---------- */
  function nums(d) { return (d.match(/-?\d*\.?\d+/g) || []).map(Number); }
  function lerpPath(a, b, t) {
    const A = nums(a), B = nums(b), o = [];
    for (let i = 0; i < A.length; i++) o.push(A[i] + (B[i] - A[i]) * t);
    return 'M ' + o[0] + ' ' + o[1] + ' V ' + o[2] + ' Q ' + o[3] + ' ' + o[4] +
           ' ' + o[5] + ' ' + o[6] + ' V ' + o[7] + ' z';
  }
  const E = {
    p4in: t => t * t * t * t,
    p1: t => t,
    sineIn: t => 1 - Math.cos(t * Math.PI / 2),
    p4out: t => 1 - Math.pow(1 - t, 4)
  };
  const P = {
    s1u: 'M 0 100 V 100 Q 50 100 100 100 V 100 z',
    s1c: 'M 0 100 V 50 Q 50 0 100 50 V 100 z',
    s1f: 'M 0 100 V 0 Q 50 0 100 0 V 100 z',
    s2f: 'M 0 0 V 100 Q 50 100 100 100 V 0 z',
    s2c: 'M 0 0 V 50 Q 50 0 100 50 V 0 z',
    s2u: 'M 0 0 V 0 Q 50 0 100 0 V 0 z'
  };

  /* scope 'nav' tweens can be re-timed while a transition is in flight. */
  const activeNavTweens = new Set();
  function tween(path, from, to, baseDur, ease, done, scope, scale) {
    const s = scale || 1;
    const t0 = performance.now();
    const ctrl = {
      start: t0,
      baseDur: baseDur,
      dur: Math.max(1, baseDur * s),
      scale: s,
      scope: scope || null
    };
    if (ctrl.scope === 'nav') activeNavTweens.add(ctrl);
    function step(now) {
      const t = Math.min(1, (now - ctrl.start) / ctrl.dur);
      path.setAttribute('d', lerpPath(from, to, ease(t)));
      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        if (ctrl.scope === 'nav') activeNavTweens.delete(ctrl);
        if (done) done();
      }
    }
    requestAnimationFrame(step);
    return ctrl;
  }

  /* Preserve the current visual progress, just shorten what is left. */
  function applyNavScale(scale, now) {
    activeNavTweens.forEach(c => {
      const p = Math.min(1, (now - c.start) / c.dur);
      c.scale = scale;
      c.dur = Math.max(1, c.baseDur * scale);
      c.start = now - p * c.dur;
    });
  }

  /* ---------- rapid-click speed control ----------
   * Full transition is 560 + 180 + 180 + 640 = 1560ms at normal speed.
   * Every click inside RAPID_WINDOW multiplies the next scale by BOOST_STEP,
   * down to a 200ms floor. A quiet gap restores 1 for the next transition.
   */
  const BASE_TOTAL = 560 + 180 + 180 + 640;
  const MIN_TOTAL = 200;
  const MIN_SCALE = MIN_TOTAL / BASE_TOTAL;
  const RAPID_WINDOW = 900;
  const BOOST_STEP = 0.68;

  let nextScale = 1;
  let lastClickAt = 0;
  let resetTimer = null;

  function registerNavClick() {
    const now = performance.now();
    const gap = lastClickAt ? now - lastClickAt : Infinity;
    if (gap <= RAPID_WINDOW) {
      nextScale = Math.max(MIN_SCALE, nextScale * BOOST_STEP);
      // shorten the in-flight transition too, without jumping its progress
      applyNavScale(nextScale, now);
    } else {
      // no in-flight slowdown: the reset only applies to the NEXT transition
      nextScale = 1;
    }
    lastClickAt = now;
    clearTimeout(resetTimer);
    resetTimer = setTimeout(() => {
      nextScale = 1;
      lastClickAt = 0;
    }, RAPID_WINDOW);
    return nextScale;
  }

  /* ---------- full-screen view transition (menu to menu only) ----------
   * Rapid clicks are coalesced: while a transition is running, a new click
   * only updates `queued` instead of calling switchView immediately. The
   * running transition swaps to the LATEST target when the screen is covered,
   * so a second click can never race a stale swap and "cancel" the animation.
   */
  let busy = false;
  let queued = null;   // { view, self, args, savedY, scale } of the latest request

  function fullTransition(swap, done, scaleOverride) {
    let svg = document.getElementById('ptOverlay');
    if (!svg) {
      svg = document.createElementNS(NS, 'svg');
      svg.id = 'ptOverlay';
      svg.setAttribute('viewBox', '0 0 100 100');
      svg.setAttribute('preserveAspectRatio', 'none');
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('class', 'pt-overlay__path');
      p.setAttribute('vector-effect', 'non-scaling-stroke');
      svg.appendChild(p);
      document.body.appendChild(svg);
    }
    const path = svg.firstElementChild;
    const scale = typeof scaleOverride === 'number' ? scaleOverride : nextScale;
    // keep the opacity fade in step with the path timing
    svg.style.transitionDuration = Math.max(30, 120 * scale) + 'ms';
    busy = true;
    svg.classList.add('is-on');
    path.setAttribute('d', P.s1u);
    tween(path, P.s1u, P.s1c, 560, E.p4in, () => {
      tween(path, P.s1c, P.s1f, 180, E.p1, () => {
        try { swap(); } catch (e) { console.error('[PT] swap failed', e); }
        // swap while the screen is fully covered
        path.setAttribute('d', P.s2f);
        tween(path, P.s2f, P.s2c, 180, E.sineIn, () => {
          tween(path, P.s2c, P.s2u, 640, E.p4out, () => {
            svg.classList.remove('is-on');
            busy = false;
            if (done) done();
          }, 'nav', scale);
        }, 'nav', scale);
      }, 'nav', scale);
    }, 'nav', scale);
  }

  /* ---------- wrap switchView ----------
   * Only PROJECTS / ABOUT / ARTICLES go through switchView; the MAUVOISIN
   * logo click (animateScrollTo(0) in lab-animations.js) never calls it, so
   * it keeps the original slide relation with no transition.
   */
  const origSwitch = window.switchView;
  if (typeof origSwitch === 'function') {

    function viewSwap(req) {
      origSwitch.apply(req.self, req.args);
      // The swap is deferred until the screen is covered. A shorter incoming
      // view can clamp the saved scrollY unless lab-animations first reserves
      // the spacer for that position. Align synchronously here, while covered,
      // so the header and the incoming menu stay flush after the reveal.
      if (typeof window.__LAB_ANIM_ALIGN_VIEW__ === 'function') {
        window.__LAB_ANIM_ALIGN_VIEW__(req.savedY);
      } else {
        window.scrollTo(0, req.savedY);
      }
      // let lab-animations re-fit its spacer against the newly shown view
      window.dispatchEvent(new Event('resize'));
    }

    function activeView() {
      const el = document.querySelector('.view.is-active');
      return el ? el.id.replace('view-', '') : null;
    }

    function startTransition(req, scaleOverride) {
      queued = null;
      fullTransition(() => {
        // At full cover, swap to the LATEST requested target.
        const target = queued || req;
        queued = null;
        viewSwap(target);
      }, () => {
        // If a click landed after the swap (during the exit phase), the
        // running transition already finished — play one more for that target.
        // Reuse the click's own speed; do not count it as a fresh click.
        if (queued && queued.view !== activeView()) {
          const follow = queued;
          queued = null;
          startTransition(follow, follow.scale);
        } else {
          queued = null;
        }
      }, scaleOverride);
    }

    window.switchView = function (view, silent) {
      // silent calls and no-op same-view clicks stay synchronous
      if (silent || view === activeView()) {
        return origSwitch.apply(this, arguments);
      }

      const scale = registerNavClick();
      const req = {
        view: view,
        self: this,
        args: arguments,
        savedY: window.scrollY,
        scale: scale
      };

      if (busy) {
        // A transition is already running. Never call switchView immediately:
        // that would race the in-flight swap and cancel the animation.
        // Just replace the pending target; the running transition reads it
        // when the screen is fully covered.
        queued = req;
        return;
      }

      startTransition(req, scale);
    };
  }

  /* ---------- image loading placeholder + reveal ----------
   * PROJECTS gallery grid + full-screen viewer: black placeholder + codrops
   * 021 arc reveal (always shown — this is the requested visual effect).
   * ABOUT sheet / archive images: black placeholder + plain fade-out, but
   * only when the image actually takes time to load. Cached / instant images
   * skip the placeholder entirely (no empty-window flash on repeat views).
   * Both wait for img.decode() — the `load` event fires as soon as bytes
   * arrive, but a big image is still being painted line-by-line at that
   * point. decode() resolves only once the bitmap is actually renderable,
   * so the placeholder stays on top until there is nothing left to scan in.
   */
  function setupImageReveal() {
    const seen = new WeakSet();
    const MIN_PH = 240;   // keep the placeholder perceptible even for cached images
    const DEFER_MS = 90;  // ABOUT: decoded within this window -> no placeholder at all

    function whenDecoded(img, cb) {
      let fired = false;
      const go = () => { if (!fired) { fired = true; cb(); } };
      if (typeof img.decode === 'function') {
        img.decode().then(go).catch(go); // decode() rejects on cached/detached images — still reveal
      } else {
        go();
      }
    }

    function addPlaceholder(host, mode) {
      const ph = document.createElement('div');
      ph.className = 'pt-ph';
      ph.setAttribute('data-lab-skip', '');
      const label = document.createElement('span');
      label.className = 'pt-ph__label';
      label.textContent = LABEL;
      ph.appendChild(label);
      host.appendChild(ph);
      let svg = null, rp = null;
      if (mode === 'reveal') {
        svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('class', 'pt-reveal');
        svg.setAttribute('viewBox', '0 0 100 100');
        svg.setAttribute('preserveAspectRatio', 'none');
        rp = document.createElementNS(NS, 'path');
        rp.setAttribute('d', P.s2f);
        svg.appendChild(rp);
        host.appendChild(svg);
      }
      return { ph: ph, svg: svg, rp: rp };
    }

    function finish(parts, mode) {
      const ph = parts.ph, svg = parts.svg, rp = parts.rp;
      if (ph.dataset.done) return;
      ph.dataset.done = '1';
      ph.classList.add('is-done');
      if (mode === 'reveal' && rp) {
        // codrops 021 step2: full → in-between curve → unfilled
        tween(rp, P.s2f, P.s2c, 180, E.sineIn, () => {
          tween(rp, P.s2c, P.s2u, 640, E.p4out, () => { if (svg.parentNode) svg.remove(); });
        });
      }
      setTimeout(() => { if (ph.parentNode) ph.remove(); }, 460);
    }

    /* mode: 'reveal' (codrops arc) | 'fade' (plain fade-out)
     * lazy: when true, skip the placeholder entirely if decode() resolves
     *       within DEFER_MS — used by ABOUT so already-loaded images never
     *       flash an empty loading box on repeat presentation. */
    function attach(img, host, mode, lazy) {
      if (!img || seen.has(img)) return;
      seen.add(img);
      const started = performance.now();
      let parts = null;
      let settled = false;
      // 手机浏览器对大图会边下边扫描渲染（先局部后全部）。解码完成前先隐藏
      // 图片本身，lazy 的 90ms 空窗期就只剩黑底，不会再闪半张扫描中的图。
      if (lazy) img.style.visibility = 'hidden';
      const showImage = () => { if (lazy) img.style.visibility = ''; };

      const ensureParts = () => {
        if (!parts) {
          // only stretch the viewer wrapper while a placeholder is actually
          // on screen; fast paths never call this, so they stay natural-height.
          if (host && host.classList && host.classList.contains('is-viewer')) {
            host.classList.add('is-loading');
          }
          parts = addPlaceholder(host, mode);
        }
        return parts;
      };
      const done = () => {
        if (settled) return;
        settled = true;
        showImage();
        // release the viewer's loading-only min-height so each image returns
        // to its natural height and the media-list gap stays even.
        if (host && host.classList) host.classList.remove('is-loading');
        const p = ensureParts();
        const wait = Math.max(0, MIN_PH - (performance.now() - started));
        setTimeout(() => finish(p, mode), wait);
      };
      const onReady = () => {
        if (settled) return;
        whenDecoded(img, () => {
          // already decoded fast (cache/hit): never show a placeholder.
          // Also release the viewer's loading-only min-height here, otherwise
          // a fast path that skips done() would leave the wrapper stretched.
          if (lazy && performance.now() - started < DEFER_MS && !parts) {
            settled = true;
            showImage();
            if (host && host.classList) host.classList.remove('is-loading');
            return;
          }
          done();
        });
      };

      if (!lazy) ensureParts(); // PROJECTS: always show the placeholder box

      if (img.complete && img.naturalWidth) {
        onReady();
      } else {
        // for lazy images, only create the placeholder if loading is slow
        if (lazy) setTimeout(() => { if (!settled && !parts) ensureParts(); }, DEFER_MS);
        img.addEventListener('load', onReady, { once: true });
        img.addEventListener('error', done, { once: true });
      }
      // safety net: never leave a card black forever
      setTimeout(() => { if (!settled) done(); }, 15000);
    }

    // 1) PROJECTS gallery — codrops arc reveal
    const gallery = document.getElementById('gallery');
    if (gallery) {
      new MutationObserver(mutations => {
        mutations.forEach(m => m.addedNodes.forEach(n => {
          if (n.nodeType === 1 && n.classList && n.classList.contains('gallery__item')) {
            const img = n.querySelector('img');
            if (img) attach(img, n, 'reveal');
          }
        }));
      }).observe(gallery, { childList: true });
      gallery.querySelectorAll('.gallery__item').forEach(n => {
        const img = n.querySelector('img');
        if (img) attach(img, n, 'reveal');
      });
    }

    // 2) PROJECTS full-screen viewer — codrops arc reveal, every media image.
    // renderViewer() rebuilds #viewerInner.innerHTML on open AND on each
    // prev/next flip, so watch the subtree for fresh .viewer__media images.
    const viewerInner = document.getElementById('viewerInner');
    if (viewerInner) {
      const handleViewerNode = n => {
        if (n.nodeType !== 1 || !n.classList) return;
        const imgs = [];
        if (n.tagName === 'IMG' && n.classList.contains('viewer__media')) imgs.push(n);
        n.querySelectorAll && n.querySelectorAll('img.viewer__media').forEach(i => imgs.push(i));
        imgs.forEach(img => {
          if (img.__ptWrapped) return;
          img.__ptWrapped = true;
          const wrap = document.createElement('div');
          wrap.className = 'pt-img-wrap is-viewer';
          img.parentNode.insertBefore(wrap, img);
          wrap.appendChild(img);
          // lazy: only show the black yzaaing placeholder + arc reveal when the
          // image is genuinely slow. Cache hits / instant decode show straight.
          attach(img, wrap, 'reveal', true);
        });
      };
      new MutationObserver(mutations => {
        mutations.forEach(m => m.addedNodes.forEach(handleViewerNode));
      }).observe(viewerInner, { childList: true, subtree: true });
      viewerInner.querySelectorAll('img.viewer__media').forEach(img => handleViewerNode(img));
    }

    // 3) ABOUT desk sheets — plain fade-out, lazy (skip if already loaded)
    const desk = document.getElementById('aboutDesk');
    if (desk) {
      const handleSheet = n => {
        if (n.nodeType !== 1 || !n.classList || !n.classList.contains('sheet')) return;
        const inner = n.querySelector('.sheet__inner');
        const img = inner ? inner.querySelector('img') : null;
        if (img) attach(img, inner, 'fade', true);
      };
      new MutationObserver(mutations => {
        mutations.forEach(m => m.addedNodes.forEach(handleSheet));
      }).observe(desk, { childList: true, subtree: true });
      desk.querySelectorAll('.sheet').forEach(handleSheet);
    }

    // 4) Archive viewer big image — src swaps on page flip, re-arm each time.
    // Lazy: only show the placeholder if the page actually takes time to load.
    function watchArchive(img) {
      if (!img || img.__ptWatched) return;
      img.__ptWatched = true;
      const wrap = document.createElement('div');
      wrap.className = 'pt-img-wrap is-arch';
      img.parentNode.insertBefore(wrap, img);
      wrap.appendChild(img);
      let current = null;
      function reset() {
        if (current && current.ph.parentNode) current.ph.remove();
        current = null;
        const started = performance.now();
        let parts = null, settled = false;
        const ensureParts = () => {
          if (!parts) { parts = addPlaceholder(wrap, 'fade'); current = parts; }
        };
        const done = () => {
          if (settled) return;
          settled = true;
          ensureParts();
          const wait = Math.max(0, MIN_PH - (performance.now() - started));
          setTimeout(() => finish(parts, 'fade'), wait);
        };
        const onReady = () => whenDecoded(img, () => {
          if (performance.now() - started < DEFER_MS && !parts) { settled = true; return; }
          done();
        });
        if (img.complete && img.naturalWidth) onReady();
        else {
          setTimeout(() => { if (!settled && !parts) ensureParts(); }, DEFER_MS);
          img.addEventListener('load', onReady, { once: true });
          img.addEventListener('error', done, { once: true });
        }
        setTimeout(() => { if (!settled) done(); }, 15000);
      }
      new MutationObserver(mutations => {
        mutations.forEach(m => {
          if (m.attributeName === 'src' && img.getAttribute('src')) reset();
        });
      }).observe(img, { attributes: true, attributeFilter: ['src'] });
      if (img.getAttribute('src')) reset();
    }
    const archImg = document.getElementById('archiveViewerImg');
    if (archImg) watchArchive(archImg);
    new MutationObserver(mutations => {
      mutations.forEach(m => m.addedNodes.forEach(n => {
        if (n.nodeType === 1 && n.id === 'archiveViewer') {
          const img = n.querySelector('#archiveViewerImg');
          if (img) watchArchive(img);
        }
      }));
    }).observe(document.body, { childList: true });
  }

  /* small read-only hook used only to verify the rapid-click timing */
  window.__PT_DEBUG = function () {
    return {
      version: VERSION,
      scale: nextScale,
      totalMs: Math.round(BASE_TOTAL * nextScale),
      minTotalMs: MIN_TOTAL,
      activeNavTweens: activeNavTweens.size,
      busy: busy,
      lastClickAt: lastClickAt
    };
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setupImageReveal);
  } else {
    setupImageReveal();
  }
})();
