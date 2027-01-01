(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const view = $('#view'), stage = $('#stage'), undo = $('#undo'), clear = $('#clear');
  const { RES } = Donut;

  // 해상도를 고정해 낮은 해상도 느낌을 내고, 화면 크기와 무관하게 만든다
  view.width = view.height = 1080;
  const board = Draw.createBoard(view, refresh);

  function refresh() {
    undo.disabled = !board.canUndo;
    clear.disabled = board.isEmpty;
  }

  /* ---------- 배치 ---------- */
  // 모든 그림은 같은 픽셀 크기(world.px)를 쓴다. cx, cy는 도넛 중심의 저해상도 좌표.
  const world = { px: 0, w: 0, h: 0, cx: 0, cy: 0 };
  let worldKey = '';
  function fit() {
    const W = stage.clientWidth, H = stage.clientHeight;
    const size = Math.floor(Math.min(W * .855, H * .78, 600));
    if (size <= 0) return;
    const room = H - size;
    view.style.width = view.style.height = size + 'px';
    view.style.left = (W - size) / 2 + 'px';
    view.style.top = room * .74 + 'px';
    dressButtons();

    const r = view.getBoundingClientRect(), px = size / RES;
    const key = [innerWidth, innerHeight, px, r.left, r.top].join();
    if (key === worldKey) return;
    worldKey = key;
    Object.assign(world, { px, w: Math.ceil(innerWidth / px), h: Math.ceil(innerHeight / px), cx: Math.ceil((r.left + size / 2) / px), cy: Math.ceil((r.top + size / 2) / px) });
    // 픽셀 격자가 도넛과 어긋나지 않도록 배경 쪽을 맞춘다
    const back = $('#world');
    back.style.left = r.left + size / 2 - world.cx * px + 'px';
    back.style.top = r.top + size / 2 - world.cy * px + 'px';
    paintLayer($('#scene'), Kitchen.scene(world.w + 2, world.h + 2, world.cx, world.cy));
    paintProp((ctx) => ctx.drawImage(Kitchen.tray(), world.cx - Kitchen.tray().width / 2, world.cy - Kitchen.tray().height / 2));
  }
  function paintLayer(canvas, src) {
    if (canvas.width !== src.width * 3 || canvas.height !== src.height * 3) {
      canvas.width = src.width * 3; canvas.height = src.height * 3;
    }
    canvas.style.width = src.width * world.px + 'px';
    canvas.style.height = src.height * world.px + 'px';
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    Donut.present(ctx, src, canvas.width, canvas.height);
  }
  let propLow;
  /** 배경과 도넛 사이의 소품 층을 다시 그린다 */
  function paintProp(draw) {
    if (!propLow || propLow.width !== world.w + 2 || propLow.height !== world.h + 2) propLow = Donut.makeCanvas(world.w + 2, world.h + 2);
    const ctx = propLow.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, propLow.width, propLow.height);
    draw(ctx);
    paintLayer($('#prop'), propLow);
  }

  /* ---------- 버튼 ---------- */
  const FACES = {
    cream: [[168, 142, 118], [240, 230, 211], [250, 244, 231]],
    picked: [[146, 104, 74], [222, 186, 142], [236, 207, 168]],
    main: [[146, 72, 58], [208, 112, 90], [226, 140, 114]],
  };
  const faces = {};
  function dressButtons() {
    document.querySelectorAll('.btn').forEach((b) => {
      if (!b.offsetWidth) return;
      const name = b.getAttribute('aria-pressed') === 'true' ? 'picked' : b.dataset.face || 'cream';
      const key = [name, b.offsetWidth, b.offsetHeight].join();
      faces[key] = faces[key] || `url(${Ui.button(b.offsetWidth, b.offsetHeight, FACES[name]).toDataURL()})`;
      b.style.backgroundImage = faces[key];
    });
  }
  function pickOne(selector, onPick) {
    const buttons = document.querySelectorAll(selector);
    buttons.forEach((b) => b.addEventListener('click', () => {
      buttons.forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      dressButtons();
      onPick(b.dataset);
    }));
  }
  document.querySelectorAll('.pen').forEach((b) => b.append(Ui.bag(Draw.COLORS[b.dataset.color])));
  pickOne('.pen', (d) => { board.pen.color = d.color; });
  pickOne('.size', (d) => { board.pen.size = d.size; });
  undo.addEventListener('click', () => board.undo());
  clear.addEventListener('click', () => board.clear());
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA/.test(e.target.tagName)) { e.preventDefault(); board.undo(); }
  });

  /* ---------- 저장 ---------- */
  const MESSAGES = {
    saved: '도넛 사진을 저장했어요',
    fallback: '이 기기에서는 공유 대신 저장했어요',
    failed: '이미지를 만들지 못했어요. 다시 눌러 주세요',
  };
  let toastTimer = 0, busy = false;
  function toast(message, ms = 2600) {
    const el = $('#toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), ms);
  }
  // 공유창이 떠 있는 동안 다시 눌러도 한 번만 처리한다
  async function exportWith(action) {
    if (busy) return;
    busy = true;
    let result = 'failed';
    try { result = await action(board.sprite()); } catch (err) { console.error(err); }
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
