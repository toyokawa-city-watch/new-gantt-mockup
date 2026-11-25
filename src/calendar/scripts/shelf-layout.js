
(function(){
  // 「表示する人・検索・期日／プロジェクト・やる」を、カレンダーのカードから出して独立したペインにする
  const shelf=document.getElementById('shelf'), main=document.querySelector('#modernView > main');
  if(!shelf||!main) return;
  const pane=document.createElement('aside');
  pane.className='shelfpane'; pane.setAttribute('aria-label','仕事');
  pane.appendChild(shelf);
  main.insertBefore(pane, main.firstElementChild);
  main.classList.add('has-shelfpane');
  window.__setShelfWidth=w=>main.style.setProperty('--sp-width',(w+12)+'px');
  { let cc = {}; try { cc = JSON.parse(localStorage.getItem('mock.cal.v35.cols') || '{}'); } catch {} window.__setShelfWidth((cc.browse ? 44 : 370) + (cc.do ? 44 : 370) + 12); }
})();
