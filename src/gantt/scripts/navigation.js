
  (function () {
    const own = 'ガント';
    document.querySelectorAll('header.app .tabs button').forEach(b => b.addEventListener('click', () => {
      const t = b.dataset.tab || b.textContent.trim();
      if (t !== own && ['ガント','稼働日','工数管理','予算','通知'].includes(t)) parent.postMessage({ ngTab: t }, '*');
      setTimeout(() => {
        document.querySelectorAll('header.app .tabs button').forEach(x => x.classList.toggle('on', (x.dataset.tab || x.textContent.trim()) === own));
        if (typeof syncSegThumb === 'function') syncSegThumb(document.querySelector('header.app .tabs'));
        if (typeof syncSegThumbG === 'function') syncSegThumbG(document.querySelector('header.app .tabs'));
      }, 0);
    }));
    window.addEventListener('message', e => {
      if (e.data && e.data.ngExt) document.getElementById('extBtn')?.click();
    });
  })();
