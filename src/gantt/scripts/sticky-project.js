
(function(){
  // ---- トッププロジェクトの行をスティッキーセクションヘッダーにする（表とタイムラインの両方） ----
  const gp = document.getElementById('gridpane'), tp = document.getElementById('tlpane');
  if (!gp || !tp) return;
  const mk = (pane, cls) => { const s = document.createElement('div'); s.className = 'mg-stick ' + cls; s.setAttribute('aria-hidden', 'true'); pane.prepend(s); return s; };
  const sg = mk(gp, 'grid'), st = mk(tp, 'tl');
  let tops = [], cur = null;
  function collect() {
    const depth0 = tr => !(+(tr.querySelector('.subj > span[style*="padding-left"]')?.style.paddingLeft || '0').toString().replace('px', ''));
    tops = [...document.querySelectorAll('#tbl tbody tr.project[data-key^="p"]')].filter(tr => (parseFloat(tr.querySelector('.subj > span')?.style.paddingLeft) || 0) === 0);
    cur = null; update(true);
  }
  function headH() { return document.querySelector('#tbl thead th')?.offsetHeight || 36; }
  function update(force) {
    const hh = headH(), paneTop = gp.getBoundingClientRect().top, line = paneTop + hh;
    let idx = -1;
    for (let i = 0; i < tops.length; i++) { if (tops[i].getBoundingClientRect().top <= line + 0.5) idx = i; else break; }
    const row = idx >= 0 ? tops[idx] : null;
    // その行がまだ見えている（見出しの真下にある）ときは重ねない
    const showing = row && row.getBoundingClientRect().top < line - 0.5;
    if (!showing) { sg.style.display = st.style.display = 'none'; cur = null; return; }
    sg.style.display = st.style.display = '';
    if (row !== cur || force) {
      cur = row;
      const tb = document.getElementById('tbl');
      const w = tb.getBoundingClientRect().width;
      const t = document.createElement('table'); t.className = 'mg-stick-t'; t.style.width = w + 'px';
      const clone = row.cloneNode(true); clone.removeAttribute('data-key'); clone.classList.remove('hov');
      const tds = row.children; [...clone.children].forEach((td, i) => { td.style.width = tds[i].getBoundingClientRect().width + 'px'; td.style.boxSizing = 'border-box'; });
      const tb2 = document.createElement('tbody'); tb2.appendChild(clone); t.appendChild(tb2);
      sg.replaceChildren(t);
      const tlRow = document.querySelector(`#tl .tlrow[data-key="${row.dataset.key}"]`);
      const tlw = document.getElementById('tl')?.getBoundingClientRect().width || 0;
      if (tlRow) { const c2 = tlRow.cloneNode(true); c2.removeAttribute('data-key'); c2.classList.remove('hov'); c2.style.width = tlw + 'px'; st.replaceChildren(c2); } else st.replaceChildren();
      sg.dataset.key = row.dataset.key; st.dataset.key = row.dataset.key;
    }
    // 次のトッププロジェクトが来たら押し出す
    const next = tops[idx + 1], rh = row.offsetHeight;
    const push = next ? Math.min(0, next.getBoundingClientRect().top - line - rh) : 0;
    sg.style.setProperty('--push', push + 'px'); st.style.setProperty('--push', push + 'px');
    sg.style.top = st.style.top = hh + 'px';
  }
  gp.addEventListener('scroll', () => update(false), { passive: true });
  tp.addEventListener('scroll', () => update(false), { passive: true });
  window.addEventListener('resize', collect);
  // 重ねた見出しを押したら、元の行と同じ操作（開閉）にする
  const forward = e => { const k = e.currentTarget.dataset.key; const orig = document.querySelector(`#tbl tbody tr[data-key="${k}"]`); if (!orig) return; const tgl = orig.querySelector('.tw, button'); (tgl || orig).click(); };
  sg.addEventListener('click', forward); st.addEventListener('click', forward);
  if (typeof render === 'function') { const prev = render; render = function () { const r = prev.apply(this, arguments); requestAnimationFrame(collect); return r; }; }
  new MutationObserver(() => requestAnimationFrame(collect)).observe(document.getElementById('tbl'), { childList: true });
  requestAnimationFrame(collect);
})();
