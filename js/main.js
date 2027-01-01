(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const view = $('#view'), stage = $('#stage'), undo = $('#undo'), clear = $('#clear');

  document.body.style.backgroundImage = `url(${Donut.clothTile().toDataURL()})`;
  document.body.style.backgroundSize = '88px';

  // 해상도를 고정해 살짝 낮은 해상도 느낌을 내고, 화면 크기와 무관하게 만든다
  view.width = view.height = 800;
  const board = Draw.createBoard(view, refresh);

  function refresh() {
    undo.disabled = !board.canUndo;
    clear.disabled = board.isEmpty;
  }
  function fit() {
    const size = Math.floor(Math.min(stage.clientWidth, stage.clientHeight, 760));
    view.style.width = view.style.height = size + 'px';
  }
  function pickOne(selector, onPick) {
    const buttons = document.querySelectorAll(selector);
    buttons.forEach((b) => b.addEventListener('click', () => {
      buttons.forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      onPick(b.dataset);
    }));
  }

  pickOne('.pen', (d) => { board.pen.color = d.color; });
  pickOne('.size', (d) => { board.pen.size = d.size; });
  undo.addEventListener('click', () => board.undo());
  clear.addEventListener('click', () => board.clear());
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); board.undo(); }
  });

  new ResizeObserver(fit).observe(stage);
  fit();
  refresh();
})();
