(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const view = $('#view'), stage = $('#stage');

  // 해상도를 고정해 살짝 낮은 해상도 느낌을 내고, 화면 크기와 무관하게 만든다
  view.width = view.height = 800;

  function paint() {
    const ctx = view.getContext('2d');
    ctx.clearRect(0, 0, view.width, view.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(Donut.sprites().base, 0, 0, view.width, view.height);
  }

  function fit() {
    const size = Math.floor(Math.min(stage.clientWidth, stage.clientHeight, 760));
    view.style.width = view.style.height = size + 'px';
  }

  function pickOne(selector) {
    const buttons = document.querySelectorAll(selector);
    buttons.forEach((b) => b.addEventListener('click', () => {
      buttons.forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    }));
  }

  document.body.style.backgroundImage = `url(${Donut.clothTile().toDataURL()})`;
  document.body.style.backgroundSize = '88px';
  pickOne('.pen');
  pickOne('.size');
  new ResizeObserver(fit).observe(stage);
  fit();
  paint();
})();
