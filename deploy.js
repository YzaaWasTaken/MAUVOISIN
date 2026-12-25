(function(){
"use strict";

/* 固定浏览器页面缩放：屏蔽 Chrome 的 ctrl+滚轮 / 触控板捏合、Safari gesture 事件、
   以及 Ctrl/⌘ + +/-/0 快捷键，缩放手势只作用于聚焦图片，不把整个网站放大缩小 */
(function lockBrowserZoom(){
  window.addEventListener('wheel', e => {
    if(e.ctrlKey || e.metaKey) e.preventDefault();
  }, {passive:false});
  ['gesturestart','gesturechange','gestureend'].forEach(type => {
    window.addEventListener(type, e => e.preventDefault(), {passive:false});
  });
  window.addEventListener('keydown', e => {
    if((e.ctrlKey || e.metaKey) && ['=','+','-','_','0'].includes(e.key)) e.preventDefault();
  });
})();

const THEME_KEY = 'mauvoisin_theme_v2';
const CONTACT_KEY = 'mauvoisin_contact_v2';
const VIEW_KEY = 'mauvoisin_lab_view';
// Entry always starts on PROJECTS. A previous ABOUT / ARTICLES selection is
// never restored, so a fresh visit and a refresh both land on the same tab.
// Deploy version: no IndexedDB, loads from data.json

const APP = {
  db: null, items: [], aboutMedia: [], audio: [], branches: [], sheets: [],
  articleFolders: [], articles: [],
  view: 'projects', admin: false, theme: 'dark',
  activeBranch: null, activeFilters: [], aboutSearch: '',
  activeArticleFolder: null, activeArticle: null, articleEditMode: false,
  viewerIndex: 0, cursorX: 0, cursorY: 0,
  deskLayouts: {}, // branchId -> {x,y,rot,z,scale,ratio}[] 初始摆放快照
  contact: null    // {head,note,mail} 联系方式，来自 data.json
};
const DEFAULT_CONTACT = {
  head: 'Mail / social / commission enquiries.',
  note: '爱我与犬，牧我饮溪。',
  mail: '3360513967@qq.com'
};
function getContact(){
  const c = APP.contact || {};
  return {
    head: (c.head != null && c.head !== '') ? c.head : DEFAULT_CONTACT.head,
    note: (c.note != null && c.note !== '') ? c.note : DEFAULT_CONTACT.note,
    mail: (c.mail != null && c.mail !== '') ? c.mail : DEFAULT_CONTACT.mail
  };
}
const BIND_CAND = {};   // 装订候选（仅本次会话，不落库）
let ARCHIVE_VIEW_ID = null;
let ARCHIVE_CLOSE_TIMER = null;
const MOBILE_QUERY = '(max-width: 768px), (pointer: coarse)';
const mobileMQ = window.matchMedia ? window.matchMedia(MOBILE_QUERY) : null;
function isMobileLayout(){ return mobileMQ ? mobileMQ.matches : window.innerWidth <= 768; }

/* ============================================================
   INDEXEDDB
   ============================================================ */
function openDB(){
  return new Promise((res,rej)=>{
    const r = indexedDB.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = e => {
      const db = e.target.result;
      if(!db.objectStoreNames.contains('media')) db.createObjectStore('media',{keyPath:'id'});
      if(!db.objectStoreNames.contains('aboutMedia')) db.createObjectStore('aboutMedia',{keyPath:'id'});
      if(!db.objectStoreNames.contains('audio')) db.createObjectStore('audio',{keyPath:'id'});
      if(!db.objectStoreNames.contains('branches')) db.createObjectStore('branches',{keyPath:'id'});
      if(!db.objectStoreNames.contains('sheets')) db.createObjectStore('sheets',{keyPath:'id'});
      if(!db.objectStoreNames.contains('meta')) db.createObjectStore('meta',{keyPath:'key'});
      if(!db.objectStoreNames.contains('articleFolders')) db.createObjectStore('articleFolders',{keyPath:'id'});
      if(!db.objectStoreNames.contains('articles')) db.createObjectStore('articles',{keyPath:'id'});
    };
    r.onsuccess = ()=>res(r.result);
    r.onerror = ()=>rej(r.error);
  });
}
function idbGetAll(){return Promise.resolve([])}
function idbPut(){return Promise.resolve()}
function idbDel(){return Promise.resolve()}

/* ============================================================
   BLOB URL CACHE
   ============================================================ */
const blobIds = new WeakMap();
let nextBlobId = 1;
const blobUrlCache = new Map();
function blobUrl(blob){
  if(!blob) return '';
  if(typeof blob === 'string') return blob;
  if(!blobIds.has(blob)) blobIds.set(blob, nextBlobId++);
  const id = blobIds.get(blob);
  if(blobUrlCache.has(id)) return blobUrlCache.get(id);
  const url = URL.createObjectURL(blob);
  blobUrlCache.set(id, url);
  return url;
}

/* ============================================================
   THEME
   ============================================================ */
function applyTheme(){
  document.documentElement.setAttribute('data-theme', APP.theme);
  document.getElementById('toggleLabel').textContent = APP.theme.toUpperCase();
  document.getElementById('themeToggle').classList.toggle('is-on', APP.theme==='light');
}
function toggleTheme(){
  APP.theme = APP.theme==='dark' ? 'light' : 'dark';
  localStorage.setItem(THEME_KEY, APP.theme);
  applyTheme();
}

/* ============================================================
   CURSOR SYSTEM
   ============================================================ */
function initCursor(){
  const cursorEl = document.getElementById('cursor');
  if(cursorEl) cursorEl.classList.add('is-ready');

  document.addEventListener('mousemove', e => {
    APP.cursorX = e.clientX;
    APP.cursorY = e.clientY;
    if(cursorEl){
      cursorEl.classList.add('is-ready');
      cursorEl.classList.remove('is-hidden');
    }
  });
  document.addEventListener('mousedown', () => { if(cursorEl) cursorEl.classList.add('is-down'); });
  document.addEventListener('mouseup', () => { if(cursorEl) cursorEl.classList.remove('is-down'); });

  document.addEventListener('mouseover', e => {
    const t = e.target.closest('[data-cursor-title]');
    const info = document.getElementById('cursorInfo');
    if(t){
      cursorEl?.classList.add('is-hover');
      const k = t.dataset.cursorKey || '';
      const v = t.dataset.cursorVal || '';
      const title = t.dataset.cursorTitle || '';
      let html = '';
      if(k||v){
        html += '<div class="cursor-info__stack">';
        if(k) html += '<span class="cursor-info__cell"><span>'+esc(k)+'</span></span>';
        if(v) html += '<span class="cursor-info__cell"><span>'+esc(v)+'</span></span>';
        html += '</div>';
      }
      if(title) html += '<span class="cursor-info__cell cursor-info__cell--outline"><span>'+esc(title)+'</span></span>';
      info.innerHTML = html;
      info.classList.add('is-visible');
    } else {
      cursorEl?.classList.remove('is-hover');
      info.classList.remove('is-visible');
    }
  });
}

/* ============================================================
   GALLERY (Projects)
   ============================================================ */
const GALLERY_COL_KEY = 'mauvoisin_gallery_cols';
const SIZES = ['1x1','2x1','1x2','2x2','full'];
const SIZE_LABELS = {'1x1':'1×1','2x1':'2W','1x2':'2H','2x2':'2×2','full':'FULL','1':'1×1','2w':'2W'};

function getGalleryCols(){return parseInt(localStorage.getItem(GALLERY_COL_KEY)||'4')}

function setGalleryCols(n){
  localStorage.setItem(GALLERY_COL_KEY, String(n));
  document.querySelectorAll('.cols-btn').forEach(b => b.classList.toggle('is-active', parseInt(b.dataset.cols)===n));
  renderProjects();
}

function computeUnit(){
  const cols = getGalleryCols();
  document.documentElement.style.setProperty('--gallery-cols', String(cols));
}

function hashCode(s){let h=0;for(let i=0;i<s.length;i++){h=((h<<5)-h)+s.charCodeAt(i);h|=0}return Math.abs(h)}

function getItemSize(item){
  let s = item.size || '1x1';
  if(s === '1') s = '1x1';
  if(s === '2w') s = '2x1';
  return s;
}

function renderProjects(){
  const grid = document.getElementById('gallery');
  const items = APP.items;
  computeUnit();

  document.getElementById('galleryEmpty').style.display = items.length ? 'none' : 'block';
  grid.style.display = items.length ? 'grid' : 'none';

  const filtered = items.filter(it => {
    if(!APP.activeFilters.length) return true;
    return APP.activeFilters.every(f => (it.tags||[]).includes(f));
  }).sort((a,b) => {
    const oa = a.order !== undefined ? a.order : 999999;
    const ob = b.order !== undefined ? b.order : 999999;
    if(oa !== ob) return oa - ob;
    return (a.created||0) - (b.created||0);
  });

  grid.innerHTML = '';
  filtered.forEach((item) => {
    const el = document.createElement('div');
    el.className = 'gallery__item';
    el.dataset.id = item.id;
    el.dataset.size = getItemSize(item);
    el.dataset.cursorTitle = item.title || '';
    el.dataset.cursorKey = (item.tags||[])[0] || '';
    el.dataset.cursorVal = (item.tags||[])[1] || '';
    el.addEventListener('click', (e) => {
      if(_reorderActive) return; // 排序模式下不打开 viewer
      openViewer(item.id);
    });
    el.draggable = _reorderActive;

    if(item.type === 'video'){
      const v = document.createElement('video');
      v.src = item.src || blobUrl(item.blob); v.muted = true; v.loop = true; v.autoplay = true; v.playsInline = true;
      v.draggable = false;
      el.appendChild(v);
    } else {
      const img = document.createElement('img');
      img.src = item.src || blobUrl(item.blob); img.alt = item.title || '';
      img.draggable = false;
      el.appendChild(img);
    }

    const extraCount = (item.gallery && item.gallery.length) || 0;
    if(extraCount > 0){
      const badge = document.createElement('div');
      badge.className = 'gallery__badge';
      badge.textContent = '⧉ ' + (extraCount + 1);
      el.appendChild(badge);
    }

    const ht = document.createElement('div');
    ht.className = 'gallery__hover-title';
    ht.textContent = item.title || '';
    el.appendChild(ht);

    if(item.tags && item.tags.length){
      const tw = document.createElement('div');
      tw.className = 'gallery__hover-tags';
      item.tags.slice(0,3).forEach(t => {
        const tag = document.createElement('span');
        tag.className = 'gallery__hover-tag';
        tag.textContent = t;
        tw.appendChild(tag);
      });
      el.appendChild(tw);
    }

    /* VIEW ONLY: edit / resize controls intentionally removed */

    grid.appendChild(el);
  });

  requestAnimationFrame(() => {
    grid.querySelectorAll('.gallery__item').forEach((el, i) => {
      setTimeout(() => el.classList.add('is-in'), i * 35);
    });
  });

  const empty = document.getElementById('galleryEmpty');
  if(!filtered.length && items.length){
    empty.style.display = 'block';
    empty.innerHTML = '<p>NO MATCHES</p><p style="font-size:10px;opacity:.6">Try removing a filter.</p>';
  } else {
    empty.style.display = items.length ? 'none' : 'block';
  }

  renderFilters();
  const fc = document.getElementById('footCount');
  if(fc) fc.textContent = items.length + ' WORK' + (items.length===1?'':'S');
}

/* ============================================================
   PROJECTS 拖拽排序 (Reorder Mode)
   ============================================================ */
let _reorderActive = false;
let _reorderDragId = null;

function toggleReorder(){
  _reorderActive = !_reorderActive;
  const btn = document.getElementById('orderToggleBtn');
  const grid = document.getElementById('gallery');
  if(btn) btn.classList.toggle('is-active', _reorderActive);
  if(grid) grid.classList.toggle('is-reordering', _reorderActive);

  // 立即更新已渲染 DOM 的 draggable 属性
  if(grid){
    grid.querySelectorAll('.gallery__item').forEach(el => {
      el.draggable = _reorderActive;
    });
  }

  if(_reorderActive){
    toast('拖拽图片调整顺序，完成后点击 ORDER 退出');
  } else {
    toast('排序已保存', true);
  }
}

function initReorderHandlers(){
  const grid = document.getElementById('gallery');
  if(!grid) return;

  grid.addEventListener('dragstart', (e) => {
    if(!_reorderActive) return;
    const item = e.target.closest('.gallery__item');
    if(!item) return;
    _reorderDragId = item.dataset.id;
    item.classList.add('is-dragging-reorder');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', item.dataset.id);
  });

  grid.addEventListener('dragend', (e) => {
    if(!_reorderActive) return;
    const item = e.target.closest('.gallery__item');
    if(item) item.classList.remove('is-dragging-reorder');
    grid.querySelectorAll('.gallery__item').forEach(el => el.classList.remove('is-drag-over'));
    _reorderDragId = null;
  });

  grid.addEventListener('dragover', (e) => {
    if(!_reorderActive) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const item = e.target.closest('.gallery__item');
    if(item && item.dataset.id !== _reorderDragId){
      grid.querySelectorAll('.gallery__item').forEach(el => el.classList.remove('is-drag-over'));
      item.classList.add('is-drag-over');
    }
  });

  grid.addEventListener('dragleave', (e) => {
    if(!_reorderActive) return;
    const item = e.target.closest('.gallery__item');
    if(item) item.classList.remove('is-drag-over');
  });

  grid.addEventListener('drop', async (e) => {
    if(!_reorderActive || !_reorderDragId) return;
    e.preventDefault();
    const targetItem = e.target.closest('.gallery__item');
    if(!targetItem || targetItem.dataset.id === _reorderDragId) return;

    const fromIdx = APP.items.findIndex(it => it.id === _reorderDragId);
    const toIdx = APP.items.findIndex(it => it.id === targetItem.dataset.id);
    if(fromIdx < 0 || toIdx < 0) return;

    const [moved] = APP.items.splice(fromIdx, 1);
    APP.items.splice(toIdx, 0, moved);

    for(let i = 0; i < APP.items.length; i++){
      APP.items[i].order = i;
      await idbPut('media', APP.items[i]);
    }

    renderProjects();
    // 重新加上 reorder class（renderProjects 会清空 grid）
    document.getElementById('gallery').classList.add('is-reordering');
  });
}

function renderFilters(){
  const wrap = document.getElementById('tagFilters');
  const tags = {};
  APP.items.forEach(it => (it.tags||[]).forEach(t => tags[t] = (tags[t]||0)+1));
  const sorted = Object.keys(tags).sort();
  wrap.innerHTML = '';
  sorted.forEach(t => {
    const el = document.createElement('span');
    el.className = 'filter-tag' + (APP.activeFilters.includes(t) ? ' is-active' : '');
    el.textContent = t;
    el.dataset.tag = t;
    el.innerHTML += '<span class="filter-tag__count">'+tags[t]+'</span>';
    el.onclick = () => toggleFilter(t);
    el.dataset.cursorTitle = 'FILTER: '+t;
    wrap.appendChild(el);
  });
}

function cycleItemSize(id){
  const item = APP.items.find(it => it.id === id);
  if(!item) return;
  const cur = getItemSize(item);
  let idx = SIZES.indexOf(cur);
  if(idx < 0) idx = 0;
  const next = SIZES[(idx+1) % SIZES.length];
  item.size = next;
  idbPut('media', item);
  renderProjects();
  toast('SIZE: ' + (SIZE_LABELS[next]||next), true);
}

function toggleFilter(tag){
  const i = APP.activeFilters.indexOf(tag);
  if(i>=0) APP.activeFilters.splice(i,1);
  else APP.activeFilters.push(tag);
  renderProjects();
}
function clearFilter(){
  APP.activeFilters = [];
  renderProjects();
}

/* ============================================================
   VIEWER
   ============================================================ */
function openViewer(id){
  const idx = APP.items.findIndex(it => it.id === id);
  if(idx<0) return;
  APP.viewerIndex = idx;
  renderViewer();
  // 每次打开都从顶部看起：viewer 复用同一元素，关闭时 scrollTop 会残留，
  // 下次打开若不清零，图片顶部会被截掉（看起来像只显示局部）。
  const viewerEl = document.getElementById('viewer');
  if(viewerEl) viewerEl.scrollTop = 0;
  viewerEl.classList.add('is-open');
  document.body.classList.add('modal-open');
}
function renderViewer(){
  const item = APP.items[APP.viewerIndex];
  if(!item) return;
  const inner = document.getElementById('viewerInner');

  let mediaHTML = '<div class="viewer__media-list">';
  if(item.type === 'video'){
    mediaHTML += `<video class="viewer__media" src="${item.src || blobUrl(item.blob)}" controls autoplay loop></video>`;
  } else {
    mediaHTML += `<img class="viewer__media" src="${item.src || blobUrl(item.blob)}" alt="${escAttr(item.title||'')}" draggable="false">`;
  }

  if(item.gallery && item.gallery.length){
    item.gallery.forEach(g => {
      const src = (typeof g === 'string') ? g : blobUrl(g);
      mediaHTML += `<img class="viewer__media" src="${src}" draggable="false">`;
    });
  }
  mediaHTML += '</div>';

  const tagsHTML = (item.tags||[]).map(t =>
    `<span class="viewer__tag">${esc(t)}</span>`
  ).join('');

  inner.innerHTML = `
    <div class="viewer__media-wrap">${mediaHTML}</div>
    <div class="viewer__info">
      <div class="viewer__title">${esc(item.title||'UNTITLED')}</div>
      ${item.note ? `<div class="viewer__note">${esc(item.note)}</div>` : ''}
      <div class="viewer__tags">${tagsHTML}</div>
      <!-- VIEW ONLY: no edit / tag / delete controls -->
      <div class="viewer__meta">${item.type.toUpperCase()} · ${item.id.slice(-6)}</div>
    </div>
  `;
}
function closeViewer(){
  document.getElementById('viewer').classList.remove('is-open');
  document.body.classList.remove('modal-open');
}
function viewerNext(){
  APP.viewerIndex = (APP.viewerIndex + 1) % APP.items.length;
  renderViewer();
}
function viewerPrev(){
  APP.viewerIndex = (APP.viewerIndex - 1 + APP.items.length) % APP.items.length;
  renderViewer();
}
function addTagToViewer(){
  const inp = document.getElementById('viewerTagInput');
  if(!inp) return;
  const t = inp.value.trim().toUpperCase();
  if(!t) return;
  const item = APP.items[APP.viewerIndex];
  if(!item.tags) item.tags = [];
  if(!item.tags.includes(t)){
    item.tags.push(t);
    idbPut('media', item);
    renderViewer();
    renderProjects();
  }
  inp.value = '';
}
function removeTagFromViewer(tag){
  const item = APP.items[APP.viewerIndex];
  if(!item.tags) return;
  const i = item.tags.indexOf(tag);
  if(i>=0){
    item.tags.splice(i,1);
    idbPut('media', item);
    renderViewer();
    renderProjects();
  }
}

/* ============================================================
   ITEM EDITOR
   ============================================================ */
const GRID_SIZE_OPTIONS = [
  { key: '1x1', label: '1×1 基础单格' },
  { key: '2x1', label: '2×1 双倍宽 (跨2列)' },
  { key: '1x2', label: '1×2 双倍高 (跨2行)' },
  { key: '2x2', label: '2×2 大正方 (跨2行2列)' },
  { key: 'full', label: 'FULL 整行撑满 (跨全列2行)' }
];

function openItemEditor(id){
  const item = APP.items.find(it => it.id === id);
  if(!item) return;
  window._curEditItem = item;
  if(!item.gallery) item.gallery = [];

  const curSize = getItemSize(item);
  const sizeOpts = GRID_SIZE_OPTIONS.map(s =>
    `<option value="${s.key}" ${curSize===s.key?'selected':''}>${s.label}</option>`
  ).join('');

  const body = `
    <div class="field">
      <label class="field__label">TITLE</label>
      <input class="field__input" id="edTitle" value="${escAttr(item.title||'')}" placeholder="Untitled">
    </div>
    <div class="field">
      <label class="field__label">GRID DISPLAY SIZE (排版展示规格)</label>
      <select class="field__input" id="edSize">${sizeOpts}</select>
      <div class="hint-text">更改规格后，其他图片会自动根据空隙紧凑回填补位。</div>
    </div>
    <div class="field">
      <label class="field__label">CAPTION / NOTE</label>
      <textarea class="field__input" id="edNote" placeholder="Write something...">${esc(item.note||'')}</textarea>
    </div>
    <div class="field">
      <label class="field__label">TAGS</label>
      <div class="tag-wrap" id="edTagWrap"></div>
    </div>
    <div class="field">
      <label class="field__label">SUB-IMAGES / GALLERY (图集子图片，点开后下滑查看)</label>
      <div class="ed-gallery-previews" id="edGalleryPreviews"></div>
      <input type="file" id="edGalleryInput" accept="image/*" multiple style="display:none" onchange="handleAddSubImages(event)">
      <button class="admin-btn" style="margin-top:8px" onclick="document.getElementById('edGalleryInput').click()">+ 添加更多子图片</button>
      <div class="hint-text">第一张为主封面，此处上传的图片会在详情页中垂直向下排版展示。</div>
    </div>
  `;
  const footer = `
    <button class="admin-btn admin-btn--danger" onclick="deleteItem('${item.id}')">DELETE</button>
    <button class="admin-btn" onclick="closeModal()">CANCEL</button>
    <button class="admin-btn admin-btn--primary" onclick="saveItem('${item.id}')">SAVE</button>
  `;
  openModal('EDIT ITEM', body, footer);
  renderTagPills(item);
  renderGalleryThumbnails(item);
}

function renderGalleryThumbnails(item){
  const wrap = document.getElementById('edGalleryPreviews');
  if(!wrap) return;
  wrap.innerHTML = '';
  if(!item.gallery) item.gallery = [];
  item.gallery.forEach((blob, idx) => {
    const d = document.createElement('div');
    d.className = 'ed-gallery-thumb';
    d.innerHTML = `<img src="${blobUrl(blob)}"><span class="ed-gallery-thumb-del" title="删除" onclick="removeSubImage(${idx})">×</span>`;
    wrap.appendChild(d);
  });
}

function handleAddSubImages(e){
  const files = [...e.target.files];
  if(!files.length) return;
  const item = window._curEditItem;
  if(!item) return;
  if(!item.gallery) item.gallery = [];
  files.forEach(f => item.gallery.push(f));
  renderGalleryThumbnails(item);
}

function removeSubImage(idx){
  const item = window._curEditItem;
  if(!item || !item.gallery) return;
  item.gallery.splice(idx, 1);
  renderGalleryThumbnails(item);
}

function renderTagPills(item){
  const wrap = document.getElementById('edTagWrap');
  wrap.innerHTML = '';
  (item.tags||[]).forEach((t, i) => {
    const pill = document.createElement('span');
    pill.className = 'tag-pill';
    pill.innerHTML = esc(t);
    const x = document.createElement('button');
    x.textContent = '×';
    x.onclick = () => { item.tags.splice(i,1); renderTagPills(item); };
    pill.appendChild(x);
    wrap.appendChild(pill);
  });
  const input = document.createElement('input');
  input.className = 'tag-input';
  input.placeholder = 'ADD TAG...';
  input.onkeydown = (e) => {
    if(e.key==='Enter'){
      e.preventDefault();
      const v = e.target.value.trim().toUpperCase();
      if(v && !(item.tags||[]).includes(v)){
        if(!item.tags) item.tags = [];
        item.tags.push(v);
        renderTagPills(item);
      }
      e.target.value = '';
    }
  };
  wrap.appendChild(input);
}

function saveItem(id){
  const item = APP.items.find(it => it.id === id);
  if(!item) return;
  item.title = document.getElementById('edTitle').value.trim();
  item.note = document.getElementById('edNote').value.trim();
  item.size = document.getElementById('edSize').value;
  idbPut('media', item);
  closeModal();
  renderProjects();
  if(document.getElementById('viewer').classList.contains('is-open')) renderViewer();
  updateStorageInfo();
  toast('SAVED', true);
}

function deleteItem(id){
  const i = APP.items.findIndex(it => it.id === id);
  if(i<0) return;
  idbDel('media', id);
  APP.items.splice(i, 1);
  closeModal();
  if(document.getElementById('viewer').classList.contains('is-open')) closeViewer();
  renderProjects();
  updateStorageInfo();
  toast('DELETED', true);
}

/* ============================================================
   ABOUT (Branch + Desktop Desk)
   ============================================================ */
// 过滤指向已删除媒体的历史 sheet，避免列表出现 UNTITLED / 桌面计数虚高
function hasValidSheetMedia(s){
  if(s.isSticky) return true;
  const media = APP.aboutMedia || [];
  if(s.isArchive) return (s.pages || []).some(id => media.some(it => it.id === id));
  return media.some(it => it.id === s.itemId);
}

// 手机端桌面下半部分固定文字列表：每行一个物品标题，点击复用桌面 sheet 的聚焦动画
function renderAboutMobileList(){
  const box = document.getElementById('aboutMobileList');
  if(!box) return;
  const rows = box.querySelector('.about-mobile-list__rows');
  if(!rows) return;
  rows.innerHTML = '';
  const sheets = (APP.sheets || []).filter(s => s.branchId === APP.activeBranch && hasValidSheetMedia(s))
    .sort((a,b) => (a.z || 0) - (b.z || 0));
  sheets.forEach(s => {
    const pages = s.isArchive ? (s.pages || []) : (s.itemId ? [s.itemId] : []);
    if(!pages.length) return;
    const item = (APP.aboutMedia || []).find(it => it.id === (pages[s.pageIndex || 0] || pages[0]));
    const title = s.isArchive ? '档案纸' : ((item && item.title) || 'UNTITLED');
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'about-mobile-list__row';
    el.setAttribute('data-cursor-title', title);
    const label = document.createElement('span');
    label.textContent = title;
    const arrow = document.createElement('span');
    arrow.className = 'about-mobile-list__arrow';
    arrow.textContent = '↗';
    el.appendChild(label);
    el.appendChild(arrow);
    el.onclick = function(e){
      e.stopPropagation();
      const dom = document.querySelector('#aboutDesk .sheet[data-id="' + s.id + '"]');
      if(dom && typeof handleSheetClick === 'function') handleSheetClick(dom, s);
      else if(typeof openArchiveViewer === 'function') openArchiveViewer(s.id);
    };
    rows.appendChild(el);
  });
}

function renderAbout(){
  // 核心容错：若未选激活分支，自动激活第一项
  if(!APP.activeBranch && APP.branches.length > 0){
    APP.activeBranch = APP.branches[0].id;
  }

  renderBranches();
  if(APP.activeBranch){
    renderSheets();
    renderAboutTags();
    renderAboutMobileList();
  } else {
    document.getElementById('aboutEmpty').style.display = 'flex';
    document.getElementById('aboutDesk').querySelectorAll('.sheet').forEach(s => s.remove());
    document.getElementById('aboutTags').innerHTML = '';
    document.getElementById('aboutFoot').textContent = 'SELECT A BRANCH';
  }
}

function renderBranches(){
  const list = document.getElementById('branchList');
  list.innerHTML = '';
  APP.branches.forEach(b => {
    const el = document.createElement('div');
    el.className = 'about-branch' + (APP.activeBranch===b.id ? ' is-active' : '');
    const count = APP.sheets.filter(s => s.branchId === b.id).length;
    el.dataset.cursorTitle = b.name;
    el.innerHTML = `<span class="about-branch__name">${esc(b.name)}</span><span class="about-branch__count">${count}</span>`;
    /* 部署版只读：不生成重命名 / 删除控件 */
    el.onclick = () => selectBranch(b.id);
    list.appendChild(el);
  });
}

async function addBranch(){
  const name = await prompt2('Branch name:', 'NEW BRANCH');
  if(!name) return;
  const b = {id: 'br_'+Date.now().toString(36), name: name.toUpperCase(), created: Date.now()};
  await idbPut('branches', b);
  APP.branches.push(b);
  selectBranch(b.id);
  toast('BRANCH CREATED', true);
}

async function renameBranch(id){
  const b = APP.branches.find(x => x.id === id);
  if(!b) return;
  const name = await prompt2('New name:', 'RENAME BRANCH', b.name);
  if(!name) return;
  b.name = name.toUpperCase();
  await idbPut('branches', b);
  renderBranches();
  toast('RENAMED', true);
}

async function deleteBranch(id){
  if(!await confirm2('Delete this branch and all its sheets?')) return;
  await idbDel('branches', id);
  const sheets = APP.sheets.filter(s => s.branchId === id);
  for(const s of sheets) await idbDel('sheets', s.id);
  APP.branches = APP.branches.filter(b => b.id !== id);
  APP.sheets = APP.sheets.filter(s => s.branchId !== id);
  APP.activeBranch = APP.branches.length ? APP.branches[0].id : null;
  renderAbout();
  toast('BRANCH DELETED', true);
}

function selectBranch(id){
  if(id === APP.activeBranch) return;
  const from = APP.branches.findIndex(b => b.id === APP.activeBranch);
  const to = APP.branches.findIndex(b => b.id === id);
  const direction = to > from ? 'next' : 'prev';
  const apply = () => {
    APP.activeBranch = id;
    APP.aboutSearch = '';
    const inp = document.getElementById('aboutSearch');
    if(inp) inp.value = '';
    renderAbout();
  };
  // animation/deploy 版共用遮幕模块；editor 版没有该模块，保持即时切换。
  if(window.MAUBranchTransition && window.MAUBranchTransition.run){
    return window.MAUBranchTransition.run(direction, apply);
  }
  return apply();
}

/* 手机端：沿用桌面坐标体系，仅按比例映射显示，保证可拖动且布局不丢。
   逻辑坐标仍存 s.x/s.y（与桌面一致），屏幕位移 = 逻辑位移 * scale。 */
function deskScale(){
  if(!isMobileLayout()) return 1;
  return APP._deskScale || 0.4;
}
function setSheetTransform(el, x, y, rot){
  const k = deskScale();
  el.dataset.x = x; el.dataset.y = y;
  el.style.transform = `translate(${x * k}px, ${y * k}px) rotate(${rot || 0}deg)`;
}

function computeSheetDim(s, item){
  const scaleMap = { 'sm': 160, 'md': 220, 'lg': 300, 'xl': 400 };
  const w = scaleMap[s.scale || 'md'] || 220;
  
  if(s.isSticky){
    const r = s.ratio || '1:1';
    if(r === '3:4') return { w, h: Math.round(w * 1.33) };
    if(r === '4:3') return { w, h: Math.round(w * 0.75) };
    return { w, h: w };
  }

  const ratioType = s.ratio || 'auto';
  if(ratioType === '1:1') return { w, h: w };
  if(ratioType === '3:4') return { w, h: Math.round(w * (4/3)) };
  if(ratioType === '4:3') return { w, h: Math.round(w * (3/4)) };

  if(item && item.w && item.h && item.w > 0 && item.h > 0){
    const h = Math.round(w * (item.h / item.w));
    return { w, h: Math.max(80, h) };
  }
  return { w, h: Math.round(w * 1.25) };
}

// 层级规范：z 恒为紧凑的 1..N（数值越大越靠上）。
// 历史数据曾把所有纸堆到 2147483647（被浏览器钳制），导致拖动置顶失效。
function normalizeZOrder(){
  const list = APP.sheets.slice().sort((a,b) => (a.z || 0) - (b.z || 0));
  list.forEach((s, i) => { s.z = i + 1; });
  APP.deskMaxZ = list.length + 1;
  return list;
}
// 把某张纸所在的整棵装订组合移到最上层，其余数字组依次靠后一位
function raiseGroupToTop(sheet){
  const root = findBindRoot(sheet) || sheet;
  const gids = new Set([root.id]);
  bindDescendants(root.id).forEach(s => gids.add(s.id));
  const list = APP.sheets.slice().sort((a,b) => (a.z || 0) - (b.z || 0));
  const moved = list.filter(s => gids.has(s.id));
  const rest  = list.filter(s => !gids.has(s.id));
  rest.concat(moved).forEach((s, i) => { s.z = i + 1; });
  APP.deskMaxZ = list.length + 1;
  APP.sheets.forEach(s => {
    const node = document.querySelector(`.sheet[data-id="${s.id}"]`);
    if(node) node.style.zIndex = s.z;
  });
}

function renderSheets(){
  const desk = document.getElementById('aboutDesk');
  const empty = document.getElementById('aboutEmpty');
  const toolbar = document.getElementById('aboutDeskToolbar');
  desk.querySelectorAll('.sheet').forEach(s => s.remove());
  normalizeZOrder();

  let sheets = APP.sheets.filter(s => s.branchId === APP.activeBranch && hasValidSheetMedia(s));

  if(!sheets.length){
    if(toolbar) toolbar.style.display = APP.activeBranch ? 'flex' : 'none';
    empty.style.display = 'flex';
    empty.innerHTML = `
      <p>当前分支暂无内容</p>
      <div style="display:flex;gap:8px;margin-top:10px">
        <button class="gallery__empty-btn" onclick="addSheet()">+ 添加 SHEET</button>
        <button class="gallery__empty-btn" onclick="openCreateSticky()">✎ 新增便利贴</button>
      </div>
    `;
    document.getElementById('aboutFoot').textContent = '0 SHEETS';
    return;
  }

  empty.style.display = 'none';
  if(toolbar) toolbar.style.display = 'flex';

  const searchTags = APP.aboutSearch.trim().toLowerCase().split(/\s+/).filter(Boolean);
  
  // 按照自然层级排序，让后摸过的压在先摸过的上面
  sheets.sort((a,b) => (a.z||0) - (b.z||0));

  // 手机端按桌面坐标的范围自适应缩放，本身仍可自由拖动
  if(isMobileLayout()){
    const deskW = desk.clientWidth || 390;
    let maxX = 600, maxY = 700;
    sheets.forEach(s => {
      const item = s.isArchive
        ? (APP.aboutMedia.find(it => it.id === (s.pages || [])[s.pageIndex || 0]) || null)
        : (s.isSticky ? null : APP.aboutMedia.find(it => it.id === s.itemId));
      const d = computeSheetDim(s, item);
      maxX = Math.max(maxX, (s.x || 0) + d.w);
      maxY = Math.max(maxY, (s.y || 0) + d.h);
    });
    const listBox = document.getElementById('aboutMobileList');
    const listH = listBox ? listBox.getBoundingClientRect().height : 0;
    const deskH = Math.max(160, (desk.clientHeight || window.innerHeight * 0.7) - listH);
    APP._deskScale = Math.max(0.22, Math.min(1, (deskW - 24) / maxX, (deskH - 24) / maxY));
  } else {
    APP._deskScale = 1;
  }

  sheets.forEach((s, i) => {
    const item = s.isArchive
      ? (APP.aboutMedia.find(it => it.id === (s.pages || [])[s.pageIndex || 0]) || null)
      : (s.isSticky ? null : APP.aboutMedia.find(it => it.id === s.itemId));
    if(s.isArchive ? !item : (!s.isSticky && !item)) return;

    const matches = !searchTags.length || searchTags.every(st =>
      (s.tags||[]).some(t => t.toLowerCase().includes(st))
    );

    const dim = computeSheetDim(s, item);
    const rot = s.rot !== undefined ? s.rot : ((hashCode(s.id) % 14) - 7);
    const x = s.x !== undefined ? s.x : (60 + (i * 45) % 360);
    const y = s.y !== undefined ? s.y : (60 + (i * 35) % 240);
    const el = document.createElement('div');
    el.className = 'sheet' + (s.isSticky ? ' is-sticky' : '') + ((s.boundTo || s.attachedTo) ? ' is-bound-upper' : '') + (matches ? '' : ' is-filtered-out');
    el.dataset.id = s.id;
    // 档案固定显示「档案纸」；其他 sheet/便签显示各自注释，注释为空时回退原文件名
    el.dataset.cursorTitle = s.isArchive ? '档案纸'
      : (s.note || (s.isSticky ? (s.title || 'STICKY NOTE') : (item.title || '')));
    el.style.zIndex = s.z || (i + 1);
    const k = deskScale();
    const drawW = Math.round(dim.w * k), drawH = Math.round(dim.h * k);
    el.style.width = drawW + 'px';
    el.style.height = drawH + 'px';
    setSheetTransform(el, x, y, rot);

    const inner = document.createElement('div');
    inner.className = 'sheet__inner' + (s.isSticky ? '' : ' is-media');

    if(s.isSticky){
      const colorCls = s.color ? `sticky--${s.color}` : 'sticky--yellow';
      inner.innerHTML = `
        <div class="sticky-note ${colorCls}" style="font-family:${s.fontFamily || 'var(--mono)'};font-size:${s.fontSize || '12px'}">
          ${s.title ? `<div class="sticky-note__title">${esc(s.title)}</div>` : ''}
          <div class="sticky-note__body">${esc(s.content || '')}</div>
          ${s.scribble ? `<img src="${s.scribble}" style="width:100%;height:auto;margin-top:6px;mix-blend-mode:multiply;pointer-events:none" draggable="false">` : ''}
          <div class="sticky-note__meta">STICKY · ${formatDate(s.created)}</div>
        </div>
      `;
    } else {
      const img = document.createElement('img');
      img.src = item.src || blobUrl(item.blob);
      img.alt = item.title || '';
      img.draggable = false;
      img.style.objectFit = (s.ratio && s.ratio !== 'auto') ? 'cover' : 'contain';
      inner.appendChild(img);
      if(s.isArchive){
        const badge = document.createElement('div');
        badge.className = 'sheet__pages';
        badge.textContent = (s.pages || []).length + ' P';
        inner.appendChild(badge);
      }
    }
    el.appendChild(inner);

    // 桌面化快捷控制角标（放大聚焦 / 编辑属性 / 移出桌面）
    const bar = document.createElement('div');
    bar.className = 'sheet__quick-bar';
    bar.innerHTML = `
      <button class="sheet-btn" title="属性与规格设定" onclick="event.stopPropagation();${s.isSticky ? `openStickyEditor('${s.id}')` : `openSheetEditor('${s.id}')`}">✎</button>
      <button class="sheet-btn sheet-btn--del" title="彻底移出桌面" onclick="event.stopPropagation();deleteSheet('${s.id}')">×</button>
    `;
    el.appendChild(bar);

    /* 部署版只读：装订按钮已移除，装订关系完全由编辑版保存后同步显示。
       手机与桌面一样可自由拖动（Pointer Events 同时支持鼠标与触摸）。 */
    if(matches) makeDraggable(el, s);
    desk.appendChild(el);
  });

  document.getElementById('aboutFoot').textContent = sheets.length + ' SHEET' + (sheets.length===1?'':'S');

  // 同步 deskMaxZ 为当前所有 sheets 的最大 z 值
  const maxZ = Math.max(100, ...sheets.map(s => s.z || 0));
  APP.deskMaxZ = maxZ;
}

/* 聚焦查看缩放：纯视觉，不写数据。用 transform scale 即时渲染，滚轮/触控板/触屏双指手势缩放，无按钮 */
// 聚焦缩放安全边距：由 40px 缩到 1/10 = 4px。它只是"绝不越过屏幕"的保险下限，
// 真正的放大上限由图片自身宽高比与桌面可视区共同决定（不同图片可放大程度不同）。
const FOCUS_SAFE_MARGIN = 4;

const FOCUS_VIEW = {
  el:null, baseW:0, baseH:0, scale:1, x:0, y:0,
  pointers:new Map(), pinchDist:0, pinchScale:1, panLast:null,
  downX:0, downY:0, moved:false,
  zoomable:false, maxScale:1   // 便签/档案聚焦不可缩放；上限由桌面可视区决定
};

function applyFocusView(instant){
  const f = FOCUS_VIEW;
  if(!f.el) return;
  // 缩放/平移时关掉过渡，保证跟手不卡顿；进入聚焦时才用过渡
  f.el.classList.toggle('is-zooming', !!instant);
  // 平移钳制：图片缩放后的可视边界始终留在桌面安全区内
  const desk = document.getElementById('aboutDesk');
  if(desk){
    const dw = desk.clientWidth, dh = desk.clientHeight;
    const halfW = f.baseW * f.scale / 2, halfH = f.baseH * f.scale / 2;
    const cx = Math.max(FOCUS_SAFE_MARGIN + halfW, Math.min(dw - FOCUS_SAFE_MARGIN - halfW, f.x + f.baseW / 2));
    const cy = Math.max(FOCUS_SAFE_MARGIN + halfH, Math.min(dh - FOCUS_SAFE_MARGIN - halfH, f.y + f.baseH / 2));
    f.x = cx - f.baseW / 2;
    f.y = cy - f.baseH / 2;
  }
  f.el.style.transform = `translate(${f.x}px, ${f.y}px) rotate(0deg) scale(${f.scale})`;
}

// 以图片自身中心为锚点缩放：CSS transform-origin 默认 50% 50%，只改 scale 即围绕中心向四周放大
function focusZoomAt(factor){
  const f = FOCUS_VIEW;
  if(!f.el || !f.zoomable) return;   // 便签/档案聚焦不可缩放
  // 最小=聚焦初始摆放尺寸(scale 1)，最大=桌面安全区内可容纳的尺寸
  f.scale = Math.max(1, Math.min(f.maxScale, f.scale * factor));
  applyFocusView(true);
}

// 聚焦拉近（在桌面上方平滑浮现并放大居中，不跳出桌面）
function focusSheet(sheetId){
  const el = document.querySelector(`.sheet[data-id="${sheetId}"]`);
  const s = APP.sheets.find(x => x.id === sheetId);
  if(!el || !s) return;

  unfocusAllSheets();

  document.querySelectorAll('.sheet').forEach(dom => {
    if(dom !== el) dom.classList.add('is-dimmed');
  });

  const desk = document.getElementById('aboutDesk');
  const dw = desk.clientWidth, dh = desk.clientHeight;
  // 聚焦初始尺寸按"图片本体"的真实宽高比来定，避免把固定 560×700 空白盒子当成图片
  const item = s.isSticky ? null
    : (s.isArchive ? (APP.aboutMedia.find(it => it.id === (s.pages || [])[s.pageIndex || 0]) || null)
                   : (APP.aboutMedia.find(it => it.id === s.itemId) || null));
  const dim = computeSheetDim(s, item);
  const ar = dim.w / dim.h;                       // 图片本体宽高比（含比例模式 cover 的框）
  const boxW = Math.min(560, dw - FOCUS_SAFE_MARGIN * 2);
  const boxH = Math.min(700, dh - FOCUS_SAFE_MARGIN * 2);
  let baseW, baseH;
  if(boxW / boxH > ar){ baseH = boxH; baseW = Math.round(boxH * ar); }
  else { baseW = boxW; baseH = Math.round(boxW / ar); }
  baseW = Math.max(1, baseW); baseH = Math.max(1, baseH);

  const x = (dw - baseW) / 2;
  const y = (dh - baseH) / 2;

  el.classList.add('is-focused');
  el.dataset.x = x; el.dataset.y = y;
  el.style.width = baseW + 'px';
  el.style.height = baseH + 'px';
  Object.assign(FOCUS_VIEW, {
    el, baseW, baseH, scale:1, x, y, pointers:new Map(), pinchDist:0, panLast:null,
    zoomable: !s.isSticky && !s.isArchive,
    // 上限：图片本体放大到桌面可视区内可容纳的最大尺寸（四周仅留 FOCUS_SAFE_MARGIN 保险边距）
    maxScale: Math.max(1, Math.min((dw - FOCUS_SAFE_MARGIN * 2) / baseW, (dh - FOCUS_SAFE_MARGIN * 2) / baseH))
  });
  applyFocusView(false);  // 进入时用过渡平滑浮现
}

// 解除聚焦：还原桌面原坐标与角度
function unfocusAllSheets(){
  FOCUS_VIEW.el = null;
  FOCUS_VIEW.pointers.clear();
  FOCUS_VIEW.pinchDist = 0;
  FOCUS_VIEW.panLast = null;
  FOCUS_VIEW.moved = false;
  document.querySelectorAll('.sheet').forEach(dom => {
    dom.classList.remove('is-dimmed');
    if(dom.classList.contains('is-focused')){
      dom.classList.remove('is-focused', 'is-zooming');
      const s = APP.sheets.find(x => x.id === dom.dataset.id);
      if(s){
        const item = s.isSticky ? null : APP.aboutMedia.find(it => it.id === s.itemId);
        const dim = computeSheetDim(s, item);
        const k = deskScale();
        dom.style.width = Math.round(dim.w * k) + 'px';
        dom.style.height = Math.round(dim.h * k) + 'px';
        setSheetTransform(dom, s.x || 0, s.y || 0, s.rot);
        dom.style.zIndex = s.z || 10;
      }
    }
  });
}

/* ============================================================
   BUMPTOP 物理散页抓取与绝对层叠提升 (Z-Index Escalation)
   ============================================================ */
const DESK_PHYSICS = {
  active: false,
  el: null,
  sheet: null,
  startX: 0,
  startY: 0,
  origX: 0,
  origY: 0,
  hasMoved: false,
  candidate: null,
  targetEl: null,
  group: null,
  groupLocked: false,
  root: null,
  origRootX: 0,
  origRootY: 0
};

// 全局桌面最高层级计数器
APP.deskMaxZ = 100;

/* ---------- 装订（同频组合）---------- */
function childrenOfBind(id){
  return APP.sheets.filter(s => (s.boundTo || s.attachedTo) === id);
}
function bindDescendants(id){
  const out = [], stack = childrenOfBind(id), seen = {};
  while(stack.length){
    const s = stack.shift();
    if(seen[s.id]) continue;
    seen[s.id] = 1;
    out.push(s);
    childrenOfBind(s.id).forEach(c => stack.push(c));
  }
  return out;
}
function bindOffset(s){
  return {
    x: s.bx !== undefined ? s.bx : (s.ax || 0),
    y: s.by !== undefined ? s.by : (s.ay || 0)
  };
}
// 与底层文件同频移动：同一帧内按实时父坐标逐层推算，整棵装订树一起到位（无延迟、无先后）
function moveBoundDescendants(sheet, baseX, baseY, movingSet){
  bindDescendants(sheet.id).forEach(child => {
    const off = bindOffset(child);
    const parent = APP.sheets.find(x => x.id === (child.boundTo || child.attachedTo));
    const isParentMoving = movingSet && parent && movingSet.has(parent.id);
    const px = isParentMoving ? (parent.__liveX !== undefined ? parent.__liveX : baseX) : (parent ? (parent.x || 0) : baseX);
    const py = isParentMoving ? (parent.__liveY !== undefined ? parent.__liveY : baseY) : (parent ? (parent.y || 0) : baseY);
    child.x = px + off.x;
    child.y = py + off.y;
    child.__liveX = child.x;
    child.__liveY = child.y;
    const ce = document.querySelector(`.sheet[data-id="${child.id}"]`);
    if(ce) setSheetTransform(ce, child.x, child.y, child.rot);
  });
  bindDescendants(sheet.id).forEach(c => { delete c.__liveX; delete c.__liveY; });
}
// 找到装订树最顶层的根纸（抓任意成员都以它为整组基准）
function findBindRoot(sheet){
  let root = sheet, guard = 0;
  while(root && (root.boundTo || root.attachedTo) && guard++ < 50){
    const p = APP.sheets.find(x => x.id === (root.boundTo || root.attachedTo));
    if(!p) break;
    root = p;
  }
  return root;
}
// 抓住一张纸时，把它所在的整棵装订组合一起标记为同帧移动（含它自身的祖先链）
function markGroupDragging(sheet, on){
  const group = new Set();
  const root = findBindRoot(sheet);
  if(root){
    group.add(root.id);
    bindDescendants(root.id).forEach(d => group.add(d.id));
  }
  group.forEach(id => {
    const el = document.querySelector(`.sheet[data-id="${id}"]`);
    if(el) el.classList.toggle('is-group-dragging', on);
  });
  return group;
}
// 装订组合的拿起/放下微动画：组内每一张表现都与被拖对象一致
function setGroupLift(group, on){
  if(!group) return;
  group.forEach(id => {
    const el = document.querySelector(`.sheet[data-id="${id}"]`);
    if(!el) return;
    el.classList.remove('is-dropped');
    if(on){ el.classList.add('is-lifted'); }
    else{
      el.classList.remove('is-lifted');
      void el.offsetWidth;
      el.classList.add('is-dropped');
      setTimeout(() => el.classList.remove('is-dropped'), 320);
    }
  });
}
function findBindCandidate(el, sheet){
  // 用几何重叠判定，避免指针超出桌面可视区或被光标层遮挡时漏判
  const dr = el.getBoundingClientRect();
  const descendants = bindDescendants(sheet.id).map(d => d.id);
  const hits = [];
  APP.sheets.forEach(t => {
    if(t.id === sheet.id || descendants.indexOf(t.id) >= 0) return;
    const te = document.querySelector(`.sheet[data-id="${t.id}"]`);
    if(!te || te.classList.contains('is-filtered-out')) return;
    const tr = te.getBoundingClientRect();
    const ox = Math.max(0, Math.min(dr.right, tr.right) - Math.max(dr.left, tr.left));
    const oy = Math.max(0, Math.min(dr.bottom, tr.bottom) - Math.max(dr.top, tr.top));
    const area = ox * oy;
    const threshold = Math.min(dr.width * dr.height, tr.width * tr.height) * 0.12;
    if(area > threshold) hits.push({ sheet: t, el: te, area, z: t.z || 0 });
  });
  if(!hits.length) return null;
  hits.sort((a, b) => b.z - a.z || b.area - a.area);
  return { sheet: hits[0].sheet, el: hits[0].el };
}

function initDragHandlers(){
  // 监听桌面空白处点击：取消所有聚焦纸张，回归自然桌面全貌
  const desk = document.getElementById('aboutDesk');
  if(desk){
    desk.addEventListener('click', (e) => {
      if(e.target === desk || e.target.id === 'aboutEmpty'){
        unfocusAllSheets();
      }
    });
    // 聚焦态缩放：鼠标滚轮 + Mac 触控板双指捏合/滑动都走 wheel
    desk.addEventListener('wheel', (e) => {
      if(!FOCUS_VIEW.el || !FOCUS_VIEW.zoomable) return;   // 便签/档案不响应滚轮缩放
      e.preventDefault();
      // 触控板捏合 ctrlKey=true 时 deltaY 很小，需要更灵敏的系数
      const unit = e.deltaMode === 1 ? 16 : (e.deltaMode === 2 ? desk.clientHeight : 1);
      const d = e.deltaY * unit;
      // 触控板捏合/双指滑动的 delta 很小，用更高灵敏度；鼠标滚轮 delta 大，用常规灵敏度
      const sens = (e.ctrlKey || Math.abs(d) < 40) ? 0.012 : 0.003;
      const factor = Math.exp(-d * sens);
      focusZoomAt(factor);
    }, {passive:false});
  }

  // 聚焦态手势：单击（含点空白）退出 + 单指/鼠标拖动平移 + 双指捏合围绕中心缩放
  document.addEventListener('pointerdown', (e) => {
    if(!FOCUS_VIEW.el || !FOCUS_VIEW.el.classList.contains('is-focused')) return;
    if(e.pointerType === 'mouse' && e.button !== 0) return;
    if(e.target && e.target.closest && e.target.closest('.sheet__quick-bar')) return;
    FOCUS_VIEW.downX = e.clientX; FOCUS_VIEW.downY = e.clientY;
    FOCUS_VIEW.moved = false;
    FOCUS_VIEW.pointers.set(e.pointerId, {x:e.clientX, y:e.clientY});
    if(FOCUS_VIEW.pointers.size === 1){
      FOCUS_VIEW.panLast = {x:e.clientX, y:e.clientY};
    } else if(FOCUS_VIEW.pointers.size === 2){
      if(FOCUS_VIEW.zoomable){
        const p = [...FOCUS_VIEW.pointers.values()];
        FOCUS_VIEW.pinchDist = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
        FOCUS_VIEW.pinchScale = FOCUS_VIEW.scale;
      } else {
        FOCUS_VIEW.pinchDist = 0;   // 便签/档案：双指不缩放
      }
      FOCUS_VIEW.panLast = null;
    }
    try { FOCUS_VIEW.el.setPointerCapture(e.pointerId); } catch(_){}
  });
  document.addEventListener('pointermove', (e) => {
    if(!FOCUS_VIEW.el || !FOCUS_VIEW.pointers.has(e.pointerId)) return;
    if(Math.hypot(e.clientX - FOCUS_VIEW.downX, e.clientY - FOCUS_VIEW.downY) > 6) FOCUS_VIEW.moved = true;
    FOCUS_VIEW.pointers.set(e.pointerId, {x:e.clientX, y:e.clientY});
    if(FOCUS_VIEW.pointers.size >= 2){
      const p = [...FOCUS_VIEW.pointers.values()];
      const dist = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      if(FOCUS_VIEW.pinchDist > 0){
        FOCUS_VIEW.scale = Math.max(1, Math.min(FOCUS_VIEW.maxScale, FOCUS_VIEW.pinchScale * dist / FOCUS_VIEW.pinchDist));
        FOCUS_VIEW.pinchDist = dist;
        FOCUS_VIEW.pinchScale = FOCUS_VIEW.scale;
        applyFocusView(true);
      }
    } else if(FOCUS_VIEW.panLast){
      FOCUS_VIEW.x += e.clientX - FOCUS_VIEW.panLast.x;
      FOCUS_VIEW.y += e.clientY - FOCUS_VIEW.panLast.y;
      FOCUS_VIEW.panLast = {x:e.clientX, y:e.clientY};
      applyFocusView(true);
    }
  });
  const endFocusPointer = (e) => {
    if(!FOCUS_VIEW.pointers.has(e.pointerId)) return;
    FOCUS_VIEW.pointers.delete(e.pointerId);
    if(FOCUS_VIEW.pointers.size === 0){
      const click = !FOCUS_VIEW.moved;
      FOCUS_VIEW.pinchDist = 0;
      FOCUS_VIEW.panLast = null;
      FOCUS_VIEW.moved = false;
      if(click) unfocusAllSheets();   // 单击图片或桌面空白 → 退出聚焦
    } else if(FOCUS_VIEW.pointers.size < 2){
      FOCUS_VIEW.pinchDist = 0;
      const p = [...FOCUS_VIEW.pointers.values()][0];
      FOCUS_VIEW.panLast = p ? {x:p.x, y:p.y} : null;
    }
  };
  document.addEventListener('pointerup', endFocusPointer);
  document.addEventListener('pointercancel', endFocusPointer);

  document.addEventListener('pointermove', e => {
    if(!DESK_PHYSICS.active || !DESK_PHYSICS.el) return;
    const k = deskScale();
    const dx = (e.clientX - DESK_PHYSICS.startX) / k;
    const dy = (e.clientY - DESK_PHYSICS.startY) / k;

    if(Math.hypot(dx, dy) > 4){
      DESK_PHYSICS.hasMoved = true;
    }

    if(Math.hypot(dx, dy) > 4 && !DESK_PHYSICS.groupLocked){
      DESK_PHYSICS.groupLocked = true;
      markGroupDragging(DESK_PHYSICS.root, true);
      setGroupLift(DESK_PHYSICS.group, true);
    }

    // 抓任意成员都以根纸的新坐标为唯一基准，整组按同一位移移动
    const root = DESK_PHYSICS.root || DESK_PHYSICS.sheet;
    const curRootX = DESK_PHYSICS.origRootX + dx;
    const curRootY = DESK_PHYSICS.origRootY + dy;
    root.x = curRootX;
    root.y = curRootY;
    root.__liveX = curRootX;
    root.__liveY = curRootY;
    const rootEl = document.querySelector(`.sheet[data-id="${root.id}"]`);
    if(rootEl) setSheetTransform(rootEl, curRootX, curRootY, root.rot);

    // 子级（含被抓住的那张）位置由递归统一写入，同帧到位，相对偏移不变
    moveBoundDescendants(root, curRootX, curRootY, DESK_PHYSICS.group);
  });

  document.addEventListener('pointerup', async () => {
    if(!DESK_PHYSICS.active) return;
    DESK_PHYSICS.active = false;

    if(DESK_PHYSICS.el){
      const el = DESK_PHYSICS.el;
      const sheet = DESK_PHYSICS.sheet;
      el.classList.remove('is-dragging');
      if(DESK_PHYSICS.targetEl) DESK_PHYSICS.targetEl.classList.remove('is-bind-target');

      if(DESK_PHYSICS.hasMoved){
        if(window.SFX) SFX.drop();
        const root = DESK_PHYSICS.root || sheet;
        const rootEl = document.querySelector(`.sheet[data-id="${root.id}"]`);
        root.x = parseFloat((rootEl && rootEl.dataset.x) || root.x);
        root.y = parseFloat((rootEl && rootEl.dataset.y) || root.y);
        // 子级坐标已在 mousemove 中按根实时坐标写入，装订相对偏移保持不变
      }
      // z 已由 raiseGroupToTop 统一为紧凑值，勿从 style.zIndex 回读（浏览器会钳制到 2147483647）
      delete sheet.__liveX; delete sheet.__liveY;
      // 持久化所有发生层级变动的纸
      const persist = new Set(APP.sheets.map(s => s.id));
      for(const id of persist){
        const rec = APP.sheets.find(x => x.id === id);
        if(rec){ delete rec.__liveX; delete rec.__liveY; await idbPut('sheets', rec); }
      }

      if(!DESK_PHYSICS.hasMoved){
        handleSheetClick(el, sheet);
      }
    }

    if(DESK_PHYSICS.group){
      if(DESK_PHYSICS.groupLocked) setGroupLift(DESK_PHYSICS.group, false);
      markGroupDragging(DESK_PHYSICS.root || DESK_PHYSICS.sheet, false);
    }
    DESK_PHYSICS.el = null;
    DESK_PHYSICS.sheet = null;
    DESK_PHYSICS.root = null;
    DESK_PHYSICS.candidate = null;
    DESK_PHYSICS.targetEl = null;
    DESK_PHYSICS.group = null;
    DESK_PHYSICS.groupLocked = false;
    DESK_PHYSICS.hasMoved = false;
  });
}

// 抓起纸张：整棵装订组合一起升到最顶层，其余数字组依次靠后一位
function bringSheetToFront(el, sheet){
  raiseGroupToTop(sheet);
}

function makeDraggable(el, sheet){
  el.addEventListener('pointerdown', (e) => {
    // 聚焦状态下或者点击控制按钮不进行自由拖拽
    if(el.classList.contains('is-focused')) return;
    if(e.target.closest('.sheet__quick-bar')) return;
    if(e.pointerType === 'mouse' && e.button !== 0) return;
    if(e.pointerType !== 'mouse') e.preventDefault(); // 触屏禁止页面滚动
    try { el.setPointerCapture(e.pointerId); } catch(_){}

    // 抓起音效：按纸张类型区分（图片 / 档案 / 便利贴）
    if(window.SFX) SFX.pickSheet(sheet);

    // 1. 抓住装订组任意成员时，都以根纸为基准抬起并置顶整棵树
    const root = findBindRoot(sheet);
    const rootEl = document.querySelector(`.sheet[data-id="${root.id}"]`);
    bringSheetToFront(rootEl || el, root);

    // 2. 初始化物理抓起手势
    DESK_PHYSICS.active = true;
    DESK_PHYSICS.el = el;
    DESK_PHYSICS.sheet = sheet;
    DESK_PHYSICS.root = root;
    DESK_PHYSICS.startX = e.clientX;
    DESK_PHYSICS.startY = e.clientY;
    DESK_PHYSICS.origX = parseFloat(el.dataset.x || 0);
    DESK_PHYSICS.origY = parseFloat(el.dataset.y || 0);
    DESK_PHYSICS.origRootX = root.x || 0;
    DESK_PHYSICS.origRootY = root.y || 0;
    DESK_PHYSICS.hasMoved = false;
    DESK_PHYSICS.group = markGroupDragging(root, false);
    DESK_PHYSICS.groupLocked = false;

    el.classList.add('is-dragging');
  });

  // 单击打开图片（在 mouseup 中判定，如果没有拖动就触发）
  // 见 initDragHandlers 中的 mouseup 处理逻辑
}

// 单击打开判定：在全局 mouseup 中处理
// 如果没有移动（hasMoved=false），则视为单击 → 聚焦打开
function handleSheetClick(el, sheet){
  if(!el || !sheet) return;
  if(sheet.isArchive){ openArchiveViewer(sheet.id); return; }
  if(isMobileLayout()){
    if(sheet.isSticky){
      openModal(sheet.title || 'STICKY NOTE',
        `<div style="line-height:1.7;white-space:pre-wrap">${esc(sheet.content || '')}</div>`,
        `<button class="gallery__empty-btn" onclick="closeModal()">CLOSE</button>`);
    } else {
      openArchiveViewer(sheet.id);
    }
    return;
  }
  // 便利贴同样进入聚焦：按自身比例放大摆正（见 focusSheet），不拉伸变形
  if(el.classList.contains('is-focused')){
    unfocusAllSheets();
  } else {
    focusSheet(sheet.id);
  }
}

/* ============================================================
   装订 / 档案多页上传与查看
   ============================================================ */
async function toggleBind(id){
  const s = APP.sheets.find(x => x.id === id);
  if(!s) return;
  if(s.boundTo || s.attachedTo){
    const parent = APP.sheets.find(x => x.id === (s.boundTo || s.attachedTo));
    const off = bindOffset(s);
    if(parent){ s.x = (parent.x || 0) + off.x; s.y = (parent.y || 0) + off.y; }
    delete s.boundTo; delete s.attachedTo; delete s.bx; delete s.by; delete s.ax; delete s.ay;
    delete BIND_CAND[id];
    await idbPut('sheets', s);
    renderSheets();
    toast('已解除装订', true);
    return;
  }
  const targetId = BIND_CAND[id];
  const target = targetId && APP.sheets.find(x => x.id === targetId);
  if(!target){ toast('先把这张纸拖到另一张图片或便签上方'); return; }
  s.boundTo = target.id;
  s.bx = (s.x || 0) - (target.x || 0);
  s.by = (s.y || 0) - (target.y || 0);
  s.z = Math.max(target.z || 0, APP.deskMaxZ) + 1;
  APP.deskMaxZ = s.z;
  delete BIND_CAND[id];
  await idbPut('sheets', s);
  bindDescendants(s.id).forEach(c => { c.z = ++APP.deskMaxZ; idbPut('sheets', c); });
  renderSheets();
  toast('装订完成 · 整组同帧移动', true);
}

function openArchiveUpload(){
  if(!APP.activeBranch){
    if(APP.branches.length > 0) APP.activeBranch = APP.branches[0].id;
    else { toast('请先新建一个分支'); return; }
  }
  const body = `
    <div class="field">
      <label class="field__label">选择档案图片（可多选，按顺序叠放；支持角色档案页导出的 PNG）</label>
      <input type="file" id="archiveFiles" accept="image/*" multiple class="field__input">
    </div>
    <div class="field">
      <label class="field__label">桌面尺寸</label>
      <select class="field__input" id="archiveScale">
        <option value="sm">小号 (160px)</option>
        <option value="md" selected>中号 (220px)</option>
        <option value="lg">大号 (300px)</option>
        <option value="xl">大号 (400px)</option>
      </select>
    </div>
  `;
  openModal('UPLOAD ARCHIVE', body, `
    <button class="admin-btn" onclick="closeModal()">CANCEL</button>
    <button class="admin-btn admin-btn--primary" onclick="confirmArchiveUpload()">加入桌面</button>
  `);
}

async function confirmArchiveUpload(){
  const input = document.getElementById('archiveFiles');
  const files = input ? Array.from(input.files).filter(f => f.type.startsWith('image/')) : [];
  if(!files.length){ toast('请先选择档案图片'); return; }
  const desk = document.getElementById('aboutDesk');
  const dw = desk.clientWidth - 300, dh = desk.clientHeight - 360;
  const ids = [];
  let w0 = 0, h0 = 0;
  for(const file of files){
    const dim = await new Promise(res => {
      const img = new Image();
      img.onload = () => res({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = () => res({ w: 1240, h: 1754 });
      img.src = URL.createObjectURL(file);
    });
    const id = 'it_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
    const media = {
      id, type: 'image', title: file.name.replace(/\.[^.]+$/, '').toUpperCase(),
      tags: [], note: '', blob: file, size: '1x1', w: dim.w, h: dim.h, created: Date.now()
    };
    await idbPut('aboutMedia', media);
    APP.aboutMedia.push(media);
    ids.push(id);
    if(!w0){ w0 = dim.w; h0 = dim.h; }
  }
  const sheet = {
    id: 'sh_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
    branchId: APP.activeBranch, isArchive: true, pages: ids, pageIndex: 0,
    scale: document.getElementById('archiveScale').value, ratio: 'auto',
    tags: [], w: w0, h: h0,
    x: 40 + Math.random() * Math.max(20, dw),
    y: 40 + Math.random() * Math.max(20, dh),
    rot: (Math.random() * 10 - 5), z: Date.now(), created: Date.now()
  };
  await idbPut('sheets', sheet);
  APP.sheets.push(sheet);
  closeModal();
  renderBranches();
  renderSheets();
  toast('档案已加入桌面（' + ids.length + ' 页）', true);
}

/* 图片捏合缩放：触屏双指捏合 + 鼠标滚轮 + 双击放大/复位 + 单指/鼠标拖动平移，纯视觉 */
function makeImageZoomable(img){
  if(!img || img.__zoomReady) return;
  img.__zoomReady = true;
  const st = {scale:1, x:0, y:0, pointers:new Map(), pinchDist:0, pinchScale:1, panLast:null, lastTap:0};
  img.style.touchAction = 'none';
  function apply(){
    img.style.transform = `translate(${st.x}px, ${st.y}px) scale(${st.scale})`;
  }
  function zoomAt(factor, cx, cy){
    const ns = Math.max(1, Math.min(6, st.scale * factor));
    const k = ns / st.scale;
    st.x = cx - (cx - st.x) * k;
    st.y = cy - (cy - st.y) * k;
    st.scale = ns;
    if(ns === 1){ st.x = 0; st.y = 0; }
    apply();
  }
  img.addEventListener('wheel', e => {
    e.preventDefault();
    const r = img.getBoundingClientRect();
    zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
  }, {passive:false});
  img.addEventListener('pointerdown', e => {
    if(e.pointerType === 'mouse' && e.button !== 0) return;
    st.pointers.set(e.pointerId, {x:e.clientX, y:e.clientY});
    if(st.pointers.size === 1) st.panLast = {x:e.clientX, y:e.clientY};
    else if(st.pointers.size === 2){
      const p = [...st.pointers.values()];
      st.pinchDist = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      st.pinchScale = st.scale;
      st.panLast = null;
    }
    try { img.setPointerCapture(e.pointerId); } catch(_){}
  });
  img.addEventListener('pointermove', e => {
    if(!st.pointers.has(e.pointerId)) return;
    st.pointers.set(e.pointerId, {x:e.clientX, y:e.clientY});
    if(st.pointers.size >= 2){
      const p = [...st.pointers.values()];
      const dist = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      const cx = (p[0].x + p[1].x) / 2, cy = (p[0].y + p[1].y) / 2;
      const r = img.getBoundingClientRect();
      const ns = Math.max(1, Math.min(6, st.pinchScale * dist / st.pinchDist));
      const k = ns / st.scale;
      st.x = (cx - r.left) - ((cx - r.left) - st.x) * k;
      st.y = (cy - r.top) - ((cy - r.top) - st.y) * k;
      st.scale = ns;
      apply();
    } else if(st.panLast && st.scale > 1){
      st.x += e.clientX - st.panLast.x;
      st.y += e.clientY - st.panLast.y;
      st.panLast = {x:e.clientX, y:e.clientY};
      apply();
    }
  });
  const end = e => {
    st.pointers.delete(e.pointerId);
    if(st.pointers.size < 2){
      st.pinchDist = 0;
      const p = [...st.pointers.values()][0];
      st.panLast = p ? {x:p.x, y:p.y} : null;
    }
  };
  img.addEventListener('pointerup', end);
  img.addEventListener('pointercancel', end);
  // 双击放大/复位
  img.addEventListener('pointerup', e => {
    const now = Date.now();
    if(now - st.lastTap < 320){
      if(st.scale > 1){ st.scale = 1; st.x = 0; st.y = 0; }
      else { st.scale = 2; st.x = 0; st.y = 0; }
      apply();
      st.lastTap = 0;
    } else st.lastTap = now;
  });
  img.__zoomReset = () => { st.scale = 1; st.x = 0; st.y = 0; apply(); };
}

function ensureArchiveViewer(){
  if(document.getElementById('archiveViewer')) return;
  const ov = document.createElement('div');
  ov.id = 'archiveViewer';
  ov.className = 'archive-viewer';
  ov.innerHTML = `
    <div class="archive-viewer__bar">
      <button id="archiveViewerPrev" title="Previous">‹</button>
      <span id="archiveViewerCount">1 / 1</span>
      <button id="archiveViewerNext" title="Next">›</button>
      <button id="archiveViewerClose" title="Close">×</button>
    </div>
    <img id="archiveViewerImg" alt="ARCHIVE PAGE">
  `;
  document.body.appendChild(ov);
  // 档案查看器按需求不提供手动缩放（只有普通图片 sheet 聚焦可缩放）
  document.getElementById('archiveViewerPrev').onclick = () => archiveViewerNav(-1);
  document.getElementById('archiveViewerNext').onclick = () => archiveViewerNav(1);
  document.getElementById('archiveViewerClose').onclick = closeArchiveViewer;
  ov.addEventListener('click', e => { if(e.target === ov) closeArchiveViewer(); });
  document.addEventListener('keydown', e => {
    if(!ov.classList.contains('is-open')) return;
    if(e.key === 'Escape') closeArchiveViewer();
    else if(e.key === 'ArrowLeft') archiveViewerNav(-1);
    else if(e.key === 'ArrowRight') archiveViewerNav(1);
  });
}
// 档案叠有多页；普通 SHEET 视为单页图片，手机端共用同一个全屏预览层
function sheetPages(s){
  if(!s) return [];
  if(s.isArchive) return s.pages || [];
  return s.itemId ? [s.itemId] : [];
}
function openArchiveViewer(sheetId){
  const s = APP.sheets.find(x => x.id === sheetId);
  if(!s || !sheetPages(s).length) return;
  ensureArchiveViewer();
  clearTimeout(ARCHIVE_CLOSE_TIMER);
  ARCHIVE_VIEW_ID = sheetId;
  const ov = document.getElementById('archiveViewer');
  ov.classList.remove('is-closing');
  ov.classList.add('is-open');
  renderArchiveViewer();
  // 与其他 sheet 聚焦一致：从下方平滑放大浮现
  const img = document.getElementById('archiveViewerImg');
  img.classList.remove('is-focusing');
  void img.offsetWidth;
  img.classList.add('is-focusing');
}
function renderArchiveViewer(){
  const s = APP.sheets.find(x => x.id === ARCHIVE_VIEW_ID);
  if(!s){ closeArchiveViewer(); return; }
  const pages = sheetPages(s);
  const idx = s.pageIndex || 0;
  const item = APP.aboutMedia.find(it => it.id === pages[idx]);
  const img = document.getElementById('archiveViewerImg');
  if(img.__zoomReset) img.__zoomReset();
  img.src = item ? (item.src || blobUrl(item.blob)) : '';
  document.getElementById('archiveViewerCount').textContent = (idx + 1) + ' / ' + pages.length;
  document.getElementById('archiveViewerPrev').disabled = idx <= 0;
  document.getElementById('archiveViewerNext').disabled = idx >= pages.length - 1;
}
function archiveViewerNav(dir){
  const s = APP.sheets.find(x => x.id === ARCHIVE_VIEW_ID);
  if(!s) return;
  const pages = sheetPages(s);
  if(pages.length < 2) return;
  s.pageIndex = Math.max(0, Math.min(pages.length - 1, (s.pageIndex || 0) + dir));
  idbPut('sheets', s);
  renderArchiveViewer();
  renderSheets();
}
function closeArchiveViewer(){
  const ov = document.getElementById('archiveViewer');
  if(ov && ov.classList.contains('is-open')){
    ov.classList.add('is-closing');
    clearTimeout(ARCHIVE_CLOSE_TIMER);
    ARCHIVE_CLOSE_TIMER = setTimeout(() => {
      ov.classList.remove('is-open', 'is-closing');
      const img = document.getElementById('archiveViewerImg');
      if(img) img.classList.remove('is-focusing');
    }, 340);
  }
  ARCHIVE_VIEW_ID = null;
}

/* ============================================================
   添加 SHEET (彻底修复选择/上传逻辑)
   ============================================================ */
async function addSheet(){
  if(!APP.activeBranch){
    if(APP.branches.length > 0) APP.activeBranch = APP.branches[0].id;
    else { toast('请先新建一个分支'); return; }
  }

  window._sheetSelectedItemId = null;

  let pickerHTML = '';
  if(APP.aboutMedia.length){
    pickerHTML = `
      <div class="field">
        <label class="field__label">从 About 图片库选择已有图片</label>
        <div id="sheetPicker" style="max-height:180px;overflow-y:auto;display:grid;grid-template-columns:repeat(4,1fr);gap:6px;border:1px solid var(--line);padding:6px;background:var(--bg)">
          ${APP.aboutMedia.map(it => `
            <div data-id="${it.id}" onclick="selectItemForSheet('${it.id}')" style="cursor:none;aspect-ratio:1;overflow:hidden;border:2px solid transparent;background:var(--surface)">
              <img src="${blobUrl(it.blob)}" style="width:100%;height:100%;object-fit:cover" draggable="false">
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  const body = `
    <div class="field">
      <label class="field__label">直接上传新图片至此分支</label>
      <div class="upload-dropzone" id="sheetDropZone" onclick="document.getElementById('sheetFileInput').click()">
        <p style="font-size:12px;margin-bottom:4px">+ 点击或拖拽上传新图片</p>
        <p style="font-size:9px;opacity:.6">上传后会自动生成卡片置于桌面上</p>
      </div>
      <input type="file" id="sheetFileInput" accept="image/*,video/*" style="display:none" onchange="handleSheetDirectUpload(event)">
      <div id="sheetUploadTip" style="display:none;margin-top:8px;font-size:10px;color:var(--ok)">✓ 新图片已就绪</div>
    </div>
    ${pickerHTML}
    <div class="field">
      <label class="field__label">尺寸设定</label>
      <select class="field__input" id="sheetScaleInput">
        <option value="sm">小号 (160px)</option>
        <option value="md" selected>中号 (220px)</option>
        <option value="lg">大号 (300px)</option>
      </select>
    </div>
  `;

  openModal('ADD SHEET', body, `
    <button class="admin-btn" onclick="closeModal()">CANCEL</button>
    <button class="admin-btn admin-btn--primary" onclick="confirmAddSheet()">ADD TO DESK</button>
  `);
}

function selectItemForSheet(id){
  window._sheetSelectedItemId = id;
  const picker = document.getElementById('sheetPicker');
  if(picker){
    picker.querySelectorAll('[data-id]').forEach(d => d.style.borderColor = 'transparent');
    const selected = picker.querySelector(`[data-id="${id}"]`);
    if(selected) selected.style.borderColor = 'var(--fg)';
  }
}

async function handleSheetDirectUpload(e){
  const file = e.target.files[0];
  if(!file) return;
  const isVideo = file.type.startsWith('video/');
  const id = 'it_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  
  let w = 800, h = 600;
  if(!isVideo){
    const d = await new Promise(res => {
      const img = new Image();
      img.onload = () => res({w:img.naturalWidth, h:img.naturalHeight});
      img.onerror = () => res({w:800, h:600});
      img.src = URL.createObjectURL(file);
    });
    w = d.w; h = d.h;
  }

  const item = {
    id, type: isVideo ? 'video' : 'image',
    title: file.name.replace(/\.[^.]+$/, '').toUpperCase(),
    tags: [], note: '', blob: file, size: '1x1', w, h,
    created: Date.now()
  };

  await idbPut('aboutMedia', item);
  APP.aboutMedia.push(item);
  window._sheetSelectedItemId = id;

  const tip = document.getElementById('sheetUploadTip');
  if(tip){
    tip.style.display = 'block';
    tip.textContent = '✓ 已选择新上传项: ' + item.title;
  }
  toast('图片已载入！');
}

async function confirmAddSheet(){
  const itemId = window._sheetSelectedItemId;
  if(!itemId){
    toast('请先选择或上传一张图片！');
    return;
  }

  const desk = document.getElementById('aboutDesk');
  const dw = desk.clientWidth - 260;
  const dh = desk.clientHeight - 340;

  const sheet = {
    id: 'sh_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
    branchId: APP.activeBranch,
    itemId: itemId,
    scale: document.getElementById('sheetScaleInput').value,
    ratio: 'auto',
    tags: [],
    x: 40 + Math.random() * Math.max(20, dw),
    y: 40 + Math.random() * Math.max(20, dh),
    rot: (Math.random() * 12 - 6),
    z: Date.now(),
    created: Date.now()
  };

  await idbPut('sheets', sheet);
  APP.sheets.push(sheet);
  closeModal();
  renderBranches();
  renderSheets();
  toast('SHEET 已添加至桌面！', true);
}

async function deleteSheet(id){
  await idbDel('sheets', id);
  APP.sheets = APP.sheets.filter(s => s.id !== id);
  renderBranches();
  renderSheets();
  renderAboutTags();
  toast('已删除', true);
}

function openSheetEditor(sheetId){
  const sheet = APP.sheets.find(s => s.id === sheetId);
  if(!sheet) return;
  const item = APP.aboutMedia.find(it => it.id === sheet.itemId);
  if(!item) return;

  const branchOptions = APP.branches.map(b =>
    `<option value="${b.id}" ${b.id === sheet.branchId ? 'selected' : ''}>${esc(b.name)}</option>`
  ).join('');

  const curScale = sheet.scale || 'md';
  const curRatio = sheet.ratio || 'auto';

  const body = `
    <div class="field">
      <label class="field__label">所属分支 / 文件夹 (移入其他分支)</label>
      <select class="field__input" id="edSheetBranch">${branchOptions}</select>
    </div>
    <div class="field">
      <label class="field__label">尺寸大小 (SCALE)</label>
      <select class="field__input" id="edSheetScale">
        <option value="sm" ${curScale==='sm'?'selected':''}>SMALL 小号 (160px)</option>
        <option value="md" ${curScale==='md'?'selected':''}>MEDIUM 中号 (220px)</option>
        <option value="lg" ${curScale==='lg'?'selected':''}>LARGE 大号 (300px)</option>
        <option value="xl" ${curScale==='xl'?'selected':''}>EXTRA LARGE 特大 (400px)</option>
      </select>
    </div>
    <div class="field">
      <label class="field__label">外形比例 (SHAPE / RATIO)</label>
      <select class="field__input" id="edSheetRatio">
        <option value="auto" ${curRatio==='auto'?'selected':''}>AUTO 原图真实比例 (推荐)</option>
        <option value="1:1" ${curRatio==='1:1'?'selected':''}>1:1 正方形</option>
        <option value="3:4" ${curRatio==='3:4'?'selected':''}>3:4 纵向画册</option>
        <option value="4:3" ${curRatio==='4:3'?'selected':''}>4:3 横向宽幅</option>
      </select>
    </div>
    <div class="field">
      <label class="field__label">SHEET TAGS (逗号分隔)</label>
      <input class="field__input" id="edSheetTags" value="${escAttr((sheet.tags||[]).join(', '))}" placeholder="TAG1, TAG2...">
    </div>
    <div class="field">
      <label class="field__label">NOTE / 注释（鼠标悬停时显示，替代文件名）</label>
      <textarea class="field__input" id="edSheetNote" rows="3" placeholder="Write a note...">${esc(sheet.note||'')}</textarea>
    </div>
  `;
  openModal('EDIT SHEET', body, `
    <button class="admin-btn" onclick="closeModal()">CANCEL</button>
    <button class="admin-btn admin-btn--danger" onclick="deleteSheet('${sheet.id}');closeModal()">DELETE</button>
    <button class="admin-btn admin-btn--primary" onclick="saveSheet('${sheet.id}')">SAVE</button>
  `);
}

async function saveSheet(id){
  const sheet = APP.sheets.find(s => s.id === id);
  if(!sheet) return;

  const targetBranch = document.getElementById('edSheetBranch').value;
  const isMoved = sheet.branchId !== targetBranch;

  sheet.branchId = targetBranch;
  sheet.scale = document.getElementById('edSheetScale').value;
  sheet.ratio = document.getElementById('edSheetRatio').value;

  const tags = document.getElementById('edSheetTags').value.trim();
  sheet.tags = tags ? tags.split(',').map(t=>t.trim().toUpperCase()).filter(Boolean) : [];

  const noteEl = document.getElementById('edSheetNote');
  if(noteEl) sheet.note = noteEl.value.trim();

  await idbPut('sheets', sheet);
  closeModal();

  renderBranches();
  renderSheets();
  renderAboutTags();
  toast(isMoved ? '已移入新分支！' : 'SAVED', true);
}

/* ============================================================
   便利贴模块
   ============================================================ */
function openCreateSticky(){
  if(!APP.activeBranch){
    if(APP.branches.length > 0) APP.activeBranch = APP.branches[0].id;
    else { toast('请先新建分支'); return; }
  }
  openStickyEditor(null);
}

function openStickyEditor(stickyId){
  const isEdit = Boolean(stickyId);
  const s = isEdit ? APP.sheets.find(x => x.id === stickyId) : {
    title: '', content: '', color: 'yellow', fontFamily: 'var(--sans)', fontSize: '13px', scale: 'md', ratio: '1:1', tags: []
  };

  const branchOptions = APP.branches.map(b =>
    `<option value="${b.id}" ${b.id === (s.branchId || APP.activeBranch) ? 'selected' : ''}>${esc(b.name)}</option>`
  ).join('');

  const FONT_GROUPS = [
    ['英文手写体 / ENGLISH SCRIPT', [
      ["'Caveat','Ma Shan Zheng',cursive", 'Caveat · 随性连笔'],
      ["'Dancing Script','Long Cang',cursive", 'Dancing Script · 优雅连笔'],
      ["'Great Vibes','Zhi Mang Xing',cursive", 'Great Vibes · 花体签名'],
      ["'Homemade Apple','Liu Jian Mao Cao',cursive", 'Homemade Apple · 随性粗手'],
      ["'Pacifico','ZCOOL KuaiLe',cursive", 'Pacifico · 圆润马克笔'],
      ["'Indie Flower','Ma Shan Zheng',cursive", 'Indie Flower · 童趣手写'],
      ["'Kalam','Long Cang',cursive", 'Kalam · 手绘马克'],
      ["'Shadows Into Light','Zhi Mang Xing',cursive", 'Shadows Into Light · 铅笔细字'],
      ["'Rock Salt','Liu Jian Mao Cao',cursive", 'Rock Salt · 粗铅涂鸦'],
      ["'Satisfy','Ma Shan Zheng',cursive", 'Satisfy · 潇洒手写'],
      ["'Lobster','ZCOOL KuaiLe',cursive", 'Lobster · 招牌手写'],
      ["'Just Another Hand','Long Cang',cursive", 'Just Another Hand · 大写涂鸦']
    ]],
    ['中文手写体 / CHINESE HAND', [
      ["'Ma Shan Zheng','Caveat',cursive", '马善政 · 毛笔楷书'],
      ["'Long Cang','Dancing Script',cursive", '龙藏 · 行书'],
      ["'Zhi Mang Xing','Great Vibes',cursive", '志莽行书 · 草书'],
      ["'Liu Jian Mao Cao','Homemade Apple',cursive", '刘建毛草 · 狂草'],
      ["'ZCOOL KuaiLe','Pacifico',cursive", '站酷快乐体 · 圆润']
    ]],
    ['基础字体 / BASIC', [
      ['var(--sans)', '现代无衬线 (Inter)'],
      ['var(--mono)', '硬核代码风 (Mono)'],
      ['cursive', '随性手写体 (Cursive)'],
      ['Georgia, serif', '复古衬线 (Serif)']
    ]]
  ];
  const fontOpts = FONT_GROUPS.map(([label, items]) =>
    `<optgroup label="${label}">` + items.map(([v, n]) =>
      `<option value="${v}" ${s.fontFamily === v ? 'selected' : ''}>${n}</option>`).join('') + '</optgroup>'
  ).join('');

  const body = `
    <div class="field">
      <label class="field__label">所属分支 / 文件夹</label>
      <select class="field__input" id="edStickyBranch">${branchOptions}</select>
    </div>
    <div class="field">
      <label class="field__label">便利贴标题 (可选)</label>
      <input class="field__input" id="edStickyTitle" value="${escAttr(s.title||'')}" placeholder="IDEA / NOTE">
    </div>
    <div class="field">
      <label class="field__label">便利贴正文内容</label>
      <textarea class="field__input" id="edStickyContent" style="min-height:120px" placeholder="在此输入文字记录灵感...">${esc(s.content||'')}</textarea>
    </div>
    <div class="field">
      <label class="field__label">NOTE / 注释（鼠标悬停时显示，替代文件名）</label>
      <textarea class="field__input" id="edStickyNote" rows="3" placeholder="Write a note...">${esc(s.note||'')}</textarea>
    </div>
    <div class="field">
      <label class="field__label">便利贴底色</label>
      <select class="field__input" id="edStickyColor">
        <option value="yellow" ${s.color==='yellow'?'selected':''}>经典鹅黄 (Yellow)</option>
        <option value="pink" ${s.color==='pink'?'selected':''}>淡樱粉 (Pink)</option>
        <option value="green" ${s.color==='green'?'selected':''}>薄荷绿 (Green)</option>
        <option value="blue" ${s.color==='blue'?'selected':''}>天空蓝 (Blue)</option>
        <option value="dark" ${s.color==='dark'?'selected':''}>暗夜黑 (Dark)</option>
        <option value="classic" ${s.color==='classic'?'selected':''}>极简单色 (Mono)</option>
      </select>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
      <div class="field">
        <label class="field__label">字体风格</label>
        <select class="field__input" id="edStickyFont">${fontOpts}</select>
      </div>
      <div class="field">
        <label class="field__label">字体大小</label>
        <select class="field__input" id="edStickyFontSize">
          <option value="11px" ${s.fontSize==='11px'?'selected':''}>紧凑 (11px)</option>
          <option value="13px" ${s.fontSize==='13px'?'selected':''}>常规 (13px)</option>
          <option value="15px" ${s.fontSize==='15px'?'selected':''}>醒目 (15px)</option>
          <option value="18px" ${s.fontSize==='18px'?'selected':''}>大字号 (18px)</option>
        </select>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
      <div class="field">
        <label class="field__label">尺寸</label>
        <select class="field__input" id="edStickyScale">
          <option value="sm" ${s.scale==='sm'?'selected':''}>小贴纸 (160px)</option>
          <option value="md" ${s.scale==='md'?'selected':''}>中号便签 (220px)</option>
          <option value="lg" ${s.scale==='lg'?'selected':''}>大号记事板 (300px)</option>
        </select>
      </div>
      <div class="field">
        <label class="field__label">比例形状</label>
        <select class="field__input" id="edStickyRatio">
          <option value="1:1" ${s.ratio==='1:1'?'selected':''}>1:1 正方形</option>
          <option value="3:4" ${s.ratio==='3:4'?'selected':''}>3:4 纵向</option>
          <option value="4:3" ${s.ratio==='4:3'?'selected':''}>4:3 横向</option>
        </select>
      </div>
    </div>
    <div class="field">
      <label class="field__label">涂鸦手绘 <button class="scribble-toggle" id="scribbleToggle" onclick="toggleScribble()">展开画板</button></label>
      <div class="scribble-wrap" id="scribbleWrap" style="display:none">
        <div class="scribble-toolbar">
          <span class="scribble-color-btn is-active" data-color="#000" style="background:#000" onclick="setScribbleColor('#000',this)"></span>
          <span class="scribble-color-btn" data-color="#c44" style="background:#c44" onclick="setScribbleColor('#c44',this)"></span>
          <span class="scribble-color-btn" data-color="#4a4" style="background:#4a4" onclick="setScribbleColor('#4a4',this)"></span>
          <span class="scribble-color-btn" data-color="#48c" style="background:#48c" onclick="setScribbleColor('#48c',this)"></span>
          <span class="scribble-color-btn" data-color="#f6e05e" style="background:#f6e05e" onclick="setScribbleColor('#f6e05e',this)"></span>
          <input type="range" class="scribble-size-slider" id="scribbleSize" min="1" max="12" value="2" oninput="setScribbleSize(this.value)">
          <button class="scribble-clear-btn" onclick="clearScribble()">CLEAR</button>
        </div>
        <canvas class="scribble-canvas" id="scribbleCanvas"></canvas>
      </div>
    </div>
  `;

  openModal(isEdit ? 'EDIT STICKY NOTE' : 'NEW STICKY NOTE', body, `
    <button class="admin-btn" onclick="closeModal()">CANCEL</button>
    ${isEdit ? `<button class="admin-btn admin-btn--danger" onclick="deleteSheet('${s.id}');closeModal()">DELETE</button>` : ''}
    <button class="admin-btn admin-btn--primary" onclick="saveSticky('${isEdit ? s.id : ''}')">SAVE</button>
  `);

  // 保存当前涂鸦状态（如果有）
  window._scribbleData = s.scribble || null;
}

/* ============================================================
   涂鸦画板 (Scribble Canvas)
   ============================================================ */
let _scribbleActive = false;
let _scribbleDrawing = false;
let _scribbleCtx = null;
let _scribbleColor = '#000';
let _scribbleLineWidth = 2;
let _scribbleLastX = 0;
let _scribbleLastY = 0;

function toggleScribble(){
  const wrap = document.getElementById('scribbleWrap');
  const btn = document.getElementById('scribbleToggle');
  if(wrap.style.display === 'none'){
    wrap.style.display = 'block';
    btn.textContent = '收起画板';
    btn.classList.add('is-on');
    initScribbleCanvas();
  } else {
    wrap.style.display = 'none';
    btn.textContent = '展开画板';
    btn.classList.remove('is-on');
  }
}

function initScribbleCanvas(){
  const canvas = document.getElementById('scribbleCanvas');
  if(!canvas) return;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width;
  canvas.height = 200;
  _scribbleCtx = canvas.getContext('2d');
  _scribbleCtx.fillStyle = '#fff';
  _scribbleCtx.fillRect(0, 0, canvas.width, canvas.height);
  _scribbleCtx.lineCap = 'round';
  _scribbleCtx.lineJoin = 'round';

  // 恢复已有涂鸦
  if(window._scribbleData){
    const img = new Image();
    img.onload = () => { _scribbleCtx.drawImage(img, 0, 0, canvas.width, canvas.height); };
    img.src = window._scribbleData;
  }

  canvas.addEventListener('mousedown', (e) => {
    _scribbleDrawing = true;
    const r = canvas.getBoundingClientRect();
    _scribbleLastX = e.clientX - r.left;
    _scribbleLastY = e.clientY - r.top;
  });

  canvas.addEventListener('mousemove', (e) => {
    if(!_scribbleDrawing) return;
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    _scribbleCtx.strokeStyle = _scribbleColor;
    _scribbleCtx.lineWidth = _scribbleLineWidth;
    _scribbleCtx.beginPath();
    _scribbleCtx.moveTo(_scribbleLastX, _scribbleLastY);
    _scribbleCtx.lineTo(x, y);
    _scribbleCtx.stroke();
    _scribbleLastX = x;
    _scribbleLastY = y;
  });

  canvas.addEventListener('mouseup', () => { _scribbleDrawing = false; });
  canvas.addEventListener('mouseleave', () => { _scribbleDrawing = false; });
}

function setScribbleColor(color, el){
  _scribbleColor = color;
  document.querySelectorAll('.scribble-color-btn').forEach(b => b.classList.remove('is-active'));
  if(el) el.classList.add('is-active');
}

function setScribbleSize(val){
  _scribbleLineWidth = parseInt(val);
}

function clearScribble(){
  const canvas = document.getElementById('scribbleCanvas');
  if(!_scribbleCtx || !canvas) return;
  _scribbleCtx.fillStyle = '#fff';
  _scribbleCtx.fillRect(0, 0, canvas.width, canvas.height);
}

function getScribbleData(){
  const canvas = document.getElementById('scribbleCanvas');
  if(!canvas) return null;
  const wrap = document.getElementById('scribbleWrap');
  if(!wrap || wrap.style.display === 'none') return null;
  // 画板编辑时是白底，导出时把白色像素转为透明，贴到便签上只看到笔迹
  const out = document.createElement('canvas');
  out.width = canvas.width; out.height = canvas.height;
  const octx = out.getContext('2d');
  octx.drawImage(canvas, 0, 0);
  const img = octx.getImageData(0, 0, out.width, out.height);
  const d = img.data;
  for(let i = 0; i < d.length; i += 4){
    if(d[i] > 244 && d[i+1] > 244 && d[i+2] > 244) d[i+3] = 0;
  }
  octx.putImageData(img, 0, 0);
  return out.toDataURL('image/png');
}

async function saveSticky(id){
  const desk = document.getElementById('aboutDesk');
  const dw = desk.clientWidth - 260;
  const dh = desk.clientHeight - 340;

  const isEdit = Boolean(id);
  const s = isEdit ? APP.sheets.find(x => x.id === id) : {
    id: 'stk_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
    isSticky: true,
    created: Date.now(),
    x: 40 + Math.random() * Math.max(10, dw),
    y: 30 + Math.random() * Math.max(10, dh),
    rot: (Math.random() * 12 - 6),
    z: Date.now()
  };

  s.branchId = document.getElementById('edStickyBranch').value;
  s.title = document.getElementById('edStickyTitle').value.trim();
  s.content = document.getElementById('edStickyContent').value.trim();
  const noteEl = document.getElementById('edStickyNote');
  if(noteEl) s.note = noteEl.value.trim();
  s.color = document.getElementById('edStickyColor').value;
  s.fontFamily = document.getElementById('edStickyFont').value;
  s.fontSize = document.getElementById('edStickyFontSize').value;
  s.scale = document.getElementById('edStickyScale').value;
  s.ratio = document.getElementById('edStickyRatio').value;
  s.scribble = getScribbleData() || null;

  await idbPut('sheets', s);
  if(!isEdit) APP.sheets.push(s);

  closeModal();
  renderBranches();
  renderSheets();
  toast(isEdit ? '便利贴已更新' : '便利贴已贴上！', true);
}

async function tidyDesk(){
  const sheets = APP.sheets.filter(s => s.branchId === APP.activeBranch);
  if(!sheets.length) return;

  const desk = document.getElementById('aboutDesk');
  const deskWidth = desk.clientWidth || 800;
  const deskHeight = desk.clientHeight || 600;

  const margin = 20;       // 桌面边距
  const gap = 16;          // 卡片间距
  const topOffset = 50;    // 顶部留空（给工具栏）

  let curX = margin;
  let curY = topOffset;
  let rowMaxH = 0;

  // 先算出每个 sheet 的尺寸
  const sized = sheets.map(s => {
    const item = s.isSticky ? null : APP.aboutMedia.find(it => it.id === s.itemId);
    return { s, item, dim: computeSheetDim(s, item) };
  });

  for(let i = 0; i < sized.length; i++){
    const { s, dim } = sized[i];

    // 如果当前行放不下了，换行
    if(curX + dim.w > deskWidth - margin && i > 0){
      curX = margin;
      curY += rowMaxH + gap;
      rowMaxH = 0;
    }

    s.x = curX;
    s.y = curY;
    s.rot = 0;

    curX += dim.w + gap;
    if(dim.h > rowMaxH) rowMaxH = dim.h;

    await idbPut('sheets', s);
  }

  renderSheets();
  toast('已整理对齐！', true);
}

async function scatterDesk(){
  const sheets = APP.sheets.filter(s => s.branchId === APP.activeBranch);
  if(!sheets.length) return;

  const desk = document.getElementById('aboutDesk');
  const margin = 20;
  const topOffset = 50;
  const dw = Math.max(40, (desk.clientWidth || 800) - 280 - margin);
  const dh = Math.max(40, (desk.clientHeight || 600) - topOffset - margin - 40);

  for(let i = 0; i < sheets.length; i++){
    const s = sheets[i];
    const item = s.isSticky ? null : APP.aboutMedia.find(it => it.id === s.itemId);
    const dim = computeSheetDim(s, item);
    s.rot = Math.round((Math.random() * 18 - 9) * 10) / 10;
    s.x = Math.round(margin + Math.random() * Math.max(20, dw - dim.w));
    s.y = Math.round(topOffset + Math.random() * Math.max(20, dh - dim.h));
    // 不重置 z — 保持"最近拖动的在最上层"的层级关系

    await idbPut('sheets', s);
  }

  renderSheets();
  toast('已散乱排布！', true);
}

/* ============================================================
   初始摆放：保存当前布局为初始状态 / 恢复到初始状态
   ============================================================ */
async function saveDeskLayout(){
  if(!APP.activeBranch) return;
  const sheets = APP.sheets.filter(s => s.branchId === APP.activeBranch);
  if(!sheets.length){ toast('当前分支无内容'); return; }

  const layout = sheets.map(s => ({
    id: s.id, x: s.x, y: s.y, rot: s.rot, z: s.z,
    scale: s.scale, ratio: s.ratio
  }));

  APP.deskLayouts[APP.activeBranch] = layout;

  const meta = {key: 'deskLayouts', value: APP.deskLayouts};
  await idbPut('meta', meta);

  toast('初始摆放已保存！', true);
}

async function restoreDeskLayout(){
  if(!APP.activeBranch) return;
  const layout = APP.deskLayouts[APP.activeBranch];
  if(!layout || !layout.length){ toast('未设置初始摆放'); return; }

  for(const snap of layout){
    const s = APP.sheets.find(x => x.id === snap.id);
    if(!s) continue;
    s.x = snap.x; s.y = snap.y; s.rot = snap.rot; s.z = snap.z;
    if(snap.scale) s.scale = snap.scale;
    if(snap.ratio) s.ratio = snap.ratio;
    await idbPut('sheets', s);
  }

  renderSheets();
  toast('已恢复到初始摆放！', true);
}

// 部署版只读：仅在当前会话恢复初始摆放，不写库、不触发只读守卫的写函数拦截。
function resetDeskPlacement(){
  if(!APP.activeBranch) return;
  const layout = APP.deskLayouts[APP.activeBranch];
  if(!layout || !layout.length){ toast('未设置初始摆放'); return; }
  for(const snap of layout){
    const s = APP.sheets.find(x => x.id === snap.id);
    if(!s) continue;
    s.x = snap.x; s.y = snap.y; s.rot = snap.rot; s.z = snap.z;
    if(snap.scale) s.scale = snap.scale;
    if(snap.ratio) s.ratio = snap.ratio;
  }
  renderSheets();
  toast('已恢复到初始摆放！', true);
}

function renderAboutTags(){
  const wrap = document.getElementById('aboutTags');
  const sheets = APP.sheets.filter(s => s.branchId === APP.activeBranch);
  const tags = {};
  sheets.forEach(s => (s.tags||[]).forEach(t => tags[t] = (tags[t]||0)+1));
  wrap.innerHTML = '';
  Object.keys(tags).sort().forEach(t => {
    const el = document.createElement('span');
    el.className = 'about-tag-filter';
    el.textContent = t + ' (' + tags[t] + ')';
    el.onclick = () => {
      const inp = document.getElementById('aboutSearch');
      inp.value = inp.value.includes(t) ? inp.value.replace(t,'').trim() : (inp.value + ' ' + t).trim();
      APP.aboutSearch = inp.value;
      filterSheets();
    };
    wrap.appendChild(el);
  });
}

function filterSheets(){
  const inp = document.getElementById('aboutSearch');
  APP.aboutSearch = inp.value;
  const search = inp.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  document.querySelectorAll('.sheet').forEach(el => {
    const sheet = APP.sheets.find(s => s.id === el.dataset.id);
    if(!sheet){ el.classList.add('is-filtered-out'); return; }
    if(!search.length){
      el.classList.remove('is-filtered-out');
    } else {
      const matches = search.every(st => (sheet.tags||[]).some(t => t.toLowerCase().includes(st)));
      el.classList.toggle('is-filtered-out', !matches);
    }
  });
}

/* ============================================================
   ARTICLES
   ============================================================ */
function renderArticles(){
  if(!APP.activeArticleFolder && APP.articleFolders.length > 0){
    APP.activeArticleFolder = orderedFolders()[0].id;
  }

  renderArticleFolders();
  if(APP.activeArticleFolder){
    renderArticleList();
  } else {
    document.getElementById('articlesContent').innerHTML = '<div class="articles-empty"><p>Select or create a folder to start writing.</p></div>';
  }
}

function normalizeArticleOrder(){
  APP.articleFolders.forEach((f, i) => { if(typeof f.order !== 'number') f.order = i; });
  const byFolder = {};
  APP.articles.forEach(a => { (byFolder[a.folderId] = byFolder[a.folderId] || []).push(a); });
  Object.keys(byFolder).forEach(fid => {
    byFolder[fid].sort((a,b) => (b.updated||0) - (a.updated||0))
      .forEach((a, i) => { if(typeof a.order !== 'number') a.order = i; });
  });
}
function orderedFolders(){
  return APP.articleFolders.slice().sort((a,b) => (a.order||0) - (b.order||0));
}
function orderedDocs(folderId){
  return APP.articles.filter(a => a.folderId === folderId)
    .sort((a,b) => (a.order||0) - (b.order||0));
}

function renderArticleFolders(){
  const list = document.getElementById('articleFolderList');
  list.innerHTML = '';
  orderedFolders().forEach(f => {
    const el = document.createElement('div');
    el.className = 'article-folder' + (APP.activeArticleFolder===f.id ? ' is-active' : '');
    const count = APP.articles.filter(a => a.folderId === f.id).length;
    el.dataset.cursorTitle = f.name;
    el.innerHTML = `<span class="article-folder__name">${esc(f.name)}</span><span class="article-folder__count">${count}</span>`;
    /* 部署版只读：不生成重命名 / 删除控件 */
    el.onclick = () => selectArticleFolder(f.id);
    list.appendChild(el);
  });
  const foot = document.getElementById('articleSidebarFoot');
  if(APP.activeArticleFolder){
    const f = APP.articleFolders.find(x => x.id === APP.activeArticleFolder);
    foot.textContent = (f ? f.name : '') + ' · ' + APP.articles.filter(a=>a.folderId===APP.activeArticleFolder).length + ' DOCS';
  } else {
    foot.textContent = 'SELECT A FOLDER';
  }
}

async function addArticleFolder(){
  const name = await prompt2('Folder name:', 'NEW FOLDER');
  if(!name) return;
  const f = {id: 'af_'+Date.now().toString(36), name: name.toUpperCase(), created: Date.now()};
  await idbPut('articleFolders', f);
  APP.articleFolders.push(f);
  selectArticleFolder(f.id);
  toast('FOLDER CREATED', true);
}

async function renameArticleFolder(id){
  const f = APP.articleFolders.find(x => x.id === id);
  if(!f) return;
  const name = await prompt2('New name:', 'RENAME FOLDER', f.name);
  if(!name) return;
  f.name = name.toUpperCase();
  await idbPut('articleFolders', f);
  renderArticleFolders();
  toast('RENAMED', true);
}

async function deleteArticleFolder(id){
  if(!await confirm2('Delete this folder and all its articles?')) return;
  await idbDel('articleFolders', id);
  const arts = APP.articles.filter(a => a.folderId === id);
  for(const a of arts) await idbDel('articles', a.id);
  APP.articleFolders = APP.articleFolders.filter(f => f.id !== id);
  APP.articles = APP.articles.filter(a => a.folderId !== id);
  APP.activeArticleFolder = APP.articleFolders.length ? APP.articleFolders[0].id : null;
  renderArticles();
  toast('FOLDER DELETED', true);
}

function selectArticleFolder(id){
  APP.activeArticleFolder = id;
  renderArticles();
}

/* 扁平线条文档图标（替换 emoji，去掉立体/阴影感） */
function docIcon(locked){
  if(locked){
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.5" y="10" width="15" height="10" rx="1"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><path d="M12 14v2"/></svg>';
  }
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M9 12h6M9 16h6"/></svg>';
}

function getArticleSummaries(a){
  if(Array.isArray(a && a.summaries)) return a.summaries;
  if(a && a.summary) return [a.summary];
  return [];
}
/* 正文字数：中日韩逐字计，连续英文/数字按词计；不含 HTML 标签与空白 */
function countArticleWords(html){
  const tmp = document.createElement('div');
  tmp.innerHTML = html || '';
  const text = tmp.textContent || '';
  const cjk = (text.match(/[\u3400-\u9FFF\uF900-\uFAFF\u3040-\u30FF\uAC00-\uD7AF]/g) || []).length;
  const words = (text.replace(/[\u3400-\u9FFF\uF900-\uFAFF\u3040-\u30FF\uAC00-\uD7AF]/g, ' ')
    .match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) || []).length;
  return cjk + words;
}

/* 阅读器滚动渐显：每段内容第一次进入视口时淡入，之后不再重播 */
const REVEALED_SECTIONS = new Set();
function initReaderReveal(articleId){
  const root = document.getElementById('articleReader');
  const scope = document.getElementById('articleContent');
  if(!root || !scope) return;
  // Article paragraphs are often bare <div>s. Reveal only leaf blocks so a
  // wrapper and its children never double-fade (the old source of jank).
  const BLOCK_SEL = 'h1,h2,h3,h4,p,blockquote,pre,ul,ol,img,hr,table,div';
  const items = [...scope.querySelectorAll(BLOCK_SEL)].filter(el => {
    if (el.matches('img,hr,table,pre,ul,ol')) return true;
    if (!el.textContent.trim() && !el.querySelector('img,hr,table')) return false;
    if (el.tagName === 'DIV' && el.querySelector(BLOCK_SEL)) return false;
    return true;
  });
  if(!items.length) return;
  const keyOf = el => articleId + ':' + (el.dataset.rvKey || (el.dataset.rvKey = String(items.indexOf(el))));
  items.forEach(el => {
    el.classList.add('reveal-item');
    if(REVEALED_SECTIONS.has(keyOf(el))) el.classList.add('is-revealed', 'no-reveal');
  });
  const pending = items.filter(el => !el.classList.contains('is-revealed'));
  if(!pending.length) return;
  if(!('IntersectionObserver' in window)){
    pending.forEach(el => { el.classList.add('is-revealed'); REVEALED_SECTIONS.add(keyOf(el)); });
    return;
  }
  const io = new IntersectionObserver(entries => {
    // Stagger only within the batch that just entered, capped very small,
    // instead of delaying every paragraph by its global index.
    const batch = entries.filter(en => en.isIntersecting)
      .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
    if(!batch.length) return;
    requestAnimationFrame(() => {
      batch.forEach((en, i) => {
        const el = en.target;
        el.style.setProperty('--rv-i', Math.min(i, 3));
        el.classList.add('is-revealed');
        REVEALED_SECTIONS.add(keyOf(el));
        io.unobserve(el);
      });
    });
  }, {root, threshold: 0.01, rootMargin: '0px 0px -2% 0px'});
  pending.forEach(el => io.observe(el));
}

function renderArticleList(){
  const content = document.getElementById('articlesContent');
  const folder = APP.articleFolders.find(f => f.id === APP.activeArticleFolder);
  const docs = orderedDocs(APP.activeArticleFolder);

  let html = '<div class="articles-list">';
  html += '<div class="articles-list__header">';
  html += '<div class="articles-list__header-top">';
  html += '<span class="articles-list__title">' + esc(folder ? folder.name : 'FOLDER') + '</span>';
  html += '</div>';
  const forwardText = folder && folder.forward ? folder.forward : '';
  if(forwardText){
    html += '<div class="articles-list__forward">';
    html += '<div class="articles-list__forward-head"><span class="articles-list__forward-label">FORWARD <em>· GUIDE</em></span></div>';
    html += '<div class="articles-list__forward-text">' + esc(forwardText).replace(/\n/g, '<br>') + '</div>';
    html += '</div>';
  }
  html += '</div>';

  if(!docs.length){
    html += '<div class="articles-empty"><p>No articles in this folder.</p></div>';
  } else {
    docs.forEach((d, i) => {
      const summaries = getArticleSummaries(d);
      const excerpt = summaries.length ? summaries.map(x => stripHtml(x)).filter(Boolean).join(' ').slice(0, 80) : '';
      const dateStr = formatDate(d.updated || d.created);
      html += '<div class="doc-card" style="--card-i:' + Math.min(i, 10) + '" onclick="openArticleReader(\'' + d.id + '\')" data-cursor-title="' + escAttr(d.title || 'UNTITLED') + '">';
      html += '<span class="doc-card__icon ' + (d.locked ? 'doc-card__icon--locked' : '') + '">' + docIcon(d.locked) + '</span>';
      html += '<div class="doc-card__body">';
      html += '<div class="doc-card__title">' + esc(d.title || 'UNTITLED') + '</div>';
      if(excerpt) html += '<div class="doc-card__excerpt">' + esc(excerpt) + '</div>';
      html += '<div class="doc-card__meta">' + dateStr + (d.locked ? ' · LOCKED' : ' · DRAFT') + '</div>';
      html += '</div>';
      html += '<span class="doc-card__action">OPEN</span>';
      html += '</div>';
    });
  }
  html += '</div>';
  content.innerHTML = html;

  requestAnimationFrame(() => {
    content.querySelectorAll('.doc-card').forEach(el => el.classList.add('is-in'));
  });
}

async function createArticle(){
  if(!APP.activeArticleFolder) return;
  const id = 'ar_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,6);
  const article = {
    id, folderId: APP.activeArticleFolder,
    title: 'UNTITLED', content: '',
    locked: false, fontSize: 'medium',
    created: Date.now(), updated: Date.now()
  };
  await idbPut('articles', article);
  APP.articles.push(article);
  openArticleReader(id, true);
  toast('ARTICLE CREATED', true);
}

async function deleteArticle(id){
  if(!await confirm2('Delete this article permanently?')) return;
  await idbDel('articles', id);
  APP.articles = APP.articles.filter(a => a.id !== id);
  renderArticleList();
  renderArticleFolders();
  toast('ARTICLE DELETED', true);
}

async function toggleArticleLock(id){
  const a = APP.articles.find(x => x.id === id);
  if(!a) return;
  a.locked = !a.locked;
  a.updated = Date.now();
  await idbPut('articles', a);
  renderArticleList();
  toast(a.locked ? 'ARTICLE LOCKED — READ ONLY' : 'ARTICLE UNLOCKED', true);
}

function openArticleReader(id, editMode){
  const a = APP.articles.find(x => x.id === id);
  if(!a) return;
  APP.activeArticle = id;
  APP.articleEditMode = false; // VIEW ONLY

  const reader = document.getElementById('articleReader');
  const body = document.getElementById('articleReaderBody');
  const actions = document.getElementById('articleReaderActions');
  const titleBar = document.getElementById('articleReaderTitle');

  titleBar.textContent = a.title || 'UNTITLED';
  reader.classList.toggle('is-locked', a.locked);
  reader.classList.add('is-open');
  document.body.classList.add('modal-open');

  actions.innerHTML = '';
  // 同一文件夹内才能左右切换；只有一个文档时隐藏按键。
  const siblings = orderedDocs(a.folderId);
  const hasSiblings = siblings.length > 1;
  reader.querySelectorAll('.article-reader__nav').forEach(btn => btn.classList.toggle('is-hidden', !hasSiblings));
  body.innerHTML = buildReaderHTML(a);
  generateTOC();
  reader.scrollTop = 0;
  initReaderReveal(id);
}

function buildReaderHTML(a){
  const fontSel = a.fontSize || 'medium';
  const summaries = getArticleSummaries(a);
  const summaryHTML = summaries.length ? `
    <div class="article-summaries">
      ${summaries.map(s => '<div class="article-summary"><span class="article-summary__label">Summary:</span><span class="article-summary__text">' + esc(s) + '</span></div>').join('')}
    </div>
    <div class="article-front-divider article-front-divider--reader"><span>◇</span></div>
  ` : '';
  return `
    <h1 class="article-reader__doc-title" id="docTitleDisplay">${esc(a.title || 'UNTITLED')}</h1>
    <div class="article-reader__doc-meta">${formatDate(a.updated||a.created)} · ${a.locked ? 'LOCKED' : 'DRAFT'}</div>
    ${summaryHTML}
    <div class="article-reader__wordcount">${countArticleWords(a.content).toLocaleString('en-US')} words</div>
    <div class="article-reader__content" id="articleContent" data-font="${fontSel}">${a.content || '<p style="color:var(--fg-dim)">No content yet.</p>'}</div>
  `;
}

function buildEditorHTML(a){
  const fontSel = a.fontSize || 'medium';
  return `
    <div class="field" style="margin-bottom:10px">
      <input class="field__input" id="articleTitleInput" value="${escAttr(a.title||'')}" placeholder="Article Title" style="font-size:18px;font-weight:700;background:transparent;border:none;border-bottom:1px solid var(--line);padding:4px 0">
    </div>
    <div class="editor-toolbar" id="editorToolbar">
      <select class="editor-select" id="fontSizeSel" onchange="setArticleFont(this.value)">
        <option value="small"${fontSel==='small'?' selected':''}>SMALL</option>
        <option value="medium"${fontSel==='medium'?' selected':''}>MEDIUM</option>
        <option value="large"${fontSel==='large'?' selected':''}>LARGE</option>
        <option value="xlarge"${fontSel==='xlarge'?' selected':''}>X-LARGE</option>
      </select>
      <div class="editor-divider"></div>
      <button class="editor-btn" onclick="execEditor('bold')"><b>B</b></button>
      <button class="editor-btn" onclick="execEditor('italic')"><i>I</i></button>
      <button class="editor-btn" onclick="execEditor('underline')"><u>U</u></button>
      <button class="editor-btn" onclick="execEditor('strikeThrough')"><s>S</s></button>
      <div class="editor-divider"></div>
      <button class="editor-btn" onclick="execEditor('formatBlock','<h1>')">H1</button>
      <button class="editor-btn" onclick="execEditor('formatBlock','<h2>')">H2</button>
      <button class="editor-btn" onclick="execEditor('formatBlock','<h3>')">H3</button>
      <button class="editor-btn" onclick="execEditor('formatBlock','<p>')">P</button>
      <div class="editor-divider"></div>
      <button class="editor-btn" onclick="execEditor('insertUnorderedList')">•</button>
      <button class="editor-btn" onclick="execEditor('insertOrderedList')">1.</button>
      <button class="editor-btn" onclick="execEditor('formatBlock','<blockquote>')">"</button>
    </div>
    <div class="article-reader__content article-editor" id="articleEditor" contenteditable="true" data-font="${fontSel}" data-placeholder="Start writing..." oninput="updateTOC()">${a.content || ''}</div>
  `;
}

function initEditor(){
  const editor = document.getElementById('articleEditor');
  if(!editor) return;
  
  // 拦截粘贴事件：自动清除外部复制带来的黑字/背景色内联样式
  editor.addEventListener('paste', (e) => {
    e.preventDefault();
    const text = (e.clipboardData || window.clipboardData).getData('text/plain');
    document.execCommand('insertText', false, text);
  });

  setTimeout(() => editor.focus(), 200);
}

function execEditor(cmd, val){
  document.execCommand(cmd, false, val || null);
  document.getElementById('articleEditor')?.focus();
  updateTOC();
}

function setArticleFont(size){
  const editor = document.getElementById('articleEditor');
  if(editor) editor.dataset.font = size;
}

function generateTOC(){
  const content = document.getElementById('articleContent');
  const toc = document.getElementById('articleToc');
  if(!content || !toc) return;
  const headings = content.querySelectorAll('h1, h2, h3');
  if(!headings.length){
    toc.classList.remove('is-visible');
    return;
  }
  let html = '<div class="article-toc__title">CONTENTS</div>';
  headings.forEach((h, i) => {
    h.id = 'hd_' + i;
    const tag = h.tagName.toLowerCase();
    const cls = tag === 'h1' ? '' : (tag === 'h2' ? ' article-toc__item--h2' : ' article-toc__item--h3');
    html += '<a class="article-toc__item'+cls+'" onclick="scrollToHeading('+i+')">'+esc(h.textContent)+'</a>';
  });
  toc.innerHTML = html;
  toc.classList.add('is-visible');
}

function scrollToHeading(idx){
  const el = document.getElementById('hd_'+idx);
  if(el){
    document.getElementById('articleReader').scrollTo({top: el.offsetTop - 80, behavior: 'smooth'});
  }
}

function updateTOC(){
  clearTimeout(window._tocTimer);
  window._tocTimer = setTimeout(() => {
    const editor = document.getElementById('articleEditor');
    const toc = document.getElementById('articleToc');
    if(!editor || !toc) return;
    const headings = editor.querySelectorAll('h1, h2, h3');
    if(!headings.length){
      toc.classList.remove('is-visible');
      return;
    }
    let html = '<div class="article-toc__title">CONTENTS</div>';
    headings.forEach((h, i) => {
      const tag = h.tagName.toLowerCase();
      const cls = tag === 'h1' ? '' : (tag === 'h2' ? ' article-toc__item--h2' : ' article-toc__item--h3');
      html += '<a class="article-toc__item'+cls+'">'+esc(h.textContent)+'</a>';
    });
    toc.innerHTML = html;
    toc.classList.add('is-visible');
  }, 400);
}

async function saveArticle(){
  const a = APP.articles.find(x => x.id === APP.activeArticle);
  if(!a) return;
  const titleInput = document.getElementById('articleTitleInput');
  const editor = document.getElementById('articleEditor');
  if(titleInput) a.title = titleInput.value.trim() || 'UNTITLED';
  if(editor) a.content = editor.innerHTML;
  a.fontSize = document.getElementById('fontSizeSel')?.value || 'medium';
  a.updated = Date.now();
  await idbPut('articles', a);
  toast('ARTICLE SAVED', true);
  renderArticleFolders();
  setTimeout(() => closeArticleReader(), 400);
}

function closeSheet(){
  unfocusAllSheets();
}

function closeArticleReader(){
  document.getElementById('articleReader').classList.remove('is-open', 'is-locked');
  document.getElementById('articleToc').classList.remove('is-visible');
  document.body.classList.remove('modal-open');
  APP.activeArticle = null;
  APP.articleEditMode = false;
  if(APP.view === 'articles') renderArticleList();
}

// 同一文件夹的上一篇 / 下一篇，沿用 project 查看器的循环跳转逻辑。
function articleNav(step){
  const current = APP.articles.find(x => x.id === APP.activeArticle);
  if(!current) return;
  const list = orderedDocs(current.folderId);
  if(list.length < 2) return;
  const index = list.findIndex(x => x.id === current.id);
  if(index < 0) return;
  const next = list[(index + step + list.length) % list.length];
  openArticleReader(next.id);
}

function stripHtml(html){
  const tmp = document.createElement('div');
  tmp.innerHTML = html;
  return (tmp.textContent || '').trim();
}

function formatDate(ts){
  if(!ts) return '—';
  const d = new Date(ts);
  const months = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
  return months[d.getMonth()] + ' ' + d.getDate() + ' ' + d.getFullYear();
}

function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}
function escAttr(s){return esc(s).replace(/"/g,'&quot;').replace(/'/g,'&#39;')}

/* ============================================================
   UPLOAD
   ============================================================ */
function openUpload(){
  const body = `
    <div class="upload-dropzone" id="dropZone" onclick="document.getElementById('fileInput').click()">
      <p style="font-size:14px;margin-bottom:6px">DRAG FILES HERE</p>
      <p style="font-size:10px;opacity:.6">or click to browse · images & videos</p>
    </div>
    <input type="file" id="fileInput" accept="image/*,video/*" multiple style="display:none">
  `;
  openModal('UPLOAD MEDIA', body, `<button class="admin-btn" onclick="closeModal()">CLOSE</button>`);
  const dz = document.getElementById('dropZone');
  const fi = document.getElementById('fileInput');
  fi.onchange = (e) => doUpload(e.target.files);
  dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('is-over'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('is-over'));
  dz.addEventListener('drop', e => {
    e.preventDefault(); dz.classList.remove('is-over');
    doUpload(e.dataTransfer.files);
  });
}

async function doUpload(files){
  if(!files || !files.length) return;
  for(const file of files){
    const isVideo = file.type.startsWith('video/');
    if(!isVideo && !file.type.startsWith('image/')) continue;
    const id = 'it_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,7);
    const item = {
      id, type: isVideo?'video':'image',
      title: file.name.replace(/\.[^.]+$/,'').toUpperCase(),
      tags: [], note: '', blob: file, size: '1x1',
      created: Date.now()
    };
    await idbPut('media', item);
    APP.items.push(item);
  }
  closeModal();
  renderProjects();
  if(APP.view==='about') renderAbout();
  toast('UPLOADED '+files.length+' FILE'+(files.length>1?'S':''), true);
  updateStorageInfo();
}

/* ============================================================
   AUDIO
   ============================================================ */
function formatTime(s){
  if(!s) return '0:00';
  const m = Math.floor(s/60), sec = Math.floor(s%60);
  return m+':'+String(sec).padStart(2,'0');
}

function openAudioManager(){
  let list = APP.audio.map((a) => `
    <div style="display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--line)">
      <button class="admin-btn" onclick="playAudio('${a.id}')">▶</button>
      <span style="flex:1;font-size:11px">${esc(a.name)}</span>
      <button class="admin-btn admin-btn--danger" onclick="deleteAudio('${a.id}')">✕</button>
    </div>
  `).join('');
  if(!list) list = '<div style="text-align:center;padding:20px;color:var(--fg-dim);font-size:11px">No audio tracks yet.</div>';
  openModal('AUDIO LIBRARY', `
    ${list}
    <div style="margin-top:14px">
      <input type="file" id="audioInput" accept="audio/*" style="display:none">
      <button class="admin-btn admin-btn--primary" onclick="document.getElementById('audioInput').click()">+ ADD AUDIO</button>
    </div>
  `, `<button class="admin-btn" onclick="closeModal()">CLOSE</button>`);
  document.getElementById('audioInput').onchange = doAudioUpload;
}

async function doAudioUpload(e){
  const file = e.target.files[0];
  if(!file) return;
  const id = 'au_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,7);
  const rec = {id, name: file.name.replace(/\.[^.]+$/,''), blob: file};
  await idbPut('audio', rec);
  APP.audio.push(rec);
  closeModal();
  openAudioManager();
  syncAudioButton();
  toast('AUDIO ADDED', true);
}

async function deleteAudio(id){
  await idbDel('audio', id);
  APP.audio = APP.audio.filter(a => a.id !== id);
  openAudioManager();
  syncAudioButton();
  toast('AUDIO REMOVED', true);
}

function playAudio(id){
  const a = APP.audio.find(x => x.id === id);
  if(!a) return;
  const el = document.getElementById('audioEl');
  el.src = blobUrl(a.blob);
  el.play();
  document.getElementById('audioPlayer').classList.add('is-visible');
  document.getElementById('audioTitle').textContent = a.name;
}

function toggleAudio(){
  const el = document.getElementById('audioEl');
  if(el.paused){ el.play(); document.getElementById('audioToggle').textContent = '❚❚'; }
  else { el.pause(); document.getElementById('audioToggle').textContent = '▶'; }
}

function toggleAudioPanel(){
  document.getElementById('audioList').classList.toggle('is-open');
  renderAudioList();
}

function renderAudioList(){
  const list = document.getElementById('audioList');
  list.innerHTML = '';
  APP.audio.forEach(a => {
    const el = document.createElement('div');
    el.className = 'audio-player__track';
    el.innerHTML = `<span style="flex:1">${esc(a.name)}</span>`;
    el.onclick = () => playAudio(a.id);
    list.appendChild(el);
  });
}

function syncAudioButton(){
  document.getElementById('audioToggleBtn').style.display = APP.audio.length ? '' : 'none';
}

function seekAudio(e){
  const el = document.getElementById('audioEl');
  const seek = document.getElementById('audioSeek');
  const rect = seek.getBoundingClientRect();
  const pct = (e.clientX - rect.left) / rect.width;
  if(el.duration) el.currentTime = el.duration * pct;
}

/* ============================================================
   MODAL & PROMPT
   ============================================================ */
function openModal(title, body, footer){
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBody').innerHTML = body;
  document.getElementById('modalFooter').innerHTML = footer || '';
  document.getElementById('modal').classList.add('is-open');
  document.getElementById('modalOverlay').classList.add('is-open');
  document.body.classList.add('modal-open');
}

function closeModal(){
  document.getElementById('modal').classList.remove('is-open');
  document.getElementById('modalOverlay').classList.remove('is-open');
  document.body.classList.remove('modal-open');
  if(window._promptResolve){
    const r = window._promptResolve;
    window._promptResolve = null;
    r(null);
  }
  if(window._confirmResolve){
    const r = window._confirmResolve;
    window._confirmResolve = null;
    r(false);
  }
}

function prompt2(message, title, defaultVal){
  return new Promise(resolve => {
    window._promptResolve = resolve;
    openModal(title || 'INPUT', `
      <div class="field">
        <label class="field__label">${esc(message)}</label>
        <input class="field__input" id="promptInput" value="${escAttr(defaultVal||'')}" autocomplete="off" style="font-size:14px;padding:10px">
      </div>
    `, `
      <button class="admin-btn" onclick="closeModal()">CANCEL</button>
      <button class="admin-btn admin-btn--primary" onclick="submitPrompt()">OK</button>
    `);
    setTimeout(() => {
      const inp = document.getElementById('promptInput');
      if(inp){
        inp.focus();
        inp.select();
        inp.onkeydown = e => {
          if(e.key === 'Enter'){
            e.preventDefault();
            submitPrompt();
          }
        };
      }
    }, 100);
  });
}

function submitPrompt(){
  const inp = document.getElementById('promptInput');
  const val = inp ? inp.value.trim() : '';
  const r = window._promptResolve;
  window._promptResolve = null;
  closeModal();
  if(r) r(val);
}

function confirm2(message){
  return new Promise(resolve => {
    openModal('CONFIRM', `<div style="font-size:12px;line-height:1.6;padding:6px 0">${esc(message)}</div>`, `
      <button class="admin-btn" onclick="submitConfirm(false)">CANCEL</button>
      <button class="admin-btn admin-btn--danger" onclick="submitConfirm(true)">CONFIRM</button>
    `);
    window._confirmResolve = resolve;
  });
}

/* 先取值再关闭：closeModal() 会清空 _confirmResolve，避免回调丢失 */
function submitConfirm(ok){
  const r = window._confirmResolve;
  window._confirmResolve = null;
  closeModal();
  if(r) r(!!ok);
}

/* ============================================================
   CONTACT
   ============================================================ */
function openContact(){
  const c = getContact();
  openModal('CONTACT', `
    <div style="font-size:12px;line-height:2">
      <p style="margin-bottom:14px">${esc(c.head)}</p>
      <p style="margin:0 0 18px;font-family:var(--sans);font-size:12px;letter-spacing:.06em">${esc(c.note)}</p>
      <div style="font-family:var(--mono);font-size:13px;letter-spacing:.08em">${esc(c.mail)}</div>
    </div>
    ${window.MAUAnnouncements ? window.MAUAnnouncements.render() : ''}
  `, `<button class="admin-btn" onclick="closeModal()">CLOSE</button>`);
}

/* ============================================================
   EXPORT / IMPORT
   ============================================================ */
function blobToBase64(blob){
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function base64ToBlob(base64){
  const parts = base64.split(';base64,');
  const contentType = parts[0].split(':')[1];
  const raw = window.atob(parts[1]);
  const uInt8Array = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; ++i) uInt8Array[i] = raw.charCodeAt(i);
  return new Blob([uInt8Array], { type: contentType });
}

function openExport(){
  openModal('EXPORT BACKUP', `
    <p style="font-size:11px;line-height:1.6;margin-bottom:14px">
      一键将所有高清图片实体、多图画册、文章与分支打包为单文件 <code>.json</code>，换设备直接导入恢复。
    </p>
  `, `
    <button class="admin-btn admin-btn--primary" onclick="doExportFullBundle()">↓ 导出完整备份 (.JSON)</button>
    <button class="admin-btn" onclick="closeModal()">CLOSE</button>
  `);
}

async function doExportFullBundle(){
  toast('正在打包全部图片与文章...');
  try {
    const bundleItems = [];
    for(const it of APP.items){
      let b64 = '';
      if(it.blob) b64 = await blobToBase64(it.blob);
      const galleryB64 = [];
      if(it.gallery && it.gallery.length){
        for(const subBlob of it.gallery) galleryB64.push(await blobToBase64(subBlob));
      }
      bundleItems.push({
        id: it.id, type: it.type, title: it.title, tags: it.tags,
        note: it.note, size: getItemSize(it), base64: b64,
        galleryBase64: galleryB64, created: it.created
      });
    }

    const bundleAboutItems = [];
    for(const it of APP.aboutMedia){
      let b64 = '';
      if(it.blob) b64 = await blobToBase64(it.blob);
      bundleAboutItems.push({
        id: it.id, type: it.type, title: it.title, tags: it.tags,
        note: it.note, w: it.w, h: it.h, base64: b64, created: it.created
      });
    }

    const payload = {
      app: 'MAUVOISIN', version: 2,
      exportDate: new Date().toISOString(),
      items: bundleItems, aboutMedia: bundleAboutItems,
      branches: APP.branches, sheets: APP.sheets,
      articleFolders: APP.articleFolders, articles: APP.articles, theme: APP.theme,
      deskLayouts: APP.deskLayouts
    };

    const jsonStr = JSON.stringify(payload);
    const fileBlob = new Blob([jsonStr], { type: 'application/json' });
    const downloadUrl = URL.createObjectURL(fileBlob);
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = `MAUVOISIN_BACKUP_${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(downloadUrl);
    closeModal();
    toast('备份已导出！', true);
  } catch(err){
    toast('导出失败');
  }
}

function openImport(){
  openModal('IMPORT DATA', `
    <p style="font-size:11px;line-height:1.6;margin-bottom:14px">选择导出的 <code>.json</code> 文件无损还原所有数据：</p>
    <input type="file" id="importInput" accept=".json" class="field__input">
  `, `<button class="admin-btn" onclick="closeModal()">CANCEL</button>`);
  document.getElementById('importInput').onchange = doImport;
}

async function doImport(e){
  const f = e.target.files[0];
  if(!f) return;
  toast('正在还原数据...');
  try {
    const m = JSON.parse(await f.text());
    if(m.items && m.items.length){
      for(const row of m.items){
        let blob = row.base64 ? base64ToBlob(row.base64) : null;
        const extraBlobs = [];
        if(row.galleryBase64 && row.galleryBase64.length){
          for(const gb64 of row.galleryBase64) extraBlobs.push(base64ToBlob(gb64));
        }
        const item = {
          id: row.id, type: row.type || 'image', title: row.title || '',
          tags: row.tags || [], note: row.note || '', size: row.size || '1x1',
          blob: blob, gallery: extraBlobs, created: row.created || Date.now()
        };
        await idbPut('media', item);
      }
    }
    if(m.aboutMedia && m.aboutMedia.length){
      for(const row of m.aboutMedia){
        let blob = row.base64 ? base64ToBlob(row.base64) : null;
        const item = {
          id: row.id, type: row.type || 'image', title: row.title || '',
          tags: row.tags || [], note: row.note || '',
          blob: blob, w: row.w, h: row.h, created: row.created || Date.now()
        };
        await idbPut('aboutMedia', item);
      }
    }
    if(m.branches) for(const b of m.branches) await idbPut('branches', b);
    if(m.sheets) for(const s of m.sheets) await idbPut('sheets', s);
    if(m.articleFolders) for(const af of m.articleFolders) await idbPut('articleFolders', af);
    if(m.articles) for(const ar of m.articles) await idbPut('articles', ar);
    closeModal();
    toast('恢复成功！', true);
    setTimeout(() => location.reload(), 600);
  } catch(err){
    toast('导入解析失败');
  }
}

/* ============================================================
   STORAGE INFO
   ============================================================ */
function updateStorageInfo(){ const el = document.getElementById("storageInfo"); if(el) el.textContent = APP.items.length + APP.aboutMedia.length + " ITEMS"; }

/* ============================================================
   CLOCK & NAVIGATION
   ============================================================ */
function tickClock(){
  const d = new Date();
  document.getElementById('clock').textContent =
    String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')+':'+String(d.getSeconds()).padStart(2,'0');
}

function switchView(view, silent){
  if(view !== 'projects' && view !== 'about' && view !== 'articles') return;
  if(!silent && APP.view !== view && window.SFX) SFX.view();
  APP.view = view;
  document.querySelectorAll('.view').forEach(v => v.classList.remove('is-active'));
  document.getElementById('view-'+view).classList.add('is-active');
  document.querySelectorAll('.header__nav-item').forEach(n => n.classList.toggle('is-active', n.dataset.nav===view));
  if(view==='about') renderAbout();
  if(view==='projects') renderProjects();
  if(view==='articles') renderArticles();
  try { localStorage.setItem(VIEW_KEY, view); } catch (_) {}
}
function goHome(){
  // The logo only returns to the lead-in page; it never resets the active module.
  window.scrollTo({top:0, behavior:'smooth'});
}

let toastTimer = null;
function toast(msg, ok){
  const t = document.getElementById('toast');
  t.textContent = msg + (ok?' ✓':'');
  t.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('is-on'), 2200);
}

/* ============================================================
   SEED DEMO (默认带两张图片分支和一张便利贴)
   ============================================================ */
// seedDemo removed in deploy version

/* ============================================================
   INIT
   ============================================================ */
async function init(){
  try {
    const resp = await fetch('data.json?v=20261222.01');
    if(!resp.ok) throw new Error('data.json not found');
    const data = await resp.json();

    APP.items = (data.items || []).map(it => ({ ...it, blob: null }));
    APP.aboutMedia = (data.aboutMedia || []).map(it => ({ ...it, blob: null }));
    APP.branches = data.branches || [];
    APP.sheets = data.sheets || [];
    normalizeZOrder(); // 修复历史超大 z，统一为紧凑 1..N
    APP.articleFolders = data.articleFolders || [];
    APP.articles = data.articles || [];
    normalizeArticleOrder();
    APP.deskLayouts = data.deskLayouts || {};
    APP.contact = data.contact || null;
    APP.theme = localStorage.getItem(THEME_KEY) || data.theme || 'dark';
  } catch(err) {
    console.error('Failed to load data.json:', err);
    APP.items = []; APP.aboutMedia = [];
    APP.theme = localStorage.getItem(THEME_KEY) || 'dark';
  }

  applyTheme();

  if(APP.branches.length > 0) APP.activeBranch = APP.branches[0].id;
  if(APP.articleFolders.length > 0) APP.activeArticleFolder = orderedFolders()[0].id;

  computeUnit();
  renderProjects();

  // Always enter on PROJECTS; clear any stale stored module selection.
  // Scroll position is intentionally left to the lead-in page, which pins to top.
  try { localStorage.setItem(VIEW_KEY, 'projects'); } catch (_) {}

  syncAudioButton();
  renderAudioList();

  tickClock();
  setInterval(tickClock, 1000);
  initCursor();
  initDragHandlers();
  initReorderHandlers();

  let wasMobile = isMobileLayout();
  // Mobile browsers fire resize every time the address bar collapses/expands
  // while scrolling. Only a width / breakpoint change can alter the gallery
  // columns. Rebuilding on a height-only resize empties #gallery and replays
  // the fade-in (plus re-decodes every image), which reads as the projects page
  // "refreshing" over and over during a swipe.
  let lastLayoutWidth = document.documentElement.clientWidth;
  window.addEventListener('resize', () => {
    const w = document.documentElement.clientWidth;
    const mobile = isMobileLayout();
    if(w === lastLayoutWidth && mobile === wasMobile) return;
    lastLayoutWidth = w;
    computeUnit();
    renderProjects();
    if(mobile !== wasMobile){
      wasMobile = mobile;
      if(APP.view === 'about') renderSheets();
    }
  });
}

document.addEventListener('DOMContentLoaded', init);

/* ============================================================
   WINDOW EXPORTS
   ============================================================ */
window.toast = toast;
window.submitPrompt = submitPrompt;
window.switchView = switchView;
window.goHome = goHome;
window.toggleTheme = toggleTheme;
window.openUpload = openUpload;
window.openAudioManager = openAudioManager;
window.openExport = openExport;
window.openImport = openImport;
window.openContact = openContact;
window.closeModal = closeModal;
window.closeViewer = closeViewer;
window.viewerNext = viewerNext;
window.viewerPrev = viewerPrev;
window.clearFilter = clearFilter;
window.toggleReorder = toggleReorder;
window.setGalleryCols = setGalleryCols;
window.cycleItemSize = cycleItemSize;
window.openItemEditor = openItemEditor;
window.saveItem = saveItem;
window.deleteItem = deleteItem;
window.addTagToViewer = addTagToViewer;
window.removeTagFromViewer = removeTagFromViewer;
window.handleAddSubImages = handleAddSubImages;
window.removeSubImage = removeSubImage;
window.toggleAudio = toggleAudio;
window.toggleAudioPanel = toggleAudioPanel;
window.playAudio = playAudio;
window.deleteAudio = deleteAudio;
window.seekAudio = seekAudio;
window.doExportFullBundle = doExportFullBundle;
window.addBranch = addBranch;
window.renameBranch = renameBranch;
window.deleteBranch = deleteBranch;
window.selectBranch = selectBranch;
window.addSheet = addSheet;
window.selectItemForSheet = selectItemForSheet;
window.handleSheetDirectUpload = handleSheetDirectUpload;
window.confirmAddSheet = confirmAddSheet;
window.tidyDesk = tidyDesk;
window.scatterDesk = scatterDesk;
window.saveDeskLayout = saveDeskLayout;
window.restoreDeskLayout = restoreDeskLayout;
window.resetDeskPlacement = resetDeskPlacement;
window.openCreateSticky = openCreateSticky;
window.openStickyEditor = openStickyEditor;
window.saveSticky = saveSticky;
window.toggleScribble = toggleScribble;
window.setScribbleColor = setScribbleColor;
window.setScribbleSize = setScribbleSize;
window.clearScribble = clearScribble;
window.deleteSheet = deleteSheet;
window.openSheetEditor = openSheetEditor;
window.saveSheet = saveSheet;
window.filterSheets = filterSheets;
window.closeSheet = closeSheet;
window.focusSheet = focusSheet;
window.unfocusAllSheets = unfocusAllSheets;
window.toggleBind = toggleBind;
window.openArchiveUpload = openArchiveUpload;
window.confirmArchiveUpload = confirmArchiveUpload;
window.openArchiveViewer = openArchiveViewer;
window.archiveViewerNav = archiveViewerNav;
window.closeArchiveViewer = closeArchiveViewer;
window.addArticleFolder = addArticleFolder;
window.renameArticleFolder = renameArticleFolder;
window.deleteArticleFolder = deleteArticleFolder;
window.selectArticleFolder = selectArticleFolder;
window.createArticle = createArticle;
window.deleteArticle = deleteArticle;
window.toggleArticleLock = toggleArticleLock;
window.openArticleReader = openArticleReader;
window.closeArticleReader = closeArticleReader;
window.articleNav = articleNav;
window.saveArticle = saveArticle;
window.execEditor = execEditor;
window.setArticleFont = setArticleFont;
window.scrollToHeading = scrollToHeading;
window.updateTOC = updateTOC;
window.submitConfirm = submitConfirm;

})();