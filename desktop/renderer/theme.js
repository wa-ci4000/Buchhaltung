'use strict';
(() => {
  const choices=['system','light','dark'];
  const stored=localStorage.getItem('appearance');
  const value=choices.includes(stored)?stored:'system';
  document.documentElement.dataset.theme=value;
  document.addEventListener('DOMContentLoaded',()=>{
    const select=document.querySelector('#appearance');
    select.value=value;
    select.onchange=()=>{
      document.documentElement.dataset.theme=select.value;
      localStorage.setItem('appearance',select.value);
    };
  });
})();
