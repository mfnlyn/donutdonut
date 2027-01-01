(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const view = $('#view'), stage = $('#stage'), undo = $('#undo'), clear = $('#clear');

  view.width = view.height = 1080;
  const board = Draw.createBoard(view, refresh);

  function refresh() {
    undo.disabled = !board.canUndo;
    clear.disabled = board.isEmpty;
  }
  function fit() {
    const size = Math.floor(Math.min(stage.clientWidth, stage.clientHeight, 760));
    if (size <= 0) return;
    view.style.width = view.style.height = size + 'px';
    drawCloth(size / Donut.RES);
    dressButtons();
  }
  // 식탁보도 도넛과 같은 픽셀 크기로, 도넛 중심에 맞춰 깐다
  let clothKey = '';
  function drawCloth(px) {
    const cloth = $('#cloth'), r = view.getBoundingClientRect();
    const w = Math.ceil(innerWidth / px), h = Math.ceil(innerHeight / px);
    const key = [w, h, px, r.left, r.top].join();
    if (key === clothKey) return;
    clothKey = key;
    const src = Donut.cloth(w, h, (r.left + r.width / 2) / px, (r.top + r.height / 2) / px);
    cloth.width = w * 3; cloth.height = h * 3;
    cloth.style.width = w * px + 'px'; cloth.style.height = h * px + 'px';
    Donut.present(cloth.getContext('2d'), src, cloth.width, cloth.height);
  }

  const TOYS = {
    butter: [[222, 148, 62], [255, 214, 104], [255, 236, 158]],
    mint: [[74, 168, 142], [140, 224, 188], [192, 244, 214]],
    coral: [[222, 98, 116], [255, 160, 160], [255, 200, 192]],
    cream: [[214, 160, 128], [255, 234, 204], [255, 246, 226]],
  };
  const dressed = {};
  function dressButtons() {
    document.querySelectorAll('.toy').forEach((b) => {
      const name = b.getAttribute('aria-pressed') === 'true' ? 'butter' : b.dataset.toy || 'cream';
      const key = [name, b.offsetWidth, b.offsetHeight].join();
      dressed[key] = dressed[key] || `url(${Donut.pillow(b.offsetWidth, b.offsetHeight, TOYS[name]).toDataURL()})`;
      b.style.backgroundImage = dressed[key];
    });
  }
  document.querySelectorAll('.pen').forEach((b) => b.append(Donut.pen(Draw.COLORS[b.dataset.color])));

  function pickOne(selector, onPick) {
    const buttons = document.querySelectorAll(selector);
    buttons.forEach((b) => b.addEventListener('click', () => {
      buttons.forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      dressButtons();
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

  const MESSAGES = {
    saved: '도넛 그림을 저장했어요',
    fallback: '이 기기에서는 공유 대신 저장했어요',
    failed: '이미지를 만들지 못했어요. 다시 눌러 주세요',
  };
  let toastTimer = 0, busy = false;
  function toast(message) {
    const el = $('#toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }
  // 공유창이 떠 있는 동안 다시 눌러도 한 번만 처리한다
  async function exportWith(action) {
    if (busy) return;
    busy = true;
    let result = 'failed';
    try { result = await action(board); } catch (err) { console.error(err); }
    busy = false;
    if (MESSAGES[result]) toast(MESSAGES[result]);
  }
  $('#save').addEventListener('click', () => exportWith(Export.save));
  $('#share').addEventListener('click', () => exportWith(Export.share));

  new ResizeObserver(fit).observe(stage);
  addEventListener('resize', fit);
  fit();
  refresh();
  // 글꼴이 늦게 도착하면 버튼 크기가 바뀌므로 다시 입힌다
  if (document.fonts) document.fonts.ready.then(fit);
})();
