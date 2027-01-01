// 초코 선 렌더링, 입력, 되돌리기
(function () {
  'use strict';
  const { UNIT } = Donut;
  const COLORS = {
    dark: { edge: '#4f3024', body: '#6f4534', soft: '#80533f', shine: 'rgba(255, 226, 196, .38)' },
    white: { edge: '#d9bd93', body: '#fff3dc', soft: '#fffaec', shine: 'rgba(255, 255, 255, .9)' },
    berry: { edge: '#cc6f7f', body: '#f095a2', soft: '#f6a8b1', shine: 'rgba(255, 240, 236, .62)' },
  };
  const SIZES = { s: 16, m: 28, l: 46 };
  const MIN_STEP = 3;

  /** 점들을 부드러운 곡선으로 잇는다. dx, dy만큼 평행이동. */
  function trace(ctx, pts, dx, dy) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x + dx, pts[0].y + dy);
    // 점 하나만 찍어도 둥근 방울이 되도록 아주 짧은 선을 긋는다
    if (pts.length === 1) { ctx.lineTo(pts[0].x + dx + .01, pts[0].y + dy); return; }
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i], n = pts[i + 1];
      ctx.quadraticCurveTo(p.x + dx, p.y + dy, (p.x + n.x) / 2 + dx, (p.y + n.y) / 2 + dy);
    }
    const end = pts[pts.length - 1];
    ctx.lineTo(end.x + dx, end.y + dy);
  }

  /** UNIT 좌표계로 맞춰진 ctx에 초코 한 획을 그린다 */
  function drawStroke(ctx, stroke) {
    const c = COLORS[stroke.color], w = SIZES[stroke.size], pts = stroke.points;
    const layer = (style, width, dx, dy, dash) => {
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.setLineDash(dash || []);
      trace(ctx, pts, dx * w, dy * w);
      ctx.stroke();
    };
    ctx.save();
    Donut.tracePath(ctx);
    ctx.clip('evenodd');
    ctx.lineCap = ctx.lineJoin = 'round';
    layer('rgba(120, 72, 36, .2)', w * 1.06, .1, .2);
    layer(c.edge, w, 0, .05);
    layer(c.body, w * .86, -.02, -.03);
    layer(c.soft, w * .46, -.08, -.11);
    layer(c.shine, w * .13, -.17, -.21, [w * .55, w * 2.9]);
    ctx.restore();
  }

  function unitContext(canvas) {
    const ctx = canvas.getContext('2d');
    ctx.setTransform(canvas.width / UNIT, 0, 0, canvas.height / UNIT, 0, 0);
    ctx.imageSmoothingQuality = 'high';
    return ctx;
  }

  /** 초코 위에 도넛의 둥근 음영을 입혀 표면에 붙어 보이게 한다 */
  function shadeChoco(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.drawImage(Donut.sprites().shade, 0, 0, UNIT, UNIT);
    ctx.restore();
  }

  function createBoard(view, onChange) {
    const ctx = unitContext(view);
    const doneLayer = Donut.makeCanvas(view.width, view.height), done = unitContext(doneLayer);
    const liveLayer = Donut.makeCanvas(view.width, view.height), live = unitContext(liveLayer);
    const pen = { color: 'dark', size: 'm' };
    let strokes = [], history = [];     // history: 그은 획 또는 전부 지우기 직전의 획들
    let current = null, pointerId = null, frame = 0;

    function paint() {
      frame = 0;
      live.clearRect(0, 0, UNIT, UNIT);
      live.drawImage(doneLayer, 0, 0, UNIT, UNIT);
      if (current) drawStroke(live, current);
      shadeChoco(live);
      ctx.clearRect(0, 0, UNIT, UNIT);
      ctx.drawImage(Donut.sprites().base, 0, 0, UNIT, UNIT);
      ctx.drawImage(liveLayer, 0, 0, UNIT, UNIT);
    }
    const schedule = () => { frame = frame || requestAnimationFrame(paint); };
    function rebuild() {
      done.clearRect(0, 0, UNIT, UNIT);
      strokes.forEach((s) => drawStroke(done, s));
      schedule();
      onChange();
    }

    function toUnit(e) {
      const r = view.getBoundingClientRect();
      return { x: (e.clientX - r.left) / r.width * UNIT, y: (e.clientY - r.top) / r.height * UNIT };
    }
    function extend(p, smoothing) {
      const last = current.points[current.points.length - 1];
      const q = { x: last.x + (p.x - last.x) * smoothing, y: last.y + (p.y - last.y) * smoothing };
      if (Math.hypot(q.x - last.x, q.y - last.y) >= MIN_STEP) current.points.push(q);
    }
    /** 도넛에 한 번도 닿지 않은 획은 되돌리기 기록에 남기지 않는다 */
    function touchesDonut({ points, size }) {
      const pad = SIZES[size] * .4;
      return points.some((p, i) => {
        const a = points[i - 1] || p, n = Math.ceil(Math.hypot(p.x - a.x, p.y - a.y) / 8) || 1;
        for (let k = 1; k <= n; k++) {
          if (Donut.contains(a.x + (p.x - a.x) * k / n, a.y + (p.y - a.y) * k / n, pad)) return true;
        }
        return false;
      });
    }

    view.addEventListener('pointerdown', (e) => {
      if (current || e.button !== 0) return;
      e.preventDefault();
      pointerId = e.pointerId;
      view.setPointerCapture(pointerId);
      current = { color: pen.color, size: pen.size, points: [toUnit(e)] };
      schedule();
    });
    view.addEventListener('pointermove', (e) => {
      if (!current || e.pointerId !== pointerId) return;
      const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      (events.length ? events : [e]).forEach((m) => extend(toUnit(m), .6));
      schedule();
    });
    function finish(e) {
      if (!current || e.pointerId !== pointerId) return;
      if (e.type === 'pointerup') extend(toUnit(e), 1);
      const stroke = current;
      current = pointerId = null;
      if (touchesDonut(stroke)) {
        strokes.push(stroke);
        history.push({ type: 'stroke' });
        drawStroke(done, stroke);
      }
      schedule();
      onChange();
    }
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => view.addEventListener(t, finish));
    // 구형 iOS에서 그리는 중 화면이 끌려가지 않게 한다
    view.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

    paint();
    return {
      pen,
      get canUndo() { return history.length > 0; },
      get isEmpty() { return strokes.length === 0; },
      undo() {
        if (current || !history.length) return;
        const last = history.pop();
        if (last.type === 'clear') strokes = last.strokes;
        else strokes.pop();
        rebuild();
      },
      clear() {
        if (current || !strokes.length) return;
        history.push({ type: 'clear', strokes });
        strokes = [];
        rebuild();
      },
      /** 원하는 크기로 도넛과 그림을 다시 그린 캔버스 */
      render(size) {
        const choco = Donut.makeCanvas(size, size), cctx = unitContext(choco);
        strokes.forEach((s) => drawStroke(cctx, s));
        shadeChoco(cctx);
        const out = Donut.makeCanvas(size, size), octx = unitContext(out);
        octx.drawImage(Donut.sprites().base, 0, 0, UNIT, UNIT);
        octx.drawImage(choco, 0, 0, UNIT, UNIT);
        return out;
      },
    };
  }

  window.Draw = { createBoard };
})();
