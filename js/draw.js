// 초코 선 렌더링, 입력, 되돌리기
(function () {
  'use strict';
  const { RES, UNIT, clamp, mix3, ramp, smooth, dab, facing } = Donut;
  // [그늘, 중간, 밝음]
  const COLORS = {
    dark: [[70, 32, 30], [124, 68, 44], [184, 116, 76]],
    white: [[216, 168, 150], [255, 244, 224], [255, 255, 250]],
    berry: [[214, 58, 112], [255, 126, 162], [255, 196, 212]],
  };
  const SIZES = { s: 18, m: 32, l: 52 };
  const MIN_STEP = 3, FAR = 1e6;
  const SHADOW_X = 1, SHADOW_Y = 1;

  /** 한 획에 대해 픽셀마다 가장 가까운 선까지의 거리와 방향을 담는다 */
  function makeField() {
    const n = RES * RES;
    return { d: new Float32Array(n).fill(FAR), x: new Float32Array(n), y: new Float32Array(n), x0: RES, y0: RES, x1: -1, y1: -1 };
  }
  function copyField(to, from) {
    to.d.set(from.d); to.x.set(from.x); to.y.set(from.y);
    to.x0 = from.x0; to.y0 = from.y0; to.x1 = from.x1; to.y1 = from.y1;
  }
  function stamp(f, a, b, radius) {
    const pad = radius * 1.4 + 1, ex = b.x - a.x, ey = b.y - a.y, len = ex * ex + ey * ey;
    const x0 = clamp(Math.floor(Math.min(a.x, b.x) - pad), 0, RES - 1), x1 = clamp(Math.ceil(Math.max(a.x, b.x) + pad), 0, RES - 1);
    const y0 = clamp(Math.floor(Math.min(a.y, b.y) - pad), 0, RES - 1), y1 = clamp(Math.ceil(Math.max(a.y, b.y) + pad), 0, RES - 1);
    f.x0 = Math.min(f.x0, x0); f.x1 = Math.max(f.x1, x1); f.y0 = Math.min(f.y0, y0); f.y1 = Math.max(f.y1, y1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + .5 - a.x, py = y + .5 - a.y;
      const t = len ? clamp((px * ex + py * ey) / len, 0, 1) : 0;
      const ox = px - ex * t, oy = py - ey * t, d = Math.hypot(ox, oy), i = y * RES + x;
      if (d < f.d[i]) { f.d[i] = d; f.x[i] = ox; f.y[i] = oy; }
    }
  }
  const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  function stampCurve(f, a, c, b, radius) {
    const n = clamp(Math.ceil((Math.hypot(c.x - a.x, c.y - a.y) + Math.hypot(b.x - c.x, b.y - c.y)) / 3), 1, 24);
    let last = a;
    for (let i = 1; i <= n; i++) {
      const t = i / n, s = 1 - t;
      const p = { x: s * s * a.x + 2 * s * t * c.x + t * t * b.x, y: s * s * a.y + 2 * s * t * c.y + t * t * b.y };
      stamp(f, last, p, radius);
      last = p;
    }
  }

  /** 드문드문 남은 점들을 지나는 매끈한 곡선(centripetal Catmull–Rom)을 찍는다 */
  function stampThrough(f, pts, radius) {
    if (pts.length === 1) { stamp(f, pts[0], pts[0], radius); return; }
    const beyond = (a, b) => ({ x: a.x * 2 - b.x, y: a.y * 2 - b.y });
    for (let i = 0; i < pts.length - 1; i++) {
      const b = pts[i], c = pts[i + 1], a = pts[i - 1] || beyond(b, c), d = pts[i + 2] || beyond(c, b);
      const gap = (p, q) => Math.max(Math.sqrt(Math.hypot(q.x - p.x, q.y - p.y)), .01);
      const t1 = gap(a, b), t2 = t1 + gap(b, c), t3 = t2 + gap(c, d), n = clamp(Math.ceil(Math.hypot(c.x - b.x, c.y - b.y) / 2), 1, 60);
      const between = (p, q, tp, tq, t) => ({ x: (p.x * (tq - t) + q.x * (t - tp)) / (tq - tp), y: (p.y * (tq - t) + q.y * (t - tp)) / (tq - tp) });
      let last = b;
      for (let k = 1; k <= n; k++) {
        const t = t1 + (t2 - t1) * k / n;
        const ab = between(a, b, 0, t1, t), bc = between(b, c, t1, t2, t), cd = between(c, d, t2, t3, t);
        const p = k === n ? c : between(between(ab, bc, 0, t2, t), between(bc, cd, t1, t3, t), t1, t2, t);
        stamp(f, last, p, radius);
        last = p;
      }
    }
  }

  /** 둥근 튜브로 빛을 계산해 data에 초코를 얹는다. 칠한 픽셀 수를 돌려준다. */
  function composite(data, f, color, radius) {
    const { mask, lit } = Donut.donut(), colors = COLORS[color];
    let painted = 0;
    for (let y = f.y0; y <= Math.min(f.y1 + SHADOW_Y, RES - 1); y++) for (let x = f.x0; x <= Math.min(f.x1 + SHADOW_X, RES - 1); x++) {
      const i = y * RES + x, o = i * 4;
      if (!mask[i]) continue;
      if (f.d[i] < radius) {
        const k = f.d[i] / radius, inv = f.d[i] ? k * .96 / f.d[i] : 0;
        const nx = f.x[i] * inv, ny = f.y[i] * inv, light = facing(nx, ny, Math.sqrt(1 - nx * nx - ny * ny));
        const paint = dab(x / 3.5 + 200, y / 3.5 + 200);
        const s = (light + .2) * .74 + paint * .06 - (1 - clamp(lit[i] + .25, 0, 1)) * .3;
        let c = ramp(colors, clamp(s, 0, 1));
        // 무광이라 빛을 정면으로 받는 좁은 부분만 옅게 밝힌다
        c = mix3(c, [255, 246, 232], smooth(.95, 1, light) * .4);
        data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2];
        painted++;
      } else if (x >= SHADOW_X && y >= SHADOW_Y) {
        const s = .55 * (1 - smooth(radius * .8, radius * 1.3, f.d[i - SHADOW_Y * RES - SHADOW_X]));
        if (s > 0) {
          data[o] *= 1 - s * .4; data[o + 1] *= 1 - s * .62; data[o + 2] *= 1 - s * .5;
        }
      }
    }
    return painted;
  }

  const radiusOf = (size) => SIZES[size] / 2 * RES / UNIT;
  function toCanvas(data) {
    const c = Donut.makeCanvas(RES, RES);
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data), RES, RES), 0, 0);
    return c;
  }
  /** 링크에서 꺼낸 획들로 도넛을 그린다 */
  function render(strokes) {
    const data = new Uint8ClampedArray(Donut.donut().data), f = makeField();
    for (const { color, size, points } of strokes) {
      f.d.fill(FAR);
      f.x0 = f.y0 = RES; f.x1 = f.y1 = -1;
      stampThrough(f, points, radiusOf(size));
      composite(data, f, color, radiusOf(size));
    }
    return toCanvas(data);
  }

  function createBoard(view, onChange) {
    const ctx = view.getContext('2d');
    const low = Donut.makeCanvas(RES, RES), lctx = low.getContext('2d'), frameImage = lctx.createImageData(RES, RES);
    const done = new Uint8ClampedArray(Donut.donut().data);
    const pen = { color: 'dark', size: 'm' };
    const preview = makeField();
    // history: 획마다 덮인 영역의 이전 픽셀을 보관해 그대로 되돌린다
    let history = [], strokes = [];
    let current = null, pointerId = null, frame = 0;

    /** 확정된 곡선에 마지막 꼬리를 이은 필드 */
    function withTail({ field, points, radius }) {
      copyField(preview, field);
      const n = points.length, end = points[n - 1];
      stamp(preview, n > 1 ? middle(points[n - 2], end) : end, end, radius);
      return preview;
    }
    function paint() {
      frame = 0;
      frameImage.data.set(done);
      if (current) composite(frameImage.data, withTail(current), current.color, current.radius);
      lctx.putImageData(frameImage, 0, 0);
      ctx.clearRect(0, 0, view.width, view.height);
      Donut.present(ctx, low, view.width, view.height);
    }
    const schedule = () => { frame = frame || requestAnimationFrame(paint); };

    function snapshot(x0, y0, x1, y1) {
      const w = (x1 - x0 + 1) * 4, rows = [];
      for (let y = y0; y <= y1; y++) rows.push(done.slice((y * RES + x0) * 4, (y * RES + x0) * 4 + w));
      return { x0, y0, rows };
    }

    function toPixel(e) {
      const r = view.getBoundingClientRect();
      return { x: (e.clientX - r.left) / r.width * RES, y: (e.clientY - r.top) / r.height * RES };
    }
    function extend(p, smoothing) {
      const { points, field, radius } = current, last = points[points.length - 1];
      const q = { x: last.x + (p.x - last.x) * smoothing, y: last.y + (p.y - last.y) * smoothing };
      if (Math.hypot(q.x - last.x, q.y - last.y) * UNIT / RES < MIN_STEP) return;
      const prev = points[points.length - 2];
      stampCurve(field, prev ? middle(prev, last) : last, last, middle(last, q), radius);
      points.push(q);
    }

    view.addEventListener('pointerdown', (e) => {
      if (current || e.button !== 0) return;
      e.preventDefault();
      pointerId = e.pointerId;
      view.setPointerCapture(pointerId);
      current = { color: pen.color, size: pen.size, radius: radiusOf(pen.size), points: [toPixel(e)], field: makeField() };
      schedule();
    });
    view.addEventListener('pointermove', (e) => {
      if (!current || e.pointerId !== pointerId) return;
      const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      (events.length ? events : [e]).forEach((m) => extend(toPixel(m), .6));
      schedule();
    });
    function finish(e) {
      if (!current || e.pointerId !== pointerId) return;
      if (e.type === 'pointerup') extend(toPixel(e), 1);
      const { color, size, radius, points } = current, f = withTail(current);
      current = pointerId = null;
      const before = snapshot(f.x0, f.y0, Math.min(f.x1 + SHADOW_X, RES - 1), Math.min(f.y1 + SHADOW_Y, RES - 1));
      // 도넛에 한 번도 닿지 않은 획은 기록에 남기지 않는다
      if (composite(done, f, color, radius)) {
        history.push({ before, strokes });
        strokes = strokes.concat({ color, size, points });
      } else restore(before);
      schedule();
      onChange();
    }
    function restore({ x0, y0, rows }) {
      rows.forEach((row, i) => done.set(row, ((y0 + i) * RES + x0) * 4));
    }
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => view.addEventListener(t, finish));
    // 구형 iOS에서 그리는 중 화면이 끌려가지 않게 한다
    view.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

    paint();
    return {
      pen,
      repaint: schedule,
      get canUndo() { return history.length > 0; },
      get isEmpty() { return strokes.length === 0; },
      undo() {
        if (current || !history.length) return;
        const last = history.pop();
        restore(last.before);
        strokes = last.strokes;
        schedule();
        onChange();
      },
      clear() {
        if (current || !strokes.length) return;
        history.push({ before: snapshot(0, 0, RES - 1, RES - 1), strokes });
        done.set(Donut.donut().data);
        strokes = [];
        schedule();
        onChange();
      },
      /** 지금 그림이 올라간 도넛의 저해상도 원본 */
      sprite: () => toCanvas(done),
      get strokes() { return strokes; },
    };
  }

  window.Draw = { createBoard, render, radius: radiusOf, COLORS };
})();
