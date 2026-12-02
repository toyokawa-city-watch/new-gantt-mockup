
  (function () {
    window.addEventListener('message', e => {
      if (e.data && e.data.ngExt) document.getElementById('extBtn')?.click();
    });
  })();
