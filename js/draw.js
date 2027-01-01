// 도넛 표면에 초코 얹기, 손가락 입력(그리기·돌리기·확대), 되돌리기
(function () {
  'use strict';
  const { RES, PX, RING, TUBE_W, TUBE_H, HOME, clamp, mix, mix3, ramp, smooth, dab, point, apart, unwrap } = Donut;
  const TAU = Math.PI * 2;
  // [그늘, 중간, 밝음]
  const COLORS = {
    dark: [[70, 32, 30], [124, 68, 44], [184, 116, 76]],
    white: [[216, 168, 150], [255, 244, 224], [255, 255, 250]],
    berry: [[214, 58, 112], [255, 126, 162], [255, 196, 212]],
  };
  const NAMES = Object.keys(COLORS);
  const SIZES = { s: 18, m: 32, l: 52 };
  const radiusOf = (size) => SIZES[size] / 2;

  /* ---------- 표면 그림 ----------
   * 도넛 표면을 펼친 W×H 칸. 한 칸은 32비트: 색 2(0은 맨 도넛), 그늘 6, 튜브의 기운 방향 8+8, 얼룩 8.
   */
  const W = 1536, H = 512, TILE = 32, COLS = W / TILE, FAR = 1e9, EDGE = 1.42;
  const COS_U = new Float32Array(W), SIN_U = new Float32Array(W), ROWS = [];
  for (let i = 0; i < W; i++) { COS_U[i] = Math.cos((i + .5) / W * TAU); SIN_U[i] = Math.sin((i + .5) / W * TAU); }
  for (let j = 0; j < H; j++) {
    const p = (j + .5) / H * TAU, sp = Math.sin(p), cp = Math.cos(p), flow = Math.hypot(TUBE_W * sp, TUBE_H * cp);
    ROWS.push({ rad: RING + TUBE_W * cp, z: TUBE_H * sp, tr: -TUBE_W * sp / flow, tz: TUBE_H * cp / flow });
  }
  const GRAIN = Uint8Array.from({ length: 65536 }, (_, i) => dab((i & 255) / 9 + 200, (i >> 8) / 9 + 200) * 255 + 128);
  // 빛 256단계의 초코색을 미리 구해 둔다
  const SHADES = NAMES.map((name) => Array.from({ length: 256 }, (_, i) => ramp(COLORS[name], i / 255)));

  function createPaint() {
    const cells = new Uint32Array(W * H);
    return {
      cells,
      at: (u, v) => cells[((v - Math.floor(v)) * H | 0) * W + ((u - Math.floor(u)) * W | 0)],
      /** light: 튜브가 받는 빛, base: 그 자리의 도넛이 받는 빛 */
      color(ink, light, base) {
        const s = (light + .2) * .74 + ((ink >>> 24) - 128) / 255 * .06 - (1 - clamp(base + .25, 0, 1)) * .3;
        const c = SHADES[(ink & 3) - 1][clamp(s, 0, 1) * 255 | 0];
        // 무광이라 빛을 정면으로 받는 좁은 부분만 옅게 밝힌다
        return light > .95 ? mix3(c, [255, 246, 232], smooth(.95, 1, light) * .4) : c;
      },
      restore(tiles) {
        for (const [id, { before }] of tiles) {
          const x = id % COLS * TILE, y = Math.floor(id / COLS) * TILE;
          for (let j = 0; j < TILE; j++) cells.set(before.subarray(j * TILE, (j + 1) * TILE), (y + j) * W + x);
        }
      },
    };
  }
  /** 한 획을 얹는 붓. tiles에는 건드린 칸의 이전 모습과 선까지의 거리를 담는다. */
  function createBrush(paint, color, size) {
    const radius = radiusOf(size), reach = radius * EDGE, ink = NAMES.indexOf(color) + 1, tiles = new Map(), { cells } = paint;
    function tileAt(id) {
      let tile = tiles.get(id);
      if (!tile) {
        tile = { before: new Uint32Array(TILE * TILE), near: new Float32Array(TILE * TILE).fill(FAR) };
        const x = id % COLS * TILE, y = Math.floor(id / COLS) * TILE;
        for (let j = 0; j < TILE; j++) tile.before.set(cells.subarray((y + j) * W + x, (y + j) * W + x + TILE), j * TILE);
        tiles.set(id, tile);
      }
      return tile;
    }
    /** 표면 위 두 점 사이를 잇는다 */
    function stamp(a, b) {
      const [ax, ay, az] = point(a), [bx, by, bz] = point(b), ex = bx - ax, ey = by - ay, ez = bz - az, len = ex * ex + ey * ey + ez * ez;
      const bu = unwrap(b.u, a.u), bv = unwrap(b.v, a.v), dv = reach / (TUBE_H * TAU);
      const j0 = Math.floor((Math.min(a.v, bv) - dv) * H), j1 = Math.min(j0 + H - 1, Math.ceil((Math.max(a.v, bv) + dv) * H));
      for (let jj = j0; jj <= j1; jj++) {
        const j = (jj % H + H) % H, { rad, z, tr, tz } = ROWS[j], du = reach / (rad * TAU) * 1.05;
        const i0 = Math.floor((Math.min(a.u, bu) - du) * W), i1 = Math.ceil((Math.max(a.u, bu) + du) * W);
        for (let ii = i0; ii <= i1; ii++) {
          const i = (ii % W + W) % W, px = COS_U[i] * rad - ax, py = SIN_U[i] * rad - ay, pz = z - az;
          const t = len ? clamp((px * ex + py * ey + pz * ez) / len, 0, 1) : 0;
          const ox = px - ex * t, oy = py - ey * t, oz = pz - ez * t, d = Math.sqrt(ox * ox + oy * oy + oz * oz);
          if (d >= reach) continue;
          const tile = tileAt((j >> 5) * COLS + (i >> 5)), o = (j & 31) * TILE + (i & 31);
          if (d >= tile.near[o]) continue;
          tile.near[o] = d;
          if (d < radius) {
            const k = .96 / radius * 127, nu = (-SIN_U[i] * ox + COS_U[i] * oy) * k, nv = ((COS_U[i] * ox + SIN_U[i] * oy) * tr + oz * tz) * k;
            cells[j * W + i] = (ink | (128 + nu & 255) << 8 | (128 + nv & 255) << 16 | GRAIN[(j & 255) << 8 | i & 255] << 24) >>> 0;
          } else {
            const old = tile.before[o], was = (old >> 2 & 63) / 63, s = .62 * (1 - smooth(radius * .96, reach, d));
            cells[j * W + i] = (old & ~252 | Math.round((1 - (1 - was) * (1 - s)) * 63) << 2) >>> 0;
          }
        }
      }
    }
    return { stamp, tiles, radius };
  }
  function paintStroke(paint, { color, size, points }) {
    const brush = createBrush(paint, color, size);
    points.forEach((p, i) => brush.stamp(points[i - 1] || p, p));
    return brush;
  }

  /* ---------- 곡선 ---------- */
  /** 드문드문 남은 점들을 지나는 매끈한 곡선(centripetal Catmull–Rom) 위의 촘촘한 점들 */
  function curve(pts, keys, far, step) {
    if (pts.length < 2) return pts;
    const out = [pts[0]], blend = (p, q, tp, tq, t) => Object.fromEntries(keys.map((k) => [k, (p[k] * (tq - t) + q[k] * (t - tp)) / (tq - tp)]));
    const beyond = (a, b) => Object.fromEntries(keys.map((k) => [k, a[k] * 2 - b[k]]));
    for (let i = 0; i < pts.length - 1; i++) {
      const b = pts[i], c = pts[i + 1], a = pts[i - 1] || beyond(b, c), d = pts[i + 2] || beyond(c, b);
      const gap = (p, q) => Math.max(Math.sqrt(far(p, q)), .01);
      const t1 = gap(a, b), t2 = t1 + gap(b, c), t3 = t2 + gap(c, d), n = clamp(Math.ceil(far(b, c) / step), 1, 80);
      for (let k = 1; k <= n; k++) {
        const t = t1 + (t2 - t1) * k / n;
        const ab = blend(a, b, 0, t1, t), bc = blend(b, c, t1, t2, t), cd = blend(c, d, t2, t3, t);
        out.push(k === n ? c : blend(blend(ab, bc, 0, t2, t), blend(bc, cd, t1, t3, t), t1, t2, t));
      }
    }
    return out;
  }
  const along = (points) => {
    const flat = [];
    for (const p of points) { const l = flat[flat.length - 1]; flat.push(l ? { u: unwrap(p.u, l.u), v: unwrap(p.v, l.v) } : p); }
    return curve(flat, ['u', 'v'], apart, 9);
  };

  /** 화면의 점들을 도넛 표면으로 옮긴다. 도넛을 벗어나거나 건너편으로 건너뛰면 획을 나눈다. */
  const JUMP = 75;
  function toSurface(lens, points) {
    const runs = [];
    let last = null;
    for (const p of points) {
      const s = lens.hit(p.x, p.y);
      if (s && last && apart(last, s) < JUMP) runs[runs.length - 1].push(s);
      else if (s) runs.push([s]);
      last = s;
    }
    return runs;
  }
  let front;
  /** 예전 링크(정면 그림 위의 평면 좌표)를 표면 좌표로 바꾼다 */
  function fromFlat({ color, size, points }) {
    front = front || Donut.portrait();
    const path = curve(points, ['x', 'y'], (a, b) => Math.hypot(a.x - b.x, a.y - b.y), 1.5);
    return toSurface(front, path).map((run) => ({ color, size, points: run }));
  }

  /** 링크에서 꺼낸 획들로 도넛을 그린다 */
  function render(strokes) {
    const paint = createPaint(), lens = Donut.portrait();
    for (const s of strokes) paintStroke(paint, { ...s, points: along(s.points) });
    lens.shade(paint);
    return lens.canvas;
  }

  /* ---------- 작업대 ---------- */
  const ZOOM = 3.5, TILTS = [0, 1.36], KEEP = 150;
  function createBoard(view, { onChange, onCamera }) {
    const ctx = view.getContext('2d'), paint = createPaint(), pen = { color: 'dark', size: 'm' };
    const cam = { ...HOME, panX: 0, panY: 0 };
    const seat = { px: 1, x: 0, y: 0 };         // 픽셀 크기와, 기본 시점에서 도넛 중심의 픽셀 좌표
    let lens = null, rough = null, grain = 1, moving = false, settle = 0;
    // history: 획마다 덮인 칸의 이전 모습을 보관해 그대로 되돌린다
    let history = [], strokes = [], current = null, frame = 0, stale = true, dirty = null, turning = false, flight = null;

    const away = () => cam.zoom > 1.01 || Math.abs(Math.sin(cam.yaw / 2)) > .01 || Math.abs(cam.tilt - HOME.tilt) > .01;
    /** k배로 성긴 버퍼에서 본 지금 시점 */
    const aimed = (k) => ({ yaw: cam.yaw, tilt: cam.tilt, zoom: cam.zoom / k, x: (seat.x + cam.panX) / k, y: (seat.y + cam.panY) / k, lift: 70 * smooth(0, .5, Math.abs(cam.tilt - HOME.tilt)) });

    function paintFrame() {
      frame = 0;
      if (!lens) return;
      if (stale) {
        // 느린 기기에서는 움직이는 동안만 성기게 그리고, 멈추면 또렷하게 마무리한다
        const k = moving ? grain : 1, coarse = k > 1, start = performance.now();
        if (coarse && !(rough && rough.k === k)) rough = Object.assign(Donut.createLens(Math.ceil(lens.w / k), Math.ceil(lens.h / k)), { k });
        const use = coarse ? rough : lens;
        use.aim(aimed(k));
        use.shade(paint);
        if (moving && grain < 3 && performance.now() - start > 18) grain++;
        ctx.clearRect(0, 0, view.width, view.height);
        Donut.present(ctx, use.canvas, use.w * k * 3, use.h * k * 3);
        stale = coarse;
        dirty = null;
        if (coarse) { clearTimeout(settle); settle = setTimeout(() => { moving = false; schedule(); }, 140); }
      } else if (dirty) {
        const x0 = Math.max(0, Math.floor(dirty[0]) - 2), y0 = Math.max(0, Math.floor(dirty[1]) - 2), x1 = Math.min(lens.w, Math.ceil(dirty[2]) + 2), y1 = Math.min(lens.h, Math.ceil(dirty[3]) + 2);
        dirty = null;
        if (x1 <= x0 || y1 <= y0) return;
        lens.shade(paint, x0, y0, x1, y1);
        ctx.save();
        ctx.beginPath(); ctx.rect(x0 * 3, y0 * 3, (x1 - x0) * 3, (y1 - y0) * 3); ctx.clip();
        ctx.clearRect(x0 * 3, y0 * 3, (x1 - x0) * 3, (y1 - y0) * 3);
        Donut.present(ctx, lens.canvas, view.width, view.height);
        ctx.restore();
      }
    }
    const schedule = () => { frame = frame || requestAnimationFrame(paintFrame); };
    const redraw = () => { stale = true; schedule(); };

    /* ----- 시점 ----- */
    function moved(live = true) {
      cam.zoom = clamp(cam.zoom, 1, ZOOM);
      cam.tilt = clamp(cam.tilt, ...TILTS);
      // 확대해도 도넛이 화면 밖으로 달아나지 않게 한다
      const room = (cam.zoom - 1) * 460 / PX;
      cam.panX = clamp(cam.panX, -room, room); cam.panY = clamp(cam.panY, -room, room);
      moving = live;
      redraw();
      onCamera({ zoom: cam.zoom, x: cam.panX * seat.px, y: cam.panY * seat.px, away: away(), live });
    }
    function turn(dx, dy) {
      const unit = seat.px / PX * Math.sqrt(cam.zoom);
      cam.yaw -= dx / (400 * unit);
      cam.tilt -= dy / (420 * unit);
      moved();
    }
    /** 화면의 한 점(at, 픽셀 좌표)을 붙잡은 채 확대한다 */
    function zoomAt(at, ratio) {
      const before = cam.zoom;
      cam.zoom = clamp(cam.zoom * ratio, 1, ZOOM);
      const k = cam.zoom / before, x = at.x - seat.x, y = at.y - seat.y;
      cam.panX = x - (x - cam.panX) * k; cam.panY = y - (y - cam.panY) * k;
      moved();
    }
    /** 기본 시점으로 부드럽게 돌아간다 */
    function home() {
      if (!away()) return Promise.resolve();
      if (flight) return flight;
      drop();
      const from = { ...cam, yaw: unwrap(cam.yaw / TAU, 0) * TAU }, start = performance.now(), ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 420;
      return flight = new Promise((resolve) => {
        const tick = (now) => {
          const t = ms ? clamp((now - start) / ms, 0, 1) : 1, k = smooth(0, 1, t);
          for (const key of ['yaw', 'tilt', 'zoom']) cam[key] = mix(from[key], HOME[key], k);
          cam.panX = from.panX * (1 - k); cam.panY = from.panY * (1 - k);
          moved(t < 1);
          if (t < 1) requestAnimationFrame(tick); else { flight = null; resolve(); }
        };
        requestAnimationFrame(tick);
      });
    }

    /* ----- 획 ----- */
    function toPixel(e) {
      const r = view.getBoundingClientRect();
      return { x: (e.clientX - r.left) / r.width * lens.w, y: (e.clientY - r.top) / r.height * lens.h };
    }
    const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    /** 화면 위 곡선 a→c→b를 잘게 나눠 표면에 찍는다 */
    function trace(a, c, b) {
      const n = clamp(Math.ceil((Math.hypot(c.x - a.x, c.y - a.y) + Math.hypot(b.x - c.x, b.y - c.y)) / 1.5), 1, 200), pad = current.brush.radius * EDGE * cam.zoom / PX + 2;
      for (let i = 1; i <= n; i++) {
        const t = i / n, s = 1 - t, x = s * s * a.x + 2 * s * t * c.x + t * t * b.x, y = s * s * a.y + 2 * s * t * c.y + t * t * b.y;
        const p = lens.hit(x, y), joined = p && current.last && apart(current.last, p) < JUMP;
        if (p) {
          if (!joined) current.runs.push([]);
          current.runs[current.runs.length - 1].push(p);
          current.brush.stamp(joined ? current.last : p, p);
          dirty = dirty ? [Math.min(dirty[0], x - pad), Math.min(dirty[1], y - pad), Math.max(dirty[2], x + pad), Math.max(dirty[3], y + pad)] : [x - pad, y - pad, x + pad, y + pad];
        }
        current.last = p;
      }
    }
    function begin(p) {
      current = { color: pen.color, size: pen.size, points: [p], runs: [], last: null, brush: createBrush(paint, pen.color, pen.size), length: 0 };
      trace(p, p, p);
      schedule();
    }
    function extend(p, smoothing) {
      const { points } = current, last = points[points.length - 1], q = { x: last.x + (p.x - last.x) * smoothing, y: last.y + (p.y - last.y) * smoothing };
      const step = Math.hypot(q.x - last.x, q.y - last.y);
      if (step < .65) return;
      const prev = points[points.length - 2];
      trace(prev ? middle(prev, last) : last, last, middle(last, q));
      points.push(q);
      current.length += step;
    }
    function commit() {
      const { points, runs, brush, color, size } = current, n = points.length;
      if (n > 1) { const a = middle(points[n - 2], points[n - 1]), b = points[n - 1]; trace(a, middle(a, b), b); }
      current = null;
      remember(brush.tiles);
      strokes = strokes.concat(runs.map((run) => ({ color, size, points: run })));
      schedule();
      onChange();
    }
    function remember(tiles) {
      for (const tile of tiles.values()) tile.near = null;
      history.push({ tiles, strokes });
      // 아주 오래된 획은 칸을 버리고, 되돌릴 때 처음부터 다시 얹는다
      if (history.length > KEEP) history[history.length - 1 - KEEP].tiles = null;
    }
    function drop() {
      if (!current) return;
      paint.restore(current.brush.tiles);
      current = null;
      redraw();
    }

    /* ----- 손가락 ----- */
    const fingers = new Map();
    let mode = '';                              // draw | turn | pinch | rest(남은 손가락이 떨어지길 기다림)
    const pair = () => { const [a, b] = [...fingers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, far: Math.max(8, Math.hypot(b.x - a.x, b.y - a.y)), angle: Math.atan2(b.y - a.y, b.x - a.x) }; };
    let grip = null;
    view.addEventListener('pointerdown', (e) => {
      if (flight || !lens || fingers.size >= 2 || fingers.has(e.pointerId)) return;
      e.preventDefault();
      view.setPointerCapture(e.pointerId);
      const p = toPixel(e);
      fingers.set(e.pointerId, p);
      if (fingers.size === 2) {
        // 확대하려다 찍힌 짧은 점은 지우고, 이미 길게 그린 선은 남긴다
        if (current) { if (current.length < 10) drop(); else commit(); }
        mode = 'pinch'; grip = pair();
        return;
      }
      if (stale) { moving = false; cancelAnimationFrame(frame); paintFrame(); }
      mode = e.button === 0 && !turning && lens.hit(p.x, p.y) ? 'draw' : 'turn';
      view.classList.toggle('held', mode === 'turn');
      if (mode === 'draw') begin(p);
    });
    view.addEventListener('pointermove', (e) => {
      const old = fingers.get(e.pointerId);
      if (!old) return;
      const p = toPixel(e);
      fingers.set(e.pointerId, p);
      if (mode === 'draw') {
        const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
        (events.length ? events : [e]).forEach((m) => extend(toPixel(m), .6));
        schedule();
      } else if (mode === 'turn') turn((p.x - old.x) * seat.px, (p.y - old.y) * seat.px);
      else if (mode === 'pinch') {
        const now = pair(), twist = now.angle - grip.angle;
        cam.panX += now.x - grip.x; cam.panY += now.y - grip.y;
        cam.yaw += Math.atan2(Math.sin(twist), Math.cos(twist));
        zoomAt(now, now.far / grip.far);
        grip = now;
      }
    });
    function release(e) {
      if (!fingers.has(e.pointerId)) return;
      if (mode === 'draw') { if (e.type === 'pointerup') extend(toPixel(e), 1); commit(); }
      fingers.delete(e.pointerId);
      mode = fingers.size ? 'rest' : '';
      view.classList.remove('held');
      if (moving) { moving = false; redraw(); }
    }
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => view.addEventListener(t, release));
    view.addEventListener('contextmenu', (e) => e.preventDefault());
    view.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (current || flight || !lens) return;
      zoomAt(toPixel(e), Math.exp(-clamp(e.deltaY * (e.deltaMode ? 30 : 1), -120, 120) * (e.ctrlKey ? .008 : .002)));
      clearTimeout(settle);
      settle = setTimeout(() => { moving = false; redraw(); }, 160);
    }, { passive: false });
    // 구형 iOS에서 그리는 중 화면이 끌려가지 않게 한다
    view.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

    return {
      pen, home,
      repaint: redraw,
      /** w×h 픽셀 화면의 (x, y)에 도넛을 놓는다. px: 픽셀 하나의 화면 크기 */
      resize(w, h, x, y, px) {
        if (current) commit();
        if (!lens || lens.w !== w || lens.h !== h) { lens = Donut.createLens(w, h); rough = null; view.width = w * 3; view.height = h * 3; }
        Object.assign(seat, { x, y, px });
        moved(false);
      },
      get turning() { return turning; },
      set turning(on) { turning = on; view.classList.toggle('turning', on); },
      get canUndo() { return history.length > 0; },
      get isEmpty() { return strokes.length === 0; },
      undo() {
        if (current || !history.length) return;
        const last = history.pop();
        strokes = last.strokes;
        if (last.tiles) paint.restore(last.tiles);
        else { paint.cells.fill(0); strokes.forEach((s) => paintStroke(paint, s)); }
        redraw();
        onChange();
      },
      clear() {
        if (current || !strokes.length) return;
        const tiles = new Map();
        for (let id = 0; id < COLS * H / TILE; id++) {
          const x = id % COLS * TILE, y = Math.floor(id / COLS) * TILE, before = new Uint32Array(TILE * TILE);
          for (let j = 0; j < TILE; j++) before.set(paint.cells.subarray((y + j) * W + x, (y + j) * W + x + TILE), j * TILE);
          if (before.some(Boolean)) tiles.set(id, { before });
        }
        remember(tiles);
        paint.cells.fill(0);
        strokes = [];
        redraw();
        onChange();
      },
      /** 지금 그림이 올라간 도넛의 저해상도 원본. front면 기본 시점, 아니면 지금 돌려 놓은 각도 */
      sprite(front) {
        const shot = Donut.portrait(front ? HOME : { ...aimed(1), zoom: 1 });
        shot.shade(paint);
        return shot.canvas;
      },
      get strokes() { return strokes; },
    };
  }

  window.Draw = { createBoard, render, fromFlat, COLORS };
})();
