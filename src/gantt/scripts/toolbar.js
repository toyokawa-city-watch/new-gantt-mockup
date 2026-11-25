
(function(){
  // ツールバーの並べ替え：上段に「追加・編集モード・見ている計画・履歴・重ねて比べる」、下段に表示の切り替え、書き出しは下段の右端
  const run = () => {
    const tb = document.querySelector('.toolbar'), wb = document.getElementById('worldbar');
    if (!tb || !wb || tb.dataset.mgArranged) return;
    tb.dataset.mgArranged = '1';
    const view = ['order', 'scale', 'todayBtn'].map(id => document.getElementById(id));
    const tg = document.getElementById('tlToggle')?.closest('label.tg'), col = document.getElementById('colBtn');
    const exp = [...tb.querySelectorAll(':scope > button')].find(b => b.textContent.trim() === '書き出し');
    tb.querySelector(':scope > .sp')?.remove();
    const worldItems = [...wb.childNodes];
    const sep = document.createElement('div'); sep.className = 'vsep';
    tb.append(sep, ...worldItems);
    const sp = document.createElement('span'); sp.className = 'sp';
    wb.replaceChildren(...[view[0], tg, col, view[1], view[2]].filter(Boolean), sp, ...(exp ? [exp] : []));
    wb.classList.add('mg-viewbar');
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
