// 뚜껑이 뒤로 젖혀지는 한 장짜리 납작한 도넛 상자와 리본. 단위는 UNIT이고, 상자가 바닥에 닿는 면의 중심이 (0, 0)이다.
(function () {
  'use strict';
  const { UNIT, PX, clamp, mix } = Donut;
  // [그늘, 중간, 밝음]
  const RIBBONS = {
    berry: ['#d93a6e', '#ff6f9c', '#ffc2d6'],
    mint: ['#35a98f', '#74d8bf', '#d0f7ec'],
    butter: ['#eda024', '#ffcf58', '#fff0b4'],
  };
  // 상자 치수: 반폭, 깊이, 높이 / 뚜껑은 몸통보다 살짝 크고 RIM만큼 내려와 덮는다
  const BODY = 492, DEEP = 887, TALL = 288, LID = 506, OVER = 14, RIM = 132;
  const OPEN = 1.83, FLOOR = 332;      // 다 열린 각도(약 105도), 앞면 바닥의 화면 높이

  /** 상자 속 좌표(가로 x, 높이 h, 앞에서부터의 깊이 z)를 화면으로. 매트와 같은 원근이라 먼 쪽일수록 좁다. */
  const at = (x, h, z) => [x * (1 + ((h - TALL) * .75 - z * .66) * .000295), FLOOR - z * .75 - h * .66];
  const FRONT = at(0, TALL, 0)[1], BACK = at(0, TALL, DEEP)[1], MIDDLE = (FRONT + BACK) / 2;
  /** 뚜껑 좌표(경첩에서부터의 거리 d, 꺾여 내려온 깊이 r)를 각도 a만큼 연 화면 위치로 */
  const lidAt = (a, x, d, r) => at(x, TALL + 5 + d * Math.sin(a) - r * Math.cos(a), DEEP - d * Math.cos(a) - r * Math.sin(a));

  function gradient(ctx, x0, y0, x1, y1, ...stops) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
    return g;
  }
  /** 모서리를 둥글린 다각형 */
  function poly(ctx, points, r, fill) {
    const n = points.length, at = (i) => points[(i + n) % n];
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo((at(-1)[0] + at(0)[0]) / 2, (at(-1)[1] + at(0)[1]) / 2);
    for (let i = 0; i < n; i++) ctx.arcTo(...at(i), ...at(i + 1), r);
    ctx.closePath();
    ctx.fill();
  }
  const flat = (half, z0, z1, h) => [at(-half, h, z1), at(half, h, z1), at(half, h, z0), at(-half, h, z0)];
  const upright = (half, h0, h1, z) => [at(-half, h1, z), at(half, h1, z), at(half, h0, z), at(-half, h0, z)];

  /** 바닥에 닿는 부드러운 그림자 */
  function groundShadow(ctx) {
    for (let i = 9; i >= 0; i--) {
      const g = i * 9;
      poly(ctx, flat(BODY + 4 + g, -12 - g, DEEP + g * .5, 0).map(([x, y]) => [x + 16, y]), 40 + g, 'rgba(112,78,48,.062)');
    }
    poly(ctx, [[-BODY * .93, FLOOR - 24], [BODY * .93, FLOOR - 24], [BODY * .93, FLOOR + 9], [-BODY * .93, FLOOR + 9]], 12, 'rgba(96,62,40,.34)');
  }
  /** 하얀 안쪽 면과 바닥에 깐 기름종이 */
  function drawInside(ctx) {
    const W = BODY - 9, back = DEEP - 9;
    poly(ctx, flat(BODY, 0, DEEP, TALL), 8, '#f4a3bb');
    poly(ctx, flat(W, 9, back, TALL), 4, '#fbeee6');
    const wallY = at(0, TALL, back)[1], baseY = at(0, 0, back)[1];
    poly(ctx, upright(W, 0, TALL, back), 2, gradient(ctx, 0, wallY, 0, baseY, '#fffaf5', '#f3e0d6'));
    for (const k of [-1, 1]) {
      const [x0] = at(k * W, TALL, 300), [x1] = at(k * W, 0, 300);
      poly(ctx, [at(k * W, TALL, back), at(k * W, TALL, 0), at(k * W, 0, 0), at(k * W, 0, back)], 2, gradient(ctx, x0, 0, x1, 0, '#fff6f0', '#ecd3c8'));
    }
    poly(ctx, flat(W, 0, back, 0), 2, '#f6e6dc');
    // 톱니 가장자리 기름종이
    const zig = [], n = 22, half = W - 34;
    for (let i = 0; i <= n * 2; i++) zig.push(at(mix(-half, half, i / n / 2), 6, back - 40 - (i % 2) * 20));
    zig.push(at(half, 6, 0), at(-half, 6, 0));
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); zig.forEach((p) => ctx.lineTo(...p)); ctx.fill();
  }
  /** 몸통 앞면. 윗면보다 조금 어둡다 */
  function drawFront(ctx) {
    poly(ctx, upright(BODY, 0, TALL, 0), 9, gradient(ctx, 0, FRONT, 0, FLOOR, '#f9b3c7', '#ec94af'));
    poly(ctx, upright(BODY, TALL - 13, TALL + 3, 0), 4, '#ffe9ef');
  }

  /** 겉면에 찍힌 작은 도넛 무늬 */
  function rings(ctx, a) {
    ctx.strokeStyle = 'rgba(246,140,172,.5)';
    for (let j = 0; j < 7; j++) for (let i = -4; i <= 4; i++) {
      const u = i * 124 + (j % 2) * 62, d = 72 + j * 127;
      if (Math.abs(u) > LID - 40) continue;
      const [x, y] = lidAt(a, u, d, 0), tall = Math.abs(lidAt(a, u, d + 50, 0)[1] - lidAt(a, u, d - 50, 0)[1]) / 100;
      ctx.lineWidth = 10;
      ctx.beginPath(); ctx.ellipse(x, y, 17, Math.max(1, 17 * tall), 0, 0, 7); ctx.stroke();
    }
  }
  /** 경첩을 축으로 a만큼 열린 뚜껑. 각도에 따라 겉면 또는 하얀 안쪽이 보인다. */
  function drawLid(ctx, a) {
    const long = DEEP + OVER, L = (x, d, r) => lidAt(a, x, d, r);
    const hinge = L(0, 0, 0)[1], tip = L(0, long, 0)[1], lip = L(0, long, RIM)[1], outside = tip > hinge;
    const sides = () => {
      for (const k of [-1, 1]) {
        // 경첩 쪽은 접힌 선을 따라 비스듬히 잘려 있다
        const [x0] = L(k * LID, long / 2, 0), [x1] = L(k * LID, long / 2, RIM);
        poly(ctx, [L(k * LID, 0, 0), L(k * LID, long, 0), L(k * LID, long, RIM), L(k * LID, RIM * 1.1, RIM)], 3,
          (x1 - x0) * k > 0 ? gradient(ctx, x0, 0, x1, 0, '#ecd5ca', '#fdf1ea') : '#f3a5bc');
      }
    };
    const plate = [L(-LID, long, 0), L(LID, long, 0), L(LID, 0, 0), L(-LID, 0, 0)];
    if (outside) {
      sides();
      poly(ctx, plate, 10, gradient(ctx, -300, hinge, 260, tip, '#fffafb', '#fff0f4', '#ffe0e9'));
      rings(ctx, a);
    } else {
      poly(ctx, plate, 4, gradient(ctx, 0, tip, 0, hinge, '#fffdfa', '#fbeee5', '#efdacf'));
      sides();
    }
    poly(ctx, [L(-LID, long, 0), L(LID, long, 0), L(LID, long, RIM), L(-LID, long, RIM)], 9, gradient(ctx, 0, tip, 0, lip, '#ffcfdb', '#f7b0c5'));
    // 접힌 모서리가 받는 빛
    poly(ctx, [[-1, -5], [1, -5], [1, 5], [-1, 5]].map(([k, y]) => [L(k * (LID - 10), long, 0)[0], tip + y]), 4, 'rgba(255,255,255,.75)');
  }

  function drawBands(ctx, ribbon, t) {
    const [dark, mid, lite] = RIBBONS[ribbon], soft = 'rgba(196,92,126,.22)', long = DEEP + OVER, half = 40, m = long / 2;
    const top = (x0, x1, d0, d1, fill, dx = 0, dy = 0) => poly(ctx, [[x0, d0], [x1, d0], [x1, d1], [x0, d1]].map(([x, d]) => { const p = lidAt(0, x, d, 0); return [p[0] + dx, p[1] + dy]; }), 1, fill);
    const y = lidAt(0, 0, m, 0)[1];
    top(-LID * t, LID * t, m - 50, m + 50, soft, 0, 10);
    top(-LID * t, LID * t, m - 50, m + 50, gradient(ctx, 0, y - 37, 0, y + 37, lite, mid, mid, dark));
    top(-half, half, m * (1 - t), m + m * t, soft, 9);
    top(-half, half, m * (1 - t), m + m * t, gradient(ctx, -half, 0, half, 0, lite, mid, mid, dark));
    if (t < .9) return;
    // 앞 모서리에서 꺾여 뚜껑 옆면, 몸통 앞면으로 내려온다
    const fold = clamp((t - .9) * 10, 0, 1), edge = lidAt(0, 0, long, 0)[1], lip = lidAt(0, 0, long, RIM)[1];
    const drop = (y0, y1, fill, r = 1) => poly(ctx, [[-half, y0], [half, y0], [half * .96, y1], [-half * .96, y1]], r, fill);
    drop(lip - 4, mix(lip, FLOOR, fold), gradient(ctx, 0, lip, 0, FLOOR, dark, mid, dark));
    drop(lip - 4, lip + 13 * fold, 'rgba(110,30,60,.24)');
    drop(edge - 4, mix(edge, lip, fold), gradient(ctx, 0, edge, 0, lip, mid, mid, dark));
    drop(edge - 8, edge + 8, lite, 6);
  }

  function drawDonut(ctx, sprite, { y = 0, scale = 1, squash = 0 }) {
    const s = UNIT * scale;
    ctx.drawImage(sprite, -s / 2 * (1 + squash), -s / 2 * (1 - squash) + y + squash * 60, s * (1 + squash), s * (1 - squash));
  }

  /** 위로 봉긋하게 선 리본 */
  function drawBow(ctx, ribbon, t) {
    if (t <= 0) return;
    const [dark, mid, lite] = RIBBONS[ribbon];
    ctx.save();
    ctx.translate(0, MIDDLE);
    for (let i = 4; i >= 0; i--) {
      ctx.fillStyle = 'rgba(176,72,108,.06)';
      ctx.beginPath(); ctx.ellipse(12, 34, (214 + i * 13) * t, (52 + i * 9) * t, 0, 0, 7); ctx.fill();
    }
    ctx.scale(t * .88, t * .88);
    const mirrored = (draw) => { for (const k of [-1, 1]) { ctx.save(); ctx.scale(k, 1); draw(k); ctx.restore(); } };
    mirrored(() => {
      // 윗면을 따라 늘어진 꼬리
      ctx.fillStyle = gradient(ctx, 20, 0, 150, 190, dark, mid, lite);
      ctx.beginPath(); ctx.moveTo(4, 0); ctx.bezierCurveTo(50, 50, 72, 110, 86, 188); ctx.lineTo(128, 162); ctx.lineTo(172, 176); ctx.bezierCurveTo(150, 90, 104, 30, 44, -20); ctx.fill();
    });
    mirrored((k) => {
      // 고리 안쪽(뒤편)
      ctx.fillStyle = gradient(ctx, 60, -170, 200, 10, mid, dark);
      ctx.beginPath(); ctx.moveTo(10, -24); ctx.bezierCurveTo(40, -210, 236, -262, 262, -120); ctx.bezierCurveTo(276, -20, 110, 34, 10, 6); ctx.fill();
      // 앞으로 말려 내려오는 도톰한 띠
      ctx.fillStyle = k < 0 ? gradient(ctx, 250, -190, 90, 40, lite, mid, mid, dark) : gradient(ctx, 90, -210, 220, 40, lite, mid, mid, dark);
      ctx.beginPath();
      ctx.moveTo(8, -20);
      ctx.bezierCurveTo(44, -196, 226, -256, 258, -122);
      ctx.bezierCurveTo(286, -2, 112, 44, 8, 12);
      ctx.bezierCurveTo(70, -6, 196, -18, 196, -96);
      ctx.bezierCurveTo(190, -168, 76, -118, 8, -20);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.38)'; ctx.lineWidth = 11; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(92, -152); ctx.bezierCurveTo(140, -200, 204, -200, 226, -140); ctx.stroke();
    });
    // 공처럼 솟은 매듭
    const ball = ctx.createRadialGradient(-16, -62, 6, 0, -30, 66);
    ball.addColorStop(0, lite); ball.addColorStop(.5, mid); ball.addColorStop(1, dark);
    ctx.fillStyle = ball;
    ctx.beginPath(); ctx.ellipse(0, -26, 50, 54, 0, 0, 7); ctx.fill();
    ctx.restore();
  }

  /**
   * ctx(저해상도)의 (cx, cy) 픽셀을 중심으로 그린다.
   * scene: { scale, x, box, sprite, donut, over(도넛이 상자 밖에 떠 있음), lid(0 닫힘 ~ 1 활짝 열림), band, bow, ribbon }
   */
  function draw(ctx, cx, cy, scene) {
    const k = scene.scale / PX, a = scene.lid * OPEN, closed = scene.lid < .001;
    // 상자 조각은 항상 이 안에서 그려 좌표가 섞이지 않게 한다
    const inBox = (...parts) => {
      if (!scene.box) return;
      ctx.setTransform(k, 0, 0, k, cx + scene.x / PX, cy);
      parts.forEach((part) => part(ctx));
    };
    const lid = () => drawLid(ctx, a), behind = a > 1.2;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    inBox(groundShadow, drawInside);
    if (behind) inBox(lid);
    if (scene.over) inBox(drawFront);
    if (scene.sprite && !closed) {
      ctx.setTransform(1 / PX, 0, 0, 1 / PX, cx, cy);
      drawDonut(ctx, scene.sprite, scene.donut);
    }
    if (!scene.over) inBox(drawFront);
    if (!behind) inBox(lid);
    if (closed) inBox(() => {
      const y = lidAt(0, 0, DEEP + OVER, RIM)[1];
      poly(ctx, [[-BODY * .97, y], [BODY * .97, y], [BODY * .97, y + 17], [-BODY * .97, y + 17]], 2, gradient(ctx, 0, y, 0, y + 17, 'rgba(150,54,88,.4)', 'rgba(150,54,88,0)'));
      if (scene.band > 0) drawBands(ctx, scene.ribbon, scene.band);
      drawBow(ctx, scene.ribbon, scene.bow);
    });
    ctx.restore();
  }

  // 도넛이 상자 안에 앉는 크기와 높이, 그리고 상자 전체의 위아래 끝 (TALLEST: 뚜껑을 열었을 때의 위쪽 끝)
  window.Box = { draw, RIBBONS, INNER: .83, SEAT: -165, TOP: BACK - 10, TALLEST: lidAt(OPEN, 0, DEEP + OVER, 0)[1] - 12, BOTTOM: FLOOR, HALF: 520 };
})();
