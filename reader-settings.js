/* MAUVOISIN — article reader settings
 * Gear in the reader bar: theme, browsing mode, close.
 * Loaded after deploy.js / app.js so it can wrap the public reader API.
 */
(function(){
  'use strict';

  var VERSION = '20261225.04';
  var KEY_MODE = 'mauvoisin_reader_mode_v2';       // 'scroll' | 'page'

  var reader = null, bodyEl = null, actions = null;
  var gear = null, panel = null, scrim = null;
  var suppressClick = false;
  var swapTimer = 0, turnLocked = false, turnLockTimer = 0;

  var originalHTML = null;
  var pages = [], pageStarts = [], pageIndex = 0;

  function getMode(){
    try { return localStorage.getItem(KEY_MODE) === 'page' ? 'page' : 'scroll'; }
    catch (_) { return 'scroll'; }
  }

  function ensureGear(){
    if(!gear || !actions) return;
    if(gear.parentNode !== actions) actions.appendChild(gear);
  }

  function buildUI(){
    gear = document.createElement('button');
    gear.type = 'button';
    gear.className = 'rs-gear';
    gear.setAttribute('data-cursor-title', 'SETTINGS');
    gear.setAttribute('aria-label', '阅读器设置');
    gear.innerHTML = '<span aria-hidden="true">⚙</span>';
    gear.addEventListener('click', function(e){ e.stopPropagation(); togglePanel(); });
    actions.appendChild(gear);

    scrim = document.createElement('div');
    scrim.className = 'rs-scrim';
    scrim.addEventListener('click', closePanel);
    document.body.appendChild(scrim);

    panel = document.createElement('div');
    panel.className = 'rs-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', '阅读器设置');
    panel.innerHTML =
      '<button type="button" class="rs-btn rs-btn--locate rs-theme" data-cursor-title="DARK / LIGHT" aria-label="切换主题"><span class="rs-theme__label">DARK</span></button>' +
      '<button type="button" class="rs-btn rs-btn--resize rs-mode" data-cursor-title="MODE" aria-label="切换浏览模式"><span class="rs-mode__label rs-mode__label--current">SCROLL</span><span class="rs-mode__label rs-mode__label--preview" aria-hidden="true">PAGE</span></button>' +
      '<button type="button" class="rs-btn rs-btn--go rs-close" data-cursor-title="CLOSE" aria-label="关闭设置"><span class="rs-close__mark">×</span></button>';
    document.body.appendChild(panel);

    // Springy magnetic pull on the three panel buttons (not on the gear):
    // underdamped so it overshoots slightly and settles back with a bounce.
    Array.prototype.forEach.call(panel.querySelectorAll('.rs-btn'), function(btn){
      var mx = 0, my = 0, vx = 0, vy = 0, tx = 0, ty = 0, raf = 0;
      function step(){
        vx = (vx + (tx - mx) * 0.28) * 0.66;
        vy = (vy + (ty - my) * 0.28) * 0.66;
        mx += vx; my += vy;
        btn.style.setProperty('--mx', mx.toFixed(2) + 'px');
        btn.style.setProperty('--my', my.toFixed(2) + 'px');
        if(Math.abs(tx - mx) > 0.1 || Math.abs(ty - my) > 0.1 || Math.abs(vx) > 0.1 || Math.abs(vy) > 0.1){
          raf = requestAnimationFrame(step);
        } else {
          mx = tx; my = ty; vx = 0; vy = 0; raf = 0;
          btn.style.setProperty('--mx', mx.toFixed(2) + 'px');
          btn.style.setProperty('--my', my.toFixed(2) + 'px');
        }
      }
      function kick(){ if(!raf) raf = requestAnimationFrame(step); }
      btn.addEventListener('mousemove', function(e){
        var r = btn.getBoundingClientRect();
        tx = (e.clientX - (r.left + r.width / 2)) * 0.22;
        ty = (e.clientY - (r.top + r.height / 2)) * 0.22;
        kick();
      });
      btn.addEventListener('mouseleave', function(){ tx = 0; ty = 0; kick(); });
    });

    panel.querySelector('.rs-close').addEventListener('click', closePanel);
    panel.querySelector('.rs-theme').addEventListener('click', function(){
      if(typeof window.toggleTheme === 'function') window.toggleTheme();
    });
    panel.querySelector('.rs-mode').addEventListener('click', toggleMode);
  }

  function syncTheme(){
    if(!panel) return;
    var t = document.documentElement.getAttribute('data-theme') || 'dark';
    var label = panel.querySelector('.rs-theme__label');
    if(label) label.textContent = t.toUpperCase();
  }

  // The MODE button always shows the active mode; hovering previews the other
  // one, leaving restores it, and clicking switches to it without closing the panel.
  function syncMode(){
    if(!panel) return;
    var mode = getMode();
    var cur = panel.querySelector('.rs-mode__label--current');
    var prev = panel.querySelector('.rs-mode__label--preview');
    var btn = panel.querySelector('.rs-mode');
    if(cur) cur.textContent = mode === 'page' ? 'PAGE' : 'SCROLL';
    if(prev) prev.textContent = mode === 'page' ? 'SCROLL' : 'PAGE';
    if(btn) btn.setAttribute('aria-pressed', mode === 'page' ? 'true' : 'false');
  }

  // Flatten the reader into indivisible blocks. A paragraph is one block, so
  // pagination never cuts text in the middle of a paragraph.
  function isBlankSpacer(node){
    if(!node || node.nodeType !== 1) return false;
    if(node.querySelector('img, hr, table, pre, blockquote, ul, ol, video')) return false;
    return !node.textContent.trim();
  }

  function collectBlocks(root){
    var out = [];
    Array.prototype.forEach.call(root.children, function(node){
      if(node.id === 'articleContent'){
        Array.prototype.forEach.call(node.childNodes, function(ch){
          if(ch.nodeType === 1){
            // Empty spacer divs are layout gaps, not natural paragraphs.
            if(!isBlankSpacer(ch)) out.push(ch);
          } else if(ch.nodeType === 3 && ch.nodeValue && ch.nodeValue.trim()){
            var p = document.createElement('p');
            p.textContent = ch.nodeValue.trim();
            out.push(p);
          }
        });
      } else {
        out.push(node);
      }
    });
    return out;
  }

  function blocksFromHTML(html){
    var tmp = document.createElement('div');
    tmp.innerHTML = html || '';
    return collectBlocks(tmp);
  }

  // Headings act as chapter breaks in PAGE mode: every h1-h6 starts a new page
  // together with the content that follows it. A wrapper that contains only a
  // heading counts too, so <div><h1>...</h1></div> behaves the same as <h1>.
  function isFrontMatter(node){
    if(!node || node.nodeType !== 1 || !node.matches) return false;
    return !!node.matches('.article-reader__doc-title, .article-reader__doc-meta, .article-summaries, .article-front-divider, .article-reader__wordcount');
  }

  function isHeadingBlock(node){
    if(!node || node.nodeType !== 1 || !node.tagName) return false;
    // The document title is cover/front matter, not a chapter break.
    if(isFrontMatter(node)) return false;
    if(/^H[1-6]$/.test(node.tagName)) return true;
    if(!node.querySelector) return false;
    if(!node.querySelector('h1,h2,h3,h4,h5,h6')) return false;
    var clone = node.cloneNode(true);
    Array.prototype.forEach.call(clone.querySelectorAll('h1,h2,h3,h4,h5,h6'), function(h){
      h.parentNode.removeChild(h);
    });
    return !clone.textContent.trim();
  }

  function fontFromHTML(html){
    var tmp = document.createElement('div');
    tmp.innerHTML = html || '';
    var c = tmp.querySelector('#articleContent');
    return c ? (c.getAttribute('data-font') || 'medium') : 'medium';
  }

  // app.js / deploy.js 的滚动渐显给段落加 .reveal-item（opacity:0），并用
  // IntersectionObserver 观察具体节点。分页/切模式重建 innerHTML 后，旧 observer
  // 观察的是已丢弃的节点，新段落会永远停在 opacity:0（整页全黑）。
  // 因此每次由本模块重建 DOM 后，直接把所有段落标记为已显示。
  function revealBlocks(root){
    if(!root) return;
    Array.prototype.forEach.call(root.querySelectorAll('.reveal-item'), function(el){
      el.classList.add('is-revealed', 'no-reveal');
    });
  }

  function availablePageHeight(){
    var cs = window.getComputedStyle(bodyEl);
    var top = parseFloat(cs.paddingTop) || 0;
    var bottom = parseFloat(cs.paddingBottom) || 0;
    return Math.max(180, (reader.clientHeight || window.innerHeight) - top - bottom - 8);
  }

  function makeContent(font){
    var c = document.createElement('div');
    c.className = 'article-reader__content';
    c.setAttribute('data-font', font);
    return c;
  }

  function buildPages(startIndex){
    if(!bodyEl) return;
    if(originalHTML == null) originalHTML = bodyEl.innerHTML;

    var font = fontFromHTML(originalHTML);
    var blocks = blocksFromHTML(originalHTML);
    var avail = availablePageHeight();
    var measure = document.createElement('div');
    measure.className = 'article-reader__body rs-pagination-measure';
    measure.style.width = (bodyEl.getBoundingClientRect().width || 680) + 'px';
    reader.appendChild(measure);

    var measureContent = makeContent(font);
    measure.appendChild(measureContent);
    var groups = [], group = [];

    function resetMeasure(){
      while(measure.firstChild) measure.removeChild(measure.firstChild);
      measureContent = makeContent(font);
      measure.appendChild(measureContent);
      group = [];
    }
    function flushPage(){
      if(group.length) groups.push(group);
      resetMeasure();
    }

    blocks.forEach(function(block){
      var clone = block.cloneNode(true);
      // Front matter (doc title, meta, summary) stays with the first chapter
      // heading so the opening page is never a blank cover page.
      if(isHeadingBlock(block) && group.length && !group.every(isFrontMatter)) flushPage();
      measureContent.appendChild(clone);
      if(measureContent.scrollHeight > avail && group.length){
        measureContent.removeChild(clone);
        var last = group[group.length - 1];
        if(isHeadingBlock(last)){
          // Never strand a heading alone at the bottom of a page: carry it to
          // the next page with the following block, unless that block is itself
          // taller than a full page (then keep the heading on its own page).
          var heading = group.pop();
          measureContent.removeChild(heading);
          flushPage();
          measureContent.appendChild(heading);
          measureContent.appendChild(clone);
          if(measureContent.scrollHeight > avail){
            measureContent.removeChild(clone);
            groups.push([heading]);
            resetMeasure();
            measureContent.appendChild(clone);
          }
          group.push(clone);
        } else {
          flushPage();
          measureContent.appendChild(clone);
          group.push(clone);
        }
        // An oversized single block stays alone: never split a paragraph.
      } else {
        group.push(clone);
      }
    });
    flushPage();
    if(measure.parentNode) measure.parentNode.removeChild(measure);

    pages = [];
    pageStarts = [];
    var cursor = 0;
    groups.forEach(function(items){
      var page = document.createElement('div');
      page.className = 'article-reader__page';
      var content = makeContent(font);
      items.forEach(function(item){ content.appendChild(item); });
      page.appendChild(content);
      pages.push(page);
      pageStarts.push(cursor);
      cursor += items.length;
    });

    bodyEl.innerHTML = '';
    pages.forEach(function(page){ bodyEl.appendChild(page); });
    revealBlocks(bodyEl);
    reader.classList.add('rs-pages-built');

    var target = 0;
    if(startIndex != null){
      for(var i = pageStarts.length - 1; i >= 0; i--){
        if(pageStarts[i] <= startIndex){ target = i; break; }
      }
    }
    pageIndex = Math.max(0, Math.min(pages.length - 1, target));
    renderPage(false);
  }

  function renderPage(){
    pages.forEach(function(page, i){
      if(i === pageIndex) page.classList.add('is-current');
      else page.classList.remove('is-current');
    });
    reader.scrollTop = 0;
    syncTocActive();
  }

  // Highlight the chapter the reader is currently on in the CONTENTS list.
  // Headings carry id="hd_N" from generateTOC()/updateTOC(), matching the
  // Nth .article-toc__item (and surviving pagination because blocks are cloned).
  function activeHeadingId(){
    if(!reader || !bodyEl) return null;
    if(getMode() === 'page' && pages.length){
      for(var i = Math.min(pageIndex, pages.length - 1); i >= 0; i--){
        var hs = pages[i].querySelectorAll('[id^="hd_"]');
        if(hs.length) return hs[hs.length - 1].id;
      }
      return null;
    }
    var r = reader.getBoundingClientRect();
    var all = bodyEl.querySelectorAll('[id^="hd_"]');
    var found = null;
    for(var j = 0; j < all.length; j++){
      if(all[j].getBoundingClientRect().top <= r.top + 200) found = all[j].id;
      else break;
    }
    return found;
  }

  function syncTocActive(){
    var toc = document.getElementById('articleToc');
    if(!toc || !toc.classList.contains('is-visible')) return;
    var items = toc.querySelectorAll('.article-toc__item');
    if(!items.length) return;
    var active = activeHeadingId();
    var idx = active ? parseInt(active.slice(3), 10) : -1;
    for(var i = 0; i < items.length; i++){
      if(i === idx) items[i].classList.add('is-active');
      else items[i].classList.remove('is-active');
    }
    var title = toc.querySelector('.article-toc__title');
    if(title){
      var prog = title.querySelector('.article-toc__progress');
      if(!prog){
        prog = document.createElement('span');
        prog.className = 'article-toc__progress';
        title.appendChild(prog);
      }
      function pad(n){ return n < 10 ? '0' + n : '' + n; }
      prog.textContent = (idx >= 0 ? pad(idx + 1) : '00') + ' / ' + pad(items.length);
    }
  }

  function currentStartIndex(){
    if(!pageStarts.length) return 0;
    return pageStarts[Math.min(pageIndex, pageStarts.length - 1)] || 0;
  }

  function restoreScrollMode(startIndex){
    if(originalHTML != null) bodyEl.innerHTML = originalHTML;
    revealBlocks(bodyEl);
    reader.classList.remove('rs-pages-built');
    pages = [];
    pageStarts = [];

    requestAnimationFrame(function(){
      var blocks = collectBlocks(bodyEl);
      var idx = startIndex || 0;
      if(idx > 0 && blocks[idx]){
        var top = blocks[idx].getBoundingClientRect().top - reader.getBoundingClientRect().top + reader.scrollTop;
        reader.scrollTop = Math.max(0, top - 8);
      } else {
        reader.scrollTop = 0;
      }
      syncTocActive();
    });
  }

  function applyMode(){
    if(!reader || !bodyEl) return;
    // EDIT mode renders a contenteditable editor, never paginate it.
    if(bodyEl.querySelector('#articleEditor, .editor-toolbar')){
      reader.classList.remove('is-paginated', 'rs-pages-built');
      pages = [];
      pageStarts = [];
      return;
    }
    var mode = getMode();
    var wasPaginated = reader.classList.contains('is-paginated');
    var start = currentStartIndex();
    var hasPages = reader.classList.contains('rs-pages-built') && pages.length > 0 &&
      !!bodyEl.querySelector('.article-reader__page.is-current');
    reader.classList.toggle('is-paginated', mode === 'page');

    syncMode();

    if(mode === 'page'){
      if(hasPages) renderPage();
      else buildPages(start);
    } else if(wasPaginated && hasPages){
      restoreScrollMode(start);
    } else if(!hasPages){
      // Stale pagination classes with unrebuilt DOM: clear so the normal
      // scroll-reveal observer can light paragraphs up again.
      reader.classList.remove('rs-pages-built');
      pages = [];
      pageStarts = [];
    }
    syncTocActive();
  }

  function toggleMode(){
    var next = getMode() === 'page' ? 'scroll' : 'page';
    try { localStorage.setItem(KEY_MODE, next); } catch (_) {}
    applyMode();
    // Keep the settings panel open (same as DARK/LIGHT). Right after a click,
    // show the newly fixed mode even though the pointer is still on the button;
    // only preview the other mode again after the pointer leaves and returns.
    var btn = panel && panel.querySelector('.rs-mode');
    if(btn){
      btn.classList.add('is-suppressed');
      var release = function(){
        btn.classList.remove('is-suppressed');
        btn.removeEventListener('mouseleave', release);
      };
      btn.addEventListener('mouseleave', release);
    }
  }

  function lockTurn(ms){
    turnLocked = true;
    clearTimeout(turnLockTimer);
    turnLockTimer = setTimeout(function(){ turnLocked = false; }, ms);
  }

  function turnPage(dir, force){
    if(getMode() !== 'page' || !pages.length) return;
    if(dialogOpen() || (!force && turnLocked)) return;
    var next = pageIndex + dir;
    if(next < 0 || next >= pages.length) return;
    // Clicks use a cooldown so rapid double-taps never skip a page.
    if(!force) lockTurn(420);
    // Flush a pending animation first so a rapid second turn can never swallow
    // the previous page: every intentional turn must commit its own page.
    if(swapTimer){
      clearTimeout(swapTimer);
      swapTimer = 0;
      renderPage();
      bodyEl.classList.remove('is-turning');
    }
    pageIndex = next;
    bodyEl.classList.add('is-turning');
    swapTimer = setTimeout(function(){
      swapTimer = 0;
      renderPage();
      bodyEl.classList.remove('is-turning');
    }, 140);
  }

  function dialogOpen(){
    if(panel && panel.classList.contains('is-open')) return true;
    // A leftover .modal.is-open must never lock scrolling inside the reader.
    if(reader && reader.classList.contains('is-open')) return false;
    return !!(document.querySelector('.modal.is-open'));
  }

  function canScrollWithin(el, dy){
    while(el && el !== document.body && el !== document.documentElement){
      var st = window.getComputedStyle(el);
      if(st.overflowY === 'auto' || st.overflowY === 'scroll'){
        var max = el.scrollHeight - el.clientHeight;
        if(dy > 0 && el.scrollTop < max - 1) return true;
        if(dy < 0 && el.scrollTop > 1) return true;
      }
      el = el.parentElement;
    }
    return false;
  }

  function blockBackgroundScroll(e){
    if(!dialogOpen()) return;
    var t = e.target;
    var inside = t && t.closest && (t.closest('.rs-panel') || t.closest('.modal'));
    if(inside && e.type === 'wheel' && canScrollWithin(t, e.deltaY || 0)) return;
    if(inside && e.type !== 'wheel') return;
    e.preventDefault();
  }

  function openPanel(){
    if(!panel) return;
    syncTheme();
    panel.classList.add('is-open');
    if(scrim) scrim.classList.add('is-open');
    if(gear) gear.classList.add('is-active');
    document.body.classList.add('rs-panel-open');
  }

  function closePanel(){
    if(panel) panel.classList.remove('is-open');
    if(scrim) scrim.classList.remove('is-open');
    if(gear) gear.classList.remove('is-active');
    document.body.classList.remove('rs-panel-open');
    suppressClick = false;
    turnLocked = false;
    clearTimeout(turnLockTimer);
  }

  function togglePanel(){
    if(panel && panel.classList.contains('is-open')) closePanel();
    else openPanel();
  }

  function addReaderEvents(){
    reader.addEventListener('click', function(e){
      if(suppressClick){ suppressClick = false; return; }
      if(getMode() !== 'page') return;
      var t = e.target;
      if(t && t.closest && t.closest('.article-reader__bar, .article-reader__nav, .rs-panel, .rs-scrim, button, a, input, select, textarea, [contenteditable="true"]')) return;
      if((window.getSelection() || {}).toString()) return;
      var r = reader.getBoundingClientRect();
      var upper = (e.clientY - r.top) < r.height / 2;
      turnPage(upper ? -1 : 1); // upper = previous, lower = next
    });

    // PAGE mode is click-only: wheel / swipe / arrow keys never turn pages.
    // Swallow wheel so the trackpad cannot scroll the page behind the reader.
    reader.addEventListener('wheel', function(e){
      if(getMode() === 'page' && !dialogOpen()) e.preventDefault();
    }, { passive: false });

    var tocRaf = 0;
    reader.addEventListener('scroll', function(){
      if(getMode() === 'page' || tocRaf) return;
      tocRaf = requestAnimationFrame(function(){ tocRaf = 0; syncTocActive(); });
    }, { passive: true });

    // In PAGE mode the native scrollToHeading() cannot scroll the reader, so
    // clicking a CONTENTS item jumps straight to the page holding that heading.
    document.addEventListener('click', function(e){
      var item = e.target && e.target.closest && e.target.closest('#articleToc .article-toc__item');
      if(!item || getMode() !== 'page' || !pages.length) return;
      var items = item.parentNode.querySelectorAll('.article-toc__item');
      var idx = Array.prototype.indexOf.call(items, item);
      var target = document.getElementById('hd_' + idx);
      if(!target) return;
      e.preventDefault();
      e.stopPropagation();
      for(var i = 0; i < pages.length; i++){
        if(pages[i].contains(target)){
          clearTimeout(swapTimer);
          swapTimer = 0;
          bodyEl.classList.remove('is-turning');
          pageIndex = i;
          renderPage();
          break;
        }
      }
    }, true);

    document.addEventListener('keydown', function(e){
      if(e.key === 'Escape' && panel && panel.classList.contains('is-open')) closePanel();
    });

    document.addEventListener('wheel', blockBackgroundScroll, { passive: false });
    document.addEventListener('touchmove', blockBackgroundScroll, { passive: false });

    var resizeTimer = 0;
    window.addEventListener('resize', function(){
      if(getMode() !== 'page' || !reader.classList.contains('is-open')) return;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function(){
        var start = currentStartIndex();
        buildPages(start);
      }, 180);
    });
  }

  // app.js / deploy.js also call their local openArticleReader() directly
  // (article card click, EDIT, LOCK, NEW, prev/next), which never reaches
  // window.openArticleReader. Watch the reader body so every rebuild is synced.
  function observeBody(){
    if(!window.MutationObserver) return;
    var mo = new MutationObserver(function(){
      if(!reader || !bodyEl || !reader.classList.contains('is-open')) return;
      ensureGear();
      // A paginated DOM is built by this module and already in sync.
      if(bodyEl.querySelector('.article-reader__page')) return;
      originalHTML = null;
      pages = [];
      pageStarts = [];
      pageIndex = 0;
      reader.classList.remove('rs-pages-built');
      clearTimeout(swapTimer);
      turnLocked = false;
      bodyEl.classList.remove('is-turning');
      applyMode();
    });
    mo.observe(bodyEl, { childList: true });
  }

  function wrapReaderAPI(){
    var origOpen = window.openArticleReader;
    if(typeof origOpen === 'function'){
      window.openArticleReader = function(){
        originalHTML = null;
        pages = [];
        pageStarts = [];
        pageIndex = 0;
        reader.classList.remove('rs-pages-built');
        var ret = origOpen.apply(this, arguments);
        ensureGear();
        applyMode();
        return ret;
      };
    }

    var origClose = window.closeArticleReader;
    if(typeof origClose === 'function'){
      window.closeArticleReader = function(){
        closePanel();
        var toc = document.getElementById('articleToc');
        if(toc) Array.prototype.forEach.call(toc.querySelectorAll('.article-toc__item.is-active'), function(el){
          el.classList.remove('is-active');
        });
        return origClose.apply(this, arguments);
      };
    }
  }

  function observeToc(){
    if(!window.MutationObserver) return;
    var toc = document.getElementById('articleToc');
    if(!toc) return;
    var mo = new MutationObserver(function(){
      if(reader && reader.classList.contains('is-open')) syncTocActive();
    });
    mo.observe(toc, { childList: true });
  }

  function observeTheme(){
    if(!window.MutationObserver) return;
    var mo = new MutationObserver(syncTheme);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }

  function init(){
    // The site always opens in continuous SCROLL mode; PAGE is opt-in per visit.
    try { localStorage.setItem(KEY_MODE, 'scroll'); } catch (_) {}
    reader = document.getElementById('articleReader');
    bodyEl = document.getElementById('articleReaderBody');
    if(!reader || !bodyEl) return;
    actions = reader.querySelector('.article-reader__actions');
    if(!actions) return;

    reader.classList.add('has-settings');
    buildUI();
    if(window.MutationObserver){
      var actionsObserver = new MutationObserver(ensureGear);
      actionsObserver.observe(actions, { childList: true });
    }
    wrapReaderAPI();
    observeBody();
    observeToc();
    observeTheme();
    addReaderEvents();
    applyMode();
    syncTheme();

    window.__READER_SETTINGS_VERSION = VERSION;
    window.__READER_SETTINGS_DEBUG = {
      open: openPanel,
      close: closePanel,
      mode: getMode,
      setMode: function(m){ try { localStorage.setItem(KEY_MODE, m === 'page' ? 'page' : 'scroll'); } catch (_) {} applyMode(); },
      turn: turnPage,
      tocActive: function(){
        var el = document.querySelector('#articleToc .article-toc__item.is-active');
        return el ? el.textContent : null;
      },
      page: function(){ return { index: pageIndex, count: pages.length, start: currentStartIndex() }; }
    };
  }

  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
