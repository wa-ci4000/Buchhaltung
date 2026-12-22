'use strict';
(() => {
  const system = matchMedia('(prefers-color-scheme: dark)');
  function update() {
    const mode = document.documentElement.dataset.theme;
    Native.darkSystemBars(mode === 'dark' || (mode === 'system' && system.matches));
  }
  new MutationObserver(update).observe(document.documentElement, {attributes:true, attributeFilter:['data-theme']});
  system.addEventListener('change', update);
  update();
})();
