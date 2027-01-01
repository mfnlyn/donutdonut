(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const view = $('#view'), stage = $('#stage'), undo = $('#undo'), clear = $('#clear');
  const { RES } = Donut;

  const board = Draw.createBoard(view, { onChange: refresh, onCamera: follow });

  function refresh() {
    undo.disabled = !board.canUndo;
    clear.disabled = board.isEmpty;
  }

  /* ---------- 배치 ---------- */
  // 모든 그림은 같은 픽셀 크기(world.px)를 쓴다. cx, cy는 도넛 중심의 저해상도 좌표.
  // 포장 화면에서는 아래(가로 화면은 옆)에 패널이 들어오므로 배경을 MARGIN만큼 넉넉히 그려 밀어 올린다.
  const MARGIN = 230;
  let screen = 'kitchen';
  const world = { px: 0, w: 0, h: 0, cx: 0, cy: 0 };
  const spot = { x: 0, y: 0 };      // 도넛 중심의 화면 좌표
  let worldKey = '';
  function fit() {
    const W = stage.clientWidth, H = stage.clientHeight;
    const size = Math.floor(Math.min(W * .855, H * .78, 600));
    if (size <= 0) return;
    const room = H - size;
    const box = stage.getBoundingClientRect(), px = size / RES;
    spot.x = box.left + W / 2; spot.y = box.top + room * .74 + size / 2;
    const key = [innerWidth, innerHeight, px, spot.x, spot.y].join();
    if (key === worldKey) return;
    worldKey = key;
    Object.assign(world, { px, w: Math.ceil(innerWidth / px), h: Math.ceil(innerHeight / px), cx: Math.ceil(spot.x / px), cy: Math.ceil(spot.y / px) });
    // 픽셀 격자가 도넛과 어긋나지 않도록 배경 쪽을 맞춘다
    const back = $('#world');
    back.style.left = view.style.left = spot.x - world.cx * px + 'px';
    back.style.top = view.style.top = spot.y - world.cy * px + 'px';
    // 확대해도 잘리지 않도록 도넛 캔버스는 화면 전체를 덮는다
    view.style.width = (world.w + 2) * px + 'px';
    view.style.height = (world.h + 2) * px + 'px';
    const wide = innerWidth > innerHeight, extra = Math.ceil(MARGIN / px);
    paintLayer($('#scene'), Kitchen.scene(world.w + 2 + (wide ? extra : 0), world.h + 2 + (wide ? 0 : extra), world.cx, world.cy));
    hang(back);
    board.resize(world.w + 2, world.h + 2, world.cx, world.cy, px);
    arrange();
  }
  /** 창문과 선반을 벽의 빈 자리에 통째로 들어가는 크기로 건다 */
  const decor = { left: 0, top: 0, w: 0, h: 0 };
  function hang(back) {
    const k = world.px / Donut.PX, { DECOR, WALL } = Kitchen, ratio = DECOR.width / DECOR.height;
    const floor = parseFloat(back.style.top) + world.cy * world.px + (WALL - 82) * k;
    const bar = $('.top').getBoundingClientRect(), a = undo.getBoundingClientRect(), b = $('#turn').getBoundingClientRect();
    // 버튼 아래에 자리가 넉넉하면 거기에, 아니면 두 버튼 사이에 건다
    const stacked = a.left === b.left || Math.abs(a.top - b.top) > 20, below = !stacked && floor - bar.bottom > 92;
    const left = below ? 12 : stacked ? a.right + 12 : a.right + 18, right = below || stacked ? innerWidth - 12 : b.left - 18;
    const room = Math.min(floor - (below ? bar.bottom + 8 : 10), 470 * k);
    let h = Math.min(room, (right - left) / ratio), alone = false;
    if (h < room * .7) { alone = true; h = Math.min(room, (right - left) * DECOR.height / DECOR.alone); }
    decor.h = h < 46 ? 0 : h;
    $('#decor').hidden = !decor.h;
    if (!decor.h) return;
    const src = Kitchen.decor(h / world.px, alone);
    paintLayer($('#decor'), src);
    decor.w = src.width * world.px;
    decor.left = (left + right - decor.w) / 2;
    decor.top = floor - decor.h - (room - h) / 2;
    $('#decor').style.left = decor.left - parseFloat(back.style.left) + 'px';
    $('#decor').style.top = decor.top - parseFloat(back.style.top) + 'px';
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
  let eye = { zoom: 1, x: 0, y: 0 };
  /** 도넛을 확대하거나 밀면 배경도 같은 카메라로 따라간다 */
  function follow(next) {
    eye = next;
    $('#home').hidden = !next.away;
    if (screen !== 'kitchen') return;
    const back = $('#world');
    back.style.transition = 'none';
    place(back, spot.x * (1 - eye.zoom) + eye.x, spot.y * (1 - eye.zoom) + eye.y, eye.zoom);
  }
  function place(back, x, y, zoom) {
    back.style.transformOrigin = `${-parseFloat(back.style.left)}px ${-parseFloat(back.style.top)}px`;
    back.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`;
    // 가까이 다가가면 배경은 초점이 흐려진다
    back.classList.toggle('near', zoom > 1.3);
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

  /* ---------- 화면 전환 ---------- */
  let boxScale = .8;
  const gift = { sprite: null, opened: false };
  const packed = () => ({ box: true, scale: boxScale, x: 0, sprite: gift.sprite, donut: { y: Box.SEAT * boxScale, scale: boxScale * Box.INNER }, lid: gift.opened ? 1 : 0 });

  /** 현재 화면에 맞춰 배경 위치와 소품을 다시 놓는다 */
  function arrange() {
    const panel = document.querySelector('.panel:not([hidden])');
    const back = $('#world'), u = world.px / Donut.PX;
    const midX = spot.x, midY = spot.y;
    let x = 0, y = 0, zoom = 1;
    // 뚜껑이 열려 있으면 젖혀진 뚜껑 끝까지 화면에 들어와야 한다
    const top = gift.opened ? Box.TALLEST : Box.TOP, clear = (z) => (midY - 8 / z) / (-top * u);
    if (panel && innerWidth > innerHeight) {
      // 넓은 화면: 상자와 카드를 나란히 붙여 한 묶음으로 가운데 놓고, 장면을 통째로 키운다
      const GAP = 48, card = panel.offsetWidth, half = Box.HALF * u;
      boxScale = .92;
      zoom = Math.min(1.2, (innerWidth - 32 - GAP - card) / 2 / (half * boxScale), (innerHeight - 24) / ((Box.BOTTOM - top) * boxScale * u));
      if (zoom < 1) { boxScale *= zoom; zoom = 1; }
      boxScale = Math.min(boxScale, clear(zoom));
      const reach = half * boxScale * zoom, side = (innerWidth - reach * 2 - GAP - card) / 2;
      panel.style.right = side + 'px';
      x = Math.min(0, Math.max(innerWidth - (innerWidth + MARGIN) * zoom, side + reach - midX * zoom));
      y = Math.min(0, Math.max(innerHeight * (1 - zoom), innerHeight - 12 - (midY + Box.BOTTOM * boxScale * u) * zoom));
    } else if (panel) {
      panel.style.right = '';
      // 포장하는 동안에는 카드가 아직 없으니 화면 전체를 쓴다
      const freeH = (panel.id === 'pack' && gift.opened ? innerHeight : panel.offsetTop) - 24;
      boxScale = Math.min(.84, innerWidth / (1110 * u), freeH / ((Box.BOTTOM - top + 50) * u), clear(1));
      y = Math.max(-MARGIN, Math.min(0, 12 + freeH / 2 - (top + Box.BOTTOM) / 2 * boxScale * u - midY));
    }
    if (panel) place(back, x, y, zoom);
    else place(back, midX * (1 - eye.zoom) + eye.x, midY * (1 - eye.zoom) + eye.y, eye.zoom);
    // 화면이 밀려 창문이 잘릴 자리라면 차라리 걷어 둔다
    const left = decor.left * zoom + x, whole = decor.top * zoom + y >= 4 && left >= 4 && left + decor.w * zoom <= innerWidth - 4;
    // 열린 뚜껑 뒤로 창문이 조각조각 보이지 않게 한다
    const reach = Box.HALF * boxScale * u * zoom, lidX = midX * zoom + x, covered = panel && gift.opened && left < lidX + reach && left + decor.w * zoom > lidX - reach;
    $('#decor').style.opacity = whole && !covered ? '' : 0;
    $('#prop').style.transformOrigin = `${world.cx * world.px}px ${world.cy * world.px}px`;
    if (playing) return;
    paintProp((ctx) => screen !== 'kitchen' && Box.draw(ctx, world.cx, world.cy, packed()));
  }
  function show(name) {
    playing = null;
    screen = name;
    $('#world').style.transition = '';
    $('#open').hidden = true;
    $('#prop').classList.remove('nudge');
    document.body.dataset.screen = name;
    document.querySelectorAll('.panel').forEach((p) => { p.hidden = p.id !== name; p.classList.remove('waiting'); });
    arrange();
  }

  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let playing = null;
  /** draw(초)를 매 프레임 부른다. 화면을 탭하면 끝으로 건너뛴다. */
  function play(seconds, draw) {
    return new Promise((resolve) => {
      const start = performance.now();
      const run = playing = { skip: calm.matches };
      const tick = (now) => {
        if (playing !== run) return;
        const t = run.skip ? seconds : Math.min(seconds, Math.max(0, (now - start) / 1000));
        paintProp((ctx) => draw(ctx, t));
        if (t < seconds) { requestAnimationFrame(tick); return; }
        playing = null;
        resolve();
      };
      requestAnimationFrame(tick);
    });
  }
  addEventListener('pointerdown', () => { if (playing) playing.skip = true; }, true);

  const span = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
  const ease = (v) => v * v * (3 - 2 * v);

  /** 도넛이 떠오르고, 상자가 들어오고, 뚜껑이 덮인다 */
  let leaving = false;
  async function packUp() {
    if (playing || leaving || screen !== 'kitchen') return;
    // 돌려 놓은 도넛은 정면으로 돌아와 앉은 다음 담긴다
    leaving = true;
    await board.home();
    leaving = false;
    if (screen !== 'kitchen') return;
    setTurning(false);
    Object.assign(gift, { sprite: board.sprite(true), opened: true });
    show('pack');
    checkLink();
    $('#pack').classList.add('waiting');
    arrange();
    const from = boxScale;
    await play(2.3, (ctx, t) => {
      // 뚜껑이 닫히기 시작하면 카드가 들어올 자리로 옮긴다
      if (t >= 1.55 && gift.opened) { gift.opened = false; arrange(); }
      const scale = from + (boxScale - from) * ease(span(t, 1.55, 2.2));
      const lift = ease(span(t, 0, .4)) * (1 - Math.pow(span(t, 1, 1.28), 2));
      const into = 1 - Math.pow(1 - span(t, .5, 1), 3);
      const fit = ease(span(t, .1, .9)), squash = span(t, 1.28, 1.6);
      Box.draw(ctx, world.cx, world.cy, {
        box: into > 0, scale, x: (1 - into) * (world.w - world.cx + 160) * Donut.PX,
        sprite: gift.sprite, over: lift > .25,
        donut: { y: -240 * lift + Box.SEAT * scale * fit, scale: 1 + (scale * Box.INNER - 1) * fit, squash: Math.sin(squash * Math.PI * 2) * .07 * (1 - squash) },
        lid: 1 - Math.pow(span(t, 1.55, 2.05), 1.6),
      });
    });
    $('#pack').classList.remove('waiting');
  }

  /* ---------- 버튼 ---------- */
  function pickOne(selector, onPick) {
    const buttons = document.querySelectorAll(selector);
    buttons.forEach((b) => b.addEventListener('click', () => {
      buttons.forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      onPick(b.dataset);
    }));
  }
  $('#done').addEventListener('click', packUp);
  $('#back').addEventListener('click', () => show('kitchen'));

  /* ---------- 이름과 한마디 ---------- */
  const { LIMITS } = Gift;
  for (const id of ['from', 'note']) {
    const field = $('#' + id), count = $('#' + id + '-count');
    const update = (e) => {
      const letters = Gift.letters(field.value);
      // 한글 조합 중에는 건드리지 않고, 조합이 끝났을 때 넘친 글자를 자른다
      if (letters.length > LIMITS[id] && !(e && e.isComposing)) field.value = letters.slice(0, LIMITS[id]).join('');
      count.textContent = Math.min(letters.length, LIMITS[id]) + '/' + LIMITS[id];
      if (e) checkLink();
    };
    field.addEventListener('input', update);
    field.addEventListener('compositionend', update);
    field.addEventListener('blur', update);
    update();
  }
  $('#pack').addEventListener('submit', (e) => e.preventDefault());

  /* ---------- 선물 링크 ---------- */
  const HINTS = {
    local: '지금은 내 컴퓨터에서만 열리는 링크예요. 인터넷에 올린 주소에서 보내 주세요.',
    long: '그림이 복잡해서 링크가 길어요. 일부 앱에서는 잘릴 수 있어요.',
    over: '그림이 너무 복잡해서 링크에 다 담을 수 없어요. 선을 줄이거나 사진으로 저장해 주세요.',
  };
  const makeLink = () => Gift.link({ strokes: board.strokes, from: $('#from').value, note: $('#note').value }, location.href.split('#')[0]);
  /** 길이를 미리 재서 보내기 전에 알려 준다 */
  function checkLink() {
    if (screen !== 'pack') return;
    const { state } = makeLink(), hint = HINTS[state] || (location.protocol === 'file:' ? HINTS.local : '');
    $('#send').disabled = state === 'over';
    if (hint === $('#hint').textContent) return;
    $('#hint').textContent = hint;
    $('#hint').hidden = !hint;
    arrange();
  }
  $('#send').addEventListener('click', async () => {
    const { url, state } = makeLink();
    if (busy || state === 'over') return;
    busy = true;
    try {
      if (navigator.share) {
        try { await navigator.share({ title: '도넛 선물', text: '도넛이 도착했어요! 상자를 열어 보세요.', url }); return; }
        catch (err) { if (err.name === 'AbortError') return; }
      }
      if (await copy(url)) toast('선물 링크를 복사했어요. 붙여넣어 보내 주세요');
      else prompt('아래 링크를 복사해서 보내 주세요', url);
    } finally { busy = false; }
  });
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (err) { /* 아래 옛 방식으로 */ }
    const area = document.createElement('textarea');
    area.value = text;
    area.style.cssText = 'position:fixed;top:0;opacity:0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }

  /* ---------- 받은 선물 ---------- */
  let received = null;
  function receive() {
    if (!location.hash) { if (screen === 'gift') show('kitchen'); return; }
    try {
      received = Gift.open(location.hash);
      Object.assign(gift, { sprite: Draw.render(received.strokes), opened: false });
    } catch (err) {
      leave();
      toast('선물 링크가 깨져서 열 수 없어요. 대신 도넛을 꾸며 보세요!', 5000);
      return;
    }
    // 이름과 한마디는 반드시 textContent로만 넣는다
    $('#gift-from').textContent = received.from ? received.from + '님이 보낸 선물' : '선물이 도착했어요';
    $('#gift-note').textContent = '상자를 톡 눌러 열어 보세요';
    $('#gift').classList.add('closed');
    $('#gift-actions').hidden = true;
    $('#world').style.transition = 'none';
    show('gift');
    requestAnimationFrame(() => requestAnimationFrame(() => { $('#world').style.transition = ''; }));
    $('#open').hidden = false;
    $('#prop').classList.add('nudge');
  }
  function leave() {
    history.replaceState(null, '', location.pathname + location.search);
    show('kitchen');
  }
  /** 뚜껑이 젖혀지고, 도넛이 통 튀어 오른다 */
  async function unwrap() {
    if (playing || screen !== 'gift' || gift.opened) return;
    const from = boxScale, panel = $('#gift');
    $('#open').hidden = true;
    $('#prop').classList.remove('nudge');
    gift.opened = true;
    $('#gift-from').textContent = received.from ? received.from + '님의 한마디' : '도넛 선물';
    $('#gift-note').textContent = received.note || '맛있게 먹어요!';
    $('#gift-actions').hidden = false;
    panel.classList.remove('closed');
    panel.classList.add('waiting');
    // 아래 그림을 그리기 전에 새 카드 크기로 자리를 잡는다
    const showing = play(1.95, (ctx, t) => {
      const scale = from + (boxScale - from) * ease(span(t, 0, .7)), hop = span(t, .8, 1.3), land = span(t, 1.3, 1.75);
      Box.draw(ctx, world.cx, world.cy, {
        box: true, scale, x: 0, sprite: gift.sprite,
        donut: { y: Box.SEAT * scale - 100 * Math.sin(hop * Math.PI), scale: scale * Box.INNER * (1 + .07 * Math.sin(hop * Math.PI)), squash: Math.sin(land * Math.PI * 2) * .06 * (1 - land) },
        over: hop > .12 && hop < .88,
        lid: 1 - Math.pow(1 - span(t, .2, .85), 2.4),
      });
    });
    arrange();
    await showing;
    panel.classList.remove('waiting');
  }
  $('#open').addEventListener('click', unwrap);
  $('#make').addEventListener('click', leave);
  addEventListener('hashchange', receive);

  document.querySelectorAll('.pen').forEach((b) => b.append(Ui.bag(Draw.COLORS[b.dataset.color])));
  pickOne('.pen', (d) => { board.pen.color = d.color; });
  pickOne('.size', (d) => { board.pen.size = d.size; });
  function setTurning(on) {
    board.turning = on;
    $('#turn').setAttribute('aria-pressed', String(on));
  }
  $('#turn').addEventListener('click', () => setTurning(!board.turning));
  $('#home').addEventListener('click', () => board.home());
  undo.addEventListener('click', () => board.undo());
  clear.addEventListener('click', () => board.clear());
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA/.test(e.target.tagName)) { e.preventDefault(); board.undo(); }
  });

  /* ---------- 저장 ---------- */
  const MESSAGES = {
    saved: '도넛 사진을 저장했어요',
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
  async function exportWith(action) {
    if (busy) return;
    busy = true;
    let result = 'failed';
    try { result = await action(screen === 'gift' ? gift.sprite : board.sprite()); } catch (err) { console.error(err); }
    busy = false;
    if (MESSAGES[result]) toast(MESSAGES[result]);
  }
  $('#save').addEventListener('click', () => exportWith(Export.save));
  $('#save-pack').addEventListener('click', () => exportWith(Export.save));
  $('#save-gift').addEventListener('click', () => exportWith(Export.save));

  // 그래픽 장치가 재시작되면 화면의 캔버스가 비므로 전부 다시 그린다
  document.addEventListener('contextrestored', () => {
    worldKey = '';
    fit();
    board.repaint();
  }, true);

  new ResizeObserver(fit).observe(stage);
  addEventListener('resize', fit);
  document.body.dataset.screen = screen;
  fit();
  refresh();
  receive();
  if (screen === 'kitchen') toast(matchMedia('(pointer: coarse)').matches ? '두 손가락으로 확대하고 도넛 바깥을 밀면 돌아가요' : '휠로 확대하고 도넛 바깥을 끌면 돌아가요', 4200);
  // 글꼴이 늦게 도착하면 버튼 크기가 바뀌므로 다시 입힌다
  if (document.fonts) document.fonts.ready.then(() => { fit(); arrange(); });
})();
