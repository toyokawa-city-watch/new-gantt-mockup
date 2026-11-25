
(function(){
  // 右上の名前アイコンの左に、今日の日付を大きめに出す
  const put = () => {
    const hub = window.parent && window.parent !== window ? window.parent.MockHub : null;
    const av = document.querySelector('header.app .avatar'); if (!av) return;
    let el = document.getElementById('mgToday');
    if (!el) { el = document.createElement('div'); el.id = 'mgToday'; el.className = 'mg-today'; av.before(el); }
    const iso = hub?.getState?.().today || new Date().toISOString().slice(0, 10);
    const d = new Date(iso + 'T00:00:00Z'), wd = '日月火水木金土'[d.getUTCDay()];
    el.textContent = `${d.getUTCFullYear()}年${d.getUTCMonth() + 1}月${d.getUTCDate()}日（${wd}）`;
    el.setAttribute('aria-label', '今日 ' + el.textContent);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', put); else put();
  try { window.parent?.MockHub?.subscribe?.(put); } catch {}
})();
