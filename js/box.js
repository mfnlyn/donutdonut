// 선물 상자, 리본, 도넛이 들어가는 장면. 단위는 UNIT이고, 상자가 바닥에 닿는 면의 중심이 (0, 0)이다.
(function () {
  'use strict';
  const { UNIT, PX, PERSPECTIVE, clamp, mix, hash } = Donut;
  // [그늘, 중간, 밝음]
  const RIBBONS = {
    berry: ['#d93a6e', '#ff6f9c', '#ffc2d6'],
    mint: ['#35a98f', '#74d8bf', '#d0f7ec'],
    butter: ['#eda024', '#ffcf58', '#fff0b4'],
  };
  // 화면에서 본 상자: 윗면 세로 665, 앞면 높이 222 (약 3:1)
  const BACK = -555, FRONT = 110, FLOOR = 332, TALL = FLOOR - FRONT;
  const BODY = 492, LID = 520, SKIRT = 74, BAND = 47, MIDDLE = -232;

  /** 매트와 같은 원근: 화면 위쪽(먼 쪽)일수록 좁아지는 비율 */
  const narrow = (y) => 1 + (y - FRONT) * PERSPECTIVE;
  const sink = (y) => 1 - (y - FRONT) * .00012;      // 앞면은 아래로 갈수록 아주 조금 좁아진다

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
  /** 윗면 방향으로 누운 사다리꼴 */
  const top = (half, y0, y1) => [[-half * narrow(y0), y0], [half * narrow(y0), y0], [half * narrow(y1), y1], [-half * narrow(y1), y1]];
  /** 앞면 방향으로 선 사다리꼴 */
  const front = (half, y0, y1) => [[-half * sink(y0), y0], [half * sink(y0), y0], [half * sink(y1), y1], [-half * sink(y1), y1]];

  /** 바닥에 닿는 부드러운 그림자 */
  function groundShadow(ctx) {
    for (let i = 9; i >= 0; i--) {
      const g = i * 9;
      poly(ctx, top(BODY + 4 + g, BACK + TALL - g * .5 + 26, FLOOR + 10 + g * .9).map(([x, y]) => [x + 16, y]), 40 + g, 'rgba(112,78,48,.062)');
    }
    poly(ctx, [[-BODY * .97, FLOOR - 24], [BODY * .97, FLOOR - 24], [BODY * .97, FLOOR + 9], [-BODY * .97, FLOOR + 9]], 12, 'rgba(96,62,40,.34)');
  }

  function drawInside(ctx) {
    groundShadow(ctx);
    poly(ctx, top(BODY, BACK + 10, FRONT + 30), 20, '#ffdbe5');
    const wall = 20, y0 = BACK + 30, bend = y0 + 120;
    poly(ctx, top(BODY - wall, y0, FRONT + 20), 10, gradient(ctx, 0, y0, 0, bend, '#f7adc3', '#ef98b3'));
    // 상자를 채운 구겨진 종이
    ctx.save();
    ctx.beginPath();
    top(BODY - wall, y0, FRONT + 24).forEach((p) => ctx.lineTo(...p));
    ctx.clip();
    for (let i = 0; i < 80; i++) {
      const v = Math.sqrt(hash(i, 2) * .6 + i / 80 * .4), y = mix(bend, FRONT + 20, v), x = (hash(i, 1) * 2 - 1) * (BODY - 30) * narrow(y), r = 62 + hash(i, 3) * 44, a = hash(i, 4) * 6;
      ctx.fillStyle = ['#ffffff', '#fff6f2', '#fbe9e6', '#f5dcdc'][i % 4];
      ctx.beginPath();
      for (let k = 0; k < 5; k++) ctx.lineTo(x + Math.cos(a + k * 1.26) * r, y + Math.sin(a + k * 1.26) * r * .7);
      ctx.fill();
    }
    for (const k of [-1, 1]) {
      const x = k * (BODY - wall);
      ctx.fillStyle = gradient(ctx, x, 0, x - k * 70, 0, 'rgba(196,92,126,.34)', 'rgba(196,92,126,0)');
      ctx.fillRect(Math.min(x, x - k * 110), y0, 110, FRONT - y0 + 30);
    }
    ctx.restore();
  }
  /** 그림자와 상자 속은 크기가 같으면 한 번만 그려 두고 다시 쓴다 */
  let inside = { k: 0 };
  function cachedInside(k) {
    if (inside.k === k) return inside;
    const ox = Math.ceil(680 * k), oy = Math.ceil(640 * k), canvas = Donut.makeCanvas(ox * 2, oy + Math.ceil(480 * k)), ctx = canvas.getContext('2d');
    ctx.setTransform(k, 0, 0, k, ox, oy);
    drawInside(ctx);
    return inside = { k, ox, oy, canvas };
  }
  /** 몸통 앞면. 윗면보다 조금 어둡다 */
  function drawFront(ctx) {
    poly(ctx, front(BODY, FRONT, FLOOR), 14, gradient(ctx, 0, FRONT, 0, FLOOR, '#f9b3c7', '#ec94af'));
    poly(ctx, front(BODY, FRONT - 2, FRONT + 12), 5, '#ffe9ef');
  }
  function drawDonut(ctx, sprite, { y = 0, scale = 1, squash = 0 }) {
    const s = UNIT * scale;
    ctx.drawImage(sprite, -s / 2 * (1 + squash), -s / 2 * (1 - squash) + y + squash * 60, s * (1 + squash), s * (1 - squash));
  }

  function drawLid(ctx, closed) {
    // 뚜껑 아래로 몸통에 지는 얇은 그림자
    if (closed) poly(ctx, front(BODY, FRONT + SKIRT - 8, FRONT + SKIRT + 17), 4, gradient(ctx, 0, FRONT + SKIRT, 0, FRONT + SKIRT + 17, 'rgba(150,54,88,.42)', 'rgba(150,54,88,0)'));
    poly(ctx, front(LID, FRONT - 16, FRONT + SKIRT), 15, gradient(ctx, 0, FRONT, 0, FRONT + SKIRT, '#ffcfdb', '#f7b0c5'));
    poly(ctx, top(LID, BACK, FRONT), 20, gradient(ctx, -300, BACK, 260, FRONT, '#fffafb', '#fff0f4', '#ffe0e9'));
    ctx.fillStyle = 'rgba(255,164,190,.5)';
    for (let j = 0; j < 7; j++) for (let i = -5; i <= 5; i++) {
      const y = BACK + 52 + j * 95 * (1 + j * .012), x = (i * 104 + (j % 2) * 52) * narrow(y);
      if (Math.abs(x) < (LID - 32) * narrow(y) && y < FRONT - 20) { ctx.beginPath(); ctx.ellipse(x, y, 12 * narrow(y), 9 * narrow(y), 0, 0, 7); ctx.fill(); }
    }
    // 앞 모서리가 둥글게 꺾이며 받는 빛
    poly(ctx, [[-LID + 14, FRONT - 7], [LID - 14, FRONT - 7], [LID - 14, FRONT + 3], [-LID + 14, FRONT + 3]], 5, 'rgba(255,255,255,.75)');
  }

  function drawBands(ctx, ribbon, t, closed) {
    const [dark, mid, lite] = RIBBONS[ribbon], soft = 'rgba(196,92,126,.22)';
    // 가로 리본: 윗면의 원근을 따라 양 끝이 기운다
    const cross = (y0, y1, fill) => poly(ctx, top(LID * t, y0, y1), 1, fill);
    cross(MIDDLE - 30, MIDDLE + 52, soft);
    cross(MIDDLE - 40, MIDDLE + 40, gradient(ctx, 0, MIDDLE - 40, 0, MIDDLE + 40, lite, mid, mid, dark));
    // 세로 리본: 뒤에서 앞 모서리까지
    const y0 = mix(MIDDLE, BACK, t), y1 = mix(MIDDLE, FRONT, t);
    poly(ctx, top(BAND, y0, y1).map(([x, y]) => [x + 9, y]), 1, soft);
    poly(ctx, top(BAND, y0, y1), 1, gradient(ctx, -BAND, 0, BAND, 0, lite, mid, mid, dark));
    if (t < .9) return;
    // 앞 모서리에서 꺾여 뚜껑 옆면, 몸통 앞면으로 내려온다
    const fold = clamp((t - .9) * 10, 0, 1), edge = FRONT + SKIRT;
    if (closed) {
      poly(ctx, front(BAND, edge - 4, mix(edge, FLOOR, fold)), 1, gradient(ctx, 0, edge, 0, FLOOR, dark, mid, dark));
      poly(ctx, front(BAND, edge - 4, edge + 13 * fold), 1, 'rgba(110,30,60,.24)');
    }
    poly(ctx, front(BAND + 1, FRONT - 4, mix(FRONT, edge, fold)), 1, gradient(ctx, 0, FRONT, 0, edge, mid, mid, dark));
    poly(ctx, front(BAND, FRONT - 9, FRONT + 9), 6, lite);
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
    ctx.scale(t, t);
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
   * scene: { scale, x, box, sprite, donut, lid(0 닫힘, 1 치움, null 없음), band, bow, ribbon }
   */
  function draw(ctx, cx, cy, scene) {
    const k = scene.scale / PX;
    const place = () => ctx.setTransform(k, 0, 0, k, cx + scene.x / PX, cy);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    if (scene.box) {
      const { canvas, ox, oy } = cachedInside(k);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(canvas, Math.round(cx + scene.x / PX) - ox, cy - oy);
    }
    if (scene.box && scene.over) drawFront(ctx);
    if (scene.sprite && !(scene.lid === 0)) {
      ctx.setTransform(1 / PX, 0, 0, 1 / PX, cx, cy);
      drawDonut(ctx, scene.sprite, scene.donut);
    }
    if (scene.box && !scene.over) {
      place();
      drawFront(ctx);
      if (scene.lid !== null && scene.lid < 1) {
        const closed = scene.lid < .02;
        ctx.save();
        ctx.globalAlpha = clamp((1 - scene.lid) * 3, 0, 1);
        ctx.translate(0, -scene.lid * 560);
        drawLid(ctx, closed);
        if (scene.band > 0) drawBands(ctx, scene.ribbon, scene.band, closed);
        drawBow(ctx, scene.ribbon, scene.bow);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  // 도넛이 상자 안에 앉는 크기와 높이, 그리고 상자 전체의 위아래 끝
  window.Box = { draw, RIBBONS, INNER: .83, SEAT: -208, TOP: BACK - 10, BOTTOM: FLOOR, HALF: LID };
})();
