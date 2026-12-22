/* ============================================================
   MAUVOISIN — 更新公告（由维护者维护，前端只读）
   · 每次更新追加一条 {date, title, body}，date 用 YYYY-MM-DD HH:mm
   · CONTACT 弹窗下滑显示：默认最新一条，展开显示最近 30 条历史
   · 不依赖网络、不依赖 IndexedDB，编辑版 / 测试版 / 部署版共用
   ============================================================ */
(function(global){
  'use strict';

  var LIST = [
    {
      date: '2026-12-22 20:22',
      title: '文章阅读器设置与分页模式',
      body: '阅读器新增设置面板（主题 / 浏览模式 / 关闭）：默认连续滑动 SCROLL，可切到 PAGE 按自然段与标题整块分页，点击下半屏下一页、上半屏上一页；设置按钮与 MODE 悬停预设改为弹性动效。'
    },
    {
      date: '2026-12-21 11:15',
      title: 'CONTACT 编辑方式与手机音乐修复',
      body: 'CONTACT 现在可以整块文本编辑（空行分段）；修复手机端从其他菜单切到 ARTICLES 时音乐中断的问题。'
    }
  ];

  var VERSION = '20261222.01';
  if(global.__MAU_ANNOUNCEMENTS === VERSION) return;
  global.__MAU_ANNOUNCEMENTS = VERSION;

  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
      return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c];
    });
  }

  function render(){
    var items = LIST.slice().sort(function(a,b){
      return String(b.date).localeCompare(String(a.date));
    }).slice(0,31); // 最新 1 条 + 历史 30 条
    if(!items.length) return '';

    var latest = items[0];
    var rest = items.slice(1,31);
    var html = '<section class="announce">' +
      '<div class="announce__head"><span>UPDATE LOG</span>' +
        '<span class="announce__stamp">' + esc(latest.date) + '</span></div>' +
      '<div class="announce__latest">' +
        '<div class="announce__title">' + esc(latest.title) + '</div>' +
        '<div class="announce__body">' + esc(latest.body) + '</div>' +
      '</div>';

    if(rest.length){
      html += '<button class="announce__toggle" type="button" ' +
          'onclick="window.MAUAnnouncements.toggle(this)">' +
          'SHOW HISTORY (' + rest.length + ')</button>' +
        '<div class="announce__history" hidden>' +
          rest.map(function(it){
            return '<div class="announce__item">' +
              '<div class="announce__meta">' + esc(it.date) + '</div>' +
              '<div class="announce__title">' + esc(it.title) + '</div>' +
              '<div class="announce__body">' + esc(it.body) + '</div>' +
            '</div>';
          }).join('') +
        '</div>';
    }
    return html + '</section>';
  }

  global.MAUAnnouncements = {
    version: VERSION,
    list: LIST,
    render: render,
    toggle: function(btn){
      var sec = btn.closest ? btn.closest('.announce') : btn.parentNode;
      var box = sec && sec.querySelector('.announce__history');
      if(!box) return;
      var open = box.hasAttribute('hidden');
      if(open) box.removeAttribute('hidden');
      else box.setAttribute('hidden', '');
      btn.textContent = open ? 'HIDE HISTORY' : 'SHOW HISTORY';
    }
  };
})(window);
